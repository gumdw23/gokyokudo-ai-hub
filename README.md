# Gokyokudo Cross-AI Shared Context Hub

ChatGPT · Claude · Google Antigravity(Gemini) 3개 AI가 Google Drive 공유 컨텍스트(`GOKYOKUDO_PROJECT_VAULT/00_SYSTEM/SHARED_CONTEXT_CANDIDATE_20261130`) 위에서 협업할 때 **각 AI의 역량 프로필, 대학원 9대 업무 유동적 역할 분담표, 공유 인계 로그(`HANDOFF_INBOX`), 통합 프로젝트 색인(`PROJECT_INDEX.json`), 프로토콜 원문**을 한눈에 조회할 수 있는 GitHub Pages 대시보드입니다.

- **라이브 대시보드:** https://gumdw23.github.io/gokyokudo-ai-hub/
- **로컬 PC 절대경로/계정명 비식별화:** `sync_dashboard.py`가 빌드 시 `C:\Users\<account>`, `G:\내 드라이브`, 개인 이메일 등을 `<LOCAL_PC>`, `<GDRIVE>` 등으로 자동 치환하고 검증합니다.

## 최신화 (Sync) 방법

Google Drive의 `AGENT_ROLES.md`, 프로토콜 문서, 또는 `HANDOFF_INBOX`가 변경되면 로컬 PC에서 아래 명령을 실행하세요.

```powershell
python -X utf8 -B "C:\Users\rkddn\Documents\Gokyokudo\gokyokudo-ai-hub\sync_dashboard.py" --push
```

또는 탐색기에서 `sync_dashboard.cmd`를 더블클릭하면 자동으로 Google Drive 공유 컨텍스트를 읽어 JSON/JS 데이터를 갱신하고 GitHub `main` 브랜치로 푸시합니다.
