// 윌앤비전 - 사업장 위험성평가 규정 (작성·편집) · 관리자 직접 수정
//   · 위험성평가 진입 화면 상단 카드에서 열림(nav: risk-rule)
//   · 내용은 DB(app_settings: risk_rule)에 저장 → 관리자가 '수정'으로 편집
//   · 본문에서 **글자** 는 굵게 표시

const RR_INK = "#1f2733", RR_SUB = "#3b4149", RR_LINE = "#e5e7eb", RR_ACCENT = "#1e5fcf";

const rrBold = (txt) => {
  const out = [];
  String(txt == null ? "" : txt).split("\n").forEach((line, li) => {
    if (li > 0) out.push(<br key={"b" + li} />);
    line.split(/(\*\*[^*]+\*\*)/g).forEach((seg, i) => {
      if (seg.startsWith("**") && seg.endsWith("**")) out.push(<b key={li + "-" + i} style={{ color: RR_INK }}>{seg.slice(2, -2)}</b>);
      else if (seg) out.push(<React.Fragment key={li + "-" + i}>{seg}</React.Fragment>);
    });
  });
  return out;
};

const RR_DEFAULT = {
  title: "사업장 위험성평가 규정",
  org: "(주)윌앤비전",
  intro: "이 규정은 산업안전보건법 제36조 및 같은 법 시행규칙, 「사업장 위험성평가에 관한 지침」(고용노동부 고시)에 따라, (주)윌앤비전 전 사업장의 유해·위험요인을 파악하고 위험성을 결정하여 감소대책을 수립·실행하기 위한 절차와 방법을 정한다.",
  articles: [
    { no: "제1조", title: "목적", body: "이 규정은 사업장의 유해·위험요인을 사전에 찾아내어 그 위험성을 평가하고, 감소대책을 수립·실행함으로써 근로자의 부상 및 질병을 예방하는 것을 목적으로 한다." },
    { no: "제2조", title: "적용 범위", body: "이 규정은 본사·지사는 물론 **도급·파견 사업장을 포함한 윌앤비전 전 사업장**에 적용한다. 업종·직무·규모에 관계없이 모든 사업장이 대상이다." },
    { no: "제3조", title: "용어의 정의", body: "1. \"위험성평가\"란 유해·위험요인을 파악하고 위험성의 크기를 결정하여 감소대책을 수립·실행하는 일련의 과정을 말한다.\n2. \"유해·위험요인\"이란 근로자에게 부상 또는 질병을 일으킬 수 있는 요인을 말한다.\n3. \"위험성\"이란 유해·위험요인이 부상·질병으로 이어질 가능성과 중대성의 크기를 말한다." },
    { no: "제4조", title: "책임과 역할", body: "1. **안전보건관리책임자**: 위험성평가 실시를 총괄 관리한다.\n2. **안전·보건관리자**: 위험성평가 실시에 관하여 안전보건관리책임자를 보좌하고 지도·조언한다.\n3. **관리감독자**: 유해·위험요인을 파악하고 그 결과에 따른 개선조치 시행에 참여한다.\n4. **근로자**: 유해·위험요인 파악과 감소대책 수립에 해당 작업의 근로자로서 참여한다." },
    { no: "제5조", title: "평가의 시기", body: "1. **최초평가**: 사업장 성립(개시) 후 지체 없이, 해당 작업을 시작하기 전까지 실시한다.\n2. **정기평가**: 최초평가 후 매년 1회 이상 정기적으로 실시한다.\n3. **수시평가**: 기계·기구·설비·원재료의 신규 도입·변경, 작업방법·절차의 변경, 산업재해 발생 등의 사유가 있는 경우 해당 작업을 시작하기 전까지 실시한다." },
    { no: "제6조", title: "평가의 방법 및 절차", body: "위험성평가는 다음 순서로 실시하며, **통합 안전보건 플랫폼의 위험성평가 서식**으로 작성한다.\n1. 사전 준비(평가 대상·범위 선정)\n2. 유해·위험요인 파악\n3. 위험성 결정(가능성 × 중대성)\n4. 위험성 감소대책 수립 및 실행\n5. 결과의 공유 및 기록\n※ 현재 위험성이 '낮음'인 경우 감소대책을 수립하지 않을 수 있다." },
    { no: "제7조", title: "근로자의 참여", body: "사업주는 유해·위험요인의 파악, 위험성 감소대책의 수립, 개선조치의 이행 등 각 단계에서 해당 작업에 종사하는 근로자를 참여시킨다." },
    { no: "제8조", title: "결과의 공유", body: "위험성평가 결과와 감소대책은 교육·게시·회의 등을 통해 근로자에게 공유한다." },
    { no: "제9조", title: "기록 및 보존", body: "위험성평가의 실시 내용 및 결과는 **3년간 보존**한다." },
  ],
  footer: "부칙 · 이 규정은 2027년 1월 1일부터 시행한다.",
};

const rrMerge = (saved) => {
  const r = { ...RR_DEFAULT, ...(saved || {}) };
  if (!Array.isArray(r.articles) || !r.articles.length) r.articles = RR_DEFAULT.articles;
  return r;
};

const RiskRuleView = ({ onNav, role }) => {
  const canEdit = ["admin", "ceo", "hs_chief", "safety"].includes(role);
  const [r, setR] = React.useState(RR_DEFAULT);
  const [editing, setEditing] = React.useState(false);
  React.useEffect(() => {
    fetch("/api/settings/risk_rule").then(x => x.json()).then(d => { if (d && d.value) setR(rrMerge(d.value)); }).catch(() => {});
  }, []);

  return (
    <div className="content" style={{ maxWidth: 820 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div className="bcr" onClick={() => onNav({ name: "risk-assessment" })}><Icon name="arrow-left" size={14} /> 위험성평가</div>
        {canEdit && <button className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}><Icon name="edit" size={13} /> 수정</button>}
      </div>
      <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 14, boxShadow: "var(--shadow)", padding: "44px clamp(20px, 6vw, 64px) 48px" }}>
        <div style={{ textAlign: "center", borderBottom: `2px solid ${RR_INK}`, paddingBottom: 18, marginBottom: 24 }}>
          <div style={{ fontSize: 28, fontWeight: 800, color: RR_INK, letterSpacing: "-0.5px" }}>{r.title}</div>
          <div style={{ fontSize: 14, color: RR_SUB, marginTop: 6 }}>{r.org}</div>
        </div>
        {r.intro && r.intro.trim() && (
          <div style={{ fontSize: 15, color: RR_SUB, lineHeight: 1.8, marginBottom: 24, padding: "14px 16px", background: "#f8fafc", borderRadius: 10 }}>{rrBold(r.intro)}</div>
        )}
        {r.articles.map((a, i) => (
          <div key={i} style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: RR_INK, marginBottom: 7 }}>
              <span style={{ color: RR_ACCENT }}>{a.no}</span>{a.no && a.title ? " " : ""}{a.title && `(${a.title})`}
            </div>
            <div style={{ fontSize: 14.5, color: RR_SUB, lineHeight: 1.85, paddingLeft: 2 }}>{rrBold(a.body)}</div>
          </div>
        ))}
        {r.footer && r.footer.trim() && (
          <div style={{ marginTop: 30, paddingTop: 16, borderTop: `1px solid ${RR_LINE}`, fontSize: 14, color: RR_SUB, lineHeight: 1.7 }}>{rrBold(r.footer)}</div>
        )}
      </div>
      {editing && <RiskRuleEditor initial={r} onClose={() => setEditing(false)} onSaved={(nr) => { setR(nr); setEditing(false); }} />}
    </div>
  );
};

const RiskRuleEditor = ({ initial, onClose, onSaved }) => {
  const [d, setD] = React.useState(() => JSON.parse(JSON.stringify(initial)));
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState("");
  const set = (k, v) => setD(p => ({ ...p, [k]: v }));
  const setA = (i, f, v) => setD(p => { const a = [...p.articles]; a[i] = { ...a[i], [f]: v }; return { ...p, articles: a }; });
  const addA = () => setD(p => ({ ...p, articles: [...p.articles, { no: "제" + (p.articles.length + 1) + "조", title: "", body: "" }] }));
  const delA = (i) => setD(p => ({ ...p, articles: p.articles.filter((_, j) => j !== i) }));
  const save = async () => {
    setSaving(true); setErr("");
    try {
      const res = await fetch("/api/settings/risk_rule", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: d }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body && body.error ? "서버 오류: " + body.error : "저장 실패(" + res.status + ")");
      onSaved(d);
    } catch (e) { setErr(e.message || "저장 실패"); setSaving(false); }
  };
  const lbl = { fontSize: 12, fontWeight: 700, color: "var(--fg-3)", display: "block", margin: "12px 0 4px" };
  const inp = { width: "100%", border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box" };
  const ta = { ...inp, lineHeight: 1.6, resize: "vertical" };
  const delBtn = { color: "#b91c1c", border: "1px solid #fecaca", background: "#fff", borderRadius: 6, fontSize: 12, padding: "3px 8px", cursor: "pointer" };
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 720, width: "95%", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>위험성평가 규정 수정</h2>
          <button onClick={onClose} style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "var(--fg-3)" }}>×</button>
        </div>
        <div style={{ padding: "0 20px 10px", overflowY: "auto", flex: 1 }}>
          <div style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", borderRadius: 8, padding: "8px 12px", margin: "4px 0 10px", lineHeight: 1.6 }}>
            글자를 <b>**별표**</b>로 감싸면 <b>굵게</b> 표시됩니다. 줄바꿈은 엔터로 됩니다.
          </div>
          <label style={lbl}>제목</label><input style={inp} value={d.title} onChange={e => set("title", e.target.value)} />
          <label style={lbl}>작성 주체(회사명)</label><input style={inp} value={d.org} onChange={e => set("org", e.target.value)} />
          <label style={lbl}>머리말(총칙)</label><textarea style={ta} rows={3} value={d.intro} onChange={e => set("intro", e.target.value)} />
          <div style={{ fontSize: 15, fontWeight: 800, margin: "20px 0 2px", paddingTop: 14, borderTop: "1px solid var(--line)" }}>조문</div>
          {d.articles.map((a, i) => (
            <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 10, marginTop: 10 }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input style={{ ...inp, width: 90 }} value={a.no} onChange={e => setA(i, "no", e.target.value)} placeholder="제1조" />
                <input style={{ ...inp, flex: 1 }} value={a.title} onChange={e => setA(i, "title", e.target.value)} placeholder="제목(목적 등)" />
                <button style={delBtn} onClick={() => delA(i)}>삭제</button>
              </div>
              <textarea style={{ ...ta, marginTop: 6 }} rows={4} value={a.body} onChange={e => setA(i, "body", e.target.value)} placeholder="내용" />
            </div>
          ))}
          <button className="btn btn-secondary btn-sm" style={{ marginTop: 10 }} onClick={addA}>＋ 조문 추가</button>
          <label style={lbl}>부칙</label><textarea style={ta} rows={2} value={d.footer} onChange={e => set("footer", e.target.value)} />
          {err && <div style={{ color: "#b91c1c", fontSize: 13, marginTop: 10 }}>{err}</div>}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", padding: "12px 20px", borderTop: "1px solid var(--line)" }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>취소</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "저장 중…" : "저장"}</button>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { RiskRuleView, RiskRuleEditor });
