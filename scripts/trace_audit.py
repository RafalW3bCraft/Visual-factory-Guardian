"""Preflight Venturo Tech shift exports locally. No credentials or network access."""

import argparse
import re
from pathlib import Path

HEADER = re.compile(r"^\d{4}-\d\d-\d\dT[\d:.]+Z  /  ([a-f0-9-]{36})$", re.MULTILINE)
CONVERSATION = re.compile(
    r"^Meko • Conversation ([A-Za-z0-9._:-]{1,150}) · (\d+) prior match(?:es)?\. (Outcome saved|No confirmed write)\.$",
    re.MULTILINE,
)
TURN = re.compile(
    r"^Review • (\d+) ms · conversation_create \(\d+ ms\) → (?:context_search \(\d+ ms\) → conversation_add_message \(\d+ ms\)|memory_search \(\d+ ms\) → conversation_add_message \(\d+ ms\) → conversation_get \(\d+ ms\))(?: → memory_add \(\d+ ms\))? · (\d+ NVIDIA tokens|Token count unavailable) · (Queue human inspection|Check camera quality|Log for routine review) · ([A-Za-z0-9._:-]{1,150}) ·",
    re.MULTILINE,
)


def audit(reports):
    decisions, conversations = set(), set()
    rows = []
    a_count = 0
    for report in reports:
        if not report.startswith("Venturo Tech | Shift report"):
            continue
        parts = HEADER.split(report)
        for did, block in zip(parts[1::2], parts[2::2], strict=True):
            # Never copy free-form model output or user input into the index.
            block = block.partition("\nNVIDIA • ")[0]
            context = CONVERSATION.search(block)
            shift = re.search(r"^shift-([ab]) • ", block, re.MULTILINE)
            if not context or not shift or did in decisions:
                continue
            cid, matches, write = context.groups()
            if cid in conversations or cid.startswith("offline-"):
                continue
            turns = [t for t in TURN.finditer(block) if t[4] == cid]
            if not turns:
                continue
            saved = write == "Outcome saved"
            if saved and not any("memory_add" in t[0] for t in turns):
                continue
            decisions.add(did)
            conversations.add(cid)
            a_count += int(shift[1] == "a")
            rows.append(
                f"| `{did}` | `{cid}` | {shift[1].upper()} | {turns[-1][3]} | {matches} | {'Yes' if saved else 'No'} | {sum(int(t[1]) for t in turns)} |"
            )
    n = len(rows)
    summary = [
        "# Venturo Tech · Decision trace review",
        "",
        f"Found {n} distinct decision and conversation pairs with recorded search and message calls. Shift A {a_count} · Shift B {n - a_count}.",
        "",
        f"Collect {10 - n} more distinct traces to reach ten."
        if n < 10
        else "Check each ID in the Meko portal before using the report.",
        "",
        "This local check reads exported text. It cannot authenticate provider responses or establish that a retrieved label caused an outcome. Verify the timestamps, tool history, approved writes and handoff in the portal. Keep the original shift reports for explanations and token details.",
        "",
        "| Decision | Conversation | Shift | Last route | Matches | Write recorded | Review time in ms |",
        "| --- | --- | --- | --- | ---: | --- | ---: |",
    ]
    return n, "\n".join(summary + rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reports", nargs="+", type=Path)
    args = parser.parse_args()
    count, output = audit(path.read_text(encoding="utf-8") for path in args.reports)
    print(output)
    raise SystemExit(0 if count >= 10 else 1)
