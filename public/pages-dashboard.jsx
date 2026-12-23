// 윌앤비전 - Dashboard (권한별 / 본부·사업장 통합)

const Dashboard = ({ role, currentUser, onNav, categories }) => {
  // 홈 중앙 법령 검색(구글식) — 검색 시 법령검색 화면으로 이동
  const [lawQ, setLawQ] = React.useState("");
  const goLawSearch = () => { const q = lawQ.trim(); if (!q) return; onNav({ name: "legal-checker", tab: "search", lawQuery: q }); };
  const D = window.WV_DATA;
  const [liveBanners, setLiveBanners] = React.useState([]);
  const [bannerReady, setBannerReady] = React.useState(!!window.HomeBanner);
  React.useEffect(() => {
    if (window.HomeBanner) { setBannerReady(true); return; }
    const iv = setInterval(() => { if (window.HomeBanner) { setBannerReady(true); clearInterval(iv); } }, 50);
    return () => clearInterval(iv);
  }, []);
  React.useEffect(() => {
    if (window.WV_API?.getBanners) {
      window.WV_API.getBanners().then(list => {
        const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })();
        const live = (list || []).filter(b => {
          if (!b || !b.active) return false;
          if (b.startAt && String(b.startAt).slice(0,10) > today) return false;
          if (b.endAt && String(b.endAt).slice(0,10) < today) return false;
          return true;
        });
        setLiveBanners(live);
      }).catch(() => {});
    }
  }, []);

  // ─── 자주 찾는 서비스 (순서는 소유자 지정 2026-12-23). 이 계정의 메뉴에 있는 것만 보인다 ───
  const menus = currentUser?.menuOverrides?.length > 0 ? currentUser.menuOverrides : (window.WV_menusFor ? window.WV_menusFor(currentUser, role) : (D.roleMenus[role] || []));
  const noticeCat = (categories || []).find(c => String(c.name || "").replace(/\s/g, "") === "전사공지");
  const quickActions = [
    menus.includes("manage-sites") && { label: "내 사업장 정보", icon: "building", color: "#8b5cf6", to: { name: "manage-sites" } },
    menus.includes("submissions") && { label: "이행사항 제출", icon: "upload", color: "#10b981", to: { name: "submissions" } },
    menus.includes("cat:risk-assessment") && { label: "위험성평가 작성", icon: "alert", color: "#3b82f6", to: { name: "risk-assessment" } },
    { label: "안전보건교육", icon: "graduation", color: "#f59e0b", to: { name: "education-log" } },
    noticeCat && { label: "공지사항", icon: "bell", color: "#ef4444", to: { name: "category", id: noticeCat.id } },
    { label: "중대재해처벌법", icon: "shield", color: "#0ea5e9", to: { name: "serious-disaster" } },
  ].filter(Boolean);

  return (
    <div className="content dash-page">
      {/* ─── 홈 공지 배너 + 자주 찾는 서비스 (나란히) ─── */}
      <div className={"dash-top" + (liveBanners.length && bannerReady ? (liveBanners.some(b => b.imageUrl) ? " dash-top-img" : "") : " dash-top-wide")}>
        {liveBanners.length > 0 && bannerReady && window.HomeBanner && <div className="dash-top-banner">
          {React.createElement(window.HomeBanner, { onNav: onNav, banners: liveBanners })}
        </div>}
        <div className="dash-svc">
          <div className="dash-svc-hd">자주 찾는 서비스</div>
          <div className="dash-svc-grid">
            {quickActions.map((a, i) => (
              <button key={i} className="dash-svc-tile" onClick={() => onNav(a.to)} style={{ "--qa-c": a.color }}>
                <span className="dash-svc-ico"><Icon name={a.icon} size={22} /></span>
                <span className="dash-svc-label">{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* ─── 안전보건법령 검색 (구글식 중앙 검색창) ─── */}
      <section style={{ margin: "4px 0 22px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
        <div style={{ width: "100%", maxWidth: 640, display: "flex", alignItems: "center", gap: 8,
          background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 999,
          padding: "6px 8px 6px 18px", boxShadow: "var(--shadow)" }}>
          <Icon name="search" size={18} />
          <input value={lawQ} onChange={e => setLawQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter") goLawSearch(); }}
            placeholder="안전보건법령·KOSHA GUIDE 검색  (예: 사다리, 밀폐공간, 특별교육)"
            style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", fontSize: 15, color: "var(--fg)", padding: "8px 4px" }} />
          <button className="btn btn-primary" onClick={goLawSearch} style={{ borderRadius: 999, padding: "9px 20px", flexShrink: 0 }}>검색</button>
        </div>
        <div style={{ fontSize: 11.5, color: "var(--fg-4)" }}>산업안전보건법·령·규칙, KOSHA GUIDE, 중대재해처벌법 등 법령을 바로 검색합니다.</div>
      </section>

      {/* ─── 이행현황판: 본부별·팀별·팀원별·내 사업장을 서버가 로그인한 사람에 맞게 정함 ─── */}
      <ComplianceBoard onNav={onNav} currentUser={currentUser} />

      <SafetyBoardHome onNav={onNav} />

      <style>{`
        /* ── 배너 + 자주 찾는 서비스 ── */
        .dash-top { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(300px, 1fr); gap: 16px; align-items: stretch; margin-bottom: 20px; }
        .dash-top-banner { min-width: 0; display: flex; }
        .dash-top-banner > div { width: 100%; margin-bottom: 0 !important; }
        /* 배너가 없으면 자주 찾는 서비스가 한 줄 전체를 쓰도록 */
        .dash-top-wide { grid-template-columns: 1fr; }
        /* 이미지 배너면 세로 배치(배너 전체 폭, 아래 서비스) */
        .dash-top-img { grid-template-columns: 1fr; }
        .dash-top-img .dash-svc-grid { grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); }
        .dash-svc { background: var(--bg-elev); border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; box-shadow: var(--shadow); }
        .dash-svc-hd { font-size: 15px; font-weight: 800; margin-bottom: 12px; letter-spacing: -0.01em; }
        .dash-svc-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 10px; }
        .dash-svc-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 16px 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--card-bg); cursor: pointer; transition: transform .1s, box-shadow .15s, border-color .15s; color: inherit; }
        .dash-svc-tile:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(16,24,40,.08); border-color: var(--qa-c); }
        .dash-svc-ico { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 11px; color: var(--qa-c); background: color-mix(in oklab, var(--qa-c) 12%, transparent); }
        .dash-svc-label { font-size: 13px; font-weight: 700; text-align: center; line-height: 1.3; }
        @media (max-width: 1000px) { .dash-top { grid-template-columns: 1fr; } }

        .dash-page { padding-bottom: 60px; }

        /* ── 카테고리 바로가기 ── */
        .dash-cat-grid {
          display: grid; grid-template-columns: 1fr; gap: 8px;
        }
        .cat-card {
          background: var(--bg-elev); border: 1px solid var(--line);
          border-radius: 10px; padding: 14px 16px;
          cursor: pointer;
          display: flex; gap: 12px; align-items: flex-start;
          transition: all .15s;
        }
        .cat-card:hover { border-color: color-mix(in oklab, var(--primary) 40%, var(--line)); transform: translateX(2px); }
        .cat-card-icon {
          width: 34px; height: 34px; flex-shrink: 0;
          border-radius: 8px;
          display: grid; place-items: center;
          background: var(--primary-soft); color: var(--primary);
        }
        .cat-card-body { flex: 1; min-width: 0; }
        .cat-card-name { font-weight: 600; font-size: 13.5px; margin-bottom: 2px; }
        .cat-card-desc { color: var(--fg-3); font-size: 11.5px; line-height: 1.4; }

        /* ── 섹션 헤더 ── */
        .section-hd {
          display: flex; align-items: flex-end; justify-content: space-between; gap: 16px;
          margin: 32px 0 14px;
        }
        .section-hd h2 { font-size: 18px; font-weight: 700; letter-spacing: -0.012em; margin: 0; }
        .section-hd-sub { color: var(--fg-3); font-size: 12.5px; margin-top: 3px; }

        /* ── 활동 ── */
        .activity-card { padding: 4px 0; }
        .activity-row { display: flex; align-items: flex-start; gap: 12px; padding: 12px 16px; }
        .activity-row + .activity-row { border-top: 1px solid var(--line-2); }
        .activity-avatar {
          width: 30px; height: 30px; border-radius: 50%;
          background: var(--primary-soft); color: var(--primary);
          display: grid; place-items: center; font-weight: 600; font-size: 12px;
          flex-shrink: 0;
        }
        .activity-line { font-size: 13px; line-height: 1.5; }
        .activity-action { color: var(--fg-3); }
        .activity-target { color: var(--fg-2); }
        .activity-when { color: var(--fg-4); font-size: 11.5px; white-space: nowrap; }

        .must-row { display: flex; gap: 10px; align-items: center; padding: 12px 16px; cursor: pointer; }
        .must-row + .must-row { border-top: 1px solid var(--line-2); }
        .must-row:hover { background: var(--bg-sunk); }
        .must-title { font-weight: 500; font-size: 13.5px; line-height: 1.35; }
        .muted { color: var(--fg-4); }

        /* ── 빈 상태 ── */
        .dash-empty {
          padding: 32px; text-align: center; color: var(--fg-3);
          background: var(--bg-elev); border: 1px dashed var(--line);
          border-radius: 12px; font-size: 13px;
        }
        .dash-empty svg { color: var(--fg-4); margin-bottom: 8px; }
      `}</style>
    </div>
  );
};

const CategoryCard = ({ cat, onClick }) => (
  <div className="cat-card" onClick={onClick}>
    <div className="cat-card-icon">
      <Icon name={CAT_ICON[cat.id] || "doc"} size={16} />
    </div>
    <div className="cat-card-body">
      <div className="cat-card-name">{cat.name}</div>
      <div className="cat-card-desc">{cat.desc}</div>
    </div>
  </div>
);

const SectionHd = ({ title, sub, action }) => (
  <div className="section-hd">
    <div>
      <h2>{title}</h2>
      {sub && <div className="section-hd-sub">{sub}</div>}
    </div>
    {action}
  </div>
);

Object.assign(window, { Dashboard, CategoryCard, SectionHd });
