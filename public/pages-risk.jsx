// 윌앤비전 - 위험성평가

// ── 회사별 공정 정의 ──
const RISK_COMPANIES = {
  "윌앤비전 본사":        ["사무행정", "사무실", "출퇴근"],
  "윌앤비전 FM사업본부":  ["시설관리", "미화", "보안", "주차관리", "안내", "사무행정", "출퇴근"],
  // FM사업부문 - 공항사업본부 — 공정 정보는 추후 사용자가 알려주면 추가
  "공항사업본부":         ["사무행정", "출퇴근"],
  "윌앤비전 IT사업본부":  ["사무행정", "출퇴근"],
  "윌앤비전 HR사업본부":  ["식기세척", "판매직", "주차관리", "사무행정", "출퇴근"],
  "윌앤비전 CRM사업본부": ["사무실", "고객상담", "사무행정", "출퇴근"],
  "KBCI":           ["입출고·창고관리", "지게차 운영", "피킹·포장", "사무행정", "출퇴근"],
  "동부캐리어":     ["자동차 출고·운송", "사무행정", "출퇴근"],
  "윌비모터스":    ["차량 수리·진단", "판금·도장", "휠 복원", "차량 세차", "사무행정", "출퇴근"],
};
const RISK_COMPANY_LIST = Object.keys(RISK_COMPANIES);
const RISK_COMPANY_KEY = "wv_risk_company";

// ── 회사명 마이그레이션: 본부 → 사업본부 (한 번만 자동 실행) ──
(function migrateBonbu() {
  try {
    const MIGRATION_KEY = "wv_risk_migration_v2_사업본부";
    if (typeof localStorage === "undefined") return;
    if (localStorage.getItem(MIGRATION_KEY) === "done") return;

    const mapping = {
      "윌앤비전 FM본부":  "윌앤비전 FM사업본부",
      "윌앤비전 HR본부":  "윌앤비전 HR사업본부",
      "윌앤비전 CRM본부": "윌앤비전 CRM사업본부",
    };
    const slugOld = (s) => s.replace(/\s/g, "_");

    // 1. wv_risk_company (구버전 호환 단일 회사 키)
    const oldCo = localStorage.getItem(RISK_COMPANY_KEY);
    if (oldCo && mapping[oldCo]) {
      localStorage.setItem(RISK_COMPANY_KEY, mapping[oldCo]);
    }

    // 2. evalContext (현재 평가 컨텍스트)
    const ctxRaw = localStorage.getItem("wv_risk_evalContext");
    if (ctxRaw) {
      try {
        const ctx = JSON.parse(ctxRaw);
        if (ctx?.company && mapping[ctx.company]) {
          const oldName = ctx.company;
          const newName = mapping[oldName];
          const oldEvalId = ctx.evalId;
          const newEvalId = oldEvalId.replace(slugOld(oldName), slugOld(newName));
          ctx.company = newName;
          ctx.evalId = newEvalId;
          localStorage.setItem("wv_risk_evalContext", JSON.stringify(ctx));
        }
      } catch (e) {}
    }

    // 3. evalList + 각 평가의 STEP 데이터 (cover/site/meeting/photos/training/mtgphotos + table_{type})
    const listRaw = localStorage.getItem("wv_risk_evalList");
    if (listRaw) {
      try {
        const list = JSON.parse(listRaw);
        const updated = list.map(e => {
          if (e?.company && mapping[e.company]) {
            const oldName = e.company;
            const newName = mapping[oldName];
            const oldEvalId = e.evalId;
            const newEvalId = oldEvalId.replace(slugOld(oldName), slugOld(newName));

            // 5개 STEP 키 + mtgphotos 이동
            ["cover", "site", "meeting", "photos", "training", "mtgphotos"].forEach(step => {
              const oldKey = `wv_risk_${step}_${oldEvalId}`;
              const data = localStorage.getItem(oldKey);
              if (data) {
                localStorage.setItem(`wv_risk_${step}_${newEvalId}`, data);
                localStorage.removeItem(oldKey);
              }
            });

            // 위험성평가표 (공정별 — 모든 키 스캔)
            const prefix = `wv_risk_table_${oldEvalId}_`;
            const allKeys = Object.keys(localStorage);
            allKeys.forEach(k => {
              if (k.startsWith(prefix)) {
                const tableType = k.substring(prefix.length);
                const data = localStorage.getItem(k);
                if (data) {
                  localStorage.setItem(`wv_risk_table_${newEvalId}_${tableType}`, data);
                  localStorage.removeItem(k);
                }
              }
            });

            return { ...e, company: newName, evalId: newEvalId };
          }
          return e;
        });
        localStorage.setItem("wv_risk_evalList", JSON.stringify(updated));
      } catch (e) {}
    }

    // 4. 결재 대기 목록(pending approvals)의 company 필드도 변경
    const pendingRaw = localStorage.getItem("wv_risk_pending_approvals");
    if (pendingRaw) {
      try {
        const pending = JSON.parse(pendingRaw);
        const updated = pending.map(p => {
          if (p?.company && mapping[p.company]) {
            return { ...p, company: mapping[p.company] };
          }
          return p;
        });
        localStorage.setItem("wv_risk_pending_approvals", JSON.stringify(updated));
      } catch (e) {}
    }

    localStorage.setItem(MIGRATION_KEY, "done");
    console.log("[Migration] 본부 → 사업본부 마이그레이션 완료");
  } catch (e) {
    console.warn("[Migration] 본부 마이그레이션 실패:", e);
  }
})();

// ── 위험성평가 종류 ──
const RISK_EVAL_TYPES = [
  { id: "initial",    label: "최초 위험성평가", icon: "file",       color: "#1e5fcf",
    desc: "해당 사업장에서 첫 작업 시작 전까지",
    bg: "#eff6ff", bgActive: "#dbeafe" },
  { id: "regular",    label: "정기 위험성평가", icon: "chart",      color: "#16a34a",
    desc: "매년 1회",
    bg: "#f0fdf4", bgActive: "#dcfce7" },
  { id: "occasional", label: "수시 위험성평가", icon: "alert",      color: "#d97706",
    desc: "위험성평가 대상 작업 추가, 사고 발생 시",
    bg: "#fffbeb", bgActive: "#fef3c7" },
];
// 수시 위험성평가 사유 선택 목록 (산업안전보건법 시행규칙 제37조 기준)
const OCCASIONAL_REASONS = [
  "사업장 건설물의 설치ㆍ이전ㆍ변경 또는 해체",
  "기계ㆍ기구, 설비, 원재료 등의 신규 도입 또는 변경",
  "건설물, 기계ㆍ기구, 설비 등의 정비 또는 보수(주기적ㆍ반복적 작업으로서 이미 위험성평가를 실시한 경우에는 제외)",
  "작업방법 또는 작업절차의 신규 도입 또는 변경",
  "중대산업사고 또는 산업재해(휴업 이상의 요양을 요하는 경우에 한정한다) 발생",
  "그 밖에 사업주가 필요하다고 판단한 경우",
];
const RISK_EVAL_CTX_KEY = "wv_risk_evalContext";
const RISK_EVAL_LIST_KEY = "wv_risk_evalList";

// 평가 컨텍스트 헬퍼
const getEvalContext = () => riskLoad(RISK_EVAL_CTX_KEY);
const setEvalContext = (ctx) => {
  // '지금 어느 평가를 보는 중'이라는 표시일 뿐이라, 보기 전용 계정은 이 PC에만 적는다(서버로 보내지 않음)
  if (riskIsReadOnly()) { try { localStorage.setItem(RISK_EVAL_CTX_KEY, JSON.stringify(ctx)); } catch (e) {} return; }
  riskSave(RISK_EVAL_CTX_KEY, ctx);
};
const clearEvalContext = () => { riskRemove(RISK_EVAL_CTX_KEY); };
const getEvalList = () => riskLoad(RISK_EVAL_LIST_KEY) || [];
// ── 이 계정에 보여줄 평가 ──
//   getEvalList 는 이 PC에 저장된 전부다. 같은 PC를 쓴 다른 계정(관리자 등)이 받아 둔 것과 예전에 넓게 받아 둔 것이 남아 있어
//   그대로 보여주면 다른 사업부 평가가 보인다(소유자 지적 2026-12-24). 화면에 보일 목록은 반드시 getVisibleEvalList 를 쓸 것.
//   보여도 되는 것 = 로그인할 때 서버가 이 계정에 내려준 것 + 이 계정이 지금 만든 것
const RISK_SEEN_KEY = "wvr_seen_v1";   // { 계정번호: [평가번호...] } 서버에서 못 받았을 때는 지난번 것을 쓴다
let RISK_SEEN = null;                  // { uid, ids:Set }
const riskSeen = () => {
  if (!RISK_SEEN || RISK_SEEN.uid !== RISK_USER_ID) RISK_SEEN = { uid: RISK_USER_ID, ids: new Set(riskReadJson(RISK_SEEN_KEY, {})[RISK_USER_ID] || []) };
  return RISK_SEEN.ids;
};
const riskSetSeen = (ids) => { RISK_SEEN = { uid: RISK_USER_ID, ids: new Set(ids) }; riskWriteJson(RISK_SEEN_KEY, { ...riskReadJson(RISK_SEEN_KEY, {}), [RISK_USER_ID]: [...RISK_SEEN.ids] }); };
const getVisibleEvalList = () => { const s = riskSeen(); return getEvalList().filter(e => e && s.has(e.evalId)); };
window.WV_riskVisibleList = getVisibleEvalList;
// 평가 번호를 서버에 물어본다(서버 /api/risk-store/check 참고). 못 물어보면 null
const riskCheckIds = async (ids) => {
  try { const r = await fetch("/api/risk-store/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) }); return r.ok ? await r.json() : null; } catch (e) { return null; }
};
// 새로 만들려는 평가를 다른 사람이 이미 만들어 두었으면 알리고 true
const riskTakenByOther = async (evalId) => {
  const c = await riskCheckIds([evalId]);
  if (!c) { window.alert("서버에 연결하지 못해 새 평가를 만들지 않았습니다. 잠시 뒤 다시 눌러 주세요."); return true; }
  if (!(c.taken || []).includes(evalId) || ((c.show || []).includes(evalId) && getEvalList().some(e => e && e.evalId === evalId))) return false;   // 이 기기에 내용이 있을 때만 이어 쓴다. 없으면 빈 양식이 서버의 옛 글을 덮는다
  window.alert("이 사업장에는 같은 연도의 평가가 이미 있습니다. 다른 사람이 만들었거나, 본인이 다른 PC에서 쓴 것일 수 있습니다.\n그 평가를 지키기 위해 새로 만들지 않았습니다. 이어서 작성해야 하면 관리자에게 담당 사업장으로 지정해 달라고 요청해 주세요.");
  return true;
};
const saveEvalList = (list) => riskSave(RISK_EVAL_LIST_KEY, list);

// 삭제 묘비(tombstone): 삭제한 평가 ID를 기록 → 복구/동기화에서 영구 제외(삭제한 건 다시 안 뜨게)
// ── 삭제 기록(묘비)과 되살림 기록 ──
//   ⚠ 예전에는 묘비가 '지운 평가 ID 목록'이라, 여러 기기가 합쳐질 때 **합집합**이 되어
//     한 기기에서 다시 만든 평가를, 옛 묘비가 남아 있는 다른 기기가 로그인하는 순간 **또 통째로 지웠다**.
//     그래서 지운 시각·되살린 시각을 함께 적고, **더 나중 것이 이긴다**.
//   저장 형태: { "<evalId>": "<ISO 시각>" } (옛 배열 형태도 읽을 수 있게 변환)
const RISK_DELETED_KEY = "wv_risk_deletedEvals";
const RISK_UNDELETED_KEY = "wv_risk_undeletedEvals";
const asStampMap = (v) => {
  if (Array.isArray(v)) { const m = {}; v.forEach(id => { if (id) m[String(id)] = "1970-01-01T00:00:00.000Z"; }); return m; }
  return (v && typeof v === "object") ? v : {};
};
// 시각 → 숫자. 값이 없거나 읽히지 않으면 '아주 먼 과거'로 본다.
//   ⚠ Date.parse(0) 은 1970년이 아니라 **2000-01-01** 로 읽힌다("0" 을 연도로 해석).
//     그래서 Date.parse(x || 0) 로 쓰면 옛 기록(1970)이 빈 값(2000)에게 져서 삭제 기록이 통째로 무효가 된다.
const stampMs = (v) => { const t = Date.parse(v); return Number.isNaN(t) ? -Infinity : t; };
const getDeletedMap = () => asStampMap(riskLoad(RISK_DELETED_KEY));
const getUndeletedMap = () => asStampMap(riskLoad(RISK_UNDELETED_KEY));
// 실제로 '지워진 것'으로 볼 평가 = 지운 시각이 되살린 시각보다 나중인 것
const getDeletedEvals = () => {
  const del = getDeletedMap(), und = getUndeletedMap();
  return Object.keys(del).filter(id => stampMs(del[id]) > stampMs(und[id]));
};
const addDeletedEval = (evalId) => {
  const m = getDeletedMap();
  m[evalId] = new Date().toISOString();
  riskSave(RISK_DELETED_KEY, m);
};
// 같은 사업장·같은 해 평가를 다시 만들면 묘비를 풀어야 한다.
//   평가 ID가 종류+본부+사업장명+연도로 만들어져 **지웠던 것과 똑같은 ID** 가 나오기 때문.
//   풀지 않으면 새로 작성한 내용이 새로고침 때 묘비에 걸려 통째로 지워진다(소유자가 겪은 '작성한 게 사라짐').
const undeleteEval = (evalId) => {
  const m = getUndeletedMap();
  // 이 PC 시계가 느려도 삭제 시각보다 뒤가 되게 한다(앞서면 계속 '지운 것'으로 남아 새로 쓴 글까지 지워진다)
  m[evalId] = new Date(Math.max(Date.now(), stampMs(getDeletedMap()[evalId]) + 1)).toISOString();
  riskSave(RISK_UNDELETED_KEY, m);
};

// 평가 ID 생성: initial/regular는 본부(+사업장)+연도, occasional은 본부(+사업장)+날짜
// 사업장명이 있으면 충돌 방지를 위해 ID에 포함
const generateEvalId = (type, company, year, date, 사업장명) => {
  const slug = (company || "").replace(/\s/g, "_");
  const siteSlug = 사업장명 ? `_${사업장명.replace(/[\s\/\\]/g, "_")}` : "";
  if (type === "occasional") return `occasional_${slug}${siteSlug}_${date}`;
  return `${type}_${slug}${siteSlug}_${year}`;
};

// 새 평가 등록 + 컨텍스트 설정
const addEvaluation = ({ type, company, year, date, 사유, 사업장명, siteId }) => {
  const evalId = generateEvalId(type, company, year, date, 사업장명);
  undeleteEval(evalId);   // 지웠던 것과 같은 ID면 묘비에서 빼야 새 내용이 안 지워짐
  const ctx = { evalId, type, company, year, date, 사유: 사유 || "", 사업장명: 사업장명 || "", siteId: siteId || "", ownerUid: RISK_USER_ID, createdAt: new Date().toISOString() };
  const list = getEvalList();
  if (!list.find(e => e.evalId === evalId)) list.push(ctx);
  riskSetSeen([...riskSeen(), evalId]);
  saveEvalList(list);
  setEvalContext(ctx);
  return ctx;
};

// 평가의 표시용 사업장명 조회 (evalContext에 없으면 표지에서 조회)
const getEvalSiteName = (evalContext) => {
  if (!evalContext) return "";
  if (evalContext.사업장명) return evalContext.사업장명;
  const coverForm = riskLoad(`wv_risk_cover_${evalContext.evalId}`)?.form;
  return coverForm?.사업장명 || "";
};

// 평가 삭제 + 관련 모든 STEP 데이터 삭제
//   ⚠ 순서가 중요하다. 예전에는 (1)목록에서 제거 → (2)단계자료 삭제 → (3)묘비 등록 순이었는데,
//     (1)이 'wv-risk-changed' 이벤트를 쏘고 목록 화면이 그때 reconstructOrphanEvals() 를 돌려
//     "목록에 없는데 단계자료는 남아 있는 평가"로 보고 **방금 지운 평가를 즉시 되살렸다**(묘비는 아직 없음).
//     그래서 묘비를 맨 먼저 찍고, 삭제가 끝날 때까지 복구를 멈춘다.
let RISK_DELETING = 0;   // 0보다 크면 복구 로직이 돌지 않음
const deleteEvaluation = (evalId) => {
  RISK_DELETING++;
  try {
  addDeletedEval(evalId);               // (0) 묘비 먼저
  const list = getEvalList().filter(e => e.evalId !== evalId);
  saveEvalList(list);
  // 관련 키 모두 제거 (서버 동기화 포함)
  ["cover", "site", "meeting", "photos", "training"].forEach(step => {
    riskRemove(`wv_risk_${step}_${evalId}`);
  });
  // 회의·교육 사진대지(mtgphotos: 컨텍스트별) — 빠뜨리면 복구 로직이 되살림
  ["meeting", "training"].forEach(ctx => {
    riskRemove(`wv_risk_mtgphotos_${ctx}_${evalId}`);
  });
  // 위험성평가표 (모든 공정)
  Object.values(RISK_COMPANIES).flat().forEach(tt => {
    riskRemove(`wv_risk_table_${evalId}_${tt}`);
  });
  } finally {
    RISK_DELETING--;
    // 삭제가 완전히 끝난 뒤에 한 번만 화면을 갱신시킨다
    try { window.dispatchEvent(new CustomEvent("wv-risk-changed", { detail: "deleted:" + evalId })); } catch (e) {}
  }
};

// 평가 복제 (작년 데이터 → 새 평가로 복사)
const cloneEvaluation = (sourceEvalId, newCtx) => {
  const newEvalId = newCtx.evalId;
  ["cover", "site", "meeting", "photos", "training"].forEach(step => {
    const data = riskLoad(`wv_risk_${step}_${sourceEvalId}`);
    if (data) riskSave(`wv_risk_${step}_${newEvalId}`, data);
  });
  const allTypes = RISK_COMPANIES[newCtx.company] || [];
  allTypes.forEach(tableType => {
    const data = riskLoad(`wv_risk_table_${sourceEvalId}_${tableType}`);
    if (data) riskSave(`wv_risk_table_${newEvalId}_${tableType}`, data);
  });
};

// ── 복제하기 (소유자 요청 2026-12-24): 계약은 하나인데 지역과 주소가 다른 근무지가 여러 곳인 사업장이 처음부터 다시 쓰지 않게 ──
//   가져오는 것 = 표지, 사업장 정보, 위험성평가표. 날짜와 서명은 비운다.
//   회의록, 사진, 전파교육은 가져오지 않는다: 그 근무지에서 실제로 한 기록이고, 저장돼 있으면 '작성 완료'로 잡힌다.
const riskCopyKeys = (src) => ["cover", "site"].map(x => `wv_risk_${x}_${src.evalId}`).concat((RISK_COMPANIES[src.company] || []).map(t => `wv_risk_table_${src.evalId}_${t}`));
// 이 기기에 실제로 들어갔는지 확인한다. 안 들어갔으면 그 단계는 저장을 막는다(빈 양식이 서버의 복제본을 덮지 않게)
const riskSaveCopy = (key, data) => {
  riskSave(key, data);
  if (localStorage.getItem(key) !== JSON.stringify(data)) RISK_NOFIT.add(key);
};
// 앞으로 쓸 만큼의 자리가 이 브라우저에 있는지 미리 써 보고 지운다
const riskHasRoom = (chars) => {
  const k = "wvr_room_test";
  try { localStorage.setItem(k, "0".repeat(chars)); return true; } catch (e) { return false; } finally { try { localStorage.removeItem(k); } catch (e) {} }
};
const riskCopyForms = (src, ctx, 주소) => {
  const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
  const moved = getEvalSiteName(src) !== ctx.사업장명;
  const pick = (form, drop) => ({ ...Object.fromEntries(Object.entries(form).filter(([k]) => !drop.test(k))), 사업장명: ctx.사업장명 });
  const c = riskLoad(`wv_risk_cover_${src.evalId}`), s = riskLoad(`wv_risk_site_${src.evalId}`);
  if (c && c.form) riskSaveCopy(`wv_risk_cover_${ctx.evalId}`, { form: pick(c.form, /_서명$|_일자$|^평가기간_|^상태$|^전송일시$/), _savedAt: at });
  if ((s && s.form) || 주소) riskSaveCopy(`wv_risk_site_${ctx.evalId}`, { form: { ...pick((s && s.form) || {}, moved ? /^평가진행기간_|^주소$|^근로자수$|^참여자$/ : /^평가진행기간_/), ...(주소 ? { 주소 } : {}) }, _savedAt: at });
  (RISK_COMPANIES[src.company] || []).forEach(tt => {
    const d = riskLoad(`wv_risk_table_${src.evalId}_${tt}`);
    if (d && Array.isArray(d.rows)) riskSaveCopy(`wv_risk_table_${ctx.evalId}_${tt}`, { site: ctx.사업장명, date: "", rows: d.rows.map(r => r ? { ...r, 개선예정일: "", 완료일: "" } : r), _savedAt: at });
  });
};
// targets = [{ 사업장명, siteId, 주소 }]. 주소는 새 평가의 사업장 정보에 들어간다. 하나라도 이미 있으면 아무것도 만들지 않는다. 만든 평가 목록 또는 null
const copyEvaluation = async (src, targets, { year, date, 사유 }) => {
  const made = targets.map(t => ({ evalId: generateEvalId(src.type, src.company, year, date, t.사업장명), type: src.type, company: src.company, year, date, 사유: 사유 || "",
    사업장명: t.사업장명, siteId: t.siteId || "", ownerUid: RISK_USER_ID, createdAt: new Date().toISOString() }));
  const ids = made.map(m => m.evalId);
  if (new Set(ids).size !== ids.length) { window.alert("같은 이름이 두 번 들어 있습니다. 이름을 서로 다르게 적어 주세요."); return null; }
  const emptied = riskReadJson(RISK_EMPTIED, []);
  if (riskCopyKeys(src).some(k => RISK_NOFIT.has(k) || (localStorage.getItem(k) == null && emptied.includes(k)))) {
    window.alert("이 컴퓨터의 저장 공간이 부족해 원본 평가를 다 불러오지 못했습니다. 빠진 채로 복제되지 않도록 만들지 않았습니다.\n다른 컴퓨터나 다른 브라우저에서 복제해 주세요."); return null;
  }
  const size = riskCopyKeys(src).reduce((n, k) => n + (localStorage.getItem(k) || "").length, 0);
  if (!size) { window.alert("원본 평가에 저장된 내용이 없어 복제할 것이 없습니다.\n원본을 먼저 작성하고 저장한 뒤 복제해 주세요."); return null; }
  // 이름이 길어지는 만큼과 '아직 못 올린 내용' 표시까지 넉넉히 잡는다. 표시는 자료마다 400자쯤이다
  if (!riskHasRoom(targets.length * (Math.ceil(size * 1.2) + riskCopyKeys(src).length * 1000) + 20000)) {
    window.alert(`이 컴퓨터의 저장 공간이 부족해 ${targets.length}곳을 만들 수 없습니다. 아무것도 만들지 않았습니다.\n한 번에 만드는 수를 줄이거나, 다른 컴퓨터나 다른 브라우저에서 복제해 주세요.`); return null;
  }
  const c = await riskCheckIds(ids);
  if (!c) { window.alert("서버에 연결하지 못해 복제하지 않았습니다. 잠시 뒤 다시 눌러 주세요."); return null; }
  const have = new Set([...(c.exist || []), ...(c.taken || []), ...getEvalList().map(e => e && e.evalId)]);
  const dup = made.filter(m => have.has(m.evalId)).map(m => m.사업장명);
  if (dup.length) { window.alert(`같은 이름과 ${src.type === "occasional" ? "날짜" : "연도"}의 평가가 이미 있습니다.\n\n${dup.join("\n")}\n\n작성한 내용을 덮어쓰지 않도록 아무것도 만들지 않았습니다. 이름을 바꾸거나 빼고 다시 눌러 주세요.`); return null; }
  ids.forEach(undeleteEval);   // 지웠던 것과 같은 번호면 삭제 기록에서 풀어야 새 내용이 안 지워진다
  riskSetSeen([...riskSeen(), ...ids]);
  saveEvalList([...getEvalList(), ...made]);
  made.forEach((m, i) => riskCopyForms(src, m, targets[i].주소 || ""));
  return made;
};

// 복제하기 창
const RiskCloneModal = ({ src, sites, known, normSite, onClose, onDone }) => {
  const srcName = getEvalSiteName(src);
  const nameOf = (s) => s.사업장명 || s.name || "";
  // known = 내가 보는 사업장 전부. 고르는 칸(sites)은 같은 본부만이라, 이름으로 찾을 때는 이것을 쓴다
  const home = known.find(s => String(s.id) === String(src.siteId || "")) || (!src.siteId && known.find(s => normSite(nameOf(s)) === normSite(srcName))) || null;
  const base = home ? nameOf(home) : srcName;
  const occasional = src.type === "occasional";
  const [mode, setMode] = React.useState(base ? "place" : "other");
  const [places, setPlaces] = React.useState("");
  const [other, setOther] = React.useState("");
  const [year, setYear] = React.useState(String(src.year || new Date().getFullYear()));
  const [date, setDate] = React.useState(src.date || new Date().toISOString().slice(0, 10));
  const [reason, setReason] = React.useState(src.사유 || "");
  const [busy, setBusy] = React.useState(false);
  // 한 줄 = 근무지 이름 / 주소. 엑셀에서 이름과 주소 두 칸을 복사해 붙이면 칸 사이가 탭으로 들어온다
  const lines = places.split("\n").map(x => { const m = x.replace(/^ +|\s+$/g, "").match(/^([^\/\t]*)(?:[\/\t]([\s\S]*))?$/); return { name: (m ? m[1] : x).trim(), addr: ((m && m[2]) || "").replace(/\t/g, " ").trim() }; }).filter(x => x.name || x.addr);
  const picked = other.trim() ? sites.concat(known).find(s => normSite(nameOf(s)) === normSite(other)) : null;
  const targets = mode === "place" ? lines.map(x => ({ 사업장명: `${base} (${x.name})`, siteId: home ? String(home.id) : String(src.siteId || ""), 주소: x.addr, name: x.name }))
    : other.trim() ? [{ 사업장명: other.trim(), siteId: picked ? String(picked.id) : "", 주소: (picked && normSite(other) !== normSite(srcName) && picked.주소) || "", name: other.trim() }] : [];
  const go = async () => {
    if (busy) return;
    if (!targets.length) { window.alert(mode === "place" ? "근무지 이름과 주소를 한 줄에 하나씩 적어 주세요." : "사업장을 골라 주세요."); return; }
    if (targets.some(t => !t.name)) { window.alert("근무지 이름이 빠진 줄이 있습니다. 이름을 먼저 적고 / 뒤에 주소를 적어 주세요."); return; }
    if (targets.length > 30) { window.alert("한 번에 30곳까지 만들 수 있습니다. 나누어 만들어 주세요."); return; }
    if (targets.some(t => t.사업장명.length > 100)) { window.alert("이름이 너무 깁니다. 100자 안으로 줄여 주세요."); return; }
    if (!occasional && !/^20\d\d$/.test(year)) { window.alert("평가 연도를 네 자리 숫자로 적어 주세요."); return; }
    if (occasional && (!date || !reason.trim())) { window.alert("평가 일자와 사유를 적어 주세요."); return; }
    setBusy(true);
    try {
      const made = await copyEvaluation(src, targets, { year: occasional ? Number(date.slice(0, 4)) : Number(year), date: occasional ? date : new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }), 사유: occasional ? reason.trim() : "" });
      if (made) onDone(made);
    } finally { setBusy(false); }
  };
  const label = { display: "block", fontSize: 13, fontWeight: 700, marginBottom: 6 };
  const input = { width: "100%", padding: "9px 12px", border: "1px solid var(--line)", borderRadius: 6, fontSize: 14, fontFamily: "inherit", boxSizing: "border-box", background: "var(--card-bg)", color: "var(--fg)" };
  const tab = (id, text) => (
    <button type="button" onClick={() => setMode(id)} aria-pressed={mode === id}
      style={{ flex: "1 1 160px", padding: "10px 12px", borderRadius: 8, fontSize: 13.5, fontWeight: 700, cursor: "pointer", background: mode === id ? "var(--primary)" : "var(--card-bg)", color: mode === id ? "#fff" : "var(--fg-2)", border: `1px solid ${mode === id ? "var(--primary)" : "var(--line)"}` }}>{text}</button>
  );
  return (
    <div onClick={() => !busy && onClose()} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "grid", placeItems: "center", zIndex: 1000, padding: 16 }}>
      <div onClick={ev => ev.stopPropagation()} role="dialog" aria-label="위험성평가 복제하기"
        style={{ background: "var(--card-bg)", borderRadius: 14, padding: 24, width: "min(560px, 100%)", maxHeight: "88vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)", wordBreak: "keep-all", overflowWrap: "anywhere" }}>
        <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>위험성평가 복제하기</div>
        <div style={{ fontSize: 13.5, color: "var(--fg-2)", lineHeight: 1.6, marginBottom: 16 }}>
          원본: <b>{occasional ? src.date : `${src.year}년`} {srcName || "사업장명 미입력"}</b><br />원본은 그대로 두고 새 평가를 만듭니다.
        </div>
        {base && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>{tab("place", "같은 사업장의 다른 근무지")}{tab("other", "다른 사업장이나 다른 연도")}</div>}
        {mode === "place" ? (
          <div style={{ marginBottom: 14 }}>
            <label style={label} htmlFor="risk-clone-places">근무지 이름 / 주소 (한 줄에 한 곳씩, 여러 곳을 한 번에)</label>
            <textarea id="risk-clone-places" value={places} onChange={e => setPlaces(e.target.value)} rows={5} placeholder={"강남점 / 서울시 강남구 ○○로 12\n수원점 / 경기도 수원시 ○○로 34\n대전점 / 대전시 서구 ○○로 56"} style={{ ...input, lineHeight: 1.6, resize: "vertical" }} />
            <div style={{ fontSize: 13, color: "var(--fg-3)", lineHeight: 1.6, marginTop: 6 }}>엑셀에서 이름과 주소 두 칸을 복사해 붙여 넣어도 됩니다. 주소는 나중에 적어도 됩니다.</div>
            {targets.length > 0 && (
              <div style={{ marginTop: 10, border: "1px solid var(--line)", borderRadius: 8, maxHeight: 170, overflowY: "auto" }}>
                <div style={{ padding: "8px 12px", fontSize: 13, fontWeight: 700, background: "var(--bg-sunk)" }}>이렇게 {targets.length}곳이 만들어집니다</div>
                {targets.map((t, i) => (
                  <div key={i} style={{ padding: "7px 12px", fontSize: 13, lineHeight: 1.5, borderTop: "1px solid var(--line)" }}>
                    <b>{t.name ? t.사업장명 : "근무지 이름을 적어 주세요"}</b><div style={{ color: "var(--fg-2)" }}>{t.주소 || "주소는 비어 있습니다"}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={{ marginBottom: 14 }}>
            <label style={label}>새 평가의 사업장명</label>
            <SiteNameSelect sites={sites} name={other} onName={setOther} />
          </div>
        )}
        {targets.length > 0 && !targets[0].siteId && <div style={{ fontSize: 13, color: "#b45309", marginBottom: 14, lineHeight: 1.6 }}>등록된 사업장이 아니어서, 만든 사람과 관리자에게만 보입니다.</div>}
        {occasional ? (
          <>
            <div style={{ marginBottom: 14 }}><label style={label}>평가 일자</label><KDate block value={date} onChange={e => setDate(e.target.value)} style={input} /></div>
            <div style={{ marginBottom: 14 }}><label style={label} htmlFor="risk-clone-reason">사유</label><input id="risk-clone-reason" value={reason} onChange={e => setReason(e.target.value)} style={input} /></div>
          </>
        ) : (
          <div style={{ marginBottom: 14 }}><label style={label} htmlFor="risk-clone-year">평가 연도</label><input id="risk-clone-year" type="number" value={year} onChange={e => setYear(e.target.value)} style={input} /></div>
        )}
        <div style={{ padding: "12px 14px", background: "var(--bg-sunk)", borderRadius: 8, fontSize: 13.5, lineHeight: 1.7, color: "var(--fg-2)", marginBottom: 18 }}>
          <b>가져옵니다</b>: 표지, 사업장 정보, 위험성평가표<br />
          <b>비워 둡니다</b>: 회의록, 사진, 전파교육, 날짜, 서명<br />
          근무지마다 위험한 점이 다를 수 있으니 평가표를 꼭 확인하고 고쳐 주세요.
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>취소</button>
          <button className="btn btn-primary" onClick={go} disabled={busy}>{busy ? "만드는 중" : targets.length > 1 ? `${targets.length}곳 복제하기` : "복제하기"}</button>
        </div>
      </div>
    </div>
  );
};

// ── 최초평가 자동생성(과태료 대비, 기한 없음: 소유자 지시 2026-12-24) ──
//   한번도 평가한 적 없는 사업장이 '표준 최초평가'를 복사해 임시저장으로 생성.
//   작성일: 2027-01-31까지 가져온 것은 2026-12-28로 고정(소유자 요청), 그 뒤에는 가져온 날(지난 날짜로 서류가 만들어지지 않게).
const GEN_FIX_DATE = "2026-12-28";
const GEN_FIX_UNTIL_MS = new Date("2027-01-31T23:59:59+09:00").getTime();
const genDate = () => Date.now() <= GEN_FIX_UNTIL_MS ? GEN_FIX_DATE : new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

// 평가를 '표준'으로 지정/해제 (시스템 관리자)
const setEvalTemplate = (evalId, on) => {
  const list = getEvalList();
  const e = list.find(x => x.evalId === evalId);
  if (!e) return;
  e.isTemplate = !!on;
  saveEvalList(list);
};

// 생성된 최초평가의 날짜·사업장명을 고정값으로 맞춤
const patchGenDates = (newEvalId, siteName, date) => {
  const mk = `wv_risk_meeting_${newEvalId}`;
  const m = riskLoad(mk);
  if (m && m.form) { m.form.회의일자 = date; riskSave(mk, m); }
  const ck = `wv_risk_cover_${newEvalId}`;
  const c = riskLoad(ck);
  if (c && c.form) {
    if (siteName) c.form.사업장명 = siteName;
    c.form.평가기간_시작 = date;
    c.form.평가기간_종료 = date;
    ["관리감독자_일자", "근로자대표_일자", "안전관리자_일자", "안전보건관리책임자_일자"].forEach(k => { if (c.form[k]) c.form[k] = date; });
    riskSave(ck, c);
  }
  const sk = `wv_risk_site_${newEvalId}`;
  const s = riskLoad(sk);
  if (s && s.form && siteName) { s.form.사업장명 = siteName; riskSave(sk, s); }
  // 전파교육: 표준의 사업장 이름과 교육한 날이 남지 않게 한다. 교육한 날은 실제로 한 날을 직접 적는다
  const tk = `wv_risk_training_${newEvalId}`;
  const t = riskLoad(tk);
  if (t && t.form) { if (siteName) t.form.사업장명 = siteName; t.form.교육일자 = ""; riskSave(tk, t); }
  // 평가표: 표준의 개선예정일·완료일은 가져오지 않고(소유자 지시 2026-12-24), 사업장 이름과 날짜는 우리 것으로 바꾼다
  Object.values(RISK_COMPANIES).flat().filter((x, i, a) => a.indexOf(x) === i).forEach(tt => {
    const k = `wv_risk_table_${newEvalId}_${tt}`, d = riskLoad(k);
    if (d && Array.isArray(d.rows)) riskSave(k, { ...d, site: siteName || d.site, date, rows: d.rows.map(r => r ? { ...r, 개선예정일: "", 완료일: "" } : r) });
  });
};

// 표준 최초평가를 복사해 사업장 최초평가(임시저장) 생성
//   company: 새 평가가 속할 본부. 다른 본부 표준을 가져오면 우리 본부에도 있는 공정표만 복사된다
const createInitialFromTemplate = (template, siteName, siteId, company = template.company) => {
  const date = genDate();
  const year = Number(date.slice(0, 4));
  const evalId = generateEvalId("initial", company, year, date, siteName);
  undeleteEval(evalId);   // 지웠던 것과 같은 ID면 묘비에서 빼기
  const newCtx = { evalId, type: "initial", company, year, date, 사유: "", 사업장명: siteName, siteId: siteId || "", genLocked: true, ownerUid: RISK_USER_ID, createdAt: new Date().toISOString() };
  riskSetSeen([...riskSeen(), evalId]);
  const list = getEvalList();
  if (!list.find(e => e.evalId === evalId)) { list.push(newCtx); saveEvalList(list); }
  cloneEvaluation(template.evalId, newCtx);
  patchGenDates(evalId, siteName, date);
  setEvalContext(newCtx);
  return newCtx;
};

// ── 자료 복구(안전장치): 단계 자료는 있는데 목록(evalList)에서 사라진 평가를 되살린다 ──
// 저장 때 단계별 키(wv_risk_cover_<evalId> 등)는 목록과 따로 서버에 올라가므로,
// 목록만 덮어써져 사라져도 단계 키로부터 평가를 재구성할 수 있다.
const riskEvalIdsFromKeys = () => {
  const ids = new Set();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      // mtgphotos는 키에 컨텍스트(meeting/training)가 끼어 evalId 파싱이 어긋나므로 제외
      let m = k.match(/^wv_risk_(?:cover|site|meeting|photos|training)_(.+)$/);
      if (m) { ids.add(m[1]); continue; }
      m = k.match(/^wv_risk_table_(.+)_([^_]+)$/);   // wv_risk_table_<evalId>_<공정>
      if (m) ids.add(m[1]);
    }
  } catch (e) {}
  return ids;
};
// evalId(<종류>_<본부슬러그>_<사업장슬러그>_<연도|날짜>)에서 정보 추출
const parseEvalId = (evalId) => {
  const type = (evalId || "").split("_")[0];
  let company = "", rest = "";
  for (const c of RISK_COMPANY_LIST) {
    const pfx = type + "_" + c.replace(/\s/g, "_") + "_";
    if (evalId.startsWith(pfx)) { company = c; rest = evalId.slice(pfx.length); break; }
  }
  let year = 0, date = "", siteName = "";
  if (type === "occasional") {
    const idx = rest.lastIndexOf("_");
    date = idx >= 0 ? rest.slice(idx + 1) : "";
    siteName = (idx >= 0 ? rest.slice(0, idx) : rest).replace(/_/g, " ");
  } else {
    const idx = rest.lastIndexOf("_");
    const y = idx >= 0 ? rest.slice(idx + 1) : "";
    if (/^\d{4}$/.test(y)) { year = +y; siteName = rest.slice(0, idx).replace(/_/g, " "); }
    else { siteName = rest.replace(/_/g, " "); }
  }
  return { type, company, year, date, siteName };
};
// 목록에 없는 '고아' 평가를 재구성해 목록에 추가(추가된 개수 반환)
const reconstructOrphanEvals = () => {
  if (RISK_NOFIT.has("wv_risk_evalList")) return 0;   // 목록을 다 못 받았으면 빈 정보로 만들어 올리지 않는다
  if (RISK_DELETING > 0) return 0;   // 삭제가 진행 중이면 되살리지 않는다
  try {
    const list = getEvalList();
    const have = new Set(list.map(e => e.evalId));
    const deleted = new Set(getDeletedEvals());   // 삭제한 평가는 되살리지 않음
    let added = 0;
    riskEvalIdsFromKeys().forEach(evalId => {
      if (have.has(evalId) || deleted.has(evalId)) return;
      const cover = riskLoad(`wv_risk_cover_${evalId}`);
      const site = riskLoad(`wv_risk_site_${evalId}`);
      const p = parseEvalId(evalId);
      const siteName = (cover && cover.form && cover.form.사업장명) || (site && site.form && site.form.사업장명) || p.siteName || "";
      list.push({ evalId, type: p.type || "regular", company: p.company, year: p.year || new Date().getFullYear(), date: p.date || "", 사유: "", 사업장명: siteName, siteId: "", createdAt: new Date().toISOString(), _recovered: true });
      have.add(evalId);
      added++;
    });
    if (added > 0) saveEvalList(list);
    return added;
  } catch (e) { return 0; }
};

// 평가의 진행 상태 계산 (6단계 기준: 표지/사업장정보/회의록/위험성평가표/사진대지/결과교육)
const getEvalProgress = (evalId) => {
  const ctx = getEvalList().find(e => e.evalId === evalId);
  const allTypes = ctx ? (RISK_COMPANIES[ctx.company] || []) : [];
  const savedTables = allTypes.filter(t => !!riskLoad(`wv_risk_table_${evalId}_${t}`));
  // STEP 4(위험성평가표)는 "모든 공정 저장 시" 1단계 완료로 카운트
  const tableStepDone = allTypes.length > 0 && savedTables.length === allTypes.length;
  // 6단계 각각 완료 여부
  const stepStatus = [
    !!riskLoad(`wv_risk_cover_${evalId}`),     // STEP 1: 표지
    !!riskLoad(`wv_risk_site_${evalId}`),      // STEP 2: 사업장 정보
    !!riskLoad(`wv_risk_meeting_${evalId}`),   // STEP 3: 회의록
    tableStepDone,                              // STEP 4: 위험성평가표 (전체 공정)
    !!riskLoad(`wv_risk_photos_${evalId}`),    // STEP 5: 사진대지
    !!riskLoad(`wv_risk_training_${evalId}`),  // STEP 6: 결과 전파교육
  ];
  const doneCount = stepStatus.filter(Boolean).length;
  return {
    steps: doneCount,
    totalSteps: 6,
    tables: savedTables.length,
    totalTables: allTypes.length,
    allDone: doneCount === 6,
  };
};

// ── 결재 요청 / 전송 관련 헬퍼 ──
const RISK_PENDING_KEY = "wv_risk_pending_approvals";

// 평가가 결재 요청에 필요한 모든 데이터를 갖추었는지 확인
// 반환: { ok: boolean, missing: string[], coverForm: object|null }
const checkRiskSubmittable = (evalId) => {
  if (!evalId) return { ok: false, missing: ["평가 컨텍스트 없음"], coverForm: null };
  const progress = getEvalProgress(evalId);
  const missing = [];
  const STEP_LABELS = { cover: "표지", site: "사업장 정보", meeting: "회의록", photos: "개선결과 사진대지", training: "결과 전파교육" };
  ["cover", "site", "meeting", "photos", "training"].forEach(s => {
    if (!riskLoad(`wv_risk_${s}_${evalId}`)) missing.push(STEP_LABELS[s]);
  });
  if (progress.totalTables > 0 && progress.tables < progress.totalTables) {
    missing.push(`위험성평가표 (${progress.totalTables - progress.tables}개 공정 미작성)`);
  }
  const coverForm = riskLoad(`wv_risk_cover_${evalId}`)?.form || null;
  if (coverForm) {
    if (!coverForm.사업장명) missing.push("표지: 사업장명");
    if (!coverForm.평가기간_시작 || !coverForm.평가기간_종료) missing.push("표지: 평가기간");
    if (!coverForm.관리감독자_성명) missing.push("표지: 관리감독자 성명");
    // 서명은 종이 인쇄 후 직접 작성 — 디지털 서명 패드 제거됨
  }
  return { ok: missing.length === 0, missing, coverForm };
};

// 이미 결재 요청이 전송되었는지 확인
const getRiskSubmissionStatus = (evalId) => {
  const coverData = riskLoad(`wv_risk_cover_${evalId}`);
  const form = coverData?.form;
  if (form?.상태 === "전송됨") {
    return { sent: true, at: form.전송일시 || "", by: form.관리감독자_성명 || "" };
  }
  return { sent: false, at: "", by: "" };
};

// 결재 요청 전송 (표지 상태 업데이트 + pending approvals에 등록)
// 반환: { ok: boolean, at: string, error?: string }
const submitRiskForApproval = (ctx) => {
  if (!ctx?.evalId) return { ok: false, error: "평가 컨텍스트 없음", at: "" };
  const { ok, missing, coverForm } = checkRiskSubmittable(ctx.evalId);
  if (!ok) return { ok: false, error: `다음 항목을 먼저 완료해주세요:\n\n• ${missing.join("\n• ")}`, at: "" };
  const status = getRiskSubmissionStatus(ctx.evalId);
  if (status.sent) return { ok: false, error: `이미 ${status.at}에 전송된 평가입니다.`, at: status.at };

  const now = new Date();
  const at = now.toLocaleString("ko-KR");
  const tStr = now.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
  // 표지 상태 업데이트
  const updatedCover = { ...coverForm, 상태: "전송됨", 전송일시: at };
  riskSave(`wv_risk_cover_${ctx.evalId}`, { form: updatedCover, _savedAt: tStr });
  // 결재 대기 목록에 등록
  const pending = riskLoad(RISK_PENDING_KEY) || [];
  const typeLabel = RISK_EVAL_TYPES.find(t => t.id === ctx.type)?.label || "위험성평가";
  pending.push({
    id: Date.now(),
    evalId: ctx.evalId,
    company: ctx.company,
    docType: `${typeLabel} (${ctx.type === "occasional" ? ctx.date : ctx.year + "년"})`,
    site: coverForm.사업장명,
    period: `${coverForm.평가기간_시작} ~ ${coverForm.평가기간_종료}`,
    submittedBy: coverForm.관리감독자_성명,
    submittedAt: at,
    status: "검토대기",
    targetRoles: ["safety", "admin"],
  });
  riskSave(RISK_PENDING_KEY, pending);
  return { ok: true, at };
};

// ── 공정별 세부작업 내용 목록 ──
const WORK_TASKS = {
  "시설관리": ["A형 사다리 조명·센서 교체","수배전반 점검 및 차단기 조작","공조설비 필터 교체 및 내부 청소","보일러·냉동기 운전 및 상태 점검","펌프·모터류 벨트 교체 및 윤활유 주유","소방설비 작동 점검","배관 누수 수리 및 고압 밸브 조작","물탱크·정화조·집수정 등 밀폐공간 점검","건물 외벽 및 지붕 누수 점검","천장 텍스 보수 및 상부 배선 작업","예초기 제초 및 조경수 전지작업","동절기 제설 및 염화칼슘 살포","폐기물 집하장 관리 및 중량물 운반","노후 멀티탭·콘센트 교체"],
  "미화": ["바닥 및 계단 청소","화장실 청소","사무실 청소","바닥광택기","바닥광택기 조작","화학물질(세제) 취급","왁스 박리 및 도포","종량제 봉투 운반(중량물)","폐기물 수거 및 분리","유리·외벽 청소","건물 외곽 청소"],
  "보안": ["주·야간 순찰","CCTV 모니터링","출입통제(인원 및 차량)","비상상황(화재/침입 등) 대응","출입구 초소 대기 및 입초"],
  "주차관리": ["차량 유도 및 수신호","주차장 도보 순찰","주차요금 정산","기계식 주차설비 조작","차단기/무인정산기 장애 조치"],
  "안내": ["방문객 대면 응대","출입증 발급 및 회수","전화 응대","우편물 및 택배 수발신","인포데스크 장시간 착석"],
  "식기세척": ["대형 식기세척기 조작","식기 건조 및 적재","세척실 바닥 청소","화학물질(세척제/소독제) 취급"],
  "판매직": ["고객 대면 응대","상품 진열 및 보충","재고 조사","포스기 조작","상품 운반(경량 중량물)","매장 내 정리정돈 및 청소"],
  "입출고·창고관리": ["화물 상하차","검수 및 라벨링","재고 실사","팔레트 적재 및 이동","수동/전동 자재운반구(핸드파레트 등) 사용","창고 내 선반 정리"],
  "지게차 운영": ["지게차 주행","중량물 적재 및 하역","배터리 충전 또는 연료 주입","작업 전후 장비 점검","하역장 주변 시야 확보 및 통제"],
  "피킹·포장": ["주문서 확인 및 피킹(도보 이동)","박스 조립","테이핑 및 밴딩기 사용","완충재 포장","송장 부착","컨베이어 벨트 작업"],
  "자동차 출고·운송": ["출고 차량 상태 검수","차량 탁송 및 운전","장시간 연속 운전 (피로·졸음)","야간·새벽 운행","차량 캐리어 상하차 작업","차량 결속·해제 작업 (스트랩·체인)","상하차 차량 유도","탁송 관련 서류 확인 및 인수인계"],
  "차량 정비·점검": ["차량 리프트 상하강","엔진룸 점검","오일류 및 필터 교체","타이어 교체 및 공기압 점검","하체 점검","부품 탈부착(수공구/전동공구 사용)"],
  "차량 수리·진단": ["진단기 연결 및 확인","휠 탈착 및 세척","연마 및 샌딩 작업(분진 발생)","용접","도장 및 열처리"],
  "판금·도장": ["차체 절단 및 용접","망치질 및 덴트 복원(타격 작업)","퍼티 작업 및 샌딩","마스킹(테이핑)","스프레이 도장(유해화학물질 취급)","열처리실 건조"],
  "사무실": ["공간·통로 이동","회의실","출입문·계단·복도","휴게실","탕비실","무거운 집기류·비품 운반","전열기구 및 콘센트 취급","창고·문서고"],
  "사무행정": ["VDT 화면작업(데이터입력, 문서편집)","반복적인 타이핑·마우스 조작","사무기기(복합기/세단기) 취급","서류 및 비품 정리","노후 멀티탭·콘센트 교체"],
  "고객상담": ["장시간 전화상담","악성 민원(블랙컨슈머) 응대","장시간 착석"],
  "휠 복원": ["휠 탈착·장착 작업","타이어 교체·탈착","휠 연마(그라인더) 작업","용접·열처리 작업","에어 공구 사용","휠 밸런스·얼라인먼트"],
  "차량 세차": ["고압 세척기 사용 (물 세차)","외부 거품 세차 및 스펀지·수건 작업 (물기 제거)","화학물질(카샴푸, 휠 클리너, 코팅제 등) 취급","차량 내부 진공 청소 및 매트 세척","세차 전후 차량 이동 및 주차"],
  "출퇴근": ["도보 이동","대중교통 이용","자가용/오토바이 운전","자전거/전동킥보드 등 개인형 이동장치 이용","사내 주차장 이동"],
};

// ── 공정별 설명·설비·물질 (공정분석용) ──
const PROCESS_INFO = {
  // FM팀
  // ── FM팀 ──
  "시설관리":   { desc: "시설이 제기능을 지속적으로 할 수 있도록 유지·관리하는 업무", equip: "핸드그라인더, 이동용 사다리, 예초기, 전지가위, 전동공구 등", mat: "예초기 오일, 방청제, 도료 등" },
  "미화":       { desc: "건물 내외부 청결 유지 및 쾌적한 환경을 조성하는 업무", equip: "청소 카트, 진공청소기, 고압세척기, 마대 등", mat: "세척제, 소독제, 왁스, 탈취제 등" },
  "보안":       { desc: "정기 순찰을 통해 범죄와 화재를 예방하는 업무", equip: "무전기, 금속탐지기, CCTV 모니터 등", mat: "-" },
  "주차관리":   { desc: "주차장 진출입 차량 안내 및 주차 시설을 관리하는 업무", equip: "차량, 주차 차단기, 정산기 등", mat: "-" },
  "안내":       { desc: "내방객 응대, 시설 이용 안내 및 민원 처리 업무", equip: "세단기, 복합기, PC, 전화기 등", mat: "-" },

  // ── HR팀 ──
  "식기세척":   { desc: "식기·조리기구 세척 및 위생 관리 업무", equip: "자동식기세척기, 행주, 세척솔 등", mat: "세제, 린스, 소독제 등" },
  "판매직":     { desc: "상품 진열, 판매 및 고객 응대 업무", equip: "POS, 카트, 진열대 등", mat: "-" },

  // ── CRM팀 ──
  "사무실":   { desc: "사무실·회의실·탕비실·복도 등 공간 및 시설(파티션·전열기·콘센트 등)을 이용한 업무 환경 관리", equip: "파티션, 책상·의자, 캐비닛, 콘센트·멀티탭, 전열기, 회의실 기자재, 탕비실 설비(커피포트·정수기 등), 출입문 등", mat: "-" },
  "사무행정": { desc: "VDT(영상표시단말기)를 사용하는 사무·전산·문서 업무 (근골격계 부담작업 포함)", equip: "PC, 모니터, 키보드, 마우스, 손목 받침대, 복합기, 세단기, 파일링 캐비닛 등", mat: "토너 등" },
  "고객상담": { desc: "전화·대면 고객 상담 및 민원·블랙컨슈머 응대 (감정노동·직무스트레스 관리 대상)", equip: "헤드셋, PC, 전화기, 상담 부스 등", mat: "-" },

  // ── KBCI ──
  "입출고·창고관리": { desc: "물류 입출고 및 창고 재고 관리 업무", equip: "핸드카트, 파레트, 바코드 스캐너 등", mat: "-" },
  "지게차 운영":     { desc: "지게차로 화물을 상·하차 및 운반하는 업무", equip: "지게차, 파레트, 안전벨트 등", mat: "디젤, LPG, 배터리 등" },
  "피킹·포장":       { desc: "주문 상품 피킹 및 포장 작업", equip: "테이프 디스펜서, 컨베이어, 박스 등", mat: "포장재, 테이프 등" },

  // ── 동부캐리어 / 윌비모터스 (차량 공정) ──
  "자동차 출고·운송": { desc: "차량 출고장 검수·운영 및 고객 차량을 인수·인도지로 탁송하는 업무", equip: "탁송 차량, 차량 키, 점검 도구, 검수 장비 등", mat: "연료, 엔진오일 등" },
  "차량 정비·점검":   { desc: "차량 정기 점검 및 기본 정비 업무", equip: "리프트, 공구, 진단기 등", mat: "엔진오일, 부동액 등" },
  "차량 수리·진단":   { desc: "차량 결함 진단 및 엔진·부품·전기계통 등 수리 업무", equip: "OBD 진단기, 리프트, 공구, 점검 도구 등", mat: "엔진오일, 부동액, 부품 등" },
  "판금·도장":        { desc: "차량 외판 판금 및 도장 작업", equip: "스프레이건, 샌더, 도장 부스 등", mat: "도료, 퍼티, 희석제 등" },
  "휠 복원":          { desc: "휠 손상 복원 및 도장 작업", equip: "그라인더, 에어 공구, 도장 장비 등", mat: "도료, 사포, 광택제 등" },
  "차량 세차":        { desc: "차량 외관·내부 세척 및 광택·코팅 작업", equip: "고압세척기, 폼건, 스팀세척기, 진공청소기, 광택기, 세차 타올 등", mat: "세차 샴푸, 휠 클리너, 광택제, 코팅제, 왁스 등" },

  // ── 전 사업장 공통 ──
  "출퇴근":  { desc: "근무 시작·종료 시 거주지와 사업장 간 이동 (산업재해보상보험법상 출퇴근재해 포함)", equip: "차량, 자전거·오토바이, 대중교통(버스·지하철·기차), 도보 등", mat: "-" },
};

// ── 유해위험요인 분류 (위험분류 → 원인 연동) ──
const HAZARD_DROPDOWN = {
  "기계(설비)적 요인": ["끼임(감김)", "위험한 표면(절단, 베임, 긁힘)", "기계(설비)의 낙하·비래·전복·붕괴·전도위험", "충돌위험 부분", "넘어짐(미끄러짐, 걸림, 헛디딤)", "추락위험 부분(개구부 등)"],
  "전기적 요인": ["감전(안전전압초과)", "아크", "정전기", "화재/폭발 위험"],
  "화학(물질)적 요인": ["가스", "증기", "에어로졸·흄", "액체·미스트", "고체(분진)", "반응성 물질", "방사선", "화재/폭발 위험", "복사열/폭발 과압"],
  "생물학적 요인": ["병원성 미생물·바이러스에 의한 감염", "유전자 변형물질(GMO)", "알러지 및 미생물", "동물", "식물"],
  "작업특성 요인": ["소음", "초음파·초저주파음", "진동", "근로자 실수(휴먼에러)", "저압 또는 고압상태", "질식위험·산소결핍", "중량물 취급작업", "반복작업", "불안정한 작업자세", "작업(조작)도구", "기후/고온/한랭", "장시간 VDT(컴퓨터 단말기) 작업"],
  "작업환경 요인": ["기후/고온/한랭", "조명", "공간 및 이동통로", "주변 근로자", "작업시간", "조직 안전문화", "화상", "작업(조작)도구"],
  "감정노동 요인": ["악성 민원·블랙컨슈머 응대", "고객 폭언·폭력", "반복적 감정 소진", "장시간 감정 억제"],
  "직무스트레스 요인": ["과도한 업무량·실적압박", "엄격한 모니터링 및 품질(QA) 평가"],
};
const HAZARD_CATS = Object.keys(HAZARD_DROPDOWN);

// ── 세부작업별 적용 가능한 위험분류 + 원인 (2단계 자동 필터)
//    값이 없으면 전체 표시, 정의되면 해당 분류/원인만 표시 ──
const _C = { // 분류 단축어
  기계: "기계(설비)적 요인",
  전기: "전기적 요인",
  화학: "화학(물질)적 요인",
  생물: "생물학적 요인",
  작업특성: "작업특성 요인",
  작업환경: "작업환경 요인",
  감정: "감정노동 요인",
};
// 원인 단축어 (자주 쓰이는 것)
const _R = {
  // 기계
  끼임: "끼임(감김)",
  표면: "위험한 표면(절단, 베임, 긁힘)",
  낙하: "기계(설비)의 낙하·비래·전복·붕괴·전도위험",
  충돌: "충돌위험 부분",
  넘어짐: "넘어짐(미끄러짐, 걸림, 헛디딤)",
  추락: "추락위험 부분(개구부 등)",
  // 전기
  감전: "감전(안전전압초과)",
  아크: "아크",
  정전기: "정전기",
  전기화재: "화재/폭발 위험",
  // 화학
  가스: "가스",
  증기: "증기",
  에어로졸: "에어로졸·흄",
  액체: "액체·미스트",
  분진: "고체(분진)",
  반응성: "반응성 물질",
  방사선: "방사선",
  화학화재: "화재/폭발 위험",
  복사열: "복사열/폭발 과압",
  // 생물
  미생물: "병원성 미생물·바이러스에 의한 감염",
  GMO: "유전자 변형물질(GMO)",
  알러지: "알러지 및 미생물",
  동물: "동물",
  식물: "식물",
  // 작업특성
  소음: "소음",
  초음파: "초음파·초저주파음",
  진동: "진동",
  실수: "근로자 실수(휴먼에러)",
  저고압: "저압 또는 고압상태",
  질식: "질식위험·산소결핍",
  중량물: "중량물 취급작업",
  반복: "반복작업",
  자세: "불안정한 작업자세",
  도구: "작업(조작)도구",
  기후특성: "기후/고온/한랭",
  // 작업환경
  기후환경: "기후/고온/한랭",
  조명: "조명",
  공간: "공간 및 이동통로",
  주변자: "주변 근로자",
  작업시간: "작업시간",
  안전문화: "조직 안전문화",
  화상: "화상",
  도구환경: "작업(조작)도구",
  // 감정노동
  악성민원: "악성 민원·블랙컨슈머 응대",
  폭언폭력: "고객 폭언·폭력",
  감정소진: "반복적 감정 소진",
  감정억제: "장시간 감정 억제",
};
// 자주 쓰는 묶음 (넘어짐+추락) - 사용자가 "넘어짐(미끄러짐/추락)"으로 묶어 표기
const _넘추 = [_R.넘어짐, _R.추락];
// 세부작업 → { 위험분류: [원인1, 원인2, ...] }
const TASK_HAZARD_DETAIL = {
  "A형 사다리 조명·센서 교체": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업환경 요인": ["조명"],
  },
  "수배전반 점검 및 차단기 조작": {
    "전기적 요인": ["감전(안전전압초과)","아크"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
  },
  "공조설비 필터 교체 및 내부 청소": {
    "기계(설비)적 요인": ["끼임(감김)","위험한 표면(절단, 베임, 긁힘)"],
    "화학(물질)적 요인": ["고체(분진)"],
    "작업특성 요인": ["작업(조작)도구"],
  },
  "보일러·냉동기 운전 및 상태 점검": {
    "전기적 요인": ["감전(안전전압초과)"],
    "화학(물질)적 요인": ["화재/폭발 위험"],
    "작업환경 요인": ["화상"],
    "작업특성 요인": ["중량물 취급작업"],
  },
  "펌프·모터류 벨트 교체 및 윤활유 주유": {
    "기계(설비)적 요인": ["끼임(감김)"],
    "화학(물질)적 요인": ["액체·미스트"],
    "작업특성 요인": ["작업(조작)도구"],
  },
  "소방설비 작동 점검": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
  },
  "배관 누수 수리 및 고압 밸브 조작": {
    "작업특성 요인": ["저압 또는 고압상태","불안정한 작업자세","작업(조작)도구","근로자 실수(휴먼에러)"],
    "작업환경 요인": ["화상"],
  },
  "물탱크·정화조·집수정 등 밀폐공간 점검": {
    "화학(물질)적 요인": ["가스"],
    "생물학적 요인": ["병원성 미생물·바이러스에 의한 감염"],
    "작업특성 요인": ["질식위험·산소결핍"],
    "작업환경 요인": ["조명"],
  },
  "건물 외벽 및 지붕 누수 점검": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "천장 텍스 보수 및 상부 배선 작업": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "전기적 요인": ["감전(안전전압초과)"],
    "화학(물질)적 요인": ["고체(분진)"],
    "작업특성 요인": ["불안정한 작업자세"],
  },
  "예초기 제초 및 조경수 전지작업": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)","충돌위험 부분"],
    "생물학적 요인": ["동물","식물"],
    "작업특성 요인": ["소음","진동","작업(조작)도구"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "동절기 제설 및 염화칼슘 살포": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "화학(물질)적 요인": ["고체(분진)"],
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "폐기물 집하장 관리 및 중량물 운반": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)"],
    "생물학적 요인": ["병원성 미생물·바이러스에 의한 감염"],
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
  },
  "바닥 및 계단 청소": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
  },
  "화장실 청소": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "화학(물질)적 요인": ["액체·미스트"],
    "생물학적 요인": ["병원성 미생물·바이러스에 의한 감염"],
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
  },
  "사무실 청소": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["반복작업"],
  },
  "바닥광택기": {
    "기계(설비)적 요인": ["끼임(감김)"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업특성 요인": ["소음","진동","반복작업"],
  },
  "바닥광택기 조작": {
    "기계(설비)적 요인": ["끼임(감김)"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업특성 요인": ["소음","진동","반복작업"],
  },
  "화학물질(세제) 취급": {
    "화학(물질)적 요인": ["액체·미스트","증기"],
  },
  "왁스 박리 및 도포": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "화학(물질)적 요인": ["액체·미스트","증기"],
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
  },
  "종량제 봉투 운반(중량물)": {
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
  },
  "폐기물 수거 및 분리": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)"],
    "생물학적 요인": ["병원성 미생물·바이러스에 의한 감염"],
    "작업특성 요인": ["반복작업"],
  },
  "유리·외벽 청소": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
  },
  "건물 외곽 청소": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "주·야간 순찰": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업환경 요인": ["조명","작업시간"],
  },
  "CCTV 모니터링": {
    "작업특성 요인": ["불안정한 작업자세"],
    "감정노동 요인": ["장시간 감정 억제"],
  },
  "출입통제(인원 및 차량)": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "감정노동 요인": ["악성 민원·블랙컨슈머 응대","고객 폭언·폭력"],
  },
  "비상상황(화재/침입 등) 대응": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "전기적 요인": ["화재/폭발 위험"],
    "화학(물질)적 요인": ["화재/폭발 위험"],
    "감정노동 요인": ["장시간 감정 억제"],
  },
  "출입구 초소 대기 및 입초": {
    "작업특성 요인": ["불안정한 작업자세"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "차량 유도 및 수신호": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "작업특성 요인": ["반복작업"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "주차장 도보 순찰": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업환경 요인": ["조명","주변 근로자"],
  },
  "주차요금 정산": {
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
    "감정노동 요인": ["악성 민원·블랙컨슈머 응대","고객 폭언·폭력"],
  },
  "기계식 주차설비 조작": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
  },
  "차단기/무인정산기 장애 조치": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "전기적 요인": ["감전(안전전압초과)"],
    "감정노동 요인": ["악성 민원·블랙컨슈머 응대"],
  },
  "방문객 대면 응대": {
    "감정노동 요인": ["악성 민원·블랙컨슈머 응대","고객 폭언·폭력","장시간 감정 억제"],
  },
  "출입증 발급 및 회수": {
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
  },
  "전화 응대": {
    "감정노동 요인": ["악성 민원·블랙컨슈머 응대","고객 폭언·폭력","장시간 감정 억제"],
  },
  "우편물 및 택배 수발신": {
    "작업특성 요인": ["중량물 취급작업","반복작업","불안정한 작업자세"],
  },
  "인포데스크 장시간 착석": {
    "작업특성 요인": ["불안정한 작업자세"],
  },
  "대형 식기세척기 조작": {
    "기계(설비)적 요인": ["끼임(감김)"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
    "작업환경 요인": ["기후/고온/한랭","화상"],
  },
  "식기 건조 및 적재": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)"],
    "작업특성 요인": ["중량물 취급작업","반복작업"],
  },
  "세척실 바닥 청소": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
  },
  "화학물질(세척제/소독제) 취급": {
    "화학(물질)적 요인": ["액체·미스트"],
    "작업환경 요인": ["화상"],
  },
  "고객 대면 응대": {
    "감정노동 요인": ["악성 민원·블랙컨슈머 응대","고객 폭언·폭력","장시간 감정 억제"],
  },
  "상품 진열 및 보충": {
    "작업특성 요인": ["중량물 취급작업","반복작업","불안정한 작업자세"],
  },
  "재고 조사": {
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
  },
  "포스기 조작": {
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
  },
  "상품 운반(경량 중량물)": {
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
  },
  "매장 내 정리정돈 및 청소": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["반복작업"],
  },
  "화물 상하차": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","기계(설비)의 낙하·비래·전복·붕괴·전도위험"],
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
  },
  "검수 및 라벨링": {
    "작업특성 요인": ["반복작업","불안정한 작업자세","중량물 취급작업"],
  },
  "재고 실사": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","기계(설비)의 낙하·비래·전복·붕괴·전도위험"],
    "작업특성 요인": ["불안정한 작업자세"],
  },
  "팔레트 적재 및 이동": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
  },
  "수동/전동 자재운반구(핸드파레트 등) 사용": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "작업특성 요인": ["중량물 취급작업","작업(조작)도구"],
  },
  "창고 내 선반 정리": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","기계(설비)의 낙하·비래·전복·붕괴·전도위험"],
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
  },
  "지게차 주행": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
  },
  "중량물 적재 및 하역": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "작업특성 요인": ["중량물 취급작업"],
  },
  "배터리 충전 또는 연료 주입": {
    "전기적 요인": ["감전(안전전압초과)","화재/폭발 위험"],
    "화학(물질)적 요인": ["가스","액체·미스트","화재/폭발 위험"],
  },
  "작업 전후 장비 점검": {
    "기계(설비)적 요인": ["끼임(감김)"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
  },
  "하역장 주변 시야 확보 및 통제": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "작업환경 요인": ["조명","주변 근로자"],
  },
  "주문서 확인 및 피킹(도보 이동)": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["반복작업"],
  },
  "박스 조립": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)"],
    "작업특성 요인": ["반복작업"],
  },
  "테이핑 및 밴딩기 사용": {
    "기계(설비)적 요인": ["끼임(감김)","위험한 표면(절단, 베임, 긁힘)"],
    "작업특성 요인": ["반복작업","작업(조작)도구"],
  },
  "완충재 포장": {
    "작업특성 요인": ["반복작업"],
  },
  "송장 부착": {
    "작업특성 요인": ["반복작업"],
  },
  "컨베이어 벨트 작업": {
    "기계(설비)적 요인": ["끼임(감김)"],
    "작업특성 요인": ["소음","반복작업"],
  },
  "출고 차량 상태 검수": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "작업환경 요인": ["주변 근로자"],
  },
  "차량 탁송 및 운전": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "작업특성 요인": ["근로자 실수(휴먼에러)","불안정한 작업자세"],
  },
  "장시간 연속 운전 (피로·졸음)": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "작업특성 요인": ["근로자 실수(휴먼에러)","불안정한 작업자세","반복작업"],
    "작업환경 요인": ["작업시간"],
  },
  "야간·새벽 운행": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
    "작업환경 요인": ["조명","작업시간","기후/고온/한랭"],
  },
  "차량 캐리어 상하차 작업": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분","기계(설비)의 낙하·비래·전복·붕괴·전도위험","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["불안정한 작업자세","작업(조작)도구"],
    "작업환경 요인": ["공간 및 이동통로"],
  },
  "차량 결속·해제 작업 (스트랩·체인)": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)","충돌위험 부분"],
    "작업특성 요인": ["불안정한 작업자세","작업(조작)도구","중량물 취급작업"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "상하차 차량 유도": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "작업특성 요인": ["소음"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "탁송 관련 서류 확인 및 인수인계": {
    "작업특성 요인": ["반복작업"],
    "감정노동 요인": ["악성 민원·블랙컨슈머 응대"],
  },
  "차량 리프트 상하강": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
  },
  "엔진룸 점검": {
    "기계(설비)적 요인": ["끼임(감김)","위험한 표면(절단, 베임, 긁힘)"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업환경 요인": ["화상"],
  },
  "오일류 및 필터 교체": {
    "화학(물질)적 요인": ["액체·미스트"],
    "작업특성 요인": ["불안정한 작업자세"],
    "작업환경 요인": ["화상"],
  },
  "타이어 교체 및 공기압 점검": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "작업특성 요인": ["소음","중량물 취급작업","작업(조작)도구"],
  },
  "하체 점검": {
    "작업특성 요인": ["불안정한 작업자세"],
    "작업환경 요인": ["조명"],
  },
  "부품 탈부착(수공구/전동공구 사용)": {
    "기계(설비)적 요인": ["끼임(감김)","위험한 표면(절단, 베임, 긁힘)"],
    "작업특성 요인": ["진동","반복작업","작업(조작)도구"],
  },
  "진단기 연결 및 확인": {
    "전기적 요인": ["감전(안전전압초과)"],
    "작업특성 요인": ["작업(조작)도구"],
  },
  "휠 탈착 및 세척": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "화학(물질)적 요인": ["액체·미스트"],
    "작업특성 요인": ["중량물 취급작업","작업(조작)도구"],
  },
  "연마 및 샌딩 작업(분진 발생)": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)"],
    "화학(물질)적 요인": ["고체(분진)"],
    "작업특성 요인": ["소음","진동","작업(조작)도구"],
  },
  "용접": {
    "전기적 요인": ["감전(안전전압초과)","아크","화재/폭발 위험"],
    "화학(물질)적 요인": ["가스","증기"],
    "작업환경 요인": ["조명","화상"],
  },
  "도장 및 열처리": {
    "화학(물질)적 요인": ["액체·미스트","증기","화재/폭발 위험"],
    "작업환경 요인": ["기후/고온/한랭","화상"],
  },
  "차체 절단 및 용접": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)"],
    "전기적 요인": ["아크","화재/폭발 위험"],
    "화학(물질)적 요인": ["가스","증기"],
    "작업환경 요인": ["화상"],
  },
  "망치질 및 덴트 복원(타격 작업)": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)","충돌위험 부분"],
    "작업특성 요인": ["소음","진동","반복작업","작업(조작)도구"],
  },
  "퍼티 작업 및 샌딩": {
    "화학(물질)적 요인": ["고체(분진)","액체·미스트"],
    "작업특성 요인": ["반복작업","작업(조작)도구"],
  },
  "마스킹(테이핑)": {
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
  },
  "스프레이 도장(유해화학물질 취급)": {
    "화학(물질)적 요인": ["액체·미스트","증기","화재/폭발 위험"],
    "작업특성 요인": ["작업(조작)도구"],
  },
  "열처리실 건조": {
    "화학(물질)적 요인": ["화재/폭발 위험"],
    "작업환경 요인": ["기후/고온/한랭","화상"],
  },
  "공간·통로 이동": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","충돌위험 부분"],
  },
  "회의실": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","충돌위험 부분"],
  },
  "출입문·계단·복도": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","충돌위험 부분"],
  },
  "휴게실": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","충돌위험 부분"],
  },
  "탕비실": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업환경 요인": ["화상"],
  },
  "무거운 집기류·비품 운반": {
    "기계(설비)적 요인": ["충돌위험 부분"],
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
  },
  "전열기구 및 콘센트 취급": {
    "전기적 요인": ["감전(안전전압초과)","화재/폭발 위험"],
    "작업환경 요인": ["화상"],
  },
  "창고·문서고": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","기계(설비)의 낙하·비래·전복·붕괴·전도위험"],
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세"],
    "작업환경 요인": ["조명"],
  },
  "VDT 화면작업(데이터입력, 문서편집)": {
    "작업특성 요인": ["반복작업","불안정한 작업자세"],
    "작업환경 요인": ["조명"],
  },
  "반복적인 타이핑·마우스 조작": {
    "작업특성 요인": ["반복작업","작업(조작)도구"],
  },
  "사무기기(복합기/세단기) 취급": {
    "기계(설비)적 요인": ["끼임(감김)","위험한 표면(절단, 베임, 긁힘)"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업특성 요인": ["작업(조작)도구"],
  },
  "서류 및 비품 정리": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)"],
    "작업특성 요인": ["중량물 취급작업","반복작업"],
  },
  "장시간 전화상담": {
    "작업특성 요인": ["소음","불안정한 작업자세"],
    "작업환경 요인": ["작업시간","기후/고온/한랭","장시간 발성·건조한 공기"],
    "감정노동 요인": ["장시간 감정 억제","반복적 감정 소진"],
    "직무스트레스 요인": ["과도한 업무량·실적압박","엄격한 모니터링 및 품질(QA) 평가"],
  },
  "악성 민원(블랙컨슈머) 응대": {
    "감정노동 요인": ["악성 민원·블랙컨슈머 응대","고객 폭언·폭력","장시간 감정 억제"],
  },
  "장시간 착석": {
    "작업특성 요인": ["불안정한 작업자세"],
  },
  "휠 탈착·장착 작업": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "작업특성 요인": ["중량물 취급작업","불안정한 작업자세","작업(조작)도구"],
  },
  "타이어 교체·탈착": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "화학(물질)적 요인": ["가스"],
    "작업특성 요인": ["소음","중량물 취급작업","작업(조작)도구"],
  },
  "휠 연마(그라인더) 작업": {
    "기계(설비)적 요인": ["위험한 표면(절단, 베임, 긁힘)","충돌위험 부분"],
    "전기적 요인": ["감전(안전전압초과)"],
    "화학(물질)적 요인": ["고체(분진)"],
    "작업특성 요인": ["소음","진동","작업(조작)도구"],
  },
  "용접·열처리 작업": {
    "전기적 요인": ["감전(안전전압초과)","아크","화재/폭발 위험"],
    "화학(물질)적 요인": ["가스","증기"],
    "작업환경 요인": ["조명","화상"],
  },
  "에어 공구 사용": {
    "기계(설비)적 요인": ["끼임(감김)","위험한 표면(절단, 베임, 긁힘)"],
    "작업특성 요인": ["소음","진동","작업(조작)도구"],
  },
  "휠 밸런스·얼라인먼트": {
    "기계(설비)적 요인": ["끼임(감김)","충돌위험 부분"],
    "전기적 요인": ["감전(안전전압초과)"],
    "작업특성 요인": ["중량물 취급작업","작업(조작)도구"],
  },
  "고압 세척기 사용 (물 세차)": {
    "작업특성 요인": ["저압 또는 고압상태"],
    "전기적 요인": ["감전(안전전압초과)"],
  },
  "외부 거품 세차 및 스펀지·수건 작업 (물기 제거)": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)"],
    "작업특성 요인": ["불안정한 작업자세","반복작업"],
  },
  "화학물질(카샴푸, 휠 클리너, 코팅제 등) 취급": {
    "화학(물질)적 요인": ["액체·미스트","증기"],
  },
  "차량 내부 진공 청소 및 매트 세척": {
    "화학(물질)적 요인": ["고체(분진)"],
    "작업특성 요인": ["불안정한 작업자세"],
  },
  "세차 전후 차량 이동 및 주차": {
    "기계(설비)적 요인": ["충돌위험 부분"],
  },
  "도보 이동": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","충돌위험 부분"],
    "작업환경 요인": ["기후/고온/한랭"],
  },
  "대중교통 이용": {
    "기계(설비)적 요인": ["넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)","충돌위험 부분"],
    "생물학적 요인": ["병원성 미생물·바이러스에 의한 감염"],
  },
  "자가용/오토바이 운전": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
  },
  "자전거/전동킥보드 등 개인형 이동장치 이용": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업특성 요인": ["근로자 실수(휴먼에러)"],
  },
  "사내 주차장 이동": {
    "기계(설비)적 요인": ["충돌위험 부분","넘어짐(미끄러짐, 걸림, 헛디딤)","추락위험 부분(개구부 등)"],
    "작업환경 요인": ["조명"],
  },
  "노후 멀티탭·콘센트 교체": {
    "전기적 요인": ["감전(안전전압초과)","화재/폭발 위험"],
  },
};
// 헬퍼: 세부작업에 허용된 위험분류 목록
const getAllowedHazardCats = (task) => {
  if (!task || !TASK_HAZARD_DETAIL[task]) return HAZARD_CATS;
  return Object.keys(TASK_HAZARD_DETAIL[task]);
};
// 헬퍼: 세부작업+위험분류에 허용된 원인 목록
const getAllowedHazardCauses = (task, cat) => {
  if (!cat) return [];
  const detail = TASK_HAZARD_DETAIL[task];
  if (!detail || !detail[cat]) return HAZARD_DROPDOWN[cat] || [];
  return detail[cat];
};
// 하위 호환 (이전 이름)
const TASK_HAZARD_CATEGORIES = TASK_HAZARD_DETAIL;

// ── 위험발생환경 추천 (원인별 자동 추천 문구) ──
const HAZARD_ENV_SUGGESTIONS = {}; // (구) 원인-only 추천 — 태그 제거로 사용 중단, 매핑은 TASK_CAUSE_* 사용

// ── 세부작업 + 원인 → 맞춤 추천문구 (최우선 적용) ──
//    여기에 매핑된 문구가 있으면 그것만 표시, 없으면 HAZARD_ENV_SUGGESTIONS 사용 ──
const TASK_CAUSE_ENV_SUGGESTIONS = {
  "A형 사다리 조명·센서 교체": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["사다리 설치 바닥면의 미끄러움 또는 아웃트리거(전도방지대) 미설치 상태에서 작업 중 중심을 잃고 사다리와 함께 넘어짐"],
    "감전(안전전압초과)": ["스위치만 끄고 스위치 공통선(상선) 전원을 차단기에서 내리지 않은 상태에서 전선 피복을 만지거나 충전부에 손이 닿아 감전"],
    "조명": ["어두운 조도에서 정밀 작업으로 인한 시각 피로","야간 작업 시 조명 부족","강한 직사광선으로 인한 눈부심","통로 조도(75lux) 미달로 인한 시야 확보 곤란","차광막·커튼 미설치로 창문·조명 반사광이 화면에 비침","휴게실 적정 밝기(100~200lux) 미달"],
  },
  "수배전반 점검 및 차단기 조작": {
    "감전(안전전압초과)": ["절연용 보호구 미착용 상태로 충전부 접촉"],
    "아크": ["절연용 보호구 미착용 상태로 충전부 접촉 시 아크 발생"],
    "근로자 실수(휴먼에러)": ["차단기 오조작 및 통전 상태 오인으로 인한 조작 실수"],
  },
  "공조설비 필터 교체 및 내부 청소": {
    "끼임(감김)": ["기계 작동 중 안전장치 미작동으로 손가락·팔이 끼이는 상황","회전체 점검 시 동력 차단 미실시로 인한 끼임"],
    "위험한 표면(절단, 베임, 긁힘)": ["날카로운 부재·공구 취급 중 베임","칼날 등 위험한 작업도구 사용 중 부상","낡은 부재의 부식·돌출부 접촉으로 인한 긁힘"],
    "고체(분진)": ["청소 작업 시 분진 노출","환기 시설 미작동으로 인한 분진 축적"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "보일러·냉동기 운전 및 상태 점검": {
    "감전(안전전압초과)": ["보일러/냉동기 제어반(판넬) 열어서 점검 중 충전부 직접 접촉","기계실 바닥 습기 또는 손이 젖은 상태에서 조작반/스위치 조작 중 감전","설비 자체의 누전 또는 외함 접지선 단선/부식 상태에서 기계 외함 접촉 시 감전"],
    "화재/폭발 위험": ["인화성 물질 보관·취급 중 점화원 접근","용접·절단 작업 시 불티 비산으로 인한 화재","전기설비 과열로 인한 발화","유증기 누적된 밀폐공간에서 작업"],
    "화상": ["고온 설비·표면 접촉으로 인한 화상","뜨거운 물·증기 비산으로 인한 화상"],
    "중량물 취급작업": ["방청제 등 약품 용기(캔·말통)를 들어 옮기거나 투입하는 중 허리에 하중 집중","중량 약품 용기를 무리하게 들어올리거나 부으면서 허리 부상","낮은 저장조·투입구에 무거운 용기를 들고 숙여 투입"],
  },
  "펌프·모터류 벨트 교체 및 윤활유 주유": {
    "끼임(감김)": ["기계 작동 중 안전장치 미작동으로 손가락·팔이 끼이는 상황","회전체 점검 시 동력 차단 미실시로 인한 끼임","기어·체인 등 회전·왕복 운동부 노출"],
    "액체·미스트": ["윤활유·그리스 주유 중 튐 및 피부 접촉","오일 미스트·증기 흡입"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "소방설비 작동 점검": {
    "충돌위험 부분": ["설비실 협소·사각 구간 이동 중 돌출부·기둥에 부딪힘","배관·기기 모서리에 머리·신체 부딪힘"],
    "감전(안전전압초과)": ["노출된 전선·콘센트 접촉으로 인한 감전","젖은 손으로 전기설비 조작 중 감전","활선 작업 시 절연장갑 미착용","접지 불량 설비 사용 중 감전","노출된 충전부 미차폐 콘센트 접촉"],
    "근로자 실수(휴먼에러)": ["피로·졸음으로 인한 작업 실수","교육 미흡으로 인한 절차 위반","급한 작업 처리로 안전수칙 위반"],
  },
  "배관 누수 수리 및 고압 밸브 조작": {
    "저압 또는 고압상태": ["배관 내부 고압 상태에서 밸브 조작 중 유체 비산 및 부품 튕김"],
    "불안정한 작업자세": ["천장 속이나 배관 하부 등 비좁은 공간에서 무리하게 꺾인 자세로 작업"],
    "작업(조작)도구": ["스패너, 파이프렌치 등 수공구 사용 중 미끄러져 손 찧임"],
    "근로자 실수(휴먼에러)": ["피로·졸음으로 인한 작업 실수","교육 미흡으로 인한 절차 위반","급한 작업 처리로 안전수칙 위반"],
    "화상": ["스팀 배관 또는 온수 배관 누수 부위 맨손 접촉"],
  },
  "물탱크·정화조·집수정 등 밀폐공간 점검": {
    "가스": ["황화수소 등 부패 가스가 체류된 공간에서 호흡용 보호구 미착용"],
    "병원성 미생물·바이러스에 의한 감염": ["오염된 물·식품 취급 중 감염","공기 중 비말로 인한 호흡기 감염","위생 관리 미흡 환경에서 작업"],
    "질식위험·산소결핍": ["환기 팬 미가동 및 유해가스(산소) 농도 미측정 상태로 내부 진입"],
    "조명": ["어두운 조도에서 정밀 작업으로 인한 시각 피로","통로 조도(75lux) 미달로 인한 시야 확보 곤란"],
  },
  "건물 외벽 및 지붕 누수 점검": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["옥상·경사 지붕에서 이끼·물기로 미끄러짐","외벽 점검로 장애물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "기후/고온/한랭": ["여름철 옥상·외벽 옥외 작업 중 열사병·탈진","겨울철 옥외 고소작업 중 동상·저체온"],
  },
  "천장 텍스 보수 및 상부 배선 작업": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["사다리·작업발판 오르내림 중 헛디딤","바닥 자재·전선에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "감전(안전전압초과)": ["노출된 전선·콘센트 접촉으로 인한 감전","젖은 손으로 전기설비 조작 중 감전","활선 작업 시 절연장갑 미착용","접지 불량 설비 사용 중 감전"],
    "고체(분진)": ["연삭·연마 작업 시 분진 흡입","건설현장·청소 작업 시 분진 노출","환기 시설 미작동으로 인한 분진 축적"],
    "불안정한 작업자세": ["쪼그리거나 무릎 꿇은 자세로 장시간 작업","팔을 들어올린 자세로 천장·고소 작업"],
  },
  "예초기 제초 및 조경수 전지작업": {
    "위험한 표면(절단, 베임, 긁힘)": ["예초기 칼날에 베임","고속 회전하는 칼날에 돌이나 나뭇가지가 튕겨 비산됨"],
    "충돌위험 부분": ["예초 중 튄 돌·이물질에 맞음","협소 구간 이동 중 조경물·구조물에 부딪힘"],
    "동물": ["야외 작업 중 벌, 진드기, 뱀 등 곤충 및 동물에 물림"],
    "식물": ["야외 작업 중 옻나무 등 독성 식물 접촉으로 피부 자극"],
    "소음": ["기계·장비 작동으로 발생하는 고소음 환경","청력 보호구 미착용 상태로 소음원 근접 작업","장시간 소음 노출"],
    "진동": ["전동공구 장시간 사용으로 인한 손·팔 진동","중장비 운전 중 전신 진동 노출"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
    "기후/고온/한랭": ["여름철 옥외 제초 작업 중 열사병·탈진","겨울철 옥외 작업 중 동상·저체온"],
  },
  "동절기 제설 및 염화칼슘 살포": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["제설 중 빙판·경사로에서 미끄러짐","쌓인 눈·제설장비에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "고체(분진)": ["연삭·연마 작업 시 분진 흡입","건설현장·청소 작업 시 분진 노출","환기 시설 미작동으로 인한 분진 축적"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
    "불안정한 작업자세": ["허리 굽히거나 삽질하는 자세로 장시간 제설 작업"],
    "기후/고온/한랭": ["겨울철 장시간 옥외 제설 작업 중 동상·저체온","한파 노출로 인한 체온 저하"],
  },
  "폐기물 집하장 관리 및 중량물 운반": {
    "위험한 표면(절단, 베임, 긁힘)": ["날카로운 부재·공구 취급 중 베임","유리·금속 파편으로 인한 자상","절단기·칼날 등 위험한 작업도구 사용 중 부상","낡은 부재의 부식·돌출부 접촉으로 인한 긁힘"],
    "병원성 미생물·바이러스에 의한 감염": ["오염된 물·식품 취급 중 감염","공기 중 비말로 인한 호흡기 감염","위생 관리 미흡 환경에서 작업"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
    "불안정한 작업자세": ["허리 굽혀 중량물 들거나 쪼그린 자세로 장시간 작업"],
  },
  "바닥 및 계단 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["물기가 남아있는 미끄러운 타일 바닥에서 이동 중 미끄러짐"],
    "추락위험 부분(개구부 등)": ["물기가 남아있는 미끄러운 계단에서 헛디뎌 떨어짐"],
    "반복작업": ["장시간 대걸레질 등 어깨와 팔목을 무리하게 사용하는 반복 동작"],
    "불안정한 작업자세": ["쪼그려 앉아 닦거나 허리를 굽힌 상태로 장시간 작업"],
  },
  "화장실 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["물기가 남아있는 미끄러운 타일 바닥에서 이동 중 미끄러짐"],
    "추락위험 부분(개구부 등)": ["물기가 남아있는 미끄러운 바닥에서 헛디뎌 떨어짐"],
    "액체·미스트": ["세제·소독제 원액 취급·희석 중 튐으로 피부·눈 접촉","환기 부족한 화장실에서 세제 증기 흡입"],
    "병원성 미생물·바이러스에 의한 감염": ["오염된 물·식품 취급 중 감염","공기 중 비말로 인한 호흡기 감염","위생 관리 미흡 환경에서 작업"],
    "반복작업": ["장시간 대걸레질 등 어깨와 팔목을 무리하게 사용하는 반복 동작"],
    "불안정한 작업자세": ["쪼그려 앉아 도기를 닦거나 허리를 굽힌 상태로 장시간 작업"],
  },
  "사무실 청소": {
    "충돌위험 부분": ["이동 통로상 돌출물·기둥과의 충돌","협소 공간 작업 중 머리 부딪힘","보행로의 서류박스·이동대차 등 장애물에 부딪힘","출입문 열림·닫힘 시 부딪히거나 끼임","투명 출입문으로 인한 부딪힘"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["청소 중 젖은 바닥에서 미끄러짐","전선·청소도구에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "반복작업": ["장시간 대걸레질·닦기 등 어깨·팔목 반복 사용 동작"],
  },
  "바닥광택기": {
    "끼임(감김)": ["회전하는 바닥광택기 패드나 전원선에 신체 일부 감김"],
    "감전(안전전압초과)": ["노출된 전선·콘센트 접촉으로 인한 감전","젖은 손으로 전기설비 조작 중 감전","활선 작업 시 절연장갑 미착용","접지 불량 설비 사용 중 감전"],
    "소음": ["장시간 기계 작동 소음에 노출"],
    "진동": ["장시간 기계 진동이 손과 팔로 직접 전달됨"],
    "반복작업": ["바닥광택기 장시간 조작에 따른 어깨·팔 반복 부담"],
  },
  "바닥광택기 조작": {
    "끼임(감김)": ["회전하는 바닥광택기 패드나 전원선에 신체 일부 감김"],
    "감전(안전전압초과)": ["전원선·플러그 피복 손상부 접촉으로 감전","젖은 바닥·손으로 전원 조작 중 감전","접지 불량 기기 사용 중 감전"],
    "소음": ["장시간 기계 작동 소음에 노출"],
    "진동": ["장시간 기계 진동이 손과 팔로 직접 전달됨"],
    "반복작업": ["바닥광택기 장시간 조작에 따른 어깨·팔 반복 부담"],
  },
  "화학물질(세제) 취급": {
    "액체·미스트": ["락스 등 강산/강알칼리성 세제 사용 시 피부 접촉 및 유해 가스 흡입"],
    "증기": ["밀폐된 공간에서 세제 증기 흡입"],
  },
  "왁스 박리 및 도포": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["왁스 작업 중 미끄러운 바닥에서 보행 중 미끄러짐"],
    "추락위험 부분(개구부 등)": ["왁스 작업 중 미끄러운 바닥에서 헛디뎌 떨어짐"],
    "액체·미스트": ["왁스 박리제 등 강산/강알칼리성 세제 사용 시 피부 접촉"],
    "증기": ["왁스 박리제 증기 흡입"],
    "반복작업": ["장시간 박리·도포 반복 동작"],
    "불안정한 작업자세": ["허리 굽힌 자세로 장시간 박리·도포 작업"],
  },
  "종량제 봉투 운반(중량물)": {
    "중량물 취급작업": ["무거운 쓰레기 봉투를 적절한 들기 자세 없이 무리하게 인력 운반"],
    "불안정한 작업자세": ["허리를 굽힌 상태로 무거운 봉투를 들어 올림"],
  },
  "폐기물 수거 및 분리": {
    "위험한 표면(절단, 베임, 긁힘)": ["종량제 봉투 내부에 버려진 깨진 유리, 칼날 등에 손이 베임"],
    "병원성 미생물·바이러스에 의한 감염": ["폐기물에 묻은 세균·바이러스 등에 의한 감염"],
    "반복작업": ["장시간 분리수거 반복 동작"],
  },
  "유리·외벽 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["물·세제로 젖은 바닥에서 미끄러짐","호스·자재에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "반복작업": ["유리·외벽 닦기 반복 동작에 따른 어깨·팔목 부담"],
    "불안정한 작업자세": ["팔 들어올리거나 쪼그린 자세로 장시간 유리·외벽 청소"],
  },
  "건물 외곽 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["옥외 젖은 노면·경사로에서 미끄러짐","낙엽·장애물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "기후/고온/한랭": ["여름철 옥외 청소 중 열사병·탈진","겨울철 옥외 작업 중 동상·저체온"],
  },
  "주·야간 순찰": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["어두운 조명 하에서 계단 오르내림","통로상 방치된 장애물에 발이 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["어두운 조명 하에서 계단 오르내림 중 헛디뎌 떨어짐"],
    "조명": ["심야 시간대 불충분한 조명 아래서 시야 미확보"],
    "작업시간": ["야간 교대근무로 인한 생체리듬 저하 및 피로 누적"],
  },
  "CCTV 모니터링": {
    "불안정한 작업자세": ["장시간 고정된 자세로 앉아 모니터 집중 주시","모니터 높낮이가 맞지 않아 목을 앞으로 뺀(거북목) 자세 유지"],
    "장시간 감정 억제": ["특이사항 감지를 위한 지속적인 긴장 상태 유지 및 피로도 증가"],
  },
  "출입통제(인원 및 차량)": {
    "충돌위험 부분": ["진입 차량 운전자 주시 태만으로 인한 부딪힘"],
    "악성 민원·블랙컨슈머 응대": ["출입 통제 시 방문객의 무리한 요구 및 폭언 노출"],
    "고객 폭언·폭력": ["출입 거부 시 방문객의 위협·폭력 행위 노출"],
  },
  "비상상황(화재/침입 등) 대응": {
    "충돌위험 부분": ["긴급 대응 중 시설물·집기와 부딪힘"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["긴급 대피 중 장애물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "화재/폭발 위험": ["인화성 물질 화재 진압 중 폭발·화상 위험"],
    "장시간 감정 억제": ["비상상황 대응 후 정신적 충격·스트레스"],
  },
  "출입구 초소 대기 및 입초": {
    "불안정한 작업자세": ["장시간 좁은 초소 내 정적인 기립 자세 유지"],
    "기후/고온/한랭": ["여름철 폭염, 겨울철 한파 등 외기 노출 환경에서 장시간 근무"],
  },
  "차량 유도 및 수신호": {
    "충돌위험 부분": ["과속 진입 차량 및 운전자 주시 태만으로 인한 부딪힘"],
    "반복작업": ["장시간 반복적인 수신호 동작에 따른 어깨·팔 부담"],
    "기후/고온/한랭": ["폭염, 혹한, 우천 등 악천후 속 야외 장시간 서서 근무"],
  },
  "주차장 도보 순찰": {
    "충돌위험 부분": ["순찰 중 진출입 차량과 부딪힘","기둥·주차 구조물에 부딪힘"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["주차장 바닥 유류·물기로 미끄러짐","방지턱·호스에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "조명": ["어두운 조도에서 정밀 작업으로 인한 시각 피로","야간 작업 시 조명 부족","강한 직사광선으로 인한 눈부심","통로 조도(75lux) 미달로 인한 시야 확보 곤란","차광막·커튼 미설치로 창문·조명 반사광이 화면에 비침","휴게실 적정 밝기(100~200lux) 미달"],
    "주변 근로자": ["고객·이용객 출입이 잦은 구역에서 작업","어린이·고령자 등 취약자 인근 작업","동료 작업자와 작업 동선 겹침으로 인한 충돌·간섭"],
  },
  "주차요금 정산": {
    "반복작업": ["정산기 조작·현금 취급 등 반복적인 손·손목 동작"],
    "불안정한 작업자세": ["정산부스에서 장시간 앉거나 선 정적 자세 유지"],
    "악성 민원·블랙컨슈머 응대": ["블랙컨슈머와 반복 통화로 인한 우울증 등 정신건강 문제","악성 민원 응대 후 감정 소진","콜센터에서 폭언·욕설 노출","고객 응대 중 모욕적 언행에 반복 노출","직무스트레스 평가·마음건강 자가진단 미실시"],
    "고객 폭언·폭력": ["고객의 폭언·욕설에 반복 노출","고객의 위협·폭력 행위 노출","성희롱성 발언·행동 노출"],
  },
  "기계식 주차설비 조작": {
    "끼임(감김)": ["회전부나 구동부에 신체 일부 또는 작업복이 말려 들어감"],
    "충돌위험 부분": ["주차설비 가동부·구조물에 부딪힘","협소 조작공간에서 신체 부딪힘"],
    "감전(안전전압초과)": ["우천 시 젖은 손으로 기기 전원부 조작 및 노출된 충전부 접촉"],
    "근로자 실수(휴먼에러)": ["피로·졸음으로 인한 작업 실수","교육 미흡으로 인한 절차 위반","급한 작업 처리로 안전수칙 위반"],
  },
  "차단기/무인정산기 장애 조치": {
    "끼임(감김)": ["차단기 구동부에 손가락 끼임"],
    "충돌위험 부분": ["진출입 차량과 부딪힘","설비 구조물·차단봉에 부딪힘"],
    "감전(안전전압초과)": ["우천 시 젖은 손으로 정산기 전원부 조작"],
    "악성 민원·블랙컨슈머 응대": ["장애 처리 지연 시 대기 고객의 무리한 요구·폭언 노출"],
  },
  "방문객 대면 응대": {
    "악성 민원·블랙컨슈머 응대": ["방문객(고객)의 무리한 요구, 욕설 및 폭언 노출"],
    "고객 폭언·폭력": ["방문객의 폭언·폭력 행위 노출"],
    "장시간 감정 억제": ["감정 노동 후 적절한 휴식 시간 부족으로 인한 직무 스트레스 누적"],
  },
  "출입증 발급 및 회수": {
    "반복작업": ["신분증 확인 및 출입 카드 교환 동작의 단순 반복"],
    "불안정한 작업자세": ["인포데스크 내 좁은 공간에서 장시간 불편한 자세 유지"],
  },
  "전화 응대": {
    "악성 민원·블랙컨슈머 응대": ["전화 응대 중 고객의 무리한 요구, 욕설 및 폭언 노출"],
    "고객 폭언·폭력": ["전화상 욕설·위협 발언 노출"],
    "장시간 감정 억제": ["감정 노동 후 적절한 휴식 시간 부족으로 인한 직무 스트레스 누적"],
  },
  "우편물 및 택배 수발신": {
    "중량물 취급작업": ["무거운 택배 박스를 허리만 굽힌 채 들어 올려 인포데스크 아래로 수납"],
    "반복작업": ["다수의 우편물·택배 분류·수령 반복 동작"],
    "불안정한 작업자세": ["허리를 굽힌 상태로 무거운 박스 들어 올림"],
  },
  "인포데스크 장시간 착석": {
    "불안정한 작업자세": ["고객 응대를 위해 모니터와 키보드가 불편한 위치에 세팅된 상태로 장시간 근무"],
  },
  "대형 식기세척기 조작": {
    "끼임(감김)": ["식기세척기 내부 컨베이어 벨트 등 구동부에 손이 말려 들어감"],
    "감전(안전전압초과)": ["노출된 전선·콘센트 접촉으로 인한 감전","젖은 손으로 전기설비 조작 중 감전","활선 작업 시 절연장갑 미착용","접지 불량 설비 사용 중 감전","노출된 충전부 미차폐 콘센트 접촉"],
    "근로자 실수(휴먼에러)": ["피로·졸음으로 인한 작업 실수","교육 미흡으로 인한 절차 위반","급한 작업 처리로 안전수칙 위반"],
    "기후/고온/한랭": ["식기세척기 스팀·온수로 세척실 고온·다습 환경 장시간 노출","가열 세척수·헹굼수 증기에 의한 열 스트레스"],
    "화상": ["고온의 세척수 비산 또는 건조 직후의 뜨거운 식기류 맨손 접촉","세척/건조 직후 고열 상태의 식기류 및 식기 랙(Rack)을 맨손으로 반출·운반하다 피부 접촉 화상","식기세척기 하부 온수 배관 및 고온 파이프 표면에 신체 부위 접촉"],
  },
  "식기 건조 및 적재": {
    "위험한 표면(절단, 베임, 긁힘)": ["설거지 중 깨진 식기, 유리잔, 칼날 등을 맨손으로 만지다 베임"],
    "중량물 취급작업": ["물기를 머금은 대형 식기 바구니를 혼자서 무리하게 건조대로 들어 올림"],
    "반복작업": ["반복적인 식기 정리·적재 동작"],
  },
  "세척실 바닥 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["배수가 원활하지 않아 세척수와 음식물 찌꺼기가 섞인 미끄러운 바닥에서 작업"],
    "추락위험 부분(개구부 등)": ["미끄러운 바닥에서 헛디뎌 떨어짐"],
  },
  "화학물질(세척제/소독제) 취급": {
    "액체·미스트": ["세척제·소독제 원액 소분·희석 중 튐 및 피부·눈 접촉","환기 부족 공간에서 세제 증기·미스트 흡입"],
    "화상": ["고온의 세척수·헹굼수·스팀 비산으로 인한 화상","온수와 세척제 혼합·희석 중 뜨거운 액 접촉","세척기 고온 표면·온수 배관 접촉으로 인한 화상"],
  },
  "고객 대면 응대": {
    "악성 민원·블랙컨슈머 응대": ["교환/환불 불가 상품에 대한 무리한 요구 및 폭언 노출"],
    "고객 폭언·폭력": ["고객의 폭언·폭력 행위 노출"],
    "장시간 감정 억제": ["고객 클레임 응대 후 감정 회복을 위한 휴식 시간 부족"],
  },
  "상품 진열 및 보충": {
    "중량물 취급작업": ["무거운 상품 박스를 대차 없이 인력으로 무리하게 운반"],
    "반복작업": ["대량의 상품을 반복적으로 진열·보충"],
    "불안정한 작업자세": ["진열대 하단에 쪼그려 앉거나, 상단에 무리하게 팔을 뻗어 진열"],
  },
  "재고 조사": {
    "반복작업": ["바코드 스캐너를 이용해 수백 건의 상품을 연속해서 스캔하는 단순 반복 동작"],
    "불안정한 작업자세": ["계산대 또는 매장 내에서 휴식 없이 장시간 서서 근무 (하지정맥류 요인)"],
  },
  "포스기 조작": {
    "반복작업": ["바코드 스캐너로 수백 건의 상품을 연속해서 스캔하는 단순 반복 동작"],
    "불안정한 작업자세": ["계산대에서 휴식 없이 장시간 서서 근무 (하지정맥류 요인)"],
  },
  "상품 운반(경량 중량물)": {
    "중량물 취급작업": ["무거운 상품 박스를 대차 없이 인력으로 무리하게 운반"],
    "불안정한 작업자세": ["허리만 굽힌 자세로 상품 들어 올림"],
  },
  "매장 내 정리정돈 및 청소": {
    "충돌위험 부분": ["좁은 매장 통로에서 집기·고객과 부딪힘"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["통로에 임시 적치된 상품 박스나 빈 팔레트에 발이 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["통로 장애물에 걸려 헛디뎌 떨어짐"],
    "반복작업": ["반복적인 정리·청소 동작"],
  },
  "화물 상하차": {
    "충돌위험 부분": ["작업 반경 내 진입한 타 근로자와 이동 중인 하역 차량/지게차 간의 부딪힘"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["하역장 바닥 장애물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["트럭 적재함에서 떨어짐"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["상하차 중 적재물·화물이 무너지거나 떨어져 맞음","지게차·크레인 인양물 낙하·비래","적재 불량·편하중으로 적재물 붕괴"],
    "중량물 취급작업": ["적절한 들기 자세 없이 무거운 박스를 반복적으로 인력 운반"],
    "불안정한 작업자세": ["허리 굽힌 자세로 박스 들어 올림"],
  },
  "검수 및 라벨링": {
    "반복작업": ["검수·라벨 부착 반복 동작에 따른 손·손목 부담"],
    "불안정한 작업자세": ["쪼그리거나 허리 굽힌 자세로 장시간 검수·라벨링"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
  },
  "재고 실사": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["창고 바닥 장애물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고층 선반 점검 중 사다리에서 떨어짐"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["고층 선반 적재물이 떨어져 맞음","선반 상단 물품 인출 중 낙하","적재 불량으로 적재물 붕괴"],
    "불안정한 작업자세": ["장시간 도보 이동 및 고개 들어올린 자세로 선반 확인"],
  },
  "팔레트 적재 및 이동": {
    "끼임(감김)": ["팔레트 적재 중 손가락 끼임"],
    "충돌위험 부분": ["이동 중인 지게차·하역 차량과의 부딪힘"],
    "중량물 취급작업": ["무거운 팔레트 적재물을 인력으로 무리하게 운반"],
    "불안정한 작업자세": ["허리 굽힌 자세로 팔레트 들어 올림"],
  },
  "수동/전동 자재운반구(핸드파레트 등) 사용": {
    "끼임(감김)": ["핸드파레트 포크 작동 시 발 끼임"],
    "충돌위험 부분": ["좁은 통로에서 운반구와 시설물·타 근로자와 부딪힘"],
    "중량물 취급작업": ["무거운 적재물 인력 보조 시 무리한 들어 올림"],
    "작업(조작)도구": ["핸드파레트 조작 미숙으로 멈추지 못하고 작업자의 발등을 찧음"],
  },
  "창고 내 선반 정리": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["선반 정리 중 통로 장애물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고층 선반 정리 중 사다리에서 떨어짐"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["선반 정리 중 적재물이 무너지거나 떨어져 맞음","상단 물품 취급 중 낙하","선반 과적·편적으로 붕괴"],
    "중량물 취급작업": ["무거운 적재물 인력 정리 중 허리 부상"],
    "불안정한 작업자세": ["허리 굽히거나 팔 들어올린 자세로 장시간 정리"],
  },
  "지게차 주행": {
    "충돌위험 부분": ["전방 시야가 가려진 상태에서 무리한 주행으로 타 근로자 또는 시설물과 충돌"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["과속, 급회전, 경사로 주행 중 지게차 전복"],
    "추락위험 부분(개구부 등)": ["경사로 주행 중 지게차 전복으로 떨어짐"],
    "근로자 실수(휴먼에러)": ["안전띠 미착용, 작업 지휘자 미배치 및 제한속도 위반"],
  },
  "중량물 적재 및 하역": {
    "끼임(감김)": ["적재물과 지게차 포크 사이 손·발 끼임"],
    "충돌위험 부분": ["하역 작업 중 타 근로자와 부딪힘"],
    "중량물 취급작업": ["무거운 적재물 인력 보조 시 무리한 들어 올림"],
  },
  "배터리 충전 또는 연료 주입": {
    "감전(안전전압초과)": ["충전기 전원선·플러그 손상부 접촉으로 감전","젖은 손·바닥에서 충전 커넥터 조작 중 감전","배터리 단자 단락 시 스파크·아크"],
    "화재/폭발 위험": ["충전 중 배터리 수소가스 축적·점화원 접근으로 폭발","연료 주입 중 유증기 확산 및 정전기·불꽃 점화","충전 설비 과열·단락으로 인한 발화"],
    "가스": ["용접·절단 작업 시 유해가스 흡입","밀폐공간에서 유해가스 누출","가스 누출 감지장치 미설치 구역에서 작업","사무실 환기 미흡(자연환기 불가·환기시설 부재)으로 호흡기 질환","미세먼지·이산화탄소 등 공기오염 (공기질 측정·방제 미실시)","공기청정기·환풍기 미작동으로 실내 공기 질 저하"],
    "액체·미스트": ["배터리 전해액(황산) 취급 중 튐 및 피부·눈 접촉","연료 주입 중 유증기 흡입"],
  },
  "작업 전후 장비 점검": {
    "끼임(감김)": ["기계 작동 중 안전장치 미작동으로 손가락·팔이 끼이는 상황","회전체 점검 시 동력 차단 미실시로 인한 끼임","컨베이어 청소·유지보수 시 작동 중 끼임","프레스·기어·체인 등 회전·왕복 운동부 노출"],
    "근로자 실수(휴먼에러)": ["피로·졸음으로 인한 작업 실수","교육 미흡으로 인한 절차 위반","급한 작업 처리로 안전수칙 위반"],
  },
  "하역장 주변 시야 확보 및 통제": {
    "충돌위험 부분": ["이동 중인 지게차·하역차량과 부딪힘","사각지대 진입 차량과 부딪힘"],
    "조명": ["어두운 조도에서 정밀 작업으로 인한 시각 피로","야간 작업 시 조명 부족","강한 직사광선으로 인한 눈부심","통로 조도(75lux) 미달로 인한 시야 확보 곤란","차광막·커튼 미설치로 창문·조명 반사광이 화면에 비침","휴게실 적정 밝기(100~200lux) 미달"],
    "주변 근로자": ["고객·이용객 출입이 잦은 구역에서 작업","어린이·고령자 등 취약자 인근 작업","동료 작업자와 작업 동선 겹침으로 인한 충돌·간섭"],
  },
  "주문서 확인 및 피킹(도보 이동)": {
    "충돌위험 부분": ["좁은 창고 통로에서 앞을 가리는 화물을 든 채 이동하다 타 작업자와 부딪힘"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["창고 바닥 장애물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["계단·경사로에서 헛디뎌 떨어짐"],
    "반복작업": ["넓은 물류센터 내에서 안전화 착용 상태로 장시간 도보 이동 (족저근막염 요인)"],
  },
  "박스 조립": {
    "위험한 표면(절단, 베임, 긁힘)": ["날카로운 골판지 단면에 손가락 베임"],
    "반복작업": ["반복적인 박스 조립 동작"],
  },
  "테이핑 및 밴딩기 사용": {
    "끼임(감김)": ["자동 밴딩기 구동부나 롤러 틈새에 손가락이 끼임"],
    "위험한 표면(절단, 베임, 긁힘)": ["테이프 커터기 칼날이나 날카로운 골판지 단면에 손가락 베임"],
    "반복작업": ["반복적인 테이핑·밴딩 동작"],
    "작업(조작)도구": ["밴딩기 조작 미숙으로 인한 손가락 부상"],
  },
  "완충재 포장": {
    "반복작업": ["완충재 포장 반복 동작에 따른 손·손목 부담"],
  },
  "송장 부착": {
    "반복작업": ["송장 부착 반복 동작에 따른 손·손목 부담"],
  },
  "컨베이어 벨트 작업": {
    "끼임(감김)": ["컨베이어 회전축이나 롤러 사이로 작업복 소매나 장갑이 말려 들어감"],
    "소음": ["구동 모터 및 다수의 박스가 마찰하는 연속적인 기계 소음 발생"],
    "반복작업": ["벨트 속도에 맞춘 반복적인 분류·포장 동작"],
  },
  "출고 차량 상태 검수": {
    "충돌위험 부분": ["검수 작업 중 이동 차량과 부딪힘"],
    "주변 근로자": ["출고장 내 타 근로자·차량과 작업 동선 겹침"],
  },
  "차량 탁송 및 운전": {
    "충돌위험 부분": ["목적지 이동 중 스마트폰 확인 등 전방 주시 태만으로 인한 추돌 사고"],
    "근로자 실수(휴먼에러)": ["수면 부족, 과로 상태에서 무리한 운행으로 인한 졸음운전"],
    "불안정한 작업자세": ["장시간 운전으로 인한 허리·목 정적 자세 부담"],
  },
  "장시간 연속 운전 (피로·졸음)": {
    "충돌위험 부분": ["전방 주시 태만·차간거리 미확보로 인한 추돌","졸음·과로 운전 중 차선 이탈","야간·악천후 시야 불량으로 인한 사고"],
    "근로자 실수(휴먼에러)": ["피로·졸음으로 인한 작업 실수","교육 미흡으로 인한 절차 위반","급한 작업 처리로 안전수칙 위반"],
    "불안정한 작업자세": ["장시간 운전으로 고정된 앉은 자세 유지에 따른 목·허리 부담"],
    "반복작업": ["장시간 운전 중 핸들·페달 반복 조작에 따른 손·발·어깨 부담"],
    "작업시간": ["야간·교대 근무로 인한 피로 누적","장시간 연속 근무"],
  },
  "야간·새벽 운행": {
    "충돌위험 부분": ["야간·새벽 운행 중 시야 불량으로 인한 사고","졸음·과로 운전 중 차선 이탈·추돌"],
    "근로자 실수(휴먼에러)": ["피로·졸음으로 인한 작업 실수","교육 미흡으로 인한 절차 위반","급한 작업 처리로 안전수칙 위반"],
    "조명": ["어두운 조도에서 정밀 작업으로 인한 시각 피로","야간 작업 시 조명 부족","강한 직사광선으로 인한 눈부심","통로 조도(75lux) 미달로 인한 시야 확보 곤란","차광막·커튼 미설치로 창문·조명 반사광이 화면에 비침","휴게실 적정 밝기(100~200lux) 미달"],
    "작업시간": ["야간·교대 근무로 인한 피로 누적","장시간 연속 근무"],
    "기후/고온/한랭": ["겨울철 새벽 옥외 상하차·점검 중 저체온","여름철 폭염 중 옥외 대기·작업 시 열사병"],
  },
  "차량 캐리어 상하차 작업": {
    "끼임(감김)": ["기계 작동 중 안전장치 미작동으로 손가락·팔이 끼이는 상황"],
    "충돌위험 부분": ["카캐리어·이동 차량과 부딪힘","상하차 작업 중 사각지대 진입 차량과 접촉"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["캐리어 상·하단 차량 상하차 중 차량·부재 낙하","결속 불량으로 적재 차량 이탈·전도","상하차 작업 반경 내 낙하물에 맞음"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "불안정한 작업자세": ["차량 캐리어 상·하단 작업 시 무리하게 숙이거나 팔 들어올린 자세"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
    "공간 및 이동통로": ["협소한 공간에서 작업","이동통로상 적재물 방치로 인한 통행 불편","비상통로 확보 미흡","폭 120cm 이하 좁은 통로로 인한 이동 부담","휴식·종료 시간 폭 120cm 이상 통로 미확보","비상대피안내도·소화기·AED 위치 표시 미흡","휴게공간 부족(직원 수·성별·동시인원 고려 미흡)"],
  },
  "차량 결속·해제 작업 (스트랩·체인)": {
    "위험한 표면(절단, 베임, 긁힘)": ["날카로운 부재·공구 취급 중 베임","유리·금속 파편으로 인한 자상","절단기·칼날 등 위험한 작업도구 사용 중 부상","낡은 부재의 부식·돌출부 접촉으로 인한 긁힘"],
    "충돌위험 부분": ["결속·해제 중 이동 차량·장비와 부딪힘","사각지대에서 진입 차량과 접촉"],
    "불안정한 작업자세": ["차량 하부·측면 결속 시 쪼그리거나 허리 굽힌 자세 지속"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
    "기후/고온/한랭": ["여름철 옥외 결속작업 중 열사병","겨울철 옥외 작업 중 동상·저체온"],
  },
  "상하차 차량 유도": {
    "충돌위험 부분": ["카캐리어(탁송 트럭) 후진 및 차량 상하차 작업 시 운전자의 사각지대에 위치하여 부딪힘"],
    "소음": ["하역장 차량·장비 소음 노출"],
    "기후/고온/한랭": ["야외 하역장에서 한여름 폭염 또는 한겨울 혹한에 장시간 노출됨"],
  },
  "탁송 관련 서류 확인 및 인수인계": {
    "반복작업": ["서류 확인·기재 반복 동작에 따른 손·손목 부담"],
    "악성 민원·블랙컨슈머 응대": ["블랙컨슈머와 반복 통화로 인한 우울증 등 정신건강 문제","악성 민원 응대 후 감정 소진","콜센터에서 폭언·욕설 노출","고객 응대 중 모욕적 언행에 반복 노출","직무스트레스 평가·마음건강 자가진단 미실시"],
  },
  "차량 리프트 상하강": {
    "끼임(감김)": ["리프트 하강 시 작업자의 발 등 신체 일부가 구조물 사이에 끼임"],
    "충돌위험 부분": ["리프트 상승 차량과 부딪힘"],
    "근로자 실수(휴먼에러)": ["리프트 안전핀 미고정 등 작동 실수"],
  },
  "엔진룸 점검": {
    "끼임(감김)": ["시동을 껐으나 정지하지 않은 벨트/플리 부위에 무심코 손을 대어 말림 사고 발생"],
    "위험한 표면(절단, 베임, 긁힘)": ["좁고 복잡한 엔진룸 내부 깊숙이 손을 넣어 점검 중 날카로운 판금 단면, 브래킷 가장자리, 호스 클램프에 긁히거나 베임","정비 공구 사용 중 미끄러지면서 엔진룸 내 금속 부위에 손을 부딪쳐 자상 발생"],
    "감전(안전전압초과)": ["차량 배터리 단자 분리/결합 작업 중 공구가 차체(음극)와 양극(+) 단자에 동시 접촉하여 단락(스파크) 발생 및 화상/감전","배터리 전원 미차단 상태에서 전기 배선/점화 플러그/고전압 케이블(친환경차) 점검 중 감전"],
    "화상": ["주행 직후 열이 식지 않은 상태에서 엔진 블록, 배기 매니폴드, 라디에이터 등 고온 부위 접촉으로 화상","엔진 과열 상태에서 라디에이터 캡을 갑자기 열어 고온의 냉각수 및 스팀(증기) 비산"],
  },
  "오일류 및 필터 교체": {
    "액체·미스트": ["폐오일 드레인 플러그 분리 및 오일 필터 탈거 중 피부에 묻거나 눈에 튐","오일 교체 작업 중 발생하는 오일 유증기 및 세척제(파츠클리너) 가스 흡입"],
    "불안정한 작업자세": ["차량 하부 오일 드레인 및 필터 교체 시 쪼그려 앉거나 허리를 과도하게 숙인 자세 지속","리프트로 차량을 띄운 후 하부 작업 시 팔을 오래 들어 올리거나 고개를 젖힌 자세로 작업하여 어깨·목·허리 부담"],
    "화상": ["엔진 및 오일이 과열된 상태에서 오일 드레인 플러그(나사)를 분리하다 고온의 폐오일이 손/팔에 쏟아져 화상"],
  },
  "타이어 교체 및 공기압 점검": {
    "끼임(감김)": ["차량 리프트/가키(유압잭)를 하강시키는 과정에서 타이어와 휠하우스(차체) 사이 또는 타이어와 바닥 사이에 손·발이 끼임","타이어 탈착기(체인저) 작동 중 휠과 타이어 비드 사이에 손가락이 끼임"],
    "충돌위험 부분": ["리프트로 올려진 차량 하부나 휠하우스 공간에서 타이어/체결 볼트 점검 중 정비소 구조물이나 차체에 머리를 부딪힘","타이어 착탈 시 무게가 나가는 타이어/휠 부품을 놓치거나 임팩트 렌치 등 중량 공구 취급 중 신체 부위에 부딪힘"],
    "소음": ["임팩트 렌치, 타이어 탈착기, 에어건 사용 시 발생하는 고소음 노출 및 청력 보호구 미착용"],
    "중량물 취급작업": ["무거운 타이어·휠(20kg 이상)을 보조도구 없이 혼자 들어 올리거나, 허리를 숙인 불합리한 자세로 운반·탈착"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "하체 점검": {
    "불안정한 작업자세": ["리프트로 올린 차량 하부 점검 시 고개를 과도하게 젖히거나 팔을 오래 들어 올린 자세, 또는 바닥 작업 시 허리를 과도하게 숙이는 자세 지속"],
    "조명": ["차량 하부의 어두운 그늘 및 조도 부족 상태에서 점검 중 하체 구조물(배기구, 프레임)에 머리 부딪힘 또는 정밀 점검 미흡"],
  },
  "부품 탈부착(수공구/전동공구 사용)": {
    "끼임(감김)": ["전동공구(전동 임팩/드라이버) 사용 시 회전 축에 장갑이나 옷소매가 말려 들어가거나, 부품 조합·분해 중 틈새에 손가락 끼임"],
    "위험한 표면(절단, 베임, 긁힘)": ["날카로운 부품 모서리에 베임","수공구 사용 중 미끄러지면서 부품 표면에 베임"],
    "진동": ["임팩트 렌치 사용으로 인한 손·팔 진동"],
    "반복작업": ["임팩트 렌치, 라쳇 등 공구를 사용해 다량의 볼트·너트를 탈부착하는 과정에서 손목 꺾임 및 과도한 악력 반복 사용"],
    "작업(조작)도구": ["임팩트 렌치, 에어건 등 전동/공압 공구 사용 중 조작 미숙으로 인한 사고"],
  },
  "진단기 연결 및 확인": {
    "감전(안전전압초과)": ["진단기·전원 케이블 손상부 접촉으로 감전","젖은 손으로 커넥터·단자 조작 중 감전","차량 전기계통 활선 접촉"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "휠 탈착 및 세척": {
    "끼임(감김)": ["타이어 탈착기·휠 밸런서 등 회전·구동부에 손·손가락 끼임","동력 차단 없이 회전체 점검 중 장갑·의복 말림","에어공구·기어·체인 등 운동부 접촉"],
    "충돌위험 부분": ["정비구역 협소·사각 구간에서 차량·장비에 부딪힘","리프트·거치대에 신체 부딪힘"],
    "액체·미스트": ["휠 세척제·용제 취급 중 튐 및 피부 접촉","세척 분무 시 미스트 흡입"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "연마 및 샌딩 작업(분진 발생)": {
    "위험한 표면(절단, 베임, 긁힘)": ["판금·절단 부재의 날카로운 모서리·버(burr)에 베임","금속 파편·칩 비산으로 인한 자상","그라인더·커터·칼날 등 공구 사용 중 부상","부식·돌출부 접촉으로 인한 긁힘"],
    "고체(분진)": ["연삭·연마 작업 시 분진 흡입","건설현장·청소 작업 시 분진 노출","환기 시설 미작동으로 인한 분진 축적"],
    "소음": ["기계·장비 작동으로 발생하는 고소음 환경","청력 보호구 미착용 상태로 소음원 근접 작업","장시간 소음 노출"],
    "진동": ["전동공구 장시간 사용으로 인한 손·팔 진동","중장비 운전 중 전신 진동 노출"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "용접": {
    "감전(안전전압초과)": ["용접기 홀더·케이블 피복 손상부 접촉으로 감전","젖은 바닥·땀에 젖은 상태에서 용접 중 감전","용접기 접지 불량 상태 작업"],
    "아크": ["전기 단락으로 인한 아크 발생","용접 작업 중 아크 노출","고압 차단기 조작 중 아크 발생"],
    "화재/폭발 위험": ["용접·절단 불티 비산으로 주변 가연물 발화","인화성 물질·유증기 잔류 상태에서 화기 작업","밀폐·협소 공간 내 가스 축적"],
    "가스": ["용접·절단 작업 시 유해가스 흡입","밀폐공간에서 유해가스 누출","가스 누출 감지장치 미설치 구역에서 작업","사무실 환기 미흡(자연환기 불가·환기시설 부재)으로 호흡기 질환","미세먼지·이산화탄소 등 공기오염 (공기질 측정·방제 미실시)","공기청정기·환풍기 미작동으로 실내 공기 질 저하"],
    "증기": ["유기용제(시너 등) 취급 시 증기 흡입","환기 부족한 작업장·도장부스 내 화학물질 증기 노출"],
    "조명": ["어두운 조도에서 정밀 작업으로 인한 시각 피로","야간 작업 시 조명 부족","강한 직사광선으로 인한 눈부심","통로 조도(75lux) 미달로 인한 시야 확보 곤란","차광막·커튼 미설치로 창문·조명 반사광이 화면에 비침","휴게실 적정 밝기(100~200lux) 미달"],
    "화상": ["용접·절단 아크·불티에 의한 화상","고온 용접부·모재 접촉으로 인한 화상","스패터(용융금속) 비산으로 인한 화상"],
  },
  "도장 및 열처리": {
    "액체·미스트": ["환기설비가 미흡한 도장 부스 내에서 유기용제(시너 등) 미스트 흡입"],
    "증기": ["환기 미흡한 도장부스 내에서 유기용제(시너 등) 증기 흡입","도료·경화제 취급 중 증기 노출"],
    "화재/폭발 위험": ["도료·시너 유증기 축적 상태에서 점화원 접근","정전기·전기설비 스파크에 의한 유증기 발화","환기 부족 도장부스 내 인화성 증기 체류"],
    "기후/고온/한랭": ["열처리 공정 중 고온 환경 장시간 노출"],
    "화상": ["열처리 설비 표면 접촉으로 인한 화상"],
  },
  "차체 절단 및 용접": {
    "위험한 표면(절단, 베임, 긁힘)": ["판금·절단 부재의 날카로운 모서리·버(burr)에 베임","금속 파편·칩 비산으로 인한 자상","그라인더·커터·칼날 등 공구 사용 중 부상","부식·돌출부 접촉으로 인한 긁힘"],
    "아크": ["전기 단락으로 인한 아크 발생","용접 작업 중 아크 노출","고압 차단기 조작 중 아크 발생"],
    "화재/폭발 위험": ["용접·절단 불티 비산으로 주변 가연물 발화","인화성 물질·유증기 잔류 상태에서 화기 작업","밀폐·협소 공간 내 가스 축적"],
    "가스": ["용접·절단 작업 시 유해가스 흡입","밀폐공간에서 유해가스 누출","가스 누출 감지장치 미설치 구역에서 작업","사무실 환기 미흡(자연환기 불가·환기시설 부재)으로 호흡기 질환","미세먼지·이산화탄소 등 공기오염 (공기질 측정·방제 미실시)","공기청정기·환풍기 미작동으로 실내 공기 질 저하"],
    "증기": ["유기용제(시너 등) 취급 시 증기 흡입","환기 부족한 작업장·도장부스 내 화학물질 증기 노출"],
    "화상": ["용접·절단 아크·불티에 의한 화상","고온 절단부·모재 접촉으로 인한 화상","스패터(용융금속) 비산으로 인한 화상"],
  },
  "망치질 및 덴트 복원(타격 작업)": {
    "위험한 표면(절단, 베임, 긁힘)": ["판금·절단 부재의 날카로운 모서리·버(burr)에 베임","금속 파편·칩 비산으로 인한 자상","그라인더·커터·칼날 등 공구 사용 중 부상","부식·돌출부 접촉으로 인한 긁힘"],
    "충돌위험 부분": ["협소 작업공간에서 차체·장비에 부딪힘","튀는 공구·부재에 맞음"],
    "소음": ["기계·장비 작동으로 발생하는 고소음 환경","청력 보호구 미착용 상태로 소음원 근접 작업","장시간 소음 노출"],
    "진동": ["전동공구 장시간 사용으로 인한 손·팔 진동","중장비 운전 중 전신 진동 노출"],
    "반복작업": ["망치질·타격 반복 동작에 따른 손·팔·어깨 부담"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "퍼티 작업 및 샌딩": {
    "고체(분진)": ["연삭·연마 작업 시 분진 흡입","건설현장·청소 작업 시 분진 노출","환기 시설 미작동으로 인한 분진 축적"],
    "액체·미스트": ["퍼티·시너 취급 중 튐 및 피부 접촉","샌딩·도포 중 분진·미스트 흡입"],
    "반복작업": ["퍼티·샌딩 반복 동작에 따른 손·팔 부담"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "마스킹(테이핑)": {
    "반복작업": ["마스킹·테이핑 반복 동작에 따른 손·손목 부담"],
    "불안정한 작업자세": ["차체에 맞춰 쪼그리거나 허리 굽힌 자세로 장시간 마스킹"],
  },
  "스프레이 도장(유해화학물질 취급)": {
    "액체·미스트": ["환기설비가 미흡한 도장 부스 내에서 유기용제(시너 등) 미스트 흡입"],
    "증기": ["환기 미흡한 도장부스 내에서 유기용제(시너 등) 증기 흡입","도료·경화제 취급 중 증기 노출"],
    "화재/폭발 위험": ["도료·시너 유증기 축적 상태에서 점화원 접근","정전기·전기설비 스파크에 의한 유증기 발화","환기 부족 도장부스 내 인화성 증기 체류"],
    "작업(조작)도구": ["스프레이건 조작 미숙으로 인한 도료 비산"],
  },
  "열처리실 건조": {
    "화재/폭발 위험": ["건조·열처리 설비 과열로 인한 발화","인화성 도료·시너 유증기 축적 및 점화","설비 인근 가연물 방치"],
    "기후/고온/한랭": ["열처리실·건조로 근접 고온 환경 장시간 노출","고온 설비 복사열로 인한 열 스트레스"],
    "화상": ["열처리실·건조로 고온 표면 접촉으로 인한 화상","가열된 부재·차체 취급 중 화상","고온 복사열 노출"],
  },
  "공간·통로 이동": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["젖은 바닥·왁스 처리 구간에서 미끄러짐","바닥 전선·적치물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "충돌위험 부분": ["좁은 통로·모서리에서 기둥·가구에 부딪힘","투명 출입문·개폐문에 부딪힘"],
  },
  "회의실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["회의실 바닥 전선·장애물에 걸려 넘어짐","젖은 바닥에서 미끄러짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "충돌위험 부분": ["회의실 가구 모서리에 부딪힘","협소 공간에서 집기에 부딪힘"],
  },
  "출입문·계단·복도": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["계단·경사로에서 헛디딤","젖은 바닥·문턱에서 미끄러짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "충돌위험 부분": ["투명 출입문·자동문에 부딪힘","계단·복도 모서리에 부딪힘"],
  },
  "휴게실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["휴게실 젖은 바닥에서 미끄러짐","적치물·집기에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고소작업대 난간 미설치로 추락","사다리 사용 중 추락","지붕·맨홀·개구부 등에서 추락","안전대 미착용 상태로 고소작업 중 추락"],
    "충돌위험 부분": ["휴게실 가구 모서리에 부딪힘","협소 공간에서 집기에 부딪힘"],
  },
  "탕비실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["탕비실 바닥 물기로 미끄러짐"],
    "추락위험 부분(개구부 등)": ["탕비실 바닥 물기로 헛디뎌 떨어짐"],
    "감전(안전전압초과)": ["문어발식 멀티탭 사용 및 피복이 벗겨진 전선 조작"],
    "화상": ["온수기, 전자레인지 사용 중 고온 노출 및 접촉"],
  },
  "무거운 집기류·비품 운반": {
    "충돌위험 부분": ["좁은 사무실 통로에서 집기·동료와 부딪힘"],
    "중량물 취급작업": ["복사용지 박스, 파티션 등 무거운 화물을 무리하게 혼자 들고 이동"],
    "불안정한 작업자세": ["무릎을 굽히지 않고 허리만 굽힌 상태로 바닥의 무거운 물건을 들어 올림"],
  },
  "전열기구 및 콘센트 취급": {
    "감전(안전전압초과)": ["문어발식 멀티탭 사용 및 피복이 벗겨진 전선 조작"],
    "화재/폭발 위험": ["전열기 과부하·과열로 인한 화재 발생"],
    "화상": ["개인용 난로 사용 중 고온 노출 및 접촉"],
  },
  "창고·문서고": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["문서고 바닥 적재물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["고층 선반 점검 중 사다리에서 떨어짐"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["캐비닛·선반 상단 적재물(서류·비품)이 떨어져 맞음","책장·선반 과적으로 붕괴","파티션·수납장 고정 미흡으로 전도"],
    "중량물 취급작업": ["무거운 문서 박스를 혼자 들고 이동"],
    "불안정한 작업자세": ["허리 굽힌 자세로 박스 들어 올림"],
    "조명": ["문서고 조명 부족으로 시야 미확보"],
  },
  "VDT 화면작업(데이터입력, 문서편집)": {
    "반복작업": ["장시간 휴식 없이 키보드 타이핑 및 마우스 클릭의 지속적인 반복"],
    "불안정한 작업자세": ["의자 등받이에 기대지 않고 허리를 숙이거나 목을 뺀 자세 유지"],
    "조명": ["모니터 조도와 실내 조도 차이로 인한 시각 피로"],
  },
  "반복적인 타이핑·마우스 조작": {
    "반복작업": ["동일 동작 반복으로 인한 근골격계 부담","장시간 정적 자세 유지","장시간 반복적인 타이핑·마우스 사용으로 인한 손목터널증후군","동일 자세·동작 반복으로 인한 손·손가락 근골격계 부담","컴퓨터 작업 중 휴식 미실시(1시간당 10분 미준수)","손목 받침대 등 보호구 미지급 상태로 반복작업"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "사무기기(복합기/세단기) 취급": {
    "끼임(감김)": ["문서 세단기 투입구에 넥타이, 머리카락, 사원증 목걸이가 말려 들어감","전원이 켜진(ON) 상태에서 파쇄물을 수거하다 투입구 회전 칼날부에 손가락 끼임·베임"],
    "위험한 표면(절단, 베임, 긁힘)": ["복사용지 보충 및 용지 걸림 해결 중 종이에 손가락 베임"],
    "감전(안전전압초과)": ["복합기 내부 점검 중 충전부 접촉으로 감전"],
    "작업(조작)도구": ["세단기 조작 중 손가락 끼임"],
  },
  "서류 및 비품 정리": {
    "위험한 표면(절단, 베임, 긁힘)": ["날카로운 부재·공구 취급 중 베임","유리·금속 파편으로 인한 자상","절단기·칼날 등 위험한 작업도구 사용 중 부상","낡은 부재의 부식·돌출부 접촉으로 인한 긁힘","세단기 사용 중 손가락 끼임 (끼임주의 표지 미부착)","문서 세단기·커터칼·재단기 사용 중 베임"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
    "반복작업": ["동일 동작 반복으로 인한 근골격계 부담","장시간 정적 자세 유지","장시간 반복적인 타이핑·마우스 사용으로 인한 손목터널증후군","동일 자세·동작 반복으로 인한 손·손가락 근골격계 부담","컴퓨터 작업 중 휴식 미실시(1시간당 10분 미준수)","손목 받침대 등 보호구 미지급 상태로 반복작업"],
  },
  "장시간 전화상담": {
    "소음": ["헤드셋을 통한 지속적인 통화음 노출로 청력 피로"],
    "불안정한 작업자세": ["헤드셋 착용 후 모니터와 키보드 불편한 위치에서 장시간 근무"],
    "작업시간": ["장시간 연속적인 전화상담으로 인한 성대·음성 피로"],
    "장시간 감정 억제": ["감정 노동 후 적절한 휴식 시간 부족으로 인한 직무 스트레스 누적"],
    "기후/고온/한랭": ["환기가 부족하거나 건조한 사무 공간으로 인한 호흡기·성대 건조"],
    "과도한 업무량·실적압박": ["높은 콜 처리 목표(콜수·응대율)와 실적 압박으로 인한 만성 스트레스"],
    "엄격한 모니터링 및 품질(QA) 평가": ["통화 녹취·QA 평가·실시간 모니터링에 대한 지속적 긴장과 압박"],
    "반복적 감정 소진": ["반복적인 고객 응대로 감정 자원이 소진되어 정서적 탈진(번아웃) 발생"],
    "장시간 발성·건조한 공기": ["장시간 연속적인 전화상담","환기가 부족하거나 건조한 사무 공간"],
  },
  "악성 민원(블랙컨슈머) 응대": {
    "악성 민원·블랙컨슈머 응대": ["블랙컨슈머의 반복 통화로 인한 우울증 등 정신건강 문제"],
    "고객 폭언·폭력": ["고객의 폭언·욕설·위협 발언에 반복 노출"],
    "장시간 감정 억제": ["감정 표현 통제 지속에 따른 정서적 탈진"],
  },
  "장시간 착석": {
    "불안정한 작업자세": ["고객 응대를 위해 휴식 없이 장시간 정적인 착석 자세 유지"],
  },
  "휠 탈착·장착 작업": {
    "끼임(감김)": ["타이어 탈착기·휠 밸런서 등 회전·구동부에 손·손가락 끼임","동력 차단 없이 회전체 점검 중 장갑·의복 말림","에어공구·기어·체인 등 운동부 접촉"],
    "충돌위험 부분": ["정비구역 이동 중 차량·거치대에 부딪힘","돌출 공구·부재에 부딪힘"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
    "불안정한 작업자세": ["쪼그려 앉거나 허리 굽힌 자세로 장시간 휠 탈·부착"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "타이어 교체·탈착": {
    "끼임(감김)": ["타이어 탈착기·휠 밸런서 등 회전·구동부에 손·손가락 끼임","동력 차단 없이 회전체 점검 중 장갑·의복 말림","에어공구·기어·체인 등 운동부 접촉"],
    "충돌위험 부분": ["정비구역 이동 중 차량·장비에 부딪힘","거치대·구조물에 신체 부딪힘"],
    "가스": ["용접·절단 작업 시 유해가스 흡입","밀폐공간에서 유해가스 누출","가스 누출 감지장치 미설치 구역에서 작업","사무실 환기 미흡(자연환기 불가·환기시설 부재)으로 호흡기 질환","미세먼지·이산화탄소 등 공기오염","공기청정기·환풍기 미작동으로 실내 공기 질 저하"],
    "소음": ["기계·장비 작동으로 발생하는 고소음 환경","청력 보호구 미착용 상태로 소음원 근접 작업"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "휠 연마(그라인더) 작업": {
    "위험한 표면(절단, 베임, 긁힘)": ["판금·절단 부재의 날카로운 모서리·버(burr)에 베임","금속 파편·칩 비산으로 인한 자상","그라인더·커터·칼날 등 공구 사용 중 부상","부식·돌출부 접촉으로 인한 긁힘"],
    "충돌위험 부분": ["연마 중 튄 파편·이물질에 맞음","협소 작업공간에서 장비에 부딪힘"],
    "감전(안전전압초과)": ["그라인더 전원선 피복 손상부 접촉으로 감전","젖은 손·바닥에서 전동공구 조작 중 감전","접지 불량 전동공구 사용"],
    "고체(분진)": ["연삭·연마 작업 시 분진 흡입","건설현장·청소 작업 시 분진 노출","환기 시설 미작동으로 인한 분진 축적"],
    "소음": ["기계·장비 작동으로 발생하는 고소음 환경","청력 보호구 미착용 상태로 소음원 근접 작업","장시간 소음 노출"],
    "진동": ["전동공구 장시간 사용으로 인한 손·팔 진동","중장비 운전 중 전신 진동 노출"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "용접·열처리 작업": {
    "감전(안전전압초과)": ["용접기 홀더·케이블 피복 손상부 접촉으로 감전","젖은 바닥·습윤 환경에서 용접 중 감전","용접기 접지 불량 상태 작업"],
    "아크": ["전기 단락으로 인한 아크 발생","용접 작업 중 아크 노출","고압 차단기 조작 중 아크 발생"],
    "화재/폭발 위험": ["용접·절단 불티 비산으로 주변 가연물 발화","인화성 물질·유증기 잔류 상태에서 화기 작업","밀폐·협소 공간 내 가스 축적"],
    "가스": ["용접·절단 작업 시 유해가스 흡입","밀폐공간에서 유해가스 누출","가스 누출 감지장치 미설치 구역에서 작업","사무실 환기 미흡(자연환기 불가·환기시설 부재)으로 호흡기 질환","미세먼지·이산화탄소 등 공기오염 (공기질 측정·방제 미실시)","공기청정기·환풍기 미작동으로 실내 공기 질 저하"],
    "증기": ["유기용제(시너 등) 취급 시 증기 흡입","환기 부족한 작업장·도장부스 내 화학물질 증기 노출"],
    "조명": ["어두운 조도에서 정밀 작업으로 인한 시각 피로","야간 작업 시 조명 부족","강한 직사광선으로 인한 눈부심","통로 조도(75lux) 미달로 인한 시야 확보 곤란","차광막·커튼 미설치로 창문·조명 반사광이 화면에 비침","휴게실 적정 밝기(100~200lux) 미달"],
    "화상": ["용접·열처리 아크·불티에 의한 화상","가열된 휠·부재 접촉으로 인한 화상","스패터 비산으로 인한 화상"],
  },
  "에어 공구 사용": {
    "끼임(감김)": ["타이어 탈착기·휠 밸런서 등 회전·구동부에 손·손가락 끼임","동력 차단 없이 회전체 점검 중 장갑·의복 말림","에어공구·기어·체인 등 운동부 접촉"],
    "위험한 표면(절단, 베임, 긁힘)": ["판금·절단 부재의 날카로운 모서리·버(burr)에 베임","금속 파편·칩 비산으로 인한 자상","그라인더·커터·칼날 등 공구 사용 중 부상","부식·돌출부 접촉으로 인한 긁힘"],
    "소음": ["기계·장비 작동으로 발생하는 고소음 환경","청력 보호구 미착용 상태로 소음원 근접 작업"],
    "진동": ["전동공구 장시간 사용으로 인한 손·팔 진동","중장비 운전 중 전신 진동 노출"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "휠 밸런스·얼라인먼트": {
    "끼임(감김)": ["타이어 탈착기·휠 밸런서 등 회전·구동부에 손·손가락 끼임","동력 차단 없이 회전체 점검 중 장갑·의복 말림","에어공구·기어·체인 등 운동부 접촉"],
    "충돌위험 부분": ["정비구역 이동 중 차량·장비에 부딪힘","거치대·구조물에 신체 부딪힘"],
    "감전(안전전압초과)": ["장비 전원선·커넥터 손상부 접촉으로 감전","젖은 손으로 전기설비 조작 중 감전","접지 불량 설비 사용"],
    "중량물 취급작업": ["20kg 이상 중량물 수동 운반","허리·무릎에 무리한 자세로 중량물 들어올림","보조도구 없이 단독으로 중량물 취급"],
    "작업(조작)도구": ["노후된 공구 사용으로 인한 부상 위험","용도에 맞지 않는 도구 사용","공구 미점검 상태로 작업"],
  },
  "고압 세척기 사용 (물 세차)": {
    "저압 또는 고압상태": ["고압 가스·유압 설비 취급","감압 작업 환경"],
    "감전(안전전압초과)": ["물 사용 환경에서 전원선·플러그 침수·손상부 접촉","젖은 손으로 전원·스위치 조작 중 감전","접지 불량·누전 상태 사용"],
  },
  "외부 거품 세차 및 스펀지·수건 작업 (물기 제거)": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["거품·물기로 젖은 세차장 바닥에서 미끄러짐","호스·세차장비에 걸려 넘어짐"],
    "불안정한 작업자세": ["차량 하부·측면에 맞춰 쪼그리거나 허리 굽힌 자세로 장시간 작업"],
    "반복작업": ["거품칠·닦기 반복 동작에 따른 어깨·팔목 부담"],
  },
  "화학물질(카샴푸, 휠 클리너, 코팅제 등) 취급": {
    "액체·미스트": ["카샴푸·휠클리너·코팅제 원액 취급·희석 중 튐 및 접촉","분무 도포 시 미스트 흡입"],
    "증기": ["카샴푸·휠클리너·코팅제 등 화학물질 증기 흡입","환기 부족한 세차공간에서 증기 노출"],
  },
  "차량 내부 진공 청소 및 매트 세척": {
    "고체(분진)": ["연삭·연마 작업 시 분진 흡입","건설현장·청소 작업 시 분진 노출","환기 시설 미작동으로 인한 분진 축적"],
    "불안정한 작업자세": ["차량 내부 청소 시 좁은 공간에서 비틀거나 숙인 자세 지속"],
  },
  "세차 전후 차량 이동 및 주차": {
    "충돌위험 부분": ["세차장 이동 중 차량과 부딪힘","협소 주차공간에서 구조물·차량에 접촉"],
  },
  "도보 이동": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["겨울철 결빙 구간(빙판길) 또는 우천 시 대리석 바닥에서 미끄러짐"],
    "추락위험 부분(개구부 등)": ["겨울철 결빙 구간(빙판길) 또는 우천 시 대리석 바닥에서 헛디뎌 떨어짐"],
    "충돌위험 부분": ["스마트폰을 보며 보행하다가 구조물이나 타인과 부딪힘"],
    "기후/고온/한랭": ["폭염·한파·우천 등 악천후 노출"],
  },
  "대중교통 이용": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["출퇴근 혼잡 시간대 버스 급정거 및 급출발 시 손잡이를 놓쳐 넘어짐"],
    "추락위험 부분(개구부 등)": ["지하철 승하차 시 발판 헛디뎌 떨어짐"],
    "충돌위험 부분": ["출퇴근 혼잡 시간대 버스 급정거 및 급출발 시 손잡이를 놓쳐 넘어짐"],
    "병원성 미생물·바이러스에 의한 감염": ["밀집된 대중교통에서 바이러스·세균 감염"],
  },
  "자가용/오토바이 운전": {
    "충돌위험 부분": ["출근 시간 압박으로 인한 과속, 신호 위반 및 교차로 꼬리물기로 인한 사고"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["오토바이 주행 중 미끄러져 넘어짐"],
    "추락위험 부분(개구부 등)": ["오토바이 주행 중 노면 결함으로 떨어짐"],
    "근로자 실수(휴먼에러)": ["수면 부족·과로 상태에서 졸음운전"],
  },
  "자전거/전동킥보드 등 개인형 이동장치 이용": {
    "충돌위험 부분": ["안전모 미착용 상태로 교차로 사각지대에서 차량과 충돌"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["안전모 미착용 상태로 주행 중 요철에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["주행 중 요철에 걸려 떨어짐"],
    "근로자 실수(휴먼에러)": ["주의 분산·신호 위반으로 인한 사고"],
  },
  "사내 주차장 이동": {
    "충돌위험 부분": ["사내 주차장 내 차량과 부딪힘"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["주차장 바닥 장애물에 걸려 넘어짐"],
    "추락위험 부분(개구부 등)": ["주차장 경사로에서 헛디뎌 떨어짐"],
    "조명": ["주차장 조도 부족으로 시야 미확보"],
  },
  "노후 멀티탭·콘센트 교체": {
    "감전(안전전압초과)": ["차단기를 내리지 않은 활선 상태에서 노후 멀티탭·플러그를 분리·교체하다 충전부 접촉으로 감전","먼지·물기 있는 손·바닥에서 콘센트 조작 중 감전","미사용 콘센트에 안전보호캡이 없어 손가락·이물질(핀·클립 등) 삽입으로 감전","노출된 콘센트 구멍에 먼지·물기가 쌓여 트래킹·감전 위험"],
    "화재/폭발 위험": ["콘센트에 먼지·이물질 축적 및 물기 유입으로 트래킹 현상·발화","문어발식 과부하·피복 손상으로 과열 발화","침수·부식된 멀티탭을 계속 사용"],
  },
};

// ── 세부작업 + 원인 → 예상재해 자동 매핑 ──
//    원인 선택 시 예상재해(ACCIDENT_TYPES)가 자동으로 채워짐 ──
const TASK_CAUSE_ACCIDENT = {
  "A형 사다리 조명·센서 교체": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "떨어짐",
    "감전(안전전압초과)": "감전",
    "조명": "기타",
  },
  "수배전반 점검 및 차단기 조작": {
    "감전(안전전압초과)": "감전",
    "아크": "감전",
    "근로자 실수(휴먼에러)": "감전",
  },
  "공조설비 필터 교체 및 내부 청소": {
    "끼임(감김)": "끼임",
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "고체(분진)": "화학물질 누출·접촉",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "보일러·냉동기 운전 및 상태 점검": {
    "감전(안전전압초과)": "감전",
    "화재/폭발 위험": "화재",
    "화상": "이상온도 접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
  },
  "펌프·모터류 벨트 교체 및 윤활유 주유": {
    "끼임(감김)": "끼임",
    "액체·미스트": "화학물질 누출·접촉",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "소방설비 작동 점검": {
    "충돌위험 부분": "부딪힘·접촉",
    "감전(안전전압초과)": "감전",
    "근로자 실수(휴먼에러)": "기타",
  },
  "배관 누수 수리 및 고압 밸브 조작": {
    "저압 또는 고압상태": "맞음",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
    "근로자 실수(휴먼에러)": "기타",
    "화상": "이상온도 접촉",
  },
  "물탱크·정화조·집수정 등 밀폐공간 점검": {
    "가스": "화학물질 누출·접촉",
    "병원성 미생물·바이러스에 의한 감염": "화학물질 누출·접촉",
    "질식위험·산소결핍": "산소결핍",
    "조명": "기타",
  },
  "건물 외벽 및 지붕 누수 점검": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "떨어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "천장 텍스 보수 및 상부 배선 작업": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "떨어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "감전(안전전압초과)": "감전",
    "고체(분진)": "화학물질 누출·접촉",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "예초기 제초 및 조경수 전지작업": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "충돌위험 부분": "맞음",
    "동물": "기타",
    "식물": "기타",
    "소음": "기타",
    "진동": "기타",
    "작업(조작)도구": "부딪힘·접촉",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "동절기 제설 및 염화칼슘 살포": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "고체(분진)": "화학물질 누출·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "폐기물 집하장 관리 및 중량물 운반": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "병원성 미생물·바이러스에 의한 감염": "화학물질 누출·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "바닥 및 계단 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "화장실 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "액체·미스트": "화학물질 누출·접촉",
    "병원성 미생물·바이러스에 의한 감염": "화학물질 누출·접촉",
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "사무실 청소": {
    "충돌위험 부분": "부딪힘·접촉",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "반복작업": "불균형 및 무리한 동작",
  },
  "바닥광택기": {
    "끼임(감김)": "끼임",
    "감전(안전전압초과)": "감전",
    "소음": "기타",
    "진동": "기타",
    "반복작업": "불균형 및 무리한 동작",
  },
  "바닥광택기 조작": {
    "끼임(감김)": "끼임",
    "감전(안전전압초과)": "감전",
    "소음": "기타",
    "진동": "기타",
    "반복작업": "불균형 및 무리한 동작",
  },
  "화학물질(세제) 취급": {
    "액체·미스트": "화학물질 누출·접촉",
    "증기": "화학물질 누출·접촉",
  },
  "왁스 박리 및 도포": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "액체·미스트": "화학물질 누출·접촉",
    "증기": "화학물질 누출·접촉",
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "종량제 봉투 운반(중량물)": {
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "폐기물 수거 및 분리": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "병원성 미생물·바이러스에 의한 감염": "화학물질 누출·접촉",
    "반복작업": "불균형 및 무리한 동작",
  },
  "유리·외벽 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "건물 외곽 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "주·야간 순찰": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "조명": "기타",
    "작업시간": "기타",
  },
  "CCTV 모니터링": {
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "장시간 감정 억제": "기타",
  },
  "출입통제(인원 및 차량)": {
    "충돌위험 부분": "부딪힘·접촉",
    "악성 민원·블랙컨슈머 응대": "폭력행위",
    "고객 폭언·폭력": "폭력행위",
  },
  "비상상황(화재/침입 등) 대응": {
    "충돌위험 부분": "부딪힘·접촉",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "화재/폭발 위험": "화재",
    "장시간 감정 억제": "기타",
  },
  "출입구 초소 대기 및 입초": {
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "차량 유도 및 수신호": {
    "충돌위험 부분": "사업장내 교통사고",
    "반복작업": "불균형 및 무리한 동작",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "주차장 도보 순찰": {
    "충돌위험 부분": "사업장내 교통사고",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "조명": "기타",
    "주변 근로자": "부딪힘·접촉",
  },
  "주차요금 정산": {
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "악성 민원·블랙컨슈머 응대": "폭력행위",
    "고객 폭언·폭력": "폭력행위",
  },
  "기계식 주차설비 조작": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "감전(안전전압초과)": "감전",
    "근로자 실수(휴먼에러)": "기타",
  },
  "차단기/무인정산기 장애 조치": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "감전(안전전압초과)": "감전",
    "악성 민원·블랙컨슈머 응대": "폭력행위",
  },
  "방문객 대면 응대": {
    "악성 민원·블랙컨슈머 응대": "폭력행위",
    "고객 폭언·폭력": "폭력행위",
    "장시간 감정 억제": "기타",
  },
  "출입증 발급 및 회수": {
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "전화 응대": {
    "악성 민원·블랙컨슈머 응대": "폭력행위",
    "고객 폭언·폭력": "폭력행위",
    "장시간 감정 억제": "기타",
  },
  "우편물 및 택배 수발신": {
    "중량물 취급작업": "불균형 및 무리한 동작",
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "인포데스크 장시간 착석": {
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "대형 식기세척기 조작": {
    "끼임(감김)": "끼임",
    "감전(안전전압초과)": "감전",
    "근로자 실수(휴먼에러)": "기타",
    "기후/고온/한랭": "이상온도 접촉",
    "화상": "이상온도 접촉",
  },
  "식기 건조 및 적재": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "반복작업": "불균형 및 무리한 동작",
  },
  "세척실 바닥 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
  },
  "화학물질(세척제/소독제) 취급": {
    "액체·미스트": "화학물질 누출·접촉",
    "화상": "이상온도 접촉",
  },
  "고객 대면 응대": {
    "악성 민원·블랙컨슈머 응대": "폭력행위",
    "고객 폭언·폭력": "폭력행위",
    "장시간 감정 억제": "기타",
  },
  "상품 진열 및 보충": {
    "중량물 취급작업": "불균형 및 무리한 동작",
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "재고 조사": {
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "포스기 조작": {
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "상품 운반(경량 중량물)": {
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "매장 내 정리정돈 및 청소": {
    "충돌위험 부분": "부딪힘·접촉",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "반복작업": "불균형 및 무리한 동작",
  },
  "화물 상하차": {
    "충돌위험 부분": "부딪힘·접촉",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": "맞음",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "검수 및 라벨링": {
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "중량물 취급작업": "불균형 및 무리한 동작",
  },
  "재고 실사": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": "맞음",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "팔레트 적재 및 이동": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "수동/전동 자재운반구(핸드파레트 등) 사용": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "창고 내 선반 정리": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": "맞음",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "지게차 주행": {
    "충돌위험 부분": "사업장내 교통사고",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "깔림·뒤집힘",
    "추락위험 부분(개구부 등)": "떨어짐",
    "근로자 실수(휴먼에러)": "기타",
  },
  "중량물 적재 및 하역": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
  },
  "배터리 충전 또는 연료 주입": {
    "감전(안전전압초과)": "감전",
    "화재/폭발 위험": "폭발·파열",
    "가스": "화학물질 누출·접촉",
    "액체·미스트": "화학물질 누출·접촉",
  },
  "작업 전후 장비 점검": {
    "끼임(감김)": "끼임",
    "근로자 실수(휴먼에러)": "기타",
  },
  "하역장 주변 시야 확보 및 통제": {
    "충돌위험 부분": "사업장내 교통사고",
    "조명": "기타",
    "주변 근로자": "부딪힘·접촉",
  },
  "주문서 확인 및 피킹(도보 이동)": {
    "충돌위험 부분": "부딪힘·접촉",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "반복작업": "기타",
  },
  "박스 조립": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "반복작업": "불균형 및 무리한 동작",
  },
  "테이핑 및 밴딩기 사용": {
    "끼임(감김)": "끼임",
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "반복작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "완충재 포장": {
    "반복작업": "불균형 및 무리한 동작",
  },
  "송장 부착": {
    "반복작업": "기타",
  },
  "컨베이어 벨트 작업": {
    "끼임(감김)": "끼임",
    "소음": "기타",
    "반복작업": "불균형 및 무리한 동작",
  },
  "출고 차량 상태 검수": {
    "충돌위험 부분": "사업장내 교통사고",
    "주변 근로자": "부딪힘·접촉",
  },
  "차량 탁송 및 운전": {
    "충돌위험 부분": "사업장외 교통사고",
    "근로자 실수(휴먼에러)": "사업장외 교통사고",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "장시간 연속 운전 (피로·졸음)": {
    "충돌위험 부분": "사업장외 교통사고",
    "근로자 실수(휴먼에러)": "사업장외 교통사고",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "반복작업": "불균형 및 무리한 동작",
    "작업시간": "기타",
  },
  "야간·새벽 운행": {
    "충돌위험 부분": "사업장외 교통사고",
    "근로자 실수(휴먼에러)": "사업장외 교통사고",
    "조명": "기타",
    "작업시간": "기타",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "차량 캐리어 상하차 작업": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": "맞음",
    "추락위험 부분(개구부 등)": "떨어짐",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
    "공간 및 이동통로": "기타",
  },
  "차량 결속·해제 작업 (스트랩·체인)": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "충돌위험 부분": "부딪힘·접촉",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "상하차 차량 유도": {
    "충돌위험 부분": "사업장내 교통사고",
    "소음": "기타",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "탁송 관련 서류 확인 및 인수인계": {
    "반복작업": "기타",
    "악성 민원·블랙컨슈머 응대": "폭력행위",
  },
  "차량 리프트 상하강": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "근로자 실수(휴먼에러)": "기타",
  },
  "엔진룸 점검": {
    "끼임(감김)": "끼임",
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "감전(안전전압초과)": "감전",
    "화상": "이상온도 접촉",
  },
  "오일류 및 필터 교체": {
    "액체·미스트": "화학물질 누출·접촉",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "화상": "이상온도 접촉",
  },
  "타이어 교체 및 공기압 점검": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "소음": "기타",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "하체 점검": {
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "조명": "기타",
  },
  "부품 탈부착(수공구/전동공구 사용)": {
    "끼임(감김)": "끼임",
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "진동": "기타",
    "반복작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "맞음",
  },
  "진단기 연결 및 확인": {
    "감전(안전전압초과)": "감전",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "휠 탈착 및 세척": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "액체·미스트": "화학물질 누출·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "연마 및 샌딩 작업(분진 발생)": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "고체(분진)": "화학물질 누출·접촉",
    "소음": "기타",
    "진동": "기타",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "용접": {
    "감전(안전전압초과)": "감전",
    "아크": "감전",
    "화재/폭발 위험": "화재",
    "가스": "화학물질 누출·접촉",
    "증기": "화학물질 누출·접촉",
    "조명": "기타",
    "화상": "이상온도 접촉",
  },
  "도장 및 열처리": {
    "액체·미스트": "화학물질 누출·접촉",
    "증기": "화학물질 누출·접촉",
    "화재/폭발 위험": "화재",
    "기후/고온/한랭": "이상온도 접촉",
    "화상": "이상온도 접촉",
  },
  "차체 절단 및 용접": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "아크": "감전",
    "화재/폭발 위험": "화재",
    "가스": "화학물질 누출·접촉",
    "증기": "화학물질 누출·접촉",
    "화상": "이상온도 접촉",
  },
  "망치질 및 덴트 복원(타격 작업)": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "충돌위험 부분": "부딪힘·접촉",
    "소음": "기타",
    "진동": "기타",
    "반복작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "퍼티 작업 및 샌딩": {
    "고체(분진)": "화학물질 누출·접촉",
    "액체·미스트": "화학물질 누출·접촉",
    "반복작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "마스킹(테이핑)": {
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "스프레이 도장(유해화학물질 취급)": {
    "액체·미스트": "화학물질 누출·접촉",
    "증기": "화학물질 누출·접촉",
    "화재/폭발 위험": "화재",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "열처리실 건조": {
    "화재/폭발 위험": "화재",
    "기후/고온/한랭": "이상온도 접촉",
    "화상": "이상온도 접촉",
  },
  "공간·통로 이동": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "충돌위험 부분": "부딪힘·접촉",
  },
  "회의실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "충돌위험 부분": "부딪힘·접촉",
  },
  "출입문·계단·복도": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "충돌위험 부분": "부딪힘·접촉",
  },
  "휴게실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "충돌위험 부분": "부딪힘·접촉",
  },
  "탕비실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "감전(안전전압초과)": "감전",
    "화상": "이상온도 접촉",
  },
  "무거운 집기류·비품 운반": {
    "충돌위험 부분": "부딪힘·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "전열기구 및 콘센트 취급": {
    "감전(안전전압초과)": "감전",
    "화재/폭발 위험": "화재",
    "화상": "이상온도 접촉",
  },
  "창고·문서고": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": "맞음",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "조명": "기타",
  },
  "VDT 화면작업(데이터입력, 문서편집)": {
    "반복작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "조명": "기타",
  },
  "반복적인 타이핑·마우스 조작": {
    "반복작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "불균형 및 무리한 동작",
  },
  "사무기기(복합기/세단기) 취급": {
    "끼임(감김)": "끼임",
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "감전(안전전압초과)": "감전",
    "작업(조작)도구": "끼임",
  },
  "서류 및 비품 정리": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "반복작업": "불균형 및 무리한 동작",
  },
  "장시간 전화상담": {
    "소음": "기타",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "작업시간": "기타",
    "장시간 감정 억제": "기타",
    "기후/고온/한랭": "기타",
    "과도한 업무량·실적압박": "기타",
    "엄격한 모니터링 및 품질(QA) 평가": "기타",
    "반복적 감정 소진": "기타",
    "장시간 발성·건조한 공기": "기타",
  },
  "악성 민원(블랙컨슈머) 응대": {
    "악성 민원·블랙컨슈머 응대": "폭력행위",
    "고객 폭언·폭력": "폭력행위",
    "장시간 감정 억제": "기타",
  },
  "장시간 착석": {
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "휠 탈착·장착 작업": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "타이어 교체·탈착": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "가스": "폭발·파열",
    "소음": "기타",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "휠 연마(그라인더) 작업": {
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "충돌위험 부분": "맞음",
    "감전(안전전압초과)": "감전",
    "고체(분진)": "화학물질 누출·접촉",
    "소음": "기타",
    "진동": "기타",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "용접·열처리 작업": {
    "감전(안전전압초과)": "감전",
    "아크": "감전",
    "화재/폭발 위험": "화재",
    "가스": "화학물질 누출·접촉",
    "증기": "화학물질 누출·접촉",
    "조명": "기타",
    "화상": "이상온도 접촉",
  },
  "에어 공구 사용": {
    "끼임(감김)": "끼임",
    "위험한 표면(절단, 베임, 긁힘)": "절단·베임·찔림",
    "소음": "기타",
    "진동": "기타",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "휠 밸런스·얼라인먼트": {
    "끼임(감김)": "끼임",
    "충돌위험 부분": "부딪힘·접촉",
    "감전(안전전압초과)": "감전",
    "중량물 취급작업": "불균형 및 무리한 동작",
    "작업(조작)도구": "부딪힘·접촉",
  },
  "고압 세척기 사용 (물 세차)": {
    "저압 또는 고압상태": "맞음",
    "감전(안전전압초과)": "감전",
  },
  "외부 거품 세차 및 스펀지·수건 작업 (물기 제거)": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "불안정한 작업자세": "불균형 및 무리한 동작",
    "반복작업": "불균형 및 무리한 동작",
  },
  "화학물질(카샴푸, 휠 클리너, 코팅제 등) 취급": {
    "액체·미스트": "화학물질 누출·접촉",
    "증기": "화학물질 누출·접촉",
  },
  "차량 내부 진공 청소 및 매트 세척": {
    "고체(분진)": "화학물질 누출·접촉",
    "불안정한 작업자세": "불균형 및 무리한 동작",
  },
  "세차 전후 차량 이동 및 주차": {
    "충돌위험 부분": "사업장내 교통사고",
  },
  "도보 이동": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "충돌위험 부분": "사업장외 교통사고",
    "기후/고온/한랭": "이상온도 접촉",
  },
  "대중교통 이용": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "충돌위험 부분": "사업장외 교통사고",
    "병원성 미생물·바이러스에 의한 감염": "화학물질 누출·접촉",
  },
  "자가용/오토바이 운전": {
    "충돌위험 부분": "사업장외 교통사고",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "사업장외 교통사고",
    "추락위험 부분(개구부 등)": "사업장외 교통사고",
    "근로자 실수(휴먼에러)": "사업장외 교통사고",
  },
  "자전거/전동킥보드 등 개인형 이동장치 이용": {
    "충돌위험 부분": "사업장외 교통사고",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "사업장외 교통사고",
    "추락위험 부분(개구부 등)": "사업장외 교통사고",
    "근로자 실수(휴먼에러)": "사업장외 교통사고",
  },
  "사내 주차장 이동": {
    "충돌위험 부분": "사업장내 교통사고",
    "넘어짐(미끄러짐, 걸림, 헛디딤)": "넘어짐",
    "추락위험 부분(개구부 등)": "떨어짐",
    "조명": "기타",
  },
  "노후 멀티탭·콘센트 교체": {
    "감전(안전전압초과)": "감전",
    "화재/폭발 위험": "화재",
  },
};
// 헬퍼: 세부작업 + 원인 → 예상재해 (없으면 빈 문자열)
const getAutoAccident = (task, cause) => {
  if (!task || !cause) return "";
  return TASK_CAUSE_ACCIDENT[task]?.[cause] || "";
};

// ── 매핑 자동 검증 (개발용) ──
// 콘솔에서 validateRiskMappings() 호출하면 누락/불일치 케이스 출력
window.validateRiskMappings = () => {
  const issues = { missingAccident: [], deadAccident: [], missingDetail: [], summary: {} };
  // 1) DETAIL에는 있는데 ACCIDENT에는 없는 원인 (예상재해 자동 채움 안됨)
  Object.entries(TASK_HAZARD_DETAIL).forEach(([task, cats]) => {
    const allCauses = new Set();
    Object.values(cats).forEach(causes => causes.forEach(c => allCauses.add(c)));
    allCauses.forEach(cause => {
      if (!TASK_CAUSE_ACCIDENT[task]?.[cause]) {
        issues.missingAccident.push({ task, cause });
      }
    });
  });
  // 2) ACCIDENT에는 있는데 DETAIL에는 없는 원인 (선택 불가능한 매핑 = 죽은 데이터)
  Object.entries(TASK_CAUSE_ACCIDENT).forEach(([task, causeMap]) => {
    const detailCauses = new Set();
    if (TASK_HAZARD_DETAIL[task]) {
      Object.values(TASK_HAZARD_DETAIL[task]).forEach(causes => causes.forEach(c => detailCauses.add(c)));
    }
    Object.keys(causeMap).forEach(cause => {
      if (!detailCauses.has(cause)) {
        issues.deadAccident.push({ task, cause });
      }
    });
  });
  // 3) WORK_TASKS에는 있는데 TASK_HAZARD_DETAIL에는 매핑 없는 세부작업
  Object.entries(WORK_TASKS).forEach(([proc, tasks]) => {
    tasks.forEach(task => {
      if (task === "기타" || task === "기타 보수 작업") return; // 의도된 미정의
      if (!TASK_HAZARD_DETAIL[task]) {
        issues.missingDetail.push({ process: proc, task });
      }
    });
  });
  // 요약
  issues.summary = {
    "예상재해 매핑 누락 (DETAIL → ACCIDENT 없음)": issues.missingAccident.length,
    "죽은 매핑 (ACCIDENT만 있고 DETAIL 없음)": issues.deadAccident.length,
    "필터 매핑 누락 (WORK_TASKS → DETAIL 없음)": issues.missingDetail.length,
  };
  console.group("🔍 위험성평가 매핑 검증 결과");
  console.table(issues.summary);
  if (issues.missingAccident.length) {
    console.warn("[1] 예상재해 자동 채움 안됨:");
    console.table(issues.missingAccident);
  }
  if (issues.deadAccident.length) {
    console.warn("[2] 사용 안되는 죽은 매핑:");
    console.table(issues.deadAccident);
  }
  if (issues.missingDetail.length) {
    console.warn("[3] 위험분류 필터 안되는 세부작업:");
    console.table(issues.missingDetail);
  }
  if (!issues.missingAccident.length && !issues.deadAccident.length && !issues.missingDetail.length) {
    console.log("✅ 모든 매핑이 정상입니다!");
  }
  console.groupEnd();
  return issues;
};

// ── 위험성 감소대책 추천 (원인별 자동 추천 문구) ──
const HAZARD_MEASURE_SUGGESTIONS = {}; // (구) 원인-only 추천 — 태그 제거로 사용 중단, 매핑은 TASK_CAUSE_* 사용

// ── 현재 안전보건조치 추천 (원인별 — 현재 시행 중인 조치 표현) ──
//    감소대책(개선 예정)과 달리, 이미 시행 중인 조치를 기재하는 표현으로 작성
const HAZARD_SAFETY_SUGGESTIONS = {}; // (구) 원인-only 추천 — 태그 제거로 사용 중단, 매핑은 TASK_CAUSE_* 사용

// ── 세부작업+원인 → 현재 안전보건조치 특화 추천 ──
//    1순위: 여기 매핑 사용. 없으면 HAZARD_SAFETY_SUGGESTIONS 폴백.
const TASK_CAUSE_SAFETY_SUGGESTIONS = {
  "A형 사다리 조명·센서 교체": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["사다리 사용 전 외관 및 미끄럼방지 고무발 점검","작업자 안전화 착용","사다리 펼침각도 준수(75° 유지) 및 펼침 방지 체인 고정"],
    "감전(안전전압초과)": ["조명·센서 교체 전 차단기 OFF 확인","절연장갑·절연화 착용","검전기로 무전압 확인 후 작업"],
    "조명": ["작업 구역 임시 조명 설치","작업 시야 확보"],
  },
  "수배전반 점검 및 차단기 조작": {
    "감전(안전전압초과)": ["고압 절연장갑·절연화 착용","검전기로 무전압 확인 후 작업","전원 차단 후 작업 (LOTO 절차)","2인 1조 작업"],
    "아크": ["방염복·아크 보호 안면보호구 착용","차단기 조작 시 측면 대기 (정면 회피)","활선 작업 금지"],
    "근로자 실수(휴먼에러)": ["작업표준서 비치 및 교육","관리감독자 사전 승인","체크리스트 시행"],
  },
  "공조설비 필터 교체 및 내부 청소": {
    "끼임(감김)": ["전원 차단 후 작업 (LOTO 절차)","회전부 정지 확인 후 작업"],
    "위험한 표면(절단, 베임, 긁힘)": ["베임 방지 장갑 착용","필터 모서리 보호캡 부착"],
    "고체(분진)": ["방진 마스크 착용","보안경 착용","작업 후 진공청소기로 청소"],
    "작업(조작)도구": ["공구 사용 전 점검","공구함 정리정돈"],
  },
  "보일러·냉동기 운전 및 상태 점검": {
    "감전(안전전압초과)": ["절연장갑 및 안전화 착용","누전차단기 설치 및 주기적 동작 시험","제어반(제어판넬) 문 닫힘 상태 유지"],
    "화재/폭발 위험": ["소화기 비치 및 점검","보일러실 방화 구획 확인","정기 자체점검 시행"],
    "화상": ["방열장갑 착용","고온 배관 보온재·표지 부착"],
    "중량물 취급작업": ["2인 1조 운반","허리 보호대 비치"],
  },
  "펌프·모터류 벨트 교체 및 윤활유 주유": {
    "끼임(감김)": ["전원 차단 및 LOTO 절차 시행","회전체 방호울(가드) 설치"],
    "액체·미스트": ["내화학 장갑 착용","MSDS 비치","오일 흡착재 비치"],
    "작업(조작)도구": ["공구 사용 전 점검","안전화 착용"],
  },
  "소방설비 작동 점검": {
    "충돌위험 부분": ["안전모 착용","사각지대 표지 설치"],
    "감전(안전전압초과)": ["전기설비 점검 시 절연 보호구 착용"],
    "근로자 실수(휴먼에러)": ["점검 체크리스트 시행","관리감독자 입회"],
  },
  "배관 누수 수리 및 고압 밸브 조작": {
    "저압 또는 고압상태": ["작업 전 잔압 제거","압력계 확인 후 작업","보호구 (안전모·보안경) 착용"],
    "불안정한 작업자세": ["좁은 공간 작업 시 스트레칭","작업대·받침대 사용"],
    "작업(조작)도구": ["공구 점검 후 사용","안전화 착용"],
    "근로자 실수(휴먼에러)": ["작업 절차서 비치","관리감독자 사전 점검"],
    "화상": ["고온 배관 작업 시 방열장갑 착용","잔열 확인 후 작업"],
  },
  "물탱크·정화조·집수정 등 밀폐공간 점검": {
    "가스": ["밀폐공간 작업허가서 작성","유해가스 농도 측정","환기 후 작업"],
    "병원성 미생물·바이러스에 의한 감염": ["방수복·장갑·마스크 착용","작업 후 세척 및 소독"],
    "질식위험·산소결핍": ["산소 농도 측정 (18% 이상 확인)","송기 마스크 비치 및 착용","감시자 배치 (2인 1조)","구명줄·구조 장비 비치"],
    "조명": ["작업 구역 조도 확보","방폭 조명 사용"],
  },
  "건물 외벽 및 지붕 누수 점검": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 안전화 착용","우천 시 작업 금지"],
    "추락위험 부분(개구부 등)": ["안전대 부착설비 사용 및 안전대 착용","안전모 착용","2인 1조 작업"],
    "기후/고온/한랭": ["혹서기·혹한기 작업 시간 조정","음용수 비치"],
  },
  "천장 텍스 보수 및 상부 배선 작업": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["A형 사다리 점검 후 사용","안전화 착용"],
    "추락위험 부분(개구부 등)": ["안전대 착용","2인 1조 작업"],
    "감전(안전전압초과)": ["차단기 OFF 후 작업","검전기 무전압 확인","절연장갑 착용"],
    "고체(분진)": ["방진 마스크·보안경 착용"],
    "불안정한 작업자세": ["스트레칭 후 작업","작업 중 휴식 부여"],
  },
  "예초기 제초 및 조경수 전지작업": {
    "위험한 표면(절단, 베임, 긁힘)": ["절단 방지 장갑·안전화·보안경 착용","예초기 보호 덮개 설치 확인"],
    "충돌위험 부분": ["작업 반경 5m 이내 출입 통제 표지","안전모 착용"],
    "동물": ["벌·뱀 대응 교육","비상 응급키트 비치"],
    "식물": ["옻나무·독초 식별 교육","긴 소매 작업복 착용"],
    "소음": ["귀마개 착용"],
    "진동": ["방진 장갑 착용","연속 사용 시간 제한"],
    "작업(조작)도구": ["예초기 사용 전 점검","비산 방지 덮개 부착"],
    "기후/고온/한랭": ["혹서기 작업 시간 조정","이온음료 비치"],
  },
  "동절기 제설 및 염화칼슘 살포": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 안전화·아이젠 착용","2인 1조 작업"],
    "추락위험 부분(개구부 등)": ["계단·경사로 우선 제설","안전모 착용"],
    "고체(분진)": ["방진 마스크 착용","보안경 착용"],
    "중량물 취급작업": ["삽·제설 도구 적정 무게 유지","2인 1조 운반"],
    "불안정한 작업자세": ["스트레칭 후 작업","올바른 들기 자세 교육"],
    "기후/고온/한랭": ["방한복·방한장갑 착용","휴게실(난방) 운영","충분한 휴식 부여"],
  },
  "폐기물 집하장 관리 및 중량물 운반": {
    "위험한 표면(절단, 베임, 긁힘)": ["절단 방지 장갑·안전화 착용"],
    "병원성 미생물·바이러스에 의한 감염": ["일회용 마스크·장갑 착용","작업 후 손씻기·소독"],
    "중량물 취급작업": ["2인 1조 운반 (15kg 이상)","운반 보조기구(카트) 사용","허리 보호대 비치"],
    "불안정한 작업자세": ["올바른 들기 자세 교육","스트레칭 시행"],
  },
  "바닥 및 계단 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","'미끄럼주의' 안내판 설치","바닥 즉시 건조"],
    "추락위험 부분(개구부 등)": ["계단 청소 시 안전대 활용 (해당 시)","양손 비우기"],
    "반복작업": ["스트레칭 시행","허리 보호대 비치"],
    "불안정한 작업자세": ["인체공학적 도구(긴 손잡이 자루걸레) 사용"],
  },
  "화장실 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","'청소중' 안내판 설치"],
    "추락위험 부분(개구부 등)": ["좌변기·세면대 위 작업 금지"],
    "액체·미스트": ["내화학 장갑·앞치마 착용","환기 실시"],
    "병원성 미생물·바이러스에 의한 감염": ["방수 장갑·마스크 착용","작업 후 손씻기·소독"],
    "반복작업": ["스트레칭 실시","교대 작업"],
    "불안정한 작업자세": ["올바른 작업 자세 교육"],
  },
  "사무실 청소": {
    "충돌위험 부분": ["청소 도구 정리정돈"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","전선·물기 정리"],
    "추락위험 부분(개구부 등)": ["고소 청소 시 안전한 사다리 사용"],
    "반복작업": ["스트레칭 실시"],
  },
  "바닥광택기": {
    "끼임(감김)": ["사용 전 점검","전원 차단 후 정비"],
    "감전(안전전압초과)": ["접지형 콘센트 사용","젖은 손 조작 금지"],
    "소음": ["귀마개 착용"],
    "진동": ["방진 장갑 착용","연속 사용 시간 제한"],
    "반복작업": ["스트레칭 실시"],
  },
  "바닥광택기 조작": {
    "끼임(감김)": ["사용 전 점검","전원 차단 후 정비"],
    "감전(안전전압초과)": ["접지형 콘센트 사용","젖은 손 조작 금지"],
    "소음": ["귀마개 착용"],
    "진동": ["방진 장갑 착용"],
    "반복작업": ["스트레칭 실시"],
  },
  "화학물질(세제) 취급": {
    "액체·미스트": ["내화학 장갑·앞치마·보안경 착용","MSDS 비치","환기 시행","비상 세안기 비치 (필요 시)"],
    "증기": ["환기 실시","방독 마스크 착용 (강한 약품 사용 시)"],
  },
  "왁스 박리 및 도포": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["'왁싱중' 안내판 설치","미끄럼방지 신발 착용"],
    "추락위험 부분(개구부 등)": ["고소 왁싱 금지"],
    "액체·미스트": ["내화학 장갑·앞치마 착용"],
    "증기": ["환기 실시","방독 마스크 착용 (강한 약품 시)"],
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["인체공학적 도구 사용"],
  },
  "종량제 봉투 운반(중량물)": {
    "중량물 취급작업": ["20kg 이하로 분할","2인 1조 운반","운반 카트 사용"],
    "불안정한 작업자세": ["올바른 들기 자세 교육"],
  },
  "폐기물 수거 및 분리": {
    "위험한 표면(절단, 베임, 긁힘)": ["절단 방지 장갑·안전화 착용"],
    "병원성 미생물·바이러스에 의한 감염": ["일회용 마스크·장갑 착용","작업 후 손씻기·소독"],
    "반복작업": ["스트레칭 실시","교대 작업"],
  },
  "유리·외벽 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용"],
    "추락위험 부분(개구부 등)": ["안전대 부착설비 사용 및 안전대 착용","2인 1조 작업","안전모 착용"],
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["인체공학적 도구 사용"],
  },
  "건물 외곽 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용"],
    "추락위험 부분(개구부 등)": ["고소 작업 금지 (해당 시 사다리·안전대 사용)"],
    "기후/고온/한랭": ["혹서기·혹한기 작업 시간 조정","음용수 비치"],
  },
  "주·야간 순찰": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","순찰 경로 조도 확인"],
    "추락위험 부분(개구부 등)": ["계단·옥상 순찰 시 주의"],
    "조명": ["야간 조명 설치 및 점검","휴대 손전등 비치"],
    "작업시간": ["야간 근무 시 충분한 휴식 부여","교대 근무 운영"],
  },
  "CCTV 모니터링": {
    "불안정한 작업자세": ["인체공학적 의자 비치","모니터 높이 조정"],
    "장시간 감정 억제": ["정기 휴식 부여 (50분/10분)"],
  },
  "출입통제(인원 및 차량)": {
    "충돌위험 부분": ["반사조끼 착용","수신호 교육"],
    "악성 민원·블랙컨슈머 응대": ["응대 매뉴얼 비치","비상 호출 시스템 운영"],
    "고객 폭언·폭력": ["폭언·폭력 대응 매뉴얼 시행","CCTV 설치"],
  },
  "비상상황(화재/침입 등) 대응": {
    "충돌위험 부분": ["안전모·반사조끼 착용"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["대피로 정리정돈"],
    "추락위험 부분(개구부 등)": ["대피 시 안전 통로 확인"],
    "화재/폭발 위험": ["소화기·소화전 사용법 교육","비상대피 훈련 정기 실시"],
    "장시간 감정 억제": ["사후 심리지원 프로그램 운영"],
  },
  "출입구 초소 대기 및 입초": {
    "불안정한 작업자세": ["스트레칭 시행","교대 휴식"],
    "기후/고온/한랭": ["초소 냉난방 설비 가동","음용수 비치"],
  },
  "차량 유도 및 수신호": {
    "충돌위험 부분": ["반사조끼·안전모 착용","수신호 교육 정기 실시","야간 형광봉 사용"],
    "반복작업": ["교대 근무 운영"],
    "기후/고온/한랭": ["혹서기·혹한기 휴식 시간 확보"],
  },
  "주차장 도보 순찰": {
    "충돌위험 부분": ["반사조끼 착용","차량 진출입 경로 회피"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용"],
    "추락위험 부분(개구부 등)": ["주의 표지 부착된 구역 주의"],
    "조명": ["주차장 조도 확보 및 점검"],
    "주변 근로자": ["차량 운전자와 시야 확보"],
  },
  "주차요금 정산": {
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["인체공학적 의자·작업대 비치"],
    "악성 민원·블랙컨슈머 응대": ["응대 매뉴얼 비치","비상 호출 시스템 설치"],
    "고객 폭언·폭력": ["CCTV·녹화 시스템 운영","법적 대응 절차 안내"],
  },
  "기계식 주차설비 조작": {
    "끼임(감김)": ["방호울 점검","조작 전 사람 없음 확인"],
    "충돌위험 부분": ["안전모 착용","통제선 설치"],
    "감전(안전전압초과)": ["조작반 절연 점검","비상정지 버튼 위치 숙지"],
    "근로자 실수(휴먼에러)": ["조작 절차서 비치","교육 정기 실시"],
  },
  "차단기/무인정산기 장애 조치": {
    "끼임(감김)": ["전원 차단 후 정비"],
    "충돌위험 부분": ["반사조끼 착용","차량 통제"],
    "감전(안전전압초과)": ["절연 보호구 착용","차단기 OFF 확인"],
    "악성 민원·블랙컨슈머 응대": ["응대 매뉴얼 비치"],
  },
  "방문객 대면 응대": {
    "악성 민원·블랙컨슈머 응대": ["응대 매뉴얼 비치 및 교육","비상 호출 시스템 설치"],
    "고객 폭언·폭력": ["폭언·폭력 대응 매뉴얼","CCTV 설치"],
    "장시간 감정 억제": ["휴식 시간 확보","심리상담 지원"],
  },
  "출입증 발급 및 회수": {
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["인체공학적 의자 비치"],
  },
  "전화 응대": {
    "악성 민원·블랙컨슈머 응대": ["응대 매뉴얼·녹취 안내 시스템 운영"],
    "고객 폭언·폭력": ["폭언 시 상담 종료 매뉴얼 시행"],
    "장시간 감정 억제": ["휴식 시간 확보","스트레스 관리 교육"],
  },
  "우편물 및 택배 수발신": {
    "중량물 취급작업": ["운반 카트 비치","2인 1조 운반 (15kg 이상)"],
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["올바른 들기 자세 교육"],
  },
  "인포데스크 장시간 착석": {
    "불안정한 작업자세": ["인체공학적 의자 비치","정기 휴식 (50분/10분)"],
  },
  "대형 식기세척기 조작": {
    "끼임(감김)": ["기계 가동 중 손 투입 금지","안전장치 점검"],
    "감전(안전전압초과)": ["접지·누전차단기 점검","젖은 손 조작 금지"],
    "근로자 실수(휴먼에러)": ["조작 절차서 비치","교육 시행"],
    "기후/고온/한랭": ["환기 시설 가동","휴식 부여"],
    "화상": ["내열/방열장갑 및 방수앞치마 착용","식기세척기 도어 주변 화상 위험 경고표지 부착","화상 사고 발생 대비 응급처치 키트(화상 연고, 거즈 등) 비치"],
  },
  "식기 건조 및 적재": {
    "위험한 표면(절단, 베임, 긁힘)": ["깨진 식기 즉시 폐기","장갑 착용"],
    "중량물 취급작업": ["적정 무게로 분할","올바른 들기 자세"],
    "반복작업": ["스트레칭 실시","교대 작업"],
  },
  "세척실 바닥 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","물기 즉시 제거"],
    "추락위험 부분(개구부 등)": ["배수구 덮개 확인"],
  },
  "화학물질(세척제/소독제) 취급": {
    "액체·미스트": ["내화학 장갑·앞치마·보안경 착용","MSDS 비치","환기 실시"],
    "화상": ["뜨거운 물·증기 노출 시 방열장갑 착용"],
  },
  "고객 대면 응대": {
    "악성 민원·블랙컨슈머 응대": ["응대 매뉴얼 비치"],
    "고객 폭언·폭력": ["폭언·폭력 시 대응 매뉴얼 시행","CCTV 설치"],
    "장시간 감정 억제": ["휴식 시간 확보","심리상담 지원"],
  },
  "상품 진열 및 보충": {
    "중량물 취급작업": ["2인 1조 운반","운반 카트 비치"],
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["인체공학적 도구 사용","사다리 안전 사용"],
  },
  "재고 조사": {
    "반복작업": ["스트레칭 실시","휴식 부여"],
    "불안정한 작업자세": ["인체공학적 도구 사용"],
  },
  "포스기 조작": {
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["인체공학적 의자·작업대 비치"],
  },
  "상품 운반(경량 중량물)": {
    "중량물 취급작업": ["운반 카트 사용","2인 1조 운반"],
    "불안정한 작업자세": ["올바른 들기 자세 교육"],
  },
  "매장 내 정리정돈 및 청소": {
    "충돌위험 부분": ["통로 확보","안전화 착용"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","물기 즉시 제거"],
    "추락위험 부분(개구부 등)": ["사다리 안전 사용"],
    "반복작업": ["스트레칭 실시"],
  },
  "화물 상하차": {
    "충돌위험 부분": ["반사조끼·안전모 착용","통제선 설치"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 안전화 착용"],
    "추락위험 부분(개구부 등)": ["적재함 작업 시 안전대 사용"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["적재 결박 점검","낙하 방지 장치 설치"],
    "중량물 취급작업": ["2인 1조 운반","운반 기구 사용"],
    "불안정한 작업자세": ["올바른 들기 자세 교육"],
  },
  "검수 및 라벨링": {
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["인체공학적 작업대 비치"],
    "중량물 취급작업": ["운반 기구 사용"],
  },
  "재고 실사": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용"],
    "추락위험 부분(개구부 등)": ["사다리 안전 사용","안전대 착용"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["상단 적재물 안전 점검","안전모 착용"],
    "불안정한 작업자세": ["올바른 자세 교육"],
  },
  "팔레트 적재 및 이동": {
    "끼임(감김)": ["적재 시 신체 끼임 주의","운반 기구 점검"],
    "충돌위험 부분": ["안전화·안전모 착용","운반 경로 정리"],
    "중량물 취급작업": ["지게차 또는 핸드파레트 사용"],
    "불안정한 작업자세": ["올바른 들기 자세"],
  },
  "수동/전동 자재운반구(핸드파레트 등) 사용": {
    "끼임(감김)": ["운반구 점검","보호 장갑 착용"],
    "충돌위험 부분": ["안전화 착용","운반 경로 확보"],
    "중량물 취급작업": ["적정 적재량 준수"],
    "작업(조작)도구": ["사용 전 점검","교육 시행"],
  },
  "창고 내 선반 정리": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["통로 정리정돈"],
    "추락위험 부분(개구부 등)": ["사다리 안전 사용","2인 1조"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["선반 고정 점검","안전모 착용","상단 적재 무게 제한"],
    "중량물 취급작업": ["올바른 들기 자세"],
    "불안정한 작업자세": ["스트레칭 실시"],
  },
  "지게차 주행": {
    "충돌위험 부분": ["지게차 운전자격(자동차 운전면허+교육) 확인","안전벨트 착용","경광등·후진경보 작동 확인","주행 속도 제한"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["바닥 정리","지게차 적재물 안정 확인"],
    "추락위험 부분(개구부 등)": ["부두·경사로 주의 표지","방호 펜스 설치"],
    "근로자 실수(휴먼에러)": ["일일 점검 체크리스트 시행","정기 안전교육"],
  },
  "중량물 적재 및 하역": {
    "끼임(감김)": ["포크 작동 시 사람 접근 금지"],
    "충돌위험 부분": ["안전모·안전화 착용","통제선 설치"],
    "중량물 취급작업": ["적재 한도 준수","균형 적재"],
  },
  "배터리 충전 또는 연료 주입": {
    "감전(안전전압초과)": ["절연 보호구 착용","충전기 점검"],
    "화재/폭발 위험": ["흡연 금지","정전기 방지","소화기 비치"],
    "가스": ["환기 시설 가동","가스 누출 감지"],
    "액체·미스트": ["내화학 장갑·보안경 착용"],
  },
  "작업 전후 장비 점검": {
    "끼임(감김)": ["엔진 정지 후 점검"],
    "근로자 실수(휴먼에러)": ["점검 체크리스트 시행","정기 교육"],
  },
  "하역장 주변 시야 확보 및 통제": {
    "충돌위험 부분": ["반사조끼 착용","통제선·경광등 설치"],
    "조명": ["하역장 조도 확보 (300lux 이상)"],
    "주변 근로자": ["수신호 교육","통제 인력 배치"],
  },
  "주문서 확인 및 피킹(도보 이동)": {
    "충돌위험 부분": ["안전화 착용","통로 확보"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","장애물 제거"],
    "추락위험 부분(개구부 등)": ["사다리 안전 사용"],
    "반복작업": ["휴식 부여"],
  },
  "박스 조립": {
    "위험한 표면(절단, 베임, 긁힘)": ["절단 방지 장갑 착용"],
    "반복작업": ["스트레칭 실시","교대 작업"],
  },
  "테이핑 및 밴딩기 사용": {
    "끼임(감김)": ["밴딩기 점검","보호 가드 확인"],
    "위험한 표면(절단, 베임, 긁힘)": ["절단 방지 장갑 착용"],
    "반복작업": ["스트레칭 실시"],
    "작업(조작)도구": ["사용 전 점검"],
  },
  "완충재 포장": {
    "반복작업": ["스트레칭 실시"],
  },
  "송장 부착": {
    "반복작업": ["스트레칭 실시"],
  },
  "컨베이어 벨트 작업": {
    "끼임(감김)": ["방호울 설치","비상정지 버튼 위치 숙지"],
    "소음": ["귀마개 착용"],
    "반복작업": ["교대 작업","스트레칭 실시"],
  },
  "출고 차량 상태 검수": {
    "충돌위험 부분": ["반사조끼 착용"],
    "주변 근로자": ["통제 인력 배치"],
  },
  "차량 탁송 및 운전": {
    "충돌위험 부분": ["안전운전·방어운전 교육","안전벨트 착용"],
    "근로자 실수(휴먼에러)": ["피로 관리","음주·졸음 운전 금지"],
    "불안정한 작업자세": ["장거리 운전 시 휴식"],
  },
  "장시간 연속 운전 (피로·졸음)": {
    "충돌위험 부분": ["2시간마다 휴게소 정차·휴식 의무화","디지털운행기록계(DTG) 운영","안전벨트 착용"],
    "근로자 실수(휴먼에러)": ["주 52시간 근로 준수","출발 전 음주·피로 자가체크","졸음운전 예방 교육 정기 실시"],
    "불안정한 작업자세": ["허리 보호 시트·쿠션 비치","스트레칭 가이드 제공"],
    "반복작업": ["교대 운전자 배치 (장거리)","충분한 휴식 시간 보장"],
    "작업시간": ["야간·심야 근로 시 추가 휴식","장거리 후 다음 운행 8시간 이상 휴식"],
  },
  "야간·새벽 운행": {
    "충돌위험 부분": ["전조등·후미등 정기 점검","야간 운행 가시거리 확보 (와이퍼·유리 세척)"],
    "근로자 실수(휴먼에러)": ["야간 운행 전 충분한 수면","음주·졸음 운전 금지","졸음 시 즉시 정차"],
    "조명": ["계기판 조도 조절","차량 내부 조명 활용"],
    "작업시간": ["야간 근무 후 회복 시간 보장 (최소 11시간)"],
    "기후/고온/한랭": ["혹한기·혹서기 차량 점검 강화","방한복·이온음료 비치"],
  },
  "차량 캐리어 상하차 작업": {
    "끼임(감김)": ["캐리어 작동 중 사람 접근 금지 표지","비상정지 버튼 위치 숙지","유압 라인 정기 점검"],
    "충돌위험 부분": ["안전모·안전화 착용","작업 반경 출입 통제선 설치","수신호 체계 운영"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["차량 결속 후 캐리어 작동","낙하 방지 안전 장치 확인"],
    "추락위험 부분(개구부 등)": ["캐리어 상단 작업 시 안전대 부착","2단 캐리어 작업 시 2인 1조"],
    "불안정한 작업자세": ["올바른 작업 자세 교육","스트레칭 시행"],
    "작업(조작)도구": ["캐리어 작동 매뉴얼 비치","정기 점검 체크리스트 시행"],
    "공간 및 이동통로": ["작업 구역 통로 확보","야간 작업 시 충분한 조명"],
  },
  "차량 결속·해제 작업 (스트랩·체인)": {
    "위험한 표면(절단, 베임, 긁힘)": ["보호 장갑 착용 (절단 방지)","체인·후크 결함 정기 점검"],
    "충돌위험 부분": ["안전화 착용","결속 작업 중 차량 이동 금지"],
    "불안정한 작업자세": ["올바른 결속 자세 교육","허리 보호대 비치 (중량 결속 시)"],
    "작업(조작)도구": ["스트랩·체인 사용 전 점검","표준 결속 매뉴얼 비치"],
    "중량물 취급작업": ["2인 1조 결속 (대형 차량)","결속 보조구 활용"],
    "기후/고온/한랭": ["우천·동절기 미끄럼 방지","방한 장갑 비치"],
  },
  "상하차 차량 유도": {
    "충돌위험 부분": ["반사조끼·안전모 착용","수신호 교육"],
    "소음": ["귀마개 착용"],
    "기후/고온/한랭": ["혹서기·혹한기 작업 시간 조정"],
  },
  "탁송 관련 서류 확인 및 인수인계": {
    "반복작업": ["스트레칭 실시"],
    "악성 민원·블랙컨슈머 응대": ["응대 매뉴얼"],
  },
  "차량 리프트 상하강": {
    "끼임(감김)": ["리프트 하부 진입 금지","안전장치 점검"],
    "충돌위험 부분": ["안전모 착용"],
    "근로자 실수(휴먼에러)": ["조작 절차서 비치","교육 시행"],
  },
  "엔진룸 점검": {
    "끼임(감김)": ["차량 엔진 정지(Key OFF) 확인","회전체 주변 작업 시 밀착형 작업복 착용"],
    "위험한 표면(절단, 베임, 긁힘)": ["엔진룸 점검 시 코팅/안전 장갑 착용","정비 전용 공구 사용 및 상태 점검"],
    "감전(안전전압초과)": ["전기계통 점검 전 배터리 음극(-) 단자 우선 분리","절연 처리된 공구 및 절연장갑 사용"],
    "화상": ["엔진 냉각 후 점검 작업 실시 (주행 직후 점검 금지)","작업 시 방열/내열 장갑 착용"],
  },
  "오일류 및 필터 교체": {
    "액체·미스트": ["내화학 장갑 및 보호안경 착용","폐유 수거 용기 및 흡착재 비치"],
    "불안정한 작업자세": ["작업 중간 스트레칭 실시","차량 리프트 높이를 작업자 키에 맞게 조절"],
    "화상": ["엔진 냉각 후 점검 작업 실시 (주행 직후 점검 금지)","방열/내유성 장갑 및 긴 소매 작업복 착용"],
  },
  "타이어 교체 및 공기압 점검": {
    "끼임(감김)": ["리프트 및 탈착기 작동 전 안전 점검","안전장갑 착용"],
    "충돌위험 부분": ["작업자 안전모 및 안전화 착용"],
    "소음": ["귀마개 등 청력 보호구 지급 및 착용"],
    "중량물 취급작업": ["2인 1조 운반","타이어 리프트 사용"],
    "작업(조작)도구": ["공기압 측정기 점검"],
  },
  "하체 점검": {
    "불안정한 작업자세": ["차량 리프트 높이 조절","작업 중간 스트레칭 실시"],
    "조명": ["작업용 이동식 작업등(작업등/헤드랜턴) 비치"],
  },
  "부품 탈부착(수공구/전동공구 사용)": {
    "끼임(감김)": ["전원 차단 후 정비, 공구 조작 전 주변 확인"],
    "위험한 표면(절단, 베임, 긁힘)": ["베임 방지 장갑 착용"],
    "진동": ["방진 장갑 착용","연속 사용 제한"],
    "반복작업": ["작업 중간 휴식시간 부여","연속 작업 시간 제한"],
    "작업(조작)도구": ["공구 점검 후 사용작업 전 공구 상태 점검","정비 안전장갑 착용"],
  },
  "진단기 연결 및 확인": {
    "감전(안전전압초과)": ["전기계통 안전 절차 준수","절연장갑 착용"],
    "작업(조작)도구": ["진단기 점검"],
  },
  "휠 탈착 및 세척": {
    "끼임(감김)": ["휠 분리 시 안전 점검"],
    "충돌위험 부분": ["안전화 착용"],
    "액체·미스트": ["내화학 장갑·앞치마 착용"],
    "중량물 취급작업": ["2인 1조 운반"],
    "작업(조작)도구": ["공구 점검"],
  },
  "연마 및 샌딩 작업(분진 발생)": {
    "위험한 표면(절단, 베임, 긁힘)": ["절단 방지 장갑·보안경 착용"],
    "고체(분진)": ["방진 마스크(KF94) 착용","국소배기장치 가동"],
    "소음": ["귀마개 착용"],
    "진동": ["방진 장갑 착용"],
    "작업(조작)도구": ["공구 점검"],
  },
  "용접": {
    "감전(안전전압초과)": ["절연 보호구 착용","용접기 접지 확인"],
    "아크": ["용접 차광 안면보호구 착용","주변 차폐막 설치"],
    "화재/폭발 위험": ["가연물 제거","소화기 비치","화기작업 허가서 작성"],
    "가스": ["환기 실시","방독 마스크 착용"],
    "증기": ["국소배기 가동"],
    "조명": ["작업등 설치"],
    "화상": ["방열복·방열장갑 착용"],
  },
  "도장 및 열처리": {
    "액체·미스트": ["내화학 장갑·앞치마·보안경 착용"],
    "증기": ["환기 및 국소배기장치 가동","방독 마스크 착용"],
    "화재/폭발 위험": ["인화성 물질 격리","소화기 비치"],
    "기후/고온/한랭": ["휴식 부여"],
    "화상": ["방열장갑 착용"],
  },
  "차체 절단 및 용접": {
    "위험한 표면(절단, 베임, 긁힘)": ["절단 방지 장갑 착용","안전화 착용"],
    "아크": ["용접 차광 안면보호구 착용"],
    "화재/폭발 위험": ["가연물 제거","소화기 비치"],
    "가스": ["환기 실시","방독 마스크 착용"],
    "증기": ["국소배기 가동"],
    "화상": ["방열복·방열장갑 착용"],
  },
  "망치질 및 덴트 복원(타격 작업)": {
    "위험한 표면(절단, 베임, 긁힘)": ["보호 장갑 착용"],
    "충돌위험 부분": ["안전모·보안경 착용"],
    "소음": ["귀마개 착용"],
    "진동": ["방진 장갑 착용"],
    "반복작업": ["스트레칭 실시"],
    "작업(조작)도구": ["공구 점검"],
  },
  "퍼티 작업 및 샌딩": {
    "고체(분진)": ["방진 마스크 착용","국소배기장치 가동"],
    "액체·미스트": ["내화학 장갑 착용"],
    "반복작업": ["스트레칭 실시"],
    "작업(조작)도구": ["공구 점검"],
  },
  "마스킹(테이핑)": {
    "반복작업": ["스트레칭 실시"],
    "불안정한 작업자세": ["올바른 자세 교육"],
  },
  "스프레이 도장(유해화학물질 취급)": {
    "액체·미스트": ["내화학 보호장갑·앞치마·보안경 착용"],
    "증기": ["방독 마스크 착용·국소배기장치 가동","MSDS 비치"],
    "화재/폭발 위험": ["인화성 물질 격리","소화기 비치","정전기 방지"],
    "작업(조작)도구": ["스프레이건 점검"],
  },
  "열처리실 건조": {
    "화재/폭발 위험": ["인화성 물질 격리","소화기 비치","온도 제어 확인"],
    "기후/고온/한랭": ["휴식 부여","음용수 비치"],
    "화상": ["방열복·방열장갑 착용"],
  },
  "공간·통로 이동": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["통로 정리정돈","미끄럼방지 매트 설치"],
    "추락위험 부분(개구부 등)": ["계단 난간 점검"],
    "충돌위험 부분": ["통로 폭 120cm 이상 확보","사각지대 반사경 설치"],
  },
  "회의실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["전선 정리","회의실 통로 확보"],
    "추락위험 부분(개구부 등)": ["의자·테이블 위 작업 금지"],
    "충돌위험 부분": ["가구 모서리 보호캡 설치"],
  },
  "출입문·계단·복도": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["계단 미끄럼방지 테이프 설치","조도 확보"],
    "추락위험 부분(개구부 등)": ["계단 난간 점검"],
    "충돌위험 부분": ["투명 출입문 안전 스티커 부착","자동 닫힘 속도 조절"],
  },
  "휴게실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["정리정돈"],
    "추락위험 부분(개구부 등)": ["가구 안전 점검"],
    "충돌위험 부분": ["가구 모서리 보호캡 설치"],
  },
  "탕비실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["물기 즉시 제거"],
    "추락위험 부분(개구부 등)": ["상단 수납 사다리 사용"],
    "감전(안전전압초과)": ["접지형 콘센트 사용","젖은 손 조작 금지"],
    "화상": ["커피포트·정수기 안전 사용 안내"],
  },
  "무거운 집기류·비품 운반": {
    "충돌위험 부분": ["안전화 착용"],
    "중량물 취급작업": ["2인 1조 운반","운반 카트 비치"],
    "불안정한 작업자세": ["올바른 들기 자세 교육"],
  },
  "전열기구 및 콘센트 취급": {
    "감전(안전전압초과)": ["접지형 콘센트 사용","정기 점검"],
    "화재/폭발 위험": ["문어발 사용 금지","사용 후 전원 차단"],
    "화상": ["전열기 주변 가연물 격리"],
  },
  "창고·문서고": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["통로 정리"],
    "추락위험 부분(개구부 등)": ["사다리 안전 사용"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["상단 적재 무게 제한"],
    "중량물 취급작업": ["2인 1조 운반"],
    "불안정한 작업자세": ["올바른 들기 자세"],
    "조명": ["창고 조도 확보"],
  },
  "VDT 화면작업(데이터입력, 문서편집)": {
    "반복작업": ["50분 작업/10분 휴식","VDT 작업 시 정기 스트레칭 실시"],
    "불안정한 작업자세": ["인체공학적 의자·키보드 비치","모니터 높이 조정"],
    "조명": ["작업면 조도 300~500lux"],
  },
  "반복적인 타이핑·마우스 조작": {
    "반복작업": ["스트레칭 실시","손목 보호대 비치"],
    "작업(조작)도구": ["인체공학적 키보드·마우스 사용"],
  },
  "사무기기(복합기/세단기) 취급": {
    "끼임(감김)": ["세단기 '끼임주의' 표지 부착","동작 중 손 투입 금지","파쇄물 수거 시 전원 차단(OFF) 후 작업","자동정지·역회전 안전장치 작동 확인"],
    "위험한 표면(절단, 베임, 긁힘)": ["종이 베임 주의"],
    "감전(안전전압초과)": ["접지형 콘센트 사용"],
    "작업(조작)도구": ["정기 점검"],
  },
  "서류 및 비품 정리": {
    "위험한 표면(절단, 베임, 긁힘)": ["보호 장갑 착용 (필요 시)"],
    "중량물 취급작업": ["2인 1조 운반"],
    "반복작업": ["스트레칭 실시"],
  },
  "장시간 전화상담": {
    "소음": ["헤드셋 음량 조절"],
    "불안정한 작업자세": ["인체공학적 의자 사용","50분/10분 휴식"],
    "작업시간": ["50분 근무 후 10분 휴식","목캔디·따뜻한 차 제공"],
    "장시간 감정 억제": ["정기 심리상담","휴게실 운영"],
    "기후/고온/한랭": ["사무실 공용 가습기 비치","개인 텀블러 사용 권장"],
    "과도한 업무량·실적압박": ["실적 목표 합리적 설정","정기 휴게시간 부여"],
    "엄격한 모니터링 및 품질(QA) 평가": ["QA 평가 기준 사전 공지","피드백 면담 운영"],
    "반복적 감정 소진": ["정기 심리상담","휴게실 운영"],
    "장시간 발성·건조한 공기": ["사무실 공용 가습기 비치","개인 텀블러 사용 권장"],
  },
  "악성 민원(블랙컨슈머) 응대": {
    "악성 민원·블랙컨슈머 응대": ["응대 매뉴얼·녹취 안내 시스템 운영","폭언 시 상담 종료 매뉴얼"],
    "고객 폭언·폭력": ["비상 호출 시스템 설치","산안법 제41조 보호조치 시행"],
    "장시간 감정 억제": ["EAP 프로그램 운영"],
  },
  "장시간 착석": {
    "불안정한 작업자세": ["인체공학적 의자 사용","정기 스트레칭 실시"],
  },
  "휠 탈착·장착 작업": {
    "끼임(감김)": ["휠 분리 시 안전 점검","리프트 잠금"],
    "충돌위험 부분": ["안전화·안전모 착용"],
    "중량물 취급작업": ["2인 1조 운반"],
    "불안정한 작업자세": ["올바른 자세 교육"],
    "작업(조작)도구": ["공구 점검"],
  },
  "타이어 교체·탈착": {
    "끼임(감김)": ["타이어 분리 시 잠금 점검"],
    "충돌위험 부분": ["안전화 착용"],
    "가스": ["타이어 공기 압력 점검","환기 실시"],
    "소음": ["귀마개 착용"],
    "중량물 취급작업": ["2인 1조 운반"],
    "작업(조작)도구": ["공구 점검"],
  },
  "휠 연마(그라인더) 작업": {
    "위험한 표면(절단, 베임, 긁힘)": ["절단 방지 장갑·보안경 착용"],
    "충돌위험 부분": ["안전모·안전화 착용"],
    "감전(안전전압초과)": ["절연 보호구 착용","접지 확인"],
    "고체(분진)": ["방진 마스크 착용","국소배기장치 가동"],
    "소음": ["귀마개 착용"],
    "진동": ["방진 장갑 착용"],
    "작업(조작)도구": ["그라인더 점검"],
  },
  "용접·열처리 작업": {
    "감전(안전전압초과)": ["용접기 접지 확인 및 절연 보호구 착용"],
    "아크": ["용접 차광 안면보호구 착용"],
    "화재/폭발 위험": ["가연물 격리","소화기 비치"],
    "가스": ["환기 실시","방독 마스크 착용"],
    "증기": ["국소배기장치 가동"],
    "조명": ["작업등 설치"],
    "화상": ["방열복·방열장갑 착용"],
  },
  "에어 공구 사용": {
    "끼임(감김)": ["공구 점검"],
    "위험한 표면(절단, 베임, 긁힘)": ["보호 장갑 착용"],
    "소음": ["귀마개 착용"],
    "진동": ["방진 장갑 착용"],
    "작업(조작)도구": ["에어호스 점검"],
  },
  "휠 밸런스·얼라인먼트": {
    "끼임(감김)": ["기계 가동 시 접근 금지"],
    "충돌위험 부분": ["안전화 착용"],
    "감전(안전전압초과)": ["접지 확인"],
    "중량물 취급작업": ["2인 1조 운반"],
    "작업(조작)도구": ["장비 점검"],
  },
  "고압 세척기 사용 (물 세차)": {
    "저압 또는 고압상태": ["분사건 트리거 락 사용","사람 향해 분사 금지 표지 부착","분사거리 30cm 이상 유지","보호장갑·보안경·우의 착용"],
    "감전(안전전압초과)": ["누전차단기(ELB) 설치 및 작동 확인","전원선·플러그 방수 커버 부착","젖은 손 조작 금지 표지 부착","절연장갑·절연안전화 착용","본체 접지 확인 후 사용"],
  },
  "외부 거품 세차 및 스펀지·수건 작업 (물기 제거)": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 안전화 착용","거품·물기 즉시 제거","'미끄럼주의' 표지 부착"],
    "불안정한 작업자세": ["인체공학적 작업 받침대 사용","스트레칭 시행"],
    "반복작업": ["50분 작업/10분 휴식","교대 작업 운영"],
  },
  "화학물질(카샴푸, 휠 클리너, 코팅제 등) 취급": {
    "액체·미스트": ["내화학 보호장갑·앞치마·보안경 착용","MSDS 비치","비상 세안기 비치","환기 시행"],
    "증기": ["환기 및 국소배기장치 가동","방독 마스크 비치 (강한 약품 시)"],
  },
  "차량 내부 진공 청소 및 매트 세척": {
    "고체(분진)": ["방진 마스크 착용","보안경 착용","진공청소기 필터 정기 교체"],
    "불안정한 작업자세": ["인체공학적 자세 교육","스트레칭 실시","교대 작업"],
  },
  "세차 전후 차량 이동 및 주차": {
    "충돌위험 부분": ["반사조끼 착용","통로 확보·표지 설치","수신호 체계 운영","차량 이동 속도 제한"],
  },
  "도보 이동": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","야간 반사 액세서리 착용"],
    "추락위험 부분(개구부 등)": ["계단 주의"],
    "충돌위험 부분": ["횡단보도 이용","스마트폰 보며 걷기 금지"],
    "기후/고온/한랭": ["폭염·한파 시 출퇴근 시간 유연 조정"],
  },
  "대중교통 이용": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용","손잡이 사용"],
    "추락위험 부분(개구부 등)": ["승강장 안전선 준수"],
    "충돌위험 부분": ["차량 진출입 주의"],
    "병원성 미생물·바이러스에 의한 감염": ["마스크 착용","손소독제 사용"],
  },
  "자가용/오토바이 운전": {
    "충돌위험 부분": ["안전운전·방어운전 교육","헬멧·안전벨트 착용"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["우천·동절기 운전 주의"],
    "추락위험 부분(개구부 등)": ["안전벨트 의무 착용"],
    "근로자 실수(휴먼에러)": ["음주·졸음 운전 금지","충분한 수면"],
  },
  "자전거/전동킥보드 등 개인형 이동장치 이용": {
    "충돌위험 부분": ["헬멧 착용","안전운전 교육"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["우천 시 사용 자제"],
    "추락위험 부분(개구부 등)": ["보호장구 착용"],
    "근로자 실수(휴먼에러)": ["음주 운전 금지"],
  },
  "사내 주차장 이동": {
    "충돌위험 부분": ["보행자 통로 이용"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["미끄럼방지 신발 착용"],
    "추락위험 부분(개구부 등)": ["계단 난간 사용"],
    "조명": ["주차장 조도 확보"],
  },
  "노후 멀티탭·콘센트 교체": {
    "감전(안전전압초과)": ["작업 전 해당 회로 차단기 OFF","검전기로 무전압 확인 후 작업","절연장갑 착용","미사용 콘센트 구멍에 안전보호캡 부착","젖은 손 조작 금지"],
    "화재/폭발 위험": ["노후·손상 멀티탭 즉시 교체","문어발 사용 금지","콘센트 먼지 제거"],
  },
};

// ── 세부작업+원인 → 감소대책 추천 (매핑표 자동생성) ──
const TASK_CAUSE_MEASURE_SUGGESTIONS = {
  "A형 사다리 조명·센서 교체": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["사다리 하부 전도방지대(아웃트리거) 설치 필수화","사다리 하부 미끄럼 방지 패드/매트 보강","2인 1조 작업 의무화"],
    "감전(안전전압초과)": ["작업 전 차단기 차단(LOTO) 및 검전기 무전압 확인","노출 충전부 절연덮개·폐쇄형 외함 설치","설비 접지 상태 정기 점검","전선 피복·절연 상태 정기 점검","절연장갑·절연화 등 보호구 착용"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","야간 작업 시 보조 조명 설치"],
  },
  "수배전반 점검 및 차단기 조작": {
    "감전(안전전압초과)": ["누전차단기 설치 및 정기 점검","노출된 충전부 절연덮개 설치 또는 폐쇄형 외함구조 사용","활선 작업 시 절연장갑 착용 및 보호구 점검"],
    "아크": ["활선 작업 회피 및 차단기 조작 시 보호구 착용","전기설비 정기 점검"],
    "근로자 실수(휴먼에러)": ["작업 절차서·체크리스트 비치","2인 1조 작업·상호 확인 체계"],
  },
  "공조설비 필터 교체 및 내부 청소": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체 방호울(가드) 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 베임 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "고체(분진)": ["방진 마스크 착용 및 분진 흡입 방지","정기 청소 및 환기"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "보일러·냉동기 운전 및 상태 점검": {
    "감전(안전전압초과)": ["설비 외함 접지 상태 정기 점검 및 접지 저항 측정","기계실 바닥 물기 제거 및 절연매트/절연발판 설치","노출된 피복/충전부 절연덮개(보호커버) 설치 및 노후 케이블 교체","제어반 내부 점검 시 비접촉식 검전기 사용하여 통전 여부 우선 확인"],
    "화재/폭발 위험": ["인화성 물질 보관함 분리·점화원 격리","통로 소화기·비상유도등 설치 및 정기 점검","비상대피안내도 부착 (소화기·AED 위치 포함)"],
    "화상": ["고온 설비·표면 단열 처리 및 보호장갑 착용","응급처치 키트 비치 및 응급조치 교육"],
    "중량물 취급작업": ["중량 약품 용기는 소분하거나 2인 1조로 운반·투입","약품 투입구·저장조 높이 개선 및 작업발판·운반 카트 사용","정량 펌프·이송 설비 등 보조기구 도입으로 수작업 최소화","올바른 중량물 들기 자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "펌프·모터류 벨트 교체 및 윤활유 주유": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","작업 전 안전교육 및 위험 부위 표지 부착"],
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "소방설비 작동 점검": {
    "충돌위험 부분": ["작업 반경 출입통제 및 경고표지 설치","협소·사각 구간 이동 시 서행 및 상호 확인","돌출부·모서리 보호덮개 설치","작업구역 조도 확보","사고사례 안전교육 실시"],
    "감전(안전전압초과)": ["누전차단기 설치 및 정기 점검","노출된 충전부 절연덮개 설치 또는 폐쇄형 외함구조 사용","활선 작업 시 절연장갑 착용 및 보호구 점검"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
  },
  "배관 누수 수리 및 고압 밸브 조작": {
    "저압 또는 고압상태": ["압력 측정 및 차폐 설비 운영","보호구 착용 및 작업절차 준수"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
    "화상": ["고온 배관 보온재·접촉주의 표지 부착","작업 전 잔압·잔열 제거 및 확인","방열장갑 등 보호구 착용","응급처치 키트 비치 및 화상 응급조치 교육"],
  },
  "물탱크·정화조·집수정 등 밀폐공간 점검": {
    "가스": ["공기청정기 가동 및 주기적 환기","공기청정기 상태 정기 점검","외부기관 통한 정기적 공기질 측정·방제·점검","자연환기 가능한 창문 설치 또는 환기시설 운영","밀폐공간 작업 시 가스 농도 측정"],
    "병원성 미생물·바이러스에 의한 감염": ["정기 소독·방역","손 위생·개인 보호구(마스크·장갑) 착용","건강검진 및 백신접종 권장"],
    "질식위험·산소결핍": ["작업 전 산소 농도 측정(18% 이상 확인)","강제 환기 및 송기마스크 착용","2인 1조 작업 및 감시인 배치"],
    "조명": ["통로 조도 75lux 이상 유지","작업 시 보조 조명 설치"],
  },
  "건물 외벽 및 지붕 누수 점검": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["옥외 작업로 장애물·낙엽 제거 및 정리정돈","물기·결빙 구간 미끄럼 방지 처리(모래·염화칼슘)","미끄럼방지 안전화 착용","우천·강설 시 작업 조정 및 2인 1조 확인","작업구역 조도 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "기후/고온/한랭": ["폭염·한파 특보 시 옥외 작업시간 조정·중지","그늘막·냉난방 대피공간 및 음용수·온수 비치","쿨토시·아이스조끼(여름)/보온복·핫팩(겨울) 지급","작업 전·중 온열·한랭질환 징후 확인","기상정보 모니터링 및 작업일정 조정"],
  },
  "천장 텍스 보수 및 상부 배선 작업": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "감전(안전전압초과)": ["누전차단기 설치 및 정기 점검","노출된 충전부 절연덮개 설치 또는 폐쇄형 외함구조 사용","각종 전기케이블 절연 상태 정기 점검","활선 작업 시 절연장갑 착용 및 보호구 점검"],
    "고체(분진)": ["방진 마스크 착용 및 분진 흡입 방지","국소배기장치·집진기 설치","정기 청소 및 환기"],
    "불안정한 작업자세": ["올바른 작업자세 교육 및 작업도구 사용방법 안내"],
  },
  "예초기 제초 및 조경수 전지작업": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "충돌위험 부분": ["작업 반경 5m 이내 출입통제 및 경고표지 설치","예초기 비산 방지 덮개 부착 확인","작업 전 돌·이물질 사전 제거","보안경·안면보호구 등 보호구 착용","사고사례 안전교육 실시"],
    "동물": ["해충 방제·동물 침입 방지","물림 사고 시 응급조치 교육"],
    "식물": ["독성 식물 격리 및 표지 설치","접촉 시 즉시 세척"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급"],
    "진동": ["방진 장갑 지급 및 작업 시간 제한","정기 건강검진(말초신경·혈관) 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
    "기후/고온/한랭": ["폭염·한파 특보 시 옥외 작업시간 조정·중지","그늘막·냉난방 대피공간 및 음용수·온수 비치","쿨토시·아이스조끼(여름)/보온복·핫팩(겨울) 지급","작업 전·중 온열·한랭질환 징후 확인","기상정보 모니터링 및 작업일정 조정"],
  },
  "동절기 제설 및 염화칼슘 살포": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["계단·경사로 등 우선순위 구역부터 제설","제설 후 염화칼슘·모래 살포로 재결빙 방지","미끄럼방지 안전화·아이젠 착용","2인 1조 작업 및 상호 확인","결빙 취약구간 경고표지 설치"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "고체(분진)": ["방진 마스크 착용 및 분진 흡입 방지","국소배기장치·집진기 설치","정기 청소 및 환기"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "기후/고온/한랭": ["폭염·한파 특보 시 옥외 작업시간 조정·중지","그늘막·냉난방 대피공간 및 음용수·온수 비치","쿨토시·아이스조끼(여름)/보온복·핫팩(겨울) 지급","작업 전·중 온열·한랭질환 징후 확인","기상정보 모니터링 및 작업일정 조정"],
  },
  "폐기물 집하장 관리 및 중량물 운반": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "병원성 미생물·바이러스에 의한 감염": ["정기 소독·방역","손 위생·개인 보호구(마스크·장갑) 착용","건강검진 및 백신접종 권장"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "바닥 및 계단 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "화장실 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "액체·미스트": ["원액 소분·희석 시 내화학장갑·보안경·앞치마 착용","밀폐공간 강제환기 및 국소배기 운영","세제 혼합(염소계+산성) 금지 경고표지 부착","MSDS 비치 및 취급요령 교육","세안·세척 설비 비치"],
    "병원성 미생물·바이러스에 의한 감염": ["정기 소독·방역","손 위생·개인 보호구(마스크·장갑) 착용","건강검진 및 백신접종 권장"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "사무실 청소": {
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "바닥광택기": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "감전(안전전압초과)": ["누전차단기 설치 및 정기 점검","노출된 충전부 절연덮개 설치 또는 폐쇄형 외함구조 사용","활선 작업 시 절연장갑 착용 및 보호구 점검"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급"],
    "진동": ["방진 장갑 지급 및 작업 시간 제한","정기 건강검진(말초신경·혈관) 실시"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "바닥광택기 조작": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "감전(안전전압초과)": ["작업 전 전원선·플러그·피복 손상 점검","누전차단기(ELB) 설치 및 작동 확인","접지형 콘센트·기기 접지 확인","젖은 손·바닥에서 조작 금지","손상 케이블 즉시 교체"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급"],
    "진동": ["방진 장갑 지급 및 작업 시간 제한","정기 건강검진(말초신경·혈관) 실시"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "화학물질(세제) 취급": {
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
    "증기": ["밀폐공간 강제환기 및 국소배기 운영","방독·방진 마스크 등 보호구 착용","세제·박리제 밀폐 보관 및 사용량 관리","MSDS 비치 및 취급요령 교육"],
  },
  "왁스 박리 및 도포": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
    "증기": ["밀폐공간 강제환기 및 국소배기 운영","방독·방진 마스크 등 보호구 착용","세제·박리제 밀폐 보관 및 사용량 관리","MSDS 비치 및 취급요령 교육"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "종량제 봉투 운반(중량물)": {
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "폐기물 수거 및 분리": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "병원성 미생물·바이러스에 의한 감염": ["정기 소독·방역","손 위생·개인 보호구(마스크·장갑) 착용","건강검진 및 백신접종 권장"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "유리·외벽 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "건물 외곽 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["옥외 작업로 장애물·낙엽 제거 및 정리정돈","물기·결빙 구간 미끄럼 방지 처리(모래·염화칼슘)","미끄럼방지 안전화 착용","우천·강설 시 작업 조정 및 2인 1조 확인","작업구역 조도 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "기후/고온/한랭": ["폭염·한파 특보 시 옥외 작업시간 조정·중지","그늘막·냉난방 대피공간 및 음용수·온수 비치","쿨토시·아이스조끼(여름)/보온복·핫팩(겨울) 지급","작업 전·중 온열·한랭질환 징후 확인","기상정보 모니터링 및 작업일정 조정"],
  },
  "주·야간 순찰": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
    "작업시간": ["적정 근무시간 관리 및 초과근무 제한","야간·교대 근무 후 충분한 휴식 부여","피로도 점검 및 건강 모니터링"],
  },
  "CCTV 모니터링": {
    "불안정한 작업자세": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 스트레칭 실시 방안 검토","높이 조절 책상·의자 지급","단말기 화면 위치·각도 조정 (목·머리 돌리지 않도록)","차광막·블라인드 설치로 반사광 차단","올바른 작업자세 교육 및 작업도구 사용방법 안내"],
    "장시간 감정 억제": ["정기 심리상담 지원","안전보건 교육 통한 스트레스 관리법 교육","감정 표출·해소 공간(휴게실) 제공"],
  },
  "출입통제(인원 및 차량)": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "악성 민원·블랙컨슈머 응대": ["추가 휴게시간 부여","일정시간 근무 변경 및 강도 높은 경우 휴가 부여","직무스트레스 평가 및 마음건강 자가진단 연1회 실시","안전보건 교육시간 통한 직무스트레스 관리 교육","응대 매뉴얼·녹취 안내 시스템 도입"],
    "고객 폭언·폭력": ["폭언·폭력 응대 매뉴얼 제공 및 교육","사후 심리상담·휴식시간 부여","법적 보호 조치 안내 (산업안전보건법 41조)","녹취 안내 및 법적 증거 보관"],
  },
  "비상상황(화재/침입 등) 대응": {
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "화재/폭발 위험": ["인화성 물질 보관함 분리·점화원 격리","통로 소화기·비상유도등 설치 및 정기 점검","비상대피안내도 부착 (소화기·AED 위치 포함)"],
    "장시간 감정 억제": ["정기 심리상담 지원","안전보건 교육 통한 스트레스 관리법 교육","감정 표출·해소 공간(휴게실) 제공"],
  },
  "출입구 초소 대기 및 입초": {
    "불안정한 작업자세": ["장시간 기립 완화용 피로예방매트 비치","교대·순환 근무로 정적 자세 분산","다리·발 스트레칭 및 착석 휴식 부여","압박 스타킹 등 보조용품 안내","근골격계 질환 예방 교육 연1회 실시"],
    "기후/고온/한랭": ["초소 냉·난방 설비 가동 및 정기 점검","혹서·혹한기 교대 휴식 강화 및 음용수·온수 비치","보온복·핫팩/쿨토시 등 보호구 지급","온열·한랭질환 징후 확인"],
  },
  "차량 유도 및 수신호": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "기후/고온/한랭": ["폭염·한파 특보 시 옥외 작업시간 조정·중지","그늘막·냉난방 대피공간 및 음용수·온수 비치","쿨토시·아이스조끼(여름)/보온복·핫팩(겨울) 지급","작업 전·중 온열·한랭질환 징후 확인","기상정보 모니터링 및 작업일정 조정"],
  },
  "주차장 도보 순찰": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
    "주변 근로자": ["작업 구역 분리 및 안전 표지 설치","이용객 적은 시간대 작업 시간 조정","취약자(어린이·고령자) 인근 작업 시 보호자·안내인 배치","동료 작업자와 작업 동선·신호 확인 (2인 1조)"],
  },
  "주차요금 정산": {
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["장시간 기립 완화용 피로예방매트 비치","교대·순환 근무로 정적 자세 분산","다리·발 스트레칭 및 착석 휴식 부여","압박 스타킹 등 보조용품 안내","근골격계 질환 예방 교육 연1회 실시"],
    "악성 민원·블랙컨슈머 응대": ["추가 휴게시간 부여","일정시간 근무 변경 및 강도 높은 경우 휴가 부여","직무스트레스 평가 및 마음건강 자가진단 연1회 실시","안전보건 교육시간 통한 직무스트레스 관리 교육","응대 매뉴얼·녹취 안내 시스템 도입"],
    "고객 폭언·폭력": ["폭언·폭력 응대 매뉴얼 제공 및 교육","사후 심리상담·휴식시간 부여","법적 보호 조치 안내 (산업안전보건법 41조)","녹취 안내 및 법적 증거 보관"],
  },
  "기계식 주차설비 조작": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "충돌위험 부분": ["설비 가동 구역 통제선 설치 및 출입제한","조작 전 주변 인원·장애물 확인","가동부·돌출 구조물 방호덮개·표지 설치","협소 조작공간 정리정돈","사고사례 안전교육 실시"],
    "감전(안전전압초과)": ["누전차단기(ELB) 설치 및 정기 점검","노출 충전부 절연덮개·폐쇄형 외함 설치","조작부 방수 및 설비 접지 상태 점검","우천·습윤 시 젖은 손 조작 금지, 절연장갑 착용","전기케이블 절연 상태 정기 점검"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
  },
  "차단기/무인정산기 장애 조치": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "감전(안전전압초과)": ["누전차단기(ELB) 설치 및 정기 점검","노출 충전부 절연덮개·폐쇄형 외함 설치","조작부 방수 및 설비 접지 상태 점검","우천·습윤 시 젖은 손 조작 금지, 절연장갑 착용","전기케이블 절연 상태 정기 점검"],
    "악성 민원·블랙컨슈머 응대": ["추가 휴게시간 부여","일정시간 근무 변경 및 강도 높은 경우 휴가 부여","직무스트레스 평가 및 마음건강 자가진단 연1회 실시","안전보건 교육시간 통한 직무스트레스 관리 교육","응대 매뉴얼·녹취 안내 시스템 도입"],
  },
  "방문객 대면 응대": {
    "악성 민원·블랙컨슈머 응대": ["추가 휴게시간 부여","일정시간 근무 변경 및 강도 높은 경우 휴가 부여","직무스트레스 평가 및 마음건강 자가진단 연1회 실시","안전보건 교육시간 통한 직무스트레스 관리 교육","응대 매뉴얼·녹취 안내 시스템 도입"],
    "고객 폭언·폭력": ["폭언·폭력 응대 매뉴얼 제공 및 교육","사후 심리상담·휴식시간 부여","법적 보호 조치 안내 (산업안전보건법 41조)","녹취 안내 및 법적 증거 보관"],
    "장시간 감정 억제": ["정기 심리상담 지원","안전보건 교육 통한 스트레스 관리법 교육","감정 표출·해소 공간(휴게실) 제공"],
  },
  "출입증 발급 및 회수": {
    "반복작업": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 기능성 마우스패드 지급 등 검토","컴퓨터 작업 중 1시간당 10분 휴식 준수","손목 받침대·인체공학 키보드 지급","근골격계 부담작업 유해요인 조사·예방 프로그램 운영","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 스트레칭 실시 방안 검토","높이 조절 책상·의자 지급","단말기 화면 위치·각도 조정 (목·머리 돌리지 않도록)","차광막·블라인드 설치로 반사광 차단","올바른 작업자세 교육 및 작업도구 사용방법 안내"],
  },
  "전화 응대": {
    "악성 민원·블랙컨슈머 응대": ["추가 휴게시간 부여","일정시간 근무 변경 및 강도 높은 경우 휴가 부여","직무스트레스 평가 및 마음건강 자가진단 연1회 실시","안전보건 교육시간 통한 직무스트레스 관리 교육","응대 매뉴얼·녹취 안내 시스템 도입"],
    "고객 폭언·폭력": ["폭언·폭력 응대 매뉴얼 제공 및 교육","사후 심리상담·휴식시간 부여","법적 보호 조치 안내 (산업안전보건법 41조)","녹취 안내 및 법적 증거 보관"],
    "장시간 감정 억제": ["정기 심리상담 지원","안전보건 교육 통한 스트레스 관리법 교육","감정 표출·해소 공간(휴게실) 제공"],
  },
  "우편물 및 택배 수발신": {
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "반복작업": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 기능성 마우스패드 지급 등 검토","컴퓨터 작업 중 1시간당 10분 휴식 준수","손목 받침대·인체공학 키보드 지급","근골격계 부담작업 유해요인 조사·예방 프로그램 운영","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 스트레칭 실시 방안 검토","높이 조절 책상·의자 지급","단말기 화면 위치·각도 조정 (목·머리 돌리지 않도록)","차광막·블라인드 설치로 반사광 차단","올바른 작업자세 교육 및 작업도구 사용방법 안내"],
  },
  "인포데스크 장시간 착석": {
    "불안정한 작업자세": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 스트레칭 실시 방안 검토","높이 조절 책상·의자 지급","단말기 화면 위치·각도 조정 (목·머리 돌리지 않도록)","차광막·블라인드 설치로 반사광 차단","올바른 작업자세 교육 및 작업도구 사용방법 안내"],
  },
  "대형 식기세척기 조작": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "감전(안전전압초과)": ["누전차단기(ELB) 설치 및 작동 확인","전원부 방수·접지 상태 점검","젖은 손·물기 있는 상태에서 전원 조작 금지","전원선 피복 손상 점검 및 교체","절연장갑·절연화 착용"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
    "기후/고온/한랭": ["세척실 강제환기·배기로 열기·습기 배출","세척기 스팀·배기 후드 설치 및 단열 처리","규칙적 휴식 및 시원한 음용수 비치","통풍이 잘 되는 작업복·미끄럼방지 신발 착용","고온 다습 구간 냉방·제습 설비 운영"],
    "화상": ["일정 시간 열기를 식힌 뒤 식기 랙(Rack)을 반출하도록 작업 수칙 준수","세척기 주변 고온 부위 단열재 보강 및 접근 주의 표지 강화","고온 스팀·온수 취급 시 안전수칙 및 화상 응급처치 교육 실시","내열성이 검증된 긴 소매 내열/방수 보호구(장갑, 앞치마)  지급"],
  },
  "식기 건조 및 적재": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "세척실 바닥 청소": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
  },
  "화학물질(세척제/소독제) 취급": {
    "액체·미스트": ["원액 소분·희석 시 내화학장갑·보안경·앞치마 착용","밀폐공간 강제환기 및 국소배기 운영","세제 혼합(염소계+산성) 금지 경고표지 부착","MSDS 비치 및 취급요령 교육","세안·세척 설비 비치"],
    "화상": ["고온 세척수·스팀 취급 시 내열·방수 장갑·앞치마 착용","세척기 고온 부위 단열 및 접촉주의 표지 부착","온수 적정 온도 조절 및 잔열 확인 후 작업","응급처치 키트 비치 및 화상 응급조치 교육","비상 세안·세척 설비 운영"],
  },
  "고객 대면 응대": {
    "악성 민원·블랙컨슈머 응대": ["추가 휴게시간 부여","일정시간 근무 변경 및 강도 높은 경우 휴가 부여","직무스트레스 평가 및 마음건강 자가진단 연1회 실시","안전보건 교육시간 통한 직무스트레스 관리 교육","응대 매뉴얼·녹취 안내 시스템 도입"],
    "고객 폭언·폭력": ["폭언·폭력 응대 매뉴얼 제공 및 교육","사후 심리상담·휴식시간 부여","법적 보호 조치 안내 (산업안전보건법 41조)","녹취 안내 및 법적 증거 보관"],
    "장시간 감정 억제": ["정기 심리상담 지원","안전보건 교육 통한 스트레스 관리법 교육","감정 표출·해소 공간(휴게실) 제공"],
  },
  "상품 진열 및 보충": {
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "재고 조사": {
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["장시간 기립 완화용 피로예방매트 비치","교대·순환 근무로 정적 자세 분산","다리·발 스트레칭 및 착석 휴식 부여","압박 스타킹 등 보조용품 안내","근골격계 질환 예방 교육 연1회 실시"],
  },
  "포스기 조작": {
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["장시간 기립 완화용 피로예방매트 비치","교대·순환 근무로 정적 자세 분산","다리·발 스트레칭 및 착석 휴식 부여","압박 스타킹 등 보조용품 안내","근골격계 질환 예방 교육 연1회 실시"],
  },
  "상품 운반(경량 중량물)": {
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "매장 내 정리정돈 및 청소": {
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "화물 상하차": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["통로·하역장 바닥 장애물 상시 정리","적재물·팔레트 지정 위치 보관","바닥 파손·요철 즉시 보수","미끄럼방지 안전화 착용","작업구역 조도 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["적재물 결박·적재 한도 및 적재 방법 준수","인양·하역 반경 하부 출입통제","적재물 붕괴 방지 받침·고임 설치","안전모·안전화 착용","작업 전 적재 상태 점검 및 안전교육"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "검수 및 라벨링": {
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "재고 실사": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["통로·하역장 바닥 장애물 상시 정리","적재물·팔레트 지정 위치 보관","바닥 파손·요철 즉시 보수","미끄럼방지 안전화 착용","작업구역 조도 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["선반 적재 한도·중량물 하단 적재 준수","적재물 이탈 방지 스토퍼·안전바 설치","고소 물품 인출 시 안전발판·보조도구 사용","안전모 착용","선반 고정·적재 상태 정기 점검"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "팔레트 적재 및 이동": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "수동/전동 자재운반구(핸드파레트 등) 사용": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "창고 내 선반 정리": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["통로·하역장 바닥 장애물 상시 정리","적재물·팔레트 지정 위치 보관","바닥 파손·요철 즉시 보수","미끄럼방지 안전화 착용","작업구역 조도 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["선반 적재 한도 및 중량물 하단 적재 준수","적재물 이탈 방지 스토퍼·안전바 설치","선반 고정 상태·수평 정기 점검","안전모 착용","정리 작업 전 안전교육"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "지게차 주행": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["제한속도 준수 및 급출발·급회전 금지","경사로 주행 시 포크 하강·저속 운행","적재 하중·높이 기준 준수 및 편하중 금지","노면 요철·경사 정비 및 주행로 확보","운전원 정기 안전교육 및 자격 확인"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
  },
  "중량물 적재 및 하역": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "배터리 충전 또는 연료 주입": {
    "감전(안전전압초과)": ["충전기·전원선 손상 여부 작업 전 점검","누전차단기 설치 및 접지 상태 확인","젖은 손·바닥에서 커넥터 조작 금지","배터리 단자 단락 방지 및 환기 확보","손상 케이블 즉시 교체"],
    "화재/폭발 위험": ["충전·주유 구역 환기 확보 및 수소·유증기 배출","점화원(흡연·불꽃·정전기) 격리 및 금연 표지","정전기 방지 접지 및 방폭 설비 사용","충전 설비 과열·단락 정기 점검","적응성 소화기 비치 및 취급 교육"],
    "가스": ["공기청정기 가동 및 주기적 환기","공기청정기 상태 정기 점검","외부기관 통한 정기적 공기질 측정·방제·점검","자연환기 가능한 창문 설치 또는 환기시설 운영","밀폐공간 작업 시 가스 농도 측정"],
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
  },
  "작업 전후 장비 점검": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
  },
  "하역장 주변 시야 확보 및 통제": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
    "주변 근로자": ["작업 구역 분리 및 안전 표지 설치","이용객 적은 시간대 작업 시간 조정","취약자(어린이·고령자) 인근 작업 시 보호자·안내인 배치","동료 작업자와 작업 동선·신호 확인 (2인 1조)"],
  },
  "주문서 확인 및 피킹(도보 이동)": {
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["통로·하역장 바닥 장애물 상시 정리","적재물·팔레트 지정 위치 보관","바닥 파손·요철 즉시 보수","미끄럼방지 안전화 착용","작업구역 조도 확보"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "반복작업": ["장시간 도보 구간 휴식 부여","충격흡수 깔창·기능성 안전화 지급","이동 동선 최적화로 이동거리 단축","근골격계 질환 예방 교육 연1회 실시"],
  },
  "박스 조립": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "테이핑 및 밴딩기 사용": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "완충재 포장": {
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "송장 부착": {
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "컨베이어 벨트 작업": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급","정기 청력 검사 실시"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "출고 차량 상태 검수": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비·차량 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "주변 근로자": ["작업 구역 분리 및 안전 표지 설치","이용객 적은 시간대 작업 시간 조정","취약자(어린이·고령자) 인근 작업 시 보호자·안내인 배치","동료 작업자와 작업 동선·신호 확인 (2인 1조)"],
  },
  "차량 탁송 및 운전": {
    "충돌위험 부분": ["작업자·보행자와 차량 이동동선 분리 및 유도","차량 후진·이동 시 유도자 배치·경광등 사용","제한속도 준수 및 방어운전 교육","음주·과로·졸음 운전 금지 및 사전 점검","사각지대 반사경·안전표지 설치"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
    "불안정한 작업자세": ["2시간마다 휴식 및 하차 스트레칭 실시","허리 지지 시트·쿠션 지급","좌석·핸들 위치 조정 방법 교육","장거리 운행 시 교대 운전자 배치","근골격계 질환 예방 교육 연1회 실시"],
  },
  "장시간 연속 운전 (피로·졸음)": {
    "충돌위험 부분": ["작업자·보행자와 차량 이동동선 분리 및 유도","차량 후진·이동 시 유도자 배치·경광등 사용","제한속도 준수 및 방어운전 교육","음주·과로·졸음 운전 금지 및 사전 점검","사각지대 반사경·안전표지 설치"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
    "불안정한 작업자세": ["2시간마다 휴식 및 하차 스트레칭 실시","허리 지지 시트·쿠션 지급","좌석·핸들 위치 조정 방법 교육","장거리 운행 시 교대 운전자 배치","근골격계 질환 예방 교육 연1회 실시"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "작업시간": ["적정 근무시간 관리 및 초과근무 제한","야간·교대 근무 후 충분한 휴식 부여","피로도 점검 및 건강 모니터링"],
  },
  "야간·새벽 운행": {
    "충돌위험 부분": ["작업자·보행자와 차량 이동동선 분리 및 유도","차량 후진·이동 시 유도자 배치·경광등 사용","제한속도 준수 및 방어운전 교육","음주·과로·졸음 운전 금지 및 사전 점검","사각지대 반사경·안전표지 설치"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
    "작업시간": ["적정 근무시간 관리 및 초과근무 제한","야간·교대 근무 후 충분한 휴식 부여","피로도 점검 및 건강 모니터링"],
    "기후/고온/한랭": ["폭염·한파 특보 시 옥외 작업시간 조정·중지","그늘막·냉난방 대피공간 및 음용수·온수 비치","쿨토시·아이스조끼(여름)/보온복·핫팩(겨울) 지급","작업 전·중 온열·한랭질환 징후 확인","기상정보 모니터링 및 작업일정 조정"],
  },
  "차량 캐리어 상하차 작업": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","전원 차단 및 LOTO(잠금·표지) 절차 준수","작업 전 안전교육 및 위험 부위 표지 부착"],
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비·차량 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["차량 결속·고임목 설치 및 결속 상태 확인","상하차 반경 하부 출입통제","캐리어 경사로·유압장치 상태 점검","안전모·안전화 착용","작업 전 적재·결속 안전교육"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
    "공간 및 이동통로": ["폭 120cm 이상 통로 확보","비상대피안내도 부착 (소화기·AED 위치·대피방향 표시)","통로 정리정돈 정기 점검","휴게공간 충분히 확보(직원 수·성별·동시인원 고려)"],
  },
  "차량 결속·해제 작업 (스트랩·체인)": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비·차량 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "기후/고온/한랭": ["폭염·한파 특보 시 옥외 작업시간 조정·중지","그늘막·냉난방 대피공간 및 음용수·온수 비치","쿨토시·아이스조끼(여름)/보온복·핫팩(겨울) 지급","작업 전·중 온열·한랭질환 징후 확인","기상정보 모니터링 및 작업일정 조정"],
  },
  "상하차 차량 유도": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비·차량 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급","정기 청력 검사 실시"],
    "기후/고온/한랭": ["폭염·한파 특보 시 옥외 작업시간 조정·중지","그늘막·냉난방 대피공간 및 음용수·온수 비치","쿨토시·아이스조끼(여름)/보온복·핫팩(겨울) 지급","작업 전·중 온열·한랭질환 징후 확인","기상정보 모니터링 및 작업일정 조정"],
  },
  "탁송 관련 서류 확인 및 인수인계": {
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "악성 민원·블랙컨슈머 응대": ["추가 휴게시간 부여","일정시간 근무 변경 및 강도 높은 경우 휴가 부여","직무스트레스 평가 및 마음건강 자가진단 연1회 실시","안전보건 교육시간 통한 직무스트레스 관리 교육","응대 매뉴얼·녹취 안내 시스템 도입"],
  },
  "차량 리프트 상하강": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착"],
    "충돌위험 부분": ["작업 반경 통제선 설치 및 출입제한","리프트 상승·차량 이동 시 경고 및 상호 확인","돌출 공구·부재 정리정돈","협소·사각 구간 서행 및 확인","사고사례 안전교육 실시"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
  },
  "엔진룸 점검": {
    "끼임(감김)": ["시동 OFF 및 Key 제거 후 점검 실시 수칙 의무화","점검 중 표지 설치"],
    "위험한 표면(절단, 베임, 긁힘)": ["베임 방지 안전장갑 착용 의무화","좁은 공간 점검 시 라이트(손전등/헤드랜턴)를 활용하여 시야를 충분히 확보 후 작업","노후되어 날카롭게 변형된 클램프 및 판금 부위 보호 캡/테이핑 조치","손상되거나 규격에 맞지 않는 정비 공구 사용 금지"],
    "감전(안전전압초과)": ["배터리 단자 분리 순서 준수 (분리 시 음극[-] ➔ 양극[+], 결합 시 양극[+] ➔ 음극[-])","배터리 양극(+) 단자 절연 커버 씌움 상태 유지","친환경차(하이브리드/전기차) 점검 시 고전압 차단 플러그 제거 및 절연 보호구(절연장갑, 절연화) 착용","피복이 벗겨지거나 노후된 배선 즉시 절연 테이핑 및 교체"],
    "화상": ["엔진 냉각시간(최소 30분 이상) 준수 및 온도 점검 후 작업 개시","엔진 과열 시 라디에이터 캡 즉시 개봉 금지 안내 표지 부착","엔진룸 내 고온 부위 접근 시 내열 장갑 및 긴 소매 작업복 착용","화상 사고 발생 대비 구급함(화상 연고 및 거즈) 비치 및 응급처치 교육"],
  },
  "오일류 및 필터 교체": {
    "액체·미스트": ["내유성/내화학 장갑 및 보안경 착용 의무화","오일 세척제(파츠클리너 등) 사용 시 작업장 국소환기장치 가동 또는 환기 실시","작업장 내 MSDS(물질안전보건자료) 비치 및 취급 주의사항 교육","폐유 드레인 작업 시 전용 오일 받침대 및 비산 방지 가이드 사용"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "화상": ["엔진 냉각시간 준수 후 오일 드레인 작업 개시","드레인 플러그 분리 시 전용 드레인 렌치/가이드 도구 활용하여 고온 오일 직접 접촉 차단","작업자 대상 방열/내유 장갑 착용 의무화 및 노후 장갑 수시 교체","화상 발생 대비 구급함(화상 연고, 거즈) 비치 및 긴급 응급처치 교육"],
  },
  "타이어 교체 및 공기압 점검": {
    "끼임(감김)": ["리프트/유압잭 상승·하강 시 사전에 '하강' 구호 제창 및 주변 작업자 위치 확인","타이어 탈착기 조작 시 회전 및 클램프 작동 부위에 손을 대지 않는 안전수칙 준수","작업장 내 '손 끼임 주의' 표지 부착 및 기계 조작 안전교육 실시"],
    "충돌위험 부분": ["리프트 상승 차량 하부 작업 시 여유 공간 확보 및 머리 보호","중량 타이어·휠 취급 시 2인 작업 및 낙하·놓침 방지","임팩트 렌치 등 중량 공구 사용 시 신체 접촉·반동 주의","작업 반경 정리정돈 및 돌출부·차체 모서리 보호덮개 설치","작업 전 안전교육 및 사고사례 공유"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급","정기 청력 검사 실시"],
    "중량물 취급작업": ["타이어 리프트 및 이동대차 활용 의무화","무거운 타이어 운반/탈착 시 2인 1조 작업 실시","올바른 중량물 취급 자세(무릎을 굽히고 몸에 밀착) 교육","근골격계 부담작업 유해요인 조사 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "하체 점검": {
    "불안정한 작업자세": ["작업자 키에 맞춘 차량 리프트 적정 높이 조절","하부 정비 시 이동식 작업 의자(크리퍼) 및 인체공학적 작업대 활용","정기적인 휴식시간 부여 및 목·어깨·허리 스트레칭 실시"],
    "조명": ["차량 하부 전용 이동식 조명(작업등, 랜턴) 및 헤드랜턴 사용 의무화","정비 구역 전체 적정 조도(300lux 이상) 확보 및 조명 기구 정기 청소"],
  },
  "부품 탈부착(수공구/전동공구 사용)": {
    "끼임(감김)": ["회전 전동공구 사용 시 손가락/소매 말림 위험이 있는 목장갑 착용 지양"],
    "위험한 표면(절단, 베임, 긁힘)": ["베임 방지 장갑 착용 의무화","마모되거나 규격에 맞지 않는 수공구 사용 금지","날카로운 부품 단면 보관 및 취급 시 보호 캡/가이드 부착"],
    "진동": ["진동 저감형 전동공구 도입 및 방진장갑 지급·착용","연속 진동 작업 시 주기적인 휴식시간 부여 (1시간 작업 후 10분 휴식)","작업 전후 손목 및 손가락 스트레칭 실시 및 정기 건강진단 관리"],
    "반복작업": ["토크 리액션 바(반력 흡수장치) 및 인체공학적 공구 활용","작업 중간 정기적인 휴식시간 부여 및 손목·손가락 스트레칭 실시","부품 탈부착 작업 시 작업 높이 및 자세 변경으로 특정 부위 과부하 방지"],
    "작업(조작)도구": ["공구 소켓 및 파츠 완벽 체결 확인 후 조작","전동/공압 공구 안전 조작법 교육 및 작업 전 점검(에어 호스 결속 등) 실시"],
  },
  "진단기 연결 및 확인": {
    "감전(안전전압초과)": ["작업 전 전원선·플러그·피복 손상 여부 점검","누전차단기(ELB) 설치 및 작동 확인","접지형 콘센트·기기 접지 상태 확인","젖은 손·바닥에서 조작 금지 및 절연장갑 착용","손상 케이블 즉시 교체"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "휠 탈착 및 세척": {
    "끼임(감김)": ["장비 가동 전 방호장치·비상정지 작동 확인","정비·청소 시 전원 차단 및 LOTO 절차 준수","회전·구동부 방호덮개 설치","장갑·헐렁한 의복 말림 방지 및 착용 관리","작업 전 안전교육 및 끼임주의 표지 부착"],
    "충돌위험 부분": ["작업 반경 통제선 설치 및 출입제한","리프트 상승·차량 이동 시 경고 및 상호 확인","돌출 공구·부재 정리정돈","협소·사각 구간 서행 및 확인","사고사례 안전교육 실시"],
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "연마 및 샌딩 작업(분진 발생)": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "고체(분진)": ["방진 마스크 착용 및 분진 흡입 방지","국소배기장치·집진기 설치","정기 청소 및 환기"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급","정기 청력 검사 실시"],
    "진동": ["방진 장갑 지급 및 작업 시간 제한","정기 건강검진(말초신경·혈관) 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "용접": {
    "감전(안전전압초과)": ["용접기 자동전격방지기 설치·작동 확인","홀더·케이블 피복 손상 점검 및 교체","용접기 접지 및 누전차단기 작동 확인","젖은 바닥·습윤 환경 작업 금지, 절연장갑·건조복 착용","작업 전 절연 상태 점검"],
    "아크": ["활선 작업 회피 및 차단기 조작 시 보호구 착용","전기설비 정기 점검"],
    "화재/폭발 위험": ["화기작업 전 허가서 발행 및 가연물 제거·차폐","용접 방화포·불티받이 설치","작업 중·후 화재감시자 배치 및 잔불 확인","소화기·소화설비 인근 비치","밀폐공간 환기 및 가스농도 측정"],
    "가스": ["공기청정기 가동 및 주기적 환기","공기청정기 상태 정기 점검","외부기관 통한 정기적 공기질 측정·방제·점검","자연환기 가능한 창문 설치 또는 환기시설 운영","밀폐공간 작업 시 가스 농도 측정"],
    "증기": ["국소배기·강제환기 설비 운영","방독마스크·보안경 등 호흡보호구 착용","유기용제·화학물질 밀폐 보관 및 사용량 관리","MSDS 비치 및 취급요령 교육","작업장 화학물질 농도 정기 측정"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
    "화상": ["용접·절단 시 방염복·용접장갑·앞치마·발덮개 착용","고온 부재·설비 표면 접촉주의 표지 및 단열 처리","용접 방화포·불티받이 설치","작업 후 잔열 확인 및 자연냉각","응급처치 키트 비치 및 화상 응급조치 교육"],
  },
  "도장 및 열처리": {
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
    "증기": ["국소배기·강제환기 설비 운영","방독마스크·보안경 등 호흡보호구 착용","유기용제·화학물질 밀폐 보관 및 사용량 관리","MSDS 비치 및 취급요령 교육","작업장 화학물질 농도 정기 측정"],
    "화재/폭발 위험": ["도장·건조 구역 강제환기로 유증기 배출","방폭 전기설비·정전기 제거 설비 사용","인화성 도료·시너 밀폐 보관 및 점화원 격리","화기·흡연 금지 및 경고표지","소화기·소화설비 비치 및 점검"],
    "기후/고온/한랭": ["고온 설비 복사열 차단막·단열 처리","작업구역 국소배기·강제환기 강화","규칙적 휴식 및 냉방 대피공간·음용수 비치","방열복·방열장갑 등 보호구 지급","작업 전·중 온열질환 징후 확인"],
    "화상": ["고온 설비·건조로 표면 단열 및 접촉주의 표지","방열복·방열장갑 등 보호구 착용","작업 후 잔열 확인 및 냉각 후 취급","응급처치 키트 비치 및 화상 응급조치 교육"],
  },
  "차체 절단 및 용접": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "아크": ["활선 작업 회피 및 차단기 조작 시 보호구 착용","전기설비 정기 점검"],
    "화재/폭발 위험": ["화기작업 전 허가서 발행 및 가연물 제거·차폐","용접 방화포·불티받이 설치","작업 중·후 화재감시자 배치 및 잔불 확인","소화기·소화설비 인근 비치","밀폐공간 환기 및 가스농도 측정"],
    "가스": ["공기청정기 가동 및 주기적 환기","공기청정기 상태 정기 점검","외부기관 통한 정기적 공기질 측정·방제·점검","자연환기 가능한 창문 설치 또는 환기시설 운영","밀폐공간 작업 시 가스 농도 측정"],
    "증기": ["국소배기·강제환기 설비 운영","방독마스크·보안경 등 호흡보호구 착용","유기용제·화학물질 밀폐 보관 및 사용량 관리","MSDS 비치 및 취급요령 교육","작업장 화학물질 농도 정기 측정"],
    "화상": ["용접·절단 시 방염복·용접장갑·앞치마·발덮개 착용","고온 부재·설비 표면 접촉주의 표지 및 단열 처리","용접 방화포·불티받이 설치","작업 후 잔열 확인 및 자연냉각","응급처치 키트 비치 및 화상 응급조치 교육"],
  },
  "망치질 및 덴트 복원(타격 작업)": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "충돌위험 부분": ["작업 반경 통제선 설치 및 출입제한","리프트 상승·차량 이동 시 경고 및 상호 확인","돌출 공구·부재 정리정돈","협소·사각 구간 서행 및 확인","사고사례 안전교육 실시"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급","정기 청력 검사 실시"],
    "진동": ["방진 장갑 지급 및 작업 시간 제한","정기 건강검진(말초신경·혈관) 실시"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "퍼티 작업 및 샌딩": {
    "고체(분진)": ["방진 마스크 착용 및 분진 흡입 방지","국소배기장치·집진기 설치","정기 청소 및 환기"],
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "마스킹(테이핑)": {
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "스프레이 도장(유해화학물질 취급)": {
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
    "증기": ["국소배기·강제환기 설비 운영","방독마스크·보안경 등 호흡보호구 착용","유기용제·화학물질 밀폐 보관 및 사용량 관리","MSDS 비치 및 취급요령 교육","작업장 화학물질 농도 정기 측정"],
    "화재/폭발 위험": ["도장·건조 구역 강제환기로 유증기 배출","방폭 전기설비·정전기 제거 설비 사용","인화성 도료·시너 밀폐 보관 및 점화원 격리","화기·흡연 금지 및 경고표지","소화기·소화설비 비치 및 점검"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "열처리실 건조": {
    "화재/폭발 위험": ["건조·열처리 설비 온도 제어 및 과열 방지장치 점검","인화성 도료·시너 밀폐 보관 및 점화원 격리","작업구역 환기로 유증기 배출","설비 인근 가연물 제거","소화기·소화설비 비치 및 점검"],
    "기후/고온/한랭": ["고온 설비 복사열 차단막·단열 처리","작업구역 국소배기·강제환기 강화","규칙적 휴식 및 냉방 대피공간·음용수 비치","방열복·방열장갑 등 보호구 지급","작업 전·중 온열질환 징후 확인"],
    "화상": ["고온 설비·건조로 표면 단열 및 접촉주의 표지","방열복·방열장갑 등 보호구 착용","작업 후 잔열 확인 및 냉각 후 취급","응급처치 키트 비치 및 화상 응급조치 교육"],
  },
  "공간·통로 이동": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["바닥 전선 정리 및 케이블 몰딩 처리","통로 적치물 제거 및 정리정돈","계단 미끄럼방지 테이프·난간 설치","젖은 바닥 즉시 건조 및 표지 설치","통로 조도 75lux 이상 유지"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
  },
  "회의실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["바닥 전선 정리 및 케이블 몰딩 처리","통로 적치물 제거 및 정리정돈","계단 미끄럼방지 테이프·난간 설치","젖은 바닥 즉시 건조 및 표지 설치","통로 조도 75lux 이상 유지"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
  },
  "출입문·계단·복도": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["바닥 전선 정리 및 케이블 몰딩 처리","통로 적치물 제거 및 정리정돈","계단 미끄럼방지 테이프·난간 설치","젖은 바닥 즉시 건조 및 표지 설치","통로 조도 75lux 이상 유지"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
  },
  "휴게실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["바닥 전선 정리 및 케이블 몰딩 처리","통로 적치물 제거 및 정리정돈","계단 미끄럼방지 테이프·난간 설치","젖은 바닥 즉시 건조 및 표지 설치","통로 조도 75lux 이상 유지"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
  },
  "탕비실": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["바닥 전선 정리 및 케이블 몰딩 처리","통로 적치물 제거 및 정리정돈","계단 미끄럼방지 테이프·난간 설치","젖은 바닥 즉시 건조 및 표지 설치","통로 조도 75lux 이상 유지"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "감전(안전전압초과)": ["누전차단기 설치 및 정기 점검","노출된 충전부 절연덮개 설치 또는 폐쇄형 외함구조 사용","접지형 콘센트 사용 의무화","콘센트 문어발식 사용 금지 안내 및 정기 점검","멀티탭 적정 용량 기준 준수 안내","각종 전기케이블 절연 상태 정기 점검","활선 작업 시 절연장갑 착용 및 보호구 점검"],
    "화상": ["고온 설비·표면 단열 처리 및 보호장갑 착용","탕비실 커피포트·정수기 화상 위험 경고문구 부착","용접·조리 시 보호복·보안경·앞치마 착용","응급처치 키트 비치 및 응급조치 교육","비상 샤워·세안 시설(눈·피부 세척용) 운영"],
  },
  "무거운 집기류·비품 운반": {
    "충돌위험 부분": ["통로 폭 확보 및 적치물 제거","돌출부·기둥·가구 모서리 보호캡 설치","투명 출입문 안전 표시 부착","사각지대 반사경 설치","사고사례 안전교육 실시"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세·중량물 들기 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "전열기구 및 콘센트 취급": {
    "감전(안전전압초과)": ["누전차단기 설치 및 정기 점검","노출된 충전부 절연덮개 설치 또는 폐쇄형 외함구조 사용","접지형 콘센트 사용 의무화","콘센트 문어발식 사용 금지 안내 및 정기 점검","멀티탭 적정 용량 기준 준수 안내","각종 전기케이블 절연 상태 정기 점검","활선 작업 시 절연장갑 착용 및 보호구 점검"],
    "화재/폭발 위험": ["인화성 물질 보관함 분리·점화원 격리","전열기에 시간 조절 장치 부착, 장시간 사용 금지 안내","마지막 퇴실자 전열기 전원 차단 상태 확인","전열기를 넘어지기 쉬운 곳에서 사용 금지","통로 소화기·비상유도등 설치 및 정기 점검","비상대피안내도 부착 (소화기·AED 위치 포함)"],
    "화상": ["전열기구 자동전원차단 기능 사용 및 주변 가연물 격리","탕비실 커피포트·정수기 온수 화상주의 경고문 부착","난로·전열기 접촉주의 안내","응급처치 키트 비치 및 화상 응급조치 교육"],
  },
  "창고·문서고": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["바닥 전선 정리 및 케이블 몰딩 처리","통로 적치물 제거 및 정리정돈","계단 미끄럼방지 테이프·난간 설치","젖은 바닥 즉시 건조 및 표지 설치","통로 조도 75lux 이상 유지"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "기계(설비)의 낙하·비래·전복·붕괴·전도위험": ["캐비닛·선반 상단 무거운 물건 적재 금지","책장·수납장 벽면 고정 및 전도 방지","적재물 정리정돈 및 관리자 점검","파티션·수납장 고정 상태 정기 점검","중량물 취급주의 표지 부착"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세·중량물 들기 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
  },
  "VDT 화면작업(데이터입력, 문서편집)": {
    "반복작업": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 기능성 마우스패드 지급 등 검토","컴퓨터 작업 중 1시간당 10분 휴식 준수","손목 받침대·인체공학 키보드 지급","근골격계 부담작업 유해요인 조사·예방 프로그램 운영","근골격계 질환 예방 교육 연1회 실시"],
    "불안정한 작업자세": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 스트레칭 실시 방안 검토","높이 조절 책상·의자 지급","단말기 화면 위치·각도 조정","차광막·블라인드 설치로 반사광 차단","올바른 작업자세 교육 및 작업도구 사용방법 안내"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
  },
  "반복적인 타이핑·마우스 조작": {
    "반복작업": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 기능성 마우스패드 지급 등 검토","컴퓨터 작업 중 1시간당 10분 휴식 준수","손목 받침대·인체공학 키보드 지급","근골격계 부담작업 유해요인 조사·예방 프로그램 운영","근골격계 질환 예방 교육 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "사무기기(복합기/세단기) 취급": {
    "끼임(감김)": ["기계 가동 전 안전장치(인터록·방호장치) 작동 상태 점검","정비·청소 시 전원 차단 및 LOTO(잠금·표지) 절차 준수","회전체·왕복부 방호울 설치","작업 전 안전교육 및 위험 부위 표지 부착","세단기 옆 '끼임주의' 안전보건표지 부착","출입문 자동 닫힘 속도 조절·완충 장치 설치"],
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "감전(안전전압초과)": ["내부 점검·정비 시 전원 차단 후 작업","누전차단기 설치 및 접지형 콘센트 사용","전원선·멀티탭 손상·과부하 점검","젖은 손 조작 금지","정기 전기안전 점검"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "서류 및 비품 정리": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "반복작업": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 기능성 마우스패드 지급 등 검토","컴퓨터 작업 중 1시간당 10분 휴식 준수","손목 받침대·인체공학 키보드 지급","근골격계 부담작업 유해요인 조사·예방 프로그램 운영","근골격계 질환 예방 교육 연1회 실시"],
  },
  "장시간 전화상담": {
    "소음": ["휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급"],
    "불안정한 작업자세": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 스트레칭 실시 방안 검토","높이 조절 책상·의자 지급","단말기 화면 위치·각도 조정 (목·머리 돌리지 않도록)","차광막·블라인드 설치로 반사광 차단","올바른 작업자세 교육 및 작업도구 사용방법 안내"],
    "작업시간": ["50분 근무 후 10분 휴식 의무화","목캔디 및 따뜻한 차 상시 제공","상담량 적정 배분으로 장시간 발성 부담 완화"],
    "장시간 감정 억제": ["스트레스 관리법 교육","감정 표출·해소 공간(휴게실) 제공"],
    "기후/고온/한랭": ["개인용 미니 가습기 제공","적정 습도(40~60%) 유지","정기 환기 실시"],
    "과도한 업무량·실적압박": ["콜 처리 목표·실적 지표 적정화","상담 인력 충원·업무 분산","직무스트레스 평가 연1회 실시","스트레스 관리 교육"],
    "엄격한 모니터링 및 품질(QA) 평가": ["QA 평가 기준 투명화·사전 공유","과도한 실시간 감시 최소화","피드백은 개선 중심으로 운영","직무스트레스 관리 교육"],
    "반복적 감정 소진": ["감정노동 휴식시간 보장","심리상담(EAP) 지원","감정 표출·해소 공간 제공","번아웃 자가진단 연1회 실시"],
    "장시간 발성·건조한 공기": ["50분 근무 후 10분 휴식 의무화","목캔디 및 따뜻한 차 상시 제공","개인용 미니 가습기 제공"],
  },
  "악성 민원(블랙컨슈머) 응대": {
    "악성 민원·블랙컨슈머 응대": ["추가 휴게시간 부여","일정시간 근무 변경 및 강도 높은 경우 휴가 부여","직무스트레스 평가 및 마음건강 자가진단 연1회 실시","안전보건 교육시간 통한 직무스트레스 관리 교육","응대 매뉴얼·녹취 안내 시스템 도입"],
    "고객 폭언·폭력": ["폭언·폭력 응대 매뉴얼 제공 및 교육","사후 심리상담·휴식시간 부여","법적 보호 조치 안내 (산업안전보건법 41조)","녹취 안내 및 법적 증거 보관"],
    "장시간 감정 억제": ["정기 심리상담 지원","안전보건 교육 통한 스트레스 관리법 교육","감정 표출·해소 공간(휴게실) 제공"],
  },
  "장시간 착석": {
    "불안정한 작업자세": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 스트레칭 실시 방안 검토","높이 조절 책상·의자 지급","단말기 화면 위치·각도 조정 (목·머리 돌리지 않도록)","차광막·블라인드 설치로 반사광 차단","올바른 작업자세 교육 및 작업도구 사용방법 안내"],
  },
  "휠 탈착·장착 작업": {
    "끼임(감김)": ["장비 가동 전 방호장치·비상정지 작동 확인","정비·청소 시 전원 차단 및 LOTO 절차 준수","회전·구동부 방호덮개 설치","장갑·헐렁한 의복 말림 방지 및 착용 관리","작업 전 안전교육 및 끼임주의 표지 부착"],
    "충돌위험 부분": ["작업 반경 통제선 설치 및 출입제한","리프트 상승·차량 이동 시 경고 및 상호 확인","돌출 공구·부재 정리정돈","협소·사각 구간 서행 및 확인","사고사례 안전교육 실시"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "타이어 교체·탈착": {
    "끼임(감김)": ["장비 가동 전 방호장치·비상정지 작동 확인","정비·청소 시 전원 차단 및 LOTO 절차 준수","회전·구동부 방호덮개 설치","장갑·헐렁한 의복 말림 방지 및 착용 관리","작업 전 안전교육 및 끼임주의 표지 부착"],
    "충돌위험 부분": ["작업 반경 통제선 설치 및 출입제한","리프트 상승·차량 이동 시 경고 및 상호 확인","돌출 공구·부재 정리정돈","협소·사각 구간 서행 및 확인","사고사례 안전교육 실시"],
    "가스": ["공기청정기 가동 및 주기적 환기","공기청정기 상태 정기 점검","외부기관 통한 정기적 공기질 측정·방제·점검","자연환기 가능한 창문 설치 또는 환기시설 운영","밀폐공간 작업 시 가스 농도 측정"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급","정기 청력 검사 실시"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "휠 연마(그라인더) 작업": {
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "충돌위험 부분": ["작업 반경 통제선 설치 및 출입제한","리프트 상승·차량 이동 시 경고 및 상호 확인","돌출 공구·부재 정리정돈","협소·사각 구간 서행 및 확인","사고사례 안전교육 실시"],
    "감전(안전전압초과)": ["작업 전 전원선·플러그·피복 손상 여부 점검","누전차단기(ELB) 설치 및 작동 확인","접지형 콘센트·기기 접지 상태 확인","젖은 손·바닥에서 조작 금지 및 절연장갑 착용","손상 케이블 즉시 교체"],
    "고체(분진)": ["방진 마스크 착용 및 분진 흡입 방지","국소배기장치·집진기 설치","정기 청소 및 환기"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급","정기 청력 검사 실시"],
    "진동": ["방진 장갑 지급 및 작업 시간 제한","정기 건강검진(말초신경·혈관) 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "용접·열처리 작업": {
    "감전(안전전압초과)": ["용접기 자동전격방지기 설치·작동 확인","홀더·케이블 피복 손상 점검 및 교체","용접기 접지 및 누전차단기 작동 확인","젖은 바닥·습윤 환경 작업 금지, 절연장갑·건조복 착용","작업 전 절연 상태 점검"],
    "아크": ["활선 작업 회피 및 차단기 조작 시 보호구 착용","전기설비 정기 점검"],
    "화재/폭발 위험": ["화기작업 전 허가서 발행 및 가연물 제거·차폐","용접 방화포·불티받이 설치","작업 중·후 화재감시자 배치 및 잔불 확인","소화기·소화설비 인근 비치","밀폐공간 환기 및 가스농도 측정"],
    "가스": ["공기청정기 가동 및 주기적 환기","공기청정기 상태 정기 점검","외부기관 통한 정기적 공기질 측정·방제·점검","자연환기 가능한 창문 설치 또는 환기시설 운영","밀폐공간 작업 시 가스 농도 측정"],
    "증기": ["국소배기·강제환기 설비 운영","방독마스크·보안경 등 호흡보호구 착용","유기용제·화학물질 밀폐 보관 및 사용량 관리","MSDS 비치 및 취급요령 교육","작업장 화학물질 농도 정기 측정"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
    "화상": ["용접·절단 시 방염복·용접장갑·앞치마·발덮개 착용","고온 부재·설비 표면 접촉주의 표지 및 단열 처리","용접 방화포·불티받이 설치","작업 후 잔열 확인 및 자연냉각","응급처치 키트 비치 및 화상 응급조치 교육"],
  },
  "에어 공구 사용": {
    "끼임(감김)": ["장비 가동 전 방호장치·비상정지 작동 확인","정비·청소 시 전원 차단 및 LOTO 절차 준수","회전·구동부 방호덮개 설치","장갑·헐렁한 의복 말림 방지 및 착용 관리","작업 전 안전교육 및 끼임주의 표지 부착"],
    "위험한 표면(절단, 베임, 긁힘)": ["작업 시 절단 방지 장갑 착용","날카로운 부분 보호 캡·테이프 부착","공구 사용 전 점검 및 결함 시 즉시 교체","정기 안전교육 및 사고사례 공유"],
    "소음": ["휴게시간 부여(2시간 이내)","휴게시간 부여 빈도 점검 및 높이는 방안 검토","청력 보호구(귀마개·헤드폰) 지급"],
    "진동": ["방진 장갑 지급 및 작업 시간 제한","정기 건강검진(말초신경·혈관) 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "휠 밸런스·얼라인먼트": {
    "끼임(감김)": ["장비 가동 전 방호장치·비상정지 작동 확인","정비·청소 시 전원 차단 및 LOTO 절차 준수","회전·구동부 방호덮개 설치","장갑·헐렁한 의복 말림 방지 및 착용 관리","작업 전 안전교육 및 끼임주의 표지 부착"],
    "충돌위험 부분": ["작업 반경 통제선 설치 및 출입제한","리프트 상승·차량 이동 시 경고 및 상호 확인","돌출 공구·부재 정리정돈","협소·사각 구간 서행 및 확인","사고사례 안전교육 실시"],
    "감전(안전전압초과)": ["작업 전 전원선·플러그·피복 손상 여부 점검","누전차단기(ELB) 설치 및 작동 확인","접지형 콘센트·기기 접지 상태 확인","젖은 손·바닥에서 조작 금지 및 절연장갑 착용","손상 케이블 즉시 교체"],
    "중량물 취급작업": ["5kg 이상 물품 박스에 '중량물 취급주의' 표지 부착","이동대차·핸드카트 등 보조도구 사용","2인 1조 운반 또는 분할 운반","올바른 자세(허리 굽히지 않기) 교육","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "작업(조작)도구": ["공구 정기 점검 및 노후 도구 즉시 교체","용도에 맞는 적합한 도구 사용","공구 사용법 교육"],
  },
  "고압 세척기 사용 (물 세차)": {
    "저압 또는 고압상태": ["압력 측정 및 차폐 설비 운영","보호구 착용 및 작업절차 준수"],
    "감전(안전전압초과)": ["누전차단기(ELB) 설치 및 작동 확인","전원선·플러그 방수 커버 및 접지 확인","젖은 손·침수 구역에서 조작 금지","전원선 물고임·밟힘 방지 배선","손상 케이블 즉시 교체"],
  },
  "외부 거품 세차 및 스펀지·수건 작업 (물기 제거)": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["작업 전·후 통로 및 바닥 정리정돈, 장애물 제거","물기·오염물 즉시 제거 및 건조","미끄럼 방지 매트·논슬립 처리","'미끄럼주의' 표지 설치","작업구역 조도 75lux 이상 확보"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
    "반복작업": ["작업 중 규칙적 휴식 및 스트레칭 실시","작업 교대·순환으로 동일 근육 부담 분산","작업높이·동선 개선으로 무리한 동작 최소화","근골격계 부담작업 유해요인 조사 연1회 실시","근골격계 질환 예방 교육 연1회 실시"],
  },
  "화학물질(카샴푸, 휠 클리너, 코팅제 등) 취급": {
    "액체·미스트": ["보호구 착용 및 비산 방지 커튼·차폐 설치","정기 환기 및 미스트 회수 장치 운영"],
    "증기": ["국소배기·강제환기 설비 운영","방독마스크·보안경 등 호흡보호구 착용","유기용제·화학물질 밀폐 보관 및 사용량 관리","MSDS 비치 및 취급요령 교육","작업장 화학물질 농도 정기 측정"],
  },
  "차량 내부 진공 청소 및 매트 세척": {
    "고체(분진)": ["방진 마스크 착용 및 분진 흡입 방지","국소배기장치·집진기 설치","정기 청소 및 환기"],
    "불안정한 작업자세": ["작업 중 규칙적 스트레칭 및 자세 전환","작업발판·받침대로 작업높이 조정","무릎·허리 보호대 등 보조기구 지급","올바른 작업자세 교육 실시","근골격계 부담작업 유해요인 조사 연1회 실시"],
  },
  "세차 전후 차량 이동 및 주차": {
    "충돌위험 부분": ["작업자·차량 이동동선 분리 및 통제선 설치","유도자 배치 및 수신호 체계 운영","사각지대 반사경·경광등 설치","장비 후진경보·서행 운행","운전원·유도자 정기 안전교육 실시"],
  },
  "도보 이동": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["빙판·우천 구간 우회 및 주의 보행","미끄럼방지 신발 착용 안내","야간 보행 시 밝은 의류·반사 액세서리 착용","폭염·한파·강설 시 출퇴근 시간 유연 조정","대중교통 승하차·손잡이 이용 안전 안내"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "충돌위험 부분": ["교통법규 준수 및 방어운전 교육","과속·신호위반 금지, 이륜차·PM 안전모 착용 안내","음주·졸음 운전 금지 및 충분한 휴식","보행 중 스마트폰 사용 자제 안내","악천후 시 이동 안전 유의사항 안내"],
    "기후/고온/한랭": ["폭염·한파·강설 특보 시 출퇴근 시간 유연 조정","악천후 기상정보 사전 안내","혹서·혹한기 적정 복장·미끄럼방지 신발 안내","대중교통·도보 안전 유의사항 안내"],
  },
  "대중교통 이용": {
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["빙판·우천 구간 우회 및 주의 보행","미끄럼방지 신발 착용 안내","야간 보행 시 밝은 의류·반사 액세서리 착용","폭염·한파·강설 시 출퇴근 시간 유연 조정","대중교통 승하차·손잡이 이용 안전 안내"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "충돌위험 부분": ["안전교육을 통한 사고사례 안내","사업장 내 이동선 단순화","통로 폭 120cm 이상 확보","사각지대 반사경·경광등 설치","투명 출입문 안전 표시(스티커) 부착","출입문 자동 닫힘 속도 조절·완충 장치 설치","안전운전·방어운전 교육 (연 1회)","자전거·오토바이 헬멧 착용 안내","음주·졸음 운전 금지 캠페인"],
    "병원성 미생물·바이러스에 의한 감염": ["정기 소독·방역","손 위생·개인 보호구(마스크·장갑) 착용","건강검진 및 백신접종 권장"],
  },
  "자가용/오토바이 운전": {
    "충돌위험 부분": ["교통법규 준수 및 방어운전 교육","과속·신호위반 금지, 이륜차·PM 안전모 착용 안내","음주·졸음 운전 금지 및 충분한 휴식","보행 중 스마트폰 사용 자제 안내","악천후 시 이동 안전 유의사항 안내"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["빙판·우천 구간 우회 및 주의 보행","미끄럼방지 신발 착용 안내","야간 보행 시 밝은 의류·반사 액세서리 착용","폭염·한파·강설 시 출퇴근 시간 유연 조정","대중교통 승하차·손잡이 이용 안전 안내"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
  },
  "자전거/전동킥보드 등 개인형 이동장치 이용": {
    "충돌위험 부분": ["교통법규 준수 및 방어운전 교육","과속·신호위반 금지, 이륜차·PM 안전모 착용 안내","음주·졸음 운전 금지 및 충분한 휴식","보행 중 스마트폰 사용 자제 안내","악천후 시 이동 안전 유의사항 안내"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["빙판·우천 구간 우회 및 주의 보행","미끄럼방지 신발 착용 안내","야간 보행 시 밝은 의류·반사 액세서리 착용","폭염·한파·강설 시 출퇴근 시간 유연 조정","대중교통 승하차·손잡이 이용 안전 안내"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "근로자 실수(휴먼에러)": ["정기 안전교육","작업 절차서·체크리스트 비치","충분한 작업시간 확보 및 휴식","2인 1조 작업·상호 확인 체계"],
  },
  "사내 주차장 이동": {
    "충돌위험 부분": ["교통법규 준수 및 방어운전 교육","과속·신호위반 금지, 이륜차·PM 안전모 착용 안내","음주·졸음 운전 금지 및 충분한 휴식","보행 중 스마트폰 사용 자제 안내","악천후 시 이동 안전 유의사항 안내"],
    "넘어짐(미끄러짐, 걸림, 헛디딤)": ["빙판·우천 구간 우회 및 주의 보행","미끄럼방지 신발 착용 안내","야간 보행 시 밝은 의류·반사 액세서리 착용","폭염·한파·강설 시 출퇴근 시간 유연 조정","대중교통 승하차·손잡이 이용 안전 안내"],
    "추락위험 부분(개구부 등)": ["작업 전 안전대 착용 및 부착 점검","사다리·고소작업대 점검 및 안전 사용 교육","개구부 덮개 및 안전 표지 설치","2인 1조 작업 의무화"],
    "조명": ["통로 75lux 이상 유지","차광막·커튼 설치로 화면 반사광 차단","휴게실 100~200lux 유지","야간 작업 시 보조 조명 설치"],
  },
  "노후 멀티탭·콘센트 교체": {
    "감전(안전전압초과)": ["차단(LOTO) 후 검전 확인 절차 준수","젖은 손·바닥 작업 금지 및 절연장갑·절연화 착용","누전차단기 설치·작동 확인","작업 전 전기안전 교육 실시","미사용 콘센트 전체에 안전보호캡 설치","노출 충전부 절연덮개·안전커버 사용","접지형 콘센트 사용","정기 전기설비 점검"],
    "화재/폭발 위험": ["노후·먼지·물기 노출 멀티탭 정기 점검 및 교체","접지형·과부하 차단 기능 멀티탭 사용","콘센트 방진 커버 부착 및 습기 없는 곳 배치","사용 후·퇴실 시 스위치 차단","정기 전기설비 점검"],
  },
};

// ── 재해유형 ──
const ACCIDENT_TYPES = [
  "떨어짐","넘어짐","깔림·뒤집힘","부딪힘·접촉","끼임","맞음","무너짐",
  "불균형 및 무리한 동작","이상온도 접촉","화학물질 누출·접촉","산소결핍",
  "화재","폭발·파열","감전","폭력행위","절단·베임·찔림","빠짐·익사",
  "사업장내 교통사고","사업장외 교통사고","기타",
];

// ── 추정기준 3×3 ──
const RISK_POSSIBLE = ["상(3)", "중(2)", "하(1)"];
const RISK_SEVERITY = ["대(3)", "중(2)", "소(1)"];
const RISK_MATRIX = {
  "상(3)": { "대(3)": 9, "중(2)": 6, "소(1)": 3 },
  "중(2)": { "대(3)": 6, "중(2)": 4, "소(1)": 2 },
  "하(1)": { "대(3)": 3, "중(2)": 2, "소(1)": 1 },
};
function getRiskLevel(p, s) {
  const score = RISK_MATRIX[p]?.[s] || 0;
  if (score >= 6) return { score, label: "높음", color: "#dc2626", mgmt: "즉시 개선 필요" };
  if (score >= 3) return { score, label: "보통", color: "#d97706", mgmt: "개선" };
  if (score >= 1) return { score, label: "낮음", color: "#059669", mgmt: "현재 상태 유지" };
  return { score: 0, label: "-", color: "var(--fg-3)", mgmt: "" };
}

// ── 6단계 정의 ──
const RISK_STEPS = [
  { step: 1, icon: "file",       label: "표지",          desc: "위험성평가 기본 정보 및 표지",        color: "#1e5fcf", route: "risk-cover"    },
  { step: 2, icon: "home",       label: "사업장 정보",   desc: "사업장 기본 정보 입력",                color: "#0e7490", route: "risk-site"     },
  { step: 3, icon: "doc",        label: "위험성평가\n회의록", desc: "위험성평가 회의 내용 작성",        color: "#7c3aed", route: "risk-meeting"  },
  { step: 4, icon: "alert",      label: "위험성평가표",  desc: "공정별 유해위험요인 평가 작성",        color: "#dc2626", route: "risk-table"    },
  { step: 5, icon: "image",      label: "개선결과\n사진대지", desc: "개선 조치 완료 및 현장 사진 첨부", color: "#16a34a", route: "risk-photos"   },
  { step: 6, icon: "graduation", label: "결과 전파교육", desc: "위험성평가 결과 전파교육 기록",        color: "#d97706", route: "risk-training" },
];

// ── 공통 스타일 ──
const RISK_STYLE = `
  /* ── A4 인쇄 최적화 ── */
  @page {
    size: A4;
    margin: 15mm;
  }
  @media print {
    /* 1) 페이지 기본 리셋 */
    html, body {
      width: 100% !important;
      max-width: none !important;
      min-width: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #fff !important;
      color: #000 !important;
      font-size: 11pt !important;
      line-height: 1.45 !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    /* 2) 화면용 레이아웃(사이드바·헤더·content 등)의 너비 제한 해제 */
    body * { visibility: hidden; }
    .risk-print-area, .risk-print-area * { visibility: visible; }
    .content, .content > *, main, #root, .app, .app-main, .layout, .layout-main {
      max-width: none !important;
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      background: transparent !important;
      box-shadow: none !important;
      border: none !important;
    }

    /* 3) 인쇄 영역을 페이지 너비에 꽉 차게 */
    .risk-print-area {
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      width: 100% !important;
      max-width: none !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #fff !important;
      box-shadow: none !important;
      border: none !important;
      border-radius: 0 !important;
      font-size: 11pt !important;
      color: #000 !important;
    }

    /* 3-1) 표지(cover)는 A4 한 페이지 세로를 꽉 채움
       top:0 + bottom:0 으로 인쇄 가능 영역 전체를 차지하게 함
       (인라인 height: 1300px이 무시되도록 height: auto + 위/아래 고정) */
    html, body { height: 100% !important; }
    .risk-print-area.cover-page {
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: auto !important;
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      display: flex !important;
      flex-direction: column !important;
      page-break-after: always;
      border: 1.5px solid #000 !important;
      padding: 15mm 18mm !important;
      box-sizing: border-box !important;
      overflow: hidden !important;
      background: #fff !important;
    }
    .risk-print-area.cover-page .cover-flex-spacer { display: block !important; }
    /* 결재표의 모든 셀 테두리 인쇄 시에도 확실히 표시 */
    .risk-print-area.cover-page table { border-collapse: collapse !important; table-layout: fixed !important; }
    .risk-print-area.cover-page table td,
    .risk-print-area.cover-page table th {
      border: 1px solid #555 !important;
    }

    /* 3-2) 일반 서류(cover-page 제외)는 A4 세로 양식에 넓직하게
       @page margin: 15mm만 적용하여 페이지 전체 활용 */
    .risk-print-area:not(.cover-page) {
      width: 100% !important;
      max-width: none !important;
      padding: 0 !important;
      box-sizing: border-box !important;
    }
    /* 일반 서류의 표는 항상 페이지 폭을 꽉 채우게 */
    .risk-print-area:not(.cover-page) table {
      width: 100% !important;
      table-layout: auto;
    }

    /* 4) 인쇄 영역 내부의 박스 장식 제거 */
    .risk-print-area .risk-form-card,
    .risk-print-area > div,
    .risk-print-area > section {
      box-shadow: none !important;
      background: #fff !important;
    }

    /* 5) 표·입력칸 가독성 향상 */
    .risk-print-area table {
      width: 100% !important;
      border-collapse: collapse !important;
      page-break-inside: auto;
    }
    .risk-print-area tr { page-break-inside: avoid; page-break-after: auto; }
    /* 회의내용처럼 길어질 수 있는 행은 페이지 넘김 허용(경계에서 잘림 방지) */
    .risk-print-area tr.meeting-content-row { page-break-inside: auto !important; }
    .risk-print-area thead { display: table-header-group; }
    /* 일반 페이지: 표/입력칸 폰트 표준화 (cover-page 제외) */
    .risk-print-area:not(.cover-page) th,
    .risk-print-area:not(.cover-page) td {
      font-size: 10.5pt !important;
      color: #000 !important;
    }
    .risk-print-area:not(.cover-page) input,
    .risk-print-area:not(.cover-page) textarea,
    .risk-print-area:not(.cover-page) select {
      font-size: 11pt !important;
      color: #000 !important;
    }
    /* 모든 인쇄 입력란 공통: 테두리/배경 제거 */
    .risk-print-area input,
    .risk-print-area textarea,
    .risk-print-area select {
      color: #000 !important;
      background: transparent !important;
      border: none !important;
      outline: none !important;
      -webkit-appearance: none;
      appearance: none;
    }
    /* 인쇄 시 textarea 스크롤바·리사이즈 핸들 제거 + 내용 모두 표시 */
    .risk-print-area textarea {
      overflow: hidden !important;
      overflow-y: hidden !important;
      overflow-x: hidden !important;
      resize: none !important;
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      white-space: pre-wrap !important;
      word-wrap: break-word !important;
      scrollbar-width: none !important;        /* Firefox */
      -ms-overflow-style: none !important;     /* IE/Edge */
    }
    .risk-print-area textarea::-webkit-scrollbar {
      display: none !important;                /* Chrome/Safari */
      width: 0 !important;
      height: 0 !important;
    }
    /* 인쇄 시 모든 스크롤 컨테이너의 스크롤바 제거 + 내용 전부 표시 */
    .risk-print-area, .risk-print-area * {
      overflow: visible !important;
      scrollbar-width: none !important;
      -ms-overflow-style: none !important;
    }
    .risk-print-area::-webkit-scrollbar,
    .risk-print-area *::-webkit-scrollbar {
      display: none !important;
      width: 0 !important;
      height: 0 !important;
    }

    /* 6) 제목 폰트는 인라인 스타일을 그대로 사용 (강제 사이즈 제거)
       cover-page 외 페이지에서도 화면=인쇄 동일 크기 유지 */

    /* 7) 화면 전용 요소 숨김 */
    .no-print { display: none !important; }
    .cover-edit-only { display: none !important; }

    /* 7-0a) 인쇄 전용 요소 표시 (화면에선 숨겨져 있던 요소) */
    .print-only { display: block !important; }
    .print-only-inline { display: inline !important; }

    /* 7-0) placeholder(회색 예시 문구) 인쇄 시 숨김 */
    .risk-print-area input::placeholder,
    .risk-print-area textarea::placeholder,
    .risk-print-area select::placeholder {
      color: transparent !important;
      opacity: 0 !important;
    }
    .risk-print-area input::-webkit-input-placeholder,
    .risk-print-area textarea::-webkit-input-placeholder { color: transparent !important; opacity: 0 !important; }
    .risk-print-area input::-moz-placeholder,
    .risk-print-area textarea::-moz-placeholder { color: transparent !important; opacity: 0 !important; }
    .risk-print-area input:-ms-input-placeholder,
    .risk-print-area textarea:-ms-input-placeholder { color: transparent !important; opacity: 0 !important; }

    /* 7-1) 날짜·시간 입력란의 달력 아이콘 인쇄 시 숨김 */
    input[type="date" min="1920-01-01" max="2100-12-31"]::-webkit-calendar-picker-indicator,
    input[type="datetime-local"]::-webkit-calendar-picker-indicator,
    input[type="time"]::-webkit-calendar-picker-indicator,
    input[type="month"]::-webkit-calendar-picker-indicator,
    input[type="week"]::-webkit-calendar-picker-indicator {
      display: none !important;
      -webkit-appearance: none !important;
      appearance: none !important;
      opacity: 0 !important;
      width: 0 !important;
      padding: 0 !important;
    }
    input[type="date" min="1920-01-01" max="2100-12-31"],
    input[type="datetime-local"],
    input[type="time"],
    input[type="month"],
    input[type="week"] {
      -webkit-appearance: none !important;
      appearance: none !important;
    }

    /* 8) 페이지 단위 분리 */
    .page-break { page-break-before: always; }

    /* 9) 사업장정보 서식: 인쇄 시 섹션 간격을 약간 줄여 공정 4개까지 한 페이지에 수용
       (개별출력·전체출력 동일 적용 — 글자 크기는 그대로, 표 사이 여백만 28→16) */
    .site-info-area h2 { margin-bottom: 14px !important; }
    .site-info-area table { margin-bottom: 16px !important; }
  }
  /* 인쇄 전용(화면에선 숨김) — @media print 블록에서 표시됨 */
  .print-only, .print-only-inline { display: none; }
  .risk-form-card { background: var(--card-bg); border: 1px solid var(--line); border-radius: 12px; padding: 26px 28px; max-width: 900px; }
  .risk-fl { font-size: 12px; font-weight: 600; color: var(--fg-2); margin-bottom: 5px; }
  .risk-r2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 14px; }
  .risk-r3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; margin-bottom: 14px; }
  .risk-sec { font-size: 13px; font-weight: 700; color: var(--fg-1); margin: 20px 0 11px; padding-bottom: 7px; border-bottom: 1px solid var(--line); }
  .risk-back-btn { background: none; border: 1px solid var(--line); border-radius: 8px; padding: 6px 12px; cursor: pointer; display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--fg-2); }
  .risk-back-btn:hover { background: var(--bg-sunk); }
  .risk-step-badge { width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; color: #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.18); flex-shrink: 0; }
  /* 인쇄(PDF) 시: textarea/select 숨기고 tx-mirror div로 전체 텍스트 표시 */
  .risk-table-area .tx-mirror { display: none; }
  @media print {
    .risk-table-area textarea { display: none !important; }
    .risk-table-area select.sel-mirror { display: none !important; } /* 예상재해 등 긴 텍스트 select — 한 줄 잘림 방지 */
    .risk-table-area .tx-mirror { display: block !important; white-space: pre-wrap; font-family: inherit; font-size: 11px; line-height: 1.4; word-break: break-word; width: 100%; padding: 0; text-align: center; }
  }
`;

// ── 날짜 → "(요일)" 병기 유틸 (YYYY-MM-DD → "(월)") ──
const WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"];
const weekdayKo = (dateStr) => {
  if (!dateStr) return "";
  const parts = String(dateStr).slice(0, 10).split("-").map(Number);
  if (parts.length < 3 || parts.some(isNaN)) return "";
  const d = new Date(parts[0], parts[1] - 1, parts[2]); // 로컬 기준(시간대 오차 방지)
  if (isNaN(d.getTime())) return "";
  return `(${WEEKDAY_KO[d.getDay()]})`;
};

// ── 저장/불러오기 유틸 (localStorage + 계정별 서버 동기화) ──
// 계정으로 로그인하면 어느 기기에서든 같은 데이터가 보이도록, 아래 '동기화 대상' 키는
// 저장 시 서버(risk_store)에도 write-through 하고, 로그인 시 서버→로컬로 하이드레이션한다.
// 위험성평가는 '조직 전체 공유' 저장소를 사용한다. 관리자가 만든 평가를 사업장 계정에서도
// 볼 수 있도록(본부/사업장 단위 연동) 모든 계정이 같은 공유 오너로 read/write 한다.
// (누가 무엇을 보는지는 목록 화면에서 권한별로 필터링한다.)
const RISK_SHARED_OWNER = "org_shared_v1";
let RISK_OWNER = RISK_SHARED_OWNER;
let RISK_USER_ID = "";   // 레거시(계정별) 데이터 이관용으로만 기록
try { const _u = JSON.parse(localStorage.getItem("wv_user") || "null"); RISK_USER_ID = _u && _u.id != null ? String(_u.id) : ""; } catch (e) {}
window.__setRiskOwner = (id) => { RISK_USER_ID = id != null ? String(id) : ""; };  // 공유 오너 고정, 레거시 id만 기록
// 서버 동기화 대상 키 판별 (evalContext=현재 선택 상태는 기기별 로컬 유지 → 공유 제외)
const isSyncedRiskKey = (k) => !!k && (
  k === "wv_risk_evalList" || k === "wv_risk_pending_approvals" ||
  k === "wv_risk_deletedEvals" || k === "wv_risk_undeletedEvals" ||
  /^wv_risk_(cover|site|meeting|photos|training|mtgphotos)_/.test(k) || /^wv_risk_table_/.test(k)
);
// 저장이 실패했는데 아무 말도 안 하면, 사용자는 '저장됐겠지' 하고 떠났다가 자료가 없어진 줄 안다.
//   그래서 실패하면 화면 아래에 한국어로 알린다(같은 말이 반복해서 쌓이지 않게 한 번만).
let RISK_SAVE_WARNED = 0;
const riskWarnSaveFailed = (why) => {
  const now = Date.now();
  // '열람 전용'은 계속 알려야 한다(연달아 저장하면 두 번째부터 경고가 사라지면 안 됨)
  if (why !== "readonly" && now - RISK_SAVE_WARNED < 20000) return;   // 그 밖 사유는 20초에 한 번만
  RISK_SAVE_WARNED = now;
  try { window.dispatchEvent(new CustomEvent("wv-risk-save-failed", { detail: why || "" })); } catch (e) {}
};
// ── 아직 서버에 올라가지 않은 내용 지키기 ──
//   예전에는 서버 저장이 실패해도 표시가 없어서, 새로 고치면 서버의 옛 내용이 이 기기의 새 내용을 덮었다.
//   RISK_UNSENT : { "계정|키": { t, at, base } } 저장할 때 남기고 서버가 받았다고 답하면 지운다.
//                 base = 고치기 전 내용의 지문. 서버 값이 base 와 같으면 그사이 아무도 고치지 않은 것이다.
//   RISK_KEPT   : [{ id, uid, k, at, base }] 자리를 비켜 따로 보관한 내용(본문은 RISK_KEPT_BODY + id).
//                 다른 사람도 고쳐서 하나를 골라야 하거나, 같은 PC를 쓰는 다른 계정이 올리지 못한 것.
//   ⚠ 이 이름들은 wv_risk_ 로 시작하면 안 된다(서버 동기화 대상 이름과 겹치지 않게).
const RISK_UNSENT = "wvr_unsent_v1", RISK_KEPT = "wvr_kept_v1", RISK_KEPT_BODY = "wvr_kept_body_";
const RISK_TOUCHED = {};   // 이 창에서 마지막으로 저장한 시각(서버 내용을 받는 도중 저장한 것을 덮지 않으려고)
const riskHash = (str) => {
  if (str == null) return "";
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return str.length + ":" + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
};
const riskReadJson = (key, empty) => { try { return JSON.parse(localStorage.getItem(key)) || empty; } catch (e) { return empty; } };
const riskWriteJson = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch (e) { return false; } };
// 목록형 자료(평가 목록·결재 대기)는 통째로 비교하지 않고 항목별로 비교한다
const RISK_LIST_ID = { wv_risk_evalList: "evalId", wv_risk_pending_approvals: "id" };
const riskListHashes = (key, raw) => {
  const out = {};
  try { (JSON.parse(raw) || []).forEach(e => { if (e && e[RISK_LIST_ID[key]] != null) out[e[RISK_LIST_ID[key]]] = riskHash(JSON.stringify(e)); }); } catch (e) {}
  return out;
};
// 표시 이름. 목록형은 여러 사람이 함께 쓰는 자료라 계정과 상관없이 하나로 두고, 다음에 로그인한 사람이 이어서 올린다
const riskMarkId = (key, uid) => (RISK_LIST_ID[key] ? "*" : uid) + "|" + key;
const RISK_NOMARK = new Set();   // 저장 공간이 없어 표시를 못 남긴 것(전송까지 실패하면 '기기에 남아 있다'고 하면 안 됨)
const RISK_NOFIT = new Set();    // 저장 공간이 없어 서버 내용을 이 기기에 다 못 받은 것(그대로 저장하면 서버 내용을 덮는다)
const riskStopFull = () => {
  try { window.alert("이 브라우저의 저장 공간이 가득 차서 저장하지 않았습니다.\n지금 저장하면 서버에 있는 내용이나 다른 사람이 쓴 내용을 덮을 수 있습니다.\n지금 쓴 내용은 저장되지 않았으니 화면을 닫기 전에 따로 적어 두고, 다른 컴퓨터에서 작성해 주세요."); } catch (e) {}
  throw new Error("저장 공간이 부족해 저장하지 않았습니다.");
};
// 서버에는 있는데 이 기기에는 못 담은 자료 이름. 다른 창이나 새로 고친 창도 알 수 있게 브라우저에 적어 둔다
const RISK_EMPTIED = "wvr_emptied_v1";
const riskGuardFit = (key) => { if (RISK_NOFIT.has(key) || (localStorage.getItem(key) == null && riskReadJson(RISK_EMPTIED, []).includes(key))) riskStopFull(); };
// 같은 자료의 저장·삭제는 순서대로 하나씩 보낸다(먼저 보낸 것이 늦게 도착해 새 내용을 덮는 것을 막음)
const RISK_CHAIN = {};
// 응답이 없으면 70초 뒤 끊고 다음 것을 보낸다(서버 한도 60초보다 길어야 처리 중인 옛 저장이 나중에 끼어들지 않는다)
const riskInOrder = (key, send) => {
  const p = (RISK_CHAIN[key] || Promise.resolve()).then(() => {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 70000);
    return send(ac.signal).finally(() => clearTimeout(timer));
  });
  RISK_CHAIN[key] = p.catch(() => {});
  return p;
};
const riskIsStampKey = (key) => key === "wv_risk_deletedEvals" || key === "wv_risk_undeletedEvals";   // 늘 합쳐지므로 표시가 필요 없다
// 저장 직전에 부른다. 이미 표시가 있으면 처음 base 를 유지한다(서버가 아는 마지막 내용이 기준이므로)
const riskMarkUnsent = (key) => {
  RISK_TOUCHED[key] = Date.now();
  if (!isSyncedRiskKey(key) || riskIsStampKey(key)) return "";
  if (!riskShelveOthers(key)) riskStopFull();   // 다른 계정이 못 올린 내용을 덮기 전에 따로 보관
  const all = riskReadJson(RISK_UNSENT, {}), id = riskMarkId(key, RISK_USER_ID);
  const t = Date.now() + "-" + Math.random().toString(36).slice(2, 7);
  let prev = null; try { prev = localStorage.getItem(key); } catch (e) {}
  const base = all[id] ? all[id].base : (RISK_LIST_ID[key] ? riskListHashes(key, prev) : riskHash(prev));
  // sent = 보냈지만 답을 아직 못 받은 내 글의 지문. 새로 고쳤을 때 서버 값이 이것이면 남이 고친 것이 아니다
  const old = all[id], sent = old && !RISK_LIST_ID[key] ? [...(old.sent || []), riskHash(prev)].slice(-5) : [];
  // by = 바꾼 계정(목록형은 여러 계정이 이어서 바꾸면 "mix")
  all[id] = { t, at: new Date().toISOString(), base, sent, by: old && old.by !== RISK_USER_ID ? "mix" : RISK_USER_ID };
  if (riskWriteJson(RISK_UNSENT, all)) RISK_NOMARK.delete(key); else RISK_NOMARK.add(key);
  return t;
};
// 서버가 받았다고 답했을 때 부른다. 그사이 또 저장했으면(t 가 다름) 표시는 두고 기준만 옮긴다
const riskMarkSent = (key, t, value) => {
  const all = riskReadJson(RISK_UNSENT, {}), id = riskMarkId(key, RISK_USER_ID);
  if (!all[id]) return;
  if (all[id].t === t) delete all[id];
  else all[id].base = RISK_LIST_ID[key] ? riskListHashes(key, value) : riskHash(value);
  riskWriteJson(RISK_UNSENT, all);
};
const riskDropUnsent = (test) => {
  const all = riskReadJson(RISK_UNSENT, {}); let hit = false;
  Object.keys(all).forEach(id => { if (test(id.slice(id.indexOf("|") + 1), id.slice(0, id.indexOf("|")))) { delete all[id]; hit = true; } });
  if (hit) riskWriteJson(RISK_UNSENT, all);
};
const riskKeep = (uid, key, body, at, base, before) => {
  const list = riskReadJson(RISK_KEPT, []);
  if (list.some(x => x.uid === uid && x.k === key && riskHash(localStorage.getItem(RISK_KEPT_BODY + x.id)) === riskHash(body))) return true;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  try { localStorage.setItem(RISK_KEPT_BODY + id, body); } catch (e) { return false; }
  if (riskWriteJson(RISK_KEPT, [...list, { id, uid, k: key, at, base, before: !!before }])) return true;
  try { localStorage.removeItem(RISK_KEPT_BODY + id); } catch (e) {}
  return false;
};
const riskUnkeep = (test) => {
  const list = riskReadJson(RISK_KEPT, []), gone = list.filter(test);
  if (!gone.length) return;
  riskWriteJson(RISK_KEPT, list.filter(x => !gone.includes(x)));
  gone.forEach(x => { try { localStorage.removeItem(RISK_KEPT_BODY + x.id); } catch (e) {} });
};
// 이 자리에 다른 계정이 못 올린 내용이 있으면 그 계정 이름으로 보관한다. 보관할 자리가 없으면 false
const riskShelveOthers = (key) => {
  if (RISK_LIST_ID[key] || riskIsStampKey(key)) return true;
  const all = riskReadJson(RISK_UNSENT, {});
  let body = null; try { body = localStorage.getItem(key); } catch (e) {}
  let ok = true;
  Object.keys(all).forEach(id => {
    const who = id.slice(0, id.indexOf("|"));
    if (id.slice(id.indexOf("|") + 1) !== key || who === RISK_USER_ID) return;
    if (body == null || riskHash(body) === all[id].base || riskKeep(who, key, body, all[id].at, all[id].base)) riskDropUnsent((x, u) => x === key && u === who);
    else ok = false;
  });
  return ok;
};
const riskKeptMine = () => riskReadJson(RISK_KEPT, []).filter(x => x.uid === RISK_USER_ID);
let RISK_TOMB_SENT = Promise.resolve();   // 마지막 삭제·되살림 기록 전송
// quiet403: 로그인 직후 자동 동기화에서만 씀. 이 기기에 남은 다른 팀의 옛 자료가 거절되는 것은 정상이라 경고하지 않는다.
const riskPushServer = (key, value, quiet403, mark) => {
  if (!RISK_OWNER || !isSyncedRiskKey(key)) return Promise.resolve(false);
  try {
    const send = (signal) => fetch("/api/risk-store", { signal, method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ owner: RISK_OWNER, key, value }) });
    // 목록은 삭제·되살림 기록이 서버에 먼저 들어간 뒤 보낸다. 서버는 삭제 기록이 있는 평가만 목록에서 빼기 때문.
    let req;
    if (key === "wv_risk_deletedEvals" || key === "wv_risk_undeletedEvals") { req = RISK_TOMB_SENT.then(() => riskInOrder(key, send)); RISK_TOMB_SENT = req.catch(() => {}); }
    else req = key === "wv_risk_evalList" ? RISK_TOMB_SENT.then(() => riskInOrder(key, send)) : riskInOrder(key, send);
    return req.then(r => { if (r.ok) riskMarkSent(key, mark, value); if (!r.ok && !(quiet403 && r.status === 403)) riskWarnSaveFailed(RISK_NOMARK.has(key) ? "full" : r.status === 401 ? "login" : r.status === 403 ? (riskIsReadOnly() ? "readonly" : "scope") : "server"); return r.ok; })
      .catch(() => { riskWarnSaveFailed(RISK_NOMARK.has(key) ? "full" : "network"); return false; });
  } catch (e) { riskWarnSaveFailed("network"); return Promise.resolve(false); }
};
// 보기 전용 계정(열람 전용·임원)은 서버 저장이 막혀 있다.
//   ⚠ 로컬에만 저장되면 그 브라우저에서는 저장된 것처럼 보이지만 아무도 못 본다.
//     그래서 저장을 **아예 하지 않고 중단**한다. 중단해야 뒤따르는 '저장 완료' 표시도 뜨지 않는다.
const RISK_READONLY_ROLES = ["viewer", "exec"];
const riskIsReadOnly = () => {
  try { const u = JSON.parse(localStorage.getItem("wv_user") || "null"); return !!u && RISK_READONLY_ROLES.includes(u.role); }
  catch (e) { return false; }
};
// 저장 전에 부른다. 보기 전용 계정과, 시스템 관리자가 아닌 사람이 연 표준 자료는 여기서 멈춘다
const riskGuardWrite = (key) => {
  if (riskIsReadOnly()) {
    try { window.alert("이 계정은 보기 전용입니다. 위험성평가는 저장할 수 없습니다.\n작성 권한이 있는 계정으로 로그인해 주세요."); } catch (e) {}
    throw new Error("보기 전용 계정이라 저장하지 않았습니다.");
  }
  if (riskIsLockedTemplate(riskEvalIdOfKey(key))) {
    try { window.alert("표준 위험성평가 자료는 보기만 할 수 있습니다. 저장하지 않았습니다.\n우리 사업장 평가를 쓰려면 '최초 위험성평가' 목록에서 새로 만들거나 '우리 사업장으로 가져오기'를 눌러 주세요."); } catch (e) {}
    throw new Error("표준 자료라 저장하지 않았습니다.");
  }
};
const riskEvalIdOfKey = (k) => {
  const m = k.match(/^wv_risk_(?:cover|site|meeting|photos|training)_(.+)$/) || k.match(/^wv_risk_mtgphotos_(?:meeting|training)_(.+)$/) || k.match(/^wv_risk_table_(.+)_([^_]+)$/);
  return m ? m[1] : "";
};
const RISK_TPL_ROLES = ["admin"];   // 표준 자료를 고치고 지정·해제하는 사람. 서버(riskEvalWritable)와 같은 기준
const riskIsLockedTemplate = (evalId) => {
  if (!evalId) return false;
  try { const u = JSON.parse(localStorage.getItem("wv_user") || "null"); if (u && RISK_TPL_ROLES.includes(u.role)) return false; } catch (e) {}
  const e = getEvalList().find(x => x && x.evalId === evalId);
  return !!(e && e.isTemplate);
};
const riskSave = (key, data) => {
  riskGuardWrite(key);
  riskGuardFit(key);
  const json = JSON.stringify(data);
  const mark = riskMarkUnsent(key);   // 내용을 바꾸기 전에 먼저 표시한다
  try { localStorage.setItem(key, json); } catch (e) { riskWarnSaveFailed("full"); }
  riskPushServer(key, json, false, mark);
  try { window.dispatchEvent(new CustomEvent("wv-risk-changed", { detail: key })); } catch (e) {}
};
const riskLoad = (key) => {
  try { const d = localStorage.getItem(key); return d ? JSON.parse(d) : null; } catch { return null; }
};
const riskRemove = (key) => {
  RISK_TOUCHED[key] = Date.now(); RISK_NOFIT.delete(key);
  const emptied = riskReadJson(RISK_EMPTIED, []); if (emptied.includes(key)) riskWriteJson(RISK_EMPTIED, emptied.filter(k => k !== key));
  riskDropUnsent(k => k === key); riskUnkeep(x => x.k === key);
  try { localStorage.removeItem(key); } catch(e) {}
  if (RISK_OWNER && isSyncedRiskKey(key)) {
    riskInOrder(key, (signal) => fetch("/api/risk-store", { signal, method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ owner: RISK_OWNER, key }) })).catch(() => {});
  }
  try { window.dispatchEvent(new CustomEvent("wv-risk-changed", { detail: key })); } catch (e) {}
};
// 서버 저장 결과를 확인하는 버전(사진 등 용량 큰 저장의 성공/실패 판별용)
const riskPushServerChecked = async (key, value) => {
  if (!RISK_OWNER || !isSyncedRiskKey(key)) return { ok: false, skipped: true };
  try {
    const r = await riskInOrder(key, (signal) => fetch("/api/risk-store", { signal, method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ owner: RISK_OWNER, key, value }) }));
    return { ok: r.ok, status: r.status };
  } catch (e) { return { ok: false, error: e.message }; }
};
const riskSaveChecked = async (key, data) => {
  riskGuardWrite(key);
  riskGuardFit(key);
  const json = JSON.stringify(data);
  const mark = riskMarkUnsent(key);
  let local = true;
  try { localStorage.setItem(key, json); } catch (e) { local = false; }
  const res = { ...(await riskPushServerChecked(key, json)), local };
  if (res.ok) riskMarkSent(key, mark, json);
  if (res.ok && !local) RISK_NOFIT.add(key);   // 이 기기에는 옛 사진이 남아 있으므로, 이어서 저장해 새 사진을 덮지 않게 막는다
  return res;
};
// 이미지 업로드 시 자동 리사이즈+압축 → base64 용량 대폭 감소(서버 동기화 실패/용량초과 방지)
const compressImageFile = (file, maxDim = 1600, quality = 0.72) => new Promise((resolve, reject) => {
  if (!file || !file.type || !file.type.startsWith("image/")) { reject(new Error("이미지 파일이 아닙니다")); return; }
  const reader = new FileReader();
  reader.onload = (ev) => {
    const dataUrl = ev.target.result;
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) { h = Math.round(h * maxDim / w); w = maxDim; }
          else { w = Math.round(w * maxDim / h); h = maxDim; }
        }
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const cx = canvas.getContext("2d");
        cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h);   // 투명(PNG) 배경 → 흰색
        cx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL("image/jpeg", quality);
        // 압축 결과가 원본보다 크면(작은 이미지 등) 원본 유지
        resolve(out && out.length < dataUrl.length ? out : dataUrl);
      } catch (e) { resolve(dataUrl); }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  };
  reader.onerror = reject;
  reader.readAsDataURL(file);
});
// 로그인 후 서버 → 로컬 하이드레이션. 서버에 데이터가 있으면 로컬 동기화키를 서버 기준으로 재구성,
// 비어있으면(계정 첫 사용) 현재 로컬 데이터를 서버로 초기 업로드.
window.__hydrateRiskStore = async (userId) => {
  RISK_OWNER = RISK_SHARED_OWNER;
  if (userId != null) RISK_USER_ID = String(userId);
  const uid = RISK_USER_ID, startedAt = Date.now();
  const legacyOwner = userId != null ? String(userId) : RISK_USER_ID;
  // 못 읽으면 null. '비어 있음'과 구별해야 한다(예전에는 못 읽어도 빈 것으로 보고 이 기기의 옛 내용을 서버에 올렸다)
  const fetchOwner = async (o, tries) => {
    for (let i = 0; i < tries; i++) {
      if (i) await new Promise(ok => setTimeout(ok, 1500));
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 30000);
      try {
        const r = await fetch("/api/risk-store?owner=" + encodeURIComponent(o), { signal: ac.signal });
        if (r.status === 401) return undefined;   // 로그인이 풀림: 로그인 화면으로 넘어가므로 따로 알리지 않는다
        if (r.ok) { const d = await r.json(); if (d && Array.isArray(d.items)) return d.items; }
      } catch (e) {} finally { clearTimeout(timer); }
    }
    return null;
  };
  const parseList = (v) => { try { return JSON.parse(v) || []; } catch { return []; } };
  try {
    // 공유 저장소 + (이관용) 레거시 계정별 저장소 로드
    const sharedItems = await fetchOwner(RISK_SHARED_OWNER, 1);   // 다시 시도는 공용 fetch 가 한다
    if (!sharedItems) { if (sharedItems === null) riskWarnSaveFailed("load"); return false; }   // 이 기기의 내용은 건드리지 않는다
    const legacyItems = ((legacyOwner && legacyOwner !== RISK_SHARED_OWNER) ? await fetchOwner(legacyOwner, 1) : []) || [];
    if (uid !== RISK_USER_ID) return false;   // 받는 사이 다른 계정으로 바뀜
    // 병합: 공유 우선, 레거시는 보조. evalList는 evalId 기준 합집합.
    const merged = {};
    legacyItems.forEach(it => { merged[it.k] = it.v; });
    sharedItems.forEach(it => { merged[it.k] = it.v; });
    const legacyList = legacyItems.find(it => it.k === "wv_risk_evalList");
    if (legacyList) legacyList.v = JSON.stringify(parseList(legacyList.v).map(e => (e && e.evalId && !e.ownerUid ? { ...e, ownerUid: uid } : e)));   // 예전 개인 저장소에 있던 것은 본인이 쓴 것
    const sharedList = sharedItems.find(it => it.k === "wv_risk_evalList");
    if (legacyList || sharedList) {
      const map = new Map();
      [...parseList(legacyList && legacyList.v), ...parseList(sharedList && sharedList.v)].forEach(e => {
        if (e && e.evalId) map.set(e.evalId, { ...(map.get(e.evalId) || {}), ...e });
      });
      merged["wv_risk_evalList"] = JSON.stringify([...map.values()]);
    }
    // ⚠️ 자료 유실 방지(안전장치): 로컬을 '지우고 서버로 교체'하지 않는다.
    //    서버(merged)와 로컬을 합쳐, 어느 한쪽에만 있어도 보존한다.
    //    - evalList: evalId 합집합(양쪽 모두 보존, 중복은 필드 병합)
    //    - 그 외 단계/표: 서버 우선. 단, 이 기기에서 저장했지만 서버가 받지 못한 것(RISK_UNSENT)은 지킨다.
    //    로컬에만 있는 자료는 서버로 올려 다른 기기에서도 보이게 한다.
    const localMap = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isSyncedRiskKey(k)) { try { localMap[k] = localStorage.getItem(k); } catch (e) {} } }
    // 이 계정이 따로 보관해 둔 내용 중, 그사이 서버 내용이 바뀌지 않은 것은 제자리로 돌린다
    const unsent = riskReadJson(RISK_UNSENT, {});
    riskKeptMine().filter(x => x.base).forEach(x => {
      let body = null; try { body = localStorage.getItem(RISK_KEPT_BODY + x.id); } catch (e) {}
      const sv = merged[x.k];
      if (body == null || body === sv) { riskUnkeep(y => y.id === x.id); return; }
      if (unsent[uid + "|" + x.k] || !riskShelveOthers(x.k)) return;
      Object.keys(unsent).forEach(id => { if (id !== uid + "|" + x.k && id.slice(id.indexOf("|") + 1) === x.k) { delete unsent[id]; if (localMap[x.k] !== sv) delete localMap[x.k]; } });
      if ((sv != null && riskHash(sv) !== x.base)) return;   // 서버도 바뀜: 화면에서 고르게 둔다
      if (sv == null && localMap[x.k] != null && localMap[x.k] !== body) return;
      unsent[uid + "|" + x.k] = { t: "kept", at: x.at, base: x.base };
      if (!riskWriteJson(RISK_UNSENT, unsent)) { delete unsent[uid + "|" + x.k]; return; }
      try { localStorage.setItem(x.k, body); } catch (e) { return; }
      localMap[x.k] = body;
      riskUnkeep(y => y.id === x.id);
    });
    // 서버 값(sv)과 이 기기 값(lv)이 다를 때 무엇을 쓸지 정한다. 버리는 쪽이 '아직 안 올라간 내용'이면 먼저 따로 보관한다.
    const holdLocal = new Set();   // 보관할 자리가 없어 이 기기에 그대로 둔 것(서버에도 올리지 않는다)
    const pickStep = (k, sv, lv) => {
      if (sv === lv) { riskDropUnsent(x => x === k); return sv; }
      const h = riskHash(lv), owners = Object.keys(unsent).filter(id => id.slice(id.indexOf("|") + 1) === k);
      let win = sv;
      owners.forEach(id => {
        const who = id.slice(0, id.indexOf("|")), m = unsent[id];
        if (h === m.base) { riskDropUnsent((x, u) => x === k && u === who); return; }        // 기기 내용이 옛것 그대로(저장 공간 부족 등)
        if (who === uid && (riskHash(sv) === m.base || (m.sent || []).includes(riskHash(sv)))) { win = lv; return; }                     // 서버는 그대로: 내 것을 다시 올린다
        if (riskKeep(who, k, lv, m.at, m.base)) riskDropUnsent((x, u) => x === k && u === who);   // 서버도 바뀜, 또는 다른 계정 것
        else { win = lv; holdLocal.add(k); riskWarnSaveFailed("full"); }                                         // 보관할 자리가 없으면 덮지 않는다
      });
      return win;
    };
    // 목록: 이 계정이 바꿨는데 서버가 받지 못한 항목만 내 것이 이긴다
    const mineList = (k) => {
      const m = unsent[riskMarkId(k, uid)]; if (!m || !m.base || typeof m.base !== "object") return () => false;
      return (e) => riskHash(JSON.stringify(e)) !== m.base[e[RISK_LIST_ID[k]]];
    };
    // 합친 뒤에는 기준을 새로 잡는다. 안 그러면 다음번에 남이 고친 항목까지 내가 고친 것으로 보고 옛값을 올린다
    const rebase = (k, changed) => {
      const all = riskReadJson(RISK_UNSENT, {}), m = all[riskMarkId(k, uid)]; if (!m) return;
      const f = RISK_LIST_ID[k], mineIds = new Set(parseList(localMap[k]).filter(e => e && e[f] != null && changed(e)).map(e => String(e[f])));
      const now = riskListHashes(k, finalMap[k]), base = {};
      Object.keys(now).forEach(id => { if (!mineIds.has(id)) base[id] = now[id]; else if (m.base && m.base[id]) base[id] = m.base[id]; });
      m.base = base; riskWriteJson(RISK_UNSENT, all);
    };
    const finalMap = {};
    new Set([...Object.keys(merged), ...Object.keys(localMap)]).forEach(k => {
      if (!isSyncedRiskKey(k)) return;
      if (RISK_TOUCHED[k] >= startedAt && !riskIsStampKey(k)) return;   // 서버 내용을 받는 도중 저장·삭제한 것은 그대로 둔다
      const sv = merged[k], lv = localMap[k];
      if (sv == null) { finalMap[k] = lv; return; }
      if (lv == null) { finalMap[k] = sv; return; }
      if (k === "wv_risk_evalList") {
        const m = new Map(), changed = mineList(k);
        // 앞사람이 못 올린 변경을 내 권한으로 올릴 때는 권한에 관계된 값(사업장 연결·표준 지정)은 서버 것을 쓴다
        const mark = unsent[riskMarkId(k, uid)], svMap = new Map(parseList(sv).filter(e => e && e.evalId).map(e => [e.evalId, e]));
        const own = (e) => {
          const o = svMap.get(e.evalId); if (!o || !mark || mark.by === uid) return e;
          const r = { ...e }; ["siteId", "사업장명", "company", "ownerHq", "ownerUid", "isTemplate"].forEach(f => { if (f in o) r[f] = o[f]; else delete r[f]; });
          return r;
        };
        [...parseList(lv).map(e => (e && e.evalId ? own(e) : e)), ...parseList(sv), ...parseList(lv).filter(e => e && e.evalId && changed(e)).map(own)].forEach(e => { if (e && e.evalId) m.set(e.evalId, { ...(m.get(e.evalId) || {}), ...e }); });
        finalMap[k] = JSON.stringify([...m.values()]); rebase(k, changed);
      } else if (k === "wv_risk_pending_approvals") {
        // 결재 대기: 서버 목록에, 이 계정이 보냈지만 서버가 받지 못한 항목을 더한다
        const m = new Map(), changed = mineList(k);
        [...parseList(sv), ...parseList(lv).filter(e => e && e.id != null && changed(e))].forEach(e => { if (e) m.set(e.id, e); });
        finalMap[k] = JSON.stringify([...m.values()]); rebase(k, changed);
      } else if (k === "wv_risk_deletedEvals" || k === "wv_risk_undeletedEvals") {
        // 삭제·되살림 기록은 ID별로 **더 나중 시각**을 남긴다(옛 배열 형태도 변환).
        //   단순 합집합으로 합치면, 옛 기기의 오래된 삭제 기록이 새로 만든 평가를 다시 지워 버린다.
        const toMap = (raw) => { try { const o = JSON.parse(raw); return Array.isArray(o) ? Object.fromEntries(o.filter(Boolean).map(id => [String(id), "1970-01-01T00:00:00.000Z"])) : (o && typeof o === "object" ? o : {}); } catch { return {}; } };
        const a = toMap(lv), b = toMap(sv), out = { ...a };
        Object.keys(b).forEach(id => { if (!out[id] || stampMs(b[id]) > stampMs(out[id])) out[id] = b[id]; });
        finalMap[k] = JSON.stringify(out);
      } else {
        finalMap[k] = pickStep(k, sv, lv);
      }
    });
    // 삭제 묘비 적용: 삭제된 평가는 목록에서 빼고, 그 단계/표 키도 정리(삭제한 건 새로고침해도 안 뜸)
    //   '지운 시각 > 되살린 시각' 인 것만 진짜 삭제로 본다
    const stampMap = (raw) => { try { const o = JSON.parse(raw); return Array.isArray(o) ? Object.fromEntries(o.filter(Boolean).map(id => [String(id), "1970-01-01T00:00:00.000Z"])) : (o && typeof o === "object" ? o : {}); } catch { return {}; } };
    const delM = stampMap(finalMap["wv_risk_deletedEvals"]), undM = stampMap(finalMap["wv_risk_undeletedEvals"]);
    const deletedSet = new Set(Object.keys(delM).filter(id => stampMs(delM[id]) > stampMs(undM[id])));
    const evalIdOfKey = (k) => {
      let m = k.match(/^wv_risk_(?:cover|site|meeting|photos|training)_(.+)$/); if (m) return m[1];
      m = k.match(/^wv_risk_mtgphotos_(?:meeting|training)_(.+)$/); if (m) return m[1];
      m = k.match(/^wv_risk_table_(.+)_([^_]+)$/); if (m) return m[1];
      return "";
    };
    if (deletedSet.size && finalMap["wv_risk_evalList"]) {
      finalMap["wv_risk_evalList"] = JSON.stringify(parseList(finalMap["wv_risk_evalList"]).filter(e => e && !deletedSet.has(e.evalId)));
    }
    // 로컬에 기록(절대 삭제하지 않음) + 서버와 값이 다른 것만 업로드(로컬 전용 자료 보존)
    const sharedKeys = new Set(sharedItems.map(it => it.k));
    const isMineUnsent = riskReadJson(RISK_UNSENT, {}), pushed = {};
    RISK_NOFIT.clear();
    // 사진은 맨 나중에 적는다(공간이 모자라면 글이 먼저 들어가도록)
    const isPhoto = (k) => /^wv_risk_(photos|mtgphotos)_/.test(k) ? 1 : 0;
    // 글이나 목록이 안 들어가면, 서버와 똑같은 사진을 이 기기에서만 비우고 다시 적는다(사진은 맨 뒤에 자리가 있으면 다시 들어간다)
    const fitByPhotos = (k) => Object.keys(finalMap).filter(p => isPhoto(p) && localMap[p] != null && localMap[p] === merged[p]).some(p => {
      localStorage.removeItem(p);
      // 비웠다고 적어 두지 못하면 사진을 되돌려 놓는다(다른 창에서 빈 칸으로 보여 서버 사진을 덮을 수 있으므로)
      if (!riskWriteJson(RISK_EMPTIED, [...new Set([...riskReadJson(RISK_EMPTIED, []), p])])) { try { localStorage.setItem(p, merged[p]); } catch (e) { localMap[p] = null; } return false; }
      localMap[p] = null;
      try { localStorage.setItem(k, finalMap[k]); return true; } catch (e) { return false; }
    });
    Object.keys(finalMap).sort((a, b) => isPhoto(a) - isPhoto(b)).forEach(k => {
      // 삭제된 평가의 단계/표 키는 로컬·서버에서 제거
      const id = evalIdOfKey(k);
      if (id && deletedSet.has(id)) {
        try { localStorage.removeItem(k); } catch (e) {}
        riskDropUnsent(x => x === k); riskUnkeep(x => x.k === k);
        riskInOrder(k, (signal) => fetch("/api/risk-store", { signal, method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ owner: RISK_OWNER, key: k }) })).catch(() => {});
        return;
      }
      if (finalMap[k] !== localMap[k]) { try { localStorage.setItem(k, finalMap[k]); } catch (e) { if (isPhoto(k) || !fitByPhotos(k)) RISK_NOFIT.add(k); } }
      if (holdLocal.has(k)) { RISK_NOFIT.add(k); return; }   // 여기서 저장하면 서버의 새 내용을 덮으므로 막는다
      const m = isMineUnsent[riskMarkId(k, uid)];
      // 내가 저장했던 것을 다시 올리는 경우에는 거절되면 알린다(그 밖의 옛 자료가 거절되는 것은 정상)
      if (!sharedKeys.has(k) || finalMap[k] !== merged[k]) pushed[k] = riskPushServer(k, finalMap[k], !m || (!!m.by && m.by !== uid), m && m.t);
      else if (m) riskMarkSent(k, m.t, finalMap[k]);
    });
    // 레거시 데이터는 공유로 이관 후 삭제(공유에 이미 합쳐 보존됨)
    if (legacyItems.length > 0 && legacyOwner && legacyOwner !== RISK_SHARED_OWNER) {
      // 공유 저장소에 실제로 들어간 것만 지운다(올리기가 실패했는데 지우면 자료가 없어진다)
      legacyItems.forEach(async it => {
        if (isSyncedRiskKey(it.k) && !((await pushed[it.k]) || (pushed[it.k] === undefined && sharedKeys.has(it.k)))) return;
        try { fetch("/api/risk-store", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ owner: legacyOwner, key: it.k }) }).catch(() => {}); } catch (e) {}
      });
    }
    const notHere = Object.keys(finalMap).filter(k => localStorage.getItem(k) == null && !deletedSet.has(evalIdOfKey(k)) && (merged[k] != null));
    if (notHere.length || localStorage.getItem(RISK_EMPTIED)) riskWriteJson(RISK_EMPTIED, notHere);
    if (RISK_NOFIT.size) riskWarnSaveFailed("nofit");
    // 이 계정에 보여줄 평가를 정한다: 서버가 내려준 것 + 예전 개인 저장소의 내 것 + 내가 만들었거나 고쳤는데 아직 못 올린 것
    const seen = new Set([...parseList(sharedList && sharedList.v), ...parseList(legacyList && legacyList.v)].filter(e => e && e.evalId).map(e => e.evalId));
    const lm = unsent[riskMarkId("wv_risk_evalList", uid)], mineChanged = lm && lm.by === uid ? mineList("wv_risk_evalList") : () => false;
    const now = getEvalList().filter(e => e && e.evalId && !seen.has(e.evalId)), ask = [];
    now.forEach(e => { if (String(e.ownerUid || "") === uid || mineChanged(e) || (RISK_SEEN && RISK_SEEN.uid === uid && RISK_TOUCHED["wv_risk_evalList"] >= startedAt && RISK_SEEN.ids.has(e.evalId))) seen.add(e.evalId); else if (!e.ownerUid) ask.push(e.evalId); });
    if (ask.length) { const c = await riskCheckIds(ask); if (uid !== RISK_USER_ID) return false; if (c) (c.show || []).forEach(id => seen.add(id)); else { const before = new Set(riskReadJson(RISK_SEEN_KEY, {})[uid] || []); ask.forEach(id => { if (before.has(id)) seen.add(id); }); } }   // 못 물어봤으면 지난번에 보이던 것은 그대로
    // 전 사업장을 보는 관리자급은 아직 서버에 없는 이 기기의 자료도 보인다
    try { const u = JSON.parse(localStorage.getItem("wv_user") || "null"); if (u && ["admin", "safety", "hs_chief"].includes(u.role)) now.forEach(e => seen.add(e.evalId)); } catch (e) {}
    riskSetSeen(seen);
    // 앞사람이 보던 평가가 열린 채로 남아 있으면 닫는다
    const cur = getEvalContext(); if (cur && cur.evalId && !seen.has(cur.evalId)) { try { localStorage.removeItem(RISK_EVAL_CTX_KEY); } catch (e) {} }
    // 안전장치: 서버 자료가 로컬에 반영된 뒤, 목록에서 사라진 평가를 단계 자료로 복구
    reconstructOrphanEvals();
    try { window.dispatchEvent(new Event("wv-risk-changed")); } catch (e) {}
    return true;
  } catch (e) { return false; }
};
// ── 저장하지 못해 따로 보관한 내용 안내 ──
const riskKeptLabel = (k) => {
  let step = "위험성평가", id = "", m;
  const STEP = { cover: "표지", site: "사업장 정보", meeting: "회의록", photos: "현장 사진", training: "결과 전파 교육" };
  if ((m = k.match(/^wv_risk_mtgphotos_(meeting|training)_(.+)$/))) { step = m[1] === "meeting" ? "회의 사진" : "교육 사진"; id = m[2]; }
  else if ((m = k.match(/^wv_risk_table_(.+)_([^_]+)$/))) { step = "위험성평가표 (" + m[2] + ")"; id = m[1]; }
  else if ((m = k.match(/^wv_risk_(cover|site|meeting|photos|training)_(.+)$/))) { step = STEP[m[1]]; id = m[2]; }
  const ev = getEvalList().find(e => e.evalId === id);
  return { step, site: getEvalSiteName(ev || { evalId: id }), year: ev ? ev.year : "" };
};
const RiskKeptNotice = ({ onOpen }) => {
  const [, tick] = React.useState(0);
  const [msg, setMsg] = React.useState("");
  const [asking, setAsking] = React.useState("");
  React.useEffect(() => {
    const h = () => tick(n => n + 1);
    window.addEventListener("wv-risk-changed", h);
    return () => window.removeEventListener("wv-risk-changed", h);
  }, []);
  const list = riskKeptMine();
  if (!list.length && !msg) return null;
  const box = { border: "1.5px solid var(--danger)", borderRadius: "var(--r-md)", padding: "14px 16px", margin: "0 0 18px", background: "var(--card-bg)", color: "var(--fg)", fontSize: 14, lineHeight: 1.6 };
  if (onOpen) {   // 작성 화면에서는 안내만 하고 목록 화면에서 고르게 한다(쓰던 화면의 내용이 갑자기 바뀌지 않게)
    return list.length ? (
      <div className="no-print" style={{ ...box, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ flex: "1 1 220px" }}>서버에 저장하지 못해 따로 보관한 내용이 {list.length}개 있습니다.</span>
        <button className="btn btn-secondary btn-sm" onClick={onOpen}>확인하기</button>
      </div>
    ) : null;
  }
  // 자리 바꾸기: 지금 내용을 보관함에 넣고 보관한 내용을 저장한다. 다시 누르면 원래대로 돌아간다.
  const swap = (x) => {
    let mine = null, now = null;
    try { mine = localStorage.getItem(RISK_KEPT_BODY + x.id); now = localStorage.getItem(x.k); } catch (e) {}
    if (mine == null) { riskUnkeep(y => y.id === x.id); tick(n => n + 1); return; }
    const full = () => setMsg("저장 공간이 부족해 바꾸지 못했습니다. 내용은 그대로 있습니다.");
    if (now != null && !riskKeep(RISK_USER_ID, x.k, now, new Date().toISOString(), "", !x.before)) { full(); return; }
    // 서버에 보내기 전에 이 기기에 들어가는지 먼저 본다
    try { localStorage.setItem(x.k, mine); if (now != null) localStorage.setItem(x.k, now); else localStorage.removeItem(x.k); } catch (e) { full(); return; }
    try { riskSave(x.k, JSON.parse(mine)); } catch (e) { setMsg("바꾸지 못했습니다. 내용은 그대로 있습니다."); return; }
    let ok = false; try { ok = localStorage.getItem(x.k) === JSON.stringify(JSON.parse(mine)); } catch (e) {}
    if (ok) riskUnkeep(y => y.id === x.id);
    setMsg(ok ? "바꿨습니다. 평가를 열어 확인해 주세요. 바꾸기 전 내용은 아래에 보관했습니다." : "저장 공간이 부족해 바꾸지 못했습니다. 내용은 그대로 있습니다.");
    tick(n => n + 1);
  };
  return (
    <div className="no-print" style={box}>
      <div style={{ fontWeight: 700, fontSize: 15 }}>따로 보관한 위험성평가 내용</div>
      <div style={{ margin: "4px 0 10px" }}>서버에 저장하지 못한 사이에 다른 곳에서도 같은 부분을 고쳐, 두 내용을 모두 남겨 두었습니다. 평가를 열면 지금 쓰는 내용이 보입니다. 「보관한 내용으로 바꾸기」를 누르면 서버에도 저장되어 다른 사람에게도 보입니다. 바꾸기 전 내용도 보관되니 다시 눌러 되돌릴 수 있습니다.</div>
      {msg && <div role="status" style={{ fontWeight: 700, marginBottom: 8 }}>{msg}</div>}
      {list.map(x => {
        const l = riskKeptLabel(x.k);
        return (
          <div key={x.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ flex: "1 1 240px", minWidth: 0 }}>
              <b>{l.site || "사업장 이름 없음"}</b> {l.year ? l.year + "년 " : ""}{l.step}{x.before ? ", 바꾸기 전 내용" : ""}
              <div style={{ fontSize: 13, color: "var(--fg-3)" }}>보관한 때 {new Date(x.at).toLocaleString("ko-KR", { dateStyle: "long", timeStyle: "short" })}</div>
            </div>
            {asking === x.id ? (
              <>
                <span style={{ fontSize: 13 }}>지금 내용을 그대로 쓰고, 보관한 내용은 지울까요? 되돌릴 수 없습니다.</span>
                <button className="btn btn-secondary btn-sm" onClick={() => setAsking("")}>취소</button>
                <button className="btn btn-danger btn-sm" onClick={() => { riskUnkeep(y => y.id === x.id); setAsking(""); setMsg(""); tick(n => n + 1); }}>지우기</button>
              </>
            ) : (
              <>
                <button className="btn btn-primary btn-sm" onClick={() => swap(x)}>보관한 내용으로 바꾸기</button>
                <button className="btn btn-secondary btn-sm" onClick={() => setAsking(x.id)}>지금 내용 쓰기</button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};
const riskSavedAt = (key) => riskLoad(key)?._savedAt || "";

// ── 공통: 저장 버튼 (교육일지와 동일 스타일) ──
const SaveBtn = ({ onSave, savedAt }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8 }} className="no-print">
    {savedAt && (
      <span style={{ fontSize: 11, color: "#059669", display: "flex", alignItems: "center", gap: 3 }}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="5.5" stroke="#059669"/><path d="M3.5 6l1.8 1.8 3-3.6" stroke="#059669" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
        저장됨 {savedAt}
      </span>
    )}
    <button onClick={onSave} className="btn btn-primary btn-sm">
      <Icon name="check" size={13} /> 저장
    </button>
  </div>
);

// ── 공통: 평가 컨텍스트 배지 (현재 작성 중인 평가의 종류/본부/사업장/연도/사유 표시) ──
const RiskEvalContextBadge = ({ ctx, compact = false }) => {
  if (!ctx) return null;
  const t = RISK_EVAL_TYPES.find(x => x.id === ctx.type);
  if (!t) return null;
  const yearLabel = ctx.type === "occasional" ? ctx.date : `${ctx.year}년`;
  const siteName = getEvalSiteName(ctx);
  return (
    <div className="no-print" style={{
      display: "inline-flex", alignItems: "center", gap: 8, padding: compact ? "4px 10px" : "6px 14px",
      background: t.bg, border: `1.5px solid ${t.color}`, borderRadius: 99,
      fontSize: compact ? 11 : 12, fontWeight: 700, color: t.color, lineHeight: 1.3,
    }}>
      <span style={{ background: t.color, color: "#fff", borderRadius: 99, padding: "2px 8px", fontSize: compact ? 10 : 11 }}>
        {t.label.replace(" 위험성평가", "")}
      </span>
      <span style={{ color: "#222" }}>{ctx.company}</span>
      {siteName && (
        <span style={{ color: "#fff", background: t.color, padding: "2px 9px", borderRadius: 6, fontWeight: 700, fontSize: compact ? 10 : 11 }}>
          🏢 {siteName}
        </span>
      )}
      <span style={{ color: t.color, fontWeight: 600 }}>· {yearLabel}</span>
      {ctx.type === "occasional" && ctx.사유 && (
        <span title={ctx.사유} style={{ color: "#666", fontWeight: 500, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          ({ctx.사유})
        </span>
      )}
    </div>
  );
};

// ── 공통: 서브뷰 헤더 ──
const RiskSubHeader = ({ onNav, stepInfo, extra }) => {
  const ctx = getEvalContext();
  return (
    <div className="no-print" style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button className="risk-back-btn" onClick={() => onNav({ name: "risk-overview" })}>
          <Icon name="arrow-left" size={14} /> 단계 안내로
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <div className="risk-step-badge" style={{ background: stepInfo.color }}>{stepInfo.step}</div>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{stepInfo.label.replace(/\n/g, " ")}</span>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {extra}
          <PrintButton />
        </div>
      </div>
      {ctx && (
        <div style={{ marginTop: 10 }}>
          <RiskEvalContextBadge ctx={ctx} />
        </div>
      )}
      <div style={{ marginTop: 12 }}><RiskKeptNotice onOpen={() => onNav({ name: "risk-overview" })} /></div>
    </div>
  );
};

// ── 공통: 이전/다음 (저장 버튼 옆에 배치) ──
const RiskNav = ({ onNav, prev, prevLabel, next, nextLabel, onSave, savedAt }) => (
  <div style={{ display: "flex", gap: 10, marginTop: 18, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
    <div>
      {prev && <button className="btn btn-secondary no-print" onClick={() => onNav({ name: prev })}><Icon name="arrow-left" size={14} /> {prevLabel || "이전"}</button>}
    </div>
    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
      {onSave && <SaveBtn onSave={onSave} savedAt={savedAt} />}
      {next && <button className="btn btn-primary no-print" onClick={() => onNav({ name: next })}>{nextLabel || "다음"} <Icon name="chevron-right" size={14} /></button>}
    </div>
  </div>
);

// ── 공통: STEP 상단 진행 패널 (STEP 4 위험성평가표 노란 패널과 동일 패턴) ──
// 저장 + 다음 버튼 통합, 저장 상태에 따라 색상 변경, 다음 클릭 시 자동 저장
const RiskStepPanel = ({ stepNum, stepLabel, stepColor, saved, savedAt, onSave, onNext, nextLabel, onNav, nextRoute, prevRoute, prevLabel, auxLinks }) => {
  const handleNext = () => {
    if (onSave) onSave();  // 다음 이동 전 자동 저장 (실수 방지)
    if (onNext) onNext();
    else if (onNav && nextRoute) onNav({ name: nextRoute });
  };
  const handlePrev = () => {
    if (onNav && prevRoute) onNav({ name: prevRoute });
  };
  // 저장 여부에 따른 색상
  const bg = saved ? "#f0fdf4" : "#fffbeb";
  const border = saved ? "#16a34a" : "#fbbf24";
  const stateColor = saved ? "#166534" : "#92400e";
  return (
    <div className="no-print" style={{
      marginBottom: 14, padding: "14px 18px", borderRadius: 10,
      background: bg, border: `1.5px solid ${border}`,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <div style={{ fontSize: 22 }}>{saved ? "🎉" : "📝"}</div>
        {/* 단계 강조 배지 */}
        <div style={{
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          padding: "6px 14px",
          background: saved ? "#dcfce7" : "#fef3c7",
          border: `1.5px solid ${border}`,
          borderRadius: 8, minWidth: 64,
        }}>
          <div style={{ fontSize: 18, fontWeight: 900, lineHeight: 1, color: stateColor }}>
            {stepNum}<span style={{ fontSize: 12, fontWeight: 700, opacity: 0.6 }}>/6</span>
          </div>
          <div style={{ fontSize: 10, fontWeight: 600, color: stateColor, marginTop: 2 }}>단계</div>
        </div>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: stateColor }}>
            {saved ? <>✓ {stepLabel} 저장 완료!</> : <>현재 작성 중: <span style={{ color: stepColor }}>{stepLabel}</span></>}
          </div>
          <div style={{ fontSize: 12, color: stateColor, opacity: 0.85, marginTop: 4 }}>
            {saved
              ? <>다음 단계로 진행하거나 내용을 추가 수정할 수 있습니다.</>
              : <>작성 후 <b>[현재 단계 저장]</b> → <b>[다음 단계 →]</b> 순서로 진행하세요.</>
            }
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {prevRoute && (
            <button onClick={handlePrev}
              style={{ padding: "8px 14px", background: "#fff", color: "var(--fg-2)", border: "1px solid var(--line)", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}>
              ← {prevLabel || "이전"}
            </button>
          )}
          {onSave && (
            <button onClick={onSave}
              title={savedAt ? `마지막 저장 ${savedAt}` : "현재 단계를 저장합니다"}
              style={{ padding: "8px 16px", background: "#1e5fcf", color: "#fff", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
              💾 현재 단계 저장{savedAt && <span style={{ fontSize: 10, opacity: 0.85, fontWeight: 500 }}>· {savedAt}</span>}
            </button>
          )}
          {(onNext || (onNav && nextRoute)) && (
            <button onClick={handleNext}
              style={{ padding: "8px 18px", background: saved ? "#16a34a" : "#fbbf24", color: saved ? "#fff" : "#78350f", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
              {nextLabel || "다음 단계 →"}
            </button>
          )}
        </div>
      </div>
      {/* 보조 서류 단축 링크 (선택적, auxLinks로 전달된 경우만 표시) */}
      {auxLinks && auxLinks.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${border}`, alignItems: "center" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: stateColor, opacity: 0.7, marginRight: 4 }}>📎 보조 서류:</span>
          {auxLinks.map(link => (
            <button key={link.route} onClick={() => {
              if (link.onClick) link.onClick();  // 진입 전 추가 동작 (예: context 저장)
              if (onNav) onNav({ name: link.route });
            }}
              title={link.desc}
              style={{ padding: "5px 12px", background: "var(--card-bg)", border: `1px solid ${border}`, borderRadius: 6, fontSize: 11, fontWeight: 600, color: stateColor, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
              {link.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ── 위험성평가 기산일 계산기 ──
// 사업 개시일·최초평가 실시 여부 입력 → 정기평가 일정 자동 계산 + 타임라인 시각화
const RiskEvalCalculator = ({ onNav }) => {
  const CALC_KEY = "wv_risk_eval_calculator";
  const _saved = riskLoad(CALC_KEY);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayStr = today.toISOString().slice(0, 10);

  const [startDate, setStartDate] = React.useState(_saved?.startDate || "");
  const [hasInitial, setHasInitial] = React.useState(_saved?.hasInitial ?? null);
  const [initialDate, setInitialDate] = React.useState(_saved?.initialDate || "");

  React.useEffect(() => {
    riskSave(CALC_KEY, { startDate, hasInitial, initialDate });
  }, [startDate, hasInitial, initialDate]);

  // 날짜 유틸
  const addMonths = (dateStr, months) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    d.setMonth(d.getMonth() + months);
    return d.toISOString().slice(0, 10);
  };
  const daysBetween = (d1, d2) => {
    if (!d1 || !d2) return 0;
    return Math.floor((new Date(d2) - new Date(d1)) / (1000 * 60 * 60 * 24));
  };
  const formatKr = (dateStr) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  };

  // 법정기한 = 사업 개시일 + 1개월
  const legalDeadline = startDate ? addMonths(startDate, 1) : "";
  // 결과 계산
  const result = React.useMemo(() => {
    if (!startDate || hasInitial === null) return null;
    // 실시 케이스
    if (hasInitial === true) {
      if (!initialDate) return null;
      const elapsedDays = daysBetween(startDate, initialDate);
      const isCompliant = new Date(initialDate) <= new Date(legalDeadline);
      const overDays = isCompliant ? 0 : daysBetween(legalDeadline, initialDate);
      return { kind: "done", elapsedDays, isCompliant, overDays };
    }
    // 미실시 케이스
    const remainDays = daysBetween(todayStr, legalDeadline);
    return {
      kind: "pending",
      remainDays,
      isOverdue: remainDays < 0,
    };
  }, [startDate, hasInitial, initialDate, legalDeadline, todayStr]);

  return (
    <div style={{ marginTop: 28, padding: "22px 26px", background: "linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)", border: "1.5px solid #cbd5e1", borderRadius: 14 }}>
      {/* 헤더 */}
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 18, fontWeight: 800, color: "#1e40af", margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
          📅 위험성평가 기산일 계산기
        </h2>
        <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 4 }}>
          최초평가가 법정기한(사업개시일 + 1개월) 안에 실시되었는지 확인합니다.
        </div>
      </div>

      {/* 입력 영역 */}
      <div style={{ background: "#fff", borderRadius: 10, padding: "18px 20px", border: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 18 }}>
        {/* 1. 사업 개시일 */}
        <div>
          <label style={{ fontSize: 12, fontWeight: 700, color: "#1e40af", marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ background: "#dbeafe", color: "#1e40af", borderRadius: 99, width: 22, height: 22, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800 }}>1</span>
            사업 개시일
          </label>
          <KDate block value={startDate} onChange={e => setStartDate(e.target.value)}
            style={{ width: "100%", maxWidth: 280, padding: "10px 14px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 14 }} />
        </div>

        {/* 2. 최초평가 실시 여부 */}
        {startDate && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#1e40af", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ background: "#dbeafe", color: "#1e40af", borderRadius: 99, width: 22, height: 22, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800 }}>2</span>
              최초평가 실시 여부
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button onClick={() => setHasInitial(true)}
                style={{ flex: 1, minWidth: 180, padding: "12px 18px", background: hasInitial === true ? "#16a34a" : "#fff", color: hasInitial === true ? "#fff" : "var(--fg-1)", border: `1.5px solid ${hasInitial === true ? "#16a34a" : "var(--line)"}`, borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: 700 }}>
                ✅ 실시했음
              </button>
              <button onClick={() => { setHasInitial(false); setInitialDate(""); }}
                style={{ flex: 1, minWidth: 180, padding: "12px 18px", background: hasInitial === false ? "#dc2626" : "#fff", color: hasInitial === false ? "#fff" : "var(--fg-1)", border: `1.5px solid ${hasInitial === false ? "#dc2626" : "var(--line)"}`, borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: 700 }}>
                ❌ 아직 실시 안 함
              </button>
            </div>
          </div>
        )}

        {/* 3. 실시일 (실시한 경우만) */}
        {hasInitial === true && (
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#1e40af", marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ background: "#dbeafe", color: "#1e40af", borderRadius: 99, width: 22, height: 22, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800 }}>3</span>
              최초평가 실시일
            </label>
            <KDate block value={initialDate} onChange={e => setInitialDate(e.target.value)} min={startDate}
              style={{ width: "100%", maxWidth: 280, padding: "10px 14px", border: "1px solid var(--line)", borderRadius: 8, fontSize: 14 }} />
          </div>
        )}
      </div>

      {/* 결과 영역 */}
      {startDate && (
        <div style={{ marginTop: 14, padding: "14px 18px", background: "#fff", border: "1px solid #cbd5e1", borderRadius: 10, fontSize: 13 }}>
          <div style={{ color: "var(--fg-3)", fontSize: 12, marginBottom: 4 }}>📌 법정기한 (산업안전보건법 시행규칙 제37조)</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#1e40af" }}>
            사업개시일 <b style={{ color: "var(--fg-1)" }}>{formatKr(startDate)}</b>로부터 <b>1개월</b> ⇒ <b style={{ color: "#7c3aed" }}>{formatKr(legalDeadline)}</b> 까지
          </div>
        </div>
      )}

      {/* 실시 완료 — 준수/초과 안내 */}
      {result?.kind === "done" && (
        <div style={{
          marginTop: 14, padding: "18px 22px", borderRadius: 12,
          background: result.isCompliant ? "#f0fdf4" : "#fef2f2",
          border: `2px solid ${result.isCompliant ? "#16a34a" : "#dc2626"}`,
          display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap",
        }}>
          <div style={{ fontSize: 36 }}>{result.isCompliant ? "✅" : "🚨"}</div>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: result.isCompliant ? "#166534" : "#991b1b", marginBottom: 6 }}>
              {result.isCompliant ? "법정기한 준수" : "법정기한 초과"}
            </div>
            <div style={{ fontSize: 13.5, color: result.isCompliant ? "#15803d" : "#7f1d1d", lineHeight: 1.6 }}>
              실시일 <b>{formatKr(initialDate)}</b>, 사업개시일로부터{" "}
              <b style={{ fontSize: 15, color: result.isCompliant ? "#16a34a" : "#dc2626" }}>{result.elapsedDays}일</b> 만에 실시되었습니다.
              {result.isCompliant
                ? <> (법정기한 내 안전 실시 ✓)</>
                : <> <b style={{ color: "#dc2626" }}>(법정기한 {result.overDays}일 초과, 위반)</b></>
              }
            </div>
          </div>
        </div>
      )}

      {/* 미실시 — 안내 */}
      {result?.kind === "pending" && (
        <div style={{
          marginTop: 14, padding: "18px 22px", borderRadius: 12,
          background: result.isOverdue ? "#fef2f2" : "#fffbeb",
          border: `2px solid ${result.isOverdue ? "#dc2626" : "#f59e0b"}`,
          display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap",
        }}>
          <div style={{ fontSize: 36 }}>{result.isOverdue ? "🚨" : "⏰"}</div>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: result.isOverdue ? "#991b1b" : "#92400e", marginBottom: 6 }}>
              {result.isOverdue ? "법정기한 초과, 즉시 실시 필요" : "법정기한 안내"}
            </div>
            <div style={{ fontSize: 13.5, color: result.isOverdue ? "#7f1d1d" : "#92400e", lineHeight: 1.6 }}>
              사업개시일({formatKr(startDate)})로부터 <b>1개월 이내</b>에 최초 위험성평가를 실시해야 합니다.<br/>
              {result.isOverdue
                ? <>법정기한이 <b style={{ color: "#dc2626", fontSize: 15 }}>{Math.abs(result.remainDays)}일</b> 지났습니다. 가능한 빨리 실시하세요.</>
                : <>법정기한까지 <b style={{ color: "#d97706", fontSize: 15 }}>{result.remainDays}일</b> 남았습니다. ({formatKr(legalDeadline)}까지)</>
              }
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// 타임라인 보조 컴포넌트
const TimelineNode = ({ label, subLabel, date, color, icon, small, highlight, muted }) => {
  const formatKr = (dateStr) => {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  };
  // muted: 미래(예정) — 옅게 표시, dashed border
  const labelColor = muted ? "#94a3b8" : color;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, position: "relative" }}>
      {highlight && <div style={{ position: "absolute", top: -22, fontSize: 10, fontWeight: 800, color: color, whiteSpace: "nowrap" }}>▼ 다음</div>}
      <div style={{
        width: small ? 42 : 50, height: small ? 42 : 50, borderRadius: "50%",
        background: highlight ? color : (muted ? "#fff" : `${color}22`),
        border: `2px ${muted ? "dashed" : "solid"} ${color}`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: small ? 16 : 18, color: highlight ? "#fff" : color, fontWeight: 800,
        boxShadow: highlight ? `0 4px 12px ${color}55` : "none",
        opacity: muted ? 0.65 : 1,
      }}>{icon}</div>
      <div style={{ fontSize: 11, fontWeight: 700, color: labelColor, marginTop: 6, whiteSpace: "nowrap" }}>{label}</div>
      {subLabel && (
        <div style={{
          fontSize: 9, fontWeight: 700, color: muted ? "#94a3b8" : color,
          background: muted ? "#f1f5f9" : `${color}22`,
          padding: "1px 6px", borderRadius: 99, marginTop: 2,
        }}>{subLabel}</div>
      )}
      <div style={{ fontSize: 10, color: muted ? "#94a3b8" : "var(--fg-3)", marginTop: 2, whiteSpace: "nowrap" }}>{formatKr(date)}</div>
    </div>
  );
};

const TimelineArrow = ({ label, currentMarker }) => {
  const formatKr = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", flex: "1 1 50px", minWidth: 40, paddingTop: 18, position: "relative" }}>
      {/* 📍 현재 위치 마커 (다음 평가 직전 화살표 위에 표시) */}
      {currentMarker && (
        <div style={{
          position: "absolute", top: -8, left: "50%", transform: "translateX(-50%)",
          background: "#f59e0b", color: "#fff",
          padding: "3px 9px", borderRadius: 99,
          fontSize: 10, fontWeight: 800, whiteSpace: "nowrap",
          boxShadow: "0 3px 8px rgba(245, 158, 11, 0.5)",
          border: "2px solid #fff",
          zIndex: 10,
        }}>
          📍 지금 · {formatKr(currentMarker)}
        </div>
      )}
      {label && !currentMarker && <div style={{ fontSize: 9, color: "var(--fg-3)", marginBottom: 4, whiteSpace: "nowrap" }}>{label}</div>}
      <div style={{ width: "100%", height: currentMarker ? 3 : 2, background: currentMarker ? "#f59e0b" : "#cbd5e1", position: "relative", marginTop: currentMarker ? 8 : 0 }}>
        <div style={{
          position: "absolute", right: -5, top: -4, width: 0, height: 0,
          borderTop: "5px solid transparent", borderBottom: "5px solid transparent",
          borderLeft: `8px solid ${currentMarker ? "#f59e0b" : "#cbd5e1"}`,
        }}></div>
      </div>
    </div>
  );
};

// ── 허브 (6단계 순서도) ──
const RiskAssessmentView = ({ onNav, currentUser, fromRiskFlow }) => {
  // 화면 단계: 'type' (종류 선택) → 'list' (본부+평가 목록)
  // 작성 단계에서 "목록"을 누르거나 뒤로 가기로 돌아온 경우(fromRiskFlow)에만 해당 종류 목록으로 자동 진입.
  // 사이드바 메뉴·대시보드 등 새 진입 시엔 항상 종류 선택 허브('type')부터 시작.
  const initialCtx = getEvalContext();
  const initialType = initialCtx ? RISK_EVAL_TYPES.find(t => t.id === initialCtx.type) : null;
  const [stage, setStage] = React.useState((initialCtx && fromRiskFlow) ? "list" : "type");
  const [selectedType, setSelectedType] = React.useState(initialType);
  const [selectedCompany, setSelectedCompany] = React.useState(() => {
    // 처음에는 '전체 보기'(본부가 하나뿐인 계정은 아래에서 그 본부로 자동 선택).
    //   예전에는 이 PC에서 마지막으로 연 평가의 본부가 기본값이 되어, 여러 본부를 보는 사람에게 한 본부만 나왔다.
    //   작성하다가 목록으로 돌아온 경우에만 작성하던 본부를 그대로 보여준다(보기 전용은 늘 전체).
    const viewOnly = ["viewer", "exec"].includes(currentUser?.role);
    return fromRiskFlow && !viewOnly ? (initialCtx?.company || "") : "";
  });
  const [showNewModal, setShowNewModal] = React.useState(false);
  const [newYear, setNewYear] = React.useState(new Date().getFullYear());
  const [newDate, setNewDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [newReason, setNewReason] = React.useState("");
  // 수시 사유: 체크박스 다중 선택 + 기타 상세(선택)
  const [reasonChecks, setReasonChecks] = React.useState([]);
  const [reasonEtc, setReasonEtc] = React.useState("");
  const composedReason = [...reasonChecks, reasonEtc.trim()].filter(Boolean).join(", ");
  const toggleReason = (label) => setReasonChecks(prev =>
    prev.includes(label) ? prev.filter(x => x !== label) : [...prev, label]
  );
  const [newSiteName, setNewSiteName] = React.useState("");
  const [cloneFromId, setCloneFromId] = React.useState("");
  const [copySrc, setCopySrc] = React.useState(null);   // 「복제하기」를 누른 평가
  // 최초평가 가져오기 모달 상태
  const [showGenModal, setShowGenModal] = React.useState(false);
  const [genTemplateId, setGenTemplateId] = React.useState("");
  const [genSiteName, setGenSiteName] = React.useState("");
  const [evalList, setEvalList] = React.useState(() => getVisibleEvalList());
  const [allHQs, setAllHQs] = React.useState([]);
  const [allSites, setAllSites] = React.useState([]);

  // ⚡ 사용자 권한별 접근 가능한 본부/사업장 목록 로드
  React.useEffect(() => {
    if (window.WV_API?.getHQs) {
      window.WV_API.getHQs().then(data => setAllHQs(Array.isArray(data) ? data : [])).catch(() => {});
    }
    if (window.WV_API?.getSites) {
      window.WV_API.getSites().then(data => setAllSites(Array.isArray(data) ? data : ((data && data.sites) || []))).catch(() => {});
    }
  }, []);

  // 사업장 계정(site_manager/site_staff)은 본부 안에서도 '자기 사업장' 평가만 보이게 한다.
  const isSiteRole = !!currentUser && (currentUser.role === "site_manager" || currentUser.role === "site_staff");
  const accessibleSiteIds = React.useMemo(
    () => new Set((window.WV_PERMS?.getAccessibleSiteIds(currentUser, allSites, allHQs) || []).map(String)),
    [currentUser, allSites, allHQs]);
  // 사업장명 매칭은 공백·대소문자 차이로 연결이 끊기지 않게 정규화해서 비교
  const normSite = (v) => String(v || "").replace(/\s+/g, "").toLowerCase();
  // 선택한 본부(company)에 속한 등록 사업장 목록 (새 평가 사업장명 자동완성용)
  const companySites = React.useMemo(() => {
    if (!selectedCompany) return [];
    const hq = allHQs.find(h => h.name === selectedCompany);
    const inHq = hq ? allSites.filter(s => String(s.hqId) === String(hq.id)) : [];
    // 공정표가 없는 본부(부산·대구 등)는 다른 본부 공정표를 골라 쓰므로, 그때는 내가 볼 수 있는 사업장을 보여준다
    return inHq.length ? inHq : allSites.filter(s => accessibleSiteIds.has(String(s.id)));
  }, [selectedCompany, allHQs, allSites, accessibleSiteIds]);

  // 본인이 볼 수 있는 본부만 (admin/safety는 전체)
  //   맡은 사업장이 없는 지원부서(경영지원·IT·회계 등)는 본사와 자기 본부만
  const noOwnSites = !!window.WV_noOwnSites(currentUser);
  const accessibleCompanies = React.useMemo(() => {
    if (noOwnSites) {
      const own = (allHQs.find(h => String(h.id) === String(currentUser?.hqId)) || {}).name;
      return RISK_COMPANY_LIST.filter(c => c === "윌앤비전 본사" || c === own);
    }
    if (window.WV_PERMS?.isCrossHQ(currentUser)) return RISK_COMPANY_LIST;
    const accessible = window.WV_PERMS?.filterHQsForUser(allHQs, currentUser) || [];
    const names = new Set(accessible.map(h => h.name));
    const filtered = RISK_COMPANY_LIST.filter(c => names.has(c));
    // 본인 본부 매칭 실패 시 → 빈 배열 (안전) 보다는 전체 (경험 우선)
    return filtered.length > 0 ? filtered : RISK_COMPANY_LIST;
  }, [allHQs, currentUser]);
  const isCrossHQ = !noOwnSites && window.WV_PERMS?.isCrossHQ(currentUser);

  // 고르는 단추: 내 본부 + 보이는 평가가 있는 다른 본부(본부를 옮긴 사람이 예전에 쓴 것, 다른 본부 사업장을 맡은 경우)
  const shownCompanies = React.useMemo(() => RISK_COMPANY_LIST.filter(c => accessibleCompanies.includes(c) || evalList.some(e => !e.isTemplate && e.company === c)), [accessibleCompanies, evalList]);

  // 본부 1개만 접근 가능하면 자동 선택
  React.useEffect(() => {
    if (!isCrossHQ && shownCompanies.length === 1 && !selectedCompany) {
      setSelectedCompany(shownCompanies[0]);
    }
  }, [shownCompanies, isCrossHQ, selectedCompany]);

  const refreshList = () => setEvalList(getVisibleEvalList());
  // 0건 버그 방지 + 자료 복구: 화면 진입·저장·동기화·복귀(focus) 때 사라진 평가를 복구하고 목록을 다시 읽음
  React.useEffect(() => {
    const h = () => { reconstructOrphanEvals(); refreshList(); };
    h();   // 진입 즉시 1회(이미 로컬에 있는 자료부터 복구)
    window.addEventListener("wv-risk-changed", h);
    window.addEventListener("focus", h);
    return () => { window.removeEventListener("wv-risk-changed", h); window.removeEventListener("focus", h); };
  }, []);

  // ── 최초평가 자동생성 ──
  const canTpl = RISK_TPL_ROLES.includes(currentUser?.role);
  const canWriteRisk = !["viewer", "exec"].includes(currentUser?.role);
  // 내 본부 이름(공정표가 있는 본부만). 표준은 모두 보여주되 우리 본부 것을 위에 둔다.
  //   ⚠ 예전에는 우리 본부 표준이 없으면 상자를 통째로 숨겨서, 직원은 이 기능이 있는지도 알 수 없었다(소유자 지적 2026-12-23)
  const myCompanies = React.useMemo(() => {
    const names = new Set((window.WV_PERMS?.filterHQsForUser(allHQs, currentUser) || []).map(h => h.name));
    return RISK_COMPANY_LIST.filter(c => names.has(c));
  }, [allHQs, currentUser]);
  const tplRank = (t) => (myCompanies.includes(t.company) ? 0 : t.company === "윌앤비전 본사" ? 1 : 2);   // 우리 본부 → 본사 → 나머지
  const initialTemplates = React.useMemo(() =>
    evalList.filter(e => e.isTemplate && e.type === "initial")
      .sort((a, b) => tplRank(a) - tplRank(b)),
    [evalList, myCompanies]);
  const noOwnTemplate = myCompanies.length > 0 && !initialTemplates.some(t => myCompanies.includes(t.company));
  const genSites = React.useMemo(() => allSites.filter(s => accessibleSiteIds.has(String(s.id))), [allSites, accessibleSiteIds]);
  // 이 사업장에 가져왔을 때 새 평가가 속할 본부
  const genCompanyOf = (tpl, site) => {
    const h = site && allHQs.find(x => String(x.id) === String(site.hqId));
    if (h && myCompanies.includes(h.name)) return h.name;   // 내 목록에 보이는 본부로만 만든다
    if (!myCompanies.length || myCompanies.includes(tpl.company)) return tpl.company;
    return myCompanies[0];
  };
  const mySiteName = React.useMemo(() => {
    if (!isSiteRole) return "";
    const s = allSites.find(x => accessibleSiteIds.has(String(x.id)));
    return s ? (s.사업장명 || s.name || "") : "";
  }, [isSiteRole, allSites, accessibleSiteIds]);
  const toggleTemplate = (e) => {
    setEvalTemplate(e.evalId, !e.isTemplate);
    refreshList();
  };
  // 정기/수시 평가를 '최초'로 복사하고 표준으로 지정(시스템 관리자). 기존 최초 표준 시스템을 그대로 활용.
  const copyToInitialTemplate = (src) => {
    const siteName = src.사업장명 || getEvalSiteName(src) || "";
    const year = src.year || new Date().getFullYear();
    const date = src.date || new Date().toISOString().slice(0, 10);
    const newEvalId = generateEvalId("initial", src.company, year, date, siteName);
    undeleteEval(newEvalId);   // 지웠던 것과 같은 ID면 묘비에서 빼기
    const list = getEvalList();
    let ctx = list.find(x => x.evalId === newEvalId);
    const msg = ctx ? "같은 사업장의 최초 평가가 이미 있습니다. 내용을 덮어쓰고 표준으로 지정할까요?"
                    : "이 평가를 '최초'로 복사하고 표준으로 지정합니다. 진행할까요?";
    try { if (!window.confirm(msg)) return; } catch (e) {}
    if (ctx) { ctx.isTemplate = true; ctx.type = "initial"; }
    else { ctx = { evalId: newEvalId, type: "initial", company: src.company, year, date, 사유: "", 사업장명: siteName, siteId: src.siteId || "", isTemplate: true, ownerUid: RISK_USER_ID, createdAt: new Date().toISOString() }; list.push(ctx); }
    riskSetSeen([...riskSeen(), newEvalId]);
    saveEvalList(list);
    cloneEvaluation(src.evalId, { evalId: newEvalId, company: src.company });
    refreshList();
    try { window.alert("최초 표준으로 복사했습니다. 위쪽 '최초'에서 표준으로 보입니다."); } catch (e) {}
  };
  const openGenModal = (tplId) => {
    setGenSiteName(mySiteName || (genSites.length === 1 ? siteLabelOf(genSites[0]) : ""));
    const own = initialTemplates.filter(t => myCompanies.includes(t.company));
    setGenTemplateId(typeof tplId === "string" ? tplId : own.length === 1 ? own[0].evalId : initialTemplates.length === 1 ? initialTemplates[0].evalId : "");
    setShowGenModal(true);
  };
  const handleGenCreate = async () => {
    const tpl = initialTemplates.find(e => e.evalId === genTemplateId);
    if (!tpl) { alert("표준 최초평가를 먼저 선택해주세요."); return; }
    const siteName = genSiteName.trim();
    if (!siteName) { alert("사업장명을 입력해주세요."); return; }
    const matched = allSites.find(s => normSite(s.사업장명 || s.name) === normSite(siteName));
    const company = genCompanyOf(tpl, matched);
    // 이미 있는 최초평가를 표준으로 덮어쓰지 않는다
    const date = genDate(), year = Number(date.slice(0, 4));
    const dupId = generateEvalId("initial", company, year, date, siteName);
    const dup = getEvalList().find(e => !e.isTemplate && e.type === "initial" && (e.evalId === dupId || normSite(getEvalSiteName(e)) === normSite(siteName)));   // 최초평가는 사업장에 한 번만. 해가 바뀌어도 또 만들지 않는다
    if (dup || getEvalList().some(e => e.evalId === dupId)) {
      alert(`'${siteName}'에는 이미 ${(dup && dup.year) || year}년 최초평가가 있습니다.\n작성한 내용이 지워지지 않도록 새로 만들지 않았습니다. '최초 위험성평가'에서 이어서 작성해 주세요.`); return;
    }
    if (await riskTakenByOther(dupId)) return;
    const ctx = createInitialFromTemplate(tpl, siteName, matched ? String(matched.id) : "", company);
    setShowGenModal(false);
    refreshList();
    startEvaluation(ctx);
  };

  // 평가 시작 (컨텍스트 설정 + 단계 안내 화면으로 이동)
  const startEvaluation = (ctx) => {
    setEvalContext(ctx);
    // 본부 자동 설정 (구버전 호환)
    localStorage.setItem(RISK_COMPANY_KEY, ctx.company);
    // STEP 1로 바로 가지 않고 6단계 순서도 화면 거치기
    onNav({ name: "risk-overview" });
  };

  // 평가 카드에서 결재 요청 전송
  const handleSubmitFromList = (e) => {
    const res = submitRiskForApproval(e);
    if (!res.ok) { alert("⚠ 전송 불가\n\n" + res.error); return; }
    const siteName = getEvalSiteName(e);
    const siteLabel = siteName ? ` (${siteName})` : "";
    alert(`✓ 전송 완료!\n\n${e.company}${siteLabel} · ${e.type === "occasional" ? e.date : e.year + "년"} 평가의 결재 요청이 전송되었습니다.\n\n전송일시: ${res.at}`);
    refreshList();
  };

  // 새 평가 모달 닫기 + 입력 초기화
  const closeNewModal = () => {
    setShowNewModal(false);
    setNewReason(""); setReasonChecks([]); setReasonEtc(""); setNewSiteName(""); setCloneFromId("");
  };

  // 새 평가 생성
  const handleCreateNew = async () => {
    if (!selectedCompany) { alert("본부를 먼저 선택해주세요."); return; }
    if (!newSiteName.trim()) { alert("사업장명을 입력해주세요."); return; }
    if (selectedType.id === "occasional" && !composedReason.trim()) {
      alert("수시 평가 사유를 1개 이상 선택해주세요."); return;
    }
    // 입력한 사업장명이 등록 사업장과 일치하면 siteId 연결(사업장 계정 연동 정확도↑)
    const matchedSite = companySites.find(s => normSite(s.사업장명 || s.name) === normSite(newSiteName));
    const cloneSrc = cloneFromId && evalList.find(e => String(e.evalId) === cloneFromId);
    if (cloneSrc) {   // 카드의 「복제하기」와 같은 방법으로 만든다(이미 있는 평가를 덮지 않고, 서명·사진·날짜는 빼고 가져온다)
      const made = await copyEvaluation(cloneSrc, [{ 사업장명: newSiteName.trim(), siteId: matchedSite ? String(matchedSite.id) : "" }], { year: newYear, date: newDate, 사유: selectedType.id === "occasional" ? composedReason.trim() : "" });
      if (made) { closeNewModal(); startEvaluation(made[0]); }
      return;
    }
    if (await riskTakenByOther(generateEvalId(selectedType.id, selectedCompany, newYear, newDate, newSiteName.trim()))) return;
    const ctx = addEvaluation({
      type: selectedType.id,
      company: selectedCompany,
      year: newYear,
      date: newDate,
      사유: selectedType.id === "occasional" ? composedReason.trim() : "",
      사업장명: newSiteName.trim(),
      siteId: matchedSite ? String(matchedSite.id) : "",
    });
    setShowNewModal(false);
    setNewReason(""); setReasonChecks([]); setReasonEtc(""); setNewSiteName(""); setCloneFromId("");
    startEvaluation(ctx);
  };

  // 기존 평가 삭제
  //   지원부서 팀원과 교육 담당은 본인이 만든 것만 지울 수 있음(서버 RISK_NO_DELETE_ROLES 와 같은 기준)
  const canDelete = (e) => canWriteRisk && !!e && (!["staff", "edu"].includes(currentUser?.role) || String(e.ownerUid || "") === String(currentUser?.id));
  const handleDelete = (evalId, label) => {
    const target = evalList.find(e => e.evalId === evalId);
    if (!canDelete(target)) return;
    if (target && target.isTemplate) {
      try { window.alert("표준으로 지정된 평가는 삭제할 수 없습니다.\n먼저 '표준 해제'를 한 뒤 삭제하세요."); } catch (e) {}
      return;
    }
    if (!confirm(`"${label}" 평가를 삭제하시겠습니까?\n내 화면에서만 없어지는 것이 아니라 모든 사람의 화면에서 없어지고, 되돌릴 수 없습니다.`)) return;
    deleteEvaluation(evalId);
    refreshList();
  };

  // ⚡ 권한으로 볼 수 있는 평가만 (본부 + 사업장 범위) — 건수 배지와 목록이 같은 기준을 쓰도록 공용화
  //   (이 필터를 안 거치면 사업장 계정이 못 보는 평가까지 '○건'으로 잡혀 목록은 0건인데 배지는 숫자가 떠 보임)
  //   누가 무엇을 보는지는 서버(riskEvalVisible)가 정한다. 여기서 본부 이름으로 다시 거르면 기준이 둘이 되어 어긋난다
  const visibleEvals = evalList;

  // 필터링된 평가 목록 (선택한 종류·본부에 해당하는 것)
  const filteredList = visibleEvals
    .filter(e => selectedType && e.type === selectedType.id)
    .filter(e => !selectedCompany || e.company === selectedCompany)
    .filter(e => canTpl || !e.isTemplate)   // 표준은 시스템 관리자만 목록에 보임(일반 사업장 목록에선 숨김)
    .sort((a, b) => (b.year || 0) - (a.year || 0) || (b.date || "").localeCompare(a.date || ""));

  // 복제 대상 후보 (같은 종류·본부의 이전 평가)
  const cloneCandidates = evalList.filter(e =>
    selectedType && e.type === selectedType.id && e.company === selectedCompany);

  // 복제할 때 고를 사업장: 원본과 같은 본부의 내 사업장(없으면 내가 보는 사업장 전부)
  const cloneSitesOf = (src) => {
    const hq = allHQs.find(h => h.name === src.company), inHq = hq ? genSites.filter(s => String(s.hqId) === String(hq.id)) : [];
    const own = genSites.filter(s => String(s.id) === String(src.siteId || "") && !inHq.includes(s));
    return inHq.length ? [...own, ...inHq] : genSites;
  };

  // 표준 자료: 임원·열람 전용까지 모든 계정에 늘 보인다(소유자 요청 2026-12-24). 지우는 버튼은 없다
  const canBringTpl = canWriteRisk && !noOwnSites;   // 맡은 사업장이 없으면 가져올 곳이 없다
  const standardBox = (
    <div style={{ padding: "18px 22px", border: "2px solid #fdba74", borderRadius: 16, marginBottom: 18, background: "var(--card-bg)", wordBreak: "keep-all" }}>
      <div style={{ fontSize: 18, fontWeight: 800, color: "#9a3412", marginBottom: 4 }}>윌앤비전 본사 표준 위험성평가 자료</div>
      <div style={{ fontSize: 13.5, lineHeight: 1.6, color: "var(--fg-2)", marginBottom: 12 }}>
        {!initialTemplates.length ? (canTpl ? "아직 표준으로 지정한 평가가 없습니다. 최초 위험성평가 목록에서 본보기로 쓸 평가의 「표준 지정」을 누르면 모든 사람에게 여기에 보입니다." : "아직 등록된 표준 자료가 없습니다.")
          : canBringTpl ? <>위험성평가를 한 번도 한 적이 없는 사업장은 이 자료를 가져와 우리 사업장에 맞게 고쳐 쓰세요.</>
          : "어떻게 쓰는지 참고하는 본보기입니다."}
      </div>
      {initialTemplates.map(t => (
        <div key={t.evalId} style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: initialTemplates.length > 1 ? "8px 0" : 0, borderTop: initialTemplates.length > 1 ? "1px solid var(--line)" : "none" }}>
          {/* 제목이 곧 본사 자료라 이름을 되풀이하지 않는다(소유자 요청). 표준이 둘 이상일 때만 구별하려고 이름을 쓴다 */}
          {initialTemplates.length > 1 && <span style={{ flex: 1, minWidth: 160, fontSize: 14 }}>{t.company}{initialTemplates.filter(x => x.company === t.company).length > 1 && t.사업장명 ? ` ${t.사업장명}` : ""}</span>}
          {canBringTpl && <button className="btn" style={{ background: "#c2410c", color: "#fff", borderColor: "#c2410c" }} onClick={() => openGenModal(t.evalId)}>우리 사업장으로 가져오기</button>}
          <button className="btn btn-secondary" onClick={() => startEvaluation(t)}>내용 보기</button>
        </div>
      ))}
    </div>
  );

  return (
    <div className="content" style={{ maxWidth: 1300 }}>
      <style>{RISK_STYLE}</style>
      <RiskKeptNotice />
      <div className="content-hd">
        <div>
          <h1 className="content-title">위험성평가</h1>
          <div className="content-sub">
            {stage === "type" && "평가 종류를 선택하세요."}
            {stage === "list" && `${selectedType?.label}: ${canWriteRisk ? "본부를 선택하고 평가를 작성하거나 기존 평가를 이어서 작성하세요." : "본부를 선택해 평가를 볼 수 있습니다."}`}
          </div>
        </div>
      </div>

      {/* ── 단계 1: 평가 종류 선택 ── */}
      {stage === "type" && (
        <div style={{ maxWidth: 1280, marginTop: 28 }}>
          {standardBox}
          {/* 사업장 위험성평가 규정 작성·출력 (최초~수시 3칸 폭 전체) */}
          <div onClick={() => onNav({ name: "risk-rule" })}
            style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16, background: "linear-gradient(100deg,#eef2ff,#f5f3ff)", border: "2px solid #c7d2fe", borderRadius: 16, padding: "20px 26px", cursor: "pointer", marginBottom: 18, transition: "transform .12s, box-shadow .15s" }}
            onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.boxShadow = "0 12px 26px rgba(79,70,229,0.15)"; }}
            onMouseLeave={e => { e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = ""; }}>
            <div style={{ width: 48, height: 48, borderRadius: 12, background: "#4f46e5", display: "grid", placeItems: "center", flexShrink: 0 }}>
              <Icon name="file" size={26} style={{ color: "#fff" }} />
            </div>
            <div style={{ flex: "1 1 200px", minWidth: 0, wordBreak: "keep-all" }}>
              <div style={{ fontSize: 19, fontWeight: 800, color: "#312e81" }}>사업장 위험성평가 규정 작성하기</div>
              <div style={{ fontSize: 13.5, color: "#4338ca", marginTop: 3 }}>노란 칸(사업장명·날짜·작성자·조직표)만 입력하면 규정 전체 21쪽이 완성됩니다. 전체를 출력해 서명하고 5년간 보관하세요.</div>
            </div>
            <span style={{ fontSize: 15, fontWeight: 800, color: "#4f46e5", whiteSpace: "nowrap" }}>규정 작성 →</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 18 }}>
            {RISK_EVAL_TYPES.map(t => {
              const typeCount = visibleEvals.filter(e => e.type === t.id && (canTpl || !e.isTemplate)).length;   // 목록에 보이는 것만 센다
              return (
                <div key={t.id} onClick={() => { setSelectedType(t); setStage("list"); }}
                  style={{ background: t.bg, border: `2px solid ${t.color}`, borderRadius: 16, padding: "30px 24px", cursor: "pointer",
                    transition: "transform .12s, box-shadow .15s" }}
                  onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-4px)"; e.currentTarget.style.boxShadow = "0 12px 28px rgba(0,0,0,0.12)"; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = ""; }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                    <Icon name={t.icon} size={36} style={{ color: t.color }} />
                    <span style={{ background: t.bgActive, color: t.color, padding: "4px 12px", borderRadius: 99, fontWeight: 700, fontSize: 12 }}>
                      {typeCount}건
                    </span>
                  </div>
                  <h2 style={{ fontSize: 20, fontWeight: 800, color: t.color, marginBottom: 8 }}>{t.label}</h2>
                  <div style={{ fontSize: 13, color: "var(--fg-2)", lineHeight: 1.6 }}>{t.desc}</div>
                  <div style={{ marginTop: 16, fontSize: 12, color: t.color, fontWeight: 600 }}>
                    선택하기 →
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      )}

      {/* ── 단계 2: 본부 + 평가 목록 ── */}
      {stage === "list" && selectedType && (
        <div style={{ maxWidth: 1280, marginTop: 24 }}>
          {/* 상단 헤더 + 뒤로가기 */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <button onClick={() => { setStage("type"); setSelectedCompany(""); }}
              style={{ padding: "6px 12px", background: "none", border: "1px solid var(--line)", borderRadius: 8, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 13 }}>
              <Icon name="arrow-left" size={14} /> 종류 선택
            </button>
            <div style={{ background: selectedType.bg, padding: "8px 16px", borderRadius: 10, display: "flex", alignItems: "center", gap: 8, border: `1.5px solid ${selectedType.color}` }}>
              <Icon name={selectedType.icon} size={18} style={{ color: selectedType.color }} />
              <span style={{ fontWeight: 700, color: selectedType.color, fontSize: 14 }}>{selectedType.label}</span>
              <span style={{ fontSize: 11, color: "var(--fg-3)" }}>· {selectedType.desc}</span>
            </div>
          </div>

          {/* 본부 선택 — 본인 권한의 본부만 표시 */}
          <div style={{ padding: "18px 22px", background: "var(--bg-sunk)", borderRadius: 12, marginBottom: 24 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--fg-2)", marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
              📋 사업장(본부) 선택
            </div>
            <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
              {/* 전체 보기 — 여러 본부 접근 가능한 사용자에게만 */}
              {(isCrossHQ || shownCompanies.length > 1) && (
                <button onClick={() => setSelectedCompany("")}
                  style={{ padding: "7px 16px", borderRadius: 8, fontSize: 13, fontWeight: selectedCompany === "" ? 700 : 500,
                    border: selectedCompany === "" ? "2px solid var(--primary)" : "1px solid var(--line)",
                    background: selectedCompany === "" ? "var(--primary-soft)" : "var(--card-bg)",
                    color: selectedCompany === "" ? "var(--primary)" : "var(--fg-2)", cursor: "pointer" }}>
                  전체 보기
                </button>
              )}
              {shownCompanies.map(c => {
                const cnt = visibleEvals.filter(e => e.type === selectedType.id && e.company === c && (canTpl || !e.isTemplate)).length;
                return (
                  <button key={c} onClick={() => setSelectedCompany(c)}
                    style={{ padding: "7px 16px", borderRadius: 8, fontSize: 13, fontWeight: selectedCompany === c ? 700 : 500,
                      border: selectedCompany === c ? "2px solid var(--primary)" : "1px solid var(--line)",
                      background: selectedCompany === c ? "var(--primary-soft)" : "var(--card-bg)",
                      color: selectedCompany === c ? "var(--primary)" : "var(--fg-2)", cursor: "pointer",
                      display: "inline-flex", alignItems: "center", gap: 6 }}>
                    {c}
                    {cnt > 0 && <span style={{ background: "#dcfce7", color: "#166534", padding: "1px 7px", borderRadius: 99, fontSize: 11, fontWeight: 700 }}>{cnt}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 표준 자료: 종류를 고르기 전 화면과 최초평가 화면에 늘 보인다 */}
          {selectedType.id === "initial" && standardBox}

          {/* 평가 목록 */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700 }}>
                {selectedType.label} 기록 ({filteredList.length}건)
              </h2>
              {selectedCompany && canWriteRisk && accessibleCompanies.includes(selectedCompany) && (
                <button onClick={() => setShowNewModal(true)}
                  style={{ padding: "9px 18px", background: selectedType.color, color: "#fff", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Icon name="plus" size={14} /> 새 {selectedType.label} 작성
                </button>
              )}
            </div>

            {!selectedCompany && canWriteRisk && (
              <div style={{ padding: "20px 24px", background: "#fffbeb", border: "1px solid #fbbf24", borderRadius: 10, color: "#92400e", fontSize: 13 }}>
                ℹ️ 새 평가를 작성하려면 위에서 본부를 먼저 선택해주세요.
              </div>
            )}

            {filteredList.length === 0 ? (
              <div style={{ padding: "40px 24px", background: "var(--bg-sunk)", borderRadius: 12, textAlign: "center", color: "var(--fg-3)", fontSize: 13 }}>
                {selectedCompany && canWriteRisk ? "아직 작성된 평가가 없습니다. [+ 새 평가 작성] 버튼을 눌러 시작하세요." : "아직 작성된 평가가 없습니다."}
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(340px, 100%), 1fr))", gap: 14 }}>
                {filteredList.map(e => {
                  const prog = getEvalProgress(e.evalId);
                  const siteName = getEvalSiteName(e);  // 평가 컨텍스트 또는 표지의 사업장명
                  const label = e.type === "occasional"
                    ? `${e.date} (${e.사유 || "사유 없음"})`
                    : `${e.year}년`;
                  // 카드 상태 배지: 완료 vs 진행중 (결재 요청 기능은 나중에 도입 예정)
                  const badge = prog.allDone
                    ? { text: "✓ 작성 완료", bg: "#dcfce7", fg: "#166534" }
                    : { text: `진행 중 ${prog.steps}/${prog.totalSteps}`, bg: "#fef3c7", fg: "#92400e" };
                  return (
                    <div key={e.evalId} style={{ background: "var(--card-bg)", border: "1px solid var(--line)", borderRadius: 12, padding: 16, position: "relative" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                            <span style={{ fontWeight: 700, fontSize: 15, color: "var(--fg)" }}>{label}</span>
                            {siteName ? (
                              <span style={{ fontWeight: 700, fontSize: 14, color: selectedType.color, padding: "2px 10px", background: selectedType.bg, borderRadius: 6, border: `1px solid ${selectedType.color}40` }}>
                                🏢 {siteName}
                              </span>
                            ) : (
                              <span style={{ fontSize: 11, color: "#dc2626", fontStyle: "italic" }}>
                                ⚠ 사업장명 미입력
                              </span>
                            )}
                            {e.isTemplate && <span style={{ fontWeight: 800, fontSize: 11, color: "#9a3412", background: "#ffedd5", border: "1px solid #fdba74", padding: "2px 8px", borderRadius: 6 }}>⭐ 표준</span>}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--fg-3)" }}>{e.company} · 생성: {(e.createdAt || "").slice(0, 10)}</div>
                        </div>
                        <span style={{ fontSize: 11, padding: "3px 10px", borderRadius: 99, fontWeight: 700,
                          background: badge.bg, color: badge.fg }}>
                          {badge.text}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button onClick={() => startEvaluation(e)}
                          style={{ flex: "1 1 110px", padding: "8px 12px", background: selectedType.color, color: "#fff", border: "none", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                          {!canWriteRisk ? "보기" : prog.allDone ? "조회/수정" : "이어서 작성"} →
                        </button>
                        {canWriteRisk && !e.isTemplate && (
                          <button onClick={() => setCopySrc(e)} title="이 평가를 복사해 다른 근무지나 사업장의 평가를 만듭니다"
                            style={{ flex: "1 1 90px", padding: "8px 12px", background: "var(--card-bg)", color: selectedType.color, border: `1px solid ${selectedType.color}`, borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
                            복제하기
                          </button>
                        )}
                        {canTpl && selectedType.id === "initial" && (
                          <button onClick={() => toggleTemplate(e)} title={e.isTemplate ? "표준 해제" : "표준으로 지정"}
                            style={{ padding: "8px 10px", background: e.isTemplate ? "#ffedd5" : "#fff", color: "#9a3412", border: "1px solid #fdba74", borderRadius: 6, fontSize: 12, cursor: "pointer", fontWeight: 700, whiteSpace: "nowrap" }}>
                            {e.isTemplate ? "⭐ 표준" : "표준 지정"}
                          </button>
                        )}
                        {canTpl && selectedType.id !== "initial" && prog.allDone && (
                          <button onClick={() => copyToInitialTemplate(e)} title="이 평가를 최초로 복사하고 표준으로 지정"
                            style={{ padding: "8px 10px", background: "#fff", color: "#9a3412", border: "1px solid #fdba74", borderRadius: 6, fontSize: 12, cursor: "pointer", fontWeight: 700, whiteSpace: "nowrap" }}>
                            최초 표준으로 복사
                          </button>
                        )}
                        {canDelete(e) && !e.isTemplate && (
                          <button onClick={() => handleDelete(e.evalId, label)}
                            title="삭제"
                            style={{ padding: "8px 10px", background: "#fff", color: "#dc2626", border: "1px solid #fca5a5", borderRadius: 6, fontSize: 12, cursor: "pointer" }}>
                            🗑
                          </button>
                        )}
                      </div>
                      {/* 결재 요청 전송 UI 제거 (추후 도입 예정) */}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 새 평가 작성 모달 ── */}
      {showNewModal && selectedType && (
        <div onClick={closeNewModal}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div onClick={e => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 12, padding: "26px 28px", maxWidth: 480, width: "90%", boxShadow: "0 20px 50px rgba(0,0,0,0.25)" }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
              새 {selectedType.label}
            </h2>
            <div style={{ fontSize: 12, color: "var(--fg-3)", marginBottom: 18 }}>
              {selectedCompany} 의 새 평가를 작성합니다.
            </div>

            {/* 사업장명 (모든 종류 공통) */}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                사업장명 <span style={{ color: "#dc2626" }}>*</span>
                <span style={{ color: "var(--fg-3)", fontSize: 11, fontWeight: 400, marginLeft: 6 }}>
                  (등록된 사업장은 목록에서 선택하면 사업장 계정과 자동 연동됩니다)
                </span>
              </label>
              <SiteNameSelect sites={companySites} name={newSiteName} onName={setNewSiteName} />
              {newSiteName.trim() && !companySites.some(s => normSite(s.사업장명 || s.name) === normSite(newSiteName)) && companySites.length > 0 && (
                <div style={{ fontSize: 11, color: "#b45309", marginTop: 5 }}>
                  ⚠ 등록된 사업장명과 정확히 일치해야 해당 사업장 계정에서 보입니다. 목록에서 선택하세요.
                </div>
              )}
            </div>

            {selectedType.id === "occasional" ? (
              <>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6 }}>평가 일자</label>
                  <KDate block value={newDate} onChange={e => setNewDate(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", border: "1px solid var(--line)", borderRadius: 6, fontSize: 13 }} />
                </div>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6 }}>사유 (해당 항목 선택) *</label>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", border: "1px solid var(--line)", borderRadius: 6, background: "var(--bg-sunk)" }}>
                    {OCCASIONAL_REASONS.map(label => {
                      const checked = reasonChecks.includes(label);
                      return (
                        <label key={label} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, cursor: "pointer", lineHeight: 1.4 }}>
                          <input type="checkbox" checked={checked} onChange={() => toggleReason(label)} style={{ marginTop: 2, flexShrink: 0 }} />
                          <span style={{ color: checked ? "var(--fg)" : "var(--fg-2)", fontWeight: checked ? 600 : 400 }}>{label}</span>
                        </label>
                      );
                    })}
                  </div>
                  <input value={reasonEtc} onChange={e => setReasonEtc(e.target.value)}
                    placeholder="기타 상세 내용 (선택) 예: 지게차 사고 발생"
                    style={{ width: "100%", marginTop: 8, padding: "8px 12px", border: "1px solid var(--line)", borderRadius: 6, fontSize: 13 }} />
                </div>
              </>
            ) : (
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6 }}>평가 연도</label>
                <input type="number" value={newYear} onChange={e => setNewYear(parseInt(e.target.value) || new Date().getFullYear())}
                  min="2000" max="2100"
                  style={{ width: "100%", padding: "8px 12px", border: "1px solid var(--line)", borderRadius: 6, fontSize: 13 }} />
              </div>
            )}

            {/* 작년 데이터 복제 옵션 */}
            {cloneCandidates.length > 0 && (
              <div style={{ marginBottom: 18, padding: "12px 14px", background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 8 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6, color: "#166534" }}>
                  기존 평가 복제 (선택사항)
                </label>
                <KSelect value={cloneFromId} onChange={setCloneFromId}
                  style={{ padding: "7px 30px 7px 10px", border: "1px solid #86efac", fontSize: 12 }}
                  options={[{ value: "", label: "빈 양식으로 시작" }, ...cloneCandidates.map(c => ({
                    value: String(c.evalId),
                    label: `${c.type === "occasional" ? `${c.date} (${c.사유 || "사유 없음"})` : `${c.year}년`} ${getEvalSiteName(c) || "사업장명 미입력"} 복제해서 시작`,
                  }))]} />
              </div>
            )}

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button onClick={closeNewModal}
                style={{ padding: "8px 16px", background: "none", border: "1px solid var(--line)", borderRadius: 6, cursor: "pointer", fontSize: 13 }}>
                취소
              </button>
              <button onClick={handleCreateNew}
                style={{ padding: "8px 18px", background: selectedType.color, color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 700 }}>
                작성 시작 →
              </button>
            </div>
          </div>
        </div>
      )}

      {copySrc && (
        <RiskCloneModal src={copySrc} normSite={normSite} onClose={() => setCopySrc(null)}
          sites={cloneSitesOf(copySrc)} known={genSites}
          onDone={(made) => { setCopySrc(null); refreshList(); window.alert(`${made.length}곳의 평가를 만들었습니다.\n\n${made.map(m => m.사업장명).join("\n")}\n\n목록에서 「이어서 작성」을 눌러 근무지에 맞게 고쳐 주세요.`); }} />
      )}

      {/* ── 최초평가 가져오기 모달 ── */}
      {showGenModal && (
        <div onClick={() => setShowGenModal(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "grid", placeItems: "center", zIndex: 1000, padding: 16 }}>
          <div onClick={ev => ev.stopPropagation()}
            style={{ background: "var(--card-bg)", borderRadius: 14, padding: 24, width: "min(560px, 100%)", maxHeight: "88vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#9a3412", marginBottom: 6 }}>우리 사업장으로 가져오기</div>
            <div style={{ fontSize: 13, color: "var(--fg-2)", lineHeight: 1.6, marginBottom: 16 }}>
              위험성평가를 한 번도 한 적이 없는 사업장을 위한 자료입니다. 표준 최초평가를 골라 우리 사업장으로 가져오면 <b>임시저장</b>으로 생성됩니다. 작성일은 <b>{genDate().replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1년 $2월 $3일")}</b>로 들어가며, 내용을 확인한 뒤 제출하세요.
            </div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }}>사업장명</label>
            <div style={{ marginBottom: 16 }}>
              <SiteNameSelect sites={genSites} name={genSiteName} onName={setGenSiteName} />
              {genSites.length === 0 && <div style={{ fontSize: 12.5, color: "var(--danger)", marginTop: 6 }}>담당 사업장이 지정되어 있지 않습니다. 관리자나 팀장에게 담당 사업장 지정을 요청해 주세요.</div>}
            </div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 }}>표준 최초평가 선택</label>
            {noOwnTemplate && initialTemplates.length > 0 && <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--fg-2)", background: "var(--bg-sunk)", borderRadius: 8, padding: "10px 12px", marginBottom: 8 }}>{myCompanies[0]} 표준은 아직 없습니다. 다른 본부 표준을 가져오면 <b>우리 본부에도 있는 공정표만</b> 복사되므로, 나머지 공정은 직접 작성해야 합니다.</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 18 }}>
              {initialTemplates.map(t => {
                const sel = genTemplateId === t.evalId;
                return (
                  <div key={t.evalId} onClick={() => setGenTemplateId(t.evalId)}
                    style={{ padding: "12px 14px", border: `2px solid ${sel ? "#ea580c" : "var(--line)"}`, background: sel ? "#fff7ed" : "var(--card-bg)", borderRadius: 10, cursor: "pointer" }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{t.company}</div>
                    <div style={{ fontSize: 12, color: "var(--fg-3)", marginTop: 2 }}>{t.사업장명 ? `표준본: ${t.사업장명}` : "표준 최초평가"}</div>
                  </div>
                );
              })}
              {initialTemplates.length === 0 && <div style={{ fontSize: 13, color: "var(--fg-3)" }}>아직 등록된 표준 최초평가가 없습니다. 본사에 문의하세요.</div>}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button onClick={() => setShowGenModal(false)}
                style={{ padding: "8px 16px", background: "none", border: "1px solid var(--line)", borderRadius: 6, cursor: "pointer", fontSize: 13 }}>취소</button>
              <button onClick={handleGenCreate}
                style={{ padding: "8px 18px", background: "#c2410c", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 700 }}>가져오기</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ── 서명 패드 (마우스/터치로 직접 서명) ──
const SignaturePad = ({ value, onChange, width = 160, height = 64, disabled = false }) => {
  const canvasRef = React.useRef(null);
  const drawingRef = React.useRef(false);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1e3a8a";
    ctx.clearRect(0, 0, width, height);
    if (value) {
      const img = new Image();
      img.onload = () => { ctx.clearRect(0, 0, width, height); ctx.drawImage(img, 0, 0); };
      img.src = value;
    }
  }, [value, width, height]);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const cx = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
    const cy = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
    return { x: (cx - rect.left) * sx, y: (cy - rect.top) * sy };
  };
  const start = (e) => {
    if (disabled) return;
    e.preventDefault();
    drawingRef.current = true;
    const ctx = canvasRef.current.getContext("2d");
    const { x, y } = getPos(e);
    ctx.beginPath(); ctx.moveTo(x, y);
  };
  const move = (e) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext("2d");
    const { x, y } = getPos(e);
    ctx.lineTo(x, y); ctx.stroke();
  };
  const end = (e) => {
    if (!drawingRef.current) return;
    e?.preventDefault?.();
    drawingRef.current = false;
    onChange(canvasRef.current.toDataURL("image/png"));
  };
  const clear = () => {
    const ctx = canvasRef.current.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    onChange("");
  };

  return (
    <div style={{ display: "inline-block" }}>
      <canvas ref={canvasRef} width={width} height={height}
        style={{ border: value ? "none" : "1px dashed #bbb", background: "#fff", cursor: disabled ? "default" : "crosshair", display: "block", touchAction: "none", width, height }}
        onMouseDown={start} onMouseMove={move} onMouseUp={end} onMouseLeave={end}
        onTouchStart={start} onTouchMove={move} onTouchEnd={end} />
      {!disabled && (
        <button type="button" onClick={clear} className="no-print"
          style={{ fontSize: 10, marginTop: 2, padding: "1px 6px", border: "1px solid #ddd", borderRadius: 4, background: "#fff", cursor: "pointer", color: "#666" }}>
          지우기
        </button>
      )}
    </div>
  );
};

// ── 평가 단계 안내 (6단계 순서도) ──
// 평가 선택 후 표지로 바로 가지 않고 전체 흐름을 보여주는 화면
const RiskOverviewView = ({ onNav, currentUser }) => {
  const ctx = getEvalContext();
  const company = ctx?.company || localStorage.getItem(RISK_COMPANY_KEY) || "";
  const evalId  = ctx?.evalId  || "";

  // 컨텍스트 없을 때: 평가 목록으로 안내
  if (!ctx || !evalId) {
    return (
      <div className="content">
        <style>{RISK_STYLE}</style>
        <div style={{ padding: "60px 24px", textAlign: "center", color: "var(--fg-3)" }}>
          <Icon name="alert" size={40} />
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 14, color: "var(--fg-1)" }}>
            평가를 먼저 선택해주세요
          </div>
          <div style={{ fontSize: 13, marginTop: 8 }}>
            위험성평가 목록에서 작성할 평가를 선택하거나 새로 만들어주세요.
          </div>
          <button onClick={() => onNav({ name: "risk-assessment", list: true })}
            style={{ marginTop: 20, padding: "10px 24px", background: "var(--primary)", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
            평가 목록으로 →
          </button>
        </div>
      </div>
    );
  }

  // 보기만 하는 화면: 임원·열람 전용, 또는 시스템 관리자가 아닌 사람이 연 표준 자료
  const isTpl = riskIsLockedTemplate(evalId), lookOnly = isTpl || riskIsReadOnly();

  // 각 단계 완료 상태 계산
  const stepStatus = (route) => {
    const stepKey = route.replace("risk-", "");  // "risk-cover" → "cover"
    if (stepKey === "table") {
      // STEP 4는 공정별 저장이므로 별도 처리
      const companyTypes = RISK_COMPANIES[company] || [];
      const siteForm = riskLoad(`wv_risk_site_${evalId}`)?.form;
      const selectedTypes = Array.isArray(siteForm?.관리분야선택) ? siteForm.관리분야선택 : null;
      const allTypes = (selectedTypes?.length > 0)
        ? companyTypes.filter(t => selectedTypes.includes(t))
        : companyTypes;
      if (allTypes.length === 0) return { state: "empty", label: "대기" };
      const saved = allTypes.filter(t => riskLoad(`wv_risk_table_${evalId}_${t}`));
      if (saved.length === 0) return { state: "empty", label: "대기" };
      if (saved.length === allTypes.length) return { state: "done", label: `완료 (${saved.length}/${allTypes.length})` };
      return { state: "progress", label: `진행 중 (${saved.length}/${allTypes.length})` };
    }
    const saved = !!riskLoad(`wv_risk_${stepKey}_${evalId}`);
    return saved ? { state: "done", label: "완료" } : { state: "empty", label: "대기" };
  };

  // 다음 미작성 단계 찾기
  const nextStepInfo = RISK_STEPS.find(s => stepStatus(s.route).state !== "done") || RISK_STEPS[0];
  const allDone = RISK_STEPS.every(s => stepStatus(s.route).state === "done");
  const submission = getRiskSubmissionStatus(evalId);

  return (
    <div className="content" style={{ maxWidth: 1100 }}>
      <style>{RISK_STYLE}</style>
      <RiskKeptNotice />
      {/* 헤더 */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <button className="risk-back-btn" onClick={() => onNav({ name: "risk-assessment", list: true })}>
          <Icon name="arrow-left" size={14} /> 평가 목록으로
        </button>
        <RiskEvalContextBadge ctx={ctx} />
      </div>

      <div className="content-hd" style={{ marginBottom: 6 }}>
        <div>
          <h1 className="content-title">{lookOnly ? "위험성평가 내용 보기" : "위험성평가 작성 단계"}</h1>
          <div className="content-sub">
            {isTpl && lookOnly ? "본보기로 쓰는 표준 자료입니다. 카드를 누르면 단계별 내용을 볼 수 있고, 고치거나 저장할 수는 없습니다."
              : lookOnly ? "카드를 누르면 단계별 내용을 볼 수 있습니다. 이 계정은 보기만 할 수 있습니다."
              : "아래 6단계를 차례로 작성하세요. 각 카드를 클릭하면 해당 단계로 이동합니다."}
          </div>
        </div>
      </div>

      {/* 진행 상태 패널 */}
      {!lookOnly && <div style={{
        marginTop: 18, marginBottom: 22, padding: "16px 20px", borderRadius: 12,
        background: allDone ? "#f0fdf4" : "#eff6ff",
        border: `1.5px solid ${allDone ? "#16a34a" : "#3b82f6"}`,
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap",
      }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 15, fontWeight: 800, color: allDone ? "#166534" : "#1e40af", marginBottom: 4 }}>
            {allDone ? <>🎉 모든 단계 작성 완료!</> : <>📋 단계별로 작성 진행 중</>}
          </div>
          <div style={{ fontSize: 12, color: allDone ? "#15803d" : "#1d4ed8", lineHeight: 1.6 }}>
            {allDone
              ? <>모든 단계 작성이 끝났습니다.</>
              : <>다음 미작성 단계: <b style={{ color: nextStepInfo.color }}>STEP {nextStepInfo.step}. {nextStepInfo.label.replace(/\n/g, " ")}</b></>
            }
          </div>
        </div>
        {!allDone && (
          <button onClick={() => onNav({ name: nextStepInfo.route })}
            style={{
              padding: "11px 22px", background: nextStepInfo.color, color: "#fff", border: "none",
              borderRadius: 8, fontSize: 14, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
            }}>
            ▶ STEP {nextStepInfo.step} 작성하기 →
          </button>
        )}
      </div>}

      {/* 6단계 카드 그리드 */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
        {RISK_STEPS.map((step, idx) => {
          const status = stepStatus(step.route);
          const isNext = !lookOnly && !allDone && step.step === nextStepInfo.step;
          const stateColor = status.state === "done" ? "#16a34a" : (status.state === "progress" ? "#f59e0b" : "#94a3b8");
          const stateBg = status.state === "done" ? "#dcfce7" : (status.state === "progress" ? "#fef3c7" : "#f1f5f9");
          return (
            <div key={step.step}
              onClick={() => onNav({ name: step.route })}
              style={{
                position: "relative",
                background: "var(--card-bg)",
                border: isNext ? `2.5px solid ${step.color}` : "1.5px solid var(--line)",
                borderRadius: 14, padding: "20px 18px", cursor: "pointer",
                transition: "transform 0.15s, box-shadow 0.15s",
                boxShadow: isNext ? `0 6px 20px ${step.color}33` : "0 1px 3px rgba(0,0,0,0.04)",
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = `0 10px 24px ${step.color}33`; }}
              onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = isNext ? `0 6px 20px ${step.color}33` : "0 1px 3px rgba(0,0,0,0.04)"; }}
            >
              {/* "지금 작성" 강조 배지 (다음 단계) */}
              {isNext && (
                <div style={{
                  position: "absolute", top: -10, left: 16,
                  background: step.color, color: "#fff",
                  padding: "3px 10px", borderRadius: 99, fontSize: 11, fontWeight: 800,
                  boxShadow: `0 3px 8px ${step.color}55`,
                }}>
                  ▶ 지금 작성
                </div>
              )}

              {/* 상태 배지 (오른쪽 상단) */}
              <div style={{
                position: "absolute", top: 14, right: 14,
                background: stateBg, color: stateColor,
                padding: "3px 10px", borderRadius: 99, fontSize: 10, fontWeight: 700,
                display: "flex", alignItems: "center", gap: 4,
              }}>
                {status.state === "done" && "✓"} {status.label}
              </div>

              {/* 메인 콘텐츠 */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12,
                  background: step.color, color: "#fff",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 18, fontWeight: 800, flexShrink: 0,
                  boxShadow: `0 4px 10px ${step.color}55`,
                }}>
                  {step.step}
                </div>
                <div style={{ flex: 1, minWidth: 0, paddingTop: 4 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "var(--fg-1)", lineHeight: 1.3, marginBottom: 6 }}>
                    {step.label.replace(/\n/g, " ")}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--fg-3)", lineHeight: 1.5 }}>
                    {step.desc}
                  </div>
                </div>
              </div>

              {/* 이동 안내 (하단) */}
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)", fontSize: 11, color: step.color, fontWeight: 600, textAlign: "right" }}>
                작성하러 가기 →
              </div>
            </div>
          );
        })}
      </div>

      {/* ── 전체 출력 강조 영역 (6단계 완료 후) ── */}
      <div style={{ marginTop: 18, position: "relative" }}>
        {/* 화살표 ↓ (카드 → 버튼 연결) */}
        <div style={{
          textAlign: "center", marginBottom: 6,
          fontSize: 22, fontWeight: 900,
          color: allDone ? "#16a34a" : "#cbd5e1",
          letterSpacing: 4, lineHeight: 1,
          animation: allDone ? "bounceArrow 1.5s ease-in-out infinite" : "none",
        }}>
          ↓↓↓
        </div>
        <style>{`
          @keyframes bounceArrow {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(6px); }
          }
        `}</style>
        {/* 전체 출력 버튼 박스 */}
        <div style={{
          padding: "20px 24px", borderRadius: 14,
          background: allDone ? "linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)" : "#f8fafc",
          border: `2.5px ${allDone ? "solid" : "dashed"} ${allDone ? "#16a34a" : "#cbd5e1"}`,
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap",
          boxShadow: allDone ? "0 6px 20px rgba(22, 163, 74, 0.2)" : "none",
        }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: allDone ? "#166534" : "#64748b", marginBottom: 4, display: "flex", alignItems: "center", gap: 8 }}>
              📄 {allDone ? "전체 출력 가능!" : "전체 출력 (모든 단계 완료 후 사용 가능)"}
            </div>
            <div style={{ fontSize: 12, color: allDone ? "#15803d" : "#94a3b8", lineHeight: 1.6 }}>
              {allDone
                ? <>6단계 양식을 미리보기 후 <b>서버에서 PDF로 생성·다운로드</b>합니다.</>
                : <>6단계 모두 작성 완료 후 출력할 수 있습니다. <b>(현재 {RISK_STEPS.filter(s => stepStatus(s.route).state === "done").length}/6 단계 완료)</b></>
              }
            </div>
          </div>
          <button onClick={() => onNav({ name: "risk-print-all" })}
            disabled={!allDone}
            style={{
              padding: "14px 28px",
              background: allDone ? "#16a34a" : "#cbd5e1",
              color: "#fff", border: "none", borderRadius: 10,
              fontSize: 15, fontWeight: 800,
              cursor: allDone ? "pointer" : "not-allowed",
              whiteSpace: "nowrap",
              boxShadow: allDone ? "0 4px 12px rgba(22, 163, 74, 0.4)" : "none",
              display: "flex", alignItems: "center", gap: 8,
            }}>
            📄 전체 출력 {allDone ? "→" : "🔒"}
          </button>
        </div>
      </div>

      {/* 보조 서류 (필요 시 별도 작성·인쇄) */}
      <div style={{ marginTop: 22, padding: "18px 22px", background: "var(--bg-sunk)", borderRadius: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--fg-2)", marginBottom: 12 }}>📎 보조 서류 (필요 시 별도 작성·출력)</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
          {[
            { label: "사진대지", icon: "image", route: "risk-meeting-photos", desc: "회의·전파교육 사진 첨부 및 출력", color: "#8b5cf6" },
            { label: "참석자 명단", icon: "users", route: "risk-attendees", desc: "교육 참석자 추가 명단", color: "#0ea5e9" },
            { label: "추정기준", icon: "chart", route: "risk-criteria", desc: "3×3 위험성 추정 행렬", color: "#16a34a" },
            { label: "유해위험요인 분류표", icon: "list", route: "risk-hazard-types", desc: "위험분류·재해유형 참고표", color: "#f59e0b" },
          ].map(item => (
            <button key={item.route} onClick={() => {
                // 보조서류에서 직접 진입 시: 회의/교육 컨텍스트 잔재 제거 → "직접 진입"으로 인식
                // (참석자명단에서 "교육명" 자동입력 / 사진대지에서 회의·교육 데이터 자동연동 방지)
                if (item.route === "risk-attendees" || item.route === "risk-meeting-photos") {
                  localStorage.removeItem("wv_risk_photo_context");
                }
                onNav({ name: item.route });
              }}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "var(--card-bg)", border: "1px solid var(--line)", borderRadius: 10, cursor: "pointer", fontSize: 13, textAlign: "left", transition: "transform 0.1s, box-shadow 0.1s" }}
              onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = `0 4px 10px ${item.color}33`; }}
              onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "none"; }}>
              <Icon name={item.icon} size={18} style={{ color: item.color, flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: "var(--fg-1)" }}>{item.label}</div>
                <div style={{ fontSize: 11, color: "var(--fg-3)", marginTop: 2 }}>{item.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 안내 */}
      <div style={{ marginTop: 14, padding: "12px 16px", background: "var(--bg-sunk)", borderRadius: 10, fontSize: 12, color: "var(--fg-2)", lineHeight: 1.6 }}>
        💡 <b>안내:</b> 단계는 순서대로 작성하는 것을 권장하지만, 원하는 단계로 자유롭게 이동할 수 있습니다.
      </div>
    </div>
  );
};

// ── STEP 1: 표지 ──
const RiskCoverView = ({ onNav, currentUser }) => {
  const info = RISK_STEPS[0];
  const ctx = getEvalContext();
  const company = ctx?.company || localStorage.getItem(RISK_COMPANY_KEY) || "";
  const evalId  = ctx?.evalId  || "";
  const SAVE_KEY = evalId ? `wv_risk_cover_${evalId}` : `wv_risk_cover_${company}`;
  const _saved = riskLoad(SAVE_KEY);
  const defaults = {
    사업장명: ctx?.사업장명 || "",  // 평가 컨텍스트의 사업장명 자동 채우기
    평가기간_시작: "",
    평가기간_종료: "",
    관리감독자_성명: "",
    관리감독자_서명: "",
    관리감독자_일자: new Date().toISOString().slice(0, 10),
    근로자대표_성명: "",
    근로자대표_서명: "",
    근로자대표_일자: "",
    안전관리자_성명: "",
    안전관리자_서명: "",
    안전관리자_일자: "",
    안전보건관리책임자_성명: "",
    안전보건관리책임자_서명: "",
    안전보건관리책임자_일자: "",
    상태: "작성중",
    전송일시: "",
  };
  const [form, setForm] = React.useState({ ...defaults, ...(_saved?.form || {}) });
  const [savedAt, setSavedAt] = React.useState(_saved?._savedAt || "");
  const upd = (k, v) => setForm(s => ({ ...s, [k]: v }));
  const handleSave = () => {
    const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    riskSave(SAVE_KEY, { form, _savedAt: at });
    setSavedAt(at);
  };
  // 전송 로직은 STEP 6(결과 전파교육) 또는 평가 목록에서 처리 — 표지에서는 상태만 표시

  const sent = form.상태 === "전송됨";

  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <style>{RISK_STYLE}</style>
      <style>{`
        @media print { .cover-edit-only { display: none !important; } }
        .cover-line-input { border: none; border-bottom: 1px solid #888; background: transparent; text-align: center; font-family: inherit; outline: none; padding: 2px 6px; }
        .cover-line-input:focus { border-bottom-color: #1e5fcf; }
      `}</style>
      <RiskSubHeader onNav={onNav} stepInfo={info} />
      <RiskStepPanel
        stepNum={info.step} stepLabel={info.label.replace(/\n/g, " ")} stepColor={info.color}
        saved={!!_saved} savedAt={savedAt} onSave={handleSave}
        onNav={onNav} nextRoute="risk-site" nextLabel="다음 → 사업장 정보"
      />

      <div className="risk-form-card risk-print-area cover-page"
        style={{ padding: "60px 60px 50px", height: 1300, display: "flex", flexDirection: "column", border: "1.5px solid #000", borderRadius: 0, background: "#fff" }}>
        {/* 상단 정보 (편집화면만) */}
        <div className="cover-edit-only" style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 10, flexWrap: "wrap", flex: "0 0 auto" }}>
          {company && (
            <span style={{ fontSize: 12, background: "var(--primary-soft)", color: "var(--primary)", padding: "3px 12px", borderRadius: 99, fontWeight: 600 }}>{company}</span>
          )}
          <span style={{ fontSize: 12, background: sent ? "#dcfce7" : "#fef3c7", color: sent ? "#166534" : "#92400e", padding: "3px 12px", borderRadius: 99, fontWeight: 600 }}>
            {sent ? `✓ 전송됨 · ${form.전송일시}` : "📝 작성중"}
          </span>
        </div>

        <div className="cover-flex-spacer" style={{ flex: "3 1 0" }} />

        {/* 제목 — 평가 유형(수시/정기/최초)을 앞에 표기. 두 줄로 고정 표시 */}
        <h1 style={{ textAlign: "center", fontSize: 46, fontWeight: 900, margin: 0, letterSpacing: 8, color: "#111", flex: "0 0 auto", lineHeight: 1.3 }}>
          <span style={{ display: "block" }}>{ctx?.type === "occasional" ? "수시 " : ctx?.type === "regular" ? "정기 " : ctx?.type === "initial" ? "최초 " : ""}위험성평가</span>
          <span style={{ display: "block" }}>이행 및 조치결과</span>
        </h1>

        <div className="cover-flex-spacer" style={{ flex: "2.9 1 0" }} />

        {/* 사업장명 + 기간 (중앙) */}
        <div style={{ flex: "0 0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 22 }}>
            <span style={{ fontSize: 26, color: "#111", fontStyle: "normal", fontWeight: 700, marginRight: 10 }}>사업장명 :</span>
            <input className="cover-line-input" value={form.사업장명} onChange={e => upd("사업장명", e.target.value)}
              placeholder="입력" style={{ fontSize: 26, color: "#000", minWidth: 280, fontStyle: "normal" }} />
          </div>
          <div style={{ textAlign: "center", fontSize: 21, color: "#111", fontStyle: "normal", fontWeight: 600 }}>
            (&nbsp;
            <KDate className="cover-line-input" value={form.평가기간_시작} onChange={e => upd("평가기간_시작", e.target.value)}
              style={{ width: 170, fontSize: 19, color: "#000", fontStyle: "normal", textAlign: "center" }} />
            &nbsp; ~ &nbsp;
            <KDate className="cover-line-input" value={form.평가기간_종료} onChange={e => upd("평가기간_종료", e.target.value)}
              style={{ width: 170, fontSize: 19, color: "#000", fontStyle: "normal", textAlign: "center" }} />
            &nbsp;)
          </div>
        </div>

        {/* 수시 평가 사유 (수시일 때만 표지에 표기) */}
        {ctx?.type === "occasional" && ctx?.사유 && (
          <div style={{ flex: "0 0 auto", textAlign: "center", marginTop: 30, maxWidth: 820, marginLeft: "auto", marginRight: "auto" }}>
            <div style={{ fontSize: 19, fontWeight: 700, color: "#111", marginBottom: 8 }}>수시 평가 사유</div>
            <div style={{ fontSize: 17, color: "#000", lineHeight: 1.6, fontWeight: 500 }}>{ctx.사유}</div>
          </div>
        )}

        <div className="cover-flex-spacer" style={{ flex: "2.2 1 0" }} />

        {/* 결재란 (사진 양식: 중하단 약 70-82%) */}
        <div style={{ display: "flex", justifyContent: "center", flex: "0 0 auto" }}>
          <div>
            <table style={{ borderCollapse: "collapse", width: 560, background: "#fff", tableLayout: "fixed" }}>
              <colgroup>
                <col style={{ width: 60 }} />
                <col style={{ width: 125 }} /><col style={{ width: 125 }} />
                <col style={{ width: 125 }} /><col style={{ width: 125 }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={{ width: 60, border: "1px solid #555", padding: "10px 2px", fontSize: 14, fontWeight: 700, background: "#fafafa", letterSpacing: 4 }}>구&nbsp;분</th>
                  {[
                    { label: "작 성", ls: 4 },
                    { label: "근로자대표\n검 토", ls: 1 },
                    { label: "검 토", ls: 4 },
                    { label: "승 인", ls: 4 },
                  ].map((h, i) => (
                    <th key={i} style={{ width: 125, border: "1px solid #555", padding: "10px 2px", fontSize: 14, fontWeight: 700, background: "#fafafa", letterSpacing: h.ls, lineHeight: 1.25, whiteSpace: "pre-line" }}>{h.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* 성명 */}
                <tr>
                  <td style={{ border: "1px solid #555", padding: "10px 2px", textAlign: "center", fontSize: 14, fontWeight: 600, background: "#fafafa" }}>성명</td>
                  {["관리감독자_성명", "근로자대표_성명", "안전관리자_성명", "안전보건관리책임자_성명"].map(k => (
                    <td key={k} style={{ border: "1px solid #555", height: 42, padding: "4px 6px", textAlign: "center" }}>
                      <input value={form[k]} onChange={e => upd(k, e.target.value)}
                        style={{ width: "100%", border: "none", textAlign: "center", fontSize: 15, background: "transparent", outline: "none", fontFamily: "inherit" }} />
                    </td>
                  ))}
                </tr>
                {/* 서명 — 패드 제거, 종이 인쇄 후 직접 서명용 빈 박스만 유지 */}
                <tr>
                  <td style={{ border: "1px solid #555", padding: "10px 2px", textAlign: "center", fontSize: 14, fontWeight: 600, background: "#fafafa", lineHeight: 1.3 }}>서명<br/>(확인)</td>
                  {["관리감독자_서명", "근로자대표_서명", "안전관리자_서명", "안전보건관리책임자_서명"].map(k => (
                    <td key={k} style={{ border: "1px solid #555", height: 90, padding: "4px", textAlign: "center", verticalAlign: "middle" }}></td>
                  ))}
                </tr>
                {/* 일자 */}
                <tr>
                  <td style={{ border: "1px solid #555", padding: "10px 2px", textAlign: "center", fontSize: 14, fontWeight: 600, background: "#fafafa" }}>일자</td>
                  {["관리감독자_일자", "근로자대표_일자", "안전관리자_일자", "안전보건관리책임자_일자"].map(k => (
                    <td key={k} style={{ border: "1px solid #555", height: 42, padding: "4px 6px", textAlign: "center" }}>
                      <KDate block value={form[k]} onChange={e => upd(k, e.target.value)}
                        style={{ width: "100%", border: "none", textAlign: "center", fontSize: 13, background: "transparent", outline: "none", fontFamily: "inherit" }} />
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="cover-flex-spacer" style={{ flex: "1.5 1 0" }} />

        {/* 회사 로고 (결재표 바로 아래, 페이지 하단) */}
        <div style={{ textAlign: "center", flex: "0 0 auto" }}>
          <img src="assets/logo-will-vision2.png" alt="㈜윌앤비전"
            style={{ height: 70, width: "auto", objectFit: "contain" }} />
        </div>

        <div className="cover-flex-spacer" style={{ flex: "0.4 1 0" }} />
      </div>

      {/* 하단 RiskNav 제거: 모든 액션은 상단 RiskStepPanel에서 처리 */}
    </div>
  );
};

// ── STEP 2: 사업장 정보 ──
const RiskSiteView = ({ onNav, currentUser }) => {
  const info = RISK_STEPS[1];
  const ctx = getEvalContext();
  const company = ctx?.company || localStorage.getItem(RISK_COMPANY_KEY) || "";
  const evalId  = ctx?.evalId  || "";
  const SAVE_KEY = evalId ? `wv_risk_site_${evalId}` : `wv_risk_site_${company}`;
  const _saved = riskLoad(SAVE_KEY);
  // 표지(STEP1)의 평가기간을 평가진행기간 기본값으로 연동 (사용자가 수정 가능)
  const _coverForm = evalId ? riskLoad(`wv_risk_cover_${evalId}`)?.form : null;
  const teamProcesses = company ? (RISK_COMPANIES[company] || []) : [];
  const defaults = {
    사업장명:        ctx?.사업장명 || "",  // 새 평가 작성 시 입력한 사업장명 사용 (본부명 아님)
    사업주명:        "",
    업종:            "",
    근로자수:        "",
    주소:            "",
    참여자:          "",
    평가진행기간_시작: _coverForm?.평가기간_시작 || "",
    평가진행기간_종료: _coverForm?.평가기간_종료 || "",
    업종중분류:      "",
    업종소분류:      "",
    관리분야선택:    teamProcesses,      // 기본값: 팀의 모든 공정 선택됨
    공정커스텀:      {},                 // { "시설관리": { equip: "...", mat: "..." }, ... } 공정별 설비/물질 사용자 수정값
    비고:            "",
  };
  const [form, setForm] = React.useState({ ...defaults, ...(_saved?.form || {}) });
  const [savedAt, setSavedAt] = React.useState(_saved?._savedAt || "");
  const upd = (k, v) => setForm(s => ({ ...s, [k]: v }));
  const toggleField = (proc) => setForm(s => ({
    ...s,
    관리분야선택: s.관리분야선택.includes(proc)
      ? s.관리분야선택.filter(p => p !== proc)
      : [...s.관리분야선택, proc],
  }));
  // 공정별 설비/물질 커스텀 값 조회 (없으면 PROCESS_INFO 기본값)
  const getProcField = (proc, field) => {
    const custom = form.공정커스텀?.[proc]?.[field];
    if (custom !== undefined) return custom;
    return PROCESS_INFO[proc]?.[field] ?? (field === "mat" ? "-" : "");
  };
  // 공정별 설비/물질 커스텀 값 수정
  const updProcField = (proc, field, value) => setForm(s => ({
    ...s,
    공정커스텀: {
      ...(s.공정커스텀 || {}),
      [proc]: { ...((s.공정커스텀 || {})[proc] || {}), [field]: value },
    },
  }));
  const handleSave = () => {
    const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    riskSave(SAVE_KEY, { form, _savedAt: at });
    setSavedAt(at);
  };

  // 셀 공통 스타일
  const cellLabel = { border: "1px solid #333", padding: "10px 12px", textAlign: "center", fontSize: 13, fontWeight: 700, background: "#f0f0f0", whiteSpace: "nowrap" };
  const cellInput = { border: "1px solid #333", padding: 0, background: "#fff" };
  const inp = { width: "100%", border: "none", background: "transparent", padding: "10px 12px", fontSize: 13, outline: "none", fontFamily: "inherit" };

  // 관리분야 선택 — teamProcesses(본부 공정) 순서대로 정렬 (클릭 순서가 아닌 정의 순서)
  const selectedRaw = form.관리분야선택 || [];
  const selected = teamProcesses.filter(p => selectedRaw.includes(p));

  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <style>{RISK_STYLE}</style>
      {/* 사업장 정보 표 — 인쇄 시 빈 칸도 일정 높이 유지 (화면과 동일한 비율) */}
      <style>{`
        .site-info-area .info-tbl tbody tr,
        .site-info-area .type-tbl tbody tr { height: 48px; }
        .site-info-area table tbody td { vertical-align: middle; }
        @media print {
          /* 기본정보·분류 테이블만 고정 행높이 */
          .site-info-area .info-tbl tbody tr,
          .site-info-area .type-tbl tbody tr { height: 42px !important; }
          .site-info-area .period-row { height: 50px !important; }
          /* 공정분석 테이블: 내용에 따라 자동 높이 */
          .site-info-area .proc-tbl tbody tr { height: auto !important; min-height: 70px !important; }
          .site-info-area .proc-tbl tbody td { height: auto !important; }
          .site-info-area .proc-tbl textarea { height: auto !important; min-height: 60px !important; overflow: visible !important; }
          .site-info-area table tbody td { vertical-align: middle !important; padding: 0 !important; }
          /* 관리분야 인쇄용 div는 자체 패딩 유지 */
          .site-info-area .print-mgmt-div { padding: 8px 12px !important; }
          .site-info-area table tbody td input,
          .site-info-area table tbody td textarea {
            min-height: 28pt !important;
            padding: 8px 12px !important;
            box-sizing: border-box !important;
          }
          .site-info-area .proc-tbl td input,
          .site-info-area .proc-tbl td textarea {
            min-height: 0 !important;
            padding: 8px 12px !important;
          }
          /* 빈 placeholder 인쇄 노출 방지 */
          .site-info-area input::placeholder,
          .site-info-area input::-webkit-input-placeholder {
            color: transparent !important; opacity: 0 !important;
          }
        }
      `}</style>
      <RiskSubHeader onNav={onNav} stepInfo={info} />
      <RiskStepPanel
        stepNum={info.step} stepLabel={info.label.replace(/\n/g, " ")} stepColor={info.color}
        saved={!!_saved} savedAt={savedAt} onSave={handleSave}
        onNav={onNav}
        prevRoute="risk-cover" prevLabel="이전"
        nextRoute="risk-meeting" nextLabel="다음 → 회의록"
      />

      <div className="risk-form-card risk-print-area site-info-area" style={{ padding: "40px 50px", boxShadow: "none", border: "none", background: "#fff" }}>
        <h2 style={{ textAlign: "center", fontSize: 18, fontWeight: 700, marginBottom: 28 }}>
          사업장 정보(업종별 공정/설비/물질 구분)
        </h2>

        {/* 1. 사업장 기본 정보 */}
        <table className="info-tbl" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginBottom: 28 }}>
          <colgroup>
            <col style={{ width: 110 }} />
            <col />
            <col style={{ width: 110 }} />
            <col />
          </colgroup>
          <tbody>
            <tr>
              <td style={cellLabel}>사업장명</td>
              <td style={cellInput}>
                <input value={form.사업장명} onChange={e => upd("사업장명", e.target.value)} style={inp} placeholder="㈜윌앤비전 - ○○○ 타워" />
              </td>
              <td style={cellLabel}>사업주명</td>
              <td style={cellInput}>
                <input value={form.사업주명} onChange={e => upd("사업주명", e.target.value)} style={inp} />
              </td>
            </tr>
            <tr>
              <td style={cellLabel}>업종</td>
              <td style={cellInput}>
                <input value={form.업종} onChange={e => upd("업종", e.target.value)} style={inp} placeholder="예: 사업서비스업[90104]" />
              </td>
              <td style={cellLabel}>근로자수</td>
              <td style={cellInput}>
                <input value={form.근로자수} onChange={e => upd("근로자수", e.target.value)} style={inp} placeholder="○○ 명" />
              </td>
            </tr>
            <tr>
              <td style={cellLabel}>주소</td>
              <td colSpan={3} style={cellInput}>
                <input value={form.주소} onChange={e => upd("주소", e.target.value)} style={inp} />
              </td>
            </tr>
            <tr>
              <td style={cellLabel}>참여자</td>
              <td colSpan={3} style={cellInput}>
                <input value={form.참여자} onChange={e => upd("참여자", e.target.value)} style={inp} placeholder="예: 김○○ 외 ○명" />
              </td>
            </tr>
          </tbody>
        </table>

        {/* 2. 평가진행기간 — 라벨 칸 폭을 다른 표와 동일하게(110) 맞춤 */}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginBottom: 28 }}>
          <colgroup>
            <col style={{ width: 110 }} />
            <col />
          </colgroup>
          <tbody>
            <tr className="period-row">
              <td style={cellLabel}>평가진행기간</td>
              <td style={cellInput}>
                <div style={{ display: "flex", alignItems: "center", padding: "8px 12px" }}>
                  <KDate value={form.평가진행기간_시작} onChange={e => upd("평가진행기간_시작", e.target.value)}
                    style={{ ...inp, padding: "5px 8px", width: 160, border: "1px solid #ddd", borderRadius: 4, flexShrink: 0, textAlign: "center" }} />
                  <span style={{ margin: "0 16px", flexShrink: 0 }}>~</span>
                  <KDate value={form.평가진행기간_종료} onChange={e => upd("평가진행기간_종료", e.target.value)}
                    style={{ ...inp, padding: "5px 8px", width: 160, border: "1px solid #ddd", borderRadius: 4, flexShrink: 0, textAlign: "center" }} />
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 3. 업종 분류 + 관리분야 선택 */}
        <table className="type-tbl" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginBottom: 28 }}>
          <colgroup>
            <col style={{ width: 110 }} />
            <col />
            <col style={{ width: 90 }} />
            <col style={{ width: "55%" }} />
          </colgroup>
          <tbody>
            <tr>
              <td style={cellLabel}>업종중분류</td>
              <td style={cellInput}>
                <input value={form.업종중분류} onChange={e => upd("업종중분류", e.target.value)} style={inp} placeholder="예: 사업서비스업[9010-4]" />
              </td>
              <td rowSpan={2} style={cellLabel}>관리<br/>분야</td>
              <td rowSpan={2} style={{ ...cellInput, padding: "10px 12px", verticalAlign: "middle" }}>
                {teamProcesses.length === 0 ? (
                  <span style={{ color: "#999", fontSize: 11 }}>※ 메인에서 사업장(본부)을 먼저 선택해주세요.</span>
                ) : (
                  <>
                    {/* 화면용: 토글 버튼 */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }} className="no-print">
                      {teamProcesses.map(p => {
                        const on = selected.includes(p);
                        return (
                          <button key={p} type="button" onClick={() => toggleField(p)}
                            style={{
                              padding: "4px 10px", borderRadius: 6, fontSize: 11, cursor: "pointer",
                              fontWeight: on ? 700 : 500,
                              border: on ? "1.5px solid #1e5fcf" : "1px solid #bbb",
                              background: on ? "#dbeafe" : "#fff",
                              color: on ? "#1e3a8a" : "#666",
                            }}>
                            {on ? "✓ " : ""}{p}
                          </button>
                        );
                      })}
                    </div>
                    {/* 인쇄용: 선택된 분야 텍스트 (화면 숨김 / 인쇄 표시) */}
                    <div className="print-only print-mgmt-div" style={{ fontSize: 13, color: "#000", lineHeight: 1.6, fontWeight: 600 }}>
                      {selected.length > 0 ? selected.join(" / ") : "-"}
                    </div>
                  </>
                )}
              </td>
            </tr>
            <tr>
              <td style={cellLabel}>업종소분류</td>
              <td style={cellInput}>
                <input value={form.업종소분류} onChange={e => upd("업종소분류", e.target.value)} style={inp} placeholder="예: 기타각종사업" />
              </td>
            </tr>
          </tbody>
        </table>

        {/* 4. 공정 분석 (선택된 관리분야 반영) */}
        <table className="proc-tbl" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, marginTop: 0, marginBottom: 28 }}>
          <thead>
            <tr>
              <th colSpan={5} style={{ border: "1px solid #333", padding: "10px", textAlign: "center", background: "#e0f2fe", fontWeight: 700, fontSize: 14 }}>
                공정 분석
              </th>
            </tr>
            <tr>
              <th style={{ border: "1px solid #333", padding: "8px 6px", background: "#f0f0f0", fontWeight: 700, fontSize: 12, width: 42 }}>No.</th>
              <th style={{ border: "1px solid #333", padding: "8px 6px", background: "#f0f0f0", fontWeight: 700, fontSize: 12, width: 110 }}>관리분야</th>
              <th style={{ border: "1px solid #333", padding: "8px 6px", background: "#f0f0f0", fontWeight: 700, fontSize: 12 }}>공정 설명</th>
              <th style={{ border: "1px solid #333", padding: "8px 6px", background: "#f0f0f0", fontWeight: 700, fontSize: 12, width: "23%" }}>설비</th>
              <th style={{ border: "1px solid #333", padding: "8px 6px", background: "#f0f0f0", fontWeight: 700, fontSize: 12, width: "18%" }}>물질</th>
            </tr>
          </thead>
          <tbody>
            {selected.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ border: "1px solid #333", padding: 30, textAlign: "center", color: "#999", fontSize: 12 }}>
                  ※ 위에서 관리분야를 선택하면 공정 분석 내용이 표시됩니다.
                </td>
              </tr>
            ) : (
              selected.map((p, i) => {
                const info = PROCESS_INFO[p] || { desc: "", equip: "-", mat: "-" };
                const equipVal = getProcField(p, "equip");
                const matVal   = getProcField(p, "mat");
                return (
                  <tr key={p} style={{ minHeight: 90 }}>
                    <td style={{ border: "1px solid #333", padding: "14px 8px", textAlign: "center", verticalAlign: "middle", fontWeight: 600, fontSize: 13 }}>{i + 1}</td>
                    <td style={{ border: "1px solid #333", padding: "14px 8px", textAlign: "center", verticalAlign: "middle", fontWeight: 600, fontSize: 13 }}>{p}</td>
                    <td style={{ border: "1px solid #333", padding: 0, verticalAlign: "middle" }}>
                      {/* 텍스트를 padding 있는 div로 감싸 인쇄 시에도 여백 유지 (td padding:0 규칙에 안 먹힘) */}
                      <div style={{ padding: "10px 14px", lineHeight: 1.7, fontSize: 13, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{info.desc}</div>
                    </td>
                    <td style={{ border: "1px solid #333", padding: 0, verticalAlign: "middle" }}>
                      {/* 화면용 textarea */}
                      <textarea value={equipVal} onChange={e => updProcField(p, "equip", e.target.value)}
                        rows={2} className="no-print"
                        style={{ width: "100%", minHeight: 90, border: "none", background: "transparent", padding: "14px", lineHeight: 1.7, fontSize: 13, fontFamily: "inherit", outline: "none", resize: "vertical", boxSizing: "border-box" }} />
                      {/* 인쇄용 div — textarea overflow 잘림 방지 */}
                      <div className="print-only" style={{ padding: "10px 14px", lineHeight: 1.7, fontSize: 13, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{equipVal}</div>
                    </td>
                    <td style={{ border: "1px solid #333", padding: 0, verticalAlign: "middle" }}>
                      <textarea value={matVal} onChange={e => updProcField(p, "mat", e.target.value)}
                        rows={2} className="no-print"
                        style={{ width: "100%", minHeight: 90, border: "none", background: "transparent", padding: "14px", lineHeight: 1.7, fontSize: 13, fontFamily: "inherit", outline: "none", resize: "vertical", boxSizing: "border-box" }} />
                      <div className="print-only" style={{ padding: "10px 14px", lineHeight: 1.7, fontSize: 13, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{matVal}</div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* 5. 비고 */}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginTop: 0 }}>
          <tbody>
            <tr>
              <td style={{ ...cellLabel, width: 110, verticalAlign: "top", paddingTop: 12, textDecoration: "underline" }}>비고</td>
              <td style={cellInput}>
                <textarea value={form.비고} onChange={e => upd("비고", e.target.value)}
                  rows={3} style={{ ...inp, padding: "10px 12px", resize: "vertical", minHeight: 70, fontFamily: "inherit", fontSize: 13 }}
                  placeholder="추가 사항이 있으면 작성하세요." />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 모든 액션이 상단 RiskStepPanel로 통합됨 */}
    </div>
  );
};

// ══ 공용: 회의·교육 사진대지 (편집기 + 인쇄 레이아웃) ══
// 회의록(STEP3)·전파교육(STEP6) 안에서 일지와 함께 작성, 전체출력에서 일지 다음 장으로 인쇄.
const PHOTO_SHEET_CSS = `
  .mtgphoto-drop { border: 2px dashed #cbd5e1; border-radius: 12px; padding: 24px; text-align: center; color: #94a3b8; cursor: pointer; transition: all .15s; background: #f8fafc; }
  .mtgphoto-drop.drag-over { border-color: #3b82f6; background: #eff6ff; color: #1e40af; }
  .mtgphoto-grid { display: grid; grid-template-columns: 1fr; gap: 16px; margin-top: 16px; }
  .mtgphoto-item { border: 1px solid #333; border-radius: 6px; overflow: hidden; background: #fff; display: flex; flex-direction: column; }
  .mtgphoto-item .img-wrap { background: #f5f5f5; display: flex; align-items: center; justify-content: center; min-height: 180px; position: relative; }
  .mtgphoto-item img { max-width: 100%; max-height: 360px; object-fit: contain; display: block; }
  .mtgphoto-item .caption-area { border-top: 1px solid #333; padding: 6px 10px; background: #fafafa; display: flex; align-items: center; gap: 6px; min-height: 20px; }
  .mtgphoto-item .caption-area input { flex: 1; border: none; background: transparent; outline: none; font-size: 12px; padding: 2px 0; font-family: inherit; }
  /* 출력(미리보기·인쇄) 사진대지: 한 페이지에 크게 2장 (1열 × 2행) */
  .sheet-print-area .mtgphoto-grid { grid-template-columns: 1fr !important; gap: 14px; }
  .sheet-print-area .mtgphoto-item .img-wrap { min-height: 410px; }
  .sheet-print-area .mtgphoto-item img { max-height: 440px; }
  @media print {
    .sheet-print-area .mtgphoto-grid { grid-template-columns: 1fr !important; gap: 12px !important; }
    .sheet-print-area .mtgphoto-item img { max-height: 440px !important; }
    .sheet-print-area .mtgphoto-item { break-inside: avoid; page-break-inside: avoid; }
    .sheet-print-area .mtgphoto-item:nth-child(2n):not(:last-child) { page-break-after: always; }
  }
`;

// 사진 업로드/그리드 편집 UI (controlled)
const RiskPhotoSheetEditor = ({ photos, setPhotos }) => {
  const fileInputRef = React.useRef(null);
  const [dragOver, setDragOver] = React.useState(false);
  const readFiles = (files) => {
    Array.from(files).forEach(file => {
      if (!file.type.startsWith("image/")) return;
      compressImageFile(file)
        .then(src => setPhotos(prev => [...prev, { id: Date.now() + Math.random(), src, name: file.name, caption: "" }]))
        .catch(() => {});
    });
  };
  const removePhoto = (id) => setPhotos(prev => prev.filter(p => p.id !== id));
  const updateCaption = (id, caption) => setPhotos(prev => prev.map(p => p.id === id ? { ...p, caption } : p));
  const movePhoto = (idx, dir) => setPhotos(prev => { const a = [...prev]; const t = idx + dir; if (t < 0 || t >= a.length) return a; [a[idx], a[t]] = [a[t], a[idx]]; return a; });
  return (
    <>
      <div className={"mtgphoto-drop" + (dragOver ? " drag-over" : "")} onClick={() => fileInputRef.current?.click()}
        onDrop={e => { e.preventDefault(); setDragOver(false); readFiles(e.dataTransfer.files); }}
        onDragOver={e => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)}>
        <Icon name="image" size={34} />
        <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600 }}>사진 첨부</div>
        <div style={{ marginTop: 4, fontSize: 11 }}>클릭하여 선택하거나 드래그·드롭으로 추가</div>
        <input type="file" accept="image/*" multiple ref={fileInputRef} onChange={e => { readFiles(e.target.files); e.target.value = ""; }} style={{ display: "none" }} />
      </div>
      {photos.length === 0 ? (
        <div style={{ textAlign: "center", padding: "30px 20px", color: "#999", fontSize: 13, border: "1px dashed #ddd", borderRadius: 8, marginTop: 12 }}>아직 첨부된 사진이 없습니다. 위 영역에 사진을 추가해주세요.</div>
      ) : (
        <div className="mtgphoto-grid">
          {photos.map((p, i) => (
            <div key={p.id} className="mtgphoto-item">
              <div className="img-wrap">
                <img src={p.src} alt={p.name || ""} />
                <button type="button" onClick={() => removePhoto(p.id)} title="삭제"
                  style={{ position: "absolute", top: 6, right: 6, background: "rgba(0,0,0,0.6)", color: "#fff", border: "none", borderRadius: 99, width: 24, height: 24, cursor: "pointer", fontSize: 12 }}>✕</button>
              </div>
              <div className="caption-area">
                <span style={{ display: "flex", gap: 2, marginLeft: "auto" }}>
                  {i > 0 && <button type="button" onClick={() => movePhoto(i, -1)} title="앞으로" style={{ background: "none", border: "1px solid #ddd", borderRadius: 4, padding: "2px 6px", cursor: "pointer", fontSize: 10 }}>↑</button>}
                  {i < photos.length - 1 && <button type="button" onClick={() => movePhoto(i, 1)} title="뒤로" style={{ background: "none", border: "1px solid #ddd", borderRadius: 4, padding: "2px 6px", cursor: "pointer", fontSize: 10 }}>↓</button>}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

// 사진대지 메타 표 (제목/일자/사업장명) — 편집(controlled) 또는 인쇄(읽기전용)
const RiskPhotoSheetMeta = ({ contentLabel, title, site, date, setTitle, setSite, setDate, defaultTitle, readOnly }) => (
  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginBottom: 14 }}>
    <tbody>
      <tr>
        <td style={{ border: "1px solid #333", background: "#f0f0f0", fontWeight: 600, textAlign: "center", padding: "8px 12px", width: 100 }}>{contentLabel}</td>
        <td style={{ border: "1px solid #333", padding: "6px 10px" }}>
          {readOnly ? <span>{title}</span>
            : <input value={title} onChange={e => setTitle(e.target.value)} placeholder={defaultTitle} style={{ width: "100%", border: "none", background: "transparent", fontSize: 13, outline: "none", fontFamily: "inherit" }} />}
        </td>
        <td style={{ border: "1px solid #333", background: "#f0f0f0", fontWeight: 600, textAlign: "center", padding: "8px 12px", width: 90 }}>일자</td>
        <td style={{ border: "1px solid #333", padding: "6px 10px", width: 160 }}>
          {readOnly ? <span>{date ? String(date).replace(/-/g, ". ") + "." : ""}</span>
            : <KDate block value={date} onChange={e => setDate(e.target.value)} style={{ width: "100%", border: "none", background: "transparent", fontSize: 13, outline: "none", fontFamily: "inherit" }} />}
        </td>
      </tr>
      <tr>
        <td style={{ border: "1px solid #333", background: "#f0f0f0", fontWeight: 600, textAlign: "center", padding: "8px 12px" }}>사업장명</td>
        <td colSpan={3} style={{ border: "1px solid #333", padding: "6px 10px" }}>
          {readOnly ? <span>{site}</span>
            : <input value={site} onChange={e => setSite(e.target.value)} placeholder="사업장명" style={{ width: "100%", border: "none", background: "transparent", fontSize: 13, outline: "none", fontFamily: "inherit" }} />}
        </td>
      </tr>
    </tbody>
  </table>
);

// 스텝(회의록/전파교육) 화면에 임베드되는 사진대지 — 자체 상태 + 자동 저장, 화면 전용(.no-print)
// 스텝(회의록/전파교육)에 임베드: 화면=편집카드, 인쇄=일지 다음 장(사진대지 1장)
const RiskStepPhotoSheet = ({ context, evalId, defaultTitle, defaultSite, defaultDate }) => {
  const KEY = `wv_risk_mtgphotos_${context}_${evalId}`;
  const _s = riskLoad(KEY);
  const [photos, setPhotos] = React.useState(_s?.photos || []);
  const [title, setTitle] = React.useState(_s?.title || defaultTitle || "");
  const [site, setSite] = React.useState(_s?.site || defaultSite || "");
  const [date, setDate] = React.useState(_s?.date || defaultDate || "");
  const mounted = React.useRef(false);
  React.useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }   // 마운트 시 저장 안 함(기존 데이터 보존)
    const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    riskSave(KEY, { title, site, date, photos, _savedAt: at });
  }, [photos, title, site, date]);
  const contentLabel = context === "meeting" ? "회의내용" : "교육내용";
  return (
    <>
      <style>{PHOTO_SHEET_CSS}</style>
      <style>{`
        /* 스텝 화면: 편집카드만(인쇄페이지 숨김) / 전체출력 미리보기: 인쇄페이지 표시 */
        @media screen { .sheet-print-area { display: none !important; } .print-all-wrap .sheet-print-area { display: block !important; } }
        /* 전체출력에서는 편집카드 숨김(화면·인쇄 모두) */
        .print-all-wrap .mtgsheet-edit { display: none !important; }
        @media print {
          /* 개별 출력에서 일지+사진대지 2장을 흐름 배치하면 숨긴 사이드바 그리드 트랙·
             상단바가 자리를 차지해 내용이 오른쪽·아래로 밀림 → 전체출력과 동일하게
             레이아웃 그리드 해제 + 사이드바/상단바 완전 제거(display:none) */
          .app, .layout, .app-main, .layout-main { display: block !important; grid-template-columns: 1fr !important; }
          .sidebar, aside, nav[role="navigation"] { display: none !important; }
          header, .topbar, .top-bar, .preview-banner { display: none !important; }
          /* 일지 + 사진대지 = 2장: 흐름 배치(absolute 겹침 방지) + 사진대지 새 페이지 */
          .risk-print-area { position: static !important; }
          .sheet-print-area { page-break-before: always !important; break-before: page !important; }
        }
      `}</style>
      {/* 편집 카드 (화면) — 일지와 동일한 사각형 카드(테두리 없음) */}
      <div className="risk-form-card mtgsheet-edit no-print" style={{ padding: "28px 34px", marginTop: 22, border: "none", boxShadow: "none", background: "#fff" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <Icon name="image" size={16} />
          <span style={{ fontWeight: 700, fontSize: 15 }}>사진대지</span>
          <span style={{ fontSize: 12, color: "var(--fg-3)" }}>· 일지 다음 장으로 함께 출력됩니다 (자동 저장)</span>
        </div>
        <RiskPhotoSheetMeta contentLabel={contentLabel} title={title} site={site} date={date}
          setTitle={setTitle} setSite={setSite} setDate={setDate} defaultTitle={defaultTitle} />
        <RiskPhotoSheetEditor photos={photos} setPhotos={setPhotos} />
      </div>
      {/* 인쇄 페이지 (사진 있을 때만) — 일지와 동일한 .risk-print-area(사각형 1.5px 테두리) */}
      {photos.length > 0 && (
        <div className="risk-form-card risk-print-area sheet-print-area" style={{ padding: "40px 50px", boxShadow: "none", border: "none", background: "#fff" }}>
          <h2 style={{ textAlign: "center", fontSize: 20, fontWeight: 700, marginBottom: 14, letterSpacing: 7, background: "#efefef", border: "1px solid #333", padding: "10px 0" }}>사 진 대 지</h2>
          <RiskPhotoSheetMeta contentLabel={contentLabel} title={title} site={site} date={date} readOnly />
          <div className="mtgphoto-grid">
            {photos.map((p, i) => (
              <div key={p.id || i} className="mtgphoto-item">
                <div className="img-wrap"><img src={p.src} alt="" /></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};

// ── STEP 3 회의록: 유해·위험요인 파악 방법 (화면=체크+예시, 인쇄=고른 이름만 한 줄) ──
const RISK_IDENT_METHODS = [
  { id: "순회점검",   name: "사업장 순회점검",       p: "순회점검",           must: true, ex: "현장을 직접 돌며 위험요인 확인 (발생한 재해·아차사고 기록, 설비 특이사항 점검)" },
  { id: "근로자제안", name: "근로자 상시 제안",       p: "근로자 상시 제안",   ex: "제안 창구 운영, 안전신문고 등으로 상시 수집 (제안자 차별 금지)" },
  { id: "청취조사",   name: "청취조사(설문·인터뷰)", p: "청취조사",           ex: "근로자 경험을 설문(전원)이나 인터뷰(숙련자)로 수집" },
  { id: "안전보건자료", name: "안전보건 자료 활용",   p: "안전보건 자료 활용", ex: "MSDS, 작업환경측정 결과, 재해조사보고서, 안전보건진단보고서, 작업계획서 등 (순회점검 병행)" },
  { id: "체크리스트", name: "안전보건 체크리스트",   p: "안전보건 체크리스트", ex: "작업을 목록화해 점검 (누락되는 단위작업이 없는지 확인)" },
  { id: "기타",       name: "그 밖의 방법",           p: "그 밖의 방법",       ex: "사업장 특성에 맞는 방법 (직접 입력)" },
];

// ── STEP 3: 위험성평가 회의록 ──
const RiskMeetingView = ({ onNav, currentUser }) => {
  const info = RISK_STEPS[2];
  const ctx = getEvalContext();
  const company = ctx?.company || localStorage.getItem(RISK_COMPANY_KEY) || "";
  const evalId  = ctx?.evalId  || "";
  const SAVE_KEY = evalId ? `wv_risk_meeting_${evalId}` : `wv_risk_meeting_${company}`;
  const _saved = riskLoad(SAVE_KEY);
  const DEFAULT_CONTENT = `○ 「위험성평가」를 위한 사업주의 방침과 추진목표
○ 「위험성평가」를 위한 사전준비 및 유·해위험요인 파악 방법
○ 유·해위험요인에 대한 위험성 결정방법
○ 위험성 감소대책 수립 및 실행의 절차와 기록유지 방법`;
  const defaults = {
    회의일자: "",
    회의시간_시작: "",
    회의시간_종료: "",
    회의장소: "",
    회의주관: "",
    회의내용: DEFAULT_CONTENT,
    근로자의견: "",
    파악방법: ["순회점검"],   // 유해·위험요인 파악 방법(선택, 순회점검 필수)
    파악방법기타: "",          // '그 밖의 방법' 직접 입력
    // 회의사진 필드 제거: 사진은 STEP 5 사진대지에서 별도 첨부
  };
  const [form, setForm] = React.useState({ ...defaults, ...(_saved?.form || {}) });
  // 참석자 30명 (직종 컬럼 제거: 연번 / 성명 / 서명)
  const [attendees, setAttendees] = React.useState(() => {
    const saved = _saved?.attendees || [];
    // 사진칸 제거 → 한 페이지 최대치(2열 12행=24명)로 서명란 확대
    return Array.from({ length: 24 }, (_, i) => ({
      연번: i + 1,
      성명: saved[i]?.성명 || "",
      서명: saved[i]?.서명 || "",
    }));
  });
  const [savedAt, setSavedAt] = React.useState(_saved?._savedAt || "");
  // 사진은 별도 사진대지(RiskStepPhotoSheet)에서 자체 저장 → 일지 저장 대상 아님
  const upd = (k, v) => setForm(s => ({ ...s, [k]: v }));
  const updAtt = (i, k, v) => setAttendees(a => a.map((r, idx) => idx === i ? { ...r, [k]: v } : r));
  const handleSave = () => {
    const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    riskSave(SAVE_KEY, { form, attendees, _savedAt: at });
    setSavedAt(at);
  };
  // 회의내용 textarea: 내용 높이에 딱 맞추고, 입력하면 자동으로 늘어나게
  const autoGrow = (el) => { if (!el) return; el.style.height = "auto"; el.style.height = (el.scrollHeight + 2) + "px"; };
  // 회의내용 textarea: 마운트/렌더 시 내용 높이에 딱 맞춤 (ref 콜백 — 초기 로드 포함 확실히 실행)
  const contentRefCb = (el) => { if (!el) return; autoGrow(el); requestAnimationFrame(() => autoGrow(el)); };

  // 회의시간 자동 산출
  const calcDuration = () => {
    if (!form.회의시간_시작 || !form.회의시간_종료) return "";
    const [sh, sm] = form.회의시간_시작.split(":").map(Number);
    const [eh, em] = form.회의시간_종료.split(":").map(Number);
    let mins = (eh * 60 + em) - (sh * 60 + sm);
    if (mins < 0) mins += 24 * 60;
    if (mins === 0) return "";
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `(${h}시간 ${m}분)`;
    if (h > 0) return `(${h}시간)`;
    return `(${m}분)`;
  };

  // handleImg 제거됨: 회의사진은 STEP 5 사진대지에서 별도 처리

  // 유해·위험요인 파악 방법(순회점검 필수, 2가지 이상 권장)
  const identMethods = Array.isArray(form.파악방법) && form.파악방법.length ? form.파악방법 : ["순회점검"];
  const toggleIdent = (id) => {
    if (id === "순회점검") return;   // 필수(해제 불가)
    const has = identMethods.includes(id);
    upd("파악방법", has ? identMethods.filter(m => m !== id) : [...identMethods, id]);
  };
  const identPrint = RISK_IDENT_METHODS.filter(m => identMethods.includes(m.id))
    .map(m => m.id === "기타" ? (form.파악방법기타 || "그 밖의 방법") : m.p);

  // 공통 스타일
  const cellLabel = { border: "1px solid #333", padding: "10px 12px", textAlign: "center", fontSize: 13, fontWeight: 700, background: "#f0f0f0", whiteSpace: "nowrap" };
  const cellInput = { border: "1px solid #333", padding: 0, background: "#fff" };
  const inp = { width: "100%", border: "none", background: "transparent", padding: "10px 12px", fontSize: 13, outline: "none", fontFamily: "inherit" };

  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <style>{RISK_STYLE}</style>
      <RiskSubHeader onNav={onNav} stepInfo={info} />
      <RiskStepPanel
        stepNum={info.step} stepLabel={info.label.replace(/\n/g, " ")} stepColor={info.color}
        saved={!!_saved} savedAt={savedAt} onSave={handleSave}
        onNav={onNav}
        prevRoute="risk-site" prevLabel="이전"
        nextRoute="risk-table" nextLabel="다음 → 위험성평가표"
        auxLinks={[
          { label: "📷 사진대지", route: "risk-meeting-photos", desc: "회의 사진 첨부하기",
            onClick: () => localStorage.setItem("wv_risk_photo_context", "meeting") },
          { label: "👥 참석자 명단", route: "risk-attendees", desc: "참석자 추가 명단",
            onClick: () => localStorage.setItem("wv_risk_photo_context", "meeting") },
        ]}
      />

      <div className="risk-form-card risk-print-area" style={{ padding: "40px 50px", boxShadow: "none", border: "none", background: "#fff" }}>
        <style>{`
          @media print {
            /* 회의일자: 날짜/요일이 span이라 RISK_STYLE의 input(11pt) 규칙에서 빠져 혼자 작게 나옴
               → 다른 입력칸과 동일하게 11pt로 통일 (가운데 정렬은 인라인 justifyContent로 처리) */
            .risk-print-area .meeting-date-cell,
            .risk-print-area .meeting-date-cell span { font-size: 11pt !important; }
          }
        `}</style>
        <h2 style={{ textAlign: "center", fontSize: 26, fontWeight: 800, marginBottom: 18 }}>위험성평가 회의록</h2>

        {/* 1. 기본 정보 표 */}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginBottom: 0 }}>
          <colgroup>
            <col style={{ width: 110 }} />
            <col />
            <col style={{ width: 110 }} />
            <col />
          </colgroup>
          <tbody>
            <tr style={{ height: 48 }}>
              <td style={cellLabel}>회의일자</td>
              <td style={cellInput}>
                <div className="meeting-date-cell" style={{ display: "flex", alignItems: "center", gap: 8, paddingLeft: 12 }}>
                  <KDate value={form.회의일자} onChange={e => upd("회의일자", e.target.value)} style={{ ...inp, width: "auto", padding: "2px 0" }} />
                  {form.회의일자 && <span style={{ color: "#333" }}>{weekdayKo(form.회의일자)}</span>}
                </div>
              </td>
              <td style={cellLabel}>회의시간</td>
              <td style={cellInput}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", fontSize: 13 }}>
                  <KTime value={form.회의시간_시작} onChange={e => upd("회의시간_시작", e.target.value)} />
                  <span>~</span>
                  <KTime value={form.회의시간_종료} onChange={e => upd("회의시간_종료", e.target.value)} />
                  <span style={{ color: "#666", fontSize: 12 }}>{calcDuration()}</span>
                </div>
              </td>
            </tr>
            <tr style={{ height: 48 }}>
              <td style={cellLabel}>회의장소</td>
              <td style={cellInput}>
                <input value={form.회의장소} onChange={e => upd("회의장소", e.target.value)} style={inp} placeholder="회의 장소" />
              </td>
              <td style={cellLabel}>회의주관</td>
              <td style={cellInput}>
                <input value={form.회의주관} onChange={e => upd("회의주관", e.target.value)} style={inp} placeholder="관리감독자를 주관자로 기재" />
              </td>
            </tr>
            {/* 회의내용 */}
            <tr className="meeting-content-row">
              <td style={{ ...cellLabel, verticalAlign: "middle" }}>회의내용</td>
              <td colSpan={3} style={cellInput}>
                <textarea ref={contentRefCb} value={form.회의내용}
                  onChange={e => { upd("회의내용", e.target.value); autoGrow(e.target); }}
                  rows={1}
                  className="no-print"
                  style={{ ...inp, padding: "12px 14px", resize: "none", minHeight: 0, overflow: "hidden", lineHeight: 1.7, whiteSpace: "pre-line" }} />
                {/* 인쇄용: 내용 길이만큼 높이 자동 확장 (textarea는 인쇄 시 잘림) */}
                <div className="print-only" style={{ padding: "12px 14px", fontSize: 13, lineHeight: 1.7, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{form.회의내용}</div>
                {/* 근로자의견 박스 */}
                <div style={{ borderTop: "1px solid #333", padding: "10px 14px", background: "#fafafa" }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>○ 근로자의견</div>
                  <textarea value={form.근로자의견} onChange={e => upd("근로자의견", e.target.value)}
                    rows={2}
                    className="no-print"
                    style={{ width: "100%", border: "1px solid #ccc", borderRadius: 4, padding: "6px 10px", fontSize: 13, fontFamily: "inherit", resize: "vertical", minHeight: 36, background: "#fff", outline: "none" }}
                    placeholder="반드시 근로자 의견을 청취한 후 접수된 내용을 기입하세요" />
                  {/* 인쇄용: 내용 길이만큼 높이 자동 확장 */}
                  <div className="print-only" style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap", wordBreak: "break-word", padding: "6px 10px", minHeight: 24 }}>{form.근로자의견}</div>
                </div>
              </td>
            </tr>
            {/* 유해·위험요인 파악 방법: 화면=체크+예시, 인쇄=고른 이름만 한 줄(회의록 한 장 유지) */}
            <tr className="ident-method-row">
              <td style={{ ...cellLabel, verticalAlign: "middle" }}>파악 방법</td>
              <td colSpan={3} style={cellInput}>
                {/* 화면: 6가지 방법 체크 + 짧은 예시 */}
                <div className="no-print" style={{ padding: "10px 14px" }}>
                  <div style={{ fontSize: 12, color: "#666", marginBottom: 8, lineHeight: 1.5 }}>
                    유해·위험요인을 어떻게 찾았는지 선택하세요. (순회점검 필수, 2가지 이상 권장 · 인쇄 회의록에는 고른 방법 이름만 한 줄로 나옵니다)
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    {RISK_IDENT_METHODS.map(m => {
                      const on = identMethods.includes(m.id);
                      return (
                        <div key={m.id} onClick={() => toggleIdent(m.id)}
                          style={{ display: "flex", gap: 9, alignItems: "flex-start", padding: "7px 8px", borderRadius: 8, cursor: m.must ? "default" : "pointer", background: on ? "#f3f8ff" : "transparent" }}>
                          <span style={{ flex: "0 0 18px", width: 18, height: 18, borderRadius: 5, border: "2px solid " + (on ? (m.must ? "#2e7d46" : "#1e5fcf") : "#c3ccd8"), background: on ? (m.must ? "#2e7d46" : "#1e5fcf") : "#fff", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, marginTop: 1 }}>{on ? "✓" : ""}</span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: "#191c20" }}>
                              {m.name}
                              {m.must && <span style={{ fontSize: 10, fontWeight: 800, color: "#2e7d46", background: "#eaf7ee", borderRadius: 5, padding: "1px 6px", marginLeft: 6 }}>필수</span>}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#6b7280", lineHeight: 1.5, marginTop: 2 }}>{m.ex}</div>
                            {m.id === "기타" && on && (
                              <input value={form.파악방법기타 || ""} onChange={e => upd("파악방법기타", e.target.value)} onClick={e => e.stopPropagation()}
                                placeholder="사용한 방법을 직접 적으세요"
                                style={{ marginTop: 5, width: "100%", maxWidth: 380, border: "1px solid #ccc", borderRadius: 6, padding: "5px 9px", fontSize: 12.5, fontFamily: "inherit", outline: "none" }} />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {/* 인쇄: 고른 방법 이름만 한 줄 */}
                <div className="print-only" style={{ padding: "11px 14px", fontSize: 13, lineHeight: 1.6 }}>
                  {identPrint.length === 0 ? "-" : identPrint.map((nm, i) => (
                    <span key={i} style={{ marginRight: 16, whiteSpace: "nowrap" }}>☑ {nm}</span>
                  ))}
                </div>
              </td>
            </tr>
            {/* 회의사진란 제거됨 — 회의·교육 사진은 STEP 5 개선결과 사진대지에서 별도 첨부 */}
          </tbody>
        </table>

        {/* 2. 참석자 명단 (20명, 직종 제외, 서명이 성명보다 넓음) */}
        <div style={{ marginTop: 14 }}>
          <div style={{ textAlign: "center", fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
            &lt; 참석자 명단 &gt;
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <colgroup>
              <col style={{ width: "8%" }} />     {/* 연번 */}
              <col style={{ width: "17%" }} />    {/* 성명 */}
              <col style={{ width: "25%" }} />    {/* 서명 (성명보다 넓음) */}
              <col style={{ width: "8%" }} />     {/* 연번 */}
              <col style={{ width: "17%" }} />    {/* 성명 */}
              <col style={{ width: "25%" }} />    {/* 서명 */}
            </colgroup>
            <thead>
              <tr style={{ background: "#f0f0f0" }}>
                <th style={{ border: "1px solid #333", padding: "10px 6px", fontWeight: 700, fontSize: 13 }}>연번</th>
                <th style={{ border: "1px solid #333", padding: "10px 6px", fontWeight: 700, fontSize: 13 }}>성명</th>
                <th style={{ border: "1px solid #333", padding: "10px 6px", fontWeight: 700, fontSize: 13 }}>서 명</th>
                <th style={{ border: "1px solid #333", padding: "10px 6px", fontWeight: 700, fontSize: 13 }}>연번</th>
                <th style={{ border: "1px solid #333", padding: "10px 6px", fontWeight: 700, fontSize: 13 }}>성명</th>
                <th style={{ border: "1px solid #333", padding: "10px 6px", fontWeight: 700, fontSize: 13 }}>서 명</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 12 }, (_, i) => {
                const left = i, right = i + 12;   // 좌 1~12 / 우 13~24 (24명, 2열 12행)
                return (
                  <tr key={i} style={{ height: 32 }}>
                    {[left, right].map(idx => (
                      <React.Fragment key={idx}>
                        <td style={{ border: "1px solid #333", padding: "10px 6px", textAlign: "center", fontWeight: 600, fontSize: 13, background: "#fafafa", color: "#444" }}>
                          {idx + 1}
                        </td>
                        <td style={{ border: "1px solid #333", padding: 0 }}>
                          <input value={attendees[idx]?.성명 || ""} onChange={e => updAtt(idx, "성명", e.target.value)}
                            style={{ width: "100%", border: "none", background: "transparent", textAlign: "center", padding: "10px 8px", fontSize: 13, outline: "none", fontFamily: "inherit" }} />
                        </td>
                        <td style={{ border: "1px solid #333", padding: 0, height: 32 }}>
                          <input value={attendees[idx]?.서명 || ""} onChange={e => updAtt(idx, "서명", e.target.value)}
                            style={{ width: "100%", border: "none", background: "transparent", textAlign: "center", padding: "10px 8px", fontSize: 13, outline: "none", fontFamily: "inherit" }} />
                        </td>
                      </React.Fragment>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 사진대지 — 일지와 한 화면에서 작성, 전체출력 시 일지 다음 장으로 출력 */}
      {evalId && (
        <RiskStepPhotoSheet context="meeting" evalId={evalId}
          defaultTitle="위험성평가 회의" defaultSite={form.회의장소 || ""} defaultDate={form.회의일자 || ""} />
      )}

      {/* 모든 액션이 상단 RiskStepPanel로 통합됨 */}
    </div>
  );
};

// ── STEP 4: 위험성평가표 ──
// admin=안전보건관리책임자, safety=안전/보건관리자, manager=관리자
const GUIDE_ROLES = ["admin", "safety", "manager"];
// 가이드 행 컬럼 정의 (colSpan 합계 = 17 = 데이터 행 컬럼 수)
const GUIDE_DEFS = [
  { key: "g_세부작업",         colSpan: 1, default: "공정 내 세부작업을 선택하거나 직접 입력하세요." },
  { key: "g_유해위험요인파악", colSpan: 3, default: "유해위험요인 분류표(보조서류)를 참조하여 위험분류·원인을 선택하세요.\n위험발생환경은 사업장 실정에 맞게 직접 작성하는 것이 원칙입니다.\n해당되지 않는 내용은 삭제하세요." },
  { key: "g_예상재해",         colSpan: 1, default: "위험요인으로 발생 가능한 재해유형을 선택하세요." },
  { key: "g_현재안전조치",     colSpan: 1, default: "현재 시행 중인 안전보건 조치사항을 구체적으로 기재하세요." },
  { key: "g_현재위험성",       colSpan: 3, default: "가능성 × 중대성으로 위험성을 판단합니다.\n추정기준(보조서류)의 3×3 행렬을 참조하세요." },
  { key: "g_감소대책",         colSpan: 1, default: "위험성 감소를 위한 구체적인 개선 대책을 기재하세요." },
  { key: "g_개선후위험성",     colSpan: 3, default: "개선 조치 후 예상되는 위험성을 재평가하세요." },
  { key: "g_개선예정일",       colSpan: 1, default: "개선 완료 예정일을 입력하세요." },
  { key: "g_etc",              colSpan: 3, default: "" }, // 완료일 + 담당자 + 삭제(no-print)
];

// ── 위험성평가표 셀 컴포넌트 (외부 정의: 매 렌더마다 재생성되지 않도록) ──
// 내부 정의 시 매 렌더마다 새 컴포넌트 타입으로 인식되어 input/textarea가 unmount/remount → 한글 IME 입력 끊김
const TD = ({ children, bg, center, bold, color, w, className }) => (
  <td className={className} style={{ padding: 0, border: "1px solid var(--line)", height: "1px",
    fontWeight: bold ? 700 : 400, color: color || "inherit", background: bg || "transparent",
    wordBreak: "break-word", overflowWrap: "break-word", verticalAlign: "middle",
    ...(w ? { width: w, minWidth: w } : {}) }}>
    <div style={{ padding: "6px 8px", minHeight: 70, height: "100%", display: "flex", alignItems: "center", justifyContent: center ? "center" : "stretch", textAlign: center ? "center" : "left", width: "100%", boxSizing: "border-box" }}>
      {children}
    </div>
  </td>
);

// 가능성·중대성 칸 클릭 시 뜨는 근로자 안내(팝오버) 내용
const RK_EST_GUIDE = {
  prob: { title: "가능성 (빈도)", color: "#1e5fcf", rows: [["3", "빈번하게 발생하는 경우"], ["2", "가끔 발생하는 경우"], ["1", "거의 발생하지 않는 경우"]] },
  sev: { title: "중대성 (강도)", color: "#dc2626", rows: [["3", "사망이나 장애가 생기는 경우"], ["2", "휴업이 필요한 경우"], ["1", "치료가 불필요한 경우"]] },
};

const RiskTableView = ({ onNav, currentUser, area, inPrintAll }) => {
  const info = RISK_STEPS[3];
  const ctx = getEvalContext();
  const company = ctx?.company || localStorage.getItem(RISK_COMPANY_KEY) || "";
  const evalId  = ctx?.evalId  || "";
  // STEP 2(사업장 정보)에서 선택한 관리분야 우선 사용. 없으면 본부 전체 공정으로 폴백
  const allCompanyTypes = company ? (RISK_COMPANIES[company] || []) : [];
  const siteKey = evalId ? `wv_risk_site_${evalId}` : `wv_risk_site_${company}`;
  const siteForm = company ? (riskLoad(siteKey)?.form) : null;
  const siteSelectedTypes = Array.isArray(siteForm?.관리분야선택) ? siteForm.관리분야선택 : null;
  // STEP 2 선택이 있으면 본부 공정 순서대로 필터링 (클릭 순서가 아닌 정의 순서 유지)
  const types = (siteSelectedTypes && siteSelectedTypes.length > 0)
    ? allCompanyTypes.filter(t => siteSelectedTypes.includes(t))
    : allCompanyTypes;
  const isFilteredFromSite = siteSelectedTypes && siteSelectedTypes.length > 0 && siteSelectedTypes.length < allCompanyTypes.length;
  const getTableKey = (t) => evalId ? `wv_risk_table_${evalId}_${t}` : `wv_risk_table_${company}_${t}`;

  // 초기 업무유형: 인쇄 모드(puppeteer ?area=) 우선, 아니면 첫 유형.
  // ⚠ rows·site·date 초기화도 이 initialType을 써야 함
  //    (types[0]로 고정하면 인쇄 시 모든 업무유형이 첫 유형=시설관리 내용으로 나오는 버그)
  const initialType = (() => {
    if (area && types.includes(area)) return area;  // 전체출력: 공정 직접 지정
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      const printArea = p.get("area");
      if (printArea && types.includes(printArea)) return printArea;
    }
    return types[0] || "";
  })();
  const [tableType, setTableType] = React.useState(initialType);
  const [site, setSite] = React.useState(() => riskLoad(getTableKey(initialType))?.site || ctx?.사업장명 || "");
  const [date, setDate] = React.useState(() => riskLoad(getTableKey(initialType))?.date || new Date().toISOString().slice(0, 10));
  const [showCriteria, setShowCriteria] = React.useState(false);  // 기본 접힘(소유자 요청): '추정기준 보기' 버튼으로 필요할 때만 열람
  // 가능성·중대성 칸을 클릭(포커스)하면 그때만 근로자 안내 팝오버 표시(소유자 요청, 시안 승인)
  const [estPop, setEstPop] = React.useState(null);   // null | { kind, left, top }
  const estHandlers = (kind) => ({
    onFocus: (e) => { try { const r = e.target.getBoundingClientRect(); setEstPop({ kind, left: Math.max(8, Math.min(r.left, window.innerWidth - 246)), top: r.bottom + 6 }); } catch (_) {} },
    onClick: (e) => { try { const r = e.currentTarget.getBoundingClientRect(); setEstPop({ kind, left: Math.max(8, Math.min(r.left, window.innerWidth - 246)), top: r.bottom + 6 }); } catch (_) {} },
    onBlur: () => setTimeout(() => setEstPop(null), 120),
  });
  const [showHazardTypes, setShowHazardTypes] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState(() => riskLoad(getTableKey(initialType))?._savedAt || "");
  // 관리자가 직접 조절하는 인쇄 폰트 크기 (모든 관리분야 위험성평가표 공통 적용)
  const PRINT_FONT_KEY = "wv_risk_print_font_size";
  const [printFontSize, setPrintFontSize] = React.useState(() => {
    const saved = parseFloat(localStorage.getItem(PRINT_FONT_KEY) || "6");
    return isNaN(saved) ? 6 : Math.max(4, Math.min(12, saved));
  });
  const updatePrintFontSize = (size) => {
    const v = Math.max(4, Math.min(12, parseFloat(size) || 6));
    setPrintFontSize(v);
    localStorage.setItem(PRINT_FONT_KEY, String(v));
  };

  const emptyRow = () => ({
    세부작업: "", 위험분류: "", 원인: "", 위험발생환경: "", 예상재해: "",
    현재안전조치: "", 가능성: "하(1)", 중대성: "소(1)",
    감소대책: "", 후가능성: "하(1)", 후중대성: "소(1)",
    개선예정일: "", 완료일: "", 담당자: "",
  });
  const [rows, setRows] = React.useState(() => {
    const saved = riskLoad(getTableKey(initialType));
    return saved?.rows || Array.from({ length: 6 }, emptyRow);
  });
  const updRow = (i, k, v) => setRows(r => r.map((row, idx) => {
    if (idx !== i) return row;
    const updated = { ...row, [k]: v };
    if (k === "위험분류") {
      // 위험분류 바뀌면 무조건 원인 초기화
      updated.원인 = "";
    }
    if (k === "세부작업") {
      // 세부작업 변경 시: 위험분류·원인이 새 세부작업에 부적합하면 정리
      const allowedCats = getAllowedHazardCats(v);
      if (updated.위험분류 && !allowedCats.includes(updated.위험분류)) {
        updated.위험분류 = "";
        updated.원인 = "";
      } else if (updated.위험분류 && updated.원인) {
        const allowedCauses = getAllowedHazardCauses(v, updated.위험분류);
        if (!allowedCauses.includes(updated.원인)) {
          updated.원인 = "";
        }
      }
    }
    // ── 원인 또는 세부작업 변경 시 예상재해 자동 채우기 ──
    if (k === "원인" && v) {
      const auto = getAutoAccident(updated.세부작업, v);
      if (auto) updated.예상재해 = auto;
    }
    if (k === "세부작업" && updated.원인) {
      const auto = getAutoAccident(v, updated.원인);
      if (auto) updated.예상재해 = auto;
    }
    return updated;
  }));
  const addRow = () => setRows(r => [...r, emptyRow()]);
  const delRow = i => setRows(r => r.filter((_, idx) => idx !== i));

  // 공정 탭 변경 시 해당 공정의 저장 데이터 불러오기
  // 저장된 공정 추적 (탭에 ✓ 표시용)
  const [savedTypes, setSavedTypes] = React.useState(() =>
    types.filter(t => riskLoad(getTableKey(t)))
  );
  const refreshSavedTypes = () => setSavedTypes(types.filter(t => riskLoad(getTableKey(t))));
  const allProcessesSaved = types.length > 0 && savedTypes.length === types.length;
  const remainingProcesses = types.filter(t => !savedTypes.includes(t));
  // 다음 이동할 공정 = 현재 작업 중인 공정 제외하고 저장 안 된 첫 공정 (순서 유지)
  const nextProcessToMove = types.filter(t => !savedTypes.includes(t) && t !== tableType)[0];

  const handleTypeChange = (t) => {
    setTableType(t);
    const saved = riskLoad(getTableKey(t));
    if (saved) {
      if (saved.site)  setSite(saved.site);
      if (saved.date)  setDate(saved.date);
      if (saved.rows)  setRows(saved.rows);
      setSavedAt(saved._savedAt || "");
    } else {
      setRows(Array.from({ length: 6 }, emptyRow));
      setSavedAt("");
    }
  };
  const handleSave = () => {
    const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    riskSave(getTableKey(tableType), { site, date, rows, _savedAt: at });
    setSavedAt(at);
    // 저장 성공 시 토스트 표시 + 저장된 공정 목록 새로고침
    setSaveToast({ visible: true, message: `✓ ${tableType} 저장됨 (${at})` });
    setTimeout(() => setSaveToast(t => ({ ...t, visible: false })), 2500);
    // savedTypes 즉시 업데이트 (현재 공정 추가)
    setSavedTypes(prev => prev.includes(tableType) ? prev : [...prev, tableType]);
  };
  // 저장 토스트 상태
  const [saveToast, setSaveToast] = React.useState({ visible: false, message: "" });

  // ── 가이드 시스템 ──
  const hasGuideAccess = currentUser && GUIDE_ROLES.some(r => currentUser.role === r || (Array.isArray(currentUser.roles) && currentUser.roles.includes(r)));
  const GUIDE_KEY = "wv_risk_guides";
  const [guideMode, setGuideMode] = React.useState(false);
  const [guides, setGuides] = React.useState(() => riskLoad(GUIDE_KEY) || {});
  const [editGuideKey, setEditGuideKey] = React.useState(null);
  const [editGuideText, setEditGuideText] = React.useState("");
  const saveGuide = () => {
    const updated = { ...guides, [editGuideKey]: editGuideText };
    setGuides(updated);
    riskSave(GUIDE_KEY, updated);
    setEditGuideKey(null);
  };
  const resetGuide = (key) => {
    const updated = { ...guides };
    delete updated[key];
    setGuides(updated);
    riskSave(GUIDE_KEY, updated);
    setEditGuideKey(null);
  };

  // 위험발생환경 추천 드롭다운 (어느 행이 열려있는지)
  const [envSuggestRow, setEnvSuggestRow] = React.useState(-1);
  // 위험성 감소대책 추천 드롭다운
  const [measureSuggestRow, setMeasureSuggestRow] = React.useState(-1);
  // 위험성 '낮음' 행에서 '직접 입력'을 눌러 감소대책 입력칸을 연 행들
  const [measureOpen, setMeasureOpen] = React.useState(() => new Set());
  const openMeasure = (i) => setMeasureOpen(s => { const n = new Set(s); n.add(i); return n; });
  // 현재 안전보건조치 추천 드롭다운
  const [safetySuggestRow, setSafetySuggestRow] = React.useState(-1);
  // 세부작업 목록 드롭다운
  const [taskSuggestRow, setTaskSuggestRow] = React.useState(-1);
  // 원인 목록 드롭다운
  const [causeSuggestRow, setCauseSuggestRow] = React.useState(-1);
  // 위험분류 목록 드롭다운 (커스텀 파란 테두리)
  const [hazcatMenuRow, setHazcatMenuRow] = React.useState(-1);
  // 예상재해 목록 드롭다운 (커스텀 파란 테두리)
  const [accidentMenuRow, setAccidentMenuRow] = React.useState(-1);

  // 공정 태그 ↔ tableType 매핑 (특정 공정에만 보여야 하는 추천 문구 필터)
  // 태그가 [사무실], [사무행정], [고객상담], [사무·콜센터] 인 경우 해당 공정에서만 표시
  // 그 외(태그 없음, 일반 항목)는 모든 공정에서 표시
  // (제거됨) 공정 태그 필터 — 매핑표를 (세부작업+원인)별로 재구성하며 태그 체계 폐지
  // 클릭 바깥 영역 누르면 닫기
  React.useEffect(() => {
    if (envSuggestRow < 0 && measureSuggestRow < 0 && taskSuggestRow < 0 && causeSuggestRow < 0 && hazcatMenuRow < 0 && accidentMenuRow < 0) return;
    const close = (e) => {
      if (envSuggestRow >= 0 && !e.target.closest(".env-suggest-wrap")) setEnvSuggestRow(-1);
      if (measureSuggestRow >= 0 && !e.target.closest(".measure-suggest-wrap")) setMeasureSuggestRow(-1);
      if (taskSuggestRow >= 0 && !e.target.closest(".task-suggest-wrap")) setTaskSuggestRow(-1);
      if (causeSuggestRow >= 0 && !e.target.closest(".cause-suggest-wrap")) setCauseSuggestRow(-1);
      if (hazcatMenuRow >= 0 && !e.target.closest(".hazcat-suggest-wrap")) setHazcatMenuRow(-1);
      if (accidentMenuRow >= 0 && !e.target.closest(".accident-suggest-wrap")) setAccidentMenuRow(-1);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [envSuggestRow, measureSuggestRow, taskSuggestRow, causeSuggestRow, hazcatMenuRow, accidentMenuRow]);

  // 현재 tableType에 맞는 세부작업 목록
  const taskList = (WORK_TASKS[tableType] || []);

  // inline select style — text-overflow로 잘림 방지 + 호버 시 전체 표시
  const inSel = { border: "none", background: "transparent", fontSize: 11, width: "100%", padding: "2px 3px", fontFamily: "inherit", textAlign: "center" };
  const inTA = { display: "block", width: "100%", border: "none", background: "transparent", resize: "none", fontSize: 11, padding: "4px 6px", lineHeight: 1.4, fontFamily: "inherit", wordBreak: "break-word", whiteSpace: "pre-wrap", overflow: "hidden", boxSizing: "border-box", margin: 0, textAlign: "center" };
  const inIn = { border: "none", background: "transparent", fontSize: 11, width: "100%", padding: "3px 4px" };

  // textarea 자동 높이 조정: 내용에 맞춰 자동 확장 (스크롤바 안 나오게)
  const autoGrow = (el) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = (el.scrollHeight + 2) + 'px';
  };

  // 추천/목록 팝업 위치(시안 B): 기본은 입력창 '위쪽'에 표시 → 입력 내용을 가리지 않음.
  // 단, 표는 .risk-table-area(overflow:auto)로 상하가 잘리므로, 화면(viewport)이 아니라
  // '스크롤 컨테이너' 기준으로 위/아래 여유를 재서 잘리지 않는 쪽으로 자동 전환. (ref 콜백)
  const placePopup = (el) => {
    if (!el || !el.parentElement) return;
    // 잘림이 발생하는 가장 가까운 스크롤/overflow 컨테이너 탐색
    let clip = el.parentElement;
    while (clip && clip !== document.body) {
      const cs = getComputedStyle(clip);
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY)) break;
      clip = clip.parentElement;
    }
    const clipRect = (clip && clip !== document.body)
      ? clip.getBoundingClientRect()
      : { top: 0, bottom: window.innerHeight };
    const wrapRect = el.parentElement.getBoundingClientRect();
    const popH = el.offsetHeight;
    const spaceAbove = wrapRect.top - clipRect.top;      // 컨테이너 안, 셀 위쪽 여유
    const spaceBelow = clipRect.bottom - wrapRect.bottom; // 컨테이너 안, 셀 아래쪽 여유
    // 기본은 위쪽. 위가 부족하고 아래가 더 넓으면 아래로 전환.
    if (spaceAbove < popH + 8 && spaceBelow > spaceAbove) {
      el.style.top = "calc(100% + 4px)";
      el.style.bottom = "auto";
    } else {
      el.style.top = "auto";
      el.style.bottom = "calc(100% + 4px)";
    }
  };
  // 테이블 레이아웃(컬럼 너비)이 확정된 뒤에 높이를 측정해야 정확하므로
  // useLayoutEffect 대신 이중 requestAnimationFrame으로 지연 실행
  React.useEffect(() => {
    let raf1, raf2;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        const root = document.querySelector('.risk-table-area');
        if (!root) return;
        root.querySelectorAll('textarea').forEach(autoGrow);
      });
    });
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); };
  }, [rows, tableType, guideMode]);

  const matrixColors = { 9: "#fef2f2", 6: "#fef2f2", 4: "#fffbeb", 3: "#fffbeb", 2: "#f0fdf4", 1: "#f0fdf4" };

  return (
    <div className="content" style={{ maxWidth: 1300 }}>
      <style>{RISK_STYLE}</style>
      {/* 가능성·중대성 칸 클릭 시 뜨는 근로자 안내 팝오버 (화면 고정 → 표 overflow에 안 잘림) */}
      {estPop && (() => { const g = RK_EST_GUIDE[estPop.kind]; return (
        <div className="no-print" style={{ position: "fixed", left: estPop.left, top: estPop.top, zIndex: 4000, width: 234, background: "var(--card-bg)", border: "1px solid var(--line)", borderRadius: 12, boxShadow: "0 12px 34px rgba(20,30,60,0.18)", padding: "11px 12px" }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: g.color, marginBottom: 7 }}>{g.title}</div>
          {g.rows.map(([n, d]) => (
            <div key={n} style={{ display: "flex", alignItems: "center", gap: 9, padding: "5px 0", fontSize: 12.5, color: "var(--fg-2)" }}>
              <b style={{ flex: "none", width: 23, height: 23, borderRadius: 7, background: g.color, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13 }}>{n}</b>
              <span>{d}</span>
            </div>
          ))}
        </div>
      ); })()}
      {/* 위험성평가표는 컬럼이 17개로 많아 가로(landscape)로 출력
          ⚠️ named page 사용 — unnamed @page는 전역 적용되어 전체출력 시
             다른 STEP(표지/회의록/사진대지 등)까지 강제로 가로로 만들어버림.
             .risk-print-area-table 클래스에만 page: wv-rt-landscape 할당해서 격리. */}
      <style>{`
        @page wv-rt-landscape { size: A4 landscape !important; margin: 6mm !important; }
        .risk-print-area-table { page: wv-rt-landscape; }
        /* 개별 출력(위험성평가표만 인쇄)일 때: 인쇄영역이 position:absolute라
           named-page(page:)가 무시되어 세로로 나오는 문제 → 기본 @page 자체를 가로로.
           전체출력(inPrintAll)에서는 다른 STEP까지 가로가 되면 안 되므로 넣지 않음. */
        ${inPrintAll ? '' : '@page { size: A4 landscape !important; margin: 6mm !important; }'}
        @media print {
          /* 스크롤 박스 해제 + 본문 폭에 표 강제 맞춤 */
          .risk-print-area-table, .risk-print-area-table > div {
            overflow: visible !important;
            overflow-x: visible !important;
          }
          .risk-print-area-table { font-size: ${printFontSize}pt !important; }
          .risk-print-area-table table {
            font-size: ${printFontSize}pt !important;
            table-layout: fixed !important;
            width: 100% !important;
            min-width: 0 !important;     /* 인라인 minWidth: 1700 무효화 */
            max-width: 100% !important;
          }
          /* 제목은 유지 (10% 축소 대상 아님) */
          .risk-print-area-table h2 { font-size: 14pt !important; }
          /* 컬럼 비율(%) 강제 — A4 가로 폭에 맞춰 17개 컬럼 분배 (합계 100%) */
          .risk-print-area-table colgroup col:nth-child(1)  { width: 0    !important; display: none !important; } /* 삭제(맨 왼쪽·인쇄 제외) */
          .risk-print-area-table colgroup col:nth-child(2)  { width: 7%   !important; } /* 세부작업 */
          .risk-print-area-table colgroup col:nth-child(3)  { width: 8%   !important; } /* 위험분류 */
          .risk-print-area-table colgroup col:nth-child(4)  { width: 7.5% !important; } /* 원인 */
          .risk-print-area-table colgroup col:nth-child(5)  { width: 11.5% !important; } /* 위험발생환경 */
          .risk-print-area-table colgroup col:nth-child(6)  { width: 6%   !important; } /* 예상재해 */
          .risk-print-area-table colgroup col:nth-child(7)  { width: 8%   !important; } /* 현재안전조치 */
          .risk-print-area-table colgroup col:nth-child(8)  { width: 4.5% !important; } /* 가능성 */
          .risk-print-area-table colgroup col:nth-child(9)  { width: 4.5% !important; } /* 중대성 */
          .risk-print-area-table colgroup col:nth-child(10) { width: 4%   !important; } /* 위험성 */
          .risk-print-area-table colgroup col:nth-child(11) { width: 11.5% !important; } /* 감소대책 */
          .risk-print-area-table colgroup col:nth-child(12) { width: 4.5% !important; } /* 후가능성 */
          .risk-print-area-table colgroup col:nth-child(13) { width: 4.5% !important; } /* 후중대성 */
          .risk-print-area-table colgroup col:nth-child(14) { width: 4%   !important; } /* 후위험성 */
          .risk-print-area-table colgroup col:nth-child(15) { width: 5%   !important; } /* 개선예정일 */
          .risk-print-area-table colgroup col:nth-child(16) { width: 5%   !important; } /* 완료일 */
          .risk-print-area-table colgroup col:nth-child(17) { width: 4.5% !important; } /* 담당자 */
          /* 셀 내부 텍스트 줄바꿈 (세로 가운데만, 가로는 기본 좌측) */
          .risk-print-area-table td, .risk-print-area-table th {
            word-break: keep-all !important;
            overflow-wrap: break-word !important;
            white-space: normal !important;
            vertical-align: middle !important;
            padding: 1px 2px !important;
          }
          /* 셀 내부 flex 컨테이너 (세로 가운데) — 인쇄 시 행 높이 +15% +10% = ≈88px */
          .risk-print-area-table td > div {
            min-height: 88px !important;   /* 80px → +10% = 88px */
            padding: 5px 5px !important;
            align-items: center !important;
          }
          /* ── 표 제목(h2)·헤더(thead) 행은 고정 — 사용자 조절 영향 X ── */
          .risk-print-area-table h2 {
            font-size: 12pt !important;   /* 표 제목 ("위험성평가표 (시설관리)") 고정 */
          }
          /* ⚠️ :not(.cover-page) 필수 — 글로벌 ".risk-print-area-table:not(.cover-page) th { 10.5pt !important }"
                (specificity 0,2,1)을 이기려면 같이 (0,2,2)로 맞춰야 함 */
          .risk-print-area-table:not(.cover-page) thead th,
          .risk-print-area-table:not(.cover-page) thead td {
            font-size: ${printFontSize}pt !important;    /* 헤더 행도 본문과 동일 크기로 통일 */
            font-weight: 700 !important;
            line-height: 1.2 !important;
          }
          /* 담당자 헤더: 칸이 좁아 줄바꿈되지 않도록 nowrap + 자간 축소 (크기는 통일) */
          .risk-print-area-table:not(.cover-page) thead th.th-assignee {
            white-space: nowrap !important;
            letter-spacing: -0.2pt !important;
          }
          /* ── 본문(tbody) — 사용자가 조절하는 폰트 ──
             ⚠️ :not(.cover-page) 추가: RISK_STYLE 글로벌 규칙
             ".risk-print-area-table:not(.cover-page) input/textarea/select { font-size: 11pt !important; }"
             (specificity 0,2,1)을 이겨야 빨간박스(세부작업/위험분류/원인/환경/재해/조치 등 콜1~6,10,16)도 조절됨 */
          .risk-print-area-table:not(.cover-page) tbody td,
          .risk-print-area-table:not(.cover-page) tbody th,
          .risk-print-area-table:not(.cover-page) tbody div,
          .risk-print-area-table:not(.cover-page) tbody span,
          .risk-print-area-table:not(.cover-page) tbody b {
            font-size: ${printFontSize}pt !important;   /* 위험성 숫자·(점수)·tx-mirror 등 모든 텍스트 통일 */
            line-height: 1.3 !important;
          }
          /* 세부작업(1)·원인(3)·위험발생환경(4)·현재안전보건조치(6)·위험성감소대책(10):
             한 줄이면 가운데, 여러 줄로 넘치면 왼쪽 정렬.
             (display:table + width:auto + margin:auto → 내용이 짧으면 셀 폭보다 좁게 shrink되어
              가운데 배치, 내용이 길어 줄바꿈되면 셀 폭을 꽉 채워 왼쪽 정렬처럼 보이는 CSS 기법) */
          .risk-print-area-table:not(.cover-page) tbody td:nth-child(2) .tx-mirror,
          .risk-print-area-table:not(.cover-page) tbody td:nth-child(4) .tx-mirror,
          .risk-print-area-table:not(.cover-page) tbody td:nth-child(5) .tx-mirror,
          .risk-print-area-table:not(.cover-page) tbody td:nth-child(7) .tx-mirror,
          .risk-print-area-table:not(.cover-page) tbody td:nth-child(11) .tx-mirror {
            display: table !important;
            width: auto !important;
            max-width: 100% !important;
            margin-left: auto !important;
            margin-right: auto !important;
            text-align: left !important;
          }
          /* 본문 안의 select·input·textarea도 동일하게 조절 */
          .risk-print-area-table:not(.cover-page) tbody select,
          .risk-print-area-table:not(.cover-page) tbody input,
          .risk-print-area-table:not(.cover-page) tbody textarea {
            font-size: ${printFontSize}pt !important;
            line-height: 1.3 !important;
            vertical-align: middle !important;
            padding: 0 !important;
            margin: 0 !important;
            min-height: 0 !important;
            background: transparent !important;
            border: none !important;
            color: #000 !important;
          }
          .risk-print-area-table select {
            -webkit-appearance: none !important;
            appearance: none !important;
            text-overflow: clip !important;
            overflow: visible !important;
            white-space: normal !important;
            word-break: keep-all !important;
            overflow-wrap: break-word !important;
          }
          /* 가능성·중대성·후가능성·후중대성 컬럼(8,9,12,13)의 select: 강제 한 줄 + 본문 폰트와 동일
             (사용자 요청: 옆 위험성 텍스트와 동일하게 — 작아보이지 않도록 printFontSize 사용) */
          .risk-print-area-table tbody td:nth-child(8) select,
          .risk-print-area-table tbody td:nth-child(9) select,
          .risk-print-area-table tbody td:nth-child(12) select,
          .risk-print-area-table tbody td:nth-child(13) select {
            white-space: nowrap !important;
            word-break: keep-all !important;
            overflow-wrap: normal !important;
            font-size: ${printFontSize}pt !important;
            text-align: center !important;
          }
          /* 위험성·후위험성 컬럼(10,14)의 b/span 텍스트 한 줄 */
          .risk-print-area-table tbody td:nth-child(10),
          .risk-print-area-table tbody td:nth-child(14) {
            white-space: nowrap !important;
            font-size: ${printFontSize}pt !important;
          }
          .risk-print-area-table tbody td:nth-child(10) b,
          .risk-print-area-table tbody td:nth-child(14) b {
            font-size: ${printFontSize}pt !important;
          }
          .risk-print-area-table tbody td:nth-child(10) br,
          .risk-print-area-table tbody td:nth-child(14) br {
            display: none !important;
          }
          .risk-print-area-table textarea {
            white-space: pre-wrap !important;
            word-break: keep-all !important;
            overflow-wrap: break-word !important;
            resize: none !important;
            text-align: center !important;   /* textarea만 가운데 정렬 (드롭다운/입력은 제외) */
          }
          .risk-print-area-table tbody input[type="date" min="1920-01-01" max="2100-12-31"] {
            font-size: ${printFontSize}pt !important;
          }
          /* 날짜 셀(개선예정일/완료일): YY-MM-DD 오버레이용
             ⚠️ Chrome은 input[type=date]의 값을 내부 pseudo-element(::-webkit-datetime-edit-*)로
                별도 렌더링해서 color: transparent를 무시하고 YYYY-MM-DD를 그대로 출력함.
             → 인쇄 시에는 input 자체를 display:none으로 숨기고 span만 보이게 처리. */
          .risk-print-area-table input.date-yy-input {
            display: none !important;
          }
          .risk-print-area-table:not(.cover-page) .date-yy-display {
            position: static !important;
            display: block !important;
            width: 100% !important;
            text-align: center !important;
            font-size: ${printFontSize}pt !important;
            color: #000 !important;
            white-space: nowrap !important;   /* YY-MM-DD가 하이픈에서 줄바꿈되어 2줄 되던 것 방지 */
          }
          /* 삭제 컬럼·관련 셀 인쇄 제외 */
          .risk-print-area-table th.no-print,
          .risk-print-area-table td.no-print {
            display: none !important;
          }
          /* 가이드 행도 인쇄 제외 */
          .risk-print-area-table tr.no-print {
            display: none !important;
          }
        }
      `}</style>
      <RiskSubHeader onNav={onNav} stepInfo={info} />

      {/* 회사/공정 선택 */}
      {!company ? (
        <div style={{ padding: "12px 16px", background: "#fffbeb", border: "1px solid #d97706", borderRadius: 8, fontSize: 13, color: "#92400e", marginBottom: 14 }}>
          ⚠️ 위험성평가 목록에서 사업장(본부)을 먼저 선택해주세요.
          <button onClick={() => onNav({ name: "risk-assessment", list: true })} style={{ marginLeft: 10, padding: "2px 10px", background: "#d97706", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 12 }}>선택하러 가기</button>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap", padding: "10px 14px", background: "var(--bg-sunk)", borderRadius: 8 }}>
          <span style={{ fontWeight: 700, fontSize: 13 }}>{company}</span>
          <span style={{ color: "var(--fg-3)" }}>|</span>
          <span style={{ fontSize: 12, color: "var(--fg-2)" }}>작업(공정)명 :</span>
          {types.map(t => {
            const saved = savedTypes.includes(t);
            const active = tableType === t;
            return (
              <button key={t} onClick={() => handleTypeChange(t)}
                style={{ padding: "5px 13px", borderRadius: 8, fontSize: 12, fontWeight: active ? 700 : 500,
                  border: active ? "2px solid #dc2626" : (saved ? "1.5px solid #16a34a" : "1px solid var(--line)"),
                  background: active ? "#fef2f2" : (saved ? "#f0fdf4" : "var(--card-bg)"),
                  color: active ? "#dc2626" : (saved ? "#166534" : "var(--fg-2)"), cursor: "pointer",
                  display: "inline-flex", alignItems: "center", gap: 4 }}>
                {saved && <span style={{ fontWeight: 700, color: "#16a34a" }}>✓</span>}
                {t}
              </button>
            );
          })}
          <div style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            {/* 인쇄 폰트 크기 조절 (모든 관리분야 공통 적용) */}
            <div className="no-print" title="모든 위험성평가표 인쇄에 공통 적용됩니다"
              style={{ display: "flex", alignItems: "center", gap: 4, padding: "3px 8px", border: "1px solid var(--line)", borderRadius: 8, background: "#fff" }}>
              <span style={{ fontSize: 11, color: "var(--fg-3)", fontWeight: 600 }}>🖨️ 인쇄 글씨</span>
              <button onClick={() => updatePrintFontSize(printFontSize - 0.5)}
                style={{ width: 22, height: 22, border: "1px solid var(--line)", borderRadius: 4, background: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 700, padding: 0 }}
                title="작게">−</button>
              <span style={{ minWidth: 32, textAlign: "center", fontSize: 11, fontWeight: 700, color: "var(--primary)" }}>{printFontSize}pt</span>
              <button onClick={() => updatePrintFontSize(printFontSize + 0.5)}
                style={{ width: 22, height: 22, border: "1px solid var(--line)", borderRadius: 4, background: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 700, padding: 0 }}
                title="크게">+</button>
              <button onClick={() => updatePrintFontSize(7)}
                style={{ marginLeft: 2, padding: "1px 8px", border: "1px solid var(--line)", borderRadius: 4, background: "#f8fafc", cursor: "pointer", fontSize: 10, color: "var(--fg-3)" }}
                title="기본값(7pt)으로 리셋">리셋</button>
            </div>
            <button onClick={() => setShowHazardTypes(v => !v)} className="no-print"
              style={{ padding: "5px 12px", borderRadius: 8, fontSize: 12, border: "1px solid var(--line)", background: showHazardTypes ? "#fef9c3" : "var(--card-bg)", color: showHazardTypes ? "#a16207" : "var(--fg-2)", cursor: "pointer" }}>
              <Icon name="list" size={12} /> 유해위험요인 분류표 {showHazardTypes ? "숨기기" : "보기"}
            </button>
            <button onClick={() => setShowCriteria(v => !v)} className="no-print"
              style={{ padding: "5px 12px", borderRadius: 8, fontSize: 12, border: "1px solid var(--line)", background: showCriteria ? "var(--primary-soft)" : "var(--card-bg)", color: showCriteria ? "var(--primary)" : "var(--fg-2)", cursor: "pointer" }}>
              <Icon name="chart" size={12} /> 추정기준 {showCriteria ? "숨기기" : "보기"}
            </button>
          </div>
        </div>
      )}

      {/* 추정기준 인라인 패널 */}
      {showCriteria && (
        <div style={{ marginBottom: 14, padding: "14px 18px", background: "var(--card-bg)", border: "1px solid var(--line)", borderRadius: 10, display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }} className="no-print">
          <div>
            <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 8 }}>위험성 = 가능성(빈도) × 중대성(강도)</div>
            <table style={{ borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr>
                  <th style={{ padding: "6px 10px", border: "1px solid var(--line)", background: "var(--bg-sunk)", fontSize: 11 }}>가능성↓ \ 중대성→</th>
                  {RISK_SEVERITY.map(s => <th key={s} style={{ padding: "6px 12px", border: "1px solid var(--line)", background: "var(--bg-sunk)", fontWeight: 700 }}>{s}</th>)}
                </tr>
              </thead>
              <tbody>
                {RISK_POSSIBLE.map(p => (
                  <tr key={p}>
                    <td style={{ padding: "6px 10px", border: "1px solid var(--line)", background: "var(--bg-sunk)", fontWeight: 700 }}>{p}</td>
                    {RISK_SEVERITY.map(s => {
                      const { score, label, color } = getRiskLevel(p, s);
                      return <td key={s} style={{ padding: "8px 14px", border: "1px solid var(--line)", textAlign: "center", background: matrixColors[score] }}>
                        <b style={{ color, fontSize: 14 }}>{score}</b><br /><span style={{ color, fontSize: 10 }}>{label}</span>
                      </td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 8 }}>관리기준</div>
            {[["6~9", "높음", "#dc2626", "#fef2f2", "즉시 개선 필요"], ["3~4", "보통", "#d97706", "#fffbeb", "단기 계획 이행"], ["1~2", "낮음", "#059669", "#f0fdf4", "현재 상태 유지"]].map(([r, l, c, bg, m]) => (
              <div key={r} style={{ display: "flex", gap: 10, alignItems: "center", padding: "5px 10px", background: bg, borderRadius: 6, marginBottom: 4, fontSize: 12 }}>
                <b style={{ color: c, minWidth: 30 }}>{r}</b>
                <span style={{ fontWeight: 700, color: c }}>{l}</span>
                <span style={{ color: "var(--fg-2)" }}>{m}</span>
              </div>
            ))}
          </div>
          <div style={{ minWidth: 190, alignSelf: "center", fontSize: 11.5, color: "var(--fg-3)", lineHeight: 1.6 }}>
            <Icon name="info" size={13} /> 표에서 <b style={{ color: "#1e5fcf" }}>가능성</b> · <b style={{ color: "#dc2626" }}>중대성</b> 칸을 누르면
            <br />숫자 뜻(근로자 안내)이 그 자리에 바로 뜹니다.
          </div>
        </div>
      )}

      {/* 유해위험요인 분류표 인라인 패널 */}
      {showHazardTypes && (
        <div style={{ marginBottom: 14, padding: "14px 18px", background: "var(--card-bg)", border: "1px solid #fde047", borderRadius: 10 }} className="no-print">
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10, color: "#a16207" }}>
            📋 유해위험요인 분류표 (위험분류 → 원인 참고)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 10 }}>
            {HAZARD_CATS.map((cat, idx) => {
              const causes = HAZARD_DROPDOWN[cat] || [];
              const catNum = idx + 1;
              return (
                <div key={cat} style={{ border: "1px solid #fde047", borderRadius: 8, padding: "10px 12px", background: "#fffdf2" }}>
                  <div style={{ fontWeight: 700, fontSize: 12, color: "#92400e", marginBottom: 6, paddingBottom: 5, borderBottom: "1px solid #fef08a" }}>
                    {catNum}. {cat}
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11, lineHeight: 1.7, color: "#444" }}>
                    {causes.map((c, ci) => (
                      <li key={c} style={{ marginBottom: 2 }}>
                        <span style={{ color: "#a16207", fontWeight: 600, marginRight: 4 }}>{catNum}.{ci + 1}</span>
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 2 미설정 안내 제거 (작성자가 직접 관리) */}

      {/* 진행 상황 & 다음 단계 패널 (공정 탭 바 ↔ 평가표 사이) */}
      {company && types.length > 0 && (
        <div className="no-print" style={{
          marginBottom: 14, padding: "14px 18px", borderRadius: 10,
          background: allProcessesSaved ? "#f0fdf4" : "#fffbeb",
          border: `1.5px solid ${allProcessesSaved ? "#16a34a" : "#fbbf24"}`,
          display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap",
        }}>
          <div style={{ fontSize: 22 }}>{allProcessesSaved ? "🎉" : "📋"}</div>
          {/* 카운트 강조 표시: 0/2 */}
          <div style={{
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            padding: "4px 14px",
            background: allProcessesSaved ? "#dcfce7" : "#fef3c7",
            border: `1.5px solid ${allProcessesSaved ? "#16a34a" : "#fbbf24"}`,
            borderRadius: 8, minWidth: 70,
          }}>
            <div style={{ fontSize: 22, fontWeight: 900, lineHeight: 1, color: allProcessesSaved ? "#166534" : "#92400e" }}>
              {savedTypes.length}<span style={{ fontSize: 16, fontWeight: 700, opacity: 0.6 }}>/{types.length}</span>
            </div>
            <div style={{ fontSize: 10, fontWeight: 600, color: allProcessesSaved ? "#15803d" : "#a16207", marginTop: 2 }}>공정 저장</div>
          </div>
          <div style={{ flex: 1, minWidth: 200 }}>
            {allProcessesSaved ? (
              <>
                <div style={{ fontWeight: 700, fontSize: 14, color: "#166534" }}>
                  ✓ {company}의 {types.length}개 공정 모두 저장 완료!
                </div>
                <div style={{ fontSize: 12, color: "#15803d", marginTop: 4 }}>
                  이제 다음 단계(개선결과 사진대지)로 진행할 수 있습니다.
                </div>
              </>
            ) : (
              <>
                <div style={{ fontWeight: 700, fontSize: 14, color: "#92400e" }}>
                  현재 작성 중: <span style={{ color: "#1e5fcf" }}>{tableType || "-"}</span>
                </div>
                <div style={{ fontSize: 12, color: "#a16207", marginTop: 4 }}>
                  남은 공정: <b>{remainingProcesses.join(", ") || "-"}</b>
                </div>
              </>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {/* 이전 버튼 */}
            <button onClick={() => onNav({ name: "risk-meeting" })}
              style={{ padding: "8px 14px", background: "#fff", color: "var(--fg-2)", border: "1px solid var(--line)", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
              ← 이전
            </button>
            {/* 현재 평가표 저장 버튼 (항상 표시) */}
            {tableType && (
              <button onClick={handleSave}
                title={`현재 ${tableType} 평가표를 저장합니다${savedAt ? ` (마지막 저장 ${savedAt})` : ""}`}
                style={{ padding: "8px 16px", background: "#1e5fcf", color: "#fff", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
                💾 현재 평가표 저장{savedAt && <span style={{ fontSize: 10, opacity: 0.85, fontWeight: 500 }}>· {savedAt}</span>}
              </button>
            )}
            {!allProcessesSaved && nextProcessToMove && (
              <button onClick={() => handleTypeChange(nextProcessToMove)}
                style={{ padding: "8px 16px", background: "#fbbf24", color: "#78350f", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                → 다음 공정: {nextProcessToMove}
              </button>
            )}
            <button onClick={() => onNav({ name: "risk-photos" })}
              disabled={!allProcessesSaved}
              style={{
                padding: "8px 18px",
                background: allProcessesSaved ? "#16a34a" : "#d1d5db",
                color: allProcessesSaved ? "#fff" : "#6b7280",
                border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13,
                cursor: allProcessesSaved ? "pointer" : "not-allowed"
              }}>
              {allProcessesSaved ? "다음 단계 →" : "🔒 다음 단계 (저장 미완료)"}
            </button>
          </div>
        </div>
      )}

      {/* 평가표 */}
      <div className="risk-print-area risk-print-area-table" style={{ background: "var(--card-bg)", border: "1px solid var(--line)", borderRadius: 12, padding: "16px 12px" }}>
        <h2 style={{ textAlign: "center", fontSize: 16, fontWeight: 700, marginBottom: 12 }}>
          위험성평가표 &nbsp;
          {tableType && <span style={{ fontSize: 13, fontWeight: 600, color: "#dc2626" }}>({tableType})</span>}
        </h2>
        <div className="no-print" style={{ display: "flex", alignItems: "flex-start", gap: 9, background: "#ecfdf5", border: "1.5px solid #6ee7b7", borderRadius: 10, padding: "11px 14px", marginBottom: 12, fontSize: 13.5, color: "#065f46", lineHeight: 1.6 }}>
          <span style={{ fontSize: 17 }}>💡</span>
          <div><b style={{ color: "#047857" }}>현재 위험성이 '낮음'(1~2점)이면 위험성 감소대책을 수립하지 않아도 됩니다.</b><br />
          '낮음'으로 평가된 행은 감소대책·개선후위험성 칸에 안내가 표시됩니다. (인쇄물에는 빈칸으로 나옵니다)</div>
        </div>
        <div className="risk-table-area" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, minWidth: 1700, tableLayout: "fixed" }}>
            <colgroup>
              <col style={{ width: 36 }} />    {/* 삭제 (맨 왼쪽) */}
              <col style={{ width: 130 }} />   {/* 세부작업 */}
              <col style={{ width: 145 }} />   {/* 위험분류 */}
              <col style={{ width: 160 }} />   {/* 원인 */}
              <col style={{ width: 200 }} />   {/* 위험발생환경 */}
              <col style={{ width: 110 }} />   {/* 예상재해 */}
              <col style={{ width: 145 }} />   {/* 현재안전보건조치 */}
              <col style={{ width: 60 }} />    {/* 가능성 */}
              <col style={{ width: 60 }} />    {/* 중대성 */}
              <col style={{ width: 62 }} />    {/* 위험성 */}
              <col style={{ width: 175 }} />   {/* 감소대책 */}
              <col style={{ width: 60 }} />    {/* 후 가능성 */}
              <col style={{ width: 60 }} />    {/* 후 중대성 */}
              <col style={{ width: 62 }} />    {/* 후 위험성 */}
              <col style={{ width: 90 }} />    {/* 개선예정일 */}
              <col style={{ width: 90 }} />    {/* 완료일 */}
              <col style={{ width: 70 }} />    {/* 담당자 */}
            </colgroup>
            <thead>
              <tr style={{ background: "var(--bg-sunk)" }}>
                <th rowSpan={2} style={{ padding: "7px 5px", border: "1px solid var(--line)", fontWeight: 600, textAlign: "center" }} className="no-print"></th>
                <th rowSpan={2} style={{ padding: "7px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center" }}>세부작업<br/>내용</th>
                <th colSpan={3} style={{ padding: "6px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center" }}>유해위험요인 파악</th>
                <th rowSpan={2} style={{ padding: "7px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center" }}>예상<br/>재해</th>
                <th rowSpan={2} style={{ padding: "7px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center" }}>현재<br/>안전보건조치</th>
                <th colSpan={3} style={{ padding: "6px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center", background: "#fef9f9" }}>현재 위험성</th>
                <th rowSpan={2} style={{ padding: "7px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center" }}>위험성<br/>감소대책<span className="no-print" style={{ display: "block", fontWeight: 600, fontSize: 9.5, color: "#059669", marginTop: 2, lineHeight: 1.3 }}>'낮음'이면 생략 가능</span></th>
                <th colSpan={3} style={{ padding: "6px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center", background: "#f6fef9" }}>개선 후 위험성<span className="no-print" style={{ display: "block", fontWeight: 600, fontSize: 9.5, color: "#059669", marginTop: 2, lineHeight: 1.3 }}>'낮음'이면 생략 가능</span></th>
                <th rowSpan={2} style={{ padding: "7px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center" }}>개선<br/>예정일</th>
                <th rowSpan={2} style={{ padding: "7px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center" }}>완료일</th>
                <th rowSpan={2} className="th-assignee" style={{ padding: "7px 5px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 13, textAlign: "center" }}>담당자</th>
              </tr>
              <tr style={{ background: "var(--bg-sunk)" }}>
                {["위험분류", "원인", "위험발생 환경"].map(h => (
                  <th key={h} style={{ padding: "5px 4px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 12, textAlign: "center" }}>{h}</th>
                ))}
                {[["가능성", "#fef9f9"], ["중대성", "#fef9f9"], ["위험성", "#fef9f9"]].map(([h, bg]) => (
                  <th key={h} style={{ padding: "5px 4px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 12, textAlign: "center", background: bg }}>{h}</th>
                ))}
                {[["가능성", "#f6fef9"], ["중대성", "#f6fef9"], ["위험성", "#f6fef9"]].map(([h, bg]) => (
                  <th key={h + "_"} style={{ padding: "5px 4px", border: "1px solid var(--line)", fontWeight: 600, fontSize: 12, textAlign: "center", background: bg }}>{h}</th>
                ))}
              </tr>
              {/* ── 작성 가이드 행 (권한자만 표시, 인쇄 제외) ── */}
              {guideMode && (
                <tr className="no-print">
                  {GUIDE_DEFS.map(gd => {
                    const text = guides[gd.key] ?? gd.default;
                    const isEmpty = !gd.default;
                    const isEditing = editGuideKey === gd.key;
                    return (
                      <td key={gd.key} colSpan={gd.colSpan} style={{
                        padding: isEmpty ? 0 : "6px 8px",
                        border: isEmpty ? "none" : "1px solid #fde047",
                        background: isEmpty ? "transparent" : "#fefce8",
                        fontSize: 10, color: "#713f12", verticalAlign: "top",
                      }}>
                        {!isEmpty && (isEditing && hasGuideAccess ? (
                          <div>
                            <div style={{ fontSize: 9, fontWeight: 700, color: "#a16207", marginBottom: 3 }}>가이드 수정</div>
                            <textarea value={editGuideText} onChange={e => setEditGuideText(e.target.value)} autoFocus
                              style={{ width: "100%", fontSize: 10, border: "1px solid #fde047", borderRadius: 4, padding: 4, resize: "vertical", minHeight: 64, background: "#fffde7", fontFamily: "inherit", lineHeight: 1.5 }} />
                            <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                              <button onClick={saveGuide} style={{ background: "#059669", color: "#fff", border: "none", borderRadius: 4, padding: "2px 8px", fontSize: 10, cursor: "pointer" }}>저장</button>
                              <button onClick={() => setEditGuideKey(null)} style={{ background: "none", border: "1px solid #aaa", borderRadius: 4, padding: "2px 8px", fontSize: 10, cursor: "pointer" }}>취소</button>
                              <button onClick={() => resetGuide(gd.key)} style={{ background: "none", border: "1px solid #fca5a5", color: "#dc2626", borderRadius: 4, padding: "2px 8px", fontSize: 10, cursor: "pointer" }}>기본값</button>
                            </div>
                          </div>
                        ) : (
                          <div>
                            {hasGuideAccess && (
                              <div style={{ fontSize: 8, opacity: 0.7, color: "#a16207", marginBottom: 3, fontWeight: 600 }}>
                                ✏️ 클릭하여 수정
                              </div>
                            )}
                            <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.5, cursor: hasGuideAccess ? "pointer" : "default" }}
                              onClick={() => { if (hasGuideAccess) { setEditGuideKey(gd.key); setEditGuideText(text); } }}>
                              {text}
                            </div>
                          </div>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              )}
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const cur = getRiskLevel(row.가능성, row.중대성);
                const aft = getRiskLevel(row.후가능성, row.후중대성);
                const causeOpts = row.위험분류 ? getAllowedHazardCauses(row.세부작업, row.위험분류) : [];
                return (
                  <tr key={i} style={{ background: i % 2 ? "var(--bg-sunk)" : "transparent" }}>
                    {/* 행 삭제 (맨 왼쪽 — 항상 보이도록) */}
                    <TD center w="28" className="no-print">
                      <button onClick={() => delRow(i)} title="행 삭제"
                        style={{ background: "none", border: "1px solid #fca5a5", borderRadius: 6, cursor: "pointer", color: "#dc2626", fontSize: 13, width: 24, height: 24, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto" }}>✕</button>
                    </TD>
                    {/* 세부작업: textarea + 목록 드롭다운 */}
                    <TD>
                      <div className="task-suggest-wrap" style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", minHeight: "100%" }}>
                        <textarea value={row.세부작업} rows={1}
                          onChange={e => { updRow(i, "세부작업", e.target.value); autoGrow(e.target); }}
                          onFocus={() => setTaskSuggestRow(i)}
                          ref={autoGrow}
                          placeholder="직접 입력 또는 ▾ 목록"
                          style={{ ...inTA, paddingRight: taskList.length > 0 ? 22 : 6 }} />
                        <div className="tx-mirror">{row.세부작업}</div>
                        {(() => {
                          const open = taskSuggestRow === i;
                          const has = taskList.length > 0;
                          return (
                            <>
                              <button type="button" className="no-print"
                                onClick={e => { e.stopPropagation(); setTaskSuggestRow(open ? -1 : i); }}
                                title={has ? "공정 목록 보기" : "이 평가표 유형에는 공정 목록이 없습니다"}
                                style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, padding: 0, border: "1px solid #cbd5e1", borderRadius: 4, background: open ? "#dbeafe" : "#fff", cursor: "pointer", fontSize: 11, lineHeight: 1, color: has ? "#1d4ed8" : "#9ca3af" }}>
                                ▾
                              </button>
                              {open && !has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 240, background: "#fff", border: "1.5px solid #cbd5e1", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: "10px 12px", fontSize: 11, color: "#6b7280", lineHeight: 1.5 }}>
                                  이 평가표 유형에는 공정 목록이 없습니다. 직접 입력하세요.
                                </div>
                              )}
                              {open && has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 280, maxHeight: 240, overflowY: "auto", background: "#fff", border: "1.5px solid #3b82f6", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: 6 }}>
                                  {taskList.map((t, ti) => (
                                    <div key={ti} onClick={() => { updRow(i, "세부작업", t); setTaskSuggestRow(-1); }}
                                      style={{ padding: "5px 8px", cursor: "pointer", borderRadius: 4, fontSize: 11, lineHeight: 1.5 }}
                                      onMouseEnter={e => e.currentTarget.style.background = "#eff6ff"}
                                      onMouseLeave={e => e.currentTarget.style.background = ""}>
                                      {t}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </TD>
                    {/* 위험분류 — 커스텀 파란 테두리 드롭다운 (네이티브 회색 팝업 대체, 목록 제한 선택) */}
                    <TD>
                      <div className="hazcat-suggest-wrap" style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", minHeight: "100%" }}>
                        <div className="no-print"
                          onClick={() => { if (row.세부작업) setHazcatMenuRow(hazcatMenuRow === i ? -1 : i); }}
                          title={row.세부작업 && TASK_HAZARD_CATEGORIES[row.세부작업] ? `「${row.세부작업}」에 해당하는 분류만 표시됨` : ""}
                          style={{ ...inSel, paddingRight: 22, cursor: row.세부작업 ? "pointer" : "default", color: row.위험분류 ? "#000" : "#9ca3af", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {row.위험분류 || (row.세부작업 ? "선택..." : "세부작업 먼저")}
                        </div>
                        <span className="no-print" title="목록 열기"
                          onClick={() => { if (row.세부작업) setHazcatMenuRow(hazcatMenuRow === i ? -1 : i); }}
                          style={{ position: "absolute", top: 0, bottom: 0, right: 2, margin: "auto 0", height: 18, width: 18, border: "1px solid #cbd5e1", borderRadius: 4, background: hazcatMenuRow === i ? "#dbeafe" : "#fff", fontSize: 11, lineHeight: "16px", textAlign: "center", color: row.세부작업 ? "#1d4ed8" : "#9ca3af", cursor: row.세부작업 ? "pointer" : "default" }}>▾</span>
                        <div className="tx-mirror" style={{ textAlign: "center" }}>{row.위험분류}</div>
                        {hazcatMenuRow === i && (
                          <div className="no-print"
                            ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 200, maxHeight: 240, overflowY: "auto", background: "#fff", border: "1.5px solid #3b82f6", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: 6 }}>
                            <div onClick={() => { updRow(i, "위험분류", ""); setHazcatMenuRow(-1); }}
                              style={{ padding: "5px 8px", cursor: "pointer", borderRadius: 4, fontSize: 11, lineHeight: 1.5, color: "#9ca3af" }}
                              onMouseEnter={e => e.currentTarget.style.background = "#eff6ff"}
                              onMouseLeave={e => e.currentTarget.style.background = ""}>
                              선택...
                            </div>
                            {getAllowedHazardCats(row.세부작업).map(c => (
                              <div key={c} onClick={() => { updRow(i, "위험분류", c); setHazcatMenuRow(-1); }}
                                style={{ padding: "5px 8px", cursor: "pointer", borderRadius: 4, fontSize: 11, lineHeight: 1.5, background: row.위험분류 === c ? "#eff6ff" : "" }}
                                onMouseEnter={e => e.currentTarget.style.background = "#eff6ff"}
                                onMouseLeave={e => e.currentTarget.style.background = row.위험분류 === c ? "#eff6ff" : ""}>
                                {c}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </TD>
                    {/* 원인: textarea + 추천 드롭다운 */}
                    <TD>
                      <div className="cause-suggest-wrap" style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", minHeight: "100%" }}>
                        <textarea value={row.원인} rows={1}
                          onChange={e => { updRow(i, "원인", e.target.value); autoGrow(e.target); }}
                          onFocus={() => setCauseSuggestRow(i)}
                          ref={autoGrow}
                          placeholder="직접 입력 또는 ▾ 목록"
                          style={{ ...inTA, paddingRight: causeOpts.length > 0 ? 22 : 6 }} />
                        <div className="tx-mirror">{row.원인}</div>
                        {(() => {
                          const open = causeSuggestRow === i;
                          const has = causeOpts.length > 0;
                          return (
                            <>
                              <button type="button" className="no-print"
                                onClick={e => { e.stopPropagation(); setCauseSuggestRow(open ? -1 : i); }}
                                title={has ? "원인 목록 보기" : "위험분류를 먼저 선택하세요"}
                                style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, padding: 0, border: "1px solid #cbd5e1", borderRadius: 4, background: open ? "#dbeafe" : "#fff", cursor: "pointer", fontSize: 11, lineHeight: 1, color: has ? "#1d4ed8" : "#9ca3af" }}>
                                ▾
                              </button>
                              {open && !has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 240, background: "#fff", border: "1.5px solid #cbd5e1", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: "10px 12px", fontSize: 11, color: "#6b7280", lineHeight: 1.5 }}>
                                  왼쪽 <b>위험분류</b>를 먼저 선택하면 원인 목록이 표시됩니다.
                                </div>
                              )}
                              {open && has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 280, maxHeight: 240, overflowY: "auto", background: "#fff", border: "1.5px solid #3b82f6", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: 6 }}>
                                  {causeOpts.map((o, oi) => (
                                    <div key={oi} onClick={() => { updRow(i, "원인", o); setCauseSuggestRow(-1); }}
                                      style={{ padding: "5px 8px", cursor: "pointer", borderRadius: 4, fontSize: 11, lineHeight: 1.5 }}
                                      onMouseEnter={e => e.currentTarget.style.background = "#eff6ff"}
                                      onMouseLeave={e => e.currentTarget.style.background = ""}>
                                      {o}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </TD>
                    {/* 위험발생환경: 추천 드롭다운 + 자유 입력 */}
                    <TD>
                      <div className="env-suggest-wrap" style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", minHeight: "100%" }}>
                        <textarea value={row.위험발생환경} rows={1}
                          onChange={e => { updRow(i, "위험발생환경", e.target.value); autoGrow(e.target); }}
                          onFocus={() => setEnvSuggestRow(i)}
                          ref={autoGrow}
                          style={{ ...inTA, paddingRight: 22 }} />
                        <div className="tx-mirror">{row.위험발생환경}</div>
                        {(() => {
                          // 세부작업+원인 매핑(매핑표 자동생성)에서 추천 문구
                          const sugs = TASK_CAUSE_ENV_SUGGESTIONS[row.세부작업]?.[row.원인] || [];
                          const has = sugs.length > 0;
                          const open = envSuggestRow === i;
                          return (
                            <>
                              <button type="button" className="no-print"
                                onClick={(e) => { e.stopPropagation(); setEnvSuggestRow(open ? -1 : i); }}
                                title={has ? "추천 문구 보기" : "원인을 먼저 선택하세요"}
                                style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, padding: 0, border: "1px solid #cbd5e1", borderRadius: 4, background: open ? "#fef9c3" : "#fff", cursor: "pointer", fontSize: 11, lineHeight: 1, color: has ? "#a16207" : "#9ca3af" }}>
                                💡
                              </button>
                              {open && !has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 240, background: "#fff", border: "1.5px solid #cbd5e1", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: "10px 12px", fontSize: 11, color: "#6b7280", lineHeight: 1.5 }}>
                                  <b>원인</b>을 먼저 선택하면 추천 문구가 표시됩니다.
                                </div>
                              )}
                              {open && has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 320, maxHeight: 260, overflowY: "auto", background: "#fff", border: "1.5px solid #f59e0b", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: 6 }}>
                                  <div style={{ fontSize: 10, color: "#a16207", padding: "4px 8px", borderBottom: "1px solid #fde68a", marginBottom: 4, fontWeight: 700, background: "#fef9c3" }}>
                                    💡 「{row.원인}」 추천 문구
                                  </div>
                                  {sugs.map((s, si) => {
                                    const clean = s.replace(/^\[[^\]]+\]\s*/, "");
                                    return (
                                      <div key={si}
                                        onClick={() => { updRow(i, "위험발생환경", clean); setEnvSuggestRow(-1); }}
                                        style={{ padding: "6px 8px", fontSize: 11, lineHeight: 1.5, cursor: "pointer", borderRadius: 4, color: "#000" }}
                                        onMouseEnter={e => e.currentTarget.style.background = "#fef3c7"}
                                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                                        {clean}
                                      </div>
                                    );
                                  })}
                                  <div style={{ fontSize: 10, color: "#6b7280", padding: "6px 8px", borderTop: "1px solid #fde68a", marginTop: 4 }}>
                                    클릭하여 적용 · 직접 수정도 가능합니다
                                  </div>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </TD>
                    {/* 예상재해 — 커스텀 파란 테두리 드롭다운 (네이티브 회색 팝업 대체), 인쇄=tx-mirror(전체 텍스트 줄바꿈 표시) */}
                    <TD>
                      <div className="accident-suggest-wrap" style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", minHeight: "100%" }}>
                        <div className="no-print"
                          onClick={() => setAccidentMenuRow(accidentMenuRow === i ? -1 : i)}
                          title={row.예상재해 || ""}
                          style={{ ...inSel, paddingRight: 22, cursor: "pointer", color: row.예상재해 ? "#000" : "#9ca3af", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {row.예상재해 || "선택..."}
                        </div>
                        <span className="no-print" title="목록 열기"
                          onClick={() => setAccidentMenuRow(accidentMenuRow === i ? -1 : i)}
                          style={{ position: "absolute", top: 0, bottom: 0, right: 2, margin: "auto 0", height: 18, width: 18, border: "1px solid #cbd5e1", borderRadius: 4, background: accidentMenuRow === i ? "#dbeafe" : "#fff", fontSize: 11, lineHeight: "16px", textAlign: "center", color: "#1d4ed8", cursor: "pointer" }}>▾</span>
                        <div className="tx-mirror" style={{ textAlign: "center" }}>{row.예상재해}</div>
                        {accidentMenuRow === i && (
                          <div className="no-print"
                            ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 260, maxHeight: 260, overflowY: "auto", background: "#fff", border: "1.5px solid #3b82f6", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: 6 }}>
                            <div onClick={() => { updRow(i, "예상재해", ""); setAccidentMenuRow(-1); }}
                              style={{ padding: "5px 8px", cursor: "pointer", borderRadius: 4, fontSize: 11, lineHeight: 1.5, color: "#9ca3af" }}
                              onMouseEnter={e => e.currentTarget.style.background = "#eff6ff"}
                              onMouseLeave={e => e.currentTarget.style.background = ""}>
                              선택...
                            </div>
                            {ACCIDENT_TYPES.map(a => (
                              <div key={a} onClick={() => { updRow(i, "예상재해", a); setAccidentMenuRow(-1); }}
                                style={{ padding: "5px 8px", cursor: "pointer", borderRadius: 4, fontSize: 11, lineHeight: 1.5, background: row.예상재해 === a ? "#eff6ff" : "" }}
                                onMouseEnter={e => e.currentTarget.style.background = "#eff6ff"}
                                onMouseLeave={e => e.currentTarget.style.background = row.예상재해 === a ? "#eff6ff" : ""}>
                                {a}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </TD>
                    {/* 현재안전조치: 추천 드롭다운 + 자유 입력 */}
                    <TD>
                      <div className="safety-suggest-wrap" style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", minHeight: "100%" }}>
                        <textarea value={row.현재안전조치} rows={1}
                          onChange={e => { updRow(i, "현재안전조치", e.target.value); autoGrow(e.target); }}
                          onFocus={() => setSafetySuggestRow(i)}
                          ref={autoGrow}
                          style={{ ...inTA, paddingRight: 22 }} />
                        <div className="tx-mirror">{row.현재안전조치}</div>
                        {(() => {
                          // 세부작업+원인 매핑(매핑표 자동생성)에서 추천 문구
                          const sugs = TASK_CAUSE_SAFETY_SUGGESTIONS[row.세부작업]?.[row.원인] || [];
                          const has = sugs.length > 0;
                          const open = safetySuggestRow === i;
                          // 기존 내용에 줄바꿈으로 추가 (append 모드) + 선택 시 드롭다운 자동 닫힘
                          const apply = (s) => {
                            const clean = s.replace(/^\[[^\]]+\]\s*/, "");
                            const cur = (row.현재안전조치 || "").trim();
                            const next = cur ? `${cur}\n${clean}` : clean;
                            updRow(i, "현재안전조치", next);
                            setSafetySuggestRow(-1);  // 선택 후 자동 닫힘
                          };
                          return (
                            <>
                              <button type="button" className="no-print"
                                onClick={(e) => { e.stopPropagation(); setSafetySuggestRow(open ? -1 : i); }}
                                title={has ? "추천 안전조치 보기" : "원인을 먼저 선택하세요"}
                                style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, padding: 0, border: "1px solid #cbd5e1", borderRadius: 4, background: open ? "#dbeafe" : "#fff", cursor: "pointer", fontSize: 11, lineHeight: 1, color: has ? "#1e40af" : "#9ca3af" }}>
                                💡
                              </button>
                              {open && !has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 240, background: "#fff", border: "1.5px solid #cbd5e1", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: "10px 12px", fontSize: 11, color: "#6b7280", lineHeight: 1.5 }}>
                                  <b>원인</b>을 먼저 선택하면 추천 안전조치가 표시됩니다.
                                </div>
                              )}
                              {open && has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 320, maxHeight: 260, overflowY: "auto", background: "#fff", border: "1.5px solid #3b82f6", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: 6 }}>
                                  <div style={{ fontSize: 10, color: "#1e40af", padding: "4px 8px", borderBottom: "1px solid #bfdbfe", marginBottom: 4, fontWeight: 700, background: "#dbeafe" }}>
                                    💡 「{row.원인}」 현재 시행 중인 안전조치 추천
                                  </div>
                                  {sugs.map((s, si) => {
                                    const clean = s.replace(/^\[[^\]]+\]\s*/, "");
                                    return (
                                      <div key={si}
                                        onClick={() => { apply(s); }}
                                        style={{ padding: "6px 8px", fontSize: 11, lineHeight: 1.5, cursor: "pointer", borderRadius: 4, color: "#000" }}
                                        onMouseEnter={e => e.currentTarget.style.background = "#dbeafe"}
                                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                                        + {clean}
                                      </div>
                                    );
                                  })}
                                  <div style={{ fontSize: 10, color: "#6b7280", padding: "6px 8px", borderTop: "1px solid #bfdbfe", marginTop: 4, display: "flex", justifyContent: "space-between" }}>
                                    <span>클릭하여 추가(누적) · 직접 수정 가능</span>
                                    <button type="button" onClick={() => { updRow(i, "현재안전조치", ""); }}
                                      style={{ border: "none", background: "none", color: "#dc2626", cursor: "pointer", fontSize: 10, padding: 0 }}>전체 지우기</button>
                                  </div>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </TD>
                    {/* 현재 위험성 */}
                    <TD bg="#fef9f9">
                      <select value={row.가능성} onChange={e => updRow(i, "가능성", e.target.value)} {...estHandlers("prob")} style={{ ...inSel, fontSize: 9, padding: "2px 0" }}>
                        {[["상(3)","3 빈번"],["중(2)","2 가끔"],["하(1)","1 거의없음"]].map(([v,o]) => <option key={v} value={v}>{o}</option>)}
                      </select>
                    </TD>
                    <TD bg="#fef9f9">
                      <select value={row.중대성} onChange={e => updRow(i, "중대성", e.target.value)} {...estHandlers("sev")} style={{ ...inSel, fontSize: 9, padding: "2px 0" }}>
                        {[["대(3)","3 사망/장애"],["중(2)","2 휴업필요"],["소(1)","1 치료불필요"]].map(([v,o]) => <option key={v} value={v}>{o}</option>)}
                      </select>
                    </TD>
                    <TD bg="#fef9f9" center bold color={cur.color}>
                      {cur.label}<br /><span style={{ fontWeight: 400, fontSize: 10 }}>({cur.score})</span>
                    </TD>
                    {/* 감소대책: 추천 드롭다운 + 자유 입력 */}
                    <TD>
                      {cur.label === "낮음" && !(row.감소대책 || "").trim() && !measureOpen.has(i) ? (
                        <div className="no-print" style={{ display: "flex", alignItems: "flex-start", gap: 6, background: "#f0fdf4", border: "1.5px dashed #86efac", borderRadius: 8, padding: "7px 9px", color: "#166534", fontSize: 11.5, fontWeight: 700, textAlign: "left", lineHeight: 1.4 }}>
                          <span style={{ fontSize: 13 }}>✓</span>
                          <div>현재 위험성 '낮음' · 감소대책 수립 생략 가능
                            <a onClick={() => openMeasure(i)} style={{ display: "block", marginTop: 2, fontWeight: 600, fontSize: 10.5, color: "#2563eb", cursor: "pointer", textDecoration: "underline" }}>그래도 직접 입력하기</a>
                          </div>
                        </div>
                      ) : (
                      <div className="measure-suggest-wrap" style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", minHeight: "100%" }}>
                        <textarea value={row.감소대책} rows={1}
                          onChange={e => { updRow(i, "감소대책", e.target.value); autoGrow(e.target); }}
                          onFocus={() => setMeasureSuggestRow(i)}
                          ref={autoGrow}
                          style={{ ...inTA, paddingRight: 22, textAlign: "left" }} />
                        <div className="tx-mirror" style={{ textAlign: "left" }}>{row.감소대책}</div>
                        {(() => {
                          // 세부작업+원인 매핑(매핑표 자동생성)에서 감소대책 추천 문구
                          const sugs = TASK_CAUSE_MEASURE_SUGGESTIONS[row.세부작업]?.[row.원인] || [];
                          const has = sugs.length > 0;
                          const open = measureSuggestRow === i;
                          // 기존 내용에 줄바꿈으로 추가 (append) 모드: 클릭 시 줄 단위로 추가
                          const apply = (s) => {
                            const clean = s.replace(/^\[[^\]]+\]\s*/, "");
                            const cur = (row.감소대책 || "").trim();
                            const next = cur ? `${cur}\n${clean}` : clean;
                            updRow(i, "감소대책", next);
                          };
                          return (
                            <>
                              <button type="button" className="no-print"
                                onClick={(e) => { e.stopPropagation(); setMeasureSuggestRow(open ? -1 : i); }}
                                title={has ? "추천 대책 보기" : "원인을 먼저 선택하세요"}
                                style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, padding: 0, border: "1px solid #86efac", borderRadius: 4, background: open ? "#dcfce7" : "#fff", cursor: "pointer", fontSize: 11, lineHeight: 1, color: has ? "#166534" : "#9ca3af" }}>
                                ✓
                              </button>
                              {open && !has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 240, background: "#fff", border: "1.5px solid #cbd5e1", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: "10px 12px", fontSize: 11, color: "#6b7280", lineHeight: 1.5 }}>
                                  <b>원인</b>을 먼저 선택하면 추천 감소대책이 표시됩니다.
                                </div>
                              )}
                              {open && has && (
                                <div className="no-print"
                                  ref={placePopup} style={{ position: "absolute", left: 0, zIndex: 50, width: 340, maxHeight: 300, overflowY: "auto", background: "#fff", border: "1.5px solid #16a34a", borderRadius: 6, boxShadow: "0 4px 14px rgba(0,0,0,0.18)", padding: 6 }}>
                                  <div style={{ fontSize: 10, color: "#166534", padding: "4px 8px", borderBottom: "1px solid #bbf7d0", marginBottom: 4, fontWeight: 700, background: "#dcfce7" }}>
                                    ✓ 「{row.원인}」 추천 감소대책
                                  </div>
                                  {sugs.map((s, si) => {
                                    const clean = s.replace(/^\[[^\]]+\]\s*/, "");
                                    return (
                                      <div key={si}
                                        onClick={() => { apply(s); }}
                                        style={{ padding: "6px 8px", fontSize: 11, lineHeight: 1.5, cursor: "pointer", borderRadius: 4, color: "#000" }}
                                        onMouseEnter={e => e.currentTarget.style.background = "#dcfce7"}
                                        onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                                        + {clean}
                                      </div>
                                    );
                                  })}
                                  <div style={{ fontSize: 10, color: "#6b7280", padding: "6px 8px", borderTop: "1px solid #bbf7d0", marginTop: 4, display: "flex", justifyContent: "space-between" }}>
                                    <span>클릭하여 추가(누적) · 직접 수정 가능</span>
                                    <button type="button" onClick={() => { updRow(i, "감소대책", ""); }}
                                      style={{ border: "none", background: "none", color: "#dc2626", cursor: "pointer", fontSize: 10, padding: 0 }}>전체 지우기</button>
                                  </div>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                      )}
                    </TD>
                    {/* 개선 후 위험성 */}
                    <TD bg="#f6fef9">
                      <select value={row.후가능성} onChange={e => updRow(i, "후가능성", e.target.value)} {...estHandlers("prob")} style={{ ...inSel, fontSize: 9, padding: "2px 0" }}>
                        {[["상(3)","3 빈번"],["중(2)","2 가끔"],["하(1)","1 거의없음"]].map(([v,o]) => <option key={v} value={v}>{o}</option>)}
                      </select>
                    </TD>
                    <TD bg="#f6fef9">
                      <select value={row.후중대성} onChange={e => updRow(i, "후중대성", e.target.value)} {...estHandlers("sev")} style={{ ...inSel, fontSize: 9, padding: "2px 0" }}>
                        {[["대(3)","3 사망/장애"],["중(2)","2 휴업필요"],["소(1)","1 치료불필요"]].map(([v,o]) => <option key={v} value={v}>{o}</option>)}
                      </select>
                    </TD>
                    <TD bg="#f6fef9" center bold color={aft.color}>
                      {aft.label}<br /><span style={{ fontWeight: 400, fontSize: 10 }}>({aft.score})</span>
                    </TD>
                    {/* 개선예정일/완료일: input[type=date]는 YYYY-MM-DD로 강제표시되어 좁은 칸에서 잘림.
                        → input 텍스트는 투명화하고 그 위에 YY-MM-DD 형식의 span을 오버레이.
                          (캘린더 픽커는 그대로 동작 — span은 pointer-events:none) */}
                    <TD center>
                      <div style={{ position: "relative", width: "100%" }}>
                        <input type="date" min="1920-01-01" max="2100-12-31" value={row.개선예정일} onChange={e => updRow(i, "개선예정일", e.target.value)}
                          className="date-yy-input"
                          style={{ ...inIn, fontSize: 12, textAlign: "center", color: row.개선예정일 ? "transparent" : undefined, WebkitTextFillColor: row.개선예정일 ? "transparent" : undefined, caretColor: "transparent" }} />
                        {row.개선예정일 && (
                          <span className="date-yy-display"
                            style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", fontSize: 12, color: "#000" }}>
                            {row.개선예정일.slice(2)}
                          </span>
                        )}
                      </div>
                    </TD>
                    <TD center>
                      <div style={{ position: "relative", width: "100%" }}>
                        <input type="date" min="1920-01-01" max="2100-12-31" value={row.완료일} onChange={e => updRow(i, "완료일", e.target.value)}
                          className="date-yy-input"
                          style={{ ...inIn, fontSize: 12, textAlign: "center", color: row.완료일 ? "transparent" : undefined, WebkitTextFillColor: row.완료일 ? "transparent" : undefined, caretColor: "transparent" }} />
                        {row.완료일 && (
                          <span className="date-yy-display"
                            style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", fontSize: 12, color: "#000" }}>
                            {row.완료일.slice(2)}
                          </span>
                        )}
                      </div>
                    </TD>
                    <TD center><input value={row.담당자} onChange={e => updRow(i, "담당자", e.target.value)} style={{ ...inIn, textAlign: "center" }} /></TD>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
          <button className="btn btn-secondary btn-sm no-print" onClick={addRow}><Icon name="plus" size={13} /> 행 추가</button>
          {hasGuideAccess && (
            <button className="no-print" onClick={() => setGuideMode(m => !m)}
              style={{ padding: "5px 12px", borderRadius: 8, fontSize: 13, fontWeight: guideMode ? 700 : 500, cursor: "pointer",
                border: guideMode ? "1.5px solid #fde047" : "1px solid var(--line)",
                background: guideMode ? "#fef08a" : "var(--card-bg)",
                color: guideMode ? "#713f12" : "var(--fg-2)", display: "flex", alignItems: "center", gap: 5 }}>
              📌 작성 가이드 {guideMode ? "끄기" : "켜기"}
            </button>
          )}
          <div style={{ display: "flex", gap: 10, fontSize: 11, color: "var(--fg-3)", marginLeft: "auto" }}>
            {[["높음", "#dc2626", "6~9점 (즉시 개선)"], ["보통", "#d97706", "3~4점 (계획 이행)"], ["낮음", "#059669", "1~2점 (현상 유지)"]].map(([l, c, d]) => (
              <span key={l} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span style={{ fontWeight: 700, color: c }}>{l}</span> {d}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 저장 토스트 알림 */}
      {saveToast.visible && (
        <div className="no-print" style={{
          position: "fixed", bottom: 30, right: 30, zIndex: 9999,
          padding: "12px 20px", background: "#16a34a", color: "#fff",
          borderRadius: 10, fontWeight: 700, fontSize: 14,
          boxShadow: "0 8px 24px rgba(22,163,74,0.4)",
          animation: "slideInRight .3s ease-out",
        }}>
          {saveToast.message}
        </div>
      )}
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
      `}</style>

      {/* 모든 액션이 상단 노란 패널로 통합됨 */}
    </div>
  );
};

// ── STEP 5: 개선결과 사진대지 ──
const RiskPhotosView = ({ onNav, inPrintAll }) => {
  const info = RISK_STEPS[4];
  const ctx = getEvalContext();
  const company = ctx?.company || localStorage.getItem(RISK_COMPANY_KEY) || "";
  const evalId  = ctx?.evalId  || "";
  const SAVE_KEY = evalId ? `wv_risk_photos_${evalId}` : `wv_risk_photos_${company}`;
  const _saved = riskLoad(SAVE_KEY);

  // ── 모든 공정의 위험성평가표에서 현재 위험성 "보통(3점) 이상" 항목 자동 수집 ──
  // useMemo 제거: 매 렌더마다 최신 데이터로 갱신
  // STEP 2(사업장 정보)의 관리분야 선택을 우선 사용 → 선택한 공정만 순회
  const siteForm5 = riskLoad(evalId ? `wv_risk_site_${evalId}` : `wv_risk_site_${company}`)?.form;
  const siteSelectedTypes5 = Array.isArray(siteForm5?.관리분야선택) ? siteForm5.관리분야선택 : null;
  const allRiskItems = (() => {
    if (!company) return [];
    const companyTypes = RISK_COMPANIES[company] || [];
    const allTypes = (siteSelectedTypes5 && siteSelectedTypes5.length > 0)
      ? companyTypes.filter(t => siteSelectedTypes5.includes(t))
      : companyTypes;
    const items = [];
    allTypes.forEach(tableType => {
      const tableData = riskLoad(evalId ? `wv_risk_table_${evalId}_${tableType}` : `wv_risk_table_${company}_${tableType}`);
      if (!tableData?.rows) return;
      tableData.rows.forEach((row, idx) => {
        // 의미있는 데이터가 있는 행만 (세부작업 또는 위험분류 중 하나라도 입력)
        if (!row.세부작업 && !row.위험분류) return;
        const cur = getRiskLevel(row.가능성, row.중대성);
        if (cur.score >= 3) {  // 보통(3점) 이상만
          items.push({
            id: `${tableType}__${idx}`,
            tableType, rowIdx: idx, row,
            curLevel: cur,
            aftLevel: getRiskLevel(row.후가능성, row.후중대성),
          });
        }
      });
    });
    return items;
  })();

  // 사진 저장 (각 항목별 before/after, base64)
  const [photos, setPhotos] = React.useState(_saved?.photos || {});
  const [savedAt, setSavedAt] = React.useState(_saved?._savedAt || "");
  const setPhoto = (key, value) => setPhotos(p => ({ ...p, [key]: value }));
  const handleImg = (key, e) => {
    const file = e.target.files[0];
    if (!file) return;
    compressImageFile(file).then(url => setPhoto(key, url)).catch(() => {});
  };
  const handleSave = async () => {
    const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    const res = await riskSaveChecked(SAVE_KEY, { photos, _savedAt: at });
    if (res.ok || res.local) setSavedAt(at);
    if (res.ok && !res.local) alert("사진은 서버에 저장됐습니다. 이 브라우저의 저장 공간이 가득 차서 화면에는 예전 사진이 보일 수 있습니다.\n이 단계를 더 고치려면 다른 컴퓨터에서 작성해 주세요.");
    if (RISK_OWNER && res && !res.ok && !res.skipped) {
      alert(res.local === false ? "사진을 저장하지 못했습니다. 이 브라우저의 저장 공간이 가득 찼습니다.\n사진 수를 줄이고 다시 저장해 주세요." : "사진이 이 기기에는 저장됐지만 서버 저장에 실패했습니다.\n사진 용량이 크거나 네트워크 문제일 수 있어요. 사진 수를 줄이거나 잠시 후 다시 저장해 주세요.");
    }
  };

  // ── 셀 스타일 (PDF 양식 매칭, 위험성 크기 외 모두 검정·정자) ──
  const LBL = { border: "1px solid #333", padding: "6px 4px", textAlign: "center", fontSize: 10.5, fontWeight: 700, background: "#f0f0f0", whiteSpace: "nowrap", color: "#000" };
  const SUB = { border: "1px solid #333", padding: "5px 3px", textAlign: "center", fontSize: 10, fontWeight: 600, background: "#f5f5f5", color: "#000" };
  const CON = { border: "1px solid #333", padding: "6px 8px", fontSize: 11, verticalAlign: "middle", color: "#000" };
  const VAL = { border: "1px solid #333", padding: "8px 4px", textAlign: "center", fontSize: 11, fontWeight: 600, color: "#000" };
  const numOf = (s) => (s || "").match(/\d/)?.[0] || "";

  // ── 사진 셀 (업로드 / 표시 / 삭제) ──
  const photoCell = (key, label) => (
    <div style={{ minHeight: 160, background: "#fafafa", position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
      {photos[key] ? (
        <>
          <img src={photos[key]} alt={label} style={{ maxWidth: "100%", maxHeight: 180, objectFit: "contain", display: "block" }} />
          <button className="no-print" onClick={() => setPhoto(key, null)}
            style={{ position: "absolute", top: 4, right: 4, background: "rgba(0,0,0,0.5)", color: "#fff", border: "none", borderRadius: 99, width: 22, height: 22, cursor: "pointer", fontSize: 11 }}>✕</button>
        </>
      ) : (
        <label className="no-print" style={{ cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: 14, color: "#999" }}>
          <Icon name="image" size={26} />
          <span style={{ fontSize: 11 }}>{label} 사진 첨부</span>
          <input type="file" accept="image/*" style={{ display: "none" }} onChange={e => handleImg(key, e)} />
        </label>
      )}
    </div>
  );

  // ── 한 항목 카드 (PDF 양식대로 HTML table) ──
  const RiskCard = ({ item, n }) => {
    const beforeKey = `${item.id}__before`;
    const afterKey = `${item.id}__after`;
    return (
      <table style={{ width: "100%", borderCollapse: "collapse", border: "1.5px solid #333", marginBottom: 18, fontSize: 11, pageBreakInside: "avoid", tableLayout: "fixed" }}>
        <colgroup>
          <col style={{ width: "11%" }} />  {/* L 라벨 */}
          <col style={{ width: "13%" }} />  {/* L 가능성 */}
          <col style={{ width: "13%" }} />  {/* L 중대성 */}
          <col style={{ width: "13%" }} />  {/* L 위험성 크기 */}
          <col style={{ width: "11%" }} />  {/* R 라벨 */}
          <col style={{ width: "13%" }} />  {/* R 가능성 */}
          <col style={{ width: "13%" }} />  {/* R 중대성 */}
          <col style={{ width: "13%" }} />  {/* R 위험성 크기 */}
        </colgroup>
        <tbody>
          {/* Row 1: 헤더 (위험성 평가 N | 감소대책) */}
          <tr>
            <th colSpan={4} style={{ border: "1px solid #333", padding: "8px", textAlign: "center", fontWeight: 700, fontSize: 13, background: "#e0f2fe" }}>
              위험성 평가 {n}
            </th>
            <th colSpan={4} style={{ border: "1px solid #333", padding: "8px", textAlign: "center", fontWeight: 700, fontSize: 13, background: "#dcfce7" }}>
              감소대책
            </th>
          </tr>
          {/* Row 2: 작업(공정)명 + 사진 영역 */}
          <tr>
            <td style={LBL}>작업(공정)명</td>
            <td colSpan={3} rowSpan={2} style={{ border: "1px solid #333", padding: 0, verticalAlign: "middle" }}>
              {photoCell(beforeKey, "개선 전")}
            </td>
            <td style={LBL}>작업(공정)명</td>
            <td colSpan={3} rowSpan={2} style={{ border: "1px solid #333", padding: 0, verticalAlign: "middle" }}>
              {photoCell(afterKey, "개선 후")}
            </td>
          </tr>
          {/* Row 2b: 작업명 텍스트 (label cell의 아래 행) */}
          <tr>
            <td style={{ ...CON, textAlign: "center", fontWeight: 600, fontSize: 10.5 }}>
              {item.tableType}<br/>{item.row.세부작업 || "-"}
            </td>
            <td style={{ ...CON, textAlign: "center", fontWeight: 600, fontSize: 10.5 }}>
              {item.tableType}<br/>{item.row.세부작업 || "-"}
            </td>
          </tr>
          {/* Row 3: 유해위험요인 | 위험성 감소대책 */}
          <tr>
            <td style={LBL}>유해위험요인</td>
            <td colSpan={3} style={CON}>
              {[item.row.위험분류, item.row.원인, item.row.위험발생환경].filter(Boolean).join(" / ") || "-"}
            </td>
            <td style={LBL}>위험성<br/>감소대책</td>
            <td colSpan={3} style={{ ...CON, whiteSpace: "pre-line" }}>
              {item.row.감소대책 || "-"}
            </td>
          </tr>
          {/* Row 4: 현재 안전보건조치 라벨(1행) | 현재 위험성 header | 개선완료일 라벨(1행) | 개선 후 위험성 header */}
          <tr>
            <td style={LBL}>현재<br/>안전보건조치</td>
            <td colSpan={3} style={LBL}>현재 위험성</td>
            <td style={LBL}>개선완료일</td>
            <td colSpan={3} style={LBL}>개선 후 위험성</td>
          </tr>
          {/* Row 5: 안전조치 content(rowspan 2) | 서브 헤더 | 완료일 content(rowspan 2) | 서브 헤더 */}
          <tr>
            <td rowSpan={2} style={{ ...CON, textAlign: "center", fontWeight: 600, fontSize: 11, verticalAlign: "middle" }}>
              {item.row.현재안전조치 || "-"}
            </td>
            <td style={SUB}>가능성<br/>(빈도)</td>
            <td style={SUB}>중대성<br/>(강도)</td>
            <td style={SUB}>위험성 크기</td>
            <td rowSpan={2} style={{ ...CON, textAlign: "center", fontWeight: 600, fontSize: 11, verticalAlign: "middle" }}>
              {item.row.완료일 || item.row.개선예정일 || "-"}
            </td>
            <td style={SUB}>가능성<br/>(빈도)</td>
            <td style={SUB}>중대성<br/>(강도)</td>
            <td style={SUB}>위험성 크기</td>
          </tr>
          {/* Row 6: 값들 (안전조치·완료일 content는 rowspan으로 위에서 연결됨) */}
          <tr>
            <td style={VAL}>{numOf(item.row.가능성)}</td>
            <td style={VAL}>{numOf(item.row.중대성)}</td>
            <td style={{ ...VAL, color: item.curLevel.color, fontWeight: 700 }}>
              {item.curLevel.label} ({item.curLevel.score})
            </td>
            <td style={VAL}>{numOf(item.row.후가능성)}</td>
            <td style={VAL}>{numOf(item.row.후중대성)}</td>
            <td style={{ ...VAL, color: item.aftLevel.color, fontWeight: 700 }}>
              {item.aftLevel.label} ({item.aftLevel.score})
            </td>
          </tr>
        </tbody>
      </table>
    );
  };

  return (
    <div className="content" style={{ maxWidth: 1100 }}>
      <style>{RISK_STYLE}</style>
      <style>{`
        /* 사진대지: 17컬럼이라 가로(landscape) — named page로 격리해서
           다른 STEP의 무명 @page와 충돌 회피 (위험성평가표와 동일 패턴) */
        @page wv-photos-landscape { size: A4 landscape !important; margin: 6mm !important; }
        .photos-print-area { page: wv-photos-landscape; }
        /* 개별 출력: 인쇄영역이 position:absolute라 named-page(page:)가 무시되어
           세로로 나오는 문제 → 기본 @page 자체를 가로로. 전체출력에서는 미적용. */
        ${inPrintAll ? '' : '@page { size: A4 landscape !important; margin: 6mm !important; }'}
        @media print {
          .photos-print-area, .photos-print-area > div {
            overflow: visible !important;
          }
          .photos-print-area { font-size: 10pt !important; }
        }
      `}</style>
      <RiskSubHeader onNav={onNav} stepInfo={info} />
      <RiskStepPanel
        stepNum={info.step} stepLabel={info.label.replace(/\n/g, " ")} stepColor={info.color}
        saved={!!_saved} savedAt={savedAt} onSave={handleSave}
        onNav={onNav}
        prevRoute="risk-table" prevLabel="이전"
        nextRoute="risk-training" nextLabel="다음 → 결과 전파교육"
      />

      {/* 자동 연동 안내 (공정별 추출 항목 수 표시) */}
      {(() => {
        // 공정별 카운트
        const byType = {};
        allRiskItems.forEach(it => { byType[it.tableType] = (byType[it.tableType] || 0) + 1; });
        return (
          <div className="no-print" style={{
            marginBottom: 14, padding: "12px 16px", borderRadius: 10,
            background: allRiskItems.length > 0 ? "#f0fdf4" : "#fffbeb",
            border: `1.5px solid ${allRiskItems.length > 0 ? "#16a34a" : "#fbbf24"}`,
            fontSize: 13,
          }}>
            {allRiskItems.length > 0 ? (
              <>
                <b style={{ color: "#166534" }}>🔗 자동 연동: 보통(3점) 이상 위험성 항목 총 {allRiskItems.length}개를 가져왔습니다.</b>
                <div style={{ fontSize: 12, marginTop: 6, color: "#15803d", display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {Object.entries(byType).map(([t, n]) => (
                    <span key={t} style={{ background: "#dcfce7", padding: "3px 10px", borderRadius: 99, fontWeight: 600 }}>
                      {t}: {n}건
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <>
                <b style={{ color: "#92400e" }}>⚠️ 연동 가능한 항목이 없습니다.</b>
                <div style={{ fontSize: 12, marginTop: 4, color: "#a16207" }}>
                  먼저 <b>STEP 4 위험성평가표</b>에서:<br />
                  1. 각 공정의 행을 채우고<br />
                  2. 가능성·중대성을 선택해 위험성이 <b>보통(3점) 이상</b>이 되도록 한 후<br />
                  3. <b>[저장]</b> 버튼을 눌러주세요 (저장된 공정만 연동됨)
                </div>
                <button onClick={() => onNav({ name: "risk-table" })}
                  style={{ marginTop: 8, padding: "6px 14px", background: "#fbbf24", color: "#78350f", border: "none", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                  → 위험성평가표로 이동
                </button>
              </>
            )}
          </div>
        );
      })()}

      <div className="risk-print-area photos-print-area" style={{ background: "#fff", border: "1.5px solid #000", borderRadius: 0, padding: "16px 18px", boxSizing: "border-box" }}>
        {/* 페이지 제목 */}
        <h2 style={{ textAlign: "center", fontSize: 16, fontWeight: 700, marginBottom: 14, padding: "8px 0", border: "1px solid #333" }}>
          위험성 평가 개선결과 전후 사진대지
        </h2>

        {allRiskItems.length === 0 ? (
          <div style={{ textAlign: "center", padding: 60, color: "#999", fontSize: 13 }}>
            ※ 보통(3점) 이상 위험성 항목이 없습니다.<br />
            위험성평가표에서 가능성·중대성을 평가한 후 다시 방문해주세요.
          </div>
        ) : (
          allRiskItems.map((item, i) => (
            <div key={`card-${i}-${item.id}`} style={{ marginBottom: 18 }}>
              <RiskCard item={item} n={i + 1} />
            </div>
          ))
        )}
      </div>

      {/* 모든 액션이 상단 RiskStepPanel로 통합됨 */}
    </div>
  );
};

// ── STEP 6: 결과 전파교육일지 ──
const RiskTrainingView = ({ onNav, currentUser }) => {
  const info = RISK_STEPS[5];
  const ctx = getEvalContext();
  const company = ctx?.company || localStorage.getItem(RISK_COMPANY_KEY) || "";
  const evalId  = ctx?.evalId  || "";
  const SAVE_KEY = evalId ? `wv_risk_training_${evalId}` : `wv_risk_training_${company}`;
  const _saved = riskLoad(SAVE_KEY);
  const [form, setForm] = React.useState(_saved?.form || {
    사업장명: ctx?.사업장명 || "",   // 새 평가 작성 시 입력한 사업장명 자동 연동
    교육일자: "", 교육시간_시작: "", 교육시간_종료: "",
    교육장소: "", 강사명: "",
    교육내용: "○ 위험성평가 실시 결과(잔류 위험성)에 따른 조치의 내용\n○ 위험성평가 추가 감소대책 수립 및 실행에 대한 내용\n○ 위험성평가 결과 고위험성(중등급 이상/6점 이상) 분류대장 작업 및 수립된 감소대책에 대한 이행 방법",
  });
  const [attendees, setAttendees] = React.useState(() => {
    const saved = _saved?.attendees || [];
    // 사진칸 제거 → 한 페이지 최대치(2열 12행=24명)로 서명란 확대
    return Array.from({ length: 24 }, (_, i) => ({
      연번: i + 1,
      직종: saved[i]?.직종 || "",
      성명: saved[i]?.성명 || "",
      서명: saved[i]?.서명 || "",
    }));
  });
  const [savedAt, setSavedAt] = React.useState(_saved?._savedAt || "");
  // 사진은 별도 사진대지(RiskStepPhotoSheet)에서 자체 저장 → 일지 저장 대상 아님
  const upd = (k, v) => setForm(s => ({ ...s, [k]: v }));
  const updAtt = (i, k, v) => setAttendees(a => a.map((r, idx) => idx === i ? { ...r, [k]: v } : r));
  const handleSave = () => {
    const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    riskSave(SAVE_KEY, { form, attendees, _savedAt: at });
    setSavedAt(at);
  };
  // 교육내용 textarea: 내용 높이에 딱 맞추고, 입력하면 자동으로 늘어나게 (회의록과 동일)
  const autoGrow = (el) => { if (!el) return; el.style.height = "auto"; el.style.height = (el.scrollHeight + 2) + "px"; };
  const contentRefCb = (el) => { if (!el) return; autoGrow(el); requestAnimationFrame(() => autoGrow(el)); };

  // 교육시간 자동 산출 (회의록과 동일)
  const calcDuration = () => {
    if (!form.교육시간_시작 || !form.교육시간_종료) return "";
    const [sh, sm] = form.교육시간_시작.split(":").map(Number);
    const [eh, em] = form.교육시간_종료.split(":").map(Number);
    let mins = (eh * 60 + em) - (sh * 60 + sm);
    if (mins < 0) mins += 24 * 60;
    if (mins === 0) return "";
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `(${h}시간 ${m}분)`;
    if (h > 0) return `(${h}시간)`;
    return `(${m}분)`;
  };

  // ── 결재 요청 전송 ──
  const [submissionStatus, setSubmissionStatus] = React.useState(() => evalId ? getRiskSubmissionStatus(evalId) : { sent: false });
  const submitCheck = evalId ? checkRiskSubmittable(evalId) : { ok: false, missing: ["평가 컨텍스트 없음"] };
  const handleSubmit = () => {
    if (!ctx) { alert("평가 컨텍스트가 없습니다. 평가 목록에서 다시 시작해주세요."); return; }
    // 현재 STEP의 변경사항이 저장되었는지 먼저 확인 (자동 저장)
    if (!_saved || JSON.stringify(_saved.form) !== JSON.stringify(form) || JSON.stringify(_saved.attendees) !== JSON.stringify(attendees)) {
      handleSave();
    }
    const res = submitRiskForApproval(ctx);
    if (!res.ok) { alert("⚠ 전송 불가\n\n" + res.error); return; }
    setSubmissionStatus({ sent: true, at: res.at });
    alert(`✓ 전송 완료!\n\n안전관리자 및 안전보건관리책임자에게 결재 요청이 전송되었습니다.\n\n전송일시: ${res.at}`);
  };

  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <style>{RISK_STYLE}</style>
      <RiskSubHeader onNav={onNav} stepInfo={info} />
      <RiskStepPanel
        stepNum={info.step} stepLabel={info.label.replace(/\n/g, " ") + " (최종 단계)"} stepColor={info.color}
        saved={!!_saved} savedAt={savedAt} onSave={handleSave}
        onNav={onNav}
        prevRoute="risk-photos" prevLabel="이전"
        auxLinks={[
          { label: "📷 사진대지", route: "risk-meeting-photos", desc: "교육 사진 첨부하기",
            onClick: () => localStorage.setItem("wv_risk_photo_context", "training") },
          { label: "👥 참석자 명단", route: "risk-attendees", desc: "참석자 추가 명단",
            onClick: () => localStorage.setItem("wv_risk_photo_context", "training") },
        ]}
      />
      <style>{`
        /* ── 위험성평가 전파교육일지: 회의록과 동일한 여백/테두리로 통일 ──
           (회의록은 padding: 40px 50px, border: none) */
        .train-print-area {
          padding: 40px 50px !important;
          border: none !important;
          border-radius: 0 !important;
          background: #fff !important;
          box-shadow: none !important;
          min-height: 1100px;
        }
        .train-title-row {
          display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;
        }
        .train-approval-box { display: flex; gap: 0; border: 1px solid #333; }
        .train-approval-cell { width: 64px; text-align: center; border-left: 1px solid #333; }
        .train-approval-cell:first-child { border-left: none; }
        .train-approval-cell .ap-label { background: #f0f0f0; font-size: 11px; font-weight: 600; padding: 3px; border-bottom: 1px solid #333; }
        .train-approval-cell .ap-body { height: 48px; }
        .train-tbl { width: 100%; border-collapse: collapse; font-size: 13px; }
        .train-tbl td, .train-tbl th {
          border: 1px solid #333; padding: 10px 12px; vertical-align: middle;
        }
        .train-tbl .lbl {
          background: #f0f0f0; font-weight: 600; text-align: center;
          white-space: nowrap; width: 100px; font-size: 13px;
        }
        .train-tbl input[type="text"],
        .train-tbl input[type="date" min="1920-01-01" max="2100-12-31"],
        .train-tbl input[type="time"] {
          width: 100%; border: none; background: transparent; font-size: 13px; padding: 2px 0; outline: none;
        }
        .train-tbl textarea {
          width: 100%; border: none; background: transparent; font-size: 12.5px;
          resize: vertical; min-height: 140px; outline: none; font-family: inherit; line-height: 1.7;
        }
        .train-attendee-tbl { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
        .train-attendee-tbl td, .train-attendee-tbl th {
          border: 1px solid #333; padding: 8px 10px; text-align: center; height: 44px;
        }
        .train-attendee-tbl th { background: #f0f0f0; font-weight: 600; font-size: 13px; padding: 8px 12px; }
        .train-attendee-tbl input {
          width: 100%; border: none; background: transparent; font-size: 13px;
          text-align: center; outline: none; padding: 2px 0;
        }
        /* ── 화면·인쇄 공통: 표 테두리 강제 통일 (1px solid #000) ── */
        .train-print-area .train-tbl,
        .train-print-area .train-attendee-tbl {
          border-collapse: collapse !important;
          border: 1px solid #000 !important;
        }
        .train-print-area .train-tbl td,
        .train-print-area .train-tbl th,
        .train-print-area .train-attendee-tbl td,
        .train-print-area .train-attendee-tbl th {
          border: 1px solid #000 !important;
          box-sizing: border-box !important;
        }
        /* 셀 안의 input/textarea는 셀 테두리 사용 (자체 테두리 없음) */
        .train-print-area .train-tbl input,
        .train-print-area .train-tbl textarea,
        .train-print-area .train-attendee-tbl input {
          border: none !important;
          outline: none !important;
        }
        @media print {
          /* 회의록과 동일하게 — padding 0 + border 없음 → @page 15mm 여백만 적용 */
          .train-print-area {
            position: absolute !important; top: 0 !important; left: 0 !important; right: 0 !important;
            width: 100% !important; max-width: none !important; margin: 0 !important;
            padding: 0 !important;
            border: none !important; box-shadow: none !important; border-radius: 0 !important;
            box-sizing: border-box !important; min-height: 0 !important; background: #fff !important; /* 267mm 로 고정하면 조금만 밀려도 빈 장이 생긴다 */
            font-size: 11pt !important; color: #000 !important;
          }
          /* 인쇄 시에도 표 테두리 강제 (RISK_STYLE 일반 규칙보다 우선) */
          .train-print-area .train-tbl,
          .train-print-area .train-attendee-tbl,
          .train-print-area .train-tbl td,
          .train-print-area .train-tbl th,
          .train-print-area .train-attendee-tbl td,
          .train-print-area .train-attendee-tbl th {
            border: 1px solid #000 !important;
            border-collapse: collapse !important;
          }
          .train-print-area .train-tbl input,
          .train-print-area .train-tbl textarea,
          .train-print-area .train-attendee-tbl input {
            border: none !important;
            background: transparent !important;
          }
          .train-print-area .train-tbl .lbl,
          .train-print-area .train-attendee-tbl th {
            background: #f0f0f0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      <div className="risk-print-area train-print-area">
        {/* 제목 — 회의록과 동일 스타일(26px/800 중앙정렬) */}
        <h2 style={{ textAlign: "center", fontSize: 26, fontWeight: 800, marginBottom: 28 }}>위험성평가 결과 전파교육</h2>

        {/* 기본 정보 표 */}
        <table className="train-tbl">
          <tbody>
            <tr>
              <td className="lbl">사업장명</td>
              <td colSpan={3}>
                <input type="text" value={form.사업장명} onChange={e => upd("사업장명", e.target.value)} placeholder="사업장명 입력" />
              </td>
            </tr>
            <tr style={{ height: 48 }}>
              <td className="lbl">교육일자</td>
              <td>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <KDate value={form.교육일자} onChange={e => upd("교육일자", e.target.value)} style={{ width: "auto" }} />
                  {form.교육일자 && <span style={{ fontSize: 13, color: "#333" }}>{weekdayKo(form.교육일자)}</span>}
                </div>
              </td>
              <td className="lbl">교육시간</td>
              <td>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <KTime value={form.교육시간_시작} onChange={e => upd("교육시간_시작", e.target.value)} />
                  <span>~</span>
                  <KTime value={form.교육시간_종료} onChange={e => upd("교육시간_종료", e.target.value)} />
                  <span style={{ color: "#666", fontSize: 12 }}>{calcDuration()}</span>
                </div>
              </td>
            </tr>
            <tr style={{ height: 48 }}>
              <td className="lbl">교육장소</td>
              <td>
                <input type="text" value={form.교육장소} onChange={e => upd("교육장소", e.target.value)} placeholder="교육장소" />
              </td>
              <td className="lbl">강사명</td>
              <td>
                <input type="text" value={form.강사명} onChange={e => upd("강사명", e.target.value)} placeholder="관리감독자를 강사로 기재" />
              </td>
            </tr>
            <tr>
              <td className="lbl">교육내용</td>
              <td colSpan={3} style={{ padding: "12px 14px", verticalAlign: "top" }}>
                {/* 내용 높이에 딱 맞춤 + 입력 시 자동 확장 (회의록과 동일) */}
                <textarea ref={contentRefCb} className="no-print" value={form.교육내용}
                  onChange={e => { upd("교육내용", e.target.value); autoGrow(e.target); }}
                  rows={1}
                  style={{ width: "100%", border: "none", background: "transparent", fontSize: 12.5, lineHeight: 1.7, padding: 0, resize: "none", minHeight: 0, overflow: "hidden", outline: "none", fontFamily: "inherit", whiteSpace: "pre-wrap" }} />
                {/* 인쇄용: textarea는 인쇄 시 줄이 잘려서, 전체 텍스트를 div로 따로 출력 */}
                <div className="print-only" style={{ width: "100%", fontSize: 12.5, lineHeight: 1.7, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{form.교육내용}</div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* 참석자 명단 */}
        <div style={{ marginTop: 18 }}>
          <div style={{ textAlign: "center", fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
            &lt; 참 석 자 명 단 &gt;
          </div>
          <table className="train-attendee-tbl">
            {/* 회의록과 동일 — 직종 컬럼 제거, 연번 8% / 성명 17% / 서명 25% */}
            <colgroup>
              <col style={{ width: "8%" }} />    {/* 연번 */}
              <col style={{ width: "17%" }} />   {/* 성명 */}
              <col style={{ width: "25%" }} />   {/* 서명 (가장 넓음) */}
              <col style={{ width: "8%" }} />
              <col style={{ width: "17%" }} />
              <col style={{ width: "25%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>연번</th>
                <th>성명</th>
                <th>서 명</th>
                <th>연번</th>
                <th>성명</th>
                <th>서 명</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 12 }, (_, i) => {
                const leftIdx = i, rightIdx = i + 12;   // 좌 1~12 / 우 13~24 (24명, 2열 12행)
                return (
                  <tr key={i}>
                    {[leftIdx, rightIdx].map(idx => (
                      <React.Fragment key={idx}>
                        <td style={{ background: "#fafafa", fontWeight: 600, color: "#555" }}>{idx + 1}</td>
                        <td>
                          <input value={attendees[idx]?.성명 || ""} onChange={e => updAtt(idx, "성명", e.target.value)} />
                        </td>
                        <td>
                          <input value={attendees[idx]?.서명 || ""} onChange={e => updAtt(idx, "서명", e.target.value)}
                            placeholder={idx === 0 ? "반드시 서명을 받으세요" : undefined} />
                        </td>
                      </React.Fragment>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 사진대지 — 일지와 한 화면에서 작성, 전체출력 시 일지 다음 장으로 출력 */}
      {evalId && (
        <RiskStepPhotoSheet context="training" evalId={evalId}
          defaultTitle="위험성평가 전파 교육" defaultSite={form.사업장명 || ""} defaultDate={form.교육일자 || ""} />
      )}
      {/* 마지막 단계 완료 후 단계 안내로 복귀 (진입 역순) */}
      <div className="no-print" style={{ marginTop: 18, display: "flex", justifyContent: "flex-end" }}>
        <button className="btn btn-secondary" onClick={() => onNav({ name: "risk-overview" })}>
          단계 안내로
        </button>
      </div>
    </div>
  );
};

// ── 보조: 참석자 명단 ──
// ── 전체 출력 (6단계 모두 PDF로) ──
// 사용자가 RiskOverviewView에서 [전체 출력] 클릭 시 진입
// 각 STEP 컴포넌트를 그대로 import 렌더링 → 인쇄 시 실제 STEP 화면과 100% 동일
const RiskPrintAllView = ({ onNav, currentUser }) => {
  const ctx = getEvalContext();
  const company = ctx?.company || "";
  const evalId  = ctx?.evalId  || "";
  // 위험성평가표: 선택된 관리분야(공정)마다 한 장씩 출력 (예전 puppeteer가 area별로 생성하던 것 복원)
  const _allTypes = company ? (RISK_COMPANIES[company] || []) : [];
  const _siteForm = company ? (riskLoad(evalId ? `wv_risk_site_${evalId}` : `wv_risk_site_${company}`)?.form) : null;
  const _selTypes = Array.isArray(_siteForm?.관리분야선택) ? _siteForm.관리분야선택 : null;
  const tableTypes = (_selTypes && _selTypes.length > 0) ? _allTypes.filter(t => _selTypes.includes(t)) : _allTypes;
  // 각 STEP 컴포넌트가 onNav를 호출할 수 있으니 무시하는 더미 함수
  const dummyNav = () => {};
  // PDF 다운로드 진행률 상태 ({ progress, percent, done, error })
  const [pdfProgress, setPdfProgress] = React.useState(null);

  if (!ctx || !evalId) {
    return (
      <div className="content">
        <div style={{ padding: "60px 24px", textAlign: "center", color: "var(--fg-3)" }}>
          <Icon name="alert" size={40} />
          <div style={{ fontSize: 16, fontWeight: 700, marginTop: 14, color: "var(--fg-1)" }}>
            평가를 먼저 선택해주세요
          </div>
          <button onClick={() => onNav({ name: "risk-assessment", list: true })}
            style={{ marginTop: 20, padding: "10px 24px", background: "var(--primary)", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
            평가 목록으로 →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="content" style={{ maxWidth: 1200 }}>
      <style>{`
        /* ── 전체 출력 페이지 (각 STEP PDF 출력 화면 그대로) ── */
        .print-all-wrap .no-print,
        .print-all-wrap .cover-edit-only,
        .print-all-wrap .edu-no-print,
        .print-all-wrap .attendee-no-print,
        .print-all-wrap .mtgphoto-no-print {
          display: none !important;
        }
        .print-all-wrap .step-page {
          margin-bottom: 40px;
          /* 화면에서도 positioning context 부여 — 각 STEP의 .risk-print-area가
             body가 아니라 step-page를 기준으로 absolute 위치 잡도록 */
          position: relative;
          min-height: 800px;
          background: #fff;
          box-shadow: 0 2px 8px rgba(0,0,0,0.08);
          /* ⭐ 미리보기에서 각 STEP의 .content (maxWidth 다양함)를 가운데 정렬 */
          display: flex;
          justify-content: center;
        }
        .print-all-wrap .step-page > .content {
          margin-left: auto !important;
          margin-right: auto !important;
        }

        @media print {
          @page { size: A4 portrait; margin: 12mm; }
          @page wv-pa { size: A4 portrait !important; margin: 12mm !important; }
          @page wv-pb { size: A4 portrait !important; margin: 12mm !important; }
          html, body {
            width: 100% !important; margin: 0 !important; padding: 0 !important;
            background: #fff !important; color: #000 !important;
            -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
          }
          /* 사이드바 그리드 해제 */
          .app, .layout, .app-main, .layout-main {
            display: block !important;
            grid-template-columns: 1fr !important;
          }
          .sidebar, aside, nav[role="navigation"] { display: none !important; }
          .print-all-no-print { display: none !important; }
          /* 각 서식의 '인쇄영역'만 표시 — 편집 UI·사이드바·탭·로고 잔재 숨김.
             (blanket visible 대신 인쇄영역만 다시 표시해서 각 STEP의 격리를 복원) */
          .print-all-wrap .risk-print-area, .print-all-wrap .risk-print-area *,
          .print-all-wrap .risk-print-area-table, .print-all-wrap .risk-print-area-table *,
          .print-all-wrap .train-print-area, .print-all-wrap .train-print-area *,
          .print-all-wrap .photos-print-area, .print-all-wrap .photos-print-area * {
            visibility: visible !important;
          }
          /* 편집 전용 요소는 공간까지 제거 */
          .print-all-wrap .no-print,
          header, nav[role="navigation"], .topbar, .top-bar { display: none !important; }

          /* step-page는 STEP 1개의 슬롯 — 페이지 분리만 담당 */
          /* 각 서식에 번갈아 다른 named-page 부여 → 이름이 바뀌며 자동 페이지 전환.
             (명시적 page-break를 쓰면 landscape 전환 때 빈페이지가 생겨 제거) */
          .print-all-wrap > div.step-page {
            page-break-inside: auto;
            margin-bottom: 0 !important;
            min-height: 0 !important;
            display: block !important;
            box-shadow: none !important;
            background: transparent !important;
          }
          .print-all-wrap > div.step-page:nth-of-type(odd)  { page: wv-pa !important; }
          .print-all-wrap > div.step-page:nth-of-type(even) { page: wv-pb !important; }

          /* 방향 고정 — 모든 STEP은 세로 명시, 위험성평가표만 가로.
             (가로 named-page가 다음 STEP으로 번져 사진대지가 가로로 나오던 문제 + 빈 페이지 방지) */
          .print-all-wrap > div.step-page { page: wv-portrait !important; }
          .print-all-wrap > div.step-page.table-step { page: wv-rt-landscape !important; }
          /* 두 번째 표부터 명시적 페이지 나눔 (같은 방향이라 빈페이지 없음) */
          .print-all-wrap > div.step-page.tbl-break { break-before: page !important; page-break-before: always !important; }

          /* 일반 STEP의 .risk-print-area는 자연 흐름(static)으로 처리:
             - absolute로 두면 길어진 콘텐츠(회의록 30명 명단 등)가 부모를 못 늘려 잘림
             - static으로 두면 콘텐츠 길이만큼 자연스럽게 페이지가 추가됨 (page-break-inside: auto) */
          .print-all-wrap .risk-print-area,
          .print-all-wrap .train-print-area,
          .print-all-wrap .photos-print-area {
            position: static !important;
            top: auto !important; left: auto !important; right: auto !important; bottom: auto !important;
            width: 100% !important;
            max-width: none !important;
            height: auto !important;
            min-height: 0 !important;
          }

          /* 표가 종이 폭을 꽉 채우면 맨 오른쪽 세로줄이 잘려 안 찍힌다 */
          .print-all-wrap > div.step-page .risk-print-area,
          .print-all-wrap > div.step-page .risk-print-area-table { width: calc(100% - 2px) !important; }

          /* 표지만 예외 — 페이지 전체를 채워야 결재표가 하단에 배치됨.
             ⚠ min-height를 인쇄영역(273mm)과 똑같이 주면 반올림 오차로 맨 아랫줄
                테두리가 2페이지로 넘어감(개별출력은 absolute top/bottom으로 정확히
                맞춰서 문제없음). 전체출력은 고정 height를 한 페이지보다 3mm 작게 주고
                overflow:hidden + break-inside:avoid로 절대 다음 장으로 안 넘어가게 고정. */
          .print-all-wrap .risk-print-area.cover-page {
            height: calc(297mm - 24mm - 8mm) !important;
            min-height: 0 !important;
            max-height: calc(297mm - 24mm - 8mm) !important;
            display: flex !important;
            flex-direction: column !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      <div className="print-all-no-print" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        <button className="risk-back-btn" onClick={() => onNav({ name: "risk-overview" })}>
          <Icon name="arrow-left" size={14} /> 단계 안내로
        </button>
        <span style={{ fontWeight: 700, fontSize: 15 }}>🖨️ 위험성평가 전체 출력 (6단계)</span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button className="btn btn-primary"
            onClick={() => {
              // 방법2: 브라우저 인쇄 → "PDF로 저장" (서버 Puppeteer 불필요, 클라이언트에서 생성)
              const sitename = (ctx.사업장명 || ctx.company || "위험성평가").replace(/[\\/:*?"<>|]/g, "_");
              const typeKo = ({ initial: "최초", regular: "정기", occasional: "수시" })[ctx.type] || "";
              const prevTitle = document.title;
              document.title = ["위험성평가", typeKo, sitename, new Date().toISOString().slice(0, 10)].filter(Boolean).join("_");
              const restore = () => { document.title = prevTitle; window.removeEventListener("afterprint", restore); };
              window.addEventListener("afterprint", restore);
              window.print();
            }}>
            <Icon name="download" size={14} /> 📄 PDF 저장 (인쇄창에서 "PDF로 저장" 선택)
          </button>
        </div>
      </div>

      {/* ── 진행률 표시 (백엔드 콘솔과 동일한 로그 누적) ── */}
      {pdfProgress && (
        <div className="print-all-no-print" style={{
          padding: "14px 18px",
          background: pdfProgress.error ? "#fef2f2" : (pdfProgress.percent === 100 ? "#f0fdf4" : "#0b1220"),
          border: `1.5px solid ${pdfProgress.error ? "#dc2626" : (pdfProgress.percent === 100 ? "#16a34a" : "#1e40af")}`,
          borderRadius: 10,
          marginBottom: 20,
        }}>
          {/* 상단: 현재 진행 + 퍼센트 + 프로그레스 바 */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, fontWeight: 700,
            color: pdfProgress.error ? "#991b1b" : (pdfProgress.percent === 100 ? "#166534" : "#bfdbfe"),
            marginBottom: 8 }}>
            <span>{pdfProgress.progress}</span>
            <span style={{ fontFamily: "monospace", fontSize: 12, opacity: 0.9 }}>{pdfProgress.percent}%</span>
          </div>
          <div style={{ height: 8, background: pdfProgress.percent === 100 ? "#dcfce7" : "#1e293b", borderRadius: 4, overflow: "hidden", marginBottom: 10 }}>
            <div style={{
              width: `${pdfProgress.percent}%`, height: "100%",
              background: pdfProgress.error ? "#dc2626" : "#22c55e",
              borderRadius: 4,
              transition: "width 0.3s ease",
            }} />
          </div>
          {/* 누적 로그 — 백엔드 콘솔 스타일 */}
          {pdfProgress.logs && pdfProgress.logs.length > 0 && (
            <div ref={el => { if (el) el.scrollTop = el.scrollHeight; }}
              style={{
                fontFamily: "Consolas, Menlo, monospace", fontSize: 11.5, lineHeight: 1.6,
                color: pdfProgress.error ? "#991b1b" : (pdfProgress.percent === 100 ? "#166534" : "#86efac"),
                background: pdfProgress.error ? "#fee2e2" : (pdfProgress.percent === 100 ? "#dcfce7" : "#0f172a"),
                border: pdfProgress.percent === 100 || pdfProgress.error ? "none" : "1px solid #1e293b",
                borderRadius: 6, padding: "8px 12px",
                maxHeight: 200, overflowY: "auto", whiteSpace: "pre-wrap", wordBreak: "break-all",
              }}>
              {pdfProgress.logs.map((line, i) => <div key={i}>{line}</div>)}
            </div>
          )}
        </div>
      )}

      <div className="print-all-wrap">
        <div className="step-page"><RiskCoverView onNav={dummyNav} currentUser={currentUser} /></div>
        <div className="step-page"><RiskSiteView onNav={dummyNav} currentUser={currentUser} /></div>
        {/* 회의록 = 일지 + 사진대지(사진 있을 때) 2장 — RiskMeetingView 내부에서 처리 */}
        <div className="step-page"><RiskMeetingView onNav={dummyNav} currentUser={currentUser} /></div>
        {(tableTypes.length ? tableTypes : [undefined]).map((t, i) => (
          <div className={"step-page table-step" + (i > 0 ? " tbl-break" : "")} key={"tbl-" + (t || i)}><RiskTableView onNav={dummyNav} currentUser={currentUser} area={t} inPrintAll /></div>
        ))}
        <div className="step-page photos-step"><RiskPhotosView onNav={dummyNav} currentUser={currentUser} inPrintAll /></div>
        {/* 전파교육 = 일지 + 사진대지(사진 있을 때) 2장 — RiskTrainingView 내부에서 처리 */}
        <div className="step-page"><RiskTrainingView onNav={dummyNav} currentUser={currentUser} /></div>
      </div>
    </div>
  );
};

const RiskAttendeesView = ({ onNav }) => {
  const ctx = getEvalContext();
  // 진입 컨텍스트: "meeting" (회의록에서 진입) | "training" (전파교육에서 진입)
  // 사진대지와 동일한 컨텍스트 키 활용
  const photoContext = typeof window !== "undefined" ? localStorage.getItem("wv_risk_photo_context") : null;
  const isMeetingCtx = photoContext === "meeting";
  // 회의록/전파교육의 일자·사업장명 자동 연동
  const meetingForm  = ctx?.evalId ? riskLoad(`wv_risk_meeting_${ctx.evalId}`)?.form  : null;
  const trainingForm = ctx?.evalId ? riskLoad(`wv_risk_training_${ctx.evalId}`)?.form : null;
  const isTrainingCtx = photoContext === "training";
  const isDirectAccess = !isMeetingCtx && !isTrainingCtx;  // 보조 서류에서 직접 진입
  // 직접 진입 시: 빈 값 / 회의·교육에서 진입 시: 원본 데이터 가져옴
  const sourceDate = isMeetingCtx
    ? (meetingForm?.회의일자 || "")
    : isTrainingCtx
      ? (trainingForm?.교육일자 || "")
      : "";
  const sourceSite = isMeetingCtx
    ? (meetingForm?.회의장소 || "")
    : isTrainingCtx
      ? (trainingForm?.사업장명 || "")
      : "";
  const defaultTitle = isMeetingCtx
    ? "위험성평가 회의"
    : isTrainingCtx
      ? "위험성평가 결과 전파교육"
      : "";  // 직접 진입: 비움

  const [title, setTitle] = React.useState(defaultTitle);
  const [site, setSite] = React.useState(sourceSite);
  const [date, setDate] = React.useState(sourceDate);
  const [rows, setRows] = React.useState(Array.from({ length: 40 }, (_, i) => ({ 연번: i + 1, 직종: "", 성명: "", 서명: "" })));
  const updRow = (i, k, v) => setRows(r => r.map((row, idx) => idx === i ? { ...row, [k]: v } : row));
  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <style>{RISK_STYLE}</style>
      <style>{`
        /* ── 참석자 명단 양식 (PDF 그대로 — 40명 좌우 분할) ── */
        @page { size: A4 portrait; margin: 6mm; }
        @media print {
          html, body { width: 100% !important; margin: 0 !important; padding: 0 !important; background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body * { visibility: hidden; }
          .attendee-print-area, .attendee-print-area * { visibility: visible; }
          .content, .content > *, main, #root, .app, .app-main, .layout, .layout-main {
            max-width: none !important; width: 100% !important; margin: 0 !important; padding: 0 !important;
            background: transparent !important; box-shadow: none !important; border: none !important;
          }
          .attendee-print-area {
            position: absolute !important; top: 0 !important; left: 0 !important; right: 0 !important;
            width: 100% !important; max-width: none !important; margin: 0 !important;
            padding: 8mm 10mm !important;
            background: #fff !important; box-shadow: none !important;
            border: 1.5px solid #000 !important; border-radius: 0 !important; box-sizing: border-box !important;
            min-height: 0 !important; font-size: 10pt !important; color: #000 !important;
          }
          .attendee-no-print { display: none !important; }
          input, select, textarea {
            border: none !important; background: transparent !important; color: #000 !important;
            -webkit-appearance: none !important; appearance: none !important; outline: none !important;
          }
          input[type="date" min="1920-01-01" max="2100-12-31"]::-webkit-calendar-picker-indicator {
            display: none !important; opacity: 0 !important; width: 0 !important; padding: 0 !important;
          }
        }
        /* ── 화면·인쇄 공통: 표 테두리 강제 통일 (1px solid #000) ── */
        .attendee-print-area .att-meta-tbl,
        .attendee-print-area .att-tbl {
          width: 100%; border-collapse: collapse !important; font-size: 13px;
          border: 1px solid #000 !important;
        }
        .attendee-print-area .att-meta-tbl { margin-bottom: 14px; }
        .attendee-print-area .att-meta-tbl td,
        .attendee-print-area .att-tbl td,
        .attendee-print-area .att-tbl th {
          border: 1px solid #000 !important;
          padding: 8px 12px;
          vertical-align: middle;
          box-sizing: border-box !important;
        }
        .attendee-print-area .att-tbl td,
        .attendee-print-area .att-tbl th {
          padding: 6px 8px;
          text-align: center;
          height: 40px;
        }
        .attendee-print-area .att-tbl th {
          background: #f0f0f0;
          font-weight: 700;
          padding: 8px 10px;
        }
        .attendee-print-area .att-meta-tbl .lbl {
          background: #f0f0f0;
          font-weight: 600;
          text-align: center;
          white-space: nowrap;
        }
        /* 셀 안의 input은 셀 테두리 사용 (자체 테두리 없음) */
        .attendee-print-area .att-meta-tbl input,
        .attendee-print-area .att-tbl input {
          width: 100%; border: none !important; background: transparent;
          font-size: 13px; outline: none !important; padding: 2px 0;
          font-family: inherit;
        }
        .attendee-print-area .att-tbl input {
          text-align: center;
        }
        .attendee-print-area .att-num {
          background: #fafafa;
          font-weight: 600;
          color: #555;
        }
        @media print {
          .attendee-print-area .att-meta-tbl,
          .attendee-print-area .att-tbl,
          .attendee-print-area .att-meta-tbl td,
          .attendee-print-area .att-tbl th,
          .attendee-print-area .att-tbl td {
            border: 1px solid #000 !important;
            border-collapse: collapse !important;
          }
          .attendee-print-area .att-tbl td,
          .attendee-print-area .att-tbl th {
            height: 28px !important; padding: 3px 6px !important; font-size: 9.5pt !important;
          }
          .attendee-print-area .att-meta-tbl td { padding: 5px 8px !important; font-size: 9.5pt !important; }
          .attendee-print-area .att-meta-tbl input,
          .attendee-print-area .att-tbl input {
            border: none !important; background: transparent !important; font-size: 9.5pt !important;
          }
          .attendee-print-area .att-meta-tbl .lbl,
          .attendee-print-area .att-tbl th,
          .attendee-print-area .att-num {
            background: #f0f0f0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* 헤더 (인쇄 제외) */}
      <div className="attendee-no-print" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        <button className="risk-back-btn" onClick={() => onNav({ name: "risk-assessment", list: true })}><Icon name="arrow-left" size={14} /> 목록</button>
        <span style={{ fontWeight: 700, fontSize: 15 }}>참석자 명단 (보조 서류)</span>
        <div style={{ marginLeft: "auto" }}>
          <PrintButton />
        </div>
      </div>

      {/* 인쇄 영역 (A4) */}
      <div className="attendee-print-area" style={{ padding: 30, border: "1.5px solid #000", borderRadius: 0, background: "#fff", minHeight: 1100 }}>
        {/* 제목 */}
        <h2 style={{ textAlign: "center", fontSize: 20, fontWeight: 700, margin: "0 0 18px", letterSpacing: 4 }}>
          &lt; 참 석 자 명 단 &gt;
        </h2>

        {/* 메타 정보 (사업장명/교육명/일자) — 라벨 셀 모두 17%로 통일 (좌측 연번+직종 영역) */}
        <table className="att-meta-tbl">
          <colgroup>
            <col style={{ width: "17%" }} />  {/* 라벨1 (교육명/사업장명) — 좌측 연번+직종 폭 */}
            <col style={{ width: "33%" }} />  {/* 입력1 (좌측 성명+서명 영역) */}
            <col style={{ width: "17%" }} />  {/* 라벨2 (일자) — 우측 연번+직종 폭 */}
            <col style={{ width: "33%" }} />  {/* 입력2 (우측 성명+서명) */}
          </colgroup>
          <tbody>
            <tr>
              <td className="lbl">교육명</td>
              <td>
                <input value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 위험성평가 결과 전파교육" />
              </td>
              <td className="lbl">일자</td>
              <td>
                <KDate value={date} onChange={e => setDate(e.target.value)} />
              </td>
            </tr>
            <tr>
              <td className="lbl">사업장명</td>
              <td colSpan={3}>
                <input value={site} onChange={e => setSite(e.target.value)} placeholder="사업장명" />
              </td>
            </tr>
          </tbody>
        </table>

        {/* 40명 참석자 명단 (좌우 분할 1~20 / 21~40) */}
        <table className="att-tbl">
          <colgroup>
            <col style={{ width: "5%" }} />   {/* 연번 */}
            <col style={{ width: "12%" }} />  {/* 직종 */}
            <col style={{ width: "13%" }} />  {/* 성명 */}
            <col style={{ width: "20%" }} />  {/* 서명 */}
            <col style={{ width: "5%" }} />   {/* 연번 */}
            <col style={{ width: "12%" }} />  {/* 직종 */}
            <col style={{ width: "13%" }} />  {/* 성명 */}
            <col style={{ width: "20%" }} />  {/* 서명 */}
          </colgroup>
          <thead>
            <tr>
              <th>연번</th><th>직종</th><th>성명</th><th>서 명</th>
              <th>연번</th><th>직종</th><th>성명</th><th>서 명</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 20 }, (_, i) => {
              const left = i, right = i + 20;
              return (
                <tr key={i}>
                  {[left, right].map(idx => (
                    <React.Fragment key={idx}>
                      <td className="att-num">{idx + 1}</td>
                      <td><input value={rows[idx]?.직종 || ""} onChange={e => updRow(idx, "직종", e.target.value)} /></td>
                      <td><input value={rows[idx]?.성명 || ""} onChange={e => updRow(idx, "성명", e.target.value)} /></td>
                      <td><input value={rows[idx]?.서명 || ""} onChange={e => updRow(idx, "서명", e.target.value)} /></td>
                    </React.Fragment>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ── 보조: 회의·교육 사진대지 ──
// 회의·전파교육 사진을 별도로 첨부·인쇄하는 페이지 (드래그·드롭 + 캡션 + A4 인쇄)
const RiskMeetingPhotosView = ({ onNav, currentUser }) => {
  const ctx = getEvalContext();
  // 진입 컨텍스트: "meeting" (회의록에서 진입) | "training" (전파교육에서 진입) | null
  const photoContext = typeof window !== "undefined" ? localStorage.getItem("wv_risk_photo_context") : null;
  const isMeetingCtx = photoContext === "meeting";
  // 저장 키를 컨텍스트별로 → STEP 화면의 사진대지와 동일 데이터 공유
  const sheetContext = photoContext === "training" ? "training" : "meeting";
  const SAVE_KEY = ctx?.evalId ? `wv_risk_mtgphotos_${sheetContext}_${ctx.evalId}` : `wv_risk_mtgphotos_${sheetContext}_default`;
  const _saved = riskLoad(SAVE_KEY);
  // 컨텍스트별 기본 라벨/값
  const contentLabel = isMeetingCtx ? "회의내용" : "교육내용";
  const defaultTitle = isMeetingCtx ? "위험성평가 회의" : "위험성평가 전파 교육";
  // 회의록/전파교육의 일자·사업장명 자동 연동
  const meetingForm  = ctx?.evalId ? riskLoad(`wv_risk_meeting_${ctx.evalId}`)?.form  : null;
  const trainingForm = ctx?.evalId ? riskLoad(`wv_risk_training_${ctx.evalId}`)?.form : null;
  const sourceForm = isMeetingCtx ? meetingForm : trainingForm;
  // 회의록: form.회의일자(date) | 전파교육: form.교육일자(date)
  const sourceDate = isMeetingCtx
    ? (meetingForm?.회의일자 || "")
    : (trainingForm?.교육일자 || "");
  const sourceSite = (isMeetingCtx ? meetingForm?.회의장소 : trainingForm?.사업장명) || "";

  const [title, setTitle] = React.useState(_saved?.title || defaultTitle);
  const [site,  setSite]  = React.useState(_saved?.site  || sourceSite || ctx?.사업장명 || "");
  const [date,  setDate]  = React.useState(_saved?.date  || sourceDate || new Date().toISOString().slice(0, 10));
  const [photos, setPhotos] = React.useState(_saved?.photos || []);
  const [savedAt, setSavedAt] = React.useState(_saved?._savedAt || "");
  const [draggingOver, setDraggingOver] = React.useState(false);
  const fileInputRef = React.useRef(null);

  const readFiles = (files) => {
    Array.from(files).forEach(file => {
      if (!file.type.startsWith("image/")) return;
      compressImageFile(file)
        .then(src => setPhotos(prev => [...prev, { id: Date.now() + Math.random(), src, name: file.name, caption: "" }]))
        .catch(() => {});
    });
  };
  const onDrop = (e) => { e.preventDefault(); setDraggingOver(false); readFiles(e.dataTransfer.files); };
  const onDragOver = (e) => { e.preventDefault(); setDraggingOver(true); };
  const onDragLeave = () => setDraggingOver(false);
  const removePhoto = (id) => setPhotos(prev => prev.filter(p => p.id !== id));
  const updateCaption = (id, caption) => setPhotos(prev => prev.map(p => p.id === id ? { ...p, caption } : p));
  const movePhoto = (idx, dir) => {
    setPhotos(prev => {
      const arr = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= arr.length) return arr;
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return arr;
    });
  };
  const handleSave = async () => {
    const at = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    const res = await riskSaveChecked(SAVE_KEY, { title, site, date, photos, _savedAt: at });
    if (res.ok || res.local) setSavedAt(at);
    if (res.ok && !res.local) alert("사진은 서버에 저장됐습니다. 이 브라우저의 저장 공간이 가득 차서 화면에는 예전 사진이 보일 수 있습니다.\n이 단계를 더 고치려면 다른 컴퓨터에서 작성해 주세요.");
    if (RISK_OWNER && res && !res.ok && !res.skipped) {
      alert(res.local === false ? "사진을 저장하지 못했습니다. 이 브라우저의 저장 공간이 가득 찼습니다.\n사진 수를 줄이고 다시 저장해 주세요." : "사진이 이 기기에는 저장됐지만 서버 저장에 실패했습니다.\n사진 용량이 크거나 네트워크 문제일 수 있어요. 사진 수를 줄이거나 잠시 후 다시 저장해 주세요.");
    }
  };

  return (
    <div className="content" style={{ maxWidth: 900 }}>
      <style>{RISK_STYLE}</style>
      <style>{`
        @page { size: A4 portrait; margin: 12mm; }
        @media print {
          html, body { width: 100% !important; margin: 0 !important; padding: 0 !important; background: #fff !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body * { visibility: hidden; }
          .mtgphoto-print-area, .mtgphoto-print-area * { visibility: visible; }
          .content, .content > *, main, #root, .app, .app-main, .layout, .layout-main {
            max-width: none !important; width: 100% !important; margin: 0 !important; padding: 0 !important;
            background: transparent !important; box-shadow: none !important; border: none !important;
          }
          .mtgphoto-print-area {
            position: absolute !important; top: 0 !important; left: 0 !important; right: 0 !important;
            width: 100% !important; max-width: none !important; margin: 0 !important;
            padding: 18mm 20mm !important;
            background: #fff !important; box-shadow: none !important;
            border: 1.5px solid #000 !important; border-radius: 0 !important; box-sizing: border-box !important;
            min-height: 267mm !important; font-size: 11pt !important; color: #000 !important;
          }
          .mtgphoto-no-print { display: none !important; }
          .mtgphoto-grid { grid-template-columns: 1fr !important; gap: 12px !important; }
          .mtgphoto-item img { max-height: 380px !important; }
          .mtgphoto-item { break-inside: avoid; page-break-inside: avoid; }
          .mtgphoto-item:nth-child(2n):not(:last-child) { page-break-after: always; }
          .mtgphoto-item .remove-btn { display: none !important; }
          .mtgphoto-item .move-btn { display: none !important; }
        }
        .mtgphoto-drop {
          border: 2px dashed #cbd5e1; border-radius: 12px; padding: 30px;
          text-align: center; color: #94a3b8; cursor: pointer; transition: all 0.15s;
          background: #f8fafc;
        }
        .mtgphoto-drop.drag-over { border-color: #3b82f6; background: #eff6ff; color: #1e40af; }
        /* 사진대지: 한 페이지에 크게 2장 (1열 × 2행) */
        .mtgphoto-grid {
          display: grid; grid-template-columns: 1fr; gap: 16px; margin-top: 16px;
        }
        .mtgphoto-item {
          border: 1px solid #333; border-radius: 6px; overflow: hidden; background: #fff;
          display: flex; flex-direction: column;
        }
        .mtgphoto-item .img-wrap {
          background: #f5f5f5; display: flex; align-items: center; justify-content: center;
          min-height: 340px; position: relative;
        }
        .mtgphoto-item img { max-width: 100%; max-height: 400px; object-fit: contain; display: block; }
        .mtgphoto-item .caption-area {
          border-top: 1px solid #333; padding: 6px 10px; background: #fafafa;
          display: flex; align-items: center; gap: 6px;
        }
        .mtgphoto-item .caption-area input {
          flex: 1; border: none; background: transparent; outline: none; font-size: 12px; padding: 2px 0;
        }
      `}</style>

      {/* 헤더 */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <button className="risk-back-btn mtgphoto-no-print" onClick={() => onNav({ name: "risk-assessment", list: true })}>
          <Icon name="arrow-left" size={14} /> 목록으로
        </button>
        <span style={{ fontWeight: 700, fontSize: 15 }}>회의·교육 사진대지 (보조 서류)</span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button className="btn btn-primary btn-sm mtgphoto-no-print" onClick={handleSave}>
            <Icon name="check" size={13} /> 저장{savedAt && ` · ${savedAt}`}
          </button>
          <PrintButton className="mtgphoto-no-print" />
        </div>
      </div>

      {/* 인쇄 영역 */}
      <div className="risk-form-card mtgphoto-print-area" style={{ padding: 30, border: "1.5px solid #000", borderRadius: 0, background: "#fff", minHeight: 1100 }}>
        {/* 제목 */}
        <h2 style={{ textAlign: "center", fontSize: 20, fontWeight: 700, marginBottom: 14, letterSpacing: 7, background: "#efefef", border: "1px solid #333", padding: "10px 0" }}>사 진 대 지</h2>

        {/* 메타 정보 (교육내용/사업장명/일자) */}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginBottom: 14 }}>
          <tbody>
            <tr>
              <td style={{ border: "1px solid #333", background: "#f0f0f0", fontWeight: 600, textAlign: "center", padding: "8px 12px", width: 100 }}>{contentLabel}</td>
              <td style={{ border: "1px solid #333", padding: "6px 10px" }}>
                <input value={title} onChange={e => setTitle(e.target.value)} placeholder={`예: ${defaultTitle}`}
                  style={{ width: "100%", border: "none", background: "transparent", fontSize: 13, outline: "none", fontFamily: "inherit" }} />
              </td>
              <td style={{ border: "1px solid #333", background: "#f0f0f0", fontWeight: 600, textAlign: "center", padding: "8px 12px", width: 90 }}>일자</td>
              <td style={{ border: "1px solid #333", padding: "6px 10px", width: 160 }}>
                <KDate block value={date} onChange={e => setDate(e.target.value)}
                  style={{ width: "100%", border: "none", background: "transparent", fontSize: 13, outline: "none", fontFamily: "inherit" }} />
              </td>
            </tr>
            <tr>
              <td style={{ border: "1px solid #333", background: "#f0f0f0", fontWeight: 600, textAlign: "center", padding: "8px 12px" }}>사업장명</td>
              <td colSpan={3} style={{ border: "1px solid #333", padding: "6px 10px" }}>
                <input value={site} onChange={e => setSite(e.target.value)} placeholder="사업장명"
                  style={{ width: "100%", border: "none", background: "transparent", fontSize: 13, outline: "none", fontFamily: "inherit" }} />
              </td>
            </tr>
          </tbody>
        </table>

        {/* 사진 업로드 영역 (편집 화면만) */}
        <div
          className={"mtgphoto-no-print mtgphoto-drop" + (draggingOver ? " drag-over" : "")}
          onClick={() => fileInputRef.current?.click()}
          onDrop={onDrop} onDragOver={onDragOver} onDragLeave={onDragLeave}>
          <Icon name="image" size={36} />
          <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600 }}>사진 첨부</div>
          <div style={{ marginTop: 4, fontSize: 11 }}>클릭하여 선택하거나 드래그·드롭으로 추가</div>
          <input type="file" accept="image/*" multiple ref={fileInputRef}
            onChange={e => { readFiles(e.target.files); e.target.value = ""; }}
            style={{ display: "none" }} />
        </div>

        {/* 사진 grid */}
        {photos.length === 0 ? (
          <div className="mtgphoto-no-print" style={{ textAlign: "center", padding: "40px 20px", color: "#999", fontSize: 13, border: "1px dashed #ddd", borderRadius: 8, marginTop: 16 }}>
            아직 첨부된 사진이 없습니다. 위 영역에 사진을 추가해주세요.
          </div>
        ) : (
          <div className="mtgphoto-grid">
            {photos.map((p, i) => (
              <div key={p.id} className="mtgphoto-item">
                <div className="img-wrap">
                  <img src={p.src} alt={p.name} />
                  <button className="remove-btn mtgphoto-no-print" type="button" onClick={() => removePhoto(p.id)}
                    title="삭제"
                    style={{ position: "absolute", top: 6, right: 6, background: "rgba(0,0,0,0.6)", color: "#fff", border: "none", borderRadius: 99, width: 24, height: 24, cursor: "pointer", fontSize: 12 }}>✕</button>
                </div>
                <div className="caption-area mtgphoto-no-print">
                    <span className="move-btn mtgphoto-no-print" style={{ display: "flex", gap: 2, marginLeft: "auto" }}>
                    {i > 0 && <button type="button" onClick={() => movePhoto(i, -1)} title="앞으로"
                      style={{ background: "none", border: "1px solid #ddd", borderRadius: 4, padding: "2px 6px", cursor: "pointer", fontSize: 10 }}>↑</button>}
                    {i < photos.length - 1 && <button type="button" onClick={() => movePhoto(i, 1)} title="뒤로"
                      style={{ background: "none", border: "1px solid #ddd", borderRadius: 4, padding: "2px 6px", cursor: "pointer", fontSize: 10 }}>↓</button>}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ── 보조: 추정기준 뷰어 ──
const RiskCriteriaView = ({ onNav }) => {
  const matrixColors = { 9: "#fef2f2", 6: "#fef2f2", 4: "#fffbeb", 3: "#fffbeb", 2: "#f0fdf4", 1: "#f0fdf4" };
  return (
    <div className="content" style={{ maxWidth: 780 }}>
      <style>{RISK_STYLE}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <button className="risk-back-btn" onClick={() => onNav({ name: "risk-assessment", list: true })}><Icon name="arrow-left" size={14} /> 목록</button>
        <span style={{ fontWeight: 700, fontSize: 15 }}>추정기준 (보조 서류)</span>
        <div style={{ marginLeft: "auto" }}><PrintButton /></div>
      </div>
      <div className="risk-form-card risk-print-area">
        <h2 style={{ textAlign: "center", fontSize: 18, fontWeight: 700, marginBottom: 8 }}>추정기준</h2>
        <p style={{ textAlign: "center", fontSize: 12, color: "var(--fg-3)", marginBottom: 24 }}>위험성 = 가능성(빈도) × 중대성(강도)</p>
        <div style={{ overflowX: "auto", marginBottom: 28 }}>
          <table style={{ margin: "0 auto", borderCollapse: "collapse", fontSize: 14 }}>
            <thead>
              <tr>
                <th style={{ padding: "12px 18px", border: "1px solid var(--line)", background: "var(--bg-sunk)", fontSize: 12 }}>가능성↓ \ 중대성→</th>
                {RISK_SEVERITY.map(s => <th key={s} style={{ padding: "12px 28px", border: "1px solid var(--line)", background: "var(--bg-sunk)", fontWeight: 700 }}>{s}</th>)}
              </tr>
            </thead>
            <tbody>
              {RISK_POSSIBLE.map(p => (
                <tr key={p}>
                  <td style={{ padding: "12px 18px", border: "1px solid var(--line)", background: "var(--bg-sunk)", fontWeight: 700, textAlign: "center" }}>{p}</td>
                  {RISK_SEVERITY.map(s => {
                    const { score, label, color } = getRiskLevel(p, s);
                    return <td key={s} style={{ padding: "14px 20px", border: "2px solid " + color, background: matrixColors[score], textAlign: "center" }}>
                      <div style={{ fontWeight: 800, fontSize: 22, color }}>{score}</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color, marginTop: 2 }}>{label}</div>
                    </td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="risk-sec" style={{ marginTop: 0 }}>관리기준</div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ background: "var(--bg-sunk)" }}>
            {["점수 범위", "수준", "관리기준"].map(h => <th key={h} style={{ padding: "9px 14px", border: "1px solid var(--line)", fontWeight: 600, textAlign: "center" }}>{h}</th>)}
          </tr></thead>
          <tbody>
            {[["6 ~ 9", "높음", "#dc2626", "#fef2f2", "즉시 개선 필요"],
              ["3 ~ 4", "보통", "#d97706", "#fffbeb", "단기 계획 수립 및 이행"],
              ["1 ~ 2", "낮음", "#059669", "#f0fdf4", "현재 상태 유지, 지속 모니터링"]].map(([r, l, c, bg, m]) => (
              <tr key={r} style={{ background: bg }}>
                <td style={{ padding: "10px 14px", border: "1px solid var(--line)", textAlign: "center", fontWeight: 700 }}>{r}</td>
                <td style={{ padding: "10px 14px", border: "1px solid var(--line)", textAlign: "center", fontWeight: 700, color: c }}>{l}</td>
                <td style={{ padding: "10px 14px", border: "1px solid var(--line)" }}>{m}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ── 보조: 유해위험요인·재해유형 분류표 ──
const RiskHazardTypesView = ({ onNav }) => (
  <div className="content" style={{ maxWidth: 1000 }}>
    <style>{RISK_STYLE}</style>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
      <button className="risk-back-btn" onClick={() => onNav({ name: "risk-assessment", list: true })}><Icon name="arrow-left" size={14} /> 목록</button>
      <span style={{ fontWeight: 700, fontSize: 15 }}>유해위험요인 및 재해유형 분류표 (보조 서류)</span>
      <div style={{ marginLeft: "auto" }}><PrintButton /></div>
    </div>
    <div style={{ background: "var(--card-bg)", border: "1px solid var(--line)", borderRadius: 12, padding: "20px 24px" }} className="risk-print-area">
      <h2 style={{ textAlign: "center", fontSize: 18, fontWeight: 700, marginBottom: 20 }}>유해위험요인 및 재해유형 분류표</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>유해위험요인 분류표</div>
          {Object.entries(HAZARD_DROPDOWN).map(([cat, items], gi) => (
            <div key={gi} style={{ marginBottom: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 12, color: "var(--primary)", padding: "4px 8px", background: "var(--primary-soft)", borderRadius: 6, marginBottom: 4 }}>
                {gi + 1}. {cat}
              </div>
              {items.map((item, ii) => (
                <div key={ii} style={{ fontSize: 12, padding: "3px 12px", color: "var(--fg-2)", borderLeft: "2px solid var(--line)", marginLeft: 4, marginBottom: 2 }}>{item}</div>
              ))}
            </div>
          ))}
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>재해유형 분류표</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
            {ACCIDENT_TYPES.map((t, i) => (
              <div key={i} style={{ fontSize: 12, padding: "5px 10px", background: "var(--bg-sunk)", borderRadius: 6, display: "flex", gap: 8 }}>
                <span style={{ color: "var(--fg-3)", fontWeight: 600, minWidth: 20 }}>{i + 1}</span>{t}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  </div>
);

// ── 저장 실패 안내 띠 ──
//   화면마다 따로 만들지 않고, 저장 실패 신호(wv-risk-save-failed)를 받아 화면 아래에 한 줄 띄운다.
//   "저장이 안 됐다"는 사실을 숨기지 않기 위한 것(예전에는 전부 조용히 무시했다).
(function () {
  if (window.__riskSaveWarnReady) return;
  window.__riskSaveWarnReady = true;
  // 인쇄(PDF 저장)에는 이 띠가 찍히면 안 된다
  try {
    const st = document.createElement("style");
    st.textContent = "@media print { #wv-risk-save-warn { display: none !important; } }";
    document.head.appendChild(st);
  } catch (e) {}
  const TEXT = {
    network: "지금 인터넷이 끊겨 저장이 서버에 올라가지 않았습니다. 내용은 이 기기에 남아 있습니다. 잠시 뒤 다시 저장해 주세요.",
    server: "서버에 저장하지 못했습니다. 잠시 뒤 다시 저장해 주세요. 내용은 이 기기에 남아 있습니다. 계속 안 되면 알려 주세요.",
    login: "로그인이 풀려 저장되지 않았습니다. 새 창에서 다시 로그인한 뒤 저장해 주세요.",
    full: "이 브라우저의 저장 공간이 가득 차 저장하지 못했습니다. 사진 수를 줄이거나 알려 주세요.",
    readonly: "이 계정은 열람 전용이라 위험성평가를 저장할 수 없습니다. 작성 권한이 있는 계정으로 로그인해 주세요.",
    load: "서버의 위험성평가를 불러오지 못했습니다. 예전 내용이 보일 수 있으니 작성하기 전에 화면을 새로 고쳐 주세요.",
    nofit: "이 브라우저의 저장 공간이 가득 차서 일부 위험성평가를 불러오지 못했습니다. 서버에 있는 내용은 그대로입니다. 비어 보이는 단계는 다른 컴퓨터에서 작성해 주세요.",
    scope: "담당 사업장의 위험성평가가 아니라서 서버에 저장되지 않았습니다. 이 기기에서만 보이고 다른 사람은 볼 수 없습니다. 담당 사업장 지정이 맞는지 본사 관리자에게 문의해 주세요.",
  };
  window.addEventListener("wv-risk-save-failed", (e) => {
    const why = (e && e.detail) || "server";
    let box = document.getElementById("wv-risk-save-warn");
    if (!box) {
      box = document.createElement("div");
      box.id = "wv-risk-save-warn";
      box.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9999;width:max-content;max-width:min(560px,calc(100vw - 32px));background:var(--danger);color:#fff;padding:12px 14px;border-radius:10px;box-shadow:var(--shadow-lg, 0 6px 24px rgba(0,0,0,.25));font-size:13px;line-height:1.5;display:flex;gap:10px;align-items:flex-start";
      const msg = document.createElement("span"); msg.id = "wv-risk-save-warn-msg";
      const btn = document.createElement("button");
      btn.textContent = "닫기";
      btn.style.cssText = "background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:6px;padding:4px 10px;cursor:pointer;font-size:12px;flex:0 0 auto";
      btn.onclick = () => box.remove();
      box.appendChild(msg); box.appendChild(btn);
      document.body.appendChild(box);
    }
    const m = document.getElementById("wv-risk-save-warn-msg");
    if (m) m.textContent = TEXT[why] || TEXT.server;
  });
})();

Object.assign(window, {
  RiskAssessmentView, RiskOverviewView, RiskCoverView, RiskSiteView, RiskMeetingView,
  RiskTrainingView, RiskAttendeesView, RiskTableView, RiskPhotosView,
  RiskCriteriaView, RiskHazardTypesView, RiskMeetingPhotosView, RiskPrintAllView,
});
