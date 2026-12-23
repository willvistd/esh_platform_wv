// 윌앤비전 - 우리 팀 담당 사업장 지정 (팀장용)
//   팀장이 '우리 본부 계정'의 담당 사업장만 체크해서 저장하는 화면.
//   역할·비밀번호·계정 삭제는 여기서 할 수 없음(서버도 담당 사업장만 받음).

const TeamSitesView = ({ onNav, currentUser }) => {
  const [users, setUsers] = React.useState([]);
  const [sites, setSites] = React.useState([]);
  const [hqs, setHqs] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [pickId, setPickId] = React.useState(null);     // 지금 고른 계정
  const [checked, setChecked] = React.useState(() => new Set());
  const [q, setQ] = React.useState("");                 // 사업장 검색
  const [saving, setSaving] = React.useState(false);
  const [msg, setMsg] = React.useState("");

  const role = currentUser?.role || "";
  const isAdminLv = ["admin", "safety", "ceo", "hs_chief"].includes(role);

  React.useEffect(() => {
    let off = false;
    Promise.all([
      window.WV_API.getUsers().catch(() => []),
      window.WV_API.getSites().catch(() => []),
      window.WV_API.getHQs ? window.WV_API.getHQs().catch(() => []) : Promise.resolve([]),
    ]).then(([u, s, h]) => {
      if (off) return;
      setUsers(Array.isArray(u) ? u : (u?.users || []));
      setSites(Array.isArray(s) ? s : (s?.sites || []));
      setHqs(Array.isArray(h) ? h : (h?.hqs || []));
      setLoading(false);
    }).catch(() => { if (!off) setLoading(false); });
    return () => { off = true; };
  }, []);

  // 내 본부(겸임 포함)
  const myHqIds = React.useMemo(() => {
    const ids = [String(currentUser?.hqId || ""), ...String(currentUser?.extraHqIds || "").split(",").map(s => s.trim())];
    return ids.filter(s => /^\d+$/.test(s));
  }, [currentUser]);

  const hqName = (id) => (hqs.find(h => String(h.id) === String(id))?.name) || "";

  // 지정할 수 있는 계정 — 우리 본부 소속, 바꿀 수 있는 역할만
  const TARGET_OK = ["biz_manager", "staff", "team", "manager", "site_manager", "site_staff"];
  const teamUsers = React.useMemo(() => {
    return users
      .filter(u => TARGET_OK.includes(String(u.role || "")))
      .filter(u => String(u.status || "active") !== "deleted")
      .filter(u => isAdminLv ? true : myHqIds.includes(String(u.hqId || "")))
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ko"));
  }, [users, myHqIds, isAdminLv]);

  // 고를 수 있는 사업장 — 우리 본부 사업장(관리자급은 전부)
  const pickableSites = React.useMemo(() => {
    const base = sites.filter(s => isAdminLv ? true : myHqIds.includes(String(s.hqId || "")));
    return base.sort((a, b) => String(a.사업장명 || a.name || "").localeCompare(String(b.사업장명 || b.name || ""), "ko"));
  }, [sites, myHqIds, isAdminLv]);

  const shownSites = React.useMemo(() => {
    const k = q.trim();
    if (!k) return pickableSites;
    return pickableSites.filter(s =>
      String(s.사업장명 || s.name || "").includes(k) ||
      String(s.담당자 || s.manager || "").includes(k) ||
      String(s.주소 || s.address || "").includes(k));
  }, [pickableSites, q]);

  const picked = teamUsers.find(u => String(u.id) === String(pickId)) || null;
  const idsOf = (u) => String(u?.siteIds || "").split(",").map(s => s.trim()).filter(Boolean);
  const oneOnly = picked && ["site_manager", "site_staff"].includes(String(picked.role || ""));

  const selectUser = (u) => {
    setPickId(u.id);
    setChecked(new Set(idsOf(u)));
    setMsg("");
    setQ("");
  };

  const toggle = (sid) => {
    const id = String(sid);
    setChecked(prev => {
      if (oneOnly) return prev.has(id) ? new Set() : new Set([id]);   // 현장 계정은 한 곳만
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // 담당자 이름이 같은 사업장 자동 선택(저장 전 미리 보기)
  const pickByName = () => {
    if (!picked) return;
    const norm = (v) => String(v || "").replace(/\s/g, "");
    const me = norm(picked.name);
    if (!me) return;
    const hit = pickableSites.filter(s =>
      String(s.담당자 || s.manager || "").split(/[,·/]/).map(norm).includes(me)).map(s => String(s.id));
    if (!hit.length) { setMsg("담당자 이름이 같은 사업장을 찾지 못했습니다."); return; }
    setChecked(oneOnly ? new Set(hit.slice(0, 1)) : new Set(hit));
    setMsg(`담당자 이름이 같은 사업장 ${hit.length}곳을 골랐습니다. 확인 후 저장해 주세요.`);
  };

  const save = async () => {
    if (!picked) return;
    setSaving(true); setMsg("");
    try {
      const r = await fetch(`/api/users/${picked.id}/sites`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteIds: Array.from(checked).join(",") }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "저장하지 못했습니다.");
      setUsers(prev => prev.map(u => String(u.id) === String(picked.id) ? { ...u, siteIds: d.user?.siteIds || "" } : u));
      setMsg(`저장했습니다. ${picked.name}님 담당 사업장 ${String(d.user?.siteIds || "").split(",").filter(Boolean).length}곳.`);
    } catch (e) {
      setMsg("저장 실패: " + (e.message || "알 수 없는 오류"));
    } finally { setSaving(false); }
  };

  const dirty = picked && (
    Array.from(checked).sort().join(",") !== idsOf(picked).sort().join(","));

  const roleLabel = (r) => (window.WV_DATA?.roles?.find(x => x.id === r)?.name) || r;

  if (loading) return <div className="card" style={{ padding: 28, textAlign: "center" }}>불러오는 중…</div>;

  return (
    <div>
      <div className="page-head">
        <div>
          <h2 className="page-title">우리 팀 담당 사업장 지정</h2>
          <p className="page-sub">
            팀원 계정에 담당 사업장을 지정합니다. 여기서는 담당 사업장만 바뀌고
            역할이나 비밀번호는 바뀌지 않습니다.
          </p>
        </div>
      </div>

      {!isAdminLv && !myHqIds.length && (
        <div className="card" style={{ padding: 18, marginBottom: 14 }}>
          계정에 본부가 지정되어 있지 않아 팀원 목록을 보여드릴 수 없습니다. 시스템 관리자에게 본부 지정을 요청해 주세요.
        </div>
      )}

      <div className="ts-wrap">
        {/* 왼쪽: 우리 팀 계정 */}
        <div className="card ts-col">
          <div className="ts-hd">팀원 ({teamUsers.length}명)</div>
          <div className="ts-list">
            {teamUsers.length === 0 && <div className="ts-empty">보여드릴 계정이 없습니다.</div>}
            {teamUsers.map(u => {
              const n = idsOf(u).length;
              return (
                <button key={u.id}
                  className={"ts-u" + (String(u.id) === String(pickId) ? " on" : "")}
                  onClick={() => selectUser(u)}>
                  <span className="ts-u-nm">{u.name}</span>
                  <span className="ts-u-sub">{roleLabel(u.role)}{window.WV_deptTeam(u) ? " · " + window.WV_deptTeam(u) : ""}</span>
                  <span className={"ts-u-n" + (n ? "" : " zero")}>{n ? n + "곳" : "지정 없음"}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 오른쪽: 사업장 체크 */}
        <div className="card ts-col">
          {!picked ? (
            <div className="ts-empty" style={{ padding: 40 }}>왼쪽에서 팀원을 고르면 사업장을 지정할 수 있습니다.</div>
          ) : (
            <>
              <div className="ts-hd">
                <b>{picked.name}</b>님 담당 사업장
                <span className="ts-cnt">{checked.size}곳 선택</span>
              </div>
              {oneOnly && <div className="ts-note">현장 계정이라 한 곳만 지정할 수 있습니다.</div>}
              <div className="ts-tools">
                <input className="input" placeholder="사업장 이름·담당자 검색"
                  value={q} onChange={(e) => setQ(e.target.value)} />
                <button className="btn btn-ghost btn-sm" onClick={pickByName}>담당자 이름으로 고르기</button>
              </div>
              {msg && <div className="ts-msg">{msg}</div>}
              <div className="ts-list">
                {shownSites.length === 0 && <div className="ts-empty">사업장이 없습니다.</div>}
                {shownSites.map(s => {
                  const id = String(s.id);
                  const on = checked.has(id);
                  return (
                    <label key={id} className={"ts-s" + (on ? " on" : "")}>
                      <input type="checkbox" checked={on} onChange={() => toggle(id)} />
                      <span className="ts-s-nm">{s.사업장명 || s.name}</span>
                      <span className="ts-s-sub">
                        {[hqName(s.hqId), s.담당자 || s.manager].filter(Boolean).join(" · ")}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="ts-foot">
                <button className="btn btn-ghost" disabled={!dirty || saving}
                  onClick={() => setChecked(new Set(idsOf(picked)))}>되돌리기</button>
                <button className="btn btn-primary" disabled={!dirty || saving} onClick={save}>
                  {saving ? "저장 중…" : "저장"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <style>{`
        .ts-wrap { display: grid; grid-template-columns: 300px 1fr; gap: 14px; align-items: start; }
        .ts-col { padding: 0; overflow: hidden; display: flex; flex-direction: column; min-width: 0; }
        .ts-hd { padding: 12px 14px; border-bottom: 1px solid var(--border); font-weight: 700; font-size: 14px;
                 display: flex; align-items: center; gap: 8px; }
        .ts-cnt { margin-left: auto; font-size: 12px; font-weight: 600; color: var(--primary); }
        .ts-note { padding: 8px 14px; font-size: 12.5px; color: var(--fg-3); border-bottom: 1px solid var(--border); }
        .ts-tools { display: flex; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--border); }
        .ts-tools .input { flex: 1; min-width: 0; }
        .ts-msg { padding: 9px 14px; font-size: 12.5px; background: var(--bg-2); border-bottom: 1px solid var(--border); }
        .ts-list { max-height: 520px; overflow: auto; }
        .ts-empty { padding: 22px 14px; text-align: center; color: var(--fg-4); font-size: 13px; }
        .ts-u { width: 100%; text-align: left; background: none; border: 0; border-bottom: 1px solid var(--border);
                padding: 10px 14px; cursor: pointer; display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; }
        .ts-u:hover { background: var(--bg-2); }
        .ts-u.on { background: rgba(59,130,246,.10); }
        .ts-u-nm { font-weight: 700; font-size: 13.5px; }
        .ts-u-sub { grid-column: 1; font-size: 11.5px; color: var(--fg-3); }
        .ts-u-n { grid-row: 1 / span 2; align-self: center; font-size: 12px; font-weight: 700; color: var(--primary); }
        .ts-u-n.zero { color: #dc2626; }
        .ts-s { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; align-items: center;
                padding: 9px 14px; border-bottom: 1px solid var(--border); cursor: pointer; }
        .ts-s:hover { background: var(--bg-2); }
        .ts-s.on { background: rgba(34,197,94,.10); }
        .ts-s input { grid-row: 1 / span 2; width: 16px; height: 16px; }
        .ts-s-nm { font-weight: 600; font-size: 13.5px; }
        .ts-s-sub { grid-column: 2; font-size: 11.5px; color: var(--fg-3); }
        .ts-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 14px; border-top: 1px solid var(--border); }
        @media (max-width: 860px) { .ts-wrap { grid-template-columns: 1fr; } .ts-list { max-height: 320px; } }
      `}</style>
    </div>
  );
};

Object.assign(window, { TeamSitesView });
