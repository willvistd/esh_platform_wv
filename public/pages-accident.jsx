// 윌앤비전 - 산업재해 관리 (통계) · Phase 1: 재해 대장(입력·목록·상세·계산필드·권한·마스킹)
// 첨부(사진·재해조사표 사본)는 그룹웨어에서 관리하므로 여기선 다루지 않음. 통계 데이터만 관리.

// ── 선택값(enum) 정의 ──
const IA_ACC_TYPES = [
  "떨어짐", "넘어짐", "깔림·뒤집힘", "부딪힘", "물체에 맞음", "무너짐", "끼임",
  "절단·베임·찔림", "감전", "폭발·파열", "화재", "불균형 및 무리한 동작",
  "이상온도 접촉", "화학물질 누출·접촉", "산소결핍", "빠짐·익사",
  "사업장 내 교통사고", "사업장 외 교통사고", "체육행사", "폭력행위",
  "동물상해", "업무상 질병", "기타",
];
const IA_SEVERITIES = ["사망", "3일 이상 휴업", "3일 미만 휴업", "응급처치"];
const IA_EMP_TYPES = ["직영", "계약", "도급·협력사", "파견"];
const IA_COMP_STATUS = ["미신청(공상처리)", "신청·심사중", "승인", "불승인", "치료종결"];
const IA_CATEGORIES = ["업무상 사고", "업무상 질병", "출퇴근재해"];

// 표 헤더용 안내 툴팁(마우스 올리면 설명 표시) — 화면 고정 위치로 띄워 표 스크롤박스를 벗어남
function HeaderInfo({ label, title, lines }) {
  const [pos, setPos] = React.useState(null);
  const ref = React.useRef(null);
  const W = 250;
  const show = () => {
    const el = ref.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left, window.innerWidth - W - 8));
    setPos({ left, bottom: window.innerHeight - r.top + 6 });   // 아이콘 위쪽에 고정
  };
  const hide = () => setPos(null);
  return (
    <span ref={ref} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
      onMouseEnter={show} onMouseLeave={hide}>
      {label}
      <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 15, height: 15, borderRadius: "50%", border: "1px solid var(--fg-4)", color: "var(--fg-4)", fontSize: 10, fontWeight: 700, lineHeight: 1, cursor: "help" }}>i</span>
      {pos && (
        <span style={{ position: "fixed", left: pos.left, bottom: pos.bottom, zIndex: 3000, width: W, background: "#1f2937", color: "#fff", borderRadius: 8, padding: "9px 11px", fontSize: 11.5, fontWeight: 500, lineHeight: 1.65, boxShadow: "0 6px 22px rgba(0,0,0,.3)", whiteSpace: "normal", textAlign: "left", letterSpacing: 0, pointerEvents: "none" }}>
          {title && <b style={{ display: "block", marginBottom: 5 }}>{title}</b>}
          {lines.map((l, i) => <div key={i}>· {l}</div>)}
        </span>
      )}
    </span>
  );
}
// 생년월일 + 기준일(발생일)로 만 나이 계산
function iaAgeAt(birth, on) {
  if (!birth || !on) return null;
  const b = new Date(birth), o = new Date(on);
  if (isNaN(b.getTime()) || isNaN(o.getTime())) return null;
  let age = o.getFullYear() - b.getFullYear();
  const m = o.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && o.getDate() < b.getDate())) age--;
  return (age >= 0 && age < 120) ? age : null;
}
// 나이 → 연령대(10살 단위)
function iaAgeBand(age) {
  if (age == null) return null;
  if (age < 20) return "10대 이하";
  if (age < 30) return "20대";
  if (age < 40) return "30대";
  if (age < 50) return "40대";
  if (age < 60) return "50대";
  return "60대 이상";
}
const IA_AGE_BANDS = ["10대 이하", "20대", "30대", "40대", "50대", "60대 이상"];
// 본부(관리조직) 선택지는 실제 본부(hq) 테이블에서 가져옴 → 폼에서 hqNames로 구성(하드코딩 목록 제거).
// 산재요양 '승인' 집계 기준: 승인 + 요양중 + 치료종결(=승인 이후 상태 포함)
const iaIsApproved = (s) => s === "승인" || s === "요양중" || s === "치료종결";

// ── 계산 헬퍼 ──
const iaDatePart = (s) => String(s || "").slice(0, 10);      // "YYYY-MM-DD"
const iaAddOneMonth = (ymd) => {
  const d = new Date(ymd + "T00:00:00");
  if (isNaN(d)) return "";
  const m = d.getMonth();
  d.setMonth(m + 1);
  return d.toISOString().slice(0, 10);
};
const iaDaysBetween = (a, b) => {
  const d1 = new Date(a + "T00:00:00"), d2 = new Date(b + "T00:00:00");
  if (isNaN(d1) || isNaN(d2)) return null;
  return Math.round((d2 - d1) / 86400000);
};
// 재해조사표 준수 계산: 해당없음 / 기한 내 / 기한 초과(+N일) / 미입력
// 출퇴근재해는 산업재해조사표 제출 대상이 아니므로 정도와 관계없이 해당없음
const iaReportCompliance = (acc) => {
  const required = !/출퇴근/.test(acc.category || "") && (acc.severity === "사망" || acc.severity === "3일 이상 휴업");
  if (!required) return { key: "na", label: "해당없음", required: false };
  const occ = iaDatePart(acc.occurredAt);
  const deadline = occ ? iaAddOneMonth(occ) : "";
  const sub = iaDatePart(acc.reportSubmittedDate);
  if (!sub) return { key: "missing", label: "미입력", required: true, deadline };
  const over = iaDaysBetween(deadline, sub);
  if (over !== null && over > 0) return { key: "over", label: `기한 초과(+${over}일)`, required: true, deadline };
  return { key: "in", label: "기한 내", required: true, deadline };
};

// ── 재해 대장: 색 태그 공용 상수(표 태그와 범례가 '같은 값'을 쓰도록 한 곳에서 관리) ──
//   재해정도(심각도)별 색. [글자색, 배경색].
const IA_SEV_COLORS = {
  "사망": ["#b91c1c", "#fee2e2"],
  "3일 이상 휴업": ["#b45309", "#fef3c7"],
  "3일 미만 휴업": ["#4b5563", "#eef2f7"],
  "응급처치": ["#4b5563", "#eef2f7"],
  "업무상 질병": ["#6d28d9", "#ede9fe"],
};
const iaSevColors = (v) => IA_SEV_COLORS[v] || ["#374151", "#eef2f7"];
// 산재 진행상태 색(요양 중/종결 등) — 범례와 표가 공유
const iaStatusColors = (v) => {
  const bad = /불승인/.test(v || ""), good = /승인|치료종결/.test(v || ""), warn = /심사중|요양중/.test(v || "");
  return bad ? ["#b91c1c", "#fee2e2"] : good ? ["#166534", "#dcfce7"] : warn ? ["#92400e", "#fef3c7"] : ["#374151", "#eef2f7"];
};

// ── 재해 대장: 필터·정렬(클라이언트 처리, 데이터 많아지면 서버 쿼리로 옮길 수 있게 함수로 분리) ──
const iaYearStr = (a) => iaDatePart(a.occurredAt).slice(0, 4);
const iaFilterRows = (rows, f, ctx) => (rows || []).filter(a => {
  if (f.year && iaYearStr(a) !== f.year) return false;
  if (f.type && f.type !== "전체" && a.accidentType !== f.type) return false;
  if (f.sev && f.sev !== "전체" && a.severity !== f.sev) return false;
  if (f.comp && f.comp !== "전체" && iaReportCompliance(a).label.replace(/\(.*\)/, "") !== f.comp) return false;
  if (f.hq && f.hq !== "전체" && ctx.hqNameOf(a) !== f.hq) return false;
  return true;
});
const iaSortRows = (rows, sortBy, nameOf) => {
  const arr = [...(rows || [])];
  const d = (a) => iaDatePart(a.occurredAt);
  if (sortBy === "date_asc") arr.sort((a, b) => d(a).localeCompare(d(b)));
  else if (sortBy === "lost_desc") arr.sort((a, b) => (b.lostDays || 0) - (a.lostDays || 0) || d(b).localeCompare(d(a)));
  else if (sortBy === "site") arr.sort((a, b) => String(nameOf(a) || "").localeCompare(String(nameOf(b) || ""), "ko") || d(b).localeCompare(d(a)));
  else arr.sort((a, b) => d(b).localeCompare(d(a)));   // date_desc(기본)
  return arr;
};
const IA_SORTS = [
  { value: "date_desc", label: "재해일자 최신순" },
  { value: "date_asc", label: "재해일자 과거순" },
  { value: "lost_desc", label: "요양기간 긴 순" },
  { value: "site", label: "사업장명순" },
];

// ── 전사 연도 재해율(고용노동부 방식): 그해 운영한 사업장의 재해자수 합 ÷ 근로자수 합 × 100 ──
//   basis "off"=공식(산재 승인·요양중·치료종결만), "all"=전체. 출퇴근재해 제외.
const iaCompanyYearRate = (year, rows, sites, headcounts, basis) => {
  if (!year) return null;
  const y = String(year);
  const hc = {}; (headcounts || []).forEach(r => { hc[r.siteId + ":" + r.year] = r.workerCount; });
  const getHc = (sid) => { const v = hc[sid + ":" + y]; return (v === undefined || v === null || v === "") ? null : Number(v); };
  const inStat = (a) => !/출퇴근/.test(a.category || "") && iaYearStr(a) === y && (basis === "all" ? true : iaIsApproved(a.compensationStatus));
  let workers = 0, n = 0;
  (sites || []).forEach(s => {
    const st = iaDatePart(s.startAt || s.openDate || ""), en = iaDatePart(s.expiresAt);
    const operated = (st.length !== 10 || st <= y + "-12-31") && (en.length !== 10 || en >= y + "-01-01");
    if (!operated) return;
    const h = getHc(s.id); if (!h) return;
    workers += h; n += (rows || []).filter(a => a.siteId === s.id && inStat(a)).length;
  });
  return workers ? n / workers * 100 : null;
};
// 재해자 수(연도·출퇴근 제외)
const iaVictimCount = (rows, year) => (rows || []).filter(a => !/출퇴근/.test(a.category || "") && (!year || iaYearStr(a) === String(year))).length;

const IndustrialAccidentView = ({ onNav, currentUser, role, initTab }) => {
  const [list, setList] = React.useState([]);
  const [canWrite, setCanWrite] = React.useState(false);
  const [canSeeRoster, setCanSeeRoster] = React.useState(false);  // 재해 대장(명단) 탭 접근권
  const [sites, setSites] = React.useState([]);
  const [hqs, setHqs] = React.useState([]);
  const [headcounts, setHeadcounts] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [expandedId, setExpandedId] = React.useState(null);
  const [editing, setEditing] = React.useState(null);   // null | "new" | accidentObj
  const [broadcasts, setBroadcasts] = React.useState([]);   // 사고 사례 전파된 재해 [{id, sourceAccidentId}]
  const [broadcasting, setBroadcasting] = React.useState(null);  // 전파 모달 대상 재해
  // 필터
  const [fHq, setFHq] = React.useState("전체");
  const [fType, setFType] = React.useState("전체");
  const [fSev, setFSev] = React.useState("전체");
  const [fComp, setFComp] = React.useState("전체");
  // 연도 필터(URL 쿼리 iay에 저장 → 새로고침 유지). null=아직 미정(최신 연도 자동), ""=전체(iay=all), "2026"=해당 연도
  const iaUrlY = () => { try { return new URLSearchParams(window.location.search).get("iay"); } catch (e) { return null; } };
  const [fYear, setFYearRaw] = React.useState(() => { const y = iaUrlY(); return y == null ? null : (y === "all" ? "" : y); });
  const setFYear = (y) => {
    setFYearRaw(y);
    try { const sp = new URLSearchParams(window.location.search); sp.set("iay", y === "" ? "all" : y);
      const qs = sp.toString(); window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + window.location.hash); } catch (e) {}
  };
  const [sortBy, setSortBy] = React.useState("date_desc");
  const [tab, setTab] = React.useState(initTab || "list");   // list | dash | rate
  React.useEffect(() => { if (initTab) setTab(initTab); }, [initTab]);
  // 대시보드에서 재해 클릭 → 대장 탭으로 이동 + 해당 건 펼침
  const openDetail = (id) => { setFHq("전체"); setFType("전체"); setFSev("전체"); setFComp("전체"); setFYear(""); setTab("list"); setExpandedId(id);
    setTimeout(() => { const el = document.getElementById("acc-row-" + id); if (el) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60); };

  const reload = React.useCallback(() => {
    setLoading(true);
    Promise.all([
      window.WV_API.getAccidents(),
      window.WV_API.getSites ? window.WV_API.getSites() : Promise.resolve([]),
      window.WV_API.getHQs ? window.WV_API.getHQs() : Promise.resolve([]),
      window.WV_API.getHeadcounts ? window.WV_API.getHeadcounts() : Promise.resolve([]),
      window.WV_API.getAccidentBroadcasts ? window.WV_API.getAccidentBroadcasts() : Promise.resolve([]),
    ]).then(([acc, siteData, hqData, hc, bc]) => {
      setList((acc && acc.accidents) || []);
      setCanWrite(!!(acc && acc.canWrite));
      setBroadcasts(Array.isArray(bc) ? bc : []);
      const roster = !!(acc && acc.canSeeRoster);
      setCanSeeRoster(roster);
      // 명단 접근권이 없는 사용자가 '재해 대장' 탭에 있으면 대시보드로 이동
      if (!roster) setTab(t => (t === "list" ? "dash" : t));
      setSites(Array.isArray(siteData) ? siteData : []);
      setHqs(Array.isArray(hqData) ? hqData : (hqData && hqData.hqs) || []);
      setHeadcounts(Array.isArray(hc) ? hc : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);
  React.useEffect(() => { reload(); }, [reload]);

  const bcSet = React.useMemo(() => new Set(broadcasts.map(b => String(b.sourceAccidentId))), [broadcasts]);
  const siteMap = React.useMemo(() => {
    const m = {}; sites.forEach(s => { m[String(s.id)] = s; }); return m;
  }, [sites]);
  const hqMap = React.useMemo(() => {
    const m = {}; hqs.forEach(h => { m[String(h.id)] = h; }); return m;
  }, [hqs]);
  const siteName = (id) => (siteMap[String(id)]?.사업장명) || "";
  const hqNameOfSite = (id) => { const s = siteMap[String(id)]; return s ? (hqMap[String(s.hqId)]?.name || "") : ""; };
  // 본부: 재해 레코드에 직접 저장된 본부(hqName) 우선, 없으면 등록 사업장의 본부
  const hqNameOf = (a) => (a.hqName && a.hqName.trim()) || hqNameOfSite(a.siteId);
  // 발생장소/현장: 등록 사업장명 우선, 없으면 자유입력 발생장소
  const placeOf = (a) => siteName(a.siteId) || a.location || "";

  // 본부 필터 옵션: 등록 본부 + 재해에 직접 입력된 본부(미등록 현장) 합집합
  const hqOptions = React.useMemo(() => {
    const set = new Set();
    (hqs || []).forEach(h => { if (h.name) set.add(h.name); });
    list.forEach(a => { if (a.hqName && a.hqName.trim()) set.add(a.hqName.trim()); });
    return [...set].sort((a, b) => a.localeCompare(b, "ko"));
  }, [hqs, list]);

  // 연도 목록(재해일자에서 추출, 최신순) — 탭 건수용
  const yearList = React.useMemo(() => {
    const s = new Set();
    list.forEach(a => { const y = iaYearStr(a); if (/^\d{4}$/.test(y)) s.add(y); });
    return [...s].sort().reverse();
  }, [list]);
  // 기본값: URL에 연도 지정이 없으면 최신 연도 자동 선택
  React.useEffect(() => {
    if (fYear !== null) return;
    if (iaUrlY() != null) return;
    if (yearList.length) setFYearRaw(yearList[0]);
  }, [yearList, fYear]);
  const curYear = fYear || "";   // "" = 전체
  // 연도별 건수(탭 배지) — 다른 필터와 무관하게 연도 전체 건수
  const yearCount = React.useMemo(() => {
    const m = {}; list.forEach(a => { const y = iaYearStr(a); if (y) m[y] = (m[y] || 0) + 1; }); return m;
  }, [list]);

  // 필터 → 정렬 (클라이언트 처리, 함수로 분리: 데이터 많아지면 서버 쿼리로 교체 가능)
  const filtered = React.useMemo(
    () => iaFilterRows(list, { year: curYear, type: fType, sev: fSev, comp: fComp, hq: fHq }, { hqNameOf }),
    [list, curYear, fType, fSev, fComp, fHq, siteMap, hqMap]);
  const sorted = React.useMemo(() => iaSortRows(filtered, sortBy, placeOf), [filtered, sortBy, siteMap]);
  // 상단 요약: 선택 연도 범위(다른 필터와 무관, 연도만 반영)
  const yearScope = React.useMemo(() => iaFilterRows(list, { year: curYear }, { hqNameOf }), [list, curYear]);
  const yearRate = React.useMemo(
    () => (curYear ? iaCompanyYearRate(curYear, list, sites, headcounts, "off") : null),
    [curYear, list, sites, headcounts]);

  const del = async (a) => {
    if (!window.confirm(`이 재해 기록을 삭제할까요?\n(${hqNameOf(a) || placeOf(a) || "재해"} · ${iaDatePart(a.occurredAt)})\n되돌릴 수 없습니다.`)) return;
    try { await window.WV_API.deleteAccident(a.id); setList(prev => prev.filter(x => x.id !== a.id)); }
    catch (e) { alert("삭제 실패: " + (e.message || "")); }
  };

  // 엑셀 일괄등록 (과거 재해)
  const bulkRef = React.useRef(null);
  const normDate = (v) => {
    if (v == null || v === "") return "";
    if (typeof v === "number") { const d = new Date(Math.round((v - 25569) * 86400 * 1000)); return isNaN(d) ? "" : d.toISOString().slice(0, 10); }
    const s = String(v).trim().replace(/[.\/]/g, "-").replace(/-+/g, "-").replace(/-$/, "");
    const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    return "";
  };
  const importAccidents = async (file) => {
    if (!file) return;
    if (typeof XLSX === "undefined") { alert("엑셀 모듈 로드 대기중. 새로고침 후 시도해주세요."); return; }
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "", raw: false });
      if (!json.length) { alert("첫 시트에서 데이터를 찾지 못했습니다."); return; }
      const pick = (r, keys) => { for (const k of keys) { if (r[k] !== undefined && r[k] !== "") return String(r[k]).trim(); } return ""; };
      const byName = {}; sites.forEach(s => byName[String(s.사업장명).replace(/\s/g, "")] = s.id);
      const rows = json.map(r => {
        const date = normDate(pick(r, ["발생일", "발생일자", "발생일시"]));
        const time = pick(r, ["발생시각", "시각", "시간"]).match(/\d{1,2}:\d{2}/)?.[0] || "";
        const sevRaw = pick(r, ["재해정도", "상해정도", "severity"]);
        const sev = /사망/.test(sevRaw) ? "사망" : /3일\s*이상/.test(sevRaw) ? "3일 이상 휴업" : /3일\s*미만/.test(sevRaw) ? "3일 미만 휴업" : /응급/.test(sevRaw) ? "응급처치" : sevRaw;
        const seriousRaw = pick(r, ["중대재해", "중대"]);
        const siteNm = pick(r, ["사업장", "사업장명"]).replace(/\s/g, "");
        return {
          category: pick(r, ["재해구분", "구분"]) || "업무상 사고",
          hqName: pick(r, ["본부", "사업본부", "관리본부", "소속본부", "관리조직"]),
          occurredAt: date + (time ? "T" + time : ""),
          location: pick(r, ["발생장소", "장소", "사업장", "현장", "사업장명", "현장명"]),
          victimName: pick(r, ["재해자", "재해자명", "성명"]),
          birthDate: normDate(pick(r, ["생년월일", "생일", "출생일"])),
          employmentType: pick(r, ["고용형태"]) || "직영",
          accidentType: pick(r, ["발생형태", "재해형태", "유형"]),
          agentObject: pick(r, ["기인물", "기인물·가해물", "가해물"]),
          workDescription: pick(r, ["작업내용", "작업"]),
          circumstances: pick(r, ["재해경위", "경위", "재해발생경위", "상황"]),
          severity: sev,
          isSerious: /^(y|yes|예|o|true|중대|1)$/i.test(seriousRaw) || sev === "사망",
          lostDays: (() => { const n = parseInt(pick(r, ["휴업일수", "휴업일"])); return isNaN(n) ? null : n; })(),
          reportSubmittedDate: normDate(pick(r, ["고용노동부제출일", "재해조사표제출일", "제출일", "제출일자"])),
          compensationStatus: pick(r, ["산재진행", "산재처리", "산재상태", "보상상태"]) || "미신청(공상처리)",
          preventionMeasures: pick(r, ["재발방지대책", "재발방지", "대책"]),
          actionOwner: pick(r, ["조치담당자", "담당자"]),
          actionDueDate: normDate(pick(r, ["조치기한", "기한"])),
          riskReflected: /^(y|yes|예|o|true|반영|1)$/i.test(pick(r, ["위험성평가반영", "위험성평가"])),
          siteId: byName[siteNm] || null,
          createdBy: (window.WV_ACTOR ? window.WV_ACTOR.get(currentUser) : "") || currentUser?.name || "",
        };
      }).filter(r => r.occurredAt);
      if (!rows.length) { alert("발생일이 있는 행을 찾지 못했습니다. 열 이름을 확인해주세요."); return; }
      if (!window.confirm(`${rows.length}건의 재해를 등록합니다. 진행할까요?`)) return;
      const res = await window.WV_API.bulkAccidents(rows);
      alert(`재해 ${res.count}건 등록 완료`); reload();
    } catch (e) { alert("업로드 오류: " + (e.message || "")); }
  };

  // ── 색 태그 ──
  const compChip = (a) => {
    const c = iaReportCompliance(a);
    const map = { na: ["#6b7280", "#f3f4f6"], in: ["#166534", "#dcfce7"], over: ["#b91c1c", "#fee2e2"], missing: ["#92400e", "#fef3c7"] };
    const [fg, bg] = map[c.key] || map.na;
    return <span style={{ fontSize: 11, fontWeight: 700, color: fg, background: bg, padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap" }}>{c.label}</span>;
  };
  const compStatusChip = (v) => {
    if (!v) return <span style={{ color: "var(--fg-4)" }}>-</span>;
    const [fg, bg] = iaStatusColors(v);
    return <span style={{ fontSize: 11, fontWeight: 600, color: fg, background: bg, padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap" }}>{v}</span>;
  };
  const typeTag = (v) => v ? <span style={{ fontSize: 11, fontWeight: 600, color: "var(--primary)", background: "var(--primary-soft)", padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap" }}>{v}</span> : <span style={{ color: "var(--fg-4)" }}>-</span>;

  const TH = { padding: "10px 10px", textAlign: "left", fontSize: 12, fontWeight: 700, color: "var(--fg-2)", borderBottom: "2px solid var(--line)", whiteSpace: "nowrap" };
  const TD = { padding: "10px 10px", fontSize: 13, borderBottom: "1px solid var(--line)", verticalAlign: "middle" };

  return (
    <div className="content" style={{ maxWidth: 1180 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
        <div>
          <h1 className="content-title">산업재해 현황</h1>
          {!canWrite && <p className="meta" style={{ marginTop: 4, color: "var(--fg-3)" }}>조회 전용(재해자명 마스킹)</p>}
        </div>
        {canWrite && tab === "list" && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-secondary" onClick={() => bulkRef.current && bulkRef.current.click()} title="과거 재해를 엑셀로 한 번에 등록">
              <Icon name="upload" size={14} /> 엑셀 일괄등록
            </button>
            <input ref={bulkRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} onChange={e => { importAccidents(e.target.files[0]); e.target.value = ""; }} />
            <button className="btn btn-primary" onClick={() => setEditing("new")}>
              <Icon name="plus" size={14} /> 재해 등록
            </button>
          </div>
        )}
      </div>

      {/* 탭 */}
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid var(--line)", margin: "14px 0 18px" }}>
        {[...(canSeeRoster ? [["list", "재해 대장"]] : []), ["dash", "대시보드"], ["rate", "재해율 분석"]].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)}
            style={{ padding: "9px 16px", fontSize: 14, fontWeight: 700, cursor: "pointer", background: "none", border: "none",
              color: tab === k ? "var(--primary)" : "var(--fg-3)", borderBottom: "2px solid " + (tab === k ? "var(--primary)" : "transparent"), marginBottom: -1 }}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === "dash" && !loading && (
        <AccidentDashboard list={list} sites={sites} siteMap={siteMap} hqMap={hqMap} hqs={hqs} onOpenDetail={canSeeRoster ? openDetail : null}
          showSummaryList={!canSeeRoster} hqNameOf={hqNameOf} placeOf={placeOf} />
      )}

      {tab === "rate" && !loading && (
        <AccidentRateView list={list} sites={sites} siteMap={siteMap} hqMap={hqMap} headcounts={headcounts} canWrite={canWrite} onReload={reload} />
      )}

      {/* 연도 필터 탭 (재해일자 기준, 최신 연도 순) */}
      {tab === "list" && !loading && yearList.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {[["", "전체", list.length], ...yearList.map(y => [y, y + "년", yearCount[y] || 0])].map(([val, lbl, n]) => {
            const on = curYear === val;
            return (
              <button key={val || "all"} onClick={() => setFYear(val)}
                style={{ padding: "7px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", borderRadius: 8,
                  border: "1px solid " + (on ? "var(--primary)" : "var(--line)"),
                  background: on ? "var(--primary)" : "var(--bg-elev)", color: on ? "#fff" : "var(--fg-2)" }}>
                {lbl} <span style={{ fontWeight: 600, opacity: 0.85 }}>({n})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 통계 요약 (선택 연도 반영) */}
      {tab === "list" && !loading && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 12, margin: "0 0 18px" }}>
          {[
            { label: (curYear ? curYear + "년 " : "전체 ") + "재해 건수", value: yearScope.length, color: "var(--primary)" },
            { label: "중대재해", value: yearScope.filter(a => a.isSerious).length, color: "#dc2626" },
            { label: "재해자 수(출퇴근 제외)", value: iaVictimCount(yearScope), color: "#0369a1" },
            { label: "재해율" + (curYear ? "(" + curYear + ")" : ""), value: curYear ? iaRateFmt(yearRate) : "—", color: "#b45309" },
          ].map(c => (
            <div key={c.label} className="card" style={{ padding: "14px 16px" }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: c.color }}>{c.value}</div>
              <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 2 }}>{c.label}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "list" && (<>
      {/* 필터 */}
      {(() => { const flbl = { fontSize: 11, fontWeight: 600, color: "var(--fg-3)", marginBottom: 3, display: "block" };
      return (
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <div style={{ width: 200 }}><span style={flbl}>본부</span><KSelect searchable value={fHq} onChange={setFHq}
          options={["전체", ...hqOptions]} /></div>
        <div style={{ width: 170 }}><span style={flbl}>발생형태</span><KSelect value={fType} onChange={setFType}
          options={[{ value: "전체", label: "전체" }, ...IA_ACC_TYPES]} /></div>
        <div style={{ width: 150 }}><span style={flbl}>재해정도</span><KSelect value={fSev} onChange={setFSev}
          options={[{ value: "전체", label: "전체" }, ...IA_SEVERITIES]} /></div>
        <div style={{ width: 130 }}><span style={flbl}>조사표</span><KSelect value={fComp} onChange={setFComp}
          options={["전체", "해당없음", "기한 내", "기한 초과", "미입력"]} /></div>
        <div style={{ width: 170, marginLeft: "auto" }}><span style={flbl}>정렬</span><KSelect value={sortBy} onChange={setSortBy}
          options={IA_SORTS} /></div>
      </div>
      ); })()}

      {/* 범례 (표 태그 색과 같은 상수 IA_SEV_COLORS / iaStatusColors 사용) */}
      {!loading && filtered.length > 0 && (() => {
        const tag = (lbl, cols) => (
          <span style={{ display: "inline-flex", alignItems: "center", fontSize: 11, fontWeight: 700, color: cols[0], background: cols[1], padding: "2px 9px", borderRadius: 99, whiteSpace: "nowrap" }}>{lbl}</span>
        );
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "0 0 12px", fontSize: 12, color: "var(--fg-3)" }}>
            <b style={{ color: "var(--fg-2)", fontWeight: 700 }}>재해정도</b>
            {["사망", "3일 이상 휴업", "3일 미만 휴업", "응급처치", "업무상 질병"].map(s => <React.Fragment key={s}>{tag(s, iaSevColors(s))}</React.Fragment>)}
            <span style={{ width: 1, height: 14, background: "var(--line)", margin: "0 2px" }} />
            <b style={{ color: "var(--fg-2)", fontWeight: 700 }}>상태</b>
            {tag("요양 중", iaStatusColors("요양중"))}
            {tag("종결", iaStatusColors("치료종결"))}
            <span style={{ width: 1, height: 14, background: "var(--line)", margin: "0 2px" }} />
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "#dc2626" }}>● 중대재해</span>
          </div>
        );
      })()}

      {loading ? (
        <div style={{ textAlign: "center", padding: 60, color: "var(--fg-3)" }}><span className="login-spinner" style={{ width: 32, height: 32 }} /> 불러오는 중...</div>
      ) : filtered.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: "center", color: "var(--fg-3)", border: "1px dashed var(--line)" }}>
          <Icon name="alert" size={28} /><br />
          <div style={{ marginTop: 10, fontSize: 14 }}>{list.length === 0 ? "등록된 재해 기록이 없습니다." : "조건에 맞는 재해가 없습니다."}</div>
          {canWrite && list.length === 0 && <div style={{ fontSize: 12, color: "var(--fg-4)", marginTop: 6 }}>우측 상단 [재해 등록]으로 시작하세요.</div>}
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}>
            <thead>
              <tr>
                {["본부", "사업장 / 현장", "발생일", "재해자", "발생형태", "재해정도", "조사표", "산재진행", ""].map((h, i) => (
                  <th key={i} style={TH}>{h === "조사표"
                    ? <HeaderInfo label="조사표" title="재해조사표 제출 제외 기준"
                        lines={["출퇴근 재해", "휴업일수 3일 미만(응급처치·3일 미만 휴업)"]} />
                    : h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map(a => {
                const open = expandedId === a.id;
                return (
                  <React.Fragment key={a.id}>
                    <tr id={"acc-row-" + a.id} onClick={() => setExpandedId(open ? null : a.id)}
                      style={{ cursor: "pointer", background: a.isSerious ? "rgba(220,38,38,0.05)" : (open ? "var(--bg)" : "transparent") }}>
                      <td style={{ ...TD, fontWeight: 700 }}>{hqNameOf(a) || "-"}</td>
                      <td style={TD}>
                        <div style={{ fontWeight: 700 }}>{placeOf(a) || "(미지정)"}{a.isSerious && <span style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 800, color: "#dc2626" }}>● 중대재해</span>}</div>
                        {a.category && <div style={{ fontSize: 11, color: "var(--fg-3)" }}>{a.category}</div>}
                      </td>
                      <td style={{ ...TD, whiteSpace: "nowrap" }}>{iaDatePart(a.occurredAt) || "-"}</td>
                      <td style={{ ...TD, whiteSpace: "nowrap" }}>{a.victimName || "-"}</td>
                      <td style={TD}>{typeTag(a.accidentType)}</td>
                      <td style={{ ...TD, whiteSpace: "nowrap" }}>{a.severity
                        ? (() => { const [fg, bg] = iaSevColors(a.severity); return <span style={{ fontSize: 11, fontWeight: 700, color: fg, background: bg, padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap" }}>{a.severity}</span>; })()
                        : <span style={{ color: "var(--fg-4)" }}>-</span>}</td>
                      <td style={TD}>{compChip(a)}</td>
                      <td style={TD}>{compStatusChip(a.compensationStatus)}</td>
                      <td style={{ ...TD, textAlign: "right", color: "var(--fg-4)", whiteSpace: "nowrap" }}>{open ? "▲" : "▼"}</td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={9} style={{ padding: "10px 16px 18px", background: "var(--bg-elev)", borderBottom: "1px solid var(--line)" }}>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, fontSize: 13, border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden", background: "var(--line)" }}>
                            <IADetail label="본부" v={hqNameOf(a)} />
                            <IADetail label="재해구분" v={a.category} />
                            <IADetail label="발생일" v={iaDatePart(a.occurredAt) + (a.occurredTimeUnknown ? " (시각 미상)" : ((a.occurredAt || "").slice(11, 16) ? " " + (a.occurredAt || "").slice(11, 16) : ""))} />
                            <IADetail label="발생형태" v={a.accidentType} />
                            <IADetail label="재해정도" v={a.severity} />
                            <IADetail label="중대재해" v={a.isSerious ? "해당(중대재해)" : "해당 없음"} />
                            <IADetail label="산재 진행상태" v={a.compensationStatus} />
                            <IADetail label="재해자명" v={a.victimName} />
                            <IADetail label="생년월일 · 나이" v={a.birthDate ? `${iaDatePart(a.birthDate)}${iaAgeAt(a.birthDate, a.occurredAt) != null ? ` (발생일 기준 ${iaAgeAt(a.birthDate, a.occurredAt)}세)` : ""}` : ""} />
                            <IADetail label="고용형태" v={a.employmentType} />
                            <IADetail label="발생장소" v={a.location} />
                            <IADetail label="기인물·가해물" v={a.agentObject} />
                            <IADetail label="재해 경위" v={a.circumstances} full />
                            <IADetail label="작업 내용" v={a.workDescription} />
                            <IADetail label="휴업일수" v={a.lostDays != null ? `${a.lostDays}일` : ""} />
                            <IADetail label="예상 복귀일" v={iaDatePart(a.expectedReturnDate)} />
                            <IADetail label="재해조사표 제출일(고용노동부)" v={iaDatePart(a.reportSubmittedDate)} />
                            <IADetail label="재발방지대책" v={a.preventionMeasures} full />
                            <IADetail label="조치 담당자" v={a.actionOwner} />
                            <IADetail label="조치 기한" v={iaDatePart(a.actionDueDate)} />
                            <IADetail label="조치 완료" v={a.actionCompleted ? `완료 (${iaDatePart(a.actionCompletedDate) || "-"})` : "미완료"} />
                            <IADetail label="위험성평가 반영" v={a.riskReflected ? "반영함" : "미반영"} />
                            <IADetail label="작성자" v={a.createdBy} />
                            <IADetail label="작성일" v={iaDatePart(a.createdAt)} />
                          </div>
                          {canWrite && (
                            <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
                              <button className="btn btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); setEditing(a); }}><Icon name="edit" size={13} /> 수정</button>
                              <button className="btn btn-sm" style={{ color: "#b91c1c", border: "1px solid #fecaca", background: "#fff" }} onClick={(e) => { e.stopPropagation(); del(a); }}>삭제</button>
                              <span style={{ flex: 1 }} />
                              {bcSet.has(String(a.id)) ? (
                                <>
                                  <span style={{ alignSelf: "center", fontSize: 11.5, fontWeight: 700, color: "#15803d" }}>● 사고 사례 전파됨</span>
                                  <button className="btn btn-sm" style={{ border: "1px solid var(--line)", background: "#fff" }} onClick={(e) => { e.stopPropagation(); setBroadcasting(a); }}>전파 카드 수정</button>
                                </>
                              ) : (
                                <button className="btn btn-sm" style={{ color: "#fff", background: "#dc2626", border: "1px solid #dc2626", fontWeight: 700 }} onClick={(e) => { e.stopPropagation(); setBroadcasting(a); }}>📢 사고 사례 전파에 올리기</button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </>)}

      {editing && (
        <AccidentFormModal
          initial={editing === "new" ? null : editing}
          sites={sites} hqs={hqs} hqMap={hqMap}
          currentUser={currentUser}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
      {broadcasting && (
        <AccidentBroadcastModal
          accident={broadcasting}
          already={bcSet.has(String(broadcasting.id))}
          currentUser={currentUser}
          onClose={() => setBroadcasting(null)}
          onDone={() => { setBroadcasting(null); reload(); }}
        />
      )}
    </div>
  );
};

// ── 사고 사례 전파 모달 — 개인정보 뺀 '중대재해 사이렌'형 카드 미리보기·편집 후 공개 ──
const AccidentBroadcastModal = ({ accident: a, already, currentUser, onClose, onDone }) => {
  const ym = (() => { const m = String(a.occurredAt || "").match(/(\d{4})-(\d{1,2})/); return m ? `${m[1]}년 ${parseInt(m[2])}월` : ""; })();
  const sev = (a.severity || "") + (a.isSerious ? " (중대재해)" : "");
  const type = a.accidentType || "재해";
  // 서버와 동일한 기본 문안(개인정보 제외)
  const defaultBody = (() => {
    const L = [];
    if (ym) L.push(`● 발생시기: ${ym}`);
    if (a.accidentType) L.push(`● 재해형태: ${a.accidentType}`);
    if (sev.trim()) L.push(`● 재해정도: ${sev.trim()}`);
    if (a.agentObject) L.push(`● 기인물·가해물: ${a.agentObject}`);
    if (a.workDescription) L.push(`● 작업내용: ${a.workDescription}`);
    if (a.circumstances) L.push(`\n[ 재해 경위 ]\n${a.circumstances}`);
    if (a.preventionMeasures) L.push(`\n[ 재발방지대책 ]\n${a.preventionMeasures}`);
    return L.join("\n");
  })();
  const [title, setTitle] = React.useState(`[사고사례] ${ym ? ym + " · " : ""}${type}`);
  const [body, setBody] = React.useState(defaultBody);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const canvasRef = React.useRef(null);

  // 사이렌형 포스터 그리기(개인정보·현장명 없음)
  const drawPoster = React.useCallback(() => {
    const cv = canvasRef.current; if (!cv) return;
    const W = 800, H = 1100; cv.width = W; cv.height = H;
    const g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    // 상단 빨간 띠
    g.fillStyle = "#c81e1e"; g.fillRect(0, 0, W, 150);
    g.fillStyle = "#fff"; g.textAlign = "center";
    g.font = "800 30px sans-serif"; g.fillText("⚠ 사 고 사 례 전 파", W / 2, 70);
    g.font = "700 22px sans-serif"; g.fillText("우리 회사에서 발생한 재해입니다 · 다시는 없도록", W / 2, 112);
    // 재해형태 큰 제목
    g.fillStyle = "#111"; g.font = "800 44px sans-serif"; g.textAlign = "center";
    wrapText(g, type, W / 2, 230, W - 100, 52);
    // 메타 박스 — 라벨(좌) + 값(우), 값이 길면 줄바꿈하고 그만큼 아래로
    const rows = [["발생시기", ym || "-"], ["재해정도", (sev.trim() || "-")], ["기인물·가해물", a.agentObject || "-"], ["작업내용", a.workDescription || "-"]];
    let y = 340; g.textAlign = "left";
    rows.forEach(([k, v]) => {
      g.fillStyle = "#c81e1e"; g.font = "800 22px sans-serif"; g.fillText("● " + k, 70, y);
      g.fillStyle = "#222"; g.font = "400 22px sans-serif";
      const endY = wrapText(g, v, 305, y, W - 375, 30);
      y = Math.max(y, endY) + 36;
    });
    // 경위
    y += 8; g.fillStyle = "#c81e1e"; g.font = "800 24px sans-serif"; g.fillText("[ 재해 경위 ]", 70, y); y += 36;
    g.fillStyle = "#222"; g.font = "400 21px sans-serif"; y = wrapText(g, a.circumstances || "-", 70, y, W - 140, 30) + 26;
    // 재발방지대책
    g.fillStyle = "#15803d"; g.font = "800 24px sans-serif"; g.fillText("[ 재발방지대책 ]", 70, y); y += 36;
    g.fillStyle = "#166534"; g.font = "600 21px sans-serif"; wrapText(g, a.preventionMeasures || "-", 70, y, W - 140, 30);
    // 하단 띠
    g.fillStyle = "#c81e1e"; g.fillRect(0, H - 54, W, 54);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.font = "700 20px sans-serif";
    g.fillText("윌앤비전 안전보건 · 사고 사례 전파", W / 2, H - 20);
  }, [a, ym, sev, type]);
  React.useEffect(() => { drawPoster(); }, [drawPoster]);

  const publish = async () => {
    setBusy(true); setErr("");
    try {
      let thumbUrl = "";
      try {
        const blob = await new Promise(r => canvasRef.current.toBlob(r, "image/jpeg", 0.85));
        if (blob) {
          const file = new File([blob], `사고사례_${a.id}.jpg`, { type: "image/jpeg" });
          const up = await window.WV_API.uploadFile(file);
          if (up && up.url) thumbUrl = up.url;
        }
      } catch (_) {}
      await window.WV_API.broadcastAccident(a.id, { title, content: body, thumbUrl, subCategory: a.accidentType || "사고사례", authorName: (currentUser && currentUser.name) || "안전보건" });
      onDone();
    } catch (e) { setErr(e.message || "공개 실패"); setBusy(false); }
  };
  const takeDown = async () => {
    if (!window.confirm("이 재해의 사고 사례 카드를 내릴까요? (사고 사례 전파에서 삭제됩니다)")) return;
    setBusy(true); setErr("");
    try { await window.WV_API.unbroadcastAccident(a.id); onDone(); }
    catch (e) { setErr(e.message || "내리기 실패"); setBusy(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 820, width: "94%" }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>📢 사고 사례 전파 {already ? "수정" : "올리기"}</h2>
          <button onClick={onClose} style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "var(--fg-3)" }}>×</button>
        </div>
        <div style={{ padding: "4px 20px 10px", fontSize: 12.5, color: "#92400e", background: "#fffbeb", borderRadius: 8, margin: "0 0 14px", lineHeight: 1.6 }}>
          재해자 이름·생년월일·현장(사업장)명은 <b>표시되지 않습니다</b>. 아래 내용에 개인을 특정할 표현이 없는지 한 번 더 확인하고 공개하세요. 사고 사례 전파는 <b>모든 사용자</b>가 봅니다.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 16, alignItems: "start" }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-3)" }}>제목</label>
            <input value={title} onChange={e => setTitle(e.target.value)} className="field-input" style={{ width: "100%", margin: "4px 0 12px" }} />
            <label style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-3)" }}>내용(개인정보 제외 · 수정 가능)</label>
            <textarea value={body} onChange={e => setBody(e.target.value)} rows={14}
              style={{ width: "100%", marginTop: 4, border: "1px solid var(--line)", borderRadius: 8, padding: 10, fontSize: 13, lineHeight: 1.6, resize: "vertical", fontFamily: "inherit" }} />
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-3)", marginBottom: 4 }}>카드 미리보기</div>
            <canvas ref={canvasRef} style={{ width: "100%", border: "1px solid var(--line)", borderRadius: 8 }} />
          </div>
        </div>
        {err && <div style={{ color: "#b91c1c", fontSize: 13, marginTop: 10 }}>{err}</div>}
        <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "flex-end", flexWrap: "wrap" }}>
          {already && <button className="btn btn-sm" style={{ color: "#b91c1c", border: "1px solid #fecaca", background: "#fff", marginRight: "auto" }} disabled={busy} onClick={takeDown}>전파 내리기</button>}
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>취소</button>
          <button className="btn btn-primary" onClick={publish} disabled={busy}>{busy ? "처리 중…" : (already ? "수정 공개" : "사고 사례 전파에 올리기")}</button>
        </div>
      </div>
    </div>
  );
};

// 캔버스 줄바꿈 헬퍼 — 다음 y 반환
function wrapText(g, text, x, y, maxW, lh, hangX) {
  const words = String(text || "").split("");
  let line = "", cy = y;
  for (const ch of words) {
    if (ch === "\n") { g.fillText(line, x, cy); line = ""; cy += lh; continue; }
    const test = line + ch;
    if (g.measureText(test).width > maxW && line) { g.fillText(line, x, cy); line = ch; cy += lh; }
    else line = test;
  }
  if (line) { g.fillText(line, x, cy); }
  return cy;
}

const IADetail = ({ label, v, full }) => (
  <div style={{ gridColumn: full ? "1 / -1" : "auto", background: "var(--bg-elev)", padding: "8px 12px" }}>
    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--fg-3)", marginBottom: 3 }}>{label}</div>
    <div style={{ whiteSpace: "pre-wrap", color: v ? "var(--fg)" : "var(--fg-4)" }}>{v || "-"}</div>
  </div>
);

// 사업장 콤보박스 — 검색(초성 포함) + 직접 입력(미등록 현장) + 종료 사업장 하단 분리
function AccSiteCombo({ options = [], allSites = [], hqMap = {}, scoped = false, siteId = "", customName = "", onPickSite, onCustom, onClearSite }) {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const wrapRef = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) { setOpen(false); setQ(""); } };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  const isEnded = (s) => { const v = s.상태 || s.status; return v === "inactive" || v === "종료" || v === "비활성"; };
  const selected = allSites.find(s => String(s.id) === String(siteId));
  const nameOf = (s) => ((!scoped && hqMap[String(s.hqId)]?.name) ? `[${hqMap[String(s.hqId)].name}] ` : "") + s.사업장명;
  const qt = q.trim(); const kw = qt.toLowerCase();
  const cho = (typeof isChosungQuery === "function") && isChosungQuery(qt);
  const choKw = qt.replace(/\s/g, "");
  const match = (s) => {
    if (!kw) return true;
    const nm = String(s.사업장명 || "");
    if (nm.toLowerCase().includes(kw)) return true;
    if (cho && typeof toChosung === "function") return toChosung(nm).includes(choKw);
    return false;
  };
  const filtered = options.filter(match);
  const active = filtered.filter(s => !isEnded(s));
  const ended = filtered.filter(isEnded);
  const exact = options.some(s => String(s.사업장명).trim() === qt);
  const inputVal = open ? q : (selected ? selected.사업장명 : (customName || ""));
  const rowStyle = (on, muted) => ({ padding: "8px 12px", fontSize: 13, cursor: "pointer", background: on ? "var(--primary-soft, #eef3ff)" : "transparent", fontWeight: on ? 700 : 400, color: muted ? "var(--fg-3)" : "var(--fg)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" });
  const Row = (s) => {
    const on = String(s.id) === String(siteId);
    return (
      <div key={s.id} onClick={() => { onPickSite && onPickSite(String(s.id)); setOpen(false); setQ(""); }}
        style={rowStyle(on, isEnded(s))}
        onMouseEnter={e => { if (!on) e.currentTarget.style.background = "var(--bg-sunk, #f3f5f9)"; }}
        onMouseLeave={e => { if (!on) e.currentTarget.style.background = on ? "var(--primary-soft,#eef3ff)" : "transparent"; }}>
        {nameOf(s)}{isEnded(s) ? "  (종료)" : ""}
      </div>
    );
  };
  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <input type="text" className="field-input" value={inputVal}
        onChange={e => { setQ(e.target.value); if (!open) setOpen(true); }}
        onFocus={() => { setOpen(true); setQ(""); }}
        onKeyDown={e => { if (e.key === "Enter" && qt && !exact) { onCustom && onCustom(qt); setOpen(false); setQ(""); e.preventDefault(); } }}
        placeholder="사업장 검색 또는 직접 입력(미등록 현장)" />
      <span aria-hidden="true" style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#999", fontSize: 10 }}>▼</span>
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 2px)", left: 0, right: 0, zIndex: 1200, maxHeight: 260, overflowY: "auto", background: "var(--bg-elev, #fff)", border: "1px solid var(--line, #d5dce6)", borderRadius: 7, boxShadow: "0 8px 24px rgba(0,0,0,.16)" }}>
          {qt && !exact && (
            <div onClick={() => { onCustom && onCustom(qt); setOpen(false); setQ(""); }}
              style={{ padding: "9px 12px", fontSize: 13, cursor: "pointer", fontWeight: 700, color: "var(--primary)", borderBottom: "1px solid var(--line-2, #eef1f5)" }}>
              ✎ "{qt}" 직접 입력 <span style={{ color: "var(--fg-4)", fontWeight: 500 }}>(미등록 현장)</span>
            </div>
          )}
          <div onClick={() => { onClearSite && onClearSite(); setOpen(false); setQ(""); }}
            style={{ padding: "8px 12px", fontSize: 13, cursor: "pointer", color: "var(--fg-3)" }}>
            — 미등록 현장(선택 안 함) —
          </div>
          {active.map(Row)}
          {ended.length > 0 && (
            <div style={{ padding: "6px 12px", fontSize: 11, fontWeight: 700, color: "var(--fg-4)", background: "var(--bg-sunk, #f3f5f9)", borderTop: "1px solid var(--line-2, #eef1f5)", textAlign: "center" }}>
              ─── 종료 사업장 ───
            </div>
          )}
          {ended.map(Row)}
          {active.length + ended.length === 0 && qt && (
            <div style={{ padding: "10px 12px", fontSize: 12.5, color: "var(--fg-3)" }}>등록 사업장 없음 · 위 "직접 입력"으로 추가</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── 등록/수정 모달 ──
const AccidentFormModal = ({ initial, sites, hqs, hqMap, currentUser, onClose, onSaved }) => {
  const isEdit = !!initial;
  const [f, setF] = React.useState(() => ({
    siteId: initial?.siteId || "",
    hqName: initial?.hqName || "",
    category: initial?.category || "업무상 사고",
    occurredDate: iaDatePart(initial?.occurredAt) || "",
    occurredTime: (initial?.occurredAt || "").slice(11, 16) || "",
    occurredTimeUnknown: !!initial?.occurredTimeUnknown,
    location: initial?.location || "",
    victimName: initial?.victimName || "",
    birthDate: iaDatePart(initial?.birthDate) || "",
    employmentType: initial?.employmentType || "직영",
    accidentType: initial?.accidentType || "",
    agentObject: initial?.agentObject || "",
    workDescription: initial?.workDescription || "",
    circumstances: initial?.circumstances || "",
    severity: initial?.severity || "",
    isSerious: !!initial?.isSerious,
    lostDays: initial?.lostDays != null ? String(initial.lostDays) : "",
    expectedReturnDate: iaDatePart(initial?.expectedReturnDate) || "",
    reportSubmittedDate: iaDatePart(initial?.reportSubmittedDate) || "",
    compensationStatus: initial?.compensationStatus || "미신청(공상처리)",
    preventionMeasures: initial?.preventionMeasures || "",
    actionOwner: initial?.actionOwner || "",
    actionDueDate: iaDatePart(initial?.actionDueDate) || "",
    actionCompleted: !!initial?.actionCompleted,
    actionCompletedDate: iaDatePart(initial?.actionCompletedDate) || "",
    riskReflected: !!initial?.riskReflected,
  }));
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState("");
  const upd = (k, v) => setF(s => ({ ...s, [k]: v }));

  const sitesSorted = React.useMemo(() => [...sites].sort((a, b) =>
    String((hqMap[String(a.hqId)]?.name) || "").localeCompare(String((hqMap[String(b.hqId)]?.name) || ""), "ko") ||
    String(a.사업장명 || "").localeCompare(String(b.사업장명 || ""), "ko")), [sites, hqMap]);

  // 본부 선택 목록 — 실제 본부(hq) 테이블 기준(동부캐리어 등 포함, 명칭도 사업장과 통일). sortOrder → 이름 순.
  const hqNames = React.useMemo(() => {
    const sorted = [...(hqs || [])].sort((a, b) =>
      (a.sortOrder || 0) - (b.sortOrder || 0) || String(a.name || "").localeCompare(String(b.name || ""), "ko"));
    const set = [...new Set(sorted.map(h => h.name).filter(Boolean))];
    // 저장된 본부명이 목록에 없으면 포함(= '목록 외' 꼬리표 방지, 값 보존)
    if (f.hqName && !set.includes(f.hqName)) set.push(f.hqName);
    return set;
  }, [hqs, f.hqName]);
  // 사업장 id → 그 사업장의 본부명
  const siteHqName = (sid) => { const s = sites.find(x => String(x.id) === String(sid)); return s ? (hqMap[String(s.hqId)]?.name || "") : ""; };
  // 선택한 본부에 속한 사업장만 표시(본부 미선택 시 전체).
  // 본부명 → 본부 id로 찾아 사업장의 hqId와 매칭(이름 공백/표기 차이에 영향 없이 정확).
  // 본부에 등록 사업장이 없으면 목록은 '미등록 현장'만 남음(전체로 되돌리지 않음).
  const siteOptions = React.useMemo(() => {
    if (!f.hqName) return sitesSorted;
    const selHq = (hqs || []).find(h => h.name === f.hqName);
    if (!selHq) return sitesSorted;   // 본부 테이블에 없는 값(예외)일 때만 전체
    return sitesSorted.filter(s => String(s.hqId) === String(selHq.id));
  }, [sitesSorted, f.hqName, hqs]);
  // 본부 변경: 현재 선택된 사업장이 그 본부 소속이 아니면 사업장 비움
  const onHqChange = (val) => {
    const hq = val === "__other__" ? f.hqName : val;
    setF(s => ({ ...s, hqName: hq, siteId: (s.siteId && siteHqName(s.siteId) === hq) ? s.siteId : "" }));
  };
  // 사업장 선택: 그 사업장의 본부를 자동으로 채움(자동 매칭)
  const onSiteChange = (val) => {
    setF(s => { const hq = siteHqName(val); return { ...s, siteId: val, hqName: (val && hq) ? hq : s.hqName }; });
  };

  const save = async () => {
    if (!f.occurredDate) { setErr("발생일을 입력해주세요."); return; }
    if (!f.accidentType) { setErr("발생형태를 선택해주세요."); return; }
    if (!f.severity) { setErr("재해정도를 선택해주세요."); return; }
    setSaving(true); setErr("");
    const occurredAt = f.occurredDate + (!f.occurredTimeUnknown && f.occurredTime ? "T" + f.occurredTime : "");
    const payload = {
      siteId: parseInt(f.siteId) || null,
      hqName: (f.hqName || "").trim(),
      category: f.category,
      occurredAt,
      occurredTimeUnknown: f.occurredTimeUnknown,
      location: f.location, victimName: f.victimName, birthDate: f.birthDate, employmentType: f.employmentType,
      accidentType: f.accidentType, agentObject: f.agentObject, workDescription: f.workDescription,
      circumstances: f.circumstances, severity: f.severity, isSerious: f.isSerious,
      lostDays: f.lostDays === "" ? null : (parseInt(f.lostDays) || 0),
      expectedReturnDate: f.expectedReturnDate, reportSubmittedDate: f.reportSubmittedDate,
      compensationStatus: f.compensationStatus, preventionMeasures: f.preventionMeasures,
      actionOwner: f.actionOwner, actionDueDate: f.actionDueDate,
      actionCompleted: f.actionCompleted, actionCompletedDate: f.actionCompleted ? f.actionCompletedDate : "",
      riskReflected: f.riskReflected,
      createdBy: isEdit ? (initial.createdBy || "") : ((window.WV_ACTOR ? window.WV_ACTOR.get(currentUser) : "") || currentUser?.name || ""),
    };
    try {
      if (isEdit) await window.WV_API.updateAccident(initial.id, payload);
      else await window.WV_API.createAccident(payload);
      onSaved();
    } catch (e) { setErr(e.message || "저장 실패"); setSaving(false); }
  };

  // 계산 미리보기
  const preview = iaReportCompliance({ category: f.category, severity: f.severity, occurredAt: f.occurredDate, reportSubmittedDate: f.reportSubmittedDate });

  const L = { display: "block", fontSize: 12, fontWeight: 700, color: "var(--fg-2)", marginBottom: 5 };
  const half = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 };

  return (
    <div className="modal-overlay" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "flex-start", justifyContent: "center", zIndex: 1000, padding: "40px 16px", overflowY: "auto" }}>
      <div className="card" style={{ width: "100%", maxWidth: 720, padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{isEdit ? "재해 수정" : "재해 등록"}</h2>
          <button onClick={onClose} style={{ border: "none", background: "none", fontSize: 22, cursor: "pointer", color: "var(--fg-3)" }}>×</button>
        </div>

        {err && <div style={{ background: "#fee2e2", color: "#b91c1c", padding: "8px 12px", borderRadius: 8, fontSize: 13, marginBottom: 12 }}>{err}</div>}

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={half}>
            <div>
              <label style={L}>본부 <span style={{ color: "var(--fg-4)", fontWeight: 500 }}>(관리 조직)</span></label>
              <KSelect searchable value={hqNames.includes(f.hqName) ? f.hqName : (f.hqName ? "__other__" : "")} onChange={onHqChange}
                placeholder="— 본부 선택 —"
                options={[{ value: "", label: "— 본부 선택 —" }, ...hqNames.map(h => ({ value: h, label: h })),
                  ...(f.hqName && !hqNames.includes(f.hqName) ? [{ value: "__other__", label: `${f.hqName} (목록 외)` }] : [])]} />
            </div>
            <div>
              <label style={L}>사업장 <span style={{ color: "var(--fg-4)", fontWeight: 500 }}>(등록 사업장은 선택, 미등록은 직접 입력)</span></label>
              <AccSiteCombo options={siteOptions} allSites={sites} hqMap={hqMap} scoped={!!f.hqName}
                siteId={f.siteId} customName={f.location}
                onPickSite={(id) => onSiteChange(id)}
                onCustom={(txt) => setF(s => ({ ...s, siteId: "", location: txt }))}
                onClearSite={() => setF(s => ({ ...s, siteId: "" }))} />
            </div>
          </div>

          <div>
            <label style={L}>재해구분 *</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {IA_CATEGORIES.map(c => {
                const on = f.category === c;
                return (
                  <button key={c} type="button" onClick={() => upd("category", c)}
                    style={{ cursor: "pointer", fontSize: 13, fontWeight: 700, padding: "8px 16px", borderRadius: 999,
                      border: on ? "1.5px solid var(--primary)" : "1px solid var(--line)",
                      background: on ? "var(--primary)" : "#fff", color: on ? "#fff" : "var(--fg-2)" }}>{c}</button>
                );
              })}
            </div>
          </div>

          <div style={half}>
            <div>
              <label style={L}>발생일 *</label>
              <input type="date" className="field-input" min="1920-01-01" max={new Date().toISOString().slice(0, 10)} value={f.occurredDate} onChange={e => upd("occurredDate", e.target.value)} />
            </div>
            <div>
              <label style={L}>발생시각 <span style={{ color: "var(--fg-4)", fontWeight: 500 }}>(10분 단위)</span></label>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <KTime value={f.occurredTime} disabled={f.occurredTimeUnknown} onChange={e => upd("occurredTime", e.target.value)} style={{ padding: "8px 8px" }} />
                <label style={{ fontSize: 12, whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 4 }}>
                  <input type="checkbox" checked={f.occurredTimeUnknown} onChange={e => upd("occurredTimeUnknown", e.target.checked)} /> 미상
                </label>
              </div>
            </div>
          </div>

          <div style={half}>
            <div><label style={L}>발생장소</label><input className="field-input" value={f.location} onChange={e => upd("location", e.target.value)} placeholder="계단, 주차장, 기계실 등" /></div>
            <div><label style={L}>재해자명 <span style={{ color: "var(--fg-4)", fontWeight: 500 }}>(민감정보)</span></label><input className="field-input" value={f.victimName} onChange={e => upd("victimName", e.target.value)} placeholder="실명 또는 이니셜" /></div>
          </div>

          <div style={half}>
            <div><label style={L}>생년월일 <span style={{ color: "var(--fg-4)", fontWeight: 500 }}>(연령대 분석용)</span></label>
              <input type="date" className="field-input" value={f.birthDate} min="1920-01-01" max={new Date().toISOString().slice(0, 10)}
                onChange={e => upd("birthDate", e.target.value)} /></div>
            <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 9 }}>
              <span style={{ fontSize: 13, color: "var(--fg-3)" }}>
                {(() => { const age = iaAgeAt(f.birthDate, f.occurredDate); return (f.birthDate && f.occurredDate && age != null)
                  ? <>발생일 기준 <b style={{ color: "var(--fg)" }}>{age}세</b> · {iaAgeBand(age)}</>
                  : "생년월일·발생일 입력 시 나이 자동 계산"; })()}
              </span>
            </div>
          </div>

          <div style={half}>
            <div>
              <label style={L}>고용형태</label>
              <KSelect value={f.employmentType} onChange={v => upd("employmentType", v)} options={IA_EMP_TYPES} />
            </div>
            <div>
              <label style={L}>발생형태 *</label>
              <KSelect searchable value={f.accidentType} onChange={v => upd("accidentType", v)} placeholder="— 선택 —"
                options={[{ value: "", label: "— 선택 —" }, ...IA_ACC_TYPES]} />
            </div>
          </div>

          <div style={half}>
            <div>
              <label style={L}>재해정도 *</label>
              <KSelect value={f.severity} onChange={v => upd("severity", v)} placeholder="— 선택 —"
                options={[{ value: "", label: "— 선택 —" }, ...IA_SEVERITIES]} />
            </div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 16, paddingBottom: 8 }}>
              <label style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, color: f.isSerious ? "#dc2626" : "var(--fg-2)" }}>
                <input type="checkbox" checked={f.isSerious} onChange={e => upd("isSerious", e.target.checked)} /> 중대재해
              </label>
            </div>
          </div>

          <div><label style={L}>기인물·가해물</label><input className="field-input" value={f.agentObject} onChange={e => upd("agentObject", e.target.value)} /></div>
          <div><label style={L}>작업 내용</label><textarea className="field-input" rows={2} value={f.workDescription} onChange={e => upd("workDescription", e.target.value)} /></div>
          <div><label style={L}>재해 경위</label><textarea className="field-input" rows={3} value={f.circumstances} onChange={e => upd("circumstances", e.target.value)} /></div>

          <div style={half}>
            <div><label style={L}>휴업일수</label><input type="number" className="field-input" value={f.lostDays} onChange={e => upd("lostDays", e.target.value)} placeholder="일" /></div>
            <div><label style={L}>예상 복귀일</label><input type="date" min="1920-01-01" max="2100-12-31" className="field-input" value={f.expectedReturnDate} onChange={e => upd("expectedReturnDate", e.target.value)} /></div>
          </div>

          {/* 법정 관리 */}
          <div style={{ padding: "12px 14px", background: "var(--primary-soft)", borderRadius: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--fg-2)", marginBottom: 8 }}>재해조사표 (고용노동부 제출일 기준)</div>
            <div style={half}>
              <div><label style={L}>고용노동부 제출일자</label><input type="date" min="1920-01-01" max="2100-12-31" className="field-input" value={f.reportSubmittedDate} onChange={e => upd("reportSubmittedDate", e.target.value)} /></div>
              <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 8, fontSize: 12.5 }}>
                <span>대상 여부: <b>{preview.required ? "제출 대상" : "해당없음"}</b>
                  {preview.required && preview.deadline && <> · 기한 <b>{preview.deadline}</b> · <b style={{ color: preview.key === "over" ? "#b91c1c" : preview.key === "in" ? "#166534" : "#92400e" }}>{preview.label}</b></>}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label style={L}>산재 처리 상태</label>
            <KSelect value={f.compensationStatus} onChange={v => upd("compensationStatus", v)} options={IA_COMP_STATUS} />
          </div>

          {/* 사후 조치 */}
          <div><label style={L}>재발방지대책</label><textarea className="field-input" rows={2} value={f.preventionMeasures} onChange={e => upd("preventionMeasures", e.target.value)} /></div>
          <div style={half}>
            <div><label style={L}>조치 담당자</label><input className="field-input" value={f.actionOwner} onChange={e => upd("actionOwner", e.target.value)} /></div>
            <div><label style={L}>조치 기한</label><input type="date" min="1920-01-01" max="2100-12-31" className="field-input" value={f.actionDueDate} onChange={e => upd("actionDueDate", e.target.value)} /></div>
          </div>
          <div style={half}>
            <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 8 }}>
              <label style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={f.actionCompleted} onChange={e => upd("actionCompleted", e.target.checked)} /> 조치 완료
              </label>
            </div>
            <div><label style={L}>완료일</label><input type="date" min="1920-01-01" max="2100-12-31" className="field-input" value={f.actionCompletedDate} disabled={!f.actionCompleted} onChange={e => upd("actionCompletedDate", e.target.value)} /></div>
          </div>
          <label style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" checked={f.riskReflected} onChange={e => upd("riskReflected", e.target.checked)} /> 위험성평가(수시평가) 반영함
          </label>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={saving}>취소</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "저장 중..." : (isEdit ? "수정 저장" : "등록")}</button>
        </div>
      </div>
    </div>
  );
};

// ───────────────────────── 대시보드 (2단계) ─────────────────────────
const IA_sevColor = (x) => x === "사망" ? "#dc2626" : (x || "").indexOf("3일 이상") >= 0 ? "#d97706" : "#6e6e73";

// 가로 막대 리스트
const IAHBars = ({ data, unit }) => {
  const max = Math.max(...data.map(d => d.v), 1);
  if (!data.length) return <div style={{ color: "var(--fg-4)", fontSize: 12.5, padding: "8px 0" }}>데이터 없음</div>;
  return (
    <div>
      {data.map((d, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, margin: "7px 0", fontSize: 12.5 }}>
          <div style={{ width: 120, textAlign: "right", color: "var(--fg-2)", flexShrink: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={d.l}>{d.l}</div>
          <div style={{ flex: 1, background: "#f0f1f4", borderRadius: 5, height: 18 }}>
            <div style={{ width: (d.v / max * 100) + "%", height: "100%", borderRadius: 5, background: d.color || "var(--primary)" }} />
          </div>
          <div style={{ width: 40, fontWeight: 700, color: "var(--fg-2)" }}>{d.vLabel != null ? d.vLabel : d.v}{unit || ""}</div>
        </div>
      ))}
    </div>
  );
};

const AccidentDashboard = ({ list, sites, siteMap, hqMap, hqs, onOpenDetail, showSummaryList, hqNameOf, placeOf }) => {
  const [range, setRange] = React.useState("12");
  const [hover, setHover] = React.useState(null);   // 월 인덱스
  const [hqBasis, setHqBasis] = React.useState("all");   // 본부별 재해 건수 기준: all=전체, rate=재해율 기준(출퇴근 제외)
  const siteName = (id) => (siteMap[String(id)]?.사업장명) || "";
  const hqOf = (a) => { if (a && a.hqName && a.hqName.trim()) return a.hqName.trim(); const s = siteMap[String(a?.siteId)]; return s ? (hqMap[String(s.hqId)]?.name || "미지정") : "미지정"; };
  const placeName = (a) => siteName(a?.siteId) || (a?.location || "") || "(미지정)";

  // KPI
  const total = list.length;
  const cntCat = (c) => list.filter(a => a.category === c).length;
  const approved = list.filter(a => iaIsApproved(a.compensationStatus)).length;

  // 조치기한 알림 (기한초과·미완료)
  const today = new Date().toISOString().slice(0, 10);
  const actionAlerts = list.filter(a => a.preventionMeasures && !a.actionCompleted)
    .map(a => { const due = iaDatePart(a.actionDueDate); const over = due ? iaDaysBetween(due, today) : null;
      return { a, due, over: (over != null && over > 0) ? over : 0 }; })
    .sort((x, y) => y.over - x.over);

  // 월별 버킷
  const months = React.useMemo(() => {
    const yms = list.map(a => iaDatePart(a.occurredAt).slice(0, 7)).filter(s => s.length === 7);
    const now = new Date(); const curYm = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
    let minYm = yms.length ? yms.reduce((a, b) => a < b ? a : b) : curYm;
    const seq = [];
    let [y, m] = minYm.split("-").map(Number);
    const [cy, cm] = curYm.split("-").map(Number);
    let guard = 0;
    while ((y < cy || (y === cy && m <= cm)) && guard++ < 400) {
      const ym = y + "-" + String(m).padStart(2, "0");
      seq.push({ ym, label: (m === 1 || seq.length === 0) ? `'${String(y).slice(2)}.${m}` : String(m),
        items: list.filter(a => iaDatePart(a.occurredAt).slice(0, 7) === ym) });
      m++; if (m > 12) { m = 1; y++; }
    }
    return seq;
  }, [list]);
  const view = range === "all" ? months : months.slice(-parseInt(range));
  const defIdx = (() => { let i = view.length - 1; while (i > 0 && view[i] && view[i].items.length === 0) i--; return i; })();
  const activeIdx = hover != null && view[hover] ? hover : defIdx;
  const activeMonth = view[activeIdx];

  // 집계들
  const byHqOf = (src) => {
    const m = {}; (hqs || []).forEach(h => m[h.name] = 0);
    src.forEach(a => { const n = hqOf(a); m[n] = (m[n] || 0) + 1; });
    return Object.entries(m).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v }));
  };
  const byHqAll = React.useMemo(() => byHqOf(list), [list, siteMap, hqMap, hqs]);
  // 재해율 포함 = 출퇴근재해 제외 + 산재 승인(승인·요양중·치료종결)만 — 고용노동부 공식 기준(재해율 분석 '공식'과 동일)
  const inRate = (a) => !iaIsCommute(a) && iaIsApproved(a.compensationStatus);
  const byHqRate = React.useMemo(() => byHqOf(list.filter(inRate)), [list, siteMap, hqMap, hqs]);
  const byHq = hqBasis === "rate" ? byHqRate : byHqAll;
  const hqTotalAll = list.length;
  const hqTotalRate = list.filter(inRate).length;
  const byType = React.useMemo(() => {
    const m = {}; list.forEach(a => { if (a.accidentType) m[a.accidentType] = (m[a.accidentType] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([l, v]) => ({ l, v }));
  }, [list]);
  const bySite = React.useMemo(() => {
    const m = {}; list.forEach(a => { const n = placeName(a); m[n] = (m[n] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([l, v]) => ({ l, v }));
  }, [list, siteMap]);
  // 연령대별(발생일 기준 나이) — 생년월일 없는 건은 '미입력'
  const byAge = React.useMemo(() => {
    const m = {}; let unknown = 0;
    list.forEach(a => { const band = iaAgeBand(iaAgeAt(a.birthDate, a.occurredAt)); if (band) m[band] = (m[band] || 0) + 1; else unknown++; });
    const rows = IA_AGE_BANDS.filter(b => m[b]).map(b => ({ l: b, v: m[b] }));
    if (unknown) rows.push({ l: "미입력", v: unknown, color: "var(--fg-4)" });
    return rows;
  }, [list]);
  const byDept = React.useMemo(() => {
    const acc = {};
    list.forEach(a => { if (!iaReportCompliance(a).required) return;
      const sub = iaDatePart(a.reportSubmittedDate), occ = iaDatePart(a.occurredAt);
      const d = (sub && occ) ? iaDaysBetween(occ, sub) : null;
      if (d != null && d >= 0) { const n = hqOf(a); (acc[n] = acc[n] || []).push(d); } });
    return Object.entries(acc).map(([l, arr]) => { const avg = Math.round(arr.reduce((s, x) => s + x, 0) / arr.length);
      return { l, v: avg, vLabel: avg + "일", color: avg > 30 ? "#dc2626" : "var(--primary)" }; }).sort((a, b) => b.v - a.v);
  }, [list, siteMap, hqMap]);

  // ── 월별 추이 SVG ──
  const LINE = view.length > 14;
  const W = 760, H = 200, padL = 28, padB = 26, padT = 14, padR = 6;
  const n = view.length || 1;
  const vals = view.map(mo => mo.items.length);
  const max = Math.max(...vals, 1);
  const cw = (W - padL - padR) / n, bw = Math.min(30, cw * 0.5);
  const cx = (i) => padL + cw * i + cw / 2;
  const cy = (v) => H - padB - (H - padT - padB) * (v / max);
  const everyLabel = n <= 14 ? 1 : Math.ceil(n / 14);
  const grid = []; for (let g = 0; g <= max; g++) grid.push(g);
  const linePts = view.map((mo, i) => [cx(i), cy(mo.items.length)]);
  const linePath = linePts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const areaPath = linePts.length ? `M${linePts[0][0].toFixed(1)} ${H - padB} ` + linePts.map(p => `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ") + ` L${linePts[linePts.length - 1][0].toFixed(1)} ${H - padB} Z` : "";

  const card = { background: "var(--card-bg)", border: "1px solid var(--line)", borderRadius: 14, padding: "18px 18px 14px", marginBottom: 16 };
  const h3 = { margin: "0 0 2px", fontSize: 15, fontWeight: 800 };
  const cs = { fontSize: 12, color: "var(--fg-3)", margin: "0 0 14px" };

  return (
    <div>
      {/* KPI */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 16 }}>
        {[
          { l: "전체 재해 수", v: total, c: "var(--primary)" },
          { l: "업무상 사고", v: cntCat("업무상 사고"), c: "var(--fg)" },
          { l: "업무상 질병", v: cntCat("업무상 질병"), c: "var(--fg)" },
          { l: "출퇴근재해", v: cntCat("출퇴근재해"), c: "var(--fg)" },
          { l: "산재요양 승인", v: approved, c: "#16a34a" },
        ].map(k => (
          <div key={k.l} className="card" style={{ padding: "14px 16px" }}>
            <div style={{ fontSize: 26, fontWeight: 800, color: k.c }}>{k.v}</div>
            <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 3 }}>{k.l}</div>
          </div>
        ))}
      </div>

      {/* 월별 추이 + 날개박스 */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div><h3 style={h3}>월별 재해 건수 추이</h3><p style={cs}>막대/점을 클릭하면 해당 월 재해 목록이 오른쪽에 표시됩니다 (목록에서 클릭하면 상세)</p></div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[["12", "최근 12개월"], ["24", "최근 24개월"], ["36", "최근 36개월"], ["all", "전체"]].map(([r, lbl]) => (
              <button key={r} onClick={() => { setRange(r); setHover(null); }}
                style={{ fontSize: 12, fontWeight: 700, padding: "6px 13px", borderRadius: 999, cursor: "pointer",
                  border: "1px solid " + (range === r ? "var(--primary)" : "var(--line)"), background: range === r ? "var(--primary)" : "#fff", color: range === r ? "#fff" : "var(--fg-2)" }}>{lbl}</button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, alignItems: "stretch" }}>
          <svg style={{ flex: 1, minWidth: 0 }} height="200" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="#e6e6ea" />
            {grid.map(g => { const y = padT + (H - padT - padB) * (1 - g / max);
              return <g key={g}><line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#f0f1f4" /><text x={padL - 6} y={y + 3} fontSize="10" fill="#a1a1a6" textAnchor="end">{g}</text></g>; })}
            {LINE && areaPath && <path d={areaPath} fill="var(--primary)" opacity="0.08" />}
            {LINE && <path d={linePath} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
            {view.map((mo, i) => {
              const v = mo.items.length, isAct = i === activeIdx;
              return (
                <g key={i}>
                  {!LINE && <rect x={cx(i) - bw / 2} y={cy(v)} width={bw} height={Math.max(H - padB - cy(v), 0)} rx="4" fill={isAct ? "var(--primary)" : (hover != null ? "#b9ccf0" : "var(--primary)")} style={{ pointerEvents: "none" }} />}
                  {!LINE && v > 0 && <text x={cx(i)} y={cy(v) - 5} fontSize="11" fill="#424248" fontWeight="700" textAnchor="middle" style={{ pointerEvents: "none" }}>{v}</text>}
                  {LINE && <circle cx={cx(i)} cy={cy(v)} r={isAct ? 5 : 2.6} fill="var(--primary)" style={{ pointerEvents: "none" }} />}
                  {i % everyLabel === 0 && <text x={cx(i)} y={H - 8} fontSize="10" fill="#6e6e73" textAnchor="middle" style={{ pointerEvents: "none" }}>{mo.label}</text>}
                  <rect x={padL + cw * i} y={padT} width={cw} height={H - padT - padB} fill="transparent" style={{ cursor: "pointer" }} onClick={() => setHover(i)} />
                </g>
              );
            })}
          </svg>
          <div style={{ width: 300, flexShrink: 0, border: "1px solid var(--line)", borderRadius: 10, background: "var(--bg-subtle, #fcfcfd)", padding: "12px 14px", display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>{activeMonth ? (activeMonth.ym.slice(0, 4) + "년 " + parseInt(activeMonth.ym.slice(5, 7)) + "월") : "-"} <span style={{ color: "var(--primary)" }}>· 재해 {activeMonth ? activeMonth.items.length : 0}건</span></div>
            <div style={{ overflow: "auto", flex: 1 }}>
              {!activeMonth || activeMonth.items.length === 0 ? (
                <div style={{ color: "var(--fg-4)", fontSize: 12.5, margin: "auto 0", textAlign: "center" }}>이 달은 재해가 없습니다.</div>
              ) : activeMonth.items.map(a => (
                <div key={a.id} onClick={() => onOpenDetail && onOpenDetail(a.id)} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)", cursor: onOpenDetail ? "pointer" : "default" }}>
                  <div style={{ fontWeight: 700, fontSize: 12.5 }}>{hqOf(a)}{placeName(a) !== "(미지정)" ? " · " + placeName(a) : ""}</div>
                  <div style={{ fontSize: 11.5, color: "var(--fg-3)", marginTop: 2 }}>
                    <span style={{ color: "var(--primary)", fontWeight: 700 }}>{a.accidentType || "-"}</span> · <span style={{ color: IA_sevColor(a.severity), fontWeight: 700 }}>{a.severity || "-"}</span>{a.victimName ? " · " + a.victimName : ""}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 본부별 / 발생형태 */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="ia-grid2">
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
            <div><h3 style={h3}>본부·법인별 재해 건수</h3>
              <p style={cs}>전체 기간 누적 · {hqBasis === "rate" ? "재해율 포함(출퇴근·산재 미승인 제외)" : "전체"} <b style={{ color: "var(--primary)" }}>{hqBasis === "rate" ? hqTotalRate : hqTotalAll}건</b></p>
            </div>
            <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
              {[["all", "전체"], ["rate", "재해율 포함"]].map(([k, lbl]) => (
                <button key={k} onClick={() => setHqBasis(k)} title={k === "rate" ? "재해율에 포함되는 재해만 (출퇴근재해·산재 미승인 제외 / 승인·요양중·치료종결만)" : "모든 재해"}
                  style={{ fontSize: 11.5, fontWeight: 700, padding: "5px 11px", borderRadius: 999, cursor: "pointer",
                    border: "1px solid " + (hqBasis === k ? "var(--primary)" : "var(--line)"), background: hqBasis === k ? "var(--primary)" : "#fff", color: hqBasis === k ? "#fff" : "var(--fg-2)" }}>{lbl}</button>
              ))}
            </div>
          </div>
          <IAHBars data={byHq} />
        </div>
        <div style={card}><h3 style={h3}>발생형태 Top</h3><p style={cs}>많이 발생한 유형 순</p><IAHBars data={byType} /></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }} className="ia-grid2">
        <div style={card}><h3 style={h3}>재해 다발 사업장 Top 5</h3><p style={cs}>사업장별 누적 건수</p><IAHBars data={bySite} /></div>
        <div style={card}><h3 style={h3}>연령대별 재해 건수</h3><p style={cs}>발생일 기준 재해자 나이 (생년월일 입력분)</p>
          {byAge.length ? <IAHBars data={byAge} /> : <div style={{ color: "var(--fg-4)", fontSize: 13, padding: "8px 0" }}>생년월일이 입력된 재해가 없습니다. 재해 수정에서 생년월일을 넣어주세요.</div>}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }} className="ia-grid2">
        <div style={card}><h3 style={h3}>부서별 재해조사표 평균 소요일</h3><p style={cs}>발생→고용노동부 제출까지 평균 (30일 초과 빨강)</p><IAHBars data={byDept} /></div>
        <div />
      </div>

      {/* 재해 요약 목록 — 명단 접근권이 없는 사용자용(개인정보 제외: 나이·형태·정도) */}
      {showSummaryList && (
        <div style={{ ...card, marginTop: 0 }}>
          <h3 style={h3}>재해 요약</h3>
          <p style={cs}>개인 식별 정보(실명·생년월일·상세 경위)는 제외됩니다. 발생형태·재해정도·나이로 심각도만 확인하세요.</p>
          {list.length === 0 ? (
            <div style={{ color: "var(--fg-4)", fontSize: 13, padding: "8px 0" }}>등록된 재해가 없습니다.</div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640, fontSize: 13 }}>
                <thead>
                  <tr>{["발생일", "본부", "사업장 / 현장", "나이", "발생형태", "재해정도"].map((h, i) => (
                    <th key={i} style={{ textAlign: "left", padding: "8px 10px", borderBottom: "1px solid var(--line)", color: "var(--fg-3)", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>{h}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {list.map(a => {
                    const age = iaAgeAt(a.birthDate, a.occurredAt);
                    return (
                      <tr key={a.id}>
                        <td style={{ padding: "8px 10px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" }}>{iaDatePart(a.occurredAt) || "-"}</td>
                        <td style={{ padding: "8px 10px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap", color: "var(--fg-2)" }}>{(hqNameOf && hqNameOf(a)) || "-"}</td>
                        <td style={{ padding: "8px 10px", borderBottom: "1px solid var(--line)" }}>{(placeOf && placeOf(a)) || "-"}</td>
                        <td style={{ padding: "8px 10px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" }}>{age != null ? age + "세" : "-"}</td>
                        <td style={{ padding: "8px 10px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap", color: "var(--primary)", fontWeight: 700 }}>{a.accidentType || "-"}</td>
                        <td style={{ padding: "8px 10px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" }}><span style={{ color: IA_sevColor(a.severity), fontWeight: 700 }}>{a.severity || "-"}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <style>{`@media(max-width:720px){.ia-grid2{grid-template-columns:1fr !important}}`}</style>
    </div>
  );
};

// ───────────────────────── 재해율 분석 (3단계) ─────────────────────────
const iaYearOf = (a) => parseInt(iaDatePart(a.occurredAt).slice(0, 4)) || 0;
// 출퇴근재해는 재해율 통계에서 제외
const iaIsCommute = (a) => /출퇴근/.test(a.category || "");
const iaRateFmt = (r) => r == null ? "—" : (r === 0 ? "0%" : r.toFixed(2) + "%");

const AccidentRateView = ({ list, sites, siteMap, hqMap, headcounts, canWrite, onReload }) => {
  const curYear = new Date().getFullYear();
  const [startYear, setStartYear] = React.useState(curYear - 2);
  const [endYear, setEndYear] = React.useState(curYear);
  const [basis, setBasis] = React.useState("off");   // off=공식, all=전체
  const [view, setView] = React.useState("table");    // table | chart
  // 근로자수 로컬 맵(편집 반영)
  const [hc, setHc] = React.useState(() => { const m = {}; (headcounts || []).forEach(r => m[r.siteId + ":" + r.year] = r.workerCount); return m; });
  React.useEffect(() => { const m = {}; (headcounts || []).forEach(r => m[r.siteId + ":" + r.year] = r.workerCount); setHc(m); }, [headcounts]);
  const fileRef = React.useRef(null);

  const siteName = (id) => (siteMap[String(id)]?.사업장명) || "(미지정)";
  const years = []; for (let y = startYear; y <= endYear; y++) years.push(y);
  const rangeStart = startYear + "-01-01", rangeEnd = endYear + "-12-31";
  const getHc = (sid, y) => { const v = hc[sid + ":" + y]; return (v === undefined || v === null || v === "") ? null : Number(v); };

  // startAt(계약시작일)이 없으면 openDate(사업개시일자)로 폴백
  const siteStart = (s) => s.startAt || s.openDate || "";

  // 계약구분 판별
  const classify = (s) => {
    const st = iaDatePart(siteStart(s)), en = iaDatePart(s.expiresAt);
    const hasSt = st.length === 10, hasEn = en.length === 10;
    const overlap = (!hasSt || st <= rangeEnd) && (!hasEn || en >= rangeStart);
    if (!overlap) return "기타";
    const cont = (!hasSt || st <= rangeStart) && (!hasEn || en >= rangeEnd);
    if (cont) return "연속";
    if (hasSt && st > rangeStart && st <= rangeEnd) return "신규";
    if (hasEn && en >= rangeStart && en < rangeEnd) return "종료";
    return "연속";
  };
  const analysisSites = React.useMemo(() => sites.map(s => ({ s, cls: classify(s) })).filter(x => x.cls !== "기타"), [sites, startYear, endYear]);
  const contSites = analysisSites.filter(x => x.cls === "연속").map(x => x.s);
  // 해당 연도에 운영(계약기간이 연도와 겹침)한 사업장인지 — 운영중/종료 구분 없음
  const operatedIn = (s, y) => { const st = iaDatePart(siteStart(s)), en = iaDatePart(s.expiresAt);
    return (st.length !== 10 || st <= y + "-12-31") && (en.length !== 10 || en >= y + "-01-01"); };

  // 재해자수(연도·기준별)
  const inStat = (a, y, b) => !iaIsCommute(a) && iaYearOf(a) === y && (b === "all" ? true : iaIsApproved(a.compensationStatus));
  const cntBy = (sid, y, b) => list.filter(a => a.siteId === sid && inStat(a, y, b)).length;
  const rateOf = (sid, y, b) => { const n = getHc(sid, y); if (!n) return null; return cntBy(sid, y, b) / n * 100; };
  const topTypeOf = (sid) => { const m = {}; list.filter(a => a.siteId === sid).forEach(a => { if (a.accidentType) m[a.accidentType] = (m[a.accidentType] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 2).map(e => e[0]).join("·") || "-"; };

  // 연도별 전사 재해율(고용노동부 방식): 그해 운영한 모든 사업장(종료 포함)의 재해자수 합 ÷ 근로자수 합 × 100
  const companyBy = years.map(y => {
    const ops = sites.filter(s => operatedIn(s, y));
    let workers = 0, n = 0, missing = 0;
    ops.forEach(s => { const h = getHc(s.id, y); if (!h) { missing++; return; } workers += h; n += cntBy(s.id, y, basis); });
    const unmatched = list.filter(a => !a.siteId && inStat(a, y, basis)).length;
    return { y, workers, n, missing, unmatched, rate: workers ? n / workers * 100 : null };
  });
  const companyEnd = companyBy[companyBy.length - 1];

  // 확인 필요 목록 — 전사 재해율이 정확하려면 정리해야 할 데이터
  const isClosed = (s) => ["inactive", "종료", "비활성"].includes(s.상태 || s.status);
  const checks = React.useMemo(() => {
    // ① 사업장 미지정 재해(출퇴근 제외, 분석기간) — 본부·발생장소별로 묶음
    const g = {};
    list.filter(a => !a.siteId && !iaIsCommute(a) && iaYearOf(a) >= startYear && iaYearOf(a) <= endYear).forEach(a => {
      const hq = (a.hqName || "").trim() || "본부 미지정", loc = (a.location || "").trim() || "(발생장소 없음)";
      const k = hq + "|" + loc; (g[k] = g[k] || { hq, loc, n: 0, ys: new Set(), ids: [] }); g[k].n++; g[k].ys.add(iaYearOf(a)); g[k].ids.push(a.id); });
    const unmatched = Object.values(g).sort((a, b) => b.n - a.n);
    // 비슷한 사업장 추천 (이름 유사도)
    const _n = (s) => String(s || "").replace(/[\s()（）\-·,.\/]+/g, "");
    unmatched.forEach(ug => {
      const nLoc = _n(ug.loc);
      if (!nLoc || nLoc === "(발생장소없음)") return;
      ug.suggest = sites.filter(s => {
        const nName = _n(s.사업장명);
        if (!nName) return false;
        return nName.includes(nLoc) || nLoc.includes(nName) || (nLoc.length >= 4 && nName.length >= 4 && (nName.startsWith(nLoc.slice(0, 4)) || nLoc.startsWith(nName.slice(0, 4))));
      }).slice(0, 3);
    });
    // ② 계약일 누락: 시작일 없음(과거 연도도 운영으로 계산됨) / 종료 상태인데 종료일 없음(계속 운영으로 계산됨)
    const noStart = sites.filter(s => iaDatePart(siteStart(s)).length !== 10);
    const closedNoEnd = sites.filter(s => isClosed(s) && iaDatePart(s.expiresAt).length !== 10);
    // ③ 운영 연도 근로자수 미입력
    const noHc = sites.map(s => ({ s, ys: years.filter(y => operatedIn(s, y) && !getHc(s.id, y)) })).filter(x => x.ys.length);
    return { unmatched, noStart, closedNoEnd, noHc };
  }, [list, sites, hc, startYear, endYear]);

  // 공식 vs 전체 차이 큰 사업장 (범위 합계 기준)
  const gapSites = React.useMemo(() => analysisSites.map(({ s }) => {
    let hcSum = 0, allN = 0, offN = 0;
    years.forEach(y => { const n = getHc(s.id, y); if (n) { hcSum += n; allN += cntBy(s.id, y, "all"); offN += cntBy(s.id, y, "off"); } });
    const allR = hcSum ? allN / hcSum * 100 : null, offR = hcSum ? offN / hcSum * 100 : null;
    return { s, allN, offN, allR, offR, gap: (allR != null && offR != null) ? (allR - offR) : 0 };
  }).filter(x => x.allN > x.offN && x.gap > 0).sort((a, b) => b.gap - a.gap), [analysisSites, hc, list, startYear, endYear]);

  const saveCell = async (sid, y, val) => {
    setHc(prev => ({ ...prev, [sid + ":" + y]: val === "" ? "" : (parseInt(val) || 0) }));
    try { await window.WV_API.saveHeadcount(sid, y, val === "" ? null : (parseInt(val) || 0)); } catch (e) { alert("근로자수 저장 실패: " + (e.message || "")); }
  };

  // 엑셀 내보내기(연속 사업장 비교)
  const exportXlsx = () => {
    if (typeof XLSX === "undefined") { alert("엑셀 모듈 로드 대기중. 새로고침 후 시도해주세요."); return; }
    const rows = contSites.map((s, i) => { const o = { 연번: i + 1, 사업장: siteName(s.id), 계약: "연속" };
      years.forEach(y => { o[y + " 건수"] = cntBy(s.id, y, basis); const r = rateOf(s.id, y, basis); o[y + " 재해율"] = r == null ? "" : r.toFixed(2) + "%"; });
      o["주요발생형태"] = topTypeOf(s.id); return o; });
    const ws = XLSX.utils.json_to_sheet(rows); const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "재해율분석");
    XLSX.writeFile(wb, `재해율분석_${startYear}-${endYear}_${basis === "off" ? "공식" : "전체"}.xlsx`);
  };
  // 근로자수 템플릿 내보내기(현재값 포함, 가로형)
  const exportHcTemplate = () => {
    if (typeof XLSX === "undefined") return;
    const rows = analysisSites.map(({ s }) => { const o = { 사업장명: siteName(s.id) }; years.forEach(y => o[y] = getHc(s.id, y) ?? ""); return o; });
    const ws = XLSX.utils.json_to_sheet(rows); const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "근로자수"); XLSX.writeFile(wb, `근로자수_양식_${startYear}-${endYear}.xlsx`);
  };
  // 근로자수 엑셀 업로드(가로형: 사업장명 + 연도열)
  const importHc = async (file) => {
    if (!file || typeof XLSX === "undefined") return;
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
      const byName = {}; sites.forEach(s => byName[String(s.사업장명).replace(/\s/g, "")] = s.id);
      const rows = [];
      json.forEach(r => { const nm = String(r["사업장명"] || r["사업장"] || "").replace(/\s/g, ""); const sid = byName[nm]; if (!sid) return;
        Object.keys(r).forEach(k => { const y = parseInt(k); if (y >= 2000 && y <= 2100 && r[k] !== "") rows.push({ siteId: sid, year: y, workerCount: parseInt(r[k]) || 0 }); }); });
      if (!rows.length) { alert("엑셀에서 매칭되는 사업장·연도 데이터를 찾지 못했습니다. (사업장명이 정확히 일치해야 합니다)"); return; }
      const res = await window.WV_API.bulkHeadcounts(rows);
      alert(`근로자수 ${res.count}건 반영 완료`); onReload && onReload();
    } catch (e) { alert("업로드 오류: " + (e.message || "")); }
  };

  // 사업장 미지정 재해를 사업장에 연결
  const linkAccidents = async (accIds, siteId) => {
    if (!window.confirm(`이 재해 ${accIds.length}건을 "${siteName(siteId)}"에 연결할까요?`)) return;
    try {
      for (const id of accIds) {
        const a = list.find(x => x.id === id);
        if (a) await window.WV_API.updateAccident(id, { ...a, siteId: String(siteId) });
      }
      alert(`${accIds.length}건 연결 완료`);
      onReload && onReload();
    } catch (e) { alert("연결 오류: " + (e.message || "")); }
  };

  const card = { background: "var(--card-bg)", border: "1px solid var(--line)", borderRadius: 14, padding: 18, marginBottom: 16 };
  const h3 = { margin: "0 0 2px", fontSize: 15, fontWeight: 800 };
  const cs = { fontSize: 12, color: "var(--fg-3)", margin: "0 0 14px" };
  const pill = (on) => ({ fontSize: 12.5, fontWeight: 700, padding: "7px 14px", borderRadius: 999, cursor: "pointer",
    border: "1px solid " + (on ? "var(--primary)" : "var(--line)"), background: on ? "var(--primary)" : "#fff", color: on ? "#fff" : "var(--fg-2)" });
  const yearOpts = []; for (let y = curYear; y >= 2018; y--) yearOpts.push(y);
  const TH = { padding: "9px 8px", fontSize: 11.5, fontWeight: 700, color: "var(--fg-2)", background: "#fafbfc", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap", textAlign: "center" };
  const TD = { padding: "9px 8px", fontSize: 12.5, borderBottom: "1px solid var(--line)", textAlign: "center" };

  // 스몰멀티플 최대값
  let gmax = 0; contSites.forEach(s => years.forEach(y => { const r = rateOf(s.id, y, basis); if (r != null && r > gmax) gmax = r; }));
  gmax = Math.max(gmax, 1) * 1.2;

  return (
    <div>
      {/* 컨트롤 */}
      <div style={card}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div style={{ width: 110 }}><label style={{ fontSize: 11, fontWeight: 700, color: "var(--fg-3)", display: "block", marginBottom: 4 }}>분석 시작연도</label>
            <KSelect value={startYear} onChange={v => setStartYear(Math.min(+v, endYear))} options={yearOpts} /></div>
          <div style={{ width: 110 }}><label style={{ fontSize: 11, fontWeight: 700, color: "var(--fg-3)", display: "block", marginBottom: 4 }}>분석 종료연도</label>
            <KSelect value={endYear} onChange={v => setEndYear(Math.max(+v, startYear))} options={yearOpts} /></div>
          <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--fg-3)", display: "block", marginBottom: 4 }}>재해율 기준</label>
            <div style={{ display: "flex", gap: 6 }}>
              <button style={pill(basis === "off")} onClick={() => setBasis("off")}>공식 기준</button>
              <button style={pill(basis === "all")} onClick={() => setBasis("all")}>전체 기준</button>
            </div></div>
          <div style={{ flex: 1 }} />
          <button style={{ ...pill(false), borderColor: "var(--primary)", color: "var(--primary)" }} onClick={exportXlsx}>⬇ 엑셀 내보내기</button>
        </div>
        <div style={{ marginTop: 12, background: "var(--primary-soft)", borderRadius: 10, padding: "10px 14px", fontSize: 12.5, color: "var(--fg-2)" }}>
          {basis === "off"
            ? <>📊 <b>공식 기준</b>: 산재 <b>승인·요양중·치료종결</b> 건만 재해율에 반영 (고용노동부 공식 통계와 동일)</>
            : <>📊 <b>전체 기준</b>: 공상처리 포함 <b>모든 재해</b>를 재해율에 반영 (실제 위험 수준 파악용)</>}
          {" "}· 출퇴근재해는 두 기준 모두 제외
        </div>
      </div>

      {/* KPI */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, marginBottom: 16 }}>
        {[
          { l: "분석대상 사업장", v: analysisSites.length, c: "var(--primary)" },
          { l: "3년 연속 계약", v: contSites.length, c: "#16a34a" },
          { l: "신규", v: analysisSites.filter(x => x.cls === "신규").length, c: "var(--fg)" },
          { l: "종료", v: analysisSites.filter(x => x.cls === "종료").length, c: "var(--fg)" },
          { l: `전사 재해율(${endYear})`, v: iaRateFmt(companyEnd && companyEnd.rate), c: "#dc2626" },
        ].map(k => (
          <div key={k.l} className="card" style={{ padding: "13px 15px" }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: k.c }}>{k.v}</div>
            <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 3 }}>{k.l}</div>
          </div>
        ))}
      </div>

      {/* 연도별 전사 재해율 */}
      <div style={card}>
        <h3 style={h3}>연도별 전사 재해율</h3>
        <p style={cs}>그해 운영한 모든 사업장(종료 사업장 포함)의 재해자수 합 ÷ 근로자수 합 × 100 · 출퇴근재해 제외</p>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 420 }}>
            <thead><tr><th style={{ ...TH, textAlign: "left" }}>연도</th><th style={TH}>재해자수</th><th style={TH}>근로자수</th><th style={TH}>재해율</th><th style={{ ...TH, textAlign: "left" }}>비고</th></tr></thead>
            <tbody>
              {companyBy.map(r => (
                <tr key={r.y}>
                  <td style={{ ...TD, textAlign: "left", fontWeight: 700 }}>{r.y}</td>
                  <td style={TD}>{r.n}명</td>
                  <td style={TD}>{r.workers ? r.workers.toLocaleString() + "명" : "—"}</td>
                  <td style={{ ...TD, fontWeight: 800, color: r.rate == null ? "var(--fg-4)" : "#dc2626" }}>{iaRateFmt(r.rate)}</td>
                  <td style={{ ...TD, textAlign: "left", fontSize: 11.5, color: "#92400e" }}>
                    {[r.missing ? `근로자수 미입력 사업장 ${r.missing}곳 제외` : "", r.unmatched ? `사업장 미지정 재해 ${r.unmatched}건 제외` : ""].filter(Boolean).join(" · ") || <span style={{ color: "var(--fg-4)" }}>-</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 확인 필요 */}
      <div style={card}>
        <h3 style={h3}>✔ 확인 필요 데이터</h3>
        <p style={cs}>전사 재해율에서 빠지거나 잘못 계산되는 원인 ({startYear}~{endYear})</p>
        {(() => {
          const sec = (title, desc, n, body) => (
            <details style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "10px 14px", marginBottom: 8 }}>
              <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 700 }}>{title} <span style={{ color: n ? "#b91c1c" : "#16a34a" }}>{n ? `${n}건` : "없음"}</span></summary>
              <div style={{ fontSize: 12, color: "var(--fg-3)", margin: "6px 0 8px" }}>{desc}</div>
              {n ? body : null}
            </details>);
          const li = { fontSize: 12.5, padding: "4px 0", borderBottom: "1px dashed var(--line)" };
          return <>
            {sec("① 사업장 미지정 재해", "비슷한 사업장이 추천되면 '연결' 버튼으로 바로 연결할 수 있어요 (출퇴근재해 제외)", checks.unmatched.length,
              checks.unmatched.map(x => <div key={x.hq + x.loc} style={{ ...li, padding: "6px 0" }}>
                <div><b>{x.loc}</b> <span style={{ color: "var(--fg-3)" }}>· {x.hq} · {[...x.ys].sort().join(", ")}</span> — {x.n}건</div>
                {x.suggest && x.suggest.length > 0 && canWrite && (
                  <div style={{ marginTop: 4, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ fontSize: 11, color: "var(--fg-4)" }}>추천:</span>
                    {x.suggest.map(s => (
                      <button key={s.id} onClick={() => linkAccidents(x.ids, s.id)}
                        style={{ fontSize: 11, padding: "2px 8px", borderRadius: 6, border: "1px solid var(--primary)", background: "var(--primary-soft)", color: "var(--primary)", cursor: "pointer", fontWeight: 600 }}>
                        {s.사업장명} → 연결
                      </button>
                    ))}
                  </div>
                )}
              </div>))}
            {sec("② 계약시작일·사업개시일 모두 없는 사업장", "시작일이 없으면 분석기간 모든 연도에 운영한 것으로 계산됩니다", checks.noStart.length,
              checks.noStart.map(s => <div key={s.id} style={li}><b>{siteName(s.id)}</b>{isClosed(s) && <span style={{ color: "var(--fg-3)" }}> · 종료</span>}</div>))}
            {sec("③ 종료 상태인데 계약 종료일 없는 사업장", "종료일이 없으면 지금까지 계속 운영한 것으로 계산됩니다", checks.closedNoEnd.length,
              checks.closedNoEnd.map(s => <div key={s.id} style={li}><b>{siteName(s.id)}</b></div>))}
            {sec("④ 운영 연도 근로자수 미입력", "아래 '연도별 근로자 수'에 입력하세요. 미입력 사업장은 전사 재해율에서 통째로 빠집니다", checks.noHc.length,
              checks.noHc.map(({ s, ys }) => <div key={s.id} style={li}><b>{siteName(s.id)}</b> <span style={{ color: "var(--fg-3)" }}>· {ys.join(", ")}</span></div>))}
          </>;
        })()}
      </div>

      {/* 공식 vs 전체 경고 */}
      <div style={card}>
        <h3 style={h3}>⚠ 공식 통계에 안 잡히는 위험 사업장</h3>
        <p style={cs}>공상처리로 공식 재해율엔 빠지지만 실제 재해가 많은 곳 ({startYear}~{endYear} 합계)</p>
        {gapSites.length === 0 ? <div style={{ color: "var(--fg-4)", fontSize: 13 }}>해당 사업장이 없습니다. (근로자수 미입력 시 계산되지 않음)</div> :
          gapSites.slice(0, 5).map(({ s, allR, offR, allN, offN }) => (
            <div key={s.id} style={{ background: "#fff7ed", border: "1px solid #fed7aa", borderRadius: 10, padding: "10px 14px", fontSize: 12.5, color: "#9a3412", marginBottom: 8 }}>
              <b>{siteName(s.id)}</b> — 전체 기준 <b style={{ color: "#c2410c" }}>{iaRateFmt(allR)}</b>({allN}건) 이지만 공식 기준은 <b>{iaRateFmt(offR)}</b>({offN}건) · 공상처리 {allN - offN}건 누락
            </div>
          ))}
      </div>

      {/* 연속 사업장 비교 */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div><h3 style={h3}>연속 계약 사업장 — 연도별 재해율</h3><p style={cs}>내부 비교용 · 분석기간 내내 계약 유지된 사업장만 (재해율 = 재해자수 ÷ 근로자수 × 100)</p></div>
          <div style={{ display: "flex", gap: 6 }}>
            <button style={pill(view === "table")} onClick={() => setView("table")}>표</button>
            <button style={pill(view === "chart")} onClick={() => setView("chart")}>그래프</button>
          </div>
        </div>
        {contSites.length === 0 ? <div style={{ color: "var(--fg-4)", fontSize: 13 }}>연속 계약 사업장이 없습니다. (사업장의 계약 시작/종료일을 확인하세요)</div> :
          view === "table" ? (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520 }}>
                <thead><tr><th style={{ ...TH, textAlign: "left" }}>사업장</th>{years.map(y => <th key={y} style={TH} colSpan={2}>{y}</th>)}<th style={TH}>추세</th><th style={TH}>주요형태</th></tr>
                  <tr><th style={TH}></th>{years.map(y => <React.Fragment key={y}><th style={{ ...TH, fontWeight: 500 }}>건수</th><th style={{ ...TH, fontWeight: 500 }}>재해율</th></React.Fragment>)}<th style={TH}></th><th style={TH}></th></tr></thead>
                <tbody>
                  {contSites.map(s => { const r0 = rateOf(s.id, years[0], basis), rN = rateOf(s.id, years[years.length - 1], basis);
                    const trend = (r0 != null && rN != null) ? (rN > r0 ? <span style={{ color: "#dc2626", fontWeight: 800 }}>▲</span> : rN < r0 ? <span style={{ color: "#16a34a", fontWeight: 800 }}>▼</span> : "―") : "―";
                    return (
                      <tr key={s.id}>
                        <td style={{ ...TD, textAlign: "left", fontWeight: 700 }}>{siteName(s.id)}</td>
                        {years.map(y => { const r = rateOf(s.id, y, basis);
                          return <React.Fragment key={y}><td style={TD}>{cntBy(s.id, y, basis)}건</td><td style={{ ...TD, fontWeight: 700, color: r == null ? "var(--fg-4)" : "var(--fg)" }}>{iaRateFmt(r)}</td></React.Fragment>; })}
                        <td style={TD}>{trend}</td><td style={{ ...TD, color: "var(--fg-3)" }}>{topTypeOf(s.id)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {years.some(y => contSites.some(s => getHc(s.id, y) == null)) &&
                <div style={{ fontSize: 11.5, color: "var(--fg-4)", marginTop: 8 }}>※ 재해율이 "—"인 칸은 해당 연도 근로자수가 비어있어서예요. 아래에서 입력하면 자동 계산됩니다.</div>}
            </div>
          ) : (
            <div>
              <p style={{ ...cs, marginTop: 2 }}>사업장별로 3년간 재해율 수준을 따로 표시 (막대 높이는 모든 사업장 같은 기준)</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 14 }}>
                {contSites.map(s => {
                  const panelW = 190, H = 120, padB = 22, padT = 20, bw = 34, n = years.length, slot = panelW / n;
                  const r0 = rateOf(s.id, years[0], basis), rN = rateOf(s.id, years[years.length - 1], basis);
                  const trend = (r0 != null && rN != null) ? (rN > r0 ? <span style={{ color: "#dc2626" }}>▲</span> : rN < r0 ? <span style={{ color: "#16a34a" }}>▼</span> : <span style={{ color: "var(--fg-4)" }}>―</span>) : <span style={{ color: "var(--fg-4)" }}>―</span>;
                  return (
                    <div key={s.id} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: "12px 12px 6px" }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{siteName(s.id)} {trend}</div>
                      <svg width="100%" height={H} viewBox={`0 0 ${panelW} ${H}`} preserveAspectRatio="xMidYMid meet">
                        <line x1="0" y1={H - padB} x2={panelW} y2={H - padB} stroke="#e6e6ea" />
                        {years.map((y, i) => { const r = rateOf(s.id, y, basis); const h = (H - padT - padB) * ((r || 0) / gmax); const x = slot * i + slot / 2 - bw / 2; const by = H - padB - h;
                          return <g key={y}>
                            <rect x={x} y={by} width={bw} height={Math.max(h, 0)} rx="4" fill="var(--primary)" />
                            <text x={x + bw / 2} y={by - 5} fontSize="10.5" fill="#424248" fontWeight="800" textAnchor="middle">{iaRateFmt(r)}</text>
                            <text x={x + bw / 2} y={H - 7} fontSize="10" fill="#6e6e73" textAnchor="middle">{y}</text>
                          </g>; })}
                      </svg>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
      </div>

      {/* 근로자수 입력 */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div><h3 style={h3}>연도별 근로자 수 (재해율 분모)</h3><p style={cs}>산재보험 적용 근로자수 기준 (근로복지공단 토탈서비스에서 확인){!canWrite && " · 조회전용"}</p></div>
          {canWrite && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button style={pill(false)} onClick={exportHcTemplate}>양식 다운로드</button>
              <button style={{ ...pill(false), borderColor: "var(--primary)", color: "var(--primary)" }} onClick={() => fileRef.current && fileRef.current.click()}>엑셀 업로드</button>
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: "none" }} onChange={e => { importHc(e.target.files[0]); e.target.value = ""; }} />
            </div>
          )}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", minWidth: 400 }}>
            <thead><tr><th style={{ ...TH, textAlign: "left" }}>사업장</th>{years.map(y => <th key={y} style={TH}>{y}</th>)}</tr></thead>
            <tbody>
              {analysisSites.map(({ s, cls }) => (
                <tr key={s.id}>
                  <td style={{ ...TD, textAlign: "left", whiteSpace: "nowrap" }}>{siteName(s.id)} <span style={{ fontSize: 10, color: "var(--fg-4)" }}>{cls}</span></td>
                  {years.map(y => (
                    <td key={y} style={TD}>
                      {canWrite ? (
                        <input type="number" value={hc[s.id + ":" + y] ?? ""} onChange={e => setHc(prev => ({ ...prev, [s.id + ":" + y]: e.target.value }))}
                          onBlur={e => saveCell(s.id, y, e.target.value)}
                          style={{ width: 64, textAlign: "center", border: "1px solid var(--line)", borderRadius: 6, padding: "4px 4px", fontSize: 12.5, fontFamily: "inherit" }} />
                      ) : (getHc(s.id, y) ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
              {analysisSites.length === 0 && <tr><td style={{ ...TD, color: "var(--fg-4)" }} colSpan={years.length + 1}>분석기간에 해당하는 사업장이 없습니다.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

Object.assign(window, { IndustrialAccidentView });
