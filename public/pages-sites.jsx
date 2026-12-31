// 윌앤비전 - 사업장 관리 (본부 → 사업장 구조)

const REGIONS = ["서울", "경기", "인천", "충남", "충북", "강원", "경남", "경북", "전남", "전북", "부산", "대구", "대전", "광주", "울산", "세종", "제주", "기타"];

// 주소의 시/도를 읽어 지역(REGIONS) 자동 매칭. 주소 첫 토큰(시·도)만 검사.
const REGION_RULES = [
  ["서울", "서울"], ["경기", "경기"], ["인천", "인천"],
  ["충청남", "충남"], ["충남", "충남"], ["충청북", "충북"], ["충북", "충북"],
  ["강원", "강원"],
  ["경상남", "경남"], ["경남", "경남"], ["경상북", "경북"], ["경북", "경북"],
  ["전라남", "전남"], ["전남", "전남"], ["전라북", "전북"], ["전북", "전북"],
  ["부산", "부산"], ["대구", "대구"], ["대전", "대전"], ["광주", "광주"],
  ["울산", "울산"], ["세종", "세종"], ["제주", "제주"],
];
function regionFromAddress(addr) {
  const s = String(addr || "").trim();
  if (!s) return "";
  const head = s.split(/\s+/)[0];               // 시/도 토큰
  for (const [kw, label] of REGION_RULES) {
    if (head.includes(kw)) return label;
  }
  return "기타";
}

// 파견 사업장 여부 (계약형태에 '파견' 포함)
const isDispatchSite = (s) => String((s && s["계약형태"]) || "").includes("파견");

// 본부별 색상 (UI 구분용)
const HQ_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#06b6d4", "#84cc16", "#ec4899"];
const colorForHQ = (idx) => HQ_COLORS[idx % HQ_COLORS.length];

// 사업장 계약 만료 상태 계산
// 첫화면의 '오늘 날짜'(D.today = 로컬/한국시간 자정 기준, 일 단위)와 동일한 기준으로 판정.
// 반환: null(무기한) | { state:"expired"|"soon"|"ok", days, dateStr }
//   days = 종료일까지 남은 일수(0 = 오늘 만료, 음수 = 이미 만료)
function getExpiryStatus(site) {
  const raw = site && (site.expiresAt || site["expiresAt"]);
  if (!raw) return null;
  const dateStr = String(raw).slice(0, 10);
  const end = new Date(dateStr + "T00:00:00");   // 로컬(한국시간) 자정
  if (isNaN(end.getTime())) return null;
  const today = (window.WV_DATA && window.WV_DATA.today) ? new Date(window.WV_DATA.today) : new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((end - today) / 86400000);
  const state = days < 0 ? "expired" : (days <= 30 ? "soon" : "ok");
  return { state, days, dateStr };
}
// 만료 상태 배지 (그리드/표 공용)
function ExpiryBadge({ site }) {
  const st = getExpiryStatus(site);
  if (!st) return null;
  if (st.state === "expired") {
    return <span className="chip chip-rejected" style={{ fontSize: 10 }}><span className="chip-dot" /> 계약만료</span>;
  }
  if (st.state === "soon") {
    return <span className="chip" style={{ fontSize: 10, background: "#fff7ed", color: "#c2410c", border: "1px solid #fed7aa" }}>
      <span className="chip-dot" style={{ background: "#f97316" }} /> {st.days === 0 ? "오늘 만료" : `만료 ${st.days}일전`}
    </span>;
  }
  return null;
}

// 권한별 사업장 관리 권한 결정
// admin / safety → 본부 추가/모든 본부 사업장 추가·수정·삭제
// manager / staff → 본인 본부 안 사업장 추가·수정 (본부/삭제 불가)
// site_manager / site_staff (현장대리인) → 본인 담당 사업장 정보만 수정
function canManageHQ(role) {
  return ["admin", "safety", "ceo", "hs_chief"].includes(role);
}
function isSiteAgent(role) {
  // 현장대리인 (site_manager = site_staff 통합)
  return role === "site_manager" || role === "site_staff";
}
// 사업장 추가 권한 (본부 안에 신규 사업장 등록)
function canAddSite(role) {
  return ["admin", "safety", "manager", "team", "staff", "biz_manager"].includes(role);
}
// 사업장 수정 권한 — 본부 안의 사업장 수정 가능 여부
function canManageSite(role, userHQs, targetHQ) {
  if (["admin", "safety", "ceo", "hs_chief"].includes(role)) return true;
  if (["manager", "team", "staff", "biz_manager"].includes(role)) return userHQs.includes(String(targetHQ));
  if (isSiteAgent(role)) return userHQs.includes(String(targetHQ));   // 본인 사업장만 수정
  return false;
}
// 사업장 삭제 권한 — admin/safety만 가능 (실수 방지)
function canDeleteSite(role) {
  return ["admin", "safety", "ceo", "hs_chief"].includes(role);
}

const ManageSitesView = ({ onNav, currentUser, role, onUserRefresh }) => {
  const [sites, setSites] = React.useState([]);
  const [hqs, setHQs] = React.useState([]);
  const [users, setUsers] = React.useState([]); // 담당자 선택용
  const [loading, setLoading] = React.useState(true);
  const [adding, setAdding] = React.useState(false);            // 사업장 추가 모달
  const [editing, setEditing] = React.useState(null);          // 사업장 수정 모달
  const [hqAdding, setHQAdding] = React.useState(false);       // 본부 추가 모달
  const [hqEditing, setHQEditing] = React.useState(null);      // 본부 수정 모달
  const [search, setSearch] = React.useState("");
  const [regionFilter, setRegionFilter] = React.useState("전체");
  const [contractFilter, setContractFilter] = React.useState("전체"); // 전체 | 파견제외 | 파견만
  const [statusFilter, setStatusFilter] = React.useState("운영중");   // 운영중(기본) | 종료 | 전체
  const [hqFilter, setHQFilter] = React.useState("전체");
  const [view, setView] = React.useState("grouped");           // grouped | flat
  const [addingForHQ, setAddingForHQ] = React.useState(null);  // 본부 카드에서 + 클릭 시 미리 hqId 설정
  const [bulkOpen, setBulkOpen] = React.useState(false);       // 엑셀 일괄 등록 모달
  const [cleanupOpen, setCleanupOpen] = React.useState(false); // 사업장명 정리 모달
  // 공용계정(팀)에서 "나는 누구" 담당자 선택 — 기기별 저장(WV_ACTOR 재사용: 문서 작성자명과도 연동)
  const [myAgent, setMyAgent] = React.useState(() => (window.WV_ACTOR ? window.WV_ACTOR.getStored(currentUser) : "") || "");

  // 본인 본부 목록 — 공통 권한 헬퍼 사용 (admin/safety는 전체)
  const userHQs = React.useMemo(() => {
    return window.WV_PERMS?.getAccessibleHQIds(currentUser, hqs) || [];
  }, [currentUser, hqs]);
  const isCrossHQ = window.WV_PERMS?.isCrossHQ(currentUser);

  const userIsSiteAgent = isSiteAgent(role);
  const isAdmin = ["admin", "safety", "ceo", "hs_chief"].includes(role);
  // staff/manager: 본부 전체 사업장 보이지만 본인 담당은 별도 섹션으로 강조
  const isStaffOrManager = ["team", "staff", "manager", "biz_manager"].includes(role);
  // 본부 공용계정(팀 공용)만 '담당자 선택'(여러 명이 함께 쓰는 계정에서 본인 이름 고르기)을 씀
  const isTeamShared = role === "team";

  // 사업장 + 본부 + 사용자 목록 로드 (사용자는 담당자 선택용)
  const reloadAll = React.useCallback(() => {
    Promise.allSettled([
      window.WV_API.getSites(),
      window.WV_API.getHQs(),
      window.WV_API.getUsers ? window.WV_API.getUsers() : Promise.resolve([]),
    ]).then(([siteRes, hqRes, userRes]) => {
      const siteData = siteRes.status === "fulfilled" ? siteRes.value : null;
      const hqData = hqRes.status === "fulfilled" ? hqRes.value : null;
      const userData = userRes.status === "fulfilled" ? userRes.value : null;
      const allSites = Array.isArray(siteData) ? siteData : [];
      const allHQs = Array.isArray(hqData) ? hqData : [];
      const allUsers = Array.isArray(userData) ? userData : (userData?.users || []);
      // ⚡ 권한 필터링
      const filteredHQs = window.WV_PERMS?.filterHQsForUser(allHQs, currentUser) || allHQs;
      // 현장대리인은 본인 담당 사업장만, 그 외는 본인 본부 전체 사업장
      const filteredSites = userIsSiteAgent
        ? (window.WV_PERMS?.filterSitesByAssignment(allSites, currentUser, allHQs) || [])
        : (window.WV_PERMS?.filterSitesForUser(allSites, currentUser, allHQs) || allSites);
      if (siteData !== null) setSites(filteredSites);
      if (hqData !== null) setHQs(filteredHQs);
      if (userData !== null) setUsers(allUsers);
      setLoading(false);
      // 본부 로드 실패 시 1회 재시도
      if (hqRes.status === "rejected") {
        window.WV_API._hqCache = null;
        window.WV_API.getHQs().then(retry => {
          const retryHQs = Array.isArray(retry) ? retry : [];
          setHQs(window.WV_PERMS?.filterHQsForUser(retryHQs, currentUser) || retryHQs);
        }).catch(() => {});
      }
    });
  }, [currentUser, userIsSiteAgent]);

  React.useEffect(() => { reloadAll(); }, [reloadAll]);

  // 내 담당 사업장 ID (staff/manager 화면 상단 강조용)
  const mySiteIds = React.useMemo(() => {
    if (!isStaffOrManager) return new Set();
    const ids = window.WV_PERMS?.getAccessibleSiteIds(currentUser, sites, hqs) || [];
    // getAccessibleSiteIds는 본부 전체 반환할 수도 있으므로 siteIds 명시된 것만
    const explicit = window.WV_PERMS?.parseSiteIds(currentUser) || [];
    return new Set(explicit);
  }, [currentUser, sites, hqs, isStaffOrManager]);
  // 이 계정이 볼 수 있는 사업장들의 '담당자명' 목록(빈도순) — 공용계정 담당자 선택 블록용
  const agentNames = React.useMemo(() => {
    const m = new Map();
    sites.forEach(s => { const n = (s.담당자 || "").trim(); if (n) m.set(n, (m.get(n) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
  }, [sites]);
  // 내 담당 사업장:
  //  · 공용계정(담당자명이 존재)이면 → 선택한 담당자의 사업장만(미선택 시 빈 목록 → 이름 먼저 선택 유도)
  //  · 그 외(담당자명 없음)면 → 기존처럼 계정에 지정된 siteIds 기준
  const mySites = React.useMemo(() => {
    if (isTeamShared && agentNames.length > 0) {
      return myAgent ? sites.filter(s => (s.담당자 || "").trim() === myAgent) : [];
    }
    // 계정에 지정된 사업장 + 사업장 '담당자' 칸에 내 이름이 적힌 곳
    const nm = (v) => String(v || "").replace(/\s/g, "");
    const me = nm(currentUser && currentUser.name);
    return sites.filter(s => mySiteIds.has(String(s.id)) ||
      (!!me && String(s.담당자 || "").split(/[,·\/]/).map(nm).includes(me)));
  }, [sites, mySiteIds, isTeamShared, agentNames, myAgent, currentUser]);
  const myIdSet = React.useMemo(() => new Set(mySites.map(s => String(s.id))), [mySites]);
  const otherSites = React.useMemo(
    () => sites.filter(s => !myIdSet.has(String(s.id))),
    [sites, myIdSet]
  );

  const boxHQs = React.useMemo(() => window.WV_siteHQs(hqs, sites), [hqs, sites]);   // 사업장이 없는 IT사업본부는 뺀다(소유자 요청)
  // 본부별 사업장 묶음
  const sitesByHQ = React.useMemo(() => {
    const map = {};
    hqs.forEach(h => { map[h.id] = []; });
    map["_none"] = [];   // 본부 미지정 그룹
    sites.forEach(s => {
      const key = s.hqId ? s.hqId : "_none";
      if (!map[key]) map[key] = [];
      map[key].push(s);
    });
    return map;
  }, [sites, hqs]);

  const matchContractFilter = (s) =>
    contractFilter === "전체" || (contractFilter === "파견만" ? isDispatchSite(s) : !isDispatchSite(s));
  // 종료(inactive) 여부 — 상태 필터 공용
  const isEndedSite = (s) => { const v = s["상태"]; return v === "inactive" || v === "종료"; };
  const matchStatusFilter = (s) =>
    statusFilter === "전체" || (statusFilter === "종료" ? isEndedSite(s) : !isEndedSite(s));

  const filtered = sites.filter(s => {
    const matchRegion = regionFilter === "전체" || (s["지역"] || regionFromAddress(s["주소"])) === regionFilter;
    const matchHQ = hqFilter === "전체" || String(s.hqId) === String(hqFilter);
    const matchSearch = !search || s["사업장명"]?.includes(search) || s["담당자"]?.includes(search) || s["계약형태"]?.includes(search);
    return matchRegion && matchHQ && matchSearch && matchContractFilter(s) && matchStatusFilter(s);
  });

  // 현재 사업장 목록 → 엑셀 내보내기 (담당자 매칭 파일). 일괄등록과 동일한 열 이름 사용 → 되읽기 호환.
  const handleExportXlsx = () => {
    try {
      if (typeof XLSX === "undefined") { alert("엑셀 모듈이 아직 로드되지 않았습니다. 새로고침 후 다시 시도해주세요."); return; }
      const hqNameOf = (s) => (hqs.find(h => String(h.id) === String(s.hqId))?.name) || "";
      const statusText = (v) => (v === "active" || v === "운영중" ? "운영중" : v === "inactive" || v === "종료" ? "종료" : (v || ""));
      // 정렬: 본부 → 사업장명
      const list = [...sites].sort((a, b) =>
        (hqNameOf(a)).localeCompare(hqNameOf(b), "ko") ||
        String(a.사업장명 || a.name || "").localeCompare(String(b.사업장명 || b.name || ""), "ko"));
      const rowsOut = list.map((s, i) => ({
        ID: s.id,
        연번: i + 1,
        본부: hqNameOf(s),
        사업장명: s.사업장명 || s.name || "",
        담당자: s.담당자 || "",
        계약형태: s.계약형태 || "",
        업무내용: s.업무내용 || s.workType || "",
        구분: s.구분 || s.orgType || "",
        사업개시번호: s.사업개시번호 || s.openNo || "",
        사업장관리번호: s.사업장관리번호 || s.mgmtNo || "",
        "근무 인원": s.staffCount ?? "",
        계약시작일: s.startAt || "",
        지역: s.지역 || regionFromAddress(s.주소) || "",
        전화번호: s.전화번호 || "",
        상태: statusText(s.상태),
        주소: s.주소 || "",
      }));
      window.WV_xlsx(rowsOut, "사업장 담당자", "사업장_담당자",
        [{ wch: 6 }, { wch: 6 }, { wch: 18 }, { wch: 28 }, { wch: 10 }, { wch: 10 }, { wch: 14 }, { wch: 8 }, { wch: 16 }, { wch: 16 }, { wch: 9 }, { wch: 12 }, { wch: 8 }, { wch: 15 }, { wch: 8 }, { wch: 40 }]);
    } catch (e) {
      alert("내보내기 중 오류: " + (e.message || ""));
    }
  };

  // 사업장 삭제
  const handleDeleteSite = async (s) => {
    if (!window.confirm(`사업장 [${s.사업장명}]을 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`)) return;
    try {
      const res = await window.WV_API.deleteSite(s.id);
      if (res && res.success) {
        setSites(prev => prev.filter(x => x.id !== s.id));
      } else {
        alert("삭제 실패: " + (res?.error || "다시 시도해주세요."));
      }
    } catch (e) {
      alert("서버 연결 실패: " + (e.message || ""));
    }
  };

  // 본부 삭제
  const handleDeleteHQ = async (h) => {
    if (!window.confirm(`본부 [${h.name}]을 삭제하시겠습니까?\n해당 본부에 소속된 사업장이 있다면 삭제할 수 없습니다.`)) return;
    try {
      const res = await window.WV_API.deleteHQ(h.id);
      if (res && res.success) {
        setHQs(prev => prev.filter(x => x.id !== h.id));
      } else {
        alert(res?.error || "삭제 실패");
      }
    } catch (e) {
      alert("서버 연결 실패: " + (e.message || ""));
    }
  };

  return (
    <div className="content">
      <div className="content-hd">
        <div>
          <h1 className="content-title">{userIsSiteAgent ? "내 사업장 정보" : "사업장 관리"}</h1>
          <div className="content-sub">
            {userIsSiteAgent
              ? "본인 담당 사업장 정보를 확인하고 수정합니다."
              : "본부별로 사업장을 등록하고 담당자를 연결합니다."}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {/* 본부 추가 / 사업장 추가 — 현장대리인에게는 숨김 (본인 사업장 수정만 가능) */}
          {!userIsSiteAgent && canManageHQ(role) && (
            <button className="btn btn-secondary" onClick={() => setHQAdding(true)}>
              <Icon name="building" size={14} /> 본부 추가
            </button>
          )}
          {!userIsSiteAgent && canManageHQ(role) && (
            <button className="btn btn-secondary" onClick={() => setBulkOpen(true)} title="엑셀 파일로 여러 사업장을 한 번에 등록">
              <Icon name="upload" size={14} /> 엑셀 일괄 등록
            </button>
          )}
          {!userIsSiteAgent && (
            <button className="btn btn-secondary" onClick={handleExportXlsx} title="현재 사업장 목록 + 담당자를 엑셀 파일로 내려받기">
              <Icon name="download" size={14} /> 엑셀 내려받기
            </button>
          )}
          {!userIsSiteAgent && canManageHQ(role) && (
            <button className="btn btn-secondary" onClick={() => setCleanupOpen(true)} title="사업장명 뒤 (HR)(FM)(대구) 등 접미사 일괄 정리">
              <Icon name="edit" size={14} /> 사업장명 정리
            </button>
          )}
          {!userIsSiteAgent && canAddSite(role) && (
            <button className="btn btn-primary" onClick={() => { setAddingForHQ(null); setAdding(true); }}>
              <Icon name="plus" size={14} /> 사업장 추가
            </button>
          )}
        </div>
      </div>

      {/* 통계 — 현장대리인에게는 숨김 (본인 사업장만 보면 됨) */}
      {!loading && !userIsSiteAgent && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 12, marginBottom: 20 }}>
          {[
            { label: "전체 본부", value: boxHQs.length, color: "var(--primary)" },
            { label: "전체 사업장", value: sites.length, color: "var(--success)" },
            { label: "파견 외 (도급 등)", value: sites.filter(s => !isDispatchSite(s)).length, color: "var(--primary)" },
            { label: "파견", value: sites.filter(isDispatchSite).length, color: "var(--warning)" },
            { label: "운영중", value: sites.filter(s => s["상태"] === "active").length, color: "var(--success)" },
            { label: "본부 미지정", value: sites.filter(s => !s.hqId).length, color: "var(--fg-3)" },
            ...(window.WV_recentImport && window.WV_recentImport.created != null
              ? [{ label: "이번 급여기초 신규 등록(2024~)", value: window.WV_recentImport.created, color: "var(--primary)" }]
              : []),
          ].map(stat => (
            <div key={stat.label} className="card" style={{ padding: 16, textAlign: "center" }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: stat.color }}>{stat.value}</div>
              <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 4 }}>{stat.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* 필터 + 뷰 토글 — 현장대리인은 본인 사업장 1~몇개라서 필터 불필요 */}
      {!userIsSiteAgent && (() => { const flbl = { fontSize: 11, fontWeight: 600, color: "var(--fg-3)", marginBottom: 3, display: "block" };
      return (
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div style={{ width: 220 }}><span style={flbl}>검색</span>
          <input className="field-input" style={{ width: "100%" }}
            placeholder="사업장명, 담당자, 계약형태"
            value={search} onChange={e => setSearch(e.target.value)} /></div>
        <div style={{ width: 160 }}><span style={flbl}>본부</span><KSelect value={hqFilter} onChange={setHQFilter}
          options={[{ value: "전체", label: "전체 본부" }, ...boxHQs.map(h => ({ value: String(h.id), label: h.name }))]} /></div>
        <div style={{ width: 120 }}><span style={flbl}>지역</span><KSelect value={regionFilter} onChange={setRegionFilter}
          options={["전체", ...REGIONS]} /></div>
        <div style={{ width: 140 }} title="계약형태로 거르기"><span style={flbl}>계약형태</span><KSelect value={contractFilter} onChange={setContractFilter} options={[
          { value: "전체", label: "계약형태 전체" },
          { value: "파견제외", label: "파견 제외" },
          { value: "파견만", label: "파견만" },
        ]} /></div>
        <div style={{ width: 130 }} title="종료 사업장은 기본으로 숨겨집니다"><span style={flbl}>상태</span><KSelect value={statusFilter} onChange={setStatusFilter} options={[
          { value: "운영중", label: "운영중만" },
          { value: "종료", label: "종료만" },
          { value: "전체", label: "상태 전체" },
        ]} /></div>
        <div style={{ flex: 1 }} />
        <div style={{ display: "inline-flex", padding: 3, background: "var(--bg-sunk)", borderRadius: 6 }}>
          <button className={`btn btn-sm ${view === "grouped" ? "btn-primary" : "btn-ghost"}`}
            style={{ padding: "4px 12px" }}
            onClick={() => setView("grouped")}>본부별</button>
          <button className={`btn btn-sm ${view === "flat" ? "btn-primary" : "btn-ghost"}`}
            style={{ padding: "4px 12px" }}
            onClick={() => setView("flat")}>전체 목록</button>
        </div>
      </div>
      ); })()}

      {/* 로딩 */}
      {loading ? (
        <div style={{ textAlign: "center", padding: 60, color: "var(--fg-3)" }}>
          <span className="login-spinner" style={{ width: 32, height: 32 }} /> 불러오는 중...
        </div>
      ) : (
        <>
          {/* ─── staff/manager: 내 담당 사업장 강조 섹션 ─── */}
          {isStaffOrManager && (
            <div style={{ marginBottom: 28 }}>
              {/* 공용계정 담당자 선택 블록 — 본인 이름 클릭 시 담당 사업장만 모아 보임 */}
              {isTeamShared && agentNames.length > 0 && (
                <div style={{ marginBottom: 16, padding: "13px 15px", background: "var(--primary-soft)", border: "1px solid var(--line)", borderRadius: 10 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--fg-2)", marginBottom: 9 }}>
                    👤 담당자 선택
                    <span style={{ fontWeight: 500, color: "var(--fg-3)" }}> · 공용계정입니다. 본인 이름을 누르면 담당 사업장만 모아서 보여드려요.</span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {agentNames.map(([name, cnt]) => {
                      const on = myAgent === name;
                      return (
                        <button key={name}
                          onClick={() => { const v = on ? "" : name; setMyAgent(v); window.WV_ACTOR?.set(currentUser, v); }}
                          style={{ cursor: "pointer", fontSize: 13, fontWeight: 700, padding: "7px 14px", borderRadius: 999,
                            border: on ? "1.5px solid var(--primary)" : "1px solid var(--line)",
                            background: on ? "var(--primary)" : "var(--card-bg)", color: on ? "#fff" : "var(--fg-2)" }}>
                          {name} <span style={{ fontWeight: 500, opacity: 0.85 }}>{cnt}</span>{on ? " ✓" : ""}
                        </button>
                      );
                    })}
                    {myAgent && (
                      <button onClick={() => { setMyAgent(""); window.WV_ACTOR?.set(currentUser, ""); }}
                        style={{ cursor: "pointer", fontSize: 12.5, padding: "7px 12px", borderRadius: 999, border: "1px dashed var(--line)", background: "transparent", color: "var(--fg-3)" }}>
                        전체 보기 ✕
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 12 }}>
                <h2 style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.012em", margin: 0, color: "var(--primary)" }}>
                  ⭐ {myAgent ? `${myAgent} 담당 사업장` : "내 담당 사업장"}
                </h2>
                <span className="meta" style={{ fontSize: 12.5 }}>{mySites.length}개</span>
              </div>
              {mySites.length === 0 ? (
                <div className="card" style={{ padding: 24, textAlign: "center", color: "var(--fg-3)", border: "1px dashed var(--line)" }}>
                  <Icon name="building" size={24} /><br/>
                  {isTeamShared && agentNames.length > 0 && !myAgent ? (
                    <>
                      <div style={{ marginTop: 8, fontSize: 13 }}>위에서 <b>본인 이름</b>을 선택하면 담당 사업장이 여기에 표시됩니다.</div>
                      <div style={{ fontSize: 11.5, color: "var(--fg-4)", marginTop: 4 }}>공용계정이라 담당자별로 나눠서 보여드립니다.</div>
                    </>
                  ) : (
                    <>
                      <div style={{ marginTop: 8, fontSize: 13 }}>아직 담당 사업장이 지정되지 않았습니다.</div>
                      <div style={{ fontSize: 11.5, color: "var(--fg-4)", marginTop: 4 }}>관리자에게 담당 사업장 지정을 요청하거나, 직접 신규 사업장을 등록하세요.</div>
                    </>
                  )}
                </div>
              ) : (
                <div className="my-sites-grid">
                  {mySites.map(s => {
                    const hq = hqs.find(h => String(h.id) === String(s.hqId));
                    return (
                      <div key={s.id} className="my-site-card" onClick={() => setEditing(s)}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                          {hq && (
                            <span style={{
                              fontSize: 10.5, fontWeight: 800, color: "var(--primary)",
                              padding: "2px 7px", border: "1px solid var(--primary)", borderRadius: 4,
                              background: "var(--primary-soft)", letterSpacing: 0.04,
                            }}>{hq.code || "HQ"}</span>
                          )}
                          <span style={{ fontWeight: 700, fontSize: 14, flex: 1 }}>{s.사업장명 || s.name}</span>
                          <ExpiryBadge site={s} />
                          {s.상태 === "active"
                            ? <span className="chip chip-success" style={{ fontSize: 10 }}><span className="chip-dot" /> 운영중</span>
                            : <span className="chip chip-rejected" style={{ fontSize: 10 }}><span className="chip-dot" /> 종료</span>}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--fg-3)", display: "flex", gap: 10, flexWrap: "wrap" }}>
                          <span><Icon name="users" size={11} /> {s.담당자 || "담당자 미지정"}</span>
                          {s.전화번호 && <span><Icon name="phone" size={11} /> {s.전화번호}</span>}
                          {s.지역 && <span>· {s.지역}</span>}
                        </div>
                        <div style={{ marginTop: 10, fontSize: 11.5, color: "var(--primary)", fontWeight: 600 }}>
                          <Icon name="edit" size={11} /> 클릭하여 수정
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ─── 본부 전체 사업장 섹션 ─── */}
          {isStaffOrManager && otherSites.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10 }}>
                <h2 style={{ fontSize: 16, fontWeight: 700, letterSpacing: "-0.012em", margin: 0, color: "var(--fg-2)" }}>
                  {currentUser?.role === "manager" ? "팀 내 다른 사업장" : currentUser?.role === "team" ? "본부 내 다른 사업장" : "그 밖의 사업장"}
                </h2>
                <span className="meta" style={{ fontSize: 12 }}>{otherSites.length}개 · 참고용</span>
              </div>
            </div>
          )}
        </>
      )}
      {!loading && view === "grouped" && (
        // ── 본부별 그룹 카드 뷰 ──
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {boxHQs
            .filter(h => hqFilter === "전체" || String(h.id) === String(hqFilter))
            .map((h, idx) => {
              // 지역·검색만 적용한 본부 기준 목록 (계약형태 필터 전) → 본부별 분포 계산용
              const groupBase = (sitesByHQ[h.id] || []).filter(s => {
                const matchRegion = regionFilter === "전체" || (s["지역"] || regionFromAddress(s["주소"])) === regionFilter;
                const matchSearch = !search || s["사업장명"]?.includes(search) || s["담당자"]?.includes(search) || s["계약형태"]?.includes(search);
                return matchRegion && matchSearch && matchStatusFilter(s);
              });
              const grpDispatch = groupBase.filter(isDispatchSite).length;      // 파견
              const grpNonDispatch = groupBase.length - grpDispatch;             // 파견 외(도급 등)
              // 계약형태 필터 적용 + 파견은 항상 하단 정렬
              // (산업안전보건법상 파견은 사용사업주 의무가 커 우선순위 대상이 아님. 나머지 순서는 유지)
              let groupSites = groupBase
                .filter(matchContractFilter)
                .slice()
                .sort((a, b) => (isDispatchSite(a) ? 1 : 0) - (isDispatchSite(b) ? 1 : 0));
              const color = colorForHQ(idx);
              const canManageThis = canManageSite(role, userHQs, h.id);
              return (
                <div key={h.id} className="card" style={{ padding: 0, overflow: "hidden", borderLeft: `4px solid ${color}` }}>
                  <div style={{
                    padding: "14px 18px",
                    borderBottom: groupSites.length ? "1px solid var(--line)" : "0",
                    display: "flex", alignItems: "center", gap: 12,
                  }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{
                          fontSize: 11, fontWeight: 700, color, padding: "2px 8px",
                          border: `1px solid ${color}`, borderRadius: 4, letterSpacing: 0.5,
                        }}>{h.code || "HQ"}</span>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{h.name}</h3>
                        <span className="meta" style={{ fontSize: 12, color: "var(--fg-3)" }}>
                          사업장 {groupSites.length}개
                        </span>
                        {groupBase.length > 0 && (
                          <span style={{ display: "inline-flex", gap: 6 }}>
                            <span className="chip" style={{ fontSize: 10.5 }}>도급 등 {grpNonDispatch}</span>
                            {grpDispatch > 0 && <span className="chip chip-warning" style={{ fontSize: 10.5 }}>파견 {grpDispatch}</span>}
                          </span>
                        )}
                      </div>
                      {h.description && (
                        <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 4 }}>{h.description}</div>
                      )}
                    </div>
                    {!userIsSiteAgent && canManageThis && (
                      <button className="btn btn-secondary btn-sm"
                        onClick={() => { setAddingForHQ(h.id); setAdding(true); }}
                        title={`${h.name}에 새 사업장 추가`}>
                        <Icon name="plus" size={12} /> 사업장 추가
                      </button>
                    )}
                    {canManageHQ(role) && (
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => setHQEditing(h)} title="본부 수정">
                          <Icon name="edit" size={12} />
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => handleDeleteHQ(h)} title="본부 삭제"
                          style={{ color: "var(--danger)" }}>
                          <Icon name="trash" size={12} />
                        </button>
                      </>
                    )}
                  </div>

                  {/* 본부 안의 사업장 목록 */}
                  {groupSites.length > 0 ? (
                    <div style={{ padding: 0 }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                        <thead>
                          <tr style={{ background: "var(--bg-sunk)", borderBottom: "1px solid var(--line)" }}>
                            {["사업장명", "지역", "계약형태", "담당자", "전화번호", "상태", ""].map(h => (
                              <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontWeight: 600, fontSize: 11, color: "var(--fg-3)" }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {groupSites.map((site) => (
                            <tr key={site.id} style={{ borderBottom: "1px solid var(--line-2)" }}>
                              <td style={{ padding: "12px 14px", fontWeight: 500 }}>
                                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                  {site["사업장명"]}<ExpiryBadge site={site} />
                                </span>
                              </td>
                              <td style={{ padding: "12px 14px" }}>
                                <span className="chip" style={{ fontSize: 11 }}>{site["지역"] || regionFromAddress(site["주소"]) || "-"}</span>
                              </td>
                              <td style={{ padding: "12px 14px" }}>{site["계약형태"] ? <span className="chip" style={{ fontSize: 11 }}>{site["계약형태"]}</span> : <span style={{ color: "var(--fg-3)" }}>-</span>}</td>
                              <td style={{ padding: "12px 14px" }}>{site["담당자"] || "-"}</td>
                              <td style={{ padding: "12px 14px", color: "var(--fg-3)", fontSize: 12 }}>{site["전화번호"] || "-"}</td>
                              <td style={{ padding: "12px 14px" }}>
                                {site["상태"] === "active"
                                  ? <span className="chip chip-success"><span className="chip-dot" /> 운영중</span>
                                  : <span className="chip chip-rejected"><span className="chip-dot" /> 종료</span>}
                              </td>
                              <td style={{ padding: "12px 14px", display: "flex", gap: 4 }}>
                                {canManageThis && (
                                  <button className="btn btn-secondary btn-sm" onClick={() => setEditing(site)}>
                                    <Icon name="edit" size={12} /> 수정
                                  </button>
                                )}
                                {canDeleteSite(role) && (
                                  <button className="btn btn-ghost btn-sm" onClick={() => handleDeleteSite(site)}
                                    title="사업장 삭제" style={{ color: "var(--danger)" }}>
                                    <Icon name="trash" size={12} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div style={{ padding: 24, textAlign: "center", color: "var(--fg-3)", fontSize: 13 }}>
                      등록된 사업장이 없습니다. {!userIsSiteAgent && canManageThis && (
                        <button className="btn btn-secondary btn-sm" style={{ marginLeft: 8 }}
                          onClick={() => { setAddingForHQ(h.id); setAdding(true); }}>
                          <Icon name="plus" size={12} /> 첫 사업장 추가
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

          {/* 본부 미지정 그룹 */}
          {(sitesByHQ["_none"] || []).length > 0 && (hqFilter === "전체") && (
            <div className="card" style={{ padding: 0, overflow: "hidden", borderLeft: "4px dashed var(--fg-4)" }}>
              <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--line)" }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "var(--fg-3)" }}>
                  ⚠️ 본부 미지정 ({sitesByHQ["_none"].length}개)
                </h3>
                <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 4 }}>
                  본부에 소속되지 않은 사업장입니다. 수정 버튼으로 본부를 지정해주세요.
                </div>
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <tbody>
                  {sitesByHQ["_none"].map((site) => (
                    <tr key={site.id} style={{ borderBottom: "1px solid var(--line-2)" }}>
                      <td style={{ padding: "12px 14px", fontWeight: 500 }}>{site["사업장명"]}</td>
                      <td style={{ padding: "12px 14px" }}>{site["담당자"] || "-"}</td>
                      <td style={{ padding: "12px 14px" }}>
                        <button className="btn btn-primary btn-sm" onClick={() => setEditing(site)}>
                          <Icon name="edit" size={12} /> 본부 지정
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {!loading && view === "flat" && (
        // ── 평탄한 전체 목록 뷰 ──
        <div className="card" style={{ overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "var(--bg-sunk)", borderBottom: "1px solid var(--line)" }}>
                {["No", "본부", "사업장명", "지역", "계약형태", "담당자", "전화번호", "상태", ""].map(h => (
                  <th key={h} style={{ padding: "10px 14px", textAlign: "left", fontWeight: 600, fontSize: 12, color: "var(--fg-3)" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((site, i) => {
                const hq = hqs.find(h => String(h.id) === String(site.hqId));
                const hqIdx = hqs.findIndex(h => String(h.id) === String(site.hqId));
                const color = hqIdx >= 0 ? colorForHQ(hqIdx) : "#94a3b8";
                return (
                  <tr key={site.id} style={{ borderBottom: "1px solid var(--line-2)" }}>
                    <td style={{ padding: "12px 14px", color: "var(--fg-3)", fontSize: 12 }}>{i + 1}</td>
                    <td style={{ padding: "12px 14px" }}>
                      {hq ? (
                        <span style={{ fontSize: 11, fontWeight: 700, color, padding: "2px 8px", border: `1px solid ${color}`, borderRadius: 4 }}>
                          {hq.code || hq.name}
                        </span>
                      ) : <span className="meta" style={{ color: "var(--fg-4)" }}>미지정</span>}
                    </td>
                    <td style={{ padding: "12px 14px", fontWeight: 500 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {site["사업장명"]}<ExpiryBadge site={site} />
                      </span>
                    </td>
                    <td style={{ padding: "12px 14px" }}>
                      <span className="chip" style={{ fontSize: 11 }}>{site["지역"] || regionFromAddress(site["주소"]) || "-"}</span>
                    </td>
                    <td style={{ padding: "12px 14px", color: "var(--fg-2)" }}>{site["고객사"] || "-"}</td>
                    <td style={{ padding: "12px 14px" }}>{site["담당자"] || "-"}</td>
                    <td style={{ padding: "12px 14px", color: "var(--fg-3)", fontSize: 12 }}>{site["전화번호"] || "-"}</td>
                    <td style={{ padding: "12px 14px" }}>
                      {site["상태"] === "active"
                        ? <span className="chip chip-success"><span className="chip-dot" /> 운영중</span>
                        : <span className="chip chip-rejected"><span className="chip-dot" /> 종료</span>}
                    </td>
                    <td style={{ padding: "12px 14px", display: "flex", gap: 4 }}>
                      {canManageSite(role, userHQs, site.hqId) && (
                        <button className="btn btn-secondary btn-sm" onClick={() => setEditing(site)}>
                          <Icon name="edit" size={12} /> 수정
                        </button>
                      )}
                      {canDeleteSite(role) && (
                        <button className="btn btn-ghost btn-sm" onClick={() => handleDeleteSite(site)}
                          title="삭제" style={{ color: "var(--danger)" }}>
                          <Icon name="trash" size={12} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div style={{ padding: 48, textAlign: "center", color: "var(--fg-3)" }}>
              검색 결과가 없습니다.
            </div>
          )}
        </div>
      )}

      {/* 사업장 추가 모달 */}
      {adding && (
        <SiteFormModal
          title="사업장 추가"
          hqs={hqs}
          users={users}
          sites={sites}
          defaultHQId={addingForHQ}
          allowedHQIds={(["admin", "safety", "ceo", "hs_chief"].includes(role)) ? null : userHQs}
          canEditExpiry={!isSiteAgent(role)}
          onSave={async (data) => {
            await window.WV_API.addSite(data);
            // 팀 계정(manager/staff)이면 방금 추가한 사업장이 내 담당(siteIds)에 자동 연결됨
            // → 현재 로그인 사용자를 갱신해야 새 사업장이 바로 보임(사업장 관리·위험성평가 등 전 화면)
            await onUserRefresh?.();
            // 사용자 siteIds가 갱신됐으므로 전체 reload
            await reloadAll();
            setAdding(false);
            setAddingForHQ(null);
          }}
          onClose={() => { setAdding(false); setAddingForHQ(null); }}
        />
      )}

      {/* 사업장 수정 모달 */}
      {editing && (
        <SiteFormModal
          title="사업장 수정"
          initialData={editing}
          hqs={hqs}
          users={users}
          sites={sites}
          allowedHQIds={(["admin", "safety", "ceo", "hs_chief"].includes(role)) ? null : userHQs}
          canEditExpiry={!isSiteAgent(role)}
          onSave={async (data) => {
            await window.WV_API.updateSite(editing.id, data);
            await reloadAll();
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}

      {/* 엑셀 일괄 등록 모달 */}
      {bulkOpen && (
        <SiteBulkImportModal
          hqs={hqs}
          existingSites={sites}
          onDone={async () => { await reloadAll(); }}
          onClose={() => setBulkOpen(false)}
        />
      )}

      {/* 사업장명 정리 모달 */}
      {cleanupOpen && (
        <SiteNameCleanupModal
          sites={sites}
          onDone={async () => { await reloadAll(); }}
          onClose={() => setCleanupOpen(false)}
        />
      )}

      {/* 본부 추가/수정 모달 */}
      {(hqAdding || hqEditing) && (
        <HQFormModal
          title={hqEditing ? "본부 수정" : "본부 추가"}
          initialData={hqEditing}
          onSave={async (data) => {
            if (hqEditing) {
              const res = await window.WV_API.updateHQ(hqEditing.id, data);
              if (res?.hq) {
                setHQs(prev => prev.map(x => x.id === hqEditing.id ? res.hq : x));
              }
              setHQEditing(null);
            } else {
              const res = await window.WV_API.addHQ(data);
              if (res?.hq) {
                setHQs(prev => [...prev, res.hq].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)));
              }
              setHQAdding(false);
            }
          }}
          onClose={() => { setHQAdding(false); setHQEditing(null); }}
        />
      )}
    </div>
  );
};

// ─── 본부(HQ) 등록/수정 폼
const HQFormModal = ({ title, initialData, onSave, onClose }) => {
  const [form, setForm] = React.useState({
    name: initialData?.name || "",
    code: initialData?.code || "",
    description: initialData?.description || "",
    ownerDept: initialData?.ownerDept || "",
    sortOrder: initialData?.sortOrder || 0,
    status: initialData?.status || "active",
  });
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const upd = (k, v) => setForm(s => ({ ...s, [k]: v }));

  const handleSave = async () => {
    if (!form.name.trim()) { setError("본부명을 입력해주세요."); return; }
    setSaving(true); setError("");
    try { await onSave(form); }
    catch (e) { setError("저장 실패: " + (e.message || "")); setSaving(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>🏢 {title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {error && <div style={{ color: "var(--danger)", fontSize: 13, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>{error}</div>}
          <div className="field">
            <label className="field-label">본부명 *</label>
            <input className="field-input" value={form.name} onChange={e => upd("name", e.target.value)}
              placeholder="예: 윌앤비전 FM사업본부" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <div className="field">
              <label className="field-label">코드 (약어)</label>
              <input className="field-input" value={form.code} onChange={e => upd("code", e.target.value)}
                placeholder="FM" maxLength={6} />
            </div>
            <div className="field">
              <label className="field-label">정렬 순서</label>
              <input className="field-input" type="number" value={form.sortOrder}
                onChange={e => upd("sortOrder", parseInt(e.target.value) || 0)} />
            </div>
          </div>
          <div className="field">
            <label className="field-label">담당 부서</label>
            <input className="field-input" value={form.ownerDept} onChange={e => upd("ownerDept", e.target.value)}
              placeholder="예: FM사업본부" />
          </div>
          <div className="field">
            <label className="field-label">설명</label>
            <input className="field-input" value={form.description} onChange={e => upd("description", e.target.value)}
              placeholder="본부 설명 (선택)" />
          </div>
          <div className="field">
            <label className="field-label">상태</label>
            <KSelect value={form.status} onChange={v => upd("status", v)} options={[
              { value: "active", label: "활성" },
              { value: "inactive", label: "비활성" },
            ]} />
          </div>
        </div>
        <div className="modal-ft" style={{ gap: 8 }}>
          <button className="btn btn-secondary" onClick={onClose}>취소</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> 저장</>}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── 사업장 등록/수정 폼 (본부 선택 포함)
const SiteFormModal = ({ title, initialData, hqs = [], users = [], sites = [], defaultHQId, allowedHQIds, canEditExpiry = true, onSave, onClose }) => {
  const firstStaff = String(initialData?.staffCount ?? "");
  const [form, setForm] = React.useState({
    staffCount: firstStaff,
    사업장명: initialData?.["사업장명"] || "",
    구분: initialData?.["구분"] || initialData?.orgType || "본사",   // 본사 / 계열사
    계열사명: initialData?.["계열사명"] || initialData?.affiliateName || "",
    hqId: initialData?.hqId || defaultHQId || "",
    지역: initialData?.["지역"] || regionFromAddress(initialData?.["주소"]) || "",
    고객사: initialData?.["고객사"] || "",
    담당자: initialData?.["담당자"] || "",
    주소: initialData?.["주소"] || "",
    전화번호: initialData?.["전화번호"] || "",
    사업장관리번호: initialData?.["사업장관리번호"] || initialData?.mgmtNo || "",
    사업개시번호: initialData?.["사업개시번호"] || initialData?.openNo || "",
    사업개시일자: (initialData?.["사업개시일자"] || initialData?.openDate || "").slice(0, 10),
    업무내용: initialData?.["업무내용"] || initialData?.workType || "",
    계약형태: initialData?.["계약형태"] || initialData?.contractType || "",
    상태: initialData?.["상태"] || "active",
    startAt: (initialData?.startAt || "").slice(0, 10),
    expiresAt: (initialData?.expiresAt || "").slice(0, 10),
  });

  // 담당자(다중) — 수정 모드면 기존에 이 site id를 siteIds로 가진 user들로 초기화
  const [assigneeIds, setAssigneeIds] = React.useState(() => {
    if (!initialData?.id) return [];
    const sid = String(initialData.id);
    return users
      .filter(u => !["site_manager", "site_staff"].includes(u.role))   // 현장 계정은 담당 직원이 아님(후보에도 없음)
      .filter(u => String(u.siteIds || "").split(",").map(s => s.trim()).includes(sid))
      .map(u => u.id);
  });

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [assigneeSearch, setAssigneeSearch] = React.useState("");

  const update = (k, v) => setForm(s => ({ ...s, [k]: v }));

  // 권한별 본부 옵션 필터링
  const hqOptions = React.useMemo(() => {
    if (!allowedHQIds) return hqs;     // null = 전체 허용 (admin/safety/manager)
    return hqs.filter(h => allowedHQIds.includes(String(h.id)));
  }, [hqs, allowedHQIds]);

  // 선택된 본부의 직원만 필터링 + 검색
  // ⚠ 현장대리인(site_manager/site_staff)은 사업장 자체와 1:1 매핑되는 별도 개체이므로
  //    "담당 직원" 후보에서 제외. 본사 직원(admin/safety/manager/staff)만 노출.
  const HQ_ROLES = ["admin", "safety", "manager", "biz_manager", "staff"];
  // 사업장명으로 만든 팀 공용계정(예: '대한항공 예약센터')은 직원이 아니므로 후보에서 제외.
  // 계정명이 사업장명(접미사 (HR)(CRM) 등 제거 포함)과 같거나 그 이름으로 시작하면 사업장명 계정으로 봄.
  const siteNameBases = React.useMemo(() => {
    const norm = (v) => String(v || "").replace(/㈜/g, "(주)").replace(/\s+/g, "").toLowerCase();
    const set = new Set();
    sites.forEach(s => {
      const raw = String(s.사업장명 || s.name || "").trim();
      if (!raw) return;
      set.add(norm(raw));
      set.add(norm(raw.replace(SITE_SUFFIX_RE, "")));
    });
    return { norm, list: [...set].filter(Boolean) };
  }, [sites]);
  const isSiteNameAccount = (u) => {
    if (u.role !== "team" && u.role !== "staff" && u.role !== "manager") return false;
    const n = siteNameBases.norm(u.name);
    return !!n && siteNameBases.list.some(b => n === b || (b.length >= 3 && n.startsWith(b)));
  };
  const candidateUsers = React.useMemo(() => {
    if (!form.hqId) return [];
    const hqIdStr = String(form.hqId);
    const q = assigneeSearch.trim().toLowerCase();
    return users
      .filter(u => window.WV_PERMS.expandHQIds([hqIdStr], hqs).includes(String(u.hqId || "")))
      .filter(u => u.status !== "deleted" && u.status !== "pending")
      .filter(u => HQ_ROLES.includes(u.role))         // ✅ 본사 직원만
      .filter(u => !isSiteNameAccount(u) || assigneeIds.includes(u.id))  // 사업장명 계정 제외(이미 선택된 건 해제할 수 있게 유지)
      .filter(u => !q || u.name?.toLowerCase().includes(q) || window.WV_deptTeam(u).toLowerCase().includes(q))
      // 이미 선택된 사람을 위에 표시
      .sort((a, b) => {
        const aSel = assigneeIds.includes(a.id);
        const bSel = assigneeIds.includes(b.id);
        if (aSel !== bSel) return aSel ? -1 : 1;
        return (a.name || "").localeCompare(b.name || "", "ko");
      });
  }, [users, form.hqId, hqs, assigneeSearch, assigneeIds, siteNameBases]);

  // 담당자는 사업장당 1명 — 체크하면 그 사람만 남기고, 같은 사람 다시 누르면 해제
  const toggleAssignee = (uid) => {
    setAssigneeIds(prev => (prev.length === 1 && prev[0] === uid) ? [] : [uid]);
  };

  // 선택된 사용자들의 이름 → form.담당자 자동 제안
  // ⚠️ 팀 공용계정(staff)·팀장(manager)의 계정명은 '본부명'과 같아 담당자로 쓰면 중복됨 → 자동값에서 제외.
  //    담당자는 '실제 담당자 실명'을 쓰는 칸이므로 개인 계정(관리자·안전관리자)만 자동 제안에 사용.
  const selectedUsers = users.filter(u => assigneeIds.includes(u.id));
  const autoManagerLabel = selectedUsers
    .filter(u => u.role !== "team" && u.role !== "manager")
    .map(u => u.name).join(", ");

  const handleSave = async () => {
    if (!form.사업장명) { setError("사업장명을 입력해주세요."); return; }
    if (form.구분 === "본사" && !form.hqId) { setError("본사 소속이면 소속 본부를 선택해주세요."); return; }
    setSaving(true);
    try {
      // 담당자 표기: 직접 입력한 실명이 최우선. 없을 때만 개인 계정 자동값 사용.
      // (팀 공용계정명은 위에서 자동값에 안 들어가므로 본부명 중복이 사라짐)
      const finalManager = (form.담당자 || "").trim() || autoManagerLabel;
      await onSave({
        ...form,
        staffCount: form.staffCount === firstStaff ? undefined : form.staffCount,   // 고쳤을 때만 보낸다
        담당자: finalManager,
        지역: form.지역 || regionFromAddress(form.주소),  // 주소에서 지역 자동 매칭
        hqId: parseInt(form.hqId) || null,
        assigneeIds, // 백엔드가 user.siteIds 동기화에 사용
      });
    } catch (e) {
      setError("저장 실패: " + ((e && e.userMsg) || "잠시 후 다시 시도해 주세요."));
      setSaving(false);
    }
  };

  const sjCard = { border: "1px solid var(--line)", borderRadius: 10, padding: "13px 15px", background: "var(--bg-elev)" };
  // 제목 칸을 색 배경 바로 — 카드 상단 가장자리까지 채움 (카드 padding 13/15 만큼 음수 마진)
  const sjTitleBar = (c) => ({
    fontSize: 13, fontWeight: 700,
    margin: "-13px -15px 13px", padding: "9px 15px",
    background: `color-mix(in oklab, ${c} 14%, transparent)`,
    color: c,
    borderTopLeftRadius: 9, borderTopRightRadius: 9,
    borderBottom: `1px solid color-mix(in oklab, ${c} 28%, transparent)`,
  });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 860 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{title}</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd">
          {error && <div style={{ color: "var(--danger)", fontSize: 13, marginBottom: 12, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>{error}</div>}
          <div style={{ columns: "2 320px", columnGap: 16 }}>
          <div style={{ ...sjCard, marginBottom: 14, breakInside: "avoid" }}>
          <div style={sjTitleBar("#2563eb")}>소속 · 기본정보</div>
          <div className="field">
            <label className="field-label">구분 *</label>
            <div style={{ display: "flex", gap: 8 }}>
              {["본사", "계열사"].map(t => (
                <button key={t} type="button"
                  className={`btn btn-sm ${form.구분 === t ? "btn-primary" : "btn-secondary"}`}
                  onClick={() => update("구분", t)}>{t}</button>
              ))}
            </div>
          </div>
          {form.구분 === "본사" ? (
            <div className="field">
              <label className="field-label">소속 본부 *</label>
              <KSelect value={form.hqId || ""} onChange={v => update("hqId", v)} placeholder="본부 선택"
                options={[{ value: "", label: "본부 선택" }, ...hqOptions.map(h => ({ value: String(h.id), label: h.name }))]} />
              {allowedHQIds && allowedHQIds.length === 0 && (
                <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 6 }}>
                  ⚠️ 등록 가능한 본부가 없습니다. 관리자에게 본부 권한을 요청하세요.
                </div>
              )}
            </div>
          ) : (
            <div className="field">
              <label className="field-label">계열사명</label>
              <input className="field-input" value={form.계열사명}
                onChange={e => update("계열사명", e.target.value)} placeholder="계열사명 입력" />
            </div>
          )}
          <div className="field">
            <label className="field-label">사업장명 *</label>
            <input className="field-input" value={form.사업장명}
              onChange={e => update("사업장명", e.target.value)} placeholder="사업장명 입력" />
          </div>
          <div className="field">
            <label className="field-label">사업장 주소지</label>
            <input className="field-input" value={form.주소}
              onChange={e => update("주소", e.target.value)} placeholder="사업장 주소 입력" />
          </div>

          </div>
          <div style={{ ...sjCard, marginBottom: 14, breakInside: "avoid" }}>
          <div style={sjTitleBar("#d97706")}>담당</div>

          {/* ── 담당 직원 다중선택 (본부 선택 후 활성화) ── */}
          <div className="field">
            <label className="field-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span>담당 직원 {assigneeIds.length > 0 && <span style={{ color: "var(--primary)", fontWeight: 700 }}>({assigneeIds.length}명 선택)</span>}</span>
              {form.hqId && candidateUsers.length > 0 && (
                <input
                  type="text"
                  placeholder="이름/부서 검색"
                  value={assigneeSearch}
                  onChange={e => setAssigneeSearch(e.target.value)}
                  style={{ fontSize: 12, padding: "4px 8px", border: "1px solid var(--line)", borderRadius: 4, width: 140 }}
                />
              )}
            </label>
            {!form.hqId ? (
              <div style={{ fontSize: 12, color: "var(--fg-3)", padding: "12px", background: "var(--bg-sunk)", borderRadius: 6, textAlign: "center" }}>
                {form.구분 === "계열사"
                  ? "계열사 사업장은 담당 직원 배정 대신 아래 '사업담당자'에 실명을 입력하세요."
                  : "⬆ 먼저 소속 본부를 선택해주세요"}
              </div>
            ) : candidateUsers.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--fg-3)", padding: "12px", background: "var(--bg-sunk)", borderRadius: 6, textAlign: "center" }}>
                선택한 본부에 등록된 직원이 없습니다.<br />
                <span style={{ fontSize: 11 }}>계정 관리에서 직원을 본부에 배정해주세요.</span>
              </div>
            ) : (
              <div style={{
                maxHeight: 150, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 6, padding: 4,
                background: "var(--bg)",
              }}>
                {candidateUsers.map(u => {
                  const checked = assigneeIds.includes(u.id);
                  return (
                    <label key={u.id} style={{
                      display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", cursor: "pointer",
                      borderRadius: 4,
                      background: checked ? "color-mix(in oklab, var(--primary) 12%, transparent)" : "transparent",
                    }}>
                      <input type="checkbox" checked={checked} onChange={() => toggleAssignee(u.id)}
                        style={{ cursor: "pointer" }} />
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{u.name}</span>
                      <span style={{ fontSize: 11, color: "var(--fg-3)" }}>{window.WV_deptTeam(u) || "-"}</span>
                      <span style={{ fontSize: 10, color: "var(--fg-3)", marginLeft: "auto" }}>
                        {u.role === "admin" ? "관리자" :
                         u.role === "safety" ? "안전관리자" :
                         u.role === "manager" ? "팀장" :
                         u.role === "team" ? "팀 공용" :
                         u.role === "biz_manager" ? "사업 담당자" :
                         u.role === "staff" ? "팀원" :
                         u.role === "site_manager" ? "현장대리인" : u.role}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 6 }}>
              💡 선택한 직원이 로그인하면 이 사업장이 본인 담당으로 자동 표시됩니다.
            </div>
          </div>

          {/* 사업담당자(본사 담당자) 실명 + 연락처 */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <div className="field">
              <label className="field-label">사업담당자 (실명)</label>
              <input className="field-input"
                value={form.담당자}
                onChange={e => update("담당자", e.target.value)}
                placeholder="" />
            </div>
            <div className="field">
              <label className="field-label">담당자 연락처</label>
              <input className="field-input" value={form.전화번호}
                onChange={e => update("전화번호", e.target.value)} placeholder="010-0000-0000" />
            </div>
          </div>

          </div>
          <div style={{ ...sjCard, marginBottom: 14, breakInside: "avoid" }}>
          <div style={sjTitleBar("#7c3aed")}>식별번호</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <div className="field">
              <label className="field-label">사업장관리번호</label>
              <input className="field-input" value={form.사업장관리번호}
                onChange={e => update("사업장관리번호", e.target.value)} placeholder="예: 12345678900" />
            </div>
            <div className="field">
              <label className="field-label">사업개시번호</label>
              <input className="field-input" value={form.사업개시번호}
                onChange={e => update("사업개시번호", e.target.value)} placeholder="현장 개시번호" />
            </div>
            <div className="field">
              <label className="field-label">사업개시일자(성립일)</label>
              <input className="field-input" type="date" min="1920-01-01" max="2100-12-31" value={form.사업개시일자}
                onChange={e => update("사업개시일자", e.target.value)} />
            </div>
          </div>
          </div>
          <div style={{ ...sjCard, marginBottom: 14, breakInside: "avoid" }}>
          <div style={sjTitleBar("#059669")}>업무 · 계약</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <div className="field">
              <label className="field-label">업무내용</label>
              <input className="field-input" list="sj-worktype" value={form.업무내용}
                onChange={e => update("업무내용", e.target.value)} placeholder="예: 사무직" />
              <datalist id="sj-worktype">
                <option value="고객상담" /><option value="사무직" /><option value="콜센터운영관리" /><option value="종합" />
              </datalist>
            </div>
            <div className="field">
              <label className="field-label">계약형태</label>
              <input className="field-input" list="sj-contracttype" value={form.계약형태}
                onChange={e => update("계약형태", e.target.value)} placeholder="예: 도급" />
              <datalist id="sj-contracttype">
                <option value="도급" /><option value="파견" /><option value="F/O" /><option value="I/H" /><option value="정규직" />
              </datalist>
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="site-staff">근무 인원 (명)</label>
            <input id="site-staff" className="field-input" inputMode="numeric" value={form.staffCount}
              onChange={e => update("staffCount", e.target.value.replace(/\D/g, "").slice(0, 5))}
              placeholder={initialData?.headcount ? `등록된 근로자 수 ${initialData.headcount}명` : "예: 120"} />
            <div style={{ fontSize: 13, color: "var(--fg-3)", marginTop: 6 }}>
              지금 이 사업장에서 일하는 사람 수입니다. 이행사항 제출현황에서 고객응대근로자 교육의 대상 인원으로 씁니다.
              {initialData?.headcount && form.staffCount === "" ? ` 비워 두면 산업재해현황에 등록된 ${initialData.headcount}명을 씁니다.` : ""}
            </div>
          </div>
          <div className="field">
            <label className="field-label">계약 시작일</label>
            <input className="field-input" type="date" min="1920-01-01" max="2100-12-31" value={form.startAt}
              onChange={e => update("startAt", e.target.value)} />
          </div>
          <div className="field">
            <label className="field-label">
              계약 종료일 (계정 사용 가능 기한)
              <span style={{ fontSize: 11, color: "var(--fg-3)" }}> · 비워두면 무기한</span>
            </label>
            <input className="field-input" type="date" min="1920-01-01" max="2100-12-31" value={form.expiresAt}
              disabled={!canEditExpiry}
              onChange={e => update("expiresAt", e.target.value)}
              style={!canEditExpiry ? { background: "var(--bg-sunk)", color: "var(--fg-3)", cursor: "not-allowed" } : undefined} />
            {!canEditExpiry && (
              <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 6 }}>
                🔒 계약 기간은 본사 직원 계정만 변경할 수 있습니다.
              </div>
            )}
            {(() => {
              const st = getExpiryStatus({ expiresAt: form.expiresAt });
              if (!st) return null;
              if (st.state === "expired") {
                return <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 6, fontWeight: 700 }}>
                  ⛔ 이미 만료됨. 이 사업장의 현장 계정은 로그인이 차단됩니다.
                </div>;
              }
              if (st.state === "soon") {
                return <div style={{ fontSize: 12, color: "#c2410c", marginTop: 6, fontWeight: 600 }}>
                  {st.days === 0 ? "⚠️ 오늘 만료. 오늘까지 사용 가능합니다." : `⚠️ 만료 ${st.days}일 전. 계약 연장 시 종료일을 갱신하세요.`}
                </div>;
              }
              return <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 6 }}>
                만료까지 {st.days}일 남음
              </div>;
            })()}
            <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 6 }}>
              💡 계약이 끝나면 이 사업장의 현장 계정은 로그인할 수 없습니다. 연장되면 새 종료일로 갱신하세요.
            </div>
          </div>
          <div className="field">
            <label className="field-label">상태</label>
            <KSelect value={form.상태} onChange={v => update("상태", v)} options={[
              { value: "active", label: "운영중" },
              { value: "inactive", label: "종료" },
            ]} />
          </div>
          </div>
          </div>
        </div>
        <div className="modal-ft">
          <button className="btn btn-secondary" onClick={onClose}>취소</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> 저장</>}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// 사업장 엑셀/CSV 일괄 등록 모달
// 기대 컬럼(헤더): 사업장명 · 담당자 · 본부 · 구분 · 계약형태 · 업무내용 · 주소 · 관리번호 · 개시번호 · 시작일 · 상태
// ─────────────────────────────────────────────────────────────
const SiteBulkImportModal = ({ hqs = [], existingSites = [], onDone, onClose }) => {
  const [fileName, setFileName] = React.useState("");
  const [rows, setRows] = React.useState([]);       // 매핑된 API 행 + _meta
  const [pasteText, setPasteText] = React.useState("");
  const [showPaste, setShowPaste] = React.useState(false);
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const [dupAck, setDupAck] = React.useState(false);   // 중복 확인(안전장치) 체크
  const [updateExisting, setUpdateExisting] = React.useState(false);   // 기존 사업장의 본부도 갱신

  const norm = (v) => String(v == null ? "" : v).replace(/\s+/g, "").toLowerCase();

  // 헤더 별칭 → 값 추출
  const pick = (obj, aliases) => {
    for (const key of Object.keys(obj)) {
      const nk = norm(key);
      if (aliases.some(a => nk === norm(a))) return String(obj[key] == null ? "" : obj[key]).trim();
    }
    return "";
  };

  // 본부명 → hqId 매칭 (정확 → 포함 → 코드)
  const resolveHqId = (hqName) => {
    if (!hqName) return { id: null, matched: false };
    const n = norm(hqName);
    let hq = hqs.find(h => norm(h.name) === n);
    if (!hq) hq = hqs.find(h => norm(h.name).includes(n) || n.includes(norm(h.name)));
    if (!hq) hq = hqs.find(h => h.code && norm(h.code) === n);
    return hq ? { id: hq.id, matched: true, name: hq.name } : { id: null, matched: false };
  };

  const existingNameSet = React.useMemo(
    () => new Set(existingSites.map(s => norm(s.사업장명 || s.name)).filter(Boolean)),
    [existingSites]
  );
  // 접미사((주)/(FM)/(도급)/(NN일)) 차이로 인한 중복을 잡기 위한 관대한 정규화 + 기존 집합
  const stripNorm = (v) => String(v == null ? "" : v)
    .replace(/\(\s*\d{1,2}\s*일\s*\)/g, "").replace(/\(\s*fm\s*\)/gi, "").replace(/\(\s*도급\s*\)/g, "")
    .replace(/주식회사|\(주\)|㈜/g, "").replace(/fm$/i, "")
    .replace(/[()\[\]{}]/g, "").replace(/[\s\-·.,"'’_]/g, "").toLowerCase();
  const existingStripSet = React.useMemo(
    () => new Set(existingSites.map(s => stripNorm(s.사업장명 || s.name)).filter(Boolean)),
    [existingSites]
  );

  // 파일/붙여넣기 공통 행 생성기
  const buildRow = (f, seen) => {
    const name = String(f.name || "").trim();
    const hqName = f.hqName || "";
    const hq = resolveHqId(hqName);
    const status = !f.status ? "" : /종료|비활|inactive/.test(String(f.status)) ? "inactive" : "active";   // 상태 칸이 없으면 기존 값을 그대로 둔다
    const dupInFile = seen.has(norm(name)); if (name) seen.add(norm(name));
    return {
      id: f.id != null ? f.id : null,
      name, manager: f.manager || "", hqId: hq.id,
      orgType: f.orgType || "본사", affiliateName: f.affiliateName || "",
      contractType: f.contractType || "", workType: f.workType || "", address: f.address || "",
      mgmtNo: f.mgmtNo || "", openNo: f.openNo || "", startAt: f.startAt || "", openDate: f.openDate || "",
      region: f.region || regionFromAddress(f.address || ""), client: f.client || "", phone: f.phone || "",
      altNames: f.altNames || "", staffCount: f.staffCount || "",
      status,
      _hqName: hqName, _hqMatched: hq.matched, _hqResolved: hq.name || "",
      _dup: !!name && (existingSites.some(s => f.id != null && String(s.id) === String(f.id)) || existingNameSet.has(norm(name)) || existingStripSet.has(stripNorm(name)) || dupInFile),
      _noName: !name,
    };
  };

  // 붙여넣기(엑셀 복사 TSV/CSV) → 관련 열만 자동 인식해 행 생성(나머지 열은 무시)
  const parsePaste = (text) => {
    setError(""); setResult(null); setRows([]); setDupAck(false);
    const lines = String(text || "").replace(/\r/g, "").split("\n").filter(l => l.trim() !== "");
    if (lines.length < 2) { setError("머리글 행과 데이터 행을 함께 붙여넣어 주세요. (엑셀에서 제목줄 포함 범위를 복사)"); return; }
    const split = (l) => l.indexOf("\t") > -1 ? l.split("\t") : l.split(",");
    let hi = lines.findIndex(l => split(l).some(c => norm(c).includes("사업장") && !norm(c).includes("주소")));
    if (hi < 0) hi = 0;
    const H = split(lines[hi]).map(h => norm(h));
    const find = (fn) => H.findIndex(fn);
    const col = {
      name: find(h => h.includes("사업장") && !h.includes("주소") && !h.includes("코드") && !h.includes("관리번호") && !h.includes("개시") && !h.includes("변경")),
      hq: find(h => h === "본부" || h.includes("소속부서") || h.includes("소속본부") || h === "소속" || h.includes("담당부서") || h.includes("본부명")),
      manager: find(h => h.includes("사업부담당")),
      contractType: find(h => h.includes("계약형태")),
      workType: find(h => h.includes("업무내용")),
      address: find(h => h.includes("주소")),
      openNo: find(h => h.includes("개시번호")),
      staff: find(h => h === "근무인원"),
    };
    if (col.name < 0) { setError("'사업장명'(또는 '사업장') 열을 찾지 못했습니다. 제목줄을 함께 복사했는지 확인하세요."); return; }
    const seen = new Set(); const out = [];
    for (let li = hi + 1; li < lines.length; li++) {
      const cells = split(lines[li]);
      const get = (idx) => (idx >= 0 && idx < cells.length) ? String(cells[idx] || "").trim() : "";
      const name = get(col.name);
      if (!name || /재직자|사업종료|육아휴직|출산휴가/.test(name) || /^[*※]/.test(name)) continue;
      out.push(buildRow({ name, hqName: get(col.hq), manager: get(col.manager), contractType: get(col.contractType), workType: get(col.workType), address: get(col.address), openNo: get(col.openNo), staffCount: get(col.staff) }, seen));
    }
    if (!out.length) { setError("등록할 사업장 데이터를 찾지 못했습니다."); return; }
    setFileName(`붙여넣기 ${out.length}행`);
    setRows(out);
  };

  // 날짜 셀 → YYYY-MM-DD (Date 객체/여러 문자열 형식 모두 처리)
  const fmtDate = (v) => {
    if (v == null || v === "") return "";
    if (v instanceof Date && !isNaN(v)) { const z = (n) => String(n).padStart(2, "0"); return v.getFullYear() + "-" + z(v.getMonth() + 1) + "-" + z(v.getDate()); }
    const s = String(v).trim().replace(/[.\/]/g, "-").replace(/-+/g, "-").replace(/-$/, "");
    const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    return String(v).trim();
  };

  const parseFile = async (file) => {
    setError(""); setResult(null); setRows([]); setDupAck(false); setFileName(file.name);
    try {
      if (typeof XLSX === "undefined") { setError("엑셀 파서(XLSX)가 로드되지 않았습니다. 새로고침 후 다시 시도해주세요."); return; }
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      // 배열(행) 형태로 읽어 '진짜 머리글 행'을 직접 찾는다 → 맨 위 제목 줄이 있어도 안전,
      // '사업장명(지점명)'처럼 괄호가 붙은 열 이름도 인식한다.
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false, blankrows: false });
      if (!aoa.length) { setError("첫 시트에서 데이터를 찾지 못했습니다."); return; }
      let hi = aoa.findIndex((row) => Array.isArray(row) && row.some((c) => { const n = norm(c); return n.includes("사업장명") || n === "사업장"; }));
      if (hi < 0) hi = 0;
      const H = (aoa[hi] || []).map((c) => norm(c));
      const find = (fn) => H.findIndex(fn);
      const idx = {
        id: find((h) => h === "id"),
        name: (() => { let i = find((h) => h.includes("사업장명")); if (i < 0) i = find((h) => h === "사업장" || (h.includes("사업장") && !h.includes("주소") && !h.includes("관리번호") && !h.includes("개시") && !h.includes("코드") && !h.includes("변경"))); return i; })(),
        hq: find((h) => h === "본부" || h.includes("소속본부") || h.includes("소속부서") || h.includes("본부명")),
        manager: find((h) => h === "담당자" || h.includes("사업부담당")),
        orgType: find((h) => h === "구분"),
        contractType: find((h) => h.includes("계약형태") || h.includes("파견도급")),
        workType: find((h) => h.includes("업무내용")),
        address: find((h) => h.includes("주소")),
        mgmtNo: find((h) => h.includes("관리번호")),
        openNo: find((h) => h.includes("개시번호")),
        staff: find((h) => h === "근무인원"),
        startAt: find((h) => h.includes("계약시작일") || h === "시작일"),
        openDate: find((h) => h.includes("사업개시일자") || (h.includes("개시일") && !h.includes("번호"))),
        region: find((h) => h === "지역"),
        alt1: find((h) => h.includes("원가중심점")),
        alt2: find((h) => h.includes("지점명") && !h.includes("사업장명")),
        client: find((h) => h.includes("고객사")),
        status: find((h) => h === "상태"),
      };
      if (idx.name < 0) { setError("'사업장명' 열을 찾지 못했습니다. 파일의 머리글(사업장명·담당자·본부 등)이 있는지 확인하세요."); return; }
      const g = (row, i) => (i >= 0 && i < row.length && row[i] != null) ? String(row[i]).trim() : "";
      const seen = new Set();
      const mapped = [];
      for (let li = hi + 1; li < aoa.length; li++) {
        const row = aoa[li]; if (!Array.isArray(row)) continue;
        const name = g(row, idx.name);
        if (!name || /재직자|사업종료|육아휴직|출산휴가/.test(name) || /^[*※]/.test(name)) continue;
        const idRaw = g(row, idx.id);
        mapped.push(buildRow({
          id: /^\d+$/.test(idRaw) ? parseInt(idRaw) : null,
          name, hqName: g(row, idx.hq), manager: g(row, idx.manager),
          orgType: g(row, idx.orgType), contractType: g(row, idx.contractType),
          workType: g(row, idx.workType), address: g(row, idx.address),
          mgmtNo: g(row, idx.mgmtNo), openNo: g(row, idx.openNo), staffCount: g(row, idx.staff),
          startAt: fmtDate(g(row, idx.startAt)), openDate: fmtDate(g(row, idx.openDate)),
          region: g(row, idx.region), client: g(row, idx.client), status: g(row, idx.status),
          altNames: [g(row, idx.alt1), g(row, idx.alt2)].filter((a, i, arr) => a && !/미신고|미성립|신고예정|확인불가|품의|해당없음/.test(a) && norm(a) !== norm(name) && arr.findIndex(b => norm(b) === norm(a)) === i).join(" | "),
        }, seen));
      }
      if (!mapped.length) { setError("등록할 사업장 데이터를 찾지 못했습니다. (머리글 아래에 데이터가 있는지 확인)"); return; }
      setRows(mapped);
    } catch (e) {
      setError("파일을 읽는 중 오류: " + e.message);
    }
  };

  const stats = React.useMemo(() => {
    const valid = rows.filter(r => !r._noName);
    const dups = valid.filter(r => r._dup);
    const noHq = valid.filter(r => r._hqName && !r._hqMatched);
    const willCreate = valid.filter(r => !r._dup);
    // 기존 사업장 중 본부가 매칭된 것(갱신 가능 대상)
    const willUpdate = dups.filter(r => r.hqId);
    const unmatchedNames = [...new Set(noHq.map(r => r._hqName))];
    const dupNames = dups.map(r => r.name);
    return { total: rows.length, valid: valid.length, dups: dups.length, noHq: noHq.length, willCreate: willCreate.length, willUpdate: willUpdate.length, unmatchedNames, dupNames };
  }, [rows]);

  const doImport = async () => {
    setBusy(true); setError("");
    try {
      // API로 보낼 순수 행(메타 제거). 서버도 중복 사업장명은 스킵함.
      const payload = rows.filter(r => !r._noName).map(({ _hqName, _hqMatched, _hqResolved, _dup, _noName, ...api }) => api);
      const res = await window.WV_API.bulkImportSites(payload, true, updateExisting);
      setResult(res);
      await onDone?.();
    } catch (e) {
      setError(e.message || "등록 실패");
    } finally {
      setBusy(false);
    }
  };

  const cellS = { padding: "5px 8px", borderBottom: "1px solid var(--line)", fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 160 };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 860 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>사업장 엑셀 일괄 등록</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd">
          {error && <div style={{ color: "var(--danger)", fontSize: 13, marginBottom: 12, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>{error}</div>}

          {!result && (
            <>
              <div style={{ fontSize: 13, color: "var(--fg-2)", marginBottom: 10, lineHeight: 1.6 }}>
                <b>엑셀 파일</b>을 올리면 첫 시트를 읽어 미리보기 후 등록합니다.<br />
                인식 컬럼: <span className="mono" style={{ fontSize: 11 }}>ID · 사업장명 · 담당자 · 본부 · 구분 · 계약형태 · 업무내용 · 주소 · 관리번호 · 개시번호 · 개시일자 · 근무 인원 · 시작일 · 상태</span><br />
                <span style={{ color: "var(--fg-3)" }}>※ 맨 위 제목 줄이나 '사업장명(지점명)'처럼 괄호가 붙은 머리글도 자동 인식합니다. <b>ID가 있으면 그 사업장을 정확히 갱신</b>(중복·삭제 없음). 이미 있는 사업장은 새로 만들지 않고 파일에 적힌 값만 고칩니다.</span>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <label className="btn btn-secondary" style={{ cursor: "pointer" }}>
                  <Icon name="upload" size={14} /> 파일 선택
                  <input type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }}
                    onChange={e => { const f = e.target.files?.[0]; if (f) parseFile(f); e.target.value = ""; }} />
                </label>
                <span style={{ color: "var(--fg-4)", fontSize: 12 }}>또는</span>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPaste(v => !v)}>
                  <Icon name="edit" size={14} /> 붙여넣기로 등록
                </button>
                {fileName && <span style={{ marginLeft: 4, fontSize: 13, color: "var(--fg-2)" }}>{fileName}</span>}
              </div>

              {showPaste && (
                <div style={{ marginTop: 10, padding: "10px 12px", background: "var(--bg-sunk)", borderRadius: 8 }}>
                  <div style={{ fontSize: 12.5, color: "var(--fg-2)", marginBottom: 6, lineHeight: 1.6 }}>
                    급여기초 엑셀 등에서 <b>제목줄 포함</b> 범위를 복사해 그대로 붙여넣으세요. <b>필요한 열만 자동으로 골라내고</b> 급여일·보험금액 등 나머지는 무시합니다.<br />
                    <span style={{ color: "var(--fg-3)" }}>※ 자동 인식: 사업장(명) · 소속부서/본부 · 사업부담당자 · 계약형태 · 업무내용 · 주소 · 산재(사업)개시번호 · 근무 인원</span>
                  </div>
                  <textarea value={pasteText} onChange={e => setPasteText(e.target.value)}
                    placeholder={"여기에 붙여넣기 (엑셀에서 Ctrl+C 한 내용 그대로)\n예)\n사업장\t소속부서\t업무내용\t계약형태\t사업장 주소지\n삼성이앤에이평택캠프\tFM사업본부\t종합\t도급\t경기도 평택시 ..."}
                    rows={6}
                    style={{ width: "100%", fontSize: 12.5, fontFamily: "monospace", padding: "8px 10px", border: "1px solid var(--line)", borderRadius: 7, boxSizing: "border-box", resize: "vertical" }} />
                  <div style={{ marginTop: 8 }}>
                    <button type="button" className="btn btn-primary btn-sm" disabled={!pasteText.trim()} onClick={() => parsePaste(pasteText)}>
                      <Icon name="check" size={13} /> 붙여넣기 분석
                    </button>
                  </div>
                </div>
              )}

              {rows.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  {/* 요약 */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                    <span className="chip chip-success">등록 예정 {stats.willCreate}</span>
                    <span className="chip">전체 {stats.valid}</span>
                    {stats.dups > 0 && <span className="chip chip-warning">기존 수정 {stats.dups}</span>}
                    {stats.noHq > 0 && <span className="chip chip-rejected">본부 미매칭 {stats.noHq}</span>}
                  </div>
                  {stats.unmatchedNames.length > 0 && (
                    <div style={{ fontSize: 12, color: "#c2410c", marginBottom: 10, padding: "8px 10px", background: "var(--bg-sunk)", borderRadius: 6 }}>
                      ⚠️ 매칭 안 된 본부명: {stats.unmatchedNames.join(", ")}<br />
                      <span style={{ color: "var(--fg-3)" }}>이 사업장들은 본부 미지정으로 등록됩니다. 먼저 본부를 만들거나 파일의 본부명을 맞춰주세요.</span>
                    </div>
                  )}
                  {/* 중복 안전장치 — 이미 등록된 사업장이 있으면 확인 후에만 진행 */}
                  {stats.dups > 0 && (
                    <div style={{ marginBottom: 12, padding: "10px 12px", background: "#fff7ed", border: "1px solid #fdba74", borderRadius: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#c2410c", marginBottom: 6 }}>
                        이미 등록된 사업장이 {stats.dups}건 있습니다. 새로 만들지 않고 <u>파일에 적힌 값만 고칩니다.</u> 빈칸은 그대로 둡니다. 이름, 담당자, 상태는 파일에 ID가 있을 때만 고칩니다.
                      </div>
                      <div style={{ maxHeight: 96, overflowY: "auto", fontSize: 12, color: "var(--fg-2)", background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 6, padding: "6px 8px", marginBottom: 8 }}>
                        {stats.dupNames.map((n, i) => <div key={i}>· {n}</div>)}
                      </div>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", color: "var(--fg)" }}>
                        <input type="checkbox" checked={dupAck} onChange={e => setDupAck(e.target.checked)} style={{ cursor: "pointer" }} />
                        위 사업장을 확인했습니다. (신규 {stats.willCreate}건 등록, 기존 {stats.dups}건 수정)
                      </label>
                      {/* 기존 사업장의 본부(소속)만 갱신하고 싶을 때 — 지사/본부 재연결용 */}
                      <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", color: "var(--fg)", marginTop: 8, paddingTop: 8, borderTop: "1px dashed #fdba74" }}>
                        <input type="checkbox" checked={updateExisting} onChange={e => setUpdateExisting(e.target.checked)} style={{ cursor: "pointer", marginTop: 2 }} />
                        <span>기존 사업장의 <b>본부(소속)도 갱신</b>합니다.
                          <span style={{ display: "block", fontWeight: 400, fontSize: 12, color: "var(--fg-3)" }}>
                            파일의 ‘본부’ 열로 매칭된 기존 사업장 <b>{stats.willUpdate}건</b>의 소속도 바꿉니다. 지사·본부 재연결에 사용하세요.
                          </span>
                        </span>
                      </label>
                    </div>
                  )}
                  {/* 미리보기 (상위 12행) */}
                  <div style={{ maxHeight: 280, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
                    <table style={{ borderCollapse: "collapse", width: "100%" }}>
                      <thead>
                        <tr style={{ position: "sticky", top: 0, background: "var(--bg-sunk)" }}>
                          {["사업장명", "담당자", "본부(매칭)", "계약형태", "업무내용", "근무 인원", "상태"].map(h =>
                            <th key={h} style={{ ...cellS, fontWeight: 700, textAlign: "left" }}>{h}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(0, 12).map((r, i) => (
                          <tr key={i} style={{ background: r._noName ? "#fef2f2" : r._dup ? "var(--bg-sunk)" : "transparent" }}>
                            <td style={cellS}>{r.name || <span style={{ color: "var(--danger)" }}>(비어있음)</span>}{r._dup && <span style={{ color: "#c2410c", fontSize: 10 }}> 기존</span>}</td>
                            <td style={cellS}>{r.manager}</td>
                            <td style={cellS}>{r._hqMatched ? r._hqResolved : <span style={{ color: "#c2410c" }}>{r._hqName || "-"} ✕</span>}</td>
                            <td style={cellS}>{r.contractType}</td>
                            <td style={cellS}>{r.workType}</td>
                            <td style={cellS}>{r.staffCount}</td>
                            <td style={cellS}>{r.status === "inactive" ? "종료" : !r.status && r._dup ? "그대로" : "운영중"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {rows.length > 12 && <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 6 }}>… 외 {rows.length - 12}행</div>}
                </div>
              )}
            </>
          )}

          {result && (
            <div style={{ fontSize: 14, lineHeight: 1.8 }}>
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>일괄 등록 완료</div>
              <div>• 신규 등록: <b style={{ color: "var(--primary)" }}>{result.created}</b>건</div>
              {result.updated > 0 && <div>• 기존 사업장 수정: <b style={{ color: "#16a34a" }}>{result.updated}</b>건</div>}
              {result.openNoIgnored > 0 && <div style={{ color: "var(--fg-3)" }}>• 개시번호 칸이 번호가 아니라(미성립·미신고 등) 저장하지 않은 곳: <b>{result.openNoIgnored}</b>건</div>}
              <div>• 건너뜀: {result.skipped}건</div>
              {result.errors?.length > 0 && (
                <div style={{ marginTop: 8, color: "var(--danger)" }}>
                  • 실패 {result.errors.length}건:
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 12 }}>
                    {result.errors.slice(0, 8).map((e, i) => <li key={i}>{e.name || `${e.row}행`}: {e.reason}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="modal-ft">
          {!result ? (
            <>
              <button className="btn btn-secondary" onClick={onClose} disabled={busy}>취소</button>
              {stats.dups > 0 && !dupAck && !updateExisting && rows.length > 0 && (
                <span style={{ fontSize: 12, color: "#c2410c", alignSelf: "center", marginRight: 4 }}>위의 확인 칸을 눌러 주세요</span>
              )}
              <button className="btn btn-primary" onClick={doImport}
                disabled={busy || !stats.valid || (stats.dups > 0 && !dupAck && !updateExisting)}>
                {busy ? <><span className="login-spinner" /> 처리 중…</> : <><Icon name="check" size={14} />
                  {[stats.willCreate > 0 && `${stats.willCreate}건 등록`, stats.dups > 0 && `${stats.dups}건 수정`].filter(Boolean).join(", ") || "등록"}
                </>}
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={onClose}>닫기</button>
          )}
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// 사업장명 정리 — 이름 뒤 (HR)(FM)(CRM)(대구)(부산)(광주)(대전)(공항) 접미사 제거.
// 단, 접미사를 떼면 다른 사업장과 이름이 겹치는 경우(같은 고객사 다지역)는 건드리지 않음.
// ─────────────────────────────────────────────────────────────
const SITE_SUFFIX_RE = /\s*\((?:HR|FM|CRM|대구|부산|광주|대전|공항)\)\s*$/i;
const SiteNameCleanupModal = ({ sites = [], onDone, onClose }) => {
  const [busy, setBusy] = React.useState(false);
  const [ack, setAck] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const [error, setError] = React.useState("");

  const plan = React.useMemo(() => {
    const items = sites.map(s => {
      const name = String(s.사업장명 || s.name || "").trim();
      const stripped = name.replace(SITE_SUFFIX_RE, "").trim();
      return { id: s.id, name, stripped, changed: stripped !== "" && stripped !== name };
    });
    // 최종 이름(변경 후) 기준 그룹핑 → 충돌 감지
    const byResult = {};
    items.forEach(it => {
      const key = it.changed ? it.stripped : it.name;
      (byResult[key] = byResult[key] || []).push(it);
    });
    const renames = [];
    const collided = [];
    items.forEach(it => {
      if (!it.changed) return;
      if ((byResult[it.stripped] || []).length > 1) collided.push(it);   // 겹침 → 유지
      else renames.push({ id: it.id, name: it.stripped, from: it.name });
    });
    // 충돌 그룹명(중복 제거)
    const collisionBases = [...new Set(collided.map(c => c.stripped))];
    return { renames, collided, collisionBases };
  }, [sites]);

  const apply = async () => {
    setBusy(true); setError("");
    try {
      const res = await window.WV_API.renameSitesBulk(plan.renames.map(r => ({ id: r.id, name: r.name })));
      setResult(res);
      await onDone?.();
    } catch (e) {
      setError(e.message || "정리 실패");
    } finally { setBusy(false); }
  };

  const cellS = { padding: "5px 10px", borderBottom: "1px solid var(--line)", fontSize: 12.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 340 };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 720 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>사업장명 정리</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd">
          {error && <div style={{ color: "var(--danger)", fontSize: 13, marginBottom: 12, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>{error}</div>}

          {!result && (
            <>
              <div style={{ fontSize: 13, color: "var(--fg-2)", marginBottom: 10, lineHeight: 1.6 }}>
                사업장명 뒤의 <b>(HR) (FM) (CRM) (대구) (부산) (광주) (대전) (공항)</b> 접미사를 제거합니다.<br />
                <span style={{ color: "var(--fg-3)" }}>※ 접미사를 떼면 다른 사업장과 이름이 겹치는 경우(예: 중소벤처기업진흥공단 6곳)는 <b>그대로 유지</b>합니다.</span>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                <span className="chip chip-success">정리 예정 {plan.renames.length}</span>
                {plan.collisionBases.length > 0 && <span className="chip chip-warning">충돌로 유지 {plan.collided.length}</span>}
              </div>

              {plan.collisionBases.length > 0 && (
                <div style={{ fontSize: 12, color: "#c2410c", marginBottom: 10, padding: "8px 10px", background: "var(--bg-sunk)", borderRadius: 6 }}>
                  유지되는(겹침) 그룹: {plan.collisionBases.join(", ")}
                </div>
              )}

              {plan.renames.length === 0 ? (
                <div style={{ padding: 30, textAlign: "center", color: "var(--fg-3)", fontSize: 13 }}>
                  정리할 접미사가 있는 사업장이 없습니다.
                </div>
              ) : (
                <>
                  <div style={{ maxHeight: 300, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
                    <table style={{ borderCollapse: "collapse", width: "100%" }}>
                      <thead>
                        <tr style={{ position: "sticky", top: 0, background: "var(--bg-sunk)" }}>
                          <th style={{ ...cellS, fontWeight: 700, textAlign: "left" }}>현재 이름</th>
                          <th style={{ ...cellS, fontWeight: 700, textAlign: "left" }}>→ 변경 후</th>
                        </tr>
                      </thead>
                      <tbody>
                        {plan.renames.slice(0, 100).map((r, i) => (
                          <tr key={i}>
                            <td style={{ ...cellS, color: "var(--fg-3)" }}>{r.from}</td>
                            <td style={{ ...cellS, fontWeight: 600 }}>{r.name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {plan.renames.length > 100 && <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 6 }}>… 외 {plan.renames.length - 100}건</div>}

                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", marginTop: 12 }}>
                    <input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} style={{ cursor: "pointer" }} />
                    위 {plan.renames.length}건의 이름 변경을 확인했습니다.
                  </label>
                </>
              )}
            </>
          )}

          {result && (
            <div style={{ fontSize: 14, lineHeight: 1.8 }}>
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>✅ 정리 완료</div>
              <div>• 이름 변경: <b style={{ color: "var(--primary)" }}>{result.updated}</b>건</div>
              {result.errors?.length > 0 && (
                <div style={{ marginTop: 8, color: "var(--danger)" }}>
                  • 실패 {result.errors.length}건
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 12 }}>
                    {result.errors.slice(0, 8).map((e, i) => <li key={i}>{e.name || e.id}: {e.reason}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="modal-ft">
          {!result ? (
            <>
              <button className="btn btn-secondary" onClick={onClose} disabled={busy}>취소</button>
              <button className="btn btn-primary" onClick={apply} disabled={busy || plan.renames.length === 0 || !ack}>
                {busy ? <><span className="login-spinner" /> 정리 중…</> : <><Icon name="check" size={14} /> {plan.renames.length}건 정리</>}
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={onClose}>닫기</button>
          )}
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { ManageSitesView, SiteFormModal, HQFormModal, SiteBulkImportModal, SiteNameCleanupModal });
