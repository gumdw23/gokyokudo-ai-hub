from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

VAULT_ROOT = Path(r"G:\내 드라이브\GOKYOKUDO_PROJECT_VAULT")
SHARED_CONTEXT_ROOT = VAULT_ROOT / "00_SYSTEM" / "SHARED_CONTEXT_CANDIDATE_20261130"
ART_ROOT = Path(r"G:\내 드라이브\ART")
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

    # Section 1: Rebalancing policy & checklist
    sec1 = extract_section(md_text, "## 1.")
    sub_a = extract_subsection(sec1, "### A.")
    sub_b = extract_subsection(sec1, "### B.")
    sub_c = extract_subsection(sec1, "### C.")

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
    checklist = [
        re.sub(r"^\d+\.\s*", "", ln.strip())
        for ln in sub_c
        if re.match(r"^\d+\.\s+", ln.strip())
    ]

    # Section 2: Platforms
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

    # Section 3: 9 Workflows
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

    # Section 4: Cross-AI pipeline
    sec4 = extract_section(md_text, "## 4.")
    handoff_pipeline = [
        re.sub(r"^\d+\.\s*", "", ln.strip())
        for ln in sec4
        if re.match(r"^\d+\.\s+", ln.strip())
    ]

    # Section 5: Revision Log
    sec5 = extract_section(md_text, "## 5.")
    revision_log = [
        re.sub(r"^-\s*", "", ln.strip())
        for ln in sec5
        if ln.strip().startswith("- ")
    ]

    return {
        "baseline_date": baseline_date,
        "rebalancing_policy": {
            "invariant_rules": invariant_rules,
            "fluid_rules": fluid_rules,
            "checklist": checklist,
        },
        "platforms": platforms,
        "workflows": workflows,
        "handoff_pipeline": handoff_pipeline,
        "revision_log": revision_log,
    }


def parse_home_table(home_path: Path) -> dict[str, dict[str, str]]:
    """Parse 00_HOME.md table for vault project titles, types, statuses, updated dates."""
    if not home_path.is_file():
        return {}
    text = home_path.read_text(encoding="utf-8-sig")
    out: dict[str, dict[str, str]] = {}
    for row in parse_markdown_table(text.splitlines()):
        if len(row) < 4:
            continue
        col0, kind, status, updated = row[0], row[1], row[2], row[3]
        m = re.search(r"\[\[01_PROJECTS/([^/|\]]+)/PROJECT\\?\|([^\]]+)\]\]", col0)
        if m:
            proj_id = m.group(1).strip()
            title = m.group(2).strip()
            out[f"vault:{proj_id}"] = {
                "title": title,
                "type": kind,
                "status": status,
                "updated": updated,
            }
    return out


def load_handoffs() -> list[dict[str, Any]]:
    inbox = SHARED_CONTEXT_ROOT / "HANDOFF_INBOX"
    items: list[dict[str, Any]] = []
    if not inbox.is_dir():
        return items
    for fp in sorted(inbox.glob("*.json")):
        try:
            data = json.loads(fp.read_text(encoding="utf-8-sig"))
            items.append(data)
        except (OSError, ValueError):
            continue
    items.sort(key=lambda x: str(x.get("received_at", "")), reverse=True)
    return items


def load_delegation_receipts() -> list[dict[str, Any]]:
    dr_dir = SHARED_CONTEXT_ROOT / "DELEGATION_RECEIPTS"
    items: list[dict[str, Any]] = []
    if not dr_dir.is_dir():
        return items
    for fp in sorted(dr_dir.glob("*.json")):
        try:
            raw = json.loads(fp.read_text(encoding="utf-8-sig"))
            items.append(
                {
                    "schema": raw.get("schema"),
                    "id": raw.get("id"),
                    "project_id": raw.get("project_id"),
                    "provider": raw.get("provider"),
                    "state": raw.get("state"),
                    "model_status": raw.get("model_status"),
                    "exit_code": raw.get("exit_code"),
                    "duration_seconds": raw.get("duration_seconds"),
                    "started_at": raw.get("started_at"),
                    "finished_at": raw.get("finished_at"),
                    "usage": raw.get("usage"),
                }
            )
        except (OSError, ValueError):
            continue
    items.sort(key=lambda x: str(x.get("started_at", "")), reverse=True)
    return items


def load_project_index() -> dict[str, Any]:
    idx_path = SHARED_CONTEXT_ROOT / "PROJECT_INDEX.json"
    if not idx_path.is_file():
        return {"generated_at": None, "connector_snapshot_at": None, "records": [], "kind_counts": {}}
    idx = json.loads(idx_path.read_text(encoding="utf-8-sig"))
    home_map = parse_home_table(VAULT_ROOT / "00_HOME.md")

    records = idx.get("records", [])
    kind_counts: dict[str, int] = {}
    for rec in records:
        k = str(rec.get("kind", "unknown"))
        kind_counts[k] = kind_counts.get(k, 0) + 1
        rid = rec.get("id")
        if rid in home_map:
            rec["home_meta"] = home_map[rid]

    return {
        "schema": idx.get("schema"),
        "generated_at": idx.get("generated_at"),
        "connector_snapshot_at": idx.get("connector_snapshot_at"),
        "warning": idx.get("warning"),
        "total_count": len(records),
        "kind_counts": dict(sorted(kind_counts.items())),
        "records": records,
    }


def count_art_folders() -> dict[str, Any]:
    targets = {
        "research_projects": ART_ROOT / "01. Research Projects",
        "papers": ART_ROOT / "02. Papers",
        "protocols": ART_ROOT / "03. Protocols",
        "research_ideas": ART_ROOT / "04. Research Ideas",
    }
    if not ART_ROOT.is_dir():
        return {"available": False, "counts": {k: 0 for k in targets}}
    counts: dict[str, int] = {}
    for k, p in targets.items():
        if p.is_dir():
            counts[k] = sum(1 for item in p.iterdir() if item.is_dir() and not item.name.startswith("."))
        else:
            counts[k] = 0
    return {"available": True, "counts": counts}


def load_protocol_docs() -> list[dict[str, Any]]:
    doc_names = [
        "AGENT_ROLES.md",
        "CORE_PROTOCOL.md",
        "GEMINI_HANDOFF.md",
        "CLAUDE_HANDOFF.md",
        "CHATGPT_HANDOFF.md",
        "SETUP_AND_STATUS.md",
    ]
    docs: list[dict[str, Any]] = []
    for name in doc_names:
        fp = SHARED_CONTEXT_ROOT / name
        if not fp.is_file():
            continue
        raw_bytes = fp.read_bytes()
        sha = hashlib.sha256(raw_bytes).hexdigest()
        text = raw_bytes.decode("utf-8-sig", errors="replace")
        docs.append(
            {
                "name": name,
                "path": f"<GDRIVE>/GOKYOKUDO_PROJECT_VAULT/00_SYSTEM/SHARED_CONTEXT_CANDIDATE_20261130/{name}",
                "sha256": sha,
                "bytes": len(raw_bytes),
                "content": text,
            }
        )
    return docs


def build_payload() -> dict[str, Any]:
    if not SHARED_CONTEXT_ROOT.is_dir():
        raise RuntimeError(f"Shared context directory unavailable: {SHARED_CONTEXT_ROOT}")

    roles_path = SHARED_CONTEXT_ROOT / "AGENT_ROLES.md"
    if not roles_path.is_file():
        raise RuntimeError(f"AGENT_ROLES.md missing: {roles_path}")
    roles_md = roles_path.read_text(encoding="utf-8-sig")

    agent_roles = parse_agent_roles(roles_md)
    handoffs = load_handoffs()
    delegation_receipts = load_delegation_receipts()
    project_index = load_project_index()
    art_archive = count_art_folders()
    protocol_docs = load_protocol_docs()

    author_counts: dict[str, int] = {}
    for h in handoffs:
        author = str(h.get("payload", {}).get("author", "Unknown"))
        author_counts[author] = author_counts.get(author, 0) + 1

    now_kst = datetime.datetime.now(KST).isoformat(timespec="seconds")

    payload: dict[str, Any] = {
        "schema": "gokyokudo.ai_hub.dashboard.v1",
        "synced_at": now_kst,
        "repo_url": REPO_URL,
        "pages_url": PAGES_URL,
        "agent_roles": agent_roles,
        "handoffs": {
            "total_count": len(handoffs),
            "author_counts": dict(sorted(author_counts.items())),
            "items": handoffs,
        },
        "delegation_receipts": {
            "total_count": len(delegation_receipts),
            "items": delegation_receipts,
        },
        "project_index": project_index,
        "art_archive": art_archive,
        "protocol_docs": protocol_docs,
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
        f"chore(sync): update shared context dashboard ({now_label})"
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
    parser = argparse.ArgumentParser(description="Sync Google Drive Shared Context to GitHub Pages dashboard.")
    parser.add_argument("--push", action="store_true", help="Commit and push changes to origin/main if modified.")
    parser.add_argument("-m", "--message", default=None, help="Optional custom git commit message.")
    args = parser.parse_args()

    payload = build_payload()
    write_outputs(payload)
    print(
        f"Generated dashboard data at {payload['synced_at']}: "
        f"{len(payload['agent_roles']['workflows'])} workflows, "
        f"{payload['handoffs']['total_count']} handoffs, "
        f"{payload['project_index']['total_count']} indexed records, "
        f"{len(payload['protocol_docs'])} protocol docs."
    )

    if args.push:
        git_commit_and_push(args.message)
    return 0


if __name__ == "__main__":
    sys.exit(main())
