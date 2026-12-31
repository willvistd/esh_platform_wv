// 윌앤비전 안전보건관리 - 메인 앱

// ── 세션 만료 자동 처리 ──
// 모든 /api 응답에서 401(세션 쿠키 만료/없음)이 오면 로그인 화면으로.
// fetch를 한 곳에서 감싸므로 개별 호출부는 수정 불필요.
(() => {
  const origFetch = window.fetch.bind(window);
  // ── 조회(GET) 자동 재시도 ──
  //   서버가 막 깨어나는 중이거나 DB가 잠깐 바쁘면 500/네트워크 오류가 나서 목록이 '빈 화면'처럼 보였음.
  //   → 같은 요청을 잠시 간격을 두고 최대 3번 다시 보냄. 끝내 실패하면 'wv-net-error' 알림(화면 아래 안내 표시).
  const RETRY_WAIT = [700, 1600, 3200];
  let netBad = false;
  const isApiGet = (input, init) => {
    try {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      const method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
      return method === "GET" && url.startsWith("/api") && !url.startsWith("/api/login") && !url.startsWith("/api/logout");
    } catch (e) { return false; }
  };
  const fetchWithRetry = async (input, init) => {
    if (!isApiGet(input, init)) return origFetch(input, init);
    let last = null, lastErr = null;
    for (let i = 0; i <= RETRY_WAIT.length; i++) {
      try {
        const r = await origFetch(input, init);
        if (r.status < 500) {
          if (netBad) { netBad = false; try { window.dispatchEvent(new Event("wv-net-ok")); } catch (e) {} }
          return r;
        }
        last = r; lastErr = null;
      } catch (e) { lastErr = e; last = null; }
      if (i < RETRY_WAIT.length) await new Promise((ok) => setTimeout(ok, RETRY_WAIT[i]));
    }
    if (!netBad) { netBad = true; try { window.dispatchEvent(new Event("wv-net-error")); } catch (e) {} }
    if (last) return last;
    throw lastErr;
  };
  window.fetch = async (input, init) => {
    const res = await fetchWithRetry(input, init);
    try {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      // 로그인돼 있다고 여기는 상태(wv_user 존재)에서만 세션만료 처리 → 리로드.
      // 로그인 화면(wv_user 없음)에선 401 나도 아무것도 안 함(무한 새로고침 방지).
      if (res.status === 401 && url.startsWith("/api") && !url.startsWith("/api/login") && !url.startsWith("/api/logout") && localStorage.getItem("wv_user")) {
        // 동시접속 차단으로 밀려난 경우: 로그인 화면에 안내 메시지 표시
        try { if (res.headers.get("X-Session-Superseded") === "1") localStorage.setItem("wv_kick_msg", "다른 기기 또는 브라우저에서 로그인되어 로그아웃되었습니다."); } catch (e) {}
        localStorage.removeItem("wv_auth_v1");
        localStorage.removeItem("wv_user");
        if (!window.__wvReloading) { window.__wvReloading = true; window.location.reload(); }
      }
      // 관리자가 비밀번호를 새로 정해 준 계정: 비밀번호를 바꾸는 화면으로 보낸다(이미 그 화면이면 그대로)
      if (res.status === 428 && res.headers.get("X-Must-Change-Pw") === "1") {
        const u = JSON.parse(localStorage.getItem("wv_user") || "null");
        if (u && !u.mustChangePw && !window.__wvReloading) {
          localStorage.setItem("wv_user", JSON.stringify({ ...u, mustChangePw: true }));
          window.__wvReloading = true; window.location.reload();
        }
      }
    } catch (e) {}
    return res;
  };
})();

// ── 백엔드 API 엔드포인트 (자체 서버 /api 프록시) ──
const API_BASE = "/api";
const ENDPOINTS = {
  users:       API_BASE + "/users",
  posts:       API_BASE + "/posts",
  sessions:    API_BASE + "/sessions",
  eduLogs:     API_BASE + "/edu-logs",
  eduAttendees:API_BASE + "/edu-attendees",
  eduTypes:    API_BASE + "/edu-types",
  sites:       API_BASE + "/sites",
  hq:          API_BASE + "/hq",
  categories:  API_BASE + "/categories",
  workerFeedback: API_BASE + "/worker-feedback",
  compliance: API_BASE + "/compliance-submissions",
  orgCharts:  API_BASE + "/org-charts",
  msdsLedger: API_BASE + "/msds-ledger",
  accidents:  API_BASE + "/accidents",
};

const api = {
  async getUsers() {
    // ⚡ 콜드스타트(서버 재초기화) 중엔 일시적으로 실패하거나 빈 목록이 올 수 있음.
    //   관리자 계정은 항상 1개 이상 존재하므로, 빈/실패면 잠깐 기다렸다 재시도(최대 ~5초)해서
    //   계정 목록이 '0명'으로 잘못 보이는 것을 막는다.
    //   서버가 깨어나는 데 20초 넘게 걸릴 수 있어 넉넉히 기다린다(총 약 30초).
    const waits = [500, 1000, 1500, 2000, 3000, 4000, 5000, 6000, 7000];
    for (let i = 0; i < waits.length; i++) {
      try {
        const res = await fetch(ENDPOINTS.users);
        if (res.ok) {
          const data = await res.json();
          const list = (data && data.users) || [];
          if (list.length > 0) return list;
        }
      } catch (e) { /* 재시도 */ }
      await new Promise(r => setTimeout(r, waits[i]));
    }
    // 끝내 못 받으면 '0명'으로 보여주지 않고 오류로 알린다(화면이 안내문을 띄움)
    const res = await fetch(ENDPOINTS.users);
    if (!res.ok) throw new Error("계정 목록을 불러오지 못했습니다 (서버 " + res.status + ")");
    const data = await res.json();
    const list = (data && data.users) || [];
    if (!list.length) throw new Error("계정 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    return list;
  },
  async getLoginLog({ userId, anomaly, limit } = {}) {
    const p = new URLSearchParams();
    if (userId) p.set("userId", userId);
    if (anomaly) p.set("anomaly", "1");
    if (limit) p.set("limit", limit);
    const res = await fetch(API_BASE + "/login-log" + (p.toString() ? "?" + p.toString() : ""));
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `접속 이력 조회 실패 (${res.status})`);
    return data.items || [];
  },
  async getPosts(categoryId) {
    // categoryId 지정 시 해당 카테고리만(썸네일 포함) — 전체 로드 시 base64 썸네일 제외되어 가벼움
    const url = categoryId ? `${ENDPOINTS.posts}?categoryId=${encodeURIComponent(categoryId)}` : ENDPOINTS.posts;
    const res = await fetch(url);
    const data = await res.json();
    return data.posts || [];
  },
  async login(email, password) {
    // 비밀번호 검증은 서버에서 (비번이 프론트로 내려오지 않음)
    let result;
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase().trim(), password: password.trim() }),
      });
      result = await res.json();
    } catch (e) {
      return { success: false, message: "서버 연결 오류가 발생했습니다." };
    }
    // 새 기기 이메일 OTP 필요 — 코드 입력 화면으로 넘김
    if (result && result.otpRequired) {
      return { success: false, otpRequired: true, pendingId: result.pendingId, emailMasked: result.emailMasked };
    }
    if (!result || !result.success || !result.user) {
      return { success: false, blocked: !!(result && result.blocked), left: result && result.left, message: (result && result.message) || "아이디 또는 비밀번호가 올바르지 않습니다." };
    }
    return { success: true, user: this._normalizeUser(result.user) };
  },
  _normalizeUser(u) {
    return { ...u, id: String(u.id), phone: u.phone || "", position: u.position || "", hqId: u.hqId || null, siteIds: u.siteIds || "" };
  },
  async verifyOtp(pendingId, code) {
    let result;
    try {
      const res = await fetch("/api/login/verify-otp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingId, code: String(code).trim() }),
      });
      result = await res.json();
    } catch (e) { return { success: false, message: "서버 연결 오류가 발생했습니다." }; }
    if (!result || !result.success || !result.user) {
      return { success: false, message: (result && result.message) || "인증코드가 올바르지 않습니다." };
    }
    return { success: true, user: this._normalizeUser(result.user) };
  },
  async resendOtp(pendingId) {
    try {
      const res = await fetch("/api/login/resend-otp", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingId }),
      });
      return await res.json();
    } catch (e) { return { success: false, message: "재발송 실패" }; }
  },
  async incrementView(postId) {
    try {
      const res = await fetch(`${ENDPOINTS.posts}/${postId}/view`, { method: "POST" });
      const d = await res.json();
      return d.views;
    } catch (e) { return null; }
  },
  async addPost(post) {
    const res = await fetch(ENDPOINTS.posts, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: post.title, content: post.content,
        categoryId: post.categoryId, authorId: post.authorId,
        authorName: post.authorName,
        priority: post.priority || "normal",
        dueAt: post.dueAt || "",
        pinned: post.pinned || "",
        mustRead: post.mustRead || "",
        hasSubmission: post.hasSubmission || "",
        submissionTarget: post.submissionTarget || "",
        attachments: post.attachments || "",
        thumbUrl: post.thumbUrl || "",
        subCategory: post.subCategory || "",
        departments: post.departments || "",
        videoUrl: post.videoUrl || "",
      })
    });
    return await res.json();
  },
  async getEduLogs(countOnly) {
    const res = await fetch(ENDPOINTS.eduLogs + (countOnly ? "?count=1" : ""));   // 못 불러온 것을 '없음'으로 보이지 않게 오류를 던진다
    if (!res.ok) throw new Error(`불러오기 실패 (${res.status})`);
    return (await res.json()).logs || [];
  },
  async addEduLog(log) {
    const res = await fetch(ENDPOINTS.eduLogs, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(log),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `교육일지 저장 실패 (${res.status})`);
    return await res.json();
  },
  async updateEduLog(id, log) {
    const res = await fetch(`${ENDPOINTS.eduLogs}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(log),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `교육일지 수정 실패 (${res.status})`);
    return data;
  },
  async deleteEduLog(id) {
    const res = await fetch(`${ENDPOINTS.eduLogs}/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `교육일지 삭제 실패 (${res.status})`);
    return data;
  },
  async getMsdsLedger() {
    const res = await fetch(ENDPOINTS.msdsLedger);   // 못 불러온 것을 '없음'으로 보이지 않게 오류를 던진다
    if (!res.ok) throw new Error(`불러오기 실패 (${res.status})`);
    return (await res.json()).items || [];
  },
  async addMsdsLedger(item) {
    const res = await fetch(ENDPOINTS.msdsLedger, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `MSDS 관리대장 저장 실패 (${res.status})`);
    return data;
  },
  async updateMsdsLedger(id, patch) {
    const res = await fetch(`${ENDPOINTS.msdsLedger}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `MSDS 관리대장 수정 실패 (${res.status})`);
    return data;
  },
  async deleteMsdsLedger(id) {
    const res = await fetch(`${ENDPOINTS.msdsLedger}/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `MSDS 관리대장 삭제 실패 (${res.status})`);
    return data;
  },
  async deleteEduAttendeesByEdu(educationId) {
    const res = await fetch(`${ENDPOINTS.eduAttendees}?educationId=${educationId}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `참석자 삭제 실패 (${res.status})`);
    return data;
  },
  async getEduAttendees(eduId) {
    // 못 읽은 것을 빈 명단으로 돌려주지 않는다(그대로 저장하면 참석자가 모두 지워진다)
    const url = eduId ? `${ENDPOINTS.eduAttendees}?educationId=${eduId}` : ENDPOINTS.eduAttendees;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`참석자 불러오기 실패 (${res.status})`);
    return (await res.json()).attendees || [];
  },
  async addEduAttendee(attendee) {
    const res = await fetch(ENDPOINTS.eduAttendees, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(attendee),
    });
    if (!res.ok) throw new Error(`참석자 저장 실패 (${res.status})`);
    return await res.json();
  },
  async getEduTypes({ includeHidden = false } = {}) {
    try {
      const url = includeHidden ? `${ENDPOINTS.eduTypes}?includeHidden=true` : ENDPOINTS.eduTypes;
      const res = await fetch(url);
      const data = await res.json();
      return data.types || [];
    } catch (e) {
      console.error('getEduTypes 실패:', e);
      return [];
    }
  },
  async addEduType(type) {
    const res = await fetch(ENDPOINTS.eduTypes, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(type),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `교육종류 추가 실패 (${res.status})`);
    return data;
  },
  async updateEduType(id, patch) {
    const res = await fetch(`${ENDPOINTS.eduTypes}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `교육종류 수정 실패 (${res.status})`);
    return data;
  },
  async deleteEduType(id) {
    const res = await fetch(`${ENDPOINTS.eduTypes}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `교육종류 삭제 실패 (${res.status})`);
    return data;
  },
  // ⚡ 사업장 목록은 여러 화면이 동시에 부르므로 20초 동안 재사용(같은 시점 요청은 하나로 합침). 사업장 저장·삭제 시 즉시 비움.
  _sitesCache: null,
  _sitesAt: 0,
  async getSites() {
    const now = Date.now();
    if (!this._sitesCache || now - this._sitesAt > 20000) {
      this._sitesAt = now;
      // ⚡ 콜드스타트(서버 재초기화) 중 실패(500 등)면 잠깐 기다렸다 재시도(최대 3회).
      //   단, 빈 목록은 현장 계정엔 정상이므로 재시도 안 함(정상 응답이면 그대로 사용).
      this._sitesCache = (async () => {
        let lastErr;
        const waits = [500, 1000, 1500, 2000, 3000, 4000, 5000];
        for (let i = 0; i < waits.length; i++) {
          try { const r = await fetch(ENDPOINTS.sites); if (r.ok) return await r.json(); lastErr = new Error("HTTP " + r.status); }
          catch (e) { lastErr = e; }
          await new Promise(res => setTimeout(res, waits[i]));
        }
        throw lastErr;
      })().catch(e => { this._sitesCache = null; throw e; });
    }
    let data;
    try { data = await this._sitesCache; } catch (e) { this._sitesCache = null; throw e; }
    const items = data.sites || [];
    try { window.WV_recentImport = data.recentImport || null; } catch (_) {}
    // 팀장 홈의 본부 박스용 — 본부 전체 사업장 id 목록(다른 팀 사업장의 다른 정보는 받지 않음)
    try { window.WV_hqSiteIds = data.hqSiteIds || null; } catch (_) {}
    return items.map(s => ({
      ...s,
      id: s.id,
      hqId: s.hqId || s["hqId"] || null,
      사업장명: s["사업장명"] || s.name || "",
      지역: s["지역"] || s.region || "",
      고객사: s["고객사"] || s.client || "",
      담당자: s["담당자"] || s.manager || "",
      주소: s["주소"] || s.address || "",
      전화번호: s["전화번호"] || s.phone || "",
      상태: s["상태"] || s.status || "active",
      expiresAt: s.expiresAt || s["expiresAt"] || "",
      // 사업장 등록 개편 신규 필드
      구분: s.orgType || "본사",
      계열사명: s.affiliateName || "",
      사업장관리번호: s.mgmtNo || "",
      사업개시번호: s.openNo || "",
      사업개시일자: s.openDate || "",
      업무내용: s.workType || "",
      계약형태: s.contractType || "",
      startAt: s.startAt || "",
    }));
  },
  async addSite(site) {
    this._sitesCache = null;
    const res = await fetch(ENDPOINTS.sites, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: site.사업장명 || site.name || "",
        region: site.지역 || site.region || "",
        client: site.고객사 || site.client || "",
        manager: site.담당자 || site.manager || "",
        phone: site.전화번호 || site.phone || "",
        status: site.상태 || site.status || "active",
        hqId: site.hqId || site["hqId"] || null,
        address: site.주소 || site.address || "",
        expiresAt: site.expiresAt || "",
        assigneeIds: site.assigneeIds,
        orgType: site.구분 || "본사",
        affiliateName: site.계열사명 || "",
        mgmtNo: site.사업장관리번호 || "",
        openNo: site.사업개시번호 || "",
        openDate: site.사업개시일자 || "",
        workType: site.업무내용 || "",
        contractType: site.계약형태 || "",
        startAt: site.startAt || "",
        staffCount: site.staffCount,
      })
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { const er = new Error(d.error || ""); er.userMsg = [400, 403, 409].includes(res.status) ? d.error : ""; throw er; }   // 거절되면 저장된 것처럼 닫히지 않게
    if (d.staffFailed) alert("사업장은 등록됐지만 근무 인원은 저장하지 못했습니다. 그 사업장을 수정해서 다시 적어 주세요.");
    return d;
  },
  async deleteSite(rowId) {
    this._sitesCache = null;
    const res = await fetch(`${ENDPOINTS.sites}/${rowId}`, { method: "DELETE" });
    return await res.json();
  },
  // 사업장 일괄 등록 (엑셀/CSV 가져오기) — rows: 이미 API 필드(name, manager, hqId, orgType…)로 정규화된 배열
  async bulkImportSites(rows, skipDuplicates = true, updateExisting = false) {
    this._sitesCache = null;
    const res = await fetch(`${ENDPOINTS.sites}/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows, skipDuplicates, updateExisting }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `일괄 등록 실패 (${res.status})`);
    return data;
  },
  // 사업장명 일괄 변경 (접미사 정리 등) — renames: [{id, name}]
  async renameSitesBulk(renames) {
    this._sitesCache = null;
    const res = await fetch(`${ENDPOINTS.sites}/rename-bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ renames }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `이름 정리 실패 (${res.status})`);
    return data;
  },
  // ── HQ (본부) ──
  _hqCache: null,
  _hqAt: 0,
  async getHQs() {
    const now = Date.now();
    if (!this._hqCache || now - this._hqAt > 20000) {
      this._hqAt = now;
      this._hqCache = fetch(ENDPOINTS.hq).then(r => {
        if (!r.ok) throw new Error('HQ 로드 실패 (' + r.status + ')');
        return r.json();
      }).catch(e => { this._hqCache = null; throw e; });
    }
    let data;
    try { data = await this._hqCache; } catch (e) { this._hqCache = null; throw e; }
    return data.hq || [];
  },
  async addHQ(hq) {
    this._hqCache = null;
    const res = await fetch(ENDPOINTS.hq, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(hq),
    });
    return await res.json();
  },
  async updateHQ(id, hq) {
    this._hqCache = null;
    const res = await fetch(`${ENDPOINTS.hq}/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(hq),
    });
    return await res.json();
  },
  async deleteHQ(id) {
    this._hqCache = null;
    const res = await fetch(`${ENDPOINTS.hq}/${id}`, { method: "DELETE" });
    return await res.json();
  },
  // ── Worker Feedback (종사자 의견 청취) ──
  async getWorkerFeedback() {
    const res = await fetch(ENDPOINTS.workerFeedback);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "의견을 불러오지 못했습니다.");
    return data.feedback || [];
  },
  async submitWorkerFeedback(data) {
    const res = await fetch(ENDPOINTS.workerFeedback, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return await res.json();
  },
  async updateWorkerFeedback(id, data) {
    const res = await fetch(`${ENDPOINTS.workerFeedback}/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return await res.json();
  },
  async deleteWorkerFeedback(id) {
    const res = await fetch(`${ENDPOINTS.workerFeedback}/${id}`, { method: "DELETE" });
    return await res.json();
  },
  // ── 파일 업로드 ──
  //   작은 파일은 서버(/upload) 경유, 큰 파일(>4MB)은 Vercel 4.5MB 제한을 피해
  //   Supabase로 브라우저가 직접 PUT 업로드(서명 URL).
  async uploadFile(fileObj) {
    const LARGE = 4 * 1024 * 1024; // 4MB
    if (fileObj && fileObj.size > LARGE) {
      try {
        const nm = fileObj.name || "";
        const ext = nm.includes(".") ? nm.slice(nm.lastIndexOf(".")) : "";
        const sres = await fetch(API_BASE + "/upload-url", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ext }),
        });
        const sdata = await sres.json();
        if (sres.ok && sdata && sdata.signedUrl) {
          const put = await fetch(sdata.signedUrl, {
            method: "PUT",
            headers: { "Content-Type": fileObj.type || "application/octet-stream", "x-upsert": "false" },
            body: fileObj,
          });
          if (put.ok) return { name: nm, url: sdata.publicUrl, size: fileObj.size };
          let msg = ""; try { msg = (await put.json()).message || ""; } catch (_) {}
          const mb = (fileObj.size / 1048576).toFixed(1);
          if (put.status === 413 || /exceed|too large|maximum|size/i.test(msg)) {
            return { error: `파일이 너무 큽니다(${mb}MB). 스토리지 한도를 초과했습니다. 50MB 이하 파일로 올려주세요.` };
          }
          return { error: msg || `직접 업로드 실패(HTTP ${put.status}, ${mb}MB). 잠시 후 다시 시도해 주세요.` };
        }
        return { error: (sdata && sdata.error) || "업로드 URL 발급 실패" };
      } catch (e) {
        return { error: "직접 업로드 중 오류: " + (e.message || e) };
      }
    }
    const fd = new FormData();
    fd.append("file", fileObj);
    const res = await fetch(API_BASE + "/upload", { method: "POST", body: fd });
    return await res.json();   // { name, url, size }
  },
  // ── Compliance Submissions (이행사항 제출) ──
  async getComplianceSubmissions(period) {
    const url = period ? `${ENDPOINTS.compliance}?period=${encodeURIComponent(period)}` : ENDPOINTS.compliance;
    const res = await fetch(url);
    const data = await res.json();
    return data.submissions || [];
  },
  async submitCompliance(payload) {
    const res = await fetch(ENDPOINTS.compliance, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  },
  async deleteCompliance(id) {
    const res = await fetch(`${ENDPOINTS.compliance}/${id}`, { method: "DELETE" });
    return await res.json();
  },
  async updateUser(rowId, data) {
    const res = await fetch(`${ENDPOINTS.users}/${rowId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    return await res.json();
  },
  async addUser(data) {
    const res = await fetch(ENDPOINTS.users, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    return await res.json();
  },
  async deleteUser(rowId) {
    const res = await fetch(`${ENDPOINTS.users}/${rowId}`, { method: "DELETE" });
    return await res.json();
  },
  async resetUserPassword(rowId) {
    const res = await fetch(`${ENDPOINTS.users}/${rowId}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    return await res.json();
  },
  // ── 최초 로그인 상태로 되돌리기 (password 는 초기 비밀번호를 처음 정하거나 바꿀 때만) ──
  async resetUserInitial(rowId, password) {
    const res = await fetch(`${ENDPOINTS.users}/${rowId}/reset-initial`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(password ? { password } : {}),
    });
    return await res.json();
  },
  // ── 한 번도 로그인하지 않은 계정의 비밀번호를 초기 비밀번호로 맞추기 ──
  async resetUnusedInitial(ids, password) {
    const res = await fetch(`${ENDPOINTS.users}/reset-initial-unused`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, password }),
    });
    return await res.json();
  },
  // ── 본인 비밀번호 변경 (최초 로그인 강제 변경 포함) ──
  async changeMyPassword(newPassword) {
    const res = await fetch(API_BASE + "/me/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPassword }),
    });
    return await res.json();
  },
  // ── 담당자 교체(인수인계): 퇴사자 사업장 → 후임자로 이관 + 퇴사자 비활성 ──
  async handoverSites(outgoingId, successorId) {
    const res = await fetch(`${ENDPOINTS.users}/${outgoingId}/handover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ successorId }),
    });
    return await res.json();
  },
  // ── 회원가입 (status='pending'으로 신청 → 관리자 승인 대기) ──
  async register(data) {
    const res = await fetch(API_BASE + "/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return await res.json();
  },
  // ── 관리자: 가입 신청 승인 ──
  async approveUser(rowId) {
    const res = await fetch(`${ENDPOINTS.users}/${rowId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    return await res.json();
  },
  // ── 관리자: 가입 신청 거부 (계정 삭제) ──
  async rejectUser(rowId) {
    const res = await fetch(`${ENDPOINTS.users}/${rowId}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    return await res.json();
  },
  // ── 본인이 자기 정보 수정 (phone, dept만) ──
  async updateMyProfile(rowId, data, currentUserId) {
    const res = await fetch(`${ENDPOINTS.users}/${rowId}/self`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, currentUserId }),
    });
    return await res.json();
  },
  async updatePost(rowId, data) {
    const res = await fetch(`${ENDPOINTS.posts}/${rowId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || "서버가 거절했습니다.");
    return d;
  },
  async deletePost(rowId) {
    const res = await fetch(`${ENDPOINTS.posts}/${rowId}`, { method: "DELETE" });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "서버가 거절했습니다.");
  },
  async updateSite(rowId, data) {
    this._sitesCache = null;
    const res = await fetch(`${ENDPOINTS.sites}/${rowId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: data.사업장명 || data.name || "",
        region: data.지역 || data.region || "",
        client: data.고객사 || data.client || "",
        manager: data.담당자 || data.manager || "",
        phone: data.전화번호 || data.phone || "",
        status: data.상태 || data.status || "active",
        hqId: data.hqId || data["hqId"] || null,
        address: data.주소 || data.address || "",
        expiresAt: data.expiresAt || "",
        assigneeIds: data.assigneeIds,
        orgType: data.구분 || "본사",
        affiliateName: data.계열사명 || "",
        mgmtNo: data.사업장관리번호 || "",
        openNo: data.사업개시번호 || "",
        openDate: data.사업개시일자 || "",
        workType: data.업무내용 || "",
        contractType: data.계약형태 || "",
        startAt: data.startAt || "",
        staffCount: data.staffCount,
      })
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { const er = new Error(d.error || ""); er.userMsg = [400, 403, 409].includes(res.status) ? d.error : ""; throw er; }   // 거절되면 저장된 것처럼 닫히지 않게
    return d;
  },
  async getCategories() {
    const res = await fetch(ENDPOINTS.categories);
    const data = await res.json();
    return data.categories || [];
  },
  // ── 메뉴 구성 설정(순서·숨김·이름·상단 카테고리·항목 이동) 읽기/쓰기 ──
  //   읽기: 서버 응답이 실패하면 null(=알 수 없음)을 돌려줘서 화면이 '설정 없음'으로 오해해
  //         기본값으로 덮어쓰지 않게 한다. (예전엔 실패 → 빈 값 → 기본값으로 덮어쓰고 브라우저에도 저장돼
  //         새로고침 때 설정이 원상복구된 것처럼 보였음)
  //   쓰기: 서버가 거부/실패하면 오류를 던져서 화면이 '저장된 것처럼' 보이지 않게 한다.
  async _getSetting(key) {
    try {
      const res = await fetch(API_BASE + "/settings/" + key);
      if (!res.ok) return null;
      const d = await res.json();
      return { value: d.value };
    } catch { return null; }
  },
  async _putSetting(key, value) {
    const res = await fetch(API_BASE + "/settings/" + key, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value }),
    });
    let d = {}; try { d = await res.json(); } catch {}
    if (!res.ok) throw new Error(d.error || ("저장 실패 (HTTP " + res.status + ")"));
    return d;
  },
  async getMenuOrder() {
    try {
      const res = await fetch(API_BASE + "/menu-order");
      if (!res.ok) return null;
      const d = await res.json();
      return Array.isArray(d.order) ? d.order : [];
    } catch { return null; }
  },
  async saveMenuOrder(order) {
    const res = await fetch(API_BASE + "/menu-order", {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order }),
    });
    let d = {}; try { d = await res.json(); } catch {}
    if (!res.ok) throw new Error(d.error || ("저장 실패 (HTTP " + res.status + ")"));
    return d;
  },
  // 상단 고정메뉴 '숨김' 목록 (app_settings: menu_hidden) — 숨긴 메뉴 id 배열 (실패 시 null)
  async getMenuHidden() { const r = await this._getSetting("menu_hidden"); return r ? (Array.isArray(r.value) ? r.value : []) : null; },
  async saveMenuHidden(hidden) { return this._putSetting("menu_hidden", hidden); },
  // 상단 메뉴·하위 항목 '이름 바꾸기' (app_settings: menu_labels) — { id: "커스텀 이름" } (실패 시 null)
  async getMenuLabels() { const r = await this._getSetting("menu_labels"); return r ? ((r.value && typeof r.value === "object") ? r.value : {}) : null; },
  async saveMenuLabels(labels) { return this._putSetting("menu_labels", labels); },
  // 상단 메뉴로 올린 카테고리 (app_settings: promoted_cats) — id 배열. 설정 없음=null, 읽기 실패=false
  async getPromotedCats() { const r = await this._getSetting("promoted_cats"); return r ? (Array.isArray(r.value) ? r.value : null) : false; },
  async savePromotedCats(ids) { return this._putSetting("promoted_cats", ids); },
  // 상단 메뉴 하위 항목을 다른 상단 메뉴로 옮긴 설정 (app_settings: menu_moves) — { 항목id: 옮긴 상단메뉴id } (실패 시 null)
  async getMenuMoves() { const r = await this._getSetting("menu_moves"); return r ? ((r.value && typeof r.value === "object") ? r.value : {}) : null; },
  async saveMenuMoves(moves) { return this._putSetting("menu_moves", moves); },
  // 교육자료 게시 순서 (app_settings: library_order): { 카테고리id: { subs: [교육종류...], ids: [자료id...] } } (실패 시 null)
  async getLibraryOrder() { const r = await this._getSetting("library_order"); return r ? ((r.value && typeof r.value === "object") ? r.value : {}) : null; },
  async saveLibraryOrder(v) { return this._putSetting("library_order", v); },
  // ── 홈 공지 배너 (관리자 직접 입력) ──
  // ⚡ 홈에 들어올 때마다 새로 받던 것을 60초 캐시(같은 시점 요청은 하나로 합침) → 다시 들어오면 즉시 표시.
  //    배너 추가·수정·삭제 시 즉시 캐시 비움.
  _bannersCache: null,
  _bannersAt: 0,
  async getBanners() {
    const now = Date.now();
    if (!this._bannersCache || now - this._bannersAt > 60000) {
      this._bannersAt = now;
      this._bannersCache = fetch(API_BASE + "/banners").then(r => r.json()).catch(e => { this._bannersCache = null; throw e; });
    }
    try { const d = await this._bannersCache; return Array.isArray(d.banners) ? d.banners : []; }
    catch { this._bannersCache = null; return []; }
  },
  async addBanner(b) {
    const res = await fetch(API_BASE + "/banners", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
    this._bannersCache = null;
    return await res.json();
  },
  async updateBanner(id, b) {
    const res = await fetch(API_BASE + "/banners/" + id, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
    this._bannersCache = null;
    return await res.json();
  },
  async deleteBanner(id) {
    const res = await fetch(API_BASE + "/banners/" + id, { method: "DELETE" });
    this._bannersCache = null;
    return await res.json();
  },
  async addCategory(cat) {
    const res = await fetch(ENDPOINTS.categories, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cat)
    });
    return await res.json();
  },
  async updateCategory(catId, data) {
    const res = await fetch(`${ENDPOINTS.categories}/${catId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    return await res.json();
  },
  async deleteCategory(catId) {
    await fetch(`${ENDPOINTS.categories}/${catId}`, { method: "DELETE" });
  },
  // 카테고리 순서 일괄 변경 — ids 배열 순서대로 sortOrder 부여
  async reorderCategories(ids) {
    const res = await fetch(`${ENDPOINTS.categories}/reorder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: ids }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `순서 변경 실패 (${res.status})`);
    return data;
  },
  // 안전보건 조직도 — { hq: {...}, site: {...} } 형태로 반환
  async getOrgCharts() {
    const res = await fetch(ENDPOINTS.orgCharts);
    if (!res.ok) return {};
    return await res.json();
  },
  async saveOrgChart(scope, data) {
    const res = await fetch(`${ENDPOINTS.orgCharts}/${scope}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data }),
    });
    if (!res.ok) throw new Error(`저장 실패 (${res.status})`);
    return await res.json();
  },
  // ── 산업재해 관리 ──
  async getAccidents() {
    const res = await fetch(ENDPOINTS.accidents);
    if (!res.ok) return { accidents: [], canWrite: false };
    return await res.json();   // { accidents:[...], canWrite:bool }
  },
  async createAccident(data) {
    const res = await fetch(ENDPOINTS.accidents, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || `등록 실패 (${res.status})`);
    return d;
  },
  async updateAccident(id, data) {
    const res = await fetch(`${ENDPOINTS.accidents}/${id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || `수정 실패 (${res.status})`);
    return d;
  },
  async deleteAccident(id) {
    const res = await fetch(`${ENDPOINTS.accidents}/${id}`, { method: "DELETE" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `삭제 실패 (${res.status})`);
    return d;
  },
  // 사고 사례 전파 — 산업재해를 개인정보 뺀 카드로 공개
  async getAccidentBroadcasts() {
    const res = await fetch(API_BASE + "/accident-broadcasts");
    if (!res.ok) return [];
    const d = await res.json().catch(() => ({}));
    return Array.isArray(d.broadcasts) ? d.broadcasts : [];
  },
  async broadcastAccident(id, payload) {
    const res = await fetch(`${ENDPOINTS.accidents}/${id}/broadcast`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload || {}),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `공개 실패 (${res.status})`);
    return d;
  },
  async unbroadcastAccident(id) {
    const res = await fetch(`${ENDPOINTS.accidents}/${id}/broadcast`, { method: "DELETE" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `내리기 실패 (${res.status})`);
    return d;
  },
  async bulkAccidents(rows) {
    const res = await fetch(`${ENDPOINTS.accidents}/bulk`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `일괄등록 실패 (${res.status})`);
    return d;
  },
  // ── 연도별 근로자수 ──
  async getHeadcounts() {
    const res = await fetch(API_BASE + "/headcounts");
    if (!res.ok) return [];
    const d = await res.json();
    return d.rows || [];
  },
  async saveHeadcount(siteId, year, workerCount) {
    const res = await fetch(API_BASE + "/headcounts", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siteId, year, workerCount }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `저장 실패 (${res.status})`);
    return d;
  },
  async bulkHeadcounts(rows) {
    const res = await fetch(API_BASE + "/headcounts/bulk", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || `업로드 실패 (${res.status})`);
    return d;
  },
};

window.WV_API = api;

// ─────────────────────────────────────────────────────────────────────────
// 권한 헬퍼 — 사용자가 볼 수 있는 본부/사업장 필터링 (전사 통일)
// 규칙:
//   admin / safety → 모든 본부, 모든 사업장 (전사 안전관리)
//   manager / staff → 본인이 속한 본부의 사업장만
//   site_manager / site_staff → 본인이 속한 본부의 사업장만 (추후 사업장 단위로 좁힐 수 있음)
//   본부 매칭 우선순위: user.hqId → user.dept 문자열에서 본부코드/이름 추정 (fallback)
// ─────────────────────────────────────────────────────────────────────────
// 업로드 파일 내려받기 주소에 원래 파일 이름을 붙임(/api/file?p=...&n=이름) → 숫자 이름 대신 원래 이름으로 저장됨
window.WV_fileDl = (url, name) => {
  const u = String(url || "");
  if (!name || !/^\/api\/file\?/.test(u)) return u;
  return u.replace(/&n=[^&]*/, "") + "&n=" + encodeURIComponent(String(name).slice(0, 150));
};

window.WV_PERMS = {
  // 사용자가 접근 가능한 본부 ID 목록 (문자열 배열)
  // 윌앤비전 물류사업본부와 KBCI는 사업자번호만 다를 뿐 같은 사람들이 일하는 한 조직 →
  //   한쪽 본부로 지정된 계정은 두 본부의 사업장을 모두 조회·관리한다.
  isLinkedHQ(h) { return !!h && /물류|KBCI/i.test(String(h.name || "").replace(/\s/g, "")); },
  // 윌앤비전 본사/지사 = 본부명이 '윌앤비전'으로 시작. 그 외(KBCI·동부캐리어·윌비모터스·위드윌 등)는 계열사.
  isWVHQ(h) { return /^윌앤비전/.test(String((h && h.name) || "").trim()); },
  wvHQIds(hqs) { return (Array.isArray(hqs) ? hqs : []).filter(h => this.isWVHQ(h)).map(h => String(h.id)); },
  // scope "wv"(임원 등): 윌앤비전 전체 사업장만(계열사 제외)
  wvSites(allSites, hqs) { const ids = this.wvHQIds(hqs); return (Array.isArray(allSites) ? allSites : []).filter(s => ids.includes(String(s.hqId))); },
  expandHQIds(ids, hqs) {
    const list = (ids || []).map(String);
    if (!Array.isArray(hqs) || !list.length) return list;
    const linkedIds = hqs.filter(h => this.isLinkedHQ(h)).map(h => String(h.id));
    return list.some(id => linkedIds.includes(id)) ? Array.from(new Set([...list, ...linkedIds])) : list;
  },
  getAccessibleHQIds(currentUser, hqs) {
    return this.expandHQIds(this._accessibleHQIds(currentUser, hqs), hqs);
  },
  _accessibleHQIds(currentUser, hqs) {
    if (!currentUser || !Array.isArray(hqs)) return [];
    const r = currentUser.role;
    const scope = window.WV_siteScope ? window.WV_siteScope(currentUser) : "hq";
    if (r === "admin" || r === "safety" || r === "edu" || scope === "all") return hqs.map(h => String(h.id));
    if (scope === "wv") return this.wvHQIds(hqs);
    if (scope === "none") return [];
    // 겸임 본부(extraHqIds) — 주 본부 + 추가로 보는 본부(두 본부 겸임 임원용)
    // 겸임 본부 id 목록. '*'(전사 열람 표시)는 본부 id가 아니므로 숫자만 추림.
    const extra = String(currentUser.extraHqIds || "").split(",").map(s => s.trim()).filter(s => /^\d+$/.test(s));
    // 1순위: user.hqId 직접 (+ 겸임 본부)
    if (currentUser.hqId) return Array.from(new Set([String(currentUser.hqId), ...extra]));
    // 2순위: dept 문자열에서 본부 추정 (fallback — 기존 사용자 호환)
    if (currentUser.dept) {
      const matched = hqs.filter(h =>
        (h.code && window.WV_deptTeam(currentUser).includes(h.code)) ||
        (h.name && window.WV_deptTeam(currentUser).includes(h.name))
      );
      if (matched.length > 0) return matched.map(h => String(h.id));
    }
    return [];   // 매칭 안 되면 빈 목록 (보안 우선)
  },
  // 본 사용자가 볼 수 있는 사업장만 필터링
  filterSitesForUser(allSites, currentUser, hqs) {
    if (!Array.isArray(allSites)) return [];
    if (!currentUser) return [];
    const scope = window.WV_siteScope ? window.WV_siteScope(currentUser) : "hq";
    if (["admin", "safety", "hs_chief", "edu"].includes(currentUser.role) || scope === "all") return allSites;
    if (scope === "wv") return this.wvSites(allSites, hqs);
    if (scope === "none") return [];
    // 현장대리인·사업 담당자·(사업장을 지정받은) 팀원은 본부 전체가 아니라 '계정에 지정된 사업장'만
    if (scope === "assigned") {
      const mine = this.parseSiteIds(currentUser);
      return allSites.filter(s => mine.includes(String(s.id)));
    }
    const ids = this.getAccessibleHQIds(currentUser, hqs);
    if (ids.length === 0) return [];
    return allSites.filter(s => ids.includes(String(s.hqId)));
  },
  // 본 사용자가 볼 수 있는 본부만 필터링 (드롭다운 등)
  filterHQsForUser(allHQs, currentUser) {
    if (!Array.isArray(allHQs)) return [];
    if (!currentUser) return [];
    if (["admin", "safety", "hs_chief", "edu"].includes(currentUser.role)) return allHQs;
    const _scope = window.WV_siteScope ? window.WV_siteScope(currentUser) : "hq";
    if (_scope === "all") return allHQs;
    if (_scope === "wv") return allHQs.filter(h => this.isWVHQ(h));
    const ids = this.getAccessibleHQIds(currentUser, allHQs);
    return allHQs.filter(h => ids.includes(String(h.id)));
  },
  // 사용자가 전사(모든 본부) 접근 가능한가?
  isCrossHQ(currentUser) {
    if (!currentUser) return false;
    const _scope = window.WV_siteScope ? window.WV_siteScope(currentUser) : "hq";
    if (_scope === "all" || _scope === "wv") return true;
    return ["admin", "safety", "hs_chief", "edu"].includes(currentUser.role);
  },

  // user.siteIds 문자열을 배열로 파싱 ("1,5,7" → ["1","5","7"])
  parseSiteIds(user) {
    if (!user || !user.siteIds) return [];
    return String(user.siteIds).split(",").map(s => s.trim()).filter(Boolean);
  },

  // 사용자가 접근 가능한 사업장 ID 목록 (문자열 배열)
  // - admin/safety: 모든 사업장
  // - manager/staff: 본인 본부의 모든 사업장 (siteIds 명시되어 있으면 그것만)
  // - site_manager/site_staff: siteIds에 명시된 사업장만 (없으면 본인 본부 사업장)
  getAccessibleSiteIds(currentUser, allSites, allHQs) {
    if (!currentUser || !Array.isArray(allSites)) return [];
    const scope = window.WV_siteScope ? window.WV_siteScope(currentUser) : "hq";
    if (["admin", "safety", "hs_chief", "edu"].includes(currentUser.role) || scope === "all") {
      return allSites.map(s => String(s.id));
    }
    if (scope === "wv") return this.wvSites(allSites, allHQs).map(s => String(s.id));
    if (scope === "none") return [];
    const explicitSiteIds = this.parseSiteIds(currentUser);
    // 현장대리인·사업 담당자 등은 지정된 담당 사업장만. 지정이 없으면 아무것도 안 보임(다른 사업장 노출 방지)
    if (scope === "assigned") {
      // 계정에 지정된 사업장 + 사업장 '담당자' 칸에 본인 이름이 적힌 곳
      const nm = (v) => String(v || "").replace(/\s/g, "");
      const me = nm(currentUser.name);
      //   현장 계정은 지정된 사업장만(이름으로는 열지 않는다. 서버 visibleSitesFor 와 같은 기준)
      const byName = me && !["site_manager", "site_staff"].includes(currentUser.role) ? allSites.filter(s =>
        String(s.담당자 || s.manager || "").split(/[,·\/]/).map(nm).includes(me)).map(s => String(s.id)) : [];
      return Array.from(new Set([...explicitSiteIds, ...byName]));
    }
    // 팀 공용·팀장: 소속 본부 전체 사업장(소유자 요청). 그 외 본부 범위 역할은 siteIds 명시되어 있으면 그 안에서만
    const hqIds = this.getAccessibleHQIds(currentUser, allHQs);
    const hqSites = allSites.filter(s => hqIds.includes(String(s.hqId))).map(s => String(s.id));
    if (explicitSiteIds.length > 0 && currentUser.role !== "team" && currentUser.role !== "manager") {
      // 본부 사업장 ∩ 명시된 siteIds
      return hqSites.filter(id => explicitSiteIds.includes(id));
    }
    return hqSites;
  },

  // 사업장 단위까지 좁힌 사업장 필터링 (이행 매트릭스/위험성평가 본인 담당만)
  filterSitesByAssignment(allSites, currentUser, allHQs) {
    if (!Array.isArray(allSites)) return [];
    if (!currentUser) return [];
    if (["admin", "safety", "hs_chief", "edu"].includes(currentUser.role)) return allSites;
    const _scope = window.WV_siteScope ? window.WV_siteScope(currentUser) : "hq";
    if (_scope === "all") return allSites;
    if (_scope === "wv") return this.wvSites(allSites, allHQs);
    const ids = this.getAccessibleSiteIds(currentUser, allSites, allHQs);
    return allSites.filter(s => ids.includes(String(s.id)));
  },

  // 사용자가 다른 사용자를 등록/수정할 수 있는가?
  // → admin / safety: 누구나
  // → manager: 본인 본부 안의 누구나
  // → staff: 본인 담당 사업장의 현장대리인(site_manager)만
  // → site_manager (현장대리인): 불가 — 본사가 등록해줌
  canManageUser(currentUser, targetUser, allSites, allHQs) {
    if (!currentUser) return false;
    const r = currentUser.role;
    if (r === "admin" || r === "safety") return true;
    if (!targetUser) return false;
    if (r === "manager") {
      const myHqs = this.getAccessibleHQIds(currentUser, allHQs);
      return myHqs.includes(String(targetUser.hqId));
    }
    if (r === "staff" || r === "team" || r === "biz_manager") {
      if (targetUser.role !== "site_manager") return false;
      const mySites = this.getAccessibleSiteIds(currentUser, allSites, allHQs);
      const targetSites = this.parseSiteIds(targetUser);
      return targetSites.some(id => mySites.includes(id));
    }
    // 현장대리인(site_manager)은 본사 직원이 아니므로 계정 관리 불가
    return false;
  },
};

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "mood": "minimal",
  "primaryColor": "#1e5fcf",
  "fontSize": 14,
  "sidebarPos": "left",
  "view": "list",
  "dark": false,
  "adminName": "이화택",
  "adminDept": "대표이사실",
  "previewRole": "actual"
}/*EDITMODE-END*/;

const PRIMARY_OPTIONS = [
  "#1e5fcf",  // 신뢰 블루 (기본)
  "#0066ff",  // 더 선명한 블루
  "#1d4ed8",  // 딥 블루
  "#0e7490",  // 청록 (안전)
];

const AUTH_KEY = "wv_auth_v1";

// ── 최초 로그인 비밀번호 강제 변경 (닫을 수 없는 전체 차단 화면) ──
function ForcePasswordChange({ user, onDone, onLogout }) {
  const [pw1Raw, setPw1] = React.useState("");
  const [pw2Raw, setPw2] = React.useState("");
  const pw1 = pw1Raw.trim(), pw2 = pw2Raw.trim();   // 앞뒤 빈칸은 비밀번호로 치지 않는다(로그인 때도 지우고 보냄)
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  const hasLower = /[a-z]/.test(pw1);
  const hasSpecial = /[^A-Za-z0-9]/.test(pw1);
  const hasLen = pw1.length >= 8;
  const ok = hasLower && hasSpecial && hasLen && pw1 === pw2;

  const submit = async () => {
    setError("");
    if (!hasLen || !hasLower || !hasSpecial) { setError("비밀번호 조건을 확인해주세요."); return; }
    if (pw1 !== pw2) { setError("두 비밀번호가 일치하지 않습니다."); return; }
    setBusy(true);
    try {
      const r = await window.WV_API.changeMyPassword(pw1);
      if (r && r.success) {
        onDone({ ...user, mustChangePw: false });
      } else {
        setError(r?.error || "변경에 실패했습니다. 다시 시도해주세요.");
      }
    } catch (e) {
      setError("서버 연결 실패: " + (e.message || ""));
    }
    setBusy(false);
  };

  const Rule = ({ pass, label }) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: pass ? "#16a34a" : "var(--fg-3)" }}>
      <span style={{ fontWeight: 800 }}>{pass ? "✓" : "·"}</span> {label}
    </div>
  );

  return (
    <div className="modal-overlay" style={{ zIndex: 9999, background: "rgba(15,23,42,.55)" }}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
        <div className="modal-hd">
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>비밀번호를 변경해주세요</h2>
        </div>
        <div className="modal-bd" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 13, color: "var(--fg-2)", lineHeight: 1.6 }}>
            보안을 위해 <b>최초 로그인 시 비밀번호를 반드시 변경</b>해야 합니다.<br />
            변경 전에는 다른 기능을 사용할 수 없습니다.
          </div>
          <div className="field">
            <label className="field-label">새 비밀번호</label>
            <input className="field-input" type="password" value={pw1Raw} autoFocus
              onChange={e => setPw1(e.target.value)} placeholder="새 비밀번호 입력" />
          </div>
          <div className="field">
            <label className="field-label">새 비밀번호 확인</label>
            <input className="field-input" type="password" value={pw2Raw}
              onChange={e => setPw2(e.target.value)} placeholder="한 번 더 입력"
              onKeyDown={e => { if (e.key === "Enter" && ok && !busy) submit(); }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, padding: "10px 12px", background: "var(--bg-sunk)", borderRadius: "var(--r-md)" }}>
            <Rule pass={hasLen} label="8자 이상" />
            <Rule pass={hasLower} label="소문자(a~z) 포함" />
            <Rule pass={hasSpecial} label="특수문자(!@#$ 등) 포함" />
            <Rule pass={!!pw2 && pw1 === pw2} label="두 비밀번호 일치" />
          </div>
          {error && <div style={{ fontSize: 12.5, color: "var(--danger)" }}>{error}</div>}
        </div>
        <div className="modal-ft" style={{ gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={onLogout} disabled={busy}>로그아웃</button>
          <div style={{ flex: 1 }} />
          <button className="btn btn-primary btn-sm" disabled={!ok || busy} onClick={submit}>
            {busy ? "변경 중…" : "변경하고 시작하기"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 화면별로 필요한 화면 파일(필요할 때만 받기, index.html의 data-lazy 태그) ──
// 여기 없는 화면(홈 등)은 처음부터 받아 둔 파일만 씀.
const ROUTE_JSX = (() => {
  const m = {};
  const add = (file, names) => names.forEach(n => { m[n] = file; });
  add("pages-board", ["category", "post", "post-edit"]);
  add("pages-admin", ["submissions", "manage-categories", "manage-users"]);
  add("pages-approval", ["manage-approvals", "approval-inbox", "approval-compose", "approval-detail"]);
  add("pages-roles", ["manage-roles"]);
  add("pages-staff-help", ["staff-help"]);
  add("pages-sites", ["manage-sites"]);
  add("pages-education", ["education-log", "education-log-new", "education-log-list", "education-attendee-sheet", "education-photo-board"]);
  add("pages-msds", ["msds-generate", "msds-ledger", "msds-hazard-list"]);
  add("pages-safety-signs", ["tool-safety-signs"]);
  add("pages-orgchart", ["tool-org-chart"]);
  add("pages-inspection", ["field-inspection"]);
  add("pages-worker-survey", ["tool-worker-survey"]);
  add("pages-supervisors", ["supervisors"]);
  add("pages-team-sites", ["team-sites"]);
  add("pages-site-budget", ["site-budget"]);
  add("pages-law-check", ["law-check"]);
  add("pages-drill-report", ["drill-report"]);
  add("pages-legal", ["legal-checker"]);
  add("pages-risk-rule", ["risk-rule"]);
  add("pages-risk-guide", ["risk-guide", "site-opendate", "accident-rate"]);
  add("pages-risk", ["risk-assessment", "risk-overview", "risk-cover", "risk-site", "risk-criteria", "risk-meeting", "risk-training",
    "risk-attendees", "risk-meeting-photos", "risk-print-all", "risk-hazard-types", "risk-table", "risk-photos"]);
  add("pages-accident", ["industrial-accident"]);
  return m;
})();
// 아직 받지 않은 화면 파일을 받는 동안 보여 줄 안내 + 실패 시 다시 시도
function useJsxFiles(files) {
  const [, setTick] = React.useState(0);
  const [err, setErr] = React.useState(null);
  const missing = window.__jsxMissing ? window.__jsxMissing(files) : [];
  const key = missing.join(",");
  React.useEffect(() => {
    if (!key || !window.__loadJsx) return;
    let alive = true;
    setErr(null);
    window.__loadJsx(missing).then(() => { if (alive) setTick(t => t + 1); }, (e) => { if (alive) setErr(e || new Error("load")); });
    return () => { alive = false; };
  }, [key, err === "retry"]);
  return { ready: !missing.length, error: err && err !== "retry" ? err : null, retry: () => setErr("retry") };
}
function JsxLoading({ error, onRetry }) {
  return (
    <div className="content" style={{ padding: "48px 24px", textAlign: "center", color: "var(--fg-3)" }}>
      {error ? (
        <>
          <div style={{ fontWeight: 700, color: "var(--fg-1)", marginBottom: 8 }}>화면을 불러오지 못했습니다</div>
          <div style={{ fontSize: 13, marginBottom: 14 }}>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</div>
          <button className="btn btn-primary" onClick={onRetry}>다시 시도</button>
        </>
      ) : "화면을 불러오는 중…"}
    </div>
  );
}

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [auth, setAuth] = React.useState(() => {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  const [currentUserData, setCurrentUserData] = React.useState(() => {
    try {
      const raw = localStorage.getItem("wv_user");
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });
  // 로그인 상태로 다시 열었을 때, 저장해 둔 계정 정보(역할·소속·담당 사업장)를 서버 최신값으로 맞춤
  //   (관리자가 역할을 바꾸거나 역할 나누기가 적용돼도 다시 로그인하지 않고 바로 반영)
  const meCheckedRef = React.useRef(false);
  React.useEffect(() => {
    const uid = currentUserData && currentUserData.id;
    if (uid == null || meCheckedRef.current) return;
    meCheckedRef.current = true;
    fetch("/api/me").then(r => r.ok ? r.json() : null).then(d => {
      const fresh = d && d.user;
      if (!fresh || String(fresh.id) !== String(uid)) return;
      const keys = ["role", "dept", "team", "hqId", "siteIds", "name", "status", "mustChangePw"];
      if (keys.some(k => String(fresh[k] ?? "") !== String(currentUserData[k] ?? ""))) {
        const merged = { ...currentUserData, ...fresh };
        setCurrentUserData(merged);
        try { localStorage.setItem("wv_user", JSON.stringify(merged)); } catch (e) {}
      }
    }).catch(() => {});
  }, [currentUserData && currentUserData.id]);
  // ── 해시 라우팅: 각 화면마다 고유 URL ──
  const routeToHash = (r) => {
    if (!r || !r.name || r.name === "dashboard") return "";
    let h = "#/" + r.name;
    if (r.id) h += "/" + r.id;
    const ps = [];
    if (r.tab) ps.push("tab=" + encodeURIComponent(r.tab));
    if (r.sub) ps.push("sub=" + encodeURIComponent(r.sub));
    if (r.lawQuery) ps.push("q=" + encodeURIComponent(r.lawQuery));
    if (ps.length) h += "?" + ps.join("&");
    return h;
  };
  const hashToRoute = (hash) => {
    if (!hash || hash === "#" || hash === "#/") return { name: "dashboard" };
    const m = hash.replace(/^#\/?/, "");
    const [pathPart, qsPart] = m.split("?");
    const segs = pathPart.split("/").filter(Boolean);
    if (!segs.length) return { name: "dashboard" };
    const r = { name: segs[0] };
    if (segs[1]) r.id = decodeURIComponent(segs[1]);
    if (qsPart) {
      const sp = new URLSearchParams(qsPart);
      if (sp.get("tab")) r.tab = sp.get("tab");
      if (sp.get("sub")) r.sub = sp.get("sub");
      if (sp.get("q")) r.lawQuery = sp.get("q");
    }
    return r;
  };
  const [route, setRoute] = React.useState(() => hashToRoute(window.location.hash) || { name: "dashboard" });
  // 위험성평가 데이터 계정별 서버 동기화: 로그인 시 서버→로컬 하이드레이션 후 재렌더
  const [riskSynced, setRiskSynced] = React.useState(0);
  React.useEffect(() => {
    const uid = currentUserData && currentUserData.id;
    if (uid == null || currentUserData.mustChangePw) return;   // 비밀번호를 바꾸면 새로 고쳐져 그때 받는다
    let alive = true;   // 계정이 바뀌면 앞 계정의 동기화가 늦게 끝나도 화면을 열지 않는다
    setRiskSynced(0);   // 0 = 아직 서버 내용을 받는 중(위험성평가 화면을 열지 않고 기다림)
    // 위험성평가 파일(pages-risk)은 필요할 때만 받으므로, 로그인 후 뒤에서 받아 둔 뒤 동기화
    const load = window.__loadJsx ? window.__loadJsx(["pages-risk"]) : Promise.resolve();
    load.then(() => {
      if (window.__setRiskOwner) window.__setRiskOwner(uid);
      if (window.__hydrateRiskStore) {
        return window.__hydrateRiskStore(uid);
      }
    }).catch(() => {}).then(() => { if (alive) setRiskSynced(s => s + 1); });
    return () => { alive = false; };
  }, [currentUserData && currentUserData.id]);
  // 이메일 등 외부 링크로 특정 화면 바로 열기: 로그인 후 1회 ?go=<화면> 이동
  const deepLinkedRef = React.useRef(false);
  React.useEffect(() => {
    if (deepLinkedRef.current) return;
    if (!(currentUserData && currentUserData.id)) return;   // 로그인 후에만
    try {
      const go = new URLSearchParams(window.location.search).get("go");
      const ALLOWED = ["risk-guide", "site-opendate", "dashboard", "safety-board", "legal-checker", "risk-assessment", "industrial-accident", "serious-disaster"];
      if (go && ALLOWED.includes(go)) {
        deepLinkedRef.current = true;
        setRoute({ name: go });
        const u = new URL(window.location.href); u.searchParams.delete("go"); window.history.replaceState({}, "", u.toString());
      }
    } catch (e) {}
  }, [currentUserData && currentUserData.id]);
  const [composing, setComposing] = React.useState(null);
  // search state: TopBar 내부에서 query state 관리 (글로벌 state 불필요)
  // 카테고리 캐시: 직전에 DB에서 받은 목록을 localStorage에 저장해두고,
  // 다음 접속 때 하드코딩 씨앗(옛날 목록) 대신 이걸 먼저 보여줘 초기 깜빡임 제거.
  const CAT_CACHE_KEY = "wv_live_categories";
  const [liveCategories, setLiveCategories] = React.useState(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(CAT_CACHE_KEY) || "null");
      if (Array.isArray(cached) && cached.length > 0) return cached;
    } catch (e) {}
    // 캐시가 없으면 옛날 씨앗(window.WV_DATA.categories)을 그리지 않고 빈 목록으로 시작.
    // DB 응답이 오면 그때 실제 목록을 표시 → 옛 목록이 잠깐 떴다 사라지는 깜빡임 제거.
    // (DB가 끝까지 실패하는 경우에만 아래 useEffect에서 씨앗을 안전망으로 사용)
    return [];
  });
  const [catRefreshKey, setCatRefreshKey] = React.useState(0);
  // 로그인 전에는 서버가 메뉴 설정과 글을 주지 않으므로, 로그인하면(계정이 바뀌면) 다시 불러온다
  const loginUid = currentUserData ? currentUserData.id : null;
  // 좌측 날개(현재 메뉴 하위 목록) — TopNav가 계산해 올려줌
  const [navModel, setNavModel] = React.useState(null);
  // 서버 조회가 재시도 끝에도 실패하면 화면 아래에 안내(목록이 '비어 보일' 수 있는 상황을 알려줌)
  const [netErr, setNetErr] = React.useState(false);
  React.useEffect(() => {
    const bad = () => setNetErr(true), ok = () => setNetErr(false);
    window.addEventListener("wv-net-error", bad); window.addEventListener("wv-net-ok", ok);
    return () => { window.removeEventListener("wv-net-error", bad); window.removeEventListener("wv-net-ok", ok); };
  }, []);
  // 사이드바 고정 메뉴 순서(관리자가 드래그로 저장) — 캐시 우선, 그다음 DB
  const MENU_ORDER_CACHE = "wv_menu_order";
  const [menuOrder, setMenuOrder] = React.useState(() => {
    try { const c = JSON.parse(localStorage.getItem(MENU_ORDER_CACHE) || "null"); if (Array.isArray(c)) return c; } catch (e) {}
    return [];
  });
  React.useEffect(() => {
    window.WV_API.getMenuOrder().then(order => {
      if (Array.isArray(order)) { setMenuOrder(order); try { localStorage.setItem(MENU_ORDER_CACHE, JSON.stringify(order)); } catch (e) {} }
    });
  }, [catRefreshKey, loginUid]);
  // 상단 고정메뉴 '숨김' 목록 — 캐시 우선, 그다음 DB
  const MENU_HIDDEN_CACHE = "wv_menu_hidden";
  const [menuHidden, setMenuHidden] = React.useState(() => {
    try { const c = JSON.parse(localStorage.getItem(MENU_HIDDEN_CACHE) || "null"); if (Array.isArray(c)) return c; } catch (e) {}
    return [];
  });
  React.useEffect(() => {
    window.WV_API.getMenuHidden().then(hidden => {
      if (Array.isArray(hidden)) { setMenuHidden(hidden); try { localStorage.setItem(MENU_HIDDEN_CACHE, JSON.stringify(hidden)); } catch (e) {} }
    });
  }, [catRefreshKey, loginUid]);
  // 상단 메뉴·하위 항목 '이름 바꾸기' 목록 — 캐시 우선, 그다음 DB
  const MENU_LABELS_CACHE = "wv_menu_labels";
  const [menuLabels, setMenuLabels] = React.useState(() => {
    try { const c = JSON.parse(localStorage.getItem(MENU_LABELS_CACHE) || "null"); if (c && typeof c === "object") return c; } catch (e) {}
    return {};
  });
  React.useEffect(() => {
    window.WV_API.getMenuLabels().then(labels => {
      if (labels && typeof labels === "object") { setMenuLabels(labels); try { localStorage.setItem(MENU_LABELS_CACHE, JSON.stringify(labels)); } catch (e) {} }
    });
  }, [catRefreshKey, loginUid]);
  // 상단 메뉴로 올린 카테고리 — 캐시 우선, 그다음 DB. 설정 없으면 기본값.
  const PROMO_CACHE = "wv_promoted_cats";
  const [promotedCats, setPromotedCats] = React.useState(() => {
    try { const c = JSON.parse(localStorage.getItem(PROMO_CACHE) || "null"); if (Array.isArray(c)) return c; } catch (e) {}
    return (window.WV_PROMOTED_DEFAULT || ["risk-assessment", "worker-feedback"]);
  });
  React.useEffect(() => {
    window.WV_API.getPromotedCats().then(ids => {
      if (ids === false) return;   // 읽기 실패 → 기존 값 유지(기본값으로 덮어쓰지 않음)
      const v = Array.isArray(ids) ? ids : (window.WV_PROMOTED_DEFAULT || ["risk-assessment", "worker-feedback"]);
      setPromotedCats(v); try { localStorage.setItem(PROMO_CACHE, JSON.stringify(v)); } catch (e) {}
    });
  }, [catRefreshKey, loginUid]);
  // 상단 메뉴 하위 항목을 다른 상단 메뉴로 옮긴 설정 — 캐시 우선, 그다음 DB.
  const MENU_MOVES_CACHE = "wv_menu_moves";
  const [menuMoves, setMenuMoves] = React.useState(() => {
    try { const c = JSON.parse(localStorage.getItem(MENU_MOVES_CACHE) || "null"); if (c && typeof c === "object") return c; } catch (e) {}
    return {};
  });
  React.useEffect(() => {
    window.WV_API.getMenuMoves().then(mv => {
      if (!mv || typeof mv !== "object") return;   // 읽기 실패 → 기존 값 유지
      const v = mv;
      setMenuMoves(v); try { localStorage.setItem(MENU_MOVES_CACHE, JSON.stringify(v)); } catch (e) {}
    });
  }, [catRefreshKey, loginUid]);
  // DB에서 받은 '진짜' 목록일 때만 캐시에 저장하기 위한 플래그 (mock 안전망은 저장 금지)
  const catAuthoritativeRef = React.useRef(false);
  const [livePosts, setLivePosts] = React.useState(window.WV_DATA.posts || []);

  // 구글 시트에서 posts 불러오기
  React.useEffect(() => {
    window.WV_API.getPosts().then(data => {
      if (data && data.length > 0) {
        const mapped = data.map(p => ({
          ...p,
          id: String(p.id || p.rowNumber),
          dueAt: p.dueAt || p.dueat || "",
          mustRead: p.mustRead === "true" || p.mustread === "true" || false,
          hasSubmission: p.hasSubmission === "true" || p.hassubmission === "true" || false,
          submissionTarget: Number(p.submissionTarget || p.submissiontarget || 0),
          pinned: p.pinned === "true" || false,
          priority: p.priority || "normal",
          content: p.content || p.body || "",
          attachments: p.attachments || "",
        }));
        window.WV_DATA.posts = mapped;
        setLivePosts(mapped);
      }
    }).catch(() => {});
  }, [loginUid]);

  // livePosts가 바뀔 때마다 카테고리별 count 계산
  React.useEffect(() => {
    // ⚠️ posts가 아직 안 온 초기 상태(빈 배열)에서 개수를 0으로 덮으면
    //   캐시에 담아둔 개수가 지워져 다시 깜빡임. → 게시글이 실제로 로드된 뒤에만 개수 갱신.
    if (!livePosts || livePosts.length === 0) return;
    const countMap = {};
    livePosts.forEach(p => {
      if (p.categoryId) countMap[p.categoryId] = (countMap[p.categoryId] || 0) + 1;
    });
    setLiveCategories(cats => cats.map(c => ({ ...c, count: countMap[c.id] || 0 })));
  }, [livePosts]);

  // liveCategories가 확정될 때마다(개수 포함) 캐시에 저장 → 다음 접속 첫 화면이 지난번과 '완전히 동일'.
  //   개수까지 캐시에 담겨 서버 병합 때 0으로 리셋되지 않으므로 깜빡임이 사라짐.
  //   단, DB에서 온 진짜 목록일 때만 저장(mock 안전망은 저장 안 함).
  React.useEffect(() => {
    if (!catAuthoritativeRef.current) return;
    try {
      if (Array.isArray(liveCategories) && liveCategories.length > 0) {
        localStorage.setItem(CAT_CACHE_KEY, JSON.stringify(liveCategories));
      }
    } catch (e) {}
  }, [liveCategories]);

  const view = t.view;

  // 백엔드(DB)에서 카테고리 불러오기 — DB가 진실의 원천
  // mock 카테고리 정보는 누락된 필드(icon 등)만 보충용으로 사용
  React.useEffect(() => {
    let cancelled = false;
    // ⚠️ 백엔드(Railway) 콜드스타트/일시 네트워크 오류로 fetch가 실패하면
    //   초기 seed(window.WV_DATA.categories)에 남게 되는데, seed엔 DB에만 있는
    //   카테고리(예: 종사자 의견 청취)가 빠져 있어 그 항목만 사라져 보임.
    //   → 실패/빈응답 시 몇 차례 재시도해 DB 목록을 확실히 받아온다.
    const load = (attempt = 0) => {
      window.WV_API.getCategories().then(data => {
        if (cancelled) return;
        if (data && data.length > 0) {
          // 백엔드에 있는 카테고리만 표시 (삭제된 것은 사라짐)
          const mockMap = Object.fromEntries(
            (window.WV_DATA.categories || []).map(c => [c.id, c])
          );
          // ⚠️ 병합 시 count를 0으로 리셋하면 "캐시(개수 있음) → 0 → 다시 개수" 로 깜빡임.
          //   직전 목록(캐시 포함)의 개수를 그대로 유지해 리셋 깜빡임 제거.
          setLiveCategories(prev => {
            const prevCount = Object.fromEntries((prev || []).map(c => [c.id, c.count || 0]));
            return data.map(c => {
              const mock = mockMap[c.id] || {};
              return {
                id: c.id,
                name: c.name || mock.name || "",
                desc: c.desc || mock.desc || "",
                type: c.type || mock.type || "board",
                icon: c.icon || mock.icon || "doc",
                approval: c.approval ?? mock.approval ?? false,
                url: c.url || "",
                rowNumber: c.rowNumber,
                count: prevCount[c.id] || 0,
              };
            });
          });
          // 이 목록은 DB에서 온 '진짜' 목록 → 캐시 저장 허용 (아래 effect가 개수까지 포함해 저장)
          catAuthoritativeRef.current = true;
        } else if (attempt < 8) {
          // 콜드스타트(수십 초)까지 견디도록 더 오래 재시도 (지수 백오프, 최대 3초 간격)
          setTimeout(() => load(attempt + 1), Math.min(800 * (attempt + 1), 3000));
        } else {
          // 끝까지 빈응답 — 캐시/현재 목록이 있으면 그대로 유지(옛 mock 씨앗으로 덮으면
          //   '과거 카테고리'가 되살아남). 목록이 아예 없을 때만 mock 안전망 사용.
          catAuthoritativeRef.current = false;
          setLiveCategories(prev => (Array.isArray(prev) && prev.length > 0) ? prev : (window.WV_DATA.categories || []));
        }
      }).catch(() => {
        // 오류 시 재시도 (콜드스타트 대비). 최종 실패해도 캐시/현재 목록은 건드리지 않음.
        if (!cancelled && attempt < 8) setTimeout(() => load(attempt + 1), Math.min(800 * (attempt + 1), 3000));
      });
    };
    load();
    return () => { cancelled = true; };
  }, []);

  // Override admin user identity from tweaks (for the demo admin's name field)
  React.useEffect(() => {
    const admin = window.WV_DATA.users.find(u => u.role === "admin");
    if (admin) {
      admin.name = t.adminName || admin.name;
      admin.dept = t.adminDept || admin.dept;
    }
  }, [t.adminName, t.adminDept]);

  // Apply primaryColor to CSS variable
  React.useEffect(() => {
    document.documentElement.style.setProperty("--primary", t.primaryColor);
    document.documentElement.style.setProperty("--primary-soft", t.primaryColor + "1a");
    document.documentElement.style.setProperty("--primary-soft-2", t.primaryColor + "2e");
  }, [t.primaryColor]);

  // 인쇄(PDF 저장) 시 파일명이 되는 document.title을 현재 화면에 맞춰 자동 설정.
  //   (기본 브라우저 탭 제목 '윌앤비전 통합 안전보건 플랫폼'이 모든 PDF에 붙던 문제 해결)
  //   위험성평가는 종류(최초/정기/수시)·사업장·시기를 붙임. MSDS 서식생성은 자체 팝업 창에서
  //   제품명으로 저장하므로 여기서 제외, 위험성평가 전체출력도 자체 파일명 사용.
  React.useEffect(() => {
    const RISK_TYPE_KO = { initial: "최초", regular: "정기", occasional: "수시" };
    const sanitize = (s) => String(s || "").replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
    const titleForRoute = (r) => {
      const n = r && r.name;
      if (!n || n === "risk-print-all") return null;
      if (n.indexOf("risk-") === 0) {
        let c = null; try { c = JSON.parse(localStorage.getItem("wv_risk_evalContext") || "null"); } catch (e) {}
        const type = c && RISK_TYPE_KO[c.type] ? RISK_TYPE_KO[c.type] : "";
        const site = c ? sanitize(c["사업장명"] || c.company) : "";
        const when = c ? (c.type === "occasional" ? sanitize(c.date) : (c.year ? c.year + "년" : "")) : "";
        return ["위험성평가", type, site, when].filter(Boolean).join("_") || "위험성평가";
      }
      const MAP = {
        "msds-ledger": "MSDS관리대장",
        "msds-hazard-list": "작업환경측정_특수건강진단_유해인자목록표",
        "education-log": "교육일지", "education-log-list": "교육일지", "education-log-new": "교육일지",
        "education-attendee-sheet": "교육_참석자명단", "education-photo-board": "교육_사진대지",
        "field-inspection": "현장점검보고서",
        "tool-worker-survey": "근무환경조사표",
        "law-check": "안전보건관계법령_이행여부_점검표",
        "site-budget": "안전보건예산_편성표",
        "supervisors": "사업장별_관리감독자_현황",
        "tool-safety-signs": "안전보건표지",
        "tool-org-chart": "안전보건관리조직도",
        "legal-checker": "법규진단결과",
      };
      return MAP[n] || null;
    };
    let saved = null;
    const onBefore = () => { const tt = titleForRoute(route); if (tt) { saved = document.title; document.title = tt; } };
    const onAfter = () => { if (saved != null) { document.title = saved; saved = null; } };
    window.addEventListener("beforeprint", onBefore);
    window.addEventListener("afterprint", onAfter);
    return () => { window.removeEventListener("beforeprint", onBefore); window.removeEventListener("afterprint", onAfter); };
  }, [route]);

  const refreshPosts = () => {
    window.WV_API.getPosts().then(data => {
      if (data) {
        const mapped = (data.length > 0 ? data : []).map(p => ({
          ...p,
          id: String(p.id || p.rowNumber),
          dueAt: p.dueAt || p.dueat || "",
          mustRead: p.mustRead === "true" || p.mustread === "true" || false,
          hasSubmission: p.hasSubmission === "true" || p.hassubmission === "true" || false,
          submissionTarget: Number(p.submissionTarget || p.submissiontarget || 0),
          pinned: p.pinned === "true" || false,
          priority: p.priority || "normal",
          content: p.content || p.body || "",
          attachments: p.attachments || "",
        }));
        window.WV_DATA.posts = mapped;
        setLivePosts(mapped);
      }
    }).catch(() => {});
  };

  const submitCompose = (savedCatId) => {
    setComposing(null);
    setCatRefreshKey(k => k + 1);
    refreshPosts();
    if (savedCatId) onNav({ name: "category", id: savedCatId });
  };

  const login = (user) => {
    window.WV_API._sitesCache = null;   // 앞 계정이 받아 둔 사업장 목록을 다음 계정이 보지 않게 비운다
    const payload = { userId: user.id, at: Date.now() };
    localStorage.setItem(AUTH_KEY, JSON.stringify(payload));
    localStorage.setItem("wv_user", JSON.stringify(user));
    setCurrentUserData(user);
    setAuth(payload);
    const hashRoute = hashToRoute(window.location.hash);
    setRoute(hashRoute.name !== "dashboard" ? hashRoute : { name: "dashboard" });
  };
  const logout = () => {
    window.WV_API._sitesCache = null;   // 앞 계정이 받아 둔 사업장 목록을 다음 계정이 보지 않게 비운다
    fetch("/api/logout", { method: "POST" }).catch(() => {}); // 세션 쿠키 제거
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem("wv_user");
    setCurrentUserData(null);
    setAuth(null);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  };

  window.__setView = (v) => setTweak("view", v);
  const onNav = (r) => {
    // at: 같은 메뉴를 다시 눌러도 위험성평가가 종류 선택(최초·정기·수시)부터 새로 열리게 한다
    setRoute(r && r.name === "risk-assessment" ? { ...r, at: Date.now() } : r);
    const h = routeToHash(r);
    if (h) window.history.pushState(null, "", h);
    else window.history.pushState(null, "", window.location.pathname + window.location.search);
    window.scrollTo({ top: 0 });
  };
  React.useEffect(() => {
    const onHash = () => {
      // pushState 는 popstate 를 일으키지 않으므로 여기 오는 것은 모두 뒤로·앞으로 가기다(예전에는 첫 번째를 건너뛰어 두 번 눌러야 했다)
      const r = hashToRoute(window.location.hash);
      // 평가 단계 화면에서 뒤로 가면 보던 목록으로
      if (r.name === "risk-assessment" && /^risk-(?!assessment|guide|rule)/.test(route.name)) r.list = true;
      setRoute(r);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onHash);
    return () => window.removeEventListener("popstate", onHash);
  }, [route.name]);
  const onCompose = (categoryId) => setComposing({ categoryId: categoryId || (route.id) });
  const closeCompose = () => setComposing(null);
  // 지금 화면에 필요한 화면 파일(글쓰기 중이면 게시판 파일)
  const jsx = useJsxFiles(composing ? ["pages-board"] : (ROUTE_JSX[route.name] ? [ROUTE_JSX[route.name]] : []));

  // ── Not logged in: show login screen ──
  if (!auth) {
    return (
      <div className="app-shell-login" data-mood={t.mood} data-dark={t.dark}>
        <LoginScreen onLogin={login} />
        {/* 화면에 띄우지 않고 맨 아래에 이어 붙인다(버튼이나 신청서 글을 가리지 않게) */}
        <div className="login-foot" style={{ padding: "12px 16px", textAlign: "center", fontSize: 12, color: "var(--fg-3)" }}>
          <a href="docs/privacy-policy.pdf" target="_blank" rel="noopener noreferrer" style={{ color: "var(--fg-2)", fontWeight: 700, textDecoration: "none" }}>개인정보처리방침</a>
          <span style={{ margin: "0 8px", color: "var(--fg-4)" }}>·</span>
          ⓒ {new Date().getFullYear()} (주)윌앤비전
        </div>
        <TweaksPanel>
          <TweakSection label="무드 / 톤" />
          <TweakRadio label="전체 무드" value={t.mood}
            options={[
              { value: "minimal", label: "미니멀" },
              { value: "warm", label: "따뜻" },
              { value: "technical", label: "테크" },
            ]}
            onChange={(v) => setTweak("mood", v)} />
          <TweakToggle label="다크모드" value={t.dark} onChange={(v) => setTweak("dark", v)} />
          <TweakSection label="컬러" />
          <TweakColor label="메인 컬러" value={t.primaryColor}
            options={PRIMARY_OPTIONS}
            onChange={(v) => setTweak("primaryColor", v)} />
        </TweaksPanel>
      </div>
    );
  }

  // ── Logged in ──
  const currentUser = currentUserData || window.WV_DATA.users.find(u => u.id === auth.userId);
  if (!currentUser) {
    // stale session
    logout();
    return null;
  }

  // ── 최초 로그인 비밀번호 강제 변경: 변경 전에는 전체 화면 차단 ──
  if (currentUser.mustChangePw) {
    return (
      <div className="app-shell-login" data-mood={t.mood} data-dark={t.dark}>
        <ForcePasswordChange
          user={currentUser}
          onLogout={logout}
          onDone={(u) => {
            // 바꾸기 전에는 서버가 자료를 주지 않으므로, 새로 고쳐서 메뉴와 목록을 처음부터 받는다
            try { localStorage.setItem("wv_user", JSON.stringify(u)); window.location.reload(); } catch (e) { setCurrentUserData(u); }
          }}
        />
      </div>
    );
  }

  // Preview role override (Tweaks panel only — for design review)
  const actualRole = currentUser.role;
  const effectiveRole = t.previewRole === "actual" ? actualRole : t.previewRole;
  const role = effectiveRole;
  const previewing = effectiveRole !== actualRole;

  // The user object whose name appears in chrome — actual or simulated
  const displayUser = previewing
    ? (window.WV_DATA.users.find(u => u.role === effectiveRole) || currentUser)
    : currentUser;

  return (
    <div className="app has-topnav" data-mood={t.mood} data-dark={t.dark}
         style={{ "--fs": `${t.fontSize}px` }}>
      {netErr && (
        <div className="no-print" style={{ position: "fixed", left: "50%", bottom: 18, transform: "translateX(-50%)", zIndex: 300, background: "#1f2937", color: "#fff", padding: "11px 16px", borderRadius: 12, boxShadow: "0 8px 24px rgba(0,0,0,.3)", fontSize: 13.5, display: "flex", gap: 12, alignItems: "center", maxWidth: "92vw" }}>
          <span>서버 응답이 늦거나 실패해서 일부 목록이 비어 보일 수 있습니다. 등록한 자료가 지워진 것은 아닙니다.</span>
          <button onClick={() => window.location.reload()} style={{ flex: "none", background: "#fff", color: "#111827", border: 0, borderRadius: 8, padding: "6px 12px", fontWeight: 700, cursor: "pointer" }}>다시 불러오기</button>
        </div>
      )}
      <TopNav route={route} onNav={onNav} role={role} currentUser={displayUser} onLogout={logout} onUpdateProfile={(updated) => setCurrentUserData(updated)} categories={liveCategories} menuOrder={menuOrder} menuHidden={menuHidden} menuLabels={menuLabels} promotedCats={promotedCats} menuMoves={menuMoves} onNavModel={setNavModel} />
      <main className="main">
        {previewing && (
          <div className="preview-banner">
            <Icon name="eye" size={12} />
            디자인 미리보기 모드 — 실제 로그인은 <b>{D.roles.find(r => r.id === actualRole)?.name}</b>이지만 <b>{D.roles.find(r => r.id === effectiveRole)?.name}</b> 화면을 미리보고 있습니다.
            <button onClick={() => setTweak("previewRole", "actual")}>실제 권한으로 복귀</button>
          </div>
        )}
        <TopBar role={role} currentUser={displayUser}
          searchableItems={(() => {
            const items = [];
            // 1. 정적 페이지 (사이드바 메뉴)
            const _canApprove = !!(window.WV_DATA?.can?.[role]?.approve);
            const STATIC_PAGES = [
              { label: "대시보드", route: { name: "dashboard" } },
              { label: _canApprove ? "이행사항 제출 현황" : "이행사항 제출", route: { name: "submissions" } },
              { label: "위험성평가", route: { name: "risk-assessment" } },
              { label: "안전보건교육 - 교육일지 작성", route: { name: "education-log-new" } },
              { label: "안전보건교육 - 교육일지 조회", route: { name: "education-log-list" } },
              { label: "교육 참석자 명단", route: { name: "education-attendee-sheet" } },
              { label: "교육 사진대지", route: { name: "education-photo-board" } },
              { label: "결재함", route: { name: "approval-inbox" } },
              { label: "결재 작성/기안", route: { name: "approval-compose" } },
              { label: "MSDS 서식 생성", route: { name: "msds-generate" } },
              { label: "카테고리 관리", route: { name: "manage-categories" } },
              { label: "사용자 관리", route: { name: "manage-users" } },
              { label: "사업장 관리", route: { name: "manage-sites" } },
              { label: "역할 관리", route: { name: "manage-roles" } },
              { label: "회원가입 승인 관리", route: { name: "manage-approvals" } },
              { label: "직원 문의 해결", route: { name: "staff-help" } },
            ];
            STATIC_PAGES.filter(p => role === "admin" || !["manage-categories", "manage-users", "manage-roles", "manage-approvals", "manage-banners", "staff-help"].includes(p.route.name))
              .forEach(p => items.push({ type: "page", label: p.label, sublabel: "메뉴 페이지", route: p.route }));

            // 2. 카테고리
            (liveCategories || []).forEach(c => items.push({
              type: "category", label: c.name, sublabel: `카테고리${c.approval ? " · 결재 카테고리" : ""}`,
              route: { name: "category", id: c.id },
            }));

            // 3. 게시글
            (livePosts || []).forEach(p => {
              const cat = (liveCategories || []).find(c => c.id === p.categoryId);
              items.push({
                type: "post", label: p.title || "(제목 없음)",
                sublabel: `게시글${cat ? " · " + cat.name : ""}${p.author ? " · " + p.author : ""}`,
                route: { name: "post", id: p.id },
              });
            });

            // 4. 위험성평가 (localStorage)
            try {
              const evalList = window.WV_riskVisibleList ? window.WV_riskVisibleList() : [];   // 이 계정에 보여도 되는 것만
              evalList.forEach(ev => {
                items.push({
                  type: "risk-eval",
                  label: ev.사업장명 || ev.evalId,
                  sublabel: `위험성평가${ev.company ? " · " + ev.company : ""}${ev.year ? " · " + ev.year : ""}${ev.type ? " · " + ev.type : ""}`,
                  onClick: () => {
                    // evalContext 설정 후 단계 안내로 이동
                    try { localStorage.setItem("wv_risk_evalContext", JSON.stringify(ev)); } catch(e) {}
                    onNav({ name: "risk-overview" });
                  },
                });
              });
            } catch (e) {}

            return items;
          })()}
          onNav={onNav}
          onCompose={() => onCompose(route.id || null)}
          onLogout={logout}
          onUpdateProfile={(updated) => setCurrentUserData(updated)} />
        {route.back && (
          <div className="content" style={{ paddingBottom: 0 }}>
            <button className="btn btn-secondary" onClick={() => onNav(route.back)}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
              ← {route.backLabel ? `${route.backLabel}(으)로 돌아가기` : "뒤로가기"}
            </button>
          </div>
        )}
        <div className={"wv-shell" + (navModel && Array.isArray(navModel.items) && navModel.items.length >= 2 && route.name !== "dashboard" ? " has-rail" : "")}>
        {navModel && Array.isArray(navModel.items) && navModel.items.length >= 2 && route.name !== "dashboard" && <WV_LeftNav model={navModel} />}
        <div className="wv-view">
        {(!jsx.ready || (ROUTE_JSX[route.name] === "pages-risk" && !composing && !riskSynced && currentUserData && currentUserData.id != null)) ? (
          /* 위험성평가는 서버 내용을 다 받은 뒤에 연다. 먼저 열면 옛 내용이 보이고, 그대로 저장하면 다른 사람이 쓴 새 내용을 덮는다 */
          <JsxLoading error={jsx.error} onRetry={jsx.retry} />
        ) : composing ? (
          <Compose catId={composing.categoryId} onCancel={closeCompose} onSubmit={submitCompose} role={role} categories={liveCategories} />
        ) : (["manage-categories", "manage-banners", "manage-approvals", "manage-users", "manage-roles", "staff-help"].includes(route.name) && role !== "admin") ? (
          <div className="content" style={{ maxWidth: 560 }}>
            <h1 className="content-title">접근 권한이 없습니다</h1>
            <p className="meta" style={{ marginTop: 6 }}>이 화면은 시스템 관리자만 사용할 수 있습니다.</p>
            <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={() => onNav({ name: "dashboard" })}>홈으로 가기</button>
          </div>
        ) : route.name === "dashboard" ? (
          <Dashboard role={role} onNav={onNav} currentUser={currentUser} categories={liveCategories} />
        ) : route.name === "category" ? (
          <CategoryView key={`cat-${route.id}-${route.dept || ""}-${route.sub || ""}-${catRefreshKey}`} catId={route.id} initDept={route.dept} initSub={route.sub} view={view} onNav={onNav} onCompose={onCompose} role={role} currentUser={currentUser} categories={liveCategories} />
        ) : route.name === "post" ? (
          <PostDetail postId={route.id} onNav={onNav} role={role} />
        ) : route.name === "post-edit" ? (
          <Compose
            catId={route.data?.categoryId}
            editPost={route.data}
            onCancel={() => onNav({ name: "post", id: route.id })}
            onSubmit={(catId) => { setCatRefreshKey(k => k + 1); onNav({ name: "category", id: catId }); }}
            role={role}
            categories={liveCategories}
          />
        ) : route.name === "submissions" ? (
          <SubmissionsView onNav={onNav} role={role} currentUser={currentUser} focusSite={route.site} />
        ) : route.name === "manage-categories" ? (
          <ManageCategoriesView onNav={onNav} onCategoryUpdate={(cats) => {
            setLiveCategories(cats);
            // 캐시도 갱신 → 새로고침 시 옛 카테고리(옛 유형)가 잠깐 뜨는 것 방지
            try { localStorage.setItem(CAT_CACHE_KEY, JSON.stringify(cats)); } catch (e) {}
          }} onMenuOrderChange={(order) => setMenuOrder(order)} onMenuHiddenChange={(hidden) => setMenuHidden(hidden)} onMenuLabelsChange={(labels) => setMenuLabels(labels)}
            promotedCats={promotedCats} onPromotedChange={(ids) => setPromotedCats(ids)}
            menuMoves={menuMoves} onMenuMovesChange={(mv) => setMenuMoves(mv)} />
        ) : route.name === "manage-users" ? (
          <ManageUsersView currentUser={currentUser} />
        ) : route.name === "manage-approvals" ? (
          <SignupApprovalView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "manage-roles" ? (
          <ManageRolesView />
        ) : route.name === "staff-help" ? (
          <StaffHelpView onNav={onNav} openId={route.open} />
        ) : route.name === "manage-banners" ? (
          <BannerManageView currentUser={currentUser} />
        ) : route.name === "manage-sites" ? (
          <ManageSitesView onNav={onNav} currentUser={currentUser} role={window.WV_isSiteViewer(currentUser) ? "viewer" : role}
            onUserRefresh={async () => {
              // 팀 계정이 사업장 추가로 siteIds가 바뀌었을 때, 현재 로그인 사용자를 서버 기준으로 갱신
              try {
                const res = await fetch("/api/users");
                const data = await res.json();
                const fresh = (data.users || []).find(u => String(u.id) === String(currentUser.id));
                if (fresh) { setCurrentUserData(fresh); localStorage.setItem("wv_user", JSON.stringify(fresh)); }
              } catch (e) {}
            }} />
        ) : route.name === "education-log" ? (
          <EducationLogView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "education-log-new" ? (
          <EducationLogForm onNav={onNav} currentUser={currentUser} editData={route.data} />
        ) : route.name === "education-log-list" ? (
          <EducationLogList onNav={onNav} currentUser={currentUser} role={role} />
        ) : route.name === "education-attendee-sheet" ? (
          <EducationAttendeeSheet onNav={onNav} currentUser={currentUser} />
        ) : route.name === "education-photo-board" ? (
          <EducationPhotoBoard onNav={onNav} currentUser={currentUser} />
        ) : route.name === "approval-inbox" ? (
          <ApprovalInbox onNav={onNav} currentUser={currentUser} categories={liveCategories} />
        ) : route.name === "approval-compose" ? (
          <ApprovalCompose onNav={onNav} currentUser={currentUser} categories={liveCategories} />
        ) : route.name === "approval-detail" ? (
          <ApprovalDetail onNav={onNav} docId={route.id} currentUser={currentUser} />
        ) : route.name === "msds-generate" ? (
          <MsdsGeneratorView onNav={onNav} currentUser={currentUser} role={role} />
        ) : route.name === "msds-ledger" ? (
          <MsdsLedgerView onNav={onNav} currentUser={currentUser} role={role} />
        ) : route.name === "msds-hazard-list" ? (
          <MsdsHazardListView onNav={onNav} currentUser={currentUser} role={role} />
        ) : route.name === "tool-safety-signs" ? (
          <SafetySignsView onNav={onNav} />
        ) : route.name === "tool-org-chart" ? (
          <OrgChartView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "field-inspection" ? (
          <FieldInspectionView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "tool-worker-survey" ? (
          <WorkerSurveyView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "safety-board" ? (
          <SafetyBoardView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "serious-disaster" ? (
          <SeriousDisasterHub onNav={onNav} currentUser={currentUser} initialDoc={route.doc} />
        ) : route.name === "sd-intro" ? (
          <SdIntroView onNav={onNav} />
        ) : route.name === "sd-hazard" ? (
          <SdHazardGuideView onNav={onNav} />
        ) : route.name === "team-sites" ? (
          <TeamSitesView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "supervisors" ? (
          <SupervisorsView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "site-budget" ? (
          <SiteBudgetView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "law-check" ? (
          <LawCheckView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "drill-report" ? (
          <DrillReportView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "legal-checker" ? (
          <LegalCheckerView key={(route.tab || "checker") + (route.lawQuery || "")} onNav={onNav} currentUser={currentUser} initialLawQuery={route.lawQuery || ""} initialTab={route.tab} />
        ) : route.name === "risk-rule" ? (
          <RiskRuleView onNav={onNav} role={role} currentUser={currentUser} />
        ) : route.name === "risk-guide" ? (
          <RiskGuideView key={route.tab || "overview"} onNav={onNav} currentUser={currentUser} role={role} tab={route.tab} />
        ) : route.name === "site-opendate" ? (
          <SiteOpenDateView onNav={onNav} />
        ) : route.name === "accident-rate" ? (
          <AccidentRateGuideView onNav={onNav} />
        ) : route.name === "risk-assessment" ? (
          <RiskAssessmentView key={route.at || 0} onNav={onNav} currentUser={currentUser}
            fromRiskFlow={!!route.list} />
        ) : route.name === "risk-overview" ? (
          <RiskOverviewView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-cover" ? (
          <RiskCoverView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-site" ? (
          <RiskSiteView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-criteria" ? (
          <RiskCriteriaView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-meeting" ? (
          <RiskMeetingView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-training" ? (
          <RiskTrainingView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-attendees" ? (
          <RiskAttendeesView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-meeting-photos" ? (
          <RiskMeetingPhotosView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-print-all" ? (
          <RiskPrintAllView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-hazard-types" ? (
          <RiskHazardTypesView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-table" ? (
          <RiskTableView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "risk-photos" ? (
          <RiskPhotosView onNav={onNav} currentUser={currentUser} />
        ) : route.name === "industrial-accident" ? (
          <IndustrialAccidentView onNav={onNav} currentUser={currentUser} role={role} initTab={route.tab} />
        ) : (
          <div className="content"><h1>준비 중</h1></div>
        )}
        </div>
        </div>
        <footer style={{ padding: "18px 24px", marginTop: 24, borderTop: "1px solid var(--line)", display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", justifyContent: "center", fontSize: 12.5, color: "var(--fg-3)" }}>
          <a href="docs/privacy-policy.pdf" target="_blank" rel="noopener noreferrer"
            style={{ color: "var(--fg-2)", fontWeight: 700, textDecoration: "none" }}>개인정보처리방침</a>
          <span style={{ color: "var(--fg-4)" }}>·</span>
          <span>ⓒ {new Date().getFullYear()} (주)윌앤비전. All rights reserved.</span>
          {/* 화면 버전 — 옛 화면이 남아 있는지 바로 확인할 수 있게 표시 */}
          <span style={{ color: "var(--fg-4)" }}>·</span>
          <span style={{ color: "var(--fg-4)" }}>화면 버전 {window.WV_BUILD || "-"}</span>
        </footer>
      </main>

      <TweaksPanel>
        <TweakSection label="무드 / 톤" />
        <TweakRadio
          label="전체 무드"
          value={t.mood}
          options={[
            { value: "minimal", label: "미니멀" },
            { value: "warm", label: "따뜻" },
            { value: "technical", label: "테크" },
          ]}
          onChange={(v) => setTweak("mood", v)}
        />
        <TweakToggle label="다크모드" value={t.dark} onChange={(v) => setTweak("dark", v)} />

        <TweakSection label="컬러 & 타입" />
        <TweakColor label="메인 컬러" value={t.primaryColor}
          options={PRIMARY_OPTIONS}
          onChange={(v) => setTweak("primaryColor", v)} />
        <TweakSlider label="글자 크기" value={t.fontSize} min={12} max={18} unit="px"
          onChange={(v) => setTweak("fontSize", v)} />

        <TweakSection label="레이아웃" />
        <TweakRadio label="사이드바" value={t.sidebarPos}
          options={[
            { value: "left",  label: "좌측" },
            { value: "right", label: "우측" },
            { value: "none",  label: "없음" },
          ]}
          onChange={(v) => setTweak("sidebarPos", v)} />
        <TweakRadio label="목록 보기" value={t.view}
          options={[
            { value: "list", label: "리스트" },
            { value: "card", label: "카드" },
          ]}
          onChange={(v) => setTweak("view", v)} />

        <TweakSection label="디자인 검토용 미리보기" />
        <TweakSelect
          label="권한 화면 미리보기"
          value={t.previewRole}
          options={[
            { value: "actual", label: `실제 권한 (${D.roles.find(r => r.id === actualRole)?.name})` },
            ...D.roles.map(r => ({ value: r.id, label: r.name + " 시점 미리보기" })),
          ]}
          onChange={(v) => setTweak("previewRole", v)}
        />

        <TweakSection label="관리자 계정" />
        <TweakText label="관리자 이름" value={t.adminName} onChange={(v) => setTweak("adminName", v)} />
        <TweakText label="관리자 부서" value={t.adminDept} onChange={(v) => setTweak("adminDept", v)} />

        <TweakSection label="세션" />
        <TweakButton label="로그아웃" onClick={logout} />
      </TweaksPanel>
    </div>
  );
}

const D = window.WV_DATA;

// ── 인쇄 모드 (백엔드 puppeteer가 ?print=<step>&token=<token>으로 호출) ──
// 토큰으로 백엔드에서 데이터 받아와 localStorage에 주입 → STEP 컴포넌트가 평소처럼 렌더
function PrintApp({ step, token, area }) {
  const riskJsx = useJsxFiles(["pages-risk"]);
  const [state, setState] = React.useState({
    loading: !!token,
    error: null,
    ready: !token,
  });

  React.useEffect(() => {
    if (!token) return;
    fetch(`/api/risk/print-data/${token}`)
      .then(r => {
        if (!r.ok) throw new Error(`데이터 로드 실패 (HTTP ${r.status})`);
        return r.json();
      })
      .then(data => {
        const evalId = data.ctx && data.ctx.evalId;
        if (!evalId) throw new Error('evalId 누락');
        try {
          // STEP 데이터 localStorage 주입 (각 컴포넌트가 평소 경로로 읽음)
          // ⚠️ 키 이름 주의: getEvalContext()가 읽는 RISK_EVAL_CTX_KEY = "wv_risk_evalContext"
          localStorage.setItem('wv_risk_evalContext', JSON.stringify(data.ctx));
          if (data.ctx.company) localStorage.setItem('wv_risk_company', data.ctx.company);
          if (data.coverData)    localStorage.setItem(`wv_risk_cover_${evalId}`,    JSON.stringify(data.coverData));
          if (data.siteData)     localStorage.setItem(`wv_risk_site_${evalId}`,     JSON.stringify(data.siteData));
          if (data.meetingData)  localStorage.setItem(`wv_risk_meeting_${evalId}`,  JSON.stringify(data.meetingData));
          if (data.trainingData) localStorage.setItem(`wv_risk_training_${evalId}`, JSON.stringify(data.trainingData));
          if (data.photosData)   localStorage.setItem(`wv_risk_photos_${evalId}`,   JSON.stringify(data.photosData));
          (data.tableSheets || []).forEach(t => {
            localStorage.setItem(`wv_risk_table_${evalId}_${t.area}`, JSON.stringify(t.data));
          });
        } catch (e) { console.error('localStorage 주입 실패:', e); }
        setState({ loading: false, error: null, ready: true });
      })
      .catch(e => setState({ loading: false, error: e.message, ready: false }));
  }, []);

  if (!riskJsx.ready) return <div style={{padding:40, fontSize:14, color: riskJsx.error ? '#b91c1c' : '#666'}}>{riskJsx.error ? '화면 파일을 불러오지 못했습니다.' : '인쇄 화면 준비 중...'}</div>;
  if (state.error) return <div style={{padding:40, fontSize:14, color:'#b91c1c'}}>PDF 데이터 로드 오류: {state.error}</div>;
  if (state.loading) return <div style={{padding:40, fontSize:14, color:'#666'}}>인쇄 데이터 로드 중...</div>;
  if (!state.ready) return null;

  const dummyNav = () => {};
  const dummyUser = { name: '인쇄', role: 'admin' };
  const Comp = {
    cover:    window.RiskCoverView,
    site:     window.RiskSiteView,
    meeting:  window.RiskMeetingView,
    table:    window.RiskTableView,
    photos:   window.RiskPhotosView,
    training: window.RiskTrainingView,
  }[step];

  if (!Comp) return <div style={{padding:40}}>알 수 없는 STEP: {step}</div>;

  return (
    <div className="print-app-mode">
      <style>{`
        body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
        .sidebar, aside, nav[role="navigation"], .top-bar, .preview-banner { display: none !important; }
        .no-print { display: none !important; }
        .app, .app-main, .layout, .layout-main, main { display: block !important; grid-template-columns: 1fr !important; padding: 0 !important; margin: 0 !important; max-width: none !important; }
        .content { padding: 0 !important; max-width: none !important; }
        /* ⭐ 표지 외 STEP의 인라인 minHeight: 1100 무효화 — A4 사용영역(~1009px)보다 커서
           1px만 넘어가도 빈 페이지 추가됨. 자연 흐름으로 풀어 빈 페이지 제거 */
        body .print-app-mode .risk-print-area:not(.cover-page),
        body .print-app-mode .train-print-area,
        body .print-app-mode .photos-print-area {
          min-height: 0 !important;
        }

        /* ⭐ 표지(cover-page) — RISK_STYLE의 .risk-print-area.cover-page (specificity 0,2,0 + !important)을
           이기려면 body 추가해서 (0,3,1) 로 specificity 올림. !important + 더 높은 specificity → 확실히 이김 */
        body .print-app-mode .risk-print-area.cover-page {
          position: relative !important;
          top: auto !important; left: auto !important; right: auto !important; bottom: auto !important;
          width: 180mm !important;
          height: 267mm !important;
          max-height: 267mm !important;
          min-height: 267mm !important;
          margin: 0 auto !important;
          padding: 15mm 18mm !important;
          box-sizing: border-box !important;
          overflow: hidden !important;
          display: flex !important;
          flex-direction: column !important;
          page-break-after: avoid !important;
          page-break-inside: avoid !important;
        }
        /* @media print 안에서도 한 번 더 보강 (puppeteer는 print mode로 렌더링) */
        @media print {
          body .print-app-mode .risk-print-area.cover-page {
            position: relative !important;
            top: auto !important; left: auto !important; right: auto !important; bottom: auto !important;
            width: 180mm !important;
            height: 267mm !important;
            max-height: 267mm !important;
            min-height: 267mm !important;
            margin: 0 auto !important;
            padding: 15mm 18mm !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            display: flex !important;
            flex-direction: column !important;
          }
        }
      `}</style>
      <Comp onNav={dummyNav} currentUser={dummyUser} />
    </div>
  );
}

const _printParams = (() => {
  if (typeof window === "undefined") return null;
  const p = new URLSearchParams(window.location.search);
  const step = p.get("print");
  if (!step) return null;
  return { step, token: p.get("token"), area: p.get("area") };
})();

const root = ReactDOM.createRoot(document.getElementById("root"));
if (_printParams) {
  root.render(<PrintApp step={_printParams.step} token={_printParams.token} area={_printParams.area} />);
} else {
  root.render(<App />);
}
