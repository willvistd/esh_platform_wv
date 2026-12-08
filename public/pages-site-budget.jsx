// 윌앤비전 - 안전보건예산 편성표 (중대재해처벌법 시행령 제4조 제4호 · 인력·시설·장비 및 예산의 편성과 집행)
//   · 사업장·연도마다 1건. 사업장이 자기 산출내역서를 바탕으로 작성(본사는 작성 기준만 안내)
//   · 서식: 본사 '안전보건예산 편성표' 그대로(구분 · 세부항목 · 전년도 실적 · 올해 예산, 단위 만원, 소계·합계 자동)
//   · 본사 작성 기준(안내문)은 관리자급이 수정(설정 site_budget_guide)
//   · API: /api/site-budgets (현장 계정은 담당 사업장만, 열람 전용·임원은 보기만)

const SB_GROUPS = [
  { g: "인건비 및 대행료", items: ["안전보건업무 전담자 수당", "안전보건관리 대행 수수료"] },
  { g: "안전분야", items: ["현장 안전시설 개선비용", "안전보호구", "안전진단비"] },
  { g: "보건분야", items: ["특수건강검진", "근로자 건강장해예방비"] },
  { g: "안전보건교육비", items: ["안전보건교육", "산업안전보건법 외 다른 법령에 따른 안전보건교육"] },
  { g: "예비비", items: ["예비비"] },
];
const SB_GUIDE_DEFAULT = "사업장 산출내역서(도급·용역 계약 내역)에 반영된 안전보건 관련 비용을 바탕으로 작성합니다.\n금액 단위는 만원입니다. 전년도 실적은 실제로 쓴 금액, 올해 예산은 올해 쓸 계획 금액을 적습니다.\n해당 없는 항목은 비워 두세요. 산출내역서 파일을 함께 올려 두면 근거로 남습니다.";

const sbNum = (v) => { const n = Number(String(v == null ? "" : v).replace(/[^\d.-]/g, "")); return isFinite(n) ? n : 0; };
const sbFmt = (n) => (n ? Number(n).toLocaleString("ko-KR") : "");
const sbKey = (gi, ii) => "g" + gi + "i" + ii;
const sbEsc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const sbEmpty = () => ({ vals: {}, writer: "", writeDate: "", note: "", file: null });

// 소계·합계
function sbSums(vals) {
  const groups = SB_GROUPS.map((G, gi) => {
    let act = 0, bud = 0;
    G.items.forEach((_, ii) => { const v = (vals || {})[sbKey(gi, ii)] || {}; act += sbNum(v.act); bud += sbNum(v.bud); });
    return { act, bud };
  });
  return { groups, act: groups.reduce((a, x) => a + x.act, 0), bud: groups.reduce((a, x) => a + x.bud, 0) };
}

function sbPrintHtml(siteName, year, d) {
  const S = sbSums(d.vals);
  const rows = SB_GROUPS.map((G, gi) => {
    const items = G.items.map((it, ii) => {
      const v = (d.vals || {})[sbKey(gi, ii)] || {};
      return `<tr>${ii === 0 ? `<th rowspan="${G.items.length + 1}" class="g">${sbEsc(G.g)}</th>` : ""}<td>${sbEsc(it)}</td><td class="n">${sbFmt(sbNum(v.act))}</td><td class="n">${sbFmt(sbNum(v.bud))}</td></tr>`;
    }).join("");
    return items + `<tr class="sub"><td>소계</td><td class="n">${sbFmt(S.groups[gi].act)}</td><td class="n">${sbFmt(S.groups[gi].bud)}</td></tr>`;
  }).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>안전보건예산 편성표_${sbEsc(siteName)}_${year}</title><style>
  @page{size:A4;margin:18mm}body{font-family:'Malgun Gothic','맑은 고딕',sans-serif;color:#111;font-size:10.5pt}
  h1{font-size:15pt;margin:0 0 4px}.meta{font-size:10pt;margin:0 0 4px}.unit{text-align:right;font-size:9pt;margin-bottom:3px}
  table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:7px 8px;text-align:center}
  thead th{background:#eee}th.g{background:#f3f3f3;width:22%}.n{text-align:right;width:15%}
  tr.sub td{background:#f6e8b8;font-weight:700}tr.tot th,tr.tot td{background:#a9b9e6;font-weight:800}
  .foot{margin-top:10px;font-size:9.5pt;white-space:pre-wrap}</style></head><body>
  <h1>□ 안전보건예산 편성표</h1>
  <div class="meta">사업장: ${sbEsc(siteName)} · 작성자: ${sbEsc(d.writer)} · 작성일: ${sbEsc(d.writeDate)}</div>
  <div class="unit">(단위: 만원)</div>
  <table><thead><tr><th>구분</th><th>세부항목</th><th>'${String(year - 1).slice(2)}년 실적</th><th>'${String(year).slice(2)}년 예산</th></tr></thead>
  <tbody>${rows}<tr class="tot"><th>합계</th><td></td><td class="n">${sbFmt(S.act)}</td><td class="n">${sbFmt(S.bud)}</td></tr></tbody></table>
  ${d.note ? `<div class="foot">비고: ${sbEsc(d.note)}</div>` : ""}
  ${d.file && d.file.name ? `<div class="foot">근거 자료: ${sbEsc(d.file.name)}</div>` : ""}
  </body></html>`;
}
function sbPrint(html) {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  const doc = f.contentDocument; doc.open(); doc.write(html); doc.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(() => f.remove(), 3000); }, 300);
}

// ── 목록 ──
function SiteBudgetView({ onNav, currentUser }) {
  const role = (currentUser && currentUser.role) || "";
  const canWrite = !["viewer", "exec"].includes(role);
  const isAdminLv = ["admin", "safety", "ceo", "hs_chief"].includes(role);
  const [year, setYear] = React.useState(new Date().getFullYear());
  const [sites, setSites] = React.useState([]);
  const [rows, setRows] = React.useState([]);
  const [q, setQ] = React.useState("");
  const [onlyTodo, setOnlyTodo] = React.useState(false);
  const [open, setOpen] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [guide, setGuide] = React.useState(SB_GUIDE_DEFAULT);
  const [editGuide, setEditGuide] = React.useState(null);

  React.useEffect(() => {
    Promise.all([
      window.WV_API.getSites ? window.WV_API.getSites() : [],
      window.WV_API.getHQs ? window.WV_API.getHQs().catch(() => []) : [],
    ]).then(([s, h]) => {
      const list = Array.isArray(s) ? s : [];
      const mine = window.WV_PERMS ? window.WV_PERMS.filterSitesByAssignment(list, currentUser, Array.isArray(h) ? h : []) : list;
      setSites(mine.filter(x => (x.상태 || x.status || "active") === "active"));
    }).catch(() => {});
    fetch("/api/settings/site_budget_guide").then(r => r.json()).then(d => { if (d && typeof d.value === "string" && d.value.trim()) setGuide(d.value); }).catch(() => {});
  }, []);
  const loadRows = React.useCallback(() => {
    setLoading(true);
    fetch("/api/site-budgets?period=" + year).then(r => r.json())
      .then(d => setRows(Array.isArray(d.items) ? d.items : [])).catch(() => setRows([])).finally(() => setLoading(false));
  }, [year]);
  React.useEffect(() => { loadRows(); }, [loadRows]);

  const saveGuide = async () => {
    try {
      await fetch("/api/settings/site_budget_guide", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: editGuide }) });
      setGuide(editGuide); setEditGuide(null);
    } catch (e) { window.alert("저장하지 못했습니다."); }
  };

  const rowOf = (sid) => rows.find(r => String(r.siteId) === String(sid));
  const norm = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();
  const filtered = sites.filter(s => {
    if (q && !norm(s.사업장명 || s.name).includes(norm(q))) return false;
    if (onlyTodo) { const r = rowOf(s.id); if (r && r.status === "submitted") return false; }
    return true;
  });
  const done = sites.filter(s => (rowOf(s.id) || {}).status === "submitted").length;
  const draft = sites.filter(s => (rowOf(s.id) || {}).status === "draft").length;
  const years = [year - 1, year, year + 1].filter((v, i, a) => a.indexOf(v) === i);

  if (open) return <SiteBudgetEditor site={open} year={year} canWrite={canWrite} existing={rowOf(open.id)} guide={guide} onBack={() => { setOpen(null); loadRows(); }} />;

  const chip = (st) => st === "submitted"
    ? <span style={{ fontSize: 12, fontWeight: 800, color: "#15803d", background: "rgba(22,163,74,.12)", borderRadius: 999, padding: "2px 10px" }}>✓ 제출</span>
    : st === "draft"
      ? <span style={{ fontSize: 12, fontWeight: 800, color: "#b45309", background: "rgba(245,158,11,.15)", borderRadius: 999, padding: "2px 10px" }}>임시저장</span>
      : <span style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-3)", background: "var(--bg-sunk)", borderRadius: 999, padding: "2px 10px" }}>미작성</span>;

  return (
    <div className="content" style={{ maxWidth: 1100 }}>
      <div style={{ fontSize: 12.5, color: "var(--fg-3)", cursor: "pointer", marginBottom: 6 }} onClick={() => onNav({ name: "serious-disaster" })}>← 중대재해처벌법 대응 서류</div>
      <div className="content-hd">
        <div>
          <h1 className="content-title">인력 · 시설 · 장비 및 예산의 편성과 집행</h1>
          <div className="content-sub">중대재해처벌법 시행령 제4조 제4호 · 사업장마다 산출내역서를 바탕으로 안전보건예산 편성표를 연 1회 작성합니다.</div>
        </div>
        <select value={year} onChange={e => setYear(Number(e.target.value))} style={{ padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--bg-elev)", color: "var(--fg)" }}>
          {years.map(y => <option key={y} value={y}>{y}년</option>)}
        </select>
      </div>

      <div style={{ background: "var(--bg-elev)", border: "1px solid var(--line)", borderLeft: "4px solid var(--primary)", borderRadius: 10, padding: "12px 14px", margin: "4px 0 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <b style={{ fontSize: 14 }}>본사 작성 기준</b>
          {isAdminLv && editGuide == null && <button className="btn btn-ghost btn-sm" onClick={() => setEditGuide(guide)}>✎ 수정</button>}
        </div>
        {editGuide == null
          ? <div style={{ fontSize: 13.5, color: "var(--fg-2)", lineHeight: 1.7, whiteSpace: "pre-wrap", marginTop: 4 }}>{guide}</div>
          : <div style={{ marginTop: 6 }}>
              <textarea value={editGuide} onChange={e => setEditGuide(e.target.value)} rows={5} style={{ width: "100%", boxSizing: "border-box", padding: 9, border: "1px solid var(--line)", borderRadius: 8, fontFamily: "inherit", fontSize: 13.5, lineHeight: 1.6, background: "var(--bg-elev)", color: "var(--fg)" }} />
              <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", marginTop: 6 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setEditGuide(null)}>취소</button>
                <button className="btn btn-primary btn-sm" onClick={saveGuide}>저장</button>
              </div>
            </div>}
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", margin: "6px 0 12px" }}>
        <span style={{ fontSize: 13.5 }}><b>{year}년</b> · 사업장 {sites.length}곳 중 제출 <b style={{ color: "#15803d" }}>{done}</b> · 임시저장 <b style={{ color: "#b45309" }}>{draft}</b> · 미작성 <b>{sites.length - done - draft}</b></span>
        <span style={{ flex: 1 }} />
        <input placeholder="사업장 검색" value={q} onChange={e => setQ(e.target.value)} style={{ padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, minWidth: 180, background: "var(--bg-elev)", color: "var(--fg)" }} />
        <label style={{ fontSize: 13, display: "flex", gap: 5, alignItems: "center" }}><input type="checkbox" checked={onlyTodo} onChange={e => setOnlyTodo(e.target.checked)} /> 미제출만</label>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {loading ? <div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)" }}>불러오는 중...</div>
          : filtered.length === 0 ? <div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)" }}>{sites.length === 0 ? "담당 사업장이 없습니다." : "조건에 맞는 사업장이 없습니다."}</div>
          : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead><tr style={{ background: "var(--bg-sunk)" }}>
                {["사업장", "상태", `${year}년 예산 합계`, "작성자", ""].map((h, i) => <th key={i} style={{ textAlign: i === 0 ? "left" : "center", padding: "10px 12px", fontSize: 12.5, color: "var(--fg-3)", borderBottom: "1px solid var(--line)" }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {filtered.map(s => {
                  const r = rowOf(s.id);
                  return (
                    <tr key={s.id} style={{ borderBottom: "1px solid var(--line-2, var(--line))" }}>
                      <td style={{ padding: "9px 12px", fontWeight: 600 }}>{s.사업장명 || s.name}</td>
                      <td style={{ textAlign: "center" }}>{chip(r && r.status)}</td>
                      <td style={{ textAlign: "center", color: "var(--fg-2)", fontVariantNumeric: "tabular-nums" }}>{r && Number(r.total) ? sbFmt(Number(r.total)) + " 만원" : ""}</td>
                      <td style={{ textAlign: "center", color: "var(--fg-2)" }}>{(r && r.createdByName) || ""}</td>
                      <td style={{ textAlign: "center", padding: "6px 12px" }}>
                        <button className={"btn btn-sm " + (r ? "btn-secondary" : "btn-primary")} onClick={() => setOpen(s)}>
                          {r ? (canWrite && r.status !== "submitted" ? "이어서 작성" : "보기") : (canWrite ? "작성하기" : "보기")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
      </div>
    </div>
  );
}

// ── 작성 ──
function SiteBudgetEditor({ site, year, canWrite, existing, guide, onBack }) {
  const siteName = site.사업장명 || site.name || "";
  const [d, setD] = React.useState(sbEmpty());
  const [status, setStatus] = React.useState(existing ? existing.status : "");
  const [busy, setBusy] = React.useState("");
  const [msg, setMsg] = React.useState("");
  const [loaded, setLoaded] = React.useState(!existing);

  React.useEffect(() => {
    if (!existing) return;
    fetch("/api/site-budgets/" + existing.id).then(r => r.json()).then(j => {
      let data = {}; try { data = JSON.parse((j.item && j.item.data) || "{}") || {}; } catch (e) {}
      setD({ ...sbEmpty(), ...data });
      setStatus(j.item ? j.item.status : "");
    }).catch(() => setMsg("불러오지 못했습니다.")).finally(() => setLoaded(true));
  }, [existing && existing.id]);

  const locked = !canWrite || status === "submitted";
  const S = sbSums(d.vals);
  const setVal = (k, f, v) => setD(p => ({ ...p, vals: { ...(p.vals || {}), [k]: { ...((p.vals || {})[k] || {}), [f]: v.replace(/[^\d.]/g, "") } } }));

  const upFile = async (file) => {
    if (!file) return;
    setBusy("file"); setMsg("");
    try {
      const up = await window.WV_API.uploadFile(file);
      if (!up || up.error || !up.url) throw new Error((up && up.error) || "업로드 실패");
      setD(p => ({ ...p, file: { name: up.name || file.name, url: up.url } }));
    } catch (e) { setMsg("파일을 올리지 못했습니다: " + (e.message || e)); }
    setBusy("");
  };

  const save = async (st) => {
    if (st === "submitted") {
      if (!S.bud) { setMsg("올해 예산을 한 항목 이상 입력하세요."); return; }
      if (!d.writer || !d.writeDate) { setMsg("작성자와 작성일을 입력하세요."); return; }
    }
    setBusy(st); setMsg("");
    try {
      const r = await fetch("/api/site-budgets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ siteId: site.id, period: String(year), status: st, data: d, total: S.bud }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "저장 실패");
      setStatus(j.item.status);
      setMsg(st === "submitted" ? "제출했습니다." : "임시저장했습니다.");
    } catch (e) { setMsg("저장하지 못했습니다: " + (e.message || e)); }
    setBusy("");
  };

  const inp = { padding: "6px 9px", border: "1px solid var(--line)", borderRadius: 7, fontSize: 13.5, background: "var(--bg-elev)", color: "var(--fg)", fontFamily: "inherit", boxSizing: "border-box" };
  const num = { ...inp, width: "100%", textAlign: "right", fontVariantNumeric: "tabular-nums" };
  const cell = { border: "1px solid var(--line)", padding: "6px 8px" };
  const subBg = "rgba(234,200,90,.22)", totBg = "rgba(120,145,220,.28)";

  if (!loaded) return <div className="content"><div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)" }}>불러오는 중...</div></div>;

  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <div style={{ fontSize: 12.5, color: "var(--fg-3)", cursor: "pointer", marginBottom: 6 }} onClick={onBack}>← 사업장 목록</div>
      <div className="content-hd">
        <div>
          <h1 className="content-title">{siteName}</h1>
          <div className="content-sub">안전보건예산 편성표 · {year}년 · {status === "submitted" ? "제출 완료" : status === "draft" ? "임시저장" : "새로 작성"}</div>
        </div>
        <button className="btn btn-secondary" onClick={() => sbPrint(sbPrintHtml(siteName, year, d))}>인쇄 · PDF 저장</button>
      </div>

      <details style={{ background: "var(--bg-sunk)", borderRadius: 10, padding: "8px 12px", marginBottom: 12, fontSize: 13 }}>
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>본사 작성 기준 보기</summary>
        <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, color: "var(--fg-2)", marginTop: 6 }}>{guide}</div>
      </details>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
        <label style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>작성자 *<input disabled={locked} value={d.writer} onChange={e => setD(p => ({ ...p, writer: e.target.value }))} placeholder="성명" style={{ ...inp, display: "block", marginTop: 4, width: 180 }} /></label>
        <label style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>작성일 *<input type="date" disabled={locked} value={d.writeDate} onChange={e => setD(p => ({ ...p, writeDate: e.target.value }))} style={{ ...inp, display: "block", marginTop: 4, width: 170 }} /></label>
      </div>

      <div style={{ textAlign: "right", fontSize: 12, color: "var(--fg-3)", marginBottom: 3 }}>(단위: 만원)</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", minWidth: 560, borderCollapse: "collapse", fontSize: 13.5, background: "var(--bg-elev)" }}>
          <thead>
            <tr style={{ background: "var(--bg-sunk)" }}>
              <th style={{ ...cell, width: "22%" }}>구분</th><th style={cell}>세부항목</th>
              <th style={{ ...cell, width: "17%" }}>'{String(year - 1).slice(2)}년 실적</th><th style={{ ...cell, width: "17%" }}>'{String(year).slice(2)}년 예산</th>
            </tr>
          </thead>
          <tbody>
            {SB_GROUPS.map((G, gi) => (
              <React.Fragment key={gi}>
                {G.items.map((it, ii) => {
                  const k = sbKey(gi, ii), v = (d.vals || {})[k] || {};
                  return (
                    <tr key={k}>
                      {ii === 0 && <th rowSpan={G.items.length + 1} style={{ ...cell, background: "var(--bg-sunk)", fontWeight: 700 }}>{G.g}</th>}
                      <td style={{ ...cell, textAlign: "center" }}>{it}</td>
                      <td style={cell}><input disabled={locked} inputMode="decimal" value={v.act || ""} onChange={e => setVal(k, "act", e.target.value)} style={num} /></td>
                      <td style={cell}><input disabled={locked} inputMode="decimal" value={v.bud || ""} onChange={e => setVal(k, "bud", e.target.value)} style={num} /></td>
                    </tr>
                  );
                })}
                <tr style={{ background: subBg, fontWeight: 700 }}>
                  <td style={{ ...cell, textAlign: "center" }}>소계</td>
                  <td style={{ ...cell, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{sbFmt(S.groups[gi].act)}</td>
                  <td style={{ ...cell, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{sbFmt(S.groups[gi].bud)}</td>
                </tr>
              </React.Fragment>
            ))}
            <tr style={{ background: totBg, fontWeight: 800 }}>
              <th style={cell}>합계</th><td style={cell} />
              <td style={{ ...cell, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{sbFmt(S.act)}</td>
              <td style={{ ...cell, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{sbFmt(S.bud)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
        <label style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>비고 (선택)
          <textarea disabled={locked} value={d.note} onChange={e => setD(p => ({ ...p, note: e.target.value }))} rows={2} style={{ ...inp, display: "block", width: "100%", marginTop: 4, lineHeight: 1.6, resize: "vertical" }} />
        </label>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>근거 자료 (산출내역서 등, 선택)
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 4, fontWeight: 400 }}>
            {d.file && d.file.url
              ? <a href={window.WV_fileDl ? window.WV_fileDl(d.file.url, d.file.name) : d.file.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13 }}>📄 {d.file.name}</a>
              : <span style={{ fontSize: 13, color: "var(--fg-3)" }}>올린 파일 없음</span>}
            {!locked && <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>{busy === "file" ? "올리는 중..." : (d.file ? "파일 바꾸기" : "파일 올리기")}
              <input type="file" style={{ display: "none" }} onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; upFile(f); }} /></label>}
            {!locked && d.file && <button className="btn btn-ghost btn-sm" onClick={() => setD(p => ({ ...p, file: null }))}>빼기</button>}
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 14, padding: "12px 14px", background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 12, position: "sticky", bottom: 10, boxShadow: "var(--shadow)" }}>
        <span style={{ fontSize: 13, flex: 1, minWidth: 200 }}>{year}년 예산 합계 <b style={{ fontVariantNumeric: "tabular-nums" }}>{sbFmt(S.bud) || 0}</b> 만원{msg && <b style={{ marginLeft: 10, color: /못|입력/.test(msg) ? "#dc2626" : "#15803d" }}>{msg}</b>}</span>
        {locked
          ? <span style={{ fontSize: 13, color: "var(--fg-3)" }}>{canWrite ? "제출한 편성표는 수정할 수 없습니다." : "보기 전용입니다."}</span>
          : <>
              <button className="btn btn-secondary" disabled={!!busy} onClick={() => save("draft")}>{busy === "draft" ? "저장 중..." : "임시저장"}</button>
              <button className="btn btn-primary" disabled={!!busy} onClick={() => save("submitted")}>{busy === "submitted" ? "제출 중..." : "제출"}</button>
            </>}
      </div>
    </div>
  );
}

Object.assign(window, { SiteBudgetView, SiteBudgetEditor });
