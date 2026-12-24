// pages-msds.jsx — MSDS 문서 자동생성 (v4 — 인라인 편집)

// ── 상수 ──────────────────────────────────────────────────
// MSDS 관리대장 부서(팀) — 팀별로 대장 구분 보관. 필요시 항목 추가.
const MSDS_DEPTS = ['미화팀', '시설팀'];
const GHS_LIST = [
  { id: 1, label: '폭발성' },
  { id: 2, label: '인화성' },
  { id: 3, label: '급성독성' },
  { id: 4, label: '발암성' },
  { id: 5, label: '수생환경' },
  { id: 6, label: '산화성' },
  { id: 7, label: '고압가스' },
  { id: 8, label: '부식성' },
  { id: 9, label: '경고' },
];
const PPE_LIST = [
  { id: 301, label: '보안경' },
  { id: 302, label: '방독마스크' },
  { id: 303, label: '방진마스크' },
  { id: 304, label: '보안면' },
  { id: 305, label: '안전모' },
  { id: 308, label: '안전장갑' },
  { id: 309, label: '안전복' },
  { id: 307, label: '안전화' },
];
// 용기 사이즈 — 소량용기 / 116×78mm 2종만 사용
// perPage: A4 한 장에 들어가는 최대 개수 / cols: 그리드 열 수
// tiny = 폼텍 8칸(LS-3107) 99.1×67.7mm / s = 폼텍 6칸(PS-2016) 99.1×93.1mm
const MSDS_CAP = {
  tiny: { w: 99.1, h: 67.7, label: '소량용기 (폼텍 8칸)',  sub: '99.1×67.7mm · LS-3107', tiny: true,  perPage: 8, cols: 2 },
  s:    { w: 99.1, h: 93.1, label: '5ℓ ~ 50ℓ (폼텍 6칸)', sub: '99.1×93.1mm · PS-2016', tiny: false, perPage: 6, cols: 2 },
};
const MM2PX = 3.7795;
const A4H   = 880;
const EMRG  = [
  { k: 'eye',    lb: '눈' },
  { k: 'skin',   lb: '피부' },
  { k: 'inhale', lb: '흡입' },
  { k: 'ingest', lb: '섭취' },
  { k: 'other',  lb: '기타' },
  { k: 'fire',   lb: '폭발·화재' },
  { k: 'spill',  lb: '누출 사고' },
];

// ── 모듈 레벨 컴포넌트 ──────────────────────────────────

const MsdsGhsItem = ({ item, selected, onToggle }) => (
  <div className={`msds-img-item${selected ? ' sel' : ''}`} onClick={() => onToggle(item.id)}>
    <GhsPic id={item.id} size={46} />
    <div className="msds-img-label">{item.label}</div>
  </div>
);

const MsdsPpeItem = ({ item, selected, onToggle }) => (
  <div className={`msds-img-item${selected ? ' sel' : ''}`} onClick={() => onToggle(item.id)}>
    <PpePic id={item.id} size={42} />
    <div className="msds-img-label">{item.label}</div>
  </div>
);

// ── 인라인 편집 컴포넌트 ─────────────────────────────────
const MsdsInlineEdit = ({ value, onChange, placeholder, rows, isSelect, bold, center, inline, bullets }) => {
  const [editing, setEditing] = React.useState(false);
  const [draft,   setDraft]   = React.useState('');

  const start   = () => { setDraft(value || ''); setEditing(true); };
  const confirm = () => { onChange(draft); setEditing(false); };
  const cancel  = () => setEditing(false);

  const display = value
    ? value.split('\n').filter(l => !bullets || l.trim()).map((l, i, a) =>
        <React.Fragment key={i}>
          {bullets ? '· ' + l.replace(/^[·•\-\s]+/, '') : l}
          {i < a.length - 1 && <br />}
        </React.Fragment>)
    : <span className="msds-ph" style={{ color: '#bbb', fontWeight: 400 }}>{placeholder || ''}</span>;

  if (editing) {
    if (isSelect) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{ width: 150 }}>
            <KSelect value={draft} onChange={setDraft}
              style={{ padding: '4px 28px 4px 8px', border: '1.5px solid var(--primary)', borderRadius: 5, fontSize: 'inherit', fontWeight: 'inherit' }}
              options={[{ value: "", label: "없음 (미표기)" }, "위험", "경고"]} />
          </div>
          <button className="msds-edit-ok" onClick={confirm}>확인</button>
          <button className="msds-edit-cancel" onClick={cancel}>취소</button>
        </div>
      );
    }
    return (
      <div>
        <textarea className="msds-edit-area" autoFocus rows={rows || 3}
          value={draft} onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Escape') cancel(); if (e.key === 'Enter' && e.ctrlKey) confirm(); }}
          style={{ width: '100%', fontSize: 'inherit', fontFamily: 'inherit', lineHeight: 1.7, fontWeight: 400 }} />
        <div className="msds-edit-actions">
          <button className="msds-edit-ok" onClick={confirm}>확인</button>
          <button className="msds-edit-cancel" onClick={cancel}>취소</button>
          <span style={{ fontSize: 10, color: 'var(--fg-3)' }}>Ctrl+Enter</span>
        </div>
      </div>
    );
  }

  return (
    <div className="msds-inline-wrap" style={{
      textAlign: center ? 'center' : undefined,
      fontWeight: bold ? 'inherit' : undefined,
      // inline: "신호어: 위험"처럼 라벨 텍스트와 같은 줄에 표시
      display: inline ? 'inline-block' : undefined,
      verticalAlign: inline ? 'baseline' : undefined,
      cursor: 'pointer',
    }}
      // 텍스트 어디를 클릭해도 편집 진입 — 수정 버튼이 화면 밖에 있어도 항상 편집 가능
      onClick={start}
      title="클릭하여 수정">
      {display}
      <button className="msds-edit-btn" onClick={e => { e.stopPropagation(); start(); }}>✏️ 수정</button>
    </div>
  );
};

// ── 메인 컴포넌트 ────────────────────────────────────────
// ── MSDS 성분 규제 판정 패널 (작업환경측정·특수검진) ──
const MsdsJudgePanel = ({ components, setComponents, judgeRes, judging, runJudge, product }) => {
  const setRow = (i, k, v) => setComponents(cs => cs.map((c, j) => j === i ? { ...c, [k]: v } : c));
  const addRow = () => setComponents(cs => [...cs, { name: '', cas: '', content: '' }]);
  const delRow = (i) => setComponents(cs => cs.filter((_, j) => j !== i));

  const RES = (typeof SJ_RESULT_STYLE !== 'undefined') ? SJ_RESULT_STYLE : {
    TARGET: { label: '측정 대상', bg: '#fdeeee', fg: '#b42318', bd: '#f3c0bd' },
    BELOW_THRESHOLD: { label: '기준 미달', bg: '#fff7e6', fg: '#b25e09', bd: '#f5d199' },
    NOT_LISTED: { label: '대상 아님', bg: '#eef2f7', fg: '#475467', bd: '#d5dce6' },
    UNDETERMINED: { label: '판정 불가', bg: '#f2eefe', fg: '#6941c6', bd: '#d9ccf7' },
  };
  const badge = (r) => { const s = RES[r] || RES.NOT_LISTED; return (
    <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 10px', borderRadius: 6, background: s.bg, color: s.fg, border: `1px solid ${s.bd}`, whiteSpace: 'nowrap' }}>{s.label}</span>); };

  const exportLedgerXlsx = () => {
    if (!judgeRes) return;
    const compName = c => { const ko = (c.name_ko || '').trim(); const sub = ((c.name_en || c.name) || '').trim(); return ko ? (sub && sub !== ko ? `${ko} (${sub})` : ko) : c.name; };
    const rows = judgeRes.components.map((c, i) => ({
      '연번': i + 1,
      '제품명': judgeRes.product_name || (product && product.name) || '',
      '성분명': compName(c),
      'CAS No.': c.cas || c.cas_raw || '',
      '함유량': c.content_raw,
      '취급부서': '',
      '취급장소': '',
      '월 취급량': '',
      '작업환경측정 대상': (RES[c.wem.result] || {}).label || c.wem.result,
      '특수건강진단 대상': c.she.result === 'TARGET' ? '대상' : '',
      '특별관리물질': c.flags.includes('특별관리물질') ? '○' : '',
      '허가대상': c.flags.includes('허가대상물질') ? '○' : '',
      '판정근거': c.wem.reason,
      '판정일': judgeRes.judged_at,
      '데이터 기준일': judgeRes.data_baseline,
    }));
    const base = `화학물질판정대장_${((product && product.name) || 'MSDS').replace(/[^\w가-힣]+/g, '')}`;
    window.WV_xlsx(rows, '판정 대장', base);
  };

  const inp = { padding: '6px 8px', border: '1px solid #d5dce6', borderRadius: 6, fontSize: 13, width: '100%', boxSizing: 'border-box' };
  const th = { textAlign: 'left', fontSize: 12, color: '#667085', fontWeight: 700, padding: '7px 9px', borderBottom: '2px solid #e5e9ef', whiteSpace: 'nowrap' };
  const td = { padding: '7px 9px', borderBottom: '1px solid #eef1f5', fontSize: 13, verticalAlign: 'top' };

  const productName = (judgeRes && judgeRes.product_name) || (product && product.name) || '';
  const manufacturer = (product && product.manufacturer) || '';

  return (
    <div className="hz-analysis" style={{ padding: '4px 2px', maxWidth: 860 }}>
      <div className="hz-print">
      {/* 물질명(제품명) 헤더 — 관리요령·경고표지와 동일하게 상단에 표기 */}
      <div style={{ borderBottom: '2px solid #e5e9ef', paddingBottom: 10, marginBottom: 12 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#98a2b3', letterSpacing: 0.4 }}>물질명 / 제품명</div>
        <div style={{ fontSize: 18, fontWeight: 800, color: '#101828', marginTop: 2 }}>
          {productName || <span style={{ fontSize: 14, fontWeight: 600, color: '#c0c6d0' }}>제품명 미입력. 좌측에서 제품명을 입력하세요</span>}
        </div>
        {manufacturer && <div style={{ fontSize: 12, color: '#667085', marginTop: 2 }}>제조사·공급자: {manufacturer}</div>}
      </div>
      <p style={{ color: '#667085', fontSize: 13, margin: '4px 0 12px' }}>
        MSDS에서 추출한 구성성분을 법정 유해인자 목록(작업환경측정·특수건강진단·관리대상)과 대조한 결과입니다.
        성분·함유량을 직접 수정한 뒤 다시 판정할 수 있습니다.
      </p>
      {/* ── 판정 결과 (자동 판정) — 상단 배치 ── */}
      {judgeRes ? (<>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0 12px' }}>
          {[['측정 대상', judgeRes.summary.wem_target_count, '#b42318', '#fdeeee'],
            ['특수검진', judgeRes.summary.she_target_count, '#087443', '#eafaf0'],
            ['기준 미달', judgeRes.summary.wem_below_count, '#b25e09', '#fff7e6'],
            ['판정 불가', judgeRes.summary.undetermined_count, '#6941c6', '#f2eefe'],
            ['대상 아님', judgeRes.summary.not_listed_count, '#475467', '#eef2f7']].map(([l, n, fg, bg], k) => (
            <div key={k} style={{ background: bg, color: fg, borderRadius: 8, padding: '8px 14px', minWidth: 80, textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{n}</div><div style={{ fontSize: 11, fontWeight: 600 }}>{l}</div>
            </div>
          ))}
        </div>
        {(judgeRes.summary.special_substance || judgeRes.summary.permit_substance) && (
          <div style={{ padding: '8px 12px', background: '#fef3f2', border: '1px solid #f3c0bd', borderRadius: 8, color: '#b42318', fontSize: 13, marginBottom: 12 }}>
            ⚠ {judgeRes.summary.special_substance && '특별관리물질 포함'} {judgeRes.summary.permit_substance && '· 허가대상물질 포함'}. 별도 관리·기록 의무가 있습니다.
          </div>
        )}
        <div style={{ overflowX: 'auto', border: '1px solid #e5e9ef', borderRadius: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
            <thead><tr><th style={th}>성분명</th><th style={th}>CAS</th><th style={th}>함유량</th><th style={th}>작업환경측정</th><th style={th}>특수검진</th><th style={th}>구분</th></tr></thead>
            <tbody>
              {judgeRes.components.map((c, i) => (
                <tr key={i}>
                  <td style={td}>{(() => {
                    const ko = c.name_ko && c.name_ko.trim();
                    const sub = (c.name_en && c.name_en.trim()) || (c.name && c.name.trim());
                    if (!ko && !c.name) return <span style={{ color: '#bbb' }}></span>;
                    return (<>
                      <div style={{ fontWeight: 600 }}>{ko || c.name}</div>
                      {ko && sub && sub !== ko && <div style={{ fontSize: 11, color: '#98a2b3' }}>{sub}</div>}
                    </>);
                  })()}</td>
                  <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{c.cas || c.cas_raw || ''}</td>
                  <td style={td}>{c.content_raw || ''}</td>
                  <td style={td}>{badge(c.wem.result)}</td>
                  <td style={td}>{c.she.result === 'TARGET' ? <span style={{ fontSize: 12, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: '#eafaf0', color: '#087443', border: '1px solid #bce8cf' }}>대상</span> : null}</td>
                  <td style={td}>{c.flags.filter(f => f !== '이름매칭(신뢰도 낮음)').map((f, k) => (<span key={k} style={{ display: 'inline-block', fontSize: 11, background: '#eef2f7', color: '#475467', borderRadius: 5, padding: '1px 6px', margin: '1px 2px 1px 0' }}>{f}</span>))}{c.match_method === 'keyword' && <span style={{ fontSize: 11, color: '#b25e09' }}>이름매칭</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul style={{ fontSize: 12, color: '#667085', marginTop: 12, paddingLeft: 18, lineHeight: 1.7 }}>
          {judgeRes.notices.map((n, i) => <li key={i}>{n}</li>)}
          <li>판정일 {judgeRes.judged_at} · 법령 데이터 기준일 {judgeRes.data_baseline}</li>
        </ul>
      </>) : (
        <div style={{ padding: '18px 12px', textAlign: 'center', color: '#98a2b3', fontSize: 13, border: '1px dashed #e0e5ec', borderRadius: 8 }}>
          아래 표에서 성분을 확인하고 <b style={{ color: '#475467' }}>판정하기</b>를 누르면, 여기에 작업환경측정·특수검진 대상 여부가 표시됩니다.
        </div>
      )}
      </div>{/* /hz-print */}

      {/* ── 성분 직접 수정 · 재판정 — 하단 배치 ── */}
      <div style={{ fontSize: 12, fontWeight: 700, color: '#475467', margin: '18px 0 6px' }}>성분 직접 수정 · 재판정</div>
      <div style={{ overflowX: 'auto', border: '1px solid #e5e9ef', borderRadius: 8 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
          <thead><tr><th style={{ ...th, width: 34 }}>#</th><th style={th}>성분명</th><th style={{ ...th, width: 140 }}>CAS</th><th style={{ ...th, width: 110 }}>함유량</th><th style={{ ...th, width: 36 }}></th></tr></thead>
          <tbody>
            {components.length === 0 && (<tr><td style={{ ...td, color: '#98a2b3', textAlign: 'center' }} colSpan={5}>MSDS를 업로드하면 성분이 자동으로 채워집니다. 직접 추가할 수도 있어요.</td></tr>)}
            {components.map((c, i) => (
              <tr key={i}>
                <td style={{ ...td, color: '#98a2b3' }}>{i + 1}</td>
                <td style={td}><input style={inp} value={c.name} onChange={e => setRow(i, 'name', e.target.value)} placeholder="톨루엔" /></td>
                <td style={td}><input style={inp} value={c.cas} onChange={e => setRow(i, 'cas', e.target.value)} placeholder="108-88-3" /></td>
                <td style={td}><input style={inp} value={c.content} onChange={e => setRow(i, 'content', e.target.value)} placeholder="30~40%" /></td>
                <td style={td}><button className="btn btn-ghost btn-sm" onClick={() => delRow(i)}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', gap: 8, margin: '10px 0', flexWrap: 'wrap' }}>
        <button className="btn btn-ghost btn-sm" onClick={addRow}>+ 성분 추가</button>
        <button className="btn btn-primary" onClick={() => runJudge()} disabled={judging || !components.length}>{judging ? '판정 중…' : '판정하기'}</button>
        {judgeRes && <button className="btn btn-ghost btn-sm" onClick={exportLedgerXlsx}><Icon name="download" size={13} /> 판정 대장 엑셀 내려받기</button>}
      </div>
    </div>
  );
};

const MsdsGeneratorView = ({ onNav, currentUser, role }) => {

  const [inputTab,   setInputTab]   = React.useState(0);
  const [previewTab, setPreviewTab] = React.useState(0);
  const [capSize,    setCapSize]    = React.useState('tiny');
  const [printCount, setPrintCount] = React.useState('1');   // 문자열로 관리 (빈 값 허용)
  const [uploadSt,   setUploadSt]   = React.useState('idle');
  const [uploadFile, setUploadFile] = React.useState('');
  const [uploadErr,  setUploadErr]  = React.useState('');
  const [a4Over,     setA4Over]     = React.useState(false);
  const [apiQuery,   setApiQuery]   = React.useState('');
  const [apiLoading, setApiLoading] = React.useState(false);
  const [apiResults, setApiResults] = React.useState([]);
  const [ghsSel,     setGhsSel]     = React.useState([]);
  const [ppeSel,     setPpeSel]     = React.useState([]);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [form, setForm] = React.useState({
    productName: '', signalWord: '',
    hazard: '', handling: '', storage: '',
    eye: '', skin: '', inhale: '', ingest: '', other: '', fire: '', spill: '',
    hazardCodes: '', preventPhrases: '', responsePhrases: '',
    storagePhrases: '', disposalPhrases: '',
    companyName: '', companyPhone: '', companyAddress: '',
    revisionDate: '',   // MSDS 개정일자 (문서 마지막)
  });
  const [components, setComponents] = React.useState([]);   // MSDS 3절 구성성분
  const [judgeRes,   setJudgeRes]   = React.useState(null); // 판정 결과
  const [judging,    setJudging]    = React.useState(false);
  const [reviewHint, setReviewHint] = React.useState(false);  // 추출 직후 그림문자·보호구 확인 강조
  // ── 관리대장 저장 ──
  const [sites,        setSites]        = React.useState([]);
  const [hqs,          setHqs]          = React.useState([]);
  const [showSave,     setShowSave]     = React.useState(false);
  const [saveSite,     setSaveSite]     = React.useState('');
  const [saveDept,     setSaveDept]     = React.useState('');
  const [saveUsage,    setSaveUsage]    = React.useState('');
  const [saveFreq,     setSaveFreq]     = React.useState('');
  const [saveNote,     setSaveNote]     = React.useState('');
  const [savingLedger, setSavingLedger] = React.useState(false);
  const [ledgerMsg,    setLedgerMsg]    = React.useState('');
  // 사업장별로 '직접 작성한 부서(팀)'를 기억(브라우저 저장) → 같은 사업장 재선택 시 자동 채움
  const [deptMap, setDeptMap] = React.useState(() => {
    try { return JSON.parse(localStorage.getItem('wv_msds_dept_map') || '{}') || {}; } catch (e) { return {}; }
  });
  // 사업장을 고르면 기억된 부서를 자동 선택
  React.useEffect(() => {
    if (!saveSite) return;
    const remembered = deptMap[String(saveSite)];
    if (remembered) setSaveDept(remembered);
  }, [saveSite]);

  const fileRef = React.useRef(null);
  const cardRef = React.useRef(null);

  React.useEffect(() => {
    if (previewTab !== 0 || !cardRef.current) return;
    const over = cardRef.current.scrollHeight > A4H;
    setA4Over(p => p === over ? p : over);
  }, [previewTab, form, ghsSel, ppeSel]);

  // 사업장·본부 목록 로드 (관리대장 저장 시 사업장 선택용)
  React.useEffect(() => {
    if (window.WV_API && window.WV_API.getSites) {
      window.WV_API.getSites().then(list => {
        setSites(Array.isArray(list) ? list : (list && list.sites) || []);
      }).catch(() => {});
    }
    if (window.WV_API && window.WV_API.getHQs) {
      window.WV_API.getHQs().then(list => {
        setHqs(Array.isArray(list) ? list : (list && list.hq) || []);
      }).catch(() => {});
    }
  }, []);

  // 저장 가능한 사업장: admin/safety는 전체, 본사 manager/staff는 본인 본부 전체,
  // 현장계정은 담당 사업장 — 공통 권한 헬퍼(getAccessibleSiteIds)로 일원화
  const allowedSites = React.useMemo(() => {
    if (role === 'admin' || role === 'safety') return sites;
    const ids = new Set((window.WV_PERMS?.getAccessibleSiteIds(currentUser, sites, hqs) || []).map(String));
    return sites.filter(s => ids.has(String(s.id)));
  }, [sites, hqs, role, currentUser]);

  const openSave = () => {
    setLedgerMsg('');
    setSaveSite(prev => prev || (allowedSites.length === 1 ? String(allowedSites[0].id) : ''));
    setShowSave(true);
  };

  const handleSaveLedger = async () => {
    if (!form.productName) { setLedgerMsg('제품명을 먼저 입력/추출하세요.'); return; }
    const site = allowedSites.find(s => String(s.id) === String(saveSite));
    if (!site) { setLedgerMsg('사업장을 선택하세요.'); return; }
    setSavingLedger(true); setLedgerMsg('');
    try {
      // 판정이 아직 안 된 상태면 저장 직전에 자동 판정(내부 법정물질 DB 대조 — AI/외부 API 미사용).
      // → 유해인자(측정대상·특검대상)가 빈 채로 저장되는 것을 방지.
      let jr = judgeRes;
      if (!jr && Array.isArray(components) && components.length) {
        setLedgerMsg('유해인자 판정 중…');
        try {
          const res = await fetch('/api/substances/judge', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ components, product: { name: form.productName, manufacturer: form.companyName, revisionDate: form.revisionDate || '' } }),
          });
          const d = await res.json();
          if (!d.error) { jr = d; setJudgeRes(d); }
        } catch (e) {}
        setLedgerMsg('');
      }
      const wemT = jr ? jr.components.filter(c => c.wem.result === 'TARGET').map(c => c.name_ko || c.name).filter(Boolean).join(', ') : '';
      const sheT = jr ? jr.components.filter(c => c.she.result === 'TARGET').map(c => c.name_ko || c.name).filter(Boolean).join(', ') : '';
      await window.WV_API.addMsdsLedger({
        siteId: site.id, 사업장명: site.name, 부서: saveDept,
        제품명: form.productName, 제조회사: form.companyName, 개정일자: form.revisionDate,
        사용용도: saveUsage, 사용빈도: saveFreq, 비고: saveNote,
        신호어: form.signalWord, ghsIds: ghsSel.join(','), ppeIds: ppeSel.join(','),
        측정대상: wemT, 특검대상: sheT,
        특별관리물질: !!(jr && jr.summary && jr.summary.special_substance),
        성분: JSON.stringify(components || []),
        판정결과: jr ? JSON.stringify(jr) : '',
        작성자: (currentUser && currentUser.name) || '',
      });
      // 이 사업장에 쓴 부서(팀) 기억 → 다음에 같은 사업장 고르면 자동 채움
      if (saveDept && saveDept.trim()) {
        setDeptMap(prev => {
          const next = { ...prev, [String(site.id)]: saveDept.trim() };
          try { localStorage.setItem('wv_msds_dept_map', JSON.stringify(next)); } catch (e) {}
          return next;
        });
      }
      setLedgerMsg('✓ 저장 완료! 관리대장에서 확인할 수 있어요.');
      setSaveUsage(''); setSaveFreq(''); setSaveNote('');
      setTimeout(() => setShowSave(false), 1000);
    } catch (e) {
      setLedgerMsg('저장 실패: ' + (e.message || '다시 시도해주세요.'));
    }
    setSavingLedger(false);
  };

  const sf = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const toggleGhs = id => { setReviewHint(false); setGhsSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]); };
  const togglePpe = id => { setReviewHint(false); setPpeSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]); };

  const applyData = d => {
    setReviewHint(true);   // 추출 직후 그림문자·보호구 확인 유도 (자동 추출 누락 잦음)
    setForm(f => ({
      ...f,
      productName:     d.productName      || f.productName,
      // 신호어는 PDF에 명시될 때만 채움. 없으면 빈 값(미표기) 유지 — 위험/경고 강제 안 함
      signalWord:      (d.signalWord === '위험' || d.signalWord === '경고') ? d.signalWord : '',
      hazard:          d.hazard           || f.hazard,
      handling:        d.handling         || f.handling,
      storage:         d.storage          || f.storage,
      eye:             d.eyeEmergency     || f.eye,
      skin:            d.skinEmergency    || f.skin,
      inhale:          d.inhaleEmergency  || f.inhale,
      ingest:          d.ingestEmergency  || f.ingest,
      other:           d.otherEmergency   || f.other,
      fire:            d.fireEmergency    || f.fire,
      spill:           d.spillEmergency   || f.spill,
      hazardCodes:     d.hazardCodes      || f.hazardCodes,
      preventPhrases:  d.preventPhrases   || f.preventPhrases,
      responsePhrases: d.responsePhrases  || f.responsePhrases,
      storagePhrases:  d.storagePhrases   || f.storagePhrases,
      disposalPhrases: d.disposalPhrases  || f.disposalPhrases,
      companyName:     d.companyName      || f.companyName,
      companyPhone:    d.companyPhone     || f.companyPhone,
      companyAddress:  d.companyAddress   || f.companyAddress,
      revisionDate:    d.revisionDate     || f.revisionDate,
    }));
    if (Array.isArray(d.ghsIds) && d.ghsIds.length) setGhsSel(d.ghsIds.map(Number).filter(n => !isNaN(n) && n > 0));
    if (Array.isArray(d.ppeIds) && d.ppeIds.length) setPpeSel(d.ppeIds.map(Number).filter(n => !isNaN(n) && n > 0));
    if (Array.isArray(d.components)) {
      setComponents(d.components.filter(c => c && (c.name || c.cas)).map(c => ({
        name: c.name || '', cas: c.cas || '', content: c.content || '',
      })));
      setJudgeRes(null);   // 새 MSDS → 판정 초기화
    }
  };

  // 성분 목록으로 규제 판정 실행
  const runJudge = React.useCallback((comps) => {
    const list = comps || components;
    if (!list.length) return;
    setJudging(true); setJudgeRes(null);
    fetch('/api/substances/judge', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ components: list, product: { name: form.productName, manufacturer: form.companyName, revisionDate: '' } }),
    }).then(r => r.json()).then(d => { if (!d.error) setJudgeRes(d); })
      .catch(() => {}).finally(() => setJudging(false));
  }, [components, form.productName, form.companyName]);

  // 판정 탭 진입 시 성분 있으면 자동 판정
  React.useEffect(() => {
    if (previewTab === 2 && components.length && !judgeRes && !judging) runJudge(components);
  }, [previewTab, components]);

  // 실제 업로드 처리 (파일 선택, 드래그&드롭 모두 공통 호출)
  const processPdfFile = async (file) => {
    if (!file) return;
    // PDF 확장자/타입 검증
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      setUploadErr('PDF 파일만 업로드 가능합니다.');
      setUploadFile(file.name);
      setUploadSt('error');
      return;
    }
    setUploadFile(file.name); setUploadSt('uploading'); setUploadErr('');
    const fd = new FormData(); fd.append('file', file);
    try {
      const res = await fetch('/api/msds/extract', { method: 'POST', body: fd });
      const d = await res.json();
      if (!res.ok || d.error) {
        if (res.status === 503) setUploadErr('AI 추출 키가 설정되지 않았습니다. 서버 관리자에게 환경변수(GEMINI_API_KEY) 설정을 요청하세요.');
        else setUploadErr(d.error || 'AI 분석 실패');
        setUploadSt('error'); return;
      }
      applyData(d); setUploadSt('done');
    } catch (err) { setUploadErr('서버 연결 오류'); setUploadSt('error'); }
  };

  // <input type="file"> onChange 핸들러
  const handleFile = (e) => processPdfFile(e.target.files?.[0]);

  // 드래그&드롭 상태 + 핸들러
  const [isDragOver, setIsDragOver] = React.useState(false);
  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOver) setIsDragOver(true);
  };
  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragOver(false);
  };
  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    processPdfFile(file);
  };

  const handleSearch = async () => {
    if (!apiQuery.trim()) return;
    setApiLoading(true); setApiResults([]);
    try {
      const res = await fetch(`/api/msds/search?q=${encodeURIComponent(apiQuery.trim())}`);
      const d = await res.json();
      if (!res.ok || d.error) {
        setApiResults([{ _error: d.error || `서버 오류 (${res.status})` }]);
      } else {
        setApiResults(d.items && d.items.length ? d.items : [{ _empty: true }]);
      }
    } catch { setApiResults([{ _error: '서버 연결 오류. 백엔드가 실행 중인지 확인하세요.' }]); }
    finally { setApiLoading(false); }
  };

  const selectedGhs = GHS_LIST.filter(g => ghsSel.includes(g.id));
  const selectedPpe = PPE_LIST.filter(p => ppeSel.includes(p.id));

  // ── 인쇄 ───────────────────────────────────────────────
  const handlePrint = () => {
    if (previewTab === 2 && !judgeRes) { alert('먼저 [판정하기]를 눌러 분석 결과를 만든 뒤 PDF로 저장하세요.'); return; }
    const base = window.location.href.replace(/[^/]+$/, '');
    const target = previewTab === 0
      ? document.querySelector('.msds-card')
      : previewTab === 2
      ? null
      : document.querySelector('.msds-label-wrap');
    if (previewTab !== 2 && !target) return;

    // PDF 저장 파일명 — 인식된 제품명 기준 자동 ('제품명 관리요령'). 파일명 금지문자 제거.
    const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim();
    const prod = safeName(form.productName);
    const pdfTitle = (prod ? prod + ' ' : '') + (previewTab === 0 ? '관리요령' : previewTab === 2 ? '유해인자 분석' : '경고표지');

    let html;
    if (previewTab === 2) {
      // 관리요령 서식에 준하는 분석표(회색 제목 바 + #999 테두리 표) — judgeRes로 직접 구성
      const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
      const compName = (c) => { const ko = (c.name_ko || '').trim(); const sub = ((c.name_en || c.name) || '').trim(); return ko ? (sub && sub !== ko ? `${ko} (${sub})` : ko) : (c.name || ''); };
      const RL = { TARGET: '측정 대상', BELOW_THRESHOLD: '기준 미달', NOT_LISTED: '대상 아님', UNDETERMINED: '판정 불가' };
      const WS = { TARGET: ['#b42318', '#fdeeee'], BELOW_THRESHOLD: ['#b25e09', '#fff7e6'], NOT_LISTED: ['#475467', '#eef2f7'], UNDETERMINED: ['#6941c6', '#f2eefe'] };
      const sm = judgeRes.summary || {};
      const pill = (text, fg, bg) => `<span style="display:inline-block;font-size:11px;font-weight:700;padding:2px 9px;border-radius:5px;background:${bg};color:${fg};-webkit-print-color-adjust:exact;print-color-adjust:exact">${text}</span>`;
      const tile = (label, n, fg, bg) => `<div style="background:${bg};color:${fg};border-radius:8px;padding:7px 14px;min-width:74px;text-align:center;-webkit-print-color-adjust:exact;print-color-adjust:exact"><div style="font-size:18px;font-weight:800">${n}</div><div style="font-size:11px;font-weight:600">${label}</div></div>`;
      const tiles = `<div style="display:flex;gap:7px;flex-wrap:wrap">`
        + tile('측정 대상', sm.wem_target_count || 0, '#b42318', '#fdeeee')
        + tile('특수검진', sm.she_target_count || 0, '#087443', '#eafaf0')
        + tile('기준 미달', sm.wem_below_count || 0, '#b25e09', '#fff7e6')
        + tile('판정 불가', sm.undetermined_count || 0, '#6941c6', '#f2eefe')
        + tile('대상 아님', sm.not_listed_count || 0, '#475467', '#eef2f7')
        + `</div>`;
      const rows = judgeRes.components.map((c, i) => {
        const flags = c.flags.filter(f => f !== '이름매칭(신뢰도 낮음)').join(', ');
        const [wfg, wbg] = WS[c.wem.result] || WS.NOT_LISTED;
        const wemCell = pill(RL[c.wem.result] || c.wem.result, wfg, wbg);
        const sheCell = c.she.result === 'TARGET' ? pill('대상', '#087443', '#eafaf0') : '';
        return `<tr><td class="hz-c">${i + 1}</td><td>${esc(compName(c))}</td>`
          + `<td class="hz-c" style="font-family:monospace">${esc(c.cas || c.cas_raw || '')}</td>`
          + `<td class="hz-c">${esc(c.content_raw || '')}</td>`
          + `<td class="hz-c">${wemCell}</td>`
          + `<td class="hz-c">${sheCell}</td>`
          + `<td>${esc(flags)}</td></tr>`;
      }).join('');
      const warn = (sm.special_substance || sm.permit_substance)
        ? `<tr><td colspan="7" style="color:#b42318;font-weight:700;background:#fef3f2;-webkit-print-color-adjust:exact;print-color-adjust:exact">⚠ ${sm.special_substance ? '특별관리물질 포함' : ''}${sm.permit_substance ? ' · 허가대상물질 포함' : ''} (별도 관리·기록 의무)</td></tr>` : '';
      const notices = (judgeRes.notices || []).map(n => `<li>${esc(n)}</li>`).join('')
        + `<li>판정일 ${esc(judgeRes.judged_at)} · 법령 데이터 기준일 ${esc(judgeRes.data_baseline)}</li>`;
      html = `<div class="msds-card">`
        + `<div class="msds-card-title">작업환경측정 · 특수건강진단 유해인자 분석표</div>`
        + `<table class="msds-ft"><colgroup><col style="width:38px"/><col/><col style="width:108px"/><col style="width:72px"/><col style="width:88px"/><col style="width:66px"/><col style="width:22%"/></colgroup><tbody>`
        + `<tr><td class="msds-fl">제 품 명</td><td colspan="6" style="font-size:17px;font-weight:800;text-align:center">${esc(prod)}</td></tr>`
        + `<tr><td class="msds-fl">제조사</td><td colspan="3">${esc(safeName(form.companyName))}</td><td class="msds-fl">판정일</td><td colspan="2" class="hz-c">${esc(judgeRes.judged_at)}</td></tr>`
        + `<tr><td class="msds-fh" colspan="7">유해인자 판정 결과 요약</td></tr>`
        + `<tr><td colspan="7" style="padding:9px">${tiles}</td></tr>`
        + `<tr><td class="msds-fl">연번</td><td class="msds-fl">성분명</td><td class="msds-fl">CAS No.</td><td class="msds-fl">함유량</td><td class="msds-fl">작업환경측정</td><td class="msds-fl">특수검진</td><td class="msds-fl">비고(특별관리 등)</td></tr>`
        + rows + warn
        + `</tbody></table>`
        + `<ul style="font-size:10.5px;color:#555;margin:6px 2px 0;padding-left:16px;line-height:1.6">${notices}</ul>`
        + `</div>`;
    } else {
      html = target.outerHTML.replace(/src="(assets\/)/g, `src="${base}$1`);
    }

    // 관리요령·분석표 공용 카드 서식(회색 제목 바 + #999 테두리 표 + 회색 라벨칸)
    const cardCss = `
      .msds-card { width:calc(100% - 4px); border:none; box-sizing:border-box; }
      .msds-card-title { background:#e8ecf0; text-align:center; padding:9px; font-size:14px; font-weight:700; border:1px solid #999; border-bottom:none; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
      .msds-ft { width:100%; border-collapse:separate; border-spacing:0; border-top:1px solid #999; border-left:1px solid #999; }
      .msds-ft td { border-right:1px solid #999; border-bottom:1px solid #999; padding:4px 9px; font-size:11px; vertical-align:top; line-height:1.7; }
      .msds-ft, .msds-ft td, .msds-card-title { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
      .msds-fl { background:#e8ecf0 !important; font-weight:700; text-align:center; vertical-align:middle !important; white-space:nowrap; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
      .msds-fh { background:#e8ecf0 !important; font-weight:700; font-size:11px; vertical-align:middle !important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
      .hz-c { text-align:center; }
    `;
    const labelCss = previewTab === 0 ? cardCss
      : previewTab === 2 ? cardCss
      : `
      /* ── 경고표지(폼텍 라벨지) 인쇄 — @page 여백 0, 라벨지 실측 여백을 padding으로 재현 ── */
      @page { size: 210mm 297mm; margin: 0; }
      body { display: block; }
      .msds-label-wrap { display: block; }
      .msds-label-page {
        width: 210mm; height: 297mm; box-sizing: border-box;
        page-break-after: always; break-after: page;
        margin: 0; border: none; border-radius: 0; background: white;
      }
      .msds-label-page:last-child { page-break-after: auto; break-after: auto; }
      .msds-label-page.fomtek-8 { padding: 13.1mm 5.9mm; }
      .msds-label-page.fomtek-6 { padding: 8.85mm 5.9mm; }
      .msds-label-grid { gap: 0 !important; }
      .msds-label-page-no { display: none !important; }
      .msds-label-cell > div { box-shadow: none !important; }
    `;

    const w = window.open('', '_blank');
    w.document.write(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8"/>
<title>${String(pdfTitle).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</title>
<style>
  @page { size: 210mm 297mm; margin: 10mm 12mm; }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin:0; padding:0; font-family:'Malgun Gothic','맑은 고딕',sans-serif; }
  .msds-edit-btn { display:none !important; }
  .msds-ph { display:none !important; }   /* 빈 필드 placeholder는 인쇄 안 함 */
  .msds-inline-wrap { position:relative; }
  img { display:inline-block; vertical-align:middle; }
  ${labelCss}
</style>
</head><body>${html}</body></html>`);
    w.document.close();
    w.document.title = pdfTitle;   // 일부 브라우저는 인쇄 시점 document.title을 PDF 파일명으로 사용
    w.focus();

    // 그림문자·보호구 등 이미지가 모두 로드된 뒤에 인쇄 — 미로딩 상태로 찍혀
    // 이미지가 빠지는 문제 방지. (기존: 고정 400ms 후 바로 인쇄 → 이미지 누락)
    let printed = false;
    const doPrint = () => { if (printed) return; printed = true; try { w.focus(); w.print(); } catch (e) {} };
    const imgs = Array.from(w.document.images || []);
    if (imgs.length === 0) {
      setTimeout(doPrint, 300);
    } else {
      let pending = imgs.length;
      const one = () => { if (--pending <= 0) doPrint(); };
      imgs.forEach(img => {
        if (img.complete && img.naturalWidth > 0) one();
        else { img.addEventListener('load', one); img.addEventListener('error', one); }
      });
      setTimeout(doPrint, 4000); // 안전장치: 최대 4초 후 강제 인쇄
    }
  };

  // ── 경고표지 렌더 ──────────────────────────────────────
  const renderLabel = (_idx) => {
    const sz  = MSDS_CAP[capSize];
    const wPx = sz.w * MM2PX;
    const hPx = sz.h * MM2PX;
    const sc  = wPx / 440;
    const fs  = n => `${Math.max(6, Math.round(n * sc))}px`;
    const ghsS = Math.max(20, Math.min(72, wPx * 0.16));

    const outer = {
      width: wPx, minHeight: hPx,
      border: '3px solid #111', borderRadius: 6,
      padding: `${Math.max(6, wPx * 0.03)}px ${Math.max(8, wPx * 0.04)}px`,
      background: 'white', boxShadow: '0 2px 10px rgba(0,0,0,0.08)',
      fontFamily: 'inherit', display: 'flex', flexDirection: 'column', gap: Math.max(4, wPx * 0.015),
    };
    const td0 = { border: '1px solid #555', padding: `${Math.max(3, wPx * 0.007)}px ${Math.max(4, wPx * 0.01)}px`, fontSize: fs(10), verticalAlign: 'top', lineHeight: 1.55, position: 'relative' };
    const lbl = { ...td0, background: '#f0f0f0', fontWeight: 700, textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' };

    if (sz.tiny) {
      // 라벨 높이 기준 비례 + 그림문자는 개수에 따라 자동 축소 (3개 이상도 라벨 안에 수납)
      const _nameLen = Math.max(1, (form.productName || '').length);
      const _availW = wPx - 24;  // 양쪽 패딩 제외 가용 너비
      // 글자 수 기준 너비 채움: 한글 1자 ≈ fontSize × 1.05px
      const _sizeByWidth = Math.floor(_availW / (_nameLen * 1.05));
      const tProd = Math.max(11, Math.min(_sizeByWidth, Math.round(hPx * 0.22)));  // 높이 22% 상한
      const tSig  = Math.max(18, Math.round(hPx * 0.20));    // 신호어 (20%)
      const tNote = Math.max(8,  Math.round(hPx * 0.06));    // 안내 텍스트 (6%)
      // 그림문자: 기본 40% 크기, 개수 많아지면 가용 폭에 맞춰 축소
      const nGhs = Math.max(1, Math.min(4, selectedGhs.length));
      const sigW = tSig * 2.2;                               // 신호어("위험") 예상 폭
      const availW = wPx - sigW - 24;                        // 좌우 패딩·간격 제외 가용 폭
      const tGhsBase = Math.round(hPx * 0.40);
      const tGhs = Math.max(30, Math.min(tGhsBase, Math.floor((availW - (nGhs - 1) * 4) / nGhs)));
      return (
        <div style={{ ...outer, padding: 0, gap: 0, display: 'flex', flexDirection: 'column' }}>
          {/* 1. 제품명 (상단 가로 전체) */}
          <div style={{
            borderBottom: '1.5px solid #111',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            minHeight: Math.round(hPx * 0.22),
            textAlign: 'center',
            fontWeight: 900,
            fontSize: tProd,
            lineHeight: 1.2,
            padding: '4px 8px',
            overflow: 'hidden',
          }}>
            <MsdsInlineEdit value={form.productName} onChange={v => sf('productName', v)} placeholder="제품명" rows={1} center bold />
          </div>

          {/* 2. 그림문자 + 신호어 (중간 큰 영역) — 개수에 따라 자동 축소되어 한 줄 수납 */}
          <div style={{
            flex: 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 4, padding: '4px 6px',
            minHeight: tGhs + 8,
            overflow: 'hidden',
          }}>
            {selectedGhs.length > 0
              ? selectedGhs.slice(0, 4).map(g => <GhsPic key={g.id} id={g.id} size={tGhs} />)
              : <span className="msds-ph" style={{ color: '#ccc', fontSize: 11 }}>그림문자</span>}
            <span style={{
              fontWeight: 900,
              fontSize: tSig,
              color: '#111',
              marginLeft: 4,
              whiteSpace: 'nowrap',
            }}>
              <MsdsInlineEdit value={form.signalWord} onChange={v => sf('signalWord', v)} isSelect placeholder="신호어" />
            </span>
          </div>

          {/* 3. 공급자정보 (업체명, 전화번호 — PDF/API 추출값 연동) */}
          <div style={{
            borderTop: '1.5px solid #111',
            fontSize: Math.max(9, Math.round(hPx * 0.07)),
            padding: '2px 8px',
            whiteSpace: 'nowrap', overflow: 'hidden',
            display: 'flex', alignItems: 'baseline', gap: 3, justifyContent: 'center',
          }}>
            <span style={{ fontWeight: 800 }}>공급자정보 :</span>
            <MsdsInlineEdit value={form.companyName}  onChange={v => sf('companyName', v)}  placeholder="업체명"   rows={1} inline />
            <span>,</span>
            <MsdsInlineEdit value={form.companyPhone} onChange={v => sf('companyPhone', v)} placeholder="전화번호" rows={1} inline />
          </div>

          {/* 4. 안내 (하단 가로 전체) */}
          <div style={{
            borderTop: '1px solid #111',
            textAlign: 'center',
            fontSize: tNote,
            color: '#666',
            lineHeight: 1.3,
            padding: '2px 6px',
          }}>
            기타 자세한 사항은 MSDS를 참조하시오.
          </div>
        </div>
      );
    }

    // ── 5ℓ~50ℓ: 고용노동부 고시 표준 서식 (표 없는 깔끔한 레이아웃) ──
    //   상단: 명칭(제품명) + 신호어 / 좌측: 그림문자 / 우측: 유해위험·예방조치문구 / 하단: 공급자정보
    const ghsBig = Math.max(48, Math.round(wPx * 0.185));
    const labelW = Math.round(wPx * 0.21);   // "유해위험문구" 라벨 칸 폭 (그림문자와 가깝게)
    const breakStyle = { overflowWrap: 'anywhere', wordBreak: 'break-all' };  // 긴 글자 넘침 방지
    return (
      <div style={{ ...outer, border: '1.5px solid #111', gap: Math.max(4, wPx * 0.014) }}>
        {/* 명칭 (제품명) */}
        <div style={{ textAlign: 'center', fontWeight: 900, fontSize: fs(27), letterSpacing: '0.12em', lineHeight: 1.2, ...breakStyle }}>
          <MsdsInlineEdit value={form.productName} onChange={v => sf('productName', v)} placeholder="명 칭" rows={1} center bold />
        </div>
        {/* 본문: 좌 그림문자 / 우 문구 */}
        <div style={{ flex: 1, display: 'flex', gap: Math.max(6, wPx * 0.016), alignItems: 'flex-start', marginTop: Math.max(6, wPx * 0.018) }}>
          {/* 좌측 그림문자 (2열 그리드로 자동 줄바꿈) */}
          <div style={{
            width: ghsBig * 2 + 8, flexShrink: 0,
            display: 'flex', flexWrap: 'wrap', gap: 5,
            alignContent: 'flex-start', justifyContent: 'center',
          }}>
            {selectedGhs.length > 0
              ? selectedGhs.map(g => <GhsPic key={g.id} id={g.id} size={ghsBig} />)
              : <span className="msds-ph" style={{ color: '#bbb', fontSize: fs(10) }}>그림문자 선택</span>}
          </div>

          {/* 우측 문구 영역 — 라벨(제목) 아래에 텍스트가 오는 세로 배치 */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: Math.max(6, wPx * 0.018) }}>
            {/* 신호어 — 라벨은 유해위험문구와 동일(크기·굵기), 값은 본문과 시각적으로 같은 크기 */}
            <div style={{ whiteSpace: 'nowrap' }}>
              <span style={{ fontWeight: 900, fontSize: fs(13) }}>신호어: </span>
              <span style={{ fontWeight: 500, fontSize: fs(13) }}>
                <MsdsInlineEdit value={form.signalWord} onChange={v => sf('signalWord', v)} isSelect inline placeholder="신호어" />
              </span>
            </div>
            {/* 유해위험문구 */}
            <div>
              <div style={{ fontWeight: 900, fontSize: fs(13), marginBottom: 2 }}>유해위험문구</div>
              <div style={{ fontSize: fs(10.5), lineHeight: 1.5, paddingLeft: 4, ...breakStyle }}>
                <MsdsInlineEdit value={form.hazardCodes} onChange={v => sf('hazardCodes', v)} placeholder="유해위험 문구" rows={3} />
              </div>
            </div>
            {/* 예방조치문구 — 예방/대응/저장/폐기 통합, 각 줄 · 불릿 */}
            <div>
              <div style={{ fontWeight: 900, fontSize: fs(13), marginBottom: 2 }}>예방조치문구</div>
              <div style={{ fontSize: fs(10.5), lineHeight: 1.5, paddingLeft: 4, ...breakStyle }}>
                <MsdsInlineEdit value={form.preventPhrases}  onChange={v => sf('preventPhrases', v)}  placeholder="예방 문구" rows={2} bullets />
                <MsdsInlineEdit value={form.responsePhrases} onChange={v => sf('responsePhrases', v)} placeholder="대응 문구" rows={2} bullets />
                <MsdsInlineEdit value={form.storagePhrases}  onChange={v => sf('storagePhrases', v)}  placeholder="저장 문구" rows={1} bullets />
                <MsdsInlineEdit value={form.disposalPhrases} onChange={v => sf('disposalPhrases', v)} placeholder="폐기 문구" rows={1} bullets />
              </div>
            </div>
          </div>
        </div>

        {/* 하단 공급자정보 */}
        <div style={{ fontSize: fs(13), display: 'flex', alignItems: 'baseline', gap: 4, whiteSpace: 'nowrap', overflow: 'hidden' }}>
          <span style={{ fontWeight: 900 }}>공급자정보 :</span>
          <MsdsInlineEdit value={form.companyName}  onChange={v => sf('companyName', v)}  placeholder="업체명"   rows={1} inline />
          <span>,</span>
          <MsdsInlineEdit value={form.companyPhone} onChange={v => sf('companyPhone', v)} placeholder="전화번호" rows={1} inline />
        </div>
      </div>
    );
  };

  /* ══ RENDER ══════════════════════════════════════════════ */
  return (
    <div className="msds-wrap">
      <style>{`
        .msds-wrap { display:grid; grid-template-columns:370px 1fr; height:calc(100vh - 52px); overflow:hidden; }

        /* 왼쪽 */
        .msds-L { background:var(--bg-elev); border-right:1px solid var(--line); overflow-y:auto; padding:18px 16px 40px; }
        .msds-sec-label { font-size:10px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; color:var(--fg-3); margin:14px 0 6px; }
        .msds-sec-label:first-child { margin-top:0; }
        .msds-hr { border:none; border-top:1px solid var(--line); margin:12px 0; }
        .msds-itab-bar { display:flex; border:1.5px solid var(--line); border-radius:8px; overflow:hidden; margin-bottom:12px; }
        .msds-itab { flex:1; padding:7px 4px; font-size:12px; font-weight:600; border:none; background:transparent; cursor:pointer; color:var(--fg-3); font-family:inherit; }
        .msds-itab.on { background:var(--primary); color:#fff; }
        .msds-upload-ok { background:#e8f5e9; border:1.5px solid #43a047; border-radius:10px; padding:10px 12px; display:flex; align-items:center; gap:10px; margin-bottom:10px; }
        .msds-drop { border:2px dashed var(--line); border-radius:10px; padding:18px 12px; text-align:center; cursor:pointer; transition:all .2s; background:var(--bg-sunk); }
        .msds-drop:hover { border-color: var(--primary); background: color-mix(in oklab, var(--primary) 6%, var(--bg-sunk)); }
        .msds-drop.is-drag-over { border-color: var(--primary); background: color-mix(in oklab, var(--primary) 14%, var(--bg-sunk)); transform: scale(1.01); box-shadow: 0 0 0 4px color-mix(in oklab, var(--primary) 18%, transparent); }
        .msds-drop.is-drag-over * { pointer-events: none; }
        .msds-drop:hover { border-color:var(--primary); background:var(--primary-soft); }
        .msds-inp { width:100%; padding:7px 10px; border:1.5px solid var(--line); border-radius:7px; font-size:13px; font-family:inherit; color:var(--fg); background:var(--bg-elev); }
        .msds-inp:focus { outline:none; border-color:var(--primary); }
        .msds-api-box { margin-top:8px; max-height:180px; overflow-y:auto; border:1.5px solid var(--line); border-radius:7px; background:white; }
        .msds-api-row { padding:8px 10px; cursor:pointer; font-size:12px; border-bottom:1px solid var(--line); transition:background .1s; }
        .msds-api-row:last-child { border-bottom:none; }
        .msds-api-row:hover { background:var(--primary-soft); }
        .msds-chip { font-size:10px; padding:1px 6px; border-radius:10px; background:#e8f5e9; color:#2e7d32; font-weight:600; }
        .msds-chip-o { background:#fff3e0; color:#e65100; }
        .msds-img-panel { background:var(--bg-sunk); border:1.5px solid var(--line); border-radius:9px; padding:9px; margin-top:4px; }
        .msds-img-grid { display:flex; flex-wrap:wrap; gap:4px; }
        .msds-img-item { width:72px; text-align:center; cursor:pointer; border-radius:7px; padding:6px 4px; border:2px solid transparent; position:relative; transition:all .15s; user-select:none; }
        .msds-img-item:hover { background:white; border-color:#ccc; }
        .msds-img-item.sel { background:white; border-color:var(--primary); }
        .msds-img-item.sel::after { content:'✓'; position:absolute; top:2px; right:2px; width:14px; height:14px; background:var(--primary); color:white; border-radius:50%; font-size:9px; display:flex; align-items:center; justify-content:center; line-height:14px; }
        .msds-img-label { font-size:9px; color:var(--fg-3); margin-top:2px; line-height:1.3; }

        /* 오른쪽 */
        .msds-R { background:var(--bg); overflow-y:auto; padding:20px 32px 40px; }
        .msds-print-area { max-width:860px; }
        .msds-R-hdr { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; }
        .msds-otabs { display:flex; gap:8px; margin-bottom:14px; align-items:center; flex-wrap:wrap; max-width:860px; }
        .msds-otab { padding:6px 16px; border-radius:20px; font-size:12px; font-weight:600; cursor:pointer; border:1.5px solid var(--line); background:white; color:var(--fg-3); transition:all .2s; font-family:inherit; }
        .msds-otab.on { background:var(--primary); border-color:var(--primary); color:white; }
        .msds-a4w { background:#fff3cd; border:1.5px solid #e0a800; border-radius:8px; padding:9px 13px; margin-bottom:12px; font-size:12px; color:#856404; display:flex; align-items:center; gap:8px; max-width:860px; box-sizing:border-box; }
        .msds-print-btn { padding:8px 14px; border-radius:7px; font-size:12px; font-weight:600; cursor:pointer; font-family:inherit; display:flex; align-items:center; gap:5px; background:white; border:1.5px solid var(--line); color:var(--fg); transition:all .2s; }
        .msds-print-btn:hover { border-color:var(--primary); color:var(--primary); }

        /* 관리요령 카드 — 카드 외곽 border 제거. 제목이 자체적으로 외곽선 역할.
           카드 border + 제목 배경 + 표 td border가 겹치며 제목 부분만 두껍게 보이던 문제 해결 */
        .msds-card { background:white; border:none; border-radius:10px; overflow:hidden; box-shadow:var(--shadow); max-width:860px; }
        .msds-card-title { background:#e8ecf0; color:#111; text-align:center; padding:10px; font-size:15px; font-weight:700; letter-spacing:.05em; border:1px solid #999; border-bottom:none; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
        /* 표 외곽 border 보강 — border-collapse 시 우측 바깥선이 얇게 인쇄되는 문제 방지 */
        .msds-ft { width:100%; border-collapse:collapse; border:1px solid #999; }
        .msds-ft td { border:1px solid #999; padding:6px 10px; font-size:12px; vertical-align:top; position:relative; }
        .msds-fl { background:#e8ecf0; font-weight:700; text-align:center; vertical-align:middle !important; white-space:nowrap; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
        .msds-fh { background:#e8ecf0; color:#111; font-weight:700; font-size:13px; vertical-align:middle !important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }

        /* 경고표지 용량 선택 */
        .msds-cap-bar { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:14px; }
        .msds-cap-btn { padding:6px 10px; border:1.5px solid var(--line); border-radius:6px; font-size:11px; font-weight:600; cursor:pointer; font-family:inherit; background:white; color:var(--fg-3); line-height:1.4; text-align:center; transition:all .2s; }
        .msds-cap-btn.on { border-color:#e85d2f; background:#e85d2f18; color:#e85d2f; }

        /* 출력 개수 입력 바 */
        .msds-print-count-bar {
          display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
          margin-bottom: 14px; padding: 10px 14px;
          background: var(--bg-elev); border: 1px solid var(--line); border-radius: 8px;
        }
        .msds-pc-input { display: flex; align-items: center; gap: 8px; }
        .msds-pc-input input {
          width: 72px; padding: 5px 10px;
          border: 1.5px solid var(--primary); border-radius: 6px;
          font-size: 14px; font-weight: 700; text-align: center;
          color: var(--primary); background: white;
          font-family: inherit;
        }
        .msds-pc-info {
          font-size: 12px; color: var(--fg-2); margin-left: auto;
          background: var(--primary-soft); padding: 5px 12px;
          border-radius: 16px; font-weight: 500;
        }

        /* 라벨 페이지/그리드 */
        .msds-label-wrap { display: flex; flex-direction: column; gap: 20px; }
        .msds-label-page {
          background: white; padding: 16px;
          border: 1px dashed var(--line); border-radius: 8px;
        }
        .msds-label-page-no {
          text-align: center; font-size: 11px; color: var(--fg-4);
          margin-top: 8px; font-style: italic;
        }
        .msds-label-grid { margin: 0 auto; }
        .msds-label-cell { display: flex; }

        /* 인라인 편집 */
        .msds-inline-wrap { position:relative; min-height:18px; }
        .msds-inline-wrap:hover .msds-edit-btn { opacity:1; }
        .msds-edit-btn { position:absolute; top:0; right:0; opacity:0; background:var(--primary); color:white; border:none; border-radius:4px; padding:2px 6px; font-size:9px; cursor:pointer; transition:opacity .15s; white-space:nowrap; font-family:inherit; z-index:2; }
        .msds-edit-area { width:100%; box-sizing:border-box; border:1.5px solid var(--primary); border-radius:5px; padding:5px 8px; resize:vertical; background:#f5f8ff; outline:none; line-height:1.7; }
        .msds-edit-actions { display:flex; align-items:center; gap:5px; margin-top:4px; }
        .msds-edit-ok { padding:3px 10px; background:var(--primary); color:white; border:none; border-radius:4px; cursor:pointer; font-size:11px; font-family:inherit; }
        .msds-edit-cancel { padding:3px 10px; background:#eee; color:var(--fg); border:none; border-radius:4px; cursor:pointer; font-size:11px; font-family:inherit; }

        /* 인쇄 */
        @media print {
          @page { size: 210mm 297mm; margin: 10mm 12mm; }
          html, body { width: 210mm !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
          body * { visibility: hidden; }
          .msds-print-area, .msds-print-area * { visibility: visible; }
          .msds-print-area { position:fixed; top:0; left:0; width:186mm; box-sizing:border-box; padding:0 !important; margin:0 !important; background:white; }
          .msds-card { box-shadow:none !important; border-radius:0 !important; border:none !important; width:100% !important; }
          .msds-card-title { font-size:12px !important; padding:7px !important; border:1px solid #999 !important; border-bottom:none !important; }
          /* 표 외곽선 보강 — 우측 바깥선 얇게 인쇄 방지 */
          .msds-ft { border:1px solid #999 !important; }
          .msds-ft td { padding:3px 7px !important; font-size:9.5px !important; border:1px solid #999 !important; }
          .msds-fh { font-size:10px !important; }
          .msds-fl { font-size:9.5px !important; }
          .msds-edit-btn { display:none !important; }
          .msds-ph { display:none !important; }
          .msds-inline-wrap { min-height:unset !important; }
          .msds-a4w, .msds-cap-bar, .msds-otabs, .msds-R-hdr,
          .msds-print-count-bar, .msds-sec-label, .msds-label-page-no { display:none !important; }
          /* 페이지마다 새 페이지 */
          .msds-label-page {
            padding: 0 !important; border: none !important; border-radius: 0 !important;
            page-break-after: always; break-after: page;
          }
          .msds-label-page:last-child { page-break-after: auto; break-after: auto; }
          .msds-label-wrap { gap: 0 !important; }
          /* ── 폼텍 라벨지 정밀 배치 ──
             8칸(LS-3107): 99.1×67.7mm ×2×4 → 여백 좌우 5.9mm / 상하 13.1mm
             6칸(PS-2016): 99.1×93.1mm ×2×3 → 여백 좌우 5.9mm / 상하 8.85mm
             폼텍은 라벨 사이 간격 0 — 칸끼리 맞물리게 */
          .msds-label-page.fomtek-8, .msds-label-page.fomtek-6 {
            width: 210mm !important; height: 297mm !important;
            margin: 0 !important; box-sizing: border-box !important;
          }
          .msds-label-page.fomtek-8 { padding: 13.1mm 5.9mm !important; }
          .msds-label-page.fomtek-6 { padding: 8.85mm 5.9mm !important; }
          .msds-label-page.fomtek-8 .msds-label-grid, .msds-label-page.fomtek-6 .msds-label-grid {
            gap: 0 !important; margin: 0 !important;
            justify-content: flex-start !important;
            grid-template-columns: 99.1mm 99.1mm !important;
          }
          .msds-label-page.fomtek-8 .msds-label-grid { grid-auto-rows: 67.7mm !important; }
          .msds-label-page.fomtek-6 .msds-label-grid { grid-auto-rows: 93.1mm !important; }
          .msds-label-page.fomtek-8 .msds-label-cell { width: 99.1mm; height: 67.7mm; overflow: hidden; }
          .msds-label-page.fomtek-6 .msds-label-cell { width: 99.1mm; height: 93.1mm; overflow: hidden; }
        }
      `}</style>

      {/* ══ 왼쪽 패널 ═══════════════════════════════════════ */}
      <div className="msds-L">

        <div className="bcr" onClick={() => onNav({ name: "dashboard" })}>
          <Icon name="arrow-left" size={14} /> 대시보드
        </div>

        <div className="msds-sec-label">MSDS 불러오기</div>
        <div className="msds-itab-bar">
          <button className={`msds-itab${inputTab === 0 ? ' on' : ''}`} onClick={() => setInputTab(0)}>📄 PDF 업로드</button>
          <button className={`msds-itab${inputTab === 1 ? ' on' : ''}`} onClick={() => setInputTab(1)}>🔍 API 검색</button>
        </div>

        {inputTab === 0 && (<>
          {uploadSt === 'done' && (
            <div className="msds-upload-ok">
              <span style={{ fontSize: 18 }}>✅</span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#2e7d32' }}>{uploadFile}</div>
                <div style={{ fontSize: 11, color: '#388e3c', marginTop: 1 }}>AI 분석 완료 · 서식에서 직접 수정하세요</div>
              </div>
            </div>
          )}
          {uploadSt === 'error' && (
            <div style={{ background: '#fdecea', border: '1.5px solid #e53935', borderRadius: 8, padding: '9px 11px', marginBottom: 10, fontSize: 12, color: '#b71c1c' }}>
              ❌ {uploadErr || '분석 실패. 다시 시도해 주세요.'}
            </div>
          )}
          {uploadSt === 'uploading'
            ? <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--fg-3)', fontSize: 13 }}><div style={{ fontSize: 24, marginBottom: 8 }}>⏳</div>AI가 분석 중입니다…</div>
            : <>
                <div
                  className={`msds-drop${isDragOver ? ' is-drag-over' : ''}`}
                  onClick={() => fileRef.current?.click()}
                  onDragOver={handleDragOver}
                  onDragEnter={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                >
                  <div style={{ fontSize: 24, marginBottom: 4 }}>{isDragOver ? '📥' : '📂'}</div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>
                    {isDragOver ? '여기에 놓으세요!' : 'MSDS PDF 업로드'}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--fg-3)' }}>클릭 또는 파일 끌어다 놓기</div>
                  <div style={{ fontSize: 10, color: 'var(--fg-4)', marginTop: 4 }}>AI가 자동 추출합니다</div>
                </div>
                <input ref={fileRef} type="file" accept=".pdf,application/pdf" style={{ display: 'none' }} onChange={handleFile} />
              </>
          }
        </>)}

        {inputTab === 1 && (
          <>
            <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
              <input className="msds-inp" style={{ flex: 1 }} placeholder="제품명 또는 물질명…"
                value={apiQuery} onChange={e => setApiQuery(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()} />
              <button className="btn btn-primary" style={{ fontSize: 12, padding: '7px 11px', whiteSpace: 'nowrap' }}
                onClick={handleSearch} disabled={apiLoading}>{apiLoading ? '…' : '검색'}</button>
            </div>
            {detailLoading && (
              <div style={{ fontSize: 11, color: 'var(--fg-3)', marginBottom: 6 }}>⏳ 상세 정보(유해성·응급조치 등) 불러오는 중…</div>
            )}
            {apiResults.length > 0 && (
              <div className="msds-api-box">
                {apiResults[0]?._error
                  ? <div className="msds-api-row" style={{ color: '#b71c1c', cursor: 'default' }}>❌ {apiResults[0]._error}</div>
                  : apiResults[0]?._empty
                  ? <div className="msds-api-row" style={{ color: 'var(--fg-3)', cursor: 'default' }}>검색 결과가 없습니다.</div>
                  : apiResults.map((item, i) => (
                      <div key={i} className="msds-api-row"
                        onClick={async () => {
                          applyData(item);                    // 제품명·CAS 즉시 반영
                          setApiResults([]); setApiQuery(item.productName || apiQuery);
                          if (!item.chemId) return;
                          setDetailLoading(true);              // 유해성·응급조치 등 상세 절 로드
                          try {
                            const r = await fetch(`/api/msds/detail?chemId=${encodeURIComponent(item.chemId)}`);
                            const dd = await r.json();
                            if (r.ok && !dd.error) applyData({ ...dd, productName: item.productName });
                          } catch (e) { /* 상세 실패해도 제품명·CAS는 유지 */ }
                          finally { setDetailLoading(false); }
                        }}>
                        <div style={{ fontWeight: 600 }}>{item.productName}</div>
                        {item.casNo && <div style={{ fontSize: 11, color: 'var(--fg-3)' }}>CAS: {item.casNo}</div>}
                      </div>
                    ))}
              </div>
            )}
          </>
        )}

        <hr className="msds-hr" />

        <div className="msds-sec-label">그림문자 선택 <span className="msds-chip msds-chip-o">클릭</span></div>
        <div className="msds-img-panel" style={reviewHint ? { borderColor: '#e05252', boxShadow: '0 0 0 3px rgba(224,82,82,.18)' } : undefined}>
          {reviewHint && <div style={{ fontSize: 11, fontWeight: 600, color: '#c0392b', marginBottom: 7 }}>⚠ 자동 추출이 누락됐을 수 있어요. 그림문자를 확인 후 저장하세요</div>}
          <div className="msds-img-grid">
            {GHS_LIST.map(g => (
              <MsdsGhsItem key={g.id} item={g} selected={ghsSel.includes(g.id)} onToggle={toggleGhs} />
            ))}
          </div>
        </div>

        <hr className="msds-hr" />

        <div className="msds-sec-label">보호구 선택 <span className="msds-chip msds-chip-o">클릭</span></div>
        <div className="msds-img-panel" style={reviewHint ? { borderColor: '#2f6fe0', boxShadow: '0 0 0 3px rgba(47,111,224,.18)' } : undefined}>
          {reviewHint && <div style={{ fontSize: 11, fontWeight: 600, color: '#1d4ed8', marginBottom: 7 }}>⚠ 자동 추출이 누락됐을 수 있어요. 보호구를 확인 후 저장하세요</div>}
          <div className="msds-img-grid">
            {PPE_LIST.map(p => (
              <MsdsPpeItem key={p.id} item={p} selected={ppeSel.includes(p.id)} onToggle={togglePpe} />
            ))}
          </div>
        </div>
      </div>

      {/* ══ 오른쪽 미리보기 ══════════════════════════════════ */}
      <div className="msds-R">
        <div className="msds-R-hdr">
          <div style={{ fontSize: 15, fontWeight: 700 }}>칸에 마우스를 올리면 수정 버튼이 나타납니다!</div>
        </div>

        {/* ── 관리대장 저장 다이얼로그 ── */}
        {showSave && (
          <div className="modal-overlay no-print" onClick={() => setShowSave(false)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()}
              style={{ background: 'var(--bg, #fff)', borderRadius: 12, width: '100%', maxWidth: 460, padding: '20px 22px', boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
              <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>MSDS 관리대장에 저장</div>
              <div style={{ fontSize: 12.5, color: 'var(--fg-3, #667085)', marginBottom: 16 }}>
                <b>{form.productName || '(제품명 미입력)'}</b> 을(를) 선택한 사업장의 관리대장에 추가합니다.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>사업장 *
                  <div style={{ marginTop: 4, fontWeight: 400 }}>
                    <SiteSelect sites={allowedSites} value={saveSite} onChange={setSaveSite} />
                  </div>
                  {allowedSites.length === 0 && <span style={{ fontSize: 11, color: '#c0392b', fontWeight: 400 }}>담당 사업장이 없습니다. 관리자에게 문의하세요.</span>}
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>부서(팀)
                  <div style={{ marginTop: 4, fontWeight: 400 }}>
                    <input className="field-input" list="msds-save-dept-list" value={saveDept}
                      onChange={e => setSaveDept(e.target.value)}
                      placeholder="예: 미화팀, 시설팀 (직접 입력 가능)"
                      style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--line, #d5dce6)', borderRadius: 7, fontSize: 13, boxSizing: 'border-box' }} />
                    <datalist id="msds-save-dept-list">
                      {[...new Set([...MSDS_DEPTS, ...Object.values(deptMap)])].filter(Boolean).map(d => <option key={d} value={d} />)}
                    </datalist>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--fg-3, #667085)', fontWeight: 400 }}>원하는 팀명을 직접 적어도 됩니다. 한번 쓰면 이 사업장은 다음에 자동으로 채워져요.</span>
                </div>
                <label style={{ fontSize: 12.5, fontWeight: 700 }}>사용용도
                  <input className="field-input" value={saveUsage} onChange={e => setSaveUsage(e.target.value)} placeholder="예: 바닥 전용 세척제"
                    style={{ width: '100%', marginTop: 4, padding: '8px 10px', border: '1px solid var(--line, #d5dce6)', borderRadius: 7, fontSize: 13, boxSizing: 'border-box' }} />
                </label>
                <label style={{ fontSize: 12.5, fontWeight: 700 }}>사용빈도
                  <input className="field-input" value={saveFreq} onChange={e => setSaveFreq(e.target.value)} placeholder="예: 주 1회 / 일 15분"
                    style={{ width: '100%', marginTop: 4, padding: '8px 10px', border: '1px solid var(--line, #d5dce6)', borderRadius: 7, fontSize: 13, boxSizing: 'border-box' }} />
                </label>
                <label style={{ fontSize: 12.5, fontWeight: 700 }}>비고
                  <input className="field-input" value={saveNote} onChange={e => setSaveNote(e.target.value)} placeholder="예: 화장품 / 안전확인대상생활화학제품"
                    style={{ width: '100%', marginTop: 4, padding: '8px 10px', border: '1px solid var(--line, #d5dce6)', borderRadius: 7, fontSize: 13, boxSizing: 'border-box' }} />
                </label>
              </div>
              {ledgerMsg && <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 600, color: ledgerMsg.startsWith('✓') ? '#16a34a' : '#c0392b' }}>{ledgerMsg}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
                <button className="btn btn-secondary" onClick={() => setShowSave(false)}>취소</button>
                <button className="btn btn-primary" onClick={handleSaveLedger} disabled={savingLedger}
                  style={{ background: '#16a34a', borderColor: '#16a34a' }}>
                  {savingLedger ? '저장 중…' : '저장'}
                </button>
              </div>
            </div>
          </div>
        )}
        <div className="msds-otabs">
          <button className={`msds-otab${previewTab === 0 ? ' on' : ''}`} onClick={() => setPreviewTab(0)}>관리요령</button>
          <button className={`msds-otab${previewTab === 1 ? ' on' : ''}`} onClick={() => setPreviewTab(1)}>경고표지</button>
          <button className={`msds-otab${previewTab === 2 ? ' on' : ''}`} onClick={() => setPreviewTab(2)}>작업환경측정/특수검진 유해인자 분석{components.length ? ` (${components.length})` : ''}</button>
          {/* 저장·출력 버튼 — 탭과 같은 줄 오른쪽 끝 */}
          <div className="msds-otabs-actions no-print" style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="no-print" onClick={() => onNav({ name: 'msds-ledger' })}
              title="이 계정(사업장)의 MSDS 관리대장 목록으로 이동"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 999, border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              <Icon name="list" size={13} /> 관리대장 목록
            </button>
            <button className="btn btn-primary btn-sm no-print" onClick={openSave}
              style={{ background: '#16a34a', borderColor: '#16a34a' }}>
              <Icon name="check" size={13} /> 관리대장 저장
            </button>
            <PrintButton onClick={handlePrint} className="btn-sm" />
          </div>
        </div>

        {/* ── 작업환경측정 특수검진 판정 ── */}
        {previewTab === 2 && (
          <MsdsJudgePanel components={components} setComponents={setComponents}
            judgeRes={judgeRes} judging={judging} runJudge={runJudge}
            product={{ name: form.productName, manufacturer: form.companyName }} />
        )}

        {previewTab === 0 && a4Over && (
          <div className="msds-a4w">
            <span style={{ fontSize: 16, flexShrink: 0 }}>⚠️</span>
            <div><strong>A4 한 장 초과 예상</strong>. 내용이 길면 인쇄 시 2장이 될 수 있습니다.</div>
          </div>
        )}

        {/* ── 관리요령 ── */}
        {previewTab === 0 && (
          <div className="msds-print-area">
            <div className="msds-card" ref={cardRef}>
              <div className="msds-card-title">유해화학물질  작업공정별  관리요령</div>
              <table className="msds-ft">
                <colgroup>
                  <col style={{ width: 72 }} />
                  <col />
                  <col style={{ width: '20%' }} />
                </colgroup>
                <tbody>
                  {/* 제품명 */}
                  <tr>
                    <td className="msds-fl" style={{ fontSize: 13, letterSpacing: '.1em' }}>제 품 명</td>
                    <td colSpan={2} style={{ fontSize: 22, fontWeight: 900, textAlign: 'center', padding: '10px 16px' }}>
                      <MsdsInlineEdit value={form.productName} onChange={v => sf('productName', v)} placeholder="제품명을 입력하세요" rows={1} center />
                    </td>
                  </tr>
                  {/* 그림문자 헤더 */}
                  <tr>
                    <td className="msds-fh" colSpan={2}>1. 그림문자</td>
                    <td className="msds-fl" style={{ textAlign: 'center' }}>신호어</td>
                  </tr>
                  {/* 그림문자 내용 — 비어 있어도 칸 높이 유지(height=최소높이) */}
                  <tr>
                    <td colSpan={2} style={{ padding: '10px 14px', verticalAlign: 'middle', height: 82 }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        {selectedGhs.length === 0
                          ? <span className="msds-ph" style={{ color: '#bbb', fontSize: 12 }}>왼쪽에서 그림문자를 선택하세요</span>
                          : selectedGhs.map(g => <GhsPic key={g.id} id={g.id} size={62} />)}
                      </div>
                    </td>
                    <td style={{ textAlign: 'center', verticalAlign: 'middle', fontWeight: 900, fontSize: 20, letterSpacing: '.2em', height: 82 }}>
                      <MsdsInlineEdit value={form.signalWord} onChange={v => sf('signalWord', v)} isSelect center placeholder="신호어" />
                    </td>
                  </tr>
                  {/* 유해성 */}
                  <tr><td className="msds-fh" colSpan={3}>2. 유해성·위험성</td></tr>
                  <tr>
                    <td colSpan={3} style={{ padding: '8px 12px', lineHeight: 1.8, fontSize: 12 }}>
                      <MsdsInlineEdit value={form.hazard} onChange={v => sf('hazard', v)} placeholder="유해성·위험성을 입력하세요" rows={3} />
                    </td>
                  </tr>
                  {/* 취급 주의사항 */}
                  <tr><td className="msds-fh" colSpan={3}>3. 취급상의 주의사항</td></tr>
                  <tr>
                    <td className="msds-fl">취급</td>
                    <td colSpan={2} style={{ fontSize: 11.5, lineHeight: 1.8 }}>
                      <MsdsInlineEdit value={form.handling} onChange={v => sf('handling', v)} placeholder="취급 주의사항을 입력하세요" rows={3} />
                    </td>
                  </tr>
                  <tr>
                    <td className="msds-fl">저장</td>
                    <td colSpan={2} style={{ fontSize: 11.5, lineHeight: 1.8 }}>
                      <MsdsInlineEdit value={form.storage} onChange={v => sf('storage', v)} placeholder="저장 주의사항을 입력하세요" rows={2} />
                    </td>
                  </tr>
                  {/* 보호구 */}
                  <tr><td className="msds-fh" colSpan={3}>4. 적절한 보호구</td></tr>
                  <tr>
                    <td colSpan={3} style={{ padding: '12px 16px', height: 96, verticalAlign: 'middle' }}>
                      {selectedPpe.length === 0
                        ? <span className="msds-ph" style={{ color: '#bbb', fontSize: 12 }}>왼쪽에서 보호구를 선택하세요</span>
                        : <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
                            {selectedPpe.map(p => (
                              <div key={p.id} style={{ textAlign: 'center', width: 64 }}>
                                <PpePic id={p.id} size={56} />
                                <div style={{ fontSize: 11, marginTop: 4, fontWeight: 500 }}>{p.label}</div>
                              </div>
                            ))}
                          </div>}
                    </td>
                  </tr>
                  {/* 응급조치 */}
                  <tr><td className="msds-fh" colSpan={3}>5. 응급조치 요령 및 사고 시 대처방법</td></tr>
                  {EMRG.map(({ k, lb }) => (
                    <tr key={k}>
                      <td className="msds-fl" style={{ fontSize: 11.5 }}>{lb}</td>
                      <td colSpan={2} style={{ fontSize: 11.5, lineHeight: 1.8 }}>
                        <MsdsInlineEdit value={form[k]} onChange={v => sf(k, v)} placeholder="내용을 입력하세요" rows={2} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {/* 개정일자 — MSDS 마지막 개정일. 오래되면 최신본 아닐 수 있어 참고용 표기 */}
              <div style={{ textAlign: 'right', fontSize: 11, color: '#777', padding: '6px 12px 8px' }}>
                개정일자&nbsp;
                <MsdsInlineEdit value={form.revisionDate} onChange={v => sf('revisionDate', v)} placeholder="YYYY-MM-DD" rows={1} inline />
              </div>
            </div>
          </div>
        )}

        {/* ── 경고표지 ── */}
        {previewTab === 1 && (() => {
          const sz = MSDS_CAP[capSize];
          const total = Math.max(1, Math.min(200, parseInt(printCount) || 1));
          const perPage = sz.perPage;
          const cols = sz.cols;
          const pageCount = Math.ceil(total / perPage);
          // 페이지별 그룹 (각 페이지에 perPage개씩)
          const pages = Array.from({ length: pageCount }, (_, p) => {
            const start = p * perPage;
            const end = Math.min(start + perPage, total);
            return Array.from({ length: end - start }, (_, i) => start + i);
          });
          return (
          <div className="msds-print-area">
            <div className="msds-sec-label" style={{ marginBottom: 8 }}>용기 용량 선택</div>
            <div className="msds-cap-bar">
              {Object.entries(MSDS_CAP).map(([key, csz]) => (
                <button key={key} className={`msds-cap-btn${capSize === key ? ' on' : ''}`} onClick={() => setCapSize(key)}>
                  {csz.label}<br /><small>{csz.sub}</small>
                </button>
              ))}
            </div>
            {/* 인쇄 개수 입력 + 안내 */}
            <div className="msds-print-count-bar">
              <div>
                <span style={{ fontSize: 11, color: '#666', background: '#e8ecf2', padding: '3px 10px', borderRadius: 4, fontWeight: 600 }}>
                  📐 {sz.w}mm × {sz.h}mm{sz.tiny ? ' · 간소화 서식' : ''}
                </span>
              </div>
              <div className="msds-pc-input">
                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--fg-2)' }}>출력 개수</label>
                <input type="number" min={1} max={200} value={printCount}
                  onChange={e => setPrintCount(e.target.value)}
                  onBlur={e => {
                    // 비어있거나 0 이하면 1로, 200 초과면 200으로 보정
                    const n = parseInt(e.target.value);
                    if (!n || n < 1) setPrintCount('1');
                    else if (n > 200) setPrintCount('200');
                  }} />
                <span style={{ fontSize: 11, color: 'var(--fg-3)' }}>개</span>
              </div>
              <div className="msds-pc-info">
                A4 한 장에 <b style={{ color: 'var(--primary)' }}>{perPage}개</b> 배치 · 총 <b style={{ color: 'var(--primary)' }}>{pageCount}장</b> 출력
              </div>
            </div>
            {/* 페이지별 그리드 렌더 */}
            <div className="msds-label-wrap">
              {pages.map((items, p) => (
                <div key={p} className={`msds-label-page${sz.tiny ? ' fomtek-8' : ' fomtek-6'}`} data-pageno={p + 1}>
                  <div className="msds-label-grid" style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${cols}, ${sz.w * MM2PX}px)`,
                    gap: '0',   /* 폼텍 라벨지는 칸 간격 없음 (8칸·6칸 공통) */
                    justifyContent: 'center',
                  }}>
                    {items.map(idx => (
                      <div key={idx} className="msds-label-cell">{renderLabel(idx)}</div>
                    ))}
                  </div>
                  {pageCount > 1 && (
                    <div className="msds-label-page-no">{p + 1} / {pageCount}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
          );
        })()}
      </div>
    </div>
  );
};

// ── MSDS 관리대장 (사업장별 물질 목록) ──
const MsdsLedgerView = ({ onNav, currentUser, role }) => {
  const [items, setItems]     = React.useState([]);
  const [sites, setSites]     = React.useState([]);
  const [hqs, setHqs]         = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [siteFilter, setSiteFilter] = React.useState('전체');
  const [deptFilter, setDeptFilter] = React.useState('전체');   // 부서(팀) 알약 필터
  const [editItem, setEditItem] = React.useState(null);   // 목록에서 직접 수정 중인 행
  const [editForm, setEditForm] = React.useState({});
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [editMsg, setEditMsg] = React.useState('');

  const [loadErr, setLoadErr] = React.useState(false);
  const reload = React.useCallback(() => {
    setLoading(true); setLoadErr(false);
    Promise.all([
      window.WV_API.getMsdsLedger(),
      window.WV_API.getSites ? window.WV_API.getSites() : Promise.resolve([]),
      window.WV_API.getHQs ? window.WV_API.getHQs() : Promise.resolve([]),
    ]).then(([data, siteData, hqData]) => {
      setItems(Array.isArray(data) ? data : []);
      setSites(Array.isArray(siteData) ? siteData : (siteData && siteData.sites) || []);
      setHqs(Array.isArray(hqData) ? hqData : (hqData && hqData.hq) || []);
      setLoading(false);
    }).catch(() => { setLoadErr(true); setLoading(false); });
  }, []);
  React.useEffect(() => { reload(); }, [reload]);

  // 권한별 가시성: admin/safety 전체, 본사 manager/staff는 본인 본부 전체 사업장,
  // 현장계정은 담당 사업장 — 공통 권한 헬퍼(getAccessibleSiteIds)로 일원화 + 본인 작성분
  const visible = React.useMemo(() => {
    if (role === 'admin' || role === 'safety') return items;
    const allowed = new Set((window.WV_PERMS?.getAccessibleSiteIds(currentUser, sites, hqs) || []).map(String));
    return items.filter(it => (it['작성자'] === (currentUser && currentUser.name)) || allowed.has(String(it.siteId)));
  }, [items, sites, hqs, role, currentUser]);

  const siteNames = React.useMemo(() => [...new Set(visible.map(it => it['사업장명']).filter(Boolean))], [visible]);
  // 부서(팀) 매칭: '전체'=모두, '미분류'=부서 비어있음, 그 외=정확히 일치
  const matchDept = (it) => deptFilter === '전체' || (deptFilter === '미분류' ? !String(it['부서'] || '').trim() : it['부서'] === deptFilter);
  const hasUnassigned = React.useMemo(() => visible.some(it => !String(it['부서'] || '').trim()), [visible]);
  const filtered = visible.filter(it => (siteFilter === '전체' || it['사업장명'] === siteFilter) && matchDept(it));
  // 사업장 컬럼은 '전체'로 여러 사업장을 볼 때만. 사업장 계정(1곳)이나 특정 사업장 필터 시엔 제목 아래 사업장명만 표기.
  const showSiteCol = siteFilter === '전체' && siteNames.length > 1;
  const soleSite = siteFilter !== '전체' ? siteFilter : (siteNames.length === 1 ? siteNames[0] : '');
  // 부서 컬럼은 '전체' 볼 때만 표시(특정 팀 선택 시엔 제목에 팀명 표기)
  const showDeptCol = deptFilter === '전체';
  const soleDept = deptFilter !== '전체' && deptFilter !== '미분류' ? deptFilter : '';

  // 수정·삭제 가능 여부는 서버가 정해서 보낸다(it.canEdit · it.canDelete)
  const handleDelete = async (it) => {
    if (!window.confirm(`"${it['제품명']}" 항목을 관리대장에서 삭제하시겠습니까?`)) return;
    try { await window.WV_API.deleteMsdsLedger(it.id); reload(); }
    catch (e) { alert('삭제 실패: ' + (e.message || e)); }
  };

  // 목록에서 직접 수정 (연필 → 팝업)
  const openEdit = (it) => {
    setEditItem(it);
    setEditForm({
      부서: it['부서'] || '',
      제품명: it['제품명'] || '', 제조회사: it['제조회사'] || '', 개정일자: it['개정일자'] || '',
      사용용도: it['사용용도'] || '', 사용빈도: it['사용빈도'] || '',
      측정대상: it['측정대상'] || '', 특검대상: it['특검대상'] || '',
      비고: it['비고'] || '', 특별관리물질: !!it['특별관리물질'],
    });
    setEditMsg('');
  };
  const ef = (k, v) => setEditForm(p => ({ ...p, [k]: v }));
  const saveEdit = async () => {
    if (!editItem) return;
    setSavingEdit(true); setEditMsg('');
    try {
      await window.WV_API.updateMsdsLedger(editItem.id, editForm);
      setSavingEdit(false); setEditItem(null); reload();
    } catch (e) {
      setSavingEdit(false); setEditMsg('수정 실패: ' + (e.message || e));
    }
  };

  // 개정일자 3년 초과 → 갱신 필요(붉은색). 다양한 표기(2021.03.15 등) 대응.
  const staleYears = (d) => {
    if (!d) return null;
    const t = Date.parse(String(d).replace(/[.]/g, '-').replace(/[^0-9-]/g, '').replace(/-+$/, ''));
    if (isNaN(t)) return null;
    return (Date.now() - t) / (365.25 * 24 * 3600 * 1000);
  };

  const th = { padding: '9px 10px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: 'var(--fg-3)', borderBottom: '2px solid var(--line)', whiteSpace: 'nowrap' };
  const td = { padding: '9px 10px', fontSize: 12.5, borderBottom: '1px solid var(--line-2)', verticalAlign: 'top' };
  // 이동(바로가기) 버튼 — 타원형(알약) 모양으로 클릭 가능함을 명확히 (뒤로가기 버튼 제외)
  const navPill = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 999, border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' };

  return (
    <div className="content" style={{ maxWidth: 1040 }}>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .ledger-print, .ledger-print * { visibility: visible; }
          .ledger-print { position: absolute; top: 0; left: 0; width: 100%; }
          .ledger-no-print { display: none !important; }
          /* 인쇄는 반드시 검정색 — 화면용 붉은 경고색·⚠ 표지는 인쇄 시 제거 */
          .ledger-print, .ledger-print * { color: #000 !important; }
          .ledger-print td, .ledger-print th { border-color: #000 !important; }
          .ledger-warn { display: none !important; }
          .ledger-badge { background: transparent !important; color: #000 !important; border-color: #000 !important; }
        }
      `}</style>

      <div className="ledger-no-print" style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn btn-ghost btn-sm" onClick={() => onNav({ name: 'msds-generate' })}>
          <Icon name="arrow-left" size={14} /> MSDS 서식 생성으로
        </button>
        <button onClick={() => onNav({ name: 'msds-hazard-list' })} style={navPill}>
          <Icon name="list" size={14} /> 작업환경측정/특수검진 유해인자 목록표
        </button>
      </div>

      <div className="content-hd">
        <div>
          <h1 className="content-title">MSDS 관리대장</h1>
          <div className="content-sub">사업장에서 사용 중인 MSDS 물질 목록입니다. 개정일자가 3년 넘은 물질은 붉게 표시됩니다.</div>
        </div>
        <div className="ledger-no-print" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {siteNames.length > 1 && (
            <div style={{ width: 240 }}><SiteSelect sites={sitesByName(siteNames, sites)} value={siteFilter === '전체' ? '' : siteFilter} onChange={v => setSiteFilter(v || '전체')} none="사업장 전체" /></div>
          )}
          <PrintButton />
        </div>
      </div>

      {/* ── 부서(팀) 알약 버튼 — 팀별 대장 구분 ── */}
      <div className="ledger-no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14, alignItems: 'center' }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--fg-3)', marginRight: 2 }}>팀 구분</span>
        {['전체', ...MSDS_DEPTS, ...(hasUnassigned ? ['미분류'] : [])].map(d => {
          const on = deptFilter === d;
          return (
            <button key={d} onClick={() => setDeptFilter(d)}
              style={{ padding: '7px 16px', borderRadius: 999, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                border: on ? '1px solid var(--primary)' : '1px solid var(--line)',
                background: on ? 'var(--primary)' : 'var(--bg, #fff)',
                color: on ? '#fff' : 'var(--fg-2)' }}>
              {d}{d !== '전체' && <span style={{ marginLeft: 6, fontSize: 11, opacity: .85 }}>{visible.filter(it => d === '미분류' ? !String(it['부서'] || '').trim() : it['부서'] === d).length}</span>}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: 'var(--fg-3)' }}>불러오는 중…</div>
      ) : loadErr ? (
        <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--fg-3)" }}>
          <div>서버에서 목록을 불러오지 못했습니다. 자료가 지워진 것은 아닙니다.</div>
          <button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={reload}>다시 불러오기</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--fg-3)' }}>
          <Icon name="flask" size={30} />
          <div style={{ marginTop: 12 }}>저장된 MSDS 물질이 없습니다.</div>
          <div style={{ fontSize: 12.5, marginTop: 6 }}>MSDS 서식 생성 화면에서 <b>관리대장 저장</b> 버튼으로 추가하세요.</div>
          <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => onNav({ name: 'msds-generate' })}>MSDS 서식 생성으로</button>
        </div>
      ) : (
        <div className="card ledger-print" style={{ overflowX: 'auto' }}>
          <div style={{ padding: '14px 16px 4px' }}>
            <div style={{ textAlign: 'center', fontSize: 18, fontWeight: 800 }}>
              물질안전보건자료(MSDS) 관리대장
              {soleDept && <span style={{ marginLeft: 10, fontSize: 14, fontWeight: 700, padding: '2px 12px', border: '1.5px solid #333', borderRadius: 6, verticalAlign: 'middle' }}>{soleDept}</span>}
            </div>
            {soleSite && <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--fg-2)', marginTop: 2 }}>{soleSite}</div>}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640, tableLayout: 'auto' }}>
            <thead>
              <tr>
                <th style={{ ...th, width: 34 }}>구분</th>
                {showSiteCol && <th style={th}>사업장</th>}
                {showDeptCol && <th style={{ ...th, width: 70 }}>부서</th>}
                <th style={th}>제품명</th>
                <th style={th}>제조회사</th>
                <th style={th}>사용용도</th>
                <th style={th}>사용빈도</th>
                <th style={{ ...th, width: 90, whiteSpace: 'normal' }}>개정일자</th>
                <th style={{ ...th, whiteSpace: 'normal' }}>작업환경측정 / 특수건강진단 대상</th>
                <th style={th}>비고</th>
                <th style={{ ...th, width: 68 }} className="ledger-no-print"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((it, i) => {
                const yrs = staleYears(it['개정일자']);
                const stale = yrs != null && yrs > 3;
                const targets = [it['측정대상'] && `작업환경측정: ${it['측정대상']}`, it['특검대상'] && `특수건강진단: ${it['특검대상']}`].filter(Boolean).join(' / ');
                return (
                  <tr key={it.id}>
                    <td style={{ ...td, color: 'var(--fg-3)' }}>{i + 1}</td>
                    {showSiteCol && <td style={td}>{it['사업장명']}</td>}
                    {showDeptCol && <td style={td}>{String(it['부서'] || '').trim() ? it['부서'] : <span style={{ color: 'var(--fg-4)' }}>미분류</span>}</td>}
                    <td style={{ ...td, fontWeight: 600, wordBreak: 'break-word' }}>{it['제품명']}{it['특별관리물질'] && <span className="ledger-badge" style={{ marginLeft: 6, fontSize: 10, background: '#fdeeee', color: '#b42318', border: '1px solid #f3c0bd', borderRadius: 5, padding: '1px 5px' }}>특별관리</span>}</td>
                    <td style={{ ...td, wordBreak: 'break-word' }}>{it['제조회사'] || ''}</td>
                    <td style={{ ...td, wordBreak: 'break-word' }}>{it['사용용도'] || ''}</td>
                    <td style={{ ...td, wordBreak: 'break-word' }}>{it['사용빈도'] || ''}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap', color: stale ? '#c0392b' : undefined, fontWeight: stale ? 700 : undefined }}>
                      {it['개정일자'] || ''}{stale && <span className="ledger-warn" title="개정일 3년 초과, 최신본 확인 필요"> ⚠</span>}
                    </td>
                    <td style={{ ...td, fontSize: 11.5, color: 'var(--fg-2)', wordBreak: 'break-word' }}>{targets || ''}</td>
                    <td style={{ ...td, fontSize: 11.5, wordBreak: 'break-word' }}>{it['비고'] || ''}</td>
                    <td style={{ ...td }} className="ledger-no-print">
                      <div style={{ display: 'flex', gap: 2 }}>
                        {it.canEdit && <button className="btn btn-ghost btn-sm" title="수정" onClick={() => openEdit(it)} style={{ color: '#2563eb' }}><Icon name="edit" size={12} /></button>}
                        {it.canDelete && <button className="btn btn-ghost btn-sm" title="삭제" onClick={() => handleDelete(it)} style={{ color: '#dc2626' }}><Icon name="trash" size={12} /></button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div style={{ padding: '10px 16px', fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.6 }}>
            ※ 같은 종류의 제품이라도 색상별·제조사별로 MSDS 자료를 각각 별도 보관.
          </div>
        </div>
      )}

      {/* ── 관리대장 행 직접 수정 다이얼로그 ── */}
      {editItem && (() => {
        const inp = { width: '100%', marginTop: 4, padding: '8px 10px', border: '1px solid var(--line, #d5dce6)', borderRadius: 7, fontSize: 13, boxSizing: 'border-box', background: 'var(--bg, #fff)', color: 'var(--fg, #111)' };
        const lb = { fontSize: 12.5, fontWeight: 700 };
        // 컴포넌트가 아니라 '함수 호출'로 렌더 → 매 입력마다 리마운트되어 포커스 잃는 문제 방지
        const field = (k, ph) => (
          <label style={lb} key={k}>{k}
            <input className="field-input" value={editForm[k] || ''} onChange={e => ef(k, e.target.value)} placeholder={ph || ''} style={inp} />
          </label>
        );
        return (
          <div className="modal-overlay ledger-no-print" onClick={() => setEditItem(null)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
            <div onClick={e => e.stopPropagation()}
              style={{ background: 'var(--bg, #fff)', borderRadius: 12, width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto', padding: '20px 22px', boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
              <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>관리대장 항목 수정</div>
              <div style={{ fontSize: 12.5, color: 'var(--fg-3, #667085)', marginBottom: 16 }}>
                이 사업장 관리대장에 저장된 내용을 직접 수정합니다.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={{ ...lb, gridColumn: '1 / -1' }}>부서(팀)
                  <div style={{ marginTop: 4, fontWeight: 400 }}>
                    <input className="field-input" list="msds-edit-dept-list" value={editForm['부서'] || ''}
                      onChange={e => ef('부서', e.target.value)}
                      placeholder="예: 미화팀, 시설팀 (직접 입력 가능 · 비우면 미분류)"
                      style={{ width: '100%', padding: '8px 10px', border: '1px solid var(--line, #d5dce6)', borderRadius: 7, fontSize: 13, boxSizing: 'border-box' }} />
                    <datalist id="msds-edit-dept-list">
                      {MSDS_DEPTS.map(d => <option key={d} value={d} />)}
                    </datalist>
                  </div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>{field('제품명', '예: 무광 마감제')}</div>
                {field('제조회사')}
                {field('개정일자', '예: 2023.05.01')}
                {field('사용용도', '예: 바닥 전용 세척제')}
                {field('사용빈도', '예: 주 1회 / 일 15분')}
                {field('측정대상', '예: 톨루엔 등')}
                {field('특검대상', '예: 유기화합물')}
                <div style={{ gridColumn: '1 / -1' }}>{field('비고', '예: 안전확인대상생활화학제품')}</div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontSize: 13, fontWeight: 700 }}>
                <input type="checkbox" checked={!!editForm['특별관리물질']} onChange={e => ef('특별관리물질', e.target.checked)} />
                특별관리물질 포함
              </label>
              {editMsg && <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 600, color: '#c0392b' }}>{editMsg}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
                <button className="btn btn-secondary" onClick={() => setEditItem(null)}>취소</button>
                <button className="btn btn-primary" onClick={saveEdit} disabled={savingEdit}>
                  {savingEdit ? '저장 중…' : '저장'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

// ── 판정 상세 팝업 (목록표에서 제품명 클릭 시) — 저장된 판정결과 우선, 없으면 성분으로 재구성 ──
const MsdsJudgeDetailModal = ({ item, onClose }) => {
  const data = React.useMemo(() => {
    const norm = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
    let jr = null;
    try { jr = item['판정결과'] ? JSON.parse(item['판정결과']) : null; } catch (e) {}
    if (jr && Array.isArray(jr.components) && jr.components.length) {
      return {
        approx: false, judged_at: jr.judged_at || '', data_baseline: jr.data_baseline || '',
        summary: jr.summary || {}, notices: jr.notices || [],
        rows: jr.components.map(c => {
          const ko = (c.name_ko || '').trim(); const sub = ((c.name_en || c.name) || '').trim();
          return { name: ko || c.name || '', sub: (ko && sub && sub !== ko) ? sub : '',
            cas: c.cas || c.cas_raw || '', content: c.content_raw || '',
            wem: (c.wem && c.wem.result) || 'NOT_LISTED', she: !!(c.she && c.she.result === 'TARGET'),
            flags: (c.flags || []).filter(f => f !== '이름매칭(신뢰도 낮음)') };
        }),
      };
    }
    // 재구성: 저장된 성분 + 측정대상/특검대상 이름으로 추정
    let comps = []; try { comps = JSON.parse(item['성분'] || '[]'); } catch (e) {}
    const wemSet = new Set((item['측정대상'] || '').split(/[,、·/]/).map(norm).filter(Boolean));
    const sheSet = new Set((item['특검대상'] || '').split(/[,、·/]/).map(norm).filter(Boolean));
    const rows = comps.map(c => {
      const names = [c.name_ko, c.name, c.name_en].filter(Boolean);
      return { name: (c.name_ko || c.name || ''), sub: '', cas: (c.cas || c.cas_raw || ''), content: (c.content || c.content_raw || ''),
        wem: names.some(n => wemSet.has(norm(n))) ? 'TARGET' : 'NOT_LISTED', she: names.some(n => sheSet.has(norm(n))), flags: [] };
    });
    const summary = { wem_target_count: rows.filter(r => r.wem === 'TARGET').length, she_target_count: rows.filter(r => r.she).length,
      wem_below_count: 0, undetermined_count: 0, not_listed_count: rows.filter(r => r.wem !== 'TARGET').length, special_substance: !!item['특별관리물질'] };
    return { approx: true, judged_at: '', data_baseline: '', summary, notices: [], rows };
  }, [item]);

  const RL = { TARGET: '측정 대상', BELOW_THRESHOLD: '기준 미달', NOT_LISTED: '대상 아님', UNDETERMINED: '판정 불가' };
  const WS = { TARGET: ['#b42318', '#fdeeee', '#f3c0bd'], BELOW_THRESHOLD: ['#b25e09', '#fff7e6', '#f5d199'], NOT_LISTED: ['#475467', '#eef2f7', '#e0e5ec'], UNDETERMINED: ['#6941c6', '#f2eefe', '#d9ccf7'] };
  const pill = (t, fg, bg, bd) => <span style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 9px', borderRadius: 6, background: bg, color: fg, border: `1px solid ${bd}`, whiteSpace: 'nowrap' }}>{t}</span>;
  const sm = data.summary || {};
  const td = { padding: '7px 9px', borderBottom: '1px solid #eef1f5', fontSize: 12.5, verticalAlign: 'top' };
  const th = { textAlign: 'left', fontSize: 12, color: '#667085', fontWeight: 700, padding: '7px 9px', borderBottom: '2px solid #e5e9ef', whiteSpace: 'nowrap' };
  return (
    <div className="modal-overlay" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflowY: 'auto' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: 'var(--bg, #fff)', borderRadius: 12, width: '100%', maxWidth: 720, padding: '20px 22px', boxShadow: '0 20px 60px rgba(0,0,0,.3)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#98a2b3' }}>유해인자 판정{item['사업장명'] ? ' · ' + item['사업장명'] : ''}{item['부서'] ? ' · ' + item['부서'] : ''}</div>
            <div style={{ fontSize: 17, fontWeight: 800 }}>{item['제품명'] || '(제품명 없음)'}</div>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'none', fontSize: 22, cursor: 'pointer', color: 'var(--fg-3)' }}>×</button>
        </div>
        {data.approx && <div style={{ fontSize: 11.5, color: '#b25e09', background: '#fff7e6', border: '1px solid #f5d199', borderRadius: 8, padding: '6px 10px', marginBottom: 10 }}>※ 저장된 성분·대상으로 재구성한 요약입니다. 기준미달·판정불가 등 세부 구분을 정확히 보려면 해당 제품을 다시 판정·저장하세요.</div>}
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 12 }}>
          {[['측정 대상', sm.wem_target_count, '#b42318', '#fdeeee'], ['특수검진', sm.she_target_count, '#087443', '#eafaf0'], ['기준 미달', sm.wem_below_count, '#b25e09', '#fff7e6'], ['판정 불가', sm.undetermined_count, '#6941c6', '#f2eefe'], ['대상 아님', sm.not_listed_count, '#475467', '#eef2f7']].map(([l, n, fg, bg], k) => (
            <div key={k} style={{ background: bg, color: fg, borderRadius: 8, padding: '7px 14px', minWidth: 72, textAlign: 'center' }}><div style={{ fontSize: 18, fontWeight: 800 }}>{n || 0}</div><div style={{ fontSize: 11, fontWeight: 600 }}>{l}</div></div>
          ))}
        </div>
        {(sm.special_substance || sm.permit_substance) && <div style={{ padding: '8px 12px', background: '#fef3f2', border: '1px solid #f3c0bd', borderRadius: 8, color: '#b42318', fontSize: 13, marginBottom: 12 }}>⚠ {sm.special_substance ? '특별관리물질 포함' : ''}{sm.permit_substance ? ' · 허가대상물질 포함' : ''} (별도 관리·기록 의무)</div>}
        <div style={{ overflowX: 'auto', border: '1px solid #e5e9ef', borderRadius: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
            <thead><tr><th style={th}>성분명</th><th style={th}>CAS</th><th style={th}>함유량</th><th style={th}>작업환경측정</th><th style={th}>특수검진</th><th style={th}>구분</th></tr></thead>
            <tbody>
              {data.rows.length === 0 && <tr><td style={{ ...td, textAlign: 'center', color: '#98a2b3' }} colSpan={6}>저장된 성분 정보가 없습니다.</td></tr>}
              {data.rows.map((r, i) => { const [wfg, wbg, wbd] = WS[r.wem] || WS.NOT_LISTED; return (
                <tr key={i}>
                  <td style={td}><div style={{ fontWeight: 600 }}>{r.name}</div>{r.sub && <div style={{ fontSize: 11, color: '#98a2b3' }}>{r.sub}</div>}</td>
                  <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{r.cas}</td>
                  <td style={td}>{r.content}</td>
                  <td style={td}>{pill(RL[r.wem] || r.wem, wfg, wbg, wbd)}</td>
                  <td style={td}>{r.she ? pill('대상', '#087443', '#eafaf0', '#bce8cf') : null}</td>
                  <td style={td}>{r.flags.map((f, k) => <span key={k} style={{ display: 'inline-block', fontSize: 11, background: '#eef2f7', color: '#475467', borderRadius: 5, padding: '1px 6px', margin: '1px 2px 1px 0' }}>{f}</span>)}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
        {(data.judged_at || data.notices.length > 0) && (
          <ul style={{ fontSize: 11.5, color: '#667085', marginTop: 10, paddingLeft: 16, lineHeight: 1.6 }}>
            {data.notices.map((n, i) => <li key={i}>{n}</li>)}
            {data.judged_at && <li>판정일 {data.judged_at}{data.data_baseline ? ` · 법령 데이터 기준일 ${data.data_baseline}` : ''}</li>}
          </ul>
        )}
      </div>
    </div>
  );
};

// ── 유해인자(작업환경측정·특수건강진단 대상물질) 목록표 — 사업장 기준 집계 ──
// MSDS 관리대장에 저장된 측정대상/특검대상/성분을 사업장별로 모아 유해인자 종류를 한눈에 표시.
const MsdsHazardListView = ({ onNav, currentUser, role }) => {
  const [items, setItems]     = React.useState([]);
  const [sites, setSites]     = React.useState([]);
  const [hqs, setHqs]         = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [siteFilter, setSiteFilter] = React.useState('전체');
  const [detailItem, setDetailItem] = React.useState(null);   // 제품명 클릭 → 판정 상세 팝업

  const [loadErr, setLoadErr] = React.useState(false);
  const reload = React.useCallback(() => {
    setLoading(true); setLoadErr(false);
    Promise.all([
      window.WV_API.getMsdsLedger(),
      window.WV_API.getSites ? window.WV_API.getSites() : Promise.resolve([]),
      window.WV_API.getHQs ? window.WV_API.getHQs() : Promise.resolve([]),
    ]).then(([data, siteData, hqData]) => {
      setItems(Array.isArray(data) ? data : []);
      setSites(Array.isArray(siteData) ? siteData : (siteData && siteData.sites) || []);
      setHqs(Array.isArray(hqData) ? hqData : (hqData && hqData.hq) || []);
      setLoading(false);
    }).catch(() => { setLoadErr(true); setLoading(false); });
  }, []);
  React.useEffect(() => { reload(); }, [reload]);

  // 권한별 가시성: admin/safety 전체, 본사 manager/staff는 본인 본부 전체 사업장,
  // 현장계정은 담당 사업장 — 공통 권한 헬퍼(getAccessibleSiteIds)로 일원화 + 본인 작성분
  const visible = React.useMemo(() => {
    if (role === 'admin' || role === 'safety') return items;
    const allowed = new Set((window.WV_PERMS?.getAccessibleSiteIds(currentUser, sites, hqs) || []).map(String));
    return items.filter(it => (it['작성자'] === (currentUser && currentUser.name)) || allowed.has(String(it.siteId)));
  }, [items, sites, hqs, role, currentUser]);

  const siteNames = React.useMemo(() => [...new Set(visible.map(it => it['사업장명']).filter(Boolean))], [visible]);
  const filtered = visible.filter(it => siteFilter === '전체' || it['사업장명'] === siteFilter);
  const showSiteCol = siteFilter === '전체' && siteNames.length > 1;
  const soleSite = siteFilter !== '전체' ? siteFilter : (siteNames.length === 1 ? siteNames[0] : '');

  // 사업장×물질 단위로 집계 (측정대상/특검대상 문자열 파싱 + 성분 JSON에서 CAS 보강)
  const rows = React.useMemo(() => {
    const norm = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
    const map = new Map();
    filtered.forEach(it => {
      const site = it['사업장명'] || '(미지정)';
      let comps = [];
      try { comps = JSON.parse(it['성분'] || '[]'); } catch (e) {}
      // 판정결과(권위 데이터) — 측정/특검 이름이 여기 name_ko에서 왔으므로 CAS가 정확히 매칭됨
      let jrComps = [];
      try { const jr = it['판정결과'] ? JSON.parse(it['판정결과']) : null; if (jr && Array.isArray(jr.components)) jrComps = jr.components; } catch (e) {}
      const findCas = (arr, nm) => {
        const c = arr.find(c => [c.name_ko, c.name, c.name_en].some(x => x && norm(x) === norm(nm)));
        return c ? (c.cas || c.cas_raw || '') : '';
      };
      // 1) 판정결과에서 먼저 찾고, 없으면 2) 원본 성분에서 보강
      const casOf = (nm) => findCas(jrComps, nm) || findCas(comps, nm);
      const add = (nm, which) => {
        const n = String(nm || '').trim(); if (!n) return;
        const key = site + '||' + norm(n);
        if (!map.has(key)) map.set(key, { site, name: n, wem: false, she: false, cas: '', products: new Set(), prodItems: new Map(), freqs: new Set() });
        const r = map.get(key);
        r[which] = true;
        if (it['제품명']) { r.products.add(it['제품명']); if (!r.prodItems.has(it['제품명'])) r.prodItems.set(it['제품명'], it); }
        if (it['사용빈도']) r.freqs.add(String(it['사용빈도']).trim());
        if (!r.cas) r.cas = casOf(n);
      };
      (it['측정대상'] || '').split(/[,、·/]/).forEach(n => add(n, 'wem'));
      (it['특검대상'] || '').split(/[,、·/]/).forEach(n => add(n, 'she'));
    });
    return [...map.values()].sort((a, b) => a.site.localeCompare(b.site) || a.name.localeCompare(b.name));
  }, [filtered]);

  const wemCount = rows.filter(r => r.wem).length;
  const sheCount = rows.filter(r => r.she).length;

  const th = { padding: '9px 10px', textAlign: 'left', fontSize: 12, fontWeight: 700, color: 'var(--fg-3)', borderBottom: '2px solid var(--line)', whiteSpace: 'nowrap' };
  const td = { padding: '9px 10px', fontSize: 12.5, borderBottom: '1px solid var(--line-2)', verticalAlign: 'top' };
  const chip = (on, label, color) => (
    <span style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 9px', borderRadius: 6,
      background: on ? (color === 'red' ? '#fdeeee' : '#eafaf0') : 'transparent',
      color: on ? (color === 'red' ? '#b42318' : '#087443') : '#cbd2dc',
      border: `1px solid ${on ? (color === 'red' ? '#f3c0bd' : '#bce8cf') : 'transparent'}` }}>{on ? '○' : ''}</span>
  );
  // 이동(바로가기) 버튼 — 타원형(알약) 모양으로 클릭 가능함을 명확히 (뒤로가기 버튼 제외)
  const navPill = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 999, border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' };

  return (
    <div className="content" style={{ maxWidth: 1040 }}>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .hz-print, .hz-print * { visibility: visible; }
          .hz-print { position: absolute; top: 0; left: 0; width: 100%; }
          .hz-no-print { display: none !important; }
          /* 인쇄는 검정색 통일 */
          .hz-print, .hz-print * { color: #000 !important; }
          .hz-print td, .hz-print th { border-color: #000 !important; }
          .hz-badge { background: transparent !important; color: #000 !important; border-color: #000 !important; }
        }
      `}</style>

      <div className="hz-no-print" style={{ marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn btn-ghost btn-sm" onClick={() => onNav({ name: 'msds-ledger' })}>
          <Icon name="arrow-left" size={14} /> MSDS 관리대장
        </button>
        <button onClick={() => onNav({ name: 'msds-generate' })} style={navPill}>
          <Icon name="edit" size={14} /> MSDS 서식 생성
        </button>
      </div>

      <div className="content-hd">
        <div>
          <h1 className="content-title">작업환경측정/특수검진 유해인자 목록표</h1>
          <div className="content-sub">MSDS 관리대장에 저장된 물질 중 <b>작업환경측정·특수건강진단 대상 유해인자</b>를 사업장별로 모았습니다.</div>
        </div>
        <div className="hz-no-print" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {siteNames.length > 1 && (
            <div style={{ width: 240 }}><SiteSelect sites={sitesByName(siteNames, sites)} value={siteFilter === '전체' ? '' : siteFilter} onChange={v => setSiteFilter(v || '전체')} none="사업장 전체" /></div>
          )}
          <PrintButton />
        </div>
      </div>

      {/* 요약 */}
      {!loading && rows.length > 0 && (
        <div className="hz-no-print" style={{ display: 'flex', gap: 10, margin: '4px 0 14px', flexWrap: 'wrap' }}>
          <div style={{ padding: '6px 12px', background: 'var(--bg-sunk)', borderRadius: 8, fontSize: 12.5 }}>유해인자 <b>{rows.length}</b>종</div>
          <div style={{ padding: '6px 12px', background: '#fdeeee', color: '#b42318', borderRadius: 8, fontSize: 12.5, fontWeight: 600 }}>작업환경측정 대상 {wemCount}</div>
          <div style={{ padding: '6px 12px', background: '#eafaf0', color: '#087443', borderRadius: 8, fontSize: 12.5, fontWeight: 600 }}>특수건강진단 대상 {sheCount}</div>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: 'var(--fg-3)' }}>불러오는 중…</div>
      ) : loadErr ? (
        <div className="card" style={{ padding: 48, textAlign: "center", color: "var(--fg-3)" }}>
          <div>서버에서 목록을 불러오지 못했습니다. 자료가 지워진 것은 아닙니다.</div>
          <button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={reload}>다시 불러오기</button>
        </div>
      ) : rows.length === 0 ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--fg-3)' }}>
          <Icon name="flask" size={30} />
          <div style={{ marginTop: 12 }}>작업환경측정·특수건강진단 대상 유해인자가 없습니다.</div>
          <div style={{ fontSize: 12.5, marginTop: 6 }}>MSDS 서식 생성에서 성분을 판정하고 <b>관리대장 저장</b> 하면 자동으로 집계됩니다.</div>
        </div>
      ) : (
        <div className="card hz-print" style={{ overflowX: 'auto' }}>
          <div style={{ padding: '14px 16px 4px' }}>
            <div style={{ textAlign: 'center', fontSize: 18, fontWeight: 800 }}>작업환경측정·특수건강진단 대상 유해인자 목록표</div>
            {soleSite && <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--fg-2)', marginTop: 2 }}>{soleSite}</div>}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640, tableLayout: 'auto' }}>
            <thead>
              <tr>
                <th style={{ ...th, width: 34 }}>연번</th>
                {showSiteCol && <th style={th}>사업장</th>}
                <th style={th}>유해인자(물질명)</th>
                <th style={{ ...th, width: 110 }}>CAS No.</th>
                <th style={{ ...th, width: 88, textAlign: 'center' }}>작업환경측정</th>
                <th style={{ ...th, width: 88, textAlign: 'center' }}>특수건강진단</th>
                <th style={{ ...th, width: 100 }}>사용빈도</th>
                <th style={th}>관련 MSDS(제품)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.site + '||' + r.name}>
                  <td style={{ ...td, color: 'var(--fg-3)' }}>{i + 1}</td>
                  {showSiteCol && <td style={td}>{r.site}</td>}
                  <td style={{ ...td, fontWeight: 600, wordBreak: 'break-word' }}>{r.name}</td>
                  <td style={{ ...td, fontFamily: 'monospace', fontSize: 12 }}>{r.cas || ''}</td>
                  <td style={{ ...td, textAlign: 'center' }}><span className="hz-badge">{chip(r.wem, '작측', 'red')}</span></td>
                  <td style={{ ...td, textAlign: 'center' }}><span className="hz-badge">{chip(r.she, '특검', 'green')}</span></td>
                  <td style={{ ...td, fontSize: 11.5, wordBreak: 'break-word' }}>{[...r.freqs].join(' / ') || ''}</td>
                  <td style={{ ...td, fontSize: 11.5, wordBreak: 'break-word' }}>
                    {[...r.prodItems.entries()].map(([pname, pit], k) => (
                      <span key={k}>
                        {k > 0 && <span style={{ color: 'var(--fg-4)' }}>, </span>}
                        <span onClick={() => setDetailItem(pit)} title="판정 상세 보기"
                          style={{ cursor: 'pointer', color: 'var(--primary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {pname}<span className="hz-no-print" style={{ color: 'var(--fg-4)', fontWeight: 700 }}> ›</span>
                        </span>
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="hz-no-print" style={{ padding: '10px 16px', fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.6 }}>
            ※ MSDS 관리대장의 성분 판정 결과(작업환경측정·특수건강진단 대상)를 사업장 기준으로 자동 집계한 표입니다. <b>관련 MSDS(제품)명을 클릭하면 판정 상세를 바로 볼 수 있습니다.</b> 원본 수정은 관리대장에서 하세요.
          </div>
        </div>
      )}

      {detailItem && <MsdsJudgeDetailModal item={detailItem} onClose={() => setDetailItem(null)} />}
    </div>
  );
};

Object.assign(window, { MsdsGeneratorView, MsdsLedgerView, MsdsHazardListView });
