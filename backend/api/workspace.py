"""Single-site pilot identity, permissions and short-lived session management."""

import hashlib
import os
import secrets
import threading
import time
from contextlib import contextmanager
from typing import Annotated, Literal

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from psycopg.rows import dict_row
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator

from .inspection import nim_key

auth_router = APIRouter(prefix="/api/work")
router = APIRouter(prefix="/api/work")
initialized = False
lock = threading.Lock()
costly = threading.BoundedSemaphore(2)
limits = {}
COOKIE = "__Host-venturo"
SCHEMA = """
CREATE TABLE IF NOT EXISTS vt_users (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text unique not null,
 verifier text, role text not null check(role in ('admin','operator','viewer')),
 enabled boolean not null default true, verified boolean not null default false,
 alerts boolean not null default false, challenge text, deadline timestamptz,
 last_alert timestamptz, created timestamptz default now());
CREATE TABLE IF NOT EXISTS vt_credit_requests (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, uid bigint NOT NULL REFERENCES vt_users(id) ON DELETE CASCADE,
 amount integer NOT NULL CHECK(amount BETWEEN 1 AND 60), created timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','declined')),
 decided timestamptz, actor bigint REFERENCES vt_users(id));
CREATE UNIQUE INDEX IF NOT EXISTS vt_one_pending ON vt_credit_requests(uid) WHERE state='pending';
CREATE INDEX IF NOT EXISTS vt_credit_owner ON vt_credit_requests(uid,id DESC);
CREATE TABLE IF NOT EXISTS vt_trial_calls (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, uid bigint NOT NULL REFERENCES vt_users(id) ON DELETE CASCADE,
 started timestamptz NOT NULL, finished timestamptz,
 bucket text NOT NULL CHECK(bucket IN ('daily','extra','active')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','ok','failed')));
CREATE INDEX IF NOT EXISTS vt_calls_owner ON vt_trial_calls(uid,started);
CREATE INDEX IF NOT EXISTS vt_calls_time ON vt_trial_calls(started);
CREATE TABLE IF NOT EXISTS vt_sessions (
 token text PRIMARY KEY, uid bigint references vt_users(id) on delete cascade,
 created timestamptz default now(), expires timestamptz default now()+interval '12 hours',
 admin_stamp text);
CREATE INDEX IF NOT EXISTS vt_session_owner ON vt_sessions(uid);
CREATE TABLE IF NOT EXISTS vt_audit (
 actor bigint not null, target bigint not null, action text not null, created timestamptz default now());
CREATE TABLE IF NOT EXISTS vt_presets (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, uid bigint not null references vt_users(id) on delete cascade,
 name text not null, source text not null, zone text not null, threshold integer not null,
 unique(uid, name));
CREATE TABLE IF NOT EXISTS vt_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, uid bigint references vt_users(id) on delete cascade,
 source text not null, signal text not null, seconds real, detail text not null, delivery text not null, created timestamptz default now());
"""


@contextmanager
def database():
    global initialized
    if not os.getenv("DATABASE_URL"):
        raise HTTPException(503, "Account storage is offline. Try again shortly.")
    try:
        with psycopg.connect(
            os.environ["DATABASE_URL"], connect_timeout=5, row_factory=dict_row
        ) as db:
            if not initialized:
                with lock:
                    if not initialized:
                        db.execute(SCHEMA)
                        db.commit()
                        initialized = True
            yield db
    except psycopg.Error:
        raise HTTPException(
            503, "Account storage is unavailable. Try again shortly."
        ) from None


def throttle(key, maximum, period=60):
    now = time.monotonic()
    with lock:
        if len(limits) > 3000:
            for k in list(limits):
                if limits[k][0] < now:
                    del limits[k]
            if len(limits) > 3000:
                raise HTTPException(429, "Busy. Try again shortly.")
        end, n = limits.get(key, (0, 0))
        if end <= now:
            end, n = now + period, 0
        if n >= maximum:
            raise HTTPException(429, "Rate limit reached. Try again later.")
        limits[key] = (end, n + 1)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def derive(password, salt):
    with costly:
        return hashlib.scrypt(
            password.encode(),
            salt=bytes.fromhex(salt),
            n=32768,
            r=8,
            p=3,
            maxmem=64 * 1024**2,
        ).hex()


def mail_ready():
    if os.getenv("VENTURO_MAIL_PROVIDER") == "gmail":
        return all(
            os.getenv(k)
            for k in (
                "GMAIL_CLIENT_ID",
                "GMAIL_CLIENT_SECRET",
                "GMAIL_REFRESH_TOKEN",
                "VENTURO_MAIL_FROM",
            )
        )
    return bool(os.getenv("RESEND_API_KEY") and os.getenv("VENTURO_MAIL_FROM"))


def owner():
    return os.getenv("VENTURO_ADMIN_EMAIL", "admin@venturo.cv").strip().lower()


def stamp():
    return digest(owner() + "|" + os.getenv("VENTURO_ADMIN_PASSWORD", ""))


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Login(Form):
    email: str = Field(max_length=254)
    password: SecretStr = Field(min_length=15, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        import re

        value = value.strip().lower()
        if (
            not re.fullmatch(r"[a-z0-9_.+%-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+", value)
            or ".." in value
        ):
            raise ValueError("Enter a valid email")
        return value


def profile(u):
    return {
        **{k: u[k] for k in ("id", "email", "role", "verified", "alerts")},
        "mail": mail_ready(),
        "voice": bool(os.getenv("ASSEMBLYAI_API_KEY")),
        "dictation": bool(
            os.getenv("ASSEMBLYAI_API_KEY")
            and os.getenv("VENTURO_DICTATION") == "1"
            and u["role"] in ("operator", "admin")
        ),
        "nim": bool(nim_key()),
    }


def session(request: Request):
    token = digest(request.cookies.get(COOKIE, ""))
    if COOKIE in request.cookies:
        with database() as db:
            u = db.execute(
                """SELECT u.id,u.email,u.role,u.verified,u.alerts,s.admin_stamp FROM vt_users u
            JOIN vt_sessions s ON s.uid=u.id WHERE token=%s AND expires>now() AND enabled""",
                (token,),
            ).fetchone()
            if u and (
                u["role"] != "admin"
                or (u["email"] == owner() and u["admin_stamp"] == stamp())
            ):
                subject = request.headers.get("x-venturo-user")
                if subject is not None and subject != str(u["id"]):
                    raise HTTPException(409, "Account changed. Reopen the desk.")
                return u
    raise HTTPException(401, "Sign in to continue.")


def admin(u: Annotated[dict, Depends(session)]):
    if u["role"] != "admin":
        raise HTTPException(403, "Administrator access required.")
    return u


def operator(u: Annotated[dict, Depends(session)]):
    if u["role"] not in ("operator", "admin"):
        raise HTTPException(403, "Ask an administrator for operator access.")
    return u


def issue(db, u, response):
    token = secrets.token_urlsafe(32)
    db.execute("delete from vt_sessions where expires<=now()")
    db.execute(
        "insert into vt_sessions(token,uid,admin_stamp) values (%s,%s,%s)",
        (digest(token), u["id"], stamp() if u["role"] == "admin" else None),
    )
    db.execute(
        """delete from vt_sessions where token in
       (select token from vt_sessions where uid=%s order by created desc offset 5)""",
        (u["id"],),
    )
    response.set_cookie(
        COOKIE,
        token,
        max_age=43200,
        secure=True,
        httponly=True,
        samesite="strict",
        path="/",
    )
    return profile(u)


@auth_router.post("/register")
def register(data: Login, response: Response):
    throttle("registration", 20)
    if data.email != owner():
        salt = secrets.token_hex(16)
        verifier = salt + ":" + derive(data.password.get_secret_value(), salt)
        with database() as db:
            u = db.execute(
                "insert into vt_users(email,verifier,role) values(%s,%s,'viewer') on conflict do nothing returning *",
                (data.email, verifier),
            ).fetchone()
            if u:
                return issue(db, u, response)
    raise HTTPException(409, "Address unavailable. Sign in or use another email.")


@auth_router.post("/login")
def login(data: Login, response: Response):
    throttle("logins", 50)
    throttle(("auth", digest(data.email)), 8)
    secret = data.password.get_secret_value()
    with database() as db:
        if data.email == owner():
            expected = os.getenv("VENTURO_ADMIN_PASSWORD", "")
            if len(expected) >= 24 and secrets.compare_digest(
                secret.encode(), expected.encode()
            ):
                u = db.execute(
                    """insert into vt_users(email,role) values (%s,'admin')
                  on conflict (email) do update set role='admin',verifier=NULL,enabled=true
                  where vt_users.role='admin' returning *""",
                    (owner(),),
                ).fetchone()
                if u:
                    return issue(db, u, response)
        else:
            u = db.execute(
                "select * from vt_users where email=%s and role!='admin' for update",
                (data.email,),
            ).fetchone()
            salt, expected = u["verifier"].split(":") if u else ("00" * 16, "00" * 64)
            if (
                secrets.compare_digest(derive(secret, salt), expected)
                and u
                and u["enabled"]
            ):
                return issue(db, u, response)
    raise HTTPException(
        401, "Sign-in failed. Check credentials or contact your administrator."
    )


@router.get("/me")
def me(u: Annotated[dict, Depends(session)]):
    return profile(u)


@router.post("/logout")
def logout(request: Request, response: Response):
    with database() as db:
        db.execute(
            "delete from vt_sessions where token=%s",
            (digest(request.cookies.get(COOKIE, "")),),
        )
    response.delete_cookie(COOKIE, secure=True, httponly=True, samesite="strict")
    return {"ok": True}


@router.get("/sessions")
def sessions(request: Request, u: Annotated[dict, Depends(session)]):
    with database() as db:
        return db.execute(
            "select created,expires,token=%s as current_session from vt_sessions where uid=%s and expires>now() order by created desc",
            (digest(request.cookies[COOKIE]), u["id"]),
        ).fetchall()


@router.post("/end-others")
def revoke(request: Request, u: Annotated[dict, Depends(session)]):
    with database() as db:
        db.execute(
            "delete from vt_sessions where uid=%s and token!=%s",
            (u["id"], digest(request.cookies[COOKIE])),
        )
    return {"ok": True}


@router.get("/users")
def members(u: Annotated[dict, Depends(admin)]):
    with database() as db:
        return db.execute(
            "select id,email,role,enabled,verified,created from vt_users where role!='admin' order by id desc limit 500"
        ).fetchall()


class Grant(Form):
    role: Literal["viewer", "operator"]
    enabled: bool


@router.post("/users/{uid}")
def grant(uid: int, data: Grant, u: Annotated[dict, Depends(admin)]):
    with database() as db:
        if not db.execute(
            "update vt_users set role=%s,enabled=%s where id=%s and role!='admin'",
            (data.role, data.enabled, uid),
        ).rowcount:
            raise HTTPException(404, "Member unavailable.")
        db.execute("delete from vt_sessions where uid=%s", (uid,))
        db.execute(
            "insert into vt_audit(actor,target,action) values(%s,%s,%s)",
            (u["id"], uid, data.role if data.enabled else "disabled"),
        )
    return {"ok": True}


@router.get("/audit")
def audit(u: Annotated[dict, Depends(admin)]):
    with database() as db:
        return db.execute(
            "select actor,target,action,created from vt_audit order by created desc limit 30"
        ).fetchall()


class Preset(Form):
    name: str = Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,31}$")
    source: Literal["gateway", "camera", "file"]
    zone: Literal["centre", "full"]
    threshold: int = Field(ge=1, le=100)


@router.get("/presets")
def presets(u: Annotated[dict, Depends(session)]):
    with database() as db:
        return db.execute(
            "select id,name,source,zone,threshold from vt_presets where uid=%s order by name",
            (u["id"],),
        ).fetchall()


@router.post("/presets")
def save_preset(data: Preset, u: Annotated[dict, Depends(session)]):
    throttle(("presets", u["id"]), 30)
    uid, name = u["id"], data.name.strip()
    with database() as db:
        db.execute("select id from vt_users where id=%s for update", (uid,))
        count = db.execute(
            "select count(*) as total from vt_presets where uid=%s and name<>%s",
            (uid, name),
        ).fetchone()
        if count["total"] >= 12:
            raise HTTPException(
                409, "Remove one of your 12 presets before adding another."
            )
        db.execute(
            """insert into vt_presets (uid,name,source,zone,threshold) values (%s,%s,%s,%s,%s)
            on conflict(uid,name) do update set source=excluded.source,zone=excluded.zone,threshold=excluded.threshold""",
            (uid, name, data.source, data.zone, data.threshold),
        )
    return {"ok": True}


@router.post("/presets/{pid}/remove")
def remove_preset(pid: int, u: Annotated[dict, Depends(session)]):
    with database() as db:
        if not db.execute(
            "delete from vt_presets where id=%s and uid=%s", (pid, u["id"])
        ).rowcount:
            raise HTTPException(404, "Preset unavailable.")
    return {"ok": True}


@router.post("/events/clear")
def clear_events(u: Annotated[dict, Depends(session)]):
    with database() as db:
        db.execute("delete from vt_events where uid=%s", (u["id"],))
    return {"ok": True}


class NewPassword(Form):
    current: SecretStr = Field(min_length=15, max_length=128)
    replacement: SecretStr = Field(min_length=15, max_length=128)


@router.post("/password")
def change_password(
    data: NewPassword,
    request: Request,
    response: Response,
    u: Annotated[dict, Depends(session)],
):
    if u["role"] == "admin":
        raise HTTPException(
            403, "Rotate the administrator password in hosting settings."
        )
    throttle(("password", u["id"]), 5, 600)
    old, new = data.current.get_secret_value(), data.replacement.get_secret_value()
    with database() as db:
        user = db.execute(
            """select * from vt_users where id=%s and enabled and role!='admin' for update""",
            (u["id"],),
        ).fetchone()
        if (
            not user
            or not db.execute(
                "select 1 from vt_sessions where uid=%s and token=%s and expires>now()",
                (u["id"], digest(request.cookies[COOKIE])),
            ).fetchone()
        ):
            raise HTTPException(401, "Sign in again.")
        salt, expected = user["verifier"].split(":")
        if not secrets.compare_digest(derive(old, salt), expected):
            raise HTTPException(403, "Check your current password.")
        if old == new:
            raise HTTPException(422, "Choose a different password.")
        salt = secrets.token_hex(16)
        db.execute(
            "update vt_users set verifier=%s where id=%s",
            (salt + ":" + derive(new, salt), u["id"]),
        )
        db.execute("delete from vt_sessions where uid=%s", (u["id"],))
        return issue(db, user, response)
