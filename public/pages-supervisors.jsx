// 윌앤비전 - 사업장별 관리감독자 현황 (중대재해처벌법 시행령 제4조 제5호: 권한 부여와 평가)
//   · 사업장마다 선임된 관리감독자를 등록(성명·직종·선임일·관리감독자교육 이수일)
//   · 제5호 평가: 권한 부여 내용 · 평가일 · 평가 결과 기록
//   · 엑셀 일괄 등록(본사급): 관리감독자 교육 명단 등에서 성명·사업장·교육일자를 읽어 사업장명으로 매칭
//   · API: /api/supervisors (자기 사업본부만, 현장 계정은 담당 사업장만, 열람 전용·임원은 보기만)

const svNorm = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();
const svCorpStrip = (s) => s.replace(/㈜/g, "(주)").replace(/\(주\)|주식회사/g, "");
const SV_HQ_ALIAS = { "광주지사": "윌앤비전 광주사업본부", "부산지사": "윌앤비전 부산사업본부", "대구지사": "윌앤비전 대구사업본부", "대전지사": "윌앤비전 대전사업본부",
  "hr본부": "윌앤비전 HR사업본부", "crm본부": "윌앤비전 CRM사업본부", "fm본부": "윌앤비전 FM사업본부", "fm사업부문": "윌앤비전 FM사업본부",
  "hr": "윌앤비전 HR사업본부", "crm": "윌앤비전 CRM사업본부", "fm": "윌앤비전 FM사업본부",
  "hr사업본부": "윌앤비전 HR사업본부", "crm사업본부": "윌앤비전 CRM사업본부", "fm사업본부": "윌앤비전 FM사업본부",
  "광주사업본부": "윌앤비전 광주사업본부", "부산사업본부": "윌앤비전 부산사업본부", "대구사업본부": "윌앤비전 대구사업본부", "대전사업본부": "윌앤비전 대전사업본부",
  "공항사업본부": "윌앤비전 공항사업본부", "it사업본부": "윌앤비전 IT사업본부", "it": "윌앤비전 IT사업본부", "물류사업본부": "윌앤비전 물류사업본부" };
// 엑셀 날짜(일련번호 또는 문자열) → YYYY-MM-DD
const svExcelDate = (v) => {
  if (v == null || v === "") return "";
  if (typeof v === "number" && isFinite(v)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); return d.toISOString().slice(0, 10); }
  const m = String(v).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); return m ? `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}` : "";
};

function SupervisorsView({ onNav, currentUser }) {
  const role = (currentUser && currentUser.role) || "";
  const canWrite = !["viewer", "exec"].includes(role);
  const canBulk = ["admin", "safety", "ceo", "hs_chief", "manager", "team", "staff", "biz_manager"].includes(role);
  const [rows, setRows] = React.useState([]);
  const [allSites, setSites] = React.useState([]);
  const [scope, setScope] = React.useState({ siteIds: null, none: false });   // 서버가 정한 범위(자기 사업본부)
  const sites = React.useMemo(() => scope.siteIds ? allSites.filter(s => scope.siteIds.includes(Number(s.id))) : allSites, [allSites, scope]);
  const [loading, setLoading] = React.useState(true);
  const [loadErr, setLoadErr] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [siteFilter, setSiteFilter] = React.useState("");
  const [edit, setEdit] = React.useState(null);   // 추가/수정 모달 대상(객체 또는 "new")
  const [bulk, setBulk] = React.useState(false);

  const load = React.useCallback(() => {
    setLoading(true);
    setLoadErr(false);
    fetch("/api/supervisors").then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(d => { setRows(Array.isArray(d.items) ? d.items : []); setScope({ siteIds: Array.isArray(d.siteIds) ? d.siteIds : null, none: !!d.none }); }).catch(() => { setRows([]); setLoadErr(true); }).finally(() => setLoading(false));
  }, []);
  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => {
    Promise.all([
      window.WV_API.getSites ? window.WV_API.getSites() : [],
      window.WV_API.getHQs ? window.WV_API.getHQs().catch(() => []) : [],
    ]).then(([s, h]) => {
      const list = Array.isArray(s) ? s : [];
      const mine = window.WV_PERMS ? window.WV_PERMS.filterSitesByAssignment(list, currentUser, Array.isArray(h) ? h : []) : list;
      setSites(mine.filter(x => (x.상태 || x.status || "active") === "active"));
    }).catch(() => {});
  }, []);

  const filtered = rows.filter(r => {
    if (siteFilter && String(r.siteId) !== String(siteFilter)) return false;
    if (q) { const k = svNorm(q); if (!svNorm(r.name).includes(k) && !svNorm(r.siteName).includes(k)) return false; }
    return true;
  });
  const siteCount = new Set(rows.map(r => r.siteId)).size;
  const del = async (r) => {
    if (!window.confirm(`${r.siteName}의 ${r.name} 관리감독자를 삭제할까요?`)) return;
    try { const res = await fetch("/api/supervisors/" + r.id, { method: "DELETE" }); if (!res.ok) throw new Error(); load(); }
    catch (e) { window.alert("삭제하지 못했습니다."); }
  };

  const th = { textAlign: "left", padding: "9px 10px", fontSize: 12.5, color: "var(--fg-3)", borderBottom: "2px solid var(--line)", whiteSpace: "nowrap" };
  const td = { padding: "8px 10px", fontSize: 13, borderBottom: "1px solid var(--line-2, var(--line))", verticalAlign: "middle" };

  return (
    <div className="content" style={{ maxWidth: 1240 }}>
      <div style={{ fontSize: 12.5, color: "var(--fg-3)", cursor: "pointer", marginBottom: 6 }} onClick={() => onNav({ name: "serious-disaster" })}>← 중대재해처벌법 대응 서류</div>
      <div className="content-hd">
        <div>
          <h1 className="content-title">사업장별 관리감독자 현황</h1>
          <div className="content-sub">중대재해처벌법 시행령 제4조 제5호 · 사업장마다 선임된 관리감독자와 권한 부여·평가를 관리합니다.</div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {canBulk && !scope.none && <button className="btn btn-secondary" onClick={() => setBulk(true)}><Icon name="upload" size={14} /> 엑셀 일괄 등록</button>}
          {canWrite && !scope.none && <button className="btn btn-primary" onClick={() => setEdit("new")}><Icon name="user-plus" size={14} /> 관리감독자 추가</button>}
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", margin: "6px 0 12px" }}>
        <span style={{ fontSize: 13.5 }}>{!loadErr && <>관리감독자 <b>{rows.length}</b>명 · 사업장 <b>{siteCount}</b>곳</>}</span>
        <span style={{ flex: 1 }} />
        <div style={{ width: 240, maxWidth: "100%" }}><SiteSelect sites={sites} value={siteFilter} onChange={setSiteFilter} none="사업장 전체" /></div>
        <input placeholder="성명·사업장 검색" value={q} onChange={e => setQ(e.target.value)} style={{ padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, minWidth: 200, background: "var(--bg-elev)", color: "var(--fg)" }} />
      </div>

      <div className="card" style={{ padding: 0, overflow: "auto" }}>
        {loading ? <div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)" }}>불러오는 중...</div>
          : loadErr ? <div style={{ padding: 40, textAlign: "center", color: "var(--danger)" }}>명단을 불러오지 못했습니다. <button className="btn btn-secondary btn-sm" onClick={load} style={{ marginLeft: 6 }}>다시 불러오기</button></div>
          : filtered.length === 0 ? <div style={{ padding: 40, textAlign: "center", color: "var(--fg-3)" }}>{scope.none ? `이 계정에 ${["viewer", "edu", "site_manager", "site_staff"].includes(role) ? "" : "사업본부나 "}담당 사업장이 지정되어 있지 않아 보이는 명단이 없습니다. 시스템 관리자에게 지정을 요청해 주세요.` : rows.length === 0 ? "등록된 관리감독자가 없습니다. 「관리감독자 추가」 또는 「엑셀 일괄 등록」으로 채워 주세요." : "조건에 맞는 사람이 없습니다."}</div>
          : (
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 920 }}>
              <thead><tr style={{ background: "var(--bg-sunk)" }}>
                {["사업장", "성명", "직종", "선임일", "관리감독자교육 이수일", "권한부여", "최근 평가", ""].map((h, i) => <th key={i} style={th}>{h}</th>)}
              </tr></thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id}>
                    <td style={{ ...td, fontWeight: 600 }}>{r.siteName}{r.hqTeam ? <div style={{ fontSize: 11, color: "var(--fg-3)" }}>{r.hqTeam}</div> : null}</td>
                    <td style={td}>{r.name}</td>
                    <td style={td}>{r.jikjong || ""}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{r.appointedAt || <span style={{ color: "var(--fg-4)" }}>미입력</span>}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{r.eduDate || <span style={{ color: "var(--fg-4)" }}>미입력</span>}</td>
                    <td style={td}>{r.authNote ? <span style={{ color: "#15803d" }} title={r.authNote}>✓</span> : <span style={{ color: "var(--fg-4)" }}>미기록</span>}</td>
                    <td style={td}>{r.evalDate || r.evalResult ? <span>{r.evalResult || ""}{r.evalDate ? <span style={{ color: "var(--fg-3)", fontSize: 11 }}> · {r.evalDate}</span> : ""}</span> : <span style={{ color: "var(--fg-4)" }}>미평가</span>}</td>
                    <td style={{ ...td, whiteSpace: "nowrap", textAlign: "right" }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => setEdit(r)}>{canWrite ? "수정" : "보기"}</button>
                      {canWrite && <button className="btn btn-ghost btn-sm" style={{ color: "#b91c1c" }} onClick={() => del(r)}>삭제</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>

      {edit && <SupervisorEditor sup={edit === "new" ? null : edit} sites={sites} canWrite={canWrite} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
      {bulk && <SupervisorBulkModal sites={sites} limited={!!scope.siteIds} onClose={() => setBulk(false)} onDone={() => { setBulk(false); load(); }} />}
    </div>
  );
}

function SupervisorEditor({ sup, sites, canWrite, onClose, onSaved }) {
  const [f, setF] = React.useState(() => ({
    siteId: (sup && sup.siteId) || "", name: (sup && sup.name) || "", jikjong: (sup && sup.jikjong) || "",
    hqTeam: (sup && sup.hqTeam) || "", appointedAt: (sup && sup.appointedAt) || "", eduDate: (sup && sup.eduDate) || "",
    authNote: (sup && sup.authNote) || "", evalDate: (sup && sup.evalDate) || "", evalResult: (sup && sup.evalResult) || "", note: (sup && sup.note) || "",
  }));
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState("");
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const locked = !canWrite;
  const save = async () => {
    if (!f.siteId) { setErr("사업장을 선택하세요."); return; }
    if (!f.name.trim()) { setErr("성명을 입력하세요."); return; }
    setSaving(true); setErr("");
    try {
      const url = sup ? "/api/supervisors/" + sup.id : "/api/supervisors";
      const res = await fetch(url, { method: sup ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "저장 실패");
      onSaved();
    } catch (e) { setErr(e.message || "저장 실패"); setSaving(false); }
  };
  const lbl = { fontSize: 12, fontWeight: 700, color: "var(--fg-3)", display: "block", margin: "10px 0 4px" };
  const inp = { width: "100%", border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box", background: "var(--bg-elev)", color: "var(--fg)" };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 560, width: "95%", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
        <div className="modal-hd"><h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{sup ? "관리감독자 수정" : "관리감독자 추가"}</h2><button onClick={onClose} style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "var(--fg-3)" }}>×</button></div>
        <div style={{ padding: "0 20px 10px", overflowY: "auto", flex: 1 }}>
          <label style={lbl}>사업장 *</label>
          <SiteSelect sites={sites} value={f.siteId} disabled={locked} onChange={v => set("siteId", v)} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div><label style={lbl}>성명 *</label><input style={inp} value={f.name} disabled={locked} onChange={e => set("name", e.target.value)} /></div>
            <div><label style={lbl}>직종</label><input style={inp} value={f.jikjong} disabled={locked} onChange={e => set("jikjong", e.target.value)} placeholder="현장직 / 사무직 등" /></div>
            <div><label style={lbl}>본부·팀 (참고)</label><input style={inp} value={f.hqTeam} disabled={locked} onChange={e => set("hqTeam", e.target.value)} /></div>
            <div><label style={lbl}>관리감독자 선임일</label><input type="date" min="1920-01-01" max="2100-12-31" style={inp} value={f.appointedAt} disabled={locked} onChange={e => set("appointedAt", e.target.value)} /></div>
            <div><label style={lbl}>관리감독자교육 이수일</label><input type="date" min="1920-01-01" max="2100-12-31" style={inp} value={f.eduDate} disabled={locked} onChange={e => set("eduDate", e.target.value)} /></div>
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 800, margin: "16px 0 2px", paddingTop: 12, borderTop: "1px solid var(--line)" }}>권한 부여와 평가 (제5호)</div>
          <label style={lbl}>권한 부여 내용 (업무·예산 등)</label>
          <textarea style={{ ...inp, minHeight: 60, resize: "vertical", lineHeight: 1.6 }} value={f.authNote} disabled={locked} onChange={e => set("authNote", e.target.value)} placeholder="예: 담당 공정의 안전점검·개선 요청 권한, 필요 예산 신청 권한 부여" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div><label style={lbl}>평가일</label><input type="date" min="1920-01-01" max="2100-12-31" style={inp} value={f.evalDate} disabled={locked} onChange={e => set("evalDate", e.target.value)} /></div>
            <div><label style={lbl}>평가 결과</label><input style={inp} value={f.evalResult} disabled={locked} onChange={e => set("evalResult", e.target.value)} placeholder="예: 우수 / 보통 / 보완 필요" /></div>
          </div>
          <label style={lbl}>비고</label><textarea style={{ ...inp, minHeight: 48, resize: "vertical" }} value={f.note} disabled={locked} onChange={e => set("note", e.target.value)} />
          {err && <div style={{ color: "#b91c1c", fontSize: 13, marginTop: 10 }}>{err}</div>}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", padding: "12px 20px", borderTop: "1px solid var(--line)" }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>{locked ? "닫기" : "취소"}</button>
          {!locked && <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "저장 중..." : "저장"}</button>}
        </div>
      </div>
    </div>
  );
}

// 엑셀 일괄 등록: 성명·부서(=사업장)·과정5(본부팀)·교육일자 열을 읽음
function SupervisorBulkModal({ sites, limited, onClose, onDone }) {
  const [rows, setRows] = React.useState(null);
  const [err, setErr] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState(null);

  const pick = (r, ...keys) => { for (const k of Object.keys(r)) { const kk = svNorm(k); if (keys.some(w => kk.includes(svNorm(w)))) { const v = r[k]; if (v !== "" && v != null) return v; } } return ""; };
  const onFile = (file) => {
    setErr(""); setResult(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = window.XLSX.read(new Uint8Array(e.target.result), { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const raw = window.XLSX.utils.sheet_to_json(ws, { defval: "" });
        const parsed = raw.map(r => ({
          name: String(pick(r, "성명", "이름") || "").trim(),
          siteName: String(pick(r, "부서", "사업장") || "").trim(),
          hqTeam: String(pick(r, "과정", "본부", "팀") || "").trim(),
          jikjong: String(pick(r, "사무직", "직종", "직군") || "").trim(),
          eduDate: svExcelDate(pick(r, "교육일자", "교육일", "이수일")),
        })).filter(x => x.name && x.siteName);
        if (!parsed.length) { setErr("성명과 사업장(부서) 열을 찾지 못했습니다. 열 제목을 확인해 주세요."); return; }
        // 사업장 매칭: 정확 → 괄호 제거 → 법인격 표기(㈜/(주)/주식회사) 통일 → 한쪽이 다른쪽을 포함
        const norm = (n) => svNorm(n).replace(/\([^)]*\)/g, "");
        const corp = (n) => svCorpStrip(norm(n));
        const siteExact = new Set(sites.map(s => svNorm(s.사업장명 || s.name)));
        const siteLoose = new Set(sites.map(s => norm(s.사업장명 || s.name)));
        const siteCorp = new Set(sites.map(s => corp(s.사업장명 || s.name)));
        const siteCorpArr = sites.map(s => corp(s.사업장명 || s.name)).filter(Boolean);
        const tryMatch = (sn) => {
          const ex = svNorm(sn), lo = norm(sn), co = corp(sn);
          if (siteExact.has(ex) || siteLoose.has(lo) || siteCorp.has(co)) return true;
          if (co.length >= 3 && siteCorpArr.some(d => d.includes(co) || co.includes(d))) return true;
          return false;
        };
        parsed.forEach(p => {
          p.matched = tryMatch(p.siteName);
          if (!p.matched) {
            const alias = SV_HQ_ALIAS[svNorm(p.siteName)] || SV_HQ_ALIAS[svNorm(p.siteName).replace(/\d+팀.*$/, "").replace(/운영팀$/, "")];
            if (alias && tryMatch(alias)) { p.siteName = alias; p.matched = true; }
          }
        });
        setRows(parsed);
      } catch (ex) { setErr("엑셀을 읽지 못했습니다: " + (ex.message || ex)); }
    };
    reader.readAsArrayBuffer(file);
  };
  const [editIdx, setEditIdx] = React.useState(-1);
  const matchedCount = (rows || []).filter(r => r.matched).length;
  const hqCount = (rows || []).filter(r => !r.matched).length;
  const totalValid = (rows || []).filter(r => r.name).length;
  const rematching = React.useRef(null);
  const updateSiteName = (idx, val) => {
    const nr = [...rows]; nr[idx] = { ...nr[idx], siteName: val };
    setRows(nr);
    clearTimeout(rematching.current);
    rematching.current = setTimeout(() => {
      const norm = (n) => svNorm(n).replace(/\([^)]*\)/g, "");
      const corp = (n) => svCorpStrip(norm(n));
      const siteExact = new Set(sites.map(s => svNorm(s.사업장명 || s.name)));
      const siteLoose = new Set(sites.map(s => norm(s.사업장명 || s.name)));
      const siteCorp = new Set(sites.map(s => corp(s.사업장명 || s.name)));
      const siteCorpArr = sites.map(s => corp(s.사업장명 || s.name)).filter(Boolean);
      const tryM = (sn) => { const ex = svNorm(sn), lo = norm(sn), co = corp(sn); return siteExact.has(ex) || siteLoose.has(lo) || siteCorp.has(co) || (co.length >= 3 && siteCorpArr.some(d => d.includes(co) || co.includes(d))); };
      const r = nr[idx]; r.matched = tryM(r.siteName);
      if (!r.matched) { const alias = SV_HQ_ALIAS[svNorm(r.siteName)] || SV_HQ_ALIAS[svNorm(r.siteName).replace(/\d+팀.*$/, "").replace(/운영팀$/, "")]; if (alias && tryM(alias)) { r.siteName = alias; r.matched = true; } }
      setRows([...nr]);
    }, 300);
  };
  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/supervisors/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "등록 실패");
      setResult(j);
    } catch (e) { setErr(e.message || "등록 실패"); }
    setBusy(false);
  };
  const td = { padding: "5px 8px", fontSize: 12.5, borderBottom: "1px solid var(--line-2, var(--line))" };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 760, width: "96%", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
        <div className="modal-hd"><h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>관리감독자 엑셀 일괄 등록</h2><button onClick={onClose} style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "var(--fg-3)" }}>×</button></div>
        <div style={{ padding: "0 20px 10px", overflowY: "auto", flex: 1 }}>
          {!result && (
            <div style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", borderRadius: 8, padding: "8px 12px", margin: "6px 0 10px", lineHeight: 1.6 }}>
              엑셀에 <b>성명 · 부서(사업장) · 교육일자</b> 열이 있으면 됩니다. 사업장 이름으로 자동 연결되고, 본사 부서(사업장 매칭 안 됨)도 부서명 그대로 등록됩니다.{limited && <> <b>다른 사업본부 사람은 등록할 때 빠지고</b>, 누가 빠졌는지 알려 드립니다.</>}
            </div>
          )}
          {!rows && !result && <input type="file" accept=".xlsx,.xls" onChange={e => { const f = e.target.files && e.target.files[0]; if (f) onFile(f); }} />}
          {err && <div style={{ color: "#b91c1c", fontSize: 13, margin: "8px 0" }}>{err}</div>}
          {rows && !result && (
            <>
              <div style={{ fontSize: 13, margin: "8px 0" }}>읽은 행 <b>{rows.length}</b>명 · 사업장 연결 <b style={{ color: "#15803d" }}>{matchedCount}</b>명{hqCount > 0 && <> · 본사/부서 <b style={{ color: "#2563eb" }}>{hqCount}</b>명(부서명으로 등록)</>}</div>
              <div style={{ maxHeight: 320, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr style={{ background: "var(--bg-sunk)" }}>{["연결", "성명", "사업장", "교육일자"].map((h, i) => <th key={i} style={{ ...td, textAlign: "left", fontWeight: 700 }}>{h}</th>)}</tr></thead>
                  <tbody>{rows.map((r, i) => (
                    <tr key={i} style={{ background: r.matched ? "transparent" : "rgba(37,99,235,.06)" }}>
                      <td style={td}>{r.matched ? "✓" : <span style={{ color: "#2563eb" }}>본사</span>}</td><td style={td}>{r.name}</td>
                      <td style={td}>{editIdx === i
                        ? <input value={r.siteName} onChange={e => updateSiteName(i, e.target.value)} onBlur={() => setEditIdx(-1)} onKeyDown={e => { if (e.key === "Enter") setEditIdx(-1); }} autoFocus style={{ width: "100%", fontSize: 12.5, padding: "2px 4px", border: "1px solid var(--accent)", borderRadius: 4, outline: "none" }} />
                        : <span onClick={() => setEditIdx(i)} style={{ cursor: "pointer", borderBottom: "1px dashed var(--fg-4, #aaa)" }} title="클릭하여 수정">{r.siteName}</span>
                      }</td>
                      <td style={td}>{r.eduDate}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          )}
          {result && (
            <div style={{ padding: "14px 4px", fontSize: 14 }}>
              <div style={{ fontWeight: 700, color: "#15803d", marginBottom: 6 }}>{result.added}명을 등록했습니다.{result.skipped > 0 && ` (이미 등록된 ${result.skipped}명은 건너뜀)`}</div>
              {result.unmatched && result.unmatched.length > 0 && <div style={{ fontSize: 13, color: "#2563eb" }}>사업장 매칭 없이 부서명으로 등록된 {result.unmatched.length}명: {[...new Set(result.unmatched)].slice(0, 10).join(", ")}{[...new Set(result.unmatched)].length > 10 ? " 외" : ""}</div>}
              {result.outOfScope && result.outOfScope.length > 0 && <div style={{ fontSize: 13, color: "#b91c1c", marginTop: 6, lineHeight: 1.6 }}>담당하지 않는 사업장이거나 다른 본부여서 등록하지 않은 {result.outOfScope.length}명: {[...new Set(result.outOfScope)].slice(0, 10).join(", ")}{[...new Set(result.outOfScope)].length > 10 ? " 외" : ""}. 등록이 필요하면 안전관리자나 시스템 관리자에게 요청해 주세요.</div>}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", padding: "12px 20px", borderTop: "1px solid var(--line)" }}>
          {result ? <button className="btn btn-primary" onClick={onDone}>완료</button>
            : <>
                <button className="btn btn-secondary" onClick={onClose} disabled={busy}>취소</button>
                {rows && <button className="btn btn-primary" onClick={submit} disabled={busy || totalValid === 0}>{busy ? "등록 중..." : `${totalValid}명 등록하기`}</button>}
              </>}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { SupervisorsView, SupervisorEditor, SupervisorBulkModal });
