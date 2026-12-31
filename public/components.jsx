// 윌앤비전 - 공용 컴포넌트 (Sidebar, TopBar, Cards, Badges)

const D = window.WV_DATA;

// ─── icons by category id (mapped to Icon names)
const CAT_ICON = {
  "board-docs": "doc",
  "procedures": "book",
  "training": "graduation",
  "risk-assessment": "alert",
  "msds": "flask",
  "ergonomic": "body",
  "signage": "sign",
  "posters": "image"
};

// ─── Logo block (small) — 윌앤비전 3색 도형 마크
//  · 3개 모두 동일한 길이의 원통형 도형 (둥근 dome 상단)
//  · 분홍·연두는 우하단으로 뾰족하게 빠짐, 파랑만 좌하단으로 뾰족하게 빠짐
//  · 각 도형 위에 분리된 작은 점
const LogoMark = ({ size = 22 }) => {
  const flame = (cx, color, tail) => {
    // 본체: 둥근 dome 상단 + 직선 측면 + 한쪽으로 뾰족하게 빠지는 꼬리
    const body = tail === "right" ?
    `M ${cx - 5} 13
         A 5 5 0 0 1 ${cx + 5} 13
         L ${cx + 5} 50
         L ${cx + 7.5} 54.5
         L ${cx - 5} 52
         Z` :
    `M ${cx - 5} 13
         A 5 5 0 0 1 ${cx + 5} 13
         L ${cx + 5} 52
         L ${cx - 7.5} 54.5
         L ${cx - 5} 50
         Z`;
    return (
      <g key={cx} fill={color}>
        <circle cx={cx} cy="4.6" r="1.9" style={{ strokeWidth: "0px", opacity: "0" }} />
        <path d={body} />
      </g>);

  };
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" fill="none" aria-label="윌앤비전">
      {flame(12, "#E8307A", "right")}  {/* 분홍 — 우하단 꼬리 */}
      {flame(30, "#C8DA16", "right")}  {/* 연두 — 우하단 꼬리 */}
      {flame(48, "#2AB8E6", "left")}   {/* 파랑 — 좌하단 꼬리 */}
    </svg>);

};

// ─── Sidebar
// 사이드바 '메뉴' 섹션 고정 항목 메타(순서 변경 UI·기본 순서 공용)
window.WV_MENU_DEFS = [
  { id: "dashboard",            label: "대시보드",         icon: "home" },
  { id: "submissions",          label: "이행사항 제출",     icon: "inbox" },
  { id: "legal-checker",        label: "법적의무 자동판정", icon: "shield" },
  { id: "tool-org-chart",       label: "안전보건 조직도",   icon: "users" },
  { id: "industrial-accident",  label: "산업재해 현황",     icon: "alert" },
  { id: "serious-disaster",     label: "중대재해처벌법 대응", icon: "shield" },
  { id: "safety-board",         label: "안전보건게시판",     icon: "doc" },
];

// ─── 상단 메뉴바(TopNav)의 7개 최상위 메뉴 — '카테고리 관리'의 순서/숨김과 공유.
//   id가 'grp-*'인 것은 드롭다운 묶음(그룹) 전체, 'dashboard'는 홈(하위메뉴 있음).
//   승격된 카테고리(위험성평가·종사자 의견 청취 등)는 promoted_cats 설정에 따라 동적으로 끼워넣음.
window.WV_TOPNAV = [
  { id: "dashboard",   label: "홈",                  icon: "home" },
  { id: "grp-site",    label: "사업장관리",          icon: "users" },
  { id: "grp-sd",      label: "중대재해처벌법 대응", icon: "shield" },
  { id: "grp-data",    label: "안전보건자료실",      icon: "doc" },
  { id: "grp-law",     label: "법령",                icon: "shield" },
  { id: "grp-admin",   label: "관리",                icon: "users" },
];
// 처음 설정이 없을 때 기본으로 상단 메뉴에 올라가는 카테고리
window.WV_PROMOTED_DEFAULT = ["risk-assessment", "training", "msds"];

// 각 상단 메뉴 안에 들어가는 '하위 항목'(그 메뉴 드롭다운의 내용) — 관리 화면의 '하위 설정'용.
//   id가 'cat:xxx'이면 카테고리(하위메뉴는 카테고리 목록에서 편집), 그 외는 고정 기능 메뉴.
//   grp-data는 카테고리가 유동적이라 관리 화면에서 라이브 카테고리로 동적 생성.
window.WV_TOPNAV_CHILDREN = {
  "dashboard": [
    { id: "safety-board", label: "안전보건게시판" },
    { id: "home-notice", label: "전사공지" },
    { id: "cat:accident-cases", label: "사고사례전파", cat: true },
  ],
  "grp-site": [
    { id: "submissions", label: "이행사항 제출현황" },
    { id: "site-opendate", label: "사업개시번호 찾기" },
    { id: "accident-rate", label: "사업장 산업재해 현황 조회 (산업재해율)" },
    { id: "industrial-accident", label: "산업재해현황" },
    { id: "tool-org-chart", label: "안전보건 조직도" },
    { id: "supervisors", label: "관리감독자 선임현황" },
    { id: "team-sites", label: "우리 팀 담당 사업장 지정" },
    { id: "manage-sites", label: "사업장 정보 관리" },
  ],
  "grp-sd": [
    { id: "sd-intro", label: "중대재해처벌법이란?" },
    { id: "serious-disaster", label: "중대재해처벌법 대응 서류" },
  ],
  "grp-law": [
    { id: "legal-checker", label: "법적의무 자동판정" },
    { id: "legal-search", label: "법령 검색" },
    { id: "legal-ai", label: "AI에게 질문하기" },
    { id: "legal-qa", label: "질의회시 DB" },
  ],
  "grp-admin": [
    { id: "manage-categories", label: "카테고리 관리" },
    { id: "manage-banners", label: "홈 배너 관리" },
    { id: "manage-approvals", label: "가입 승인 관리" },
    { id: "manage-users", label: "계정 목록 관리" },
    { id: "manage-roles", label: "권한 역할 관리" },
    { id: "staff-help", label: "직원 문의 해결" },
  ],
};

// 고정(기능) 하위 항목의 '원래 상단 메뉴'와 기본 이름 — 카테고리(cat:*)는 제외.
//   관리자가 '카테고리 관리'에서 드래그로 다른 상단 메뉴로 옮길 수 있는 항목들의 목록이기도 함.
//   WV_TOPNAV_CHILDREN에서 자동 도출(코드 한 곳만 수정하면 됨).
(function () {
  const P = {}, L = {}, ORDER = [];
  Object.keys(window.WV_TOPNAV_CHILDREN).forEach((top) => {
    (window.WV_TOPNAV_CHILDREN[top] || []).forEach((ch) => {
      if (ch.cat || String(ch.id).startsWith("cat:")) return; // 카테고리는 '상단 올리기'로 처리
      P[ch.id] = top; L[ch.id] = ch.label; ORDER.push(ch.id);
    });
  });
  window.WV_FIXED_PARENT = P;   // { 항목id: 원래 상단메뉴id }
  window.WV_FIXED_LABEL = L;    // { 항목id: 기본 이름 }
  window.WV_FIXED_ORDER = ORDER;
  // 관리자가 저장해 둔 순서에 아직 없는 '사업장 산업재해 현황 조회'는 '사업개시번호 찾기' 바로 아래에 둔다(소유자 요청)
  window.WV_savedOrder = (o) => {
    if (!Array.isArray(o)) return [];
    const i = o.indexOf("site-opendate");
    return (i < 0 || o.includes("accident-rate")) ? o : [...o.slice(0, i + 1), "accident-rate", ...o.slice(i + 1)];
  };
  // 하위 항목을 담을 수 있는 상단 메뉴(드롭다운형). 단일 링크(홈·게시판)와 승격 카테고리는 제외.
  window.WV_MOVE_TARGETS = ["dashboard", "grp-site", "grp-sd", "grp-data", "grp-law", "grp-admin"];
})();


const Sidebar = ({ route, onNav, role, currentUser, onLogout, categories: propCategories, menuOrder, menuHidden }) => {
  const myUser = currentUser || D.users.find((u) => u.role === role);
  // 카테고리는 App(라이브 목록)에서 내려주는 prop을 그대로 사용.
  // (예전엔 내부 state가 D.categories 씨앗을 먼저 그린 뒤 갱신해 옛 목록이 깜빡였음)
  const categories = propCategories || [];

  const allowedMenus = new Set(
    (currentUser?.menuOverrides && currentUser.menuOverrides.length > 0)
      ? currentUser.menuOverrides
      : (window.WV_menusFor ? window.WV_menusFor(currentUser, role) : (D.roleMenus[role] || []))
  );
  // 기존 roleMenus에 없는 신규 카테고리도, 카테고리 접근 권한이 있는 역할이면 표시
  //   (단 개별 설정이 없을 때 권한 목록에 이미 있는 카테고리(예: 위험성평가)는 역할 기본값을 그대로 따름)
  const knownMenu = (id) => !(currentUser?.menuOverrides && currentUser.menuOverrides.length > 0) && (D.menuCatalog || []).some((m) => m.id === id);
  const allow = (id) => {
    if (allowedMenus.has(id)) return true;
    if (id.startsWith("cat:") && allowedMenus.has("cat:board-docs") && !knownMenu(id)) return true;
    return false;
  };

  // ─── 카테고리별 하위메뉴 (호버 시 오른쪽 플라이아웃) — 카탈로그+관리자 설정(DB) ───
  //   설정: { [카테고리id]: [항목...] } (게시판 보기 포함, 순서=배열 순). 없으면 기본 목록.
  // 하위메뉴 설정: 마지막으로 받은 값을 캐시에 저장해 첫 화면에서 '기본값 → 실제값' 깜빡임 제거.
  const SUBCFG_CACHE = "wv_submenu_cfg";
  const [subCfg, setSubCfg] = React.useState(() => {
    try { const c = JSON.parse(localStorage.getItem(SUBCFG_CACHE) || "null"); if (c && typeof c === "object") return c; } catch (e) {}
    return {};
  });
  React.useEffect(() => {
    let cancelled = false;
    const load = (attempt = 0) => {
      fetch("/api/settings/submenus")
        .then((r) => r.json())
        .then((d) => {
          if (cancelled) return;
          if (d && d.value) { setSubCfg(d.value); try { localStorage.setItem(SUBCFG_CACHE, JSON.stringify(d.value)); } catch (e) {} }
        })
        .catch(() => { if (!cancelled && attempt < 5) setTimeout(() => load(attempt + 1), Math.min(800 * (attempt + 1), 3000)); });
    };
    load();
    return () => { cancelled = true; };
  }, []);
  const getSubs = (c) => {
    const list = window.WV_SUB.listFor(c, subCfg);
    const items = list
      .filter((it) => it.enabled !== false)
      .map((it) => window.WV_SUB.resolve(it, c, categories))  // categories(라이브) 전달 → 게시판 링크 이름 최신 반영
      .filter(Boolean);
    return items.length ? items : null;
  };

  const [flyout, setFlyout] = React.useState(null);
  const flyTimer = React.useRef(null);
  const flyPinned = React.useRef(false);
  const openFly = (e, c, subs) => {
    clearTimeout(flyTimer.current);
    const r = e.currentTarget.getBoundingClientRect();
    setFlyout({ id: c.id, name: c.name, subs, top: r.top, left: r.right + 4 });
  };
  const pinFly = (e, c, subs) => {
    clearTimeout(flyTimer.current);
    const r = e.currentTarget.getBoundingClientRect();
    flyPinned.current = true;
    setFlyout({ id: c.id, name: c.name, subs, top: r.top, left: r.right + 4 });
  };
  const scheduleFlyClose = () => { if (flyPinned.current) return; flyTimer.current = setTimeout(() => setFlyout(null), 140); };
  const keepFlyOpen = () => clearTimeout(flyTimer.current);
  const closeFly = () => { flyPinned.current = false; clearTimeout(flyTimer.current); setFlyout(null); };
  React.useEffect(() => {
    if (!flyout || !flyPinned.current) return;
    const h = (e) => {
      const fly = document.querySelector(".sb-flyout");
      const sb = document.querySelector(".sidebar");
      if (fly && fly.contains(e.target)) return;
      if (sb && sb.contains(e.target)) return;
      closeFly();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [flyout]);

  return (
    <aside className="sidebar">
      <div className="sb-brand">
        <img src="assets/logo-will-vision2.png" alt="윌앤비전 로고" style={{ width: 28, height: 28, objectFit: "contain", flexShrink: 0 }} />
        <div className="sb-brand-text">
          <span className="sb-brand-name">Will&Vision</span>
          <span className="sb-brand-sub">통합 안전보건 플랫폼</span>
        </div>
      </div>

      <div className="sb-section-label">메뉴</div>
      {(() => {
        // 각 고정 메뉴의 렌더(권한 없으면 null). 저장된 순서(menuOrder)대로 배치.
        const defs = {
          dashboard: () => allow("dashboard") && (
            <NavLink active={route.name === "dashboard"} icon="home" onClick={() => onNav({ name: "dashboard" })}>대시보드</NavLink>
          ),
          submissions: () => allow("submissions") && (() => {
            const can = D.can[role] || D.can["staff"];
            const isApprover = !!can.approve;
            return (
              <NavLink active={route.name === "submissions"} icon="inbox" onClick={() => onNav({ name: "submissions" })}>
                {isApprover ? "이행사항 제출 현황" : "이행사항 제출"}
                {isApprover && <span className="sb-link-count">{D.submissions.filter((s) => s.status === "pending").length}</span>}
              </NavLink>
            );
          })(),
          "legal-checker": () => allow("legal-checker") && (
            <NavLink active={route.name === "legal-checker" && (route.tab || "checker") === "checker"} icon="shield" onClick={() => onNav({ name: "legal-checker" })}>법적의무 자동판정</NavLink>
          ),
          "tool-org-chart": () => allow("tool-org-chart") && (
            <NavLink active={route.name === "tool-org-chart"} icon="users" onClick={() => onNav({ name: "tool-org-chart" })}>안전보건 조직도</NavLink>
          ),
          "industrial-accident": () => ["admin", "ceo", "hs_chief", "safety"].includes(role) && (
            <NavLink active={route.name === "industrial-accident"} icon="alert" onClick={() => onNav({ name: "industrial-accident" })}>산업재해 현황</NavLink>
          ),
          "serious-disaster": () => (
            <NavLink active={route.name === "serious-disaster"} icon="shield" onClick={() => onNav({ name: "serious-disaster" })}>중대재해처벌법 대응</NavLink>
          ),
          "safety-board": () => (
            <NavLink active={route.name === "safety-board"} icon="doc" onClick={() => onNav({ name: "safety-board" })}>안전보건게시판</NavLink>
          ),
        };
        const DEFAULT = (window.WV_MENU_DEFS || []).map((m) => m.id);
        const ord = Array.isArray(menuOrder) && menuOrder.length ? menuOrder : DEFAULT;
        const hiddenSet = new Set(Array.isArray(menuHidden) ? menuHidden : []);
        const ids = [...ord.filter((id) => defs[id]), ...DEFAULT.filter((id) => !ord.includes(id))]
          .filter((id) => !hiddenSet.has(id));   // 관리자가 숨긴 메뉴 제외
        return ids.map((id) => <React.Fragment key={id}>{defs[id]()}</React.Fragment>);
      })()}

      {categories.some((c) => allow("cat:" + c.id)) && (
        <>
          <div className="sb-section-label">카테고리</div>
          {categories.map((c) => {
            if (!allow("cat:" + c.id)) return null;
            // 외부 링크 카테고리 — 클릭 시 새 탭으로 바로 이동 (게시판/날개 없음)
            if (c.type === "link" && c.url) {
              return (
                <div key={c.id}>
                  <NavLink icon={CAT_ICON[c.id] || "external-link"}
                    onClick={() => window.open(c.url, "_blank", "noopener,noreferrer")}>
                    {c.name}
                    <Icon name="external-link" size={12} className="sb-cat-caret" />
                  </NavLink>
                </div>
              );
            }
            const subs = getSubs(c);
            const hasActiveSub = subs && subs.some((s) => s.act(route));
            return (
              <div
                key={c.id}
                onMouseEnter={subs ? (e) => openFly(e, c, subs) : undefined}
                onMouseLeave={subs ? scheduleFlyClose : undefined}>
                <NavLink
                  active={(route.name === "category" && route.id === c.id) || (flyout?.id === c.id) || hasActiveSub}
                  icon={CAT_ICON[c.id] || "doc"}
                  // 하위메뉴 있는 카테고리: 클릭해도 바로 진입 안 하고 날개(플라이아웃)를 염
                  //   → 게시판 포함 모든 진입을 오른쪽 날개에서만. (없으면 기존대로 바로 진입)
                  onClick={subs ? (e) => pinFly(e, c, subs) : () => onNav({ name: "category", id: c.id })}>
                  {c.name}
                  {subs && <Icon name="chevron-right" size={13} className="sb-cat-caret" />}
                </NavLink>
              </div>
            );
          })}
        </>
      )}

      {(allow("manage-categories") || allow("manage-approvals") || allow("manage-users") || allow("manage-roles") || allow("manage-sites")) && (
        <>
          <div className="sb-section-label">관리자</div>
          {allow("manage-categories") && (
            <NavLink active={route.name === "manage-categories"} icon="settings" onClick={() => onNav({ name: "manage-categories" })}>카테고리 관리</NavLink>
          )}
          {allow("manage-categories") && (
            <NavLink active={route.name === "manage-banners"} icon="image" onClick={() => onNav({ name: "manage-banners" })}>홈 배너 관리</NavLink>
          )}
          {allow("manage-sites") && (
            <NavLink active={route.name === "manage-sites"} icon="home" onClick={() => onNav({ name: "manage-sites" })}>사업장 관리</NavLink>
          )}
          {/* 결재함 — 현재 미사용, 숨김 처리 (기능은 유지) */}
          {false && (
          <NavLink active={route.name === "approval-inbox" || route.name === "approval-compose" || route.name === "approval-detail"}
            icon="check-square" onClick={() => onNav({ name: "approval-inbox" })}>
            결재함
          </NavLink>
          )}
          {allow("manage-approvals") && (
            <NavLink active={route.name === "manage-approvals"} icon="user-plus" onClick={() => onNav({ name: "manage-approvals" })}>
              가입 승인 관리
              <span className="sb-link-count">{D.signupRequests.filter((r) => r.status === "pending").length}</span>
            </NavLink>
          )}
          {allow("manage-users") && (
            <NavLink active={route.name === "manage-users"} icon="users" onClick={() => onNav({ name: "manage-users" })}>계정 목록 관리</NavLink>
          )}
          {allow("manage-roles") && (
            <NavLink active={route.name === "manage-roles"} icon="shield" onClick={() => onNav({ name: "manage-roles" })}>권한 역할 관리</NavLink>
          )}
        </>
      )}

      <div className="sb-spacer" />

      <div className="sb-user">
        <div className="sb-user-avatar" style={{ background: D.roles.find((r) => r.id === role)?.color }}>
          {myUser?.name?.[0] || "U"}
        </div>
        <div className="sb-user-text" style={{ flex: 1, minWidth: 0 }}>
          <span className="sb-user-name">{myUser?.name || "-"}</span>
          <span className="sb-user-role">{D.roles.find((r) => r.id === role)?.name}</span>
        </div>
        {onLogout && (
          <button className="sb-logout" title="로그아웃" onClick={onLogout}>
            <Icon name="external-link" size={14} />
          </button>
        )}
      </div>

      {/* 플라이아웃은 document.body에 포털 렌더링 — 특정 페이지(예: MSDS 그림문자 그리드)의
          z-index/쌓임 맥락과 무관하게 항상 최상단에 보이도록 함 */}
      {flyout && ReactDOM.createPortal(
        <div
          className="sb-flyout"
          style={{ top: flyout.top, left: flyout.left }}
          onMouseEnter={keepFlyOpen}
          onMouseLeave={scheduleFlyClose}>
          <div className="sb-flyout-hd">{flyout.name}</div>
          {flyout.subs.map((s) => (
            <div
              key={s.label}
              className={"sb-flyout-link" + (s.act(route) ? " active" : "")}
              onClick={() => {
                if (s.external && s.url) window.open(s.url, "_blank", "noopener,noreferrer");
                else onNav(s.nav);
                closeFly();
              }}>
              {s.label}{s.external && " ↗"}
            </div>
          ))}
        </div>,
        document.body
      )}
    </aside>);

};

// ─── 상단 가로 네비게이션 (사이드바 대체) — 그룹 클릭 시 아래로 펼침 ───
const TopNav = ({ route, onNav, role, currentUser, onLogout, onUpdateProfile, categories: propCategories, menuOrder, menuHidden, menuLabels, promotedCats, menuMoves, onNavModel }) => {
  const myUser = currentUser || D.users.find((u) => u.role === role);
  // 내 정보 모달(예전 검색줄의 로그인 배지 → 최상단 사용자 영역 클릭으로 이동)
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [, setActorName] = React.useState(() => (window.WV_ACTOR ? window.WV_ACTOR.getStored(currentUser) : "") || "");
  const roleInfo = D.roles.find((r) => r.id === role);
  const categories = propCategories || [];
  const allowedMenus = new Set(
    (currentUser?.menuOverrides && currentUser.menuOverrides.length > 0)
      ? currentUser.menuOverrides : (window.WV_menusFor ? window.WV_menusFor(currentUser, role) : (D.roleMenus[role] || []))
  );
  const knownMenu = (id) => !(currentUser?.menuOverrides && currentUser.menuOverrides.length > 0) && (D.menuCatalog || []).some((m) => m.id === id);
  const allow = (id) => allowedMenus.has(id) || (id.startsWith("cat:") && allowedMenus.has("cat:board-docs") && !knownMenu(id));
  // 새 권한 항목(게시판·산업재해·중대재해·홈배너): 개별 설정이 옛 저장분이면 예전 규칙대로 허용
  const ovList = Array.isArray(currentUser?.menuOverrides) ? currentUser.menuOverrides : [];
  const allowNew = (id, legacy) => {
    if (!ovList.length) return allowedMenus.has(id);
    if (allowedMenus.has(window.WV_PERM_V2 || "perm:v2")) return allowedMenus.has(id);
    return legacy;
  };
  const on = (n) => (route.name === n && n !== "legal-checker") || (n === "serious-disaster" && ["drill-report", "sd-intro", "sd-hazard"].includes(route.name)) || (n === "legal-checker" && route.name === "legal-checker" && (route.tab || "checker") === "checker");
  const can = D.can[role] || D.can["staff"];
  const roleColor = D.roles.find((r) => r.id === role)?.color;
  const hidden = new Set(Array.isArray(menuHidden) ? menuHidden : []);
  const vis = (id) => !hidden.has(id);
  // 관리자가 바꾼 이름(menu_labels) 적용 — 없으면 기본 이름
  const LB = (menuLabels && typeof menuLabels === "object") ? menuLabels : {};
  const lbl = (id, fallback) => (LB[id] && String(LB[id]).trim()) || fallback;

  // 어느 그룹이 열려 있나 (클릭 토글). 바깥 클릭 시 닫힘.
  const [open, setOpen] = React.useState(null);
  const pinMenu = (key) => setOpen(key);
  const closeMenu = () => setOpen(null);
  React.useEffect(() => {
    // 그룹(메뉴) 바깥을 클릭하면 닫기. 그룹 내부 클릭은 각자 핸들러가 처리.
    const h = (e) => { if (e.target.closest && e.target.closest(".tn-grp")) return; closeMenu(); };
    const esc = (e) => { if (e.key === "Escape") closeMenu(); };
    document.addEventListener("click", h);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", h); document.removeEventListener("keydown", esc); };
  }, []);

  // 카테고리 하위메뉴 설정 로드(사이드바와 동일 소스). 캐시 → DB 순.
  const [subCfg, setSubCfg] = React.useState(() => {
    try { const c = JSON.parse(localStorage.getItem("wv_submenu_cfg") || "null"); if (c && typeof c === "object") return c; } catch (e) {}
    return {};
  });
  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/settings/submenus").then((r) => r.json()).then((d) => {
      if (!cancelled && d && d.value) { setSubCfg(d.value); try { localStorage.setItem("wv_submenu_cfg", JSON.stringify(d.value)); } catch (e) {} }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  // 카테고리 관리에서 하위메뉴를 저장하면 새로고침 없이 바로 반영
  React.useEffect(() => {
    const h = (e) => { if (e && e.detail && typeof e.detail === "object") setSubCfg(e.detail); };
    window.addEventListener("wv-submenus", h);
    return () => window.removeEventListener("wv-submenus", h);
  }, []);
  const getSubs = (c) => {
    const list = window.WV_SUB.listFor(c, subCfg);
    const items = list.filter((it) => it.enabled !== false).map((it) => window.WV_SUB.resolve(it, c, categories)).filter(Boolean);
    return items.length ? items : null;
  };

  // 카테고리 분배: '사고 사례 전파'는 사고·재해 그룹, '승격 카테고리'는 각자 상단 메뉴, 나머지는 안전보건 자료 그룹
  const ACC = "accident-cases";
  // 상단 메뉴로 올린 카테고리 목록(관리자 지정). 설정이 없으면 기본값.
  const promoted = Array.isArray(promotedCats) ? promotedCats : (window.WV_PROMOTED_DEFAULT || []);
  const promotedSet = new Set(promoted);
  const catAllowed = categories.filter((c) => allow("cat:" + c.id) && vis("cat:" + c.id));
  // '전사 공지' 게시판(카테고리)은 홈 > 전사공지 안에만 두고 자료실에서는 뺀다
  const isNoticeCat = (c) => /^전사\s*공지$/.test(String((c && c.name) || "").trim());
  const noticeCat = catAllowed.find(isNoticeCat);
  const dataCats = catAllowed.filter((c) => c.id !== ACC && c.id !== "worker-feedback" && !isNoticeCat(c) && !promotedSet.has(c.id));
  const accCat = catAllowed.find((c) => c.id === ACC);
  // 승격 카테고리(존재·권한 있는 것만), 지정된 순서대로
  const promotedList = promoted.map((id) => catAllowed.find((c) => c.id === id)).filter(Boolean);
  const goCat = (c) => (c.type === "link" && c.url) ? window.open(c.url, "_blank", "noopener,noreferrer") : onNav({ name: "category", id: c.id });
  const catOn = (c) => route.name === "category" && route.id === c.id;
  const goSub = (s) => { if (s.external && s.url) window.open(s.url, "_blank", "noopener,noreferrer"); else onNav(s.nav); closeMenu(); };

  // 고정(기능) 하위 항목 descriptor — 권한·숨김에 걸리면 false. id로 접근.
  const FXD = {
    "home-main": (allow("dashboard") && vis("home-main")) && { id: "home-main", label: lbl("home-main", "홈 화면"), go: () => onNav({ name: "dashboard" }), on: on("dashboard") },
    "safety-board": (allowNew("safety-board", true) && vis("safety-board")) && { id: "safety-board", label: lbl("safety-board", "안전보건게시판"), go: () => onNav({ name: "safety-board" }), on: on("safety-board") },
    "submissions": (allow("submissions") && vis("submissions")) && { id: "submissions", label: lbl("submissions", "이행사항 제출현황"), go: () => onNav({ name: "submissions" }), on: on("submissions") },
    "legal-checker": (allow("legal-checker") && vis("legal-checker")) && { id: "legal-checker", label: lbl("legal-checker", "법적의무 자동판정"), go: () => onNav({ name: "legal-checker" }), on: on("legal-checker") },
    "sd-intro": (allowNew("sd-intro", allow("serious-disaster") || true) && vis("sd-intro")) && { id: "sd-intro", label: lbl("sd-intro", "중대재해처벌법이란?"), go: () => onNav({ name: "sd-intro" }), on: route.name === "sd-intro" },
    "home-notice": (allowNew("home-notice", true) && vis("home-notice")) && { id: "home-notice", label: lbl("home-notice", "전사공지"), go: () => (noticeCat ? goCat(noticeCat) : onNav({ name: "dashboard" })), on: noticeCat ? catOn(noticeCat) : false },
    "site-opendate": (allowNew("site-opendate", allow("cat:risk-assessment")) && vis("site-opendate")) && { id: "site-opendate", label: lbl("site-opendate", "사업개시번호 찾기"), go: () => onNav({ name: "site-opendate" }), on: on("site-opendate") },
    "accident-rate": (allowNew("accident-rate", allow("cat:risk-assessment")) && vis("accident-rate")) && { id: "accident-rate", label: lbl("accident-rate", "사업장 산업재해 현황 조회 (산업재해율)"), go: () => onNav({ name: "accident-rate" }), on: on("accident-rate") },
    "legal-search": (allowNew("legal-search", allow("legal-checker")) && vis("legal-search")) && { id: "legal-search", label: lbl("legal-search", "법령 검색"), go: () => onNav({ name: "legal-checker", tab: "search" }), on: route.name === "legal-checker" && route.tab === "search" },
    "legal-ai": (allowNew("legal-ai", allow("legal-checker")) && vis("legal-ai")) && { id: "legal-ai", label: lbl("legal-ai", "AI에게 질문하기"), go: () => onNav({ name: "legal-checker", tab: "ai" }), on: route.name === "legal-checker" && route.tab === "ai" },
    "legal-qa": (role === "admin" && allowNew("legal-qa", allow("legal-checker")) && vis("legal-qa")) && { id: "legal-qa", label: lbl("legal-qa", "질의회시 DB"), go: () => onNav({ name: "legal-checker", tab: "qa" }), on: route.name === "legal-checker" && route.tab === "qa" },
    "team-sites": (["admin", "safety", "ceo", "hs_chief", "manager", "team"].includes(role) && allowNew("team-sites", true) && vis("team-sites")) && { id: "team-sites", label: lbl("team-sites", "우리 팀 담당 사업장 지정"), go: () => onNav({ name: "team-sites" }), on: on("team-sites") },
    "tool-org-chart": (allow("tool-org-chart") && vis("tool-org-chart")) && { id: "tool-org-chart", label: lbl("tool-org-chart", "안전보건 조직도"), go: () => onNav({ name: "tool-org-chart" }), on: on("tool-org-chart") },
    "supervisors": (allowNew("supervisors", true) && vis("supervisors")) && { id: "supervisors", label: lbl("supervisors", "관리감독자 선임현황"), go: () => onNav({ name: "supervisors" }), on: on("supervisors") },
    "industrial-accident": (allowNew("industrial-accident", ["admin", "ceo", "hs_chief", "safety"].includes(role)) && vis("industrial-accident")) && { id: "industrial-accident", label: lbl("industrial-accident", "산업재해현황"), go: () => onNav({ name: "industrial-accident" }), on: on("industrial-accident") },
    "serious-disaster": (allowNew("serious-disaster", true) && vis("serious-disaster")) && { id: "serious-disaster", label: lbl("serious-disaster", "중대재해처벌법 대응 서류"), go: () => onNav({ name: "serious-disaster" }), on: on("serious-disaster") },
    "manage-categories": (allow("manage-categories") && vis("manage-categories")) && { id: "manage-categories", label: lbl("manage-categories", "카테고리 관리"), go: () => onNav({ name: "manage-categories" }), on: on("manage-categories") },
    "manage-banners": (allowNew("manage-banners", allow("manage-categories")) && vis("manage-banners")) && { id: "manage-banners", label: lbl("manage-banners", "홈 배너 관리"), go: () => onNav({ name: "manage-banners" }), on: on("manage-banners") },
    "manage-sites": (allow("manage-sites") && vis("manage-sites")) && { id: "manage-sites", label: lbl("manage-sites", "사업장 관리"), go: () => onNav({ name: "manage-sites" }), on: on("manage-sites") },
    "manage-approvals": (allow("manage-approvals") && vis("manage-approvals")) && { id: "manage-approvals", label: lbl("manage-approvals", "가입 승인 관리"), go: () => onNav({ name: "manage-approvals" }), on: on("manage-approvals") },
    "manage-users": (allow("manage-users") && vis("manage-users")) && { id: "manage-users", label: lbl("manage-users", "계정 목록 관리"), go: () => onNav({ name: "manage-users" }), on: on("manage-users") },
    "manage-roles": (allow("manage-roles") && vis("manage-roles")) && { id: "manage-roles", label: lbl("manage-roles", "권한 역할 관리"), go: () => onNav({ name: "manage-roles" }), on: on("manage-roles") },
    "staff-help": (role === "admin" && vis("staff-help")) && { id: "staff-help", label: lbl("staff-help", "직원 문의 해결"), go: () => onNav({ name: "staff-help" }), on: on("staff-help") },
  };
  // 관리자가 옮긴 설정(menu_moves) 적용 → 각 상단 메뉴에 들어갈 고정 항목 계산
  const FXP = window.WV_FIXED_PARENT || {};
  const FX_ORDER = window.WV_FIXED_ORDER || Object.keys(FXP);
  const movesObj = (menuMoves && typeof menuMoves === "object") ? menuMoves : {};
  const parentOfFixed = (id) => movesObj[id] || FXP[id];
  // 관리 화면(카테고리·배너·가입 승인·계정·권한)은 시스템 관리자만 — 개별 권한이나 메뉴 이동 설정과 상관없이 적용
  const SYS_ADMIN_ONLY = ["manage-categories", "manage-banners", "manage-approvals", "manage-users", "manage-roles", "staff-help"];
  // 관리자가 끌어서 정한 메뉴 안 순서(menu_moves.__order[메뉴id] = [항목id...]) — 없는 항목은 기본 순서로 뒤에 붙음
  const orderMap = (movesObj.__order && typeof movesObj.__order === "object") ? movesObj.__order : {};
  const sortByOrder = (topId, arr) => {
    const o = window.WV_savedOrder(orderMap[topId]);
    if (!o.length) return arr;
    const rank = (x) => { const i = o.indexOf(x.id); return i < 0 ? 1e6 + arr.indexOf(x) : i; };
    return [...arr].sort((a, b) => rank(a) - rank(b));
  };
  const fixedFor = (topId) => sortByOrder(topId, FX_ORDER.filter((id) => FXD[id] && parentOfFixed(id) === topId && !(SYS_ADMIN_ONLY.includes(id) && role !== "admin")).map((id) => FXD[id]));
  // 관리자가 '상단 메뉴로 올린' 기능 항목(예: 사업장 관리) — 드롭다운 없이 그 자체가 상단 메뉴
  const fixedTop = fixedFor("top");

  const gHome = [
    ...fixedFor("dashboard"),
    accCat && { id: "cat-acc", label: accCat.name, go: () => goCat(accCat), on: catOn(accCat) },
  ].filter(Boolean);
  const gSite = fixedFor("grp-site");
  const gLaw = fixedFor("grp-law");
  const gAdmin = fixedFor("grp-admin");
  const dataFixed = fixedFor("grp-data"); // '안전보건 자료'로 옮겨온 고정 항목

  // ── 메가메뉴: 메뉴바 아래로 '전체 폭 패널'이 펼쳐짐 ──
  //   왼쪽: 회색 세로 목록(섹션) / 오른쪽: 선택한 섹션의 제목 + 하위 항목(여러 칸).
  //   섹션이 없는 메뉴(이행·법령 등)는 오른쪽 제목+항목 격자만 표시.
  //   cfg: { sections:[{id,label,on,go,direct,items:[{label,go,on}]}] } 또는 { items:[...], headGo }
  const [megaSel, setMegaSel] = React.useState({});   // { 메뉴key: 선택된 섹션 id }
  // ── 좌측 날개(현재 메뉴의 하위 항목 목록)용 수집기 ──
  //   각 상단 메뉴(Mega)가 렌더될 때 자기 섹션 목록을 여기에 담는다. 렌더 중 같은 배열에 push되므로
  //   effect 시점(커밋 후)엔 채워져 있음. 현재 '활성' 메뉴를 찾아 부모(app)에 올려 좌측 레일로 그림.
  const navCollect = [];
  const navRef = React.useRef(navCollect);
  navRef.current = navCollect;
  const navSigRef = React.useRef("");
  React.useEffect(() => {
    if (typeof onNavModel !== "function") return;
    const list = navRef.current || [];
    const act = list.find((m) => m.active);
    let model = null;
    if (act && act.cfg) {
      const secs = act.cfg.sections;
      const rows = secs
        ? secs.filter((s) => !s.sep).map((s) => ({ label: s.label, on: !!s.on, go: s.go, sub: (s.items || []).map((it) => ({ label: it.label, on: !!it.on, go: it.go })) }))
        : (act.cfg.items || []).map((it) => ({ label: it.label, on: !!it.on, go: it.go, sub: [] }));
      if (rows.length) model = { id: act.key, title: act.title, items: rows };
    }
    const sig = model ? model.id + "|" + model.items.map((r) => r.label + (r.on ? "*" : "") + ":" + r.sub.map((x) => x.label + (x.on ? "*" : "")).join(",")).join("|") : "";
    if (sig !== navSigRef.current) { navSigRef.current = sig; onNavModel(model); }
  });
  // 자료실 분류(부서 > 교육종류) — 서버가 자료 개수와 함께 집계해서 알려줌. 실패하면 기존 값 유지.
  const [tax, setTax] = React.useState({});
  React.useEffect(() => {
    let off = false;
    fetch("/api/posts-taxonomy").then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!off && d && d.taxonomy && typeof d.taxonomy === "object") setTax(d.taxonomy); }).catch(() => {});
    return () => { off = true; };
  }, []);
  const koSort = (a, b) => a.localeCompare(b, "ko");
  // 카테고리 c의 '부서 > 교육종류' 묶음 목록 (자료가 없으면 빈 배열)
  const taxGroups = (c) => {
    const t = tax[c.id]; if (!t || window.WV_noDept(c)) return [];
    const order = window.WV_EDU_DEPTS || [];
    const rank = (d) => { const i = order.indexOf(d); return i < 0 ? 999 : i; };
    const here = route.name === "category" && route.id === c.id;
    return Object.keys(t).sort((a, b) => (rank(a) - rank(b)) || koSort(a, b)).map((d) => ({
      id: "dept-" + c.id + "-" + d, label: d, count: t[d].n,
      go: () => onNav({ name: "category", id: c.id, dept: d }),
      on: here && route.dept === d && !route.sub,
      items: [],   // 메뉴에는 부서만 표시(교육종류는 게시판 화면에서 구분) — 소유자 요청
    }));
  };
  // 부서별 자료 → 다른 하위메뉴와 같은 점(·) 목록 항목
  const deptItems = (dg) => dg.map((g) => ({ label: g.label, n: g.count, go: g.go, on: !!(g.on || g.items.some((x) => x.on)) }));
  const Mega = (key, title, cfg) => {
    const secs = cfg.sections || null;
    const real = secs ? secs.filter((s) => !s.sep) : null;      // sep = 왼쪽 목록의 구분 제목(선택 불가)
    const isOpen = open === key;
    const active = (real ? real.some((s) => s.on) : (cfg.items || []).some((x) => x.on)) || !!cfg.on;
    let curId = null, cur = null;
    if (real && real.length) {
      curId = (megaSel[key] && real.some((s) => s.id === megaSel[key])) ? megaSel[key] : (real.find((s) => s.on) || real[0]).id;
      cur = real.find((s) => s.id === curId);
    }
    const list = cur ? (cur.items || []) : (cfg.items || []);
    const groups = cur ? (cur.groups || []) : [];
    const head = cur ? cur.label : title;
    const headGo = cur ? cur.go : cfg.headGo;
    const go = (fn) => { fn(); closeMenu(); };
    navCollect.push({ key, title, cfg, active });
    return (
      <div className={"tn-grp" + (isOpen ? " open" : "") + (active ? " on" : "")}>
        <a className="tn-item" onClick={() => (isOpen ? closeMenu() : pinMenu(key))}>{title} <span className="tn-car">▾</span></a>
        {isOpen && (
          <div className="tn-mega" onClick={(e) => e.stopPropagation()}>
            <div className={"tn-mega-in" + (secs ? "" : " flat")}>
              {secs && (
                <div className="tn-mega-side">
                  {secs.map((s, i) => s.sep ? (
                    <div key={"sep" + i} className="tn-mega-sep">{s.label}</div>
                  ) : (
                    <a key={s.id} className={(s.id === curId ? "sel" : "") + (s.on ? " on" : "")}
                      onClick={() => { setMegaSel((p) => ({ ...p, [key]: s.id })); if (s.direct) go(s.go); }}>
                      {s.label}{s.count != null && <span className="tn-mega-cnt">{s.count}</span>}
                    </a>
                  ))}
                </div>
              )}
              <div className="tn-mega-main">
                <div className={"tn-mega-title" + (headGo ? " link" : "")} onClick={headGo ? () => go(headGo) : undefined}>
                  {head}{headGo && <span className="tn-mega-arrow"> ›</span>}
                </div>
                {cur && cur.direct ? null : (
                  <>
                    {list.length > 0 && (
                      <ul className="tn-mega-list">
                        {list.map((x, i) => (
                          <li key={x.id || i}><a className={x.on ? "on" : ""} onClick={() => go(x.go)}>{x.label}{x.n != null && <span className="tn-mega-cnt">{x.n}</span>}</a></li>
                        ))}
                      </ul>
                    )}
                    {groups.length > 0 && (
                      <>
                        <div className="tn-mega-cap">부서별 자료</div>
                        <div className="tn-mega-groups">
                          {groups.map((g) => (
                            <div key={g.id} className="tn-mega-grp">
                              <a className={"tn-mega-grp-h" + (g.on ? " on" : "")} onClick={() => go(g.go)}>
                                {g.label}{g.count != null && <span className="tn-mega-cnt">{g.count}</span>}
                              </a>
                              {g.items.length > 0 && (
                              <ul>
                                {g.items.map((x, i) => (
                                  <li key={i}><a className={x.on ? "on" : ""} onClick={() => go(x.go)}>{x.label}{x.n != null && <span className="tn-mega-cnt">{x.n}</span>}</a></li>
                                ))}
                              </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };
  // 하위메뉴 항목(s: WV_SUB.resolve 결과) → 메가메뉴 항목
  const subItem = (s) => ({ label: s.label + (s.external ? " ↗" : ""), go: () => goSub(s), on: !!(s.act && s.act(route)) });

  // 단순 항목 목록 → 왼쪽 목록(섹션) 형태로 변환. 항목을 누르면 바로 이동, 오른쪽엔 제목과 '바로가기'.
  const flatSections = (items) => items.map((x, i) => ({
    id: x.id || ("f" + i), label: x.label, on: !!x.on, go: x.go, direct: true,
    items: [],
  }));
  const Group = (key, title, items) => items.length
    ? Mega(key, title, { sections: flatSections(items) })
    : null;
  // 하위메뉴를 가진 단일 카테고리를 상단 메뉴로(예: 위험성평가) — 왼쪽에 그 하위메뉴 목록
  const CatGroup = (key, title, cat, extra) => {
    if (!cat) return null;
    const subs = getSubs(cat);
    const dg = taxGroups(cat);
    // 하위메뉴 목록(없으면 '게시판 보기' 하나)
    const raw = subs || [{ label: cat.name, nav: { name: "category", id: cat.id }, act: () => catOn(cat), _go: () => goCat(cat) }];
    const isBoard = (s) => !!(s.nav && s.nav.name === "category" && s.nav.id === cat.id && !s.nav.dept && !s.nav.sub);
    // '위험성평가란?'(risk-guide)은 탭 4개를 오른쪽 하위 항목으로 펼침(소유자 요청)
    const RG_GUIDE_TABS = [
      { id: "overview", label: "개요" },
      { id: "method", label: "위험성평가 방법" },
      { id: "fines", label: "위험성평가 과태료" },
      { id: "faq", label: "자주 묻는 질문" },
    ];
    const secs = raw.map((s, i) => {
      const board = dg.length > 0 && isBoard(s);
      const isRiskGuide = !!(s.nav && s.nav.name === "risk-guide");
      const rgItems = isRiskGuide ? RG_GUIDE_TABS.map((t) => ({
        label: t.label,
        go: () => onNav({ name: "risk-guide", tab: t.id }),
        on: route.name === "risk-guide" && ((route.tab || "overview") === t.id),
      })) : [];
      return {
        id: "sub" + i, label: s.label + (s.external ? " ↗" : ""),
        on: !!(s.act && s.act(route)) || (board && (catOn(cat) || dg.some((g) => g.on || g.items.some((x) => x.on)))),
        go: s._go || (() => goSub(s)),
        direct: isRiskGuide ? false : !board,
        items: isRiskGuide ? rgItems : (board ? deptItems(dg) : []),   // 부서별 자료는 '자료 게시판' 항목의 오른쪽 화면에 점 목록으로 표시
        groups: [],
      };
    });
    // 다른 메뉴에서 이 메뉴로 옮겨온 기능 항목
    const moved = fixedFor("pcat:" + cat.id).map((x) => ({ id: "fx-" + x.id, label: x.label, go: x.go, on: x.on, direct: true, items: [] }));
    return Mega(key, title, { sections: [...secs, ...moved], on: catOn(cat), ...(extra || {}) });
  };
  // '안전보건 자료': 왼쪽에 카테고리 목록, 오른쪽에 선택한 카테고리의 하위메뉴
  const DataGroup = (title) => {
    if (!dataCats.length && !dataFixed.length) return null;
    const sections = [
      ...dataCats.map((c) => {
        const subs = getSubs(c);
        // 하위메뉴를 따로 만들지 않은 카테고리는 목록을 비워 둔다(오른쪽 제목을 누르면 게시판으로 이동)
        const items = subs ? subs.map(subItem) : [];
        const groups = taxGroups(c);
        const allItems = [...items, ...deptItems(groups)];
        return { id: c.id, label: c.name, go: () => goCat(c), on: catOn(c) || allItems.some((x) => x.on), items: allItems, groups: [] };
      }),
      // 다른 상단 메뉴에서 옮겨온 기능 항목 — 누르면 바로 이동
      ...dataFixed.map((x) => ({ id: "fx-" + x.id, label: x.label, go: x.go, on: x.on, direct: true, items: [] })),
    ];
    return Mega("data", title || "안전보건 자료", { sections });
  };

  // 승격 카테고리 한 개를 상단 메뉴로 렌더 — 하위메뉴 있으면 드롭다운, 없으면 단일 링크
  const promoMenu = (c) => {
    const subs = getSubs(c);
    const title = lbl("pcat:" + c.id, c.name);
    if ((subs && subs.length) || fixedFor("pcat:" + c.id).length) {
      const extra = c.name.includes("위험성평가") ? { topGo: () => onNav({ name: "risk-guide" }) } : {};
      return CatGroup("pc-" + c.id, title, c, extra);
    }
    return <a className={"tn-item" + (catOn(c) ? " on" : "")} onClick={() => { goCat(c); closeMenu(); }}>{title}</a>;
  };

  // 최상위 메뉴 렌더 맵 — 저장된 순서(menuOrder)·숨김(menuHidden)을 '카테고리 관리'와 공유
  const TOPREND = {
    "dashboard": () => {
      if (!(allow("dashboard") && vis("dashboard"))) return null;
      const homeTitle = lbl("dashboard", "홈");
      // 하위 항목이 모두 숨겨졌으면 일반 단일 메뉴로
      if (!gHome.length) return <a className={"tn-item" + (on("dashboard") ? " on" : "")} onClick={() => { onNav({ name: "dashboard" }); closeMenu(); }}>{homeTitle}</a>;
      // 홈은 누르면 홈 화면으로 이동, 마우스를 올리면 하위메뉴 패널 표시
      return Mega("home", homeTitle, { sections: flatSections(gHome), topGo: () => onNav({ name: "dashboard" }) });
    },
    "grp-site": () => {
      if (!gSite.length) return null;
      const secs = gSite.map((x) => x.id === "industrial-accident"
        ? { id: x.id, label: x.label, go: () => onNav({ name: "industrial-accident" }), on: route.name === "industrial-accident",
            items: [
              { label: "산업재해대장", go: () => { onNav({ name: "industrial-accident", tab: "list" }); closeMenu(); }, on: route.name === "industrial-accident" && (!route.tab || route.tab === "list") },
              { label: "대시보드", go: () => { onNav({ name: "industrial-accident", tab: "dash" }); closeMenu(); }, on: route.name === "industrial-accident" && route.tab === "dash" },
              { label: "재해율분석", go: () => { onNav({ name: "industrial-accident", tab: "rate" }); closeMenu(); }, on: route.name === "industrial-accident" && route.tab === "rate" }
            ] }
        : { id: x.id, label: x.label, go: x.go, on: x.on, direct: true, items: [] });
      return Mega("site", lbl("grp-site", "사업장관리"), { sections: secs });
    },
    "grp-sd": () => {
      const items = fixedFor("grp-sd");
      if (!items.length) return null;
      const docs = window.WV_SD_DOCS || [];
      const secs = items.map((x) => x.id === "serious-disaster"
        ? { id: x.id, label: x.label, go: x.go, on: x.on || route.name === "drill-report" || route.name === "sd-hazard",
            items: docs.map((d) => ({ label: d.short, go: () => (d.nav ? onNav(d.nav) : onNav({ name: "serious-disaster", doc: d.id })), on: false })) }
        : { id: x.id, label: x.label, go: x.go, on: x.on, direct: true, items: [] });
      return Mega("sd", lbl("grp-sd", "중대재해처벌법 대응"), { sections: secs, topGo: () => onNav({ name: "sd-intro" }) });
    },
    "grp-data": () => DataGroup(lbl("grp-data", "안전보건자료실")),
    "grp-law": () => Group("law", lbl("grp-law", "법령"), gLaw),
    "grp-admin": () => Group("admin", lbl("grp-admin", "관리"), gAdmin),
  };
  // 승격 카테고리를 동적 상단 메뉴로 등록 (id: 'pcat:<카테고리id>')
  promotedList.forEach((c) => { TOPREND["pcat:" + c.id] = () => promoMenu(c); });
  fixedTop.forEach((x) => {
    TOPREND["fx:" + x.id] = () => (
      <a className={"tn-item" + (x.on ? " on" : "")} onClick={() => { x.go(); closeMenu(); }}>{lbl("fx:" + x.id, x.label)}</a>
    );
  });
  // 기본 순서: 홈(안전보건게시판 포함) · 이행·법령 · [승격 카테고리들] · 안전보건 자료 · 사고·재해 · 관리
  const baseOrder = ["dashboard", "grp-site", "grp-sd", ...promotedList.map((c) => "pcat:" + c.id), "grp-data", "grp-law", ...fixedTop.map((x) => "fx:" + x.id), "grp-admin"];
  const TOPIDS = baseOrder.filter((id) => TOPREND[id]);
  // 저장된 순서를 기준으로, 새로 생긴 메뉴는 기본 위치에 끼워 넣음(저장 순서가 통째로 무시되지 않게)
  const useOrder = window.WV_mergeMenuOrder(menuOrder, TOPIDS);
  const topMenus = useOrder.filter((id) => !hidden.has(id));

  return (
    <>
    <header className="tn">
      <div className="tn-top">
        <div className="tn-brand" onClick={() => onNav({ name: "dashboard" })}>
          <img src="assets/logo-will-vision2.png" alt="윌앤비전" />
          <b>윌앤비전 통합 안전보건 플랫폼</b>
        </div>
        <div className="tn-user">
          <div className="tn-user-id" onClick={() => setProfileOpen(true)} title="내 정보 보기/수정"
            style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <div className="tn-user-av" style={{ background: roleColor }}>{myUser?.name?.[0] || "U"}</div>
            <div className="tn-user-tx">
              <span className="tn-user-nm">{myUser?.name || "-"}</span>
              <span className="tn-user-rl">{roleInfo?.name}</span>
            </div>
          </div>
          <button className="tn-logout" title="알림"><Icon name="bell" size={15} /></button>
          {onLogout && <button className="tn-logout" title="로그아웃" onClick={onLogout}><Icon name="external-link" size={14} /></button>}
        </div>
      </div>
      {profileOpen && (
        <MyProfileModal
          currentUser={currentUser}
          roleInfo={roleInfo}
          onActorSaved={setActorName}
          onClose={() => setProfileOpen(false)}
          onUpdate={async (data) => {
            try {
              const res = await window.WV_API.updateMyProfile(currentUser.id, data, currentUser.id);
              if (res?.success) {
                onUpdateProfile?.({ ...currentUser, ...data });
                return { ok: true };
              }
              return { ok: false, error: res?.error };
            } catch (e) {
              return { ok: false, error: e.message };
            }
          }}
        />
      )}
      <nav className="tn-menu">
        <div className="tn-in">
          {topMenus.map((id) => <React.Fragment key={id}>{TOPREND[id]()}</React.Fragment>)}
        </div>
      </nav>
    </header>
    {open && <div className="tn-dim" onClick={() => closeMenu()} />}
    </>
  );
};

// ─── 좌측 날개(현재 들어간 상단 메뉴의 하위 항목 목록) ───
//   TopNav가 onNavModel로 올려준 현재 메뉴 모델을 받아 왼쪽 세로 목록으로 그림.
//   현재 항목은 파란 강조, 활성 항목에 하위(탭 등)가 있으면 그 아래 들여쓰기로 펼침.
const WV_LeftNav = ({ model }) => {
  if (!model || !Array.isArray(model.items) || model.items.length < 2) return null;
  const click = (go) => { if (typeof go === "function") go(); };
  return (
    <aside className="wv-leftnav no-print">
      <div className="wv-leftnav-h">{model.title}</div>
      <ul className="wv-leftnav-list">
        {model.items.map((it, i) => (
          <li key={i}>
            <a className={it.on ? "on" : ""} onClick={() => click(it.go)}>{it.label}</a>
            {it.on && Array.isArray(it.sub) && it.sub.length > 0 && (
              <ul className="wv-leftnav-sub">
                {it.sub.map((s, j) => (
                  <li key={j}><a className={s.on ? "on" : ""} onClick={() => click(s.go)}>{s.label}</a></li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
};
window.WV_LeftNav = WV_LeftNav;

const NavLink = ({ active, icon, onClick, children, style }) =>
<div className={"sb-link" + (active ? " active" : "")} onClick={onClick} style={style}>
    {icon && <Icon name={icon} size={16} className="sb-link-ico" />}
    <span className="sb-link-text">{children}</span>
  </div>;


// ─── 공통 인쇄/PDF 출력 버튼 (모든 페이지 통일) ───
// props: onClick(기본 window.print), label(기본 "PDF 출력"), className(추가), style(추가)
const PrintButton = ({ onClick, label = "PDF 출력", className = "", style }) => (
  <button
    className={("btn btn-secondary btn-sm no-print " + className).trim()}
    onClick={onClick || (() => window.print())}
    style={style}
  >
    <Icon name="printer" size={13} /> {label}
  </button>
);

// ── 한국식 날짜 필드 — 달력(date input)은 유지, 화면·인쇄엔 yyyy. mm. dd.로 표시 ──
//   (type=date 표시형식이 브라우저/OS 로케일 따라 mm/dd/yyyy로 나오는 문제를 앱에서 고정)
//   block=true → 래퍼가 셀/컨테이너 전폭을 채움(width:100% 입력용). 정렬은 style.textAlign 따라감.
//   ⚠️ Chrome은 인쇄 시 input[type=date] 값을 color:transparent 무시하고 그대로 찍음
//      → styles.css @media print에서 .kdate-wrap의 input을 숨기고 오버레이만 인쇄.
const KDate = ({ value, onChange, className = "", style = {}, block = false, min = "1920-01-01", max = "2100-12-31", ...rest }) => {
  const k = value ? String(value).replace(/-/g, ". ") + "." : "";
  const ta = style.textAlign;
  const justify = ta === "center" ? "center" : ta === "right" ? "flex-end" : "flex-start";
  return (
    <span className={"kdate-wrap" + (block ? " kdate-block" : "") + (value ? " kdate-filled" : "")}>
      <input type="date" value={value || ""} onChange={onChange} className={className} min={min} max={max}
        // 좁은 칸에서 달력 아이콘을 화면에서도 숨기고(오버레이 텍스트와 겹침 방지),
        // 칸을 클릭하면 달력이 열리도록 showPicker 호출(아이콘 없이도 날짜 선택 가능)
        onClick={(e) => { const el = e.currentTarget; try { el.showPicker && el.showPicker(); } catch (_) {} }}
        style={{ ...style,
          color: value ? "transparent" : (style.color || undefined),
          // 일부 브라우저는 color:transparent를 무시하고 날짜 텍스트를 그대로 그림(오버레이와 겹쳐 보임)
          //  → text-fill-color까지 투명 처리해 네이티브 값 텍스트를 확실히 숨김
          WebkitTextFillColor: value ? "transparent" : undefined,
        }} {...rest} />
      {value && <span className="kdate-ovl" aria-hidden="true"
        style={{ fontSize: style.fontSize, color: style.color || "var(--fg)", justifyContent: justify }}>{k}</span>}
    </span>
  );
};

// ── 시간 선택(10분 단위) — 시(00~23) + 분(00,10,…,50) 드롭다운으로 10분 단위 고정 ──
//   value: "HH:MM" 문자열. onChange(e)로 기존 input[type=time]과 동일하게 e.target.value 전달.
const KTime = ({ value, onChange, style = {}, disabled = false }) => {
  const [h, m] = (value && /^\d{1,2}:\d{1,2}$/.test(value))
    ? value.split(":").map(s => s.padStart(2, "0"))
    : ["", ""];
  const emit = (hh, mm) => {
    const v = (hh !== "" && mm !== "") ? `${hh}:${mm}` : "";
    onChange && onChange({ target: { value: v } });
  };
  const sel = {
    border: "1px solid #ddd", borderRadius: 4, padding: "4px 6px",
    fontSize: 13, fontFamily: "inherit", background: "var(--bg-elev)", color: "var(--fg)",
    opacity: disabled ? 0.5 : 1, cursor: disabled ? "not-allowed" : "pointer",
    ...style,
  };
  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
  const mins = ["00", "10", "20", "30", "40", "50"];
  if (m && !mins.includes(m)) mins.push(m); // 예전에 저장된 14:34 같은 값도 그대로 보이게
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
      <select value={h} disabled={disabled} onChange={e => emit(e.target.value, m || "00")} style={sel}>
        <option value="">시</option>
        {hours.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
      <span style={{ fontSize: 12, color: "#888" }}>:</span>
      <select value={m} disabled={disabled} onChange={e => emit(h || "00", e.target.value)} style={sel}>
        <option value="">분</option>
        {mins.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
    </span>
  );
};

// ── 한글 초성 검색 유틸 ──
const HANGUL_CHO = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
const CHO_SET = new Set(HANGUL_CHO);
// 문자열을 초성 문자열로 변환(완성형 음절 → 초성, 그 외 문자는 그대로)
const toChosung = (str) => Array.from(String(str)).map(ch => {
  const c = ch.charCodeAt(0);
  if (c >= 0xAC00 && c <= 0xD7A3) return HANGUL_CHO[Math.floor((c - 0xAC00) / 588)];
  return ch;
}).join('');
// 입력이 (공백 제외) 전부 초성 자모로만 이뤄졌는지 — 초성검색 모드 판별
const isChosungQuery = (str) => { const s = String(str).replace(/\s/g, ''); return s.length > 0 && Array.from(s).every(ch => CHO_SET.has(ch)); };

// ─── KSelect : 네이티브 select 대체 공용 드롭다운 (라운드 박스 + 회색 음영, 앱 전역 통일용)
//   options: ["값"] 또는 [{value,label,disabled,sep}]  ·  searchable=true면 초성 검색 입력
const KSelect = ({ options = [], value, onChange, placeholder = "선택", style = {}, menuStyle = {}, searchable = false, disabled = false, onCustom = null, customText = "" }) => {
  const opts = options.map(o => (o && typeof o === "object") ? o : { value: o, label: String(o) });
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [pos, setPos] = React.useState(null);   // 포털 메뉴 위치(카드 overflow:hidden에 잘리지 않도록 body로 띄움)
  const wrapRef = React.useRef(null);
  const commitRef = React.useRef(null);
  const menuRef = React.useRef(null);
  const computePos = React.useCallback(() => {
    const el = wrapRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const up = spaceBelow < 300 && r.top > spaceBelow;   // 아래 공간이 좁고 위가 더 넓으면 위로 열기
    setPos({ left: r.left, top: r.bottom + 2, bottom: window.innerHeight - r.top + 2, width: r.width, up });
  }, []);
  React.useEffect(() => {
    if (!open) return;
    computePos();
    const h = (e) => {
      if (wrapRef.current && wrapRef.current.contains(e.target)) return;
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      commitRef.current && commitRef.current();   // 직접 입력 칸: 적던 글자를 버리지 않고 그대로 쓴다
      setOpen(false); setQ("");
    };
    const onMove = () => computePos();
    document.addEventListener("mousedown", h);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("mousedown", h);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, computePos]);
  const sel = opts.find(o => String(o.value) === String(value) && !o.sep);
  const qt = q.trim(); const kw = qt.toLowerCase();
  const cho = searchable && typeof isChosungQuery === "function" && isChosungQuery(qt);
  const choKw = qt.replace(/\s/g, "");
  const hit = (o) => {
    const l = String(o.label);
    if (l.toLowerCase().includes(kw)) return true;
    if (cho && typeof toChosung === "function") return toChosung(l).includes(choKw);
    return false;
  };
  // 찾을 때도 묶음 제목은 남긴다(그 아래에 맞는 것이 있을 때만)
  const list = [];
  if (!searchable || !kw) list.push(...opts);
  else { let head = null; opts.forEach(o => { if (o.sep) { head = o; return; } if (o.value === "" || !hit(o)) return; if (head) { list.push(head); head = null; } list.push(o); }); }
  const nk = (v) => String(v || "").replace(/\s/g, "").toLowerCase();
  const exact = qt ? opts.find(o => !o.sep && nk(o.text || o.label) === nk(qt)) : null;
  const pick = (v) => { onChange && onChange(v); setOpen(false); setQ(""); };
  const useTyped = () => { if (!qt) return; if (exact) onChange && onChange(exact.value); else onCustom && onCustom(qt); };
  commitRef.current = onCustom ? useTyped : null;
  const onKey = (e) => {
    if (e.key === "Escape") { setOpen(false); setQ(""); return; }
    if (e.key !== "Enter" || (e.nativeEvent && e.nativeEvent.isComposing)) return;
    e.preventDefault();
    const only = list.filter(o => !o.sep && !o.disabled);
    if (exact) pick(exact.value); else if (qt && only.length === 1) pick(only[0].value); else if (qt && onCustom) { onCustom(qt); setOpen(false); setQ(""); }
  };
  const shown = sel && (sel.value !== "" || !customText) ? (sel.text || sel.label) : (customText || placeholder);
  const box = { width: "100%", padding: "9px 30px 9px 12px", border: "1px solid var(--line, #d5dce6)", borderRadius: 8, fontSize: 13.5, boxSizing: "border-box", background: "var(--bg-elev, #fff)", color: (sel && sel.value !== "") || customText ? "var(--fg, #111)" : "var(--fg-4, #9aa4b2)", cursor: disabled ? "not-allowed" : "pointer", textAlign: "left", fontFamily: "inherit", opacity: disabled ? 0.6 : 1, ...style };
  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      {searchable && open
        ? <input autoFocus type="text" value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey} placeholder={shown} style={{ ...box, color: "var(--fg, #111)", cursor: "text" }} />
        : <button type="button" disabled={disabled} onClick={() => !disabled && setOpen(o => !o)} style={box}>{shown}</button>}
      <span aria-hidden="true" style={{ position: "absolute", right: 11, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#999", fontSize: 10 }}>▼</span>
      {open && pos && ReactDOM.createPortal(
        <div ref={menuRef} style={{ position: "fixed", left: pos.left, width: pos.width, ...(pos.up ? { bottom: pos.bottom } : { top: pos.top }), zIndex: 3000, maxHeight: 280, overflowY: "auto", background: "var(--bg-elev, #fff)", border: "1px solid var(--line, #d5dce6)", borderRadius: 8, boxShadow: "0 8px 24px rgba(0,0,0,.16)", ...menuStyle }}>
          {onCustom && qt && !exact && (
            <div onClick={() => { onCustom(qt); setOpen(false); setQ(""); }} style={{ padding: "9px 12px", fontSize: 13, cursor: "pointer", fontWeight: 700, color: "var(--primary)", borderBottom: "1px solid var(--line, #eef1f5)" }}>"{qt}" 그대로 쓰기 (목록에 없는 곳)</div>
          )}
          {list.length === 0 ? (
            <div style={{ padding: "10px 12px", fontSize: 12.5, color: "var(--fg-3, #888)" }}>결과 없음</div>
          ) : list.map((o, i) => {
            if (o.sep) return <div key={"sep" + i} style={{ padding: "7px 12px", fontSize: 12, fontWeight: 700, color: "var(--fg-2, #475467)", background: "var(--bg-sunk, #f3f5f9)", borderTop: "1px solid var(--line-2, #eef1f5)" }}>{o.label}</div>;
            const on = String(o.value) === String(value);
            return (
              <div key={String(o.value) + i} onClick={() => { if (o.disabled) return; onChange && onChange(o.value); setOpen(false); setQ(""); }}
                style={{ padding: "8px 12px", fontSize: 13.5, cursor: o.disabled ? "default" : "pointer", background: on ? "var(--bg-sunk, #f3f5f9)" : "transparent", fontWeight: on ? 700 : 400, color: o.disabled ? "var(--fg-4,#9aa4b2)" : "var(--fg, #111)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                onMouseEnter={e => { if (!on && !o.disabled) e.currentTarget.style.background = "var(--bg-sunk, #f3f5f9)"; }}
                onMouseLeave={e => { if (!on) e.currentTarget.style.background = "transparent"; }}>
                {o.label}
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
};


// ─── SiteSelect : 사업장 고르는 칸은 모두 이것을 쓴다(소유자 요청 2026-12-23). 'CRM3팀 담당 사업장'처럼 팀 이름으로 묶고 우리 팀이 맨 위
//   none: 맨 위 빈 선택 글자(예: "사업장 전체") · onCustom/customText: 목록에 없는 이름을 직접 적을 수 있는 화면
const siteLabelOf = (s) => String((s && (s.사업장명 || s.name)) || "");
const siteGroupOptions = (sites) => {
  const ended = (s) => ["inactive", "종료", "비활성"].includes(s.상태 || s.status);
  const g = new Map();
  (sites || []).forEach(s => {
    const name = ended(s) ? "종료된 사업장" : s.teamName ? s.teamName + " 담당 사업장" + (s.teamUnknown ? " (팀 확인 안 됨)" : "") : "사업장";
    if (!g.has(name)) g.set(name, { name, rank: ended(s) ? 3 : s.teamMine ? 0 : s.teamUnknown ? 2 : 1, list: [] });
    g.get(name).list.push(s);
  });
  const ko = (a, b) => a.localeCompare(b, "ko", { numeric: true });
  return [...g.values()].sort((a, b) => a.rank - b.rank || ko(a.name, b.name)).flatMap(x => [
    { sep: true, label: x.name },
    ...x.list.sort((a, b) => ko(siteLabelOf(a), siteLabelOf(b))).map(s => ({ value: String(s.id), label: siteLabelOf(s) })),
  ]);
};
// 기록에 이름만 남아 있는 화면(MSDS)용: 이름 목록을 사업장과 맞춰 같은 팀 묶음으로 보여준다(고른 값 = 이름)
const sitesByName = (names, sites) => {
  const nk = (v) => String(v || "").replace(/\s/g, "").toLowerCase();
  const m = new Map((sites || []).map(s => [nk(siteLabelOf(s)), s]));
  return (names || []).map(n => ({ ...(m.get(nk(n)) || {}), id: n, 사업장명: n }));
};
const SiteSelect = ({ sites = [], value, onChange, none = "", placeholder = "사업장 선택", ...rest }) => {
  const options = React.useMemo(() => [...(none ? [{ value: "", label: none }] : []), ...siteGroupOptions(sites)], [sites, none]);
  return <KSelect searchable options={options} value={value == null ? "" : value} onChange={onChange} placeholder={placeholder} {...rest} />;
};
// 이름(글자)으로 저장하는 화면용: 목록에서 고르거나 직접 적는다
const SiteNameSelect = ({ sites = [], name = "", onName, placeholder = "사업장 선택 또는 직접 입력", ...rest }) => {
  const nk = (v) => String(v || "").replace(/\s/g, "").toLowerCase();
  const cur = name ? sites.find(s => nk(siteLabelOf(s)) === nk(name)) : null;
  return <SiteSelect sites={sites} value={cur ? String(cur.id) : ""} placeholder={placeholder} customText={cur ? "" : name}
    onChange={id => { const s = sites.find(x => String(x.id) === String(id)); onName(s ? siteLabelOf(s) : ""); }} onCustom={onName} {...rest} />;
};

// ─── TopBar with search + compose button (역할 스위처는 보안상 제거됨 — 로그인 권한으로 대체)
// 검색: searchableItems prop으로 받은 모든 항목에서 keyword 매칭, 드롭다운으로 결과 표시
const TopBar = ({ role, currentUser, searchableItems, onNav, onCompose, onLogout, onUpdateProfile }) => {
  const [profileOpen, setProfileOpen] = React.useState(false);
  // 문서에 기록될 '현재 작성자(실명)' — 공용계정 소프트 감사용
  const [actorName, setActorName] = React.useState(() => (window.WV_ACTOR ? window.WV_ACTOR.getStored(currentUser) : "") || "");
  const can = D.can[role];
  const roleInfo = D.roles.find((r) => r.id === role);
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const wrapperRef = React.useRef(null);

  // 외부 클릭 시 드롭다운 닫기
  React.useEffect(() => {
    const onClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // ⌘K / Ctrl+K 단축키
  React.useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        const input = wrapperRef.current?.querySelector("input");
        if (input) { input.focus(); input.select(); }
      }
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // 검색 매칭 (대소문자 무시, 라벨만 매칭 — sublabel은 표시용 부가 정보)
  const results = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const items = (searchableItems || []);
    const matched = items
      .map((it) => {
        const labelLower = (it.label || "").toLowerCase();
        if (!labelLower.includes(q)) return null;
        // 점수: 정확히 일치=4, 시작 일치=3, 포함=2
        //       타입별 보너스: 페이지/카테고리 우선
        let score = labelLower === q ? 4 : labelLower.startsWith(q) ? 3 : 2;
        if (it.type === "page" || it.type === "category") score += 0.5;
        return { ...it, _score: score };
      })
      .filter(Boolean)
      .sort((a, b) => b._score - a._score)
      .slice(0, 15);
    return matched;
  }, [query, searchableItems]);

  // 타입별 그룹핑 (드롭다운 표시용)
  const grouped = React.useMemo(() => {
    const g = {};
    for (const r of results) {
      const key = r.type || "기타";
      if (!g[key]) g[key] = [];
      g[key].push(r);
    }
    return g;
  }, [results]);

  const handleSelect = (item) => {
    setQuery("");
    setOpen(false);
    if (typeof item.onClick === "function") item.onClick();
    else if (item.route && onNav) onNav(item.route);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && results.length > 0) {
      handleSelect(results[0]);
    }
  };

  const TYPE_LABEL = {
    page: "📄 페이지",
    category: "📁 카테고리",
    post: "📝 게시글",
    "risk-eval": "⚠️ 위험성평가",
    "edu-log": "📚 교육일지",
    site: "🏢 사업장",
  };

  return (
    <header className="topbar">
      <div style={{ flex: 1 }} />
      <div className="tb-search" ref={wrapperRef} style={{ position: "relative" }}>
        <Icon name="search" size={16} />
        <input
          placeholder="자료, 게시글, 카테고리 검색…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
        />
        {open && query.trim() && (
          <div style={{
            position: "absolute", top: "100%", left: 0, right: 0, marginTop: 6,
            background: "#ffffff",                            /* 완전 불투명 흰 배경 */
            border: "1px solid #d4d4d8", borderRadius: 10,
            boxShadow: "0 8px 24px rgba(0,0,0,0.18)",        /* 더 강한 그림자 */
            maxHeight: 480, overflowY: "auto", zIndex: 1000,
          }}>
            {results.length === 0 ? (
              <div style={{ padding: "20px 16px", color: "#71717a", fontSize: 13, textAlign: "center", background: "#fff" }}>
                "<b>{query}</b>"에 대한 결과가 없습니다.
              </div>
            ) : (
              Object.entries(grouped).map(([type, items]) => (
                <div key={type} style={{ background: "#fff" }}>
                  <div style={{ padding: "8px 14px 4px", fontSize: 11, fontWeight: 700, color: "#52525b", background: "#f4f4f5", letterSpacing: 0.3 }}>
                    {TYPE_LABEL[type] || type} <span style={{ opacity: 0.6 }}>({items.length})</span>
                  </div>
                  {items.map((it, i) => (
                    <button key={`${type}-${i}`}
                      onClick={() => handleSelect(it)}
                      style={{
                        width: "100%", padding: "10px 14px", textAlign: "left",
                        background: "#fff", border: "none", cursor: "pointer",
                        borderBottom: "1px solid #e4e4e7", display: "flex", flexDirection: "column", gap: 2,
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = "#f4f4f5"}
                      onMouseLeave={(e) => e.currentTarget.style.background = "#fff"}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "#18181b" }}>{it.label}</div>
                      {it.sublabel && <div style={{ fontSize: 11, color: "#71717a" }}>{it.sublabel}</div>}
                    </button>
                  ))}
                </div>
              ))
            )}
            <div style={{ padding: "8px 14px", fontSize: 11, color: "#71717a", borderTop: "1px solid #e4e4e7", background: "#f4f4f5" }}>
              ↵ Enter로 첫 항목 이동 · Esc로 닫기
            </div>
          </div>
        )}
      </div>
    </header>);

};

// ─── Misc small bits
const PriorityChip = ({ priority }) => {
  if (priority === "urgent") return <span className="chip chip-urgent"><span className="chip-dot" /> 마감 임박</span>;
  if (priority === "high") return <span className="chip chip-warning"><span className="chip-dot" /> 중요</span>;
  return null;
};

const TypeChip = ({ type }) => {
  const label = D.typeLabel[type];
  return <span className="chip">{label}</span>;
};

const StatusChip = ({ status }) => {
  if (status === "approved") return <span className="chip chip-success"><Icon name="check" size={11} /> 승인</span>;
  if (status === "pending") return <span className="chip chip-pending"><Icon name="clock" size={11} /> 검토중</span>;
  if (status === "rejected") return <span className="chip chip-rejected"><Icon name="x" size={11} /> 반려</span>;
  return null;
};

// Format date difference into "D-N" / "N일 전" / "오늘"
const dDay = (dateStr, today) => {
  if (!dateStr) return null;
  const d = new Date(dateStr);d.setHours(0, 0, 0, 0);
  const t = new Date(today);t.setHours(0, 0, 0, 0);
  const diff = Math.round((d - t) / 86400000);
  if (diff === 0) return "오늘";
  if (diff > 0) return `D-${diff}`;
  return `${-diff}일 전`;
};

const KOSHORTDATE = (s) => {
  if (!s) return "";
  const d = new Date(s);
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, "0")}`;
};

// ─── 내 정보 모달 (본인 셀프 수정: 부서만 가능)
const MyProfileModal = ({ currentUser, roleInfo, onClose, onUpdate, onActorSaved }) => {
  const [form, setForm] = React.useState({
    dept: currentUser?.dept || "",
  });
  // 현재 작성자(실명) — localStorage에 즉시 저장(서버 저장 아님)
  const [actor, setActor] = React.useState(() => (window.WV_ACTOR ? window.WV_ACTOR.getStored(currentUser) : "") || "");
  const saveActor = (v) => {
    setActor(v);
    window.WV_ACTOR?.set(currentUser, v);
    onActorSaved?.(v);
  };
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState("");
  const upd = (k, v) => setForm(s => ({ ...s, [k]: v }));

  const handleSave = async () => {
    setSaving(true); setError(""); setSuccess("");
    const res = await onUpdate(form);
    if (res?.ok) {
      setSuccess("수정 완료");
      setTimeout(() => setSuccess(""), 2000);
    } else {
      setError(res?.error || "저장 실패");
    }
    setSaving(false);
  };

  if (!currentUser) return null;
  const avatarChar = (currentUser.name || currentUser.email || "?").charAt(0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>👤 내 정보</h2>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-bd" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* 프로필 헤더 */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 14px", background: "var(--bg-sunk)", borderRadius: 8 }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              background: roleInfo?.color || "#94a3b8", color: "#fff",
              display: "grid", placeItems: "center", fontSize: 22, fontWeight: 700,
            }}>{avatarChar}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{currentUser.name}</div>
              <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 4, display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ fontFamily: "monospace" }}>{currentUser.email}</span>
                <span>·</span>
                <span style={{ color: roleInfo?.color, fontWeight: 600 }}>{roleInfo?.name}</span>
              </div>
            </div>
          </div>

          {/* 현재 작성자(실명) — 문서에 기록될 이름 (공용계정 소프트 감사). 개인 계정은 계정 이름이 곧 실명이라 숨김 */}
          {window.WV_ACTOR && window.WV_ACTOR.shared(currentUser) && <div className="field">
            <label className="field-label">✍ 현재 작성자 (실명)</label>
            <input className="field-input" value={actor} onChange={e => saveActor(e.target.value)}
              placeholder={currentUser.name} />
            <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 4, lineHeight: 1.5 }}>
              공용계정을 여러 명이 함께 쓸 때, 지금 작성하는 분 성함을 적어두면 위험성평가·점검·결재·게시글 등 <b>문서에 이 이름이 작성자로 기록</b>됩니다. (미입력 시 계정 이름 “{currentUser.name}”으로 기록)
            </div>
          </div>}

          {/* 읽기 전용 필드 — 관리자만 변경 가능 */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 12px", background: "color-mix(in oklab, var(--warning) 8%, transparent)", borderRadius: 6, fontSize: 12 }}>
            <div style={{ color: "var(--fg-3)", fontWeight: 600 }}>🔒 변경 불가 항목 (관리자 문의)</div>
            <div style={{ display: "grid", gridTemplateColumns: "80px 1fr", gap: "4px 12px" }}>
              <span style={{ color: "var(--fg-3)" }}>아이디</span>
              <span style={{ fontFamily: "monospace" }}>{currentUser.email}</span>
              <span style={{ color: "var(--fg-3)" }}>권한</span>
              <span>{roleInfo?.name || currentUser.role}</span>
              <span style={{ color: "var(--fg-3)" }}>비밀번호</span>
              <span style={{ color: "var(--fg-3)" }}>관리자에게 임시 비밀번호 재발급 요청</span>
            </div>
          </div>

          {/* 수정 가능 필드 */}
          <div className="field">
            <label className="field-label">부서</label>
            <input className="field-input" value={form.dept} onChange={e => upd("dept", e.target.value)}
              placeholder="예: 안전팀, 현장1팀" />
          </div>

          {error && (
            <div style={{ color: "var(--danger)", fontSize: 13, padding: "8px 12px", background: "#fef2f2", borderRadius: 6 }}>
              {error}
            </div>
          )}
          {success && (
            <div style={{ color: "var(--success)", fontSize: 13, padding: "8px 12px", background: "#f0fdf4", borderRadius: 6 }}>
              ✅ {success}
            </div>
          )}
        </div>
        <div className="modal-ft" style={{ gap: 8 }}>
          <button className="btn btn-secondary" onClick={onClose}>닫기</button>
          <div style={{ flex: 1 }} />
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? <span className="login-spinner" /> : <><Icon name="check" size={14} /> 저장</>}
          </button>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { LogoMark, Sidebar, TopNav, NavLink, PrintButton, TopBar, MyProfileModal, PriorityChip, TypeChip, StatusChip, CAT_ICON, dDay, KOSHORTDATE });