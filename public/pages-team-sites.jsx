// 윌앤비전 - 우리 팀 담당 사업장 지정 (팀장용)
//   팀장이 '우리 팀 사람'의 담당 사업장만 체크해서 저장하는 화면. 누가 나오는지는 서버(GET /api/team-members)가 정한다.
//   현장대리인 계정은 나오지 않는다(소유자 지시). 관리자급은 팀을 골라서 본다.
//   역할·비밀번호·계정 삭제는 여기서 할 수 없음(서버도 담당 사업장만 받음).

const TeamSitesView = ({ onNav, currentUser }) => {
  const [users, setUsers] = React.useState([]);
  const [info, setInfo] = React.useState({ teams: [], pick: false, noTeam: false });
  const [teamKey, setTeamKey] = React.useState("");     // 관리자급이 고른 팀
  const [nameQ, setNameQ] = React.useState("");         // 이름으로 찾기
  const [loadErr, setLoadErr] = React.useState(false);
  const [reload, setReload] = React.useState(0);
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
    setLoading(true); setLoadErr(false);
    Promise.all([
      fetch("/api/team-members").then(r => { if (!r.ok) throw new Error(); return r.json(); }),
      window.WV_API.getSites(),
      window.WV_API.getHQs ? window.WV_API.getHQs().catch(() => []) : Promise.resolve([]),
    ]).then(([u, s, h]) => {
      if (off) return;
      setUsers(u.users || []);
      setInfo({ teams: u.teams || [], pick: !!u.pick, noTeam: !!u.noTeam });
      setTeamKey(k => k || u.myTeam || "");
      setSites(Array.isArray(s) ? s : (s?.sites || []));
      setHqs(Array.isArray(h) ? h : (h?.hqs || []));
      setLoading(false);
    }).catch(() => { if (!off) { setLoadErr(true); setLoading(false); } });
    return () => { off = true; };
  }, [reload]);

  // 내 본부(겸임 포함)
  const myHqIds = React.useMemo(() => {
    const ids = [String(currentUser?.hqId || ""), ...String(currentUser?.extraHqIds || "").split(",").map(s => s.trim())];
    return ids.filter(s => /^\d+$/.test(s));
  }, [currentUser]);

  const hqName = (id) => (hqs.find(h => String(h.id) === String(id))?.name) || "";

  // 왼쪽 목록: 팀장은 서버가 준 우리 팀 그대로, 관리자급은 고른 팀(또는 이름으로 찾은 사람)
  const teamUsers = React.useMemo(() => {
    const k = nameQ.replace(/\s/g, "");
    if (!info.pick) return users;
    return k ? users.filter(u => String(u.name || "").replace(/\s/g, "").includes(k)) : users.filter(u => u.teamKey === teamKey);
  }, [users, info, teamKey, nameQ]);
  const picked = teamUsers.find(u => String(u.id) === String(pickId)) || null;
  const pickHq = String(picked?.hqId || "");

  // 고를 수 있는 사업장 — 우리 본부 사업장(관리자급은 전부)
  const pickableSites = React.useMemo(() => {
    const base = sites.slice();   // 고를 수 있는 사업장은 서버(GET /api/sites)가 이미 걸러서 보낸다
    const far = (s) => isAdminLv && pickHq && String(s.hqId || "") !== pickHq ? 1 : 0;   // 고른 사람의 본부 사업장이 위
    return base.sort((a, b) => far(a) - far(b) || String(a.사업장명 || a.name || "").localeCompare(String(b.사업장명 || b.name || ""), "ko"));
  }, [sites, isAdminLv, pickHq]);

  const shownSites = React.useMemo(() => {
    const k = q.trim();
    if (!k) return pickableSites;
    return pickableSites.filter(s =>
      String(s.사업장명 || s.name || "").includes(k) ||
      String(s.담당자 || s.manager || "").includes(k) ||
      String(s.주소 || s.address || "").includes(k));
  }, [pickableSites, q]);

  const idsOf = (u) => String(u?.siteIds || "").split(",").map(s => s.trim()).filter(Boolean);

  // 저장하지 않은 선택이 있으면 다른 사람이나 팀으로 넘어가기 전에 물어본다
  const okToLeave = () => !dirty || window.confirm(`${picked.name}님의 담당 사업장을 저장하지 않았습니다. 저장하지 않고 넘어갈까요?`);
  const selectUser = (u) => {
    if (String(u.id) === String(pickId) || !okToLeave()) return;
    setPickId(u.id);
    setChecked(new Set(idsOf(u)));
    setMsg("");
    setQ("");
  };

  const toggle = (sid) => {
    const id = String(sid);
    setChecked(prev => {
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
    setChecked(new Set(hit));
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

  if (loading) return <div className="content"><div className="card" style={{ padding: 28, textAlign: "center" }}>불러오는 중…</div></div>;

  if (loadErr) return (
    <div className="content"><div className="card" style={{ padding: 28, textAlign: "center" }}>
      <p style={{ margin: "0 0 12px" }}>팀원이나 사업장을 불러오지 못했습니다.</p>
      <button className="btn btn-secondary btn-sm" onClick={() => setReload(n => n + 1)}>다시 불러오기</button>
    </div></div>
  );
  const teamName = (info.teams.find(t => t.key === teamKey) || {}).name || "";
  const hqGroups = [...new Set(info.teams.map(t => t.hq))].sort((a, b) => a.localeCompare(b, "ko"));

  return (
    <div className="content">
      <div className="content-head">
        <div>
          <h1 className="content-title">우리 팀 담당 사업장 지정</h1>
          <p className="content-sub">
            우리 팀 사람에게 담당 사업장을 지정합니다. 역할이나 비밀번호는 바뀌지 않습니다.
            현장대리인 계정은 여기에 나오지 않습니다.
          </p>
        </div>
      </div>

      {!isAdminLv && !myHqIds.length && (
        <div className="card" style={{ padding: 18, marginBottom: 14 }}>
          계정에 본부가 지정되어 있지 않아 팀원 목록을 보여드릴 수 없습니다. 시스템 관리자에게 본부 지정을 요청해 주세요.
        </div>
      )}

      {info.noTeam && myHqIds.length > 0 && (
        <div className="card" style={{ padding: 18, marginBottom: 14 }}>
          계정에 팀 이름이 없어 본인만 보입니다. 시스템 관리자에게 '팀' 칸을 채워 달라고 요청해 주세요.
        </div>
      )}

      <div className="ts-wrap">
        {/* 왼쪽: 우리 팀 계정 */}
        <div className="card ts-col">
          <div className="ts-hd">{nameQ.trim() ? "찾은 사람" : teamName || "팀원"}{(!info.pick || teamKey || nameQ.trim()) && ` (${teamUsers.length}명)`}</div>
          {info.pick && (
            <div className="ts-pick">
              <select className="field-input" aria-label="팀 고르기" value={teamKey} onChange={e => { if (!okToLeave()) return; setTeamKey(e.target.value); setNameQ(""); setPickId(null); }}>
                <option value="">팀을 골라 주세요</option>
                {hqGroups.map(h => (
                  <optgroup key={h} label={h}>
                    {info.teams.filter(t => t.hq === h).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true })).map(t => (
                      <option key={t.key} value={t.key}>{t.name} ({users.filter(u => u.teamKey === t.key).length}명)</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <input className="field-input" placeholder="이름으로 찾기" value={nameQ} onChange={e => { if (!okToLeave()) return; setNameQ(e.target.value); setPickId(null); }} />
            </div>
          )}
          <div className="ts-list">
            {teamUsers.length === 0 && <div className="ts-empty">{nameQ.trim() ? "그 이름의 팀원이 없습니다." : info.pick && !teamKey ? "위에서 팀을 고르면 팀원이 나옵니다." : "보여드릴 계정이 없습니다."}</div>}
            {teamUsers.map(u => {
              const n = idsOf(u).length;
              return (
                <button key={u.id}
                  className={"ts-u" + (String(u.id) === String(pickId) ? " on" : "")}
                  onClick={() => selectUser(u)}>
                  <span className="ts-u-nm">{u.name}</span>
                  <span className="ts-u-sub">{roleLabel(u.role)}{nameQ.trim() ? " · " + ((info.teams.find(t => t.key === u.teamKey) || {}).name || "") : u.position ? " · " + u.position : ""}</span>
                  <span className={"ts-u-n" + (n ? "" : u.role === "manager" ? " lead" : " zero")}>{n ? n + "곳" : "지정 없음"}</span>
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
                <span>{picked.name}님 담당 사업장</span>
                <span className="ts-cnt">{checked.size}곳 선택</span>
              </div>
              <div className="ts-tools">
                <input className="field-input" placeholder="사업장 이름·담당자 검색"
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
        .ts-hd { padding: 12px 14px; border-bottom: 1px solid var(--line); font-weight: 700; font-size: 14px;
                 display: flex; align-items: center; gap: 8px; }
        .ts-cnt { margin-left: auto; font-size: 13px; font-weight: 600; color: var(--primary); }
        .ts-pick { display: grid; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--line); }
        .ts-pick .field-input { width: 100%; min-width: 0; }
        .ts-tools { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--line); }
        .ts-tools .field-input { flex: 1; min-width: 0; }
        .ts-msg { padding: 9px 14px; font-size: 13px; background: var(--bg-sunk); border-bottom: 1px solid var(--line); }
        .ts-list { max-height: 520px; overflow: auto; }
        .ts-empty { padding: 22px 14px; text-align: center; color: var(--fg-3); font-size: 13px; }
        .ts-u { width: 100%; text-align: left; background: none; border: 0; border-bottom: 1px solid var(--line);
                padding: 10px 14px; cursor: pointer; display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; }
        .ts-u:hover { background: var(--bg-sunk); }
        .ts-u.on { background: rgba(59,130,246,.10); }
        .ts-u-nm { grid-column: 1; font-weight: 700; font-size: 13.5px; }
        .ts-u-sub { grid-column: 1; font-size: 13px; color: var(--fg-3); }
        .ts-u-n { grid-column: 2; grid-row: 1 / span 2; align-self: center; font-size: 13px; font-weight: 700; color: var(--primary); }
        .ts-u-n.zero { color: var(--danger); }
        .ts-u-n.lead { color: var(--fg-3); font-weight: 500; }
        .ts-s { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; align-items: center;
                padding: 9px 14px; border-bottom: 1px solid var(--line); cursor: pointer; }
        .ts-s:hover { background: var(--bg-sunk); }
        .ts-s.on { background: rgba(34,197,94,.10); }
        .ts-s input { grid-row: 1 / span 2; width: 16px; height: 16px; }
        .ts-s-nm { font-weight: 600; font-size: 13.5px; }
        .ts-s-sub { grid-column: 2; font-size: 13px; color: var(--fg-3); }
        .ts-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 14px; border-top: 1px solid var(--line); }
        @media (max-width: 860px) { .ts-wrap { grid-template-columns: 1fr; } .ts-list { max-height: 320px; }
          .ts-tools { flex-wrap: wrap; } .ts-tools .field-input { flex-basis: 100%; } }
      `}</style>
    </div>
  );
};

Object.assign(window, { TeamSitesView });
