from pathlib import Path
from uuid import uuid4

from scripts.trace_audit import audit


def report(cid, decision=None, shift="a"):
    return f"""Venturo Tech | Shift report
2026-12-17T13:00:00.000Z  /  {decision or uuid4()}
Vision • 10 samples
Triage • scene change (change threshold 18%).
Why • 19% changed.
Route • Queue human inspection
shift-{shift} • Awaiting review
Review • 412 ms · conversation_create (20 ms) → context_search (35 ms) → conversation_add_message (38 ms) · 83 NVIDIA tokens · Queue human inspection · {cid} ·
Meko • Conversation {cid} · 2 prior matches. No confirmed write.
NVIDIA • Private note
"""


def test_distinct_decisions_and_conversations():
    d = uuid4()
    rows = [
        report("first", d),
        report("next", d),
        report("first"),
        report("offline-fixture"),
        report("empty").replace("context_search", "other"),
    ]
    count, text = audit(rows)
    assert count == 1
    assert "Private note" not in text
    assert "9 more" in text
    assert audit([report("new").replace("2 prior matches", "1 prior match")])[0] == 1
    count, text = audit(
        [report(str(i), shift="a" if i % 2 else "b") for i in range(10)]
    )
    assert count == 10
    assert "Check each ID" in text
    assert "Shift A 5" in text and "Shift B 5" in text


def test_local_only_report_is_not_live_evidence():
    data = (
        Path(__file__).resolve().parents[2] / "docs/contextcon/timed-shift.txt"
    ).read_text()
    count, text = audit([data])
    assert count == 0
    assert "10 more" in text


def test_direct_search_and_legacy_trace_ids_are_deduplicated():
    old = report("existing")
    new = report("new").replace("context_search", "memory_search")
    assert audit([new])[0] == 0
    confirmed = new.replace(
        "message (38 ms)", "message (38 ms) → conversation_get (41 ms)"
    )
    assert audit([old, confirmed, confirmed])[0] == 2
