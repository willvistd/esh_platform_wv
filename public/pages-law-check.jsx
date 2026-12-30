// 윌앤비전 - 안전보건 관계법령 이행여부 점검 (중대재해처벌법 제4조 제1항 제4호 · 시행령 제5조)
//   · 사업장·반기마다 1건. 제1호 관계법령 의무이행 점검 → 제2호 미이행 개선 조치 → 제3호 교육 실시 점검 → 제4호 미실시 교육 조치
//   · 점검 항목은 법적의무 자동판정(pages-legal.jsx)의 사업장 항목(window.WV_LEGAL_ITEMS)을 사용
//   · 교육 항목 옆에는 이번 반기 교육일지 건수를 참고로 보여줌
//   · API: /api/law-checks (현장 계정은 담당 사업장만, 열람 전용·임원은 보기만)

const LC_EDU_KEYS = ["7", "9"];   // 제3호: 유해·위험작업 교육(특별교육 · MSDS 교육)
// 교육일지 '교육종류'로 찾는 규칙(참고 표시용)
const LC_EDU_MATCH = {
  "4": /^채용/, "5": /정기/, "6": /작업내용/, "7": /^특별/, "8": /관리감독자/, "9": /MSDS|물질안전보건자료/, "22": /고객응대/,
};
const LC_RESULTS = [["ok", "이행"], ["no", "미이행"], ["na", "해당 없음"]];
const LC_EDU_RESULTS = [["ok", "실시"], ["no", "미실시"], ["na", "해당 없음"]];

const lcHalfNow = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() < 6 ? "H1" : "H2"); };
const lcHalfLabel = (p) => { const m = String(p || "").match(/^(\d{4})-H([12])$/); return m ? `${m[1]}년 ${m[2] === "1" ? "상반기" : "하반기"}` : p; };
const lcHalfRange = (p) => { const m = String(p || "").match(/^(\d{4})-H([12])$/); if (!m) return ["", ""]; return m[2] === "1" ? [m[1] + "-01-01", m[1] + "-06-30"] : [m[1] + "-07-01", m[1] + "-12-31"]; };
const lcYmd = (v) => { const m = String(v || "").match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); return m ? m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0") : ""; };
const lcNorm = (s) => String(s || "").replace(/\s+/g, "").replace(/\([^)]*\)/g, "").toLowerCase();
const lcEsc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// 점검 항목(사업장 항목만). 교육 2개(특별·MSDS)는 제3호로 따로 뺌
const lcItems = () => (window.WV_LEGAL_ITEMS || []).filter(it => /사업장/.test(it.owner || "") && !LC_EDU_KEYS.includes(String(it.n)));
const lcEduItems = () => (window.WV_LEGAL_ITEMS || []).filter(it => LC_EDU_KEYS.includes(String(it.n)));

const lcEmpty = () => ({ method: "direct", agency: "", checkDate: "", checker: "", reportDate: "", items: {}, fixes: {}, edu: {}, eduFixes: {} });

// 인쇄용 HTML
function lcPrintHtml(siteName, period, d) {
  const resTxt = (r, edu) => ((edu ? LC_EDU_RESULTS : LC_RESULTS).find(x => x[0] === r) || [, "미점검"])[1];
  const rows = lcItems().map((it, i) => {
    const v = (d.items || {})[it.n] || {};
    return `<tr><td>${i + 1}</td><td style="text-align:left">${lcEsc(it.t)}</td><td style="text-align:left">${lcEsc((it.docs || []).join(", "))}</td><td>${resTxt(v.r)}</td><td style="text-align:left">${lcEsc(v.note)}</td></tr>`;
  }).join("");
  const fixRows = lcItems().filter(it => ((d.items || {})[it.n] || {}).r === "no").map(it => {
    const f = (d.fixes || {})[it.n] || {};
    return `<tr><td style="text-align:left">${lcEsc(it.t)}</td><td style="text-align:left">${lcEsc(f.action)}</td><td>${lcEsc(f.owner)}</td><td>${lcEsc(f.due)}</td></tr>`;
  }).join("") || `<tr><td colspan="4">미이행 항목 없음</td></tr>`;
  const eduRows = lcEduItems().map(it => {
    const v = (d.edu || {})[it.n] || {};
    return `<tr><td style="text-align:left">${lcEsc(it.t)}</td><td>${resTxt(v.r, true)}</td><td style="text-align:left">${lcEsc(v.note)}</td></tr>`;
  }).join("");
  const eduFixRows = lcEduItems().filter(it => ((d.edu || {})[it.n] || {}).r === "no").map(it => {
    const f = (d.eduFixes || {})[it.n] || {};
    return `<tr><td style="text-align:left">${lcEsc(it.t)}</td><td style="text-align:left">${lcEsc(f.action)}</td><td>${lcEsc(f.due)}</td></tr>`;
  }).join("") || `<tr><td colspan="3">미실시 교육 없음</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>관계법령 이행여부 점검표_${lcEsc(siteName)}_${lcEsc(lcHalfLabel(period))}</title><style>
  @page{size:A4;margin:14mm}body{font-family:'Malgun Gothic','맑은 고딕',sans-serif;font-size:10pt;color:#111}
  h1{font-size:16pt;text-align:center;margin:0 0 4px}.sub{text-align:center;font-size:9pt;color:#444;margin-bottom:10px}
  h2{font-size:11pt;margin:14px 0 5px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:4px 6px;text-align:center;font-size:9pt}th{background:#eee}
  .sig td{height:16mm}</style></head><body>
  <h1>안전보건 관계법령 이행여부 점검표</h1>
  <div class="sub">중대재해처벌법 제4조 제1항 제4호 · 시행령 제5조 (반기 1회 이상)</div>
  <table><tr><th>사업장</th><td>${lcEsc(siteName)}</td><th>점검 반기</th><td>${lcEsc(lcHalfLabel(period))}</td></tr>
  <tr><th>점검일</th><td>${lcEsc(d.checkDate)}</td><th>점검자</th><td>${lcEsc(d.checker)}</td></tr>
  <tr><th>점검 방법</th><td>${d.method === "outsourced" ? "위탁 점검 (" + lcEsc(d.agency) + ")" : "직접 점검"}</td><th>경영책임자 보고일</th><td>${lcEsc(d.reportDate)}</td></tr></table>
  <h2>1. 관계법령 의무이행 여부 점검 (시행령 제5조 제1호)</h2>
  <table><tr><th style="width:7%">번호</th><th>점검 항목</th><th>확인 서류</th><th style="width:11%">결과</th><th style="width:22%">비고</th></tr>${rows}</table>
  <h2>2. 의무 미이행 시 개선 조치 (제2호)</h2>
  <table><tr><th>미이행 항목</th><th>조치 내용 (인력 배치 · 예산 편성 등)</th><th style="width:14%">담당</th><th style="width:14%">완료 예정일</th></tr>${fixRows}</table>
  <h2>3. 안전보건 교육 실시 여부 점검 (제3호)</h2>
  <table><tr><th>교육</th><th style="width:12%">결과</th><th>비고</th></tr>${eduRows}</table>
  <h2>4. 교육 미실시 시 실시 조치 (제4호)</h2>
  <table><tr><th>미실시 교육</th><th>조치 내용 (이행 지시 · 예산 확보 등)</th><th style="width:16%">예정일</th></tr>${eduFixRows}</table>
  <h2>확인</h2>
  <table class="sig"><tr><th style="width:20%">점검자</th><td></td><th style="width:20%">경영책임자</th><td></td></tr></table>
  </body></html>`;
}
function lcPrint(html) {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  const d = f.contentDocument; d.open(); d.write(html); d.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(() => f.remove(), 3000); }, 300);
}

// ── 목록 + 작성 화면 ──
function LawCheckView({ onNav, currentUser }) {
  const role = (currentUser && currentUser.role) || "";
  const canWrite = !["viewer", "exec"].includes(role);
  const [period, setPeriod] = React.useState(lcHalfNow());
  const [sites, setSites] = React.useState([]);
  const [rows, setRows] = React.useState([]);
  const [eduLogs, setEduLogs] = React.useState([]);
  const [q, setQ] = React.useState("");
  const [onlyTodo, setOnlyTodo] = React.useState(false);
  const [open, setOpen] = React.useState(null);   // 작성 중인 사업장
  const [loading, setLoading] = React.useState(true);
  const [loadErr, setLoadErr] = React.useState(false);

  React.useEffect(() => {
    Promise.all([
      window.WV_API.getSites ? window.WV_API.getSites() : [],
      window.WV_API.getHQs ? window.WV_API.getHQs().catch(() => []) : [],
      window.WV_API.getEduLogs ? window.WV_API.getEduLogs(true).catch(() => null) : null,
    ]).then(([s, h, logs]) => {
      const list = Array.isArray(s) ? s : [];
      const mine = window.WV_PERMS ? window.WV_PERMS.filterSitesByAssignment(list, currentUser, Array.isArray(h) ? h : []) : list;
      setSites(mine.filter(x => (x.상태 || x.status || "active") === "active"));
      setEduLogs(Array.isArray(logs) ? logs : null);   // null = 못 불러옴(0건과 구별)
    }).catch(() => {});
  }, []);
  const loadRows = React.useCallback(() => {
    setLoading(true);
    setLoadErr(false);
    fetch("/api/law-checks?period=" + encodeURIComponent(period)).then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(d => setRows(Array.isArray(d.items) ? d.items : [])).catch(() => { setRows([]); setLoadErr(true); }).finally(() => setLoading(false));
  }, [period]);
  React.useEffect(() => { loadRows(); }, [loadRows]);

  const rowOf = (sid) => rows.find(r => String(r.siteId) === String(sid));
  const years = (() => { const y = new Date().getFullYear(); return [y - 1, y, y + 1]; })();
  const filtered = sites.filter(s => {
    if (q && !lcNorm(s.사업장명 || s.name).includes(lcNorm(q))) return false;
    if (onlyTodo) { const r = rowOf(s.id); if (r && r.status === "submitted") return false; }
    return true;
  });
  const done = sites.filter(s => (rowOf(s.id) || {}).status === "submitted").length;
  const draft = sites.filter(s => (rowOf(s.id) || {}).status === "draft").length;

  if (open) {
    return <LawCheckEditor site={open} period={period} canWrite={canWrite} eduLogs={eduLogs} existing={rowOf(open.id)}
      onBack={() => { setOpen(null); loadRows(); }} />;
  }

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
          <h1 className="content-title">안전보건 관계법령 이행여부 점검</h1>
          <div className="content-sub">중대재해처벌법 제4조 제1항 제4호 · 시행령 제5조 · 반기 1회 이상 점검하고, 미이행 사항은 조치합니다.</div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <select value={period.slice(0, 4)} onChange={e => setPeriod(e.target.value + period.slice(4))} style={{ padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--bg-elev)", color: "var(--fg)" }}>
            {years.map(y => <option key={y} value={y}>{y}년</option>)}
          </select>
          <select value={period.slice(5)} onChange={e => setPeriod(period.slice(0, 5) + e.target.value)} style={{ padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--bg-elev)", color: "var(--fg)" }}>
            <option value="H1">상반기</option><option value="H2">하반기</option>
          </select>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", margin: "6px 0 12px" }}>
        <span style={{ fontSize: 13.5 }}><b>{lcHalfLabel(period)}</b>{!loadErr && <> · 사업장 {sites.length}곳 중 제출 <b style={{ color: "#15803d" }}>{done}</b> · 임시저장 <b style={{ color: "#b45309" }}>{draft}</b> · 미작성 <b>{sites.length - done - draft}</b></>}</span>
        <span style={{ flex: 1 }} />
        <input placeholder="사업장 검색" value={q} onChange={e => setQ(e.target.value)} style={{ padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, minWidth: 180, background: "var(--bg-elev)", color: "var(--fg)" }} />
        <label style={{ fontSize: 13, display: "flex", gap: 5, alignItems: "center" }}><input type="checkbox" checked={onlyTodo} onChange={e => setOnlyTodo(e.target.checked)} /> 미제출만</label>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {loading ? <div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)" }}>불러오는 중...</div>
          : loadErr ? <div style={{ padding: 40, textAlign: "center", color: "var(--danger)" }}>작성 현황을 불러오지 못했습니다. <button className="btn btn-secondary btn-sm" onClick={loadRows} style={{ marginLeft: 6 }}>다시 불러오기</button></div>
          : filtered.length === 0 ? <div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)" }}>{sites.length === 0 ? "담당 사업장이 없습니다." : "조건에 맞는 사업장이 없습니다."}</div>
          : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead><tr style={{ background: "var(--bg-sunk)" }}>
                {["사업장", "상태", "점검일", "작성자", ""].map((h, i) => <th key={i} style={{ textAlign: i === 0 ? "left" : "center", padding: "10px 12px", fontSize: 12.5, color: "var(--fg-3)", borderBottom: "1px solid var(--line)" }}>{h}</th>)}
              </tr></thead>
              <tbody>
                {filtered.map(s => {
                  const r = rowOf(s.id);
                  return (
                    <tr key={s.id} style={{ borderBottom: "1px solid var(--line-2, var(--line))" }}>
                      <td style={{ padding: "9px 12px", fontWeight: 600 }}>{s.사업장명 || s.name}</td>
                      <td style={{ textAlign: "center" }}>{chip(r && r.status)}</td>
                      <td style={{ textAlign: "center", color: "var(--fg-2)" }}>{(r && r.checkDate) || ""}</td>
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

function LawCheckEditor({ site, period, canWrite, eduLogs, existing, onBack }) {
  const siteName = site.사업장명 || site.name || "";
  const [d, setD] = React.useState(lcEmpty());
  const [status, setStatus] = React.useState(existing ? existing.status : "");
  const [busy, setBusy] = React.useState("");
  const [msg, setMsg] = React.useState("");
  const [loaded, setLoaded] = React.useState(!existing);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (!existing) return;
    fetch("/api/law-checks/" + existing.id).then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(j => {
      let data = {}; try { data = JSON.parse((j.item && j.item.data) || "{}") || {}; } catch (e) {}
      setD({ ...lcEmpty(), ...data });
      setStatus(j.item ? j.item.status : "");
    }).then(() => setLoaded(true)).catch(() => setFailed(true));   // 못 불러왔으면 빈 양식을 열지 않음(저장하면 원래 내용이 지워짐)
  }, [existing && existing.id]);

  const locked = !canWrite || status === "submitted";
  const set = (patch) => setD(p => ({ ...p, ...patch }));
  const setIn = (key, n, patch) => setD(p => ({ ...p, [key]: { ...(p[key] || {}), [n]: { ...((p[key] || {})[n] || {}), ...patch } } }));

  // 이번 반기 교육일지 건수(참고)
  const [from, to] = lcHalfRange(period);
  const eduCount = (n) => {
    const re = LC_EDU_MATCH[String(n)];
    if (!re || !eduLogs) return null;
    const key = lcNorm(siteName);
    return (eduLogs || []).filter(l => {
      const ymd = lcYmd(l["교육일자"]);
      return ymd >= from && ymd <= to && re.test(String(l["교육종류"] || "")) && lcNorm(l["사업장명"]) === key;
    }).length;
  };

  const items = lcItems(), eduItems = lcEduItems();
  const noItems = items.filter(it => ((d.items || {})[it.n] || {}).r === "no");
  const noEdu = eduItems.filter(it => ((d.edu || {})[it.n] || {}).r === "no");
  const checked = items.filter(it => ((d.items || {})[it.n] || {}).r).length + eduItems.filter(it => ((d.edu || {})[it.n] || {}).r).length;
  const total = items.length + eduItems.length;

  const save = async (st) => {
    if (st === "submitted") {
      if (checked < total) { setMsg(`아직 점검하지 않은 항목이 ${total - checked}개 있습니다. 모두 점검한 뒤 제출하세요.`); return; }
      if (!d.checkDate || !d.checker) { setMsg("점검일과 점검자를 입력하세요."); return; }
      const missFix = noItems.find(it => !String(((d.fixes || {})[it.n] || {}).action || "").trim()) || noEdu.find(it => !String(((d.eduFixes || {})[it.n] || {}).action || "").trim());
      if (missFix) { setMsg(`"${missFix.t}"의 조치 내용을 입력하세요.`); return; }
    }
    setBusy(st); setMsg("");
    try {
      const r = await fetch("/api/law-checks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ siteId: site.id, period, status: st, data: d }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "저장 실패");
      setStatus(j.item.status);
      setMsg(st === "submitted" ? "제출했습니다." : "임시저장했습니다.");
    } catch (e) { setMsg("저장하지 못했습니다: " + (e.message || e)); }
    setBusy("");
  };

  const box = { background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", marginBottom: 12 };
  const h2 = { fontSize: 15, fontWeight: 800, margin: "0 0 4px" };
  const subT = { fontSize: 12.5, color: "var(--fg-3)", margin: "0 0 10px" };
  const inp = { padding: "6px 9px", border: "1px solid var(--line)", borderRadius: 7, fontSize: 13, background: "var(--bg-elev)", color: "var(--fg)", fontFamily: "inherit", boxSizing: "border-box" };
  const ResBtns = ({ value, onPick, opts }) => (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
      {opts.map(([v, t]) => {
        const on = value === v;
        const c = v === "ok" ? "#15803d" : v === "no" ? "#dc2626" : "#64748b";
        return <button key={v} type="button" disabled={locked} onClick={() => onPick(on ? "" : v)}
          style={{ padding: "4px 10px", borderRadius: 7, fontSize: 12.5, fontWeight: 700, cursor: locked ? "default" : "pointer",
            border: "1px solid " + (on ? c : "var(--line)"), background: on ? c : "var(--bg)", color: on ? "#fff" : "var(--fg-2)" }}>{t}</button>;
      })}
    </div>
  );

  if (failed) return <div className="content"><div style={{ padding: 40, textAlign: "center", color: "var(--danger)" }}>점검표 내용을 불러오지 못했습니다. 잠시 후 다시 열어 주세요. <button className="btn btn-secondary btn-sm" onClick={onBack} style={{ marginLeft: 6 }}>목록으로</button></div></div>;
  if (!loaded) return <div className="content"><div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)" }}>불러오는 중...</div></div>;

  return (
    <div className="content" style={{ maxWidth: 1100 }}>
      <div style={{ fontSize: 12.5, color: "var(--fg-3)", cursor: "pointer", marginBottom: 6 }} onClick={onBack}>← 사업장 목록</div>
      <div className="content-hd">
        <div>
          <h1 className="content-title">{siteName}</h1>
          <div className="content-sub">안전보건 관계법령 이행여부 점검 · {lcHalfLabel(period)} · {status === "submitted" ? "제출 완료" : status === "draft" ? "임시저장" : "새로 작성"}</div>
        </div>
        <button className="btn btn-secondary" onClick={() => lcPrint(lcPrintHtml(siteName, period, d))}>인쇄 · PDF 저장</button>
      </div>

      {/* 기본 정보 */}
      <div style={box}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
          <label style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>점검일 *<input type="date" min="1920-01-01" max="2100-12-31" disabled={locked} value={d.checkDate} onChange={e => set({ checkDate: e.target.value })} style={{ ...inp, width: "100%", marginTop: 4 }} /></label>
          <label style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>점검자 *<input disabled={locked} value={d.checker} onChange={e => set({ checker: e.target.value })} placeholder="성명" style={{ ...inp, width: "100%", marginTop: 4 }} /></label>
          <label style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>점검 방법
            <select disabled={locked} value={d.method} onChange={e => set({ method: e.target.value })} style={{ ...inp, width: "100%", marginTop: 4 }}>
              <option value="direct">직접 점검</option><option value="outsourced">위탁 점검 (지정 기관 등)</option>
            </select>
          </label>
          {d.method === "outsourced" && <label style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>위탁 기관<input disabled={locked} value={d.agency} onChange={e => set({ agency: e.target.value })} style={{ ...inp, width: "100%", marginTop: 4 }} /></label>}
          <label style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" }}>경영책임자 보고일<input type="date" min="1920-01-01" max="2100-12-31" disabled={locked} value={d.reportDate} onChange={e => set({ reportDate: e.target.value })} style={{ ...inp, width: "100%", marginTop: 4 }} /></label>
        </div>
        <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 8 }}>직접 점검하지 않은 경우(위탁 등)에는 점검이 끝난 뒤 지체 없이 경영책임자가 결과를 보고받아야 합니다.</div>
      </div>

      {/* 제1호 */}
      <div style={box}>
        <h2 style={h2}>제1호 · 관계법령 의무이행 여부 점검 (반기 1회)</h2>
        <p style={subT}>항목마다 이행 · 미이행 · 해당 없음을 고르세요. 미이행은 아래 제2호에 조치 내용을 적습니다.</p>
        <div style={{ display: "grid", gap: 6 }}>
          {items.map((it, i) => {
            const v = (d.items || {})[it.n] || {};
            const cnt = eduCount(it.n);
            return (
              <div key={it.n} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1.4fr) auto minmax(0,1fr)", gap: 10, alignItems: "center", padding: "8px 10px", borderRadius: 8, background: v.r === "no" ? "rgba(220,38,38,.06)" : "var(--bg-sunk)" }}>
                <span style={{ fontSize: 12, color: "var(--fg-3)", textAlign: "center" }}>{i + 1}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>{it.t}</div>
                  <div style={{ fontSize: 11.5, color: "var(--fg-3)" }}>{[(it.docs || []).filter(Boolean).length ? "확인 서류: " + it.docs.filter(Boolean).join(", ") : "", it.keep && it.keep !== "-" ? "보존 " + it.keep : "", cnt != null ? `이번 반기 교육일지 ${cnt}건` : ""].filter(Boolean).join(" · ")}</div>
                </div>
                <ResBtns value={v.r} opts={LC_RESULTS} onPick={(r) => setIn("items", it.n, { r })} />
                <input disabled={locked} value={v.note || ""} onChange={e => setIn("items", it.n, { note: e.target.value })} placeholder="비고" style={{ ...inp, width: "100%" }} />
              </div>
            );
          })}
        </div>
      </div>

      {/* 제2호 */}
      <div style={box}>
        <h2 style={h2}>제2호 · 의무 미이행 시 개선 조치 (인력 배치 · 예산 편성)</h2>
        <p style={subT}>제1호에서 미이행으로 고른 항목이 여기에 자동으로 나옵니다.</p>
        {noItems.length === 0 ? <div style={{ fontSize: 13, color: "var(--fg-3)", padding: "8px 0" }}>미이행 항목이 없습니다.</div> : (
          <div style={{ display: "grid", gap: 6 }}>
            {noItems.map(it => {
              const f = (d.fixes || {})[it.n] || {};
              return (
                <div key={it.n} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.6fr) 120px 150px", gap: 8, alignItems: "center" }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{it.t}</div>
                  <input disabled={locked} value={f.action || ""} onChange={e => setIn("fixes", it.n, { action: e.target.value })} placeholder="조치 내용 (예: 안전관리 인력 배치, 예산 추가 편성)" style={{ ...inp, width: "100%" }} />
                  <input disabled={locked} value={f.owner || ""} onChange={e => setIn("fixes", it.n, { owner: e.target.value })} placeholder="담당" style={{ ...inp, width: "100%" }} />
                  <input type="date" min="1920-01-01" max="2100-12-31" disabled={locked} value={f.due || ""} onChange={e => setIn("fixes", it.n, { due: e.target.value })} style={{ ...inp, width: "100%" }} />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 제3호 */}
      <div style={box}>
        <h2 style={h2}>제3호 · 안전보건 교육 실시 여부 점검 (반기 1회)</h2>
        <p style={subT}>법령에 따라 꼭 해야 하는 유해·위험작업 관련 교육을 했는지 점검합니다. 이번 반기 교육일지 건수를 참고로 보여 줍니다.</p>
        <div style={{ display: "grid", gap: 6 }}>
          {eduItems.map(it => {
            const v = (d.edu || {})[it.n] || {};
            const cnt = eduCount(it.n);
            return (
              <div key={it.n} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) auto minmax(0,1fr)", gap: 10, alignItems: "center", padding: "8px 10px", borderRadius: 8, background: v.r === "no" ? "rgba(220,38,38,.06)" : "var(--bg-sunk)" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>{it.t}</div>
                  <div style={{ fontSize: 11.5, color: "var(--fg-3)" }}>{cnt == null ? "교육일지 건수를 불러오지 못했습니다" : `이번 반기 교육일지 ${cnt}건${cnt ? " (교육일지에서 확인)" : ""}`}</div>
                </div>
                <ResBtns value={v.r} opts={LC_EDU_RESULTS} onPick={(r) => setIn("edu", it.n, { r })} />
                <input disabled={locked} value={v.note || ""} onChange={e => setIn("edu", it.n, { note: e.target.value })} placeholder="비고" style={{ ...inp, width: "100%" }} />
              </div>
            );
          })}
        </div>
      </div>

      {/* 제4호 */}
      <div style={box}>
        <h2 style={h2}>제4호 · 교육 미실시 시 실시 조치 (이행 지시 · 예산 확보)</h2>
        <p style={subT}>제3호에서 미실시로 고른 교육이 여기에 자동으로 나옵니다.</p>
        {noEdu.length === 0 ? <div style={{ fontSize: 13, color: "var(--fg-3)", padding: "8px 0" }}>미실시 교육이 없습니다.</div> : (
          <div style={{ display: "grid", gap: 6 }}>
            {noEdu.map(it => {
              const f = (d.eduFixes || {})[it.n] || {};
              return (
                <div key={it.n} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.6fr) 150px", gap: 8, alignItems: "center" }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{it.t}</div>
                  <input disabled={locked} value={f.action || ""} onChange={e => setIn("eduFixes", it.n, { action: e.target.value })} placeholder="조치 내용 (예: 교육 실시 지시, 교육 예산 확보)" style={{ ...inp, width: "100%" }} />
                  <input type="date" min="1920-01-01" max="2100-12-31" disabled={locked} value={f.due || ""} onChange={e => setIn("eduFixes", it.n, { due: e.target.value })} style={{ ...inp, width: "100%" }} />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 저장 */}
      <div style={{ ...box, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", position: "sticky", bottom: 10, boxShadow: "var(--shadow)" }}>
        <span style={{ fontSize: 13, flex: 1, minWidth: 200 }}>점검 {checked}/{total} 항목{msg && <b style={{ marginLeft: 10, color: /못|아직|입력/.test(msg) ? "#dc2626" : "#15803d" }}>{msg}</b>}</span>
        {locked
          ? <span style={{ fontSize: 13, color: "var(--fg-3)" }}>{canWrite ? "제출한 점검표는 수정할 수 없습니다." : "보기 전용입니다."}</span>
          : <>
              <button className="btn btn-secondary" disabled={!!busy} onClick={() => save("draft")}>{busy === "draft" ? "저장 중..." : "임시저장"}</button>
              <button className="btn btn-primary" disabled={!!busy} onClick={() => save("submitted")}>{busy === "submitted" ? "제출 중..." : "제출"}</button>
            </>}
      </div>
    </div>
  );
}

Object.assign(window, { LawCheckView, LawCheckEditor });
