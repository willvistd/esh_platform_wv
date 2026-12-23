// 이행현황판: 로그인한 사람에 따라 본부별 · 팀별 · 팀원별 · 내 사업장으로 다르게 보인다(묶는 단위는 서버 /api/compliance-board 가 정함)
const CB_GO = (key) => key === "risk-regular" ? { name: "risk-assessment" } : key.startsWith("edu-") ? { name: "education-log" } : { name: "drill-report" };
const CB_ST = {
  "submitted": { label: "완료", color: "var(--success)" },
  "in-progress": { label: "진행 중", color: "color-mix(in oklab, var(--warning) 65%, var(--fg))" },
  "missing": { label: "미제출", color: "var(--danger)" },
  "na": { label: "해당 없음", color: "var(--fg-3)" },
};
const cbRate = (g) => (g.total > 0 ? Math.round((g.done / g.total) * 100) : null);

const CbBar = ({ g }) => {
  const r = cbRate(g);
  return (
    <div className="cb-prog">
      <div className="cb-bar"><i style={{ width: (r || 0) + "%", background: r >= 80 ? "var(--success)" : r >= 50 ? "var(--primary)" : "var(--warning)" }} /></div>
      <b>{r == null ? "대상 없음" : r + "%"}</b>
    </div>
  );
};

// 본부·팀 카드: 항목마다 '완료한 사업장 수 / 대상 사업장 수'
const CbGroupCard = ({ g, items }) => (
  <div className="cb-card">
    <div className="cb-hd"><span className="cb-nm">{g.name}</span><span className="cb-sub">{g.solo ? "회사 전체" : `사업장 ${g.siteCount}곳`}</span></div>
    <CbBar g={g} />
    <ul className="cb-items">
      {items.map(it => { const v = g.items[it.key]; return (
        <li key={it.key}><span>{it.label}</span><span className={v.total && v.done < v.total ? "cb-lack" : ""}>{v.total ? `${v.done} / ${v.total}` : "해당 없음"}</span></li>
      ); })}
    </ul>
  </div>
);

const CbSiteCard = ({ s, items, onNav, back }) => (
  <div className="cb-card">
    <div className="cb-hd"><span className="cb-nm">{s.name}</span></div>
    <CbBar g={s} />
    <ul className="cb-items">
      {items.map(it => { const st = CB_ST[s.status[it.key]] || CB_ST.missing; return (
        <li key={it.key}><button type="button" onClick={() => onNav({ ...CB_GO(it.key), ...back })}>
          <span>{it.label}</span><span style={{ color: st.color, fontWeight: 600 }}>{st.label}</span>
        </button></li>
      ); })}
    </ul>
  </div>
);

const CB_TITLE = { hq: "본부별 이행현황", team: "팀별 이행현황", person: "우리 팀 이행현황", site: "내 사업장 이행현황" };

const ComplianceBoard = ({ onNav, currentUser, period, from }) => {
  const now = new Date();
  const year = period ? period.year : now.getFullYear(), q = period ? period.q : Math.ceil((now.getMonth() + 1) / 3);
  const [d, setD] = React.useState(null);
  const [err, setErr] = React.useState(false);
  const [n, setN] = React.useState(0);
  const [open, setOpen] = React.useState({});
  const uid = currentUser && currentUser.id;
  React.useEffect(() => {
    let off = false;
    setErr(false); setD(null);
    fetch(`/api/compliance-board?year=${year}&q=${q}${from === "submissions" ? "" : "&home=1"}`).then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(x => { if (!off) setD(x); }).catch(() => { if (!off) setErr(true); });
    return () => { off = true; };
  }, [year, q, n, uid, from]);

  const back = from === "submissions" ? { back: { name: "submissions" }, backLabel: "이행사항 제출현황" } : { back: { name: "dashboard" }, backLabel: "홈" };
  const menus = (window.WV_menusFor && currentUser && window.WV_menusFor(currentUser, currentUser.role)) || [];
  const action = from !== "submissions" && menus.includes("submissions") && (
    <button className="btn btn-ghost btn-sm" onClick={() => onNav({ name: "submissions" })}>이행사항 제출현황 보기 <Icon name="arrow" size={12} /></button>
  );
  if (err) return (
    <section className="cb"><CbStyle />
      <SectionHd title="이행현황" />
      <div className="cb-card">이행현황을 불러오지 못했습니다. <button className="btn btn-secondary btn-sm" onClick={() => setN(x => x + 1)}>다시 불러오기</button></div>
    </section>
  );
  if (!d) return <section className="cb"><CbStyle /><SectionHd title="이행현황" /><div className="cb-card" role="status">불러오는 중입니다.</div></section>;

  const r = cbRate(d.total);
  const sub = `${d.year}년 ${d.q}분기, 사업장 ${d.total.siteCount}곳` + (r == null ? "" : `, 전체 이행률 ${r}% (${d.total.total}건 중 ${d.total.done}건 완료)`);
  const empty = !d.total.siteCount;
  return (
    <section className="cb">
      <CbStyle />
      <SectionHd title={d.mode === "person" && d.teamName ? `${d.teamName} 담당 사업장 이행현황` : CB_TITLE[d.mode]} sub={sub} action={action} />
      {empty && <div className="cb-card">{d.mode === "site" ? "아직 담당 사업장이 지정되지 않았습니다. 관리자에게 담당 사업장 지정을 요청해 주세요." : "표시할 사업장이 없습니다. 소속 본부가 맞게 지정되어 있는지 관리자에게 확인해 주세요."}</div>}
      {(d.mode === "hq" || d.mode === "team") && <div className="cb-grid">{d.groups.map(g => <CbGroupCard key={g.key} g={g} items={d.items} />)}</div>}
      {d.mode === "team" && d.groups.some(g => g.unknown) && <p className="cb-note">팀 확인 안 됨: 사업장에 담당자가 없거나, 담당자의 계정에 팀이 적혀 있지 않은 곳입니다.</p>}
      {d.mode === "site" && <div className="cb-grid">{d.sites.map(s => <CbSiteCard key={s.id} s={s} items={d.items} onNav={onNav} back={back} />)}</div>}
      {d.mode === "person" && d.groups.map(g => (
        <div key={g.key} className="cb-person">
          <button type="button" className="cb-person-hd" aria-expanded={!!open[g.key]} onClick={() => setOpen(o => ({ ...o, [g.key]: !o[g.key] }))}>
            <span className="cb-arrow" style={{ transform: open[g.key] ? "rotate(90deg)" : "none" }}><Icon name="chevron-right" size={14} /></span>
            <span className="cb-nm">{g.name}</span>
            <span className="cb-sub">사업장 {g.siteCount}곳</span>
            <CbBar g={g} />
          </button>
          {open[g.key] && <div className="cb-grid" style={{ padding: "4px 14px 14px" }}>{g.sites.map(s => <CbSiteCard key={s.id} s={s} items={d.items} onNav={onNav} back={back} />)}</div>}
        </div>
      ))}
    </section>
  );
};

const CbStyle = () => (
  <style>{`
    .cb { margin-bottom: 24px; }
    .cb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr)); gap: 12px; }
    .cb-card { background: var(--bg-elev); border: 1px solid var(--line); border-radius: var(--r-md); padding: 14px 16px; font-size: 13.5px; min-width: 0; }
    .cb-hd { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; }
    .cb-nm { font-weight: 700; font-size: 15px; flex: 1; min-width: 0; overflow-wrap: anywhere; text-align: left; }
    .cb-sub { font-size: 13px; color: var(--fg-3); white-space: nowrap; }
    .cb-prog { display: flex; align-items: center; gap: 10px; }
    .cb-prog b { font-size: 14px; min-width: 42px; text-align: right; white-space: nowrap; }
    .cb-bar { flex: 1; height: 8px; background: var(--bg-sunk); border-radius: 4px; overflow: hidden; }
    .cb-bar i { display: block; height: 100%; border-radius: 4px; }
    .cb-items { list-style: none; margin: 10px 0 0; padding: 0; }
    .cb-items li { border-top: 1px solid var(--line); }
    .cb-items li:not(:has(button)), .cb-items button { display: flex; justify-content: space-between; gap: 10px; padding: 7px 0; font-size: 13.5px; }
    .cb-items button { width: 100%; min-height: 36px; align-items: center; background: none; border: 0; color: inherit; font-family: inherit; cursor: pointer; text-align: left; }
    .cb-items button:hover span:first-child { text-decoration: underline; }
    .cb button:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: 6px; }
    .cb-lack { color: var(--danger); font-weight: 600; }
    .cb-person { background: var(--bg-elev); border: 1px solid var(--line); border-radius: var(--r-md); margin-bottom: 8px; }
    .cb-person-hd { width: 100%; display: grid; grid-template-columns: 16px minmax(0, 1fr) auto minmax(120px, 260px); align-items: center; gap: 10px; padding: 13px 14px; background: none; border: 0; color: inherit; font-family: inherit; cursor: pointer; }
    .cb-arrow { display: inline-flex; color: var(--fg-3); transition: transform .15s; }
    .cb-note { font-size: 13px; color: var(--fg-3); margin: 8px 0 0; }
    @media (max-width: 620px) { .cb-person-hd { grid-template-columns: 16px minmax(0, 1fr) auto; } .cb-person-hd .cb-prog { grid-column: 2 / -1; } }
  `}</style>
);
Object.assign(window, { ComplianceBoard });
