(function () {
  "use strict";

  let dashboardData = window.GOKYOKUDO_DASHBOARD_DATA || null;

  const RED_KEYWORDS = [
    "봉인",
    "금지",
    "미열람",
    "열람 금지",
    "안 봤음",
    "0회 조회",
    "돌리지 말 것",
    "대기",
    "실패",
    "반쯤 풀림",
    "반쯤 풀린다",
    "직접 수행",
    "직접 승인",
    "사람이 직접 확인",
    "불일치",
    "0/1,978",
    "건드리지 않는다",
    "두지 않는다",
    "고치거나 옮기지 않는다",
    "암산 금지",
  ];

  const BLUE_KEYWORDS = [
    "google antigravity",
    "antigravity",
    "claude",
    "chatgpt",
    "gemini notebook",
    "p = 0",
    "60/60",
    "3/3 유지",
    "진행 중",
    "수소결합 받개",
    "분모를 같이 적는다",
    "분모 병기",
    "실제 실험 날짜",
    "실제 실험일자",
  ];

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function stripEmojis(str) {
    return String(str ?? "").replace(
      /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u2B50\u2B55\u26D4\u26A0\uFE0F]/gu,
      ""
    );
  }

  function classifyEmphasis(boldContent) {
    const lower = boldContent.toLowerCase();
    if (RED_KEYWORDS.some((kw) => lower.includes(kw))) {
      return "em-red";
    }
    if (BLUE_KEYWORDS.some((kw) => lower.includes(kw))) {
      return "em-blue";
    }
    return "";
  }

  function formatAcademicText(text) {
    const cleaned = stripEmojis(text);
    const parts = cleaned.split(/<br\s*\/?>/gi);

    return parts
      .map((part) => {
        let html = escapeHtml(part);
        // Inline code
        html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
        // Bold with semantic academic emphasis (blue or red text only, else neutral strong)
        html = html.replace(/\*\*(.+?)\*\*/g, (_, inner) => {
          const cls = classifyEmphasis(inner);
          if (cls) {
            return `<strong class="${cls}">${inner}</strong>`;
          }
          return `<strong>${inner}</strong>`;
        });
        // Italic
        html = html.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:]|$)/g, "$1<em>$2</em>");
        // URLs
        html = html.replace(
          /(https?:\/\/[^\s<)"']+)/g,
          '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
        );
        return html;
      })
      .join("<br />");
  }

  function formatKstDateTime(iso) {
    if (!iso) return "-";
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      const y = d.toLocaleString("en-CA", { timeZone: "Asia/Seoul", year: "numeric" });
      const m = d.toLocaleString("en-CA", { timeZone: "Asia/Seoul", month: "2-digit" });
      const day = d.toLocaleString("en-CA", { timeZone: "Asia/Seoul", day: "2-digit" });
      const hm = d.toLocaleString("en-GB", {
        timeZone: "Asia/Seoul",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      return `${y}-${m}-${day} ${hm} KST`;
    } catch {
      return String(iso);
    }
  }

  function showStatus(msg) {
    const el = document.getElementById("status-line");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function renderDocument() {
    const d = dashboardData;
    const container = document.getElementById("doc-body");
    if (!d || !container) return;

    document.getElementById("meta-roles-date").textContent = d.agent_roles?.baseline_date || "-";
    document.getElementById("meta-facts-date").textContent = d.shared_facts?.facts_baseline_date || "-";
    document.getElementById("meta-synced-at").textContent = formatKstDateTime(d.synced_at);

    const linkGithub = document.getElementById("link-github");
    if (linkGithub && d.repo_url) linkGithub.href = d.repo_url;

    const platforms = d.agent_roles?.platforms || [];
    const workflows = d.agent_roles?.workflows || [];
    const fluidRules = d.agent_roles?.fluid_rules || [];
    const revisionLog = d.agent_roles?.revision_log || [];

    const researchFacts = d.shared_facts?.research_facts || [];
    const pendingWetlab = d.shared_facts?.pending_wetlab || [];
    const sharedInvariants = d.shared_facts?.shared_invariants || [];
    const substantiveHandoffs = d.substantive_handoffs || [];

    const table1Rows = platforms
      .map(
        (pl) => `
        <tr>
          <td>${formatAcademicText(pl.platform)}</td>
          <td>${formatAcademicText(pl.models)}</td>
          <td>${formatAcademicText(pl.strengths)}</td>
        </tr>`
      )
      .join("");

    const table2Rows = workflows
      .map(
        (wf) => `
        <tr>
          <td>${formatAcademicText(wf.task)}</td>
          <td>${formatAcademicText(wf.primary)}</td>
          <td>${formatAcademicText(wf.secondary)}</td>
          <td>${formatAcademicText(wf.vault_rule)}</td>
        </tr>`
      )
      .join("");

    const table3Rows = researchFacts
      .map(
        (rf) => `
        <tr>
          <td>${formatAcademicText(rf.topic)}</td>
          <td>${formatAcademicText(rf.status)}</td>
          <td>${formatAcademicText(rf.evidence)}</td>
          <td>${formatAcademicText(rf.caution)}</td>
        </tr>`
      )
      .join("");

    const table4Rows = pendingWetlab
      .map(
        (pw) => `
        <tr>
          <td>${formatAcademicText(pw.category)}</td>
          <td>${formatAcademicText(pw.item)}</td>
          <td>${formatAcademicText(pw.details)}</td>
          <td>${formatAcademicText(pw.status)}</td>
        </tr>`
      )
      .join("");

    const table5Rows = sharedInvariants
      .map(
        (inv) => `
        <tr>
          <td><strong>${formatAcademicText(inv.category)}</strong></td>
          <td>${formatAcademicText(inv.rule)}</td>
        </tr>`
      )
      .join("");

    const handoffsHtml = substantiveHandoffs.length
      ? `
        <h3>2.4 새로 넘어온 연구 인계</h3>
        <div class="table-caption"><strong>표 6.</strong> 새로 등록된 연구 인계 (${substantiveHandoffs.length}건)</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:12%;">작성 AI</th>
                <th style="width:20%;">대상 과제</th>
                <th style="width:38%;">내용과 근거</th>
                <th style="width:30%;">다음 할 일 / 한계</th>
              </tr>
            </thead>
            <tbody>
              ${substantiveHandoffs
                .map((h) => {
                  const p = h.payload || {};
                  const ev = Array.isArray(p.evidence) ? p.evidence.map((x) => `• ${formatAcademicText(x)}`).join("<br />") : "";
                  return `
                    <tr>
                      <td><strong class="em-blue">${escapeHtml(p.author || "-")}</strong><br /><code>${escapeHtml(h.state || "")}</code></td>
                      <td><code>${escapeHtml(p.project_id || "-")}</code><br /><span>${formatKstDateTime(h.received_at)}</span></td>
                      <td>${formatAcademicText(p.summary || "")}${ev ? `<br />${ev}` : ""}</td>
                      <td>${formatAcademicText(p.next_action || "-")}<br /><span class="muted-note">한계: ${formatAcademicText(p.limitations || "-")}</span></td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>`
      : `
        <h3>2.4 새로 넘어온 연구 인계</h3>
        <p class="muted-note">아직 본문에 합치지 않은 새 연구 인계는 없다.</p>`;

    container.innerHTML = `
      <section id="sec-roles" class="doc-section">
        <h2>1. AI 역할 분담</h2>

        <h3>1.1 세 AI의 특징과 쓰는 모델</h3>
        <div class="table-caption"><strong>표 1.</strong> 현재 쓰는 모델과 잘하는 일 (${escapeHtml(d.agent_roles?.baseline_date || "-")} 기준)</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:21%;">도구</th>
                <th style="width:20%;">현재 모델</th>
                <th style="width:59%;">잘하는 일과 연결된 환경</th>
              </tr>
            </thead>
            <tbody>${table1Rows}</tbody>
          </table>
        </div>

        <h3>1.2 연구실 업무별 담당</h3>
        <div class="table-caption"><strong>표 2.</strong> 아홉 가지 업무별 주담당·보조와 파일 두는 곳</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:17%;">업무</th>
                <th style="width:35%;">주로 맡길 곳</th>
                <th style="width:22%;">보조</th>
                <th style="width:26%;">파일 두는 곳 / 주의할 점</th>
              </tr>
            </thead>
            <tbody>${table2Rows}</tbody>
          </table>
        </div>

        <h3>1.3 역할 조정 원칙과 기록</h3>
        <div class="note-block">
          <ul class="note-list">
            ${fluidRules.map((r) => `<li>${formatAcademicText(r)}</li>`).join("")}
          </ul>
          <p><strong>변경 기록:</strong></p>
          <ul class="note-list">
            ${revisionLog.map((r) => `<li>${formatAcademicText(r)}</li>`).join("")}
          </ul>
        </div>
      </section>

      <section id="sec-facts" class="doc-section">
        <h2>2. 공유 사실</h2>

        <h3>2.1 끝난 계산과 봉인 상태</h3>
        <div class="table-caption"><strong>표 3.</strong> 과제별 현재 상태, 확인된 사실, 주의할 점</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:20%;">과제</th>
                <th style="width:13%;">상태</th>
                <th style="width:33%;">확인된 사실</th>
                <th style="width:34%;">하지 말 것 / 주의</th>
              </tr>
            </thead>
            <tbody>${table3Rows}</tbody>
          </table>
        </div>

        <h3>2.2 직접 실험·확인해야 하는 일</h3>
        <div class="table-caption"><strong>표 4.</strong> 계산이 아니라 실험실에서 직접 재거나 구해야 하는 항목</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:14%;">종류</th>
                <th style="width:22%;">항목</th>
                <th style="width:48%;">조건 / 내용</th>
                <th style="width:16%;">상태</th>
              </tr>
            </thead>
            <tbody>${table4Rows}</tbody>
          </table>
        </div>

        <h3>2.3 파일·코드·숫자 적는 규칙</h3>
        <div class="table-caption"><strong>표 5.</strong> 세 AI가 공통으로 지키는 보관·기록 규칙</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:22%;">항목</th>
                <th style="width:78%;">지켜야 할 내용</th>
              </tr>
            </thead>
            <tbody>${table5Rows}</tbody>
          </table>
        </div>

        ${handoffsHtml}
      </section>
    `;
  }

  async function refreshLive() {
    if (window.location.protocol === "file:") {
      showStatus("로컬 파일(file://)로 열려 있어 저장된 데이터를 보여주고 있습니다. 반영 후 새로고침하세요.");
      return;
    }
    try {
      showStatus("새 데이터를 불러오는 중...");
      const resp = await fetch(`./data/dashboard_data.json?t=${Date.now()}`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      dashboardData = await resp.json();
      renderDocument();
      showStatus(`불러옴 (${formatKstDateTime(dashboardData.synced_at)})`);
    } catch (err) {
      showStatus(`불러오기 실패: ${err.message}`);
    }
  }

  function init() {
    const btnRefresh = document.getElementById("btn-refresh");
    if (btnRefresh) btnRefresh.addEventListener("click", refreshLive);

    if (dashboardData) {
      renderDocument();
    } else if (window.location.protocol !== "file:") {
      refreshLive();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
