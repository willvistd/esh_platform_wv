// 윌앤비전 - 위험성평가란? (안내문) · 관리자 직접 수정 가능
//   · 위험성평가 하위메뉴 '위험성평가란?'에서 열림(nav: risk-guide)
//   · 내용은 DB(app_settings: risk_guide)에 저장 → 관리자가 '수정'으로 편집
//   · FAQ는 평소 접힘, 클릭하면 펼쳐지며 각 답변에 '근거' 발췌 표시
//   · 본문에서 **글자** 는 빨간 강조로 표시됨(관리자가 편집 시 사용)

const RG_RED = "#e8483c", RG_INK = "#191c20", RG_SUB = "#3b4149", RG_GRAY = "#6b7280";

// ── 이메일용 HTML 생성(소유자가 플랫폼에 쓴 내용 그대로 → 메일에 붙여넣을 HTML) ──
const rgEsc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rgEmBold = (txt) => rgEsc(txt).split("\n").join("<br>").replace(/\*\*([^*]+)\*\*/g, '<b style="color:#e8483c">$1</b>');
const buildGuideEmailHTML = (g) => {
  const roleTbl = (Array.isArray(g.roles) && g.roles.length)
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-top:11px;"><tbody>${g.roles.map(x => `<tr><td width="150" valign="middle" style="border:1px solid #e3e8ef;background:#f8fafc;padding:8px 10px;font-size:13px;font-weight:bold;color:#191c20;white-space:nowrap;">${rgEsc(x.role)}</td><td valign="middle" style="border:1px solid #e3e8ef;border-left:0;padding:8px 12px;font-size:13px;color:#3b4149;line-height:1.55;">${rgEsc(x.duty)}</td></tr>`).join("")}</tbody></table>`
    : "";
  const kindTh = (c) => c === "blue" ? ["#1f3a5f", "#eef3fb", "#d3e0f1"] : c === "green" ? ["#1f6b45", "#edf7f1", "#cfeadb"] : ["#a23b2a", "#fbf0ec", "#eccfc6"];
  const nl2br = (s) => rgEsc(s).split("\n").join("<br>");
  const kinds = (g.kinds || []).map(x => {
    const [head, tint, bd] = kindTh(x.c);
    const lab = `font-size:11px;font-weight:bold;color:${head};padding-bottom:3px;`;
    const field = (l, v, opt) => `<tr><td style="padding:0 18px;"><div style="${lab}">${l}</div><div style="font-size:13px;line-height:1.55;padding-bottom:13px;${opt || ""}">${v}</div></td></tr>`;
    return `<td valign="top" width="33%" style="padding:4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid #e7ebf1;border-radius:14px;overflow:hidden;"><tbody>`
      + `<tr><td style="background:${head};color:#ffffff;font-size:15px;font-weight:bold;text-align:center;padding:12px 8px;">${rgEsc(x.k)}</td></tr>`
      + `<tr><td style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>`
      + field("실시 기한", nl2br(x.when), "font-weight:bold;color:#191c20;")
      + field("평가 대상", rgEsc(x.target), `font-weight:bold;color:${head};`)
      + field("핵심 내용", nl2br(x.core), "color:#3b4149;")
      + (x.law && x.law.trim() ? `<tr><td style="color:#6b7280;font-size:11px;text-align:center;padding:9px 8px;border-top:1px solid #eef1f6;">${rgEsc(x.law)}</td></tr>` : "")
      + `</tbody></table></td>`;
  }).join("");
  const lvBg = (lvl) => lvl === "hi" ? "background:#fdecec;color:#c0392b;" : lvl === "mi" ? "background:#fff6e3;color:#a9780a;" : "background:#eaf7ee;color:#2e7d46;";
  const levels = (g.levels || []).map(lv => `<tr><td width="56" align="center" valign="middle" style="border:1px solid #e4e9f0;${lvBg(lv.lvl)}padding:10px 6px;font-size:14px;font-weight:bold;">${rgEsc(lv.k)}</td><td valign="middle" style="border:1px solid #e4e9f0;border-left:0;padding:10px 12px;font-size:13.5px;color:#3b4149;line-height:1.5;">${rgEsc(lv.t)}</td><td width="86" align="center" valign="middle" style="border:1px solid #e4e9f0;border-left:0;padding:10px 6px;font-size:12.5px;font-weight:bold;color:${lv.lvl === "lo" ? "#2e7d46" : "#c0392b"};">${rgEsc(lv.y)}</td></tr>`).join("");
  const fines = (g.fines || []).map(r => `<tr><td style="border-bottom:1px solid #e5e7eb;padding:10px 0;font-size:16px;color:#191c20;font-weight:bold;">${rgEsc(r.k)}</td><td align="right" style="border-bottom:1px solid #e5e7eb;padding:10px 0;font-size:16px;color:#e8483c;font-weight:bold;">${rgEsc(r.v)}</td></tr>`).join("");
  const faqs = (g.faqs || []).map(f => `<tr><td style="border-bottom:1px solid #e5e7eb;padding:14px 0;"><div style="font-size:16px;font-weight:bold;color:#191c20;line-height:1.6;"><span style="color:#e8483c;">Q</span>&nbsp; ${rgEsc(f.q)}</div><div style="padding-top:5px;font-size:15px;color:#3b4149;line-height:1.65;"><span style="color:#9aa1ab;font-weight:bold;">A</span>&nbsp; ${rgEmBold(f.a)}</div>${f.basis && f.basis.trim() ? `<div style="margin-top:9px;padding:9px 13px;background:#f6f8fb;border-left:3px solid #2563eb;font-size:13px;color:#334155;line-height:1.6;"><b style="color:#2563eb;">근거</b> · ${rgEsc(f.basis)}</div>` : ""}</td></tr>`).join("");
  const tl = (g.timeline || []).map(t => `<td width="25%" valign="top" style="padding:0 6px;"><div style="border-top:2px solid ${t.red ? "#e8483c" : "#191c20"};padding-top:8px;font-size:18px;font-weight:bold;color:${t.red ? "#e8483c" : "#191c20"};">${rgEsc(t.d)}</div><div style="font-size:13px;color:#6b7280;padding-top:2px;">${rgEsc(t.t)}</div><div style="font-size:12px;color:#9aa1ab;">${rgEsc(t.s)}</div></td>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tbody><tr><td align="center">
<table role="presentation" width="794" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:794px;background:#ffffff;font-family:'흥국씨앗 L','맑은 고딕','Malgun Gothic',sans-serif;"><tbody>
<tr><td height="5" style="height:5px;line-height:5px;font-size:0;background:#e8483c;">&nbsp;</td></tr>
<tr><td style="padding:40px 70px 44px;word-break:keep-all;">
<div style="font-weight:bold;color:#e8483c;font-size:15px;">${rgEsc(g.lawRef)}</div>
<div style="padding-top:10px;font-size:32px;font-weight:bold;color:#191c20;line-height:1.25;">${rgEsc(g.title)}</div>
<div style="padding-top:14px;font-size:16px;color:#3b4149;line-height:1.7;">${rgEmBold(g.definition)}</div>
${g.warning && g.warning.trim() ? `<div style="margin-top:18px;padding:16px 18px;background:#fff5f4;border:1px solid #f6c9c4;border-radius:10px;font-size:16px;color:#191c20;line-height:1.6;">${rgEmBold(g.warning)}</div>` : ""}
${kinds ? `<div style="padding:38px 0 12px;font-size:23px;font-weight:bold;color:#191c20;">위험성평가 실시 시기 한눈에 보기</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;table-layout:fixed;"><tbody><tr>${kinds}</tr></tbody></table>` : ""}
<div style="padding:40px 0 14px;font-size:23px;font-weight:bold;color:#191c20;">위험성평가, 이렇게 해요</div>
<div style="border:1px solid #eef1f6;background:#f7f9fc;border-radius:12px;padding:16px;">
<div style="font-size:15px;font-weight:bold;color:#191c20;padding-bottom:6px;">누가 하나요?</div>
<div style="font-size:14px;color:#3b4149;line-height:1.6;">${rgEmBold(g.whoIntro)}</div>
${roleTbl}
</div>
<div style="margin-top:8px;border:1px solid #eef1f6;background:#f7f9fc;border-radius:10px;padding:11px 14px;font-size:14px;color:#3b4149;line-height:1.6;"><b style="color:#1e5fcf;">시작 전</b>　${rgEmBold(g.prepText)}</div>
<div style="margin-top:8px;border:1px solid #eef1f6;background:#f7f9fc;border-radius:10px;padding:11px 14px;">
<div style="font-size:14px;color:#3b4149;line-height:1.6;"><b style="color:#1e5fcf;">평가 방법</b>　${rgEmBold(g.methodText)}</div>
</div>
<div style="padding:40px 0 14px;font-size:23px;font-weight:bold;color:#191c20;">과태료 적용 안내</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-top:1px solid #e5e7eb;"><tbody>${fines}</tbody></table>
${g.finesNote ? `<div style="padding-top:8px;font-size:13px;color:#6b7280;line-height:1.6;">${rgEsc(g.finesNote)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-top:26px;table-layout:fixed;"><tbody><tr>${tl}</tr></tbody></table>
<div style="padding:42px 0 14px;font-size:23px;font-weight:bold;color:#191c20;">자주 묻는 질문</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-top:1px solid #191c20;"><tbody>${faqs}</tbody></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-top:1px solid #e5e7eb;margin-top:34px;"><tbody><tr>
<td style="padding-top:8px;font-size:13px;color:#9aa1ab;line-height:1.5;">${rgEsc(g.footer)}</td>
<td align="right" valign="middle" style="padding-top:8px;font-size:14px;font-weight:bold;color:#191c20;white-space:nowrap;">(주)윌앤비전</td>
</tr></tbody></table>
</td></tr></tbody></table>
</td></tr></tbody></table>`;
};

// **강조** → 빨간 굵은 글씨 / 줄바꿈(\n) 반영
const rgBold = (txt) => {
  const out = [];
  String(txt == null ? "" : txt).split("\n").forEach((line, li) => {
    if (li > 0) out.push(<br key={"br" + li} />);
    line.split(/(\*\*[^*]+\*\*)/g).forEach((seg, i) => {
      if (seg.startsWith("**") && seg.endsWith("**")) out.push(<b key={li + "-" + i} style={{ color: RG_RED }}>{seg.slice(2, -2)}</b>);
      else if (seg) out.push(<React.Fragment key={li + "-" + i}>{seg}</React.Fragment>);
    });
  });
  return out;
};

const RG_DEFAULT = {
  lawRef: "산업안전보건법 제36조(위험성평가의 실시)",
  title: "위험성평가란?",
  definition: "사업장의 **유해·위험요인을 찾아내어** 그것이 부상이나 질병으로 이어질 **위험성의 크기를 판단**하고, **감소대책을 세워 실행**하는 일련의 과정입니다. 근로자가 참여해 함께 위험을 찾고, 결과를 공유·기록하는 것까지가 하나의 평가입니다.",
  warning: "**2027년 1월 1일부터** 위험성평가 위반은 **과태료**입니다. 평가를 하지 않은 경우뿐 아니라 **근로자 참여·결과 공유·기록 보존**을 빠뜨려도 과태료 대상입니다.",
  // '누가 하나요?' 소개 문장(파견 문장은 줄바꿈)
  whoIntro: "사업장 담당자가 실시하고, 현장을 잘 아는 **관리감독자와 현장 근로자**가 함께 참여합니다.\n파견 현장은 **고객사(사용사업주)가 실시**하고 당사 직원이 참여합니다.",
  // 역할별 책임 표
  roles: [
    { role: "안전보건관리책임자", duty: "위험성평가 실시를 총괄 관리" },
    { role: "안전·보건관리자", duty: "실시에 관하여 안전보건관리책임자를 보좌 및 지도·조언" },
    { role: "관리감독자", duty: "유해·위험요인 파악 및 개선조치 시행에 참여" },
    { role: "근로자", duty: "유해·위험요인 파악, 감소대책 수립에 해당 작업 근로자 참여" },
  ],
  // 시작 전 준비 / 평가 방법
  prepText: "이미 가지고 있는 자료를 모으면 쉽습니다. **물질안전보건자료(MSDS) · 작업환경측정 결과 · 건강진단 결과 · 비슷한 현장의 재해사례**를 참고하세요.",
  methodText: "우리 회사는 재해발생 **가능성(빈도)과 중대성(강도)을 곱해** 위험의 크기를 판단하는 **빈도강도법**을 씁니다. 가능성과 중대성을 각각 3, 2, 1로 매겨 곱한 값으로 위험성 수준을 정합니다.",
  levels: [
    { k: "상", t: "사고 시 사망·장애 / 매일 노출되는 경우", y: "허용 불가", lvl: "hi" },
    { k: "중", t: "사고 시 요양 필요 / 가끔 노출·아차사고가 있는 경우", y: "허용 불가", lvl: "mi" },
    { k: "하", t: "경미한 부상·질병 / 거의 노출되지 않는 경우", y: "허용 가능", lvl: "lo" },
  ],
  // 위험성평가 시기 · 종류(최초·정기·수시) — 실시 기한·평가 대상·핵심 내용·근거
  kinds: [
    { k: "① 최초평가", c: "blue",
      when: "해당 사업장에서\n첫 작업 시작 전까지",
      target: "사업장 전체",
      core: "사업장의 유해·위험 요인을 처음으로 파악·개선 (신설 사업장)\n※ 예외적으로 노동자가 없으면 관리감독자 참여 후 노동자 작업 시작 전 의견수렴",
      law: "시행규칙 제37조① · 고시 제13조" },
    { k: "② 정기평가", c: "green",
      when: "최초평가 다음 연도부터\n매년 1회 이상",
      target: "사업장 전체",
      core: "기존 결과가 여전히 유효한지, 새로운 위험은 없는지 확인 (설비 등의 노후화, 새로운 지식·경험, 기존 개선대책의 유효성 고려)",
      law: "시행규칙 제37조② · 고시 제14조" },
    { k: "③ 수시평가", c: "amber",
      when: "관련 작업을\n시작하기 전까지",
      target: "해당 작업 관련 부분",
      core: "건설물 설치·이전·변경·해체, 설비·원재료 신규 도입·변경, 정비·보수, 작업방법·절차 변경, 중대산업사고·산업재해 발생 등으로 인해 노동자의 사망·부상 및 질병 야기 가능",
      law: "시행규칙 제37조③ · 고시 제15조" },
  ],
  platformText: "부서별·사업장별로 달랐던 서식을 **2027년부터 윌앤비전 위험성평가 규정의 서식**으로 통일합니다. 규정은 사업장 기준에 맞게 수정하여 사용하시면 됩니다.",
  fines: [
    { k: "평가 실시", v: "최대 1,000만원" },
    { k: "근로자 및 근로자대표 참여", v: "최대 500만원" },
    { k: "결과 공유", v: "최대 500만원" },
    { k: "기록 보존(3년)", v: "최대 300만원" },
  ],
  finesNote: "금액은 최대치이며 항목별로 부과되고, 위반 횟수에 따라 가중됩니다.",
  timeline: [
    { d: "2026. 2. 19.", t: "법 개정 공포", s: "과태료 신설", red: false },
    { d: "2026. 6. 1.", t: "개정 법 시행", s: "제36조", red: false },
    { d: "2027. 1. 1.", t: "50명 이상 부과", s: "대상: 윌앤비전·KBCI", red: true },
    { d: "2028. 1. 1.", t: "50명 미만 부과", s: "대상: 동부캐리어·윌비모터스", red: true },
  ],
  faqs: [
    { q: "사무직 위주라 위험한 작업이 없는데도 해야 하나요?", a: "네. 업종과 직무에 관계없이 **모든 사업장이 대상**입니다. 사무실 내 넘어짐, 장시간 컴퓨터 작업, 외근 중 교통사고 등도 평가 대상입니다.", basis: "산업안전보건법 제36조제1항 · 사업주는 업무로 인한 유해·위험요인을 찾아내어 위험성의 크기를 평가하여야 한다(업종·규모 제한 없음)." },
    { q: "고객사가 이미 위험성평가를 하는 도급(용역) 사업장도 해야 하나요?", a: "네. **고객사(도급인)와 당사(수급인) 모두 실시 의무**가 있습니다. 각각 실시하거나 공동으로 실시할 수 있으며, 공동 실시할 때도 당사 직원이 참여하고 결과를 보관해야 합니다.", basis: "산업안전보건법 제63조(도급인의 안전조치) 및 사업장 위험성평가에 관한 지침(고용노동부 고시) · 도급인·수급인 각각 또는 공동 실시." },
    { q: "파견 직원만 근무하는 사업장은 따로 할 일이 없나요?", a: "실시는 고객사(사용사업주)가 하지만, **당사 직원이 평가에 참여하고 결과를 공유받았는지** 확인해 주세요.", basis: "파견근로자 보호 등에 관한 법률 제35조 · 산업안전보건법 적용 시 사용사업주를 사업주로 본다." },
    { q: "새로 개시하는 사업장은 언제 해야 하나요?", a: "해당 사업장에서 **작업을 시작하기 전까지 최초평가**를 실시하고, 이후 매년 1회 이상 정기평가를 실시합니다.", basis: "사업장 위험성평가에 관한 지침 제15조 · 최초평가(작업 시작 전)·정기평가(매년 1회 이상).", tool: "site-open-date" },
    { q: "수시평가는 어떤 경우에 하나요?", a: "설비·원재료를 새로 들이거나 바꿀 때, 작업 방법·절차가 바뀔 때, 산업재해가 발생했을 때 **관련 작업을 시작하기 전까지** 실시합니다.", basis: "사업장 위험성평가에 관한 지침 제15조(수시평가) · 설비·원재료 변경, 작업방법 변경, 산업재해 발생 등." },
    { q: "근로자 참여와 결과 공유는 어떻게 증빙하나요?", a: "플랫폼의 **위험성평가 회의록, 개선결과 사진대지, 결과 전파교육 기록**으로 남기면 됩니다. 참석자 서명이 있는 명단도 함께 보관해 주세요.", basis: "산업안전보건법 제36조제2항(근로자 참여)·제3항(결과 기록 3년 보존)." },
  ],
  footer: "근거: 산업안전보건법 제36조·제175조(2026. 2. 19. 개정) 및 같은 법 시행령 과태료 부과기준",
};

// 저장본과 기본값 병합(없는 필드는 기본값 사용)
const rgMerge = (saved) => {
  const g = { ...RG_DEFAULT, ...(saved || {}) };
  ["fines", "timeline", "faqs", "levels", "kinds"].forEach(k => { if (!Array.isArray(g[k]) || !g[k].length) g[k] = RG_DEFAULT[k]; });
  if (!Array.isArray(g.roles)) g.roles = RG_DEFAULT.roles;
  // kinds가 옛 구조(desc만)로 저장돼 있으면 새 구조(core 포함) 기본값으로 교체
  if (!g.kinds[0] || !g.kinds[0].core) g.kinds = RG_DEFAULT.kinds;
  return g;
};

// 사업장 검색 매칭(이름·담당자·개시번호, 공백/대소문자 무시)
const rgSiteName = (s) => String(s.사업장명 || s.name || "");
const rgSiteMatch = (s, term) => {
  const t = term.replace(/\s+/g, "").toLowerCase();
  if (!t) return false;
  const hay = [rgSiteName(s), s.담당자 || s.manager || "", s.openNo || "", s.altNames || ""].join(" ").replace(/\s+/g, "").toLowerCase();
  return hay.includes(t);
};

// ── 사업개시번호 찾기 위젯(FAQ 안에서 사용) ──
const SiteOpenDateLookup = () => {
  const [sites, setSites] = React.useState(null);
  const [q, setQ] = React.useState("");
  React.useEffect(() => {
    (window.WV_API.getSites ? window.WV_API.getSites() : Promise.resolve([]))
      .then(s => setSites(Array.isArray(s) ? s : [])).catch(() => setSites([]));
  }, []);
  const term = q.trim();
  const results = (!sites || !term) ? [] : sites.filter(s => rgSiteMatch(s, term)).slice(0, 10);
  return (
    <div style={{ marginTop: 12, padding: "14px 16px", background: "#eef4ff", border: "1px solid #c7dafc", borderRadius: 10 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: "#1e40af", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}><Icon name="search" size={14} /> 사업개시번호 찾기</div>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="사업장 이름을 입력하세요 (예: 생각공장당산)"
        style={{ width: "100%", border: "1px solid #c7dafc", borderRadius: 8, padding: "9px 12px", fontSize: 14, boxSizing: "border-box", background: "#fff" }} />
      {sites === null && <div style={{ fontSize: 13, color: "#64748b", marginTop: 8 }}>사업장 목록 불러오는 중…</div>}
      {term && sites && (
        results.length === 0
          ? <div style={{ fontSize: 13, color: "#64748b", marginTop: 8 }}>'{term}'에 해당하는 사업장이 없습니다.</div>
          : <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
            {results.map(s => {
              const nm = s.사업장명 || s.name || "(이름 없음)";
              const od = s.openDate, on = s.openNo;
              return (
                <div key={s.id} style={{ background: "#fff", border: "1px solid #dbe7f3", borderRadius: 8, padding: "10px 12px" }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "#191c20" }}>{nm}</div>
                  {s.altNames ? <div style={{ fontSize: 11.5, color: "#94a3b8", marginTop: 1 }}>다른 이름 · {s.altNames}</div> : null}
                  <div style={{ fontSize: 13, color: "#3b4149", marginTop: 3, display: "flex", flexWrap: "wrap", gap: "2px 14px" }}>
                    <span>사업개시번호 : {on ? <b style={{ color: "#1e40af" }}>{on}</b> : <span style={{ color: "#9aa1ab" }}>미등록</span>}</span>
                    <span style={{ color: "#6b7280" }}>개시일자 : {od || "미등록"}</span>
                  </div>
                  {od && <div style={{ fontSize: 12, color: "#6b7280", marginTop: 3 }}>→ 이 사업장은 작업 시작 전까지 최초 위험성평가를 실시하세요.</div>}
                </div>
              );
            })}
          </div>
      )}
      <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 8 }}>※ 사업개시번호와 개시일자는 사업장 관리 자료 기준입니다. 다르면 사업장 관리에서 확인·수정해 주세요.</div>
    </div>
  );
};

// 위험성평가 방법 탭 · 빈도강도법 3×3 행렬(가능성 상·중·하 × 중대성 소·중·대)
const RG_MATRIX = [
  { p: "상(3)", cells: [{ n: 3, l: "보통", v: "mi" }, { n: 6, l: "높음", v: "hi" }, { n: 9, l: "높음", v: "hi" }] },
  { p: "중(2)", cells: [{ n: 2, l: "낮음", v: "lo" }, { n: 4, l: "보통", v: "mi" }, { n: 6, l: "높음", v: "hi" }] },
  { p: "하(1)", cells: [{ n: 1, l: "낮음", v: "lo" }, { n: 2, l: "낮음", v: "lo" }, { n: 3, l: "보통", v: "mi" }] },
];
const RG_STEPS = [
  { t: "위험요인 찾기", d: "사업주와 근로자가 함께 순회점검 등을 돌며 작업 중 다칠 수 있는 위험요인을 **빠짐없이** 찾습니다." },
  { t: "위험성 크기 판단 (빈도 · 강도)", d: "사전에 정한 기준으로 **재해발생 가능성 × 재해의 중대성**을 조합해 위험의 크기를 판단합니다. (예: 3 × 3 = 9)" },
  { t: "위험요인 개선", d: "허용 가능한 위험 크기를 정하고, **높은 위험부터 순차적으로** 개선합니다." },
];
const RG_TABS = [
  { id: "overview", label: "개요" },
  { id: "method", label: "위험성평가 방법" },
  { id: "fines", label: "위험성평가 과태료" },
  { id: "faq", label: "자주 묻는 질문" },
];

let _rgCache = null;
const RiskGuideView = ({ onNav, currentUser, role, tab }) => {
  const canEdit = ["admin", "ceo", "hs_chief", "safety"].includes(role);
  const canEmailHtml = ["admin", "safety"].includes(role);   // 이메일용 HTML은 시스템 관리자·안전관리자만
  const activeTab = RG_TABS.some(t => t.id === tab) ? tab : "overview";
  const [g, setG] = React.useState(_rgCache);
  const [openFaq, setOpenFaq] = React.useState(null);   // 펼친 FAQ index
  const [editing, setEditing] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);   // 이메일 HTML 내보내기

  React.useEffect(() => {
    let alive = true;
    fetch("/api/settings/risk_guide").then(r => r.json())
      .then(d => { const v = d && d.value ? rgMerge(d.value) : RG_DEFAULT; _rgCache = v; if (alive) setG(v); })
      .catch(() => { if (alive && !g) setG(RG_DEFAULT); });
    return () => { alive = false; };
  }, []);

  if (!g) return <div className="content" style={{ maxWidth: 860, textAlign: "center", padding: "80px 0", color: "var(--fg-3)" }}>불러오는 중…</div>;

  const cellH = { border: "1px solid #dbe7f3", background: "#f1f6fb", padding: "16px 8px", fontSize: 17, fontWeight: 800, color: RG_INK, textAlign: "center", width: 96, verticalAlign: "middle", whiteSpace: "nowrap" };
  const cellB = { border: "1px solid #dbe7f3", background: "#fff", padding: "16px 20px", fontSize: 15.5, color: RG_SUB, lineHeight: 1.65, verticalAlign: "middle" };
  const h2 = { fontSize: 23, fontWeight: 800, color: RG_INK, lineHeight: 1.3, margin: "40px 0 14px" };
  const chipLab = { flex: "0 0 auto", fontSize: 12.5, fontWeight: 800, color: "#1e5fcf", background: "#eef4ff", borderRadius: 6, padding: "3px 9px", whiteSpace: "nowrap", marginTop: 1 };
  const prepBox = { display: "flex", gap: 10, alignItems: "flex-start", background: "#f7f9fc", border: "1px solid #eef1f6", borderRadius: 10, padding: "11px 14px" };
  const lvColor = (lvl) => lvl === "hi" ? { background: "#fdecec", color: "#c0392b" } : lvl === "mi" ? { background: "#fff6e3", color: "#a9780a" } : { background: "#eaf7ee", color: "#2e7d46" };
  const kindColor = (c) => c === "blue" ? { bg: "#eef4ff", bd: "#cfe0fb", fg: "#1e5fcf" } : c === "green" ? { bg: "#eef9f1", bd: "#cfeeda", fg: "#2e7d46" } : { bg: "#fff7e9", bd: "#f3e2bd", fg: "#a9780a" };
  // 최초·정기·수시 카드 테마(머리=진한 색, 캡션 띠=연한 색)
  const kindTheme = (c) => c === "blue" ? { head: "#1f3a5f", tint: "#eef3fb", bd: "#d3e0f1" } : c === "green" ? { head: "#1f6b45", tint: "#edf7f1", bd: "#cfeadb" } : { head: "#a23b2a", tint: "#fbf0ec", bd: "#eccfc6" };
  const h2top = { ...h2, marginTop: 28 };
  const fxBox = { background: "#fff", border: "1.5px solid #d7deea", borderRadius: 8, padding: "7px 13px", fontWeight: 800, fontSize: 15 };
  const fxOp = { fontSize: 18, fontWeight: 800, color: RG_GRAY };
  const goTab = (id) => onNav({ name: "risk-guide", tab: id });

  return (
    <div className="content" style={{ maxWidth: 860 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <div className="bcr" onClick={() => onNav({ name: "dashboard" })}><Icon name="arrow-left" size={14} /> 대시보드</div>
        {canEdit && (
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {canEmailHtml && <button className="btn btn-secondary btn-sm" onClick={() => setExporting(true)} title="이 내용을 메일에 붙여넣을 HTML로 복사">📧 이메일용 HTML</button>}
            <button className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}><Icon name="edit" size={13} /> 수정</button>
          </div>
        )}
      </div>
      <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden", boxShadow: "var(--shadow)" }}>
        <div style={{ height: 5, background: RG_RED }} />
        <div style={{ padding: "36px clamp(18px, 6vw, 68px) 44px", wordBreak: "keep-all" }}>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, color: RG_RED, fontSize: 15 }}>{g.lawRef}</div>
              <div style={{ marginTop: 10, fontSize: 34, fontWeight: 800, color: RG_INK, lineHeight: 1.25 }}>{g.title}</div>
            </div>
            <button className="btn btn-primary" style={{ flex: "none", whiteSpace: "nowrap" }} onClick={() => onNav({ name: "risk-assessment" })}>위험성평가 서류 작성하기 →</button>
          </div>
          {/* 정의는 탭과 무관하게 항상 표시(소유자 요청) */}
          <div style={{ marginTop: 14, fontSize: 16, color: RG_SUB, lineHeight: 1.7 }}>{rgBold(g.definition)}</div>

          {/* 탭 */}
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 20, borderBottom: "2px solid #eef1f6" }}>
            {RG_TABS.map(t => {
              const on = activeTab === t.id;
              return (
                <button key={t.id} onClick={() => goTab(t.id)}
                  style={{ appearance: "none", border: "none", background: "none", cursor: "pointer", fontFamily: "inherit",
                    fontSize: 15, fontWeight: 700, color: on ? RG_RED : RG_GRAY, padding: "11px 15px",
                    borderBottom: "3px solid " + (on ? RG_RED : "transparent"), marginBottom: -2 }}>
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* ── 개요 탭 ── */}
          {activeTab === "overview" && (<>
          {g.warning && g.warning.trim() && (
            <div style={{ marginTop: 22, padding: "16px 18px", background: "#fff5f4", border: "1px solid #f6c9c4", borderRadius: 10, fontSize: 16, color: RG_INK, lineHeight: 1.6 }}>{rgBold(g.warning)}</div>
          )}

          <div style={{ ...h2, marginTop: 28 }}>위험성평가, 이렇게 해요</div>

          {/* 누가 하나요? */}
          <div style={{ border: "1px solid #eef1f6", background: "#f7f9fc", borderRadius: 12, padding: "16px 16px 10px", marginBottom: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: RG_INK, marginBottom: 6 }}>누가 하나요?</div>
            <div style={{ fontSize: 14, color: RG_SUB, lineHeight: 1.6, marginBottom: Array.isArray(g.roles) && g.roles.length ? 10 : 0 }}>{rgBold(g.whoIntro)}</div>
            {Array.isArray(g.roles) && g.roles.length > 0 && (
              <div style={{ background: "#fff", border: "1px solid #eef1f6", borderRadius: 10, padding: "4px 14px" }}>
                {g.roles.map((x, j) => (
                  <div key={j} style={{ display: "flex", flexWrap: "wrap", gap: 14, padding: "9px 0", borderBottom: j < g.roles.length - 1 ? "1px solid #eceff4" : "none", alignItems: "baseline" }}>
                    <div style={{ flex: "0 0 140px", fontSize: 13, fontWeight: 700, color: RG_INK, lineHeight: 1.5 }}>{x.role}</div>
                    <div style={{ flex: "1 1 220px", minWidth: 0, fontSize: 13, color: RG_SUB, lineHeight: 1.55 }}>{x.duty}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 시작 전 */}
          <div style={{ ...prepBox, marginBottom: 8 }}>
            <span style={chipLab}>시작 전</span>
            <span style={{ fontSize: 14.5, color: RG_SUB, lineHeight: 1.6 }}>{rgBold(g.prepText)}</span>
          </div>

          {/* 평가 방법 */}
          <div style={prepBox}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <span style={chipLab}>평가 방법</span>
                <span style={{ fontSize: 14.5, color: RG_SUB, lineHeight: 1.6 }}>{rgBold(g.methodText)}</span>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 14, fontSize: 13.5, color: RG_GRAY }}>· 빈도강도법으로 위험의 크기를 판단하는 자세한 방법은 <a onClick={() => goTab("method")} style={{ color: "#1e5fcf", fontWeight: 700, cursor: "pointer" }}>위험성평가 방법 탭</a>에서 볼 수 있습니다.</div>

          {Array.isArray(g.kinds) && g.kinds.length > 0 && (<>
          <div style={h2}>위험성평가 실시 시기 한눈에 보기</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
            {g.kinds.map((x, i) => {
              const th = kindTheme(x.c);
              const lab = { fontSize: 11, fontWeight: 800, letterSpacing: "0.02em", color: th.head, marginBottom: 4 };
              return (
                <div key={i} style={{ border: "1px solid #e7ebf1", borderRadius: 16, overflow: "hidden", background: "#fff", boxShadow: "0 1px 3px rgba(20,30,60,.05)", display: "flex", flexDirection: "column" }}>
                  <div style={{ background: th.head, color: "#fff", fontSize: 16, fontWeight: 800, textAlign: "center", padding: "13px 10px" }}>{x.k}</div>
                  <div style={{ padding: "18px 18px 6px", flex: 1 }}>
                    <div style={{ marginBottom: 15 }}>
                      <div style={lab}>실시 기한</div>
                      <div style={{ fontSize: 13.5, lineHeight: 1.6, fontWeight: 600, color: RG_INK, whiteSpace: "pre-line" }}>{x.when}</div>
                    </div>
                    <div style={{ marginBottom: 15 }}>
                      <div style={lab}>평가 대상</div>
                      <div style={{ fontSize: 13.5, lineHeight: 1.6, fontWeight: 600, color: th.head }}>{x.target}</div>
                    </div>
                    <div style={{ marginBottom: 15 }}>
                      <div style={lab}>핵심 내용</div>
                      <div style={{ fontSize: 13.5, lineHeight: 1.6, color: RG_SUB, whiteSpace: "pre-line" }}>{x.core}</div>
                    </div>
                  </div>
                  {x.law && x.law.trim() && <div style={{ borderTop: "1px solid #eef1f6", color: RG_GRAY, fontSize: 11, textAlign: "center", padding: "9px 8px" }}>{x.law}</div>}
                </div>
              );
            })}
          </div>

          {/* 예시 타임라인 */}
          <div style={{ marginTop: 16, display: "flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 800, color: RG_INK }}>
            <span style={{ background: "#eef4ff", color: "#1e5fcf", fontSize: 11.5, fontWeight: 800, borderRadius: 6, padding: "3px 8px" }}>예시</span>
            2027년 3월 2일 처음 작업을 시작하는 사업장
          </div>
          <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
            {[
              { y: "2027년 사업 시작 연도", t: "① 최초평가", d: "3월 2일 첫 작업 전까지", c: "blue" },
              { y: "2028년", t: "② 정기평가", d: "1. 1.~12. 31. 중 1회 이상", c: "green" },
              { y: "2029년", t: "② 정기평가", d: "1. 1.~12. 31. 중 1회 이상", c: "green" },
              { y: "2030년 이후", t: "② 정기평가", d: "1. 1.~12. 31. 중 1회 이상", c: "green" },
            ].map((s, i) => {
              const th = kindTheme(s.c);
              return (
                <div key={i} style={{ border: "1px solid " + th.bd, borderRadius: 10, overflow: "hidden" }}>
                  <div style={{ background: "#f4f6fa", color: RG_SUB, fontSize: 11.5, fontWeight: 700, textAlign: "center", padding: "5px 6px" }}>{s.y}</div>
                  <div style={{ background: th.head, color: "#fff", fontSize: 13, fontWeight: 800, textAlign: "center", padding: "7px 6px" }}>{s.t}</div>
                  <div style={{ background: "#fff", color: RG_SUB, fontSize: 11.5, textAlign: "center", padding: "7px 6px", lineHeight: 1.4 }}>{s.d}</div>
                </div>
              );
            })}
          </div>
          <div style={{ marginTop: 8, display: "flex", gap: 9, alignItems: "flex-start", background: "#fff7e9", border: "1px solid #f3e2bd", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#8a6410", lineHeight: 1.55 }}>
            <b style={{ color: "#a9780a", whiteSpace: "nowrap" }}>③ 수시평가</b>
            <span>설비 도입 · 작업방법 변경 · 산업재해 발생 시마다 <b style={{ color: "#a9780a" }}>→ 관련 작업 시작 전까지</b></span>
          </div>
          <div style={{ marginTop: 12, fontSize: 12.5, color: RG_GRAY, lineHeight: 1.65 }}>
            ※ <b style={{ color: RG_SUB }}>정기평가 기준일</b> · 최초평가 다음 연도부터 매년 1월 1일~12월 31일 중 1회 이상 실시합니다. 최초평가를 실시한 해(예시의 2027년)에는 정기평가를 실시하지 않아도 됩니다.<br />
            ※ <b style={{ color: RG_SUB }}>중대재해 발생 시</b> · 원인이 된 유해·위험요인에 대해 수시평가를 하고, 사업장 전체에 대한 기존 위험성평가 결과가 여전히 유효한지 노동자와 함께 다시 점검·확인해야 합니다. (고시 제15조제3항)
          </div>
          </>)}
          </>)}

          {/* ── 위험성평가 방법 탭 ── */}
          {activeTab === "method" && (<>
          <div style={h2top}>위험성평가 방법 · 빈도강도법</div>
          <div style={{ fontSize: 15.5, color: RG_SUB, lineHeight: 1.65, marginBottom: 16 }}>
            우리 회사는 재해발생 <b style={{ color: RG_INK }}>가능성(빈도)</b> 과 <b style={{ color: RG_INK }}>중대성(강도)</b> 을 곱해 위험의 크기를 판단하는 <b style={{ color: RG_RED }}>빈도강도법</b>을 씁니다.
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", background: "#f7f9fc", border: "1px solid #eef1f6", borderRadius: 12, padding: "16px 18px", marginBottom: 18 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ ...fxBox, borderColor: "#93b4ef", color: "#1e5fcf" }}>가능성</span>
              <span style={fxOp}>×</span>
              <span style={{ ...fxBox, borderColor: "#f0b9b4", color: "#c0392b" }}>중대성</span>
              <span style={fxOp}>=</span>
              <span style={{ ...fxBox, background: RG_RED, borderColor: RG_RED, color: "#fff" }}>위험성</span>
            </div>
            <span style={{ fontSize: 13.5, color: RG_GRAY }}>예) 가능성 3 × 중대성 3 = 위험성 9</span>
          </div>

          <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginBottom: 22 }}>
            <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  <th rowSpan={2} style={{ border: "1px solid #e1e6ee", padding: "9px 12px", background: "#eef2f8", fontSize: 12, fontWeight: 700, color: "#1e5fcf" }}>가능성<br />(빈도)</th>
                  <th colSpan={3} style={{ border: "1px solid #e1e6ee", padding: "7px 12px", background: "#f6edec", fontSize: 12, fontWeight: 700, color: "#c0392b" }}>중대성(강도)</th>
                </tr>
                <tr>
                  {["소(1)", "중(2)", "대(3)"].map(s => <th key={s} style={{ border: "1px solid #e1e6ee", padding: "9px 13px", background: "#f4f6fa", fontWeight: 700 }}>{s}</th>)}
                </tr>
              </thead>
              <tbody>
                {RG_MATRIX.map((row, ri) => (
                  <tr key={ri}>
                    <th style={{ border: "1px solid #e1e6ee", padding: "9px 12px", background: "#f4f6fa", fontWeight: 700 }}>{row.p}</th>
                    {row.cells.map((c, ci) => (
                      <td key={ci} style={{ border: "1px solid #e1e6ee", padding: "8px 13px", textAlign: "center", ...lvColor(c.v) }}>
                        <b style={{ fontSize: 15 }}>{c.n}</b><br /><span style={{ fontSize: 11 }}>{c.l}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 210 }}>
              {[["6~9", "높음", "#dc2626", "#fef2f2", "즉시 개선 필요"], ["3~4", "보통", "#d97706", "#fffbeb", "단기 계획 이행"], ["1~2", "낮음", "#059669", "#f0fdf4", "현재 상태 유지"]].map(([r, l, c, bg, m]) => (
                <div key={r} style={{ display: "flex", gap: 10, alignItems: "center", background: bg, borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>
                  <b style={{ color: c, minWidth: 34 }}>{r}</b>
                  <span style={{ fontWeight: 800, color: c }}>{l}</span>
                  <span style={{ color: RG_SUB }}>{m}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 22 }}>
            {[
              { title: "빈도 (가능성)", color: "#1e5fcf", bg: "#eef2f8", rows: [["3", "빈번하게 발생하는 경우"], ["2", "가끔 발생하는 경우"], ["1", "거의 발생하지 않는 경우"]] },
              { title: "강도 (중대성)", color: "#c0392b", bg: "#f6edec", rows: [["3", "사망이나 장애가 생기는 경우"], ["2", "휴업이 필요한 경우"], ["1", "치료가 불필요한 경우"]] },
            ].map((g) => (
              <div key={g.title} style={{ flex: "1 1 260px", minWidth: 0, border: "1px solid #e1e6ee", borderRadius: 12, overflow: "hidden" }}>
                <div style={{ background: g.bg, color: g.color, fontWeight: 800, fontSize: 13.5, padding: "9px 14px" }}>{g.title}</div>
                <div style={{ padding: "6px 12px 10px" }}>
                  {g.rows.map(([n, d]) => (
                    <div key={n} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", fontSize: 13.5, color: RG_SUB }}>
                      <b style={{ flex: "none", width: 26, height: 26, borderRadius: 7, background: g.color, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>{n}</b>
                      <span>{d}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div style={{ ...h2, fontSize: 19 }}>진행 3단계</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {RG_STEPS.map((s, i) => (
              <div key={i} style={{ display: "flex", gap: 14, background: "#f7f9fc", border: "1px solid #eef1f6", borderRadius: 12, padding: "15px 16px" }}>
                <div style={{ flex: "0 0 34px", width: 34, height: 34, borderRadius: "50%", background: "#1e5fcf", color: "#fff", fontSize: 16, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: RG_INK, marginBottom: 3 }}>{s.t}</div>
                  <div style={{ fontSize: 14, color: RG_SUB, lineHeight: 1.6 }}>{rgBold(s.d)}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 18, border: "1px solid #d9e7f7", background: "#f3f8ff", borderRadius: 12, padding: "16px 18px" }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: "#1e5fcf", marginBottom: 10 }}>💡 개선 예시 · 바닥 개구부</div>
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 14 }}>
              <span style={{ background: "#fff", border: "1px solid #cdddf2", borderRadius: 8, padding: "8px 12px", lineHeight: 1.5 }}>덮개 없음<br />가능성 <b style={{ color: "#c0392b" }}>3</b> × 중대성 3 = 위험성 <b style={{ color: "#c0392b" }}>9</b></span>
              <span style={{ fontSize: 18, color: "#1e5fcf", fontWeight: 800 }}>→</span>
              <span style={{ background: "#fff", border: "1px solid #cdddf2", borderRadius: 8, padding: "8px 12px", lineHeight: 1.5 }}>덮개 설치<br />가능성 <b style={{ color: "#2e7d46" }}>1</b> × 중대성 3 = 위험성 <b style={{ color: "#2e7d46" }}>3</b></span>
            </div>
            <div style={{ fontSize: 13, color: RG_SUB, marginTop: 8, lineHeight: 1.55 }}>덮개로 재해 발생 가능성이 <b style={{ color: RG_INK }}>3 → 1</b>로 줄어 총 위험성이 <b style={{ color: RG_INK }}>9 → 3</b>이 되어, 허용 가능한 수준으로 낮아집니다.</div>
          </div>

          <div style={{ marginTop: 18, borderTop: "1px solid #eef1f6", paddingTop: 14, fontSize: 14.5, color: RG_SUB, lineHeight: 1.6 }}>위험성평가는 <b style={{ color: RG_INK }}>사업장의 모든 구성원이 참여</b>하여 실시합니다.</div>
          </>)}

          {/* ── 과태료 탭 ── */}
          {activeTab === "fines" && (<>
          <div style={h2top}>과태료 적용 안내</div>
          <table style={{ width: "100%", borderCollapse: "collapse", borderTop: "1px solid #e5e7eb" }}><tbody>
            {g.fines.map((r, i) => (
              <tr key={i}>
                <td style={{ borderBottom: "1px solid #e5e7eb", padding: "11px 0", fontSize: 16, color: RG_INK, fontWeight: 700 }}>{r.k}</td>
                <td style={{ borderBottom: "1px solid #e5e7eb", padding: "11px 0", fontSize: 16, color: RG_RED, fontWeight: 800, textAlign: "right" }}>{r.v}</td>
              </tr>
            ))}
          </tbody></table>
          {g.finesNote && <div style={{ marginTop: 8, fontSize: 13.5, color: RG_GRAY, lineHeight: 1.6 }}>{g.finesNote}</div>}

          <div style={{ display: "flex", gap: 10, marginTop: 28, flexWrap: "wrap" }}>
            {g.timeline.map((t, i) => (
              <div key={i} style={{ flex: "1 1 150px", minWidth: 140 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <span style={{ fontSize: 11, color: t.red ? RG_RED : RG_INK }}>●</span>
                  <span style={{ flex: 1, height: 1, background: "#191c20" }} />
                </div>
                <div style={{ marginTop: 8, fontSize: 18, fontWeight: 800, color: t.red ? RG_RED : RG_INK }}>{t.d}</div>
                <div style={{ fontSize: 13.5, color: RG_GRAY, marginTop: 2 }}>{t.t}</div>
                <div style={{ fontSize: 12.5, color: "#9aa1ab" }}>{t.s}</div>
              </div>
            ))}
          </div>
          </>)}

          {/* ── 자주 묻는 질문 탭 ── */}
          {activeTab === "faq" && (<>
          <div style={h2top}>자주 묻는 질문</div>
          <div style={{ fontSize: 12.5, color: RG_GRAY, marginBottom: 6 }}>질문을 누르면 답변과 근거가 펼쳐집니다.</div>
          <div style={{ borderTop: "1px solid #191c20" }}>
            {g.faqs.map((f, i) => {
              const open = openFaq === i;
              return (
                <div key={i} style={{ borderBottom: "1px solid #e5e7eb" }}>
                  <div onClick={() => setOpenFaq(open ? null : i)} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "15px 0", cursor: "pointer" }}>
                    <span style={{ fontSize: 16, fontWeight: 800, color: RG_RED, flexShrink: 0 }}>Q</span>
                    <span style={{ flex: 1, fontSize: 16.5, fontWeight: 700, color: RG_INK, lineHeight: 1.6 }}>{f.q}</span>
                    <span style={{ flexShrink: 0, color: "#9aa1ab", transform: open ? "rotate(180deg)" : "none", transition: "transform .15s", marginTop: 2 }}>▾</span>
                  </div>
                  {open && (
                    <div style={{ padding: "0 0 16px 30px" }}>
                      <div style={{ display: "flex", gap: 10 }}>
                        <span style={{ fontSize: 15, fontWeight: 800, color: "#9aa1ab", flexShrink: 0 }}>A</span>
                        <span style={{ fontSize: 15.5, color: RG_SUB, lineHeight: 1.65 }}>{rgBold(f.a)}</span>
                      </div>
                      {f.basis && f.basis.trim() && (
                        <div style={{ marginTop: 10, marginLeft: 20, padding: "10px 14px", background: "#f6f8fb", borderLeft: "3px solid #2563eb", borderRadius: "0 8px 8px 0", fontSize: 13.5, color: "#334155", lineHeight: 1.6 }}>
                          <b style={{ color: "#2563eb" }}>근거</b> · {f.basis}
                        </div>
                      )}
                      {f.tool === "site-open-date" && <SiteOpenDateLookup />}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </>)}

          <div style={{ marginTop: 34, paddingTop: 10, borderTop: "1px solid #e5e7eb", fontSize: 12.5, color: "#9aa1ab", lineHeight: 1.5 }}>{g.footer}</div>
        </div>
      </div>

      {editing && <RiskGuideEditor initial={g} onClose={() => setEditing(false)} onSaved={(ng) => { _rgCache = ng; setG(ng); setEditing(false); }} />}
      {exporting && canEmailHtml && <RiskGuideExport html={buildGuideEmailHTML(g)} onClose={() => setExporting(false)} />}
    </div>
  );
};

// ── 이메일용 HTML 내보내기 모달(복사) ──
const RiskGuideExport = ({ html, onClose }) => {
  const ref = React.useRef(null);
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(html); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch (e) {
      try { if (ref.current) { ref.current.select(); document.execCommand("copy"); setCopied(true); setTimeout(() => setCopied(false), 2000); } } catch (_) {}
    }
  };
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 720, width: "95%", maxHeight: "88vh", display: "flex", flexDirection: "column" }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>이메일용 HTML</h2>
          <button onClick={onClose} style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "var(--fg-3)" }}>×</button>
        </div>
        <div style={{ padding: "0 20px 10px", overflowY: "auto", flex: 1 }}>
          <div style={{ fontSize: 13, color: "var(--fg-2)", background: "var(--bg-sunk)", borderRadius: 8, padding: "10px 12px", margin: "4px 0 10px", lineHeight: 1.65 }}>
            지금 이 페이지 내용 그대로를 <b>메일에 붙여넣을 HTML</b>로 만들었습니다. 아래 <b>「복사」</b>를 누르고, 메일 작성창의 <b>HTML(원본) 모드</b>에 붙여넣으세요.
          </div>
          <textarea ref={ref} readOnly value={html} onFocus={e => e.target.select()}
            style={{ width: "100%", height: 300, boxSizing: "border-box", border: "1px solid var(--line)", borderRadius: 8, padding: 10, fontSize: 12, fontFamily: "monospace", lineHeight: 1.5, resize: "vertical", color: "var(--fg)" }} />
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", padding: "12px 20px", borderTop: "1px solid var(--line)" }}>
          <button className="btn btn-secondary" onClick={onClose}>닫기</button>
          <button className="btn btn-primary" onClick={copy}>{copied ? "✓ 복사됨" : "복사"}</button>
        </div>
      </div>
    </div>
  );
};

// ── 관리자 편집 모달 ──
const RiskGuideEditor = ({ initial, onClose, onSaved }) => {
  const [d, setD] = React.useState(() => JSON.parse(JSON.stringify(initial)));
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState("");
  const set = (k, v) => setD(p => ({ ...p, [k]: v }));
  const setArr = (k, i, field, v) => setD(p => { const a = [...p[k]]; a[i] = { ...a[i], [field]: v }; return { ...p, [k]: a }; });
  const addRow = (k, row) => setD(p => ({ ...p, [k]: [...p[k], row] }));
  const delRow = (k, i) => setD(p => ({ ...p, [k]: p[k].filter((_, j) => j !== i) }));
  const moveRow = (k, i, dir) => setD(p => { const a = [...p[k]]; const j = i + dir; if (j < 0 || j >= a.length) return p; [a[i], a[j]] = [a[j], a[i]]; return { ...p, [k]: a }; });

  const save = async () => {
    setSaving(true); setErr("");
    try {
      const res = await fetch("/api/settings/risk_guide", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: d }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body && body.error ? "서버 오류: " + body.error : "저장 실패(" + res.status + ")"));
      onSaved(d);
    } catch (e) { setErr(e.message || "저장 실패"); setSaving(false); }
  };

  const lbl = { fontSize: 12, fontWeight: 700, color: "var(--fg-3)", display: "block", margin: "12px 0 4px" };
  const inp = { width: "100%", border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box" };
  const ta = { ...inp, lineHeight: 1.6, resize: "vertical" };
  const secH = { fontSize: 15, fontWeight: 800, color: "var(--fg)", margin: "22px 0 2px", paddingTop: 14, borderTop: "1px solid var(--line)" };
  const delBtn = { color: "#b91c1c", border: "1px solid #fecaca", background: "#fff", borderRadius: 6, fontSize: 12, padding: "3px 8px", cursor: "pointer" };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 720, width: "95%", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>위험성평가란? 내용 수정</h2>
          <button onClick={onClose} style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "var(--fg-3)" }}>×</button>
        </div>
        <div style={{ padding: "0 20px 10px", overflowY: "auto", flex: 1 }}>
          <div style={{ fontSize: 12.5, color: "#92400e", background: "#fffbeb", borderRadius: 8, padding: "8px 12px", margin: "4px 0 10px", lineHeight: 1.6 }}>
            글자를 <b>**별표**</b>로 감싸면 <b style={{ color: "#e8483c" }}>빨간 강조</b>로 표시됩니다. 줄바꿈은 엔터로 됩니다.
          </div>

          <label style={lbl}>윗줄(법 조항)</label><input style={inp} value={d.lawRef} onChange={e => set("lawRef", e.target.value)} />
          <label style={lbl}>제목</label><input style={inp} value={d.title} onChange={e => set("title", e.target.value)} />
          <label style={lbl}>정의 설명</label><textarea style={ta} rows={4} value={d.definition} onChange={e => set("definition", e.target.value)} />
          <label style={lbl}>경고 박스(비우면 숨김)</label><textarea style={ta} rows={3} value={d.warning} onChange={e => set("warning", e.target.value)} />

          <div style={secH}>위험성평가, 이렇게 해요</div>
          <label style={lbl}>누가 하나요? 소개 문장(줄바꿈은 엔터)</label><textarea style={ta} rows={3} value={d.whoIntro} onChange={e => set("whoIntro", e.target.value)} />

          <div style={{ ...lbl, marginTop: 16, fontWeight: 800, color: "var(--fg-2)" }}>역할별 책임 표</div>
          {(d.roles || []).map((x, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "flex-start" }}>
              <input style={{ ...inp, width: 150, flexShrink: 0 }} value={x.role} onChange={e => setArr("roles", i, "role", e.target.value)} placeholder="역할" />
              <textarea style={{ ...ta, flex: 1 }} rows={2} value={x.duty} onChange={e => setArr("roles", i, "duty", e.target.value)} placeholder="책임 내용" />
              <button style={delBtn} onClick={() => delRow("roles", i)}>삭제</button>
            </div>
          ))}
          <button className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={() => addRow("roles", { role: "", duty: "" })}>＋ 역할 추가</button>

          <label style={lbl}>시작 전</label><textarea style={ta} rows={2} value={d.prepText} onChange={e => set("prepText", e.target.value)} />
          <label style={lbl}>평가 방법</label><textarea style={ta} rows={2} value={d.methodText} onChange={e => set("methodText", e.target.value)} />
          <div style={{ ...lbl, marginTop: 16, fontWeight: 800, color: "var(--fg-2)" }}>상·중·하 판단표</div>
          {(d.levels || []).map((lv, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
              <input style={{ ...inp, width: 54, flexShrink: 0 }} value={lv.k} onChange={e => setArr("levels", i, "k", e.target.value)} placeholder="상" />
              <textarea style={{ ...ta, flex: 1, minWidth: 160 }} rows={2} value={lv.t} onChange={e => setArr("levels", i, "t", e.target.value)} placeholder="설명" />
              <input style={{ ...inp, width: 90 }} value={lv.y} onChange={e => setArr("levels", i, "y", e.target.value)} placeholder="허용 여부" />
              <select style={{ ...inp, width: 100 }} value={lv.lvl} onChange={e => setArr("levels", i, "lvl", e.target.value)}>
                <option value="hi">빨강(상)</option>
                <option value="mi">노랑(중)</option>
                <option value="lo">초록(하)</option>
              </select>
              <button style={delBtn} onClick={() => delRow("levels", i)}>삭제</button>
            </div>
          ))}
          <button className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={() => addRow("levels", { k: "", t: "", y: "", lvl: "mi" })}>＋ 줄 추가</button>

          <div style={{ ...lbl, marginTop: 16, fontWeight: 800, color: "var(--fg-2)" }}>위험성평가 실시 시기(최초·정기·수시) · 줄바꿈은 엔터</div>
          {(d.kinds || []).map((x, i) => (
            <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 10, marginTop: 8 }}>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <input style={{ ...inp, width: 120 }} value={x.k} onChange={e => setArr("kinds", i, "k", e.target.value)} placeholder="① 최초평가" />
                <select style={{ ...inp, width: 86 }} value={x.c} onChange={e => setArr("kinds", i, "c", e.target.value)}>
                  <option value="blue">파랑</option>
                  <option value="green">초록</option>
                  <option value="amber">빨강</option>
                </select>
                <button style={{ ...delBtn, marginLeft: "auto" }} onClick={() => delRow("kinds", i)}>삭제</button>
              </div>
              <label style={lbl}>실시 기한</label><textarea style={ta} rows={2} value={x.when} onChange={e => setArr("kinds", i, "when", e.target.value)} />
              <label style={lbl}>평가 대상</label><input style={inp} value={x.target} onChange={e => setArr("kinds", i, "target", e.target.value)} />
              <label style={lbl}>핵심 내용</label><textarea style={ta} rows={3} value={x.core} onChange={e => setArr("kinds", i, "core", e.target.value)} />
              <label style={lbl}>근거(법 조항)</label><input style={inp} value={x.law} onChange={e => setArr("kinds", i, "law", e.target.value)} />
            </div>
          ))}
          <button className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={() => addRow("kinds", { k: "", when: "", target: "", core: "", law: "", c: "blue" })}>＋ 줄 추가</button>
          <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 6 }}>※ 아래 예시 타임라인·주석(정기평가 기준일·중대재해 발생 시)은 고정 안내입니다.</div>

          <div style={secH}>위험성평가서 작성하기</div>
          <textarea style={ta} rows={2} value={d.platformText} onChange={e => set("platformText", e.target.value)} />

          <div style={secH}>과태료 적용 안내</div>
          {d.fines.map((r, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <input style={{ ...inp, flex: 1 }} value={r.k} onChange={e => setArr("fines", i, "k", e.target.value)} />
              <input style={{ ...inp, width: 150 }} value={r.v} onChange={e => setArr("fines", i, "v", e.target.value)} />
              <button style={delBtn} onClick={() => delRow("fines", i)}>삭제</button>
            </div>
          ))}
          <button className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={() => addRow("fines", { k: "", v: "" })}>＋ 줄 추가</button>
          <label style={lbl}>아래 안내 문구</label><input style={inp} value={d.finesNote} onChange={e => set("finesNote", e.target.value)} />

          <div style={secH}>개정 타임라인</div>
          {d.timeline.map((t, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input style={{ ...inp, width: 110 }} value={t.d} onChange={e => setArr("timeline", i, "d", e.target.value)} placeholder="날짜" />
              <input style={{ ...inp, width: 120 }} value={t.t} onChange={e => setArr("timeline", i, "t", e.target.value)} placeholder="제목" />
              <input style={{ ...inp, flex: 1, minWidth: 100 }} value={t.s} onChange={e => setArr("timeline", i, "s", e.target.value)} placeholder="설명" />
              <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 3 }}><input type="checkbox" checked={!!t.red} onChange={e => setArr("timeline", i, "red", e.target.checked)} /> 빨강</label>
              <button style={delBtn} onClick={() => delRow("timeline", i)}>삭제</button>
            </div>
          ))}
          <button className="btn btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={() => addRow("timeline", { d: "", t: "", s: "", red: false })}>＋ 줄 추가</button>

          <div style={secH}>자주 묻는 질문</div>
          {d.faqs.map((f, i) => (
            <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 10, marginTop: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-3)" }}>질문 {i + 1}</span>
                  <button style={{ ...delBtn, color: i > 0 ? "var(--primary)" : "var(--fg-4)", cursor: i > 0 ? "pointer" : "default" }} disabled={i === 0} onClick={() => moveRow("faqs", i, -1)}>▲</button>
                  <button style={{ ...delBtn, color: i < d.faqs.length - 1 ? "var(--primary)" : "var(--fg-4)", cursor: i < d.faqs.length - 1 ? "pointer" : "default" }} disabled={i === d.faqs.length - 1} onClick={() => moveRow("faqs", i, 1)}>▼</button>
                </div>
                <button style={delBtn} onClick={() => delRow("faqs", i)}>삭제</button>
              </div>
              <label style={lbl}>질문(Q)</label><input style={inp} value={f.q} onChange={e => setArr("faqs", i, "q", e.target.value)} />
              <label style={lbl}>답변(A)</label><textarea style={ta} rows={3} value={f.a} onChange={e => setArr("faqs", i, "a", e.target.value)} />
              <label style={lbl}>근거</label><textarea style={ta} rows={2} value={f.basis} onChange={e => setArr("faqs", i, "basis", e.target.value)} />
              <label style={{ fontSize: 12.5, display: "flex", alignItems: "center", gap: 6, marginTop: 10, color: "var(--fg-2)" }}>
                <input type="checkbox" checked={f.tool === "site-open-date"} onChange={e => setArr("faqs", i, "tool", e.target.checked ? "site-open-date" : "")} />
                이 질문에 <b>‘사업개시번호 찾기’</b> 기능 넣기
              </label>
            </div>
          ))}
          <button className="btn btn-secondary btn-sm" style={{ marginTop: 10 }} onClick={() => addRow("faqs", { q: "", a: "", basis: "" })}>＋ 질문 추가</button>

          <div style={secH}>맨 아래 근거 표기</div>
          <textarea style={ta} rows={2} value={d.footer} onChange={e => set("footer", e.target.value)} />

          {err && <div style={{ color: "#b91c1c", fontSize: 13, marginTop: 10 }}>{err}</div>}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", padding: "12px 20px", borderTop: "1px solid var(--line)" }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>취소</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "저장 중…" : "저장"}</button>
        </div>
      </div>
    </div>
  );
};

// ── 사업개시번호 찾기 (전용 페이지) ──
//   사업장관리 메뉴 '사업개시번호 찾기'(nav: site-opendate)
//   · 기본으로 전체 사업장 표시 + 이름·담당자·개시번호로 검색
const SiteOpenDateView = ({ onNav }) => {
  const [sites, setSites] = React.useState(null);
  const [q, setQ] = React.useState("");
  const [err, setErr] = React.useState("");
  React.useEffect(() => {
    (window.WV_API.getSites ? window.WV_API.getSites() : Promise.resolve([]))
      .then(s => setSites(Array.isArray(s) ? s : []))
      .catch(e => { setErr("사업장 목록을 불러오지 못했습니다."); setSites([]); });
  }, []);
  const term = q.trim();
  const list = React.useMemo(() => {
    if (!sites) return [];
    const base = term ? sites.filter(s => rgSiteMatch(s, term)) : sites;
    return [...base].sort((a, b) => rgSiteName(a).localeCompare(rgSiteName(b), "ko"));
  }, [sites, term]);
  const withNo = sites ? sites.filter(s => s.openNo).length : 0;

  const th = { textAlign: "left", fontSize: 12.5, fontWeight: 700, color: "var(--fg-3)", padding: "9px 12px", borderBottom: "2px solid var(--line)", whiteSpace: "nowrap", background: "var(--bg-sunk)" };
  const td = { fontSize: 14, color: "var(--fg)", padding: "10px 12px", borderBottom: "1px solid var(--line)", verticalAlign: "middle" };

  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <div className="bcr" onClick={() => onNav({ name: "dashboard" })}><Icon name="arrow-left" size={14} /> 대시보드</div>
      <div className="content-hd">
        <div>
          <h1 className="content-title">사업개시번호 찾기</h1>
          <div className="content-sub">사업장의 <b>사업개시번호</b>와 <b>개시일자(사업 성립일)</b>를 확인합니다. 신규 사업장은 작업 시작 전까지 최초 위험성평가를 실시해야 합니다.</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="사업장 이름(다른 이름 포함) · 담당자 · 개시번호로 검색"
          style={{ flex: "1 1 260px", minWidth: 200, border: "1px solid var(--line)", borderRadius: 8, padding: "10px 13px", fontSize: 14, background: "var(--bg-elev)", color: "var(--fg)", boxSizing: "border-box" }} />
        <span className="meta" style={{ fontSize: 12.5 }}>{sites === null ? "불러오는 중…" : `${list.length}건 표시 · 개시번호 등록 ${withNo}곳`}</span>
      </div>

      {err && <div style={{ background: "#fef2f2", color: "#b91c1c", padding: "8px 12px", borderRadius: 8, fontSize: 13, marginBottom: 12 }}>{err}</div>}

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ overflowX: "auto", maxHeight: "68vh", overflowY: "auto" }}>
          <style>{`.sod-tb{width:100%;border-collapse:collapse;min-width:620px} @media (max-width:640px){.sod-tb{min-width:0} .sod-tb .sod-mg{display:none}}`}</style>
          <table className="sod-tb">
            <thead><tr>
              <th style={{ ...th, position: "sticky", top: 0 }}>사업장</th>
              <th className="sod-mg" style={{ ...th, position: "sticky", top: 0 }}>담당자</th>
              <th style={{ ...th, position: "sticky", top: 0 }}>사업개시번호</th>
              <th style={{ ...th, position: "sticky", top: 0 }}>개시일자</th>
            </tr></thead>
            <tbody>
              {sites === null ? (
                <tr><td style={{ ...td, textAlign: "center", color: "var(--fg-3)" }} colSpan={4}>불러오는 중…</td></tr>
              ) : list.length === 0 ? (
                <tr><td style={{ ...td, textAlign: "center", color: "var(--fg-3)", padding: 28 }} colSpan={4}>{term ? `'${term}'에 해당하는 사업장이 없습니다.` : "사업장이 없습니다."}</td></tr>
              ) : list.map(s => (
                <tr key={s.id}>
                  <td style={{ ...td, fontWeight: 600 }}>{rgSiteName(s) || "(이름 없음)"}{s.altNames ? <div style={{ fontSize: 11.5, fontWeight: 400, color: "var(--fg-4)", marginTop: 2 }}>다른 이름 · {s.altNames}</div> : null}</td>
                  <td className="sod-mg" style={{ ...td, whiteSpace: "nowrap", color: "var(--fg-2)" }}>{s.담당자 || s.manager || "-"}</td>
                  <td style={{ ...td, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{s.openNo ? <b style={{ color: "#1e40af" }}>{s.openNo}</b> : <span style={{ color: "var(--fg-4)" }}>미등록</span>}</td>
                  <td style={{ ...td, whiteSpace: "nowrap", color: "var(--fg-2)" }}>{s.openDate || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div style={{ fontSize: 12, color: "var(--fg-4)", marginTop: 10, lineHeight: 1.6 }}>
        ※ 사업개시번호와 개시일자는 사업장 관리 자료 기준입니다. 값이 다르거나 비어 있으면 <b>사업장 관리</b>에서 확인·수정해 주세요.
      </div>
    </div>
  );
};

// ── 사업장 산업재해 현황 조회 (안내 화면) ──
//   사업장관리 메뉴(nav: accident-rate). 산업안전포털에서 산업재해율을 조회하는 방법 안내 + 바로가기 + 번호 찾기
//   ⚠ 소유자가 준 화면 캡처에는 실제 번호·대표자·주소가 있어 그대로 싣지 않고, 입력 화면을 그림으로 그려 보여준다.
const AR_URL = "https://portal.kosha.or.kr/business-apply-search/issuance/accident-rate/info";
const AR_PATH = ["산업안전포털", "사업자 공인인증서 로그인", "사업신청·조회", "문서 발급·조회", "사업장 산업재해 현황 조회"];
const ArCopy = ({ value, label }) => {
  const [done, setDone] = React.useState("");
  const num = String(value || "").replace(/[^0-9]/g, "");
  if (!num) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(num); setDone("복사됨"); } catch (e) { setDone("복사 안 됨"); }
    setTimeout(() => setDone(""), 1800);
  };
  return <button type="button" className="btn btn-secondary btn-sm" onClick={copy} aria-label={label + " 복사"}>{done || "복사"}</button>;
};
const ArNumberFinder = () => {
  const [sites, setSites] = React.useState(null);
  const [failed, setFailed] = React.useState(false);
  const [q, setQ] = React.useState("");
  const load = () => {
    setFailed(false); setSites(null);
    window.WV_API.getSites().then(s => setSites(Array.isArray(s) ? s : [])).catch(() => setFailed(true));
  };
  React.useEffect(load, []);
  const term = q.trim();
  const found = (!sites || !term) ? [] : sites.filter(s => rgSiteMatch(s, term));
  const row = { display: "flex", alignItems: "center", gap: "2px 8px", flexWrap: "wrap", fontSize: 14, color: RG_SUB, minHeight: 32, padding: "4px 0" };
  const no = (label, v) => (
    <div style={row}><span style={{ width: 104, flex: "none", color: RG_GRAY }}>{label}</span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>{v ? <b style={{ color: RG_INK, fontVariantNumeric: "tabular-nums" }}>{v}</b> : <span style={{ color: RG_GRAY }}>등록되지 않음</span>}<ArCopy value={v} label={label} /></span></div>
  );
  return (
    <div className="ar-wide" style={{ marginTop: 14, padding: "14px 16px", background: "#eef4ff", border: "1px solid #c7dafc", borderRadius: 10 }}>
      <label htmlFor="ar-q" style={{ display: "block", fontSize: 14, fontWeight: 800, color: "#1e40af", marginBottom: 8 }}>내 사업장 번호 찾기</label>
      <input id="ar-q" value={q} onChange={e => setQ(e.target.value)} placeholder="사업장 이름을 입력하세요"
        style={{ width: "100%", border: "1px solid #c7dafc", borderRadius: 8, padding: "10px 12px", fontSize: 14, boxSizing: "border-box", background: "#fff", color: RG_INK }} />
      {failed && <div role="alert" style={{ fontSize: 13.5, color: "#b91c1c", marginTop: 8 }}>사업장 목록을 불러오지 못했습니다. <button type="button" className="btn btn-secondary btn-sm" onClick={load}>다시 불러오기</button></div>}
      {!failed && !sites && <div style={{ fontSize: 13, color: RG_GRAY, marginTop: 8 }}>사업장 목록을 불러오는 중입니다.</div>}
      {sites && term && !found.length && <div style={{ fontSize: 13.5, color: RG_SUB, marginTop: 8 }}>볼 수 있는 사업장 중에 '{term}'이(가) 없습니다.</div>}
      {found.slice(0, 10).map(s => (
        <div key={s.id} style={{ background: "#fff", border: "1px solid #dbe7f3", borderRadius: 8, padding: "10px 12px", marginTop: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 14.5, color: RG_INK, marginBottom: 4 }}>{rgSiteName(s)}</div>
          {no("사업장관리번호", s.mgmtNo)}
          {no("사업개시번호", s.openNo)}
          <div style={{ ...row, alignItems: "flex-start", paddingTop: 6 }}><span style={{ width: 104, flex: "none", color: RG_GRAY }}>주소</span><span style={{ flex: "1 1 180px", minWidth: 0 }}>{s.address || "등록되지 않음"}</span></div>
        </div>
      ))}
      {found.length > 10 && <div style={{ fontSize: 13, color: RG_GRAY, marginTop: 8 }}>{found.length}곳 중 10곳만 보입니다. 이름을 더 자세히 적어 주세요.</div>}
      <div style={{ fontSize: 13, color: RG_SUB, marginTop: 10, lineHeight: 1.6 }}>복사하면 '-' 없이 숫자만 복사됩니다. 번호가 등록되지 않았으면 사업장 정보 관리에서 확인해 주세요.</div>
    </div>
  );
};
// 포털 입력 화면 그림(실제 값은 넣지 않음)
const ArField = ({ label, value, hot, select }) => (
  <div style={{ minWidth: 0, padding: 8, borderRadius: 8, border: hot ? "2.5px solid " + RG_RED : "2.5px solid transparent" }}>
    <div style={{ fontSize: 13, fontWeight: 700, color: RG_INK, marginBottom: 5 }}>{label}</div>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 6, border: "1px solid #aeb6c2", borderRadius: 6, padding: "8px 10px", fontSize: 13, background: "#fff", color: hot ? RG_INK : RG_GRAY, fontWeight: hot ? 700 : 400 }}><span>{value}</span>{select && <span aria-hidden="true">▾</span>}</div>
  </div>
);
const AccidentRateGuideView = ({ onNav }) => {
  const steps = [
    { t: "산업안전포털에 들어갑니다", b: <a href={AR_URL} target="_blank" rel="noopener noreferrer" style={{ color: "#1e5fcf", fontWeight: 700, overflowWrap: "anywhere" }}>산업재해율 조회 신청 화면 바로 열기</a> },
    { t: "사업자 공인인증서로 로그인하고 신청 화면으로 갑니다", b: (
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 8px", alignItems: "center" }}>
        {AR_PATH.map((p, i) => <React.Fragment key={p}>{i > 0 && <span aria-hidden="true" style={{ color: RG_GRAY }}>→</span>}<span style={{ background: "#f1f6fb", border: "1px solid #dbe7f3", borderRadius: 6, padding: "4px 9px", fontSize: 13.5, color: RG_INK }}>{p}</span></React.Fragment>)}
      </div>) },
    { t: "신청유형에서 '사업개시번호'를 고릅니다", b: (<>
      법인등록번호, 사업자등록번호, 사업장관리번호도 나오지만 고르지 않습니다.
      <div style={{ maxWidth: 300, marginTop: 10, border: "1px solid #d7deea", borderRadius: 10, padding: 10, background: "#fbfcfe" }}>
        {["법인등록번호", "사업자등록번호", "사업장관리번호", "사업개시번호"].map((x, i) => (
          <div key={x} style={{ padding: "8px 10px", fontSize: 13.5, borderRadius: 6, border: i === 3 ? "2.5px solid " + RG_RED : "2.5px solid transparent", color: i === 3 ? RG_INK : RG_GRAY, fontWeight: i === 3 ? 800 : 400 }}>{x}</div>
        ))}
      </div></>) },
    { t: "사업장관리번호를 넣습니다", b: (
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span>윌앤비전은 <b style={{ color: RG_INK, whiteSpace: "nowrap" }}>907-16-15418-7</b> 입니다.</span><ArCopy value="907-16-15418-7" label="윌앤비전 사업장관리번호" />
        <span style={{ flexBasis: "100%", fontSize: 13.5, color: RG_GRAY }}>KBCI 등 계열사는 번호가 다릅니다. 아래에서 사업장을 찾아 확인해 주세요.</span>
      </div>) },
    { t: "우리 사업장의 사업개시번호를 찾아 직접 넣습니다", b: (<>
      <ArNumberFinder />
      <div className="ar-wide" style={{ marginTop: 14, border: "1px solid #d7deea", borderRadius: 10, padding: "12px 10px", background: "#fbfcfe" }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: RG_INK, padding: "0 8px 6px" }}>신청 정보 화면 예시</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: 4 }}>
          <ArField label="신청유형" value="사업개시번호" select />
          <ArField label="사업장명" value="회사 이름" />
          <ArField label="사업장관리번호" value="회사의 사업장관리번호" />
          <ArField label="대표자명" value="대표자 이름" />
          <ArField label="사업개시번호" value="우리 사업장의 번호" hot />
          <ArField label="요청기간" value="기준 연월과 과거 몇 년인지 선택" select />
          <ArField label="주소" value="검색을 눌러 입력" />
        </div>
      </div></>) },
    { t: "용도는 '확인용'으로 하고 신청합니다", b: null },
  ];
  return (
    <div className="content" style={{ maxWidth: 860 }}>
      <div className="bcr" onClick={() => onNav({ name: "dashboard" })}><Icon name="arrow-left" size={14} /> 대시보드</div>
      <div style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden", boxShadow: "var(--shadow)" }}>
        <div style={{ height: 5, background: RG_RED }} />
        <div style={{ padding: "36px clamp(18px, 6vw, 68px) 44px", wordBreak: "keep-all" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, flex: "1 1 300px", minWidth: 0, fontSize: "clamp(26px, 6vw, 34px)", fontWeight: 800, color: RG_INK, lineHeight: 1.25 }}>사업장 산업재해 현황 조회 (산업재해율)</h1>
            <a className="btn btn-primary" href={AR_URL} target="_blank" rel="noopener noreferrer" style={{ flex: "none", whiteSpace: "nowrap", textDecoration: "none" }}><Icon name="external-link" size={14} /> 산업안전포털에서 조회하기</a>
          </div>
          <div style={{ marginTop: 14, fontSize: 16, color: RG_SUB, lineHeight: 1.7 }}>안전보건공단 산업안전포털에서 우리 사업장의 산업재해율을 조회하는 방법입니다.</div>
          <div style={{ marginTop: 18, padding: "16px 18px", background: "#fff5f4", border: "1px solid #f6c9c4", borderRadius: 10, fontSize: 16, color: RG_INK, lineHeight: 1.6 }}>
            <b style={{ color: "#c8321f" }}>반드시 사업개시번호로 조회하세요.</b> 신청유형에 따라 포함되는 사업장 수가 달라 결과가 다르게 나올 수 있습니다.
          </div>
          <style>{`@media (max-width:640px){.ar-wide{margin-left:-44px;padding-left:10px!important;padding-right:10px!important}}`}</style>
          <ol style={{ listStyle: "none", margin: "26px 0 0", padding: 0 }}>
            {steps.map((s, i) => (
              <li key={i} style={{ display: "flex", gap: 14, padding: "18px 0", borderTop: i ? "1px solid #eef1f6" : "none" }}>
                <span aria-hidden="true" style={{ flex: "none", width: 30, height: 30, borderRadius: "50%", background: "#1f3a5f", color: "#fff", fontWeight: 800, fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 17, fontWeight: 800, color: RG_INK, lineHeight: 1.5, paddingTop: 2 }}>{s.t}</div>
                  {s.b && <div style={{ marginTop: 8, fontSize: 15, color: RG_SUB, lineHeight: 1.65 }}>{s.b}</div>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { AccidentRateGuideView, RiskGuideView, RiskGuideEditor, RiskGuideExport, SiteOpenDateLookup, SiteOpenDateView });
