// 이행현황판(이행사항 제출현황 화면): 로그인한 사람에 따라 본부별 · 팀별 · 팀원별로 다르게 보인다(묶는 단위는 서버 /api/compliance-board 가 정함)
// 항목은 '1 / 7' 같은 숫자로 적지 않는다: 교육받은 사람 수로 오해함(소유자 요청). 아래 표와 같은 동그라미로만 보여준다
const CB_GO = (key) => key === "risk-regular" ? { name: "risk-assessment" } : key.startsWith("edu-") ? { name: "education-log" } : { name: "drill-report" };
const CB_ST = {
  "submitted": { label: "완료", color: "var(--success)" },
  "in-progress": { label: "진행 중", color: "color-mix(in oklab, var(--warning) 65%, var(--fg))" },
  "missing": { label: "미제출", color: "var(--danger)" },
  "no-target": { label: "대상 미입력", color: "var(--danger)" },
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

// 완료 = 초록, 진행 중 = 주황, 미제출 = 빨간 테두리 (사업장별 표와 같은 모양)
const CbDot = ({ st, edu }) => {
  const v = CB_ST[st] || CB_ST.missing;
  return <span className="cb-st" style={{ color: v.color }}>{st !== "na" && st !== "no-target" && <i className={"cb-dot " + st + (edu ? " edu" : "")} />}{edu && st === "in-progress" ? "일부만 함" : v.label}</span>;
};
// 본부·팀 묶음의 항목 상태: 모든 사업장이 끝냈으면 완료, 한 곳이라도 시작했으면 진행 중
const cbGroupSt = (v) => (!v.total ? "na" : v.done === v.total ? "submitted" : v.done || v.doing ? "in-progress" : "missing");
const CbGroupCard = ({ g, items }) => (
  <div className="cb-card">
    <div className="cb-hd"><span className="cb-nm">{g.name}</span><span className="cb-sub">{g.solo ? "회사 전체" : `사업장 ${g.siteCount}곳`}</span></div>
    <CbBar g={g} />
    <ul className="cb-items">
      {items.map(it => <li key={it.key}><span>{it.label}</span><CbDot st={cbGroupSt(g.items[it.key])} /></li>)}
    </ul>
  </div>
);

const CbSiteCard = ({ s, items, onNav, back }) => (
  <div className="cb-card">
    <div className="cb-hd"><span className="cb-nm">{s.name}</span></div>
    <CbBar g={s} />
    <ul className="cb-items">
      {items.map(it => (
        <li key={it.key}><button type="button" onClick={() => onNav({ ...CB_GO(it.key), ...back })}>
          <span>{it.label}</span><CbDot st={s.status[it.key]} edu={it.key.startsWith("edu-")} />
        </button></li>
      ))}
    </ul>
  </div>
);

const CB_TITLE = { hq: "본부별 이행현황", team: "팀별 이행현황", person: "우리 팀 이행현황", site: "내 사업장 이행현황" };

const ComplianceBoard = ({ onNav, currentUser, period, rev, noTable }) => {
  const { year, q } = period;
  const [d, setD] = React.useState(null);
  const [err, setErr] = React.useState(false);
  const [n, setN] = React.useState(0);
  const [open, setOpen] = React.useState({});
  const uid = currentUser && currentUser.id;
  React.useEffect(() => {
    let off = false;
    setErr(false); setD(null);
    fetch(`/api/compliance-board?year=${year}&q=${q}`).then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(x => { if (!off) setD(x); }).catch(() => { if (!off) setErr(true); });
    return () => { off = true; };
  }, [year, q, n, uid, rev]);

  const back = { back: { name: "submissions" }, backLabel: "이행사항 제출현황" };
  if (err) return (
    <section className="cb"><CbStyle />
      <SectionHd title="이행현황" />
      <div className="cb-card">이행현황을 불러오지 못했습니다. <button className="btn btn-secondary btn-sm" onClick={() => setN(x => x + 1)}>다시 불러오기</button></div>
    </section>
  );
  if (!d) return <section className="cb"><CbStyle /><SectionHd title="이행현황" /><div className="cb-card" role="status">불러오는 중입니다.</div></section>;

  const r = cbRate(d.total);
  const sub = `${d.year}년 ${d.q}분기` + (r == null ? "" : `, 전체 이행률 ${r}%`) + (d.mode === "hq" || d.mode === "team" ? ". 모든 사업장이 끝내면 완료, 한 곳이라도 시작했으면 진행 중입니다." : "");
  const empty = !d.total.siteCount;
  if (d.mode === "site" && !empty && !noTable) return null;   // 자기 사업장은 위의 표에 그대로 나온다
  return (
    <section className="cb">
      <CbStyle />
      <SectionHd title={d.mode === "person" && d.teamName ? `${d.teamName} 담당 사업장 이행현황` : CB_TITLE[d.mode]} sub={sub} />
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
    .cb-st { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; white-space: nowrap; }
    .cb-dot { width: 10px; height: 10px; border-radius: 50%; box-sizing: border-box; background: var(--warning); }
    .cb-dot.in-progress.edu { border: 2px solid var(--warning); background: linear-gradient(90deg, var(--warning) 50%, transparent 50%); }
    .cb-dot.submitted { background: var(--success); }
    .cb-dot.missing { background: transparent; border: 2px solid var(--danger); }
    .cb-person { background: var(--bg-elev); border: 1px solid var(--line); border-radius: var(--r-md); margin-bottom: 8px; }
    .cb-person-hd { width: 100%; display: grid; grid-template-columns: 16px minmax(0, 1fr) auto minmax(120px, 260px); align-items: center; gap: 10px; padding: 13px 14px; background: none; border: 0; color: inherit; font-family: inherit; cursor: pointer; }
    .cb-arrow { display: inline-flex; color: var(--fg-3); transition: transform .15s; }
    .cb-note { font-size: 13px; color: var(--fg-3); margin: 8px 0 0; }
    @media (max-width: 620px) { .cb-person-hd { grid-template-columns: 16px minmax(0, 1fr) auto; } .cb-person-hd .cb-prog { grid-column: 2 / -1; } }
  `}</style>
);
Object.assign(window, { ComplianceBoard });
