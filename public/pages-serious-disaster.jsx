// 윌앤비전 - 중대재해처벌법 대응 (허브: 대응서류 목록 → 클릭 진입)
//   · '작성 필요'(사업장)와 '본사 제공'을 한눈에. 클릭하면 상세/작성 화면으로 진입.
//   · 각 서류의 이름·설명·주기는 관리자(admin·safety)가 팝업에서 직접 수정 → DB(app_settings) 저장.
//   · 작성 화면(훈련보고서·매뉴얼·예산 등)은 단계별로 추가.

// 대응서류 기본 목록 (설명은 관리자가 수정 가능 → 저장되면 이 기본값 위에 덮어씀)
//   owner: "site"(사업장 작성) | "hq"(본사 제공)
//   route: 작성/보기 화면 route 이름(아직 없으면 ready:false → '준비 중')
const SD_DOCS = [
  { id: "goal-policy",   no: "3.3.1",  short: "안전보건 목표 및 경영방침", name: "안전보건 목표 및 경영방침 (시행령 제4조 제1호)", owner: "hq", icon: "shield", ready: false,
    desc: "전사 안전보건 목표와 경영방침. 본사에서 제공합니다." },
  { id: "dedicated-org", no: "3.3.2",  short: "안전보건 전담조직의 구성", name: "안전보건 전담조직의 구성 (시행령 제4조 제2호)", owner: "hq", icon: "users", ready: false,
    desc: "안전보건 전담조직 구성 자료. 본사에서 제공합니다." },
  { id: "hazard-process", no: "3.3.3", short: "유해위험요인 확인 및 개선 업무절차 마련", name: "유해위험요인 확인 및 개선 업무절차의 마련", owner: "site", icon: "alert", ready: true, nav: { name: "sd-hazard" }, cycle: "반기 1회",
    desc: "산업안전보건법상 위험성평가를 실시하면 이 의무를 이행한 것으로 갈음할 수 있습니다. 안내문을 확인하고 위험성평가로 이동하세요." },
  { id: "budget",        no: "3.3.4",  short: "인력·시설·장비 및 예산의 편성과 집행", name: "인력 · 시설 · 장비 및 예산의 편성과 집행", owner: "site", icon: "chart", ready: true, nav: { name: "site-budget" }, cycle: "연 1회",
    desc: "사업장 산출내역서를 바탕으로 예산을 작성합니다. 최초 작성 후 집행 실적 증빙을 기록해 두면 좋습니다." },
  { id: "manager-eval",  no: "3.3.5",  short: "안전보건관리책임자등의 권한 부여와 평가", name: "안전보건관리책임자 등의 권한 부여와 평가", owner: "site", icon: "doc", ready: true, nav: { name: "supervisors" }, cycle: "반기 1회",
    desc: "사업장별 관리감독자 현황(선임·교육이수)과 권한 부여·평가를 관리합니다. 안전보건관리책임자 평가 자료는 본사에서 함께 제공합니다." },
  { id: "expert-staff",  no: "3.3.6",  short: "안전보건 전문인력의 배치", name: "안전보건 전문인력의 배치", owner: "hq", icon: "users", ready: false,
    desc: "안전보건 전문인력 배치 현황. 본사에서 제공합니다." },
  { id: "worker-opinion", no: "3.3.7", short: "종사자 의견 청취 절차의 마련", name: "종사자 의견 청취 절차의 마련", owner: "site", icon: "inbox", ready: true, nav: { name: "category", id: "worker-feedback" }, cycle: "반기 1회",
    desc: "종사자 의견 청취 자료를 확인하고 반기마다 청취 결과를 남깁니다." },
  { id: "drill-report",  no: "3.3.8",  short: "중대산업재해 대응 매뉴얼의 마련 및 매뉴얼에 따른 조치여부 점검", name: "중대산업재해 대응 매뉴얼의 마련 및 매뉴얼에 따른 조치여부 점검", owner: "site", icon: "alert", ready: true, nav: { name: "drill-report" }, cycle: "반기 1회",
    desc: "본사 제공 매뉴얼(조직도·작성자·작성일자·비상연락망만 사업장 입력)에 따라 반기마다 훈련을 하고, 그 조치여부를 반기 대응훈련 보고서(시나리오 13종)로 점검·기록합니다. 저장하면 본사가 사업장별로 모아 봅니다." },
  { id: "contracting",   no: "3.3.9",  short: "도급·용역·위탁 시 기준과 절차의 마련", name: "도급 · 용역 · 위탁 시 기준과 절차의 마련", owner: "hq", icon: "doc", ready: false, cycle: "반기 1회",
    desc: "도급·용역·위탁 시 안전보건 확보 기준과 절차. 본사에서 제공합니다." },
  { id: "law-check",     no: "3.3.10", short: "안전보건 관계법령 이행여부 점검", name: "안전보건 관계법령 이행여부 점검", owner: "site", icon: "check-square", ready: true, nav: { name: "law-check" }, cycle: "반기 1회",
    desc: "본사가 제공하는 체크리스트로 사업장이 이행 여부를 점검·작성합니다." },
];
// 상단 메뉴(중대재해처벌법 대응 > 대응 서류)가 같은 목록을 씀
window.WV_SD_DOCS = SD_DOCS;

const SD_SETTINGS_KEY = "serious_disaster_docs";

// 기본 목록 + 관리자 수정값(이름·설명·자료) + 안전보건게시판 연결 자료를 합침
function sdMergeDocs(over, board) {
  return SD_DOCS.map(d => {
    const o = (over && over[d.id]) || {};
    // 게시판에서 가져온 자료는 게시판의 최신 파일을 따라간다
    const b = o.boardId ? (board || []).find(x => String(x.id) === String(o.boardId)) : null;
    return { ...d, ...o, ...(b && b.fileUrl ? { fileUrl: b.fileUrl, fileName: b.fileName || b.title, fromBoard: true, boardTitle: b.title } : {}) };
  });
}

function SeriousDisasterHub({ onNav, currentUser, initialDoc }) {
  const canEdit = ["admin", "safety", "ceo", "hs_chief"].includes(currentUser && currentUser.role);
  const [over, setOver] = React.useState({});       // { id: {name, desc, cycle} }
  const [sel, setSel] = React.useState(null);        // 상세 팝업 대상 id
  const [editing, setEditing] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", desc: "", cycle: "" });
  const [saving, setSaving] = React.useState(false);

  // 상단 메뉴에서 특정 서류를 눌러 들어온 경우 바로 그 서류 안내를 연다
  React.useEffect(() => { if (initialDoc) { setSel(initialDoc); setEditing(false); } }, [initialDoc]);

  // 안전보건게시판에 올라간 파일(같은 자료를 두 번 올리지 않도록 가져다 쓸 수 있게)
  const [board, setBoard] = React.useState([]);
  const [notice, setNotice] = React.useState("");
  React.useEffect(() => {
    let alive = true;
    fetch("/api/safety-board").then(r => (r.ok ? r.json() : null))
      .then(d => { if (alive && d && Array.isArray(d.items)) setBoard(d.items); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // 저장된 수정값 로드
  React.useEffect(() => {
    let alive = true;
    fetch("/api/settings/" + SD_SETTINGS_KEY)
      .then(r => r.json())
      .then(d => { if (alive && d && d.value && typeof d.value === "object") setOver(d.value); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // 기본값 + 수정값 병합
  const docs = sdMergeDocs(over, board);
  const docById = (id) => docs.find(d => d.id === id);
  const current = sel ? docById(sel) : null;


  const [uploading, setUploading] = React.useState(false);
  const putOver = async (next) => {
    const r = await fetch("/api/settings/" + SD_SETTINGS_KEY, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: next }),
    });
    if (!r.ok) throw new Error("저장 실패");
    setOver(next);
  };
  // 본사 제공 자료(PDF 등) 올리기: 관리자급만. 모든 사용자는 '자료 보기'로 열람
  const attachFile = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const up = await window.WV_API.uploadFile(file);
      if (!up || up.error || !up.url) throw new Error((up && up.error) || "업로드 실패");
      const cur = { ...(over[sel] || {}), fileUrl: up.url, fileName: up.name || file.name };
      delete cur.boardId;
      await putOver({ ...over, [sel]: cur });
      setNotice("자료를 올렸습니다.");
    } catch (e) { window.alert("자료를 올리지 못했습니다: " + (e.message || e)); }
    setUploading(false);
  };
  // 안전보건게시판의 파일을 이 서류의 자료로 연결
  const pickFromBoard = async (boardId) => {
    if (!boardId) return;
    try {
      const cur = { ...(over[sel] || {}), boardId: String(boardId) };
      delete cur.fileUrl; delete cur.fileName;
      await putOver({ ...over, [sel]: cur });
      setNotice("안전보건게시판 자료를 연결했습니다.");
    } catch (e) { window.alert("자료를 연결하지 못했습니다: " + (e.message || e)); }
  };
  const removeFile = async () => {
    if (!window.confirm("올려 둔 자료를 내릴까요?")) return;
    try {
      const cur = { ...(over[sel] || {}) }; delete cur.fileUrl; delete cur.fileName; delete cur.boardId;
      await putOver({ ...over, [sel]: cur });
    } catch (e) { window.alert("자료를 내리지 못했습니다."); }
  };
  const openDoc = (d) => { setSel(d.id); setEditing(false); setNotice(""); };
  const startEdit = () => { setForm({ name: current.name || "", desc: current.desc || "", cycle: current.cycle || "" }); setEditing(true); };

  const saveEdit = async () => {
    setSaving(true);
    const next = { ...over, [sel]: { ...(over[sel] || {}), name: form.name.trim(), desc: form.desc.trim(), cycle: form.cycle.trim() } };
    try {
      await fetch("/api/settings/" + SD_SETTINGS_KEY, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: next }),
      });
      setOver(next);
      setEditing(false);
    } catch (e) {
      window.alert("저장에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    }
    setSaving(false);
  };

  const OwnerBadge = ({ owner }) => (
    owner === "site"
      ? <span style={{ fontSize: 11, fontWeight: 800, color: "#b45309", background: "rgba(245,158,11,0.14)", border: "1px solid rgba(245,158,11,0.35)", borderRadius: 999, padding: "2px 9px" }}>작성 필요</span>
      : <span style={{ fontSize: 11, fontWeight: 800, color: "#1d4ed8", background: "rgba(59,130,246,0.12)", border: "1px solid rgba(59,130,246,0.3)", borderRadius: 999, padding: "2px 9px" }}>본사 제공</span>
  );

  const siteDocs = docs.filter(d => d.owner === "site");
  const hqDocs = docs.filter(d => d.owner === "hq");

  const Card2 = ({ d, accent }) => (
    <button onClick={() => openDoc(d)}
      style={{ textAlign: "left", cursor: "pointer", width: "100%", background: "var(--bg-elev)",
        border: "1px solid var(--line)", borderLeft: `4px solid ${accent}`, borderRadius: 10,
        padding: "12px 14px", display: "flex", gap: 10, alignItems: "center", transition: "box-shadow .15s" }}
      onMouseEnter={e => e.currentTarget.style.boxShadow = "0 4px 14px rgba(0,0,0,.08)"}
      onMouseLeave={e => e.currentTarget.style.boxShadow = "none"}>
      <div style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 8, display: "grid", placeItems: "center",
        background: accent === "#b45309" ? "rgba(180,83,9,.1)" : "rgba(29,78,216,.1)", color: accent, fontSize: 11, fontWeight: 900 }}>
        {d.no.replace("3.3.","")}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {d.short}
        </div>
      </div>
      <div style={{ display: "flex", gap: 5, alignItems: "center", flexShrink: 0 }}>
        {d.fileUrl && <span style={{ fontSize: 10.5, fontWeight: 800, color: "#15803d", background: "rgba(22,163,74,.1)", borderRadius: 999, padding: "2px 7px" }}>자료</span>}
        {d.cycle && <span style={{ fontSize: 10.5, color: "var(--fg-3)", background: "var(--bg-sunk)", borderRadius: 999, padding: "2px 7px" }}>{d.cycle}</span>}
      </div>
      <Icon name="chevron-right" size={14} style={{ color: "var(--fg-4)", flexShrink: 0 }} />
    </button>
  );

  const GroupCard = ({ title, accent, icon, items }) => (
    <div style={{ background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden", boxShadow: "var(--shadow)" }}>
      <div style={{ background: accent, color: "#fff", padding: "14px 18px", display: "flex", alignItems: "center", gap: 10 }}>
        <Icon name={icon} size={18} />
        <span style={{ fontWeight: 800, fontSize: 15 }}>{title}</span>
        <span style={{ marginLeft: "auto", fontSize: 12, opacity: .8 }}>{items.length}건</span>
      </div>
      <div style={{ padding: 10, display: "grid", gap: 6 }}>
        {items.map(d => <Card2 key={d.id} d={d} accent={accent} />)}
      </div>
    </div>
  );

  const inp = { width: "100%", padding: "9px 11px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 13.5, background: "var(--bg)", color: "var(--fg-1)", boxSizing: "border-box" };

  return (
    <div className="content" style={{ maxWidth: 860 }}>
      <h1 className="content-title">중대재해처벌법 대응</h1>
      <p className="meta" style={{ marginTop: 4, marginBottom: 20, fontSize: 13.5, lineHeight: 1.6 }}>
        시행령 제4조·제5조 항목별 대응 서류입니다. 항목을 눌러 작성하거나 본사 자료를 확인하세요.
        {canEdit && <span style={{ color: "var(--fg-4)" }}> · 항목을 눌러 설명을 수정할 수 있습니다.</span>}
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
        <GroupCard title="사업장 작성 서류" accent="#b45309" icon="edit-3" items={siteDocs} />
        <GroupCard title="본사 제공 서류" accent="#1d4ed8" icon="briefcase" items={hqDocs} />
      </div>

      {current && (
        <div onClick={() => setSel(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "grid", placeItems: "center", zIndex: 50, padding: 16 }}>
          <div onClick={e => e.stopPropagation()}
            style={{ background: "var(--bg-elev)", borderRadius: "var(--r-lg, 14px)", maxWidth: 480, width: "100%", padding: 24, boxShadow: "0 20px 50px rgba(0,0,0,0.3)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, display: "grid", placeItems: "center",
                background: current.owner === "site" ? "rgba(245,158,11,0.12)" : "rgba(59,130,246,0.1)",
                color: current.owner === "site" ? "#b45309" : "#1d4ed8" }}>
                <Icon name={current.icon} size={20} />
              </div>
              <div style={{ fontWeight: 800, fontSize: 16, flex: 1 }}>{editing ? "서류 설명 수정" : current.name}</div>
            </div>

            {editing ? (
              <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-3)" }}>서류 이름
                  <input style={{ ...inp, marginTop: 4 }} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
                </label>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-3)" }}>주기 (없으면 비워두기)
                  <input style={{ ...inp, marginTop: 4 }} value={form.cycle} onChange={e => setForm(f => ({ ...f, cycle: e.target.value }))} placeholder="예: 반기 1회 / 연 1회" />
                </label>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-3)" }}>설명
                  <textarea style={{ ...inp, marginTop: 4, minHeight: 96, resize: "vertical", lineHeight: 1.6 }} value={form.desc} onChange={e => setForm(f => ({ ...f, desc: e.target.value }))} />
                </label>
              </div>
            ) : (
              <>
                <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
                  <OwnerBadge owner={current.owner} />
                  {current.cycle && <span style={{ fontSize: 11, color: "var(--fg-3)", background: "var(--bg-sunk)", border: "1px solid var(--line)", borderRadius: 999, padding: "2px 8px" }}>{current.cycle}</span>}
                </div>
                <p style={{ fontSize: 13.5, color: "var(--fg-2)", lineHeight: 1.6, margin: "0 0 14px", whiteSpace: "pre-wrap" }}>{current.desc}</p>
                {(() => {
                  const boardFiles = board.filter(x => x.fileUrl);
                  const picker = canEdit && boardFiles.length > 0 ? (
                    <select value="" onChange={e => { pickFromBoard(e.target.value); e.target.value = ""; }}
                      style={{ padding: "6px 8px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12.5, background: "var(--bg-elev)", color: "var(--fg)", maxWidth: 220 }}>
                      <option value="">안전보건게시판에서 가져오기</option>
                      {boardFiles.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
                    </select>
                  ) : null;
                  const upBtn = (label) => (
                    <label className={"btn btn-sm " + (current.fileUrl ? "btn-secondary" : "btn-primary")} style={{ cursor: "pointer" }}>
                      {uploading ? "올리는 중..." : label}
                      <input type="file" style={{ display: "none" }} onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; attachFile(f); }} />
                    </label>
                  );
                  if (current.fileUrl) return (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: "var(--bg-sunk)", border: "1px solid var(--line)", borderRadius: 10, padding: "9px 12px", margin: "0 0 16px" }}>
                      <span style={{ fontSize: 13, fontWeight: 700, flex: 1, minWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>📄 {current.fileName || "본사 제공 자료"}{current.fromBoard ? " (안전보건게시판)" : ""}</span>
                      <a className="btn btn-primary btn-sm" href={current.fileUrl} target="_blank" rel="noopener noreferrer">자료 보기</a>
                      <a className="btn btn-secondary btn-sm" href={window.WV_fileDl ? window.WV_fileDl(current.fileUrl, current.fileName) : current.fileUrl} download={current.fileName || true}>다운로드</a>
                      {canEdit && upBtn("직접 올려 교체")}
                      {picker}
                      {canEdit && <button className="btn btn-ghost btn-sm" onClick={removeFile}>내리기</button>}
                    </div>
                  );
                  if (current.owner === "hq" || canEdit) return (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", border: "1px dashed var(--line)", borderRadius: 10, padding: "9px 12px", margin: "0 0 16px", fontSize: 12.5, color: "var(--fg-3)" }}>
                      <span style={{ flex: 1, minWidth: 140 }}>{canEdit ? "아직 연결된 자료가 없습니다. 파일을 올리거나 안전보건게시판의 자료를 가져오세요." : "본사에서 자료를 올리면 여기에서 볼 수 있습니다."}</span>
                      {canEdit && upBtn("자료 올리기")}
                      {picker}
                    </div>
                  );
                  return null;
                })()}
                {notice && <div style={{ fontSize: 12, color: "#15803d", margin: "-8px 0 12px" }}>{notice}</div>}
              </>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <div>
                {canEdit && !editing && (
                  <button className="btn btn-secondary" onClick={startEdit}>✎ 설명 수정</button>
                )}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {editing ? (
                  <>
                    <button className="btn btn-secondary" onClick={() => setEditing(false)} disabled={saving}>취소</button>
                    <button className="btn btn-primary" onClick={saveEdit} disabled={saving}>{saving ? "저장 중..." : "저장"}</button>
                  </>
                ) : (
                  <>
                    <button className="btn btn-secondary" onClick={() => setSel(null)}>닫기</button>
                    {current.ready && (current.nav || current.route)
                      ? <button className="btn btn-primary" onClick={() => { const r = current.nav || { name: current.route }; setSel(null); onNav(r); }}>
                          {current.owner === "site" ? "작성하기" : "열기"}
                        </button>
                      : (current.fileUrl
                          ? null
                          : <button className="btn btn-primary" disabled style={{ opacity: 0.55, cursor: "default" }}>{current.owner === "hq" ? "자료 준비 중" : "작성 화면 준비 중"}</button>)}
                  </>
                )}
              </div>
            </div>
            {!editing && !current.ready && !current.fileUrl && (
              <p style={{ fontSize: 11.5, color: "var(--fg-4)", margin: "12px 0 0", textAlign: "right" }}>
                작성·보기 화면은 순차적으로 추가됩니다.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}



// ─────────────────────────────────────────────────────────
// 법 제4조 제1항(원문) → 시행령 구체 항목. 항목을 누르면 작성 화면으로 가거나 본사 제공 자료를 받는다
// ─────────────────────────────────────────────────────────
const SD_LAW_ITEMS = [
  { ho: 1, color: "#1e5fcf", text: "재해예방에 필요한 인력 및 예산 등 안전보건관리체계의 구축 및 그 이행에 관한 조치",
    decree: "시행령 제4조", docs: ["goal-policy", "dedicated-org", "hazard-process", "budget", "manager-eval", "expert-staff", "worker-opinion", "drill-report", "contracting"] },
  { ho: 2, color: "#c2410c", text: "재해 발생 시 재발방지 대책의 수립 및 그 이행에 관한 조치" },
  { ho: 3, color: "#6d3fc0", text: "중앙행정기관ㆍ지방자치단체가 관계 법령에 따라 개선, 시정 등을 명한 사항의 이행에 관한 조치" },
  { ho: 4, color: "#13795b", text: "안전ㆍ보건 관계 법령에 따른 의무이행에 필요한 관리상의 조치",
    decree: "시행령 제5조", doc: "law-check",
    lines: ["관계법령 의무이행 여부 점검 (반기 1회)", "의무 미이행 시 개선 조치 (인력 배치·예산 편성)", "안전보건 교육 실시 여부 점검 (반기 1회)", "교육 미실시 시 실시 조치 (이행 지시·예산 확보)"] },
];
const SD_LAW_CSS = `
.sdl-pair{display:grid;grid-template-columns:minmax(0,1fr) 40px minmax(0,1.3fr);align-items:stretch;margin-bottom:12px}
.sdl-law{border-radius:12px;padding:14px 16px;color:#fff;display:flex;flex-direction:column;gap:6px}
.sdl-law b{font-size:13.5px}
.sdl-law div{font-size:15px;font-weight:700;line-height:1.6}
.sdl-arrow{display:grid;place-items:center;font-size:22px;font-weight:800;color:var(--fg-3)}
.sdl-dec{border:2px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--bg-elev)}
.sdl-dec .t{font-size:13.5px;font-weight:800;margin:0 0 7px}
.sdl-dec ol{list-style:none;margin:0;padding:0;display:grid;gap:5px}
.sdl-it{display:flex;gap:9px;align-items:center;width:100%;font:inherit;font-size:13.5px;color:var(--fg);text-align:left;background:var(--bg-sunk);border:1px solid transparent;border-radius:8px;padding:6px 9px;cursor:pointer;text-decoration:none;box-sizing:border-box}
.sdl-it:hover{border-color:var(--primary,#1e5fcf);background:var(--primary-soft,rgba(30,95,207,.08))}
.sdl-it:focus-visible{outline:2px solid var(--primary,#1e5fcf);outline-offset:1px}
.sdl-it i{font-style:normal;min-width:44px;text-align:center;font-size:11.5px;font-weight:800;border-radius:6px;padding:1px 6px;color:#fff;flex-shrink:0}
.sdl-it span.n{flex:1;min-width:0;line-height:1.5}
.sdl-it span.a{font-size:11.5px;font-weight:700;color:var(--fg-3);white-space:nowrap}
.sdl-none{border:2px dashed var(--line);border-radius:12px;padding:10px 14px;display:flex;flex-direction:column;justify-content:center;gap:2px}
.sdl-none b{font-size:14px}
.sdl-none span{font-size:12.5px;color:var(--fg-3)}
.sdl-hint{margin:0;align-self:center;font-size:12.5px;color:var(--fg-3);background:var(--bg-sunk);border:1px dashed var(--line);border-radius:8px;padding:8px 12px;line-height:1.5}
@media (max-width:760px){.sdl-pair{grid-template-columns:minmax(0,1fr)}.sdl-arrow{transform:rotate(90deg);height:30px}.sdl-hint{margin-bottom:4px}}
`;
function SdLawMap({ onNav }) {
  const [over, setOver] = React.useState({});
  const [board, setBoard] = React.useState([]);
  React.useEffect(() => {
    let alive = true;
    fetch("/api/settings/" + SD_SETTINGS_KEY).then(r => r.json())
      .then(d => { if (alive && d && d.value && typeof d.value === "object") setOver(d.value); }).catch(() => {});
    fetch("/api/safety-board").then(r => (r.ok ? r.json() : null))
      .then(d => { if (alive && d && Array.isArray(d.items)) setBoard(d.items); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const docs = sdMergeDocs(over, board);
  const byId = (id) => docs.find(d => d.id === id);
  const nameOf = (d) => String((d && (d.name || d.short)) || "").replace(/\s*\(시행령[^)]*\)\s*$/, "");
  // 항목 하나: 본사 자료가 있으면 내려받기, 작성 화면이 있으면 그 화면으로, 아니면 서류 안내 창으로
  const Item = ({ d, label, tag, color }) => {
    if (!d) return null;
    const inner = (hint) => (<><i style={{ background: color }}>{tag}</i><span className="n">{label}</span><span className="a">{hint}</span></>);
    if (d.owner === "hq" && d.fileUrl) {
      return <li><a className="sdl-it" href={window.WV_fileDl ? window.WV_fileDl(d.fileUrl, d.fileName) : d.fileUrl} target="_blank" rel="noopener noreferrer" title="본사 제공 자료 내려받기">{inner("다운로드 ↓")}</a></li>;
    }
    const go = () => (d.owner === "site" && d.ready && d.nav) ? onNav(d.nav) : onNav({ name: "serious-disaster", doc: d.id });
    return <li><button type="button" className="sdl-it" onClick={go}>{inner(d.owner === "site" ? "작성 →" : "본사 제공")}</button></li>;
  };
  const box = { background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: "var(--r-md)", padding: "16px 20px", marginBottom: 12, boxShadow: "var(--shadow)" };
  return (
    <div style={box}>
      <style>{SD_LAW_CSS}</style>
      <h2 style={{ fontSize: 15, fontWeight: 800, margin: "0 0 6px" }}>사업주·경영책임자가 해야 할 일 (법 제4조 안전 및 보건 확보의무)</h2>
      <p style={{ fontSize: 13, lineHeight: 1.7, color: "var(--fg-2)", background: "var(--bg-sunk)", borderRadius: 8, padding: "9px 12px", margin: "0 0 8px" }}>
        <b>제4조 ①</b> 사업주 또는 경영책임자등은 사업주나 법인 또는 기관이 실질적으로 지배ㆍ운영ㆍ관리하는 사업 또는 사업장에서 종사자의 안전ㆍ보건상 유해 또는 위험을 방지하기 위하여 그 사업 또는 사업장의 특성 및 규모 등을 고려하여 다음 각 호에 따른 조치를 하여야 한다.
      </p>
      {/* 안내 문구를 오른쪽(시행령) 칸 위에 둠 */}
      <div className="sdl-pair" style={{ marginBottom: 8 }}>
        <div aria-hidden="true" />
        <div className="sdl-arrow" aria-hidden="true" />
        <p className="sdl-hint">오른쪽 항목을 누르면 서류 작성 화면으로 가거나, 본사 제공 자료를 내려받습니다.</p>
      </div>
      {SD_LAW_ITEMS.map(it => (
        <div key={it.ho} className="sdl-pair">
          <div className="sdl-law" style={{ background: it.color }}><b>{it.ho}호</b><div>{it.text}</div></div>
          <div className="sdl-arrow" aria-hidden="true">→</div>
          {it.docs ? (
            <div className="sdl-dec" style={{ borderColor: it.color }}>
              <div className="t">{it.decree}</div>
              <ol>{it.docs.map((id, k) => <Item key={id} d={byId(id)} label={nameOf(byId(id))} tag={"제" + (k + 1) + "호"} color={it.color} />)}</ol>
            </div>
          ) : it.lines ? (
            <div className="sdl-dec" style={{ borderColor: it.color }}>
              <div className="t">{it.decree}</div>
              <ol>{it.lines.map((t, k) => <Item key={k} d={byId(it.doc)} label={t} tag={"제" + (k + 1) + "호"} color={it.color} />)}</ol>
            </div>
          ) : (
            <div className="sdl-none"><b>시행령 없음</b><span>제2항이 제1호ㆍ제4호만 시행령으로 정하도록 함</span></div>
          )}
        </div>
      ))}
      <p style={{ fontSize: 13, color: "var(--fg-2)", background: "var(--bg-sunk)", borderRadius: 8, padding: "9px 12px", margin: "4px 0 0" }}><b>②</b> 제1항제1호ㆍ제4호의 조치에 관한 구체적인 사항은 대통령령으로 정한다.</p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// 3.1 중대재해처벌법이란? (안내 화면)
// ─────────────────────────────────────────────────────────
function SdIntroView({ onNav }) {
  const box = { background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: "var(--r-md)", padding: "16px 20px", marginBottom: 12, boxShadow: "var(--shadow)" };
  const h = { fontSize: 15, fontWeight: 800, margin: "0 0 8px" };
  const p = { fontSize: 13.5, lineHeight: 1.75, color: "var(--fg-2)", margin: "0 0 4px" };
  const li = { fontSize: 13.5, lineHeight: 1.75, color: "var(--fg-2)" };
  return (
    <div className="content" style={{ maxWidth: 1040 }}>
      <h1 className="content-title">중대재해처벌법이란?</h1>
      <p className="meta" style={{ marginTop: 4, marginBottom: 18 }}>사업주와 경영책임자가 안전·보건 확보 의무를 다하지 않아 중대재해가 발생하면 처벌하는 법입니다. 아래는 핵심만 쉽게 정리한 안내이며, 정확한 내용은 법령 원문과 고용노동부 해설서를 함께 확인하세요.</p>

      <div style={box}>
        <h2 style={h}>어떤 법인가요?</h2>
        <p style={p}>사업(장)에서 중대산업재해가 발생했을 때, 안전보건 확보 의무를 다하지 않은 사업주 또는 경영책임자 등을 처벌하는 법입니다. 상시근로자 5인 이상 사업장에 적용되며(2024. 1. 27.부터 50인 미만 사업장까지 확대), 5인 미만 사업장은 적용 대상이 아닙니다.</p>
      </div>

      <div style={box}>
        <h2 style={h}>중대산업재해란?</h2>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          <li style={li}>사망자가 1명 이상 발생한 재해</li>
          <li style={li}>같은 사고로 6개월 이상 치료가 필요한 부상자가 2명 이상 발생한 재해</li>
          <li style={li}>같은 유해요인으로 급성중독 등 직업성 질병자가 1년 이내에 3명 이상 발생한 재해</li>
        </ul>
      </div>

      <SdLawMap onNav={onNav} />

      <div style={box}>
        <h2 style={h}>처벌과 책임</h2>
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          <li style={li}>사망사고: 사업주·경영책임자 1년 이상 징역 또는 10억 원 이하 벌금 (법인은 50억 원 이하 벌금)</li>
          <li style={li}>부상·질병 등 중대산업재해: 7년 이하 징역 또는 1억 원 이하 벌금 (법인은 10억 원 이하 벌금)</li>
          <li style={li}>고의·중과실로 사고가 난 경우 손해액의 5배 이내 징벌적 손해배상 책임</li>
        </ul>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 16 }}>
        <button className="btn btn-primary" onClick={() => onNav({ name: "serious-disaster" })}>중대재해처벌법 대응 서류 보기</button>
        <button className="btn btn-secondary" onClick={() => onNav({ name: "legal-checker", tab: "search" })}>법령 검색에서 원문 확인</button>
        <button className="btn btn-secondary" onClick={() => onNav({ name: "legal-checker", tab: "checker" })}>우리 사업장 법적의무 판정</button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// 3.3.3 유해위험요인 확인 및 개선 업무절차 마련 (반기 1회) 안내
// ─────────────────────────────────────────────────────────
function SdHazardGuideView({ onNav }) {
  const box = { background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: "var(--r-md)", padding: "16px 20px", marginBottom: 12, boxShadow: "var(--shadow)" };
  const h = { fontSize: 15, fontWeight: 800, margin: "0 0 8px" };
  const li = { fontSize: 13.5, lineHeight: 1.75, color: "var(--fg-2)" };
  return (
    <div className="content" style={{ maxWidth: 860 }}>
      <div style={{ fontSize: 12.5, color: "var(--fg-3)", cursor: "pointer", marginBottom: 6 }} onClick={() => onNav({ name: "serious-disaster" })}>← 중대재해처벌법 대응 서류</div>
      <h1 className="content-title">유해위험요인 확인 및 개선 업무절차의 마련</h1>
      <p className="meta" style={{ marginTop: 4, marginBottom: 18 }}>반기 1회</p>

      <div style={{ ...box, background: "rgba(22,163,74,.08)", border: "1px solid rgba(22,163,74,.4)" }}>
        <h2 style={{ ...h, color: "#15803d" }}>✓ 위험성평가를 실시하면 갈음할 수 있습니다</h2>
        <p style={{ fontSize: 13.5, lineHeight: 1.75, color: "var(--fg-2)", margin: 0 }}>
          산업안전보건법 제36조에 따른 위험성평가를 실시하고 그 결과에 따라 개선 조치를 하면, 중대재해처벌법상 「유해위험요인 확인 및 개선 업무절차」를 마련해 이행한 것으로 볼 수 있습니다.
          별도의 새 서류를 만들 필요 없이 위험성평가 서류를 작성하세요.
        </p>
      </div>

      <div style={box}>
        <h2 style={h}>사업장에서 할 일</h2>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li style={li}>위험성평가 서류를 작성합니다. (정기·수시 평가 모두 인정)</li>
          <li style={li}>평가에서 나온 위험요인의 개선 조치를 하고 결과를 기록합니다.</li>
          <li style={li}>반기마다 한 번, 개선 조치가 제대로 이행되고 있는지 점검합니다.</li>
          <li style={li}>작업 방법이 바뀌거나 사고가 난 경우에는 수시로 다시 평가합니다.</li>
        </ol>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn btn-primary" onClick={() => onNav({ name: "risk-assessment" })}>위험성평가 서류 작성으로 이동</button>
        <button className="btn btn-secondary" onClick={() => onNav({ name: "risk-guide" })}>위험성평가란?</button>
        <button className="btn btn-secondary" onClick={() => onNav({ name: "serious-disaster" })}>목록으로</button>
      </div>
    </div>
  );
}

Object.assign(window, { SeriousDisasterHub, SdIntroView, SdHazardGuideView });
