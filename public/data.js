// 윌앤비전 안전보건관리 게시판 - mock data
window.WV_DATA = (() => {
  // 실시간 오늘 날짜 (자정 0시 기준으로 D-day 계산 정확하게)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const fmt = (d) => d.toISOString().slice(0, 10);
  const daysFromNow = (n) => {
    const d = new Date(today);
    d.setDate(d.getDate() + n);
    return fmt(d);
  };
  const daysAgo = (n) => daysFromNow(-n);

  // 8 categories with their post style types
  const categories = [
    { id: "board-docs",       name: "게시판 게시 서류",           type: "board",        desc: "안전보건위원회 회의록, 산업안전보건법 게시 의무 자료", icon: "doc",      count: 0 },
    { id: "procedures",       name: "절차서 및 지침서",           type: "board",        desc: "전사 안전보건 표준 절차서, 작업별 안전 지침", icon: "book",     count: 0 },
    { id: "training",         name: "안전보건교육",               type: "form",         desc: "정기/특별 안전보건교육 양식 및 수료 제출", icon: "graduation", count: 0 },
    { id: "risk-assessment",  name: "위험성평가",                 type: "form",         desc: "정기·수시 위험성평가 양식, 부서별 작성", icon: "alert",    count: 0 },
    { id: "msds",             name: "물질안전보건자료 (MSDS)",     type: "board-form",   desc: "화학물질 MSDS 비치 자료 및 제출 양식", icon: "flask",    count: 0 },
    { id: "ergonomic",        name: "근골격계부담작업 유해요인조사", type: "board",        desc: "3년 1회 정기 조사 및 수시 조사 자료", icon: "body",     count: 0 },
    { id: "signage",          name: "안전보건표지",               type: "library",      desc: "현장 부착용 표지, 라벨, 안내문 다운로드", icon: "sign",     count: 0 },
    { id: "posters",          name: "안전보건 포스터",            type: "library",      desc: "월간 캠페인 포스터, 게시판 부착용 자료", icon: "image",    count: 0 },
    { id: "worker-feedback",  name: "종사자 의견 청취",           type: "form",         desc: "산업안전보건법 제4조 7호에 따라 종사자의 안전보건 관련 의견 청취", icon: "comment", count: 0 },
  ];

  const typeLabel = {
    board: "게시판형",
    form: "양식생성형",
    "board-form": "게시판 + 양식",
    library: "자료실형",
    link: "외부 링크",
  };

  const roles = [
    { id: "admin",        name: "관리자(시스템관리자)", desc: "전체 권한 · 계정/설정 관리",            kind: "system",   siteAdmin: true,  color: "#1e5fcf", builtin: true },
    { id: "ceo",          name: "대표자",       desc: "전사 열람 · 최종 승인",                   kind: "internal", siteAdmin: true,  color: "#b45309", builtin: true },
    { id: "hs_chief",     name: "안전보건관리책임자", desc: "전사 열람 · 승인",                    kind: "internal", siteAdmin: true,  color: "#0f766e", builtin: true },
    { id: "safety",       name: "안전관리자",   desc: "업로드 · 수정 · 승인",                    kind: "internal", siteAdmin: true,  color: "#1f8a5b", builtin: true },
    { id: "manager",      name: "팀장",         desc: "소속 본부 전체 열람 · 작성 · 사업장 관리", kind: "internal", siteAdmin: true,  color: "#be185d", builtin: true },
    { id: "team",         name: "팀 공용",       desc: "본부 공용계정(계정 이름=본부명) · 소속 본부 전체 사업장", kind: "internal", siteAdmin: false, color: "#0369a1", builtin: true },
    { id: "staff",        name: "팀원",          desc: "지원부서 개인 계정 · 공통 메뉴(노무지원·인사·총무·회계팀은 사업장관리 포함)", kind: "internal", siteAdmin: false, color: "#7280a5", builtin: true },
    { id: "biz_manager",  name: "사업 담당자",   desc: "운영본부 개인 계정 · 계정에 지정된 사업장만",        kind: "internal", siteAdmin: false, color: "#4338ca", builtin: true },
    { id: "site_manager", name: "현장대리인",   desc: "단위 사업장 직원",  kind: "site",     siteAdmin: false, color: "#8b5cf6", builtin: true },
    { id: "edu",          name: "교육 담당",     desc: "안전보건교육 전권 · 교육일지 전사 열람·수정 · 교육종류 관리 · 교육자료 올리기", kind: "internal", siteAdmin: false, color: "#0e7490", builtin: true },
    { id: "exec",         name: "임원",          desc: "전사 사업장 현황 열람 · 보기만 (작성/수정/승인 불가)", kind: "internal", siteAdmin: false, color: "#a16207", builtin: true },
    { id: "viewer",       name: "열람 전용",     desc: "보기만 · 작성/수정/승인 불가",            kind: "internal", siteAdmin: false, color: "#64748b", builtin: true },
  ];

  // ─── 메뉴 카탈로그 (권한별 ON/OFF 대상) ───
  //   현행 메뉴바 구조와 같은 묶음(홈 · 이행·법령 · 카테고리 · 사고·재해 · 관리).
  //   '권한 역할 관리' 화면은 실제 카테고리·메뉴 구성 설정을 불러와 이 묶음을 현행에 맞게 다시 만든다(이 목록은 불러오기 전 기본값).
  const menuCatalog = [
    { id: "dashboard",           name: "홈 화면",            group: "홈" },
    { id: "safety-board",        name: "안전보건게시판",     group: "홈" },
    { id: "home-notice",         name: "전사공지",           group: "홈" },
    { id: "submissions",         name: "이행사항 제출현황",   group: "사업장관리" },
    { id: "site-opendate",       name: "사업개시번호 찾기",   group: "사업장관리" },
    { id: "accident-rate",       name: "사업장 산업재해 현황 조회 (산업재해율)", group: "사업장관리" },
    { id: "industrial-accident", name: "산업재해현황",       group: "사업장관리" },
    { id: "tool-org-chart",      name: "안전보건 조직도",    group: "사업장관리" },
    { id: "supervisors",         name: "관리감독자 선임현황", group: "사업장관리" },
    { id: "team-sites",          name: "우리 팀 담당 사업장 지정", group: "사업장관리" },
    { id: "manage-sites",        name: "사업장 정보 관리",   group: "사업장관리" },
    { id: "sd-intro",            name: "중대재해처벌법이란?", group: "중대재해처벌법 대응" },
    { id: "serious-disaster",    name: "중대재해처벌법 대응 서류", group: "중대재해처벌법 대응" },
    { id: "cat:risk-assessment", name: "위험성평가",         group: "상단 메뉴 카테고리" },
    { id: "cat:training",        name: "안전보건교육",       group: "상단 메뉴 카테고리" },
    { id: "cat:msds",            name: "물질안전보건자료",   group: "상단 메뉴 카테고리" },
    { id: "cat:worker-feedback", name: "종사자 의견 청취",   group: "안전보건자료실" },
    { id: "cat:board-docs",      name: "게시판 게시 서류",   group: "안전보건자료실" },
    { id: "cat:procedures",      name: "절차서 및 지침서",   group: "안전보건자료실" },
    { id: "cat:ergonomic",       name: "근골격계 부담작업",  group: "안전보건자료실" },
    { id: "cat:signage",         name: "안전보건표지",       group: "안전보건자료실" },
    { id: "cat:posters",         name: "안전보건 포스터",    group: "안전보건자료실" },
    { id: "cat:accident-cases",  name: "사고 사례 전파",     group: "홈" },
    { id: "legal-checker",       name: "법적의무 자동판정",  group: "법령" },
    { id: "legal-search",        name: "법령 검색",          group: "법령" },
    { id: "legal-ai",            name: "AI에게 질문하기",    group: "법령" },
    { id: "legal-qa",            name: "질의회시 DB",        group: "법령" },
    { id: "manage-categories",   name: "카테고리 관리",      group: "관리" },
    { id: "manage-banners",      name: "홈 배너 관리",       group: "관리" },
    { id: "manage-approvals",    name: "가입 승인 관리",     group: "관리" },
    { id: "manage-users",        name: "계정 목록 관리",     group: "관리" },
    { id: "manage-roles",        name: "권한 역할 관리",     group: "관리" },
    { id: "staff-help",          name: "직원 문의 해결",     group: "관리" },
  ];

  // 개별 설정(menuOverrides)에 새 권한 항목(게시판·산업재해·중대재해·홈배너)이 들어간 이후 저장분 표시.
  //   이 표시가 없는 옛 저장분은 새 항목을 '예전 규칙대로' 허용 → 기존 계정이 갑자기 메뉴를 잃지 않게 함.
  // 저장된 상단 메뉴 순서(saved)와 현재 존재하는 메뉴(defaults, 기본 순서)를 합친다.
  //   · 저장 순서 중 지금 없는 메뉴는 빼고, 저장 순서에 없던 새 메뉴는 '기본 순서상 바로 앞 메뉴' 뒤에 끼워 넣는다.
  //   → 카테고리를 상단으로 올리거나 내려도 관리자가 정해 둔 나머지 순서는 그대로 유지된다.
  //   (예전엔 메뉴 개수가 다르면 저장 순서 전체를 버리고 기본 순서로 되돌렸음)
  window.WV_mergeMenuOrder = (saved, defaults) => {
    const want = new Set(defaults);
    const out = [];
    (Array.isArray(saved) ? saved : []).forEach((id) => { if (want.has(id) && !out.includes(id)) out.push(id); });
    defaults.forEach((id, i) => {
      if (out.includes(id)) return;
      let at = 0;
      for (let j = i - 1; j >= 0; j--) { const k = out.indexOf(defaults[j]); if (k >= 0) { at = k + 1; break; } }
      out.splice(at, 0, id);
    });
    return out;
  };

  // 자료실 부서 구분(본부 기준) 표시 순서 — 자료 등록 화면·자료실·상단 메뉴가 같은 순서를 씀
  window.WV_EDU_DEPTS = ["공통", "CRM 사업본부", "HR 사업본부", "FM 사업본부", "공항사업본부", "IT사업본부", "부산사업본부", "대구사업본부", "대전사업본부", "광주사업본부", "물류사업본부", "KBCI", "동부캐리어", "윌비모터스", "위드윌"];

  window.WV_PERM_V2 = "perm:v2";
  window.WV_IA_ROLES = ["admin", "ceo", "hs_chief", "safety"];   // 산업재해 관리를 보던 역할(예전 고정 규칙)
  window.WV_permLegacyAdd = (set, role) => {
    set.add("safety-board"); set.add("serious-disaster");
    if (window.WV_IA_ROLES.includes(role)) set.add("industrial-accident");
    if (set.has("manage-categories")) set.add("manage-banners");
    ["home-notice", "sd-intro"].forEach((x) => set.add(x));
    if (set.has("cat:risk-assessment")) { set.add("site-opendate"); set.add("accident-rate"); }
    if (set.has("submissions")) { set.add("supervisors"); }
    if (set.has("legal-checker")) { set.add("legal-search"); set.add("legal-ai"); }
    // 질의회시 DB(legal-qa)는 시스템 관리자만 — 자동으로 붙여주지 않음(소유자 요청)
    if (role !== "admin") set.delete("legal-qa");
    set.delete("field-inspection");   // 현장점검보고서 기능 폐지(소유자 요청)
    return set;
  };

  // ─── 역할별 기본 접근 메뉴 ───
  const allMenus = menuCatalog.map(m => m.id);
  const SYS_ONLY = ["manage-categories", "manage-banners", "manage-approvals", "manage-users", "manage-roles", "staff-help"];   // 시스템 관리자 전용 화면
  const adminMenus = allMenus;
  const NOT_IA = (m) => m !== "industrial-accident";   // 산업재해 관리는 관리자·대표자·안전보건관리책임자·안전관리자만(예전 고정 규칙)
  const ADMIN_ONLY = ["legal-qa"];   // 질의회시 DB는 시스템 관리자만(소유자 요청)
  const safetyMenus = allMenus.filter(m => !SYS_ONLY.includes(m) && !ADMIN_ONLY.includes(m));
  // 팀 공용(구 팀장·일반직원 통합): 모든 카테고리 + 사업장 관리 + 운영 기능 전부 접근.
  // 관리자 전용 설정(계정 관리·권한 관리·카테고리 관리·가입 승인 관리)만 제외.
  const teamMenus = allMenus.filter(m => NOT_IA(m) && !SYS_ONLY.includes(m) && !ADMIN_ONLY.includes(m));
  const managerMenus = teamMenus;
  // 팀원(지원부서 개인 계정): 공통 메뉴만. 사업장관리 묶음은 제외. 위험성평가는 본사 표준 자료를 누구나 보도록 연다(소유자 요청 2026-12-24)
  //   단 이행사항 제출현황은 연다(소유자 승인 2026-12-23): 본부별로 합친 현황만 보이고 사업장 이름은 서버가 보내지 않음
  //   (노무지원·인사·총무·회계팀은 부서에 따라 추가: window.WV_menusFor)
  const SITE_GROUP_MENUS = menuCatalog.filter(m => m.group === "사업장관리").map(m => m.id);
  const staffMenus = teamMenus.filter(m => m === "submissions" || !SITE_GROUP_MENUS.includes(m));
  // 현장대리인: 카테고리는 모두 노출 (자료실 접근 막을 이유 없음).
  // 단 관리자 전용 시스템 메뉴(계정/역할/카테고리/가입승인)는 제외.
  const siteManagerMenus = allMenus.filter(m =>
    NOT_IA(m) && !ADMIN_ONLY.includes(m) &&
    !["manage-categories", "manage-banners", "manage-users", "manage-roles", "manage-approvals", "staff-help"].includes(m)
  );
  // site_staff = site_manager 와 동일 권한 (현장대리인으로 통합)
  const siteStaffMenus = siteManagerMenus;
  // 대표자·안전보건관리책임자 = 안전관리자와 동일(권한 같고 직책만 다름)
  const ceoMenus = safetyMenus;
  // 사업 담당자: 팀 공용과 동일하게 작성·올리기·사업장 관리까지. 관리자 전용 설정(계정/권한/카테고리/가입승인)만 제외.
  const bizManagerMenus = teamMenus;
  // 열람 전용: 보기만. 메뉴는 보되 능력(can)에서 작성/제출/승인 전부 차단.
  //   지사장님 등 열람 전용 계정도 '사업장 정보 관리'는 조회할 수 있어야 함(소유자 요청) → 시스템 설정만 숨김.
  const viewerMenus = allMenus.filter(m => NOT_IA(m) && !SYS_ONLY.includes(m) && !ADMIN_ONLY.includes(m));
  // 임원: 전 사업장 현황 열람(보기만). 사업장 정보 관리도 조회 가능(소유자 요청). 산업재해·시스템 관리 화면은 제외.
  const execMenus = allMenus.filter(m => NOT_IA(m) && !SYS_ONLY.includes(m) && !ADMIN_ONLY.includes(m));
  const onlyCategories = (ids) => ["dashboard", "submissions", ...ids.map(i => "cat:" + i)];
  const roleMenus = {
    admin:        adminMenus,
    ceo:          ceoMenus,
    hs_chief:     ceoMenus,
    safety:       safetyMenus,
    manager:      managerMenus,
    team:         teamMenus,
    staff:        staffMenus,
    biz_manager:  bizManagerMenus,
    site_manager: siteManagerMenus,
    site_staff:   siteStaffMenus,
    viewer:       viewerMenus,
    exec:         execMenus,
    edu:          teamMenus,
  };

  const can = {
    // 글쓰기(upload)는 관리자·안전관리자·안전보건관리책임자만 — 그 외는 열람·제출만
    admin:         { upload: true,  manageCategory: true,  manageUser: true,  manageRole: true,  approveSignup: true,  approve: true,  submit: true,  comment: true },
    // 대표자·안전보건관리책임자 = 안전관리자와 동일 권한(직책만 다름)
    ceo:           { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: true,  approve: true,  submit: true,  comment: true },
    hs_chief:      { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: true,  approve: true,  submit: true,  comment: true },
    safety:        { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: true,  approve: true,  submit: true,  comment: true },
    // 사업 담당자: 팀 공용과 동일(작성·올리기·제출·사업장관리). 승인·관리자설정만 X.
    biz_manager:   { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: true,  comment: true },
    // 열람 전용: 보기만. 작성·제출·승인·댓글 전부 X.
    // 교육 담당(교육운영팀): 팀 공용과 같은 운영 권한 + 안전보건교육 전권(화면에서 별도 처리)
    edu:           { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: true,  comment: true },
    exec:          { upload: false, manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: false, comment: false },
    viewer:        { upload: false, manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: false, comment: false },
    // 팀 공용(팀장·일반직원 통합): 게시판 글쓰기 포함 모든 운영 접근. 관리자 설정(계정/권한/카테고리/가입승인)만 제외.
    manager:       { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: true,  comment: true },
    team:          { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: true,  comment: true },
    staff:         { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: true,  comment: true },
    // 현장대리인: 본인 사업장 이행 제출만. 글쓰기 X.
    site_manager:  { upload: false, manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: true,  comment: true },
    site_staff:    { upload: false, manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: true,  comment: true },
    "ext-general": { upload: false, manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: false, comment: true },
    "ext-partner": { upload: true,  manageCategory: false, manageUser: false, manageRole: false, approveSignup: false, approve: false, submit: true,  comment: true },
  };

  // 실제 계정은 DB(users 테이블)에서 API로 불러옵니다. 여기는 더 이상 가짜 시드 명단을 두지 않음.
  // (배열 자체는 유지 — 일부 화면이 WV_DATA.users.find(...) fallback으로 참조하므로 빈 배열이어야 안전)
  const users = [];

  const posts = [];

  const signupRequests = [];

  const submissions = [];

  const depts = ["대표이사실", "감사실", "안전보건전담조직", "CRM 운영1팀", "CRM 운영3팀", "CRM 운영4팀", "HR 파견파트", "HR 유통파트", "HR 한국인삼공사", "HR 한국인삼공대형마트", "FM 운영팀", "공항사업본부", "대구사업본부", "부산사업본부", "대전사업본부", "광주사업본부", "윌비모터스", "물류사업본부", "동부캐리"];

  const activity = [];

  return { today, fmt, daysFromNow, daysAgo, categories, typeLabel, roles, menuCatalog, roleMenus, can, users, signupRequests, posts, submissions, depts, activity, SITE_GROUP_MENUS };
})();

// ── 팀원(지원부서) 중 부서별 추가 권한 (소유자 요청 2026-12-11) ──
//   노무지원·인사·총무·회계팀 = 사업장관리 메뉴 + 전 사업장 열람. 위험성평가 메뉴는 모든 권한에 열려 있다
//   (서버 index.js의 SUPPORT_SITE_DEPT_RE와 같은 기준)
window.WV_SUPPORT_SITE_RE = /노무지원|인사|총무|회계/;
// 채용팀 팀원·IT사업본부: 전 사업장 목록을 보기만 하고 사업개시번호 찾기를 쓴다(서버 viewOnlyDept 와 같은 기준)
//   IT사업본부는 맡아 운영하는 사업장이 없는 지원부서라 팀장·사업 담당자 등도 같다. 열람 범위를 따로 정해 둔 임원은 그 범위를 따른다
window.WV_isIT = (u) => !!u && ["staff", "biz_manager", "manager", "team", "viewer", "exec"].includes(u.role) && (u.role === "staff" ? /(?<![A-Za-z])IT(?![A-Za-z])/i : /(?<![A-Za-z])IT(사업|운영)?본부/i).test(window.WV_deptTeamKey(u))
  && !(u.role === "staff" && window.WV_SUPPORT_SITE_RE.test(window.WV_deptTeamKey(u))) && !(u.role === "exec" && String(u.extraHqIds || "").trim());
window.WV_isSiteViewer = (u) => !!u && (window.WV_isIT(u) || (u.role === "staff" && /채용/.test(window.WV_deptTeamKey(u)) && !window.WV_SUPPORT_SITE_RE.test(window.WV_deptTeamKey(u))));
// 사업장을 맡지 않고 다른 본부를 지원하는 본부(소유자 확정: IT사업본부). 사업장 화면의 본부 목록에 넣지 않는다
//   혹시 사업장이 등록돼 있으면 그 사업장이 화면에서 사라지지 않게 보여준다
window.WV_siteHQs = (hqs, sites) => (hqs || []).filter(h => !/IT사업본부/i.test(String(h.name || "").replace(/\s/g, "")) || (sites || []).some(s => String(s.hqId) === String(h.id)));
// 맡아 운영하는 사업장이 없는 지원부서 계정인가(위험성평가에서 본사 표준 자료를 앞세운다). 노무지원·인사팀은 여러 본부 평가를 쓰므로 뺀다
window.WV_noOwnSites = (u) => !!u && !String(u.siteIds || "").trim() && (window.WV_isIT(u) || (u.role === "staff" && !/노무지원|인사/.test(window.WV_deptTeamKey(u))));
// 역할 id 를 화면에 보여줄 이름으로(모르는 역할은 id 그대로)
window.WV_roleName = (id) => { const r = ((window.WV_DATA && window.WV_DATA.roles) || []).find(x => x.id === id); return (r && r.name) || id || "미지정"; };
// 가입 승인 확인창 문구(가입 승인 관리 · 계정 목록 관리 공통)
window.WV_approveText = (u) => `[${u.name}] (${u.email}) 의 가입을 승인하시겠습니까?\n소속: ${window.WV_deptTeam(u) || "미입력"}\n권한: ${window.WV_roleName(u.role)}\n`
  + (u.role === "staff" && (window.WV_SUPPORT_SITE_RE.test(window.WV_deptTeamKey(u)) || window.WV_isSiteViewer(u)) ? "이 부서의 팀원은 전 사업장을 볼 수 있습니다. 소속이 맞는지 꼭 확인해 주세요.\n" : "")
  + "승인 시 즉시 로그인 가능합니다.";
// 부서와 팀을 함께 쓴 글자. 화면에 소속을 보여줄 때 쓴다(권한 판정은 아래 WV_deptTeamKey).
window.WV_deptTeam = (u) => {
  const d = String((u && u.dept) || "").trim(), t = String((u && u.team) || "").trim();
  return !t || d.replace(/\s/g, "").includes(t.replace(/\s/g, "")) ? d : (d + " " + t).trim();
};
// 권한 판정용 글자(띄어쓰기 무시). 서버 index.js deptTeamText 와 같은 기준
window.WV_deptTeamKey = (u) => [u && u.dept, u && u.team].map(v => String(v || "").replace(/\s/g, "")).join("/");
// 이 계정이 보는 사업장 범위: all(전사) · hq(소속 본부) · assigned(계정에 지정된 사업장) · none(없음)
window.WV_siteScope = (user, roleOverride) => {
  if (!user) return "none";
  const r = roleOverride || user.role;
  if (window.WV_isSiteViewer({ ...user, role: r })) return "all";   // 목록 보기만. 고칠 수 있는지는 서버와 화면(WV_isSiteViewer)이 따로 막는다
  // 대표자(ceo)는 '자기 회사(본부/계열사)만' 봄. 단 윌앤비전 대표이사 이화택님만 전사·계열사 전부 열람.
  if (r === "ceo") return /이화택/.test(String(user.name || "")) ? "all" : "hq";
  // 임원: 원칙은 '자기 사업본부만'. 전사 열람으로 지정된 분(extraHqIds에 '*')만 윌앤비전 전체(계열사 제외).
  if (r === "exec") {
    return String(user.extraHqIds || "").split(",").map(s => s.trim()).includes("*") ? "wv" : "hq";
  }
  if (["admin", "safety", "hs_chief", "edu"].includes(r)) return "all";
  if (r === "biz_manager" || r === "site_manager" || r === "site_staff") return "assigned";
  if (r === "staff") {
    if (window.WV_SUPPORT_SITE_RE.test(window.WV_deptTeamKey(user))) return "all";
    return String(user.siteIds || "").trim() ? "assigned" : "none";
  }
  return "hq";   // team(팀 공용)·manager(팀장)·viewer 등
};
// 이 계정의 기본 메뉴 = 역할 기본 메뉴 + (팀원이면) 부서별 추가 메뉴
window.WV_menusFor = (user, role) => {
  const D = window.WV_DATA;
  const base = (D.roleMenus[role] || []).slice();
  if (role === "staff" && user) {
    const dept = window.WV_deptTeamKey(user);
    const add = [];
    if (window.WV_SUPPORT_SITE_RE.test(dept)) add.push(...D.SITE_GROUP_MENUS.filter(m => m !== "industrial-accident"));
    add.forEach(m => { if (!base.includes(m)) base.push(m); });
  }
  if (user && window.WV_isSiteViewer({ ...user, role })) {
    ["manage-sites", "site-opendate", "accident-rate"].forEach(m => { if (!base.includes(m)) base.push(m); });
    // 채용팀은 이행사항 제출현황도 뺀다. IT사업본부는 다른 지원부서처럼 본부별 현황을 본다
    const drop = ["supervisors", "team-sites"].concat(window.WV_isIT({ ...user, role }) ? [] : ["submissions"]);
    return base.filter(m => !drop.includes(m));
  }
  return base;
};

// ── 카테고리 하위메뉴 카탈로그 (사이드바 날개 + 카테고리 관리 공용) ──
//   key: 고유 식별자 / catId·catName: 어느 카테고리 아래 / defaultLabel: 기본 표시명
//   nav: 클릭 시 이동 라우트 / actNames·actPrefix: 활성(하이라이트) 판단
//   ⚠ 각 항목은 전용 페이지가 있어야 작동 — 임의 추가 불가(이름/순서/표시여부만 관리)
window.WV_SUBMENUS = [
  { key: "risk-doc",      catId: "risk-assessment", defaultLabel: "위험성평가 서류 작성", nav: { name: "risk-assessment" }, actNames: ["risk-assessment"], actPrefix: "risk-", actExclude: ["risk-rule", "risk-guide", "risk-library"] },
  { key: "risk-rule",     catId: "risk-assessment", defaultLabel: "위험성평가 규정 작성·출력", nav: { name: "risk-rule" }, actNames: ["risk-rule"] },
  { key: "worker-survey", catId: "risk-assessment", defaultLabel: "근무환경 조사표 출력", nav: { name: "tool-worker-survey" }, actNames: ["tool-worker-survey"] },
  { key: "edu-log",       catId: "training",        defaultLabel: "교육일지 작성/조회",    nav: { name: "education-log" }, actNames: ["education-log", "education-log-new", "education-log-list"] },
  { key: "msds-gen",      catId: "msds",            defaultLabel: "MSDS 서식 생성",         nav: { name: "msds-generate" }, actNames: ["msds-generate"] },
  { key: "msds-ledger",   catId: "msds",            defaultLabel: "MSDS 관리대장",          nav: { name: "msds-ledger" }, actNames: ["msds-ledger"] },
  { key: "msds-hazard",   catId: "msds",            defaultLabel: "유해인자 목록표",        nav: { name: "msds-hazard-list" }, actNames: ["msds-hazard-list"] },
  { key: "safety-signs",  catId: "signage", catName: "안전보건표지", defaultLabel: "출입문 표지 생성", nav: { name: "tool-safety-signs" }, actNames: ["tool-safety-signs"] },
];

// ── 하위메뉴 헬퍼 (사이드바 + 카테고리 관리 공용) ──
//   설정 저장 형태: { [카테고리id]: [ {uid, kind, label, enabled, toolKey?, targetCat?} ] }
//   kind: "board"(게시판 링크, targetCat 없으면 자기 자신) | "tool"(고정 기능 페이지)
window.WV_SUB = {
  _uid: 0,
  newUid: () => "sm_" + (window.WV_SUB._uid++) + "_" + Math.floor(Math.random() * 100000),
  toolByKey: (key) => (window.WV_SUBMENUS || []).find((m) => m.key === key),
  toolsForCat: (c) => (window.WV_SUBMENUS || []).filter((m) => m.catId === c.id || (m.catName && m.catName === c.name)),
  // 관리자 설정이 없을 때의 기본 목록 (게시판 보기 + 해당 카테고리 고정 기능들)
  defaultList: (c) => {
    const tools = window.WV_SUB.toolsForCat(c);
    if (!tools.length) return []; // 고정 기능 없는 카테고리는 날개 없음(바로 진입)
    return [
      { uid: "board", kind: "board", label: "게시판 보기", enabled: true },
      ...tools.map((t) => ({ uid: t.key, kind: "tool", toolKey: t.key, label: t.defaultLabel, enabled: true })),
    ];
  },
  // 저장된 설정(배열) 있으면 그것, 없으면 기본 목록.
  //   단, 저장된 설정에 아직 없는 '신규 고정 기능'(코드에 추가된 카탈로그)은 뒤에 자동 추가 →
  //   새 기능 배포 후에도 하위메뉴에서 사라지지 않도록 함.
  //   ⚠ 단, **사용자가 손으로 지운 기능은 다시 붙이지 않는다**(설정의 예약 키 __removedTools 에 기록).
  //     예전에는 지워도 다음 로드에 되살아나서, 소유자가 "지운 게 자꾸 다시 생긴다"고 하신 원인 중 하나였다.
  removedToolsFor: (cfg, catId) => {
    const r = cfg && cfg.__removedTools;
    return new Set(Array.isArray(r && r[catId]) ? r[catId] : []);
  },
  listFor: (c, cfg) => {
    const stored = Array.isArray(cfg && cfg[c.id]) ? cfg[c.id] : null;
    if (!stored) return window.WV_SUB.defaultList(c);
    const haveKeys = new Set(stored.filter((x) => x.kind === "tool").map((x) => x.toolKey));
    const removed = window.WV_SUB.removedToolsFor(cfg, c.id);
    const missing = window.WV_SUB.toolsForCat(c)
      .filter((t) => !haveKeys.has(t.key) && !removed.has(t.key))
      .map((t) => ({ uid: t.key, kind: "tool", toolKey: t.key, label: t.defaultLabel, enabled: true }));
    return missing.length ? [...stored, ...missing] : stored;
  },
  // 항목 → { label, nav, act } (사이드바 렌더용)
  //   cats: 현재(라이브) 카테고리 목록 — 다른 카테고리 게시판 링크의 이름을 항상 최신으로 보이게 함
  resolve: (item, c, cats) => {
    if (item.kind === "link") {
      // 외부 URL 링크 — 새 탭으로 열림
      return {
        label: item.label || item.url || "링크",
        url: item.url || "",
        external: true,
        act: () => false,
      };
    }
    if (item.kind === "tool") {
      const t = window.WV_SUB.toolByKey(item.toolKey);
      if (!t) return null;
      return {
        label: item.label || t.defaultLabel,
        nav: t.nav,
        act: (r) => (t.actNames || []).includes(r.name) || (t.actPrefix && r.name.startsWith(t.actPrefix) && !(t.actExclude || []).includes(r.name)),
      };
    }
    const cid = item.targetCat || c.id; // board
    // 자료 구분(예: 안전작업수칙, 표준안전작업절차) 하위메뉴 — 같은 게시판을 그 구분만 걸러서 보여줌
    if (item.sub) {
      return {
        label: item.label || item.sub,
        nav: { name: "category", id: cid, sub: item.sub },
        act: (r) => r.name === "category" && r.id === cid && r.sub === item.sub,
      };
    }
    // 위험성평가 기본 '게시판 보기'만 안내문 페이지('위험성평가란?')로 연결
    if (cid === "risk-assessment" && !item.targetCat && item.uid === "board") {
      return { label: "위험성평가란?", nav: { name: "risk-guide" }, act: (r) => r.name === "risk-guide" };
    }
    // ⚠ 다른 카테고리 게시판 링크(targetCat 지정)는 저장된 label이 '추가 당시 이름 스냅샷'이라
    //    카테고리명을 바꾸면 옛 이름이 그대로 남는다(호버=옛이름 / 클릭=새이름 불일치).
    //    → 라이브 카테고리 목록에서 현재 이름을 찾아 항상 최신으로 표시(스냅샷보다 우선).
    const liveCat = item.targetCat && Array.isArray(cats) ? cats.find((x) => x.id === cid) : null;
    //    이름이 이미 '…자료실'·'…게시판'·'…공지'로 끝나면 ' 게시판'을 덧붙이지 않음(소유자 요청)
    const needsSuffix = (n) => !/(자료실|게시판|공지)\s*$/.test(String(n || ""));
    const label = liveCat ? (liveCat.name + (needsSuffix(liveCat.name) ? " 게시판" : "")) : (item.label || "게시판 보기");
    return {
      label,
      nav: { name: "category", id: cid },
      act: (r) => r.name === "category" && r.id === cid,
    };
  },
};

// ── 문서 작성자(실명) — 공용계정 소프트 감사 ──
// 팀 공용계정은 로그인 이름이 팀명이라 "누가 작성했는지"가 안 남음.
// → 계정별로 '현재 작성자(실명)'를 localStorage에 저장하고, 문서 저장 시 이 이름을 사용.
//   미지정 시 계정 이름으로 fallback(개인계정은 기존과 동일하게 동작).
window.WV_ACTOR = {
  _key: (user) => "wv_actor_name_" + (user && user.id != null ? user.id : "anon"),
  // 여러 명이 함께 쓰는 계정(본부 팀 공용·현장대리인)만 '현재 작성자'를 따로 적음. 개인 계정은 계정 이름 그대로
  shared(user) { return !!user && ["team", "site_manager", "site_staff"].includes(user.role); },
  getStored(user) { if (!this.shared(user)) return ""; try { return localStorage.getItem(this._key(user)) || ""; } catch (e) { return ""; } },
  get(user) { return this.getStored(user) || (user && user.name) || ""; },
  set(user, name) {
    try {
      const v = String(name || "").trim();
      if (v) localStorage.setItem(this._key(user), v);
      else localStorage.removeItem(this._key(user));
    } catch (e) {}
  },
};

// ─────────────────────────────────────────────────────────────
// 엑셀 내려받기 공통 헬퍼 (PR #478, 소유자 요청: 명칭·동작 통일)
//   · 버튼 이름은 전부 「엑셀 내려받기」(전체를 받는 경우만 「전체 엑셀 내려받기」)
//   · 올리는 버튼은 전부 「엑셀 일괄 등록」
//   · 파일 이름은 <대상>_YYYY-MM-DD.xlsx 로 통일
//   rows = [{ "열이름": 값, ... }, ...], sheet = 시트 이름, base = 파일 이름 앞부분
//   cols = 열 너비 배열(선택, 예: [{wch:6},{wch:18}])
window.WV_xlsx = function (rows, sheet, base, cols) {
  if (typeof XLSX === "undefined") {
    alert("엑셀 기능을 아직 불러오는 중입니다. 잠시 후 다시 눌러 주세요.");
    return false;
  }
  if (!rows || !rows.length) {
    alert("내려받을 자료가 없습니다.");
    return false;
  }
  try {
    const ws = XLSX.utils.json_to_sheet(rows);
    if (cols && cols.length) ws["!cols"] = cols;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, String(sheet || "목록").slice(0, 31));
    // 한국 시간 기준 날짜(toISOString 은 세계 표준시라 오전에 받으면 하루 전으로 찍힘)
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, "0");
    const ymd = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    XLSX.writeFile(wb, `${base || sheet || "목록"}_${ymd}.xlsx`);
    return true;
  } catch (e) {
    alert("엑셀 파일을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
    return false;
  }
};

// 부서를 쓰지 않는 자료실: 안전보건 포스터 (소유자 요청 2026-12-31). 저장된 부서 값은 남기고 화면에서만 숨긴다
window.WV_noDept = (cat) => String((cat && cat.name) || "").replace(/\s/g, "").includes("포스터");
