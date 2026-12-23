// 윌앤비전 - 제출 현황 / 카테고리 관리 / 사용자 권한 관리

// ─── 이행항목 마스터 (하드코딩 → 추후 마스터 관리 페이지에서 편집 가능)
const COMPLIANCE_ITEMS = [
  { key: "risk-regular",          label: "위험성평가",                sub: "",  cycle: "연 1회 · 위험성평가 서류를 작성하면 자동 반영", color: "#3b82f6", icon: "alert", auto: true, go: { name: "risk-assessment" } },
  { key: "edu-onboarding",        label: "채용 시 교육",              sub: "",  cycle: "채용 당일 (필수) · 교육일지를 작성하면 자동 반영", note: "교육일자는 반드시 채용 당일", color: "#8b5cf6", icon: "graduation", auto: true, go: { name: "education-log" } },
  { key: "edu-customer",          label: "고객응대근로자 건강장해 예방", head: ["고객응대근로자", "건강장해 예방"], sub: "", cycle: "연 1회 · 교육일지를 작성하면 자동 반영", color: "#10b981", icon: "graduation", auto: true, go: { name: "education-log" } },
  { key: "edu-special",           label: "특별교육",                  sub: "해당 시", cycle: "취급 전 필수 · 교육일지를 작성하면 자동 반영", note: "특별교육 공통내용 교육 시 채용시 교육 갈음 가능", color: "#06b6d4", icon: "graduation", auto: true, go: { name: "education-log" } },
  { key: "edu-msds",              label: "MSDS 교육",                 sub: "해당 시", cycle: "MSDS 관리대장이 있는 사업장은 대상 · 교육일지를 작성하면 자동 반영", color: "#0ea5e9", icon: "graduation", auto: true, go: { name: "education-log" } },
  { key: "drill-h1",              label: "상반기 중대재해훈련 보고서", sub: "", cycle: "상반기(1~6월) 1회 · 보고서를 저장·제출하면 자동 반영", color: "#f59e0b", icon: "shield", auto: true, go: { name: "drill-report" }, half: "H1" },
  { key: "drill-h2",              label: "하반기 중대재해훈련 보고서", sub: "", cycle: "하반기(7~12월) 1회 · 보고서를 저장·제출하면 자동 반영", color: "#ef4444", icon: "shield", auto: true, go: { name: "drill-report" }, half: "H2" },
];

// 날짜 표시 유틸 (ISO → 한국식 표기, 로컬시간 기준)
const _pad2 = (n) => String(n).padStart(2, "0");
const fmtDate = (v) => { if (!v) return "-"; const d = new Date(v); if (isNaN(d.getTime())) return v; return `${d.getFullYear()}-${_pad2(d.getMonth() + 1)}-${_pad2(d.getDate())}`; };
const fmtDateTime = (v) => { if (!v) return "-"; const d = new Date(v); if (isNaN(d.getTime())) return v; return `${d.getFullYear()}-${_pad2(d.getMonth() + 1)}-${_pad2(d.getDate())} ${_pad2(d.getHours())}:${_pad2(d.getMinutes())}`; };

// 이행 기간 유틸 — 현재 분기 자동 계산 + 최근 분기 선택 목록
const quarterNow = () => { const d = new Date(); return `${d.getFullYear()}년 ${Math.ceil((d.getMonth() + 1) / 3)}분기`; };
const periodOptions = () => {
  const out = []; const d = new Date();
  let y = d.getFullYear(), q = Math.ceil((d.getMonth() + 1) / 3);
  for (let i = 0; i < 8; i++) { out.push(`${y}년 ${q}분기`); q--; if (q < 1) { q = 4; y--; } }
  return out;
};

// '2026년 4분기' → '2026-H2' (반기 대응훈련 보고서의 반기 키)
const quarterParts = (p) => { const m = String(p || "").match(/(\d{4})년\s*(\d)분기/); return m ? { year: Number(m[1]), q: Number(m[2]) } : null; };
const quarterToHalf = (p) => { const m = String(p || "").match(/(\d{4})년\s*(\d)분기/); return m ? m[1] + (Number(m[2]) <= 2 ? "-H1" : "-H2") : ""; };

// 매트릭스용 mock 데이터 — 빈 상태로 시작 (사용자가 직접 제출해서 채우면 됨)
// key: `${siteId}__${itemKey}` → status: "submitted" | "in-progress" | "missing"
const COMPLIANCE_MOCK = {};

// ─── 이행사항 제출 현황 (리디자인)
const SubmissionsView = ({ onNav, role, currentUser, focusSite }) => {
  const D = window.WV_DATA;
  const can = D.can[role] || D.can["staff"];
  const [status, setStatus] = React.useState("all");
  // 홈에서 사업장을 눌러 들어오면 그 사업장으로 바로 걸러서 보여줌
  const [search, setSearch] = React.useState(focusSite || "");
  const [period, setPeriod] = React.useState(quarterNow());

  // 매트릭스용 사이트/본부 로드
  const [sites, setSites] = React.useState([]);
  const [hqs, setHQs] = React.useState([]);
  const [compliance, setCompliance] = React.useState(COMPLIANCE_MOCK);   // 매트릭스 데이터
  const [showSubmitModal, setShowSubmitModal] = React.useState(false);
  const [matrixHQFilter, setMatrixHQFilter] = React.useState("전체");
  // 매트릭스 검색·필터를 여기서 들고 있어야 「엑셀 내려받기」가 화면과 같은 조건으로 받는다(소유자 요청)
  const [matrixQ, setMatrixQ] = React.useState("");
  const [matrixOnlyMissing, setMatrixOnlyMissing] = React.useState(false);
  const [autoMap, setAutoMap] = React.useState({});   // 위험성평가 · 교육일지 · MSDS 자동 연동 결과
  React.useEffect(() => {
    const qp = quarterParts(period); if (!qp) return;
    let off = false;
    fetch("/api/compliance-auto?year=" + qp.year + "&q=" + qp.q).then(r => (r.ok ? r.json() : null)).then(d => { if (!off) setAutoMap((d && d.items) || {}); }).catch(() => {});
    return () => { off = true; };
  }, [period]);
  const [drills, setDrills] = React.useState([]);   // 반기 대응훈련 보고서(저장·제출 현황) — 매트릭스에 자동 반영
  React.useEffect(() => {
    let off = false;
    fetch("/api/drill-reports").then(r => (r.ok ? r.json() : null)).then(d => { if (!off && d && Array.isArray(d.items)) setDrills(d.items); }).catch(() => {});
    return () => { off = true; };
  }, []);

  // 백엔드에서 제출 내역 로드 → compliance state로 매핑
  const loadCompliance = React.useCallback(() => {
    if (!window.WV_API?.getComplianceSubmissions) return;
    window.WV_API.getComplianceSubmissions(period).then(subs => {
      const map = {};
      (subs || []).forEach(s => {
        const key = `${s.siteId}__${s.itemKey}`;
        map[key] = {
          id: s.id,
          status: s.status || "submitted",
          submittedAt: (s.submittedAt || s.createdAt || "").slice(0, 10),
          submitter: s.submitterName || "-",
          file: s.fileName || "",
          fileUrl: s.fileUrl || "",
          note: s.note || "",
        };
      });
      setCompliance(map);
    }).catch(() => {});
  }, [period]);

  React.useEffect(() => {
    if (window.WV_API?.getSites) {
      window.WV_API.getSites().then(data => setSites(Array.isArray(data) ? data : [])).catch(() => {});
    }
    if (window.WV_API?.getHQs) {
      window.WV_API.getHQs().then(data => setHQs(Array.isArray(data) ? data : [])).catch(() => {});
    }
    loadCompliance();
  }, [loadCompliance]);

  // ⚡ 권한 필터링 — 본인 본부의 사업장/본부만 보이도록
  const accessibleSites = React.useMemo(
    () => window.WV_PERMS?.filterSitesForUser(sites, currentUser, hqs) || sites,
    [sites, currentUser, hqs]
  );
  const accessibleHQs = React.useMemo(
    () => window.WV_PERMS?.filterHQsForUser(hqs, currentUser) || hqs,
    [hqs, currentUser]
  );
  const isCrossHQ = window.WV_PERMS?.isCrossHQ(currentUser);

  // mock data 안전 fallback
  const allSubs = D.submissions || [];
  const allPosts = D.posts || [];

  // 새 제출 / 수정 처리 — 백엔드 저장
  const handleNewSubmission = async (data) => {
    try {
      const res = await window.WV_API.submitCompliance({
        siteId: parseInt(data.siteId),
        itemKey: data.itemKey,
        itemLabel: data.itemLabel,
        period: period,
        submitterUserId: currentUser?.id || null,
        submitterName: currentUser?.name || "-",
        fileName: data.fileName || "",
        fileUrl: data.fileUrl || "",
        note: data.note || "",
        status: "submitted",
      });
      if (res?.success) {
        await loadCompliance();   // 백엔드에서 다시 불러와 모든 사용자 데이터 동기화
        setShowSubmitModal(false);
      } else {
        alert("제출 실패: " + (res?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      alert("서버 연결 실패: " + e.message);
    }
  };

  // 제출 삭제
  const handleDeleteSubmission = async (cellKey) => {
    if (!window.confirm("이 제출 내역을 삭제하시겠습니까?")) return;
    const cell = compliance[cellKey];
    if (!cell?.id) {
      // 백엔드 id가 없으면 (로컬 임시) 그냥 상태에서만 제거
      setCompliance(prev => {
        const next = { ...prev };
        delete next[cellKey];
        return next;
      });
      setShowSubmitModal(false);
      return;
    }
    try {
      const res = await window.WV_API.deleteCompliance(cell.id);
      if (res?.success) {
        await loadCompliance();
        setShowSubmitModal(false);
      } else {
        alert("삭제 실패: " + (res?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      alert("서버 오류: " + e.message);
    }
  };

  // 직접 제출한 내역 + 반기 대응훈련 보고서(자동 연결)를 합쳐 매트릭스에 표시
  const halfKey = quarterToHalf(period);
  const complianceAll = React.useMemo(() => {
    const merged = { ...compliance };
    // 상반기·하반기 중대재해훈련 보고서: 선택한 분기의 '연도' 기준으로 두 반기를 각각 표시
    const year = String(halfKey || "").slice(0, 4);
    const bySite = {};
    drills.filter(d => d.period === year + "-H1" || d.period === year + "-H2").forEach(d => {
      const k = `${d.siteId}__drill-${String(d.period).slice(-2).toLowerCase()}`;
      const prev = bySite[k];
      if (!prev || (d.status === "submitted" && prev.status !== "submitted")) bySite[k] = d;
    });
    // 상반기(1·2분기)를 보는 중이면 아직 오지 않은 하반기 칸은 '-'(해당 없음)로 둔다
    if (/-H1$/.test(halfKey || "")) {
      accessibleSites.forEach(s => { const k = `${s.id}__drill-h2`; if (!bySite[k]) merged[k] = { status: "na" }; });
    }
    Object.keys(bySite).forEach(k => {
      const d = bySite[k];
      merged[k] = { status: d.status === "submitted" ? "submitted" : "in-progress", submittedAt: (d.submittedAt || d.updatedAt || "").slice(0, 10), submitter: d.createdByName || "-", auto: true };
    });
    // 위험성평가 · 교육일지 · MSDS: 각 화면 기록에서 자동 반영(직접 올린 파일보다 우선)
    Object.keys(autoMap || {}).forEach(k => {
      const a = autoMap[k];
      merged[k] = { status: a.status, submittedAt: a.date || "", submitter: "자동 연동", auto: true };
    });
    return merged;
  }, [compliance, drills, halfKey, autoMap, accessibleSites]);

  // 매트릭스 통계 — 접근 가능한 사업장 기준
  const accessibleSiteIds = new Set(accessibleSites.map(s => String(s.id)));
  const accessibleCompliance = Object.fromEntries(
    Object.entries(complianceAll).filter(([k]) => accessibleSiteIds.has(k.split("__")[0]))
  );
  const naCells = Object.values(accessibleCompliance).filter(c => c.status === "na").length;
  const totalCells = accessibleSites.length * COMPLIANCE_ITEMS.length - naCells;
  const submittedCells = Object.values(accessibleCompliance).filter(c => c.status === "submitted").length;
  const inProgressCells = Object.values(accessibleCompliance).filter(c => c.status === "in-progress").length;
  const complianceRate = totalCells > 0 ? Math.round((submittedCells / totalCells) * 100) : 0;

  // 자료별 진행률 (post.submissions 있는 것만)
  const postSubmissions = allPosts.filter(p => p.submissions).map(p => ({
    post: p,
    rate: p.submissions.target > 0 ? p.submissions.received / p.submissions.target : 0,
    received: p.submissions.received,
    target: p.submissions.target,
    days: p.dueAt ? Math.round((new Date(p.dueAt) - D.today) / 86400000) : null,
  })).sort((a, b) => (a.days == null ? 999 : a.days) - (b.days == null ? 999 : b.days));

  // 카운트
  const counts = {
    all: allSubs.length,
    pending: allSubs.filter(s => s.status === "pending").length,
    approved: allSubs.filter(s => s.status === "approved").length,
    rejected: allSubs.filter(s => s.status === "rejected").length,
  };

  // 평균 진행률
  const avgRate = postSubmissions.length > 0
    ? Math.round(postSubmissions.reduce((sum, p) => sum + p.rate, 0) / postSubmissions.length * 100)
    : 0;

  // 필터 적용
  let subs = allSubs;
  if (status !== "all") subs = subs.filter(s => s.status === status);
  if (search) {
    const q = search.toLowerCase();
    subs = subs.filter(s =>
      (s.submitter || "").toLowerCase().includes(q) ||
      (s.dept || "").toLowerCase().includes(q) ||
      (s.postTitle || "").toLowerCase().includes(q) ||
      (s.file || "").toLowerCase().includes(q)
    );
  }

  // 이행사항 제출현황 엑셀 내려받기 — 지금 보고 있는 분기의 사업장 × 이행항목 표를 그대로 받는다
  const exportMatrix = () => {
    // 화면에 보이는 것과 똑같이 거른다: 분기 · 본부 · 사업장 검색 · 미제출 있는 곳만
    const hqF = isCrossHQ ? matrixHQFilter : "전체";
    const q = matrixQ.trim().toLowerCase();
    const list = accessibleSites
      .filter(st => hqF === "전체" || String(st.hqId) === String(hqF))
      .filter(st => !q || String(st.사업장명 || "").toLowerCase().includes(q))
      .filter(st => !matrixOnlyMissing || COMPLIANCE_ITEMS.some(it => {
        const c = complianceAll[`${st.id}__${it.key}`];
        const stt = (c && c.status) || "missing";
        return stt !== "submitted" && stt !== "na";
      }));
    const rows = list.map(site => {
      const hq = hqs.find(h => String(h.id) === String(site.hqId));
      const row = { "사업장": site.사업장명 || "", "본부": (hq && (hq.name || hq.code)) || "" };
      COMPLIANCE_ITEMS.forEach(item => {
        const cell = complianceAll[`${site.id}__${item.key}`];
        const st = (cell && cell.status) || "missing";
        row[item.label] =
          st === "submitted" ? "완료"
          : st === "in-progress" ? "진행 중"
          : st === "na" ? "해당 없음" : "미제출";
      });
      return row;
    });
    window.WV_xlsx(rows, "이행사항 제출현황", `이행사항_제출현황_${period}`);
  };

  return (
    <div className="content" style={{ maxWidth: 1400 }}>
      <div className="content-hd">
        <div>
          <h1 className="content-title">{can.approve ? "이행사항 제출 현황" : "이행사항 제출"}</h1>
          <div className="content-sub">
            {period} · {can.approve
              ? "자료를 업로드하고 사업장별 이행 현황을 확인합니다."
              : "이행 자료를 업로드하고 본인 제출 내역을 확인합니다."}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ width: 150 }} title="조회할 분기 선택"><KSelect value={period} onChange={setPeriod} options={periodOptions()} /></div>
          <button className="btn btn-secondary" onClick={exportMatrix}
            title="화면에 보이는 그대로 받습니다(분기, 본부, 사업장 검색, 미제출 있는 곳만 반영)">
            <Icon name="download" size={14} /> 엑셀 내려받기
          </button>
          {/* 핵심 액션: 새 제출하기 (직접 올리는 항목이 있을 때만) */}
          {COMPLIANCE_ITEMS.some(i => !i.auto) && <button className="btn btn-primary"
            onClick={() => setShowSubmitModal(true)}
            style={{ fontWeight: 700 }}>
            <Icon name="upload" size={14} /> 새 제출하기
          </button>}
        </div>
      </div>

      {/* ── KPI 카드 5장 ── */}
      <div className="subs-kpi">
        <div className="subs-kpi-card">
          <div className="subs-kpi-ico" style={{ background: "color-mix(in oklab, var(--primary) 14%, transparent)", color: "var(--primary)" }}>
            <Icon name="inbox" size={20} />
          </div>
          <div>
            <div className="subs-kpi-label">전체 제출</div>
            <div className="subs-kpi-value">{counts.all}<span className="subs-kpi-unit">건</span></div>
          </div>
        </div>
        <div className="subs-kpi-card">
          <div className="subs-kpi-ico" style={{ background: "color-mix(in oklab, var(--warning) 14%, transparent)", color: "var(--warning)" }}>
            <Icon name="clock" size={20} />
          </div>
          <div>
            <div className="subs-kpi-label">검토 대기</div>
            <div className="subs-kpi-value">{counts.pending}<span className="subs-kpi-unit">건</span></div>
          </div>
        </div>
        <div className="subs-kpi-card">
          <div className="subs-kpi-ico" style={{ background: "color-mix(in oklab, var(--success) 14%, transparent)", color: "var(--success)" }}>
            <Icon name="check-circle" size={20} />
          </div>
          <div>
            <div className="subs-kpi-label">승인</div>
            <div className="subs-kpi-value">{counts.approved}<span className="subs-kpi-unit">건</span></div>
          </div>
        </div>
        <div className="subs-kpi-card">
          <div className="subs-kpi-ico" style={{ background: "color-mix(in oklab, var(--danger) 14%, transparent)", color: "var(--danger)" }}>
            <Icon name="x-circle" size={20} />
          </div>
          <div>
            <div className="subs-kpi-label">반려</div>
            <div className="subs-kpi-value">{counts.rejected}<span className="subs-kpi-unit">건</span></div>
          </div>
        </div>
        <div className="subs-kpi-card subs-kpi-card-wide">
          <div className="subs-kpi-ico" style={{ background: "color-mix(in oklab, var(--primary) 14%, transparent)", color: "var(--primary)" }}>
            <Icon name="chart" size={20} />
          </div>
          <div style={{ flex: 1 }}>
            <div className="subs-kpi-label">평균 제출 진행률</div>
            <div className="subs-kpi-value">{avgRate}<span className="subs-kpi-unit">%</span></div>
            <div className="subs-kpi-bar"><div style={{ width: `${avgRate}%`, background: avgRate >= 80 ? "var(--success)" : avgRate >= 50 ? "var(--primary)" : "var(--warning)" }} /></div>
          </div>
        </div>
      </div>

      {/* ── 사업장 × 이행항목 매트릭스 ── */}
      <SectionHd
        title={isCrossHQ ? "사업장별 이행사항 제출현황" : `${accessibleHQs[0]?.name || "내 본부"} 사업장별 이행사항 제출현황`}
        sub={`${period} · 전체 ${totalCells}건 중 ${submittedCells}건 제출 (${complianceRate}%)${!isCrossHQ ? " · 본인 본부 사업장만 표시" : ""}`}
        action={
          isCrossHQ && accessibleHQs.length > 1 ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div style={{ width: 180 }}><KSelect style={{ padding: "6px 30px 6px 12px" }} value={matrixHQFilter} onChange={setMatrixHQFilter}
                options={[{ value: "전체", label: "전체 본부" }, ...accessibleHQs.map(h => ({ value: String(h.id), label: h.name }))]} /></div>
            </div>
          ) : null
        }
      />
      <ComplianceMatrix
        sites={accessibleSites}
        hqs={accessibleHQs}
        compliance={complianceAll}
        hqFilter={isCrossHQ ? matrixHQFilter : "전체"}
        mq={matrixQ} setMq={setMatrixQ}
        onlyMissing={matrixOnlyMissing} setOnlyMissing={setMatrixOnlyMissing}
        onCellClick={(site, item, cellData) => {
          // 자동 연동 항목(위험성평가·교육일지·MSDS·반기 대응훈련 보고서)은 해당 화면에서 작성·확인
          if (item.auto) { onNav({ ...(item.go || { name: "drill-report" }), back: { name: "submissions" }, backLabel: "이행사항 제출현황" }); return; }
          // 항상 모달 — 기존 데이터 있으면 수정 모드, 없으면 새 제출
          setShowSubmitModal({
            presetSite: site,
            presetItem: item,
            existing: cellData,   // 기존 제출 내역 (있을 시 미리 채움)
            cellKey: `${site.id}__${item.key}`,
          });
        }}
      />

      {/* ── 자료별 진행률 카드 ── */}
      <SectionHd title="자료별 제출 진행률" sub="제출 대상 자료의 부서·인원 진행률 (마감 임박 순)" />
      {postSubmissions.length === 0 ? (
        <div className="card subs-empty">
          <Icon name="inbox" size={28} /><br />
          제출 대상 자료가 없습니다.
        </div>
      ) : (
        <div className="subs-prog-grid">
          {postSubmissions.map(({ post, rate, received, target, days }) => {
            const pct = Math.round(rate * 100);
            const cat = D.categories.find(c => c.id === post.categoryId);
            const urgent = days != null && days <= 3;
            const overdue = days != null && days < 0;
            const tone = pct >= 90 ? "success" : pct >= 50 ? "primary" : "warning";
            return (
              <div key={post.id} className="subs-prog-card" onClick={() => onNav({ name: "post", id: post.id })}>
                <div className="subs-prog-hd">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {cat && <span className="subs-prog-cat">{cat.name}</span>}
                    <div className="subs-prog-title">{post.title}</div>
                  </div>
                  {days != null && (
                    <span className={`subs-prog-due ${overdue ? "overdue" : urgent ? "urgent" : ""}`}>
                      {overdue ? `D+${Math.abs(days)}` : `D-${days}`}
                    </span>
                  )}
                </div>
                <div className="subs-prog-meter">
                  <div className="subs-prog-bar"><div style={{ width: `${pct}%`, background: `var(--${tone})` }} /></div>
                  <div className="subs-prog-count">
                    <b>{received}</b><span style={{ color: "var(--fg-4)" }}>/{target}</span>
                    <span className="subs-prog-pct" style={{ color: `var(--${tone})` }}>· {pct}%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── 개별 제출 내역 ── */}
      <SectionHd
        title="개별 제출 내역"
        sub={`총 ${counts.all}건 중 ${subs.length}건 표시`}
        action={
          <div className="filter-group">
            {[
              { id: "all", label: "전체", c: counts.all },
              { id: "pending", label: "검토중", c: counts.pending, tone: "warning" },
              { id: "approved", label: "승인", c: counts.approved, tone: "success" },
              { id: "rejected", label: "반려", c: counts.rejected, tone: "danger" },
            ].map(f => (
              <button key={f.id}
                className={"subs-pill" + (status === f.id ? " active" : "")}
                data-tone={f.tone}
                onClick={() => setStatus(f.id)}>
                {f.label} <span className="subs-pill-c">{f.c}</span>
              </button>
            ))}
          </div>
        }
      />

      {/* 검색 */}
      <div style={{ marginBottom: 12 }}>
        <div className="subs-search">
          <Icon name="search" size={14} />
          <input type="text" placeholder="제출자, 부서, 자료명, 파일명 검색..."
            value={search} onChange={e => setSearch(e.target.value)} />
          {search && (
            <button className="subs-search-clear" onClick={() => setSearch("")}>
              <Icon name="x" size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="sub-list-hd">
          <div>제출자</div>
          <div>자료</div>
          <div>파일</div>
          <div>제출일</div>
          <div>상태</div>
        </div>
        {subs.length === 0 ? (
          <div className="subs-empty" style={{ borderTop: "1px solid var(--line-2)" }}>
            <Icon name="search" size={28} /><br />
            조건에 맞는 제출 내역이 없습니다.
          </div>
        ) : (
          subs.map(s => (
            <div key={s.id} className="sub-list-row">
              <div>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <div className="activity-avatar" style={{ flexShrink: 0 }}>{s.submitter[0]}</div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{s.submitter}</div>
                    <div className="meta">{s.dept}</div>
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 13, fontWeight: 500, color: "var(--fg-1)" }}>{s.postTitle}</div>
              <div className="subs-file">
                <span className="subs-file-name"><Icon name="paperclip" size={12} /> {s.file}</span>
                {s.reason && <div className="subs-reject-reason">⚠ 반려 사유: {s.reason}</div>}
              </div>
              <div className="meta" style={{ fontSize: 12 }}>{s.submittedAt}</div>
              {/* 승인·반려·다운로드 버튼은 서버에 저장되는 기능이 없어 삭제함(눌러도 아무 일이 없으면서
                  '승인되었습니다'라고만 알려 오해를 부름). 실제 승인 기능이 생기면 '액션' 열과 함께 다시 넣을 것. */}
              <div><StatusChip status={s.status} /></div>
            </div>
          ))
        )}
      </div>

      <style>{`
        /* ── KPI 카드 ── */
        .subs-kpi {
          display: grid; grid-template-columns: repeat(4, 1fr) 1.4fr;
          gap: 12px; margin-bottom: 24px;
        }
        @media (max-width: 1200px) { .subs-kpi { grid-template-columns: repeat(2, 1fr); } .subs-kpi-card-wide { grid-column: span 2; } }
        @media (max-width: 600px)  { .subs-kpi { grid-template-columns: 1fr; } .subs-kpi-card-wide { grid-column: span 1; } }
        .subs-kpi-card {
          display: flex; align-items: center; gap: 14px;
          background: var(--bg-elev);
          border: 1px solid var(--line);
          border-radius: 14px;
          padding: 16px 18px;
          box-shadow: 0 1px 3px rgba(15,23,42,.03);
          transition: transform .15s, box-shadow .2s;
        }
        .subs-kpi-card:hover { transform: translateY(-1px); box-shadow: 0 6px 20px -10px rgba(15,23,42,.10); }
        .subs-kpi-ico {
          width: 44px; height: 44px; border-radius: 12px;
          display: grid; place-items: center;
          flex-shrink: 0;
        }
        .subs-kpi-label { font-size: 12px; color: var(--fg-3); font-weight: 600; margin-bottom: 2px; }
        .subs-kpi-value { font-size: 24px; font-weight: 700; letter-spacing: -0.02em; color: var(--fg); line-height: 1.15; }
        .subs-kpi-unit { font-size: 13px; color: var(--fg-3); margin-left: 4px; font-weight: 500; }
        .subs-kpi-bar {
          height: 6px; background: var(--bg-sunk); border-radius: 4px;
          margin-top: 8px; overflow: hidden;
        }
        .subs-kpi-bar > div { height: 100%; border-radius: 4px; transition: width .4s ease; }

        /* ── 자료별 진행률 카드 그리드 ── */
        .subs-prog-grid {
          display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
          gap: 12px; margin-bottom: 28px;
        }
        .subs-prog-card {
          background: var(--bg-elev); border: 1px solid var(--line);
          border-radius: 12px; padding: 16px 18px;
          cursor: pointer; transition: all .15s;
        }
        .subs-prog-card:hover {
          border-color: color-mix(in oklab, var(--primary) 40%, var(--line));
          box-shadow: 0 6px 20px -10px color-mix(in oklab, var(--primary) 30%, transparent);
          transform: translateY(-1px);
        }
        .subs-prog-hd { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 14px; }
        .subs-prog-cat {
          display: inline-block; font-size: 10.5px; font-weight: 700;
          color: var(--primary); padding: 2px 8px;
          background: var(--primary-soft); border-radius: 4px;
          letter-spacing: 0.04em; text-transform: uppercase;
          margin-bottom: 6px;
        }
        .subs-prog-title { font-weight: 600; font-size: 14px; color: var(--fg); line-height: 1.4; }
        .subs-prog-due {
          flex-shrink: 0; font-size: 11.5px; font-weight: 700;
          padding: 3px 9px; border-radius: 999px;
          background: var(--bg-sunk); color: var(--fg-3);
          border: 1px solid var(--line);
        }
        .subs-prog-due.urgent { background: color-mix(in oklab, var(--warning) 14%, transparent); color: var(--warning); border-color: color-mix(in oklab, var(--warning) 30%, transparent); }
        .subs-prog-due.overdue { background: color-mix(in oklab, var(--danger) 14%, transparent); color: var(--danger); border-color: color-mix(in oklab, var(--danger) 30%, transparent); }
        .subs-prog-meter { display: flex; flex-direction: column; gap: 6px; }
        .subs-prog-bar {
          height: 8px; background: var(--bg-sunk);
          border-radius: 4px; overflow: hidden;
        }
        .subs-prog-bar > div { height: 100%; border-radius: 4px; transition: width .4s ease; }
        .subs-prog-count {
          font-size: 12.5px; color: var(--fg-2);
          display: flex; align-items: baseline; gap: 4px;
        }
        .subs-prog-count b { font-size: 15px; font-weight: 700; color: var(--fg); }
        .subs-prog-pct { font-weight: 700; margin-left: auto; font-size: 13px; }

        /* ── 필터 pill 그룹 ── */
        .filter-group { display: inline-flex; gap: 6px; flex-wrap: wrap; }
        .subs-pill {
          display: inline-flex; align-items: center; gap: 6px;
          height: 30px; padding: 0 12px;
          font-size: 12.5px; font-weight: 600;
          color: var(--fg-3);
          background: var(--bg-elev);
          border: 1px solid var(--line); border-radius: 999px;
          cursor: pointer; transition: all .15s;
        }
        .subs-pill:hover { color: var(--fg); border-color: var(--fg-4); }
        .subs-pill.active { color: var(--primary); background: var(--primary-soft); border-color: var(--primary-soft-2); }
        .subs-pill.active[data-tone="warning"] { color: var(--warning); background: color-mix(in oklab, var(--warning) 12%, transparent); border-color: color-mix(in oklab, var(--warning) 28%, transparent); }
        .subs-pill.active[data-tone="success"] { color: var(--success); background: color-mix(in oklab, var(--success) 12%, transparent); border-color: color-mix(in oklab, var(--success) 28%, transparent); }
        .subs-pill.active[data-tone="danger"]  { color: var(--danger);  background: color-mix(in oklab, var(--danger) 12%, transparent);  border-color: color-mix(in oklab, var(--danger) 28%, transparent); }
        .subs-pill-c {
          display: inline-grid; place-items: center;
          min-width: 18px; height: 18px; padding: 0 5px;
          background: var(--bg-sunk); color: var(--fg-3);
          font-size: 11px; font-weight: 700;
          border-radius: 999px;
        }
        .subs-pill.active .subs-pill-c { background: rgba(255,255,255,.7); color: inherit; }

        /* ── 검색 ── */
        .subs-search {
          display: flex; align-items: center; gap: 10px;
          background: var(--bg-elev); border: 1px solid var(--line);
          border-radius: 10px; padding: 0 14px; height: 40px;
          color: var(--fg-3); transition: all .15s;
        }
        .subs-search:focus-within {
          border-color: var(--primary);
          box-shadow: 0 0 0 3px color-mix(in oklab, var(--primary) 12%, transparent);
          color: var(--primary);
        }
        .subs-search input { flex: 1; background: transparent; border: 0; outline: none; font-size: 13.5px; color: var(--fg); }
        .subs-search-clear {
          display: grid; place-items: center;
          width: 22px; height: 22px; border-radius: 50%;
          background: var(--bg-sunk); color: var(--fg-3);
          border: 0; cursor: pointer;
        }
        .subs-search-clear:hover { background: var(--danger); color: #fff; }

        /* ── 개별 제출 테이블 ── */
        .sub-list-hd, .sub-list-row {
          display: grid;
          grid-template-columns: 200px 1.2fr 1.4fr 110px 110px;
          gap: 16px; align-items: center;
          padding: 14px 18px;
          font-size: 13px;
        }
        @media (max-width: 1100px) {
          /* 좁은 화면: '파일' 열만 접고 제출자·자료·제출일·상태는 보이게(상태를 볼 방법이 없어지면 안 됨) */
          .sub-list-hd, .sub-list-row { grid-template-columns: 150px 1fr 100px 100px; }
          .sub-list-hd > div:nth-child(3), .sub-list-row > div:nth-child(3) { display: none; }
        }
        @media (max-width: 620px) {
          /* 휴대폰: 자료명 아래로 접고 제출자·자료·상태만(열 폭 합이 화면을 넘지 않게) */
          .sub-list-hd, .sub-list-row { grid-template-columns: 1fr 86px; gap: 10px; padding: 12px 14px; }
          .sub-list-hd > div:nth-child(1), .sub-list-row > div:nth-child(1),
          .sub-list-hd > div:nth-child(4), .sub-list-row > div:nth-child(4) { display: none; }
        }
        .sub-list-hd {
          color: var(--fg-4); font-size: 11px; font-weight: 700;
          text-transform: uppercase; letter-spacing: 0.05em;
          background: var(--bg-sunk); border-bottom: 1px solid var(--line);
        }
        [data-mood="technical"] .sub-list-hd { font-family: var(--font-mono); }
        .sub-list-row { border-bottom: 1px solid var(--line-2); transition: background .12s; }
        .sub-list-row:last-child { border-bottom: 0; }
        .sub-list-row:hover { background: var(--bg-sunk); }

        .subs-file { font-size: 12px; color: var(--fg-3); min-width: 0; }
        .subs-file-name {
          display: inline-flex; align-items: center; gap: 5px;
          padding: 3px 9px; background: var(--bg-sunk); border-radius: 6px;
          font-family: var(--font-mono, monospace); font-size: 11.5px;
          color: var(--fg-2); max-width: 100%;
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .subs-reject-reason {
          color: var(--danger); margin-top: 6px; font-size: 11.5px;
          padding: 4px 8px; background: color-mix(in oklab, var(--danger) 8%, transparent);
          border-radius: 6px; font-weight: 500;
        }

        .subs-empty {
          padding: 48px 24px; text-align: center; color: var(--fg-3);
          background: var(--bg-elev); border-radius: 12px;
          font-size: 14px;
        }
        .subs-empty svg { color: var(--fg-4); margin-bottom: 12px; }

        /* ── 매트릭스 ── */
        .cmx-wrap {
          background: var(--bg-elev); border: 1px solid var(--line);
          border-radius: 12px; overflow: auto;
          margin-bottom: 28px;
          max-height: 66vh;
        }
        .cmx-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 8px 12px; border-bottom: 1px solid var(--line); background: var(--bg-elev); position: sticky; top: 0; left: 0; z-index: 4; }
        .cmx-bar input[type=text] { padding: 5px 9px; border: 1px solid var(--line); border-radius: 7px; font-size: 12.5px; width: 150px; background: var(--bg-elev); color: var(--fg); }
        .cmx-bar label { font-size: 12.5px; display: inline-flex; gap: 5px; align-items: center; cursor: pointer; color: var(--fg-2); }
        .cmx {
          display: grid;
          font-size: 12.5px;
          min-width: 560px;
        }
        .cmx-row { display: contents; }
        .cmx-cell, .cmx-th, .cmx-row-hd {
          padding: 5px 10px;
          border-right: 1px solid var(--line-2);
          border-bottom: 1px solid var(--line-2);
          display: flex; align-items: center; gap: 8px;
        }
        .cmx-th {
          background: var(--bg-sunk); color: var(--fg-3);
          font-weight: 700; font-size: 11px;
          text-transform: uppercase; letter-spacing: 0.04em;
          position: sticky; top: 0; z-index: 2;
          flex-direction: row; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap; text-align: center;
          padding: 6px 8px; top: 41px;
        }
        .cmx-th-main { color: var(--fg); font-size: 12.5px; font-weight: 700; text-transform: none; letter-spacing: 0; }
        .cmx-th-sub { font-size: 10px; color: var(--fg-4); font-weight: 500; text-transform: none; letter-spacing: 0; }
        .cmx-row-hd {
          background: var(--bg-sunk); font-weight: 700;
          position: sticky; left: 0; z-index: 1;
          color: var(--fg);
          flex-direction: row; align-items: center; gap: 7px;
        }
        .cmx-row-hd .cmx-hq-chip {
          font-size: 9.5px; padding: 1px 6px; border-radius: 3px;
          color: var(--fg-3); background: transparent;
          border: 1px solid var(--line); letter-spacing: 0.04em;
          font-weight: 700;
        }
        .cmx-cell {
          cursor: pointer; transition: background .15s;
          font-weight: 700; font-size: 14px;
          justify-content: center; align-items: center;
          min-height: 30px;
          background: var(--bg-elev);
        }
        .cmx-cell:hover { background: var(--bg-sunk); }
        /* 셀 배경색은 모두 동일 — 안의 ● 원만 컬러로 상태 구분 */
        .cmx-cell.submitted   { color: var(--success); }
        .cmx-cell.in-progress { color: var(--warning); }
        .cmx-cell.missing     { color: var(--danger); }
        .cmx-empty {
          padding: 60px 24px; text-align: center; color: var(--fg-3);
          grid-column: 1 / -1;
        }
        .cmx-legend {
          display: flex; gap: 14px; padding: 10px 16px;
          background: var(--bg-sunk); border-top: 1px solid var(--line);
          font-size: 11.5px; color: var(--fg-3);
          flex-wrap: wrap;
        }
        .cmx-legend-item { display: inline-flex; align-items: center; gap: 6px; }
        .cmx-legend-dot { width: 10px; height: 10px; border-radius: 3px; }

        /* ── 새 제출 모달 ── */
        .nsub-grid { display: grid; gap: 12px; }
        .nsub-item-grid {
          display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;
        }
        @media (max-width: 600px) { .nsub-item-grid { grid-template-columns: 1fr; } }
        .nsub-item-chip {
          display: flex; align-items: center; gap: 10px;
          padding: 12px 14px;
          background: var(--bg-elev);
          border: 1.5px solid var(--line); border-radius: 10px;
          cursor: pointer; transition: all .15s;
          text-align: left;
        }
        .nsub-item-chip:hover { border-color: var(--chip-c); background: color-mix(in oklab, var(--chip-c) 4%, var(--bg-elev)); }
        .nsub-item-chip.active {
          border-color: var(--chip-c);
          background: color-mix(in oklab, var(--chip-c) 10%, var(--bg-elev));
          box-shadow: 0 0 0 3px color-mix(in oklab, var(--chip-c) 14%, transparent);
        }
        .nsub-item-ico {
          width: 32px; height: 32px; border-radius: 8px;
          display: grid; place-items: center;
          background: color-mix(in oklab, var(--chip-c) 14%, transparent);
          color: var(--chip-c); flex-shrink: 0;
        }
        .nsub-item-label { font-weight: 700; font-size: 13px; color: var(--fg); }
        .nsub-item-sub { font-size: 11px; color: var(--fg-3); margin-top: 1px; }

        .nsub-file-drop {
          padding: 24px; text-align: center;
          background: var(--bg-sunk); border: 2px dashed var(--line);
          border-radius: 10px;
          color: var(--fg-3); cursor: pointer;
          transition: all .15s;
        }
        .nsub-file-drop:hover { border-color: var(--primary); color: var(--primary); background: color-mix(in oklab, var(--primary) 4%, var(--bg-sunk)); }
        .nsub-file-name {
          padding: 12px 14px;
          background: color-mix(in oklab, var(--success) 8%, transparent);
          border: 1px solid color-mix(in oklab, var(--success) 25%, transparent);
          color: var(--success); font-weight: 600;
          border-radius: 10px;
          display: flex; align-items: center; gap: 8px;
        }
        .nsub-file-name button { color: var(--danger); background: transparent; border: 0; cursor: pointer; margin-left: auto; }
      `}</style>

      {/* ── 새 제출 / 수정 모달 ── */}
      {showSubmitModal && (
        <NewSubmissionModal
          sites={accessibleSites}
          hqs={accessibleHQs}
          currentUser={currentUser}
          preset={typeof showSubmitModal === "object" ? showSubmitModal : null}
          onClose={() => setShowSubmitModal(false)}
          onSubmit={handleNewSubmission}
          onDelete={handleDeleteSubmission}
          period={period}
        />
      )}
    </div>
  );
};

// ─── 사업장 × 이행항목 매트릭스
const ComplianceMatrix = ({ sites, hqs, compliance, hqFilter, onCellClick, mq, setMq, onlyMissing, setOnlyMissing }) => {
  // 본부 표기 순서 = 상단 드롭다운(hqs 순서, CRM 먼저)과 동일하게 본문도 정렬(소유자 요청)
  const hqRank = new Map((hqs || []).map((h, i) => [String(h.id), i]));
  const filteredSites = sites
    .filter(s => hqFilter === "전체" || String(s.hqId) === String(hqFilter))
    .filter(s => !mq.trim() || String(s.사업장명 || "").toLowerCase().includes(mq.trim().toLowerCase()))
    .filter(s => !onlyMissing || COMPLIANCE_ITEMS.some(it => { const st = compliance[`${s.id}__${it.key}`]?.status || "missing"; return st !== "submitted" && st !== "na"; }))
    .sort((a, b) => {
      const ra = hqRank.has(String(a.hqId)) ? hqRank.get(String(a.hqId)) : 999;
      const rb = hqRank.has(String(b.hqId)) ? hqRank.get(String(b.hqId)) : 999;
      return ra - rb || String(a.사업장명 || "").localeCompare(String(b.사업장명 || ""), "ko");
    });
  if (filteredSites.length === 0) {
    return (
      <div className="cmx-wrap">
        <div className="cmx-empty">
          📭 등록된 사업장이 없습니다.<br/>
          <span style={{ fontSize: 12 }}>사업장 관리에서 먼저 사업장을 등록해 주세요.</span>
        </div>
      </div>
    );
  }

  const colCount = COMPLIANCE_ITEMS.length + 1;
  const gridCols = `minmax(170px, 230px) repeat(${COMPLIANCE_ITEMS.length}, minmax(76px, 1fr))`;

  return (
    <div className="cmx-wrap">
      <div className="cmx-bar">
        <input type="text" placeholder="사업장 검색" value={mq} onChange={e => setMq(e.target.value)} />
        <label><input type="checkbox" checked={onlyMissing} onChange={e => setOnlyMissing(e.target.checked)} />미제출 있는 곳만</label>
        <span style={{ fontSize: 12, color: "var(--fg-3)" }}>{filteredSites.length}개 사업장</span>
        <span style={{ marginLeft: "auto", display: "inline-flex", gap: 12, fontSize: 12, color: "var(--fg-3)" }}>
          <span><span style={{ width: 10, height: 10, borderRadius: "50%", display: "inline-block", marginRight: 5, verticalAlign: "-1px", boxSizing: "border-box", background: "var(--success)", border: "none" }} />완료</span><span><span style={{ width: 10, height: 10, borderRadius: "50%", display: "inline-block", marginRight: 5, verticalAlign: "-1px", boxSizing: "border-box", background: "var(--warning)", border: "none" }} />진행 중</span><span><span style={{ width: 10, height: 10, borderRadius: "50%", display: "inline-block", marginRight: 5, verticalAlign: "-1px", boxSizing: "border-box", background: "transparent", border: "2px solid var(--danger)" }} />미제출</span><span><b style={{ color: "var(--fg-4)" }}>-</b> 해당 없음</span>
        </span>
      </div>
      <div className="cmx" style={{ gridTemplateColumns: gridCols }}>
        {/* 헤더 row */}
        <div className="cmx-th" style={{ justifyContent: "flex-start" }}>
          <span className="cmx-th-main">사업장</span>
        </div>
        {COMPLIANCE_ITEMS.map(item => (
          <div key={item.key} className="cmx-th" title={item.cycle + (item.note ? " · " + item.note : "")}>
            <span className="cmx-th-main" style={{ color: item.color, fontSize: 12 }}>
              {item.head ? item.head.map((t, i) => <React.Fragment key={i}>{i > 0 && <br />}{t}</React.Fragment>) : item.label}{item.sub && <span style={{ fontSize: 10.5, marginLeft: 3, opacity: .8 }}>({item.sub})</span>}
            </span>
          </div>
        ))}

        {/* 데이터 row */}
        {filteredSites.map(site => {
          const hq = hqs.find(h => String(h.id) === String(site.hqId));
          return (
            <React.Fragment key={site.id}>
              <div className="cmx-row-hd">
                {hq && <span className="cmx-hq-chip" style={{ color: hq.code ? "#3b82f6" : "var(--fg-3)" }}>{hq.code || hq.name}</span>}
                <span style={{ fontSize: 13 }}>{site.사업장명}</span>
              </div>
              {COMPLIANCE_ITEMS.map(item => {
                const cellKey = `${site.id}__${item.key}`;
                const cell = compliance[cellKey];
                const status = cell?.status || "missing";
                return (
                  <div key={item.key}
                    className={`cmx-cell ${status}`}
                    onClick={() => onCellClick(site, item, cell)}
                    title={
                      status === "submitted" ? `제출 완료 · ${cell.submitter} · ${cell.submittedAt}${cell.auto ? " · 보고서 화면에서 확인" : ""}`
                      : status === "na" ? "해당 없음 (대상이 아니거나 기록 없음)"
                      : status === "in-progress" ? `진행 중 · ${cell.submitter || ""}`
                      : (item.auto ? "미제출 (클릭하면 작성 화면으로 이동)" : "미제출 (클릭하여 제출)")
                    }>
                    {status === "na" ? <span style={{ color: "var(--fg-4)", fontSize: 13 }}>-</span> : <span style={{ width: 12, height: 12, borderRadius: "50%", display: "inline-block", boxSizing: "border-box",
                      background: status === "submitted" ? "var(--success)" : status === "in-progress" ? "var(--warning)" : "transparent",
                      border: status === "missing" ? "2px solid var(--danger)" : "none" }} />}
                  </div>
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
      <div className="cmx-legend"><span style={{ color: "var(--fg-4)", fontSize: 11 }}>* 칸을 누르면 상세 보기 또는 제출 · 항목 이름에 마우스를 올리면 제출 주기가 보입니다</span></div>
    </div>
  );
};

// ─── 새 제출 / 수정 모달 (existing 있으면 수정 모드)
const NewSubmissionModal = ({ sites, hqs, currentUser, preset, onClose, onSubmit, onDelete, period }) => {
  const existing = preset?.existing;
  const isEdit = !!(existing && existing.status === "submitted");
  const [siteId, setSiteId] = React.useState(preset?.presetSite?.id || "");
  const [itemKey, setItemKey] = React.useState(preset?.presetItem?.key || "");
  const [file, setFile] = React.useState(null);
  const [note, setNote] = React.useState(existing?.note || "");
  const [error, setError] = React.useState("");

  // 현재 사용자의 본부에 속한 사업장 우선 (UI 추천)
  const userHQ = currentUser?.hqId;
  const orderedSites = React.useMemo(() => {
    if (!userHQ) return sites;
    const mine = sites.filter(s => String(s.hqId) === String(userHQ));
    const others = sites.filter(s => String(s.hqId) !== String(userHQ));
    return [...mine, ...others];
  }, [sites, userHQ]);

  const handleFilePick = (e) => {
    const f = e.target.files?.[0];
    if (f) setFile(f);
  };

  const [uploading, setUploading] = React.useState(false);

  const handleSubmit = async () => {
    setError("");
    if (!itemKey) { setError("이행 항목을 선택해주세요."); return; }
    if (!siteId)  { setError("사업장을 선택해주세요."); return; }
    const site = sites.find(s => String(s.id) === String(siteId));
    const item = COMPLIANCE_ITEMS.find(i => i.key === itemKey);

    // 새 파일이 있으면 먼저 업로드 → URL 받기
    let fileUrl = existing?.fileUrl || "";
    let fileName = existing?.file || "";
    if (file) {
      setUploading(true);
      try {
        const up = await window.WV_API.uploadFile(file);
        if (up && up.url) {
          fileUrl = up.url;
          fileName = up.name || file.name;
        } else {
          setError("파일 업로드 실패: " + (up?.error || "다시 시도해주세요."));
          setUploading(false);
          return;
        }
      } catch (e) {
        setError("파일 업로드 오류: " + e.message);
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    onSubmit({
      itemKey, itemLabel: `${item.label}${item.sub ? ` (${item.sub})` : ""}`,
      siteId, siteName: site?.사업장명 || "-",
      fileName, fileUrl,
      note,
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 640 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            {isEdit ? "✏️ 제출 내역 수정" : "📤 새 이행사항 제출"}
          </h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd nsub-grid">
          {/* 기존 제출 정보 표시 (수정 모드) */}
          {isEdit && (
            <div style={{
              padding: "14px 16px",
              background: "color-mix(in oklab, var(--success) 8%, transparent)",
              border: "1px solid color-mix(in oklab, var(--success) 25%, transparent)",
              borderRadius: 10, fontSize: 12.5,
              display: "flex", flexDirection: "column", gap: 8,
            }}>
              <div style={{ fontWeight: 700, color: "var(--success)", fontSize: 13 }}>
                <Icon name="check-circle" size={13} /> 이미 제출된 항목
              </div>
              <div style={{ color: "var(--fg-2)", lineHeight: 1.7 }}>
                <b>제출자:</b> {existing.submitter}  <b style={{ marginLeft: 10 }}>제출일:</b> {existing.submittedAt}
              </div>
              {/* 파일 다운로드/미리보기 */}
              {existing.fileUrl ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <span style={{ fontWeight: 600 }}>📎 파일:</span>
                  <a href={existing.fileUrl} target="_blank" rel="noopener noreferrer"
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 6,
                      padding: "5px 12px", borderRadius: 6,
                      background: "var(--bg-elev)", border: "1px solid var(--success)",
                      color: "var(--success)", fontWeight: 600, fontSize: 12,
                      textDecoration: "none", maxWidth: 360,
                      overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}>
                    <Icon name="external-link" size={12} /> {existing.file}
                  </a>
                  <a href={window.WV_fileDl ? window.WV_fileDl(existing.fileUrl, existing.file) : existing.fileUrl} download={existing.file}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 4,
                      padding: "5px 10px", borderRadius: 6,
                      background: "var(--success)", color: "#fff",
                      fontWeight: 600, fontSize: 12, textDecoration: "none",
                    }}>
                    <Icon name="download" size={12} /> 다운로드
                  </a>
                </div>
              ) : (
                <div style={{ color: "var(--fg-3)", fontSize: 12 }}>
                  📎 <span style={{ fontFamily: "monospace" }}>{existing.file}</span>
                  <span style={{ color: "var(--warning)", marginLeft: 8 }}>⚠ 파일 미업로드 (파일명만 저장됨)</span>
                </div>
              )}
              <div style={{ fontSize: 11, color: "var(--fg-3)" }}>
                💡 새 파일을 선택해서 저장하면 기존 파일이 대체됩니다.
              </div>
            </div>
          )}

          {error && (
            <div style={{ color: "var(--danger)", fontSize: 13, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>
              {error}
            </div>
          )}

          {/* 이행 항목 선택 (칩 그리드) */}
          <div className="field">
            <label className="field-label">제출할 이행 항목 *</label>
            <div className="nsub-item-grid">
              {COMPLIANCE_ITEMS.filter(item => !item.auto).map(item => (
                <button key={item.key} type="button"
                  className={`nsub-item-chip ${itemKey === item.key ? "active" : ""}`}
                  style={{ "--chip-c": item.color }}
                  onClick={() => setItemKey(item.key)}>
                  <div className="nsub-item-ico"><Icon name={item.icon} size={16} /></div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="nsub-item-label">{item.label}{item.sub && ` (${item.sub})`}</div>
                    <div className="nsub-item-sub">{item.cycle}</div>
                    {item.note && (
                      <div style={{ fontSize: 10.5, color: "var(--fg-4)", marginTop: 3, lineHeight: 1.35 }}>
                        💡 {item.note}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 사업장 선택 */}
          <div className="field">
            <label className="field-label">사업장 *</label>
            <KSelect searchable value={siteId} onChange={setSiteId} placeholder="사업장 선택"
              options={[{ value: "", label: "사업장 선택" }, ...orderedSites.map(s => {
                const hq = hqs.find(h => String(h.id) === String(s.hqId));
                return { value: String(s.id), label: `${hq ? `[${hq.code || hq.name}] ` : ""}${s.사업장명}` };
              })]} />
            {userHQ && (
              <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 4 }}>
                💡 본인 본부의 사업장이 상단에 우선 표시됩니다.
              </div>
            )}
          </div>

          {/* 기간 (현재는 고정) */}
          <div className="field">
            <label className="field-label">기간</label>
            <input className="field-input" value={period} readOnly
              style={{ background: "var(--bg-sunk)", color: "var(--fg-3)" }} />
          </div>

          {/* 파일 업로드 */}
          <div className="field">
            <label className="field-label">제출 파일</label>
            {file ? (
              <div className="nsub-file-name">
                <Icon name="file" size={14} /> {file.name}
                <button type="button" onClick={() => setFile(null)} title="제거">
                  <Icon name="x" size={13} />
                </button>
              </div>
            ) : (
              <label className="nsub-file-drop">
                <Icon name="upload" size={20} /><br/>
                <span style={{ fontWeight: 600 }}>클릭하여 파일 선택</span>
                <div style={{ fontSize: 11, marginTop: 4 }}>또는 끌어다 놓기 (PDF, XLSX, 사진 등)</div>
                <input type="file" onChange={handleFilePick} style={{ display: "none" }} />
              </label>
            )}
          </div>

          {/* 비고 */}
          <div className="field">
            <label className="field-label">비고 (선택)</label>
            <textarea className="field-textarea" value={note} onChange={e => setNote(e.target.value)}
              placeholder="제출 관련 메모를 입력해주세요" style={{ minHeight: 70 }} />
          </div>
        </div>
        <div className="modal-ft" style={{ gap: 8 }}>
          {isEdit && onDelete && (
            <button className="btn btn-danger btn-sm" onClick={() => onDelete(preset.cellKey)}>
              <Icon name="trash" size={12} /> 제출 삭제
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button className="btn btn-secondary" onClick={onClose}>취소</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={uploading}>
            {uploading ? <><span className="login-spinner" /> 파일 업로드 중...</> : <><Icon name="check" size={14} /> {isEdit ? "수정 저장" : "제출하기"}</>}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── 하위메뉴 인라인 에디터 — 이름/순서/표시/추가/삭제 (리스트 기반) ───
const CategorySubmenuInline = ({ cat, list, cats, onChange, onSave, saving, msg }) => {
  const TOOLS = window.WV_SUBMENUS || [];
  const [addVal, setAddVal] = React.useState("board:");
  const btn = { width: 22, height: 22, border: "1px solid var(--line)", borderRadius: 4, background: "var(--bg)", cursor: "pointer", fontSize: 11, color: "var(--fg-2)", padding: 0 };
  const upd = (i, patch) => onChange(list.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  const del = (i) => onChange(list.filter((_, idx) => idx !== i));
  // 드래그 핸들 정렬 (카테고리 목록과 동일 방식)
  const [dragI, setDragI] = React.useState(null);
  const [overI, setOverI] = React.useState(null);
  const drop = (i) => {
    if (dragI === null || dragI === i) { setDragI(null); setOverI(null); return; }
    const arr = [...list]; const [moved] = arr.splice(dragI, 1); arr.splice(i, 0, moved);
    onChange(arr); setDragI(null); setOverI(null);
  };
  const add = () => {
    const sep = addVal.indexOf(":");
    const kind = addVal.slice(0, sep), ref = addVal.slice(sep + 1);
    let item;
    if (kind === "tool") {
      const t = TOOLS.find((x) => x.key === ref); if (!t) return;
      item = { uid: window.WV_SUB.newUid(), kind: "tool", toolKey: t.key, label: t.defaultLabel, enabled: true };
    } else if (kind === "link") {
      item = { uid: window.WV_SUB.newUid(), kind: "link", label: "새 링크", url: "", enabled: true };
    } else if (kind === "boardsub") {
      item = { uid: window.WV_SUB.newUid(), kind: "board", label: "새 구분", sub: "", enabled: true };
    } else {
      const cName = ref ? (cats.find((x) => x.id === ref)?.name || "게시판") + " 게시판" : "게시판 보기";
      item = { uid: window.WV_SUB.newUid(), kind: "board", targetCat: ref || undefined, label: cName, enabled: true };
    }
    onChange([...list, item]);
  };
  const phOf = (it) => (it.kind === "tool" ? (TOOLS.find((x) => x.key === it.toolKey)?.defaultLabel || "") : it.kind === "link" ? "링크 이름" : "게시판 보기");
  return (
    <div style={{ padding: "10px 18px 14px 58px", background: "var(--bg-sunk)", borderBottom: "1px solid var(--line-2)" }}>
      <div style={{ fontSize: 11, color: "var(--fg-4)", marginBottom: 8 }}>하위메뉴 (사이드바 날개) · 이름, 순서, 표시, 추가</div>
      {list.length === 0 && (
        <div style={{ fontSize: 12, color: "var(--fg-3)", padding: "2px 0 8px" }}>
          하위메뉴가 없습니다. 아래에서 추가하세요. (없으면 카테고리 클릭 시 게시판으로 바로 진입)
        </div>
      )}
      {list.map((it, i) => {
        const enabled = it.enabled !== false;
        const isOver = overI === i && dragI !== null && dragI !== i;
        return (
          <div key={it.uid}
            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (overI !== i) setOverI(i); }}
            onDragLeave={() => setOverI(null)}
            onDrop={(e) => { e.preventDefault(); drop(i); }}
            style={{
              display: "flex", alignItems: "center", gap: 8, padding: "5px 0",
              opacity: dragI === i ? 0.4 : (enabled ? 1 : 0.5),
              borderTop: isOver && i < dragI ? "2px solid var(--primary)" : "2px solid transparent",
              borderBottom: isOver && i > dragI ? "2px solid var(--primary)" : "2px solid transparent",
              transition: "opacity .15s",
            }}>
            <span title="드래그하여 순서 변경"
              draggable
              onDragStart={(e) => { setDragI(i); e.dataTransfer.effectAllowed = "move"; }}
              onDragEnd={() => { setDragI(null); setOverI(null); }}
              style={{ cursor: "grab", color: "var(--fg-3)", fontFamily: "monospace", fontSize: 14, fontWeight: 700, userSelect: "none", padding: "0 2px", flexShrink: 0 }}>⋮⋮</span>
            <span style={{ fontSize: 10, color: "var(--fg-4)", width: 34, textAlign: "center", flexShrink: 0 }}>{it.kind === "tool" ? "기능" : it.kind === "link" ? "링크" : (it.sub !== undefined ? "구분" : "게시판")}</span>
            <input value={it.label || ""} onChange={(e) => upd(i, { label: e.target.value })} placeholder={phOf(it)}
              style={{ flex: 1, fontFamily: "inherit", fontSize: 13, padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--bg)", color: "var(--fg)", outline: "none" }} />
            {it.kind === "board" && it.sub !== undefined && (
              <input value={it.sub || ""} onChange={(e) => upd(i, { sub: e.target.value })} placeholder="자료 구분 이름 (자료 올릴 때 구분에 적는 이름)"
                title="이 이름으로 올린 자료만 보여줍니다"
                style={{ flex: 1.4, fontFamily: "inherit", fontSize: 12, padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--bg)", color: "var(--fg)", outline: "none" }} />
            )}
            {it.kind === "link" && (
              <input value={it.url || ""} onChange={(e) => upd(i, { url: e.target.value })} placeholder="https://..."
                style={{ flex: 1.4, fontFamily: "inherit", fontSize: 12, padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, background: "var(--bg)", color: "var(--fg)", outline: "none" }} />
            )}
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--fg-2)", cursor: "pointer", whiteSpace: "nowrap" }}>
              <input type="checkbox" checked={enabled} onChange={(e) => upd(i, { enabled: e.target.checked })} /> 표시
            </label>
            <button style={{ ...btn, width: 26, height: 26, color: "#dc2626", borderColor: "#fca5a5" }} onClick={() => del(i)} title="삭제">✕</button>
          </div>
        );
      })}
      {/* 추가 + 저장 */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <div style={{ width: 220 }}><KSelect style={{ fontSize: 12, padding: "7px 30px 7px 8px" }} value={addVal} onChange={setAddVal} options={[
          { sep: true, label: "게시판 링크" },
          { value: "board:", label: "이 카테고리 게시판" },
          { value: "boardsub:", label: "이 카테고리 · 구분별 보기" },
          ...cats.filter((x) => x.id !== cat.id).map((x) => ({ value: "board:" + x.id, label: `${x.name} 게시판` })),
          { sep: true, label: "기능 페이지" },
          ...TOOLS.map((t) => ({ value: "tool:" + t.key, label: t.defaultLabel })),
          { sep: true, label: "외부 링크" },
          { value: "link:", label: "외부 링크 (URL)" },
        ]} /></div>
        <button className="btn btn-secondary btn-sm" onClick={add}><Icon name="plus" size={12} /> 항목 추가</button>
        <div style={{ flex: 1 }} />
        {msg && <span style={{ fontSize: 11, color: msg.startsWith("저장 완료") ? "#166534" : "#dc2626" }}>{msg}</span>}
        <button className="btn btn-primary btn-sm" onClick={onSave} disabled={saving}>
          {saving ? <span className="login-spinner" /> : <><Icon name="check" size={12} /> 저장</>}
        </button>
      </div>
    </div>
  );
};

// ─── 카테고리 관리 (관리자)
// 상단 메뉴로 올라간 카테고리 — 하단 '카테고리' 목록에선 숨기고, 위 '상단 메뉴 순서'에서 관리
const ManageCategoriesView = ({ onNav, onCategoryUpdate, onMenuOrderChange, onMenuHiddenChange, onMenuLabelsChange, promotedCats, onPromotedChange, menuMoves, onMenuMovesChange }) => {
  const D = window.WV_DATA;
  // 상단 메뉴로 올린 카테고리 id 목록(관리자 지정). 설정 없으면 기본값.
  const PROMOTED_TOP = Array.isArray(promotedCats) ? promotedCats : (window.WV_PROMOTED_DEFAULT || []);
  const [promoSaving, setPromoSaving] = React.useState(false);
  const togglePromote = async (catId) => {
    const next = PROMOTED_TOP.includes(catId) ? PROMOTED_TOP.filter(x => x !== catId) : [...PROMOTED_TOP, catId];
    setPromoSaving(true);
    try {
      await window.WV_API.savePromotedCats(next);
      try { localStorage.setItem("wv_promoted_cats", JSON.stringify(next)); } catch (e) {}
      if (onPromotedChange) onPromotedChange(next);
    } catch (e) { alert("상단 메뉴 설정 저장 실패: " + (e.message || e)); }
    setPromoSaving(false);
  };
  // ── 하위 항목을 다른 상단 메뉴로 '옮기기'(드래그) — menu_moves ──
  //   { 항목id: 옮긴 상단메뉴id }. 카테고리(cat:*)는 '상단 올리기(⬆)'로 처리하므로 제외.
  const MOVES = (menuMoves && typeof menuMoves === "object") ? menuMoves : {};
  const FXP = window.WV_FIXED_PARENT || {};
  const FXL = window.WV_FIXED_LABEL || {};
  const MOVE_TARGETS = [...(window.WV_MOVE_TARGETS || ["grp-site", "grp-sd", "grp-data", "grp-law", "grp-admin"]), ...PROMOTED_TOP.map((id) => "pcat:" + id)];   // 상단 카테고리(위험성평가 등)에도 넣을 수 있음
  const parentOfChild = (id) => MOVES[id] || FXP[id];
  const [childDrag, setChildDrag] = React.useState(null);     // { id } 드래그 중인 하위 항목
  const [childOverTop, setChildOverTop] = React.useState(null);
  // 같은 메뉴 안에서 기능 항목 순서 바꾸기 (menu_moves.__order에 저장)
  const [childOverRow, setChildOverRow] = React.useState(null);
  const reorderChild = async (dragId, targetId, topId, siblingIds) => {
    if (dragId === targetId) return;
    const ids = siblingIds.filter(id => id !== dragId);
    const at = siblingIds.indexOf(targetId);
    if (at < 0) return;
    ids.splice(at, 0, dragId);
    const next = { ...MOVES, __order: { ...((MOVES.__order && typeof MOVES.__order === "object") ? MOVES.__order : {}), [topId]: ids } };
    setMSaving(true);
    try {
      await window.WV_API.saveMenuMoves(next);
      try { localStorage.setItem("wv_menu_moves", JSON.stringify(next)); } catch (e) {}
      if (onMenuMovesChange) onMenuMovesChange(next);
    } catch (e) { alert("순서가 저장되지 않아 원래대로 두었습니다.\n사유: " + (e.message || e)); }
    setMSaving(false);
  };
  const moveChild = async (childId, toTop) => {
    if (!FXP[childId]) return;                                 // 옮길 수 없는 항목(카테고리 등)
    if (toTop !== "top" && !MOVE_TARGETS.includes(toTop)) { alert("이 메뉴에는 하위 항목을 넣을 수 없어요.\n(홈 · 사업장관리 · 중대재해처벌법 대응 · 위험성평가 등 상단 카테고리 · 안전보건자료실 · 법령 · 관리 메뉴로 옮길 수 있습니다.)"); return; }
    if (parentOfChild(childId) === toTop) return;             // 이미 그 메뉴에 있음
    const next = { ...MOVES };
    if (toTop === FXP[childId]) delete next[childId]; else next[childId] = toTop;
    setMSaving(true);
    try {
      await window.WV_API.saveMenuMoves(next);               // 서버 저장이 성공한 뒤에만 화면·브라우저에 반영
      try { localStorage.setItem("wv_menu_moves", JSON.stringify(next)); } catch (e) {}
      if (onMenuMovesChange) onMenuMovesChange(next);        // 메뉴바 즉시 반영
    } catch (e) { alert("이동이 저장되지 않아 원래대로 두었습니다.\n사유: " + (e.message || e)); }
    setMSaving(false);
  };
  // ── 카테고리 순서 드래그(트리 안에서) ──
  const [catDrag, setCatDrag] = React.useState(null);   // { id } 끌고 있는 카테고리
  const [catOver, setCatOver] = React.useState(null);
  const reorderCatByIds = async (dragId, dropId) => {
    if (!dragId || dragId === dropId) return;
    const arr = [...cats];
    const from = arr.findIndex(c => c.id === dragId);
    const to = arr.findIndex(c => c.id === dropId);
    if (from < 0 || to < 0) return;
    const prevCats = cats;
    const [m] = arr.splice(from, 1); arr.splice(to, 0, m);
    setCats(arr);
    window.WV_DATA.categories.splice(0, window.WV_DATA.categories.length, ...arr);
    if (onCategoryUpdate) onCategoryUpdate([...arr]);
    setReorderSaving(true);
    try { await window.WV_API.reorderCategories(arr.map(c => c.id)); }
    catch (e) {
      setCats(prevCats);
      window.WV_DATA.categories.splice(0, window.WV_DATA.categories.length, ...prevCats);
      if (onCategoryUpdate) onCategoryUpdate([...prevCats]);
      alert("순서가 저장되지 않아 원래대로 되돌렸습니다.\n사유: " + (e.message || e));
    }
    setReorderSaving(false);
  };
  const [cats, setCats] = React.useState(D.categories);
  const [loading, setLoading] = React.useState(true);
  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState({ name: "", desc: "", type: "board", icon: "doc", approval: false, url: "" });
  const reset = () => { setForm({ name: "", desc: "", type: "board", icon: "doc", approval: false, url: "" }); setEditing(null); };

  // ── 하위메뉴(사이드바 날개) 인라인 관리 — { 카테고리id: [항목...] } ──
  const [subCfg, setSubCfg] = React.useState({});
  const [subSaving, setSubSaving] = React.useState(false);
  const [subMsg, setSubMsg] = React.useState("");
  const [expandedCat, setExpandedCat] = React.useState(null);
  React.useEffect(() => {
    fetch("/api/settings/submenus").then((r) => r.json())
      .then((d) => { if (d && d.value) setSubCfg(d.value); }).catch(() => {});
  }, []);
  // 저장된 설정 + 코드에 새로 추가된 카탈로그 도구(예: 유해인자 목록표) 자동 병합 →
  // 관리자 카테고리 편집 화면에도 신규 고정 기능이 항상 보이게 함 (사이드바 listFor와 동일 규칙)
  const subListFor = (c) => window.WV_SUB.listFor(c, subCfg);
  const subDirty = React.useRef(false);
  const setSubList = (catId, newList) => {
    setSubMsg(""); subDirty.current = true;
    setSubCfg((p) => {
      // 지운 고정 기능은 '지움 표시'에 적어 둔다 → 다음에 화면을 열 때 자동으로 다시 붙지 않음.
      //   카테고리 이름까지 넘겨야 이름으로 매칭되는 기능(안전보건표지 등)도 제대로 비교된다
      const catObjForCmp = (cats || []).find(x => x.id === catId) || { id: catId, name: "" };
      const before = window.WV_SUB.listFor(catObjForCmp, p);
      const keyOf = (arr) => new Set((arr || []).filter(x => x.kind === "tool").map(x => x.toolKey));
      const was = keyOf(before), now = keyOf(newList);
      const rm = new Set(Array.isArray(p.__removedTools && p.__removedTools[catId]) ? p.__removedTools[catId] : []);
      was.forEach(k => { if (!now.has(k)) rm.add(k); });   // 지운 것 기록
      now.forEach(k => rm.delete(k));                       // 다시 넣은 것은 기록에서 뺌
      return { ...p, [catId]: newList, __removedTools: { ...(p.__removedTools || {}), [catId]: [...rm] } };
    });
  };
  const saveSubs = async () => {
    setSubSaving(true); setSubMsg("");
    try {
      const res = await fetch("/api/settings/submenus", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: subCfg }) });
      if (!res.ok) { let d = {}; try { d = await res.json(); } catch (_) {} throw new Error(d.error || ("HTTP " + res.status)); }
      subDirty.current = false;
      try { localStorage.setItem("wv_submenu_cfg", JSON.stringify(subCfg)); } catch (_) {}
      try { window.dispatchEvent(new CustomEvent("wv-submenus", { detail: subCfg })); } catch (_) {}   // 메뉴바에 바로 반영
      setSubMsg("저장 완료 · 메뉴바에 반영됨");
    } catch (e) { setSubMsg("저장 실패: " + e.message + " (이 화면을 새로고침하면 저장 안 된 변경은 사라집니다)"); }
    setSubSaving(false);
  };
  // 하위메뉴를 고치고 잠시 두면 자동 저장(저장 버튼을 안 눌러도 사라지지 않게)
  React.useEffect(() => {
    if (!subDirty.current) return;
    const t = setTimeout(() => { saveSubs(); }, 900);
    return () => clearTimeout(t);
  }, [subCfg]);

  // ── 드래그앤드롭 정렬 ──
  const [dragIndex, setDragIndex] = React.useState(null);
  const [dragOverIndex, setDragOverIndex] = React.useState(null);
  const [reorderSaving, setReorderSaving] = React.useState(false);

  // ── 고정 '메뉴' 순서 편집 ──
  const [menuRows, setMenuRows] = React.useState([]);
  const [mDragI, setMDragI] = React.useState(null);
  const [mOverI, setMOverI] = React.useState(null);
  const [mSaving, setMSaving] = React.useState(false);
  // 상단 메뉴 정의: 기본(WV_TOPNAV) + 승격 카테고리(이행·법령 뒤에 삽입)
  const menuDefs = React.useMemo(() => {
    const base = window.WV_TOPNAV || [];
    const promoDefs = PROMOTED_TOP.map(id => { const c = cats.find(x => x.id === id); return c ? { id: "pcat:" + c.id, label: c.name, icon: "doc", promoted: true } : null; }).filter(Boolean);
    // 상단 메뉴로 올린 기능 항목(예: 사업장 관리)
    const topDefs = Object.keys(FXP).filter(id => parentOfChild(id) === "top")
      .map(id => ({ id: "fx:" + id, itemId: id, label: FXL[id] || id, icon: "doc", fxTop: true }));
    const out = [];
    base.forEach(m => { if (m.id === "grp-admin") out.push(...topDefs); out.push(m); if (m.id === "grp-sd") out.push(...promoDefs); });
    return out;
  }, [cats, promotedCats, menuMoves]);
  React.useEffect(() => {
    const defs = menuDefs;
    const validIds = new Set(defs.map(d => d.id));
    window.WV_API.getMenuOrder().then(order => {
      const byId = new Map(defs.map(d => [d.id, d]));
      // 저장 순서 + 새로 생긴 메뉴는 기본 위치에 끼워 넣음(메뉴바와 같은 규칙)
      const ids = window.WV_mergeMenuOrder(Array.isArray(order) ? order : [], defs.map(d => d.id));
      setMenuRows(ids.map(id => byId.get(id)));
    });
  }, [menuDefs]);
  const menuDrop = async (i) => {
    if (mDragI === null || mDragI === i) { setMDragI(null); setMOverI(null); return; }
    const prevRows = menuRows;
    const next = [...menuRows]; const [m] = next.splice(mDragI, 1); next.splice(i, 0, m);
    setMenuRows(next); setMDragI(null); setMOverI(null);
    setMSaving(true);
    try {
      const ids = next.map(x => x.id);
      await window.WV_API.saveMenuOrder(ids);
      try { localStorage.setItem("wv_menu_order", JSON.stringify(ids)); } catch (e) {}
      if (onMenuOrderChange) onMenuOrderChange(ids);   // 사이드바 즉시 반영
    } catch (e) { setMenuRows(prevRows); alert("메뉴 순서가 저장되지 않아 원래대로 되돌렸습니다.\n사유: " + (e.message || e)); }
    setMSaving(false);
  };

  // ── 상단 메뉴 숨김(표시/숨김) ──
  const [menuHidden, setMenuHidden] = React.useState([]);
  React.useEffect(() => { window.WV_API.getMenuHidden().then(h => { if (Array.isArray(h)) setMenuHidden(h); }); }, []);
  const toggleMenuHidden = async (id) => {
    const prevHidden = menuHidden;
    const next = menuHidden.includes(id) ? menuHidden.filter(x => x !== id) : [...menuHidden, id];
    setMenuHidden(next); setMSaving(true);
    try {
      await window.WV_API.saveMenuHidden(next);
      try { localStorage.setItem("wv_menu_hidden", JSON.stringify(next)); } catch (e) {}
      if (onMenuHiddenChange) onMenuHiddenChange(next);   // 사이드바 즉시 반영
    } catch (e) { setMenuHidden(prevHidden); alert("숨김 설정이 저장되지 않아 원래대로 되돌렸습니다.\n사유: " + (e.message || e)); }
    setMSaving(false);
  };

  // ── 상단 메뉴·하위 항목 '이름 바꾸기'(menu_labels) + 하위 펼침 ──
  const [menuLabels, setMenuLabels] = React.useState({});
  const [expandedMenu, setExpandedMenu] = React.useState(null);   // 하위 펼친 상단 메뉴 id
  const [renamingId, setRenamingId] = React.useState(null);       // 이름 바꾸는 중인 id
  React.useEffect(() => { window.WV_API.getMenuLabels && window.WV_API.getMenuLabels().then(l => { if (l && typeof l === "object") setMenuLabels(l); }); }, []);
  const saveLabel = async (id, label) => {
    const prevLabels = menuLabels;
    const next = { ...menuLabels };
    if (label && label.trim()) next[id] = label.trim(); else delete next[id];
    setMenuLabels(next); setRenamingId(null); setMSaving(true);
    try {
      await window.WV_API.saveMenuLabels(next);
      try { localStorage.setItem("wv_menu_labels", JSON.stringify(next)); } catch (e) {}
      if (onMenuLabelsChange) onMenuLabelsChange(next);   // 메뉴바 즉시 반영
    } catch (e) { setMenuLabels(prevLabels); alert("이름이 저장되지 않아 원래대로 되돌렸습니다.\n사유: " + (e.message || e)); }
    setMSaving(false);
  };
  const menuName = (id, fallback) => (menuLabels[id] && String(menuLabels[id]).trim()) || fallback;
  // 상단 메뉴의 하위 항목 목록(grp-data는 라이브 카테고리로 동적 생성)
  // 저장된 순서(menu_moves.__order)를 기능 항목에 적용 — 카테고리 항목은 제자리
  const orderFixed = (topId, list) => {
    const o = (MOVES.__order && Array.isArray(MOVES.__order[topId])) ? MOVES.__order[topId] : [];
    if (!o.length) return list;
    const isCat = (k) => k.cat || String(k.id).startsWith("cat:");
    const slots = list.filter(k => !isCat(k));
    const rank = (k) => { const i = o.indexOf(k.id); return i < 0 ? 1e6 + slots.indexOf(k) : i; };
    const sorted = [...slots].sort((a, b) => rank(a) - rank(b));
    let j = 0;
    return list.map(k => (isCat(k) ? k : sorted[j++]));
  };
  const childrenOf = (topId) => {
    // 옮겨온(moved-in) 고정 항목: 원래는 다른 메뉴였는데 이 메뉴로 옮겨진 것
    const movedIn = Object.keys(FXP)
      .filter(id => FXP[id] !== topId && parentOfChild(id) === topId)
      .map(id => ({ id, label: FXL[id] || id, moved: true }));
    if (topId === "grp-data") {
      // 종사자 의견 청취는 중대재해처벌법 대응 서류(3.3.7)로 들어가 상단 메뉴 자료실에는 나오지 않으므로 여기서도 제외(메뉴와 같게)
      const catKids = cats.filter(c => c.id !== "accident-cases" && c.id !== "worker-feedback" && !/^전사\s*공지$/.test(String(c.name || "").trim()) && !PROMOTED_TOP.includes(c.id))
        .map(c => ({ id: "cat:" + c.id, label: c.name, cat: true }));
      return [...catKids, ...orderFixed(topId, movedIn)];
    }
    // 승격 카테고리(pcat:*)의 하위메뉴는 아래 '카테고리' 목록에서 편집 → 여기선 하위 없음
    if (topId.startsWith("pcat:")) return orderFixed(topId, movedIn);   // 카테고리 자체의 하위메뉴는 아래 목록에서 편집 · 여기엔 옮겨온 기능 항목만
    const base = ((window.WV_TOPNAV_CHILDREN && window.WV_TOPNAV_CHILDREN[topId]) || [])
      // 카테고리(cat:*)는 그대로, 고정 항목은 '현재 이 메뉴 소속'인 것만 (다른 데로 옮겨갔으면 제외)
      .filter(ch => (ch.cat || String(ch.id).startsWith("cat:")) ? true : parentOfChild(ch.id) === topId);
    return orderFixed(topId, [...base, ...movedIn]);
  };

  const handleDragStart = (i) => (e) => {
    setDragIndex(i);
    e.dataTransfer.effectAllowed = "move";
  };
  const handleDragOver = (i) => (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== i) setDragOverIndex(i);
  };
  const handleDragEnd = () => { setDragIndex(null); setDragOverIndex(null); };
  const handleDrop = (i) => async (e) => {
    e.preventDefault();
    if (dragIndex === null || dragIndex === i) { handleDragEnd(); return; }
    const next = [...cats];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(i, 0, moved);
    setCats(next);
    // data.js와 사이드바에도 반영
    D.categories.splice(0, D.categories.length, ...next);
    if (onCategoryUpdate) onCategoryUpdate([...next]);
    handleDragEnd();
    // 백엔드에 순서 저장
    setReorderSaving(true);
    try {
      await window.WV_API.reorderCategories(next.map(c => c.id));
    } catch (err) {
      alert("순서 저장 실패: " + (err.message || err));
    }
    setReorderSaving(false);
  };

  React.useEffect(() => {
    window.WV_API.getCategories().then(data => {
      if (data && data.length > 0) {
        setCats(data);
        // data.js도 업데이트해서 사이드바에 반영
        D.categories.splice(0, D.categories.length, ...data);
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const add = async () => {
    if (!form.name) return;
    setSaving(true);
    try {
      // 영문 슬러그 + 타임스탬프로 항상 고유 ID 보장 (한글 이름이면 cat-타임스탬프)
      const slugBase = form.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
      const autoId = slugBase ? `${slugBase}-${Date.now().toString().slice(-6)}` : "cat-" + Date.now();
      const newCat = {
        id: autoId,
        name: form.name,
        desc: form.desc,
        type: form.type,
        icon: form.icon || "doc",
        approval: form.approval || false,
        url: form.type === "link" ? (form.url || "") : "",
      };
      const result = await window.WV_API.addCategory(newCat);
      const savedCat = result?.category ? { ...newCat, ...result.category } : newCat;
      const newCats = [...cats, savedCat];
      setCats(newCats);
      D.categories.push(savedCat);
      if (onCategoryUpdate) onCategoryUpdate([...D.categories]);
      reset(); setAdding(false);
    } catch(e) { alert("저장 실패. 다시 시도해주세요."); }
    setSaving(false);
  };

  const remove = async (cat) => {
    if (!confirm(`"${cat.name}" 카테고리를 삭제할까요?`)) return false;
    try {
      await window.WV_API.deleteCategory(cat.id);
      setCats(prev => prev.filter(c => c.id !== cat.id));
      const idx = D.categories.findIndex(c => c.id === cat.id);
      if (idx > -1) D.categories.splice(idx, 1);
      if (onCategoryUpdate) onCategoryUpdate([...D.categories]);
      return true;
    } catch (e) {
      alert("삭제 실패: " + (e.message || "다시 시도해주세요."));
      return false;
    }
  };

  const updateCat = async () => {
    if (!form.name || !editing) return;
    setSaving(true);
    try {
      const updated = { ...editing, name: form.name, desc: form.desc, type: form.type, icon: form.icon, approval: form.approval || false, url: form.type === "link" ? (form.url || "") : "" };
      await window.WV_API.updateCategory(editing.id, updated);
      setCats(prev => prev.map(c => c.id === editing.id ? updated : c));
      const idx = D.categories.findIndex(c => c.id === editing.id);
      if (idx > -1) D.categories[idx] = updated;
      // ⚠️ 이게 빠져서 유형(자료실↔게시판) 변경이 화면에 반영 안 되던 버그 → 추가·삭제처럼 갱신 전파
      if (onCategoryUpdate) onCategoryUpdate([...D.categories]);
      reset(); setAdding(false);
    } catch(e) { alert("수정 실패. 다시 시도해주세요."); }
    setSaving(false);
  };

  const startEdit = (cat) => {
    setForm({ name: cat.name, desc: cat.desc || "", type: cat.type || "board", icon: cat.icon || "doc", approval: cat.approval || false, url: cat.url || "" });
    setEditing(cat);
    setAdding(true);
  };

  return (
    <div className="content">
      <div className="content-hd">
        <div>
          <h1 className="content-title">카테고리 관리</h1>
          <div className="content-sub">상단 메뉴와 그 안의 카테고리·기능을 한 곳에서 관리합니다. 메뉴를 펼쳐(하위) 카테고리를 추가·수정·삭제·배치하세요.</div>
        </div>
        <button className="btn btn-primary" onClick={() => setAdding(true)}><Icon name="plus" size={14} /> 카테고리 추가</button>
      </div>

      {/* 메뉴 구성 — 상단 메뉴 + 그 안의 카테고리·기능을 한 곳에서 관리 */}
      {menuRows.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--fg-2)", margin: "0 0 8px" }}>메뉴 구성 <span style={{ fontWeight: 500, color: "var(--fg-3)", fontSize: 12 }}>(상단 메뉴 · 그 안의 카테고리 · 기능을 한 곳에서 관리)</span></div>
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "8px 16px", fontSize: 12, color: "var(--fg-3)", borderBottom: "1px solid var(--line)", background: "var(--bg-sunk)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>💡 상단 메뉴를 끌어 순서 변경 · <b>하위 N</b>을 눌러 펼치면 그 안의 카테고리·기능을 관리합니다. 펼친 뒤 카테고리는 <b>수정·삭제·하위메뉴·⬆상단</b>, 기능 항목은 <span style={{ fontFamily: "monospace" }}>⋮⋮</span>로 끌어 다른 상단 메뉴로 이동할 수 있어요. 모든 사용자에게 바로 반영됩니다.</span>
              {(mSaving || reorderSaving || promoSaving) && <span style={{ color: "var(--primary)" }}>저장 중…</span>}
            </div>
            {menuRows.map((m, i) => {
              const isPcat = m.id.startsWith("pcat:");
              const isFx = !!m.fxTop;
              const rowName = isFx ? menuName(m.id, menuName(m.itemId, m.label)) : menuName(m.id, m.label);
              const pcatObj = isPcat ? cats.find(c => c.id === m.id.slice(5)) : null;
              const hidden = menuHidden.includes(m.id);
              const kids = childrenOf(m.id);
              const expanded = expandedMenu === m.id;
              const renaming = renamingId === m.id && !isPcat;
              const canExpand = kids.length > 0 || (isPcat && pcatObj);
              return (
              <React.Fragment key={m.id}>
              {(() => {
                const childTarget = childDrag && MOVE_TARGETS.includes(m.id) && parentOfChild(childDrag.id) !== m.id;
                return (
              <div draggable={!renaming && !childDrag && !catDrag}
                onDragStart={(e) => { setMDragI(i); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", String(i)); } catch (_) {} }}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (childDrag) { if (childOverTop !== m.id) setChildOverTop(m.id); } else if (!catDrag && mOverI !== i) setMOverI(i); }}
                onDragLeave={() => setMOverI(null)}
                onDrop={(e) => { e.preventDefault(); if (childDrag) { moveChild(childDrag.id, m.id); setChildDrag(null); setChildOverTop(null); } else if (!catDrag) { menuDrop(i); } }}
                onDragEnd={() => { setMDragI(null); setMOverI(null); }}
                style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 16px",
                  borderBottom: "1px solid var(--line)", cursor: renaming ? "default" : "grab",
                  opacity: mDragI === i ? 0.4 : 1,
                  outline: (childDrag && childOverTop === m.id && childTarget) ? "2px solid #16a34a" : "none", outlineOffset: -2,
                  background: (childDrag && childOverTop === m.id && childTarget) ? "#dcfce7"
                    : (mOverI === i && mDragI !== null && mDragI !== i) ? "var(--primary-soft,#eef3ff)"
                    : (expanded ? "var(--bg-sunk)" : "transparent") }}>
                <span style={{ fontFamily: "monospace", color: "var(--fg-4)" }}>⋮⋮</span>
                <Icon name={m.icon} size={16} style={{ opacity: hidden ? 0.4 : 1 }} />
                {renaming ? (
                  <input autoFocus defaultValue={rowName} onMouseDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => { if (e.key === "Enter") saveLabel(m.id, e.target.value); if (e.key === "Escape") setRenamingId(null); }}
                    onBlur={(e) => saveLabel(m.id, e.target.value)}
                    style={{ fontSize: 14, fontWeight: 600, padding: "4px 8px", border: "2px solid var(--primary)", borderRadius: 6, width: 180 }} />
                ) : (
                  <span style={{ fontWeight: 600, fontSize: 14, opacity: hidden ? 0.4 : 1, textDecoration: hidden ? "line-through" : "none" }}>{isPcat ? (pcatObj ? pcatObj.name : m.label) : rowName}</span>
                )}
                {isFx && <span style={{ fontSize: 10.5, fontWeight: 700, color: "#0f766e", background: "#ccfbf1", border: "1px solid #5eead4", borderRadius: 999, padding: "1px 8px" }}>상단 메뉴(기능)</span>}
                {isPcat && <span style={{ fontSize: 10.5, fontWeight: 700, color: "#4f46e5", background: "#eef2ff", border: "1px solid #c7d2fe", borderRadius: 999, padding: "1px 8px" }}>상단 메뉴(카테고리)</span>}
                {hidden && <span style={{ fontSize: 11, fontWeight: 700, color: "var(--fg-4)", background: "var(--bg-sunk)", border: "1px solid var(--line)", borderRadius: 999, padding: "1px 8px" }}>숨김</span>}
                <div style={{ marginLeft: "auto", display: "flex", gap: 4, flexShrink: 0 }} onMouseDown={(e) => e.stopPropagation()}>
                  {canExpand && (
                    <button type="button" className="btn btn-ghost btn-sm" draggable={false}
                      onClick={(e) => { e.stopPropagation(); setExpandedMenu(expanded ? null : m.id); }}
                      style={{ color: expanded ? "var(--primary)" : undefined }}>
                      <Icon name={expanded ? "chevron-down" : "chevron-right"} size={12} /> {isPcat ? "하위메뉴" : "하위 " + kids.length}
                    </button>
                  )}
                  {isFx && (
                    <button type="button" className="btn btn-ghost btn-sm" title="상단 메뉴에서 내려 원래 메뉴로 되돌리기" draggable={false}
                      onClick={(e) => { e.stopPropagation(); moveChild(m.itemId, FXP[m.itemId]); }}
                      style={{ color: "#0f766e", fontWeight: 700 }}>⬇ 내리기</button>
                  )}
                  {isPcat ? (
                    <>
                      <button type="button" className="btn btn-ghost btn-sm" title="상단 메뉴에서 내려 '안전보건 자료' 안으로 되돌리기" draggable={false}
                        disabled={promoSaving} onClick={(e) => { e.stopPropagation(); if (pcatObj) togglePromote(pcatObj.id); }}
                        style={{ color: "#4f46e5", fontWeight: 700 }}>⬇ 내리기</button>
                      {pcatObj && <button type="button" className="btn btn-ghost btn-sm" title="카테고리 수정" draggable={false}
                        onClick={(e) => { e.stopPropagation(); startEdit(pcatObj); }}><Icon name="edit" size={12} /> 수정</button>}
                      {pcatObj && <button type="button" className="btn btn-ghost btn-sm" title="카테고리 삭제" draggable={false}
                        onClick={(e) => { e.stopPropagation(); remove(pcatObj); }} style={{ color: "#dc2626" }}><Icon name="trash" size={12} /> 삭제</button>}
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn btn-ghost btn-sm" title="이름 바꾸기" draggable={false}
                        onClick={(e) => { e.stopPropagation(); setRenamingId(renaming ? null : m.id); }}><Icon name="edit" size={12} /> 수정</button>
                      <button type="button" className="btn btn-ghost btn-sm" title={hidden ? "메뉴바에 다시 표시" : "메뉴바에서 숨기기"} draggable={false}
                        onClick={(e) => { e.stopPropagation(); toggleMenuHidden(m.id); }}
                        style={{ color: hidden ? "var(--primary)" : "#dc2626" }}>
                        {hidden ? <><Icon name="eye" size={12} /> 복구</> : <><Icon name="trash" size={12} /> 삭제</>}
                      </button>
                    </>
                  )}
                </div>
              </div>
                );
              })()}
              {/* 펼침 — 기본 그룹: 그 안의 카테고리·기능 항목 / 승격 카테고리: 그 카테고리의 하위메뉴 편집 */}
              {expanded && !isPcat && (
                <div style={{ padding: "6px 16px 12px 44px", background: "var(--bg-sunk)", borderBottom: "1px solid var(--line)" }}>
                  <div style={{ fontSize: 11.5, color: "var(--fg-3)", margin: "4px 0 8px" }}>
                    「{rowName}」 메뉴에 들어가는 항목입니다. <b>카테고리</b>는 수정·삭제·하위메뉴·⬆상단, <b>기능 항목</b>은 <span style={{ fontFamily: "monospace" }}>⋮⋮</span>로 끌어 다른 상단 메뉴로 이동할 수 있어요.
                  </div>
                  {kids.length === 0 && <div style={{ fontSize: 12, color: "var(--fg-3)", padding: "2px 0 6px" }}>항목이 없습니다.</div>}
                  {kids.map(k => {
                    // ── 카테고리 항목 ──
                    if (k.cat) {
                      const catId = k.id.replace(/^cat:/, "");
                      const catObj = cats.find(x => x.id === catId);
                      const cExpanded = expandedCat === catId;
                      const subCount = catObj ? subListFor(catObj).length : 0;
                      const cDragging = catDrag && catDrag.id === catId;
                      const over = catDrag && catOver === catId && catDrag.id !== catId;
                      return (
                        <React.Fragment key={k.id}>
                        <div draggable
                          onDragStart={(e) => { e.stopPropagation(); setCatDrag({ id: catId }); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "cat:" + catId); } catch (_) {} }}
                          onDragOver={(e) => { if (catDrag) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "move"; if (catOver !== catId) setCatOver(catId); } }}
                          onDrop={(e) => { if (catDrag) { e.preventDefault(); e.stopPropagation(); reorderCatByIds(catDrag.id, catId); setCatDrag(null); setCatOver(null); } }}
                          onDragEnd={() => { setCatDrag(null); setCatOver(null); }}
                          style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 8, marginBottom: 6, opacity: cDragging ? 0.4 : 1, cursor: "grab", outline: over ? "2px solid var(--primary)" : "none", outlineOffset: -2 }}>
                          <span title="끌어서 순서 변경" style={{ color: "var(--fg-4)", fontFamily: "monospace", fontWeight: 700, userSelect: "none" }}>⋮⋮</span>
                          <div className="cat-card-icon" style={{ width: 26, height: 26 }}><Icon name={CAT_ICON[catId] || (catObj && catObj.icon) || "doc"} size={13} /></div>
                          <span style={{ fontSize: 13, fontWeight: 600 }}>{catObj ? catObj.name : k.label}</span>
                          {catObj && <span style={{ fontSize: 11, color: "var(--fg-4)" }}>자료 {catObj.count ?? 0}</span>}
                          <div style={{ marginLeft: "auto", display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
                            <button className="btn btn-ghost btn-sm" title="하위메뉴 편집" onClick={(e) => { e.stopPropagation(); setExpandedCat(cExpanded ? null : catId); }}
                              style={{ color: cExpanded ? "var(--primary)" : undefined }}><Icon name={cExpanded ? "chevron-down" : "chevron-right"} size={11} /> 하위 {subCount}</button>
                            <button className="btn btn-ghost btn-sm" title="이 카테고리를 상단 메뉴로 올리기" disabled={promoSaving}
                              onClick={(e) => { e.stopPropagation(); togglePromote(catId); }} style={{ color: "var(--fg-2)", fontWeight: 700 }}>⬆ 상단</button>
                            {catObj && <button className="btn btn-ghost btn-sm" title="수정" onClick={(e) => { e.stopPropagation(); startEdit(catObj); }}><Icon name="edit" size={11} /></button>}
                            {catObj && <button className="btn btn-ghost btn-sm" title="삭제" onClick={(e) => { e.stopPropagation(); remove(catObj); }} style={{ color: "#dc2626" }}><Icon name="trash" size={11} /></button>}
                          </div>
                        </div>
                        {cExpanded && catObj && (
                          <CategorySubmenuInline cat={catObj} list={subListFor(catObj)} cats={cats}
                            onChange={(nl) => setSubList(catObj.id, nl)} onSave={saveSubs} saving={subSaving} msg={subMsg} />
                        )}
                        </React.Fragment>
                      );
                    }
                    // ── 기능(고정) 항목 ──
                    const kh = menuHidden.includes(k.id);
                    const kren = renamingId === k.id;
                    const movable = !!FXP[k.id];
                    const isMoved = movable && parentOfChild(k.id) !== FXP[k.id];
                    const dragging = childDrag && childDrag.id === k.id;
                    const siblingIds = kids.filter(x => !x.cat && !String(x.id).startsWith("cat:")).map(x => x.id);
                    const canReorderHere = !!(childDrag && movable && siblingIds.includes(childDrag.id) && childDrag.id !== k.id);
                    return (
                      <div key={k.id}
                        onDragOver={(e) => { if (canReorderHere) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "move"; if (childOverRow !== k.id) setChildOverRow(k.id); } }}
                        onDragLeave={() => { if (childOverRow === k.id) setChildOverRow(null); }}
                        onDrop={(e) => { if (canReorderHere) { e.preventDefault(); e.stopPropagation(); const d = childDrag.id; setChildDrag(null); setChildOverTop(null); setChildOverRow(null); reorderChild(d, k.id, m.id, siblingIds); } }}
                        draggable={movable && !kren}
                        onDragStart={movable ? (e) => { e.stopPropagation(); setChildDrag({ id: k.id }); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "child:" + k.id); } catch (_) {} } : undefined}
                        onDragEnd={() => { setChildDrag(null); setChildOverTop(null); setChildOverRow(null); }}
                        style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 8, marginBottom: 6, opacity: dragging ? 0.4 : 1, boxShadow: (canReorderHere && childOverRow === k.id) ? "0 0 0 2px var(--primary)" : "none", cursor: movable ? "grab" : "default" }}>
                        <span title={movable ? "끌어서 순서 변경 · 다른 상단 메뉴로 이동" : ""} style={{ color: "var(--fg-4)", fontFamily: "monospace", fontWeight: 700, userSelect: "none" }}>{movable ? "⋮⋮" : "·"}</span>
                        {kren ? (
                          <input autoFocus defaultValue={menuName(k.id, k.label)}
                            onKeyDown={(e) => { if (e.key === "Enter") saveLabel(k.id, e.target.value); if (e.key === "Escape") setRenamingId(null); }}
                            onBlur={(e) => saveLabel(k.id, e.target.value)}
                            style={{ fontSize: 13, fontWeight: 600, padding: "3px 7px", border: "2px solid var(--primary)", borderRadius: 6, width: 160 }} />
                        ) : (
                          <span style={{ fontSize: 13, fontWeight: 600, opacity: kh ? 0.4 : 1, textDecoration: kh ? "line-through" : "none" }}>{menuName(k.id, k.label)}</span>
                        )}
                        <span style={{ fontSize: 10, fontWeight: 700, color: "var(--fg-4)", background: "var(--bg-sunk)", border: "1px solid var(--line)", borderRadius: 8, padding: "1px 6px" }}>기능</span>
                        {isMoved && <span style={{ fontSize: 10, fontWeight: 700, color: "#15803d", background: "#dcfce7", border: "1px solid #86efac", borderRadius: 8, padding: "1px 6px" }}>옮겨옴</span>}
                        {kh && <span style={{ fontSize: 10.5, fontWeight: 700, color: "var(--fg-4)" }}>숨김</span>}
                        <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
                          {movable && (() => {
                            const at = siblingIds.indexOf(k.id);
                            const step = (d) => { const j = at + d; if (j < 0 || j >= siblingIds.length) return; reorderChild(k.id, siblingIds[j], m.id, siblingIds); };
                            const bs = { width: 26, height: 26, border: "1px solid var(--line)", borderRadius: 6, background: "var(--bg)", cursor: "pointer", fontSize: 11, color: "var(--fg-2)", padding: 0 };
                            return (<>
                              <button type="button" style={{ ...bs, opacity: at <= 0 ? 0.35 : 1 }} disabled={mSaving || at <= 0} title="위로" onClick={() => step(-1)}>▲</button>
                              <button type="button" style={{ ...bs, opacity: at >= siblingIds.length - 1 ? 0.35 : 1 }} disabled={mSaving || at >= siblingIds.length - 1} title="아래로" onClick={() => step(1)}>▼</button>
                              <select title="다른 상단 메뉴로 이동" disabled={mSaving} value="" onChange={(e) => { const v = e.target.value; e.target.value = ""; if (v) moveChild(k.id, v); }}
                                style={{ height: 26, fontSize: 11.5, border: "1px solid var(--line)", borderRadius: 6, background: "var(--bg)", color: "var(--fg-2)", maxWidth: 110 }}>
                                <option value="">다른 메뉴로 ▾</option>
                                {menuDefs.filter(d => MOVE_TARGETS.includes(d.id) && d.id !== parentOfChild(k.id)).map(d => <option key={d.id} value={d.id}>→ {(d.id.startsWith("pcat:") ? (cats.find(c => "pcat:" + c.id === d.id) || {}).name : menuName(d.id, d.label)) || d.label}</option>)}
                              </select>
                            </>);
                          })()}
                          {movable && <button type="button" className="btn btn-ghost btn-sm" title="이 항목을 상단 메뉴로 올리기" disabled={mSaving}
                            onClick={() => moveChild(k.id, "top")} style={{ color: "#0f766e", fontWeight: 700 }}>⬆ 상단</button>}
                          {isMoved && <button type="button" className="btn btn-ghost btn-sm" title="원래 메뉴로 되돌리기"
                            onClick={() => moveChild(k.id, FXP[k.id])} style={{ color: "#15803d", fontWeight: 700 }}>↩ 원위치</button>}
                          <button type="button" className="btn btn-ghost btn-sm" title="이름 바꾸기"
                            onClick={() => setRenamingId(kren ? null : k.id)}><Icon name="edit" size={11} /></button>
                          <button type="button" className="btn btn-ghost btn-sm" title={kh ? "다시 표시" : "숨기기"}
                            onClick={() => toggleMenuHidden(k.id)} style={{ color: kh ? "var(--primary)" : "#dc2626" }}>
                            {kh ? "복구" : "숨김"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {expanded && isPcat && pcatObj && (
                <div style={{ padding: "6px 16px 10px 44px", background: "var(--bg-sunk)", borderBottom: "1px solid var(--line)" }}>
                  <div style={{ fontSize: 11.5, color: "var(--fg-3)", margin: "4px 0 2px" }}>
                    「{pcatObj.name}」 상단 메뉴의 하위메뉴(드롭다운에 보이는 항목)입니다.
                  </div>
                  <CategorySubmenuInline cat={pcatObj} list={subListFor(pcatObj)} cats={cats}
                    onChange={(nl) => setSubList(pcatObj.id, nl)} onSave={saveSubs} saving={subSaving} msg={subMsg} />
                </div>
              )}
              </React.Fragment>
            );})}
          </div>
        </div>
      )}

      {adding && (
        <div className="modal-overlay" onClick={() => setAdding(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div className="modal-hd">
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>새 카테고리</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setAdding(false)}><Icon name="x" size={14} /></button>
            </div>
            <div className="modal-bd">
              <div className="field">
                <label className="field-label">이름 *</label>
                <input className="field-input" value={form.name} onChange={e => setForm(s => ({ ...s, name: e.target.value }))} placeholder="예: 화학물질관리" />
              </div>
              <div className="field">
                <label className="field-label">설명</label>
                <textarea className="field-textarea" style={{ minHeight: 80 }} value={form.desc} onChange={e => setForm(s => ({ ...s, desc: e.target.value }))} placeholder="이 카테고리에 어떤 자료가 등록되는지 안내합니다." />
              </div>
              {/* 유형 선택 — 화면 동작 방식 결정 */}
              <div className="field">
                <label className="field-label">유형 *</label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {[
                    { id: "board",      name: "게시판형",   desc: "글·첨부파일 게시 (공지·서류)" },
                    { id: "library",    name: "자료실형",   desc: "썸네일 카드 + 다운로드 (표지·포스터)" },
                    { id: "link",       name: "외부 링크",  desc: "클릭 시 외부 사이트로 바로 이동" },
                  ].map(t => (
                    <div key={t.id} className={"type-card" + (form.type === t.id ? " active" : "")}
                      onClick={() => setForm(s => ({ ...s, type: t.id }))}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{t.name}</div>
                      <div style={{ fontSize: 11, color: "var(--fg-3)", lineHeight: 1.3 }}>{t.desc}</div>
                    </div>
                  ))}
                </div>
              </div>
              {form.type === "link" && (
                <div className="field">
                  <label className="field-label">외부 링크 URL *</label>
                  <input className="field-input" type="url" value={form.url || ""}
                    onChange={e => setForm(s => ({ ...s, url: e.target.value }))}
                    placeholder="https://portal.kosha.or.kr/..." />
                  <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 6 }}>
                    💡 이 카테고리를 사이드바에서 클릭하면 새 탭으로 이 주소가 열립니다.
                  </div>
                </div>
              )}
              <div className="field">
                <label className="field-label">아이콘</label>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {["doc","book","graduation","alert","flask","body","sign","image","shield","flag","bookmark","star"].map(ic => (
                    <button key={ic} className={"icon-pick" + (form.icon === ic ? " active" : "")} onClick={() => setForm(s => ({ ...s, icon: ic }))}>
                      <Icon name={ic} size={16} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-ft">
              {editing && (
                <button className="btn btn-danger" disabled={saving}
                  onClick={async () => { if (await remove(editing)) { setAdding(false); reset(); } }}>
                  <Icon name="trash" size={14} /> 삭제
                </button>
              )}
              <button className="btn btn-secondary" onClick={() => { setAdding(false); reset(); }}>취소</button>
              <button className="btn btn-primary" onClick={editing ? updateCat : add} disabled={saving}>
                {saving ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> {editing ? "수정" : "추가"}</>}
              </button>
            </div>

            <style>{`
              .type-card {
                border: 1px solid var(--line);
                background: var(--bg-elev);
                border-radius: var(--r-md);
                padding: 10px 12px; cursor: pointer;
                display: flex; flex-direction: column; gap: 2px;
              }
              .type-card:hover { background: var(--bg-sunk); }
              .type-card.active { border-color: var(--primary); background: var(--primary-soft); }
              .icon-pick {
                width: 34px; height: 34px;
                border: 1px solid var(--line);
                background: var(--bg-elev);
                border-radius: var(--r-md);
                display: grid; place-items: center;
                color: var(--fg-3);
              }
              .icon-pick.active { background: var(--primary); color: var(--primary-fg); border-color: var(--primary); }
            `}</style>
          </div>
        </div>
      )}

      <style>{`
        .cat-mng-hd, .cat-mng-row {
          display: grid;
          grid-template-columns: 220px 1.5fr 80px 184px;
          gap: 16px; align-items: center;
          padding: 14px 18px;
          font-size: 13px;
        }
        @media (max-width: 900px) {
          .cat-mng-hd, .cat-mng-row { grid-template-columns: 150px 1fr 160px; }
          .cat-mng-row > div:nth-child(3), .cat-mng-hd > div:nth-child(3) { display: none; }
        }
        .cat-mng-hd {
          background: var(--bg-sunk); color: var(--fg-4);
          font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em;
          border-bottom: 1px solid var(--line);
        }
        [data-mood="technical"] .cat-mng-hd { font-family: var(--font-mono); }
        .cat-mng-row { border-bottom: 1px solid var(--line-2); }
        .cat-mng-row:last-child { border-bottom: 0; }
        .cat-mng-row:hover { background: var(--bg-sunk); }
      `}</style>
    </div>
  );
};

// ─── 사용자 권한 관리 (관리자) — 전체 계정 목록 + 필터 + 휴면/만료/연장
// ─── 엑셀로 계정 일괄 등록 (시스템 관리자) — 그룹웨어 ID를 아이디로, 초기 비밀번호는 입력한 값 ───
//   엑셀은 브라우저에서만 읽고(서버·저장소에 올라가지 않음), 확인 후 '등록'을 누르면 계정만 만든다.
const BULK_ROLES = [["ceo", "대표자"], ["hs_chief", "안전보건관리책임자"], ["safety", "안전관리자"], ["manager", "팀장"], ["exec", "임원(전사 열람)"], ["edu", "교육 담당(안전보건교육 전권)"], ["staff", "팀원"], ["biz_manager", "사업 담당자"], ["site_manager", "현장대리인"], ["viewer", "열람 전용"]];
const bulkRoleByPos = (pos) => { const t = String(pos || "").trim(); return /^(대표|부대표)$/.test(t) ? "ceo" : /^(이사|상무|전무|부사장|사장|감사|고문)$/.test(t) ? "exec" : "staff"; };
// 임원실 소속은 임원(전사 열람) 역할로 시작 — 사람마다 미리보기에서 바꿀 수 있음
const bulkRoleFor = (r, posRole) => r.roleOverride || (/교육운영/.test(r.dept || "") ? "edu" : /임원실/.test(r.dept || "") && !/^(대표|부대표)$/.test(String(r.position || "").trim()) ? "exec" : bulkStaffOrBiz(r, posRole[r.position] || "staff"));
// 기본값이 팀원일 때 운영본부(소속 본부가 정해진) 사람은 사업 담당자, 본부 없는 지원부서는 팀원
const bulkStaffOrBiz = (r, role) => (role === "staff" && r.hqId ? "biz_manager" : role);
const bulkPick = (r, ...keys) => { for (const k of keys) { const hit = Object.keys(r).find(x => String(x).replace(/\s/g, "") === k.replace(/\s/g, "")); if (hit && String(r[hit]).trim() !== "") return String(r[hit]).trim(); } return ""; };

// 엑셀 '구분'과 부서/팀 글자로 소속 본부 추정(본부 목록은 서버의 실제 본부 사용). 못 정하면 빈 값 → 미리보기에서 직접 선택
const bulkAutoHq = (r, hqs) => {
  const find = (...kws) => (hqs || []).find(h => kws.some(k => String(h.name || "").replace(/\s/g, "").includes(k)));
  const g = String(r.group || "").replace(/\s/g, ""), d = String(r.dept || "").replace(/\s/g, "");
  let h = null;
  if (/동부캐리어/.test(g)) h = find("동부캐리어");
  else if (/윌비모터스/.test(g)) h = find("윌비모터스");
  else if (/물류/.test(g)) h = find("물류사업본부") || find("KBCI");
  else if (/지사/.test(g)) h = /부산/.test(d) ? find("부산") : /대구/.test(d) ? find("대구") : /광주/.test(d) ? find("광주") : /대전/.test(d) ? find("대전") : null;
  else if (/본사/.test(g)) h = /공항/.test(d) ? find("공항") : /IT/i.test(d) ? find("IT사업", "IT") : /CRM/i.test(d) ? find("CRM") : /HR/i.test(d) ? find("HR사업", "HR") : /FM/i.test(d) ? find("FM사업", "FM") : null;
  return h ? String(h.id) : "";
};
const BulkUserImportModal = ({ existing, onClose, onDone }) => {
  const [rows, setRows] = React.useState(null);        // 미리보기 행
  const [posRole, setPosRole] = React.useState({});    // 직위 → 역할
  const [password, setPassword] = React.useState("");   // 초기 비밀번호는 화면에서 직접 입력(코드·저장소에 두지 않음)
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const [err, setErr] = React.useState("");
  const have = React.useMemo(() => new Set((existing || []).map(e => String(e || "").trim().toLowerCase())), [existing]);
  const [hqs, setHqs] = React.useState([]);
  React.useEffect(() => { Promise.resolve(window.WV_API.getHQs()).then(l => setHqs(Array.isArray(l) ? l : [])).catch(() => {}); }, []);

  const onFile = async (f) => {
    setErr(""); setResult(null);
    try {
      const buf = await f.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets["매칭결과"] || wb.Sheets[wb.SheetNames.find(n => /매칭|계정|명단/.test(n)) || wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { defval: "" });
      const out = [];
      raw.forEach((r) => {
        const name = bulkPick(r, "성명", "이름");
        const loginId = bulkPick(r, "그룹웨어ID", "아이디", "ID").toLowerCase();
        if (!name && !loginId) return;
        const status = bulkPick(r, "매칭 상태", "매칭상태");
        const bad = !/^[a-z0-9._-]{3,}$/.test(loginId);
        const unsure = /확인\s*필요|이름\s*상이|미확인|없음/.test(status);
        const dupe = loginId && have.has(loginId);
        out.push({
          name, loginId, dept: bulkPick(r, "부서/팀", "부서"), position: bulkPick(r, "직위(연락망)", "직위"),
          phone: bulkPick(r, "핸드폰", "휴대폰", "전화"), group: bulkPick(r, "구분"), status,
          include: !!loginId && !bad && !unsure && !dupe,
          hqId: bulkAutoHq({ group: bulkPick(r, "구분"), dept: bulkPick(r, "부서/팀", "부서") }, hqs),
          note: !loginId ? "그룹웨어 ID 없음" : bad ? "아이디 형식 확인" : dupe ? "이미 있는 아이디" : unsure ? "확인 필요" : "",
        });
      });
      const pr = {}; out.forEach(o => { if (o.position && !pr[o.position]) pr[o.position] = bulkRoleByPos(o.position); });
      setPosRole(pr); setRows(out);
      if (!out.length) setErr("읽을 수 있는 행이 없습니다. 「매칭결과」 시트(성명, 그룹웨어 ID, 부서/팀, 직위, 핸드폰)를 확인해 주세요.");
    } catch (e) { setErr("엑셀을 읽지 못했습니다: " + (e.message || e)); }
  };

  const picked = (rows || []).filter(r => r.include);
  const submit = async () => {
    if (!picked.length) return;
    if (!password || password.length < 6) { setErr("초기 비밀번호는 6자 이상으로 입력해 주세요."); return; }
    if (!window.confirm(picked.length + "명의 계정을 만듭니다.\n초기 비밀번호는 입력하신 값이고, 첫 로그인 때 바꾸도록 안내됩니다. 진행할까요?")) return;
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/users/bulk", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, users: picked.map(r => ({ name: r.name, loginId: r.loginId, dept: r.dept, position: r.position, hqId: r.hqId || null, role: bulkRoleFor(r, posRole) })) }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || ("등록 실패 (HTTP " + res.status + ")"));
      setResult(d);
      if (onDone) onDone();
    } catch (e) { setErr(e.message || String(e)); }
    setBusy(false);
  };

  const th = { padding: "6px 8px", fontSize: 11.5, background: "var(--bg-sunk)", border: "1px solid var(--line)", textAlign: "left", whiteSpace: "nowrap" };
  const td = { padding: "5px 8px", fontSize: 12.5, border: "1px solid var(--line)", whiteSpace: "nowrap" };
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 980, width: "96vw", maxHeight: "92vh", overflow: "auto" }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>엑셀로 계정 일괄 등록</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>닫기</button>
        </div>
        <div style={{ padding: "6px 4px 14px", fontSize: 13, color: "var(--fg-2)", lineHeight: 1.6 }}>
          그룹웨어 ID를 로그인 아이디로 만듭니다. 엑셀 파일은 이 화면에서만 읽고 서버에 올라가지 않습니다.
          <div style={{ marginTop: 8, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <input type="file" accept=".xlsx,.xls" onChange={e => { const f = e.target.files && e.target.files[0]; if (f) onFile(f); }} />
            <label style={{ fontSize: 12.5 }}>초기 비밀번호 <input type="text" placeholder="6자 이상 입력" value={password} onChange={e => setPassword(e.target.value)} style={{ marginLeft: 6, padding: "6px 9px", border: "1px solid var(--line)", borderRadius: 8, width: 130, background: "var(--bg-elev)", color: "var(--fg)" }} /></label>
          </div>
        </div>
        {err && <div style={{ color: "#b91c1c", fontSize: 13, padding: "0 4px 10px" }}>{err}</div>}
        {result && (
          <div style={{ background: "rgba(22,163,74,.1)", border: "1px solid rgba(22,163,74,.4)", borderRadius: 10, padding: "10px 14px", margin: "0 4px 12px", fontSize: 13 }}>
            <b>{result.created}명</b>의 계정을 만들었습니다.{result.skipped && result.skipped.length > 0 && <> 건너뛴 {result.skipped.length}건: {result.skipped.slice(0, 8).map(s => s.loginId + "(" + s.reason + ")").join(", ")}{result.skipped.length > 8 ? " 외" : ""}</>}
          </div>
        )}
        {rows && rows.length > 0 && (
          <>
            <div style={{ padding: "0 4px 8px", fontSize: 12.5, color: "var(--fg-2)" }}>
              <b>직위별 역할</b> (대표·부대표는 대표자, 이사·상무·전무·감사·고문과 임원실 소속은 임원(전사 열람, 보기만), 나머지는 소속 본부가 있으면 사업 담당자, 본부가 없는 지원부서는 팀원으로 시작합니다. 직위별 기본값을 바꾸거나, 아래 표에서 사람마다 바꿀 수 있습니다.)
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                {Object.keys(posRole).map(pos => (
                  <label key={pos} style={{ fontSize: 12.5, display: "inline-flex", gap: 5, alignItems: "center" }}>{pos}
                    <select value={posRole[pos]} onChange={e => setPosRole(p => ({ ...p, [pos]: e.target.value }))} style={{ padding: "4px 6px", border: "1px solid var(--line)", borderRadius: 6, background: "var(--bg-elev)", color: "var(--fg)" }}>
                      {BULK_ROLES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </div>
            <div style={{ padding: "0 4px 6px", fontSize: 12.5, fontWeight: 700 }}>미리보기 · 등록 대상 {picked.length}명 / 전체 {rows.length}명 (확인 필요한 행은 체크가 꺼져 있습니다) · 본부 자동 지정 {picked.filter(r => r.hqId).length}명, 미지정 {picked.filter(r => !r.hqId).length}명</div>
            <div style={{ overflow: "auto", maxHeight: "44vh", margin: "0 4px" }}>
              <table style={{ borderCollapse: "collapse", width: "100%" }}>
                <thead><tr><th style={th}>등록</th><th style={th}>성명</th><th style={th}>아이디(그룹웨어 ID)</th><th style={th}>부서/팀</th><th style={th}>직위</th><th style={th}>구분</th><th style={th}>역할</th><th style={th}>본부</th><th style={th}>비고</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} style={{ opacity: r.include ? 1 : 0.55 }}>
                      <td style={td}><input type="checkbox" checked={r.include} disabled={!r.loginId} onChange={e => setRows(rs => rs.map((x, j) => j === i ? { ...x, include: e.target.checked } : x))} /></td>
                      <td style={td}>{r.name}</td><td style={td}>{r.loginId}</td><td style={td}>{r.dept}</td><td style={td}>{r.position}</td><td style={td}>{r.group}</td>
                      <td style={td}>
                        <select value={bulkRoleFor(r, posRole)} onChange={e => setRows(rs => rs.map((x, j) => j === i ? { ...x, roleOverride: e.target.value } : x))}
                          style={{ padding: "3px 5px", border: "1px solid var(--line)", borderRadius: 6, background: "var(--bg-elev)", color: "var(--fg)" }}>
                          {BULK_ROLES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                        </select>
                      </td>
                      <td style={td}>
                        <select value={r.hqId || ""} onChange={e => setRows(rs => rs.map((x, j) => j === i ? { ...x, hqId: e.target.value } : x))}
                          style={{ padding: "3px 5px", border: "1px solid var(--line)", borderRadius: 6, background: r.hqId ? "var(--bg-elev)" : "rgba(245,158,11,.14)", color: "var(--fg)", maxWidth: 170 }}>
                          <option value="">(지정 안 함)</option>
                          {hqs.map(h => <option key={h.id} value={String(h.id)}>{h.name}</option>)}
                        </select>
                      </td>
                      <td style={{ ...td, color: r.note ? "#b45309" : "var(--fg-3)" }}>{r.note || r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "12px 4px 4px" }}>
              <button className="btn btn-secondary" onClick={onClose}>닫기</button>
              <button className="btn btn-primary" onClick={submit} disabled={busy || !picked.length}>{busy ? "등록 중..." : picked.length + "명 계정 만들기"}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// 역할 나누기(2026-12-11) 결과 안내: 예전 '팀원'이 팀 공용·사업 담당자·팀원으로 나뉜 결과(시스템 관리자만 표시)
const RoleSplitNotice = () => {
  const [rep, setRep] = React.useState(null);
  const [open, setOpen] = React.useState(false);
  const [hide, setHide] = React.useState(() => { try { return localStorage.getItem("wv_role_split_seen") === "1"; } catch (e) { return false; } });
  React.useEffect(() => {
    fetch("/api/settings/role_split_report_v1").then(r => r.json()).then(d => setRep(d && d.value)).catch(() => {});
  }, []);
  if (hide || !rep) return null;
  const biz = rep.biz || [], team = rep.team || [], kept = rep.kept || [];
  const noSite = biz.filter(b => !b.sites);
  const auto = biz.filter(b => b.how === "manager" || b.how === "siteName");
  const HOW = { kept: "기존 지정 유지", manager: "사업장 담당자 이름으로 자동 지정", siteName: "사업장명으로 자동 지정", none: "지정 없음(사업장이 안 보임)" };
  return (
    <div style={{ margin: "4px 0 16px", padding: "12px 14px", border: "1px solid var(--line)", borderRadius: 10, background: "var(--primary-soft)", fontSize: 13, lineHeight: 1.6 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <div style={{ flex: 1 }}>
          <b>역할 나누기 결과</b> · 예전 「팀원」 계정을 나눴습니다: 팀 공용 <b>{team.length}</b>명 · 사업 담당자 <b>{biz.length}</b>명(사업장 자동 지정 {auto.length}명) · 팀원(지원부서) <b>{kept.length}</b>명.
          {noSite.length > 0 && <span style={{ color: "var(--danger)" }}> 담당 사업장이 없는 사업 담당자 {noSite.length}명은 사업장이 보이지 않으니 계정 편집에서 지정해 주세요.</span>}
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => setOpen(o => !o)}>{open ? "접기" : "자세히"}</button>
        <button className="btn btn-secondary btn-sm" onClick={() => { setHide(true); try { localStorage.setItem("wv_role_split_seen", "1"); } catch (e) {} }}>닫기</button>
      </div>
      {open && (
        <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, fontSize: 12.5 }}>
          <div><div style={{ fontWeight: 700, marginBottom: 4 }}>팀 공용 ({team.length})</div>{team.map(u => <div key={u.id}>{u.name}</div>)}</div>
          <div><div style={{ fontWeight: 700, marginBottom: 4 }}>사업 담당자 ({biz.length})</div>{biz.map(u => <div key={u.id} style={{ color: u.sites ? undefined : "var(--danger)" }}>{u.name} · 사업장 {u.sites}곳 ({HOW[u.how] || u.how})</div>)}</div>
          <div><div style={{ fontWeight: 700, marginBottom: 4 }}>팀원 그대로 ({kept.length})</div>{kept.map(u => <div key={u.id}>{u.name}{u.dept ? " · " + u.dept : ""}</div>)}</div>
        </div>
      )}
    </div>
  );
};

const ManageUsersView = ({ currentUser }) => {
  const D = window.WV_DATA;
  const today = D.today;
  const role = currentUser?.role || "staff";
  const userSiteIds = String(currentUser?.siteIds || "").split(",").map(s => s.trim()).filter(Boolean);

  const [users, setUsers] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [loadErr, setLoadErr] = React.useState("");
  const [adding, setAdding] = React.useState(false);
  const [bulkOpen, setBulkOpen] = React.useState(false);   // 엑셀 일괄 등록
  const [detail, setDetail] = React.useState(null);
  const [permEdit, setPermEdit] = React.useState(null);
  const [editing, setEditing] = React.useState(null);  // 전체 정보 편집 모달용
  const [resetResult, setResetResult] = React.useState(null);   // {name, email, newPassword}
  const [initReset, setInitReset] = React.useState(null);       // 최초 로그인 상태로 되돌릴 계정
  const [handover, setHandover] = React.useState(null);         // 담당자 교체 대상(퇴사자)
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [tab, setTab] = React.useState("accounts");
  // 접속 이력(감사 로그)
  const [logRows, setLogRows] = React.useState(null);
  const [logLoading, setLogLoading] = React.useState(false);
  const [logAnomalyOnly, setLogAnomalyOnly] = React.useState(false);
  React.useEffect(() => {
    if (tab !== "audit") return;
    setLogLoading(true);
    window.WV_API.getLoginLog({ anomaly: logAnomalyOnly, limit: 1000 })
      .then(rows => setLogRows(Array.isArray(rows) ? rows : []))
      .catch(() => setLogRows([]))
      .finally(() => setLogLoading(false));
  }, [tab, logAnomalyOnly]);
  const auTh = { padding: "9px 10px", textAlign: "left", fontSize: 12, fontWeight: 700, color: "var(--fg-3)", borderBottom: "2px solid var(--line)", whiteSpace: "nowrap" };
  const auTd = { padding: "9px 10px", fontSize: 12.5, borderBottom: "1px solid var(--line-2)", verticalAlign: "top" };
  const uaShort = (ua) => {
    const s = String(ua || ""); if (!s) return "-";
    const os = /Windows/.test(s) ? "Windows" : /iPhone|iPad|iOS/.test(s) ? "iOS" : /Android/.test(s) ? "Android" : /Mac OS X|Macintosh/.test(s) ? "Mac" : /Linux/.test(s) ? "Linux" : "";
    const br = /Edg\//.test(s) ? "Edge" : /Chrome\//.test(s) ? "Chrome" : /Firefox\//.test(s) ? "Firefox" : /Safari\//.test(s) ? "Safari" : "";
    return [os, br].filter(Boolean).join(" · ") || s.slice(0, 40);
  };
  // 접속 이력 전체 엑셀 내려받기(화면은 최신 10건만, 전체는 엑셀로)
  const exportLoginLog = () => {
    const rows = (logRows || []).map(r => ({
      "접속 시간": fmtDateTime(r.at),
      "계정": r.name || "",
      "이메일": r.email || "",
      "IP": r.ip || "",
      "기기": uaShort(r.userAgent),
      "상태": r.anomaly ? "이상" : "정상",
    }));
    window.WV_xlsx(rows, "접속 이력", "접속_이력");
  };

  // 계정 목록 엑셀 내려받기 — 지금 목록에 보이는 계정 그대로
  //   ⚠ 실명·아이디가 들어가므로 받은 파일은 공개된 곳에 올리지 말 것(화면에서만 내려받음).
  const exportUsers = () => {
    const rows = (filtered || []).map(u => {
      const r = D.roles.find(x => x.id === u.role);
      return {
        "이름": u.name || "",
        "아이디": u.email || "",
        "부서": u.dept || "",
        "팀": u.team || "",
        "권한": (r && r.name) || u.role || "",
        "상태": u.status === "active" ? "사용 중" : u.status === "dormant" ? "휴면" : u.status === "pending" ? "승인 대기" : (u.status || ""),
        "담당 사업장 수": String(u.siteIds || "").split(",").filter(Boolean).length,
        "마지막 접속": fmtDateTime(u.lastLoginAt),
      };
    });
    window.WV_xlsx(rows, "계정 목록", "계정_목록");
  };

  // 사용자 삭제 — 확인 후 백엔드 호출
  const handleDeleteUser = async (u) => {
    if (!u) return;
    if (String(currentUser?.id) === String(u.id)) {
      alert("본인 계정은 삭제할 수 없습니다.");
      return;
    }
    const ok = window.confirm(`정말로 [${u.name || u.email}] 계정을 영구 삭제하시겠습니까?\n\n이 작업은 되돌릴 수 없습니다.`);
    if (!ok) return;
    try {
      const result = await window.WV_API.deleteUser(u.id);
      if (result && result.success) {
        setUsers(us => us.filter(x => x.id !== u.id));
        setDetail(null);
        alert("계정이 삭제되었습니다.");
      } else {
        alert("삭제 실패: " + (result?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      alert("서버 연결 실패: " + (e.message || ""));
    }
  };

  // 임시 비밀번호 재발급
  const handleResetPassword = async (u) => {
    if (!u) return;
    const ok = window.confirm(`[${u.name || u.email}] 계정의 임시 비밀번호를 새로 발급하시겠습니까?\n\n발급 즉시 기존 비밀번호는 사용할 수 없습니다.`);
    if (!ok) return;
    try {
      const result = await window.WV_API.resetUserPassword(u.id);
      if (result && result.success && result.newPassword) {
        setResetResult({
          name: u.name || u.email,
          email: u.email,
          newPassword: result.newPassword,
        });
      } else {
        alert("재발급 실패: " + (result?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      alert("서버 연결 실패: " + (e.message || ""));
    }
  };

  const loadUsers = React.useCallback(() => {
    return window.WV_API.getUsers().then(data => {
      // 권한별 필터링
      let filtered = data;
      if (role === "manager") {
        // 팀장: 본인 담당 사업장 계정만
        filtered = data.filter(u =>
          ["site_manager", "site_staff"].includes(u.role) &&
          userSiteIds.some(sid => String(u.siteIds || "").split(",").map(s => s.trim()).includes(sid))
        );
      } else if (["staff", "team", "biz_manager"].includes(role)) {
        // 팀원·팀 공용·사업 담당자: 본인 담당 사업장 site_manager, site_staff만
        filtered = data.filter(u =>
          ["site_manager", "site_staff"].includes(u.role) &&
          userSiteIds.some(sid => String(u.siteIds || "").split(",").map(s => s.trim()).includes(sid))
        );
      } else if (role === "site_manager") {
        // 현장관리자: 본인 사업장 site_staff만
        filtered = data.filter(u =>
          u.role === "site_staff" &&
          userSiteIds.some(sid => String(u.siteIds || "").split(",").map(s => s.trim()).includes(sid))
        );
      }
      // 정렬 기준: 권한(관리자→안전관리자→팀 공용→현장대리인) → 이름 가나다순
      const roleOrder = D.roles.reduce((m, r, i) => { m[r.id] = i; return m; }, {});
      filtered = [...filtered].sort((a, b) => {
        const ra = roleOrder[a.role] ?? 99, rb = roleOrder[b.role] ?? 99;
        if (ra !== rb) return ra - rb;
        return (a.name || "").localeCompare(b.name || "", "ko");
      });
      setUsers(filtered);
      setLoadErr("");
      setLoading(false);
    }).catch((e) => {
      // '0명'으로 잘못 보여주지 않고 왜 못 불러왔는지 알린다
      setLoadErr((e && e.message) || "계정 목록을 불러오지 못했습니다.");
      setLoading(false);
    });
  }, [role]);

  React.useEffect(() => { loadUsers(); }, [loadUsers]);

  // 담당자 교체 실행: 퇴사자 사업장 → 후임자 이관 + 퇴사자 비활성
  const handleHandoverConfirm = async (outgoing, successorId) => {
    try {
      const r = await window.WV_API.handoverSites(outgoing.id, successorId);
      if (r && r.success) {
        setHandover(null);
        await loadUsers();
        alert(`담당자 교체 완료\n\n${r.outgoing?.name || ""} → ${r.successor?.name || ""}\n사업장 ${r.movedCount}곳이 이관되고, 퇴사자 계정은 비활성 처리되었습니다.`);
      } else {
        alert("교체 실패: " + (r?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      alert("서버 연결 실패: " + (e.message || ""));
    }
  };

  const counts = D.roles.map(r => ({
    ...r,
    n: users.filter(u => u.role === r.id).length,
  }));

  const isExpiringSoon = (u) => {
    if (!u.expiresAt) return false;
    const days = Math.round((new Date(u.expiresAt) - new Date()) / 86400000);
    return days >= 0 && days <= 30;
  };

  const isExpired = (u) => {
    if (!u.expiresAt) return false;
    return new Date(u.expiresAt) < new Date();
  };
  

  const roleOrder = React.useMemo(() => D.roles.reduce((m, r, i) => { m[r.id] = i; return m; }, {}), []);
  const filtered = users.filter(u => {
    if (typeFilter !== "all" && u.userType !== typeFilter) return false;
    if (statusFilter === "expiring") {
      if (!isExpiringSoon(u)) return false;
    } else if (statusFilter !== "all" && u.status !== statusFilter) return false;
    if (search && !String(u.name || "").includes(search) && !String(u.dept || "").includes(search)
        && !String(u.team || "").includes(search)
        && !String(u.email || "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => {
    const ra = roleOrder[a.role] ?? 99, rb = roleOrder[b.role] ?? 99;
    if (ra !== rb) return ra - rb;
    return (a.name || "").localeCompare(b.name || "", "ko");
  });

  // 권한·상태 변경은 바로 저장되지 않고 모아 두었다가 「변경사항 저장」으로 서버에 반영
  const [dirty, setDirty] = React.useState({});   // { userId: true }
  const [savingAll, setSavingAll] = React.useState(false);
  const markDirty = (id) => setDirty(d => ({ ...d, [id]: true }));
  const setRole = (id, role) => { setUsers(us => us.map(u => u.id === id ? { ...u, role } : u)); markDirty(id); };
  const setStatus = (id, status) => { setUsers(us => us.map(u => u.id === id ? { ...u, status } : u)); markDirty(id); };
  // 팀 칸: 목록에서 바로 고치고 「변경사항 저장」으로 한꺼번에 올린다(한 명씩 편집 창을 열지 않아도 됨)
  const setTeam = (id, team) => { setUsers(us => us.map(u => u.id === id ? { ...u, team } : u)); markDirty(id); };
  const dirtyIds = Object.keys(dirty);
  const saveAll = async () => {
    setSavingAll(true);
    const fails = [];
    for (const id of dirtyIds) {
      const u = users.find(x => String(x.id) === String(id));
      if (!u) continue;
      try {
        const r = await window.WV_API.updateUser(u.id, {
          name: u.name, email: u.email, dept: u.dept, team: u.team || "", role: u.role, status: u.status,
          position: u.position, hqId: u.hqId, siteIds: u.siteIds,
          // ⚠ extraHqIds(겸임 본부 · 전사 열람 '*')를 빼면 서버가 빈 값으로 덮어써서
          //   소유자가 확정한 임원 열람 범위가 저장 한 번에 지워진다. 반드시 함께 보낼 것.
          extraHqIds: u.extraHqIds || "",
        });
        if (!r || r.error) fails.push((u.name || u.email) + ": " + ((r && r.error) || "저장 실패"));
      } catch (e) { fails.push((u.name || u.email) + ": 서버 연결 실패"); }
    }
    setSavingAll(false);
    setDirty({});
    await loadUsers();
    if (fails.length) alert("일부 계정은 저장하지 못했습니다.\n" + fails.join("\n"));
  };
  const discardAll = async () => { setDirty({}); await loadUsers(); };
  const extendExpiry = (id, days = 365) => setUsers(us => us.map(u => {
    if (u.id !== id) return u;
    const base = u.expiresAt && new Date(u.expiresAt) > today ? new Date(u.expiresAt) : new Date(today);
    base.setDate(base.getDate() + days);
    return { ...u, expiresAt: D.fmt(base) };
  }));

  const statusCounts = {
    all: users.length,
    active: users.filter(u => u.status === "active").length,
    dormant: users.filter(u => u.status === "dormant").length,
    inactive: users.filter(u => u.status === "inactive").length,
    expiring: users.filter(isExpiringSoon).length,
  };

  if (loading) return (
    <div className="content" style={{ display:"flex", alignItems:"center", justifyContent:"center", height:300 }}>
      <span className="login-spinner" style={{ width:32, height:32 }} /> &nbsp; 계정 목록 불러오는 중...
    </div>
  );
  if (loadErr) return (
    <div className="content" style={{ maxWidth: 700, textAlign: "center", padding: "60px 20px" }}>
      <div style={{ fontSize: 34, marginBottom: 10 }}>⏳</div>
      <h2 style={{ margin: "0 0 8px", fontSize: 18 }}>계정 목록을 불러오지 못했습니다</h2>
      <p style={{ color: "var(--fg-3)", fontSize: 14, lineHeight: 1.7, margin: "0 0 18px" }}>
        계정이 사라진 것이 아닙니다. 서버가 깨어나는 중이라 잠시 응답하지 못한 것입니다.<br />
        아래 버튼을 눌러 다시 불러와 주세요.
      </p>
      <button className="btn btn-primary" onClick={() => { setLoadErr(""); setLoading(true); loadUsers(); }}>
        다시 불러오기
      </button>
    </div>
  );

  return (
    <div className="content" style={{ maxWidth: 1400 }}>
      <div className="content-hd">
        <div>
          <h1 className="content-title">계정 목록 관리</h1>
          <div className="content-sub">전체 임직원 계정을 관리합니다. 휴면 해제, 권한 변경, 강제 비활성화가 가능합니다.</div>
          <div className="content-sub" style={{ color: "var(--danger)", marginTop: 2 }}>
            내려받은 계정 엑셀에는 직원 실명이 들어 있습니다. 메일이나 공유 폴더에 올리지 마세요.
          </div>
        </div>
        <div style={{display: "flex", gap: 8}}>
          <button className="btn btn-secondary" onClick={exportUsers}
            title="지금 목록에 보이는 계정을 엑셀 파일로 받습니다">
            <Icon name="download" size={14} /> 엑셀 내려받기
          </button>
          {role === "admin" && <button className="btn btn-secondary" onClick={() => setBulkOpen(true)}><Icon name="upload" size={14} /> 엑셀 일괄 등록</button>}
          {/* 받은 파일에 직원 실명이 들어가므로 화면에 바로 보이게 안내 */}
          <button className="btn btn-primary" onClick={() => setAdding(true)}><Icon name="user-plus" size={14} /> 계정 추가</button>
        </div>
      </div>

      {role === "admin" && <RoleSplitNotice />}

      {/* Role summary */}
      <div className="role-summary">
        {counts.map(r => (
          <div key={r.id} className="role-stat">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="role-dot" style={{ background: r.color }} />
              <span style={{ fontWeight: 600, fontSize: 13.5 }}>{r.name}</span>
            </div>
            <div className="meta" style={{ marginTop: 4 }}>{r.desc}</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 8, letterSpacing: "-0.01em" }}>
              {r.n} <span style={{ fontSize: 12, fontWeight: 400, color: "var(--fg-3)" }}>명</span>
            </div>
          </div>
        ))}
      </div>

      {/* Tab toggle */}
      <div className="account-tabs">
        <button className={tab === "accounts" ? "active" : ""} onClick={() => setTab("accounts")}>
          <Icon name="users" size={14} /> 계정 목록
        </button>
        <button className={tab === "pending" ? "active" : ""} onClick={() => setTab("pending")}>
          <Icon name="user-plus" size={14} /> 가입 대기
          {users.filter(u => u.status === "pending").length > 0 && (
            <span style={{
              marginLeft: 6, padding: "1px 7px", borderRadius: 999,
              background: "var(--danger)", color: "#fff", fontSize: 11, fontWeight: 700,
            }}>
              {users.filter(u => u.status === "pending").length}
            </span>
          )}
        </button>
        <button className={tab === "matrix" ? "active" : ""} onClick={() => setTab("matrix")}>
          <Icon name="shield" size={14} /> 권한 매트릭스
        </button>
        <button className={tab === "audit" ? "active" : ""} onClick={() => setTab("audit")}>
          <Icon name="inbox" size={14} /> 접속 이력
        </button>
      </div>

      {tab === "accounts" && (
        <>
          {/* Filters */}
          <div className="account-filters">
            <div className="filter-group">
              {[
                { id: "all", label: `전체 ${statusCounts.all}` },
                { id: "active", label: `활성 ${statusCounts.active}`, dot: "var(--success)" },
                { id: "dormant", label: `휴면 ${statusCounts.dormant}`, dot: "var(--warning)" },
                { id: "inactive", label: `비활성 ${statusCounts.inactive}`, dot: "var(--danger)" },
                { id: "expiring", label: `만료 임박 ${statusCounts.expiring}`, dot: "var(--urgent)" },
              ].map(f => (
                <button key={f.id} className={"filter-btn" + (statusFilter === f.id ? " active" : "")}
                  onClick={() => setStatusFilter(f.id)}>
                  {f.dot && <span className="filter-dot" style={{background: f.dot}} />}
                  {f.label}
                </button>
              ))}
            </div>
            <div style={{flex: 1}} />
            <div className="tb-search" style={{maxWidth: 240}}>
              <Icon name="search" size={14} />
              <input placeholder="이름, 부서, 팀, 아이디" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>

          {dirtyIds.length > 0 && (
            <div style={{ position: "sticky", top: 64, zIndex: 5, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: "#fff7e0", border: "1px solid #f3c969", borderRadius: 10, padding: "10px 14px", marginBottom: 10, boxShadow: "var(--shadow)" }}>
              <b style={{ color: "#8a5a00", fontSize: 13.5, flex: 1, minWidth: 200 }}>저장하지 않은 변경 {dirtyIds.length}건 · 「변경사항 저장」을 눌러야 반영됩니다.</b>
              <button className="btn btn-secondary btn-sm" disabled={savingAll} onClick={discardAll}>되돌리기</button>
              <button className="btn btn-primary btn-sm" disabled={savingAll} onClick={saveAll}>{savingAll ? "저장 중..." : "변경사항 저장"}</button>
            </div>
          )}

          {/* Account table */}
          <div className="card" style={{padding: 0, overflowX: "auto", overflowY: "hidden"}}>
            <div className="acct-hd">
              <div>임직원</div>
              <div>부서</div>
              <div>아이디</div>
              <div>최근 접속</div>
              <div>팀</div>
              <div>상태</div>
              <div>권한</div>
              <div></div>
            </div>
            {filtered.length === 0 && (
              <div style={{padding: 60, textAlign: "center", color: "var(--fg-3)"}}>
                해당 조건의 계정이 없습니다.
              </div>
            )}
            {filtered.map(u => {
              const expDays = u.expiresAt ? Math.round((new Date(u.expiresAt) - today) / 86400000) : null;
              const expSoon = isExpiringSoon(u);
              const expired = isExpired(u);
              return (
                <div key={u.id} className="acct-row" onClick={() => setDetail(u)} style={dirty[u.id] ? { background: "#fff7e0" } : undefined}>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <div className="activity-avatar" style={{ width: 32, height: 32, flex: "none", display: "grid", placeItems: "center", borderRadius: "50%", background: D.roles.find(r => r.id === u.role)?.color || "#94a3b8", color: "#fff" }}>{(u.name || u.email || "?").charAt(0)}</div>
                    <div>
                      <div style={{fontWeight: 500, fontSize: 13.5}}>{u.name || "(이름 없음)"}</div>
                      <div className="meta">{u.position || ""}</div>
                    </div>
                  </div>
                  <div style={{fontSize: 12.5, color: "var(--fg-2)"}}>
                    {u.dept || <span style={{ color: "var(--fg-4)" }}>부서 미지정</span>}
                  </div>
                  <div className="mono" style={{ fontSize: 11.5, color: "var(--fg-3)" }}>{u.email}</div>
                  <div className="meta">{fmtDateTime(u.lastLoginAt)}{u.lastLoginIp && <div className="mono" style={{ fontSize: 10.5, color: "var(--fg-4)", marginTop: 1 }}>IP {u.lastLoginIp}</div>}</div>
                  <div onClick={e => e.stopPropagation()}>
                    <input className="field-input" style={{ padding: "6px 8px", fontSize: 13 }}
                      value={u.team || ""} placeholder="예: 운영3팀"
                      onChange={e => setTeam(u.id, e.target.value)} />
                  </div>
                  <div>
                    {u.status === "active"   && <span className="chip chip-success"><span className="chip-dot" /> 활성</span>}
                    {u.status === "dormant"  && <span className="chip chip-warning"><span className="chip-dot" /> 휴면</span>}
                    {u.status === "inactive" && <span className="chip chip-rejected"><span className="chip-dot" /> 비활성</span>}
                  </div>
                  <div onClick={e => e.stopPropagation()}>
                    <KSelect style={{ padding: "6px 28px 6px 8px", fontSize: 12 }}
                      value={u.role} onChange={v => setRole(u.id, v)}
                      options={D.roles.map(r => ({ value: String(r.id), label: r.name }))} />
                  </div>
                  <div onClick={e => e.stopPropagation()} style={{display: "flex", gap: 4, justifyContent: "flex-end"}}>
                    <button className="btn btn-secondary btn-sm" title="권한 편집"
                      onClick={() => setPermEdit(u)}>
                      <Icon name="shield" size={12} /> 권한 편집
                    </button>
                    <button className="btn btn-ghost btn-sm" title="상세" onClick={() => setDetail(u)}>
                      <Icon name="more-horizontal" size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === "pending" && (
        <>
          <SectionHd title="가입 대기 목록" sub="사용자가 회원가입을 신청한 계정들입니다. 검토 후 승인 또는 거부해 주세요." />
          {(() => {
            const pendingUsers = users.filter(u => u.status === "pending");
            if (pendingUsers.length === 0) {
              return (
                <div className="card" style={{ padding: 60, textAlign: "center", color: "var(--fg-3)" }}>
                  <div style={{ fontSize: 36, marginBottom: 12 }}>📭</div>
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>대기 중인 가입 신청이 없습니다</div>
                  <div style={{ fontSize: 12 }}>새 신청이 들어오면 여기에 표시됩니다.</div>
                </div>
              );
            }
            return (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {pendingUsers.map(u => (
                  <div key={u.id} className="card" style={{ padding: "16px 18px", display: "flex", alignItems: "center", gap: 16, borderLeft: "4px solid var(--warning)" }}>
                    <div className="activity-avatar" style={{
                      width: 48, height: 48,
                      background: "var(--warning)", color: "#fff", fontSize: 18, fontWeight: 600,
                      display: "grid", placeItems: "center", borderRadius: "50%",
                    }}>{(u.name || u.email || "?").charAt(0)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{u.name}</div>
                        <span style={{ fontFamily: "monospace", fontSize: 12, color: "var(--fg-3)", padding: "2px 8px", background: "var(--bg-sunk)", borderRadius: 4 }}>{u.email}</span>
                        <span className="chip chip-warning"><span className="chip-dot" /> 승인 대기</span>
                      </div>
                      <div style={{ display: "flex", gap: 14, fontSize: 12, color: "var(--fg-3)", flexWrap: "wrap" }}>
                        {window.WV_deptTeam(u) && <span><Icon name="users" size={11} /> {window.WV_deptTeam(u)}</span>}
                        <span style={{ fontSize: 13, color: "var(--fg-2)" }}>권한: {window.WV_roleName(u.role)}</span>
                        {u.position && <span>· {u.position}</span>}
                        {u.requestedAt && <span>· 신청일 {new Date(u.requestedAt).toLocaleDateString("ko-KR")}</span>}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        className="btn btn-sm"
                        style={{ background: "var(--success)", color: "#fff" }}
                        onClick={async () => {
                          if (!window.confirm(window.WV_approveText(u))) return;
                          try {
                            const res = await window.WV_API.approveUser(u.id);
                            if (res?.success) {
                              setUsers(prev => prev.map(x => x.id === u.id ? { ...x, status: "active" } : x));
                              alert(`${u.name}님의 가입을 승인했습니다.`);
                            } else {
                              alert("승인 실패: " + (res?.error || "다시 시도해주세요."));
                            }
                          } catch (e) { alert("서버 오류: " + e.message); }
                        }}>
                        <Icon name="check" size={12} /> ✅ 승인
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={async () => {
                          if (!window.confirm(`[${u.name}] (${u.email}) 의 가입 신청을 거부하시겠습니까?\n계정이 영구 삭제되며, 사용자는 다시 신청해야 합니다.`)) return;
                          try {
                            const res = await window.WV_API.rejectUser(u.id);
                            if (res?.success) {
                              setUsers(prev => prev.filter(x => x.id !== u.id));
                              alert(`${u.name}님의 가입 신청을 거부했습니다.`);
                            } else {
                              alert("거부 실패: " + (res?.error || "다시 시도해주세요."));
                            }
                          } catch (e) { alert("서버 오류: " + e.message); }
                        }}>
                        <Icon name="x" size={12} /> ❌ 거부
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </>
      )}

      {tab === "matrix" && (
        <>
          <SectionHd title="역할별 권한 매트릭스" sub="역할에 부여된 액션을 한눈에 확인합니다." />
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div className="perm-hd">
              <div>권한 / 역할</div>
              {D.roles.map(r => <div key={r.id} style={{ textAlign: "center" }}>{r.name}</div>)}
            </div>
            {[
              { key: "upload",          label: "자료 업로드" },
              { key: "submit",          label: "이행 양식 제출" },
              { key: "comment",         label: "댓글 작성" },
              { key: "approve",         label: "제출 승인/반려" },
              { key: "manageCategory",  label: "카테고리 관리" },
              { key: "manageUser",      label: "사용자 관리" },
            ].map(p => (
              <div key={p.key} className="perm-row">
                <div style={{ fontWeight: 500, fontSize: 13 }}>{p.label}</div>
                {D.roles.map(r => (
                  <div key={r.id} style={{ textAlign: "center" }}>
                    {D.can[r.id][p.key]
                      ? <span style={{ color: "var(--success)", display: "inline-flex" }}><Icon name="check-circle" size={16} /></span>
                      : <span style={{ color: "var(--fg-4)", display: "inline-flex" }}><Icon name="x" size={14} /></span>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "audit" && (
        <>
          <SectionHd title="접속 이력 (감사 로그)" sub="로그인마다 시간·IP·기기를 기록합니다. 평소와 다른 IP 대역에서 접속하면 '이상'으로 표시됩니다." />
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={logAnomalyOnly} onChange={e => setLogAnomalyOnly(e.target.checked)} /> 이상 접속만 보기
            </label>
            {logRows && <span className="meta" style={{ fontSize: 12 }}>총 {logRows.length}건{logRows.length > 10 ? " · 화면엔 최신 10건" : ""}{!logAnomalyOnly && ` · 이상 ${logRows.filter(r => r.anomaly).length}건`}</span>}
            <button className="btn btn-secondary btn-sm" style={{ marginLeft: "auto" }} onClick={exportLoginLog} disabled={!logRows || !logRows.length}><Icon name="download" size={13} /> 전체 엑셀 내려받기</button>
          </div>
          <div className="card" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
              <thead>
                <tr>
                  <th style={auTh}>접속 시간</th>
                  <th style={auTh}>계정</th>
                  <th style={auTh}>IP</th>
                  <th style={auTh}>기기</th>
                  <th style={{ ...auTh, textAlign: "center", width: 80 }}>상태</th>
                </tr>
              </thead>
              <tbody>
                {logLoading ? (
                  <tr><td colSpan={5} style={{ ...auTd, textAlign: "center", color: "var(--fg-3)", padding: 40 }}>불러오는 중…</td></tr>
                ) : (!logRows || logRows.length === 0) ? (
                  <tr><td colSpan={5} style={{ ...auTd, textAlign: "center", color: "var(--fg-3)", padding: 40 }}>접속 이력이 없습니다.</td></tr>
                ) : logRows.slice(0, 10).map(r => (
                  <tr key={r.id} style={{ background: r.anomaly ? "#fff5f5" : undefined }}>
                    <td style={{ ...auTd, whiteSpace: "nowrap" }}>{fmtDateTime(r.at)}</td>
                    <td style={auTd}><b>{r.name || "-"}</b> <span className="meta" style={{ fontSize: 11 }}>{r.email || ""}</span></td>
                    <td style={{ ...auTd, fontFamily: "monospace", fontSize: 12 }}>{r.ip || "-"}</td>
                    <td style={{ ...auTd, fontSize: 11.5, color: "var(--fg-3)", wordBreak: "break-word" }}>{uaShort(r.userAgent)}</td>
                    <td style={{ ...auTd, textAlign: "center" }}>{r.anomaly ? <span style={{ color: "#b42318", fontWeight: 700, fontSize: 12 }}>⚠ 이상</span> : <span style={{ color: "#087443", fontSize: 12 }}>정상</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 10, lineHeight: 1.6 }}>
            ※ 화면에는 <b>최신 10건</b>만 표시됩니다. 전체 접속 이력은 위의 <b>「전체 엑셀 내려받기」</b>로 확인하세요.<br />
            ※ '이상'은 그 계정이 평소 쓰던 IP 대역과 다른 곳에서 접속했다는 표시이며 자동 차단은 하지 않습니다(전국 현장 특성상 정상 접속도 IP가 다양함). 계정 공유가 의심되면 해당 계정의 비밀번호를 변경하세요.
          </div>
        </>
      )}

      {/* Detail Modal */}
      {detail && (
        <AccountDetailModal
          user={detail}
          currentUserId={currentUser?.id}
          onClose={() => setDetail(null)}
          onSetStatus={(s) => { setStatus(detail.id, s); setDetail({...detail, status: s}); }}
          onExtend={(days) => { extendExpiry(detail.id, days); setDetail(null); }}
          onEditPerm={() => { setPermEdit(detail); setDetail(null); }}
          onEditAll={() => { setEditing(detail); setDetail(null); }}
          onDelete={() => handleDeleteUser(detail)}
          onResetPassword={() => handleResetPassword(detail)}
          onHandover={() => { setHandover(detail); setDetail(null); }}
          onResetInitial={currentUser?.role === "admin" ? () => { setInitReset(detail); setDetail(null); } : null}
        />
      )}

      {/* 담당자 교체(인수인계) 모달 */}
      {handover && (
        <HandoverModal
          outgoing={handover}
          allUsers={users}
          onClose={() => setHandover(null)}
          onConfirm={(successorId) => handleHandoverConfirm(handover, successorId)}
        />
      )}

      {/* 최초 로그인 상태로 되돌리기 */}
      {initReset && (
        <InitialResetModal
          user={initReset}
          onClose={() => setInitReset(null)}
          onDone={(id) => setUsers(us => us.map(u => u.id === id ? { ...u, mustChangePw: true, pwChangedAt: new Date().toISOString() } : u))}
        />
      )}

      {/* 임시 비밀번호 재발급 결과 모달 */}
      {resetResult && (
        <div className="modal-overlay" onClick={() => setResetResult(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-hd">
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>🔑 임시 비밀번호 발급 완료</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setResetResult(null)}><Icon name="x" size={14} /></button>
            </div>
            <div className="modal-bd" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ fontSize: 13, color: "var(--fg-2)", lineHeight: 1.6 }}>
                <b>{resetResult.name}</b> ({resetResult.email}) 계정의 새 비밀번호가 발급되었습니다.<br/>
                아래 비밀번호를 사용자에게 직접 전달해 주세요.
              </div>
              <div style={{
                padding: "18px 20px",
                background: "#f0fdf4",
                border: "2px dashed #16a34a",
                borderRadius: 8,
                fontFamily: "monospace",
                fontSize: 22,
                fontWeight: 700,
                color: "#15803d",
                textAlign: "center",
                letterSpacing: 2,
                userSelect: "all",
              }}>
                {resetResult.newPassword}
              </div>
              <div style={{
                fontSize: 12,
                color: "#92400e",
                background: "#fef3c7",
                padding: "10px 12px",
                borderRadius: 6,
                lineHeight: 1.5,
              }}>
                ⚠️ 이 비밀번호는 한 번만 표시됩니다. 창을 닫기 전에 안전한 곳에 복사해 두세요.<br/>
                사용자에게는 로그인 후 즉시 비밀번호를 변경하도록 안내하세요.
              </div>
            </div>
            <div className="modal-ft" style={{ gap: 8 }}>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  navigator.clipboard?.writeText(resetResult.newPassword);
                  alert("비밀번호가 클립보드에 복사되었습니다.");
                }}
              >
                <Icon name="copy" size={14} /> 비밀번호 복사
              </button>
              <div style={{ flex: 1 }} />
              <button className="btn btn-primary" onClick={() => setResetResult(null)}>확인</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit All Modal (관리자 전체 정보 편집) */}
      {editing && (
        <EditUserModal
          user={editing}
          onClose={() => setEditing(null)}
          onSave={(updated) => {
            setUsers(us => us.map(u => u.id === updated.id ? { ...u, ...updated } : u));
            setEditing(null);
          }}
        />
      )}

      {/* Permission Edit Modal */}
      {permEdit && (
        <AccountPermissionModal
          user={permEdit}
          onClose={() => setPermEdit(null)}
          onSave={({ role, menuOverrides }) => {
            setUsers(us => us.map(u => u.id === permEdit.id ? { ...u, role, menuOverrides } : u));
            if (role !== permEdit.role) markDirty(permEdit.id);
            setPermEdit(null);
          }}
        />
      )}

      {bulkOpen && <BulkUserImportModal existing={users.map(u => u.email)} onClose={() => setBulkOpen(false)} onDone={() => loadUsers()} />}

      {/* Invite Modal */}
      {adding && (
        <div className="modal-overlay" onClick={() => setAdding(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="modal-hd">
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>계정 추가</h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setAdding(false)}><Icon name="x" size={14} /></button>
            </div>
            <div className="modal-bd">
              <InviteForm onSave={(newUser) => {
                setUsers(us => [...us, newUser]);
                setAdding(false);
              }} onCancel={() => setAdding(false)} roles={D.roles} depts={D.depts} currentUser={currentUser} />
            </div>
          </div>
        </div>
      )}

      <style>{`
        .role-summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
        @media (max-width: 800px) { .role-summary { grid-template-columns: repeat(2, 1fr); } }
        .role-stat { background: var(--bg-elev); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 16px 18px; }
        .role-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }

        .account-tabs {
          display: inline-flex; padding: 4px;
          background: var(--bg-sunk); border-radius: var(--r-md);
          margin-bottom: 18px;
        }
        .account-tabs button {
          display: inline-flex; align-items: center; gap: 6px;
          height: 32px; padding: 0 16px;
          background: transparent; border: 0;
          border-radius: calc(var(--r-md) - 2px);
          font-size: 13px; color: var(--fg-3);
          font-weight: 500; cursor: pointer; white-space: nowrap;
        }
        .account-tabs button.active { background: var(--bg-elev); color: var(--fg); box-shadow: var(--shadow); font-weight: 600; }

        .account-filters {
          display: flex; align-items: center; gap: 12px;
          padding: 14px 0; flex-wrap: wrap;
          border-bottom: 1px solid var(--line);
          margin-bottom: 14px;
        }
        .filter-group { display: inline-flex; gap: 8px; flex-wrap: wrap; }
        .filter-btn { display: inline-flex; align-items: center; gap: 7px; padding: 7px 14px; border: 1px solid var(--line); background: var(--bg-elev); border-radius: 999px; font-size: 12.5px; color: var(--fg-2); cursor: pointer; font-family: inherit; white-space: nowrap; }
        .filter-btn:hover { background: var(--bg-sunk); }
        .filter-btn.active { background: var(--primary-soft); border-color: var(--primary); color: var(--primary); font-weight: 700; }
        .filter-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; flex: none; }

        .acct-hd, .acct-row {
          display: grid;
          grid-template-columns: 120px minmax(100px, 1fr) minmax(0, 96px) 124px 116px 72px 116px 134px;
          gap: 10px; align-items: center;
          padding: 12px 16px;
          font-size: 13px;
          min-width: 876px;   /* 휴대폰에서는 표를 옆으로 밀어서 본다 */
        }
        .acct-row > div { min-width: 0; overflow-wrap: anywhere; }
        @media (max-width: 1400px) {
          /* 좁은 화면: 아이디(3)만 숨긴다. 팀(5)은 팀장 권한을 좌우하므로 노트북에서도 입력할 수 있어야 함 */
          .acct-hd, .acct-row { grid-template-columns: 120px minmax(100px, 1fr) 124px 116px 72px 116px 134px; }
          .acct-row > div:nth-child(3), .acct-hd > div:nth-child(3) { display: none; }
        }
        .acct-hd {
          background: var(--bg-sunk); color: var(--fg-4);
          font-size: 11px; font-weight: 600;
          text-transform: uppercase; letter-spacing: 0.04em;
          border-bottom: 1px solid var(--line);
        }
        [data-mood="technical"] .acct-hd { font-family: var(--font-mono); }
        .acct-row { border-bottom: 1px solid var(--line-2); cursor: pointer; }
        .acct-row:last-child { border-bottom: 0; }
        .acct-row:hover { background: var(--bg-sunk); }

        .perm-hd, .perm-row {
          display: grid; grid-template-columns: 1.2fr repeat(4, 1fr); gap: 16px; align-items: center;
          padding: 14px 18px; font-size: 13px;
        }
        .perm-hd { background: var(--bg-sunk); color: var(--fg-4); font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 1px solid var(--line); }
        [data-mood="technical"] .perm-hd { font-family: var(--font-mono); }
        .perm-row { border-bottom: 1px solid var(--line-2); }
        .perm-row:last-child { border-bottom: 0; }
      `}</style>
    </div>
  );
};

// ─── 계정 상세 + 액션 모달
// 상세 모달용 라벨-값 한 줄 컴포넌트
const DetailRow = ({ label, mono, children }) => (
  <div style={{ display: "flex", padding: "8px 0", borderBottom: "1px solid var(--line)", gap: 12 }}>
    <div style={{ width: 140, fontSize: 12, color: "var(--fg-3)", fontWeight: 600 }}>{label}</div>
    <div style={{ flex: 1, fontSize: 13, color: "var(--fg-1)", fontFamily: mono ? "monospace" : "inherit", wordBreak: "break-all" }}>{children}</div>
  </div>
);

// 관리자: 사용자 전체 정보 편집 모달
const EditUserModal = ({ user, onClose, onSave }) => {
  const D = window.WV_DATA;
  const [form, setForm] = React.useState({
    name: user.name || "",
    email: user.email || "",
    dept: user.dept || "",
    team: user.team || "",
    position: user.position || "",
    role: user.role || "staff",
    status: user.status || "active",
    hqId: user.hqId || "",
    extraHqIds: user.extraHqIds || "",   // 겸임 본부 CSV(추가로 보는 본부)
    siteIds: user.siteIds || "",   // CSV "1,5,7"
    password: "",   // 빈 칸이면 비밀번호 변경 안 함
    mustChangePw: false,   // 켜면 다음 로그인 때 비밀번호 설정 화면이 다시 뜸
  });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [hqs, setHQs] = React.useState([]);
  const [sites, setSites] = React.useState([]);
  const upd = (k, v) => setForm(s => ({ ...s, [k]: v }));

  // 본부/사업장 로드
  React.useEffect(() => {
    if (window.WV_API?.getHQs) window.WV_API.getHQs().then(d => setHQs(Array.isArray(d) ? d : []));
    if (window.WV_API?.getSites) window.WV_API.getSites().then(d => setSites(Array.isArray(d) ? d : []));
  }, []);

  // 선택된 본부의 사업장만 표시
  const sitesInHQ = React.useMemo(() => {
    if (!form.hqId) return [];
    const ids = window.WV_PERMS.expandHQIds([form.hqId], hqs);   // 물류사업본부 ↔ KBCI는 함께
    return sites.filter(s => ids.includes(String(s.hqId)));
  }, [sites, form.hqId, hqs]);

  // 현재 siteIds 배열 (CSV 파싱)
  const selectedSiteIds = React.useMemo(() => {
    return String(form.siteIds || "").split(",").map(s => s.trim()).filter(Boolean);
  }, [form.siteIds]);

  // 현장대리인/현장직원은 공용계정 = 한 현장이라 '한 곳만' 선택(라디오처럼). 본사 직원은 여러 곳 토글.
  const isSiteAcct = form.role === "site_manager" || form.role === "site_staff";
  const toggleSite = (siteId) => {
    const id = String(siteId);
    if (isSiteAcct) {
      // 같은 곳 다시 누르면 해제, 아니면 그 한 곳으로 교체
      upd("siteIds", selectedSiteIds.length === 1 && selectedSiteIds[0] === id ? "" : id);
      return;
    }
    const set = new Set(selectedSiteIds);
    if (set.has(id)) set.delete(id); else set.add(id);
    upd("siteIds", Array.from(set).join(","));
  };
  // 역할을 현장대리인/현장직원으로 바꿨을 때 여러 곳이 남아 있으면 첫 곳만 남김
  React.useEffect(() => {
    if (isSiteAcct && selectedSiteIds.length > 1) upd("siteIds", selectedSiteIds[0]);
  }, [isSiteAcct]);

  // 본부 변경 시 → 그 본부에 속하지 않는 사업장 자동 제거
  React.useEffect(() => {
    if (!form.hqId || sites.length === 0) return;
    const hqIds = window.WV_PERMS.expandHQIds([form.hqId], hqs);
    const validIds = sites.filter(s => hqIds.includes(String(s.hqId))).map(s => String(s.id));
    const filtered = selectedSiteIds.filter(id => validIds.includes(id));
    if (filtered.length !== selectedSiteIds.length) {
      upd("siteIds", filtered.join(","));
    }
  }, [form.hqId, sites, hqs]);

  const handleSave = async () => {
    if (!form.name.trim()) { setError("이름을 입력해주세요."); return; }
    if (!form.email.trim()) { setError("아이디를 입력해주세요."); return; }
    if (isSiteAcct && selectedSiteIds.length === 0) { setError(form.hqId ? "현장을 한 곳 지정해야 합니다." : "소속 본부를 고른 뒤 현장을 한 곳 지정해야 합니다."); return; }
    setSaving(true); setError("");
    try {
      // 비밀번호가 비어있으면 payload에서 제외 (기존 비밀번호 유지)
      const payload = { ...form };
      if (!payload.password) delete payload.password;
      const result = await window.WV_API.updateUser(user.id, payload);
      if (result && !result.error) {
        onSave({ ...user, ...payload });
      } else {
        setError("저장 실패: " + (result?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      setError("서버 연결 실패: " + (e.message || ""));
    }
    setSaving(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>✏️ 사용자 정보 편집</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {error && <div style={{ color: "var(--danger)", fontSize: 13, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>{error}</div>}
          <div className="field">
            <label className="field-label">이름</label>
            <input className="field-input" value={form.name} onChange={e => upd("name", e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">아이디 (로그인 ID)</label>
            <input className="field-input" value={form.email} onChange={e => upd("email", e.target.value)} placeholder="예: admin, manager1" />
          </div>
          <div className="field">
            <label className="field-label">새 비밀번호 <span style={{ color: "var(--fg-3)", fontWeight: 400 }}>(비워두면 기존 유지)</span></label>
            <input className="field-input" type="text" value={form.password} onChange={e => upd("password", e.target.value)} placeholder="바꿀 때만 입력하세요" />
            <label style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 8, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={!!form.mustChangePw}
                onChange={e => upd("mustChangePw", e.target.checked)} />
              <span>이 사람이 다음에 로그인하면 <b>비밀번호 설정 화면</b>을 다시 띄우기</span>
            </label>
            <div style={{ fontSize: 13, color: "var(--fg-3)", marginTop: 4, paddingLeft: 23 }}>
              위 칸을 비워 두고 체크하면 비밀번호는 그대로이고 설정 화면만 나옵니다. 초기 비밀번호로 되돌리려면 이 창을 닫고 「최초 로그인 상태로 되돌리기」를 누르세요.
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="field">
              <label className="field-label">부서</label>
              <input className="field-input" value={form.dept} onChange={e => upd("dept", e.target.value)} />
            </div>
            <div className="field">
              <label className="field-label">팀 <span style={{ color: "var(--fg-3)", fontWeight: 400 }}>(예: 운영3팀)</span></label>
              <input className="field-input" value={form.team} onChange={e => upd("team", e.target.value)}
                placeholder="소속 팀 이름" />
            </div>
            <div className="field">
              <label className="field-label">직책</label>
              <input className="field-input" value={form.position} onChange={e => upd("position", e.target.value)} />
            </div>
          </div>
          {/* 소속 본부 */}
          <div className="field">
            <label className="field-label">소속 본부</label>
            <KSelect value={form.hqId || ""} onChange={v => upd("hqId", v)} placeholder="본부 선택 (없으면 전사)"
              options={[{ value: "", label: "본부 선택 (없으면 전사)" }, ...hqs.map(h => ({ value: String(h.id), label: h.name }))]} />
          </div>

          {/* 겸임 본부 — 소속 본부 전체를 보는 역할(팀 공용·팀장)에서, 다른 본부도 함께 보게 함(두 본부 겸임 임원용) */}
          {form.hqId && (form.role === "team" || form.role === "manager" || form.role === "viewer") && (
            <div className="field">
              <label className="field-label">
                겸임 본부
                <span style={{ fontSize: 11, fontWeight: 400, color: "var(--fg-3)", marginLeft: 6 }}>(추가로 함께 볼 본부 · 두 본부 겸임 임원용)</span>
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
                {hqs.filter(h => String(h.id) !== String(form.hqId)).map(h => {
                  const cur = String(form.extraHqIds || "").split(",").map(s => s.trim()).filter(Boolean);
                  const on = cur.includes(String(h.id));
                  return (
                    <button key={h.id} type="button"
                      onClick={() => {
                        const set = new Set(cur);
                        if (set.has(String(h.id))) set.delete(String(h.id)); else set.add(String(h.id));
                        upd("extraHqIds", Array.from(set).join(","));
                      }}
                      style={{ padding: "5px 11px", borderRadius: 999, fontSize: 12.5, cursor: "pointer",
                        border: on ? "1.5px solid var(--primary)" : "1px solid var(--line)",
                        background: on ? "var(--primary-soft)" : "var(--bg-elev)",
                        color: on ? "var(--primary)" : "var(--fg-2)", fontWeight: on ? 700 : 400 }}>
                      {on ? "✓ " : ""}{h.name}
                    </button>
                  );
                })}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 6 }}>
                💡 예: 손치성 이사(주 본부 대구 + 겸임 부산), 최영준 이사(주 본부 대전 + 겸임 광주). 고른 본부의 사업장도 모두 열람됩니다.
              </div>
            </div>
          )}

          {/* 담당 사업장 — 본부 선택 시 활성화 */}
          {form.hqId && (
            <div className="field">
              <label className="field-label">
                {isSiteAcct ? "이 계정의 현장" : "담당 사업장"}
                <span style={{ fontSize: 11, fontWeight: 400, color: "var(--fg-3)", marginLeft: 6 }}>
                  {isSiteAcct
                    ? (selectedSiteIds.length ? "(한 곳 선택됨 · 다른 곳 누르면 바뀜)" : "(현장 한 곳을 선택하세요)")
                    : `(${selectedSiteIds.length}개 선택됨 · 클릭으로 토글)`}
                </span>
              </label>
              {sitesInHQ.length === 0 ? (
                <div style={{ padding: 14, textAlign: "center", color: "var(--fg-3)", fontSize: 12, background: "var(--bg-sunk)", borderRadius: 8 }}>
                  이 본부에 등록된 사업장이 없습니다. 사업장 관리에서 먼저 등록해 주세요.
                </div>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: 10, background: "var(--bg-sunk)", borderRadius: 8 }}>
                  {sitesInHQ.map(s => {
                    const selected = selectedSiteIds.includes(String(s.id));
                    return (
                      <button key={s.id} type="button" onClick={() => toggleSite(s.id)}
                        style={{
                          padding: "5px 10px", borderRadius: 6, fontSize: 12, fontWeight: 600,
                          border: selected ? "1.5px solid var(--primary)" : "1px solid var(--line)",
                          background: selected ? "var(--primary-soft)" : "var(--bg-elev)",
                          color: selected ? "var(--primary)" : "var(--fg-2)", cursor: "pointer",
                          display: "inline-flex", alignItems: "center", gap: 4,
                        }}>
                        {selected && <Icon name="check" size={10} />}
                        {s.사업장명 || s.name}
                      </button>
                    );
                  })}
                </div>
              )}
              {["team", "manager"].includes(form.role) && (
                <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 4 }}>
                  💡 팀 공용·팀장은 소속 본부의 전 사업장이 보입니다. 선택한 사업장은 '내 담당 사업장'으로 강조됩니다.
                </div>
              )}
              {form.role === "biz_manager" && (
                <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 4 }}>
                  💡 사업 담당자는 여기서 선택한 사업장만 보입니다.
                </div>
              )}
              {form.role === "staff" && (
                <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 4 }}>
                  💡 팀원은 선택한 사업장만 보입니다(선택이 없으면 공통 메뉴만). 노무지원·인사·총무·회계팀은 부서 이름으로 전 사업장이 보입니다.
                </div>
              )}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="field">
              <label className="field-label">권한</label>
              <KSelect value={form.role} onChange={v => upd("role", v)}
                options={(D?.roles || []).map(r => ({ value: String(r.id), label: r.name }))} />
            </div>
            <div className="field">
              <label className="field-label">상태</label>
              <KSelect value={form.status} onChange={v => upd("status", v)} options={[
                { value: "active", label: "활성" },
                { value: "dormant", label: "휴면" },
                { value: "inactive", label: "비활성" },
              ]} />
            </div>
          </div>
        </div>
        <div className="modal-ft" style={{ gap: 8 }}>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>취소</button>
          <div style={{ flex: 1 }} />
          <button className="btn btn-primary" disabled={saving} onClick={handleSave}>
            {saving ? "저장 중..." : "저장"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── 최초 로그인 상태로 되돌리기 창
//   초기 비밀번호는 처음 한 번만 입력받는다(서버가 해시로 보관, 다시 볼 수 없음).
const InitialResetModal = ({ user, onClose, onDone }) => {
  const [askPw, setAskPw] = React.useState(false);
  const [first, setFirst] = React.useState(false);   // 초기 비밀번호가 아직 정해지지 않은 상태
  const [pw, setPw] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const [done, setDone] = React.useState(false);
  const name = user.name || user.email;
  const run = async () => {
    if (busy) return;
    if (askPw && pw.trim().length < 6) { setErr("초기 비밀번호를 6자 이상 입력해 주세요."); return; }
    setBusy(true); setErr("");
    try {
      const r = await window.WV_API.resetUserInitial(user.id, askPw ? pw.trim() : "");
      if (r && r.success) { setDone(true); setPw(""); onDone(user.id); }
      else if (r && r.needInitial) { setFirst(true); setAskPw(true); }
      else setErr("되돌리지 못했습니다. " + ((r && r.error) || "잠시 뒤 다시 시도해 주세요."));
    } catch (e) { setErr("되돌렸는지 확인하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요."); }
    finally { setBusy(false); }
  };
  return (
    <div className="modal-overlay" onClick={busy ? undefined : onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480, color: "var(--fg)" }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>최초 로그인 상태로 되돌리기</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy} aria-label="닫기"><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd" style={{ fontSize: 14, lineHeight: 1.7 }}>
          {done ? (
            <div role="status">
              <p style={{ margin: "0 0 8px" }}><b>{name}</b> ({user.email}) 계정을 되돌렸습니다.</p>
              <p style={{ margin: 0 }}>초기 비밀번호로 로그인하면 비밀번호를 바꾸는 화면이 나옵니다. 초기 비밀번호는 여러 사람이 알 수 있으니 바로 로그인해 바꾸게 해 주세요.</p>
              {user.status !== "active" && <p style={{ margin: "8px 0 0", paddingLeft: 10, borderLeft: "3px solid var(--danger)" }}>지금은 사용 중인 계정이 아니라 로그인할 수 없습니다. 상태를 활성으로 바꿔 주세요.</p>}
            </div>
          ) : (
            <>
              <p style={{ margin: "0 0 8px" }}><b>{name}</b> ({user.email}) 계정을 처음 만들었을 때처럼 되돌립니다.</p>
              <ul style={{ margin: "0 0 12px", paddingLeft: 20 }}>
                <li>비밀번호가 초기 비밀번호로 바뀝니다. 지금 쓰는 비밀번호는 쓸 수 없습니다.</li>
                <li>로그인되어 있으면 로그아웃됩니다.</li>
                <li>다음에 로그인하면 비밀번호를 바꾸는 화면이 나옵니다.</li>
                <li>권한, 담당 사업장, 작성한 자료는 그대로입니다.</li>
              </ul>
              {err && <p role="alert" style={{ margin: "0 0 10px", paddingLeft: 10, borderLeft: "3px solid var(--danger)", fontWeight: 600 }}>{err}</p>}
              {askPw ? (
                <div className="field">
                  {first && (
                    <p role="status" style={{ margin: "0 0 10px", fontWeight: 600 }}>
                      아직 되돌리지 않았습니다. 초기 비밀번호가 정해져 있지 않으니 아래에 입력하고 「되돌리기」를 다시 눌러 주세요.
                    </p>
                  )}
                  <label className="field-label" htmlFor="init-pw">초기 비밀번호</label>
                  <input id="init-pw" className="field-input" type="text" autoComplete="off" autoFocus value={pw}
                    onChange={e => setPw(e.target.value)} onKeyDown={e => { if (e.key === "Enter") run(); }} placeholder="6자 이상 입력" />
                  <div style={{ fontSize: 13, color: "var(--fg-3)", marginTop: 6 }}>
                    여기서 정한 값은 다음에 되돌리는 모든 계정에 똑같이 쓰이고, 다시 입력하지 않아도 됩니다. 저장된 값은 다시 볼 수 없으니 기억해 주세요.
                  </div>
                </div>
              ) : (
                <>
                  <p style={{ margin: "0 0 6px", fontSize: 13, color: "var(--fg-3)" }}>여기서 정한 값과 엑셀 일괄 등록 때 쓴 값 가운데 마지막 것이 초기 비밀번호로 쓰입니다.</p>
                  <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setAskPw(true); setErr(""); }}>초기 비밀번호 바꾸기</button>
                </>
              )}
            </>
          )}
        </div>
        <div className="modal-ft" style={{ gap: 8 }}>
          {done ? <button className="btn btn-primary" onClick={onClose}>확인</button> : (
            <>
              <button className="btn btn-secondary" onClick={onClose} disabled={busy}>취소</button>
              <button className="btn btn-primary" onClick={run} disabled={busy}>{busy ? "되돌리는 중..." : "되돌리기"}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const AccountDetailModal = ({ user, onClose, onSetStatus, onExtend, onEditPerm, onEditAll, onDelete, onResetPassword, onHandover, onResetInitial, currentUserId }) => {
  const D = window.WV_DATA;
  const today = D && D.today;
  const role = D && D.roles && D.roles.find(r => r.id === user?.role);
  const expDays = null;
  // 방어: user 객체에 누락된 필드가 있어도 크래시 안 나도록
  if (!user) return null;
  const safeName = user.name || user.email || "(이름 없음)";
  const avatarChar = safeName.charAt(0) || "?";
  const isSelf = currentUserId && String(currentUserId) === String(user.id);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{maxWidth: 680}}>
        <div className="modal-hd" style={{alignItems: "center"}}>
          <div style={{display: "flex", gap: 14, alignItems: "center"}}>
            <div className="activity-avatar" style={{width: 48, height: 48, background: role?.color || "#94a3b8", color: "#fff", fontSize: 18}}>{avatarChar}</div>
            <div>
              <h2 style={{margin: 0, fontSize: 20, fontWeight: 600}}>{safeName}</h2>
              <div style={{display: "flex", gap: 8, marginTop: 4, alignItems: "center"}}>
                <span className="chip"><Icon name="user" size={11} /> 사내 직원</span>
                <span className="meta">{window.WV_deptTeam(user) || "-"}</span>
              </div>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd">
          <div className="detail-grid">
            <DetailRow label="아이디" mono>{user.email || "-"}</DetailRow>
            <DetailRow label="가입일">{fmtDate(user.joinedAt)}</DetailRow>
            <DetailRow label="최근 접속">{fmtDateTime(user.lastLoginAt)}</DetailRow>
            <DetailRow label="접속 IP">{user.lastLoginIp ? <span className="mono">{user.lastLoginIp}</span> : "-"}</DetailRow>
            <DetailRow label="비밀번호 마지막 변경">{fmtDate(user.pwChangedAt)}</DetailRow>
            <DetailRow label="권한">{role?.name || "-"} {role?.desc && <span className="meta">· {role.desc}</span>}</DetailRow>
          </div>

          {/* Status section */}
          <div className="detail-section">
            <div className="detail-section-label">현재 상태</div>
            <div style={{display: "flex", gap: 8, alignItems: "center", padding: "12px 14px", background: "var(--bg-sunk)", borderRadius: "var(--r-md)"}}>
              {user.status === "active"   && <span className="chip chip-success"><span className="chip-dot" /> 활성</span>}
              {user.status === "dormant"  && <span className="chip chip-warning"><span className="chip-dot" /> 휴면</span>}
              {user.status === "inactive" && <span className="chip chip-rejected"><span className="chip-dot" /> 비활성</span>}
              <span className="meta">
                {user.status === "active" && "정상적으로 로그인 가능한 활성 계정입니다."}
                {user.status === "dormant" && "90일 이상 미접속으로 휴면 처리되었습니다."}
                {user.status === "inactive" && "강제 비활성화된 계정입니다. 로그인이 차단됩니다."}
              </span>
            </div>
          </div>

        </div>
        <div className="modal-ft" style={{flexWrap: "wrap", gap: 8}}>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>닫기</button>
          {/* 위험 영역: 삭제 (본인 계정 보호) */}
          {!isSelf && onDelete && (
            <button
              className="btn btn-sm"
              style={{ background: "#fee2e2", color: "#b91c1c", border: "1px solid #fca5a5" }}
              onClick={onDelete}
              title="이 계정을 영구 삭제합니다."
            >
              <Icon name="trash" size={12} /> 계정 삭제
            </button>
          )}
          {/* 담당자 교체(인수인계): 현장 계정·본인 제외 */}
          {!isSelf && onHandover && !["site_manager", "site_staff"].includes(user.role) && (
            <button
              className="btn btn-sm"
              style={{ background: "#eef2ff", color: "#4338ca", border: "1px solid #c7d2fe" }}
              onClick={onHandover}
              title="퇴사 시 담당 사업장을 후임자에게 넘기고 이 계정은 비활성 처리합니다."
            >
              <Icon name="users" size={12} /> 담당자 교체
            </button>
          )}
          <div style={{flex: 1}} />
          {/* 최초 로그인 상태로 되돌리기: 시스템 관리자만, 본인과 다른 시스템 관리자 계정 제외 */}
          {onResetInitial && !isSelf && user.role !== "admin" && (
            <button className="btn btn-secondary btn-sm" onClick={onResetInitial} title="초기 비밀번호로 바꾸고 다음 로그인 때 비밀번호 설정 화면을 띄웁니다.">
              <Icon name="refresh" size={12} /> 최초 로그인 상태로 되돌리기
            </button>
          )}
          {/* 임시 비밀번호 재발급 */}
          {onResetPassword && (
            <button className="btn btn-secondary btn-sm" onClick={onResetPassword} title="임시 비밀번호를 발급합니다.">
              <Icon name="key" size={12} /> 🔑 임시 비번 재발급
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={onEditAll}>
            <Icon name="edit" size={12} /> ✏️ 전체 정보 편집
          </button>
          <button className="btn btn-secondary btn-sm" onClick={onEditPerm}>
            <Icon name="shield" size={12} /> 권한 편집
          </button>
          {user.status === "dormant" && (
            <button className="btn btn-sm" style={{background: "var(--success)", color: "#fff"}} onClick={() => onSetStatus("active")}>
              <Icon name="unlock" size={12} /> 휴면 해제
            </button>
          )}
          {!isSelf && (user.status !== "inactive" ? (
            <button className="btn btn-danger btn-sm" onClick={() => onSetStatus("inactive")}>
              <Icon name="lock" size={12} /> 강제 비활성화
            </button>
          ) : (
            <button className="btn btn-sm" style={{background: "var(--success)", color: "#fff"}} onClick={() => onSetStatus("active")}>
              <Icon name="unlock" size={12} /> 활성화
            </button>
          ))}
          {isSelf && (
            <span className="meta" style={{ fontSize: 11, color: "var(--fg-3)", marginLeft: 6 }}>
              본인 계정은 상태 변경/삭제할 수 없습니다.
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── 담당자 교체(인수인계) 모달 ───
//   후임자 후보 = 같은 본부(부서) + 활성 + 윗사람(관리자·안전·팀장)·현장·팀공용계정 제외
const HandoverModal = ({ outgoing, allUsers, onClose, onConfirm }) => {
  const [successorId, setSuccessorId] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const norm = (v) => String(v || "").replace(/\s+/g, "").toLowerCase();
  // 후임 후보 = '사업 담당자' + 같은 본부(부서) + 활성. (팀장·관리자 등 윗사람, 현장·팀공용 자동 제외)
  const sameDept = (u) => {
    if (outgoing.hqId != null && u.hqId != null) return String(u.hqId) === String(outgoing.hqId);
    return !!norm(u.dept) && norm(window.WV_deptTeam(u)) === norm(window.WV_deptTeam(outgoing));  // hqId 없으면 부서명으로
  };
  const candidates = (allUsers || []).filter(u =>
    String(u.id) !== String(outgoing.id) &&
    u.status === "active" &&
    u.role === "biz_manager" &&
    sameDept(u)
  );

  const siteCount = String(outgoing.siteIds || "").split(",").map(s => s.trim()).filter(Boolean).length;
  const deptLabel = window.WV_deptTeam(outgoing) || "(부서 미지정)";

  const confirm = async () => {
    if (!successorId) return;
    setBusy(true);
    await onConfirm(successorId);
    setBusy(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>담당자 교체 (인수인계)</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ padding: "12px 14px", background: "var(--bg-sunk)", borderRadius: "var(--r-md)", fontSize: 13, lineHeight: 1.6 }}>
            <div><b>퇴사(교체 대상)</b> · {outgoing.name || outgoing.email}</div>
            <div className="meta">{deptLabel} · 담당 사업장 <b>{siteCount}곳</b></div>
          </div>

          <div className="field">
            <label className="field-label">후임자 (같은 부서의 사업 담당자만 표시)</label>
            <select className="field-input" value={successorId} onChange={e => setSuccessorId(e.target.value)}>
              <option value="">후임자를 선택하세요</option>
              {candidates.map(u => (
                <option key={u.id} value={u.id}>{u.name}{u.position ? ` · ${u.position}` : ""}</option>
              ))}
            </select>
            {candidates.length === 0 && (
              <div className="meta" style={{ marginTop: 6, color: "var(--danger)" }}>
                같은 부서에 지정 가능한 '사업 담당자'가 없습니다. 후임자 계정을 먼저 만들어 주세요.
              </div>
            )}
          </div>

          <div style={{ fontSize: 12.5, color: "var(--fg-3)", lineHeight: 1.7, background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "var(--r-md)", padding: "10px 12px" }}>
            교체하면 이렇게 됩니다.<br />
            · 담당 사업장 {siteCount}곳이 후임자에게 모두 넘어갑니다.<br />
            · 과거 작성·제출 서류는 사업장에 그대로 남아 후임자가 조회할 수 있습니다(작성자 이름은 보존).<br />
            · 퇴사자 계정은 삭제하지 않고 <b>비활성</b>(로그인 차단) 처리됩니다.
          </div>
        </div>
        <div className="modal-ft" style={{ gap: 8 }}>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>취소</button>
          <div style={{ flex: 1 }} />
          <button
            className="btn btn-primary btn-sm"
            disabled={!successorId || busy}
            onClick={confirm}
          >
            {busy ? "교체 중…" : "교체 실행"}
          </button>
        </div>
      </div>
    </div>
  );
};

const InviteForm = ({ onSave, onCancel, roles, depts, currentUser }) => {
  const [form, setForm] = React.useState({
    name: "", email: "", password: "",
    dept: "", role: "safety",
    hqId: "", siteIds: "", position: "",
    status: "active"
  });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [hqs, setHQs] = React.useState([]);
  const [sites, setSites] = React.useState([]);
  const update = (k, v) => setForm(s => ({ ...s, [k]: v }));

  // 계정 유형: "individual"(개인=관리자/안전관리자) / "team"(팀 공용계정) / "site"(현장대리인)
  const [mode, setMode] = React.useState("individual");
  // 개인 계정 = 관리자·대표자·안전보건관리책임자·안전관리자·팀장·사업 담당자·열람 전용
  const individualRoleIds = ["admin", "ceo", "hs_chief", "safety", "manager", "biz_manager", "staff", "exec", "edu", "viewer"];
  const teamRoleIds = ["team"];                     // 팀 공용(본부 공용계정) = team 단일 역할
  const siteRoleIds = ["site_manager"];             // 현장대리인
  const individualRoles = roles.filter(r => individualRoleIds.includes(r.id));
  const teamRoles = roles.filter(r => teamRoleIds.includes(r.id));
  const siteRoles = roles.filter(r => siteRoleIds.includes(r.id));
  const chooseMode = (m) => {
    setMode(m);
    // 유형에 맞는 기본 역할로 자동 정렬
    if (m === "team" && !teamRoleIds.includes(form.role)) update("role", "team");
    else if (m === "site" && !siteRoleIds.includes(form.role)) update("role", "site_manager");
    else if (m === "individual" && !individualRoleIds.includes(form.role)) update("role", "safety");
  };

  React.useEffect(() => {
    // 본인 권한 안에서만 본부/사업장 표시
    if (window.WV_API?.getHQs) {
      window.WV_API.getHQs().then(d => {
        const all = Array.isArray(d) ? d : [];
        setHQs(window.WV_PERMS?.filterHQsForUser(all, currentUser) || all);
      });
    }
    if (window.WV_API?.getSites) {
      Promise.all([window.WV_API.getSites(), window.WV_API.getHQs()])
        .then(([siteData, hqData]) => {
          const allSites = Array.isArray(siteData) ? siteData : [];
          const allHQs = Array.isArray(hqData) ? hqData : [];
          // 본인이 담당하는 사업장만 등록 가능
          setSites(window.WV_PERMS?.filterSitesByAssignment(allSites, currentUser, allHQs) || allSites);
        });
    }
  }, [currentUser]);

  const sitesInHQ = React.useMemo(() => {
    if (!form.hqId) return [];
    return sites.filter(s => String(s.hqId) === String(form.hqId));
  }, [sites, form.hqId]);

  const selectedSiteIds = React.useMemo(() => {
    return String(form.siteIds || "").split(",").map(s => s.trim()).filter(Boolean);
  }, [form.siteIds]);

  const toggleSite = (siteId) => {
    const id = String(siteId);
    const set = new Set(selectedSiteIds);
    if (set.has(id)) set.delete(id); else set.add(id);
    update("siteIds", Array.from(set).join(","));
  };

  // 현장대리인(현장계정): 사업장 = 계정과 1:1. 사업장을 고르면 이름·본부가 자동 설정됨.
  const isSiteRole = form.role === "site_manager" || form.role === "site_staff";
  const selectSiteAccount = (s) => {
    setForm(f => ({
      ...f,
      siteIds: String(s.id),
      hqId: s.hqId || f.hqId || "",
      name: s.사업장명 || s.name || "",   // 이름 = 사업장명 자동
    }));
  };

  // 본부 1개만 접근 가능하면 자동 선택 (UX)
  React.useEffect(() => {
    if (hqs.length === 1 && !form.hqId) update("hqId", hqs[0].id);
  }, [hqs]);

  const handleSave = async () => {
    if (!form.name.trim()) { setError("이름을 입력해주세요."); return; }
    if (!form.email.trim()) { setError("아이디를 입력해주세요."); return; }
    if (!form.password.trim()) { setError("초기 비밀번호를 입력해주세요."); return; }
    if (isSiteRole && selectedSiteIds.length === 0) { setError("담당 사업장을 선택해주세요."); return; }
    setSaving(true); setError("");
    try {
      const result = await window.WV_API.addUser({
        name: form.name, email: form.email, password: form.password,
        dept: form.dept, role: form.role, status: "active",
        hqId: form.hqId || null, siteIds: form.siteIds || "",
        position: form.position,
        joinedAt: new Date().toISOString(),
      });
      if (result && !result.error) {
        onSave({ ...form, id: result.user?.id || new Date().getTime().toString() });
      } else {
        setError("저장 실패: " + (result?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      setError("서버 연결 실패.");
    }
    setSaving(false);
  };

  return (
    <>
      {error && <div style={{ color: "var(--danger)", fontSize: 13, marginBottom: 12, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>{error}</div>}

      {/* 계정 유형 선택: 개인 / 현장대리인 (팀 공용은 개인 계정 권장으로 숨김) */}
      <div className="field">
        <label className="field-label">계정 유형</label>
        <div style={{ display: "flex", gap: 6 }}>
          {[["individual", "👤 개인"], ["site", "🦺 현장대리인"]].map(([m, label]) => (
            <button key={m} type="button" onClick={() => chooseMode(m)}
              style={{
                flex: 1, padding: "9px 6px", borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: "pointer",
                border: mode === m ? "1.5px solid var(--primary)" : "1px solid var(--line)",
                background: mode === m ? "var(--primary-soft)" : "var(--bg-elev)",
                color: mode === m ? "var(--primary)" : "var(--fg-2)",
              }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {mode === "team" && (
        <div style={{ fontSize: 12, lineHeight: 1.6, color: "var(--fg-2)", background: "var(--bg-sunk)", borderRadius: 8, padding: "10px 12px", marginBottom: 12 }}>
          여러 명이 공유하는 <b>팀원 계정</b>입니다. 사업장은 <b>사업장 관리</b>에서 추가하면 이 계정에 자동으로 연결됩니다. 같은 계정으로 <b>동시 접속</b>도 가능합니다.
        </div>
      )}

      <div className="field">
        <label className="field-label">
          {isSiteRole ? "이름 (사업장명 자동)" : (mode === "team" ? "팀 이름 *" : "이름 *")}
        </label>
        {isSiteRole ? (
          <input className="field-input" readOnly value={form.name}
            placeholder="아래에서 사업장을 선택하면 자동 입력됩니다"
            style={{ background: "var(--bg-sunk)", color: "var(--fg-2)", cursor: "not-allowed" }} />
        ) : (
          <input className="field-input" placeholder={mode === "team" ? "예: CRM운영1팀" : "홍길동"} value={form.name} onChange={e => update("name", e.target.value)} />
        )}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div className="field">
          <label className="field-label">아이디 *</label>
          <input className="field-input" placeholder="예: kim01" value={form.email} onChange={e => update("email", e.target.value)} />
        </div>
        <div className="field">
          <label className="field-label">초기 비밀번호 *</label>
          <input className="field-input" type="text" placeholder="설정" value={form.password} onChange={e => update("password", e.target.value)} />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div className="field">
          <label className="field-label">{mode === "team" ? "역할 (팀원)" : mode === "site" ? "권한 (현장대리인)" : "권한"}</label>
          <KSelect value={form.role} onChange={v => update("role", v)} disabled={mode === "site"}
            options={(mode === "team" ? teamRoles : mode === "site" ? siteRoles : individualRoles).map(r => ({ value: String(r.id), label: `${r.name} · ${r.desc}` }))} />
        </div>
        <div className="field">
          <label className="field-label">부서</label>
          <input className="field-input" placeholder="예: 안전팀, 현장1팀"
            value={form.dept} onChange={e => update("dept", e.target.value)} />
        </div>
      </div>

      {/* 소속 본부 */}
      <div className="field">
        <label className="field-label">소속 본부{isSiteRole ? " *" : ""}</label>
        <KSelect value={form.hqId || ""} placeholder="본부 선택"
          onChange={v => setForm(f => ({ ...f, hqId: v, ...(isSiteRole ? { siteIds: "", name: "" } : {}) }))}
          options={[{ value: "", label: "본부 선택" }, ...hqs.map(h => ({ value: String(h.id), label: h.name }))]} />
      </div>

      {/* 현장대리인: 본부 선택 후 그 본부의 사업장을 단일 선택 (이름 자동) */}
      {isSiteRole && (
        <div className="field">
          <label className="field-label">
            담당 사업장 *
            <span style={{ fontSize: 11, fontWeight: 400, color: "var(--fg-3)", marginLeft: 6 }}>
              선택하면 계정 이름이 사업장명으로 자동 설정됩니다
            </span>
          </label>
          {!form.hqId ? (
            <div style={{ padding: 14, textAlign: "center", color: "var(--fg-3)", fontSize: 12, background: "var(--bg-sunk)", borderRadius: 8 }}>
              ⬆ 먼저 소속 본부를 선택해주세요
            </div>
          ) : sitesInHQ.length === 0 ? (
            <div style={{ padding: 14, textAlign: "center", color: "var(--fg-3)", fontSize: 12, background: "var(--bg-sunk)", borderRadius: 8 }}>
              이 본부에 등록 가능한 사업장이 없습니다. 먼저 사업장 관리에서 사업장을 등록하세요.
            </div>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: 10, background: "var(--bg-sunk)", borderRadius: 8, maxHeight: 220, overflowY: "auto" }}>
              {sitesInHQ.map(s => {
                const selected = selectedSiteIds.length === 1 && selectedSiteIds[0] === String(s.id);
                return (
                  <button key={s.id} type="button" onClick={() => selectSiteAccount(s)}
                    style={{
                      padding: "5px 10px", borderRadius: 6, fontSize: 12, fontWeight: 600,
                      border: selected ? "1.5px solid var(--primary)" : "1px solid var(--line)",
                      background: selected ? "var(--primary-soft)" : "var(--bg-elev)",
                      color: selected ? "var(--primary)" : "var(--fg-2)", cursor: "pointer",
                    }}>
                    {selected && "✓ "}{s.사업장명 || s.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 담당 사업장 — 개인 계정만 본부 선택 후 다중 선택 (팀 공용은 사업장 관리에서 자동 연결) */}
      {!isSiteRole && mode !== "team" && form.hqId && (
        <div className="field">
          <label className="field-label">
            {mode === "team" ? "팀 관리 사업장" : "담당 사업장"}
            <span style={{ fontSize: 11, fontWeight: 400, color: "var(--fg-3)", marginLeft: 6 }}>
              ({selectedSiteIds.length}개 선택됨)
            </span>
          </label>
          {sitesInHQ.length === 0 ? (
            <div style={{ padding: 14, textAlign: "center", color: "var(--fg-3)", fontSize: 12, background: "var(--bg-sunk)", borderRadius: 8 }}>
              이 본부에 등록 가능한 사업장이 없습니다.
            </div>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: 10, background: "var(--bg-sunk)", borderRadius: 8 }}>
              {sitesInHQ.map(s => {
                const selected = selectedSiteIds.includes(String(s.id));
                return (
                  <button key={s.id} type="button" onClick={() => toggleSite(s.id)}
                    style={{
                      padding: "5px 10px", borderRadius: 6, fontSize: 12, fontWeight: 600,
                      border: selected ? "1.5px solid var(--primary)" : "1px solid var(--line)",
                      background: selected ? "var(--primary-soft)" : "var(--bg-elev)",
                      color: selected ? "var(--primary)" : "var(--fg-2)", cursor: "pointer",
                    }}>
                    {selected && "✓ "}{s.사업장명 || s.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="modal-ft">
        <button className="btn btn-secondary" onClick={onCancel}>취소</button>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> 계정 추가</>}
        </button>
      </div>
    </>
  );
};

Object.assign(window, { ManageUsersView, AccountDetailModal, EditUserModal, InviteForm });

// InviteForm 업그레이드 버전 (사업장 선택 포함)
const InviteFormV2 = ({ onSave, onCancel, roles, sites = [], currentUserRole = "admin", currentUserSiteIds = [] }) => {
  const [form, setForm] = React.useState({
    name: "", email: "", password: "", dept: "", role: "site_staff", siteIds: "", status: "active"
  });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const update = (k, v) => setForm(s => ({ ...s, [k]: v }));

  const allowedRoles = roles.filter(r => {
    if (["admin", "safety", "ceo", "hs_chief"].includes(currentUserRole)) return true;
    if (["manager", "team", "staff", "biz_manager"].includes(currentUserRole)) return ["site_manager", "site_staff"].includes(r.id);
    if (currentUserRole === "site_manager") return r.id === "site_staff";
    return false;
  });

  const allowedSites = sites.filter(s => {
    if (["admin", "safety", "ceo", "hs_chief"].includes(currentUserRole)) return true;
    return currentUserSiteIds.includes(String(s.id));
  });

  const handleSave = async () => {
    if (!form.name.trim()) { setError("이름을 입력해주세요."); return; }
    if (!form.email.trim()) { setError("아이디를 입력해주세요."); return; }
    if (!form.password.trim()) { setError("초기 비밀번호를 입력해주세요."); return; }
    setSaving(true); setError("");
    try {
      const result = await window.WV_API.addUser({
        name: form.name, email: form.email, password: form.password,
        dept: form.dept, role: form.role, status: "active",
        siteIds: form.siteIds,
        joinedAt: new Date().toISOString(),
      });
      if (result && !result.error) {
        onSave({ ...form, id: new Date().getTime().toString() });
      } else {
        setError("저장 실패: " + (result?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      setError("서버 연결 실패.");
    }
    setSaving(false);
  };

  return (
    <>
      {error && <div style={{ color: "var(--danger)", fontSize: 13, marginBottom: 12 }}>{error}</div>}
      <div className="field">
        <label className="field-label">이름</label>
        <input className="field-input" placeholder="홍길동" value={form.name} onChange={e => update("name", e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label">아이디 (로그인 ID)</label>
        <input className="field-input" placeholder="예: admin, manager1" value={form.email} onChange={e => update("email", e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label">초기 비밀번호</label>
        <input className="field-input" type="password" placeholder="초기 비밀번호 설정" value={form.password} onChange={e => update("password", e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label">부서</label>
        <input className="field-input" placeholder="부서명 입력" value={form.dept} onChange={e => update("dept", e.target.value)} />
      </div>
      <div className="field">
        <label className="field-label">권한</label>
        <KSelect value={form.role} onChange={v => update("role", v)}
          options={allowedRoles.map(r => ({ value: String(r.id), label: `${r.name} · ${r.desc}` }))} />
      </div>
      <div className="field">
        <label className="field-label">담당 사업장</label>
        <KSelect searchable value={form.siteIds} onChange={v => update("siteIds", v)} placeholder="사업장 선택"
          options={[{ value: "", label: "사업장 선택" }, ...allowedSites.map(s => ({ value: String(s.id), label: s["사업장명"] }))]} />
      </div>
      <div className="modal-ft">
        <button className="btn btn-secondary" onClick={onCancel}>취소</button>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> 계정 추가</>}
        </button>
      </div>
    </>
  );
};

Object.assign(window, { InviteFormV2 });
