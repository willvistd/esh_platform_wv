// 윌앤비전 - 홈 공지 배너 (관리자 직접 입력) + 관리 화면

// 파스텔톤 — 밝은 배경 + 어두운 글자(ink)
const BANNER_COLORS = {
  blue:   { label: "하늘", bg: "linear-gradient(120deg,#dbe8ff,#eef4ff)", ink: "#1f4e9c" },
  red:    { label: "코랄", bg: "linear-gradient(120deg,#ffe1df,#fff1f0)", ink: "#b23b34" },
  green:  { label: "민트", bg: "linear-gradient(120deg,#d7f1e6,#eafaf3)", ink: "#1b7a5c" },
  purple: { label: "라벤더", bg: "linear-gradient(120deg,#e7e2fb,#f3f0fe)", ink: "#5a46a8" },
  amber:  { label: "살구", bg: "linear-gradient(120deg,#ffecce,#fff7ea)", ink: "#a9690f" },
};
const BANNER_LINKS = [
  ["", "없음 (클릭해도 이동 안 함)"],
  ["submissions", "이행사항 제출현황"],
  ["serious-disaster", "중대재해처벌법 대응 서류"],
  ["sd-intro", "중대재해처벌법이란?"],
  ["risk-assessment", "위험성평가"],
  ["risk-guide", "위험성평가란?"],
  ["risk-rule", "위험성평가 규정 작성·출력"],
  ["education-log-list", "안전보건교육 · 교육일지 조회"],
  ["education-log-new", "안전보건교육 · 교육일지 작성"],
  ["drill-report", "반기 대응훈련 보고서"],
  ["law-check", "관계법령 이행여부 점검"],
  ["supervisors", "관리감독자 현황"],
  ["site-budget", "안전보건예산 편성표"],
  ["industrial-accident", "산업재해 관리"],
  ["accident-cases", "사고 사례 전파"],
  ["safety-board", "안전보건게시판"],
  ["legal-checker", "법적의무 자동판정"],
  ["manage-sites", "사업장 정보 관리"],
  ["__custom__", "직접 입력"],
];
const bannerBg = (c) => (BANNER_COLORS[c] || BANNER_COLORS.blue).bg;
const bannerInk = (c) => (BANNER_COLORS[c] || BANNER_COLORS.blue).ink;
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const bannerIsLive = (b) => {
  if (!b || !b.active) return false;
  const t = todayStr();
  if (b.startAt && String(b.startAt).slice(0, 10) > t) return false;
  if (b.endAt && String(b.endAt).slice(0, 10) < t) return false;
  return true;
};

// ─── 홈에 뜨는 공지 배너 (자동 넘김) ───
const HomeBanner = ({ onNav, banners: bannersProp }) => {
  const [fetched, setFetched] = React.useState([]);
  const [i, setI] = React.useState(0);
  React.useEffect(() => {
    if (bannersProp) return;
    let ok = true;
    window.WV_API.getBanners().then((list) => { if (ok) setFetched((list || []).filter(bannerIsLive)); });
    return () => { ok = false; };
  }, [!bannersProp]);
  const banners = bannersProp || fetched;
  React.useEffect(() => {
    if (banners.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % banners.length), 5000);
    return () => clearInterval(t);
  }, [banners.length]);
  if (!banners.length) return null;
  const idx = Math.min(i, banners.length - 1);
  const b = banners[idx];
  const go = (n) => setI(((n % banners.length) + banners.length) % banners.length);
  const clickable = !!b.linkRoute;
  const ink = bannerInk(b.color);
  const hasImg = !!(b.imageUrl);

  return (
    <div style={{
      position: "relative", borderRadius: 14, overflow: "hidden", marginBottom: 18,
      background: hasImg ? "#f5f5f5" : bannerBg(b.color), color: hasImg ? "#fff" : ink,
      minHeight: hasImg ? 0 : 150,
      border: "1px solid rgba(0,0,0,.05)",
      boxShadow: "0 1px 3px rgba(16,24,40,.06),0 6px 20px rgba(16,24,40,.05)",
      cursor: clickable ? "pointer" : "default",
    }}
      onClick={() => clickable && onNav && onNav({ name: b.linkRoute })}>
      {hasImg ? (
        <img src={b.imageUrl} alt={b.title || ""} style={{
          display: "block", width: "100%", height: "auto",
        }} />
      ) : (
        <div style={{
          padding: "26px 30px", display: "flex", flexDirection: "column", gap: 10,
          minHeight: 150, justifyContent: "center",
        }}>
          <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: "-.3px" }}>{b.title || "(제목 없음)"}</div>
          {b.body && <div style={{ fontSize: 13, opacity: .86, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{b.body}</div>}
          {clickable && (
            <span style={{ alignSelf: "flex-start", marginTop: 4, background: ink, color: "#fff", fontWeight: 800, fontSize: 12, padding: "7px 14px", borderRadius: 999 }}>
              {b.linkLabel || "자세히 보기"} ›
            </span>
          )}
        </div>
      )}
      {banners.length > 1 && (
        <>
          <div style={{ position: "absolute", left: 30, bottom: 14, display: "flex", gap: 6 }}>
            {banners.map((_, k) => (
              <button key={k} onClick={() => go(k)} aria-label={(k + 1) + "번 배너"}
                style={{ width: k === idx ? 20 : 8, height: 8, borderRadius: 999, border: "none", cursor: "pointer", padding: 0, background: hasImg ? "#fff" : ink, opacity: k === idx ? 1 : .3 }} />
            ))}
          </div>
          <div style={{ position: "absolute", right: 14, bottom: 11, display: "flex", gap: 6 }}>
            <button onClick={() => go(idx - 1)} aria-label="이전" style={{ ...bnavBtn, color: hasImg ? "#fff" : ink, background: hasImg ? "rgba(255,255,255,.2)" : "rgba(0,0,0,.08)" }}>‹</button>
            <button onClick={() => go(idx + 1)} aria-label="다음" style={{ ...bnavBtn, color: hasImg ? "#fff" : ink, background: hasImg ? "rgba(255,255,255,.2)" : "rgba(0,0,0,.08)" }}>›</button>
          </div>
        </>
      )}
    </div>
  );
};
const bnavBtn = { width: 28, height: 28, borderRadius: 8, border: "none", fontSize: 14, cursor: "pointer" };

// ─── 관리자: 홈 배너 관리 ───
const emptyBanner = () => ({ title: "", body: "", color: "blue", linkRoute: "", linkLabel: "", startAt: "", endAt: "", sortOrder: 0, active: true, imageUrl: "" });

const BannerManageView = ({ currentUser }) => {
  const [banners, setBanners] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [editing, setEditing] = React.useState(null);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const imgRef = React.useRef(null);

  const load = React.useCallback(() => {
    setLoading(true);
    window.WV_API.getBanners().then((list) => { setBanners(list || []); setLoading(false); }).catch(() => setLoading(false));
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!editing.title.trim()) { alert("배너 제목을 입력해주세요."); return; }
    setSaving(true);
    try {
      const r = editing.id
        ? await window.WV_API.updateBanner(editing.id, editing)
        : await window.WV_API.addBanner(editing);
      if (r && r.success) { setEditing(null); load(); }
      else alert("저장 실패: " + (r?.error || "다시 시도해주세요."));
    } catch (e) { alert("서버 연결 실패: " + (e.message || "")); }
    setSaving(false);
  };
  const remove = async (b) => {
    if (!window.confirm(`"${b.title}" 배너를 삭제하시겠습니까?`)) return;
    const r = await window.WV_API.deleteBanner(b.id);
    if (r && r.success) load(); else alert("삭제 실패");
  };
  const toggleActive = async (b) => {
    const r = await window.WV_API.updateBanner(b.id, { ...b, active: !b.active });
    if (r && r.success) load();
  };
  const handleImgUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { alert("이미지 파일만 업로드할 수 있습니다."); return; }
    setUploading(true);
    try {
      const up = await window.WV_API.uploadFile(file);
      if (up && up.url) upd("imageUrl", up.url);
      else alert("이미지 업로드 실패");
    } catch (err) { alert("업로드 오류: " + (err.message || "")); }
    setUploading(false);
    if (imgRef.current) imgRef.current.value = "";
  };

  const upd = (k, v) => setEditing((s) => ({ ...s, [k]: v }));
  const fld = { display: "flex", flexDirection: "column", gap: 5 };
  const lbl = { fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)" };

  const hasImg = editing && !!(editing.imageUrl);

  return (
    <div className="content">
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
        <h1 className="content-title">홈 배너 관리</h1>
        <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }} onClick={() => setEditing(emptyBanner())}>＋ 새 배너 추가</button>
      </div>
      <div className="content-sub" style={{ marginBottom: 18 }}>
        홈 화면 상단에 뜨는 공지 배너를 직접 등록·수정합니다. 여러 개면 자동으로 번갈아 표시되고, 노출 기간이 지나면 자동으로 사라집니다.
      </div>

      {loading ? <div className="meta">불러오는 중…</div> :
        banners.length === 0 ? (
          <div className="card" style={{ padding: 28, textAlign: "center", color: "var(--fg-3)" }}>
            아직 등록된 배너가 없습니다. 오른쪽 위 <b>＋ 새 배너 추가</b>로 첫 배너를 만들어 보세요.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {banners.map((b) => (
              <div key={b.id} className="card" style={{ display: "flex", gap: 14, padding: 14, alignItems: "center", opacity: bannerIsLive(b) ? 1 : .55 }}>
                <div style={{ width: 150, height: 74, flex: "none", borderRadius: 10, overflow: "hidden",
                  background: b.imageUrl ? "#000" : bannerBg(b.color), color: bannerInk(b.color),
                  display: "flex", flexDirection: "column", justifyContent: "center", position: "relative" }}>
                  {b.imageUrl ? (
                    <img src={b.imageUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <div style={{ padding: "14px 14px" }}>
                      <div style={{ fontSize: 12.5, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.title}</div>
                      <div style={{ fontSize: 10.5, opacity: .9, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.body}</div>
                    </div>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
                    <b style={{ fontSize: 14 }}>{b.title}</b>
                    {b.imageUrl && <span className="chip" style={{ background: "#e0f2fe", color: "#0369a1" }}>이미지</span>}
                    {bannerIsLive(b)
                      ? <span className="chip chip-success"><span className="chip-dot" /> 노출 중</span>
                      : <span className="chip"><span className="chip-dot" /> {b.active ? "기간 아님" : "숨김"}</span>}
                  </div>
                  <div className="meta" style={{ marginTop: 4, fontSize: 12 }}>
                    {b.linkRoute ? `클릭 시 이동: ${(BANNER_LINKS.find(x => x[0] === b.linkRoute && x[0] !== "__custom__") || [,b.linkRoute])[1]}` : "링크 없음"}
                    {" · "}기간: {b.startAt ? b.startAt.slice(0, 10) : "제한없음"} ~ {b.endAt ? b.endAt.slice(0, 10) : "제한없음"}
                    {" · "}순서: {b.sortOrder}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flex: "none" }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => toggleActive(b)}>{b.active ? "숨기기" : "표시"}</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditing({ ...b })}>수정</button>
                  <button className="btn btn-sm" style={{ background: "#fee2e2", color: "#b91c1c", border: "1px solid #fca5a5" }} onClick={() => remove(b)}>삭제</button>
                </div>
              </div>
            ))}
          </div>
        )}

      {editing && (
        <div className="modal-overlay" onClick={() => !saving && setEditing(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="modal-hd">
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{editing.id ? "배너 수정" : "새 배너 추가"}</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}><Icon name="x" size={14} /></button>
            </div>
            <div className="modal-bd" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* 미리보기 */}
              {hasImg ? (
                <div style={{ borderRadius: 12, overflow: "hidden" }}>
                  <img src={editing.imageUrl} alt="" style={{ display: "block", width: "100%", height: "auto" }} />
                </div>
              ) : (
                <div style={{ borderRadius: 12, overflow: "hidden",
                  background: bannerBg(editing.color), color: bannerInk(editing.color),
                  minHeight: 92, display: "flex", flexDirection: "column", justifyContent: "center", padding: "18px 20px", gap: 6 }}>
                  <div style={{ fontSize: 15, fontWeight: 800 }}>{editing.title || "(제목 미리보기)"}</div>
                  {editing.body && <div style={{ fontSize: 12.5, opacity: .86, whiteSpace: "pre-wrap" }}>{editing.body}</div>}
                  {editing.linkRoute && <span style={{ alignSelf: "flex-start", marginTop: 2,
                    background: bannerInk(editing.color), color: "#fff",
                    fontWeight: 800, fontSize: 11.5, padding: "5px 12px", borderRadius: 999 }}>{editing.linkLabel || "자세히 보기"} ›</span>}
                </div>
              )}

              {/* 이미지 업로드 */}
              <div style={fld}>
                <label style={lbl}>배너 이미지 (선택, 없으면 색상 배너)</label>
                {hasImg ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <img src={editing.imageUrl} alt="" style={{ width: 80, height: 45, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} />
                    <button className="btn btn-secondary btn-sm" onClick={() => imgRef.current && imgRef.current.click()} disabled={uploading}>
                      {uploading ? "업로드 중…" : "이미지 변경"}
                    </button>
                    <button className="btn btn-sm" style={{ background: "#fee2e2", color: "#b91c1c", border: "1px solid #fca5a5" }}
                      onClick={() => upd("imageUrl", "")}>이미지 삭제</button>
                  </div>
                ) : (
                  <button className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }}
                    onClick={() => imgRef.current && imgRef.current.click()} disabled={uploading}>
                    {uploading ? "업로드 중…" : "이미지 업로드"}
                  </button>
                )}
                <input ref={imgRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleImgUpload} />
                <div className="meta" style={{ fontSize: 11.5 }}>권장: 가로 1200px 이상, JPG/PNG. 이미지가 있으면 배경으로 꽉 차게 표시됩니다.</div>
              </div>

              <div style={fld}><label style={lbl}>제목 *</label>
                <input className="field-input" value={editing.title} onChange={(e) => upd("title", e.target.value)} placeholder="예: 12월 정기 안전보건교육 자료 업로드" /></div>
              <div style={fld}><label style={lbl}>내용 (선택)</label>
                <textarea className="field-input" rows={2} value={editing.body} onChange={(e) => upd("body", e.target.value)} placeholder="배너에 들어갈 설명 문구" /></div>
              {!hasImg && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div style={fld}><label style={lbl}>색상</label>
                  <div style={{ display: "flex", gap: 7 }}>
                    {Object.keys(BANNER_COLORS).map((c) => (
                      <button key={c} onClick={() => upd("color", c)} title={BANNER_COLORS[c].label}
                        style={{ width: 30, height: 30, borderRadius: 8, cursor: "pointer", background: BANNER_COLORS[c].bg, border: editing.color === c ? "3px solid var(--fg-1)" : "2px solid var(--line)" }} />
                    ))}
                  </div>
                </div>
                <div style={fld}><label style={lbl}>노출 순서 (작을수록 먼저)</label>
                  <input className="field-input" type="number" value={editing.sortOrder} onChange={(e) => upd("sortOrder", e.target.value)} /></div>
              </div>}
              {hasImg && <div style={fld}><label style={lbl}>노출 순서 (작을수록 먼저)</label>
                <input className="field-input" type="number" value={editing.sortOrder} onChange={(e) => upd("sortOrder", e.target.value)} /></div>}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div style={fld}><label style={lbl}>클릭 시 이동</label>
                  <select className="field-input" value={BANNER_LINKS.some(([v]) => v === editing.linkRoute) ? editing.linkRoute : (editing.linkRoute ? "__custom__" : "")} onChange={(e) => {
                    if (e.target.value === "__custom__") upd("linkRoute", editing.linkRoute || "dashboard");
                    else upd("linkRoute", e.target.value);
                  }}>
                    {BANNER_LINKS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                  {editing.linkRoute && !BANNER_LINKS.some(([v]) => v === editing.linkRoute && v !== "__custom__") && (
                    <input className="field-input" style={{ marginTop: 5 }} value={editing.linkRoute === "__custom__" ? "" : editing.linkRoute} onChange={(e) => upd("linkRoute", e.target.value)} placeholder="화면 이름 입력 (예: dashboard)" />
                  )}</div>
                <div style={fld}><label style={lbl}>버튼 문구 (선택)</label>
                  <input className="field-input" value={editing.linkLabel} onChange={(e) => upd("linkLabel", e.target.value)} placeholder="예: 자세히 보기" disabled={!editing.linkRoute} /></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div style={fld}><label style={lbl}>노출 시작일 (선택)</label>
                  <input className="field-input" type="date" min="1920-01-01" max="2100-12-31" value={editing.startAt ? editing.startAt.slice(0, 10) : ""} onChange={(e) => upd("startAt", e.target.value)} /></div>
                <div style={fld}><label style={lbl}>노출 종료일 (선택)</label>
                  <input className="field-input" type="date" min="1920-01-01" max="2100-12-31" value={editing.endAt ? editing.endAt.slice(0, 10) : ""} onChange={(e) => upd("endAt", e.target.value)} /></div>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "var(--fg-2)", cursor: "pointer" }}>
                <input type="checkbox" checked={editing.active} onChange={(e) => upd("active", e.target.checked)} /> 지금 바로 노출 (체크 해제 시 숨김)
              </label>
            </div>
            <div className="modal-ft" style={{ gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setEditing(null)} disabled={saving}>취소</button>
              <div style={{ flex: 1 }} />
              <button className="btn btn-primary btn-sm" onClick={save} disabled={saving || uploading}>{saving ? "저장 중…" : "저장"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

Object.assign(window, { HomeBanner, BannerManageView, bannerIsLive });
