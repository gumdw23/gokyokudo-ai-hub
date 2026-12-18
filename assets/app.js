(function () {
  "use strict";

  let dashboardData = window.GOKYOKUDO_DASHBOARD_DATA || null;

  const RED_KEYWORDS = [
    "봉인",
    "금지",
    "미열람",
    "열람 금지",
    "대기",
    "실패",
    "반쯤 풀림",
    "직접 수행",
    "직접 승인",
    "불일치",
    "0/1,978",
    "0회 조회",
    "무단 수정",
    "변형 금지",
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
    "분모 병기 필수",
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
        html = html.replace(/\*\*([^*]+)\*\*/g, (_, inner) => {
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
        <h3>2.4 신규 연구 인계 기록 (Substantive Handoffs)</h3>
        <div class="table-caption"><strong>Table 6.</strong> 최근 등록된 실질 연구 인계 내역 (${substantiveHandoffs.length}건)</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:12%;">작성 AI</th>
                <th style="width:20%;">대상 프로젝트</th>
                <th style="width:38%;">요약 및 근거</th>
                <th style="width:30%;">다음 조치 및 한계</th>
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
        <h3>2.4 신규 연구 인계 기록</h3>
        <p class="muted-note">현재 공유 인계 대기열에 미반영 신규 연구 인계가 없습니다 (상단 Table 3–5가 최신 합의 사실임).</p>`;

    container.innerHTML = `
      <section id="sec-roles" class="doc-section">
        <h2>1. AI 역할 및 유동적 업무 분담</h2>

        <h3>1.1 플랫폼별 기준 모델 및 핵심 역량</h3>
        <div class="table-caption"><strong>Table 1.</strong> 3대 AI 플랫폼 기준 모델 라인업 및 역할 특성 (${escapeHtml(d.agent_roles?.baseline_date || "-")} 기준)</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:21%;">플랫폼</th>
                <th style="width:20%;">기준 모델</th>
                <th style="width:59%;">핵심 역량 및 실행 기반</th>
              </tr>
            </thead>
            <tbody>${table1Rows}</tbody>
          </table>
        </div>

        <h3>1.2 대학원 9대 연구·개발 업무별 역할 배정</h3>
        <div class="table-caption"><strong>Table 2.</strong> 업무별 주담당(1순위)·보조담당(2순위) 및 정본 보관 연계 기준</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:17%;">업무 영역</th>
                <th style="width:35%;">주담당 (1순위)</th>
                <th style="width:22%;">보조·협업 (2순위)</th>
                <th style="width:26%;">정본·보관 기준</th>
              </tr>
            </thead>
            <tbody>${table2Rows}</tbody>
          </table>
        </div>

        <h3>1.3 유동적 재조정 원칙 및 변경 이력</h3>
        <div class="note-block">
          <ul class="note-list">
            ${fluidRules.map((r) => `<li>${formatAcademicText(r)}</li>`).join("")}
          </ul>
          <p><strong>변경 이력:</strong></p>
          <ul class="note-list">
            ${revisionLog.map((r) => `<li>${formatAcademicText(r)}</li>`).join("")}
          </ul>
        </div>
      </section>

      <section id="sec-facts" class="doc-section">
        <h2>2. 3대 AI 공유 사실 기록부</h2>

        <h3>2.1 연구·계산 확정 사실 및 봉인 현황</h3>
        <div class="table-caption"><strong>Table 3.</strong> 프로젝트별 검증된 정량 결과, 봉인 상태 및 금지 사항</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:20%;">과제 / 항목</th>
                <th style="width:13%;">상태</th>
                <th style="width:33%;">확정 사실 및 정량 근거</th>
                <th style="width:34%;">주의 및 금지 사항</th>
              </tr>
            </thead>
            <tbody>${table3Rows}</tbody>
          </table>
        </div>

        <h3>2.2 실험실 실측·합성 대기 항목</h3>
        <div class="table-caption"><strong>Table 4.</strong> 계산으로 대체할 수 없는 실험실 실측 및 문헌 확보 대기 목록</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:14%;">구분</th>
                <th style="width:22%;">대상 항목</th>
                <th style="width:48%;">세부 조건 및 확인 내용</th>
                <th style="width:16%;">상태</th>
              </tr>
            </thead>
            <tbody>${table4Rows}</tbody>
          </table>
        </div>

        <h3>2.3 데이터·코드·수치 기록 공통 원칙</h3>
        <div class="table-caption"><strong>Table 5.</strong> 3대 AI 간 공유되는 저장소·무결성 불변 규칙</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:22%;">구분</th>
                <th style="width:78%;">공유 원칙</th>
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
      showStatus("로컬 file:// 환경에서는 내장 데이터 번들을 표시합니다. 최신화 후 페이지를 새로고침하십시오.");
      return;
    }
    try {
      showStatus("최신 JSON 데이터를 불러오는 중...");
      const resp = await fetch(`./data/dashboard_data.json?t=${Date.now()}`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      dashboardData = await resp.json();
      renderDocument();
      showStatus(`갱신 완료 (${formatKstDateTime(dashboardData.synced_at)})`);
    } catch (err) {
      showStatus(`갱신 실패: ${err.message}`);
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
