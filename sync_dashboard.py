from __future__ import annotations

import argparse
import datetime
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

VAULT_ROOT = Path(r"G:\내 드라이브\GOKYOKUDO_PROJECT_VAULT")
SHARED_CONTEXT_ROOT = VAULT_ROOT / "00_SYSTEM" / "SHARED_CONTEXT_CANDIDATE_20261130"
REPO_ROOT = Path(__file__).resolve().parent
DATA_DIR = REPO_ROOT / "data"

REPO_URL = "https://github.com/gumdw23/gokyokudo-ai-hub"
PAGES_URL = "https://gumdw23.github.io/gokyokudo-ai-hub/"

KST = datetime.timezone(datetime.timedelta(hours=9))

WIN_USER_RE = re.compile(r"[Cc]:(?:\\\\|\\|/)+Users(?:\\\\|\\|/)+[^\\/\s\"'`<>|]+")
GDRIVE_RE = re.compile(r"[Gg]:(?:\\\\|\\|/)+내 드라이브")
EMAIL_RE = re.compile(r"rkddnals23@gmail\.com", re.IGNORECASE)
USER_RE = re.compile(r"rkddn", re.IGNORECASE)
BACKSLASH_AFTER_TOKEN_RE = re.compile(r"(<(?:LOCAL_PC|GDRIVE)>[^\s\"'`<>|]*)")

SYNTHETIC_SUMMARY_PREFIXES = (
    "[SYNTHETIC_",
    "CONNECTION TEST",
    "[ROLE_ROUTING_UPDATE]",
    "[DASHBOARD_SYNC_INIT]",
    "[DASHBOARD_",
)


def sanitize_str(text: str) -> str:
    """Redact local PC account absolute paths and personal email/username."""
    s = WIN_USER_RE.sub("<LOCAL_PC>", text)
    s = GDRIVE_RE.sub("<GDRIVE>", s)
    s = BACKSLASH_AFTER_TOKEN_RE.sub(lambda m: m.group(1).replace("\\", "/"), s)
    s = EMAIL_RE.sub("<USER_EMAIL>", s)
    s = USER_RE.sub("<USER>", s)
    return s


def sanitize_value(obj: Any) -> Any:
    """Recursively sanitize strings inside dicts/lists."""
    if isinstance(obj, str):
        return sanitize_str(obj)
    if isinstance(obj, list):
        return [sanitize_value(v) for v in obj]
    if isinstance(obj, dict):
        return {sanitize_str(str(k)): sanitize_value(v) for k, v in obj.items()}
    return obj


def assert_redacted(raw_json: str) -> None:
    """Abort if any local PC path or personal username remains."""
    lowered = raw_json.lower()
    forbidden = ("rkddn", "c:\\users", "c:/users", "c:\\\\users", "내 드라이브")
    hits = [token for token in forbidden if token in lowered]
    if hits:
        raise RuntimeError(f"Redaction assertion failed; forbidden tokens remain: {hits}")


def parse_markdown_table(lines: list[str]) -> list[list[str]]:
    """Parse consecutive markdown pipe-table lines into cell rows (excluding header/separator)."""
    table_lines = [ln.strip() for ln in lines if ln.strip().startswith("|")]
    if len(table_lines) < 3:
        return []
    rows: list[list[str]] = []
    for idx, ln in enumerate(table_lines):
        if idx in (0, 1):
            continue
        inner = ln.strip("|")
        cells = [c.strip() for c in inner.split("|")]
        rows.append(cells)
    return rows


def extract_section(text: str, heading_prefix: str) -> list[str]:
    """Return lines belonging to a ## section until the next ## section."""
    lines = text.splitlines()
    collecting = False
    out: list[str] = []
    for ln in lines:
        if ln.startswith("## "):
            if collecting:
                break
            if ln.startswith(heading_prefix):
                collecting = True
                continue
        elif collecting:
            out.append(ln)
    return out


def extract_subsection(lines: list[str], subheading_prefix: str) -> list[str]:
    """Return lines belonging to a ### subsection until the next ### subsection."""
    collecting = False
    out: list[str] = []
    for ln in lines:
        if ln.startswith("### "):
            if collecting:
                break
            if ln.startswith(subheading_prefix):
                collecting = True
                continue
        elif collecting:
            out.append(ln)
    return out


def parse_agent_roles(md_text: str) -> dict[str, Any]:
    """Dynamically parse AGENT_ROLES.md into structured dashboard sections."""
    m_date = re.search(r"기준일\s*\(Baseline Date\)\*\*:\s*`([^`]+)`", md_text)
    baseline_date = m_date.group(1).strip() if m_date else "unknown"

    sec1 = extract_section(md_text, "## 1.")
    sub_a = extract_subsection(sec1, "### A.")
    sub_b = extract_subsection(sec1, "### B.")

    invariant_rules = [
        re.sub(r"^\d+\.\s*", "", ln.strip())
        for ln in sub_a
        if re.match(r"^\d+\.\s+", ln.strip())
    ]
    fluid_rules = [
        re.sub(r"^-\s*", "", ln.strip())
        for ln in sub_b
        if ln.strip().startswith("- ")
    ]

    sec2 = extract_section(md_text, "## 2.")
    platforms = []
    for row in parse_markdown_table(sec2):
        if len(row) >= 3:
            platforms.append(
                {
                    "platform": row[0],
                    "models": row[1],
                    "strengths": row[2],
                }
            )

    sec3 = extract_section(md_text, "## 3.")
    workflows = []
    for row in parse_markdown_table(sec3):
        if len(row) >= 4:
            workflows.append(
                {
                    "task": row[0],
                    "primary": row[1],
                    "secondary": row[2],
                    "vault_rule": row[3],
                }
            )

    sec5 = extract_section(md_text, "## 5.")
    revision_log = [
        re.sub(r"^-\s*", "", ln.strip())
        for ln in sec5
        if ln.strip().startswith("- ")
    ]

    return {
        "baseline_date": baseline_date,
        "platforms": platforms,
        "workflows": workflows,
        "invariant_rules": invariant_rules,
        "fluid_rules": fluid_rules,
        "revision_log": revision_log,
    }


def parse_shared_facts(md_text: str) -> dict[str, Any]:
    """Dynamically parse SHARED_FACTS.md into structured fact tables."""
    m_date = re.search(r"기준일\s*\(Baseline Date\)\*\*:\s*`([^`]+)`", md_text)
    facts_baseline_date = m_date.group(1).strip() if m_date else "unknown"

    sec1 = extract_section(md_text, "## 1.")
    research_facts = []
    for row in parse_markdown_table(sec1):
        if len(row) >= 4:
            research_facts.append(
                {
                    "topic": row[0],
                    "status": row[1],
                    "evidence": row[2],
                    "caution": row[3],
                }
            )

    sec2 = extract_section(md_text, "## 2.")
    pending_wetlab = []
    for row in parse_markdown_table(sec2):
        if len(row) >= 4:
            pending_wetlab.append(
                {
                    "category": row[0],
                    "item": row[1],
                    "details": row[2],
                    "status": row[3],
                }
            )

    sec3 = extract_section(md_text, "## 3.")
    shared_invariants = []
    for row in parse_markdown_table(sec3):
        if len(row) >= 2:
            shared_invariants.append(
                {
                    "category": row[0],
                    "rule": row[1],
                }
            )

    return {
        "facts_baseline_date": facts_baseline_date,
        "research_facts": research_facts,
        "pending_wetlab": pending_wetlab,
        "shared_invariants": shared_invariants,
    }


def is_substantive_handoff(item: dict[str, Any]) -> bool:
    """Filter out synthetic connection tests and plumbing/sync test receipts."""
    summary = str(item.get("payload", {}).get("summary", "")).strip()
    if not summary or summary == "TEST ONLY":
        return False
    upper = summary.upper()
    return not any(upper.startswith(prefix) for prefix in SYNTHETIC_SUMMARY_PREFIXES)


def load_substantive_handoffs() -> list[dict[str, Any]]:
    inbox = SHARED_CONTEXT_ROOT / "HANDOFF_INBOX"
    items: list[dict[str, Any]] = []
    if not inbox.is_dir():
        return items
    for fp in sorted(inbox.glob("*.json")):
        try:
            data = json.loads(fp.read_text(encoding="utf-8-sig"))
            if is_substantive_handoff(data):
                items.append(data)
        except (OSError, ValueError):
            continue
    items.sort(key=lambda x: str(x.get("received_at", "")), reverse=True)
    return items


def build_payload() -> dict[str, Any]:
    if not SHARED_CONTEXT_ROOT.is_dir():
        raise RuntimeError(f"Shared context directory unavailable: {SHARED_CONTEXT_ROOT}")

    roles_path = SHARED_CONTEXT_ROOT / "AGENT_ROLES.md"
    if not roles_path.is_file():
        raise RuntimeError(f"AGENT_ROLES.md missing: {roles_path}")
    roles_md = roles_path.read_text(encoding="utf-8-sig")

    facts_path = SHARED_CONTEXT_ROOT / "SHARED_FACTS.md"
    if not facts_path.is_file():
        raise RuntimeError(f"SHARED_FACTS.md missing: {facts_path}")
    facts_md = facts_path.read_text(encoding="utf-8-sig")

    agent_roles = parse_agent_roles(roles_md)
    shared_facts = parse_shared_facts(facts_md)
    substantive_handoffs = load_substantive_handoffs()

    now_kst = datetime.datetime.now(KST).isoformat(timespec="seconds")

    payload: dict[str, Any] = {
        "schema": "gokyokudo.ai_hub.academic_spec.v2",
        "synced_at": now_kst,
        "repo_url": REPO_URL,
        "pages_url": PAGES_URL,
        "agent_roles": agent_roles,
        "shared_facts": shared_facts,
        "substantive_handoffs": substantive_handoffs,
    }
    return sanitize_value(payload)


def write_outputs(payload: dict[str, Any]) -> None:
    raw_json = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    assert_redacted(raw_json)

    js_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    assert_redacted(js_json)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "dashboard_data.json").write_text(raw_json, encoding="utf-8")
    (DATA_DIR / "dashboard_data.js").write_text(
        f"window.GOKYOKUDO_DASHBOARD_DATA = {js_json};\n", encoding="utf-8"
    )

    index_path = REPO_ROOT / "index.html"
    if index_path.is_file():
        ver = datetime.datetime.now(KST).strftime("%Y%m%d%H%M%S")
        html_text = index_path.read_text(encoding="utf-8")
        html_text = re.sub(
            r'(\./assets/styles\.css)(?:\?v=[^"\']*)?',
            rf"\1?v={ver}",
            html_text,
        )
        html_text = re.sub(
            r'(\./data/dashboard_data\.js)(?:\?v=[^"\']*)?',
            rf"\1?v={ver}",
            html_text,
        )
        html_text = re.sub(
            r'(\./assets/app\.js)(?:\?v=[^"\']*)?',
            rf"\1?v={ver}",
            html_text,
        )
        index_path.write_text(html_text, encoding="utf-8")


def run_git(args: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", "-C", str(REPO_ROOT), *args],
        text=True,
        encoding="utf-8",
        capture_output=True,
        check=check,
    )


def git_commit_and_push(message: str | None) -> None:
    status = run_git(["status", "--porcelain"]).stdout.strip()
    if not status:
        print("Dashboard already up to date — nothing to push.")
        return
    remotes = run_git(["remote"]).stdout.splitlines()
    if "origin" not in remotes:
        raise RuntimeError("Git remote 'origin' is not configured yet.")
    now_label = datetime.datetime.now(KST).strftime("%Y-%m-%d %H:%M KST")
    commit_msg = message.strip() if message and message.strip() else (
        f"chore(sync): update academic roles & shared facts ({now_label})"
    )
    run_git(["add", "-A"])
    commit_res = run_git(["commit", "-m", commit_msg])
    print(commit_res.stdout.strip())
    push_res = run_git(["push", "origin", "main"])
    if push_res.stdout.strip():
        print(push_res.stdout.strip())
    if push_res.stderr.strip():
        print(push_res.stderr.strip())
    print(f"Synced and pushed to {REPO_URL} (Pages: {PAGES_URL})")


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync Google Drive AI Roles & Shared Facts to GitHub Pages.")
    parser.add_argument("--push", action="store_true", help="Commit and push changes to origin/main if modified.")
    parser.add_argument("-m", "--message", default=None, help="Optional custom git commit message.")
    args = parser.parse_args()

    payload = build_payload()
    write_outputs(payload)
    print(
        f"Generated lean academic data at {payload['synced_at']}: "
        f"{len(payload['agent_roles']['workflows'])} workflows, "
        f"{len(payload['shared_facts']['research_facts'])} research facts, "
        f"{len(payload['shared_facts']['pending_wetlab'])} wetlab items, "
        f"{len(payload['substantive_handoffs'])} substantive handoffs."
    )

    if args.push:
        git_commit_and_push(args.message)
    return 0


if __name__ == "__main__":
    sys.exit(main())
