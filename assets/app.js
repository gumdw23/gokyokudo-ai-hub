(function () {
  "use strict";

  const state = {
    data: window.GOKYOKUDO_DASHBOARD_DATA || null,
    activeTab: "overview",
    roleFilter: "all",
    roleSearch: "",
    handoffAuthor: "all",
    handoffSearch: "",
    projectKind: "all",
    projectSearch: "",
    includeLegacy: true,
    activeDoc: "AGENT_ROLES.md",
  };

  const VALID_TABS = new Set(["overview", "roles", "handoffs", "projects", "protocols"]);

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInlineMarkdown(text, highlightAgents) {
    const raw = String(text ?? "");
    const parts = raw.split(/<br\s*\/?>/gi);
    return parts
      .map((part) => {
        let html = escapeHtml(part);
        // Inline code
        html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
        // Bold
        html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
        // Italic (single asterisk not inside strong/tags)
        html = html.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:]|$)/g, "$1<em>$2</em>");
        // URLs (avoid trailing punctuation)
        html = html.replace(
          /(https?:\/\/[^\s<)"']+)/g,
          '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
        );
        if (highlightAgents) {
          html = html
            .replace(/\b(Antigravity|Gemini Notebook|Gemini)\b/g, '<span class="agent-badge agent-antigravity">$1</span>')
            .replace(/\b(Claude Code|Claude)\b/g, '<span class="agent-badge agent-claude">$1</span>')
            .replace(/\b(ChatGPT|Codex)\b/g, '<span class="agent-badge agent-chatgpt">$1</span>');
        }
        return html;
      })
      .join("<br />");
  }

  function formatIsoDate(iso) {
    if (!iso) return "-";
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleString("ko-KR", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }) + " KST";
    } catch {
      return String(iso);
    }
  }

  function getAuthorBadgeClass(author) {
    const a = String(author || "").toLowerCase();
    if (a.includes("claude")) return "agent-claude";
    if (a.includes("chatgpt") || a.includes("codex")) return "agent-chatgpt";
    return "agent-antigravity";
  }

  function getPlatformThemeClass(platformName) {
    const p = String(platformName || "").toLowerCase();
    if (p.includes("claude")) return "theme-claude";
    if (p.includes("chatgpt")) return "theme-chatgpt";
    return "theme-antigravity";
  }

  function showBanner(msg) {
    const el = document.getElementById("status-banner");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function hideBanner() {
    const el = document.getElementById("status-banner");
    if (!el) return;
    el.classList.add("hidden");
  }

  function copyText(text, btn) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = "복사됨 ✓";
        setTimeout(() => {
          btn.textContent = orig;
        }, 1400);
      }
    });
  }

  function renderHeaderAndKpis() {
    const d = state.data;
    if (!d) return;

    document.getElementById("meta-baseline-date").textContent = d.agent_roles?.baseline_date || "-";
    document.getElementById("meta-synced-at").textContent = formatIsoDate(d.synced_at);

    const repoLink = document.getElementById("link-github-repo");
    if (repoLink && d.repo_url) repoLink.href = d.repo_url;

    const wfCount = d.agent_roles?.workflows?.length ?? 0;
    document.getElementById("kpi-workflows").textContent = `${wfCount}대 업무`;

    const handoffTotal = d.handoffs?.total_count ?? 0;
    const authorCounts = d.handoffs?.author_counts || {};
    document.getElementById("kpi-handoffs").textContent = `${handoffTotal}건`;
    const authorSub = Object.entries(authorCounts)
      .map(([k, v]) => `<span class="chip">${escapeHtml(k)}: ${v}</span>`)
      .join("");
    document.getElementById("kpi-handoffs-sub").innerHTML = authorSub || "등록된 인계 없음";

    const projTotal = d.project_index?.total_count ?? 0;
    const kindCounts = d.project_index?.kind_counts || {};
    document.getElementById("kpi-projects").textContent = `${projTotal}개`;
    document.getElementById("kpi-projects-sub").innerHTML = Object.entries(kindCounts)
      .map(([k, v]) => `<span class="chip">${escapeHtml(k)}: ${v}</span>`)
      .join("");

    const art = d.art_archive?.counts || {};
    const artTotal =
      (art.research_projects || 0) +
      (art.papers || 0) +
      (art.protocols || 0) +
      (art.research_ideas || 0);
    document.getElementById("kpi-art").textContent = d.art_archive?.available ? `${artTotal}개 폴더` : "미연결";
    document.getElementById("kpi-art-sub").innerHTML = d.art_archive?.available
      ? `<span class="chip">프로젝트 ${art.research_projects || 0}</span>` +
        `<span class="chip">논문 ${art.papers || 0}</span>` +
        `<span class="chip">프로토콜 ${art.protocols || 0}</span>` +
        `<span class="chip">아이디어 ${art.research_ideas || 0}</span>`
      : "ART 드라이브 마운트 확인 필요";

    document.getElementById("footer-index-meta").textContent =
      `PROJECT_INDEX 스냅샷: ${d.project_index?.connector_snapshot_at || "-"} · 인덱스 생성: ${formatIsoDate(d.project_index?.generated_at)}`;
  }

  function renderHandoffCard(item) {
    const p = item.payload || {};
    const author = p.author || "Unknown";
    const evidenceList = Array.isArray(p.evidence) ? p.evidence : [];
    return `
      <article class="handoff-card">
        <div class="handoff-top">
          <div class="handoff-badges">
            <span class="agent-badge ${getAuthorBadgeClass(author)}">${escapeHtml(author)}</span>
            <span class="chip chip-warn">${escapeHtml(item.state || "PENDING_REVIEW")}</span>
            <span class="chip chip-mono">${escapeHtml(p.project_id || "-")}</span>
          </div>
          <div class="handoff-meta">
            <span>${formatIsoDate(item.received_at)}</span>
            <span class="chip chip-mono">ID: ${escapeHtml((item.id || "").slice(0, 12))}</span>
            <button class="btn btn-secondary btn-sm btn-copy" type="button" data-copy="${escapeHtml(item.id || "")}">ID 복사</button>
          </div>
        </div>
        <div class="handoff-summary">${formatInlineMarkdown(p.summary || "", false)}</div>
        <div class="handoff-detail-grid">
          <div class="detail-box">
            <h4>근거 및 산출물 (Evidence)</h4>
            <ul class="clean-list">
              ${evidenceList.map((e) => `<li>${formatInlineMarkdown(e, false)}</li>`).join("")}
            </ul>
          </div>
          <div class="detail-box">
            <h4>다음 조치 &amp; 한계 (Next Action &amp; Limitations)</h4>
            <p style="margin:0 0 8px;"><strong>Next:</strong> ${formatInlineMarkdown(p.next_action || "-", false)}</p>
            <p style="margin:0 0 8px; color: var(--text-muted);"><strong>Limits:</strong> ${formatInlineMarkdown(p.limitations || "-", false)}</p>
            <p style="margin:0; font-size:12px; color: var(--text-muted);"><strong>Base:</strong> <code>${escapeHtml(p.base_revision || "-")}</code></p>
          </div>
        </div>
      </article>
    `;
  }

  function renderOverviewTab() {
    const d = state.data;
    const platforms = d.agent_roles?.platforms || [];
    const pipeline = d.agent_roles?.handoff_pipeline || [];
    const revisionLog = d.agent_roles?.revision_log || [];
    const checklist = d.agent_roles?.rebalancing_policy?.checklist || [];
    const recentHandoffs = (d.handoffs?.items || []).slice(0, 3);

    const platformHtml = platforms
      .map((pl) => {
        const themeCls = getPlatformThemeClass(pl.platform);
        const models = String(pl.models || "")
          .split(/<br\s*\/?>/gi)
          .filter(Boolean)
          .map((m) => `<span class="chip">${formatInlineMarkdown(m, false)}</span>`)
          .join("");
        return `
          <article class="platform-card ${themeCls}">
            <h3>${formatInlineMarkdown(pl.platform, false)}</h3>
            <div class="model-chips">${models}</div>
            <div class="rich-text">${formatInlineMarkdown(pl.strengths, false)}</div>
          </article>
        `;
      })
      .join("");

    const pipelineHtml = pipeline
      .map(
        (step, i) => `
          <div class="pipeline-step">
            <div class="step-num">STEP 0${i + 1}</div>
            <div class="rich-text">${formatInlineMarkdown(step, true)}</div>
          </div>
        `
      )
      .join("");

    return `
      <section class="section-grid-3">${platformHtml}</section>

      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">표준 교차 인계 파이프라인 (Cross-AI Handoff Flow)</h2>
          <button class="btn btn-secondary btn-sm" type="button" data-goto-tab="roles">9대 업무 역할표 전체 보기 →</button>
        </div>
        <div class="pipeline-grid">${pipelineHtml}</div>
      </section>

      <section class="section-grid-2">
        <div class="panel">
          <div class="panel-header">
            <h2 class="panel-title">최근 공유 인계 내역 (최신 ${recentHandoffs.length}건)</h2>
            <button class="btn btn-secondary btn-sm" type="button" data-goto-tab="handoffs">전체 ${d.handoffs?.total_count || 0}건 보기 →</button>
          </div>
          <div class="handoff-list">
            ${recentHandoffs.map(renderHandoffCard).join("") || '<div class="empty-box">인계 내역이 없습니다.</div>'}
          </div>
        </div>

        <div class="panel">
          <div class="panel-header">
            <h2 class="panel-title">역할 조정 이력 &amp; 모델 업그레이드 체크리스트</h2>
            <span class="chip chip-ok">유동적 재조정 지원</span>
          </div>
          <h4 style="margin:0 0 8px; color:var(--text-muted); font-size:13px;">역할 조정 변경 이력 (Revision Log)</h4>
          <ul class="clean-list" style="margin-bottom:16px;">
            ${revisionLog.map((r) => `<li>${formatInlineMarkdown(r, false)}</li>`).join("")}
          </ul>
          <h4 style="margin:0 0 8px; color:var(--text-muted); font-size:13px;">모델 업그레이드 시 재조정 체크리스트</h4>
          <ol class="clean-list">
            ${checklist.map((c) => `<li>${formatInlineMarkdown(c, false)}</li>`).join("")}
          </ol>
        </div>
      </section>
    `;
  }

  function renderRolesTab() {
    const d = state.data;
    const workflows = d.agent_roles?.workflows || [];
    const policy = d.agent_roles?.rebalancing_policy || {};
    const q = state.roleSearch.trim().toLowerCase();

    const filtered = workflows.filter((w) => {
      const prim = String(w.primary || "").toLowerCase();
      if (state.roleFilter === "antigravity" && !prim.includes("antigravity")) return false;
      if (state.roleFilter === "claude" && !prim.includes("claude")) return false;
      if (state.roleFilter === "chatgpt" && !prim.includes("chatgpt")) return false;
      if (q) {
        const hay = `${w.task} ${w.primary} ${w.secondary} ${w.vault_rule}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const syncCmd = 'python -X utf8 -B "<LOCAL_PC>/Documents/Gokyokudo/gokyokudo-ai-hub/sync_dashboard.py" --push';

    return `
      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">대학원 연구·개발 9대 업무별 역할 분담표</h2>
          <span class="chip">기준일: ${escapeHtml(d.agent_roles?.baseline_date || "-")}</span>
        </div>

        <div class="toolbar">
          <div class="filter-pills">
            ${[
              ["all", `전체 (${workflows.length})`],
              ["antigravity", "Antigravity 주담당"],
              ["claude", "Claude 주담당"],
              ["chatgpt", "ChatGPT 주담당"],
            ]
              .map(
                ([key, label]) =>
                  `<button class="filter-pill ${state.roleFilter === key ? "active" : ""}" type="button" data-role-filter="${key}">${label}</button>`
              )
              .join("")}
          </div>
          <div class="search-controls">
            <input id="role-search" class="search-input" type="search" placeholder="업무, 도구(RDKit, Deep Research 등) 검색..." value="${escapeHtml(state.roleSearch)}" />
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:17%;">업무 영역</th>
                <th style="width:34%;">1순위 (주담당)</th>
                <th style="width:23%;">2순위 (보조·협업)</th>
                <th style="width:26%;">공유 드라이브(Vault / ART) 연계 규칙</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length
                  ? filtered
                      .map(
                        (w) => `
                  <tr>
                    <td><strong>${formatInlineMarkdown(w.task, false)}</strong></td>
                    <td>${formatInlineMarkdown(w.primary, true)}</td>
                    <td>${formatInlineMarkdown(w.secondary, true)}</td>
                    <td>${formatInlineMarkdown(w.vault_rule, false)}</td>
                  </tr>`
                      )
                      .join("")
                  : '<tr><td colspan="4" style="text-align:center; color:var(--text-muted);">조건에 맞는 업무가 없습니다.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="section-grid-2">
        <div class="panel">
          <h3 class="panel-title" style="margin-bottom:10px;">불변 시스템 규칙 (모델 교체와 무관하게 유지)</h3>
          <ol class="clean-list">
            ${(policy.invariant_rules || []).map((r) => `<li>${formatInlineMarkdown(r, false)}</li>`).join("")}
          </ol>
        </div>
        <div class="panel">
          <h3 class="panel-title" style="margin-bottom:10px;">유동적 역할 재조정 원칙 &amp; 원클릭 동기화</h3>
          <ul class="clean-list" style="margin-bottom:12px;">
            ${(policy.fluid_rules || []).map((r) => `<li>${formatInlineMarkdown(r, false)}</li>`).join("")}
          </ul>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
            <span style="font-size:12px; color:var(--text-muted);">로컬 PC 대시보드 즉시 동기화 명령</span>
            <button class="btn btn-secondary btn-sm btn-copy" type="button" data-copy="python -X utf8 -B sync_dashboard.py --push">명령어 복사</button>
          </div>
          <div class="code-block">${escapeHtml(syncCmd)}</div>
        </div>
      </section>
    `;
  }

  function renderHandoffsTab() {
    const d = state.data;
    const items = d.handoffs?.items || [];
    const authorCounts = d.handoffs?.author_counts || {};
    const receipts = d.delegation_receipts?.items || [];
    const q = state.handoffSearch.trim().toLowerCase();

    const filtered = items.filter((item) => {
      const p = item.payload || {};
      if (state.handoffAuthor !== "all" && String(p.author || "").toLowerCase() !== state.handoffAuthor) {
        return false;
      }
      if (q) {
        const hay = `${item.id} ${p.project_id} ${p.author} ${p.summary} ${(p.evidence || []).join(" ")} ${p.next_action}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const authors = ["all", "Gemini", "Claude", "ChatGPT", "Codex"];

    return `
      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">공유 인계 큐 (HANDOFF_INBOX)</h2>
          <span class="chip">총 ${items.length}건 (검수 대기: ${items.filter((x) => x.state === "PENDING_REVIEW").length}건)</span>
        </div>

        <div class="toolbar">
          <div class="filter-pills">
            ${authors
              .map((a) => {
                const key = a.toLowerCase();
                const label = a === "all" ? `전체 (${items.length})` : `${a} (${authorCounts[a] || 0})`;
                return `<button class="filter-pill ${state.handoffAuthor === key ? "active" : ""}" type="button" data-handoff-author="${key}">${escapeHtml(label)}</button>`;
              })
              .join("")}
          </div>
          <div class="search-controls">
            <input id="handoff-search" class="search-input" type="search" placeholder="프로젝트 ID, 요약, 근거 검색..." value="${escapeHtml(state.handoffSearch)}" />
          </div>
        </div>

        <div class="handoff-list">
          ${filtered.map(renderHandoffCard).join("") || '<div class="empty-box">조건에 맞는 인계 기록이 없습니다.</div>'}
        </div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">CLI 위임 실행 영수증 (DELEGATION_RECEIPTS)</h2>
          <span class="chip">${receipts.length}건</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>영수증 ID</th>
                <th>Provider</th>
                <th>대상 프로젝트</th>
                <th>상태</th>
                <th>소요 시간</th>
                <th>실행 시각</th>
              </tr>
            </thead>
            <tbody>
              ${
                receipts.length
                  ? receipts
                      .map(
                        (r) => `
                  <tr>
                    <td><code>${escapeHtml((r.id || "").slice(0, 12))}</code></td>
                    <td><span class="chip">${escapeHtml(r.provider || "-")}</span></td>
                    <td><code>${escapeHtml(r.project_id || "-")}</code></td>
                    <td><span class="chip chip-ok">${escapeHtml(r.model_status || r.state || "-")} (exit ${escapeHtml(r.exit_code)})</span></td>
                    <td>${escapeHtml(r.duration_seconds ?? "-")}s</td>
                    <td>${formatIsoDate(r.started_at)}</td>
                  </tr>`
                      )
                      .join("")
                  : '<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">위임 영수증이 없습니다.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderProjectsTab() {
    const d = state.data;
    const records = d.project_index?.records || [];
    const kindCounts = d.project_index?.kind_counts || {};
    const q = state.projectSearch.trim().toLowerCase();

    const filtered = records.filter((r) => {
      if (!state.includeLegacy && r.reference_only) return false;
      if (state.projectKind !== "all" && r.kind !== state.projectKind) return false;
      if (q) {
        const title = r.home_meta?.title || "";
        const hay = `${r.id} ${r.kind} ${r.name} ${r.ref || ""} ${title} ${r.related_id || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const kinds = ["all", "vault", "manager", "drive", "research", "github", "ideas"];

    return `
      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">통합 프로젝트 색인 (PROJECT_INDEX.json)</h2>
          <span class="chip">표시 중: ${filtered.length} / ${records.length}개</span>
        </div>

        <div class="toolbar">
          <div class="filter-pills">
            ${kinds
              .map((k) => {
                const label = k === "all" ? `전체 (${records.length})` : `${k} (${kindCounts[k] || 0})`;
                return `<button class="filter-pill ${state.projectKind === k ? "active" : ""}" type="button" data-project-kind="${k}">${escapeHtml(label)}</button>`;
              })
              .join("")}
          </div>
          <div class="search-controls">
            <label class="checkbox-label">
              <input id="toggle-legacy" type="checkbox" ${state.includeLegacy ? "checked" : ""} />
              LEGACY 참조 스냅샷 포함
            </label>
            <input id="project-search" class="search-input" type="search" placeholder="ID, 이름, 경로, GitHub 저장소 검색..." value="${escapeHtml(state.projectSearch)}" />
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Namespaced ID</th>
                <th>구분</th>
                <th>이름 / 제목</th>
                <th>상태 / 정책</th>
                <th>위치 / 링크</th>
                <th>연결 ID / 갱신</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length
                  ? filtered
                      .map((r) => {
                        const title = r.home_meta?.title || r.manager?.name || r.name;
                        const statusParts = [];
                        if (r.home_meta?.status) statusParts.push(r.home_meta.status);
                        if (r.manager?.state) statusParts.push(r.manager.state);
                        if (r.manager?.write_policy) statusParts.push(r.manager.write_policy);
                        if (r.connector_status) statusParts.push(r.connector_status);
                        if (r.reference_only) statusParts.push("reference_only");
                        if (r.repository?.visibility) statusParts.push(r.repository.visibility);

                        const refCell =
                          r.kind === "github" && r.ref
                            ? `<a href="${escapeHtml(r.ref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.ref)} ↗</a>`
                            : `<code>${escapeHtml(r.ref || "-")}</code>`;

                        const relInfo = [
                          r.related_id ? `연결: ${r.related_id}` : "",
                          r.home_meta?.updated ? `갱신: ${r.home_meta.updated}` : "",
                          r.manager?.checkpoint_id ? `체크포인트: ${r.manager.checkpoint_id}` : "",
                        ]
                          .filter(Boolean)
                          .join("<br />");

                        return `
                          <tr>
                            <td><code>${escapeHtml(r.id)}</code></td>
                            <td><span class="chip">${escapeHtml(r.kind)}</span></td>
                            <td><strong>${escapeHtml(title)}</strong></td>
                            <td>${statusParts.map((s) => `<span class="chip" style="margin:1px 2px;">${escapeHtml(s)}</span>`).join(" ") || "-"}</td>
                            <td>${refCell}</td>
                            <td style="font-size:12px; color:var(--text-muted);">${relInfo || "-"}</td>
                          </tr>
                        `;
                      })
                      .join("")
                  : '<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">검색 결과가 없습니다.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderProtocolsTab() {
    const docs = state.data?.protocol_docs || [];
    const current = docs.find((x) => x.name === state.activeDoc) || docs[0];

    return `
      <section class="panel">
        <div class="panel-header">
          <h2 class="panel-title">공유 프로토콜 원문 (Google Drive Shared Context)</h2>
          <span class="chip">총 ${docs.length}개 문서</span>
        </div>

        <div class="filter-pills" style="margin-bottom:14px;">
          ${docs
            .map(
              (doc) =>
                `<button class="filter-pill ${current && current.name === doc.name ? "active" : ""}" type="button" data-doc-name="${escapeHtml(doc.name)}">${escapeHtml(doc.name)}</button>`
            )
            .join("")}
        </div>

        ${
          current
            ? `
          <div class="doc-viewer">
            <div class="doc-meta">
              <span>경로: <code>${escapeHtml(current.path)}</code></span>
              <span>SHA-256: <code>${escapeHtml(current.sha256.slice(0, 16))}...</code> · ${current.bytes} bytes</span>
            </div>
            <pre class="code-block">${escapeHtml(current.content)}</pre>
          </div>`
            : '<div class="empty-box">불러온 프로토콜 문서가 없습니다.</div>'
        }
      </section>

      <section class="panel">
        <h3 class="panel-title" style="margin-bottom:10px;">3대 AI 지속 최신화 운영 규칙</h3>
        <ol class="clean-list">
          <li><strong>역할 조정 또는 인계 발생 시:</strong> Google Drive의 <code>AGENT_ROLES.md</code>를 수정하거나 <code>shared_context.py submit</code>으로 <code>PENDING_REVIEW</code> 인계를 등록합니다.</li>
          <li><strong>즉시 대시보드 빌드 및 푸시:</strong> 로컬 PC에서 <code>python -X utf8 -B "&lt;LOCAL_PC&gt;/Documents/Gokyokudo/gokyokudo-ai-hub/sync_dashboard.py" --push</code> (또는 <code>sync_dashboard.cmd</code>)를 실행합니다.</li>
          <li><strong>자동 비식별화 검증:</strong> <code>sync_dashboard.py</code>가 로컬 PC 계정 경로 및 이메일을 자동 치환하고, 미치환 토큰이 감지되면 빌드·푸시를 중단해 GitHub 공개 저장소를 보호합니다.</li>
        </ol>
      </section>
    `;
  }

  function bindDynamicEvents() {
    document.querySelectorAll("[data-goto-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setActiveTab(btn.getAttribute("data-goto-tab"));
      });
    });

    document.querySelectorAll(".btn-copy").forEach((btn) => {
      btn.addEventListener("click", () => {
        copyText(btn.getAttribute("data-copy") || "", btn);
      });
    });

    document.querySelectorAll("[data-role-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.roleFilter = btn.getAttribute("data-role-filter") || "all";
        renderActiveTab();
      });
    });

    const roleSearch = document.getElementById("role-search");
    if (roleSearch) {
      roleSearch.addEventListener("input", (e) => {
        const pos = e.target.selectionStart;
        state.roleSearch = e.target.value;
        renderActiveTab();
        const next = document.getElementById("role-search");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });
    }

    document.querySelectorAll("[data-handoff-author]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.handoffAuthor = btn.getAttribute("data-handoff-author") || "all";
        renderActiveTab();
      });
    });

    const handoffSearch = document.getElementById("handoff-search");
    if (handoffSearch) {
      handoffSearch.addEventListener("input", (e) => {
        const pos = e.target.selectionStart;
        state.handoffSearch = e.target.value;
        renderActiveTab();
        const next = document.getElementById("handoff-search");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });
    }

    document.querySelectorAll("[data-project-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.projectKind = btn.getAttribute("data-project-kind") || "all";
        renderActiveTab();
      });
    });

    const legacyToggle = document.getElementById("toggle-legacy");
    if (legacyToggle) {
      legacyToggle.addEventListener("change", (e) => {
        state.includeLegacy = Boolean(e.target.checked);
        renderActiveTab();
      });
    }

    const projectSearch = document.getElementById("project-search");
    if (projectSearch) {
      projectSearch.addEventListener("input", (e) => {
        const pos = e.target.selectionStart;
        state.projectSearch = e.target.value;
        renderActiveTab();
        const next = document.getElementById("project-search");
        if (next) {
          next.focus();
          if (typeof pos === "number") next.setSelectionRange(pos, pos);
        }
      });
    }

    document.querySelectorAll("[data-doc-name]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeDoc = btn.getAttribute("data-doc-name") || "AGENT_ROLES.md";
        renderActiveTab();
      });
    });
  }

  function renderActiveTab() {
    const container = document.getElementById("tab-content");
    if (!container) return;
    if (!state.data) {
      container.innerHTML = '<div class="empty-box">대시보드 데이터를 불러오지 못했습니다.</div>';
      return;
    }

    if (state.activeTab === "overview") container.innerHTML = renderOverviewTab();
    else if (state.activeTab === "roles") container.innerHTML = renderRolesTab();
    else if (state.activeTab === "handoffs") container.innerHTML = renderHandoffsTab();
    else if (state.activeTab === "projects") container.innerHTML = renderProjectsTab();
    else if (state.activeTab === "protocols") container.innerHTML = renderProtocolsTab();

    bindDynamicEvents();
  }

  function setActiveTab(tab) {
    const target = VALID_TABS.has(tab) ? tab : "overview";
    state.activeTab = target;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const isMatch = btn.getAttribute("data-tab") === target;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", isMatch ? "true" : "false");
    });
    if (window.location.hash !== `#${target}`) {
      history.replaceState(null, "", `#${target}`);
    }
    renderActiveTab();
  }

  async function refreshLiveData() {
    if (window.location.protocol === "file:") {
      showBanner("로컬 file:// 모드에서는 브라우저 보안 정책상 data/dashboard_data.js 번들이 사용됩니다. 최신화 후 페이지를 새로고침하세요.");
      setTimeout(hideBanner, 4000);
      return;
    }
    try {
      showBanner("최신 JSON 데이터를 가져오는 중...");
      const resp = await fetch(`./data/dashboard_data.json?t=${Date.now()}`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.data = await resp.json();
      renderHeaderAndKpis();
      renderActiveTab();
      showBanner(`최신 데이터를 불러왔습니다 (동기화 시각: ${formatIsoDate(state.data.synced_at)}).`);
      setTimeout(hideBanner, 3200);
    } catch (err) {
      showBanner(`새로고침 실패: ${err.message}`);
    }
  }

  function initTheme() {
    const saved = localStorage.getItem("gokyokudo_hub_theme");
    const theme = saved === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("btn-theme");
    if (btn) {
      btn.addEventListener("click", () => {
        const cur = document.documentElement.getAttribute("data-theme");
        const next = cur === "light" ? "dark" : "light";
        document.documentElement.setAttribute("data-theme", next);
        localStorage.setItem("gokyokudo_hub_theme", next);
      });
    }
  }

  function init() {
    initTheme();

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        setActiveTab(btn.getAttribute("data-tab"));
      });
    });

    const refreshBtn = document.getElementById("btn-refresh");
    if (refreshBtn) refreshBtn.addEventListener("click", refreshLiveData);

    const initialHash = window.location.hash.replace(/^#/, "");
    const initialTab = VALID_TABS.has(initialHash) ? initialHash : "overview";

    if (state.data) {
      renderHeaderAndKpis();
      setActiveTab(initialTab);
    } else if (window.location.protocol !== "file:") {
      refreshLiveData().then(() => setActiveTab(initialTab));
    } else {
      renderActiveTab();
    }

    window.addEventListener("hashchange", () => {
      const h = window.location.hash.replace(/^#/, "");
      if (VALID_TABS.has(h) && h !== state.activeTab) {
        setActiveTab(h);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
