// 윌앤비전 - 반기 대응훈련 보고서 (중대재해처벌법 대응)
//   · 비상대응 지침 서식 1 + 별표 3~15(13개 시나리오). 시나리오를 고르면 단계별 조치·전파 문구와 목표시간이 자동으로 채워진다.
//   · 사업장이 직접 입력하는 칸은 노란색, 작성이 끝난 칸은 연두색 체크로 표시한다.
//   · 저장하면 사업장 보관함에 쌓이고, 본사는 사업장별 제출 현황을 모아 본다. 인쇄·PDF 저장과 참석자 서명부 출력 지원.
//   · 시나리오 본문은 drill-data.js(window.WV_DRILL_SCENARIOS). 연락처·실명은 들어 있지 않다.

const DR_CSS = `
.dr-wrap{max-width:1180px}
.dr-card{background:var(--bg-elev);border:1px solid var(--line);border-radius:var(--r-lg,14px);padding:18px 20px;margin-bottom:14px;box-shadow:var(--shadow)}
.dr-card h2{font-size:15.5px;font-weight:800;margin:0 0 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dr-num{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 7px;border-radius:99px;background:var(--primary);color:#fff;font-size:12px;font-weight:800}
.dr-num.g{background:#0f766e}
.dr-pill{font-size:11px;font-weight:800;border-radius:99px;padding:2px 10px}
.dr-pill.ok{background:rgba(22,163,74,.14);color:#15803d}
.dr-pill.ing{background:rgba(245,158,11,.2);color:#9a6a00}
.dr-pill.auto{background:var(--bg-sunk);color:var(--fg-3)}
.dr-chips{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}
.dr-chip{border-radius:99px;padding:5px 12px;font-size:12.5px;font-weight:700;border:1px solid var(--line);background:var(--bg-elev);color:var(--fg-2)}
.dr-chip.ok{background:rgba(22,163,74,.1);border-color:rgba(22,163,74,.35);color:#15803d}
.dr-chip.now{background:var(--primary-soft);border-color:rgba(30,95,207,.35);color:var(--primary)}
.dr-rule{background:var(--primary-soft);border:1px solid rgba(30,95,207,.25);border-radius:12px;padding:11px 14px;font-size:12.5px;color:var(--fg-2);line-height:1.65;margin-bottom:14px}
.dr-legend{display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:var(--fg-3);margin:0 0 10px}
.dr-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-2px}
.dr-grid{display:grid;grid-template-columns:104px 1fr 104px 1fr;gap:10px 12px;align-items:center}
.dr-grid.one{grid-template-columns:104px 1fr}
.dr-l{font-size:12.5px;font-weight:700;color:var(--fg-2)}
.dr-l small{display:block;font-weight:500;color:var(--fg-4);font-size:11px;margin-top:2px}
.dr-span3{grid-column:2 / span 3}
.dr-f{position:relative;border:1px solid var(--line);border-radius:8px;background:var(--bg-sunk);min-height:36px;display:flex;align-items:center}
.dr-f input,.dr-f textarea,.dr-f select{width:100%;border:0;background:transparent;font:inherit;font-size:13.5px;color:var(--fg);padding:8px 38px 8px 10px;outline:none;box-sizing:border-box;resize:vertical}
.dr-f textarea{min-height:64px;line-height:1.55}
.dr-f.todo{background:rgba(245,158,11,.14);border-color:rgba(245,158,11,.6)}
.dr-f.done{background:rgba(22,163,74,.08);border-color:rgba(22,163,74,.5)}
.dr-f.opt{background:var(--bg-elev);border-color:var(--line)}
.dr-f.auto{background:var(--bg-sunk);border-color:var(--line-2)}
.dr-f.auto .dr-ro{padding:8px 10px;font-size:13px;color:var(--fg-2);line-height:1.55;width:100%}
.dr-f.done::after{content:"✓";position:absolute;right:9px;top:50%;transform:translateY(-50%);width:20px;height:20px;border-radius:50%;background:#16a34a;color:#fff;font-size:12px;font-weight:900;display:grid;place-items:center;line-height:1;pointer-events:none}
.dr-f.done.tall::after{top:14px;transform:none}
.dr-f.mini{display:inline-flex;min-height:0;width:62px}
.dr-f.mini input{padding:4px 6px;text-align:center}
.dr-f.mini.done::after{display:none}
.dr-radio{display:flex;gap:16px;flex-wrap:wrap;padding:7px 10px;font-size:13px}
.dr-radio label{cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.dr-roles{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;margin-top:6px}
.dr-role{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--bg-elev)}
.dr-role .rt{font-size:12.5px;font-weight:800;margin-bottom:6px}
.dr-role .two{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.dr-role .rd{font-size:11.5px;color:var(--fg-3);margin-top:6px;line-height:1.45}
.dr-signs{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.dr-sign{border:1px solid var(--line);border-radius:10px;padding:9px 10px;background:var(--bg-elev)}
.dr-sign .rt{font-size:12px;font-weight:800;margin-bottom:6px}
.dr-sgbtn{margin-top:6px;width:100%;border:1px solid rgba(245,158,11,.6);background:rgba(245,158,11,.14);color:#9a6a00;border-radius:8px;padding:6px 8px;font-size:12.5px;font-weight:700;cursor:pointer}
.dr-sgbtn.on{border-color:rgba(22,163,74,.5);background:rgba(22,163,74,.1);color:#15803d}
.dr-sgbtn:disabled{opacity:.5;cursor:default}
.dr-t{width:100%;border-collapse:collapse;font-size:12.5px}
.dr-t th{background:var(--bg-sunk);padding:8px;border:1px solid var(--line);font-weight:800;text-align:center}
.dr-t td{border:1px solid var(--line);padding:8px 9px;vertical-align:top;line-height:1.55}
.dr-t td.k{font-weight:800;background:var(--bg-sunk)}
.dr-t td.k small{display:block;font-weight:500;color:var(--fg-3);font-size:11px}
.dr-t ul{margin:0;padding-left:0;list-style:none}
.dr-t .ed textarea{width:100%;min-height:92px;border:1px solid var(--line);border-radius:6px;font:inherit;font-size:12.5px;padding:6px;box-sizing:border-box;background:var(--bg-elev);color:var(--fg)}
.dr-ok{color:#15803d;font-weight:800}.dr-no{color:#b91c1c;font-weight:800}
.dr-photos{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.dr-ph{position:relative;height:190px;border-radius:12px;display:grid;place-items:center;text-align:center;font-weight:800;font-size:13px;cursor:pointer;overflow:hidden}
.dr-ph.todo{border:2px dashed rgba(245,158,11,.7);background:rgba(245,158,11,.1);color:#9a6a00}
.dr-ph.done{border:2px solid rgba(22,163,74,.55);background:#000}
.dr-ph img{width:100%;height:100%;object-fit:cover;display:block}
.dr-ph .ck{position:absolute;right:10px;top:10px;width:26px;height:26px;border-radius:50%;background:#16a34a;color:#fff;font-weight:900;display:grid;place-items:center}
.dr-ph .rm{position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.6);color:#fff;border:0;border-radius:6px;font-size:11.5px;padding:3px 8px;cursor:pointer}
.dr-cap{font-size:12px;color:var(--fg-3);margin-top:5px}
.dr-flow{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:0}
.dr-fs{border:1px solid var(--line);padding:10px 12px;font-size:12.5px;background:var(--bg-elev)}
.dr-fs b{display:block;font-size:13px;margin-bottom:5px}
.dr-fs.done{background:rgba(22,163,74,.08);border-color:rgba(22,163,74,.4)}
.dr-fs.done b{color:#15803d}
.dr-fs input[type=date]{border:1px solid var(--line);border-radius:6px;padding:4px 6px;font-size:12.5px;background:var(--bg-elev);color:var(--fg)}
.dr-bar{position:sticky;bottom:0;z-index:20;background:var(--bg-elev);border:1px solid var(--line);border-radius:14px;padding:11px 16px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;box-shadow:0 -4px 18px rgba(0,0,0,.08);margin-top:8px}
.dr-prog{flex:1;min-width:230px}
.dr-prog .t{font-size:12.5px;color:var(--fg-3)}
.dr-prog .b{height:8px;border-radius:99px;background:var(--bg-sunk);overflow:hidden;margin-top:5px}
.dr-prog .b i{display:block;height:100%;background:#16a34a;transition:width .25s}
.dr-pick{position:relative}
.dr-pickbtn{display:flex;align-items:center;gap:8px;border:2px solid var(--primary);color:var(--primary);background:var(--bg-elev);border-radius:10px;padding:9px 14px;font-weight:800;font-size:14px;cursor:pointer;min-width:300px;justify-content:space-between}
.dr-menu{position:absolute;left:0;top:calc(100% + 6px);z-index:60;background:var(--bg-elev);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow-lg);padding:8px 6px;display:grid;grid-template-columns:repeat(6,minmax(150px,1fr));width:min(1080px,calc(100vw - 80px))}
.dr-menu .col{padding:0 6px;border-left:1px solid var(--line-2)}
.dr-menu .col:first-child{border-left:0}
.dr-menu .gt{font-size:11px;font-weight:800;color:var(--fg-3);padding:6px 8px 3px}
.dr-menu .it{display:block;width:100%;text-align:left;border:0;background:transparent;border-radius:8px;padding:6px 8px;font-size:13px;font-weight:700;color:var(--fg-2);cursor:pointer;line-height:1.3}
.dr-menu .it:hover{background:var(--bg-sunk)}
.dr-menu .it.sel{background:var(--primary-soft);color:var(--primary)}
.dr-menu .it small{color:var(--fg-4);font-weight:600;margin-left:5px;font-size:11px;white-space:nowrap}
.dr-menu .rec{display:inline-block;margin-top:3px;background:#fde68a;color:#7a4b00;border-radius:99px;font-size:10px;padding:1px 7px;font-weight:800}
@media (max-width:860px){.dr-grid{grid-template-columns:96px 1fr}.dr-span3{grid-column:2}.dr-menu{grid-template-columns:repeat(2,1fr)}.dr-photos{grid-template-columns:1fr}}
.dr-list td,.dr-list th{white-space:nowrap}
.dr-st{border-radius:99px;padding:2px 9px;font-size:11.5px;font-weight:800;display:inline-block}
.dr-st.ok{background:rgba(22,163,74,.14);color:#15803d}
.dr-st.no{background:rgba(220,38,38,.12);color:#b91c1c}
.dr-st.ing{background:rgba(245,158,11,.2);color:#9a6a00}
.dr-st.na{background:var(--bg-sunk);color:var(--fg-3)}
.dr-act{border:0;background:transparent;color:var(--primary);font-weight:700;font-size:12.5px;cursor:pointer;padding:2px 5px}
.dr-act.red{color:#b91c1c}
`;

// ───────────────────────── 공통 도우미 ─────────────────────────
const DR_ADMIN_ROLES = ["admin", "safety", "ceo", "hs_chief"];
const dr2 = (n) => String(n).padStart(2, "0");
const drScen = () => (window.WV_DRILL_SCENARIOS || []);
const drScenByAnnex = (a) => drScen().find(s => s.annex === Number(a)) || drScen()[0];
const drToday = () => { const d = new Date(); return d.getFullYear() + "-" + dr2(d.getMonth() + 1) + "-" + dr2(d.getDate()); };
const drPeriodOf = (dateStr) => {
  const m = String(dateStr || "").match(/^(\d{4})-(\d{2})/);
  const d = new Date();
  const y = m ? Number(m[1]) : d.getFullYear();
  const mo = m ? Number(m[2]) : d.getMonth() + 1;
  return y + (mo <= 6 ? "-H1" : "-H2");
};
const drPeriodLabel = (p) => { const m = String(p || "").match(/^(\d{4})-H(\d)/); return m ? m[1] + (m[2] === "1" ? " 상반기" : " 하반기") : (p || ""); };
const drClockToMin = (c) => { const m = String(c || "").match(/^(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const drMinToClock = (n) => { n = ((n % 1440) + 1440) % 1440; return dr2(Math.floor(n / 60)) + ":" + dr2(n % 60); };
const drKoDate = (s) => {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return m[1] + ". " + m[2] + ". " + m[3] + ".(" + "일월화수목금토"[d.getDay()] + ")";
};
const drEsc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const drNl = (t) => drEsc(t).replace(/\n/g, "<br>");
const drSecOf = (m) => (m && (m.m !== "" || m.s !== "")) ? (Number(m.m || 0) * 60 + Number(m.s || 0)) : null;
const drFmtSec = (sec) => Math.floor(sec / 60) + "분 " + dr2(sec % 60) + "초";
const drHasText = (v) => String(v == null ? "" : v).trim().length > 0;
const DR_ORG_FIELDS = [
  { k: "chief", t: "총괄책임자 (관리책임자)", row: "chief" },
  { k: "cmd", t: "현장지휘 (관리감독자)", row: "site" },
  { k: "control", t: "통제반", row: "control" },
  { k: "rescue", t: "구조 · 후송반", row: "rescue" },
  { k: "support", t: "지원반", row: "support" },
  { k: "recover", t: "복구반", row: "recover" },
];
const DR_PHOTO_CAPS = ["사고 발견 및 비상 전파 장면", "초기 대응 및 대피 유도 장면", "구조 · 후송반 응급처치 장면", "훈련 종료 집결 및 강평 장면"];

// 시나리오 → 자동 채움 값
function drAutoOf(sc) {
  return {
    name: sc.name + " 대비 · 대응 훈련",
    purpose: sc.name + " 발생 시 신속한 초기 대응 · 대피 · 응급조치 능력 제고, 비상연락체계 및 역할분담 숙달",
    equipment: sc.equipment,
    situation: sc.situation,
  };
}

function drNewForm(annex, siteId) {
  const sc = drScenByAnnex(annex);
  const a = drAutoOf(sc);
  return {
    siteId: siteId ? String(siteId) : "",
    scenario: sc.annex,
    kind: "self",
    trainDate: drToday(), startTime: "10:00", endTime: "11:00",
    dept: "", place: "", measurer: "", headcount: "",
    name: a.name, purpose: a.purpose, equipment: a.equipment, legal: "중대재해처벌법 제4조",
    org: { chief: ["", ""], cmd: ["", ""], control: ["", ""], rescue: ["", ""], support: ["", ""], recover: ["", ""] },
    attendees: Array.from({ length: 6 }, () => ({ name: "", signed: false })),
    occurPlace: "", damage: "", situation: a.situation,
    stepEdits: {},
    measured: Array.from({ length: 7 }, () => ({ m: "", s: "" })),
    summary: "", good: "", bad: "",
    problems: [{ p: "", fix: "" }],
    nextDate: "", nextDept: "", nextScenario: annex === 12 ? 3 : 12,
    photos: ["", "", "", ""],
    lastAuto: a,
  };
}

// 저장된 데이터를 불러올 때 빠진 항목을 기본값으로 채움
function drNormalize(d) {
  const base = drNewForm((d && d.scenario) || 3, d && d.siteId);
  const f = { ...base, ...(d || {}) };
  f.org = { ...base.org, ...((d && d.org) || {}) };
  Object.keys(base.org).forEach(k => { const v = f.org[k]; f.org[k] = [(v && v[0]) || "", (v && v[1]) || ""]; });
  f.attendees = Array.from({ length: 6 }, (_, i) => ({ name: "", signed: false, ...(((d && d.attendees) || [])[i] || {}) }));
  f.measured = Array.from({ length: 7 }, (_, i) => ({ m: "", s: "", ...(((d && d.measured) || [])[i] || {}) }));
  f.photos = Array.from({ length: 4 }, (_, i) => (((d && d.photos) || [])[i]) || "");
  f.problems = (d && d.problems && d.problems.length) ? d.problems : [{ p: "", fix: "" }];
  f.stepEdits = (d && d.stepEdits) || {};
  return f;
}

// 단계별 표시용 행(시간 계산 + 사업장 수정분 반영)
function drSteps(form) {
  const sc = drScenByAnnex(form.scenario);
  const base = drClockToMin(form.startTime);
  return sc.rows.map((r, i) => {
    const ed = (form.stepEdits || {})[i] || {};
    const st = base == null ? null : base + r.off;
    return {
      ...r,
      time: st == null ? ("(" + r.dur + "분)") : (drMinToClock(st) + "~" + drMinToClock(st + r.dur) + " (" + r.dur + "분)"),
      actions: ed.actions || r.actions,
      lines: ed.lines || r.lines,
      edited: !!(ed.actions || ed.lines),
    };
  });
}

// 작성 현황 계산: 섹션별 {ok,total} + 남은 항목 이름
function drChecks(form) {
  const need = {};
  const miss = [];
  const add = (sec, ok, label) => { (need[sec] = need[sec] || { ok: 0, total: 0 }); need[sec].total++; if (ok) need[sec].ok++; else miss.push(label); };
  add("basic", !!form.siteId, "사업장");
  add("basic", drHasText(form.trainDate), "훈련일");
  add("basic", drHasText(form.startTime) && drHasText(form.endTime), "훈련 시간");
  add("basic", drHasText(form.dept), "주관 부서");
  add("basic", drHasText(form.place), "훈련 장소");
  add("basic", drHasText(form.measurer), "측정자");
  add("basic", Number(form.headcount) > 0, "참석 인원");
  DR_ORG_FIELDS.forEach(o => add("basic", drHasText(form.org[o.k][0]), "조직 구성 · " + o.t));
  const n = Math.min(6, Math.max(1, Number(form.headcount) || 1));
  for (let i = 0; i < n; i++) add("sign", drHasText(form.attendees[i].name) && form.attendees[i].signed, "참석자 서명 " + (i + 1));
  add("overview", drHasText(form.occurPlace), "사고 발생 위치");
  add("overview", drHasText(form.damage), "피해 상황(가상)");
  add("result", drHasText(form.summary), "종합 평가");
  add("result", form.measured.every(m => m.m !== "" || m.s !== ""), "단계별 측정시간");
  add("result", drHasText(form.good), "우수 사항");
  add("result", drHasText(form.bad), "미흡 사항");
  add("problem", form.problems.some(p => drHasText(p.p) && drHasText(p.fix)), "문제점 및 개선사항");
  add("etc", drHasText(form.nextDate), "차기 훈련 일시");
  add("etc", drHasText(form.nextDept), "차기 주관 부서");
  for (let i = 0; i < 4; i++) add("photo", !!form.photos[i], "사진 " + (i + 1));
  let ok = 0, total = 0;
  Object.values(need).forEach(v => { ok += v.ok; total += v.total; });
  return { need, miss, ok, total, pct: total ? Math.round(ok / total * 100) : 0 };
}

// ───────────────────────── 인쇄(PDF) 문서 ─────────────────────────
const DR_PRINT_CSS = `
@page{size:A4;margin:14mm 13mm}
*{box-sizing:border-box}
body{font-family:"Malgun Gothic","Apple SD Gothic Neo",Pretendard,sans-serif;font-size:10.5pt;color:#111;line-height:1.45;margin:0}
h1{font-size:19pt;text-align:center;margin:0 0 3px}
.sub{text-align:center;color:#444;font-size:10pt;margin-bottom:8px}
h3{font-size:11.5pt;margin:13px 0 5px}
table{width:100%;border-collapse:collapse;margin-bottom:4px}
th,td{border:1px solid #444;padding:4px 6px;vertical-align:top;font-size:9.5pt}
th{background:#eee;font-weight:700;text-align:center}
td.k{background:#f1f1f1;font-weight:700;text-align:center;white-space:nowrap}
tr{page-break-inside:avoid}
.box{border:2px solid #222;padding:7px 10px;font-size:10pt}
.sg td{height:28px}
.ph{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
.ph div.i{border:1px solid #999;height:80mm;display:grid;place-items:center;color:#888;overflow:hidden}
.ph img{width:100%;height:80mm;object-fit:cover}
.cap{font-size:9pt;color:#333;text-align:center;margin-top:3px}
.pb{page-break-before:always}
.rpt td{height:34px}
`;

function drPrintHtml(form, siteName, reportsDates) {
  const sc = drScenByAnnex(form.scenario);
  const steps = drSteps(form);
  const kindTxt = (k) => ["self", "sub", "fire"].map((x, i) => (form.kind === x ? "☑" : "☐") + " " + ["자체", "수급업체 주관", "소방서 합동"][i]).join(" ");
  const timeTxt = drKoDate(form.trainDate) + " " + (form.startTime || "") + " ~ " + (form.endTime || "");
  const orgTxt = DR_ORG_FIELDS.map(o => {
    const a = form.org[o.k] || ["", ""];
    return o.t.replace(/ \(.*\)/, "") + " " + (a[0] || "○○○") + (a[1] ? "(비번 시 " + a[1] + ")" : "");
  }).join(" · ");
  const n = 6;
  const signCells = Array.from({ length: n }, (_, i) => `<td style="text-align:center">${drEsc(form.attendees[i].name)}</td>`).join("");
  const signBoxes = Array.from({ length: n }, (_, i) => `<td style="height:30px;text-align:center;color:#666;font-size:8.5pt">${form.attendees[i].signed ? "서명" : ""}</td>`).join("");
  const stepRows = steps.map(r => `<tr><td class="k" style="width:19%">${drEsc(r.org)}${r.role ? "<br><span style='font-weight:400;font-size:8.5pt'>(" + drEsc(r.role) + ")</span>" : ""}</td>
    <td style="width:14%;text-align:center">${drEsc(r.time).replace(" (", "<br>(")}</td>
    <td style="width:33%">${r.actions.map(a => "· " + drEsc(a)).join("<br>")}</td>
    <td style="width:34%">${r.lines.map(l => drEsc(l)).join("<br>")}</td></tr>`).join("");
  const resRows = steps.map((r, i) => {
    const sec = drSecOf(form.measured[i]); const tg = r.dur * 60;
    return `<tr><td class="k" style="width:20%">${drEsc(r.org)}</td><td style="text-align:center">${r.dur}분 이내</td><td style="text-align:center">${sec == null ? "" : drFmtSec(sec)}</td><td style="text-align:center">${sec == null ? "" : (sec <= tg ? "달성" : "미달성")}</td></tr>`;
  }).join("");
  const probRows = form.problems.filter(p => drHasText(p.p) || drHasText(p.fix)).map(p => `<tr><td>${drNl(p.p)}</td><td>${drNl(p.fix)}</td></tr>`).join("") || "<tr><td>&nbsp;</td><td>&nbsp;</td></tr>";
  const nextSc = drScenByAnnex(form.nextScenario);
  const abs = (u) => { try { return new URL(u, window.location.origin).href; } catch (e) { return u; } };
  const photos = form.photos.map((u, i) => `<div><div class="i">${u ? `<img src="${drEsc(abs(u))}">` : "[ 사진 " + (i + 1) + " ]"}</div><div class="cap">사진 ${i + 1}. ${drEsc(DR_PHOTO_CAPS[i])}</div></div>`).join("");
  const rd = reportsDates || {};
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${drEsc(form.name)}</title><style>${DR_PRINT_CSS}</style></head><body>
  <h1>중대재해발생대비 · 대응 훈련 보고서</h1><div class="sub">${drEsc(siteName)} · ${drEsc(form.name)}</div>
  <h3>1. 훈련 기본사항</h3>
  <table>
    <tr><td class="k">훈 련 명</td><td colspan="3">${drEsc(form.name)}</td></tr>
    <tr><td class="k">훈련일시</td><td>${drEsc(timeTxt)}</td><td class="k">주관부서</td><td>${drEsc(form.dept)}</td></tr>
    <tr><td class="k">훈련장소</td><td>${drEsc(form.place)}</td><td class="k">참석인원</td><td>${drEsc(form.headcount)}명</td></tr>
    <tr><td class="k">훈련구분</td><td>${kindTxt()}</td><td class="k">측 정 자</td><td>${drEsc(form.measurer)}</td></tr>
    <tr><td class="k">사용기자재</td><td colspan="3">${drEsc(form.equipment)}</td></tr>
    <tr><td class="k">훈련목적</td><td colspan="3">${drEsc(form.purpose)}</td></tr>
    <tr><td class="k">법적근거</td><td colspan="3">${drEsc(form.legal)}</td></tr>
    <tr><td class="k">조직구성</td><td colspan="3">${drEsc(orgTxt)}</td></tr>
  </table>
  <table><tr><td class="k" style="width:64px" rowspan="2">참석자<br>서명</td>${signCells}</tr><tr>${signBoxes}</tr></table>
  <h3>2. 훈련 시나리오 개요</h3>
  <div class="box">▶ 상황 설정: ${drEsc(form.situation)}<br>▶ 사고 발생 시간: ${drEsc(drKoDate(form.trainDate) + " " + (form.startTime || ""))}<br>▶ 사고 발생 위치: ${drEsc(form.occurPlace)}<br>▶ 피해 상황(가상): ${drEsc(form.damage)}</div>
  <h3>3. 훈련 내용(단계별 세부 조치 및 시나리오)</h3>
  <table><tr><th>대응 조직</th><th>조치 시간</th><th>조치 사항</th><th>상황 전파 및 지시 사항(예시)</th></tr>${stepRows}</table>
  <h3>4. 훈련 결과 및 성과 강평</h3>
  <table>
    <tr><td class="k" style="width:72px">종합평가</td><td>${drNl(form.summary)}</td></tr>
    <tr><td class="k">우수사항</td><td>${drNl(form.good)}</td></tr>
    <tr><td class="k">미흡사항</td><td>${drNl(form.bad)}</td></tr>
  </table>
  <table><tr><th>대응 조직</th><th>목표시간</th><th>측정결과</th><th>달성 여부</th></tr>${resRows}</table>
  <h3>5. 문제점 및 개선사항</h3>
  <table><tr><th style="width:42%">문제점</th><th>개선사항(조치계획)</th></tr>${probRows}</table>
  <h3>6. 기타 사항</h3>
  <table>
    <tr><td class="k" style="width:72px">차기 훈련</td><td>훈련일시: ${drEsc(drKoDate(form.nextDate))} · 시나리오: ${drEsc(nextSc.name)} · 주관부서: ${drEsc(form.nextDept)}</td></tr>
    <tr><td class="k">첨부서류</td><td>훈련 현장 사진(사진 대지), 참석자 서명부(6명 초과 시)</td></tr>
  </table>
  <h3>결재 · 보고</h3>
  <table class="rpt"><tr><th>작성(측정자)</th><th>안전보건관리책임자 보고</th><th>산업안전보건위원회 보고</th><th>노사협의회 보고</th></tr>
    <tr><td style="text-align:center">${drEsc(form.measurer)}</td><td style="text-align:center">${drEsc(rd.chief ? drKoDate(rd.chief) : "")}</td><td style="text-align:center">${drEsc(rd.committee ? drKoDate(rd.committee) : "")}</td><td style="text-align:center">${drEsc(rd.council ? drKoDate(rd.council) : "")}</td></tr></table>
  <div class="pb"></div>
  <h1>비상훈련 실시 사진 대지</h1><div class="sub">${drEsc(form.name)} · ${drEsc(timeTxt)}</div>
  <div class="ph">${photos}</div>
  </body></html>`;
}

function drSignHtml(form, siteName) {
  let rows = "";
  for (let i = 0; i < 25; i++) {
    const nm = i < 6 ? drEsc((form.attendees[i] || {}).name || "") : "";
    rows += `<tr><td style="width:44px;text-align:center">${i + 1}</td><td></td><td></td><td style="text-align:center">${nm}</td><td style="width:26%"></td></tr>`;
  }
  const timeTxt = drKoDate(form.trainDate) + " " + (form.startTime || "") + " ~ " + (form.endTime || "");
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>참석자 서명부</title><style>${DR_PRINT_CSS} td{height:26px}</style></head><body>
  <h1>비상훈련 참석자 서명부</h1><div class="sub">${drEsc(siteName)}</div>
  <table style="margin-top:8px"><tr><td class="k" style="width:90px">훈 련 명</td><td>${drEsc(form.name)}</td></tr>
  <tr><td class="k">훈련일시</td><td>${drEsc(timeTxt)}</td></tr><tr><td class="k">훈련장소</td><td>${drEsc(form.place)}</td></tr></table>
  <table style="margin-top:8px"><tr><th>번호</th><th>소속</th><th>직책</th><th>성명</th><th>서명</th></tr>${rows}</table>
  </body></html>`;
}

function drPrintDoc(html) {
  try {
    const f = document.createElement("iframe");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open(); d.write(html); d.close();
    const go = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { window.alert("인쇄 창을 열지 못했습니다. 브라우저 팝업·인쇄 설정을 확인해 주세요."); } };
    const imgs = Array.from(d.images || []);
    let left = imgs.filter(i => !i.complete).length;
    let fired = false;
    const fire = () => { if (fired) return; fired = true; setTimeout(go, 150); };
    if (!left) fire();
    else { imgs.forEach(i => { if (!i.complete) { const h = () => { left--; if (left <= 0) fire(); }; i.onload = h; i.onerror = h; } }); setTimeout(fire, 6000); }
    setTimeout(() => { try { document.body.removeChild(f); } catch (e) {} }, 120000);
  } catch (e) { window.alert("인쇄 준비 중 오류가 났습니다: " + (e.message || e)); }
}

// 사진 압축(긴 변 1600px, JPEG)
async function drCompress(file) {
  try {
    if (!file || !/^image\//.test(file.type)) return file;
    const bmp = await createImageBitmap(file);
    const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    if (!blob) return file;
    return new File([blob], (String(file.name || "photo").replace(/\.[^.]+$/, "") || "photo") + ".jpg", { type: "image/jpeg" });
  } catch (e) { return file; }
}

async function drApi(method, url, body) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  let data = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error(data.error || ("요청 실패 (" + res.status + ")"));
  return data;
}

// ───────────────────────── 입력 칸 ─────────────────────────
//   todo(노랑) = 아직 안 쓴 칸 · done(연두+체크) = 작성 완료 · opt = 선택 입력 · auto(회색) = 자동 입력
function DrInput({ value, onChange, placeholder, type, optional, mini, disabled, style }) {
  const filled = drHasText(value);
  const cls = "dr-f " + (filled ? "done" : (optional ? "opt" : "todo")) + (mini ? " mini" : "");
  return (
    <div className={cls} style={style}>
      <input type={type || "text"} value={value == null ? "" : value} placeholder={placeholder || ""} disabled={disabled}
        onChange={e => onChange(e.target.value)} />
    </div>
  );
}
function DrText({ value, onChange, placeholder, rows }) {
  const filled = drHasText(value);
  return (
    <div className={"dr-f tall " + (filled ? "done" : "todo")} style={{ alignItems: "flex-start" }}>
      <textarea value={value || ""} placeholder={placeholder || ""} rows={rows || 2} onChange={e => onChange(e.target.value)} />
    </div>
  );
}
function DrAuto({ children, edit }) {
  return <div className="dr-f auto"><div className="dr-ro">{children}</div></div>;
}
function DrPill({ c }) {
  if (!c) return null;
  return c.ok >= c.total
    ? <span className="dr-pill ok">✓ 작성 완료</span>
    : <span className="dr-pill ing">● {c.ok} / {c.total} 작성</span>;
}

// 시나리오 선택(가로 펼침 메뉴)
function DrScenPicker({ value, onChange }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  const sc = drScenByAnnex(value);
  const groups = [];
  drScen().forEach(s => { let g = groups.find(x => x.t === s.group); if (!g) { g = { t: s.group, items: [] }; groups.push(g); } g.items.push(s); });
  return (
    <div className="dr-pick" ref={ref}>
      <button type="button" className="dr-pickbtn" onClick={() => setOpen(o => !o)}>
        <span>{sc.name} <small style={{ color: "var(--fg-3)", fontWeight: 600, fontSize: 11.5 }}>· 별표 {sc.annex}</small></span><span>▾</span>
      </button>
      {open && (
        <div className="dr-menu">
          {groups.map(g => (
            <div className="col" key={g.t}>
              <div className="gt">{g.t}</div>
              {g.items.map(s => (
                <button type="button" key={s.annex} className={"it" + (s.annex === Number(value) ? " sel" : "")} onClick={() => { setOpen(false); onChange(s.annex); }}>
                  {s.name}<small>별표 {s.annex}</small>
                  {s.annex === 12 && <div className="rec">반기 1회 자체훈련</div>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DrPhoto({ url, idx, onPick, onClear, busy }) {
  const ref = React.useRef(null);
  return (
    <div>
      <div className={"dr-ph " + (url ? "done" : "todo")} onClick={() => !busy && ref.current && ref.current.click()}>
        {url ? <img src={url} alt={"사진 " + (idx + 1)} /> : <span>{busy ? "올리는 중..." : "+ 사진 올리기"}</span>}
        {url && <span className="ck">✓</span>}
        {url && <button type="button" className="rm" onClick={e => { e.stopPropagation(); onClear(); }}>삭제</button>}
        <input ref={ref} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) onPick(f); }} />
      </div>
      <div className="dr-cap">사진 {idx + 1}. {DR_PHOTO_CAPS[idx]}</div>
    </div>
  );
}

// ───────────────────────── 작성 화면 ─────────────────────────
function DrillEditor({ init, reportId, sites, siteLocked, canWrite, onBack, onSaved, currentUser }) {
  const [form, setForm] = React.useState(() => drNormalize(init.data));
  const [reports, setReports] = React.useState(init.reports || {});
  const [id, setId] = React.useState(reportId || null);
  const [status, setStatus] = React.useState(init.status || "draft");
  const [saving, setSaving] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  const [photoBusy, setPhotoBusy] = React.useState(-1);
  const [editSteps, setEditSteps] = React.useState(false);
  const [msg, setMsg] = React.useState("");

  const upd = (k, v) => { setForm(f => ({ ...f, [k]: v })); setDirty(true); };
  const updOrg = (k, i, v) => { setForm(f => { const a = [...f.org[k]]; a[i] = v; return { ...f, org: { ...f.org, [k]: a } }; }); setDirty(true); };
  const updAtt = (i, patch) => { setForm(f => ({ ...f, attendees: f.attendees.map((a, j) => j === i ? { ...a, ...patch } : a) })); setDirty(true); };
  const updMeas = (i, patch) => { setForm(f => ({ ...f, measured: f.measured.map((a, j) => j === i ? { ...a, ...patch } : a) })); setDirty(true); };
  const updProb = (i, patch) => { setForm(f => ({ ...f, problems: f.problems.map((a, j) => j === i ? { ...a, ...patch } : a) })); setDirty(true); };

  const chk = React.useMemo(() => drChecks(form), [form]);
  const steps = React.useMemo(() => drSteps(form), [form]);
  const site = sites.find(s => String(s.id) === String(form.siteId));
  const siteName = site ? (site["사업장명"] || site.name || "") : "";
  const ro = !canWrite;

  // 시나리오 바꾸기: 자동 채움 칸은 직접 고치지 않은 경우에만 새 내용으로 교체
  const changeScenario = (annex) => {
    if (Number(annex) === Number(form.scenario)) return;
    const hasEdits = Object.keys(form.stepEdits || {}).length > 0;
    if (hasEdits && !window.confirm("이 시나리오의 조치·전파 문구를 직접 고친 내용이 있습니다. 시나리오를 바꾸면 고친 내용이 사라집니다. 바꿀까요?")) return;
    const sc = drScenByAnnex(annex);
    const nu = drAutoOf(sc);
    setForm(f => {
      const old = f.lastAuto || {};
      const pick = (k) => (!drHasText(f[k]) || f[k] === old[k]) ? nu[k] : f[k];
      return { ...f, scenario: sc.annex, name: pick("name"), purpose: pick("purpose"), equipment: pick("equipment"), situation: pick("situation"), stepEdits: {}, lastAuto: nu,
        nextScenario: f.nextScenario === sc.annex ? (sc.annex === 12 ? 3 : 12) : f.nextScenario };
    });
    setDirty(true);
  };

  const pickPhoto = async (i, file) => {
    setPhotoBusy(i); setMsg("");
    try {
      const f = await drCompress(file);
      const up = await window.WV_API.uploadFile(f);
      if (!up || up.error || !up.url) throw new Error((up && up.error) || "업로드 실패");
      setForm(fm => ({ ...fm, photos: fm.photos.map((u, j) => j === i ? up.url : u) })); setDirty(true);
    } catch (e) { window.alert("사진을 올리지 못했습니다: " + (e.message || e)); }
    setPhotoBusy(-1);
  };

  const save = async (nextStatus) => {
    if (!form.siteId) { window.alert("사업장을 먼저 선택해 주세요."); return false; }
    if (nextStatus === "submitted") {
      if (chk.miss.length && !window.confirm("아직 작성하지 않은 칸이 " + chk.miss.length + "개 있습니다. (" + chk.miss.slice(0, 4).join(" · ") + (chk.miss.length > 4 ? " 외" : "") + ")\n그대로 제출할까요?")) return false;
    }
    setSaving(true); setMsg("");
    try {
      const body = { siteId: form.siteId, scenario: form.scenario, trainDate: form.trainDate, data: form, reports, status: nextStatus || status };
      const r = id ? await drApi("PUT", "/api/drill-reports/" + id, body) : await drApi("POST", "/api/drill-reports", body);
      const it = r.item || {};
      if (it.id) setId(it.id);
      setStatus(it.status || body.status);
      setDirty(false);
      setMsg(nextStatus === "submitted" ? "제출했습니다. 사업장 보관함과 본사 현황에 저장되었습니다." : "임시 저장했습니다.");
      if (onSaved) onSaved(it);
      setSaving(false);
      return true;
    } catch (e) {
      window.alert("저장하지 못했습니다: " + (e.message || e));
      setSaving(false);
      return false;
    }
  };

  const back = () => {
    if (dirty && !window.confirm("저장하지 않은 내용이 있습니다. 저장하지 않고 나갈까요?")) return;
    onBack();
  };

  const siteOptions = sites.map(s => ({ value: String(s.id), label: s["사업장명"] || s.name || ("사업장 " + s.id) }));

  const nextSc = drScenByAnnex(form.nextScenario);
  const rptDone = ["chief", "committee", "council"].filter(k => reports[k]).length;

  return (
    <div className="content dr-wrap">
      <style>{DR_CSS}</style>
      <div style={{ fontSize: 12.5, color: "var(--fg-3)", cursor: "pointer", marginBottom: 6 }} onClick={back}>← 보고서 보관함</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <h1 className="content-title" style={{ marginBottom: 2 }}>반기 대응훈련 보고서</h1>
          <div className="meta">{siteName ? siteName + " · " : ""}비상훈련 실시 보고서 (비상대응 지침 서식 1){status === "submitted" ? " · 제출 완료" : ""}</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-secondary" onClick={() => drPrintDoc(drSignHtml(form, siteName))}>서명부 출력</button>
          <button className="btn btn-secondary" onClick={() => drPrintDoc(drPrintHtml(form, siteName, reports))}>인쇄 · PDF 저장</button>
          {!ro && <button className="btn btn-secondary" onClick={() => save("draft")} disabled={saving}>{saving ? "저장 중..." : "임시 저장"}</button>}
        </div>
      </div>

      <div className="dr-rule"><b>비상대응 지침 3.2.1</b> · 반기 1회 이상 정기 훈련을 실시하고 <b>측정시간·사진</b>을 기록·보존합니다. 훈련 후 성과를 평가해 <b>안전보건관리책임자</b>에게 보고하고 <b>산업안전보건위원회·노사협의회</b>에도 보고합니다.</div>

      <div className="dr-card" style={{ padding: "14px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <b style={{ fontSize: 14 }}><span className="dr-num g">시작</span> 훈련 시나리오</b>
          <DrScenPicker value={form.scenario} onChange={ro ? () => {} : changeScenario} />
          <span style={{ fontSize: 12, color: "var(--fg-3)" }}>13종 · 고르면 단계별 조치·전파 문구와 목표시간이 자동으로 채워집니다</span>
        </div>
        {Number(form.scenario) === 12 && <div className="dr-rule" style={{ margin: "10px 0 0" }}>심혈관계(심정지 등)는 지침 3.2.3의 <b>자체 산재 대응훈련</b>(반기 1회, 현장 관리감독자가 실시) 대상입니다.</div>}
      </div>

      <div className="dr-legend">
        <span><i style={{ background: "rgba(245,158,11,.3)", border: "1px solid rgba(245,158,11,.7)" }}></i>아직 작성 안 한 칸 (노란색)</span>
        <span><i style={{ background: "#16a34a", borderRadius: "50%" }}></i>작성 완료 (연두색 체크)</span>
        <span><i style={{ background: "var(--bg-sunk)", border: "1px solid var(--line)" }}></i>자동 입력 (필요하면 수정 가능)</span>
      </div>

      {/* 1. 훈련 기본사항 */}
      <div className="dr-card">
        <h2><span className="dr-num">1</span> 훈련 기본사항 <DrPill c={chk.need.basic} /></h2>
        <div className="dr-grid">
          <div className="dr-l">사업장</div>
          <div className="dr-span3">
            {(siteLocked || sites.length <= 1)
              ? <div className={"dr-f " + (siteName ? "done" : "todo")}><div className="dr-ro" style={{ padding: "8px 38px 8px 10px", fontSize: 13.5 }}>{siteName || "담당 사업장이 없습니다"}</div></div>
              : (typeof KSelect !== "undefined"
                ? <KSelect searchable options={siteOptions} value={form.siteId} onChange={v => upd("siteId", v)} placeholder="사업장 선택" disabled={ro} />
                : <select value={form.siteId} onChange={e => upd("siteId", e.target.value)}><option value="">사업장 선택</option>{siteOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>)}
          </div>
          <div className="dr-l">훈련명<small>자동</small></div>
          <div className="dr-span3"><div className="dr-f auto"><input value={form.name} onChange={e => upd("name", e.target.value)} style={{ padding: "8px 10px" }} disabled={ro} /></div></div>
          <div className="dr-l">훈련 구분</div>
          <div className="dr-span3"><div className="dr-f done"><div className="dr-radio">
            {[["self", "자체 훈련"], ["sub", "수급업체 주관"], ["fire", "소방서 합동"]].map(([k, t]) => (
              <label key={k}><input type="radio" style={{ width: "auto", padding: 0 }} checked={form.kind === k} onChange={() => upd("kind", k)} disabled={ro} />{t}</label>
            ))}
          </div></div></div>
          <div className="dr-l">훈련 일자</div>
          <DrInput type="date" value={form.trainDate} onChange={v => upd("trainDate", v)} disabled={ro} />
          <div className="dr-l">훈련 시간</div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <DrInput type="time" value={form.startTime} onChange={v => upd("startTime", v)} disabled={ro} /> ~
            <DrInput type="time" value={form.endTime} onChange={v => upd("endTime", v)} disabled={ro} />
          </div>
          <div className="dr-l">주관 부서</div>
          <DrInput value={form.dept} onChange={v => upd("dept", v)} placeholder="예: 시설팀" disabled={ro} />
          <div className="dr-l">측정자</div>
          <DrInput value={form.measurer} onChange={v => upd("measurer", v)} placeholder="이름 (직책)" disabled={ro} />
          <div className="dr-l">훈련 장소</div>
          <DrInput value={form.place} onChange={v => upd("place", v)} placeholder="예: 사무동 2층 탕비실 및 사무실" disabled={ro} />
          <div className="dr-l">참석 인원</div>
          <DrInput type="number" value={form.headcount} onChange={v => upd("headcount", v)} placeholder="명" disabled={ro} />
          <div className="dr-l">사용 기자재<small>자동</small></div>
          <div className="dr-span3"><div className="dr-f auto"><input value={form.equipment} onChange={e => upd("equipment", e.target.value)} style={{ padding: "8px 10px" }} disabled={ro} /></div></div>
          <div className="dr-l">훈련 목적<small>자동</small></div>
          <div className="dr-span3"><div className="dr-f auto"><input value={form.purpose} onChange={e => upd("purpose", e.target.value)} style={{ padding: "8px 10px" }} disabled={ro} /></div></div>
          <div className="dr-l">법적 근거<small>자동</small></div>
          <div className="dr-span3"><div className="dr-f auto"><input value={form.legal} onChange={e => upd("legal", e.target.value)} style={{ padding: "8px 10px" }} disabled={ro} /></div></div>
        </div>
        <div style={{ margin: "16px 0 4px", fontWeight: 800, fontSize: 13.5 }}>조직 구성 <span style={{ fontWeight: 500, color: "var(--fg-3)", fontSize: 12 }}>담당자와 비번 시 대체자 (대체자는 선택)</span></div>
        <div className="dr-roles">
          {DR_ORG_FIELDS.map(o => {
            const sc = drScenByAnnex(form.scenario);
            const row = sc.rows.find(r => r.key === o.row);
            return (
              <div className="dr-role" key={o.k}>
                <div className="rt">{o.t}</div>
                <div className="two">
                  <DrInput value={form.org[o.k][0]} onChange={v => updOrg(o.k, 0, v)} placeholder="담당자" disabled={ro} />
                  <DrInput optional value={form.org[o.k][1]} onChange={v => updOrg(o.k, 1, v)} placeholder="대체자(선택)" disabled={ro} />
                </div>
                {row && o.k !== "chief" && o.k !== "cmd" && <div className="rd">{row.actions.slice(0, 2).join(" · ")} <span className="dr-pill auto">자동</span></div>}
              </div>
            );
          })}
        </div>
      </div>

      {/* 참석자 서명 */}
      <div className="dr-card">
        <h2><span className="dr-num">1-2</span> 참석자 서명 <DrPill c={chk.need.sign} /><span style={{ fontWeight: 500, color: "var(--fg-3)", fontSize: 12 }}>6칸 · 참석 인원만큼 작성 · 보고서에 함께 출력됩니다</span></h2>
        <div className="dr-signs">
          {form.attendees.map((a, i) => {
            const need = i < Math.min(6, Math.max(1, Number(form.headcount) || 1));
            return (
              <div className="dr-sign" key={i}>
                <div className="rt">참석자 {i + 1}</div>
                <DrInput optional={!need} value={a.name} onChange={v => updAtt(i, { name: v })} placeholder="이름" disabled={ro} />
                <button type="button" disabled={ro || !drHasText(a.name)} className={"dr-sgbtn" + (a.signed ? " on" : "")} onClick={() => updAtt(i, { signed: !a.signed })}>
                  {a.signed ? "✓ 서명 완료" : "서명 대기"}
                </button>
              </div>
            );
          })}
        </div>
        <div className="dr-rule" style={{ margin: "10px 0 0" }}>참석자가 6명을 넘으면 위쪽 <b>서명부 출력</b> 버튼으로 빈 서명부를 따로 뽑아 서명을 받고, 보고서와 함께 사업장에서 보관하세요.</div>
      </div>

      {/* 2. 시나리오 개요 */}
      <div className="dr-card">
        <h2><span className="dr-num">2</span> 훈련 시나리오 개요 <DrPill c={chk.need.overview} /><span className="dr-pill auto">자동</span></h2>
        <div className="dr-grid one">
          <div className="dr-l">상황 설정</div>
          <div className="dr-f auto"><textarea value={form.situation} onChange={e => upd("situation", e.target.value)} style={{ padding: "8px 10px" }} disabled={ro} /></div>
          <div className="dr-l">사고 발생 시간</div>
          <DrAuto>{drKoDate(form.trainDate)} {form.startTime} <span style={{ color: "var(--fg-4)" }}>(훈련 시작시간과 같음)</span></DrAuto>
          <div className="dr-l">사고 발생 위치</div>
          <DrInput value={form.occurPlace} onChange={v => upd("occurPlace", v)} placeholder="예: 사무동 2층 탕비실" disabled={ro} />
          <div className="dr-l">피해 상황(가상)</div>
          <DrInput value={form.damage} onChange={v => upd("damage", v)} placeholder="예: 연기 흡입자 1명 발생" disabled={ro} />
        </div>
      </div>

      {/* 3. 훈련 내용 */}
      <div className="dr-card">
        <h2><span className="dr-num">3</span> 훈련 내용 (단계별 세부 조치 및 시나리오) <span className="dr-pill auto">자동</span>
          {!ro && <button type="button" className="btn btn-secondary btn-sm" style={{ marginLeft: "auto" }} onClick={() => setEditSteps(v => !v)}>{editSteps ? "수정 끝" : "내용 수정"}</button>}
        </h2>
        <div style={{ overflowX: "auto" }}>
          <table className="dr-t">
            <thead><tr><th style={{ width: 110 }}>대응 조직</th><th style={{ width: 118 }}>조치 시간</th><th>조치 사항</th><th>상황 전파 및 지시 사항 (예시)</th></tr></thead>
            <tbody>
              {steps.map((r, i) => (
                <tr key={i}>
                  <td className="k">{r.org}{r.role && <small>({r.role})</small>}{r.edited && <small style={{ color: "#9a6a00" }}>수정함</small>}</td>
                  <td>{r.time.replace(" (", "\n(").split("\n").map((t, j) => <div key={j}>{t}</div>)}</td>
                  {editSteps ? (
                    <>
                      <td className="ed"><textarea value={r.actions.join("\n")} onChange={e => { const v = e.target.value.split("\n"); setForm(f => ({ ...f, stepEdits: { ...f.stepEdits, [i]: { ...(f.stepEdits[i] || {}), actions: v } } })); setDirty(true); }} /></td>
                      <td className="ed"><textarea value={r.lines.join("\n")} onChange={e => { const v = e.target.value.split("\n"); setForm(f => ({ ...f, stepEdits: { ...f.stepEdits, [i]: { ...(f.stepEdits[i] || {}), lines: v } } })); setDirty(true); }} /></td>
                    </>
                  ) : (
                    <>
                      <td>{r.actions.map((a, j) => <div key={j}>· {a}</div>)}</td>
                      <td>{r.lines.map((a, j) => <div key={j}>{a}</div>)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 8 }}>훈련 시간을 바꾸면 조치 시간이 함께 계산됩니다. 문구는 사업장 상황에 맞게 고칠 수 있습니다.</div>
      </div>

      {/* 4. 결과 */}
      <div className="dr-card">
        <h2><span className="dr-num">4</span> 훈련 결과 및 성과 강평 <DrPill c={chk.need.result} /></h2>
        <div className="dr-grid one">
          <div className="dr-l">종합 평가</div>
          <DrText value={form.summary} onChange={v => upd("summary", v)} placeholder="예: 경보 및 전파 체계 준수 양호, 소화기 사용 방법 숙달 필요" />
          <div className="dr-l">목표 · 측정<small>목표시간은 선택한 시나리오의 지침 조치 시간으로 자동 설정</small></div>
          <div style={{ overflowX: "auto" }}>
            <table className="dr-t">
              <thead><tr><th>대응 조직</th><th style={{ width: 90 }}>목표시간</th><th style={{ width: 190 }}>측정 결과</th><th style={{ width: 130 }}>달성 여부</th></tr></thead>
              <tbody>
                {steps.map((r, i) => {
                  const sec = drSecOf(form.measured[i]); const tg = r.dur * 60;
                  return (
                    <tr key={i}>
                      <td className="k">{r.org}</td>
                      <td>{r.dur}분 이내</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <DrInput mini type="number" value={form.measured[i].m} onChange={v => updMeas(i, { m: v })} placeholder="분" disabled={ro} /> 분{" "}
                        <DrInput mini type="number" value={form.measured[i].s} onChange={v => updMeas(i, { s: v })} placeholder="초" disabled={ro} /> 초
                      </td>
                      <td>{sec == null ? <span style={{ color: "var(--fg-4)" }}>측정 후 자동 판정</span> : (sec <= tg ? <span className="dr-ok">● 달성</span> : <span className="dr-no">● 미달성</span>)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="dr-l">우수 사항</div>
          <DrText value={form.good} onChange={v => upd("good", v)} placeholder="잘한 점을 입력하세요" />
          <div className="dr-l">미흡 사항</div>
          <DrText value={form.bad} onChange={v => upd("bad", v)} placeholder="미흡했던 점을 입력하세요" />
        </div>
      </div>

      {/* 5. 문제점 */}
      <div className="dr-card">
        <h2><span className="dr-num">5</span> 문제점 및 개선사항 <DrPill c={chk.need.problem} /></h2>
        <table className="dr-t">
          <thead><tr><th style={{ width: "42%" }}>문제점</th><th>개선사항 (조치계획)</th><th style={{ width: 50 }}></th></tr></thead>
          <tbody>
            {form.problems.map((p, i) => (
              <tr key={i}>
                <td style={{ padding: 4 }}><DrText value={p.p} onChange={v => updProb(i, { p: v })} placeholder="문제점" rows={2} /></td>
                <td style={{ padding: 4 }}><DrText value={p.fix} onChange={v => updProb(i, { fix: v })} placeholder="개선사항" rows={2} /></td>
                <td style={{ textAlign: "center" }}>{form.problems.length > 1 && !ro && <button type="button" className="dr-act red" onClick={() => { setForm(f => ({ ...f, problems: f.problems.filter((_, j) => j !== i) })); setDirty(true); }}>삭제</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!ro && <div style={{ textAlign: "center", marginTop: 8 }}><button type="button" className="dr-act" onClick={() => { setForm(f => ({ ...f, problems: [...f.problems, { p: "", fix: "" }] })); setDirty(true); }}>+ 행 추가</button></div>}
      </div>

      {/* 6. 기타 */}
      <div className="dr-card">
        <h2><span className="dr-num">6</span> 기타 사항 <DrPill c={chk.need.etc} /></h2>
        <div className="dr-grid">
          <div className="dr-l">차기 훈련 일시</div>
          <DrInput type="date" value={form.nextDate} onChange={v => upd("nextDate", v)} disabled={ro} />
          <div className="dr-l">차기 주관 부서</div>
          <DrInput value={form.nextDept} onChange={v => upd("nextDept", v)} placeholder="예: 시설팀" disabled={ro} />
          <div className="dr-l">차기 시나리오</div>
          <div className="dr-span3">
            <div className="dr-f done" style={{ position: "relative" }}>
              <select value={form.nextScenario} onChange={e => upd("nextScenario", Number(e.target.value))} disabled={ro}>
                {drScen().map(s => <option key={s.annex} value={s.annex}>{s.group} · {s.name}</option>)}
              </select>
            </div>
          </div>
          <div className="dr-l">첨부 서류<small>자동</small></div>
          <div className="dr-span3"><DrAuto>훈련 현장 사진(사진 대지), 참석자 서명부(6명 초과 시)</DrAuto></div>
        </div>
      </div>

      {/* 별지 사진 */}
      <div className="dr-card">
        <h2><span className="dr-num g">별지</span> 비상훈련 실시 사진 (4장) <DrPill c={chk.need.photo} /></h2>
        <div className="dr-photos">
          {form.photos.map((u, i) => (
            <DrPhoto key={i} idx={i} url={u} busy={photoBusy === i}
              onPick={f => !ro && pickPhoto(i, f)}
              onClear={() => { if (!ro) { setForm(f => ({ ...f, photos: f.photos.map((x, j) => j === i ? "" : x) })); setDirty(true); } }} />
          ))}
        </div>
      </div>

      {/* 보고 현황 */}
      <div className="dr-card">
        <h2>보고 현황 <span style={{ fontWeight: 500, color: "var(--fg-3)", fontSize: 12 }}>지침 3.2.1 · 보고한 날짜를 입력하면 본사 현황에 반영됩니다 ({rptDone} / 3)</span></h2>
        <div className="dr-flow">
          <div className={"dr-fs" + (status === "submitted" ? " done" : "")}><b>① 작성 · 제출</b><span>{status === "submitted" ? "제출 완료" : "아직 제출 전"}</span></div>
          {[["chief", "② 안전보건관리책임자 보고"], ["committee", "③ 산업안전보건위원회 보고"], ["council", "④ 노사협의회 보고"]].map(([k, t]) => (
            <div key={k} className={"dr-fs" + (reports[k] ? " done" : "")}><b>{t}</b>
              <input type="date" value={reports[k] || ""} disabled={ro} onChange={e => { setReports(r => ({ ...r, [k]: e.target.value })); setDirty(true); }} />
            </div>
          ))}
        </div>
      </div>

      <div className="dr-bar">
        <div className="dr-prog">
          <div className="t">작성 진행 <b style={{ color: "#15803d" }}>{chk.pct}%</b>{chk.miss.length ? <> · 남은 칸 {chk.miss.length}개 ({chk.miss.slice(0, 3).join(", ")}{chk.miss.length > 3 ? " 외" : ""})</> : " · 모든 칸 작성 완료"}{msg && <span style={{ color: "var(--primary)", marginLeft: 8 }}>{msg}</span>}</div>
          <div className="b"><i style={{ width: chk.pct + "%" }} /></div>
        </div>
        {!ro && <>
          <button className="btn btn-secondary" onClick={() => save("draft")} disabled={saving}>임시 저장</button>
          <button className="btn btn-primary" onClick={() => save("submitted")} disabled={saving}>{saving ? "저장 중..." : (status === "submitted" ? "수정 저장" : "저장 · 제출")}</button>
        </>}
      </div>
    </div>
  );
}

// ───────────────────────── 보관함 + 본사 현황 ─────────────────────────
function DrillReportView({ onNav, currentUser }) {
  const role = currentUser && currentUser.role;
  const canWrite = role !== "viewer";
  const isAdmin = DR_ADMIN_ROLES.includes(role);
  const [sites, setSites] = React.useState([]);
  const [hqs, setHqs] = React.useState([]);
  const [items, setItems] = React.useState(null);
  const [loadErr, setLoadErr] = React.useState("");
  const [editing, setEditing] = React.useState(null);   // { reportId, init }
  const [busy, setBusy] = React.useState(false);
  const nowY = new Date().getFullYear();
  const [year, setYear] = React.useState(String(nowY));
  const [half, setHalf] = React.useState(new Date().getMonth() < 6 ? "H1" : "H2");
  const [siteFilter, setSiteFilter] = React.useState("");
  const [hqFilter, setHqFilter] = React.useState("");
  const [onlyMissing, setOnlyMissing] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [limit, setLimit] = React.useState(60);

  const load = React.useCallback(async () => {
    try {
      const r = await drApi("GET", "/api/drill-reports");
      setItems(r.items || []); setLoadErr("");
    } catch (e) { setItems([]); setLoadErr(e.message || "불러오지 못했습니다."); }
  }, []);
  React.useEffect(() => {
    load();
    Promise.resolve(window.WV_API.getSites()).then(l => setSites(Array.isArray(l) ? l : [])).catch(() => {});
    Promise.resolve(window.WV_API.getHQs()).then(l => setHqs(Array.isArray(l) ? l : [])).catch(() => {});
  }, [load]);

  const mySites = React.useMemo(() => {
    const ids = new Set(((window.WV_PERMS && window.WV_PERMS.getAccessibleSiteIds(currentUser, sites, hqs)) || []).map(String));
    return sites.filter(s => ids.has(String(s.id)) && !/종료|inactive|비활/.test(String(s["상태"] || s.status || "")));
  }, [sites, hqs, currentUser]);
  const accessIds = React.useMemo(() => new Set(((window.WV_PERMS && window.WV_PERMS.getAccessibleSiteIds(currentUser, sites, hqs)) || []).map(String)), [sites, hqs, currentUser]);
  const multi = isAdmin || mySites.length > 1;
  const siteName = (s) => s ? (s["사업장명"] || s.name || "") : "";
  const siteById = (id) => sites.find(s => String(s.id) === String(id));

  const openNew = () => {
    const sid = mySites.length === 1 ? mySites[0].id : (siteFilter || "");
    setEditing({ reportId: null, init: { data: drNewForm(3, sid), reports: {}, status: "draft" } });
  };
  const openReport = async (it) => {
    setBusy(true);
    try {
      const r = await drApi("GET", "/api/drill-reports/" + it.id);
      const row = r.item;
      let data = {}, reports = {};
      try { data = JSON.parse(row.data || "{}"); } catch (e) {}
      try { reports = JSON.parse(row.reports || "{}"); } catch (e) {}
      data.siteId = String(row.siteId);
      setEditing({ reportId: row.id, init: { data, reports, status: row.status } });
    } catch (e) { window.alert("보고서를 열지 못했습니다: " + (e.message || e)); }
    setBusy(false);
  };
  const printReport = async (it) => {
    setBusy(true);
    try {
      const r = await drApi("GET", "/api/drill-reports/" + it.id);
      let data = {}, reports = {};
      try { data = JSON.parse(r.item.data || "{}"); } catch (e) {}
      try { reports = JSON.parse(r.item.reports || "{}"); } catch (e) {}
      drPrintDoc(drPrintHtml(drNormalize(data), r.item.siteName || siteName(siteById(it.siteId)), reports));
    } catch (e) { window.alert("인쇄 준비 중 오류: " + (e.message || e)); }
    setBusy(false);
  };
  const signReport = async (it) => {
    setBusy(true);
    try {
      const r = await drApi("GET", "/api/drill-reports/" + it.id);
      let data = {}; try { data = JSON.parse(r.item.data || "{}"); } catch (e) {}
      drPrintDoc(drSignHtml(drNormalize(data), r.item.siteName || ""));
    } catch (e) { window.alert("서명부 준비 중 오류: " + (e.message || e)); }
    setBusy(false);
  };
  const delReport = async (it) => {
    if (!window.confirm("이 보고서를 삭제할까요? 삭제하면 되돌릴 수 없습니다.")) return;
    try { await drApi("DELETE", "/api/drill-reports/" + it.id); load(); } catch (e) { window.alert(e.message || "삭제하지 못했습니다."); }
  };

  if (editing) {
    return <DrillEditor key={editing.reportId || "new"} init={editing.init} reportId={editing.reportId} sites={mySites}
      siteLocked={mySites.length === 1 && !isAdmin} canWrite={canWrite} currentUser={currentUser}
      onBack={() => { setEditing(null); load(); }} onSaved={() => { load(); }} />;
  }

  const list = (items || []).filter(it => isAdmin || accessIds.has(String(it.siteId)));
  const parseRep = (it) => { try { return JSON.parse(it.reports || "{}"); } catch (e) { return {}; } };
  const repCount = (it) => { const r = parseRep(it); return ["chief", "committee", "council"].filter(k => r[k]).length; };
  const periodKey = year + "-" + half;

  // 보관함 목록: 사업장 필터 + 연도
  const archive = list.filter(it => (!siteFilter || String(it.siteId) === String(siteFilter)) && String(it.period || "").startsWith(year));

  // 사업장별 현황(본사)
  const hqName = (id) => { const h = hqs.find(x => String(x.id) === String(id)); return h ? h.name : ""; };
  const statusRows = mySites
    .filter(s => !hqFilter || String(s.hqId) === String(hqFilter))
    .filter(s => !q.trim() || siteName(s).toLowerCase().includes(q.trim().toLowerCase()))
    .map(s => {
      const rs = list.filter(it => String(it.siteId) === String(s.id));
      const inP = rs.filter(it => it.period === periodKey);
      const submitted = inP.filter(it => it.status === "submitted");
      const draft = inP.filter(it => it.status !== "submitted");
      const self12 = inP.some(it => Number(it.scenario) === 12 && it.status === "submitted");
      const last = (submitted[0] || draft[0]) || null;
      const h1 = rs.some(it => it.period === year + "-H1" && it.status === "submitted");
      const h2 = rs.some(it => it.period === year + "-H2" && it.status === "submitted");
      const rc = submitted[0] ? repCount(submitted[0]) : -1;
      return { s, last, state: submitted.length ? "ok" : (draft.length ? "ing" : "no"), h1, h2, self12, rc };
    })
    .filter(r => !onlyMissing || r.state !== "ok");
  const total = statusRows.length;
  const okN = statusRows.filter(r => r.state === "ok").length;
  const selfN = statusRows.filter(r => r.self12).length;

  const stChip = (st) => st === "ok" ? <span className="dr-st ok">제출</span> : st === "ing" ? <span className="dr-st ing">작성 중</span> : <span className="dr-st no">미제출</span>;
  const scName = (n) => { const s = drScen().find(x => x.annex === Number(n)); return s ? s.name : ""; };

  const downloadXlsx = () => {
    try {
      const rows = statusRows.map(r => ({
        본부: hqName(r.s.hqId), 사업장: siteName(r.s), [year + " 상반기"]: r.h1 ? "제출" : "미제출", [year + " 하반기"]: r.h2 ? "제출" : "미제출",
        "선택 반기 상태": r.state === "ok" ? "제출" : r.state === "ing" ? "작성 중" : "미제출",
        "최근 시나리오": r.last ? scName(r.last.scenario) : "", "훈련일": r.last ? r.last.trainDate : "",
        "자체 산재 대응훈련(심혈관계)": r.self12 ? "실시" : "미실시",
        "상위 보고(3곳 중)": r.rc < 0 ? "" : r.rc + "곳",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "대응훈련 제출 현황");
      XLSX.writeFile(wb, "반기대응훈련_제출현황_" + year + (half === "H1" ? "상반기" : "하반기") + ".xlsx");
    } catch (e) { window.alert("엑셀 파일을 만들지 못했습니다."); }
  };

  const yearOpts = []; for (let y = nowY + 1; y >= nowY - 4; y--) yearOpts.push(String(y));
  const selSt = { padding: "7px 10px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 13, background: "var(--bg-elev)", color: "var(--fg)" };

  // 내 사업장 한 곳일 때 상단 반기 칩
  const oneSite = mySites.length === 1 ? mySites[0] : null;
  const chipFor = (p) => {
    const rs = list.filter(it => it.period === p && (!oneSite || String(it.siteId) === String(oneSite.id)));
    const sub = rs.find(it => it.status === "submitted");
    const label = drPeriodLabel(p);
    if (sub) return <span key={p} className="dr-chip ok">✔ {label} · 제출 완료 ({(sub.trainDate || "").slice(5).replace("-", ". ")}.)</span>;
    if (rs.length) return <span key={p} className="dr-chip now">● {label} · 작성 중</span>;
    return <span key={p} className="dr-chip">{label} · 미작성</span>;
  };

  return (
    <div className="content dr-wrap">
      <style>{DR_CSS}</style>
      <div style={{ fontSize: 12.5, color: "var(--fg-3)", cursor: "pointer", marginBottom: 6 }} onClick={() => onNav({ name: "serious-disaster" })}>← 중대재해처벌법 대응</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <h1 className="content-title" style={{ marginBottom: 2 }}>반기 대응훈련 보고서</h1>
          <div className="meta">저장한 보고서는 사업장에서 다시 열어 인쇄 · PDF로 보관하고, 본사는 사업장별 제출 현황을 한눈에 봅니다.</div>
        </div>
        {canWrite && <button className="btn btn-primary" onClick={openNew} disabled={busy}>+ 새 보고서 작성</button>}
      </div>

      <div className="dr-chips">{chipFor(nowY + (new Date().getMonth() < 6 ? "-H1" : "-H2"))}{chipFor(new Date().getMonth() < 6 ? (nowY - 1) + "-H2" : nowY + "-H1")}</div>
      <div className="dr-rule"><b>비상대응 지침 3.2.1</b> · 반기 1회 이상 훈련을 실시하고 측정시간·사진을 보존합니다. 심혈관계(심정지 등)는 <b>자체 산재 대응훈련</b>으로 반기 1회 실시합니다.</div>
      {loadErr && <div className="dr-rule" style={{ background: "rgba(220,38,38,.08)", borderColor: "rgba(220,38,38,.3)", color: "#b91c1c" }}>보고서 목록을 불러오지 못했습니다. ({loadErr}) 잠시 후 새로고침해 주세요.</div>}

      <div className="dr-card">
        <h2>{multi ? "보고서 보관함" : "우리 사업장 보관함"}
          <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontWeight: 400 }}>
            {multi && typeof KSelect !== "undefined" && <div style={{ width: 210 }}><KSelect searchable placeholder="전체 사업장" value={siteFilter} onChange={setSiteFilter}
              options={[{ value: "", label: "전체 사업장" }, ...mySites.map(s => ({ value: String(s.id), label: siteName(s) }))]} /></div>}
            <select style={selSt} value={year} onChange={e => setYear(e.target.value)}>{yearOpts.map(y => <option key={y} value={y}>{y}년</option>)}</select>
          </span>
        </h2>
        {items === null ? <div style={{ color: "var(--fg-3)", padding: 14 }}>불러오는 중...</div> : (
          <div style={{ overflowX: "auto" }}>
            <table className="dr-t dr-list">
              <thead><tr><th>반기</th>{multi && <th>사업장</th>}<th>시나리오</th><th>훈련일</th><th>상태</th><th>상위 보고</th><th>보관</th></tr></thead>
              <tbody>
                {archive.length === 0 && <tr><td colSpan={multi ? 7 : 6} style={{ textAlign: "center", color: "var(--fg-3)", padding: 22 }}>{year}년에 저장한 보고서가 없습니다. 위의 「새 보고서 작성」으로 시작하세요.</td></tr>}
                {archive.map(it => (
                  <tr key={it.id}>
                    <td className="k" style={{ textAlign: "center" }}>{drPeriodLabel(it.period)}</td>
                    {multi && <td>{it.siteName || siteName(siteById(it.siteId))}</td>}
                    <td>{scName(it.scenario)}</td>
                    <td>{it.trainDate}</td>
                    <td>{it.status === "submitted" ? <span className="dr-st ok">제출 완료</span> : <span className="dr-st ing">작성 중</span>}</td>
                    <td>{it.status === "submitted" ? (repCount(it) === 3 ? <span className="dr-st ok">보고 완료</span> : <span className="dr-st ing">{repCount(it)} / 3</span>) : <span className="dr-st na">-</span>}</td>
                    <td>
                      <button className="dr-act" onClick={() => openReport(it)} disabled={busy}>{canWrite ? (it.status === "submitted" ? "열람 · 수정" : "이어서 작성") : "열람"}</button>
                      <button className="dr-act" onClick={() => printReport(it)} disabled={busy}>인쇄 · PDF</button>
                      <button className="dr-act" onClick={() => signReport(it)} disabled={busy}>서명부</button>
                      {canWrite && (it.status !== "submitted" || isAdmin) && <button className="dr-act red" onClick={() => delReport(it)}>삭제</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {multi && (
        <div className="dr-card">
          <h2>사업장별 제출 현황
            <span style={{ fontWeight: 500, color: "var(--fg-3)", fontSize: 12 }}>{year}년 {half === "H1" ? "상반기" : "하반기"} 기준</span>
          </h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
            <select style={selSt} value={half} onChange={e => setHalf(e.target.value)}><option value="H1">상반기</option><option value="H2">하반기</option></select>
            <select style={selSt} value={hqFilter} onChange={e => setHqFilter(e.target.value)}><option value="">전체 본부</option>{hqs.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select>
            <input style={{ ...selSt, width: 150 }} placeholder="사업장 검색" value={q} onChange={e => { setQ(e.target.value); setLimit(60); }} />
            <label style={{ fontSize: 12.5, display: "inline-flex", gap: 5, alignItems: "center", cursor: "pointer" }}><input type="checkbox" checked={onlyMissing} onChange={e => setOnlyMissing(e.target.checked)} />미제출만 보기</label>
            <span className="dr-chip" style={{ fontSize: 12.5 }}>제출 <b style={{ color: "#15803d" }}>{okN}</b> / {total} 사업장</span>
            <span className="dr-chip" style={{ fontSize: 12.5 }}>자체 산재 대응훈련 실시 <b style={{ color: "#15803d" }}>{selfN}</b> / {total}</span>
            <button className="btn btn-secondary btn-sm" onClick={downloadXlsx} style={{ marginLeft: "auto" }}>엑셀로 내려받기</button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="dr-t dr-list">
              <thead><tr><th>본부</th><th>사업장</th><th>{year} 상반기</th><th>{year} 하반기</th><th>최근 시나리오</th><th>자체 산재훈련</th><th>상위 보고</th><th>보기</th></tr></thead>
              <tbody>
                {statusRows.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "var(--fg-3)", padding: 22 }}>해당하는 사업장이 없습니다.</td></tr>}
                {statusRows.slice(0, limit).map(r => (
                  <tr key={r.s.id}>
                    <td>{hqName(r.s.hqId)}</td>
                    <td className="k" style={{ textAlign: "left" }}>{siteName(r.s)}</td>
                    <td>{r.h1 ? <span className="dr-st ok">제출</span> : <span className="dr-st no">미제출</span>}</td>
                    <td>{r.h2 ? <span className="dr-st ok">제출</span> : <span className="dr-st no">미제출</span>}</td>
                    <td>{r.last ? scName(r.last.scenario) : <span style={{ color: "var(--fg-4)" }}>-</span>}</td>
                    <td>{r.self12 ? <span className="dr-st ok">실시</span> : <span className="dr-st no">미실시</span>}</td>
                    <td>{r.rc < 0 ? <span className="dr-st na">-</span> : r.rc === 3 ? <span className="dr-st ok">보고 완료</span> : <span className="dr-st ing">{r.rc} / 3</span>}</td>
                    <td>{r.last ? <button className="dr-act" onClick={() => openReport(r.last)} disabled={busy}>열람</button> : <span style={{ color: "var(--fg-4)" }}>-</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {statusRows.length > limit && <div style={{ textAlign: "center", marginTop: 10 }}><button className="btn btn-secondary btn-sm" onClick={() => setLimit(l => l + 100)}>더 보기 ({statusRows.length - limit}곳 남음)</button></div>}
          <div className="dr-rule" style={{ margin: "12px 0 0" }}>상위 보고는 안전보건관리책임자 · 산업안전보건위원회 · 노사협의회 3곳의 보고일이 모두 입력되면 「보고 완료」가 됩니다. 사업장 이름과 본부는 사업장 관리 기준입니다.</div>
        </div>
      )}
    </div>
  );
}

Object.assign(window, { DrillReportView });
