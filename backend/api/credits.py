"""Viewer trials. The database clock and per-account locks govern all credit changes."""

import os
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import Field

from . import support
from .inspection import nim_key
from .workspace import Form, admin, database, session, throttle

router = APIRouter(prefix="/api/work/credits")
Member = Annotated[dict, Depends(session)]
Administrator = Annotated[dict, Depends(admin)]


def setting(key, default, maximum):
    try:
        return min(maximum, max(0, int(os.getenv(key, str(default)))))
    except ValueError:
        return 0


def viewer(u: Member):
    if u["role"] != "viewer":
        raise HTTPException(403, "Trial credits are for viewer accounts.")
    return u["id"]


Viewer = Annotated[int, Depends(viewer)]


def lock_viewer(db, uid):
    if not db.execute(
        "SELECT id FROM vt_users WHERE id=%s AND enabled AND role='viewer' FOR UPDATE",
        (uid,),
    ).fetchone():
        raise HTTPException(409, "This account is no longer an active viewer.")


def clock(db):
    return db.execute("SELECT clock_timestamp() AS t").fetchone()["t"]


def day_start(now):
    from datetime import timezone

    return now.astimezone(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    )


def balance(db, uid, now):
    day = day_start(now)
    allowance = setting("VENTURO_DAILY_CREDITS", 5, 60)
    stats = db.execute(
        """SELECT count(*) FILTER (WHERE bucket='daily' AND started >= %s) AS consumed,
        count(*) FILTER (WHERE bucket='extra') AS spent,
        max(finished) FILTER (WHERE bucket IN ('daily','extra')) AS opened
        FROM vt_trial_calls WHERE uid=%s AND state='ok'""",
        (day, uid),
    ).fetchone()
    grants = db.execute(
        "SELECT coalesce(sum(amount),0) AS n FROM vt_credit_requests WHERE uid=%s AND state='approved'",
        (uid,),
    ).fetchone()["n"]
    opened = stats["opened"]
    return {
        "allowance": allowance,
        "daily": max(0, allowance - stats["consumed"]),
        "extra": grants - stats["spent"],
        "seconds": max(0, 60 - (now - opened).total_seconds()) if opened else 0,
        "reset": day + timedelta(days=1),
        "reset_in": (day + timedelta(days=1) - now).total_seconds(),
    }


@router.get("")
def read_balance(uid: Viewer):
    with database() as db:
        lock_viewer(db, uid)
        now = clock(db)
        history = db.execute(
            "SELECT id,amount,state,created,decided FROM vt_credit_requests WHERE uid=%s ORDER BY id DESC LIMIT 10",
            (uid,),
        ).fetchall()
        return {
            **balance(db, uid, now),
            "history": history,
            "can_request": not history
            or (
                history[0]["state"] != "pending"
                and history[0]["created"] < day_start(now)
            ),
        }


class TopUp(Form):
    amount: int = Field(ge=1, le=60)


@router.post("/requests")
def submit(data: TopUp, uid: Viewer):
    throttle(("credits", uid), 6)
    with database() as db:
        lock_viewer(db, uid)
        now = clock(db)
        if db.execute(
            "SELECT 1 FROM vt_credit_requests WHERE uid=%s AND (state='pending' OR created >= %s)",
            (uid, day_start(now)),
        ).fetchone():
            raise HTTPException(
                409, "One request per UTC day. Wait for any pending review."
            )
        return db.execute(
            "INSERT INTO vt_credit_requests(uid,amount,created) VALUES (%s,%s,%s) RETURNING id,state",
            (uid, data.amount, now),
        ).fetchone()


@router.get("/requests")
def queue(actor: Administrator):
    with database() as db:
        return db.execute("""SELECT r.id,r.amount,r.created,u.email,u.verified,u.enabled,u.role FROM vt_credit_requests r
        JOIN vt_users u ON r.uid=u.id WHERE r.state='pending' ORDER BY r.id LIMIT 100""").fetchall()


class Decision(Form):
    state: Literal["approved", "declined"]


@router.post("/requests/{rid}")
def decide(rid: int, data: Decision, actor: Administrator):
    with database() as db:
        item = db.execute(
            "SELECT uid,amount FROM vt_credit_requests WHERE id=%s AND state='pending' FOR UPDATE",
            (rid,),
        ).fetchone()
        if not item:
            raise HTTPException(
                409, "Request unavailable or already decided. Refresh the queue."
            )
        if data.state == "approved":
            lock_viewer(db, item["uid"])
        db.execute(
            "UPDATE vt_credit_requests SET state=%s, decided=clock_timestamp(), actor=%s WHERE id=%s",
            (data.state, actor["id"], rid),
        )
        db.execute(
            "INSERT INTO vt_audit(actor,target,action) VALUES (%s,%s,%s)",
            (
                actor["id"],
                item["uid"],
                f"credit request #{rid} {data.state} ({item['amount']})",
            ),
        )
        return {"state": data.state}


class Trial(support.Question):
    spend: bool


def reserve(uid, spend):
    with database() as db:
        lock_viewer(db, uid)
        # Serialize quota checks across instances, never hold a lock during inference.
        db.execute("SELECT pg_advisory_xact_lock(86631452)")
        now = clock(db)
        limits = balance(db, uid, now)
        if limits["seconds"] > 0:
            bucket = "active"
        elif not spend:
            raise HTTPException(
                409, "Your minute ended. Confirm a new credit to continue."
            )
        elif limits["daily"] or limits["extra"]:
            bucket = "daily" if limits["daily"] else "extra"
        else:
            raise HTTPException(
                429, "No credits left. Request more or wait for the daily refill."
            )
        if db.execute(
            "SELECT 1 FROM vt_trial_calls WHERE uid=%s AND state='pending' AND started > %s",
            (uid, now - timedelta(seconds=60)),
        ).fetchone():
            raise HTTPException(
                409, "A reply is already in progress. Try again shortly."
            )
        if db.execute(
            "SELECT count(*) AS n FROM vt_trial_calls WHERE started >= %s",
            (day_start(now),),
        ).fetchone()["n"] >= setting("VENTURO_TRIAL_CALLS_PER_DAY", 120, 5000):
            raise HTTPException(
                429,
                "The site trial limit has been reached. Local inspection is available.",
            )
        return db.execute(
            "INSERT INTO vt_trial_calls(uid,bucket,started) VALUES (%s,%s,%s) RETURNING id",
            (uid, bucket, now),
        ).fetchone()["id"]


@router.post("/assist")
def trial(data: Trial, uid: Viewer):
    if not nim_key():
        raise HTTPException(503, "NVIDIA is unavailable. No credit was used.")
    if not data.question.strip() or "://" in data.question or "@" in data.question:
        raise HTTPException(
            422, "Enter an inspection question without URLs or email addresses."
        )
    throttle(("trial_ai", uid), 3)
    throttle("trial_ai", 30, 3600)
    rid = reserve(uid, data.spend)
    success = False
    try:
        result = support.ask_nim(support.Question(**data.model_dump(exclude={"spend"})))
        success = True
    finally:
        with database() as db:
            lock_viewer(db, uid)
            updated = db.execute(
                """UPDATE vt_trial_calls SET state=%s,finished=clock_timestamp()
              WHERE id=%s AND state='pending' AND started > clock_timestamp()-interval '60 seconds' RETURNING bucket""",
                ("ok" if success else "failed", rid),
            ).fetchone()
    if not updated:
        raise HTTPException(504, "The reply expired. No credit was used.")
    return {**result, "spent": updated["bucket"] != "active"}
