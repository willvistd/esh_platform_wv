require('dotenv').config(); // 로컬 .env 자동 로드 (Railway는 env vars 직접 주입)
// redeploy: GEMINI_API_KEY 환경변수 적용을 위한 재배포 트리거 (2026-08-27)
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const https = require('https');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const judge = require('./judge'); // 규제 판정 엔진(작업환경측정·특수건강진단 등)
// PDF 텍스트 추출 — lib 경로를 직접 require해 pdf-parse의 디버그(샘플파일 읽기) 회피
let pdfParse = null;
try { pdfParse = require('pdf-parse/lib/pdf-parse.js'); } catch (_) { try { pdfParse = require('pdf-parse'); } catch (_) {} }

// ── 세션 (HMAC 서명 쿠키, 무상태) ──
// SESSION_SECRET 권장. 없으면 PGPASSWORD 기반 파생(재시작에도 안정 — 새 env 없이 동작)
const SESSION_SECRET = process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update('wv-session|' + (process.env.PGPASSWORD || 'dev')).digest('hex');
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7일
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const signSession = (user, sid) => {
  const payload = b64u(JSON.stringify({ uid: user.id, role: user.role, sid: sid || '', exp: Date.now() + SESSION_TTL_MS }));
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
};
const verifySession = (token) => {
  try {
    if (!token) return null;
    const [payload, sig] = String(token).split('.');
    const expect = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    if (!sig || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.exp || Date.now() > data.exp) return null;
    return data; // { uid, role, exp }
  } catch { return null; }
};
const getCookie = (req, name) => {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
};

// ── 비밀번호 해싱 헬퍼 (평문↔해시 전환기 안전) ──
const hashPw = (pw) => bcrypt.hashSync(String(pw), 10);
const isHashed = (v) => typeof v === 'string' && v.startsWith('$2');
// 저장값이 해시면 bcrypt 비교, 아직 평문이면 직접 비교(마이그레이션 과도기 호환)
const verifyPwOne = (input, stored) => {
  if (stored == null) return false;
  const s = String(stored);
  return isHashed(s) ? bcrypt.compareSync(String(input), s) : String(input) === s;
};
//   ⚠ 로그인은 입력한 비밀번호의 앞뒤 공백을 지우는데, 계정 만들기·편집·일괄 등록은 공백을 지우지 않고 저장한다.
//     그래서 앞뒤에 공백이 섞인 비밀번호(휴대폰 자판·복사 붙여넣기에서 잘 생김)로 만든 계정은
//     **비밀번호가 맞는데도 영영 로그인이 안 됐다.** 지운 것과 안 지운 것을 모두 맞춰 본다.
//   맞으면 '실제로 맞은 입력값'을 돌려준다(틀리면 null). 평문 계정을 해시로 올릴 때 이 값을 써야
//   공백이 섞인 입력이 그대로 굳어 다음부터 못 들어가는 일이 없다.
const matchPw = (input, stored) => {
  const raw = String(input == null ? '' : input);
  if (verifyPwOne(raw, stored)) return raw;
  const trimmed = raw.trim();
  if (trimmed !== raw && verifyPwOne(trimmed, stored)) return trimmed;
  return null;
};
// 계정을 만들 때 비밀번호 앞뒤에 빈칸이 섞여 저장된 계정 (2026-12-24)
//   화면은 로그인할 때 빈칸을 지우고 보내므로, 위 matchPw 만으로는 이 계정이 영영 못 들어온다. 한 번도 로그인하지 않은 계정만 빈칸을 붙여 본다.
const matchPwFirst = (input, row) => {
  const m = matchPw(input, row.password);
  if (m !== null || row.lastLoginAt || !isHashed(row.password)) return m;
  const t = String(input == null ? '' : input).trim();
  return t && [t + ' ', ' ' + t].some(x => verifyPwOne(x, row.password)) ? t : null;
};
const verifyPw = (input, stored) => matchPw(input, stored) !== null;

// ── WebSocket 폴리필 (supabase-js Node 호환) ──
if (typeof globalThis.WebSocket === 'undefined') {
  try { globalThis.WebSocket = require('ws'); } catch(e) {}
}
const { createClient: createSupabaseClient } = require('@supabase/supabase-js');
const supabase = (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY)
  ? createSupabaseClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  : null;

const app = express();
app.use(cors());
// PDF 생성 시 모든 STEP 데이터(사진 base64 포함) 전송하므로 limit 확대
app.use(express.json({ limit: '50mb' }));

// ── 서버리스(Vercel) 대비: 요청 처리 전 DB 초기화 1회 보장 ──
// 상주 서버는 아래 app.listen 전에 initDB가 돌지만, 서버리스는 콜드스타트마다 모듈이
// 새로 로드되므로 첫 요청 때 지연 초기화(캐시된 Promise로 인스턴스당 1회)한다.
let _dbReady = null;
//   ⚠ 준비가 '실패'하면 그 실패 결과를 저장해 두지 않는다(저장하면 그 서버가 살아 있는 동안 모든 요청이 계속 500).
//     실패 시 비워 두어 다음 요청이 처음부터 다시 시도한다.
//   ⚡ 속도: initDB(약 110개 쿼리)는 코드가 바뀌었을 때만 다시 돌린다.
//     initDB 코드의 지문(SCHEMA_SIG)을 DB(app_settings.schema_sig)에 남겨 두고, 같으면 쿼리 1번으로 건너뜀.
const SCHEMA_SIG = crypto.createHash('sha1').update(String(initDB)).digest('hex').slice(0, 16);
const ensureDb = () => {
  if (!_dbReady) {
    _dbReady = (async () => {
      try {
        const r = await pool.query("SELECT value FROM app_settings WHERE key='schema_sig'");
        if (r.rows[0] && r.rows[0].value === SCHEMA_SIG) return;
      } catch (e) { /* 처음 설치 등 테이블이 없으면 전체 초기화 */ }
      await initDB();
      try {
        const u = await pool.query("UPDATE app_settings SET value=$1 WHERE key='schema_sig'", [SCHEMA_SIG]);
        if (u.rowCount === 0) await pool.query("INSERT INTO app_settings (key, value) VALUES ('schema_sig', $1)", [SCHEMA_SIG]);
      } catch (e) { console.warn('schema_sig 기록 실패:', e.message); }
    })().catch((e) => { _dbReady = null; throw e; });
  }
  return _dbReady;
};
// 화면 파일(html·jsx·이미지)은 DB 준비를 기다리지 않고 바로 보냄 → API 요청만 DB 준비 후 처리
app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();
  ensureDb().then(() => next()).catch((e) => {
    console.error('DB 초기화 실패:', e);
    res.status(500).json({ error: 'DB 초기화 실패', detail: e.message || '' });
  });
});

// ── 파일 업로드 설정 ──
const uploadsDir = process.env.UPLOADS_DIR || path.join(__dirname, 'uploads');
// 로컬 디스크 저장 모드일 때만 폴더 생성. Supabase 사용/서버리스(Vercel 읽기전용 FS)에서는 불필요.
if (!supabase) {
  try { if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true }); }
  catch (e) { console.warn('uploads 폴더 생성 생략:', e.message); }
}

// 로컬 실행 시 로컬 uploads 폴더 정적 서빙 (Railway+Supabase 환경에서는 URL이 절대경로라 미사용)
if (!supabase) app.use('/uploads', express.static(uploadsDir));

// ── 프론트엔드 정적 파일 서빙 ──
const frontendDir = process.env.FRONTEND_DIR || path.join(__dirname, 'public');

// ── 첫 화면(index.html)은 서버가 직접 만들어 보냄 ──
//   배포할 때마다 화면 파일 주소(?v=...)를 자동으로 바꿔 준다.
//   (손으로 버전을 올리는 걸 깜빡하거나 CDN이 옛 파일을 들고 있어서 '예전 화면'이 계속 보이던 문제 해결)
const BUILD_ID = String(
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || ''
).slice(0, 10) || String(Date.now());
let _indexHtml = null;
app.get(['/', '/index.html'], (req, res, next) => {
  try {
    if (_indexHtml == null) {
      let html = fs.readFileSync(path.join(frontendDir, 'index.html'), 'utf8');
      // 모든 ?v=... 를 이번 배포 번호로 교체 + 화면 하단에 보이는 버전도 같은 값으로
      html = html.replace(/\?v=[A-Za-z0-9._-]+/g, '?v=' + BUILD_ID);
      html = html.replace(/window\.WV_BUILD\s*=\s*"[^"]*"/, 'window.WV_BUILD = "' + BUILD_ID + '"');
      _indexHtml = html;
    }
    res.set('Cache-Control', 'no-store, must-revalidate');
    res.type('html').send(_indexHtml);
  } catch (e) {
    console.error('index.html 생성 실패:', e.message);
    next();
  }
});
// .jsx/.js/.css/.html은 no-cache로 서빙 → 배포/수정 후 F5만 해도 최신 반영
// (브라우저가 ETag로 재검증 → 변경 없으면 304, 변경 시 새 파일. 강력 새로고침 불필요)
app.use(express.static(frontendDir, {
  setHeaders: (res, filePath) => {
    if (/\.(jsx|js|css|html)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    }
  },
}));

// ── 화면 파일(.jsx) 서버 변환 ──
//   예전엔 브라우저가 Babel(약 1.5MB)을 받아 37,000줄 JSX를 접속할 때마다 변환 → 첫 화면이 느림.
//   이제 /__jsx/파일명.jsx 로 요청하면 서버가 한 번 변환한 JS를 돌려줌(index.html 로더가 사용).
//   · 변환 옵션은 브라우저 Babel(text/babel)의 기본값과 동일 → 실행 결과 같음(소스맵만 제외)
//   · 서버 메모리 캐시(파일 수정시각·크기 기준) + Vercel CDN 캐시(s-maxage, 배포마다 새로 시작)
//   · 브라우저는 ETag로 매번 재검증(no-cache와 같은 방식) → .jsx 수정 후 F5만 해도 최신 반영
let _babel = null;
const jsxCache = new Map();
app.get('/__jsx/:file', (req, res) => {
  const file = String(req.params.file || '');
  if (!/^[A-Za-z0-9_-]+\.jsx$/.test(file)) return res.status(404).send('// not found');
  const full = path.join(frontendDir, file);
  let st;
  try { st = fs.statSync(full); } catch (e) { return res.status(404).send('// not found'); }
  const key = file + ':' + st.mtimeMs + ':' + st.size;
  let hit = jsxCache.get(key);
  if (!hit) {
    try {
      if (!_babel) _babel = require('@babel/standalone');
      const src = fs.readFileSync(full, 'utf8');
      const code = _babel.transform(src, {
        filename: file,
        presets: ['react', 'env'],
        plugins: ['transform-class-properties', 'transform-object-rest-spread', 'transform-flow-strip-types'],
        sourceMaps: false,
        targets: { browsers: undefined },
      }).code;
      hit = { code, etag: '"' + crypto.createHash('sha1').update(code).digest('hex').slice(0, 20) + '"' };
      for (const k of jsxCache.keys()) if (k.startsWith(file + ':')) jsxCache.delete(k);
      jsxCache.set(key, hit);
    } catch (e) {
      console.error('[jsx 변환 실패]', file, e.message);
      return res.status(500).type('application/javascript').send('// compile error');
    }
  }
  res.set('Content-Type', 'application/javascript; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=0, must-revalidate, s-maxage=31536000');
  res.set('ETag', hit.etag);
  if (req.headers['if-none-match'] === hit.etag) return res.status(304).end();
  res.send(hit.code);
});

// ── 도구: 안전보건표지 인쇄 (자기완결형 HTML). .html 없이도 접근 가능하게 ──
app.get('/tools/safety-signs', (req, res) => {
  res.sendFile(path.join(frontendDir, 'tools', 'safety-signs.html'));
});

// ── API 전체 인증 미들웨어 ──
// 로그인 세션 쿠키(wv_sess) 없으면 /api/* 접근 401.
// 예외(인증 불필요):
//  - /api/login, /api/logout, /api/register: 로그인/가입 자체
//  - /api/meta: 로그인 화면이 데모 여부 조회
//  - /api/hq (GET): 회원가입 화면의 본부 선택 드롭다운 (로그인 전 호출)
const AUTH_EXEMPT = [
  { method: 'POST', re: /^\/login$/ },
  { method: 'POST', re: /^\/login\/verify-otp$/ },
  { method: 'POST', re: /^\/login\/resend-otp$/ },
  { method: 'POST', re: /^\/logout$/ },
  { method: 'POST', re: /^\/register$/ },
  { method: 'GET',  re: /^\/meta$/ },
  { method: 'GET',  re: /^\/hq$/ },
];
const PW_CHANGE_ALLOWED = [
  { method: 'GET',  re: /^\/me\/?$/ },
  { method: 'POST', re: /^\/me\/change-password\/?$/ },
];
app.use('/api', async (req, res, next) => {
  if (AUTH_EXEMPT.some(r => r.method === req.method && r.re.test(req.path))) return next();
  const sess = verifySession(getCookie(req, 'wv_sess'));
  if (!sess || !Number.isInteger(sess.uid)) return res.status(401).json({ error: '로그인이 필요합니다.' });
  // 동시접속 차단(1계정 1세션): 쿠키의 sid가 서버에 저장된 현재 세션과 다르면
  //   = 다른 곳에서 로그인해 밀려난 세션 → 차단.
  // 계정이 삭제·비활성·휴면·대기 상태이거나 이미 로그아웃한 쿠키도 차단한다.
  //   (예전에는 로그인할 때만 상태를 봐서, 지운 계정이 이미 로그인한 기기에서는 최대 7일 더 쓸 수 있었다)
  //   역할(role)은 쿠키에 적힌 값 대신 DB의 현재 값을 씀(관리자가 역할을 바꾸면 다시 로그인하지 않아도 바로 반영).
  try {
    const r = await pool.query('SELECT "sessionToken", role, status, "mustChangePw" FROM users WHERE id=$1', [sess.uid]);
    const row = r.rows[0];
    // 상태 기준은 로그인(/api/login)과 같다.
    if (!row || ['pending', 'inactive', 'dormant'].includes(row.status)) {
      return res.status(401).json({ error: '사용할 수 없는 계정입니다. 관리자에게 문의하세요.' });
    }
    const cur = row.sessionToken;
    if (!cur || !sess.sid) return res.status(401).json({ error: '로그인이 필요합니다.' });   // 로그아웃한 쿠키
    if (cur !== sess.sid) {
      res.set('X-Session-Superseded', '1');
      return res.status(401).json({ error: '다른 기기/브라우저에서 로그인되어 로그아웃되었습니다.', superseded: true });
    }
    sess.role = row.role || '';
    // 첫 비밀번호를 바꾸기 전에는 비밀번호 변경 말고 아무것도 할 수 없다(화면만 가려서는 주소를 직접 불러 쓸 수 있었다)
    //   403 이 아니라 428 인 이유: 위험성평가 자동 저장이 403 을 '권한 없음'으로 보고 조용히 넘기기 때문
    if (row.mustChangePw && !PW_CHANGE_ALLOWED.some(r => r.method === req.method && r.re.test(req.path))) {
      res.set('X-Must-Change-Pw', '1');
      return res.status(428).json({ error: '비밀번호를 먼저 바꿔 주세요.', mustChangePw: true });
    }
  } catch (e) {
    // 확인하지 못했으면 통과시키지 않는다(예전에는 통과시켜, 지운 계정도 DB 오류 때 들어올 수 있었다)
    //   401 이 아니라 503: 로그아웃시키지 않고 화면이 잠시 뒤 다시 시도한다
    console.error('로그인 확인 실패:', e.message);
    return res.status(503).json({ error: '로그인 확인이 늦어지고 있습니다. 잠시 후 다시 시도해 주세요.' });
  }
  req.session = sess;
  next();
});

// ── 서버측 권한 검증 헬퍼 (화면 UI와 별개로, 각 요청의 권한을 서버에서 재확인) ──
const roleOf = (req) => (req.session && req.session.role) || '';
// 대표자(ceo)·안전보건관리책임자(hs_chief)는 안전관리자(safety)와 동일 권한(직책만 다름)
const isAdminLevel = (req) => ['admin', 'safety', 'ceo', 'hs_chief'].includes(roleOf(req));            // 관리자·안전관리자급
const isSiteMgrLevel = (req) => ['admin', 'safety', 'ceo', 'hs_chief', 'manager', 'team', 'staff', 'biz_manager'].includes(roleOf(req)); // 사업장 관리 가능
const isEduAdmin = (req) => isAdminLevel(req) || roleOf(req) === 'edu';   // 안전보건교육 전권(교육운영팀)
const isSiteAgent = (req) => ['site_manager', 'site_staff'].includes(roleOf(req));  // 현장대리인
// 팀원(지원부서) 중 사업장관리·전 사업장 열람을 받는 부서(화면 data.js WV_SUPPORT_SITE_RE와 같은 기준)
const SUPPORT_SITE_DEPT_RE = /노무지원|인사|총무|회계/;
// 채용팀 팀원과 IT사업본부 사람: 전 사업장 목록을 **보기만** 한다(소유자 요청 2026-12-24). 고치기·서류 네 가지·위험성평가는 계정에 지정된 사업장만
//   IT사업본부는 맡아 운영하는 사업장이 없는 지원부서라 팀원뿐 아니라 팀장·사업 담당자 등도 같다(화면 data.js WV_isSiteViewer 와 같은 기준)
const VIEW_SITE_DEPT_RE = /노무지원|인사|총무|회계|채용|(?<![A-Za-z])IT(?![A-Za-z])/i;   // 본인이 새로 적어 넣을 수 없는 부서(/self)
const IT_DEPT_RE = /(?<![A-Za-z])IT(?![A-Za-z])/i;
const IT_HQ_RE = /(?<![A-Za-z])IT(사업|운영)?본부/i;   // 팀원이 아닌 역할은 IT사업본부 소속만(다른 본부의 IT 담당자는 자기 사업장을 그대로 맡는다)
const IT_VIEW_ROLES = ['staff', 'biz_manager', 'manager', 'team', 'viewer', 'exec'];
const viewOnlyDept = (role, u) => {
  const t = deptTeamText(u);
  if (role === 'staff' && SUPPORT_SITE_DEPT_RE.test(t)) return false;
  if (role === 'staff' && /채용/.test(t)) return true;
  // 열람 범위를 따로 정해 둔 임원(전사·겸임 본부)은 그 범위를 그대로 따른다
  return IT_VIEW_ROLES.includes(role) && (role === 'staff' ? IT_DEPT_RE : IT_HQ_RE).test(t) && !(role === 'exec' && String((u && u.extraHqIds) || '').trim());
};
// 보기만 하는 사람이면 고칠 수 있는(계정에 지정된) 사업장 번호, 아니면 null
const isSiteViewOnly = async (req) => {
  if (!IT_VIEW_ROLES.includes(roleOf(req))) return null;
  const u = (await pool.query('SELECT dept, team, "siteIds", "extraHqIds" FROM users WHERE id=$1', [req.session && req.session.uid])).rows[0] || {};
  return viewOnlyDept(roleOf(req), u) ? csvIds(u.siteIds) : null;
};
const SITE_VIEW_ONLY_MSG = '이 부서는 사업장 목록을 보기만 할 수 있습니다. 등록이 필요하면 본사 관리자에게 문의해 주세요.';
// 이행현황판에서 '지원부서'로 보는 부서 이름(전 본부의 합친 숫자를 본다). 본인이 새로 적어 넣지 못하게 /self 에서도 쓴다
const SUPPORT_DEPT_RE = /경영지원|노무|인사|총무|회계|재무|전산|(?<![A-Za-z])IT(?![A-Za-z])|마케팅|교육운영|감사|임원실|기획/i;

// ── 부서 글자에 붙어 있는 팀 이름 떼기 ("CRM운영본부 / CRM 4팀" → 부서 "CRM운영본부", 팀 "CRM4팀") ──
//   권한 규칙(노무지원·인사·총무·회계)은 부서 글자를 보고 정해지므로, 부서를 볼 때는 반드시 deptTeamText 로 팀까지 함께 볼 것.
const noSpace = (v) => String(v || '').replace(/\s/g, '');
const deptTeamText = (u) => noSpace(u && u.dept) + '/' + noSpace(u && u.team);   // 띄어쓰기 무시(화면 WV_deptTeamKey 와 같은 기준)
// 이름이 조금 달라도 같은 팀인지(같은 본부 안에서만 비교할 것): 운영4팀 = CRM4팀 = 4팀, FM운영팀 = 운영팀
const sameTeam = (a, b) => {
  const x = noSpace(a), y = noSpace(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const px = (x.match(/^[A-Za-z]+/) || [''])[0].toUpperCase(), py = (y.match(/^[A-Za-z]+/) || [''])[0].toUpperCase();
  if (px && py && px !== py) return false;                       // CRM4팀 ≠ HR4팀
  const rx = x.slice(px.length), ry = y.slice(py.length);
  if (rx === ry) return true;
  // 조직도의 '운영N팀'만 엑셀의 'CRM N팀'·'N팀'과 같은 팀으로 본다. 번호만 같은 다른 팀(파견2팀, 영업4팀)은 묶지 않는다.
  const n = (r) => (r.match(/^(\d+)팀$/) || [])[1], op = (r) => (r.match(/^운영(\d+)팀$/) || [])[1];
  return (!!n(rx) && n(rx) === op(ry)) || (!!n(ry) && n(ry) === op(rx));
};
const deptPieces = (dept) => {
  const d = String(dept || '');
  return (/\s\/\s/.test(d) ? d.split(/\s\/\s/) : d.split('/')).map(x => x.trim()).filter(Boolean);
};
// 이미 적힌 팀이 부서 글자의 팀과 다르면 어느 쪽이 맞는지 알 수 없으므로 부서를 건드리지 않는다.
const splitDeptTeam = (dept, team) => {
  const given = String(team || '').trim();
  const pieces = deptPieces(dept);
  const teams = pieces.filter(x => /팀$/.test(x));
  if (pieces.length < 2 || teams.length !== 1) return { dept: String(dept || ''), team: given };
  if (given && !sameTeam(given, teams[0])) return { dept: String(dept || ''), team: given };
  return { dept: pieces.filter(x => x !== teams[0]).join(' / '), team: given || noSpace(teams[0]) };
};
// 부서 글자의 '○○팀' 조각(팀 칸이 비었을 때 팀장 범위를 정하는 기준과 같다)
const deptTeamPart = (d) => noSpace(String(d || '').split(/[\/·|,]/).map(x => x.trim()).find(x => /팀$/.test(x)) || '');
// ok가 false면 403 응답 후 true 반환 → 호출부에서 `if (deny(...)) return;`
const deny = (ok, res, msg) => { if (!ok) { res.status(403).json({ error: msg || '권한이 없습니다.' }); return true; } return false; };

// ── multer: Supabase면 메모리, 로컬이면 디스크 ──
const upload = multer({
  storage: supabase ? multer.memoryStorage() : multer.diskStorage({
    destination: uploadsDir,
    filename: (req, file, cb) => {
      cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname));
    },
  }),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
});

app.post('/api/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');

  if (supabase) {
    const filename = Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(req.file.originalname);
    const { error } = await supabase.storage.from('uploads').upload(filename, req.file.buffer, {
      contentType: req.file.mimetype,
      upsert: false,
    });
    if (error) return res.status(500).json({ error: error.message });
    // 공개 URL 대신 '로그인 필요 + 시간제한 서명' 경로로 저장(개인정보 보호). 아래 /api/file이 서명 URL로 리다이렉트.
    return res.json({ name: originalName, url: fileRef(filename), size: req.file.size });
  }

  // 로컬 폴백
  res.json({ name: originalName, url: `/uploads/${req.file.filename}`, size: req.file.size });
});

// 업로드 점검(관리자급): 저장소(Supabase Storage)에 작은 파일을 실제로 올렸다 지워 보고, 실패하면 그 이유를 그대로 보여줌
app.get('/api/upload-check', async (req, res) => {
  if (deny(isAdminLevel(req), res, '관리자만 확인할 수 있습니다.')) return;
  if (!supabase) return res.json({ ok: true, mode: 'local' });
  const out = { mode: 'supabase' };
  try {
    const { data: b, error: bErr } = await supabase.storage.getBucket('uploads');
    out.bucket = bErr ? { error: bErr.message } : { public: b.public, fileSizeLimit: b.file_size_limit, allowed: b.allowed_mime_types };
    const name = '_healthcheck/' + Date.now() + '.txt';
    const { error: upErr } = await supabase.storage.from('uploads').upload(name, Buffer.from('ok'), { contentType: 'text/plain', upsert: true });
    if (upErr) { out.ok = false; out.error = upErr.message; return res.json(out); }
    await supabase.storage.from('uploads').remove([name]);
    out.ok = true;
    res.json(out);
  } catch (e) { out.ok = false; out.error = e.message; res.json(out); }
});

// 업로드된 파일을 가리키는 '보호 경로'(로그인 필요). 공개 URL을 DB에 저장하지 않음.
function fileRef(objectPath) { return '/api/file?p=' + encodeURIComponent(objectPath); }
// 저장된 참조/URL에서 버킷 내 object 경로만 추출
function objectPathFromRef(ref) {
  const s = String(ref || '');
  let m = s.match(/[?&]p=([^&]+)/);                               // /api/file?p=<path>
  if (m) return decodeURIComponent(m[1]).replace(/^\/+/, '');
  m = s.match(/\/object\/(?:public|sign|authenticated)\/uploads\/([^?]+)/); // 기존 공개/서명 URL
  if (m) return decodeURIComponent(m[1]).replace(/^\/+/, '');
  if (!/[\/:]/.test(s)) return s;                                 // 파일명만 저장된 경우
  return '';
}

// ── GET /api/file?p=<경로> — 로그인한 사용자에게만 '시간제한 서명 URL'로 리다이렉트 ──
//   /api 하위라 인증 미들웨어가 보호. 버킷을 비공개로 전환해도 이 경로로 파일 접근 가능.
app.get('/api/file', async (req, res) => {
  if (!supabase) return res.status(404).send('스토리지가 설정되지 않았습니다.');
  try {
    const objPath = req.query.p
      ? String(req.query.p).replace(/^\/+/, '')
      : objectPathFromRef(req.query.u || '');
    if (!objPath || objPath.includes('..')) return res.status(400).send('잘못된 파일 경로');
    // n=원래 파일 이름이 있으면, 서버가 파일을 직접 받아 '원래 이름'으로 내려보냄(한글 포함 보장).
    //   저장소에는 숫자 이름으로 저장되지만, 다운로드 시에는 Content-Disposition으로 원래 이름을 지정.
    const dlName = req.query.n ? String(req.query.n).replace(/[\r\n"\\/:*?<>|]/g, '').trim().slice(0, 180) : '';
    if (dlName) {
      const { data, error } = await supabase.storage.from('uploads').download(objPath);
      if (error || !data) return res.status(404).send('파일을 찾을 수 없습니다.');
      const buf = Buffer.from(await data.arrayBuffer());
      const asciiName = dlName.replace(/[^\x20-\x7E]/g, '_') || 'download';   // 옛 브라우저용 ASCII 대체 이름
      res.setHeader('Content-Type', (data.type && data.type !== 'application/json') ? data.type : 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(dlName)}`);
      res.setHeader('Cache-Control', 'private, max-age=60');
      return res.end(buf);
    }
    // 이름 지정 없이 '열기'(보기)는 서명 URL로 바로 리다이렉트
    const { data, error } = await supabase.storage.from('uploads').createSignedUrl(objPath, 600); // 10분
    if (error || !data || !data.signedUrl) return res.status(404).send('파일을 찾을 수 없습니다.');
    res.set('Cache-Control', 'private, max-age=300');
    return res.redirect(302, data.signedUrl);
  } catch (e) {
    res.status(500).send('파일 처리 오류');
  }
});

// ── 큰 파일 직접 업로드용 서명 URL 발급 ──
//   Vercel 서버리스는 요청 본문이 ~4.5MB로 제한되므로, 큰 파일은 이 URL로 브라우저가
//   Supabase 스토리지에 직접 PUT 업로드한다(서버를 거치지 않아 용량 제한 우회).
app.post('/api/upload-url', async (req, res) => {
  if (!supabase) return res.status(400).json({ error: '스토리지(Supabase)가 설정되지 않아 직접 업로드를 쓸 수 없습니다.' });
  try {
    const rawExt = String((req.body && req.body.ext) || '').replace(/[^.a-zA-Z0-9]/g, '').slice(0, 12);
    const ext = rawExt && rawExt.startsWith('.') ? rawExt : (rawExt ? '.' + rawExt : '');
    const filename = Date.now() + '-' + Math.round(Math.random() * 1e9) + ext;
    const { data, error } = await supabase.storage.from('uploads').createSignedUploadUrl(filename);
    if (error) return res.status(500).json({ error: error.message });
    // 저장용 URL은 공개 URL이 아니라 보호 경로(/api/file). 업로드 자체는 signedUrl로 직접 PUT.
    res.json({ path: filename, token: data.token, signedUrl: data.signedUrl, publicUrl: fileRef(filename) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Supabase 연결 창구(…pooler.supabase.com)는 포트에 따라 방식이 다르다.
//   5432 = 연결을 붙잡고 있는 방식. 전체 15개뿐이라 서버가 여러 대 뜨면 꽉 차서 'max clients reached' 로 저장·로그인·목록이 실패했다(2026-12-23).
//   6543 = 요청할 때만 빌려 쓰는 방식. 서버리스에 맞다.
//   → 환경설정이 5432 로 되어 있어도 6543 을 쓴다. 6543 에 한 번도 붙지 못하면 원래 포트로 되돌아간다.
//   ⚠ 빌려 쓰는 방식에서는 요청 사이에 연결 상태가 이어지지 않는다. SET, LISTEN, 이름 붙인 prepared statement, 세션 단위 잠금을 쓰지 말 것
//     (트랜잭션 안의 pg_advisory_xact_lock 은 괜찮다).
const PG_PORT_SET = parseInt(process.env.PGPORT || '5432');
const PG_PORT_TX = parseInt(process.env.PG_TX_PORT || '6543');
const PG_USE_TX = !!process.env.PG_TX_PORT || (PG_PORT_SET === 5432 && /pooler\.supabase\.com$/i.test(process.env.PGHOST || ''));
const pool = new Pool({
  host:     process.env.PGHOST     || 'localhost',
  port:     PG_USE_TX ? PG_PORT_TX : PG_PORT_SET,
  database: process.env.PGDATABASE || 'willvision',
  user:     process.env.PGUSER     || 'postgres',
  password: process.env.PGPASSWORD || '',
  ssl: (process.env.PGHOST || '').includes('supabase')
    ? { rejectUnauthorized: false }
    : false,
  // 서버리스(Vercel) 대비: 인스턴스당 커넥션 최소화.
  // ⚠ Supabase는 반드시 '커넥션 풀러'(포트 6543, ...pooler.supabase.com)를 PGHOST/PGPORT로 사용.
  max: parseInt(process.env.PG_POOL_MAX || '1'),
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 30000,
});
// 쉬던 연결이 서버 쪽에서 끊겨도 프로그램이 멈추지 않게 한다(다음 요청이 새로 연결함)
pool.on('error', (e) => console.warn('[DB] 쉬던 연결이 끊어졌습니다:', e.message));

// 연결 자체가 거절되면 잠깐 쉬었다 다시 연결한다. 아직 아무 명령도 보내기 전이라 저장이 두 번 되는 일은 없다.
const DB_BUSY_MSG = '지금 접속이 몰려 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
const isDbBusy = (e) => /EMAXCONN|max clients reached|too many (clients|connections)|remaining connection slots/i.test(String((e && e.message) || ''));
let pgConnectedOnce = false;
const connectOnce = pool.connect.bind(pool);
async function connectWithRetry() {
  const waits = [200, 500, 1000, 2000, 3000];
  for (let i = 0; ; i++) {
    const port = pool.options.port;
    try {
      const c = await connectOnce();
      pgConnectedOnce = true;
      return c;
    } catch (e) {
      if (isDbBusy(e)) {
        if (i < waits.length) { await new Promise((ok) => setTimeout(ok, waits[i] + Math.random() * 200)); continue; }
        console.error('[DB] 연결이 꽉 찼습니다:', e.message);
        throw Object.assign(new Error(DB_BUSY_MSG), { code: 'DB_BUSY' });
      }
      if (PG_USE_TX && !pgConnectedOnce && port !== PG_PORT_SET) {
        console.error(`[DB] ${port} 포트 연결 실패, ${PG_PORT_SET} 포트로 되돌립니다:`, e.message);
        pool.options.port = PG_PORT_SET;
        continue;
      }
      if (PG_USE_TX && !pgConnectedOnce && pool.options.port !== port) continue;   // 다른 요청이 방금 포트를 되돌렸다
      throw e;
    }
  }
}
// pool.query 도 안에서 pool.connect(콜백) 을 쓰므로 여기 한 곳만 바꾸면 모든 요청에 적용된다
pool.connect = (cb) => {
  const p = connectWithRetry();
  if (typeof cb !== 'function') return p;
  p.then((c) => cb(undefined, c, c.release), (e) => cb(e, undefined, () => {}));
};

// 데모 모드: 포트폴리오용 별도 배포에서 DEMO_MODE=true 설정 시 가짜 데이터 시딩 + 데모 안내 표시
const DEMO_MODE = /^(1|true|yes|on)$/i.test(process.env.DEMO_MODE || '');

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT, email TEXT, password TEXT,
      dept TEXT, role TEXT, status TEXT DEFAULT 'active',
      "joinedAt" TEXT, "menuOverrides" TEXT
    );
    CREATE TABLE IF NOT EXISTS posts (
      id SERIAL PRIMARY KEY,
      title TEXT, content TEXT, "categoryId" TEXT,
      "authorId" TEXT, "authorName" TEXT,
      "createdAt" TEXT, status TEXT DEFAULT 'active',
      priority TEXT DEFAULT 'normal', "dueAt" TEXT,
      pinned TEXT, "mustRead" TEXT,
      "hasSubmission" TEXT, "submissionTarget" TEXT,
      attachments TEXT
    );
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT, description TEXT, type TEXT,
      icon TEXT, "groupName" TEXT, approval BOOLEAN DEFAULT false
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    -- 홈 공지 배너(관리자 직접 입력) — 제목·내용·색·링크·노출기간
    CREATE TABLE IF NOT EXISTS banners (
      id SERIAL PRIMARY KEY,
      title TEXT,
      body TEXT,
      color TEXT DEFAULT 'blue',
      "linkRoute" TEXT,
      "linkLabel" TEXT,
      "startAt" TEXT,
      "endAt" TEXT,
      "sortOrder" INTEGER DEFAULT 0,
      active BOOLEAN DEFAULT true,
      "createdAt" TEXT
    );
    CREATE TABLE IF NOT EXISTS safety_board (
      id SERIAL PRIMARY KEY,
      title TEXT,
      "fileUrl" TEXT,
      "fileName" TEXT,
      "sortOrder" INTEGER DEFAULT 0,
      "updatedAt" TEXT
    );
    CREATE TABLE IF NOT EXISTS sites (
      id SERIAL PRIMARY KEY,
      name TEXT, region TEXT, client TEXT,
      manager TEXT, phone TEXT, status TEXT DEFAULT 'active'
    );
    CREATE TABLE IF NOT EXISTS hq (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT,
      description TEXT,
      "ownerDept" TEXT,
      "sortOrder" INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      "createdAt" TEXT
    );
    CREATE TABLE IF NOT EXISTS compliance_submissions (
      id SERIAL PRIMARY KEY,
      "siteId" INTEGER,
      "itemKey" TEXT,
      "itemLabel" TEXT,
      status TEXT DEFAULT 'submitted',
      "submittedAt" TEXT,
      "submitterUserId" INTEGER,
      "submitterName" TEXT,
      "fileName" TEXT,
      "fileUrl" TEXT,
      note TEXT,
      period TEXT,
      "createdAt" TEXT,
      "updatedAt" TEXT,
      UNIQUE ("siteId", "itemKey", period)
    );
    -- 기존 테이블이 있으면 fileUrl 컬럼 보장
    CREATE TABLE IF NOT EXISTS worker_feedback (
      id SERIAL PRIMARY KEY,
      "privacyAgreed" BOOLEAN DEFAULT false,
      "hqId" INTEGER,
      "siteName" TEXT,
      "reporterName" TEXT,
      "isAnonymous" BOOLEAN DEFAULT false,
      category TEXT,
      detail TEXT,
      "improvementSuggestion" TEXT,
      status TEXT DEFAULT 'new',
      response TEXT,
      "submitterUserId" INTEGER,
      "createdAt" TEXT,
      "respondedAt" TEXT
    );
    -- 안전보건교육 종류 마스터 (관리자가 가감)
    CREATE TABLE IF NOT EXISTS education_types (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      hours TEXT,
      content TEXT,
      "sortOrder" INTEGER DEFAULT 0,
      "createdAt" TEXT DEFAULT NOW()::TEXT,
      "updatedAt" TEXT
    );
    -- 안전보건교육 일지
    CREATE TABLE IF NOT EXISTS education_logs (
      id SERIAL PRIMARY KEY,
      "교육종류" TEXT,
      "사업장명" TEXT,
      "교육일자" TEXT,
      "시작시간" TEXT,
      "종료시간" TEXT,
      "교육시간" TEXT,
      "교육장소" TEXT,
      "강사명" TEXT,
      "강사직책" TEXT,
      "교육방법" TEXT,
      "교육내용" TEXT,
      "교육교재" TEXT,
      "대상자수_계" INTEGER DEFAULT 0,
      "대상자수_남" INTEGER DEFAULT 0,
      "대상자수_여" INTEGER DEFAULT 0,
      "실시자수_계" INTEGER DEFAULT 0,
      "실시자수_남" INTEGER DEFAULT 0,
      "실시자수_여" INTEGER DEFAULT 0,
      "미실시사유" TEXT,
      "특이사항" TEXT,
      "담당서명" TEXT,
      "검토서명" TEXT,
      "승인서명" TEXT,
      "작성자" TEXT,
      "작성일" TEXT,
      "createdAt" TEXT DEFAULT NOW()::TEXT
    );
    -- 교육 참석자 명단
    CREATE TABLE IF NOT EXISTS education_attendees (
      id SERIAL PRIMARY KEY,
      "educationId" INTEGER REFERENCES education_logs(id) ON DELETE CASCADE,
      "번호" INTEGER,
      "성명" TEXT,
      "소속" TEXT,
      "직급" TEXT,
      "사번" TEXT,
      "서명" TEXT,
      "createdAt" TEXT DEFAULT NOW()::TEXT
    );
    CREATE TABLE IF NOT EXISTS approvals (
      id SERIAL PRIMARY KEY,
      title TEXT,
      content TEXT,
      "categoryId" TEXT,
      "authorId" TEXT,
      "authorName" TEXT,
      "authorDept" TEXT,
      "preservePeriod" TEXT DEFAULT '영구',
      "createdAt" TEXT,
      status TEXT DEFAULT 'pending',
      "approvalLines" TEXT,
      "referrers" TEXT,
      "recipients" TEXT
    );
    CREATE TABLE IF NOT EXISTS approval_actions (
      id SERIAL PRIMARY KEY,
      "approvalId" INTEGER,
      "userId" TEXT,
      "userName" TEXT,
      "userDept" TEXT,
      action TEXT,
      comment TEXT,
      "actedAt" TEXT,
      step INTEGER
    );
  `);

  // MSDS 관리대장 — 사업장별로 저장한 MSDS 물질 목록
  await pool.query(`
    CREATE TABLE IF NOT EXISTS msds_ledger (
      id SERIAL PRIMARY KEY,
      "siteId" INTEGER,
      "사업장명" TEXT,
      "제품명" TEXT,
      "제조회사" TEXT,
      "개정일자" TEXT,
      "사용용도" TEXT,
      "사용빈도" TEXT,
      "비고" TEXT,
      "신호어" TEXT,
      "ghsIds" TEXT,
      "ppeIds" TEXT,
      "측정대상" TEXT,
      "특검대상" TEXT,
      "특별관리물질" BOOLEAN DEFAULT false,
      "성분" TEXT,
      "작성자" TEXT,
      "작성일" TEXT,
      "createdAt" TEXT DEFAULT NOW()::TEXT
    );
  `);

  // 위험성평가 저장소 — 계정별 key-value (기기 무관 동기화용)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS risk_store (
      owner TEXT NOT NULL,
      k TEXT NOT NULL,
      v TEXT,
      "updatedAt" TEXT DEFAULT NOW()::TEXT,
      PRIMARY KEY (owner, k)
    );
  `);

  // 기존 테이블에 approval 컬럼 없을 경우 추가
  await pool.query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS approval BOOLEAN DEFAULT false;`);
  // 산업재해: 재해구분(업무상 사고/질병/출퇴근재해) — 기존 테이블에 없으면 추가
  await pool.query(`ALTER TABLE accidents ADD COLUMN IF NOT EXISTS category TEXT;`);
  // 산업재해: 본부(관리조직) — 사업장(site) 미등록 현장(파견·고객사)의 본부를 직접 저장. 발생장소와 분리.
  await pool.query(`ALTER TABLE accidents ADD COLUMN IF NOT EXISTS "hqName" TEXT;`);
  // MSDS 관리대장: 부서(팀) — 미화팀/시설팀 등 팀별로 대장을 구분 보관.
  await pool.query(`ALTER TABLE msds_ledger ADD COLUMN IF NOT EXISTS "부서" TEXT;`);
  // MSDS 관리대장: 판정결과(JSON) — 저장 시점의 작업환경측정·특수검진 판정 전체를 보관(목록표·관리대장에서 바로 조회).
  await pool.query(`ALTER TABLE msds_ledger ADD COLUMN IF NOT EXISTS "판정결과" TEXT;`);

  // 기존 sites 테이블에 hq_id 컬럼 추가 (다른 본부에 묶기 위한 외래키)
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "hqId" INTEGER;`);
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS address TEXT;`);
  // 사업장 계약 종료일(계정 사용 가능 기한) — 비우면 무기한. 만료 시 해당 사업장 현장계정 로그인 차단.
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "expiresAt" TEXT;`);
  // ── 사업장 등록 개편(2026-09): 식별번호·계약 정보 컬럼 ──
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "orgType" TEXT;`);        // 본사/계열사
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "affiliateName" TEXT;`);  // 계열사명(계열사일 때)
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "mgmtNo" TEXT;`);         // 사업장관리번호
  await pool.query(`ALTER TABLE safety_board ADD COLUMN IF NOT EXISTS "thumbUrl" TEXT;`);  // 게시판 썸네일(PDF 첫장 이미지)
  // 반기 대응훈련 보고서(중대재해처벌법 대응) — 사업장별 저장·본사 모아보기
  await pool.query(`
    CREATE TABLE IF NOT EXISTS drill_reports (
      id SERIAL PRIMARY KEY,
      "siteId" INTEGER,
      "siteName" TEXT,
      period TEXT,
      scenario INTEGER,
      "trainDate" TEXT,
      status TEXT DEFAULT 'draft',
      data TEXT,
      reports TEXT,
      "createdBy" INTEGER,
      "createdByName" TEXT,
      "createdAt" TEXT,
      "updatedAt" TEXT,
      "submittedAt" TEXT
    );
    CREATE INDEX IF NOT EXISTS drill_reports_site_idx ON drill_reports ("siteId", period);
  `);
  // 안전보건 관계법령 이행여부 점검(중대재해처벌법 시행령 제5조) — 사업장·반기별 1건
  await pool.query(`
    CREATE TABLE IF NOT EXISTS law_checks (
      id SERIAL PRIMARY KEY,
      "siteId" INTEGER,
      "siteName" TEXT,
      period TEXT,
      status TEXT DEFAULT 'draft',
      data TEXT,
      "checkDate" TEXT,
      "createdBy" INTEGER,
      "createdByName" TEXT,
      "createdAt" TEXT,
      "updatedAt" TEXT,
      "submittedAt" TEXT
    );
    CREATE INDEX IF NOT EXISTS law_checks_site_idx ON law_checks ("siteId", period);
  `);
  // 안전보건예산 편성표(시행령 제4조 제4호) — 사업장·연도별 1건(산출내역서 바탕으로 사업장이 작성)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_budgets (
      id SERIAL PRIMARY KEY,
      "siteId" INTEGER,
      "siteName" TEXT,
      period TEXT,
      status TEXT DEFAULT 'draft',
      data TEXT,
      total NUMERIC,
      "createdBy" INTEGER,
      "createdByName" TEXT,
      "createdAt" TEXT,
      "updatedAt" TEXT,
      "submittedAt" TEXT
    );
    CREATE INDEX IF NOT EXISTS site_budgets_site_idx ON site_budgets ("siteId", period);
  `);
  // 사업장별 관리감독자 현황(시행령 제4조 제5호: 권한 부여와 평가)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_supervisors (
      id SERIAL PRIMARY KEY,
      "siteId" INTEGER,
      "siteName" TEXT,
      name TEXT,
      phone TEXT,
      jikjong TEXT,
      "hqTeam" TEXT,
      "appointedAt" TEXT,
      "eduDate" TEXT,
      "authNote" TEXT,
      "evalDate" TEXT,
      "evalResult" TEXT,
      note TEXT,
      status TEXT DEFAULT 'active',
      "createdBy" INTEGER,
      "createdByName" TEXT,
      "createdAt" TEXT,
      "updatedAt" TEXT
    );
    CREATE INDEX IF NOT EXISTS site_supervisors_site_idx ON site_supervisors ("siteId");
  `);
  await pool.query(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS departments TEXT;`);          // 자료실 부서 다중 태그(CSV)
  await pool.query(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS "videoUrl" TEXT;`);            // 교육자료 유튜브 영상 링크
  await pool.query(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS "caseScope" TEXT;`);  // 사고 사례 전파 구분(own=당사, external=중대재해(서비스업))
  await pool.query(`ALTER TABLE banners ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;`);  // 배너 이미지(있으면 이미지 배너)
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "openNo" TEXT;`);         // 사업개시번호
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "workType" TEXT;`);       // 업무내용
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "contractType" TEXT;`);   // 계약형태
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "startAt" TEXT;`);        // 계약 시작일
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "openDate" TEXT;`);       // 사업개시일자(성립일)
  await pool.query(`ALTER TABLE sites ADD COLUMN IF NOT EXISTS "altNames" TEXT;`);       // 다른 이름(원가중심점명·근로복지공단 신고 지점명) — 검색용

  // 기존 users 테이블에 셀프서비스/가입승인 컬럼 추가
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS position TEXT;`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "hqId" INTEGER;`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "extraHqIds" TEXT DEFAULT '';`);  // 겸임 본부(추가로 보는 본부 id CSV) — 두 본부 겸임 임원용
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "requestedAt" TEXT;`);
  // 최근 로그인 시각 / 비밀번호 마지막 변경 시각 (계정 목록 관리에서 표시)
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "lastLoginAt" TEXT;`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "lastLoginIp" TEXT;`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "sessionToken" TEXT;`);  // 동시접속 차단(1계정 1세션)
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "pwChangedAt" TEXT;`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "mustChangePw" BOOLEAN DEFAULT false;`);  // 최초 로그인 시 비밀번호 강제 변경
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "canAccident" BOOLEAN DEFAULT false;`);   // 산업재해 접근 허용(인사팀 일부 담당자만, 관리자는 항상 허용)
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS team TEXT DEFAULT '';`);            // 소속 팀(예: 운영3팀) — 팀장이 우리 팀 사업장만 보게 할 때 사용
  // 접속 이력(감사 로그) — 로그인마다 시간·IP·기기 기록, 이상 접속 표시
  await pool.query(`
    CREATE TABLE IF NOT EXISTS login_log (
      id SERIAL PRIMARY KEY,
      "userId" INTEGER,
      name TEXT,
      email TEXT,
      ip TEXT,
      "userAgent" TEXT,
      anomaly BOOLEAN DEFAULT false,
      at TEXT DEFAULT NOW()::TEXT
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_login_log_user ON login_log ("userId", id DESC);`);
  // 로그인 실패 횟수(아이디와 IP 는 알아볼 수 없게 바꿔서 저장, 하루 지나면 지움)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS login_fail (
      id BIGSERIAL PRIMARY KEY,
      akey TEXT NOT NULL,
      ikey TEXT NOT NULL,
      at BIGINT NOT NULL
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_login_fail_a ON login_fail (akey, at);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_login_fail_i ON login_fail (ikey, at);`);
  // 새 기기 이메일 OTP(2차 인증) — 대기 코드 + 신뢰 기기
  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_otp (
      "pendingId" TEXT PRIMARY KEY,
      "userId" INTEGER,
      "codeHash" TEXT,
      email TEXT,
      "expiresAt" BIGINT,
      attempts INTEGER DEFAULT 0,
      "createdAt" TEXT DEFAULT NOW()::TEXT
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trusted_devices (
      id SERIAL PRIMARY KEY,
      "userId" INTEGER,
      token TEXT,
      ua TEXT,
      "createdAt" TEXT DEFAULT NOW()::TEXT,
      "lastSeenAt" TEXT
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_trusted_dev ON trusted_devices ("userId", token);`);
  // 담당 사업장 ID 목록 (CSV) — site_manager/site_staff는 자기 사업장, 본사 staff는 담당 사업장
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS "siteIds" TEXT;`);
  // (예전 '팀장(manager) → 팀 공용(staff)' 자동 변환은 2026-12-11 삭제: 팀장 역할을 다시 쓰므로 매번 되돌리면 안 됨)
  // 이행사항 제출에 fileUrl 컬럼 (기존 테이블에도 보장)
  await pool.query(`ALTER TABLE compliance_submissions ADD COLUMN IF NOT EXISTS "fileUrl" TEXT;`);
  // 교육종류 숨김 플래그 (회사에서 미사용 교육은 숨김 처리)
  await pool.query(`ALTER TABLE education_types ADD COLUMN IF NOT EXISTS hidden BOOLEAN DEFAULT false;`);
  // 교육일지 추가 필드: MSDS 추가 교육내용(대상화학물질명) / 교육 실시 사유(체크박스)
  await pool.query(`ALTER TABLE education_logs ADD COLUMN IF NOT EXISTS "추가교육내용" TEXT;`);
  await pool.query(`ALTER TABLE education_logs ADD COLUMN IF NOT EXISTS "실시사유" TEXT;`);
  // 만든 계정 번호(서버가 로그인 정보로 적음). 이름은 겹칠 수 있어 본인 확인에 쓰기 어렵다
  await pool.query(`ALTER TABLE education_logs ADD COLUMN IF NOT EXISTS "authorId" INTEGER;`);
  await pool.query(`ALTER TABLE msds_ledger ADD COLUMN IF NOT EXISTS "authorId" INTEGER;`);
  // 사업장 번호. 이름만 있으면 사업장 이름을 바꿨을 때 담당자가 옛 일지를 못 고친다. 예전 일지는 이름이 딱 한 곳과 맞을 때만 한 번 채운다
  await pool.query(`ALTER TABLE education_logs ADD COLUMN IF NOT EXISTS "siteId" INTEGER;`);
  if (!(await pool.query(`SELECT 1 FROM app_settings WHERE key='edu_log_site_id_v1'`)).rowCount) {
    await pool.query(`UPDATE education_logs l SET "siteId"=m.id FROM (
        SELECT lower(regexp_replace(name,'\\s','','g')) AS k, MIN(id) AS id FROM sites WHERE COALESCE(name,'') <> '' GROUP BY 1 HAVING COUNT(*)=1
      ) m WHERE l."siteId" IS NULL AND lower(regexp_replace(COALESCE(l."사업장명",''),'\\s','','g'))=m.k`);
    await pool.query(`INSERT INTO app_settings (key, value) VALUES ('edu_log_site_id_v1','1') ON CONFLICT (key) DO NOTHING`);
  }
  // 카테고리 정렬 순서 (드래그앤드롭으로 변경)
  await pool.query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER;`);
  // 외부 링크 카테고리용 URL (type='link'일 때 클릭 시 새 탭으로 이동)
  await pool.query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS url TEXT;`);
  // 자료실(library) 카테고리용 — 썸네일 이미지 URL + 하위 분류
  await pool.query(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS "thumbUrl" TEXT;`);
  await pool.query(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS "subCategory" TEXT;`);
  // 사고 사례 전파 — 어떤 산업재해 기록에서 나온 카드인지(중복 방지·수정 연동용). 개인정보는 저장 안 함.
  await pool.query(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS "sourceAccidentId" INTEGER;`);
  // 게시글 조회수
  await pool.query(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS views INTEGER DEFAULT 0;`);
  // 기존 행 중 sortOrder NULL인 것들에 자동 부여 (id 알파벳순으로 10씩)
  await pool.query(`
    WITH ranked AS (
      SELECT id, ROW_NUMBER() OVER (ORDER BY id) * 10 AS rn
      FROM categories WHERE "sortOrder" IS NULL
    )
    UPDATE categories c SET "sortOrder" = ranked.rn
    FROM ranked WHERE c.id = ranked.id;
  `);

  // 안전보건 조직도 — scope('hq'|'site')별 1행, data는 JSON(제목·박스·연결)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS org_charts (
      scope TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      "updatedAt" TEXT
    );
    -- 산업재해 관리(통계) — 사건 1건 = 1행. 첨부는 그룹웨어에서 관리하므로 없음.
    CREATE TABLE IF NOT EXISTS accidents (
      id SERIAL PRIMARY KEY,
      "siteId" INTEGER,
      category TEXT,
      "occurredAt" TEXT,
      "occurredTimeUnknown" BOOLEAN DEFAULT false,
      location TEXT,
      "victimName" TEXT,
      "birthDate" TEXT,
      "employmentType" TEXT,
      "accidentType" TEXT,
      "agentObject" TEXT,
      "workDescription" TEXT,
      circumstances TEXT,
      severity TEXT,
      "isSerious" BOOLEAN DEFAULT false,
      "lostDays" INTEGER,
      "expectedReturnDate" TEXT,
      "reportSubmittedDate" TEXT,
      "compensationStatus" TEXT,
      "preventionMeasures" TEXT,
      "actionOwner" TEXT,
      "actionDueDate" TEXT,
      "actionCompleted" BOOLEAN DEFAULT false,
      "actionCompletedDate" TEXT,
      "riskReflected" BOOLEAN DEFAULT false,
      "createdBy" TEXT,
      "createdAt" TEXT,
      "updatedAt" TEXT
    );
    -- 연도별 근로자수(산재보험 기준) — 재해율 분모
    CREATE TABLE IF NOT EXISTS workplace_headcounts (
      "siteId" INTEGER NOT NULL,
      year INTEGER NOT NULL,
      "workerCount" INTEGER,
      "updatedAt" TEXT,
      PRIMARY KEY ("siteId", year)
    );
    -- 교육 대상 인원(이행사항 제출현황). period = 고객응대 '2026', 나머지 '2026-Q4'
    CREATE TABLE IF NOT EXISTS edu_targets (
      "siteId" INTEGER NOT NULL,
      "itemKey" TEXT NOT NULL,
      period TEXT NOT NULL,
      target INTEGER NOT NULL,
      "updatedBy" INTEGER,
      "updatedAt" TEXT,
      PRIMARY KEY ("siteId", "itemKey", period)
    );
    -- 질의회시(행정해석 Q&A) — AI 근거 정리의 실무 근거 자료
    CREATE TABLE IF NOT EXISTS legal_qa (
      id SERIAL PRIMARY KEY,
      title TEXT,
      question TEXT,
      answer TEXT,
      law TEXT,
      "sourceDate" TEXT,
      "sourceOrg" TEXT,
      "fileName" TEXT,
      "createdBy" TEXT,
      "createdAt" TEXT
    );
  `);

  // 기존 DB에 재해자 생년월일 컬럼 추가(연령대 분석용) — 이미 있으면 무시
  await pool.query('ALTER TABLE accidents ADD COLUMN IF NOT EXISTS "birthDate" TEXT');

  // 본부(HQ) 시드 — 위험성평가 코드 본부명단과 일치
  // ⚠ 1회 마커: '0건이면 만든다'만으로는 소유자가 본부 6개를 전부 지웠을 때 다음 배포에 되살아난다.
  //    처음 한 번만 돌도록 app_settings('hq_seed_v1') 로 감쌌다(2026-12-22).
  const _seeded_hq_seed_v1 = (await pool.query("SELECT 1 FROM app_settings WHERE key='hq_seed_v1'")).rowCount > 0;
  const hqExisting = _seeded_hq_seed_v1 ? { rows: [{ count: '1' }] } : await pool.query('SELECT COUNT(*) FROM hq');
  // 이미 자료가 있으면 '시드는 끝났다'고 못 박는다 → 나중에 소유자가 전부 지워도 되살아나지 않음
  if (!_seeded_hq_seed_v1 && parseInt(hqExisting.rows[0].count) > 0) await pool.query("INSERT INTO app_settings (key, value) VALUES ('hq_seed_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
  if (parseInt(hqExisting.rows[0].count) === 0) {
    await pool.query(`
      INSERT INTO hq (name, code, "ownerDept", "sortOrder", status, "createdAt") VALUES
      ('윌앤비전 FM사업본부',  'FM',   'FM사업본부',  1, 'active', NOW()::TEXT),
      ('윌앤비전 HR사업본부',  'HR',   'HR사업본부',  2, 'active', NOW()::TEXT),
      ('윌앤비전 CRM사업본부', 'CRM',  'CRM사업본부', 3, 'active', NOW()::TEXT),
      ('KBCI',                  'KBCI', 'KBCI',         4, 'active', NOW()::TEXT),
      ('동부캐리어',            'DBC',  '동부캐리어',   5, 'active', NOW()::TEXT),
      ('윌비모터스',            'WBM',  '윌비모터스',   6, 'active', NOW()::TEXT)
    `);
    console.log('[DB] 본부(HQ) 시드 6건 입력 완료');
    await pool.query("INSERT INTO app_settings (key, value) VALUES ('hq_seed_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
  }
  // 결재(1회): 예전에는 기안자 줄까지 승인 수에 넣어, 결재자가 모두 승인해도 '대기'로 남았다. 그런 문서만 '완료'로 바꾸고 번호를 남긴다
  if (!(await pool.query(`SELECT 1 FROM app_settings WHERE key='approval_stuck_v1'`)).rowCount) {
    const acted = (await pool.query('SELECT "approvalId", "userId", action FROM approval_actions')).rows;
    const fixed = [];
    for (const d of (await pool.query(`SELECT id, "approvalLines" FROM approvals WHERE status='pending'`)).rows) {
      let lines; try { lines = JSON.parse(d.approvalLines || '[]'); } catch (e) { continue; }
      const signers = Array.isArray(lines) ? lines.slice(1).filter(l => l && l.userId) : [];
      const mine = acted.filter(a => String(a.approvalId) === String(d.id));
      const ok = new Set(mine.filter(a => a.action === 'approve').map(a => String(a.userId)));
      if (!signers.length || mine.some(a => a.action === 'reject') || !signers.every(l => ok.has(String(l.userId)))) continue;
      await pool.query(`UPDATE approvals SET status='approved' WHERE id=$1`, [d.id]);
      fixed.push(d.id);
    }
    await pool.query(`INSERT INTO app_settings (key, value) VALUES ('approval_stuck_v1', $1) ON CONFLICT (key) DO NOTHING`, [JSON.stringify(fixed)]);
  }

  // ── 본부 명칭 표준화 · 지사 병합 (2026-12-22 삭제) ──
  //   예전에 이 자리에 두 블록이 있었고, 마커 없이 매 부팅 실행됐다.
  //     (1) 캐논 본부('윌앤비전 ○○사업본부')가 없으면 다시 만듦 → 소유자가 지운 본부(IT사업본부 등)가 되살아남
  //     (2) 이름에 '지사'가 든 본부를 찾아 사업장·계정을 옮기고 그 본부를 DELETE → 새로 만든 지사가 사라짐
  //   정리 작업 자체는 지난 배포들에서 이미 끝났고, 계속 두면 소유자가 화면에서 바꾼 본부를 매번 되돌리므로
  //   코드를 통째로 삭제했다(예전 코드는 git 이력에 남아 있음).
  //   ⚠ initDB 안에서 UPDATE·DELETE 로 데이터를 되돌리는 코드는 반드시 1회 실행 마커로 감쌀 것.
  //     '멱등이라 괜찮다'는 틀렸다. 소유자가 화면에서 바꾼 것을 되돌리는 것도 멱등이기 때문이다.

  // ── IT본부 계정 바로잡기(1회) — 부서에 'IT'가 든 계정이 공항본부로 잘못 들어간 것을 IT본부로 이동 ──
  //   (일괄 등록 추정 로직은 이미 IT→IT본부로 넣지만, 예전에 등록돼 공항본부로 남은 계정을 교정)
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='user_it_hq_fix_v1'")).rows[0];
    if (!mk) {
      const itHq  = (await pool.query("SELECT id FROM hq WHERE REPLACE(name,' ','') LIKE '%IT사업본부%' ORDER BY id LIMIT 1")).rows[0];
      const airHq = (await pool.query("SELECT id FROM hq WHERE REPLACE(name,' ','') LIKE '%공항사업본부%' ORDER BY id LIMIT 1")).rows[0];
      if (itHq && airHq && itHq.id !== airHq.id) {
        // dept에 대문자 'IT'가 든 계정(IT운영·IT사업본부 등)만, 공항본부에서 IT본부로 이동
        const res = await pool.query(
          `UPDATE users SET "hqId"=$1 WHERE "hqId"=$2 AND dept LIKE '%IT%'`,
          [itHq.id, airHq.id]
        );
        console.log('[DB] IT본부 계정 바로잡기: 공항→IT 이동', res.rowCount, '건');
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('user_it_hq_fix_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('IT본부 계정 바로잡기 실패:', e); }

  // ── 겸임(두 본부) 임원 자동 지정(1회) — 손치성(대구·부산)·최영준(대전·광주) ──
  //   역할 '열람 전용(viewer)' + 주 본부(hqId) + 겸임 본부(extraHqIds)로, 두 본부만 보기전용으로 열람.
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='exec_dual_hq_v1'")).rows[0];
    if (!mk) {
      const hqId = async (kw) => {
        const r = await pool.query("SELECT id FROM hq WHERE REPLACE(name,' ','') LIKE $1 ORDER BY id LIMIT 1", ['%' + kw + '%']);
        return r.rows[0] ? r.rows[0].id : null;
      };
      const daegu = await hqId('대구사업본부'), busan = await hqId('부산사업본부');
      const daejeon = await hqId('대전사업본부'), gwangju = await hqId('광주사업본부');
      const setDual = async (nm, primary, secondary) => {
        if (!primary || !secondary) { console.log(`[DB] 겸임 임원 ${nm}: 본부 못 찾음(건너뜀)`); return; }
        const r = await pool.query(
          `UPDATE users SET role='viewer', "hqId"=$1, "extraHqIds"=$2 WHERE TRIM(name)=$3 AND role <> 'admin' RETURNING id`,
          [primary, String(secondary), nm]
        );
        console.log(`[DB] 겸임 임원 ${nm}: 주=${primary} 겸임=${secondary} → ${r.rowCount}건`);
      };
      await setDual('손치성', daegu, busan);
      await setDual('최영준', daejeon, gwangju);
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('exec_dual_hq_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('겸임 임원 자동 지정 실패:', e); }

  // ── IT 계정 부서글자 정리(1회) — 부서(dept)에 'IT'와 '공항'이 함께 든 계정의 '공항' 흔적 제거 ──
  //   화면이 부서 글자를 그대로 보여주므로, 잘못 섞인 '공항사업본부'를 떼고 'IT사업본부'로 정리.
  //   진짜 공항사업본부 직원(dept에 IT 없음)은 건드리지 않음.
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='it_dept_clean_v1'")).rows[0];
    if (!mk) {
      const itHq = (await pool.query("SELECT id FROM hq WHERE REPLACE(name,' ','') LIKE '%IT사업본부%' ORDER BY id LIMIT 1")).rows[0];
      const r = await pool.query(
        `UPDATE users SET dept='IT사업본부'${itHq ? ', "hqId"=' + Number(itHq.id) : ''}
         WHERE dept LIKE '%IT%' AND dept LIKE '%공항%' RETURNING id`
      );
      console.log('[DB] IT 계정 부서글자 정리:', r.rowCount, '건');
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('it_dept_clean_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('IT 계정 부서글자 정리 실패:', e); }

  // ── 직원 개인 연락처 일괄 삭제(1회, 개인정보 보호) — 소유자 요청 ──
  //   계정의 개인 전화번호는 플랫폼에 저장하지 않음. 기존에 들어가 있던 값 전부 비움.
  //   (사업장 전화·기관 연락처 등은 users.phone이 아니라 다른 테이블이라 영향 없음)
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='user_phone_clear_v1'")).rows[0];
    if (!mk) {
      const r = await pool.query("UPDATE users SET phone='' WHERE phone IS NOT NULL AND phone <> '' RETURNING id");
      console.log('[DB] 직원 개인 연락처 일괄 삭제:', r.rowCount, '건');
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('user_phone_clear_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('직원 연락처 일괄 삭제 실패:', e); }

  // ── '충청·호남지역본부' 계정을 조직도대로 대전/광주사업본부로 분리(1회) ──
  //   옛 통합 명칭이라 대전지사·광주지사 사람이 한 덩어리로 들어가 있었음.
  //   소유자 확인 조직도 기준 명단으로 나눔. 최영준 이사는 두 지사 겸임이라 부서 글자만 정리
  //   (hqId·겸임 설정은 exec_dual_hq_v1에서 지정한 값을 그대로 둠).
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='hq_split_chungcheong_honam_v1'")).rows[0];
    if (!mk) {
      const findHq = async (kw) => {
        const r = await pool.query("SELECT id FROM hq WHERE REPLACE(name,' ','') LIKE $1 ORDER BY id LIMIT 1", ['%' + kw + '%']);
        return r.rows[0] ? r.rows[0].id : null;
      };
      const daejeon = await findHq('대전사업본부'), gwangju = await findHq('광주사업본부');
      const OLD = "(dept LIKE '%충청%' OR dept LIKE '%호남%')";
      const move = async (names, hq, label) => {
        if (!hq) { console.log('[DB] 본부 없음, 건너뜀:', label); return 0; }
        let n = 0;
        for (const nm of names) {
          const r = await pool.query(
            `UPDATE users SET "hqId"=$1, dept=$2 WHERE TRIM(name)=$3 AND role <> 'admin' AND ${OLD} RETURNING id`,
            [hq, label, nm]);
          n += r.rowCount;
        }
        return n;
      };
      const nDJ = await move(['송은정', '장기준', '문정현', '백성욱', '송혜민'], daejeon, '대전사업본부');
      const nGJ = await move(['김주영', '임종완'], gwangju, '광주사업본부');
      // 겸임 임원(최영준): 부서 글자만 정리, 본부·겸임 지정은 유지
      const rCy = await pool.query(
        `UPDATE users SET dept='대전사업본부' WHERE TRIM(name)='최영준' AND ${OLD} RETURNING id`);
      // 명단에 없어 아직 남은 사람(조직도에 없던 계정) 수 — 계정 목록에서 직접 지정 필요
      const left = await pool.query(`SELECT COUNT(*)::int AS n FROM users WHERE ${OLD}`);
      console.log('[DB] 충청·호남 분리: 대전', nDJ, '명 / 광주', nGJ, '명 / 겸임', rCy.rowCount, '명 / 남은 계정', left.rows[0].n, '명');
      await pool.query(
        "INSERT INTO app_settings (key, value) VALUES ('hq_split_chungcheong_honam_v1', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value",
        [JSON.stringify({ daejeon: nDJ, gwangju: nGJ, dual: rCy.rowCount, remaining: left.rows[0].n, at: new Date().toISOString() })]);
    }
  } catch (e) { console.error('충청·호남 본부 분리 실패:', e); }

  // ── 겸임 임원 2명 최종 설정(1회) — 소유자 확정 ──
  //   권한은 '임원(exec)'으로, 부서 표기는 맡은 두 지사가 모두 보이게.
  //   (이전 exec_dual_hq_v1에서 열람 전용(viewer)으로 넣었던 것을 교체)
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='exec_dual_hq_v2'")).rows[0];
    if (!mk) {
      const findHq = async (kw) => {
        const r = await pool.query("SELECT id FROM hq WHERE REPLACE(name,' ','') LIKE $1 ORDER BY id LIMIT 1", ['%' + kw + '%']);
        return r.rows[0] ? r.rows[0].id : null;
      };
      const daegu = await findHq('대구사업본부'), busan = await findHq('부산사업본부');
      const daejeon = await findHq('대전사업본부'), gwangju = await findHq('광주사업본부');
      const setExecDual = async (nm, primary, secondary, label) => {
        if (!primary || !secondary) { console.log('[DB] 겸임 설정 건너뜀(본부 없음):', nm); return 0; }
        const r = await pool.query(
          `UPDATE users SET role='exec', "hqId"=$1, "extraHqIds"=$2, dept=$3
             WHERE TRIM(name)=$4 AND role <> 'admin' RETURNING id`,
          [primary, String(secondary), label, nm]);
        return r.rowCount;
      };
      const a = await setExecDual('최영준', daejeon, gwangju, '대전사업본부 / 광주사업본부');
      const b = await setExecDual('손치성', daegu, busan, '대구사업본부 / 부산사업본부');
      console.log('[DB] 겸임 임원 최종 설정: 최영준', a, '명 / 손치성', b, '명');
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('exec_dual_hq_v2', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('겸임 임원 최종 설정 실패:', e); }

  // ── 임원 열람 범위 소유자 지정(1회) ──
  //   원칙: 사업본부 임원은 '자기 사업본부만'. 아래 지정된 분만 예외.
  //   extraHqIds의 '*' = 전사(윌앤비전 전체, 계열사 제외) 열람 표시.
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='exec_scope_v3'")).rows[0];
    if (!mk) {
      const findHq = async (kw) => {
        const r = await pool.query("SELECT id FROM hq WHERE REPLACE(name,' ','') LIKE $1 ORDER BY id LIMIT 1", ['%' + kw + '%']);
        return r.rows[0] ? r.rows[0].id : null;
      };
      // [이름, 주 본부(없으면 null), 겸임 본부 또는 '*'(전사), 부서 표기(없으면 그대로 둠)]
      const PLAN = [
        ['하봉수',  null,          '*',            null],
        ['황의태',  null,          '*',            null],
        ['강승일',  null,          '*',            null],
        ['최영준',  '대전사업본부', '광주사업본부', '대전사업본부 / 광주사업본부'],
        ['손치성',  '대구사업본부', '부산사업본부', '대구사업본부 / 부산사업본부'],
        ['이종림',  'HR사업본부',   '물류사업본부', 'HR사업본부 / 물류사업본부'],
        ['종용민',  '물류사업본부', null,           null],
        ['전인배',  '공항사업본부', null,           null],
        ['이주원',  '공항사업본부', null,           null],
        ['남제우',  '공항사업본부', null,           null],
        ['이재학',  'IT사업본부',   null,           null],
        ['이월재',  'FM사업본부',   null,           null],
        ['이용석',  'CRM사업본부',  null,           'CRM사업본부'],
        ['박창현',  'CRM사업본부',  null,           'CRM사업본부'],
      ];
      let ok = 0; const missed = [];
      for (const [nm, hqKw, extraKw, dept] of PLAN) {
        const primary = hqKw ? await findHq(hqKw) : null;
        if (hqKw && !primary) { missed.push(nm + '(본부없음)'); continue; }
        let extra = '';
        if (extraKw === '*') extra = '*';
        else if (extraKw) { const s = await findHq(extraKw); if (s) extra = String(s); }
        const sets = ['role=\'exec\'', '"extraHqIds"=$1'];
        const vals = [extra];
        if (primary) { vals.push(primary); sets.push('"hqId"=$' + vals.length); }
        if (dept) { vals.push(dept); sets.push('dept=$' + vals.length); }
        vals.push(nm);
        const r = await pool.query(
          `UPDATE users SET ${sets.join(', ')} WHERE TRIM(name)=$${vals.length} AND role <> 'admin' RETURNING id`, vals);
        if (r.rowCount) ok += r.rowCount; else missed.push(nm + '(계정없음)');
      }
      console.log('[DB] 임원 열람 범위 지정:', ok, '명 적용 / 못 찾음:', missed.join(', ') || '없음');
      await pool.query(
        "INSERT INTO app_settings (key, value) VALUES ('exec_scope_v3', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value",
        [JSON.stringify({ applied: ok, missed, at: new Date().toISOString() })]);
    }
  } catch (e) { console.error('임원 열람 범위 지정 실패:', e); }

  // ── 팀장들의 소속 팀 미리 채우기(1회) — 소유자 조직도 기준 ──
  //   팀원이 누구인지는 조직도에 없었으므로 팀장만 채운다. 나머지는 계정 편집의 '팀' 칸에서 지정.
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='user_team_v1'")).rows[0];
    if (!mk) {
      const TEAMS = [
        ['이현미', '운영1팀'], ['김미화', '운영3팀'], ['강장훈', '운영4팀'],
        ['노승우', 'HR2팀'], ['이월재', 'FM운영팀'], ['서웅', 'FM영업팀'],
      ];
      let n = 0;
      for (const [nm, tm] of TEAMS) {
        const r = await pool.query(
          `UPDATE users SET team=$1 WHERE TRIM(name)=$2 AND COALESCE(team,'')='' RETURNING id`, [tm, nm]);
        n += r.rowCount;
      }
      console.log('[DB] 팀장 소속 팀 채우기:', n, '명');
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('user_team_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('팀장 소속 팀 채우기 실패:', e); }

  // ── 부서 칸에 붙어 있던 팀 이름을 팀 칸으로 옮기기(1회, 소유자 요청 2026-12-23) ──
  //   엑셀로 등록할 때 "CRM운영본부 / CRM 4팀"처럼 저장돼 있었다. 소유자가 팀을 다시 입력하지 않게 자동으로 채운다.
  //   조직도 이름(운영4팀)이 적힌 사람이 있으면 같은 본부의 같은 팀 사람도 그 이름으로 맞춘다.
  //   되돌릴 수 있게 원래 부서 글자는 "deptOrig" 칸에 남긴다.
  try {
    const mk0 = (await pool.query("SELECT 1 FROM app_settings WHERE key='dept_team_split_v1'")).rows[0];
    if (!mk0) {
      await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS "deptOrig" TEXT');
      // 서버 여러 대가 동시에 켜져도 한 번만 돌고, 중간에 실패하면 통째로 취소된다
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query('SELECT pg_advisory_xact_lock(20261223)');
        const done = (await c.query("SELECT 1 FROM app_settings WHERE key='dept_team_split_v1'")).rows[0];
        if (!done) {
          const us = (await c.query('SELECT id, dept, team, role, "hqId" FROM users')).rows.map(u => {
            const pieces = deptPieces(u.dept), teams = pieces.filter(x => /팀$/.test(x));
            return { ...u, inDept: noSpace(teams[0]), grp: u.hqId != null ? 'h' + u.hqId : 'd' + noSpace(pieces[0]) };
          });
          // 이름은 팀장 것만 기준으로 삼는다(팀원 한 명의 오타가 팀 전체로 번지지 않게). 팀장끼리 다르면 통일하지 않는다.
          const lead = {};   // 본부+부서속팀이름 → 조직도 이름들
          for (const u of us) {
            const t = noSpace(u.team);
            if (u.role !== 'manager' || !t || !u.inDept || !sameTeam(t, u.inDept)) continue;
            (lead[u.grp + '|' + u.inDept] = lead[u.grp + '|' + u.inDept] || new Set()).add(t);
          }
          const official = (u) => {
            const v = lead[u.grp + '|' + u.inDept];
            return v && v.size === 1 ? [...v][0] : u.inDept;
          };
          let n = 0;
          for (const u of us) {
            if (!u.inDept) continue;
            const cur = noSpace(u.team);
            const r = splitDeptTeam(u.dept, !cur || cur === u.inDept ? official(u) : u.team);
            if (r.dept === String(u.dept || '') && r.team === String(u.team || '')) continue;
            await c.query('UPDATE users SET "deptOrig"=COALESCE("deptOrig", dept), dept=$1, team=$2 WHERE id=$3', [r.dept, r.team, u.id]);
            n++;
          }
          await c.query("INSERT INTO app_settings (key, value) VALUES ('dept_team_split_v1', $1)",
            [JSON.stringify({ moved: n, at: new Date().toISOString() })]);
          console.log('[DB] 부서·팀 분리:', n, '명');
        }
        await c.query('COMMIT');
      } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    }
  } catch (e) { console.error('부서·팀 분리 실패:', e); }

  // ── 임원 열람 범위 추가 지정(1회) — 서웅 = FM사업본부만 ──
  try {
    const mk = (await pool.query("SELECT 1 FROM app_settings WHERE key='exec_scope_v4'")).rows[0];
    if (!mk) {
      const hq = (await pool.query(
        "SELECT id FROM hq WHERE REPLACE(name,' ','') LIKE '%FM사업본부%' ORDER BY id LIMIT 1")).rows[0];
      let n = 0;
      if (hq) {
        // 이름이 '서웅' 또는 '○서웅'(성 포함)인 계정
        const r = await pool.query(
          `UPDATE users SET role='exec', "hqId"=$1, "extraHqIds"=''
             WHERE (TRIM(name)='서웅' OR TRIM(name) LIKE '%서웅') AND role <> 'admin' RETURNING id, name`, [hq.id]);
        n = r.rowCount;
        console.log('[DB] 서웅 임원 FM 지정:', n, '명', r.rows.map(x => x.name).join(','));
      }
      await pool.query(
        "INSERT INTO app_settings (key, value) VALUES ('exec_scope_v4', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value",
        [JSON.stringify({ applied: n, at: new Date().toISOString() })]);
    }
  } catch (e) { console.error('서웅 임원 지정 실패:', e); }

  // ── 본부 드롭다운 정렬 정돈 (2026-12-22 삭제) ──
  //   예전에 이 자리에서 모든 본부의 "sortOrder" 를 코드에 박힌 순서로 매 부팅 덮어썼다.
  //   그래서 소유자가 본부 편집 창에서 '표시 순서'를 바꿔도 다음 배포 때 되돌아갔고,
  //   새로 만든 본부는 목록에 없어 맨 아래로 밀렸다. 순서는 화면에서 정하는 것이 맞으므로 삭제했다.

  // ── 사업장 담당자 정리(1회) ──
  // 예전엔 담당자 칸에 본부명·팀 공용계정명·사업장명(현장계정명)이 그대로 박혀 목록에서 중복 표시됐음.
  // 담당자 텍스트를 콤마로 분리해, 아래에 해당하는 토큰만 제거하고 '실제 사람 이름'만 남김:
  //   · 본부명(hq.name)  · 팀/현장 계정명(staff·manager·site_manager·site_staff user.name)  · 그 사업장 자기 이름(sites.name)
  // 개인 계정(관리자·안전관리자)·자유입력 실명은 보존. app_settings 마커로 1회만 실행.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_manager_cleanup_v2'");
    if (done.rowCount === 0) {
      const norm = (v) => String(v || '').trim();
      const hqNames = (await pool.query('SELECT name FROM hq')).rows.map(r => norm(r.name)).filter(Boolean);
      const acctNames = (await pool.query(
        "SELECT name FROM users WHERE role IN ('staff','manager','site_manager','site_staff')"
      )).rows.map(r => norm(r.name)).filter(Boolean);
      const baseRemove = new Set([...hqNames, ...acctNames]);
      const siteRows = (await pool.query('SELECT id, name, manager FROM sites')).rows;
      let changed = 0;
      for (const s of siteRows) {
        const cur = norm(s.manager);
        if (!cur) continue;
        const remove = new Set(baseRemove);
        if (norm(s.name)) remove.add(norm(s.name));   // 이 사업장 자기 이름(현장계정명)도 제거
        const kept = cur.split(',').map(t => t.trim()).filter(Boolean).filter(t => !remove.has(t));
        const cleaned = kept.join(', ');
        if (cleaned !== cur) {
          await pool.query('UPDATE sites SET manager=$1 WHERE id=$2', [cleaned, s.id]);
          changed++;
        }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_manager_cleanup_v2', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      if (changed > 0) console.log(`[DB] 사업장 담당자 정리 v2: ${changed}건`);
    }
  } catch (e) {
    console.error('사업장 담당자 정리 실패:', e);
  }

  // ── 역할 나누기(1회, 2026-12-11 소유자 요청) ──
  //   예전 '팀원(staff)'에 섞여 있던 계정을 셋으로 나눔(권한(할 수 있는 일)은 그대로, 보이는 사업장만 다름):
  //   · 계정 이름이 본부명(또는 '…본부')인 공용계정 → 팀 공용(team): 소속 본부 전 사업장
  //   · 본부가 지정된 개인 계정(지원부서 제외) → 사업 담당자(biz_manager): 계정에 지정된 사업장만.
  //       지정된 사업장이 없으면 사업장 '담당자' 이름이 계정 이름과 같은 곳(없으면 계정 이름과 같은 사업장명)을 지정
  //   · 그 외(본부 없는 지원부서) → 팀원(staff) 그대로
  //   결과는 app_settings.role_split_report_v1에 남김(계정 목록 화면 안내).
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='role_split_team_v1'");
    if (done.rowCount === 0) {
      const norm = (v) => String(v || '').replace(/㈜/g, '(주)').replace(/\s+/g, '').toLowerCase();
      const hqNames = new Set();
      (await pool.query('SELECT name FROM hq')).rows.forEach(r => {
        const n = norm(r.name); if (!n) return;
        hqNames.add(n); hqNames.add(n.replace(/^윌앤비전/, ''));
      });
      const siteRows = (await pool.query('SELECT id, name, manager FROM sites')).rows;
      const staffRows = (await pool.query(`SELECT id, name, dept, "hqId", "siteIds" FROM users WHERE role='staff'`)).rows;
      const report = { at: new Date().toISOString(), team: [], biz: [], kept: [] };
      for (const u of staffRows) {
        const n = norm(u.name);
        if (n && (hqNames.has(n) || /본부$/.test(n))) {
          await pool.query("UPDATE users SET role='team' WHERE id=$1", [u.id]);
          report.team.push({ id: u.id, name: u.name });
          continue;
        }
        if (u.hqId && !SUPPORT_SITE_DEPT_RE.test(String(u.dept || ''))) {
          let ids = String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean);
          let how = ids.length ? 'kept' : '';
          if (!ids.length && n) {
            ids = siteRows.filter(st => String(st.manager || '').split(/[,·/]/).map(norm).includes(n)).map(st => String(st.id));
            if (ids.length) how = 'manager';
          }
          if (!ids.length && n.length >= 3) {
            ids = siteRows.filter(st => { const sn = norm(st.name); return sn && (sn === n || sn.startsWith(n) || n.startsWith(sn)); }).map(st => String(st.id));
            if (ids.length) how = 'siteName';
          }
          await pool.query(`UPDATE users SET role='biz_manager', "siteIds"=$1 WHERE id=$2`, [ids.join(',') || null, u.id]);
          report.biz.push({ id: u.id, name: u.name, sites: ids.length, how: how || 'none' });
          continue;
        }
        report.kept.push({ id: u.id, name: u.name, dept: u.dept || '' });
      }
      await pool.query(
        `INSERT INTO app_settings (key, value) VALUES ('role_split_report_v1', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`,
        [JSON.stringify(report)]);
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('role_split_team_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log(`[DB] 역할 나누기: 팀 공용 ${report.team.length} · 사업 담당자 ${report.biz.length} · 팀원 유지 ${report.kept.length}`);
    }
  } catch (e) {
    console.error('역할 나누기 실패:', e);
  }

  // ── FM사업본부 사업장 담당자(담당AM) 반영(1회) ──
  //   FM운영팀 명단(FM_MANAGER_LIST, 46건)을 플랫폼 FM 사업장에 반영.
  //   플랫폼 사업장명이 기준 — PDF 사업장명은 정규화(fmNorm) 후 비교에만 사용.
  //   정규화 완전일치만 반영(오매칭 방지). 결과는 사업장 관리 화면에서 바로 확인 가능.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='fm_manager_sync_v1'");
    if (done.rowCount === 0) {
      const hqRow = (await pool.query(
        "SELECT id FROM hq WHERE name IN ('윌앤비전 FM사업본부','FM사업본부') ORDER BY (name='윌앤비전 FM사업본부') DESC, id LIMIT 1"
      )).rows[0];
      if (hqRow) {
        const siteRows = (await pool.query('SELECT id, name, manager FROM sites WHERE "hqId"=$1', [hqRow.id])).rows;
        const idx = new Map();
        for (const s of siteRows) { const k = fmNorm(s.name); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(s); }
        const used = new Set();
        let changed = 0, matchedN = 0;
        const unmatched = [];
        for (const [pdfName, mgr] of FM_MANAGER_LIST) {
          const hits = (idx.get(fmNorm(pdfName)) || []).filter(s => !used.has(s.id));
          if (!hits.length) { unmatched.push(pdfName); continue; }
          const site = hits[0]; used.add(site.id); matchedN++;
          if (fmNorm(site.manager || '') !== fmNorm(mgr)) {
            await pool.query('UPDATE sites SET manager=$1 WHERE id=$2', [mgr, site.id]);
            changed++;
          }
        }
        await pool.query("INSERT INTO app_settings (key, value) VALUES ('fm_manager_sync_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
        console.log(`[DB] FM 담당자 반영 v1: 매칭 ${matchedN}/${FM_MANAGER_LIST.length}건, 변경 ${changed}건` +
          (unmatched.length ? `, 미매칭(PDF기준): ${unmatched.join(' / ')}` : ''));
      }
    }
  } catch (e) {
    console.error('FM 담당자 반영 실패:', e);
  }

  // ── 최근(2024~) 활성 사업장 가져오기(1회) ──
  //   급여기초 엑셀에서 '종료/재직자 0명' 섹션을 제외한 최근 등록 사업장 122건(recent_sites_import_v1.json).
  //   사업장명(공백/대소문자 무시) 기준으로 '이미 있는 곳은 건너뛰고' 빠진 것만 신규 등록.
  //   본부는 명칭 완전일치로 hqId 연결. 주소/담당자/계약형태/업무내용 함께 저장.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_import_recent_v1'");
    if (done.rowCount === 0) {
      let list = [];
      try { list = require('./data/recent_sites_import_v1.json'); } catch (_) { list = []; }
      if (Array.isArray(list) && list.length) {
        const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
        // 본부 매칭용: '윌앤비전' 접두어를 떼고 비교(예: '윌앤비전 물류사업본부' == '물류사업본부')
        const normHq = (v) => norm(String(v == null ? '' : v).replace(/^\s*윌앤비전\s*/, ''));
        const hqRows = (await pool.query('SELECT id, name FROM hq')).rows;
        const hqByStrip = new Map();
        for (const h of hqRows) { const k = normHq(h.name); if (k && !hqByStrip.has(k)) hqByStrip.set(k, h.id); }
        // import에 등장하는 본부명 중 DB에 없는 것은 캐논 명칭으로 신규 생성(사업장이 본부 없이 뜨지 않도록)
        const ensureHq = async (canonName) => {
          const k = normHq(canonName);
          if (hqByStrip.has(k)) return hqByStrip.get(k);
          const ins = await pool.query(
            'INSERT INTO hq (name, "ownerDept", "sortOrder", status, "createdAt") VALUES ($1, $1, 60, \'active\', NOW()::TEXT) RETURNING id',
            [canonName]
          );
          hqByStrip.set(k, ins.rows[0].id);
          console.log(`[DB] 최근 사업장 가져오기: 본부 신규 생성 — ${canonName}`);
          return ins.rows[0].id;
        };
        const existing = new Set((await pool.query('SELECT name FROM sites')).rows.map(r => norm(r.name)).filter(Boolean));
        let created = 0, skipped = 0, noHq = 0;
        for (const s of list) {
          const nm = String(s.name || '').trim();
          if (!nm) continue;
          if (existing.has(norm(nm))) { skipped++; continue; }
          let hid = null;
          if (s.hq) { hid = hqByStrip.get(normHq(s.hq)); if (!hid) hid = await ensureHq(s.hq); }
          if (!hid) noHq++;
          await pool.query(
            `INSERT INTO sites (name, region, client, manager, phone, status, "hqId", address, "expiresAt",
              "orgType", "affiliateName", "mgmtNo", "openNo", "workType", "contractType", "startAt")
             VALUES ($1,'','',$2,'','active',$3,$4,NULL,'본사','','',$5,$6,$7,$8)`,
            [nm, s.manager || '', hid, s.address || '', s.openNo || '', s.workType || '', s.contractType || '', s.startAt || null]
          );
          existing.add(norm(nm));
          created++;
        }
        await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_import_recent_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
        // 실제 '증가분'(신규 등록 수)을 저장 → 화면에 그대로 표시(한 번 실행될 때의 값 보존)
        const resultJson = JSON.stringify({ created, skipped, noHq, candidates: list.length, at: new Date().toISOString() });
        await pool.query(
          "INSERT INTO app_settings (key, value) VALUES ('site_import_recent_result', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value",
          [resultJson]
        );
        console.log(`[DB] 최근 사업장 가져오기 v1: 신규 ${created}건, 기존중복 ${skipped}건, 본부미매칭 ${noHq}건`);
      }
    }
  } catch (e) {
    console.error('최근 사업장 가져오기 실패:', e);
  }

  // ── 가져온 사업장 계약시작일(startAt) 보강(1회) ──
  //   앞선 가져오기가 startAt 없이 먼저 실행된 경우를 대비: 명단의 계약시작일을
  //   '현재 비어 있는 사업장'에만 채움(기존 입력값은 절대 덮어쓰지 않음).
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_import_startat_v1'");
    if (done.rowCount === 0) {
      let list = [];
      try { list = require('./data/recent_sites_import_v1.json'); } catch (_) { list = []; }
      let filled = 0;
      for (const s of list) {
        const nm = String(s.name || '').trim();
        if (!nm || !s.startAt) continue;
        const r = await pool.query(
          `UPDATE sites SET "startAt"=$1
             WHERE regexp_replace(lower(name),'\\s','','g') = regexp_replace(lower($2),'\\s','','g')
               AND (COALESCE("startAt",'') = '')`,
          [s.startAt, nm]
        );
        filled += r.rowCount;
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_import_startat_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log(`[DB] 가져온 사업장 계약시작일 보강 v1: ${filled}건`);
    }
  } catch (e) {
    console.error('계약시작일 보강 실패:', e);
  }

  // ── 사업개시번호(openNo) 오입력 정리(1회) ──
  //   가져오기 때 '여/부/해당없음' 등 번호가 아닌 값이 openNo에 잘못 들어간 것 제거.
  //   (이 값들은 사업개시번호가 될 수 없으므로 전역으로 비움)
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_openno_cleanup_v1'");
    if (done.rowCount === 0) {
      const r = await pool.query(
        `UPDATE sites SET "openNo"='' WHERE TRIM(COALESCE("openNo",'')) IN ('여','부','해당없음','없음','X','x','-','N/A','na')`
      );
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_openno_cleanup_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log(`[DB] 사업개시번호 오입력 정리 v1: ${r.rowCount}건`);
    }
  } catch (e) {
    console.error('사업개시번호 정리 실패:', e);
  }

  // ── 가져오기로 생긴 '(FM)' 등 접미사 중복 사업장 정리(1회) ──
  //   import 명단의 접미사 이름이 '접미사 없는 기존 사업장'과 중복된 경우:
  //   기존(접미사 없는)을 남기고 → 빈 필드만 중복본에서 채운 뒤 → 산재/담당지정을 기존으로 옮기고 → 중복본 삭제.
  //   삭제 대상은 'import 이름과 정확히 일치 + 같은(접미사 제거) 이름의 다른 사업장이 존재'하는 경우로 한정(오삭제 방지).
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_dedupe_suffix_v1'");
    if (done.rowCount === 0) {
      let list = [];
      try { list = require('./data/recent_sites_import_v1.json'); } catch (_) { list = []; }
      const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
      const stripNorm = (v) => String(v == null ? '' : v)
        .replace(/\(\s*fm\s*\)/gi, '').replace(/\(\s*도급\s*\)/g, '')
        .replace(/fm$/i, '').replace(/주식회사|\(주\)|㈜/g, '')
        .replace(/[()\[\]{}]/g, '').replace(/[\s\-·.,"'’_]/g, '').toLowerCase();
      const hasSuffix = (nm) => /\(\s*fm\s*\)|\(\s*도급\s*\)|fm$/i.test(String(nm || ''));
      const all = (await pool.query('SELECT * FROM sites')).rows;
      const groups = new Map();
      for (const s of all) { const k = stripNorm(s.name); if (!k) continue; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
      let deleted = 0;
      const removedNames = [];
      for (const it of list) {
        const g = groups.get(stripNorm(it.name));
        if (!g || g.length < 2) continue;
        const dup = g.find(s => norm(s.name) === norm(it.name));   // 내가 넣은 접미사 이름
        if (!dup) continue;
        const others = g.filter(s => s.id !== dup.id && norm(s.name) !== norm(dup.name));
        if (!others.length) continue;
        const keeper = (others.filter(s => !hasSuffix(s.name)).sort((a, b) => a.id - b.id)[0]) || others.sort((a, b) => a.id - b.id)[0];
        if (!keeper || keeper.id === dup.id) continue;
        // 빈 필드 보강(keeper가 비어있을 때만)
        await pool.query(
          `UPDATE sites SET
             address = CASE WHEN COALESCE(address,'')='' THEN $1 ELSE address END,
             manager = CASE WHEN COALESCE(manager,'')='' THEN $2 ELSE manager END,
             "startAt" = CASE WHEN COALESCE("startAt",'')='' THEN $3 ELSE "startAt" END,
             "workType" = CASE WHEN COALESCE("workType",'')='' THEN $4 ELSE "workType" END,
             "contractType" = CASE WHEN COALESCE("contractType",'')='' THEN $5 ELSE "contractType" END,
             "openNo" = CASE WHEN COALESCE("openNo",'')='' THEN $6 ELSE "openNo" END,
             "hqId" = COALESCE("hqId", $7)
           WHERE id = $8`,
          [dup.address || '', dup.manager || '', dup.startAt || '', dup.workType || '', dup.contractType || '', dup.openNo || '', dup.hqId || null, keeper.id]
        );
        // 산재 데이터 이관
        await pool.query('UPDATE accidents SET "siteId"=$1 WHERE "siteId"::text=$2', [keeper.id, String(dup.id)]);
        // 담당지정(users.siteIds CSV) 이관
        const us = (await pool.query(`SELECT id, "siteIds" FROM users WHERE "siteIds" ~ ('(^|,)' || $1 || '(,|$)')`, [String(dup.id)])).rows;
        for (const u of us) {
          const ids = String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean);
          const next = [...new Set(ids.map(x => x === String(dup.id) ? String(keeper.id) : x))].join(',');
          await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [next, u.id]);
        }
        await pool.query('DELETE FROM sites WHERE id=$1', [dup.id]);
        removedNames.push(dup.name);
        deleted++;
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_dedupe_suffix_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log(`[DB] 접미사 중복 사업장 정리 v1: ${deleted}건 삭제` + (removedNames.length ? ` — ${removedNames.join(' / ')}` : ''));
    }
  } catch (e) {
    console.error('접미사 중복 정리 실패:', e);
  }

  // ── 씨제이프레시웨이인천공항 (HR) 중복 1건 정리(1회) ──
  //   '씨제이프레시웨이인천공항(HR)'(내가 넣은 것)을 '씨제이프레시웨이인천공항'(기존)에 합치고 삭제.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_dedupe_cj_incheon_v1'");
    if (done.rowCount === 0) {
      const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
      const all = (await pool.query('SELECT * FROM sites')).rows;
      const dup = all.find(s => norm(s.name) === norm('씨제이프레시웨이인천공항(HR)'));
      const keeper = all.find(s => norm(s.name) === norm('씨제이프레시웨이인천공항'));
      if (dup && keeper && dup.id !== keeper.id) {
        await pool.query(
          `UPDATE sites SET
             address = CASE WHEN COALESCE(address,'')='' THEN $1 ELSE address END,
             manager = CASE WHEN COALESCE(manager,'')='' THEN $2 ELSE manager END,
             "startAt" = CASE WHEN COALESCE("startAt",'')='' THEN $3 ELSE "startAt" END,
             "workType" = CASE WHEN COALESCE("workType",'')='' THEN $4 ELSE "workType" END,
             "contractType" = CASE WHEN COALESCE("contractType",'')='' THEN $5 ELSE "contractType" END,
             "openNo" = CASE WHEN COALESCE("openNo",'')='' THEN $6 ELSE "openNo" END,
             "hqId" = COALESCE("hqId", $7)
           WHERE id = $8`,
          [dup.address || '', dup.manager || '', dup.startAt || '', dup.workType || '', dup.contractType || '', dup.openNo || '', dup.hqId || null, keeper.id]
        );
        await pool.query('UPDATE accidents SET "siteId"=$1 WHERE "siteId"::text=$2', [keeper.id, String(dup.id)]);
        const us = (await pool.query(`SELECT id, "siteIds" FROM users WHERE "siteIds" ~ ('(^|,)' || $1 || '(,|$)')`, [String(dup.id)])).rows;
        for (const u of us) {
          const ids = String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean);
          const next = [...new Set(ids.map(x => x === String(dup.id) ? String(keeper.id) : x))].join(',');
          await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [next, u.id]);
        }
        await pool.query('DELETE FROM sites WHERE id=$1', [dup.id]);
        console.log('[DB] CJ 인천공항 중복 정리: (HR) 접미사본 삭제, 기존으로 병합');
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_dedupe_cj_incheon_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) {
    console.error('CJ 인천공항 중복 정리 실패:', e);
  }

  // ── 사업장 1건 삭제(1회) — '한국인삼공사대형마트(광주)-롯데마트 전주' (사장님 요청, 화면 삭제 실패분) ──
  //   띄어쓰기 무시, 구별되는 토큰 '롯데마트전주'로만 매칭(오삭제 방지). 삭제 전 담당 계정 siteIds에서도 해제.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_delete_lotte_jeonju_v1'");
    if (done.rowCount === 0) {
      const nos = (v) => String(v == null ? '' : v).replace(/\s+/g, '');
      const all = (await pool.query('SELECT id, name FROM sites')).rows;
      const targets = all.filter(s => nos(s.name).includes('롯데마트전주'));
      for (const t of targets) {
        const us = (await pool.query(`SELECT id, "siteIds" FROM users WHERE "siteIds" ~ ('(^|,)' || $1 || '(,|$)')`, [String(t.id)])).rows;
        for (const u of us) {
          const next = String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean).filter(x => x !== String(t.id)).join(',');
          await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [next, u.id]);
        }
        await pool.query('DELETE FROM sites WHERE id=$1', [t.id]);
        console.log('[DB] 사업장 삭제:', t.id, t.name);
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_delete_lotte_jeonju_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) {
    console.error('롯데마트 전주 사업장 삭제 실패:', e);
  }

  // ── 접미사(CRM/HR 등) 중복 사업장 병합(1회) — 담당자·주소가 동일해 '같은 현장'이 확실한 쌍만 ──
  //   · (suffix) 붙은 중복을 접미사 없는 원본(사업개시번호 보유분)으로 합치고 삭제.
  //   · 완전 동일 이름 2회 입력분도 1건으로 정리.
  //   · (CRM) vs (HR)처럼 담당자/주소가 달라 서로 다른 현장인 쌍은 손대지 않음(사장님 확인 대상).
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_dedupe_division_v1'");
    if (done.rowCount === 0) {
      const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
      // keeper(남길 이름) ← drop(지울 이름) 명시적 쌍. 담당자+주소 동일 확인된 것만.
      const pairs = [
        ['대한항공ITSVC', '대한항공ITSVC(CRM)'],
        ['베스트슬립', '베스트슬립(CRM)'],
        ['블루개러지', '블루개러지(CRM)'],
        ['비버웍스', '비버웍스(CRM)'],
        ['삼성카드법인모니터링', '삼성카드법인모니터링(CRM)'],
        ['샥즈', '샥즈(CRM)'],
        ['소노아임레디만기방어센터', '소노아임레디만기방어센터(CRM)'],
        ['아이즈비전', '아이즈비전(CRM)'],
        ['에스케이스피드메이트', '에스케이스피드메이트(CRM)'],
        ['에이블씨엔씨', '에이블씨엔씨(CRM)'],
        ['엘지유플러스레드캡', '엘지유플러스레드캡(CRM)'],
        ['전국화물자동차공제조합', '전국화물자동차공제조합(CRM)'],
        ['트라이씨클', '트라이씨클(CRM)'],
        ['트립일레븐', '트립일레븐(CRM)'],
        ['AI교수학습플랫폼', 'AI교수학습플랫폼(CRM)'],
        ['KAIN통합관제센터(동부캐리어)', 'KAIN통합관제센터(동부캐리어)(CRM)'],
        ['농협하나로마트', '농협하나로마트(HR)'],
        ['동성항운', '동성항운(HR)'],
        ['씨제이제일제당', '씨제이제일제당(HR)'],
        ['이디비', '이디비(HR)'],
        ['잉글리시에그', '잉글리시에그(HR)'],
        ['퀴즈노스인하대병원점', '퀴즈노스인하대병원점(HR)'],
        ['티케이엘리베이터', '티케이엘리베이터(HR)'],
        ['파주연천축산업협동조합', '파주연천축산업협동조합(HR)'],
        ['한국금융연수원', '한국금융연수원(HR)'],
        ['한국원자력환경복원연구원', '한국원자력환경복원연구원(HR)'],
        ['한국중소벤처기업유통원', '한국중소벤처기업유통원(HR)'],
        ['홈앤브릿지', '홈앤브릿지(HR)'],
      ];
      // 완전 동일 이름 2회 입력분(이름만으로 정리)
      const exactDupNames = ['SK매직(대전)', '대한항공국내(CRM)', '당산 SK V1 센터', '와이잭(HR)', '한국인삼공사직영위탁(HR)'];

      const all = (await pool.query('SELECT * FROM sites')).rows;
      const byNorm = new Map();   // norm(name) → [rows]
      for (const s of all) { const k = norm(s.name); if (!byNorm.has(k)) byNorm.set(k, []); byNorm.get(k).push(s); }

      // keeper로 drop을 합침: 빈 필드 보강 → 참조 이관 → drop 삭제
      const mergeInto = async (keeper, drop) => {
        if (!keeper || !drop || keeper.id === drop.id) return;
        await pool.query(
          `UPDATE sites SET
             address = CASE WHEN COALESCE(address,'')='' THEN $1 ELSE address END,
             manager = CASE WHEN COALESCE(manager,'')='' THEN $2 ELSE manager END,
             "startAt" = CASE WHEN COALESCE("startAt",'')='' THEN $3 ELSE "startAt" END,
             "workType" = CASE WHEN COALESCE("workType",'')='' THEN $4 ELSE "workType" END,
             "contractType" = CASE WHEN COALESCE("contractType",'')='' THEN $5 ELSE "contractType" END,
             "openNo" = CASE WHEN COALESCE("openNo",'')='' THEN $6 ELSE "openNo" END,
             "hqId" = COALESCE("hqId", $7)
           WHERE id = $8`,
          [drop.address || '', drop.manager || '', drop.startAt || '', drop.workType || '', drop.contractType || '', drop.openNo || '', drop.hqId || null, keeper.id]
        );
        await pool.query('UPDATE accidents SET "siteId"=$1 WHERE "siteId"::text=$2', [keeper.id, String(drop.id)]);
        await pool.query('UPDATE msds_ledger SET "siteId"=$1 WHERE "siteId"::text=$2', [keeper.id, String(drop.id)]);
        await pool.query('UPDATE compliance_submissions SET "siteId"=$1 WHERE "siteId"::text=$2', [keeper.id, String(drop.id)]);
        // 근로자수(PK: siteId,year) — keeper에 없는 연도만 이관 후 나머지 삭제
        await pool.query('UPDATE workplace_headcounts SET "siteId"=$1 WHERE "siteId"=$2 AND year NOT IN (SELECT year FROM workplace_headcounts WHERE "siteId"=$1)', [keeper.id, drop.id]);
        await pool.query('DELETE FROM workplace_headcounts WHERE "siteId"=$1', [drop.id]);
        // 담당지정(users.siteIds CSV) 이관
        const us = (await pool.query(`SELECT id, "siteIds" FROM users WHERE "siteIds" ~ ('(^|,)' || $1 || '(,|$)')`, [String(drop.id)])).rows;
        for (const u of us) {
          const ids = String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean);
          const next = [...new Set(ids.map(x => x === String(drop.id) ? String(keeper.id) : x))].join(',');
          await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [next, u.id]);
        }
        await pool.query('DELETE FROM sites WHERE id=$1', [drop.id]);
      };

      let removed = 0; const log = [];
      // (1) 명시적 접미사 쌍
      for (const [keepName, dropName] of pairs) {
        const keepers = byNorm.get(norm(keepName)) || [];
        const drops = byNorm.get(norm(dropName)) || [];
        if (!keepers.length || !drops.length) continue;
        const keeper = keepers.slice().sort((a, b) => a.id - b.id)[0];
        for (const drop of drops) { if (drop.id === keeper.id) continue; await mergeInto(keeper, drop); removed++; log.push(dropName); }
      }
      // (2) 완전 동일 이름 2회 — 주소 채워진 것/낮은 id를 keeper로
      for (const nm of exactDupNames) {
        const rows = (byNorm.get(norm(nm)) || []).slice();
        if (rows.length < 2) continue;
        rows.sort((a, b) => (((b.address || '').length > 0) - ((a.address || '').length > 0)) || (a.id - b.id));
        const keeper = rows[0];
        for (const drop of rows.slice(1)) { await mergeInto(keeper, drop); removed++; log.push(nm + '(중복)'); }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_dedupe_division_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log(`[DB] 접미사(CRM/HR) 중복 병합 v1: ${removed}건 삭제` + (log.length ? ` — ${log.join(' / ')}` : ''));
    }
  } catch (e) {
    console.error('접미사 중복 병합 실패:', e);
  }

  // ── 업로드 버킷 보장 — 없으면 생성, 있으면 설정(50MB + 모든 형식 허용) ──
  //   'The related resource does not exist' = 'uploads' 버킷이 없어서 업로드 전부 실패하던 원인.
  //   성공 시 마커 저장(이후 콜드스타트마다 반복 호출 방지). 실패 시 다음 부팅에 재시도.
  try {
    if (supabase) {
      const done = await pool.query("SELECT value FROM app_settings WHERE key='uploads_bucket_ready_v3'");
      if (done.rowCount === 0) {
        const cfg = { public: true, fileSizeLimit: '50MB', allowedMimeTypes: null };
        const { data: existing } = await supabase.storage.getBucket('uploads');
        let ok = false;
        if (!existing) {
          const { error: cErr } = await supabase.storage.createBucket('uploads', cfg);
          if (cErr && !/already exists/i.test(cErr.message || '')) console.error('버킷 생성 실패:', cErr.message);
          else { ok = true; console.log('[DB] uploads 버킷 생성(50MB·모든 형식)'); }
        } else {
          const { error: uErr } = await supabase.storage.updateBucket('uploads', cfg);
          if (uErr) console.error('버킷 설정 실패:', uErr.message);
          else { ok = true; console.log('[DB] uploads 버킷 설정 갱신(50MB·모든 형식)'); }
        }
        if (ok) await pool.query("INSERT INTO app_settings (key, value) VALUES ('uploads_bucket_ready_v3', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      }
    }
  } catch (e) { console.error('버킷 보장 예외:', e.message); }

  // ── 사업장관리번호 통일(1회) — 윌앤비전 본사 소속 부서·지사만 907-16-15418-7 ──
  //   계열사(KBCI·동부캐리어·윌비모터스·위드윌 등 '윌앤비전' 접두어 없는 본부)는 제외.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_mgmtno_wv_v1'");
    if (done.rowCount === 0) {
      const r = await pool.query(
        `UPDATE sites SET "mgmtNo" = '907-16-15418-7'
         WHERE "hqId" IN (SELECT id FROM hq WHERE name LIKE '윌앤비전%')`
      );
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_mgmtno_wv_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log(`[DB] 사업장관리번호 통일(윌앤비전 본사/지사): ${r.rowCount}건 적용`);
    }
  } catch (e) {
    console.error('사업장관리번호 통일 실패:', e);
  }

  // ── 안전보건게시판 기본 칸 시드(1회) — 법정 게시 항목 8칸 ──
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='safety_board_seed_v1'");
    if (done.rowCount === 0) {
      const cnt = await pool.query('SELECT COUNT(*) FROM safety_board');
      if (parseInt(cnt.rows[0].count) === 0) {
        const titles = ['안전보건경영방침', '산업안전보건법령 요지', '안전보건관리규정', '작업환경측정 결과표',
                        '산업안전보건위원회 회의록', '위험성평가 결과', '비상연락망', '기타 공지사항'];
        for (let i = 0; i < titles.length; i++) {
          await pool.query('INSERT INTO safety_board (title, "sortOrder", "updatedAt") VALUES ($1, $2, NOW()::TEXT)', [titles[i], i]);
        }
        console.log('[DB] 안전보건게시판 기본 8칸 시드');
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('safety_board_seed_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('안전보건게시판 시드 실패:', e); }

  // ── 급여기초 마스터에서 업무내용·계약형태·주소 '빈 칸만' 채우기(1회) ──
  //   플랫폼 사업장명 기준으로 매칭(접미사 (FM)/(도급)은 떼고 비교), 현재 비어있는 필드만 채움.
  //   기존 입력값은 절대 덮어쓰지 않음. 신규 사업장은 만들지 않음.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_fields_fill_v1'");
    if (done.rowCount === 0) {
      let list = [];
      try { list = require('./data/site_fields_fill_v1.json'); } catch (_) { list = []; }
      if (Array.isArray(list) && list.length) {
        const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
        const strip = (v) => String(v == null ? '' : v)
          .replace(/\(\s*fm\s*\)/gi, '').replace(/\(\s*도급\s*\)/g, '').replace(/fm$/i, '')
          .replace(/주식회사|\(주\)|㈜/g, '').replace(/[()\[\]{}]/g, '').replace(/[\s\-·.,"'’_]/g, '').toLowerCase();
        const byNorm = new Map(), byStrip = new Map();
        for (const r of list) {
          if (!byNorm.has(norm(r.name))) byNorm.set(norm(r.name), r);
          if (!byStrip.has(strip(r.name))) byStrip.set(strip(r.name), r);
        }
        const sites = (await pool.query('SELECT id, name, "workType", "contractType", address FROM sites')).rows;
        let filled = 0;
        for (const s of sites) {
          const blankW = !String(s.workType || '').trim();
          const blankC = !String(s.contractType || '').trim();
          const blankA = !String(s.address || '').trim();
          if (!blankW && !blankC && !blankA) continue;
          const src = byNorm.get(norm(s.name)) || byStrip.get(strip(s.name));
          if (!src) continue;
          const w = blankW && src.workType ? src.workType : null;
          const c = blankC && src.contractType ? src.contractType : null;
          const a = blankA && src.address ? src.address : null;
          if (w == null && c == null && a == null) continue;
          await pool.query(
            `UPDATE sites SET
               "workType" = COALESCE($1, "workType"),
               "contractType" = COALESCE($2, "contractType"),
               address = COALESCE($3, address)
             WHERE id = $4`,
            [w, c, a, s.id]
          );
          filled++;
        }
        await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_fields_fill_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
        if (filled) console.log(`[DB] 사업장 필드 보강(업무내용·계약형태·주소): ${filled}건`);
      }
    }
  } catch (e) {
    console.error('사업장 필드 보강 실패:', e);
  }

  // ── 급여기초 마스터의 활성 사업장 중 '플랫폼에 없는 것만' 신규 추가(1회) ──
  //   사업장명으로 비교하되 (FM)/(도급) 접미사는 떼고 대조 → 이미 있는 건 건너뜀(중복 방지).
  //   본부·업무내용·계약형태·주소·계약시작일·담당자 함께 저장.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_add_active_v1'");
    if (done.rowCount === 0) {
      let list = [];
      try { list = require('./data/site_add_active_v1.json'); } catch (_) { list = []; }
      if (Array.isArray(list) && list.length) {
        const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
        const strip = (v) => String(v == null ? '' : v)
          .replace(/\(\s*fm\s*\)/gi, '').replace(/\(\s*도급\s*\)/g, '').replace(/fm$/i, '')
          .replace(/주식회사|\(주\)|㈜/g, '').replace(/[()\[\]{}]/g, '').replace(/[\s\-·.,"'’_]/g, '').toLowerCase();
        const normHq = (v) => norm(String(v == null ? '' : v).replace(/^\s*윌앤비전\s*/, ''));
        const hqRows = (await pool.query('SELECT id, name FROM hq')).rows;
        const hqByStrip = new Map();
        for (const h of hqRows) { const k = normHq(h.name); if (k && !hqByStrip.has(k)) hqByStrip.set(k, h.id); }
        const ensureHq = async (canon) => {
          const k = normHq(canon); if (hqByStrip.has(k)) return hqByStrip.get(k);
          const ins = await pool.query('INSERT INTO hq (name, "ownerDept", "sortOrder", status, "createdAt") VALUES ($1,$1,60,\'active\',NOW()::TEXT) RETURNING id', [canon]);
          hqByStrip.set(k, ins.rows[0].id); return ins.rows[0].id;
        };
        const existing = new Set((await pool.query('SELECT name FROM sites')).rows.map(r => strip(r.name)).filter(Boolean));
        let created = 0;
        for (const s of list) {
          const nm = String(s.name || '').trim();
          if (!nm) continue;
          if (!s.hq) continue;             // 본부 미매칭(법인 본사행 등)은 사업장으로 추가하지 않음
          const k = strip(nm);
          if (existing.has(k)) continue;   // 접미사 떼고 이미 있으면 건너뜀(중복 방지)
          let hid = null;
          if (s.hq) hid = hqByStrip.get(normHq(s.hq)) || await ensureHq(s.hq);
          await pool.query(
            `INSERT INTO sites (name, region, client, manager, phone, status, "hqId", address, "expiresAt",
              "orgType", "affiliateName", "mgmtNo", "openNo", "workType", "contractType", "startAt")
             VALUES ($1,'','',$2,'','active',$3,$4,NULL,'본사','','','',$5,$6,$7)`,
            [nm, s.manager || '', hid, s.address || '', s.workType || '', s.contractType || '', s.startAt || null]
          );
          existing.add(k);
          created++;
        }
        await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_add_active_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
        console.log(`[DB] 활성 사업장 신규 추가: ${created}건 (명단 ${list.length} 중 기존 제외)`);
      }
    }
  } catch (e) {
    console.error('활성 사업장 신규 추가 실패:', e);
  }

  // ── site_add_active_v1 롤백: 접미사 차이로 중복 추가된 사업장 제거(1회) ──
  //   '(주)/주식회사/(FM)/(도급)/(NN일)' 접미사·수식까지 떼어 비교했을 때 기존 사업장과 겹치는
  //   '추가 명단(site_add_active_v1.json)' 사업장을 삭제. 원본(낮은 id)은 남기고, 산재·담당지정 이관.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='site_add_rollback_v1'");
    if (done.rowCount === 0) {
      let list = [];
      try { list = require('./data/site_add_active_v1.json'); } catch (_) { list = []; }
      const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
      // 정리용 정규화: (NN일)/(주)/주식회사/(FM)/(도급) 제거 + 괄호문자 제거(안쪽 글자·지역명은 보존)
      const cnorm = (v) => String(v == null ? '' : v)
        .replace(/\(\s*\d{1,2}\s*일\s*\)/g, '').replace(/\(\s*fm\s*\)/gi, '').replace(/\(\s*도급\s*\)/g, '')
        .replace(/주식회사|\(주\)|㈜/g, '').replace(/fm$/i, '')
        .replace(/[()\[\]{}]/g, '').replace(/[\s\-·.,"'’_]/g, '').toLowerCase();
      const addNames = new Set(list.map(x => norm(x.name)).filter(Boolean));
      const all = (await pool.query('SELECT id, name FROM sites')).rows;
      const groups = new Map();
      for (const s of all) { const k = cnorm(s.name); if (!k) continue; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
      let deleted = 0;
      const removed = [];
      for (const [, arr] of groups) {
        if (arr.length < 2) continue;                 // 겹치는 것만
        arr.sort((a, b) => a.id - b.id);
        const keeper = arr[0];                         // 가장 오래된(낮은 id) 원본 유지
        for (const dup of arr.slice(1)) {
          if (!addNames.has(norm(dup.name))) continue; // 이번에 추가한 것만 삭제(원본 보호)
          await pool.query('UPDATE accidents SET "siteId"=$1 WHERE "siteId"::text=$2', [keeper.id, String(dup.id)]);
          const us = (await pool.query(`SELECT id, "siteIds" FROM users WHERE "siteIds" ~ ('(^|,)' || $1 || '(,|$)')`, [String(dup.id)])).rows;
          for (const u of us) {
            const ids = String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean);
            const next = [...new Set(ids.map(x => x === String(dup.id) ? String(keeper.id) : x))].join(',');
            await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [next, u.id]);
          }
          await pool.query('DELETE FROM sites WHERE id=$1', [dup.id]);
          removed.push(dup.name); deleted++;
        }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('site_add_rollback_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log(`[DB] 중복 추가 롤백: ${deleted}건 삭제` + (removed.length ? ` — ${removed.slice(0, 30).join(' / ')}${removed.length > 30 ? ' …' : ''}` : ''));
    }
  } catch (e) {
    console.error('중복 추가 롤백 실패:', e);
  }

  // ── 사업장 정합화: 사용자 기준 파일(390곳)로 맞춤(1회) ──
  //   ① 내가 잘못 추가한 중복(기준파일에 없는, 추가명단의 사업장) 삭제
  //   ② 기준파일의 사업개시번호 반영  ③ 기준파일에만 있는(새로 추가한) 사업장 신규 등록
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='sites_reconcile_v1'");
    if (done.rowCount === 0) {
      let auth = [], addl = [];
      try { auth = require('./data/sites_authoritative_v1.json'); } catch (_) {}
      try { addl = require('./data/site_add_active_v1.json'); } catch (_) {}
      if (Array.isArray(auth) && auth.length) {
        const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
        const cnorm = (v) => String(v == null ? '' : v)
          .replace(/\(\s*\d{1,2}\s*일\s*\)/g, '').replace(/\(\s*fm\s*\)/gi, '').replace(/\(\s*도급\s*\)/g, '')
          .replace(/주식회사|\(주\)|㈜/g, '').replace(/fm$/i, '')
          .replace(/[()\[\]{}]/g, '').replace(/[\s\-·.,"'’_]/g, '').toLowerCase();
        const normHq = (v) => norm(String(v == null ? '' : v).replace(/^\s*윌앤비전\s*/, ''));
        const authNorm = new Set(auth.map(x => norm(x.name)).filter(Boolean));
        const authClean = new Set(auth.map(x => cnorm(x.name)).filter(Boolean));
        const addNorm = new Set(addl.map(x => norm(x.name)).filter(Boolean));

        // ① 중복 삭제: 추가명단에 있으나 기준파일엔 없는 사업장 = 내가 잘못 넣은 것
        let sites = (await pool.query('SELECT id, name FROM sites')).rows;
        const cleanKeeper = new Map();
        for (const s of sites) { if (authClean.has(cnorm(s.name))) { const k = cnorm(s.name); if (!cleanKeeper.has(k) || s.id < cleanKeeper.get(k)) cleanKeeper.set(k, s.id); } }
        let deleted = 0;
        for (const s of sites) {
          if (addNorm.has(norm(s.name)) && !authNorm.has(norm(s.name))) {
            const keeperId = cleanKeeper.get(cnorm(s.name));
            if (keeperId && keeperId !== s.id) {
              await pool.query('UPDATE accidents SET "siteId"=$1 WHERE "siteId"::text=$2', [keeperId, String(s.id)]);
              const us = (await pool.query(`SELECT id, "siteIds" FROM users WHERE "siteIds" ~ ('(^|,)' || $1 || '(,|$)')`, [String(s.id)])).rows;
              for (const u of us) { const ids = String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean); await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [[...new Set(ids.map(x => x === String(s.id) ? String(keeperId) : x))].join(','), u.id]); }
            }
            await pool.query('DELETE FROM sites WHERE id=$1', [s.id]);
            deleted++;
          }
        }

        // 본부 매핑 준비
        const hqRows = (await pool.query('SELECT id, name FROM hq')).rows;
        const hqByStrip = new Map();
        for (const h of hqRows) { const k = normHq(h.name); if (k && !hqByStrip.has(k)) hqByStrip.set(k, h.id); }
        const ensureHq = async (nm) => { const k = normHq(nm); if (hqByStrip.has(k)) return hqByStrip.get(k); const ins = await pool.query('INSERT INTO hq (name, "ownerDept", "sortOrder", status, "createdAt") VALUES ($1,$1,70,\'active\',NOW()::TEXT) RETURNING id', [nm]); hqByStrip.set(k, ins.rows[0].id); return ins.rows[0].id; };

        // ②③ 사업개시번호 반영 + 빠진 것 추가
        sites = (await pool.query('SELECT id, name, "openNo" FROM sites')).rows;
        const byExact = new Map(), byClean = new Map();
        for (const s of sites) { byExact.set(norm(s.name), s); const k = cnorm(s.name); if (!byClean.has(k)) byClean.set(k, s); }
        let openSet = 0, added = 0;
        for (const a of auth) {
          const nm = String(a.name || '').trim(); if (!nm) continue;
          let site = byExact.get(norm(nm)) || byClean.get(cnorm(nm));
          if (!site) {
            const hid = a.hq ? await ensureHq(a.hq) : null;
            const ins = await pool.query(
              `INSERT INTO sites (name, region, client, manager, phone, status, "hqId", address, "expiresAt",
                "orgType","affiliateName","mgmtNo","openNo","workType","contractType","startAt")
               VALUES ($1,'','',$2,'',$3,$4,$5,NULL,'본사','','',$6,'',$7,NULL) RETURNING id, name, "openNo"`,
              [nm, a.manager || '', (/종료/.test(a.status) ? 'inactive' : 'active'), hid, a.address || '', a.openNo || '', a.contractType || '']
            );
            site = ins.rows[0]; byExact.set(norm(nm), site); byClean.set(cnorm(nm), site); added++;
            continue;
          }
          const want = String(a.openNo || '').trim();
          if (want && norm(want) !== norm(site.openNo || '')) { await pool.query('UPDATE sites SET "openNo"=$1 WHERE id=$2', [want, site.id]); openSet++; }
        }
        await pool.query("INSERT INTO app_settings (key, value) VALUES ('sites_reconcile_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
        console.log(`[DB] 사업장 정합화: 중복삭제 ${deleted}, 개시번호 ${openSet}, 신규추가 ${added} (기준 ${auth.length}곳)`);
      }
    }
  } catch (e) {
    console.error('사업장 정합화 실패:', e);
  }

  // ── 산업재해 본부 교정(1회) — 과거재해 일괄등록 시 폴더명이 본부에 그대로 들어가 사업장·팀명이 본부로 잘못 저장된 것 교정 ──
  //   · 신분당선타워(FM 산하 사업장, 종료) → 본부 FM사업본부로, 사업장명은 발생장소 앞에 보존
  //   · CRM1팀/CRM3팀/마케팅지원팀 → CRM사업본부
  //   (부산·대구·광주·대전지사는 각 사업본부로 취급하므로 그대로 둠)
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='accident_hq_fix_v1'");
    if (done.rowCount === 0) {
      await pool.query(`UPDATE accidents SET "location" = '신분당선타워 ' || COALESCE("location", '')
                        WHERE "hqName" = '신분당선타워' AND COALESCE("location", '') NOT LIKE '신분당선타워%'`);
      const r1 = await pool.query(`UPDATE accidents SET "hqName" = 'FM사업본부' WHERE "hqName" = '신분당선타워'`);
      const r2 = await pool.query(`UPDATE accidents SET "hqName" = 'CRM사업본부' WHERE "hqName" IN ('CRM1팀','CRM3팀','마케팅지원팀')`);
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('accident_hq_fix_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log(`[DB] 산업재해 본부 교정 v1: 신분당선타워→FM ${r1.rowCount}건, CRM계열→CRM사업본부 ${r2.rowCount}건`);
    }
  } catch (e) {
    console.error('산업재해 본부 교정 실패:', e);
  }

  // ── MSDS 관리대장 CAS 재판정(1회) — 이름(키워드)으로 매칭됐던 물질의 CAS 공란 보강 ──
  //   저장된 '성분'을 재판정해 '판정결과'를 갱신(= 각 물질의 법정 대표 CAS 포함).
  //   측정대상/특검대상 문자열은 수동 수정분 보존을 위해 '비어 있을 때만' 채움.
  try {
    const KEY = 'msds_cas_rejudge_v1';
    const claim = await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ($1, 'running') ON CONFLICT (key) DO NOTHING RETURNING key", [KEY]
    );
    if (claim.rowCount > 0) {
      const rows = (await pool.query('SELECT id, "성분", "측정대상", "특검대상" FROM msds_ledger')).rows;
      let updated = 0;
      for (const row of rows) {
        let comps = [];
        try { comps = JSON.parse(row['성분'] || '[]'); } catch (_) {}
        if (!Array.isArray(comps) || comps.length === 0) continue;
        let jr;
        try { jr = judge.judgeAll(comps, {}); } catch (_) { continue; }
        if (!jr || !Array.isArray(jr.components)) continue;
        const wemT = jr.components.filter(c => c.wem && c.wem.result === 'TARGET').map(c => c.name_ko || c.name).filter(Boolean).join(', ');
        const sheT = jr.components.filter(c => c.she && c.she.result === 'TARGET').map(c => c.name_ko || c.name).filter(Boolean).join(', ');
        const newWem = String(row['측정대상'] || '').trim() ? row['측정대상'] : wemT;  // 기존 값 있으면 보존
        const newShe = String(row['특검대상'] || '').trim() ? row['특검대상'] : sheT;
        await pool.query('UPDATE msds_ledger SET "판정결과" = $1, "측정대상" = $2, "특검대상" = $3 WHERE id = $4',
          [JSON.stringify(jr), newWem, newShe, row.id]);
        updated++;
      }
      await pool.query("UPDATE app_settings SET value = $2 WHERE key = $1", [KEY, `done ${updated}건 ${new Date().toISOString()}`]);
      console.log(`[DB] MSDS CAS 재판정 v1: ${updated}건 갱신`);
    }
  } catch (e) {
    console.error('MSDS CAS 재판정 실패:', e);
  }

  // ── 산재 사업개시번호 매핑(1회) — 급여기초(26.09.30) '운영중' 사업장 기준 ──
  // data/site_open_no_20260930.json
  //   · register  : 위드윌·KBCI·동부캐리어 운영중 사업장 → 먼저 등록(이미 같은 이름이 있으면 등록 생략) 후 개시번호 입력
  //   · willvision: 윌앤비전 운영중 사업장 → 기존 사업장에 개시번호 입력
  //   · '확인필요'/'검토' 건은 파일에서 제외(skipped)되어 등록·매핑하지 않음
  // 이름 매칭: 공백·대소문자 무시 → 안 맞으면 (HR)(FM)(부산) 등 접미사 뗀 이름으로 1:1일 때만 매칭.
  // 이미 다른 개시번호가 들어있는 사업장은 덮어쓰지 않음(conflicts로 기록). 결과는 app_settings에 JSON으로 남김.
  try {
    const KEY = 'site_open_no_map_20260930';
    // 서버리스 동시 콜드스타트 대비: 마커를 먼저 선점한 인스턴스만 실행
    const claim = await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ($1, 'running') ON CONFLICT (key) DO NOTHING RETURNING key", [KEY]
    );
    if (claim.rowCount > 0) {
      try {
        const map = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'site_open_no_20260930.json'), 'utf8'));
        const SUFFIX_RE = /\s*\((?:HR|FM|CRM|대구|부산|광주|대전|공항)\)\s*$/i;
        const norm = (v) => String(v == null ? '' : v).replace(/㈜/g, '(주)').replace(/\s+/g, '').toLowerCase();
        const strip = (v) => norm(String(v == null ? '' : v).trim().replace(SUFFIX_RE, ''));

        // 계열사 → 본부(hq) 연결. 없으면 생성(본부 미지정 방지).
        const hqRows = (await pool.query('SELECT id, name, code, "sortOrder" FROM hq')).rows;
        const HQ_CODE = { '위드윌': 'WDW', 'KBCI': 'KBCI', '동부캐리어': 'DBC' };
        const hqIdFor = {};
        for (const company of [...new Set(map.register.map(r => r.company))]) {
          const n = norm(company);
          let hq = hqRows.find(h => norm(h.name) === n)
                || hqRows.find(h => norm(h.name).includes(n))
                || hqRows.find(h => h.code && norm(h.code) === norm(HQ_CODE[company]));
          if (!hq) {
            const maxSort = Math.max(0, ...hqRows.map(h => h.sortOrder || 0));
            hq = (await pool.query(
              `INSERT INTO hq (name, code, "ownerDept", "sortOrder", status, "createdAt")
               VALUES ($1,$2,$1,$3,'active',NOW()::TEXT) RETURNING id, name, code, "sortOrder"`,
              [company, HQ_CODE[company] || '', maxSort + 1]
            )).rows[0];
            hqRows.push(hq);
          }
          hqIdFor[company] = hq.id;
        }

        let sites = (await pool.query('SELECT id, name, "openNo" FROM sites')).rows;
        // 접미사 뗀 이름이 급여기초 전체(종료 포함)에서 여러 사업장과 겹치면 느슨한 매칭 금지
        const ambiguous = new Set(map.ambiguousBases || []);
        const findSite = (name) => {
          const exact = sites.filter(s => norm(s.name) === norm(name));
          if (exact.length) return exact.length === 1 ? exact[0] : null;
          const base = strip(name);
          if (ambiguous.has(base)) return null;
          // 플랫폼에서 '사업장명 정리'로 접미사를 뗀 경우 (예: 신동진반포빌딩(FM) → 신동진반포빌딩)
          const loose = sites.filter(s => norm(s.name) === base);
          return loose.length === 1 ? loose[0] : null;
        };
        const result = { registered: [], mapped: [], already: [], conflicts: [], notFound: [] };
        const applyOpenNo = async (site, name, openNo) => {
          const cur = String(site.openNo || '').trim();
          if (cur === openNo) { result.already.push(name); return; }
          if (cur) { result.conflicts.push({ name, site: site.name, current: cur, file: openNo }); return; }
          await pool.query('UPDATE sites SET "openNo"=$1 WHERE id=$2', [openNo, site.id]);
          site.openNo = openNo;
          result.mapped.push(name);
        };

        // 1) 계열사(위드윌·KBCI·동부캐리어) 운영중 사업장 등록 → 개시번호
        for (const r of map.register) {
          const found = findSite(r.name);
          if (found) { await applyOpenNo(found, r.name, r.openNo); continue; }
          const ins = await pool.query(
            `INSERT INTO sites (name, region, client, manager, phone, status, "hqId", address,
              "orgType", "affiliateName", "openNo", "workType", "contractType", "startAt")
             VALUES ($1,$2,'',$3,'','active',$4,$5,'계열사',$6,$7,$8,$9,$10) RETURNING id, name, "openNo"`,
            [r.name, r.region || '', r.manager || '', hqIdFor[r.company] || null, r.address || '',
             r.company, r.openNo, r.workType || '', r.contractType || '', r.startAt || null]
          );
          sites.push(ins.rows[0]);
          result.registered.push(`${r.company}:${r.name}`);
        }

        // 2) 윌앤비전 운영중 사업장 개시번호 매핑
        for (const r of map.willvision) {
          const site = findSite(r.name);
          if (site) await applyOpenNo(site, r.name, r.openNo);
          else result.notFound.push(r.name);
        }

        const summary = {
          at: new Date().toISOString(),
          registered: result.registered.length, mapped: result.mapped.length, already: result.already.length,
          conflicts: result.conflicts.length, notFound: result.notFound.length, skippedInFile: map.skipped.length,
          detail: result,
        };
        await pool.query('UPDATE app_settings SET value=$1 WHERE key=$2', [JSON.stringify(summary), KEY]);
        console.log(`[DB] 사업개시번호 매핑: 등록 ${summary.registered} / 매핑 ${summary.mapped} / 기존일치 ${summary.already} / 충돌 ${summary.conflicts} / 미발견 ${summary.notFound}`);
      } catch (e) {
        await pool.query('DELETE FROM app_settings WHERE key=$1', [KEY]);  // 실패 시 다음 기동에 재시도
        throw e;
      }
    }
  } catch (e) {
    console.error('사업개시번호 매핑 실패:', e);
  }

  // ── 2026-12-01 소유자 「사업장개시번호 현황」 확정본 반영(1회) ──
  //   data/sites_enrich_20261201.json : ID로 짝 맞춰 사업개시번호·사업개시일자·상시근로자수 입력.
  //   · ID 매칭이라 중복/오입력 없음(검토 대상 노랑·빨강·미성립·신규 건은 파일에서 이미 제외됨).
  //   · 개시번호는 소유자 검증을 거친 확정값이므로 기존값이 있어도 이 값으로 통일(덮어쓰기).
  //   · 상시근로자수는 재해율 분모 표(workplace_headcounts)에 해당 연도로 upsert.
  try {
    const KEY = 'sites_enrich_20261201_v1';
    const claim = await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ($1, 'running') ON CONFLICT (key) DO NOTHING RETURNING key", [KEY]
    );
    if (claim.rowCount > 0) {
      try {
        const HEAD_YEAR = 2026;
        const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'sites_enrich_20261201.json'), 'utf8'));
        const idSet = new Set((await pool.query('SELECT id FROM sites')).rows.map(r => r.id));
        const result = { openNo: 0, openDate: 0, headcount: 0, missingId: [] };
        for (const r of rows) {
          if (!idSet.has(r.id)) { result.missingId.push(r.id); continue; }
          if (r.openNo) {
            await pool.query('UPDATE sites SET "openNo"=$1 WHERE id=$2', [String(r.openNo), r.id]);
            result.openNo++;
          }
          if (r.openDate) {
            await pool.query('UPDATE sites SET "openDate"=$1 WHERE id=$2', [String(r.openDate), r.id]);
            result.openDate++;
          }
          if (r.headcount != null && !Number.isNaN(Number(r.headcount))) {
            await pool.query(
              `INSERT INTO workplace_headcounts ("siteId", year, "workerCount", "updatedAt")
               VALUES ($1,$2,$3,NOW()::TEXT)
               ON CONFLICT ("siteId", year) DO UPDATE SET "workerCount"=EXCLUDED."workerCount", "updatedAt"=EXCLUDED."updatedAt"`,
              [r.id, HEAD_YEAR, Number(r.headcount)]
            );
            result.headcount++;
          }
        }
        const summary = { at: new Date().toISOString(), total: rows.length, ...result, missingId: result.missingId.length };
        await pool.query('UPDATE app_settings SET value=$1 WHERE key=$2', [JSON.stringify(summary), KEY]);
        console.log(`[DB] 개시번호 현황 반영: 개시번호 ${result.openNo} / 개시일자 ${result.openDate} / 근로자수 ${result.headcount} / ID없음 ${result.missingId.length}`);
      } catch (e) {
        await pool.query('DELETE FROM app_settings WHERE key=$1', [KEY]);  // 실패 시 다음 기동에 재시도
        throw e;
      }
    }
  } catch (e) {
    console.error('개시번호 현황 반영 실패:', e);
  }

  // ── 2026-12-02 소유자 「사업장개시번호 현황」 갱신본 반영(1회) ──
  //   12-01 반영분 이후 검토가 풀린 2곳(예스이십사 서울·강서NC점)이 추가된 갱신본.
  //   data/sites_enrich_20261202.json : ID로 짝 맞춰 개시번호·개시일자·상시근로자수 입력(덮어쓰기).
  //   이미 반영된 곳은 같은 값이라 사실상 변화 없음 → 검토 해소분만 새로 들어감.
  try {
    const KEY = 'sites_enrich_20261202_v1';
    const claim = await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ($1, 'running') ON CONFLICT (key) DO NOTHING RETURNING key", [KEY]
    );
    if (claim.rowCount > 0) {
      try {
        const HEAD_YEAR = 2026;
        const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'sites_enrich_20261202.json'), 'utf8'));
        const idSet = new Set((await pool.query('SELECT id FROM sites')).rows.map(r => r.id));
        const result = { openNo: 0, openDate: 0, headcount: 0, missingId: [] };
        for (const r of rows) {
          if (!idSet.has(r.id)) { result.missingId.push(r.id); continue; }
          if (r.openNo) {
            await pool.query('UPDATE sites SET "openNo"=$1 WHERE id=$2', [String(r.openNo), r.id]);
            result.openNo++;
          }
          if (r.openDate) {
            await pool.query('UPDATE sites SET "openDate"=$1 WHERE id=$2', [String(r.openDate), r.id]);
            result.openDate++;
          }
          if (r.headcount != null && !Number.isNaN(Number(r.headcount))) {
            await pool.query(
              `INSERT INTO workplace_headcounts ("siteId", year, "workerCount", "updatedAt")
               VALUES ($1,$2,$3,NOW()::TEXT)
               ON CONFLICT ("siteId", year) DO UPDATE SET "workerCount"=EXCLUDED."workerCount", "updatedAt"=EXCLUDED."updatedAt"`,
              [r.id, HEAD_YEAR, Number(r.headcount)]
            );
            result.headcount++;
          }
        }
        const summary = { at: new Date().toISOString(), total: rows.length, ...result, missingId: result.missingId.length };
        await pool.query('UPDATE app_settings SET value=$1 WHERE key=$2', [JSON.stringify(summary), KEY]);
        console.log(`[DB] 개시번호 현황(12-02) 반영: 개시번호 ${result.openNo} / 개시일자 ${result.openDate} / 근로자수 ${result.headcount} / ID없음 ${result.missingId.length}`);
      } catch (e) {
        await pool.query('DELETE FROM app_settings WHERE key=$1', [KEY]);  // 실패 시 다음 기동에 재시도
        throw e;
      }
    }
  } catch (e) {
    console.error('개시번호 현황(12-02) 반영 실패:', e);
  }

  // ── 2026-12-02 소유자 지시: 사업장명 정정 + 재등록(1회) ──
  //   · ID 94  : 강서NC점 정식명칭으로 변경(서울점 ID 43과는 별개 사업장).
  //   · ID 206 : '아이마켓코리아(부산)'(소멸 → 성립신고 완료). 이름 정정 + 운영중 재활성.
  //              개시번호는 아직 미발급이라 넣지 않음(추후 소유자 통보 시 반영).
  try {
    const KEY = 'sites_relabel_20261202_v1';
    const claim = await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ($1, 'running') ON CONFLICT (key) DO NOTHING RETURNING key", [KEY]
    );
    if (claim.rowCount > 0) {
      try {
        const done = [];
        const r94 = await pool.query(
          `UPDATE sites SET name=$1 WHERE id=94 RETURNING id`,
          ['예스이십사주식회사강서NC점(HR2팀-3파트)']
        );
        if (r94.rowCount) done.push('rename:94');
        const r206 = await pool.query(
          `UPDATE sites SET name=$1, status='active', "openDate"=$2 WHERE id=206 RETURNING id`,
          ['아이마켓코리아(부산)', '2025-02-04']
        );
        if (r206.rowCount) {
          done.push('reactivate:206');
          await pool.query(
            `INSERT INTO workplace_headcounts ("siteId", year, "workerCount", "updatedAt")
             VALUES (206, 2026, 1, NOW()::TEXT)
             ON CONFLICT ("siteId", year) DO UPDATE SET "workerCount"=EXCLUDED."workerCount", "updatedAt"=EXCLUDED."updatedAt"`
          );
        }
        await pool.query('UPDATE app_settings SET value=$1 WHERE key=$2',
          [JSON.stringify({ at: new Date().toISOString(), done }), KEY]);
        console.log(`[DB] 사업장명 정정/재등록: ${done.join(', ') || '대상없음'}`);
      } catch (e) {
        await pool.query('DELETE FROM app_settings WHERE key=$1', [KEY]);
        throw e;
      }
    }
  } catch (e) {
    console.error('사업장명 정정/재등록 실패:', e);
  }

  // ── 2026-12-03 신규 사업장 추가 등록(1회) ──
  //   data/sites_new_20261203.json : 소유자 명단에 새로 추가된 사업장. 파일의 id를 그대로 사용.
  //   (아이마켓코리아(부산)은 기존 ID 206과 동일 사업장이라 신규 등록 제외 — 파일에도 넣지 않음)
  try {
    const KEY = 'sites_new_20261203_v1';
    const claim = await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ($1, 'running') ON CONFLICT (key) DO NOTHING RETURNING key", [KEY]
    );
    if (claim.rowCount > 0) {
      try {
        const HEAD_YEAR = 2026;
        const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'sites_new_20261203.json'), 'utf8'));
        const hqRows = (await pool.query('SELECT id, name FROM hq')).rows;
        const resolveHq = (match) => {
          const m = String(match || '').replace(/\s+/g, '');
          const hit = hqRows.find(h => String(h.name).replace(/\s+/g, '').includes(m));
          return hit ? hit.id : null;
        };
        let added = 0, skipped = 0;
        for (const r of rows) {
          const hid = resolveHq(r.hqMatch);
          const ins = await pool.query(
            `INSERT INTO sites (id, name, region, client, manager, phone, status, "hqId", address, "expiresAt",
               "orgType", "affiliateName", "mgmtNo", "openNo", "workType", "contractType", "startAt", "openDate")
             VALUES ($1,$2,$3,'',$4,'',$5,$6,$7,NULL,$8,'',$9,$10,$11,$12,$13,$14)
             ON CONFLICT (id) DO NOTHING RETURNING id`,
            [r.id, r.name, r.region || '', r.manager || '', r.status || 'active', hid, r.address || '',
             r.orgType || '본사', r.mgmtNo || '', r.openNo || '', r.workType || '', r.contractType || '', r.startAt || null, r.openDate || '']
          );
          if (ins.rowCount) {
            added++;
            if (r.headcount != null && !Number.isNaN(Number(r.headcount))) {
              await pool.query(
                `INSERT INTO workplace_headcounts ("siteId", year, "workerCount", "updatedAt")
                 VALUES ($1,$2,$3,NOW()::TEXT)
                 ON CONFLICT ("siteId", year) DO UPDATE SET "workerCount"=EXCLUDED."workerCount", "updatedAt"=EXCLUDED."updatedAt"`,
                [r.id, HEAD_YEAR, Number(r.headcount)]
              );
            }
          } else { skipped++; }
        }
        // SERIAL 시퀀스를 현재 최대 id로 보정(이후 자동 생성 id 충돌 방지)
        await pool.query("SELECT setval(pg_get_serial_sequence('sites','id'), (SELECT MAX(id) FROM sites))");
        await pool.query('UPDATE app_settings SET value=$1 WHERE key=$2',
          [JSON.stringify({ at: new Date().toISOString(), added, skipped }), KEY]);
        console.log(`[DB] 신규 사업장 등록(12-03): 추가 ${added} / 건너뜀 ${skipped}`);
      } catch (e) {
        await pool.query('DELETE FROM app_settings WHERE key=$1', [KEY]);
        throw e;
      }
    }
  } catch (e) {
    console.error('신규 사업장 등록(12-03) 실패:', e);
  }

  // ── 2026-12-03 소유자 「사업장개시번호 현황」 통합본 반영(1회) ──
  //   data/sites_open_20261203b.json : 340개 사업장의 개시번호·개시일자·관리번호·근로자수·다른 이름.
  //   · 짝 맞추기: ① 파일 ID → ② 사업장명(공백·㈜ 무시, 1:1일 때만). 개시번호는 사업장끼리 같은 번호를 쓰는
  //     경우가 있어(6쌍) 번호로는 짝 맞추지 않음.
  //   · 파일 값이 있는 칸만 덮어씀(최신본 기준). 개시번호 칸의 '미성립/미신고/신고예정' 같은 글자는 번호가 아니라 제외.
  //   · 파일에만 있고 DB에 없는 사업장(newSites)은 새로 등록.
  try {
    const KEY = 'sites_open_20261203b_v1';
    const claim = await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ($1, 'running') ON CONFLICT (key) DO NOTHING RETURNING key", [KEY]
    );
    if (claim.rowCount > 0) {
      try {
        const HEAD_YEAR = 2026;
        const file = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'sites_open_20261203b.json'), 'utf8'));
        const nm = (v) => String(v == null ? '' : v).replace(/㈜/g, '(주)').replace(/\s+/g, '').toLowerCase();
        const siteRows = (await pool.query('SELECT id, name FROM sites')).rows;
        const idSet = new Set(siteRows.map(r => r.id));
        const byName = new Map();
        for (const r of siteRows) { const k = nm(r.name); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(r.id); }
        const R = { byId: 0, byName: 0, openNo: 0, openDate: 0, mgmtNo: 0, altNames: 0, headcount: 0, created: 0, notFound: [] };
        const notFoundRows = [];
        for (const r of file.updates) {
          let sid = null;
          if (idSet.has(r.id)) { sid = r.id; R.byId++; }
          else { const ids = byName.get(nm(r.name)); if (ids && ids.length === 1) { sid = ids[0]; R.byName++; } }
          if (sid == null) { notFoundRows.push(r); continue; }
          const sets = [], vals = [];
          const put = (col, v, counter) => { const t = String(v == null ? '' : v).trim(); if (t) { vals.push(t); sets.push(`"${col}" = $${vals.length}`); R[counter]++; } };
          put('openNo', r.openNo, 'openNo'); put('openDate', r.openDate, 'openDate');
          put('mgmtNo', r.mgmtNo, 'mgmtNo'); put('altNames', r.alt, 'altNames');
          if (sets.length) await pool.query(`UPDATE sites SET ${sets.join(', ')} WHERE id = $${vals.length + 1}`, [...vals, sid]);
          if (r.headcount != null && !Number.isNaN(Number(r.headcount))) {
            await pool.query(
              `INSERT INTO workplace_headcounts ("siteId", year, "workerCount", "updatedAt")
               VALUES ($1,$2,$3,NOW()::TEXT)
               ON CONFLICT ("siteId", year) DO UPDATE SET "workerCount"=EXCLUDED."workerCount", "updatedAt"=EXCLUDED."updatedAt"`,
              [sid, HEAD_YEAR, Number(r.headcount)]
            );
            R.headcount++;
          }
        }
        // DB에 없던 사업장 중 '신규 등록 대상'만 등록
        const newMap = new Map((file.newSites || []).map(n => [n.id, n]));
        const hqRows = (await pool.query('SELECT id, name FROM hq')).rows;
        for (const r of notFoundRows) {
          const n = newMap.get(r.id);
          if (!n) { R.notFound.push(r.id); continue; }
          const m = nm(n.hqMatch);
          const hq = hqRows.find(h => nm(h.name).includes(m));
          const ins = await pool.query(
            `INSERT INTO sites (id, name, region, client, manager, phone, status, "hqId", address, "expiresAt",
               "orgType", "affiliateName", "mgmtNo", "openNo", "workType", "contractType", "startAt", "openDate", "altNames")
             VALUES ($1,$2,$3,'',$4,'','active',$5,$6,NULL,$7,'',$8,$9,$10,$11,$12,$13,$14)
             ON CONFLICT (id) DO NOTHING RETURNING id`,
            [n.id, n.name, n.region || '', n.manager || '', hq ? hq.id : null, n.address || '',
             n.orgType || '본사', n.mgmtNo || '', n.openNo || '', n.workType || '', n.contractType || '',
             n.startAt || null, n.openDate || '', n.alt || '']
          );
          if (ins.rowCount) {
            R.created++;
            if (n.headcount != null && !Number.isNaN(Number(n.headcount))) {
              await pool.query(
                `INSERT INTO workplace_headcounts ("siteId", year, "workerCount", "updatedAt")
                 VALUES ($1,$2,$3,NOW()::TEXT)
                 ON CONFLICT ("siteId", year) DO UPDATE SET "workerCount"=EXCLUDED."workerCount", "updatedAt"=EXCLUDED."updatedAt"`,
                [n.id, HEAD_YEAR, Number(n.headcount)]
              );
            }
          }
        }
        await pool.query("SELECT setval(pg_get_serial_sequence('sites','id'), (SELECT MAX(id) FROM sites))");
        const summary = { at: new Date().toISOString(), total: file.updates.length, ...R, notFound: R.notFound.length, notFoundIds: R.notFound.slice(0, 50) };
        await pool.query('UPDATE app_settings SET value=$1 WHERE key=$2', [JSON.stringify(summary), KEY]);
        console.log(`[DB] 개시번호 현황 통합본 반영: ID짝 ${R.byId} / 이름짝 ${R.byName} / 개시번호 ${R.openNo} / 개시일자 ${R.openDate} / 신규 ${R.created} / 못찾음 ${R.notFound.length}`);
      } catch (e) {
        await pool.query('DELETE FROM app_settings WHERE key=$1', [KEY]);  // 실패 시 다음 기동에 재시도
        throw e;
      }
    }
  } catch (e) {
    console.error('개시번호 현황 통합본 반영 실패:', e);
  }

  const existing = await pool.query('SELECT COUNT(*) FROM users');
  if (parseInt(existing.rows[0].count) === 0) {
    // ── 첫 설치용 관리자 계정 1개만 만든다 ──
    //   ⚠ 비밀번호를 코드에 적지 않는다(공개 저장소). 환경변수 SEED_ADMIN_PW 가 있을 때만 만든다.
    //   실명 직원 계정을 코드로 만들던 예전 방식은 삭제함(비밀번호가 저장소에 남는 문제).
    const seedPw = String(process.env.SEED_ADMIN_PW || '').trim();
    const seedId = String(process.env.SEED_ADMIN_ID || 'admin').trim();
    if (seedPw) {
      await pool.query(
        "INSERT INTO users (name, email, password, dept, role, status) VALUES ($1,$2,$3,$4,'admin','active')",
        ['시스템 관리자', seedId, hashPw(seedPw), '시스템']
      );
      console.log('첫 설치: 관리자 계정 1개 생성(비밀번호는 환경변수에서 읽음)');
    } else {
      console.warn('사용자가 없습니다. SEED_ADMIN_PW 환경변수를 설정하고 다시 시작하면 관리자 계정이 만들어집니다.');
    }
  }

  // ── 기존 평문 비밀번호 일괄 해싱 (이미 해시($2..)인 건 건너뜀) ──
  try {
    const plain = await pool.query("SELECT id, password FROM users WHERE password IS NOT NULL AND password NOT LIKE '$2%'");
    for (const row of plain.rows) {
      await pool.query('UPDATE users SET password=$1 WHERE id=$2', [hashPw(row.password), row.id]);
    }
    if (plain.rowCount > 0) console.log(`[DB] 비밀번호 해싱 마이그레이션: ${plain.rowCount}건`);
  } catch (e) { console.error('[DB] 비번 해싱 마이그레이션 오류:', e.message); }

  // ⚠ 1회 마커: '0건이면 만든다'만으로는 소유자가 기본 카테고리를 전부 지웠을 때 다음 배포에 되살아난다.
  //    처음 한 번만 돌도록 app_settings('cat_seed_v1') 로 감쌌다(2026-12-22).
  const _seeded_cat_seed_v1 = (await pool.query("SELECT 1 FROM app_settings WHERE key='cat_seed_v1'")).rowCount > 0;
  const catExisting = _seeded_cat_seed_v1 ? { rows: [{ count: '1' }] } : await pool.query('SELECT COUNT(*) FROM categories');
  // 이미 자료가 있으면 '시드는 끝났다'고 못 박는다 → 나중에 소유자가 전부 지워도 되살아나지 않음
  if (!_seeded_cat_seed_v1 && parseInt(catExisting.rows[0].count) > 0) await pool.query("INSERT INTO app_settings (key, value) VALUES ('cat_seed_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
  if (parseInt(catExisting.rows[0].count) === 0) {
    await pool.query(`
      INSERT INTO categories (id, name, description, type, icon, "groupName", approval) VALUES
      ('board-docs',      '게시판 게시 서류',            '안전보건위원회 회의록, 산업안전보건법 게시 의무 자료', 'board',      'doc',        '', false),
      ('procedures',      '절차서 및 지침서',            '전사 안전보건 표준 절차서, 작업별 안전 지침',         'board',      'book',       '', false),
      ('training',        '안전보건교육',                '정기/특별 안전보건교육 양식 및 수료 제출',            'form',       'graduation', '', false),
      ('risk-assessment', '위험성평가',                  '정기·수시 위험성평가 양식, 부서별 작성',              'form',       'alert',      '', false),
      ('msds',            '물질안전보건자료 (MSDS)',      '화학물질 MSDS 비치 자료 및 제출 양식',               'board-form', 'flask',      '', false),
      ('ergonomic',       '근골격계부담작업 유해요인조사', '3년 1회 정기 조사 및 수시 조사 자료',                'board',      'body',       '', false),
      ('signage',         '안전보건표지',                '현장 부착용 표지, 라벨, 안내문 다운로드',             'library',    'sign',       '', false),
      ('accident-cases',  '사고 사례 전파',              '중대재해 사이렌 등 동종·유사 재해 예방을 위한 우리 회사·타사 사고사례 전파 자료', 'library', 'alert', '', false),
      ('posters',         '안전보건 포스터',             '월간 캠페인 포스터, 게시판 부착용 자료',              'library',    'image',      '', false),
      ('worker-feedback', '종사자 의견 청취',            '산업안전보건법 제4조 7호에 따라 종사자의 안전보건 관련 의견 청취', 'form',       'comment',    '', false)
    `);
    await pool.query("INSERT INTO app_settings (key, value) VALUES ('cat_seed_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
  }

  // ── '사고 사례 전파' 카테고리 시드 (2026-12-22 삭제) ──
  //   예전에는 "이 카테고리가 없으면 만든다"를 마커 없이 매 기동 실행했다. 그래서 소유자가 카테고리 관리에서
  //   이 카테고리를 지워도 다음 배포에 되살아났다(본부 부활 사고와 같은 모양).
  //   이미 운영 DB에 만들어져 시드의 역할은 끝났으므로 코드를 삭제한다(옛 코드는 git 이력에 있음).

  // ── 안전보건교육 종류 시드 (산업안전보건법 시행규칙 [별표 5]) ──
  // ⚠ 1회 마커: '0건이면 만든다'만으로는 소유자가 교육종류를 전부 지웠을 때 다음 배포에 되살아난다.
  //    처음 한 번만 돌도록 app_settings('edu_types_seed_v1') 로 감쌌다(2026-12-22).
  const _seeded_edu_types_seed_v1 = (await pool.query("SELECT 1 FROM app_settings WHERE key='edu_types_seed_v1'")).rowCount > 0;
  const eduTypesExisting = _seeded_edu_types_seed_v1 ? { rows: [{ count: '1' }] } : await pool.query('SELECT COUNT(*) FROM education_types');
  // 이미 자료가 있으면 '시드는 끝났다'고 못 박는다 → 나중에 소유자가 전부 지워도 되살아나지 않음
  if (!_seeded_edu_types_seed_v1 && parseInt(eduTypesExisting.rows[0].count) > 0) await pool.query("INSERT INTO app_settings (key, value) VALUES ('edu_types_seed_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
  if (parseInt(eduTypesExisting.rows[0].count) === 0) {
    const eduTypeSeed = [
      ['정기교육_근로자',          '정기교육 (근로자)',                   '2시간',
       '산업안전보건법 시행규칙 [별표 5] 제1호 가목 (정기교육)\n○ 산업안전 및 산업재해 예방에 관한 사항(화재ㆍ폭발 사고 발생 시 대피에 관한 사항을 포함한다)\n○ 산업보건 및 건강장해 예방에 관한 사항(폭염ㆍ한파작업으로 인한 건강장해 발생 시 응급조치에 관한 사항을 포함한다)\n○ 위험성 평가에 관한 사항\n○ 건강증진 및 질병 예방에 관한 사항\n○ 유해ㆍ위험 작업환경 관리에 관한 사항\n○ 산업안전보건법령 및 산업재해보상보험 제도에 관한 사항\n○ 직무스트레스 예방 및 관리에 관한 사항\n○ 직장 내 괴롭힘, 고객의 폭언 등으로 인한 건강장해 예방 및 관리에 관한 사항', 10],
      ['채용시교육_근로자',         '채용 시 교육 (근로자)',                '8시간',
       '산업안전보건법 시행규칙 [별표 5] 제1호 다목 (채용 시 교육 및 작업내용 변경 시 교육)\n○ 산업안전 및 산업재해 예방에 관한 사항(화재ㆍ폭발 사고 발생 시 대피에 관한 사항을 포함한다)\n○ 산업보건 및 건강장해 예방에 관한 사항\n○ 위험성 평가에 관한 사항\n○ 산업안전보건법령 및 산업재해보상보험 제도에 관한 사항\n○ 직무스트레스 예방 및 관리에 관한 사항\n○ 직장 내 괴롭힘, 고객의 폭언 등으로 인한 건강장해 예방 및 관리에 관한 사항\n○ 기계ㆍ기구의 위험성과 작업의 순서 및 동선에 관한 사항\n○ 작업 개시 전 점검에 관한 사항\n○ 정리정돈 및 청소에 관한 사항\n○ 사고 발생 시 긴급조치에 관한 사항\n○ 물질안전보건자료에 관한 사항', 20],
      ['작업내용변경_근로자',        '작업내용 변경 시 교육 (근로자)',        '2시간',
       '산업안전보건법 시행규칙 [별표 5] 제1호 다목 (채용 시 교육 및 작업내용 변경 시 교육)\n○ 산업안전 및 산업재해 예방에 관한 사항(화재ㆍ폭발 사고 발생 시 대피에 관한 사항을 포함한다)\n○ 산업보건 및 건강장해 예방에 관한 사항\n○ 위험성 평가에 관한 사항\n○ 산업안전보건법령 및 산업재해보상보험 제도에 관한 사항\n○ 직무스트레스 예방 및 관리에 관한 사항\n○ 기계ㆍ기구의 위험성과 작업의 순서 및 동선에 관한 사항\n○ 작업 개시 전 점검에 관한 사항\n○ 정리정돈 및 청소에 관한 사항\n○ 사고 발생 시 긴급조치에 관한 사항\n○ 물질안전보건자료에 관한 사항', 30],
      ['고객응대_건강보호',         '고객응대근로자 건강보호 교육',           '2시간',
       '산업안전보건법 제41조 (고객응대근로자 건강장해 예방)\n○ 고객응대업무 매뉴얼의 내용 및 활용 방법\n○ 고객응대업무로 인한 건강장해 예방 방법\n[폭력 예방 및 대처]\n○ 공격 등 폭력행동 및 상황에 대한 빠른 인지 방법\n○ 폭력상황·공격적 행동·분노를 누그러뜨리는 방법\n○ 비상경보 및 연락체계 수립·신속한 연락방법\n○ 공격적인 사람과 폭력상황에 침착하게 대처하는 방법\n○ 폭력사건 보고·기록 유지 절차 및 방법\n○ 의학적 치료·상담, 폭력사건·손상 후 보상 및 법적 조치 안내', 35],
      ['정기교육_관리감독자',        '정기교육 (관리감독자)',                '2시간',
       '산업안전보건법 시행규칙 [별표 5] 제1호의2 가목 (정기교육)\n○ 산업안전 및 산업재해 예방에 관한 사항(화재ㆍ폭발 사고 발생 시 대피에 관한 사항을 포함한다)\n○ 산업보건 및 건강장해 예방에 관한 사항(폭염ㆍ한파작업으로 인한 건강장해 발생 시 응급조치에 관한 사항을 포함한다)\n○ 위험성평가에 관한 사항\n○ 유해ㆍ위험 작업환경 관리에 관한 사항\n○ 산업안전보건법령 및 산업재해보상보험 제도에 관한 사항\n○ 직무스트레스 예방 및 관리에 관한 사항\n○ 직장 내 괴롭힘, 고객의 폭언 등으로 인한 건강장해 예방 및 관리에 관한 사항\n○ 작업공정의 유해ㆍ위험과 재해 예방대책에 관한 사항\n○ 사업장 내 안전보건관리체제 및 안전ㆍ보건조치 현황에 관한 사항\n○ 표준안전 작업방법 결정 및 지도ㆍ감독 요령에 관한 사항\n○ 현장근로자와의 의사소통능력 및 강의능력 등 안전보건교육 능력 배양에 관한 사항\n○ 비상시 또는 재해 발생 시 긴급조치에 관한 사항\n○ 그 밖의 관리감독자의 직무에 관한 사항', 40],
      ['채용시교육_관리감독자',      '채용 시 교육 (관리감독자)',             '8시간',
       '산업안전보건법 시행규칙 [별표 5] 제1호의2 나목 (채용 시 교육 및 작업내용 변경 시 교육)\n○ 산업안전 및 산업재해 예방에 관한 사항(화재ㆍ폭발 사고 발생 시 대피에 관한 사항을 포함한다)\n○ 산업보건 및 건강장해 예방에 관한 사항\n○ 위험성평가에 관한 사항\n○ 산업안전보건법령 및 산업재해보상보험 제도에 관한 사항\n○ 직무스트레스 예방 및 관리에 관한 사항\n○ 직장 내 괴롭힘, 고객의 폭언 등으로 인한 건강장해 예방 및 관리에 관한 사항\n○ 기계ㆍ기구의 위험성과 작업의 순서 및 동선에 관한 사항\n○ 작업 개시 전 점검에 관한 사항\n○ 물질안전보건자료에 관한 사항\n○ 사업장 내 안전보건관리체제 및 안전ㆍ보건조치 현황에 관한 사항\n○ 표준안전 작업방법 결정 및 지도ㆍ감독 요령에 관한 사항\n○ 비상시 또는 재해 발생 시 긴급조치에 관한 사항\n○ 그 밖의 관리감독자의 직무에 관한 사항', 50],
      ['작업내용변경_관리감독자',     '작업내용 변경 시 교육 (관리감독자)',     '2시간',
       '산업안전보건법 시행규칙 [별표 5] 제1호의2 나목 (채용 시 교육 및 작업내용 변경 시 교육)\n○ 산업안전 및 산업재해 예방에 관한 사항(화재ㆍ폭발 사고 발생 시 대피에 관한 사항을 포함한다)\n○ 산업보건 및 건강장해 예방에 관한 사항\n○ 위험성평가에 관한 사항\n○ 산업안전보건법령 및 산업재해보상보험 제도에 관한 사항\n○ 기계ㆍ기구의 위험성과 작업의 순서 및 동선에 관한 사항\n○ 작업 개시 전 점검에 관한 사항\n○ 물질안전보건자료에 관한 사항\n○ 사업장 내 안전보건관리체제 및 안전ㆍ보건조치 현황에 관한 사항\n○ 표준안전 작업방법 결정 및 지도ㆍ감독 요령에 관한 사항\n○ 비상시 또는 재해 발생 시 긴급조치에 관한 사항\n○ 그 밖의 관리감독자의 직무에 관한 사항', 60],
      ['MSDS',                  '물질안전보건자료 (MSDS)',              '2시간',
       '물질안전보건자료(MSDS) 교육\n○ 대상화학물질의 명칭(또는 제품명)\n○ 물리적 위험성 및 건강 유해성\n○ 취급상의 주의사항\n○ 적절한 보호구\n○ 응급조치 요령 및 사고시 대처방법\n○ 물질안전보건자료 및 경고표지를 이해하는 방법', 70],
      ['특별교육_공통_근로자',       '특별교육 공통내용 (근로자)',            '8시간',
       '산업안전보건법 시행규칙 [별표 5] 제3호 가목 (특별교육 공통내용 - 근로자)\n○ 산업안전 및 산업재해 예방에 관한 사항\n○ 위험성평가에 관한 사항\n○ 산업안전보건법령 및 산업재해보상보험 제도에 관한 사항\n○ 직무스트레스 예방 및 관리에 관한 사항\n○ 직장 내 괴롭힘, 고객의 폭언 등으로 인한 건강장해 예방 및 관리에 관한 사항\n○ 기계ㆍ기구의 위험성과 작업의 순서 및 동선에 관한 사항\n○ 작업 개시 전 점검에 관한 사항\n○ 정리정돈 및 청소에 관한 사항\n○ 사고 발생 시 긴급조치에 관한 사항\n○ 물질안전보건자료에 관한 사항\n○ 보호구 착용 및 취급방법에 관한 사항', 80],
      ['특별교육_공통_관리감독자',    '특별교육 공통내용 (관리감독자)',         '8시간',
       '산업안전보건법 시행규칙 [별표 5] 제3호 나목 (특별교육 공통내용 - 관리감독자)\n○ 산업안전 및 산업재해 예방에 관한 사항\n○ 위험성평가에 관한 사항\n○ 유해ㆍ위험 작업환경 관리에 관한 사항\n○ 산업안전보건법령 및 산업재해보상보험 제도에 관한 사항\n○ 직무스트레스 예방 및 관리에 관한 사항\n○ 작업공정의 유해ㆍ위험과 재해 예방대책에 관한 사항\n○ 표준안전 작업방법 결정 및 지도ㆍ감독 요령에 관한 사항\n○ 현장근로자와의 의사소통능력 및 강의능력 등 안전보건교육 능력 배양에 관한 사항\n○ 비상시 또는 재해 발생 시 긴급조치에 관한 사항', 90],
      ['특별교육_용접',             '특별교육 개별 (제2호 용접)',            '8시간',
       '특별교육 대상 작업별 교육 <개별내용> 제2호\n아세틸렌 용접장치 또는 가스집합 용접장치를 사용하는 금속의 용접·용단 또는 가열작업\n○ 용접 흄, 분진 및 유해광선 등의 유해성에 관한 사항\n○ 가스용접기, 압력조정기, 호스 및 취관두 등의 기기점검에 관한 사항\n○ 작업방법·순서 및 응급처치에 관한 사항\n○ 안전기 및 보호구 취급에 관한 사항\n○ 화재예방 및 초기대응에 관한 사항\n○ 그 밖에 안전·보건관리에 필요한 사항', 100],
      ['특별교육_전기',             '특별교육 개별 (제17호 전기)',           '8시간',
       '특별교육 대상 작업별 교육 <개별내용> 제17호\n전압이 75볼트 이상인 정전 및 활선작업\n○ 전기의 위험성 및 전격 방지에 관한 사항\n○ 해당 설비의 보수 및 점검에 관한 사항\n○ 정전작업·활선작업 시의 안전작업방법 및 순서에 관한 사항\n○ 절연용 보호구, 절연용 방호구 및 활선작업용 기구 등의 사용에 관한 사항\n○ 그 밖에 안전·보건관리에 필요한 사항', 110],
      ['특별교육_보일러',            '특별교육 개별 (제31호 보일러)',         '8시간',
       '특별교육 대상 작업별 교육 <개별내용> 제31호\n보일러의 설치 및 취급 작업\n○ 기계 및 기기 점화장치 계측기의 점검에 관한 사항\n○ 열관리 및 방호장치에 관한 사항\n○ 작업순서 및 방법에 관한 사항\n○ 그 밖에 안전·보건관리에 필요한 사항', 120],
      ['특별교육_밀폐공간',          '특별교육 개별 (제34호 밀폐공간)',        '8시간',
       '특별교육 대상 작업별 교육 <개별내용> 제34호\n밀폐공간에서의 작업\n○ 산소농도 측정 및 작업환경에 관한 사항\n○ 사고 시의 응급처치 및 비상 시 구출에 관한 사항\n○ 보호구 착용 및 보호 장비 사용에 관한 사항\n○ 작업내용ㆍ안전작업방법 및 절차에 관한 사항\n○ 장비ㆍ설비 및 시설 등의 안전점검에 관한 사항\n○ 그 밖에 안전ㆍ보건관리에 필요한 사항', 140],
      ['특별교육_유해물질',          '특별교육 개별 (제35호 유해물질취급)',      '8시간',
       '특별교육 대상 작업별 교육 <개별내용> 제35호\n허가 또는 관리 대상 유해물질의 제조 또는 취급작업\n○ 취급물질의 성질 및 상태에 관한 사항\n○ 유해물질이 인체에 미치는 영향\n○ 국소배기장치 및 안전설비에 관한 사항\n○ 안전작업방법 및 보호구 사용에 관한 사항\n○ 그 밖에 안전ㆍ보건관리에 필요한 사항', 150],
      ['위험성평가_회의록',          '위험성평가 (회의록)',                 '1시간',
       '위험성평가 (회의록)\n○ 유해ㆍ위험요인 파악 및 위험성 결정\n○ 위험성 감소대책 수립 및 이행\n○ 위험성평가 결과 및 감소대책 논의\n○ 유해ㆍ위험요인별 개선 완료사항 확인\n○ 근로자 의견 청취 및 반영사항', 160],
      ['위험성평가_결과전파',         '위험성평가 (결과 전파교육)',            '1시간',
       '위험성평가 (결과 전파교육)\n○ 위험성평가 실시 결과 공유\n○ 유해ㆍ위험요인 및 감소대책 안내\n○ 작업별 안전수칙 및 주의사항 전달\n○ 근로자 의견 수렴\n○ 개선 완료사항 및 향후 일정 안내', 170],
      ['근골격계',                 '근골격계 유해요인조사',                 '-',
       '근골격계 유해요인조사\n○ 근골격계 부담작업 유해요인 조사 실시\n○ 작업별 유해요인 파악 및 평가\n○ 근골격계질환 예방을 위한 개선대책 수립\n○ 근로자 증상조사 및 건강상태 파악\n○ 작업환경 개선 조치사항 안내', 180],
    ];
    for (const [id, label, hours, content, sortOrder] of eduTypeSeed) {
      await pool.query(
        `INSERT INTO education_types (id, label, hours, content, "sortOrder") VALUES ($1,$2,$3,$4,$5)`,
        [id, label, hours, content, sortOrder]
      );
    }
    console.log(`[DB] education_types 시드 완료: ${eduTypeSeed.length}건`);
    await pool.query("INSERT INTO app_settings (key, value) VALUES ('edu_types_seed_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
  }

  // ── (1회) 사용 안 하는 교육종류 '특별교육 개별 (제32호 압력용기)' 제거 ──
  // 이미 DB에 시드된 항목을 정리. app_settings 마커로 1회만 실행 →
  // 이후 관리화면에서 사용자가 다시 추가하면 그대로 유지됨(재삭제 안 함).
  try {
    const doneP = await pool.query("SELECT value FROM app_settings WHERE key='edu_remove_pressure_vessel_v1'");
    if (doneP.rowCount === 0) {
      const del = await pool.query("DELETE FROM education_types WHERE id='특별교육_압력용기' RETURNING id");
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('edu_remove_pressure_vessel_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      if (del.rowCount) console.log("[DB] 교육종류 '특별교육_압력용기'(제32호 압력용기) 제거 완료");
    }
  } catch (e) { console.error("교육종류 압력용기 제거 실패:", e); }

  // ── (1회) 특별교육 공통내용(근로자) 교육내용 문구 보정: '(특별교육 공통내용)' → '(특별교육 공통내용 - 근로자)' ──
  try {
    const doneW = await pool.query("SELECT value FROM app_settings WHERE key='edu_common_worker_label_v1'");
    if (doneW.rowCount === 0) {
      await pool.query(
        `UPDATE education_types
           SET content = REPLACE(content, '제3호 가목 (특별교육 공통내용)', '제3호 가목 (특별교육 공통내용 - 근로자)')
         WHERE id='특별교육_공통_근로자'`
      );
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('edu_common_worker_label_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log("[DB] 특별교육 공통내용(근로자) 문구 보정 완료");
    }
  } catch (e) { console.error("특별교육 공통내용(근로자) 문구 보정 실패:", e); }

  // ── (1회) MSDS 교육내용 갱신 (항목 보정 + '경고표지 이해' 추가) ──
  try {
    const doneM = await pool.query("SELECT value FROM app_settings WHERE key='edu_msds_content_v2'");
    if (doneM.rowCount === 0) {
      await pool.query(
        `UPDATE education_types SET content=$1 WHERE id='MSDS'`,
        ['물질안전보건자료(MSDS) 교육\n○ 대상화학물질의 명칭(또는 제품명)\n○ 물리적 위험성 및 건강 유해성\n○ 취급상의 주의사항\n○ 적절한 보호구\n○ 응급조치 요령 및 사고시 대처방법\n○ 물질안전보건자료 및 경고표지를 이해하는 방법']
      );
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('edu_msds_content_v2', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log("[DB] MSDS 교육내용 갱신 완료");
    }
  } catch (e) { console.error("MSDS 교육내용 갱신 실패:", e); }

  // ── (1회) 고객응대근로자 건강보호 교육(산안법 제41조) 종류 추가 ──
  try {
    const doneC = await pool.query("SELECT value FROM app_settings WHERE key='edu_add_customer_worker_v1'");
    if (doneC.rowCount === 0) {
      await pool.query(
        `INSERT INTO education_types (id, label, hours, content, "sortOrder") VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`,
        ['고객응대_건강보호', '고객응대근로자 건강보호 교육', '2시간',
         '산업안전보건법 제41조 (고객응대근로자 건강장해 예방)\n○ 고객응대업무 매뉴얼의 내용 및 활용 방법\n○ 고객응대업무로 인한 건강장해 예방 방법\n[폭력 예방 및 대처]\n○ 공격 등 폭력행동 및 상황에 대한 빠른 인지 방법\n○ 폭력상황·공격적 행동·분노를 누그러뜨리는 방법\n○ 비상경보 및 연락체계 수립·신속한 연락방법\n○ 공격적인 사람과 폭력상황에 침착하게 대처하는 방법\n○ 폭력사건 보고·기록 유지 절차 및 방법\n○ 의학적 치료·상담, 폭력사건·손상 후 보상 및 법적 조치 안내', 35]
      );
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('edu_add_customer_worker_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log("[DB] 교육종류 '고객응대근로자 건강보호 교육' 추가 완료");
    }
  } catch (e) { console.error("고객응대근로자 교육종류 추가 실패:", e); }

  // ── (1회) 고객응대근로자 건강보호 교육내용 갱신 v2 (매뉴얼 문구 정리, 추가 교육내용 섹션 제거) ──
  try {
    const doneC2 = await pool.query("SELECT value FROM app_settings WHERE key='edu_customer_worker_content_v2'");
    if (doneC2.rowCount === 0) {
      await pool.query(
        `UPDATE education_types SET content=$1, "updatedAt"=NOW()::TEXT WHERE id='고객응대_건강보호'`,
        ['산업안전보건법 제41조 (고객응대근로자 건강장해 예방)\n○ 고객응대업무 매뉴얼의 내용 및 활용 방법\n○ 고객응대업무로 인한 건강장해 예방 방법\n[폭력 예방 및 대처]\n○ 공격 등 폭력행동 및 상황에 대한 빠른 인지 방법\n○ 폭력상황·공격적 행동·분노를 누그러뜨리는 방법\n○ 비상경보 및 연락체계 수립·신속한 연락방법\n○ 공격적인 사람과 폭력상황에 침착하게 대처하는 방법\n○ 폭력사건 보고·기록 유지 절차 및 방법\n○ 의학적 치료·상담, 폭력사건·손상 후 보상 및 법적 조치 안내']
      );
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('edu_customer_worker_content_v2', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log("[DB] 고객응대근로자 교육내용 갱신(v2) 완료");
    }
  } catch (e) { console.error("고객응대근로자 교육내용 갱신 실패:", e); }

  // ── base64 썸네일 → 스토리지 URL 이관(1회) ──
  // 예전엔 미리보기 이미지를 base64로 posts.thumbUrl에 통째로 저장해 DB가 무겁고 느렸음.
  // base64 썸네일을 스토리지(uploads 버킷)로 옮기고 URL로 교체. app_settings 마커로 1회만.
  try {
    if (supabase) {
      const done = await pool.query("SELECT value FROM app_settings WHERE key='thumb_base64_migrate_v1'");
      if (done.rowCount === 0) {
        const rows = (await pool.query(`SELECT id, "thumbUrl" FROM posts WHERE "thumbUrl" LIKE 'data:image/%'`)).rows;
        let moved = 0;
        for (const r of rows) {
          try {
            const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/s.exec(r.thumbUrl);
            if (!m) continue;
            const mime = m[1];
            const buf = Buffer.from(m[2], 'base64');
            const ext = (mime.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
            const filename = `thumb-${r.id}-${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`;
            const up = await supabase.storage.from('uploads').upload(filename, buf, { contentType: mime, upsert: false });
            if (up.error) continue;
            await pool.query('UPDATE posts SET "thumbUrl"=$1 WHERE id=$2', [fileRef(filename), r.id]);
            moved++;
          } catch (e) { /* 개별 실패는 건너뜀 */ }
        }
        await pool.query("INSERT INTO app_settings (key, value) VALUES ('thumb_base64_migrate_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
        if (moved > 0) console.log(`[DB] base64 썸네일 이관: ${moved}건`);
      }
    }
  } catch (e) { console.error('base64 썸네일 이관 실패:', e); }

  // ── 기존 공개 URL → 보호 경로(/api/file) 이관(1회) ──
  //   버킷을 비공개로 전환해도 기존 자료실 첨부·썸네일이 깨지지 않도록, DB에 저장된
  //   Supabase 공개 URL을 로그인 필요한 /api/file?p= 경로로 바꿔 저장.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='file_private_migrate_v1'");
    if (done.rowCount === 0) {
      const toRef = (val) => {
        const s = String(val || '');
        if (!s || s.startsWith('/api/file') || s.startsWith('data:')) return s; // 이미 보호경로/인라인이면 유지
        if (!/\/object\/(?:public|sign|authenticated)\/uploads\//.test(s)) return s; // 공개 URL 아니면 유지
        const p = objectPathFromRef(s);
        return p ? fileRef(p) : s;
      };
      let nThumb = 0, nAttach = 0;
      // 썸네일
      const trows = (await pool.query(`SELECT id, "thumbUrl" FROM posts WHERE "thumbUrl" LIKE '%/object/%/uploads/%'`)).rows;
      for (const r of trows) {
        const next = toRef(r.thumbUrl);
        if (next !== r.thumbUrl) { await pool.query('UPDATE posts SET "thumbUrl"=$1 WHERE id=$2', [next, r.id]); nThumb++; }
      }
      // 첨부(JSON 배열 또는 콤마/줄바꿈 구분 문자열)
      const arows = (await pool.query(`SELECT id, attachments FROM posts WHERE attachments LIKE '%/object/%/uploads/%'`)).rows;
      for (const r of arows) {
        const orig = String(r.attachments || '');
        let next = orig;
        try {
          const arr = JSON.parse(orig);
          if (Array.isArray(arr)) {
            const mapped = arr.map(a => (a && typeof a === 'object') ? { ...a, url: toRef(a.url) } : toRef(a));
            next = JSON.stringify(mapped);
          }
        } catch (e) {
          // JSON 아니면 URL 문자열들을 통째로 치환
          next = orig.replace(/https?:\/\/[^\s,"]+\/object\/(?:public|sign|authenticated)\/uploads\/[^\s,"]+/g, (u) => toRef(u));
        }
        if (next !== orig) { await pool.query('UPDATE posts SET attachments=$1 WHERE id=$2', [next, r.id]); nAttach++; }
      }
      // 본문에 끼워넣은 이미지/링크(공개 URL) 치환
      let nContent = 0;
      const urlRe = /https?:\/\/[^\s"'<>)]+\/object\/(?:public|sign|authenticated)\/uploads\/[^\s"'<>)]+/g;
      const crows = (await pool.query(`SELECT id, content FROM posts WHERE content LIKE '%/object/%/uploads/%'`)).rows;
      for (const r of crows) {
        const orig = String(r.content || '');
        const next = orig.replace(urlRe, (u) => { const p = objectPathFromRef(u); return p ? fileRef(p) : u; });
        if (next !== orig) { await pool.query('UPDATE posts SET content=$1 WHERE id=$2', [next, r.id]); nContent++; }
      }
      // 이행사항 제출 파일(compliance_submissions.fileUrl)
      let nFile = 0;
      try {
        const frows = (await pool.query(`SELECT id, "fileUrl" FROM compliance_submissions WHERE "fileUrl" LIKE '%/object/%/uploads/%'`)).rows;
        for (const r of frows) {
          const next = toRef(r.fileUrl);
          if (next !== r.fileUrl) { await pool.query('UPDATE compliance_submissions SET "fileUrl"=$1 WHERE id=$2', [next, r.id]); nFile++; }
        }
      } catch (e) { /* 테이블/컬럼 없으면 무시 */ }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('file_private_migrate_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      if (nThumb || nAttach || nFile || nContent) console.log(`[DB] 파일 보호경로 이관: 썸네일 ${nThumb}, 첨부 ${nAttach}, 본문 ${nContent}, 제출파일 ${nFile}`);
    }
  } catch (e) { console.error('파일 보호경로 이관 실패:', e); }

  // ── 상단 메뉴 순서: '안전보건게시판'을 홈 바로 뒤로(1회) ──
  //   이미 저장된 순서가 있으면 기본 순서보다 우선하므로, 저장값에서 위치를 직접 옮겨 둠.
  try {
    const done = await pool.query("SELECT value FROM app_settings WHERE key='menu_safetyboard_after_home_v1'");
    if (done.rowCount === 0) {
      const r = await pool.query("SELECT value FROM app_settings WHERE key='menu_order'");
      if (r.rowCount) {
        let arr = null;
        try { arr = JSON.parse(r.rows[0].value); } catch (e) {}
        if (Array.isArray(arr) && arr.includes('safety-board')) {
          arr = arr.filter((x) => x !== 'safety-board');
          const at = arr.indexOf('dashboard');
          arr.splice(at >= 0 ? at + 1 : 0, 0, 'safety-board');
          await pool.query("UPDATE app_settings SET value=$1 WHERE key='menu_order'", [JSON.stringify(arr)]);
        }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('menu_safetyboard_after_home_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('메뉴 순서 이관 실패:', e); }

  // ── 사업장 관리를 상단 메뉴로(1회) — 소유자 요청. 이후 카테고리 관리에서 올리기/내리기 자유 ──
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='menu_manage_sites_top_v1'");
    if (done.rowCount === 0) {
      const r = await pool.query("SELECT value FROM app_settings WHERE key='menu_moves'");
      let mv = {};
      if (r.rowCount) { try { mv = JSON.parse(r.rows[0].value) || {}; } catch (e) { mv = {}; } }
      if (!mv['manage-sites']) {
        mv['manage-sites'] = 'top';
        if (r.rowCount) await pool.query("UPDATE app_settings SET value=$1 WHERE key='menu_moves'", [JSON.stringify(mv)]);
        else await pool.query("INSERT INTO app_settings (key, value) VALUES ('menu_moves', $1)", [JSON.stringify(mv)]);
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('menu_manage_sites_top_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('사업장 관리 상단 메뉴 설정 실패:', e); }

  // ── 상단 메뉴 구조 개편(1회): 홈 · 사업장관리 · 중대재해처벌법 대응 · 위험성평가 · 안전보건교육 · MSDS · 안전보건자료실 · 법령 · 관리 ──
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='menu_restructure_20261206_v1'");
    if (done.rowCount === 0) {
      const put = async (key, val) => {
        const v = JSON.stringify(val);
        const u = await pool.query('UPDATE app_settings SET value=$2 WHERE key=$1', [key, v]);
        if (u.rowCount === 0) await pool.query('INSERT INTO app_settings (key, value) VALUES ($1, $2)', [key, v]);
      };
      // 이동 설정 초기화(예전 그룹이 사라지므로) · 상단 순서 · 상단 카테고리
      await put('menu_moves', {});
      await put('menu_order', ['dashboard', 'grp-site', 'grp-sd', 'pcat:risk-assessment', 'pcat:training', 'pcat:msds', 'grp-data', 'grp-law', 'grp-admin']);
      await put('promoted_cats', ['risk-assessment', 'training', 'msds']);
      // 위험성평가 하위메뉴에서 '사업개시일자 찾기'·'현장점검 보고서'는 사업장관리로 이동
      const sm = await pool.query("SELECT value FROM app_settings WHERE key='submenus'");
      if (sm.rowCount) {
        let cfg = {}; try { cfg = JSON.parse(sm.rows[0].value) || {}; } catch (e) { cfg = {}; }
        if (Array.isArray(cfg['risk-assessment'])) {
          cfg['risk-assessment'] = cfg['risk-assessment'].filter(it => !(it && it.kind === 'tool' && ['site-opendate', 'field-insp'].includes(it.toolKey)));
          await put('submenus', cfg);
        }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('menu_restructure_20261206_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('상단 메뉴 구조 개편 마이그레이션 실패:', e); }

  // ── 사업장관리 메뉴 순서(1회, 소유자 요청 2026-12-31). 화면에서 정해 둔 순서가 있을 때만 맨 앞 네 가지를 맞추고 나머지는 그대로 둔다 ──
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='menu_site_order_20261231_v1'");
    if (done.rowCount === 0) {
      const r = await pool.query("SELECT value FROM app_settings WHERE key='menu_moves'");
      const mv = r.rowCount ? JSON.parse(r.rows[0].value) : null;
      const cur = mv && mv.__order && mv.__order['grp-site'];
      if (Array.isArray(cur) && cur.length) {
        const first = ['submissions', 'industrial-accident', 'accident-rate', 'site-opendate'];
        mv.__order['grp-site'] = [...first, ...cur.filter(id => !first.includes(id))];
        await pool.query("UPDATE app_settings SET value=$1 WHERE key='menu_moves'", [JSON.stringify(mv)]);
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('menu_site_order_20261231_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('사업장관리 메뉴 순서 설정 실패:', e); }

  // ── 안전보건 포스터 하위메뉴(1회): 안전작업수칙 · 표준안전작업절차 (SOP) — 소유자 요청. 이후 카테고리 관리에서 자유롭게 수정 ──
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='submenu_poster_v1'");
    if (done.rowCount === 0) {
      const cat = (await pool.query("SELECT id FROM categories WHERE REPLACE(name,' ','') = '안전보건포스터' ORDER BY id LIMIT 1")).rows[0];
      if (cat) {
        const sm = await pool.query("SELECT value FROM app_settings WHERE key='submenus'");
        let cfg = {}; if (sm.rowCount) { try { cfg = JSON.parse(sm.rows[0].value) || {}; } catch (e) { cfg = {}; } }
        if (!Array.isArray(cfg[cat.id]) || cfg[cat.id].length === 0) {
          cfg[cat.id] = [
            { uid: 'sm_poster_1', kind: 'board', label: '안전작업수칙', sub: '안전작업수칙', enabled: true },
            { uid: 'sm_poster_2', kind: 'board', label: '표준안전작업절차 (SOP)', sub: '표준안전작업절차 (SOP)', enabled: true },
          ];
          const v = JSON.stringify(cfg);
          const u = await pool.query("UPDATE app_settings SET value=$1 WHERE key='submenus'", [v]);
          if (u.rowCount === 0) await pool.query("INSERT INTO app_settings (key, value) VALUES ('submenus', $1)", [v]);
        }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('submenu_poster_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('안전보건 포스터 하위메뉴 설정 실패:', e); }

  // ── 위험성평가자료실 카테고리(board) + 하위메뉴 연결(1회) ──
  // 소유자 요청: 전사공지처럼 게시판 목록 형식으로 보이도록 type='board'로 생성/변환.
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='risk_library_board_v1'");
    if (done.rowCount === 0) {
      // 1) 카테고리 존재 여부 확인 (이름 기준)
      let catRow = (await pool.query("SELECT id, type FROM categories WHERE name='위험성평가자료실' LIMIT 1")).rows[0];
      if (catRow) {
        // 이미 있으면 type을 board로 (library→board 전환)
        if (catRow.type !== 'board') {
          await pool.query("UPDATE categories SET type='board' WHERE id=$1", [catRow.id]);
        }
      } else {
        // 없으면 새로 생성
        const newId = 'risk-library';
        await pool.query(
          `INSERT INTO categories (id, name, description, type, icon, "groupName", approval)
           VALUES ($1, '위험성평가자료실', '위험성평가 관련 자료 게시판', 'board', 'folder', '', false)
           ON CONFLICT (id) DO NOTHING`,
          [newId]
        );
        catRow = { id: newId };
      }
      // 2) risk-assessment 하위메뉴에 targetCat 연결
      const sm = await pool.query("SELECT value FROM app_settings WHERE key='submenus'");
      let cfg = {}; if (sm.rowCount) { try { cfg = JSON.parse(sm.rows[0].value) || {}; } catch (e2) { cfg = {}; } }
      const arr = Array.isArray(cfg['risk-assessment']) ? cfg['risk-assessment'] : [];
      // targetCat이 이 카테고리를 가리키는 항목이 없으면 추가, 있으면 targetCat만 확인
      const hasLib = arr.some(it => it.targetCat === catRow.id || (it.label && it.label.includes('위험성평가자료실')));
      if (!hasLib) {
        arr.push({ uid: 'sm_risk_lib', kind: 'board', label: '위험성평가자료실', targetCat: catRow.id, enabled: true });
      } else {
        // 이미 있으면 targetCat만 맞춤
        arr.forEach(it => {
          if (it.label && it.label.includes('위험성평가자료실') && !it.targetCat) {
            it.targetCat = catRow.id;
          }
        });
      }
      cfg['risk-assessment'] = arr;
      const v = JSON.stringify(cfg);
      const u = await pool.query("UPDATE app_settings SET value=$1 WHERE key='submenus'", [v]);
      if (u.rowCount === 0) await pool.query("INSERT INTO app_settings (key, value) VALUES ('submenus', $1)", [v]);
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('risk_library_board_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log('[DB] 위험성평가자료실 카테고리(board) + 하위메뉴 연결 완료');
    }
  } catch (e) { console.error('위험성평가자료실 마이그레이션 실패:', e); }

  // ── 위험성평가 자료실 중복 정리(1회) ──
  // v1이 이름의 띄어쓰기를 구분하지 못해 '위험성평가 자료실'(소유자 생성)과
  // '위험성평가자료실'(마이그레이션 생성)이 둘 다 생김.
  // 소유자 결정: 이름은 '위험성평가 자료실', 게시판형(board)으로 만들어진 것만 남김.
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='risk_library_dedupe_v1'");
    if (done.rowCount === 0) {
      const KEEP_NAME = '위험성평가 자료실';
      // 띄어쓰기를 무시하고 '위험성평가자료실'인 카테고리를 모두 찾음
      const found = (await pool.query(
        "SELECT id, name, type FROM categories WHERE REPLACE(name, ' ', '') = '위험성평가자료실' ORDER BY id"
      )).rows;
      if (found.length) {
        // 남길 것: 게시판형(board) 우선, 없으면 첫 번째
        const keeper = found.find(r => r.type === 'board') || found[0];
        const dups = found.filter(r => r.id !== keeper.id);
        // 1) 남길 카테고리를 board + 소유자가 정한 이름으로
        await pool.query("UPDATE categories SET type='board', name=$1 WHERE id=$2", [KEEP_NAME, keeper.id]);
        // 2) 중복 쪽 자료를 남길 쪽으로 이전한 뒤 중복 카테고리 삭제
        for (const d of dups) {
          await pool.query('UPDATE posts SET "categoryId"=$1 WHERE "categoryId"=$2', [keeper.id, d.id]);
          await pool.query('DELETE FROM categories WHERE id=$1', [d.id]);
        }
        // 3) 모든 하위메뉴에서 이 자료실을 가리키는 항목의 targetCat을 남길 쪽으로 교정
        //    (targetCat이 비어 있으면 부모 카테고리로 가버려 '위험성평가' 화면이 열리던 문제)
        const dupIds = new Set(dups.map(d => String(d.id)));
        const sm = await pool.query("SELECT value FROM app_settings WHERE key='submenus'");
        if (sm.rowCount) {
          let cfg = {}; try { cfg = JSON.parse(sm.rows[0].value) || {}; } catch (e2) { cfg = {}; }
          let touched = false;
          Object.keys(cfg).forEach(k => {
            if (!Array.isArray(cfg[k])) return;
            const seen = new Set();
            cfg[k] = cfg[k].filter(it => {
              if (!it || it.kind !== 'board') return true;
              const labelHit = String(it.label || '').replace(/\s/g, '').includes('위험성평가자료실');
              const targetHit = it.targetCat && dupIds.has(String(it.targetCat));
              if (!labelHit && !targetHit) return true;
              // 같은 자료실을 가리키는 항목이 여러 개면 하나만 남김
              if (seen.has('lib')) { touched = true; return false; }
              seen.add('lib');
              it.targetCat = keeper.id;
              it.label = KEEP_NAME;
              touched = true;
              return true;
            });
          });
          if (touched) {
            await pool.query("UPDATE app_settings SET value=$1 WHERE key='submenus'", [JSON.stringify(cfg)]);
          }
        }
        console.log('[DB] 위험성평가 자료실 중복 정리 완료 (남김: ' + keeper.id + ', 삭제: ' + dups.map(d => d.id).join(',') + ')');
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('risk_library_dedupe_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('위험성평가 자료실 중복 정리 실패:', e); }

  // ── 삭제한 테스트 계정의 접속 기록 정리(1회, 소유자 요청) ──
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='login_log_cleanup_test3_v1'");
    if (done.rowCount === 0) {
      const r = await pool.query("DELETE FROM login_log WHERE name = '민캡틴 test3'");
      console.log('[DB] 삭제된 테스트 계정 접속 기록 정리: ' + r.rowCount + '건');
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('login_log_cleanup_test3_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('접속 기록 정리 실패:', e); }

  // ── 특정 IP 접속 기록 삭제(1회, 소유자 요청) ──
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='login_log_cleanup_ip_22339_v1'");
    if (done.rowCount === 0) {
      const r = await pool.query("DELETE FROM login_log WHERE ip = '223.39.80.73'");
      console.log('[DB] 특정 IP(223.39.80.73) 접속 기록 삭제: ' + r.rowCount + '건');
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('login_log_cleanup_ip_22339_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('IP 접속 기록 삭제 실패:', e); }

  // ── 위험성평가란? 저장된 안내문의 평가방법 문구를 빈도강도법으로 교정(1회) ──
  //   소유자 확인: 회사는 '위험성 수준 3단계 판단법'이 아니라 빈도강도법 사용.
  //   이미 수정 모달로 저장된 risk_guide 설정의 methodText에 옛 문구가 남아 있으면 교체.
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='risk_guide_bindo_v1'");
    if (done.rowCount === 0) {
      const rg = await pool.query("SELECT value FROM app_settings WHERE key='risk_guide'");
      if (rg.rowCount) {
        try {
          const obj = JSON.parse(rg.rows[0].value) || {};
          if (typeof obj.methodText === 'string' && obj.methodText.includes('3단계')) {
            obj.methodText = "우리 회사는 재해발생 **가능성(빈도)과 중대성(강도)을 곱해** 위험의 크기를 판단하는 **빈도강도법**을 씁니다. 가능성과 중대성을 각각 3, 2, 1로 매겨 곱한 값으로 위험성 수준을 정합니다.";
            await pool.query("UPDATE app_settings SET value=$1 WHERE key='risk_guide'", [JSON.stringify(obj)]);
            console.log('[DB] risk_guide.methodText 빈도강도법으로 교정');
          }
        } catch (e2) { console.error('risk_guide 파싱 실패:', e2); }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('risk_guide_bindo_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('risk_guide 교정 실패:', e); }

  // ── 위험성평가란? 저장된 실시 시기 카드(kinds)를 소유자 원본 박스로 교정(1회) ──
  //   소유자 제공 「참고」 박스(최초·정기·수시) 기준으로 법 조항(①②③)·문구를 통일.
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='risk_guide_kinds_v2'");
    if (done.rowCount === 0) {
      const rg = await pool.query("SELECT value FROM app_settings WHERE key='risk_guide'");
      if (rg.rowCount) {
        try {
          const obj = JSON.parse(rg.rows[0].value) || {};
          if (Array.isArray(obj.kinds) && obj.kinds.length > 0) {
            obj.kinds = [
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
            ];
            await pool.query("UPDATE app_settings SET value=$1 WHERE key='risk_guide'", [JSON.stringify(obj)]);
            console.log('[DB] risk_guide.kinds 소유자 원본 박스로 교정');
          }
        } catch (e2) { console.error('risk_guide kinds 파싱 실패:', e2); }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('risk_guide_kinds_v2', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('risk_guide kinds 교정 실패:', e); }

  // ── 과태료 타임라인: KBCI를 50명 이상(2027.1.1) 칸으로 이동(1회) — KBCI 상시근로자 50명 이상 ──
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='risk_guide_kbci_2027_v1'");
    if (done.rowCount === 0) {
      const rg = await pool.query("SELECT value FROM app_settings WHERE key='risk_guide'");
      if (rg.rowCount) {
        try {
          const obj = JSON.parse(rg.rows[0].value) || {};
          if (Array.isArray(obj.timeline) && obj.timeline.length) {
            // "대상: A·B·C" 에서 이름 목록만 다루는 헬퍼
            const parse = (s) => { const m = String(s || '').match(/^(대상:\s*)?(.*)$/); return { pre: m[1] || '', names: m[2].split('·').map(x => x.trim()).filter(Boolean) }; };
            const build = (pre, names) => (pre || '대상: ') + names.join('·');
            obj.timeline.forEach((t) => {
              const title = String(t.t || '');
              if (/50\s*명?\s*이상/.test(title)) {           // 2027.1.1 칸: KBCI 추가
                const p = parse(t.s); if (!p.names.includes('KBCI')) p.names.push('KBCI'); t.s = build(p.pre, p.names);
              } else if (/50\s*명?\s*미만/.test(title)) {     // 2028.1.1 칸: KBCI 제거
                const p = parse(t.s); t.s = build(p.pre, p.names.filter((x) => x !== 'KBCI'));
              }
            });
            await pool.query("UPDATE app_settings SET value=$1 WHERE key='risk_guide'", [JSON.stringify(obj)]);
            console.log('[DB] risk_guide.timeline KBCI를 2027.1.1(50명 이상)로 이동');
          }
        } catch (e2) { console.error('risk_guide timeline 파싱 실패:', e2); }
      }
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('risk_guide_kbci_2027_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
    }
  } catch (e) { console.error('risk_guide timeline 교정 실패:', e); }

  // ── 안전보건교육 하위메뉴에 '외국인 기초안전보건교육' 외부 링크 추가(1회) ──
  try {
    const done = await pool.query("SELECT 1 FROM app_settings WHERE key='submenu_training_foreign_v1'");
    if (done.rowCount === 0) {
      const sm = await pool.query("SELECT value FROM app_settings WHERE key='submenus'");
      let cfg = {}; if (sm.rowCount) { try { cfg = JSON.parse(sm.rows[0].value) || {}; } catch (e2) { cfg = {}; } }
      const arr = Array.isArray(cfg['training']) ? cfg['training'] : [];
      const hasIt = arr.some(it => it.kind === 'link' && it.url && it.url.includes('kosha.step.or.kr'));
      if (!hasIt) {
        arr.push({ uid: 'sm_foreign_edu', kind: 'link', label: '외국인 기초안전보건교육', url: 'https://kosha.step.or.kr/main.do', enabled: true });
      }
      cfg['training'] = arr;
      const v = JSON.stringify(cfg);
      const u = await pool.query("UPDATE app_settings SET value=$1 WHERE key='submenus'", [v]);
      if (u.rowCount === 0) await pool.query("INSERT INTO app_settings (key, value) VALUES ('submenus', $1)", [v]);
      await pool.query("INSERT INTO app_settings (key, value) VALUES ('submenu_training_foreign_v1', NOW()::TEXT) ON CONFLICT (key) DO NOTHING");
      console.log('[DB] 안전보건교육 > 외국인 기초안전보건교육 외부 링크 추가 완료');
    }
  } catch (e) { console.error('외국인 기초안전보건교육 하위메뉴 설정 실패:', e); }

  // ── 윌비모터스·동부캐리어 = 회사 전체가 한 사업장(소유자 확정 2026-12-23) ── 소속 사업장이 하나도 없을 때만 회사 이름으로 1곳 등록(1회)
  try {
    const KEY = 'solo_company_sites_v2';
    if ((await pool.query('SELECT 1 FROM app_settings WHERE key=$1', [KEY])).rowCount === 0) {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await c.query('SELECT pg_advisory_xact_lock(20261224)');
        if ((await c.query('SELECT 1 FROM app_settings WHERE key=$1', [KEY])).rowCount === 0) {
          const out = [];
          for (const h of (await c.query('SELECT id, name FROM hq ORDER BY id')).rows.filter(x => isSoloCompany(x.name))) {
            const name = noSpace(h.name);
            const has = (await c.query(`SELECT 1 FROM sites WHERE "hqId"=$1 OR REPLACE(name,' ','')=$2 LIMIT 1`, [h.id, name])).rowCount;
            if (has) { out.push(name + ':있음'); continue; }
            await c.query(`INSERT INTO sites (name, region, client, manager, phone, status, "hqId", address, "orgType", "affiliateName")
              VALUES ($1,'','','','','active',$2,'','계열사',$1)`, [name, h.id]);
            out.push(name + ':등록');
          }
          out.push('계정연결:' + await linkSoloAccounts(c));
          await c.query('INSERT INTO app_settings (key, value) VALUES ($1,$2)', [KEY, JSON.stringify(out)]);
          console.log('[DB] 회사 전체가 한 사업장인 계열사:', out.join(', ') || '본부 없음');
        }
        await c.query('COMMIT');
      } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    }
  } catch (e) { console.error('계열사 사업장 등록 실패:', e); }

  console.log('DB 초기화 완료!');
}
// 여러 현장을 맡는 아웃소싱 회사가 아니라 회사 전체가 한 사업장인 계열사
const isSoloCompany = (name) => ['윌비모터스', '동부캐리어'].includes(noSpace(name));
// 그 회사의 사업 담당자·팀원·현장 계정은 담당 사업장이 비어 있으면 자기 회사 사업장으로 채운다(소유자 확정: 회사 본사 담당자들이 직접 한다)
//   마이그레이션과 계정 만들기·수정·승인 뒤에 함께 쓴다. 이미 지정된 계정과 승인 전·비활성 계정은 건드리지 않는다
async function linkSoloAccounts(db = pool) {
  let n = 0;
  const rows = (await db.query('SELECT s.id, s.name, s."hqId", h.name AS hq FROM sites s JOIN hq h ON h.id=s."hqId" ORDER BY s.id')).rows
    .filter(r => isSoloCompany(r.hq) && noSpace(r.name) === noSpace(r.hq));
  for (const s of rows) {
    n += (await db.query(`UPDATE users SET "siteIds"=$1 WHERE "hqId"=$2 AND COALESCE(TRIM("siteIds"),'')='' AND COALESCE(status,'active')='active'
      AND role IN ('biz_manager','staff','site_manager','site_staff')
      AND NOT (role='staff' AND REGEXP_REPLACE(COALESCE(dept,'')||COALESCE(team,''),'\\s','','g') ~ $3)`,   // 인사·회계 등 전 사업장을 보는 팀원은 그대로
      [String(s.id), s.hqId, SUPPORT_SITE_DEPT_RE.source])).rowCount;
  }
  return n;
}
const linkSoloSafe = () => linkSoloAccounts().catch(e => console.error('계열사 계정 연결:', e.message));

// ── Users ──
// ── 계정 변경 권한(서버에서 재확인) ──
//   시스템 관리자=전부, 관리자급(safety·ceo·hs_chief)=시스템 관리자 계정 제외 전부,
//   팀 공용(manager·staff·biz_manager)=현장 계정(site_manager·site_staff)만, 현장대리인=현장 직원(site_staff)만, 그 외=불가
const canTouchRole = (req, r) => {
  const me = roleOf(req);
  if (me === 'admin') return true;
  if (isAdminLevel(req)) return r !== 'admin';
  if (['manager', 'team', 'staff', 'biz_manager'].includes(me)) return ['site_manager', 'site_staff'].includes(r);
  if (me === 'site_manager') return r === 'site_staff';
  return false;
};
const csvIds = (v) => String(v || '').split(',').map(s => s.trim()).filter(Boolean);
// 이 계정이 다룰 수 있는 사업장 번호 모음(보이는 사업장과 같은 기준). 사업장 수정·담당 지정·현장 계정 관리가 함께 쓴다.
async function editableSiteIds(req) {
  const only = await isSiteViewOnly(req);
  if (only) return new Set(only);
  return new Set((await visibleSitesFor(req)).rows.map(r => String(r.id)));
}
// newSiteIds 를 주면, 관리자급이 아닌 계정이 자기 범위 밖 사업장을 계정에 새로 붙이지 못하게 한다.
// 내 소속 본부 번호(겸임 포함, 물류·KBCI 는 한 조직이라 함께)와 이름
async function myHqs(req) {
  const me = (await pool.query('SELECT "hqId", "extraHqIds", dept, team FROM users WHERE id=$1', [req.session && req.session.uid])).rows[0] || {};
  const seesAll = roleOf(req) === 'staff' && SUPPORT_SITE_DEPT_RE.test(deptTeamText(me));   // 노무지원·인사·총무·회계
  const hq = (await pool.query('SELECT id, name FROM hq')).rows;
  const ids = new Set([String(me.hqId || ''), ...csvIds(me.extraHqIds)].filter(x => /^\d+$/.test(x)));
  const linked = hq.filter(h => /물류|KBCI/i.test(noSpace(h.name))).map(h => String(h.id));
  if (linked.some(x => ids.has(x))) linked.forEach(x => ids.add(x));
  return { ids, seesAll, names: new Set(hq.filter(h => ids.has(String(h.id))).map(h => noSpace(h.name).toLowerCase())) };
}
// 이미 지워진 사업장 번호는 빼고 돌려준다(옛 번호 때문에 정상 계정 관리가 막히지 않게)
async function liveSiteIds(ids) {
  if (!ids.length) return [];
  return (await pool.query('SELECT id FROM sites WHERE id::text = ANY($1::text[])', [ids])).rows.map(x => String(x.id));
}
async function guardUserWrite(req, res, targetId, newRole, newSiteIds, newHqId) {
  let curIds = [], tgtHq = '';
  if (targetId != null) {
    const t = await pool.query('SELECT role, "siteIds", "hqId" FROM users WHERE id=$1', [targetId]);
    if (t.rowCount) tgtHq = String(t.rows[0].hqId || '');
    curIds = csvIds(t.rows[0] && t.rows[0].siteIds);
    if (t.rowCount && !canTouchRole(req, t.rows[0].role || 'staff')) { res.status(403).json({ error: '이 계정을 바꿀 권한이 없습니다.' }); return false; }
  }
  if (newRole !== undefined && !canTouchRole(req, String(newRole || 'staff'))) { res.status(403).json({ error: '이 역할을 지정할 권한이 없습니다.' }); return false; }
  if (!isAdminLevel(req)) {
    const scope = await editableSiteIds(req);
    // 다른 팀 현장 계정을 고치거나 비밀번호를 새로 발급해 그 계정으로 들어가는 것을 막는다. 일부만 겹쳐도 안 된다(모두 내 범위여야 함)
    const live = await liveSiteIds(curIds);
    if (live.some(x => !scope.has(x))) { res.status(403).json({ error: '담당하지 않는 사업장의 계정입니다.' }); return false; }
    // 계정의 본부도 확인한다. 그 본부 직원 이름이 보이기 때문. 내 본부이거나, 내가 맡은 사업장의 본부이거나, 전 사업장을 보는 지원부서면 된다.
    const { ids: hqs, seesAll } = await myHqs(req);
    const mySites = csvIds(newSiteIds).filter(x => scope.has(x));
    const siteHqs = new Set(mySites.length ? (await pool.query('SELECT "hqId" FROM sites WHERE id::text = ANY($1::text[])', [mySites])).rows.map(x => String(x.hqId || '')) : []);
    const hqOk = (h) => seesAll || hqs.has(h) || siteHqs.has(h);
    if (newHqId && String(newHqId) !== tgtHq && !hqOk(String(newHqId))) { res.status(403).json({ error: '다른 본부로는 지정할 수 없습니다.' }); return false; }
    // 사업장이 아직 지정되지 않은 현장 계정은 본부로 확인한다
    if (targetId != null && !live.length && !(tgtHq ? (seesAll || hqs.has(tgtHq)) : (seesAll || hqs.size || scope.size))) {
      res.status(403).json({ error: '다른 본부의 계정입니다.' }); return false;
    }
    if (csvIds(newSiteIds).some(x => !scope.has(x) && !curIds.includes(x))) { res.status(403).json({ error: '담당하지 않는 사업장은 지정할 수 없습니다.' }); return false; }
  }
  return true;
}

// 로그인한 본인 계정 최신 정보(역할·담당 사업장 등) — 화면이 저장해 둔 옛 정보를 새로 맞출 때 사용
app.get('/api/me', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM users WHERE id=$1', [req.session && req.session.uid]);
    if (!r.rowCount) return res.status(404).json({ error: '계정을 찾을 수 없습니다.' });
    const { password, sessionToken, ...user } = r.rows[0];
    res.json({ user });
  } catch (e) { res.status(500).json({ error: '조회 실패' }); }
});

//   ⚠ 예전에는 로그인만 하면 누구나 전 직원 명단(실명·아이디·연락처·마지막 접속 IP)을 받아갈 수 있었다.
//     계정 목록 화면은 시스템 관리자 전용인데 서버가 안 막아, 주소를 직접 치면 전 직원이 나왔다(소유자 지시로 차단).
//     - 관리자급(admin·safety·ceo·hs_chief)만 전부, 그대로 받는다(계정 목록·가입 승인·권한 화면에 필요).
//     - 그 밖의 계정은 **같은 본부 사람만**, 그나마 **화면에 필요한 칸만**(아이디·연락처·접속 IP 제외).
//       사업장 담당자 고르기·우리 팀 담당 사업장 지정에 필요한 만큼만 남긴 것.
//     - 본인 계정은 언제나 전부 포함한다(로그인 정보 갱신에 쓰임).
const USERS_FULL_ROLES = ['admin', 'safety', 'ceo', 'hs_chief'];
const slimUser = (u) => ({
  id: u.id, name: u.name, dept: u.dept, team: u.team, position: u.position,
  role: u.role, status: u.status, hqId: u.hqId, siteIds: u.siteIds,
});
app.get('/api/users', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM users ORDER BY id');
    // 비밀번호는 절대 내보내지 않음 (해시라도 노출 금지)
    const rows = result.rows.map(({ password, sessionToken, ...rest }) => rest);
    if (USERS_FULL_ROLES.includes(roleOf(req))) return res.json({ users: rows });

    const myId = req.session && req.session.uid;
    const me = rows.find(u => String(u.id) === String(myId));
    const mine = me ? [me] : [];
    if (!me || me.hqId == null) return res.json({ users: mine });

    // 같은 본부(물류 ↔ KBCI 는 한 조직이라 함께)
    //   겸임 본부(extraHqIds)도 포함한다. 화면(pages-team-sites)과 쓰기 API(PUT /api/users/:id/sites)가
    //   겸임 본부를 인정하므로, 목록만 빼면 그 본부 사람이 안 보여 사업장을 지정할 수 없다.
    let allow = new Set([String(me.hqId)]);
    String(me.extraHqIds || '').split(',').map(x => x.trim()).filter(x => /^\d+$/.test(x)).forEach(x => allow.add(x));
    try {
      const hqRows = (await pool.query('SELECT id, name FROM hq')).rows;
      const nameOf = (id) => String((hqRows.find(h => String(h.id) === String(id)) || {}).name || '');
      if (/물류|KBCI/.test(nameOf(me.hqId))) {
        hqRows.forEach(h => { if (/물류|KBCI/.test(String(h.name || ''))) allow.add(String(h.id)); });
      }
    } catch (e) {}
    const others = rows.filter(u => String(u.id) !== String(myId) && allow.has(String(u.hqId)));
    res.json({ users: mine.concat(others.map(slimUser)) });
  } catch (e) {
    console.error('GET /api/users 오류:', e);
    res.status(500).json({ error: '계정 목록을 불러오지 못했습니다.' });
  }
});

// ── 계정 일괄 등록 (시스템 관리자 전용) — 엑셀(그룹웨어 ID 기준)에서 만든 목록으로 계정을 한꺼번에 생성 ──
//   body: { password, users:[{ name, loginId, dept, position, phone, role }] }
//   아이디=loginId(소문자), 초기 비밀번호 공통(해시 1회 계산), 첫 로그인 때 변경 안내(mustChangePw). 이미 있는 아이디는 건너뜀.
app.post('/api/users/bulk', async (req, res) => {
  if (deny(roleOf(req) === 'admin', res, '계정 일괄 등록은 시스템 관리자만 가능합니다.')) return;
  try {
    const b = req.body || {};
    const password = String(b.password || '').trim();   // 앞뒤 빈칸이 섞여 저장되면 아무도 로그인할 수 없다
    if (password.length < 6) return res.status(400).json({ error: '초기 비밀번호는 6자 이상이어야 합니다.' });
    const list = Array.isArray(b.users) ? b.users : [];
    if (!list.length) return res.status(400).json({ error: '등록할 사용자가 없습니다.' });
    if (list.length > 500) return res.status(400).json({ error: '한 번에 500명까지 등록할 수 있습니다.' });
    const ROLES = ['ceo', 'hs_chief', 'safety', 'manager', 'exec', 'edu', 'staff', 'biz_manager', 'site_manager', 'viewer'];
    const hash = hashPw(password);
    const nowIso = new Date().toISOString();
    const hqIds = new Set((await pool.query('SELECT id FROM hq')).rows.map(r => Number(r.id)));
    let created = 0; const skipped = [];
    const seen = new Set();
    for (const u of list) {
      const name = String((u && u.name) || '').trim();
      const loginId = String((u && u.loginId) || '').trim().toLowerCase();
      if (!name || !/^[a-z0-9._-]{3,}$/.test(loginId)) { skipped.push({ loginId: loginId || '(없음)', reason: '이름·아이디 형식' }); continue; }
      if (seen.has(loginId)) { skipped.push({ loginId, reason: '목록 안 중복' }); continue; }
      seen.add(loginId);
      const dup = await pool.query('SELECT 1 FROM users WHERE LOWER(TRIM(email))=$1', [loginId]);
      if (dup.rowCount) { skipped.push({ loginId, reason: '이미 있는 아이디' }); continue; }
      const role = ROLES.includes(u.role) ? u.role : 'staff';
      const dt = splitDeptTeam(u.dept, u.team);   // 엑셀의 '본부 / 팀'을 부서와 팀으로 나눠 저장
      await pool.query(
        `INSERT INTO users (name, email, password, dept, role, status, "hqId", "siteIds", phone, position, "joinedAt", "pwChangedAt", "mustChangePw", team)
         VALUES ($1,$2,$3,$4,$5,'active',$9,'',$6,$7,$8,$8,true,$10)`,
        [name, loginId, hash, dt.dept.slice(0, 100), role, '', String(u.position || '').slice(0, 30), nowIso, hqIds.has(Number(u.hqId)) ? Number(u.hqId) : null, dt.team.slice(0, 50)]
      );
      created++;
    }
    if (created) { try { await saveInitialPwHash(hash); } catch (e) { console.warn('초기 비밀번호 보관 실패:', e.message); } }   // 되돌리기 버튼이 같은 값을 쓰도록
    await linkSoloSafe();
    res.json({ created, skipped });
  } catch (e) { console.error('POST /api/users/bulk 오류:', e); res.status(500).json({ error: e.message }); }
});

app.post('/api/users', async (req, res) => {
  try {
    const { name, email, password, role, hqId, siteIds, phone, position } = req.body;
    const { dept, team } = splitDeptTeam(req.body.dept, req.body.team);
    if (!role) return res.status(400).json({ error: '권한을 선택해주세요.' });
    if (!(await guardUserWrite(req, res, null, role, siteIds, hqId))) return;
    // 입력 검증
    if (!name || !String(name).trim()) return res.status(400).json({ error: '이름을 입력해주세요.' });
    if (!email || !String(email).trim()) return res.status(400).json({ error: '아이디를 입력해주세요.' });
    if (String(email).trim().length < 3) return res.status(400).json({ error: '아이디는 3자 이상이어야 합니다.' });
    if (!password || !String(password).trim()) return res.status(400).json({ error: '비밀번호를 입력해주세요.' });
    // 중복 체크
    const dup = await pool.query('SELECT id, name FROM users WHERE LOWER(TRIM(email))=LOWER(TRIM($1))', [email]);
    if (dup.rowCount > 0) {
      return res.status(409).json({ error: `이미 사용 중인 아이디입니다 (사용자: ${dup.rows[0].name}).` });
    }
    const nowIso = new Date().toISOString();
    const result = await pool.query(
      `INSERT INTO users (name, email, password, dept, role, status, "hqId", "siteIds", phone, position, "joinedAt", "pwChangedAt", "mustChangePw", team)
       VALUES ($1,$2,$3,$4,$5,'active',$6,$7,$8,$9,$10,$11,true,$12) RETURNING *`,
      [name, String(email).trim(), hashPw(String(password).trim()), dept, role, hqId||null, siteIds||'', '', position||'', nowIso, nowIso,
       team]
    );
    const { password: _pw, sessionToken: _t, ...safeUser } = result.rows[0];
    await linkSoloSafe();
    res.json({ user: safeUser });
  } catch (e) {
    console.error('POST /api/users 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/users/:id', async (req, res) => {
  const { name, email, password, role, status, phone, position, hqId, siteIds } = req.body;
  // 예전 화면을 열어 둔 채 저장해도 '본부 / 팀' 글자가 되살아나지 않게 여기서도 나눈다
  const { dept, team } = splitDeptTeam(req.body.dept, req.body.team);
  // 겸임 본부(추가로 보는 본부) — 숫자 id만, 주 본부(hqId)는 제외하고 CSV로 정리
  //   ⚠ 값이 아예 오지 않으면(undefined) 빈 값으로 덮어쓰지 말고 **기존 값을 그대로 둔다**.
  //     그러지 않으면 팀·권한만 바꾸는 저장 한 번에 소유자가 정한 임원 열람 범위('*'·겸임 본부)가 지워진다.
  //   겸임 본부는 볼 수 있는 범위를 넓히므로 관리자급이 보낸 것만 반영한다.
  const extraHqIdsSent = req.body.extraHqIds !== undefined && isAdminLevel(req);
  const extraHqIds = String(req.body.extraHqIds || '')
    // '*' = 전사 열람 지정(임원 중 전체를 보셔야 하는 분). 나머지는 본부 id(숫자)만.
    .split(',').map(s => s.trim()).filter(s => s === '*' || (/^\d+$/.test(s) && s !== String(hqId || '')))
    .filter((v, i, a) => a.indexOf(v) === i).join(',');
  try {
    if (!(await guardUserWrite(req, res, req.params.id, role || 'staff', siteIds, hqId))) return;
    // 입력 검증
    if (!name || !String(name).trim()) return res.status(400).json({ error: '이름을 입력해주세요.' });
    if (!email || !String(email).trim()) return res.status(400).json({ error: '아이디를 입력해주세요.' });
    if (String(email).trim().length < 3) return res.status(400).json({ error: '아이디는 3자 이상이어야 합니다.' });
    // 아이디 중복 체크 — 본인 제외하고 다른 사용자가 같은 email 쓰는지
    const dup = await pool.query(
      'SELECT id, name FROM users WHERE LOWER(TRIM(email))=LOWER(TRIM($1)) AND id != $2',
      [email, req.params.id]
    );
    if (dup.rowCount > 0) {
      return res.status(409).json({ error: `이미 사용 중인 아이디입니다 (사용자: ${dup.rows[0].name}).` });
    }
    // '첫 로그인 때 비밀번호 다시 설정' 체크 — 다음 로그인에서 비밀번호 설정 화면이 다시 뜸
    const mustChange = req.body.mustChangePw === true || req.body.mustChangePw === 'true';
    // password가 제공됐을 때만 같이 업데이트, 아니면 기존 유지
    if (password && String(password).trim()) {
      const result = await pool.query(
        `UPDATE users SET name=$1, email=$2, password=$3, dept=$4, role=$5, status=$6,
                          phone=$7, position=$8, "hqId"=$9, "siteIds"=$10,
                          "extraHqIds"=CASE WHEN $16::bool THEN $11 ELSE "extraHqIds" END, "pwChangedAt"=$12,
                          "mustChangePw"=$13, team=$14
         WHERE id=$15 RETURNING *`,
        [name||'', email||'', hashPw(String(password).trim()), dept||'', role||'staff', status||'active',
         '', position||'', hqId||null, siteIds||'', extraHqIds, new Date().toISOString(), mustChange, team, req.params.id,
         extraHqIdsSent]
      );
      const { password: _p, sessionToken: _t, ...safe } = result.rows[0];
      await linkSoloSafe();
      res.json({ user: safe });
    } else {
      // 비밀번호는 그대로 두고 '다시 설정' 표시만 켤 수도 있음
      const sets = `name=$1, email=$2, dept=$3, role=$4, status=$5,
                    phone=$6, position=$7, "hqId"=$8, "siteIds"=$9, team=$11,
                    "extraHqIds"=CASE WHEN $13::bool THEN $10 ELSE "extraHqIds" END`
                 + (mustChange ? ', "mustChangePw"=true' : '');
      const result = await pool.query(
        `UPDATE users SET ${sets} WHERE id=$12 RETURNING *`,
        [name||'', email||'', dept||'', role||'staff', status||'active',
         '', position||'', hqId||null, siteIds||'', extraHqIds, team, req.params.id,
         extraHqIdsSent]
      );
      const { password: _p, sessionToken: _t, ...safe } = result.rows[0];
      await linkSoloSafe();
      res.json({ user: safe });
    }
  } catch (e) {
    console.error('PUT /api/users 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// 사용자 영구 삭제
app.delete('/api/users/:id', async (req, res) => {
  try {
    if (!(await guardUserWrite(req, res, req.params.id))) return;
    const result = await pool.query('DELETE FROM users WHERE id=$1 RETURNING id, name, email', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ error: '해당 사용자가 없습니다.' });
    res.json({ success: true, deleted: result.rows[0] });
  } catch (e) {
    console.error('DELETE /api/users 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// 임시 비밀번호 재발급 (랜덤 8자 생성 후 DB 업데이트, 새 비밀번호 응답)
app.post('/api/users/:id/reset-password', async (req, res) => {
  try {
    if (!(await guardUserWrite(req, res, req.params.id))) return;
    // 영문대소문자+숫자 8자
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    let newPw = '';
    for (let i = 0; i < 8; i++) newPw += chars[Math.floor(Math.random() * chars.length)];
    // 관리자가 재발급한 임시 비번 → 사용자 최초 로그인 시 다시 강제 변경
    const result = await pool.query('UPDATE users SET password=$1, "pwChangedAt"=$2, "mustChangePw"=true WHERE id=$3 RETURNING id, name, email', [hashPw(newPw), new Date().toISOString(), req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ error: '해당 사용자가 없습니다.' });
    res.json({ success: true, user: result.rows[0], newPassword: newPw });
  } catch (e) {
    console.error('POST /api/users/:id/reset-password 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 최초 로그인 상태로 되돌리기 (시스템 관리자 전용) ──
//   초기 비밀번호는 코드에 적지 않는다. 관리자가 화면에서 한 번 정하면(또는 일괄 등록 때 쓴 값) 해시만 보관하고, 다음부터는 버튼만 누르면 된다.
//   초기 비밀번호는 여러 사람이 아는 값이라 시스템 관리자 계정과 본인 계정에는 쓸 수 없다.
const INITIAL_PW_KEY = 'initial_pw_hash';   // /api/settings 로는 읽고 쓸 수 없다(SECRET_SETTINGS)
async function saveInitialPwHash(hash) {
  const v = JSON.stringify(hash);
  const u = await pool.query('UPDATE app_settings SET value=$2 WHERE key=$1', [INITIAL_PW_KEY, v]);
  if (u.rowCount === 0) await pool.query('INSERT INTO app_settings (key, value) VALUES ($1, $2)', [INITIAL_PW_KEY, v]);
}
// ── 한 번도 로그인하지 않은 계정의 비밀번호를 초기 비밀번호로 한꺼번에 맞추기 (소유자 요청 2026-12-24) ──
//   일괄 등록 때 입력한 값과 직원에게 알려 준 값이 다르면 아무도 못 들어온다. 이미 로그인한 사람, 스스로 가입한 사람, 관리자급(전사 자료를 봄) 계정은 건드리지 않는다.
app.post('/api/users/reset-initial-unused', async (req, res) => {
  if (deny(roleOf(req) === 'admin', res, '초기 비밀번호 맞추기는 시스템 관리자만 할 수 있습니다.')) return;
  try {
    const b = req.body || {}, pw = typeof b.password === 'string' ? b.password.trim() : '';
    if (pw.length < 6) return res.status(400).json({ error: '초기 비밀번호는 6자 이상이어야 합니다.' });
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter(x => /^\d{1,9}$/.test(x)).map(Number);
    if (!ids.length) return res.status(400).json({ error: '맞출 계정을 골라 주세요.' });
    const hash = hashPw(pw);
    const r = await pool.query(`UPDATE users u SET password=$1, "pwChangedAt"=$2, "mustChangePw"=true
      WHERE u.id = ANY($3::int[]) AND u.role NOT IN ('admin','safety','ceo','hs_chief') AND COALESCE(u.status,'active')='active' AND u.id <> $4
        AND COALESCE(u."lastLoginAt",'')='' AND (u."mustChangePw" IS TRUE OR COALESCE(u."requestedAt",'')='')
        AND NOT EXISTS (SELECT 1 FROM login_log l WHERE l."userId"::text = u.id::text) RETURNING u.id`,
      [hash, new Date().toISOString(), ids, Number(req.session.uid)]);
    if (r.rowCount) { try { await saveInitialPwHash(hash); } catch (e) { console.warn('초기 비밀번호 보관 실패:', e.message); } }
    res.json({ success: true, ids: r.rows.map(x => x.id), skipped: new Set(ids).size - r.rowCount });
  } catch (e) {
    console.error('POST /api/users/reset-initial-unused 오류:', e);
    res.status(500).json({ error: isDbBusy(e) || e.code === 'DB_BUSY' ? DB_BUSY_MSG : '서버 오류로 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
  }
});
app.post('/api/users/:id/reset-initial', async (req, res) => {
  if (deny(roleOf(req) === 'admin', res, '최초 로그인 상태로 되돌리기는 시스템 관리자만 할 수 있습니다.')) return;
  try {
    const id = String(req.params.id);
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: '계정 번호가 올바르지 않습니다.' });
    if (id === String(req.session && req.session.uid)) return res.status(400).json({ error: '지금 로그인한 본인 계정은 되돌릴 수 없습니다.' });
    const t = (await pool.query('SELECT role FROM users WHERE id=$1', [id])).rows[0];
    if (!t) return res.status(404).json({ error: '해당 사용자가 없습니다.' });
    if (t.role === 'admin') return res.status(403).json({ error: '시스템 관리자 계정은 초기 비밀번호로 되돌릴 수 없습니다. 「임시 비번 재발급」을 이용해 주세요.' });
    const typed = String((req.body && req.body.password) || '').trim();
    if (typed && typed.length < 6) return res.status(400).json({ error: '초기 비밀번호는 6자 이상이어야 합니다.' });
    let hash = '';
    if (typed) { hash = hashPw(typed); await saveInitialPwHash(hash); }
    else {
      const s = (await pool.query('SELECT value FROM app_settings WHERE key=$1', [INITIAL_PW_KEY])).rows[0];
      try { hash = s ? JSON.parse(s.value) : ''; } catch (e) { hash = ''; }
      if (!isHashed(hash)) return res.status(409).json({ needInitial: true, error: '초기 비밀번호를 먼저 정해 주세요.' });
    }
    // sessionToken 을 비워 지금 로그인된 화면도 로그아웃시킨다 → 다시 로그인하면 비밀번호 설정 화면이 나온다
    await pool.query('UPDATE users SET password=$1, "pwChangedAt"=$2, "mustChangePw"=true, "sessionToken"=NULL WHERE id=$3', [hash, new Date().toISOString(), id]);
    res.json({ success: true });
  } catch (e) {
    console.error('POST /api/users/:id/reset-initial 오류:', e);
    res.status(500).json({ error: (isDbBusy(e) || e.code === 'DB_BUSY') ? DB_BUSY_MSG : '서버 오류로 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' });
  }
});

// ── 본인 비밀번호 변경 (최초 로그인 강제 변경 포함) ──
//   조건: 소문자 1자 이상 + 특수문자 1자 이상 + 8자 이상. 기존 비밀번호와 달라야 함.
const PW_RULE_MSG = '비밀번호는 소문자와 특수문자를 포함해 8자 이상이어야 합니다.';
const checkPwPolicy = (pw) => {
  const s = String(pw || '');
  if (s.length < 8) return false;
  if (!/[a-z]/.test(s)) return false;            // 소문자 포함
  if (!/[^A-Za-z0-9]/.test(s)) return false;     // 특수문자 포함
  return true;
};
app.post('/api/me/change-password', async (req, res) => {
  try {
    const uid = req.session && req.session.uid;
    if (!uid) return res.status(401).json({ error: '로그인이 필요합니다.' });
    const newPw = String(req.body.newPassword || '').trim();   // 로그인 화면이 빈칸을 지우고 보내므로 저장할 때도 지운다
    if (!checkPwPolicy(newPw)) return res.status(400).json({ error: PW_RULE_MSG });
    const r = await pool.query('SELECT password FROM users WHERE id=$1', [uid]);
    const u = r.rows[0];
    if (!u) return res.status(404).json({ error: '계정을 찾을 수 없습니다.' });
    if (verifyPw(newPw, u.password)) {
      return res.status(400).json({ error: '기존 비밀번호와 다른 비밀번호로 변경해주세요.' });
    }
    await pool.query('UPDATE users SET password=$1, "pwChangedAt"=$2, "mustChangePw"=false WHERE id=$3',
      [hashPw(newPw), new Date().toISOString(), uid]);
    res.json({ success: true });
  } catch (e) {
    console.error('POST /api/me/change-password 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 담당자 교체(인수인계): 퇴사자 → 후임자 ──
//   · 퇴사자가 맡던 사업장 전부를 후임자에게 이관(users.siteIds + sites.manager 이름)
//   · 과거 제출서류는 사업장(siteId)에 그대로 남아 후임자가 조회 가능(작성자 이름은 보존)
//   · 퇴사자 계정은 삭제하지 않고 비활성(inactive)으로 전환해 기록 보존
app.post('/api/users/:id/handover', async (req, res) => {
  if (deny(isAdminLevel(req), res, '담당자 교체는 관리자·안전관리자만 가능합니다.')) return;
  try {
    const outId = req.params.id;
    const successorId = String(req.body.successorId || '').trim();
    if (!successorId) return res.status(400).json({ error: '후임자를 선택해주세요.' });
    if (String(outId) === successorId) return res.status(400).json({ error: '같은 계정으로는 교체할 수 없습니다.' });

    const [outR, sucR] = await Promise.all([
      pool.query('SELECT id, name, "hqId", "siteIds" FROM users WHERE id=$1', [outId]),
      pool.query('SELECT id, name, "hqId", role, status FROM users WHERE id=$1', [successorId]),
    ]);
    const out = outR.rows[0], suc = sucR.rows[0];
    if (!out) return res.status(404).json({ error: '퇴사(교체 대상) 계정을 찾을 수 없습니다.' });
    if (!suc) return res.status(404).json({ error: '후임자 계정을 찾을 수 없습니다.' });

    // 후임자 자격 검증(서버 측 안전망): '사업 담당자' + 같은 본부 + 활성
    if (suc.role !== 'biz_manager') {
      return res.status(400).json({ error: '후임자는 사업 담당자 계정만 지정할 수 있습니다. (팀장·관리자·현장 계정 제외)' });
    }
    if (suc.status && suc.status !== 'active') {
      return res.status(400).json({ error: '활성 상태인 계정만 후임자가 될 수 있습니다.' });
    }
    if (String(out.hqId || '') !== String(suc.hqId || '')) {
      return res.status(400).json({ error: '같은 본부(부서)의 직원만 후임자로 지정할 수 있습니다.' });
    }

    // 사업장 이관
    const outIds = String(out.siteIds || '').split(',').map(s => s.trim()).filter(Boolean);
    const sucCur = String((await pool.query('SELECT "siteIds" FROM users WHERE id=$1', [successorId])).rows[0]?.siteIds || '')
      .split(',').map(s => s.trim()).filter(Boolean);
    const merged = [...new Set([...sucCur, ...outIds])].join(',');
    await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [merged, successorId]);
    await pool.query('UPDATE users SET "siteIds"=$1, status=$2 WHERE id=$3', ['', 'inactive', outId]);

    // 사업장 표시용 담당자 이름도 후임자로 갱신
    const intIds = outIds.map(x => parseInt(x)).filter(n => !Number.isNaN(n));
    if (intIds.length) {
      await pool.query('UPDATE sites SET manager=$1 WHERE id = ANY($2::int[])', [suc.name || '', intIds]);
    }

    res.json({ success: true, movedCount: outIds.length, outgoing: { id: out.id, name: out.name }, successor: { id: suc.id, name: suc.name } });
  } catch (e) {
    console.error('POST /api/users/:id/handover 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 회원가입: 신청 (status='pending'으로 저장, 관리자 승인 대기) ──
app.post('/api/register', async (req, res) => {
  try {
    const { name, password, dept, hqId, position } = req.body;
    const email = String(req.body.email || '').trim();
    // 가입 신청은 항상 '팀원'으로만 받는다. 권한과 담당 사업장은 승인한 뒤 관리자가 정한다.
    //   (주소로 직접 신청하면 높은 권한을 요청할 수 있었고, 승인 화면에는 그 권한이 보이지 않았다)
    if (!name || !email || !password) {
      return res.status(400).json({ error: '이름/아이디/비밀번호는 필수 입력입니다.' });
    }
    // 아이디 중복 체크
    const dup = await pool.query('SELECT id FROM users WHERE LOWER(TRIM(email))=LOWER($1)', [email]);
    if (dup.rowCount > 0) {
      return res.status(409).json({ error: '이미 사용 중인 아이디입니다.' });
    }
    const nowIso = new Date().toISOString();
    const result = await pool.query(
      `INSERT INTO users (name, email, password, dept, role, status, phone, "hqId", "siteIds", position, "joinedAt", "requestedAt", "pwChangedAt")
       VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,$9,$10,$11,$12) RETURNING id, name, email, dept, status`,
      [
        name, email, hashPw(String(password).trim()), dept||'', 'staff',
        '', hqId||null, '', position||'',
        nowIso, nowIso, nowIso
      ]
    );
    res.json({ success: true, user: result.rows[0], message: '가입 신청이 완료되었습니다. 관리자 승인 후 로그인할 수 있습니다.' });
  } catch (e) {
    console.error('POST /api/register 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 가입 승인: pending → active ──
app.post('/api/users/:id/approve', async (req, res) => {
  try {
    if (!(await guardUserWrite(req, res, req.params.id))) return;
    const result = await pool.query(
      `UPDATE users SET status='active' WHERE id=$1 AND status='pending' RETURNING id, name, email, status`,
      [req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '대기 중인 가입 신청을 찾을 수 없습니다.' });
    await linkSoloSafe();
    res.json({ success: true, user: result.rows[0] });
  } catch (e) {
    console.error('POST /api/users/:id/approve 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 가입 거부: pending 계정 영구 삭제 ──
app.post('/api/users/:id/reject', async (req, res) => {
  try {
    if (!(await guardUserWrite(req, res, req.params.id))) return;
    const result = await pool.query(
      `DELETE FROM users WHERE id=$1 AND status='pending' RETURNING id, name, email`,
      [req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '대기 중인 가입 신청을 찾을 수 없습니다.' });
    res.json({ success: true, deleted: result.rows[0] });
  } catch (e) {
    console.error('POST /api/users/:id/reject 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 셀프 수정: 본인이 자기 정보 수정 (phone, dept만 허용) ──
//   ※ 아이디/비밀번호/권한/상태는 관리자만 변경 가능
// 담당 사업장만 바꾸는 전용 API — 팀장님이 우리 팀 계정의 담당 사업장을 지정할 때 사용.
//   역할·비밀번호·상태는 절대 바뀌지 않고, 같은 본부 계정만 바꿀 수 있음.
// ── 「우리 팀 담당 사업장 지정」에 나오는 사람 (소유자 지시 2026-12-24: 우리 팀 사람만, 현장대리인 제외) ──
//   팀장 = 같은 본부의 같은 팀(물류 ↔ KBCI 는 함께). 팀 이름이 없으면 본인만.
//   팀을 나누지 않는 계열사(동부캐리어·윌비모터스·위드윌)는 회사 사람 전체.
//   팀 공용 = 팀 칸이 있으면 그 팀, 없으면 본부 사람 / 관리자급 = 전체(화면에서 팀을 골라 본다)
const TEAM_PERSON_ROLES = ['biz_manager', 'staff', 'manager'];
async function teamTargets(req) {
  const role = roleOf(req), { hqs, sameHq } = await hqLinks();
  const me = (await pool.query('SELECT id, dept, team, "hqId", "extraHqIds" FROM users WHERE id=$1', [req.session && req.session.uid])).rows[0] || {};
  let users = (await pool.query(`SELECT id, name, dept, team, position, role, "hqId", "siteIds" FROM users
    WHERE role = ANY($1::text[]) AND COALESCE(status,'active') NOT IN ('pending','inactive','deleted') ORDER BY name, id`, [TEAM_PERSON_ROLES])).rows;
  const mine = teamOfUser(me), hqName = (id) => (hqs.find(h => String(h.id) === String(id)) || {}).name || '';
  const inMyTeam = (u) => me.hqId != null && u.hqId != null && sameHq(u.hqId, me.hqId) && sameTeam(teamOfUser(u), mine);
  const whole = !mine && me.hqId != null && (role === 'team' || (role === 'manager' && /동부캐리어|윌비모터스|위드윌/.test(noSpace(hqName(me.hqId)))));
  if (!isAdminLevel(req)) {
    const hqIds = [me.hqId, ...csvIds(me.extraHqIds)].filter(x => x != null);
    if (whole) users = users.filter(u => u.hqId != null && hqIds.some(h => sameHq(h, u.hqId)));
    else users = users.filter(u => String(u.id) === String(me.id) || (!!mine && inMyTeam(u)));
  }
  // 이름이 조금 다른 같은 팀(운영3팀 = 3팀)은 한 묶음으로
  const teams = [];
  users = users.map(u => {
    const t = teamOfUser(u);
    let g = teams.find(x => (u.hqId == null ? x.hqId == null : x.hqId != null && sameHq(x.hqId, u.hqId)) && (t ? sameTeam(x.t, t) : !x.t && (u.hqId != null || x.name === (u.dept || '소속 없음'))));
    if (!g) {
      const hq = hqName(u.hqId);
      teams.push(g = { key: 't' + teams.length, t, hqId: u.hqId, hq: hq || '본부 없음', name: t ? teamLabel(hq, t) : hq ? teamLabel(hq, '') + (/동부캐리어|윌비모터스|위드윌/.test(noSpace(hq)) ? '' : ' (팀 없음)') : (u.dept || '소속 없음') });
    }
    return { ...u, teamKey: g.key };
  });
  const own = mine ? teams.find(g => g.t && g.hqId != null && me.hqId != null && sameHq(g.hqId, me.hqId) && sameTeam(g.t, mine)) : null;
  return { users, teams: teams.map(({ t, ...g }) => g), myTeam: own ? own.key : '', noTeam: role === 'manager' && !whole && !(mine && me.hqId != null),
    pick: isAdminLevel(req) || (whole && teams.length > 1) };
}
app.get('/api/team-members', async (req, res) => {
  if (deny(isAdminLevel(req) || ['manager', 'team'].includes(roleOf(req)), res, '담당 사업장을 지정할 권한이 없습니다.')) return;
  try { res.json(await teamTargets(req)); }
  catch (e) { console.error('GET /api/team-members 오류:', e); res.status(500).json({ error: '팀원 목록을 불러오지 못했습니다.' }); }
});

app.put('/api/users/:id/sites', async (req, res) => {
  try {
    const me = roleOf(req);
    const uid = req.session && req.session.uid;
    if (!uid) return res.status(401).json({ error: '로그인이 필요합니다.' });
    // 이 기능을 쓸 수 있는 역할: 관리자급 + 팀장 + 팀 공용
    if (!(isAdminLevel(req) || ['manager', 'team'].includes(me))) {
      return res.status(403).json({ error: '담당 사업장을 지정할 권한이 없습니다.' });
    }
    const t = (await pool.query('SELECT id, role, "hqId", "siteIds" FROM users WHERE id=$1', [req.params.id])).rows[0];
    if (!t) return res.status(404).json({ error: '계정을 찾을 수 없습니다.' });
    // 바꿀 수 있는 대상 역할: 관리자·대표자·임원 계정은 건드릴 수 없음
    const TARGET_OK = ['biz_manager', 'staff', 'team', 'manager', 'site_manager', 'site_staff'];
    if (!TARGET_OK.includes(String(t.role || ''))) {
      return res.status(403).json({ error: '이 계정의 담당 사업장은 바꿀 수 없습니다.' });
    }
    if (!isAdminLevel(req)) {
      // 팀장·팀 공용은 화면 목록에 나오는 사람(우리 팀, 현장대리인 제외)만
      if (!(await teamTargets(req)).users.some(u => String(u.id) === String(t.id))) {
        return res.status(403).json({ error: '우리 팀 사람만 지정할 수 있습니다. 현장대리인 계정의 현장은 시스템 관리자가 계정 목록 관리에서 지정합니다.' });
      }
    }
    // 사업장 id는 숫자만 받고, 실제로 있는 사업장인지 확인
    const want = String(req.body.siteIds || '').split(',').map(s => s.trim()).filter(s => /^\d+$/.test(s));
    let ids = [];
    if (want.length) {
      const r = await pool.query('SELECT id FROM sites WHERE id = ANY($1::int[])', [want.map(Number)]);
      ids = r.rows.map(x => String(x.id));
    }
    const oneSite = ['site_manager', 'site_staff'].includes(String(t.role || ''));
    if (!isAdminLevel(req)) {
      // 내가 볼 수 있는 사업장만 새로 붙일 수 있다(자기 계정에 다른 팀 사업장을 붙여 여는 것을 막음)
      const scope = await editableSiteIds(req), cur = csvIds(t.siteIds);
      if (ids.some(x => !scope.has(x) && !cur.includes(x)) || (oneSite && (await liveSiteIds(cur)).some(x => !scope.has(x)))) {
        return res.status(403).json({ error: '담당하지 않는 사업장은 지정할 수 없습니다.' });
      }
      // 화면에 안 보이는 기존 지정 사업장은 그대로 둔다(보이는 것만 저장하다가 떼이지 않게)
      if (!oneSite) ids = [...new Set([...ids, ...cur.filter(x => !scope.has(x))])];
    }
    // 현장대리인 계정은 한 곳만
    if (oneSite && ids.length > 1) ids = ids.slice(0, 1);
    const out = await pool.query(
      'UPDATE users SET "siteIds"=$1 WHERE id=$2 RETURNING id, name, "siteIds"',
      [ids.join(',') || null, req.params.id]);
    res.json({ user: out.rows[0] });
  } catch (e) {
    console.error('PUT /api/users/:id/sites 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/users/:id/self', async (req, res) => {
  try {
    if (req.body.dept != null && typeof req.body.dept !== 'string') return res.status(400).json({ error: '부서는 글자로 입력해 주세요.' });
    const dept = String(req.body.dept || '').trim().slice(0, 100);   // 검사와 저장에 같은 값을 쓴다
    // 보안: 본인 확인은 화면이 보낸 번호가 아니라 로그인 정보로 한다(보낸 번호를 믿으면 남의 부서도 바꿀 수 있었다)
    if (String(req.session && req.session.uid) !== String(req.params.id)) {
      return res.status(403).json({ error: '본인 계정만 수정할 수 있습니다.' });
    }
    // 지원부서 이름(인사·총무 등)은 사업장 열람 권한이 걸려 있으므로 본인이 새로 적어 넣을 수 없다
    const mine = (await pool.query('SELECT dept, team, "extraHqIds" FROM users WHERE id=$1', [req.params.id])).rows[0] || {};
    const guard = ['exec', 'viewer', 'manager', 'team'].includes(roleOf(req)) ? SUPPORT_DEPT_RE : VIEW_SITE_DEPT_RE;   // 이 역할들은 지원부서면 전 본부 현황이 보인다
    const words = (v) => (noSpace(v).match(new RegExp(guard.source, 'gi')) || []).map(w => w.toUpperCase());
    if (roleOf(req) !== 'admin' && (words(dept).some(w => !words(deptTeamText(mine)).includes(w))
      || (viewOnlyDept(roleOf(req), { ...mine, dept }) && !viewOnlyDept(roleOf(req), mine)))) {   // 글자가 같아도 권한이 새로 열리면 막는다
      return res.status(403).json({ error: '이 부서로는 직접 바꿀 수 없습니다. 시스템 관리자에게 문의해 주세요.' });
    }
    // 팀 칸이 빈 팀장은 부서 글자로 팀을 정하므로, 본인이 다른 팀으로 바꿔 적을 수 없다
    if (roleOf(req) === 'manager' && !String(mine.team || '').trim() && deptTeamPart(dept) !== deptTeamPart(mine.dept)) {
      return res.status(403).json({ error: '팀은 직접 바꿀 수 없습니다. 시스템 관리자에게 문의해 주세요.' });
    }
    // 연락처는 저장하지 않음(직원 개인정보 보호) — 부서만 갱신
    const result = await pool.query(
      `UPDATE users SET phone='', dept=$1 WHERE id=$2 RETURNING id, name, email, dept, phone`,
      [dept||'', req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '사용자를 찾을 수 없습니다.' });
    res.json({ success: true, user: result.rows[0] });
  } catch (e) {
    console.error('PUT /api/users/:id/self 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── Sessions (noop) ──
app.post('/api/sessions', async (req, res) => {
  res.json({ success: true });
});

// ── 사이트 메타 (데모 모드 여부 등) — 프론트가 데모 안내/배너 표시에 사용 ──
app.get('/api/meta', (req, res) => {
  res.json({ demo: DEMO_MODE });
});

// ── 로그아웃 (세션 쿠키 제거) ──
app.post('/api/logout', async (req, res) => {
  // 본인 세션 토큰 무효화 (있으면) — 로그아웃 후 남은 쿠키 재사용 방지
  try {
    const sess = verifySession(getCookie(req, 'wv_sess'));
    if (sess && sess.uid && sess.sid) {
      await pool.query('UPDATE users SET "sessionToken"=NULL WHERE id=$1 AND "sessionToken"=$2', [sess.uid, sess.sid]);
    }
  } catch (e) {}
  res.clearCookie('wv_sess', { path: '/' });
  res.json({ success: true });
});

// ── 새 기기 이메일 OTP(2차 인증) 헬퍼 ──
const OTP_TTL_MS = 10 * 60 * 1000;                 // 코드 유효 10분
const DEVICE_TTL_MS = 90 * 24 * 60 * 60 * 1000;    // 신뢰 기기 90일
// 새 기기 인증은 쓰지 않는다(소유자 지시 2026-12-24). 아이디가 메일 주소가 아니라서 켜면 번호를 못 받아 로그인하지 못한다.
//   메일 설정(RESEND_API_KEY, MAIL_FROM)이 있어도 켜지지 않게 고정해 둔다.
const otpEnabled = () => false;
// 이상 로그인 알림 메일은 메일 설정이 있으면 그대로 보낸다(새 기기 인증과 별개)
const mailEnabled = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
const hashCode = (code) => crypto.createHmac('sha256', SESSION_SECRET).update(String(code)).digest('hex');
const maskEmail = (e) => {
  const s = String(e || ''); const at = s.indexOf('@'); if (at < 1) return s;
  const id = s.slice(0, at), dom = s.slice(at);
  return (id.length <= 2 ? id[0] + '*' : id.slice(0, 2) + '*'.repeat(Math.min(id.length - 2, 4))) + dom;
};
const isTrustedDevice = async (userId, token) => {
  if (!token) return false;
  try {
    const r = await pool.query('SELECT id FROM trusted_devices WHERE "userId"=$1 AND token=$2 LIMIT 1', [userId, token]);
    if (r.rows[0]) { pool.query('UPDATE trusted_devices SET "lastSeenAt"=$1 WHERE id=$2', [new Date().toISOString(), r.rows[0].id]).catch(() => {}); return true; }
  } catch (e) {}
  return false;
};
const sendOtpEmail = async (to, code) => {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [to],
      subject: `[윌앤비전 통합 안전보건 플랫폼] 로그인 인증코드 ${code}`,
      html: `<div style="font-family:sans-serif;max-width:440px;margin:0 auto;padding:24px">
        <h2 style="margin:0 0 8px">로그인 인증코드</h2>
        <p style="color:#555;font-size:14px;margin:0 0 16px">새 기기(또는 브라우저)에서 로그인 시도가 있었습니다. 아래 코드를 입력하세요.</p>
        <div style="font-size:32px;font-weight:800;letter-spacing:8px;background:#f3f5f8;border-radius:10px;padding:16px;text-align:center">${code}</div>
        <p style="color:#888;font-size:12px;margin:16px 0 0">유효시간 10분. 본인이 요청하지 않았다면 즉시 비밀번호를 변경하세요.</p>
      </div>`,
    }),
  });
  if (!res.ok) { const t = await res.text().catch(() => ''); throw new Error('메일 발송 실패: ' + res.status + ' ' + t.slice(0, 200)); }
};
// ── 이상 로그인(평소와 다른 IP) 감지 시 관리자 전원에게 즉시 알림 메일 ──
//   메일 설정(RESEND_API_KEY+MAIL_FROM) 없으면 자동 skip. 실패해도 로그인에는 영향 없음.
// 보안 알림 고정 수신처(요청: hhkim@willvil.co.kr). 필요 시 환경변수로 교체 가능.
const SECURITY_ALERT_EMAIL = process.env.SECURITY_ALERT_EMAIL || 'hhkim@willvil.co.kr';
const sendAnomalyAlert = async (u, ip, userAgent, atIso) => {
  if (!mailEnabled()) return;
  try {
    const recipients = [...new Set(String(SECURITY_ALERT_EMAIL).split(',').map(s => s.trim()).filter(Boolean))];
    if (!recipients.length) return;
    let when = atIso;
    try { when = new Date(atIso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + ' (KST)'; } catch (e) {}
    const esc = (v) => String(v == null ? '' : v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: recipients,
        subject: `[보안 알림] 이상 로그인 감지: ${u.name || u.email || '사용자'}`,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
          <h2 style="margin:0 0 8px;color:#c0392b">⚠️ 이상 로그인 감지</h2>
          <p style="color:#555;font-size:14px;margin:0 0 16px">평소와 다른 IP에서 로그인이 발생했습니다. 본인(또는 해당 직원)의 정상 접속인지 확인해 주세요.</p>
          <table style="width:100%;font-size:13.5px;border-collapse:collapse">
            <tr><td style="padding:6px 8px;color:#888;width:84px">계정</td><td style="padding:6px 8px;font-weight:600">${esc(u.name || '')} ${u.email ? '(' + esc(u.email) + ')' : ''}</td></tr>
            <tr><td style="padding:6px 8px;color:#888">시각</td><td style="padding:6px 8px">${esc(when)}</td></tr>
            <tr><td style="padding:6px 8px;color:#888">IP</td><td style="padding:6px 8px">${esc(ip || '알 수 없음')}</td></tr>
            <tr><td style="padding:6px 8px;color:#888">기기</td><td style="padding:6px 8px;word-break:break-all">${esc(userAgent || '알 수 없음')}</td></tr>
          </table>
          <p style="color:#888;font-size:12px;margin:16px 0 0">본인/정상 접속이면 무시하세요. 모르는 접속이면 관리 화면 → 접속 로그(이상 접속만 보기)에서 확인하고, 해당 계정의 비밀번호를 변경하세요.</p>
        </div>`,
      }),
    });
    console.log(`[보안] 이상 로그인 알림 발송: ${u.email || u.id} → 관리자 ${recipients.length}명`);
  } catch (e) { console.error('이상 로그인 알림 실패:', e.message); }
};
const clientIpOf = (req) => (String(req.headers['x-forwarded-for'] || '').split(',')[0].trim())
  || String((req.ip || (req.socket && req.socket.remoteAddress) || '')).replace(/^::ffff:/, '');

// ── 로그인 시도 횟수 제한 (10분 단위) ──
//   · 같은 아이디 + 같은 인터넷 주소: 10번   · 같은 아이디(주소를 바꿔 가며): 50번   · 같은 인터넷 주소: 300번
//     본사는 여러 직원이 한 인터넷 주소를 함께 쓰므로 주소 하나의 한도는 넉넉하게 둔다.
//   · 비밀번호를 맞춰 보기 '전에' 먼저 적고 센다. 뒤에 적으면 한꺼번에 여러 개를 보내 한도를 넘길 수 있다.
//   · 관리자가 비밀번호를 새로 정해 주면(pwChangedAt) 그 전의 실패는 세지 않으므로 바로 풀린다.
const LOGIN_WIN_MS = 10 * 60 * 1000, LOGIN_MAX_PAIR = 10, LOGIN_MAX_ACCT = 50, LOGIN_MAX_IP = 300;
//   · 전에 그 아이디로 로그인한 적 있는 기기(wv_known 쿠키)는 그 기기에서 틀린 횟수만 따로 센다.
//     본사처럼 여러 명이 한 인터넷 주소를 쓰는 곳에서 남이 틀린 것 때문에 막히지 않게 하기 위함이다.
//     쿠키 = 기기번호.표시,표시  (표시는 기기번호와 계정을 서버 열쇠로 섞은 값이라 지어낼 수 없다. 로그인 자체에는 쓰지 않는다)
const readKnown = (req) => {
  try {
    const m = /^([0-9a-f]{32})\.([0-9a-f,]{0,400})$/.exec(getCookie(req, 'wv_known') || '');
    return m ? { dev: m[1], marks: m[2].split(',').filter(Boolean) } : null;
  } catch (e) { return null; }
};
// 비밀번호가 바뀌면(pwChangedAt) 옛 표시는 무효가 된다. 다음에 로그인하면 다시 받는다
const knownMark = (dev, u) => hashCode('k|' + dev + '|' + u.id + '|' + (u.pwChangedAt || '')).slice(0, 32);
const rememberDevice = (req, res, u) => {
  const k = readKnown(req) || { dev: crypto.randomBytes(16).toString('hex'), marks: [] };
  const mark = knownMark(k.dev, u);
  res.cookie('wv_known', k.dev + '.' + [mark, ...k.marks.filter(x => x !== mark)].slice(0, 10).join(','), {
    httpOnly: true, sameSite: 'lax', secure: (req.headers['x-forwarded-proto'] === 'https') || req.secure,
    maxAge: 180 * 24 * 3600 * 1000, path: '/api/login',
  });
};
const loginGate = async (email, req, rows) => {
  const now = Date.now(), ip = clientIpOf(req);
  const k = readKnown(req), known = !!(k && rows.some(r => k.marks.includes(knownMark(k.dev, r))));
  const usualIp = !!(ip && rows.some(r => r.lastLoginIp === ip));
  const akey = hashCode('a|' + email), ikey = hashCode(known ? 'd|' + k.dev : 'i|' + ip);
  const id = (await pool.query('INSERT INTO login_fail (akey, ikey, at) VALUES ($1,$2,$3) RETURNING id', [akey, ikey, now])).rows[0].id;
  const pwAt = Math.max(0, ...rows.map(r => Date.parse(r.pwChangedAt || '') || 0));
  const since = now - LOGIN_WIN_MS, sinceA = Math.max(since, pwAt);
  // 방금 적은 것을 뺀 최근 실패 시각들
  const list = async (where, args, n) => (await pool.query(
    `SELECT at FROM login_fail WHERE ${where} AND id <> ${'$' + (args.length + 1)} ORDER BY at DESC LIMIT ${n}`, [...args, id])).rows.map(r => Number(r.at));
  const pair = await list('akey=$1 AND ikey=$2 AND at > $3', [akey, ikey, sinceA], LOGIN_MAX_PAIR);
  let full = pair.length >= LOGIN_MAX_PAIR ? pair : null;
  // 늘 쓰던 기기나 인터넷 주소면 남이 틀린 횟수 때문에 막히지 않게 한다(위의 10번 한도는 그대로)
  if (!full && !known && !usualIp) {
    const a = await list('akey=$1 AND at > $2', [akey, sinceA], LOGIN_MAX_ACCT);
    if (a.length >= LOGIN_MAX_ACCT) full = a;
  }
  if (!full && !known && !usualIp) {
    const i = await list('ikey=$1 AND at > $2', [ikey, since], LOGIN_MAX_IP);
    if (i.length >= LOGIN_MAX_IP) full = i;
  }
  if (full) {
    await pool.query('DELETE FROM login_fail WHERE id=$1', [id]);   // 막힌 동안의 시도는 세지 않는다(계속 늘어나지 않게)
    return { blocked: Math.max(1, Math.ceil((full[full.length - 1] + LOGIN_WIN_MS - now) / 60000)) };
  }
  if (id % 50 == 0) pool.query('DELETE FROM login_fail WHERE at < $1', [now - 24 * 3600 * 1000]).catch(() => {});
  return { left: LOGIN_MAX_PAIR - pair.length - 1, clear: () => pool.query('DELETE FROM login_fail WHERE akey=$1 AND ikey=$2', [akey, ikey]).catch(() => {}) };
};
// 로그인 확정(세션·이력·쿠키) — 일반 로그인/OTP 통과 공통
const finalizeLogin = async (req, res, u) => {
  const nowIso = new Date().toISOString();
  const clientIp = clientIpOf(req);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
  const ipPrefix = (ip) => { const s = String(ip || ''); return s.indexOf('.') > -1 ? s.split('.').slice(0, 3).join('.') : s; };
  let anomaly = false;
  try {
    const hist = await pool.query('SELECT ip FROM login_log WHERE "userId"=$1 ORDER BY id DESC LIMIT 100', [u.id]);
    const seen = new Set((hist.rows || []).map(r => ipPrefix(r.ip)).filter(Boolean));
    if (seen.size > 0 && clientIp && !seen.has(ipPrefix(clientIp))) anomaly = true;
  } catch (e) {}
  const sid = crypto.randomBytes(16).toString('hex');
  // 세션 값이 저장되지 않으면 바로 다음 요청에서 막히므로, 실패를 삼키지 않고 로그인 실패로 알린다.
  await pool.query('UPDATE users SET "lastLoginAt"=$1, "lastLoginIp"=$2, "sessionToken"=$3 WHERE id=$4', [nowIso, clientIp, sid, u.id]);
  try { await pool.query('INSERT INTO login_log ("userId", name, email, ip, "userAgent", anomaly, at) VALUES ($1,$2,$3,$4,$5,$6,$7)', [u.id, u.name || '', u.email || '', clientIp, userAgent, anomaly, nowIso]); } catch (e) {}
  // 이상 로그인이면 관리자에게 즉시 메일 알림(서버리스에서 응답 후 함수가 멈춰 누락되지 않도록 응답 전에 await)
  if (anomaly) { try { await sendAnomalyAlert(u, clientIp, userAgent, nowIso); } catch (e) {} }
  u.lastLoginAt = nowIso; u.lastLoginIp = clientIp;
  res.cookie('wv_sess', signSession(u, sid), {
    httpOnly: true, sameSite: 'lax',
    secure: (req.headers['x-forwarded-proto'] === 'https') || req.secure,
    maxAge: SESSION_TTL_MS, path: '/',
  });
  rememberDevice(req, res, u);
  const { password, sessionToken, ...safe } = u;
  return res.json({ success: true, user: safe });
};

// ── 서버 로그인 (비번 검증을 서버에서 — 비번이 프론트로 안 나감) ──
app.post('/api/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').toLowerCase().trim();
    const pw = String(req.body.password || '');
    if (!email || !pw.trim()) return res.json({ success: false, message: '이메일과 비밀번호를 입력하세요.' });
    // ⚠ 예전에는 `LIMIT 1` 로 한 행만 꺼내 비밀번호를 맞춰 봤다. 같은 아이디로 계정이 2개 이상 있으면
    //   (아이디에 UNIQUE 제약이 없어 일괄 등록 등으로 생길 수 있음) 어느 행이 먼저 나올지는 그때그때 달라서,
    //   **비밀번호가 맞는데도 간헐적으로 로그인이 안 되는** 증상이 난다(행이 수정되면 순서가 바뀌기 때문).
    //   → 같은 아이디의 행을 모두 가져와 비밀번호가 맞는 계정을 찾는다. 중복이 없으면 동작은 전과 같다.
    const r = await pool.query('SELECT * FROM users WHERE LOWER(TRIM(email)) = $1 ORDER BY id', [email]);
    const gate = await loginGate(email, req, r.rows);
    if (gate.blocked) {
      console.warn('[로그인 제한] 실패가 많아 잠시 막음 계정번호=' + (r.rows.map(x => x.id).join(',') || '없음'));
      return res.status(429).json({ success: false, blocked: true, message: `로그인 실패가 많아 잠시 막혔습니다. 약 ${gate.blocked}분 뒤에 다시 시도해 주세요. 비밀번호가 기억나지 않으면 시스템 관리자에게 알려 주세요.` });
    }
    //   비밀번호가 맞는 행 중에서 **쓸 수 있는 계정(active)을 먼저** 고른다.
    //   같은 아이디로 계정이 둘이고 옛 것이 비활성이면, 오래된 것부터 고르면 매번 '비활성화된 계정입니다'로 막힌다.
    const hits = r.rows.map(row => ({ row, matched: matchPwFirst(pw, row) })).filter(x => x.matched !== null);
    const hit = hits.find(x => x.row.status === 'active') || hits[0];
    const u = hit && hit.row;
    if (!u) {
      // 원인을 알 수 있게 기록만 남긴다(비밀번호 값은 절대 기록하지 않음).
//   등록되지 않은 아이디는 적지 않는다(아이디 칸에 비밀번호를 잘못 친 경우 그 값이 기록에 남기 때문).
      console.warn(r.rowCount === 0 ? '[로그인 실패] 등록되지 않은 아이디'
        : `[로그인 실패] 비밀번호 불일치 계정번호=${r.rows.map(x => x.id).join(',')} 같은아이디 계정수=${r.rowCount}`);
      return res.json({ success: false, left: gate.left, message: '아이디 또는 비밀번호가 올바르지 않습니다.' });
    }
    await gate.clear();   // 비밀번호가 맞았으므로 실패 횟수를 지운다
    if (r.rowCount > 1) console.warn(`[로그인] 같은 아이디의 계정이 ${r.rowCount}개 있습니다 (계정번호=${r.rows.map(x => x.id).join(',')})`);
    if (u.status === 'pending')  return res.json({ success: false, message: '관리자 승인 대기 중인 계정입니다. 승인 후 로그인할 수 있습니다.' });
    if (u.status === 'inactive') return res.json({ success: false, message: '비활성화된 계정입니다.' });
    if (u.status === 'dormant')  return res.json({ success: false, message: '휴면 계정입니다. 관리자에게 문의하세요.' });
    // ── 사업장 계약 만료 차단 ──
    // 현장계정(site_manager/site_staff)이 담당하는 사업장의 계약 종료일이 모두 지났으면 로그인 거부.
    // (다른 회사가 사업장을 인수했는데 이전 계정으로 계속 접근하는 것을 방지)
    // 본사 관리자·안전관리자·팀 공용계정은 사업장 기한과 무관하게 로그인 가능(연장 등록을 위해).
    if (u.role === 'site_manager' || u.role === 'site_staff') {
      try {
        const siteIds = String(u.siteIds || '').split(',').map(s => s.trim()).filter(Boolean);
        if (siteIds.length > 0) {
          const sr = await pool.query(
            `SELECT id, "expiresAt" FROM sites WHERE id = ANY($1::int[])`,
            [siteIds.map(Number)]
          );
          const rows = sr.rows || [];
          // 만료 판정: 첫화면에 표시되는 "오늘 날짜"와 동일한 기준(한국시간·일 단위).
          // 서버가 UTC로 돌아도 한국시간(UTC+9) 기준 오늘 날짜 문자열(YYYY-MM-DD)로 비교.
          // → 계약 종료일 '당일'까지는 사용 가능, 그 다음 날(한국시간)부터 차단.
          const todayKST = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
          const isExpired = (v) => {
            if (!v) return false; // 기한 없음 = 무기한
            const d = String(v).slice(0, 10);
            return d < todayKST; // 종료일이 오늘(한국)보다 이전이면 만료
          };
          // 담당 사업장이 하나라도 유효(만료 아님)하면 로그인 허용. 전부 만료면 차단.
          const hasValid = rows.some(s => !isExpired(s.expiresAt));
          if (rows.length > 0 && !hasValid) {
            return res.json({ success: false, message: '담당 사업장의 계약 기간이 만료되어 로그인할 수 없습니다. 본사 관리자에게 문의하세요.' });
          }
        }
      } catch (e) {
        console.error('사업장 만료 확인 실패:', e);
      }
    }
    // 평문이거나 빈칸이 섞여 저장된 비밀번호는 이번 로그인 기회에 바르게 다시 저장 (지연 마이그레이션)
    if (!isHashed(u.password) || !verifyPwOne(hit.matched, u.password)) {
      try { await pool.query('UPDATE users SET password=$1 WHERE id=$2', [hashPw(hit.matched), u.id]); } catch (e) {}
    }
    // ── 새 기기 이메일 OTP ── (기능 켜져 있고, 신뢰 기기가 아니면 코드 입력 요구)
    if (otpEnabled() && !(await isTrustedDevice(u.id, getCookie(req, 'wv_device')))) {
      if (!u.email) return res.json({ success: false, message: '이 계정에 이메일이 없어 인증코드를 보낼 수 없습니다. 관리자에게 문의하세요.' });
      try {
        const code = String(Math.floor(100000 + Math.random() * 900000));
        const pendingId = crypto.randomBytes(18).toString('hex');
        await pool.query('DELETE FROM email_otp WHERE "userId"=$1', [u.id]);
        await pool.query('INSERT INTO email_otp ("pendingId","userId","codeHash",email,"expiresAt",attempts,"createdAt") VALUES ($1,$2,$3,$4,$5,0,$6)',
          [pendingId, u.id, hashCode(code), u.email, Date.now() + OTP_TTL_MS, new Date().toISOString()]);
        await sendOtpEmail(u.email, code);
        return res.json({ success: false, otpRequired: true, pendingId, emailMasked: maskEmail(u.email) });
      } catch (e) {
        console.error('OTP 발송 오류:', e);
        return res.json({ success: false, message: '인증코드 발송에 실패했습니다. 잠시 후 다시 시도하거나 관리자에게 문의하세요.' });
      }
    }
    return await finalizeLogin(req, res, u);
  } catch (e) {
    console.error('POST /api/login 오류:', e);
    res.status(500).json({ success: false, message: '로그인 처리 중 오류가 발생했습니다.' });
  }
});

// ── 새 기기 OTP 검증 → 통과 시 이 기기를 신뢰 기기로 등록 + 로그인 확정 ──
app.post('/api/login/verify-otp', async (req, res) => {
  try {
    const pendingId = String(req.body.pendingId || '');
    const code = String(req.body.code || '').trim();
    if (!pendingId || !code) return res.json({ success: false, message: '인증코드를 입력하세요.' });
    const r = await pool.query('SELECT * FROM email_otp WHERE "pendingId"=$1 LIMIT 1', [pendingId]);
    const row = r.rows[0];
    if (!row) return res.json({ success: false, message: '인증 요청이 만료되었습니다. 다시 로그인해 주세요.' });
    if (Number(row.expiresAt) < Date.now()) { await pool.query('DELETE FROM email_otp WHERE "pendingId"=$1', [pendingId]); return res.json({ success: false, message: '인증코드가 만료되었습니다. 다시 로그인해 주세요.' }); }
    if (Number(row.attempts) >= 5) { await pool.query('DELETE FROM email_otp WHERE "pendingId"=$1', [pendingId]); return res.json({ success: false, message: '입력 횟수를 초과했습니다. 다시 로그인해 주세요.' }); }
    if (row.codeHash !== hashCode(code)) {
      await pool.query('UPDATE email_otp SET attempts=attempts+1 WHERE "pendingId"=$1', [pendingId]);
      return res.json({ success: false, message: '인증코드가 올바르지 않습니다.' });
    }
    // 통과 — 코드 폐기, 사용자 로드, 신뢰 기기 등록
    await pool.query('DELETE FROM email_otp WHERE "pendingId"=$1', [pendingId]);
    const ur = await pool.query('SELECT * FROM users WHERE id=$1 LIMIT 1', [row.userId]);
    const u = ur.rows[0];
    if (!u) return res.json({ success: false, message: '계정을 찾을 수 없습니다.' });
    const devToken = crypto.randomBytes(24).toString('hex');
    try { await pool.query('INSERT INTO trusted_devices ("userId", token, ua, "createdAt", "lastSeenAt") VALUES ($1,$2,$3,$4,$4)', [u.id, devToken, String(req.headers['user-agent'] || '').slice(0, 300), new Date().toISOString()]); } catch (e) {}
    res.cookie('wv_device', devToken, {
      httpOnly: true, sameSite: 'lax',
      secure: (req.headers['x-forwarded-proto'] === 'https') || req.secure,
      maxAge: DEVICE_TTL_MS, path: '/',
    });
    return await finalizeLogin(req, res, u);
  } catch (e) {
    console.error('POST /api/login/verify-otp 오류:', e);
    res.status(500).json({ success: false, message: '인증 처리 중 오류가 발생했습니다.' });
  }
});

// ── OTP 재발송 ──
app.post('/api/login/resend-otp', async (req, res) => {
  try {
    const pendingId = String(req.body.pendingId || '');
    const r = await pool.query('SELECT * FROM email_otp WHERE "pendingId"=$1 LIMIT 1', [pendingId]);
    const row = r.rows[0];
    if (!row) return res.json({ success: false, message: '인증 요청이 만료되었습니다. 다시 로그인해 주세요.' });
    const code = String(Math.floor(100000 + Math.random() * 900000));
    await pool.query('UPDATE email_otp SET "codeHash"=$1, "expiresAt"=$2, attempts=0 WHERE "pendingId"=$3', [hashCode(code), Date.now() + OTP_TTL_MS, pendingId]);
    await sendOtpEmail(row.email, code);
    return res.json({ success: true, emailMasked: maskEmail(row.email) });
  } catch (e) {
    console.error('POST /api/login/resend-otp 오류:', e);
    return res.json({ success: false, message: '재발송에 실패했습니다. 잠시 후 다시 시도하세요.' });
  }
});

// ── 접속 이력(감사 로그) 조회 — 관리자/안전관리자만 ──
app.get('/api/login-log', async (req, res) => {
  try {
    if (!isAdminLevel(req)) {
      return res.status(403).json({ error: '권한이 없습니다.' });
    }
    const limit = Math.min(parseInt(req.query.limit) || 200, 1000);
    const userId = req.query.userId ? parseInt(req.query.userId) : null;
    const onlyAnomaly = String(req.query.anomaly || '') === '1';
    const where = [];
    const vals = [];
    if (userId) { vals.push(userId); where.push(`"userId" = $${vals.length}`); }
    if (onlyAnomaly) { where.push('anomaly = true'); }
    const sql = `SELECT * FROM login_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ${limit}`;
    const result = await pool.query(sql, vals);
    res.json({ items: result.rows });
  } catch (e) {
    console.error('GET /api/login-log 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── Posts ──
app.get('/api/posts', async (req, res) => {
  const { categoryId } = req.query;
  let result;
  if (categoryId) {
    // 특정 카테고리만 — 썸네일(thumbUrl) 포함 전체 (자료실 그리드용). 그 카테고리 것만이라 가벼움.
    result = await pool.query('SELECT * FROM posts WHERE "categoryId"=$1 ORDER BY id DESC', [categoryId]);
  } else {
    // 전체 목록 — base64로 저장되는 무거운 thumbUrl은 제외(카운트·대시보드·검색용).
    // ⚠️ 이전엔 SELECT * 로 모든 카테고리의 base64 썸네일까지 통째로 실어보내 로딩이 매우 느렸음.
    result = await pool.query(`SELECT id, title, content, "categoryId", "authorId", "authorName",
      "createdAt", status, priority, "dueAt", pinned, "mustRead", "hasSubmission",
      "submissionTarget", attachments, "subCategory", views FROM posts ORDER BY id DESC`);
  }
  res.json({ posts: result.rows });
});

// 게시글 조회수 +1 (상세 진입 시 호출)
app.post('/api/posts/:id/view', async (req, res) => {
  try {
    const r = await pool.query('UPDATE posts SET views = COALESCE(views,0)+1 WHERE id=$1 RETURNING views', [req.params.id]);
    res.json({ views: r.rows[0] ? r.rows[0].views : null });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 게시글·자료 권한 (소유자 지시 2026-12-24: 삭제는 무조건 시스템 관리자만)
//   올리기 = 화면(data.js can.upload)과 같은 역할 · 고치기 = 관리자급, 교육 담당, 본인이 올린 것
//   ⚠ 예전에는 서버가 아무 확인도 하지 않아 로그인만 하면 누구나 지우고 고칠 수 있었다. 화면 단추만 숨기지 말 것.
const canWritePost = (req) => isSiteMgrLevel(req) || ['edu', 'ext-partner'].includes(roleOf(req));
const guardPostEdit = async (req, res, next) => {
  try {
    const r = await pool.query('SELECT "authorId" FROM posts WHERE id=$1', [req.params.id]);
    if (!r.rows[0]) return res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
    if (isEduAdmin(req) || (canWritePost(req) && String(r.rows[0].authorId || '') === String(req.session.uid))) return next();
    res.status(403).json({ error: '본인이 올린 글만 고칠 수 있습니다. 관리자에게 요청해 주세요.' });
  } catch (e) { console.error('게시글 권한 확인 오류:', e); res.status(500).json({ error: '권한을 확인하지 못했습니다. 잠시 뒤 다시 눌러 주세요.' }); }
};
const adminOnlyCat = (req, res, next) => { if (!deny(roleOf(req) === 'admin', res, '카테고리 관리는 시스템 관리자만 할 수 있습니다.')) next(); };
app.post('/api/posts', async (req, res) => {
  if (deny(canWritePost(req), res, '이 계정은 글을 올릴 수 없습니다.')) return;
  req.body.authorId = String(req.session.uid);   // 올린 사람은 로그인 정보로 적는다
  const { title, content, categoryId, authorId, authorName, priority, dueAt, pinned, mustRead, hasSubmission, submissionTarget, attachments, thumbUrl, subCategory, departments, videoUrl } = req.body;
  const result = await pool.query(
    `INSERT INTO posts (title, content, "categoryId", "authorId", "authorName", "createdAt", priority, "dueAt", pinned, "mustRead", "hasSubmission", "submissionTarget", attachments, "thumbUrl", "subCategory", departments, "videoUrl")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
    [title, content, categoryId, authorId, authorName, new Date().toISOString(), priority||'normal', dueAt||'', pinned||'', mustRead||'', hasSubmission||'', submissionTarget||'', attachments||'', thumbUrl||'', subCategory||'', departments||'', videoUrl||'']
  );
  const scope = ['own', 'external'].includes(req.body.caseScope) ? req.body.caseScope : null;
  if (scope) { const u = await pool.query('UPDATE posts SET "caseScope"=$1 WHERE id=$2 RETURNING *', [scope, result.rows[0].id]); return res.json({ post: u.rows[0] }); }
  res.json({ post: result.rows[0] });
});

app.put('/api/posts/:id', guardPostEdit, async (req, res) => {
  const { title, content, categoryId, priority, dueAt, pinned, mustRead, hasSubmission, submissionTarget, attachments, thumbUrl, subCategory, departments, videoUrl } = req.body;
  const result = await pool.query(
    `UPDATE posts SET title=$1, content=$2, "categoryId"=$3, priority=$4, "dueAt"=$5, pinned=$6, "mustRead"=$7, "hasSubmission"=$8, "submissionTarget"=$9, attachments=$10, "thumbUrl"=$11, "subCategory"=$12, departments=$13, "videoUrl"=$14 WHERE id=$15 RETURNING *`,
    [title, content, categoryId, priority||'normal', dueAt||'', pinned||'', mustRead||'', hasSubmission||'', submissionTarget||'', attachments||'', thumbUrl||'', subCategory||'', departments||'', videoUrl||'', req.params.id]
  );
  const scope = ['own', 'external'].includes(req.body.caseScope) ? req.body.caseScope : null;
  if (scope && result.rows[0]) { const u = await pool.query('UPDATE posts SET "caseScope"=$1 WHERE id=$2 RETURNING *', [scope, req.params.id]); return res.json({ post: u.rows[0] }); }
  res.json({ post: result.rows[0] });
});

app.delete('/api/posts/:id', async (req, res) => {
  if (deny(roleOf(req) === 'admin', res, '게시글과 자료는 시스템 관리자만 지울 수 있습니다.')) return;
  await pool.query('DELETE FROM posts WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ── Categories ──
// 자료실 분류 집계 — 카테고리 > 부서 > 교육종류(상단 메뉴 3단계 표시용). 자료 개수만 돌려줌(본문·첨부 없음).
//   응답: { taxonomy: { [카테고리id]: { [부서]: { n, subs: { [교육종류]: 개수 } } } } }
app.get('/api/posts-taxonomy', async (req, res) => {
  try {
    const r = await pool.query(
      `SELECT "categoryId", COALESCE(departments,'') AS departments, COALESCE("subCategory",'') AS sub, COUNT(*)::int AS n
         FROM posts WHERE COALESCE(status,'') <> 'deleted' GROUP BY 1,2,3`);
    const out = {};
    for (const row of r.rows) {
      const sub = String(row.sub).trim();
      const depts = String(row.departments).split(',').map(s => s.trim()).filter(Boolean);
      // 부서가 지정되지 않은 자료는 메뉴의 부서 하위목록에 넣지 않음
      //   (예전엔 '부서 미지정' 하위메뉴가 자동 생성됐으나 쓸모가 없어 제거 — 소유자 요청)
      if (!depts.length) continue;
      const cat = (out[row.categoryId] = out[row.categoryId] || {});
      for (const d of depts) {
        const g = (cat[d] = cat[d] || { n: 0, subs: {} });
        g.n += row.n;
        if (sub) g.subs[sub] = (g.subs[sub] || 0) + row.n;
      }
    }
    res.json({ taxonomy: out });
  } catch (e) { console.error('GET /api/posts-taxonomy 오류:', e); res.status(500).json({ error: e.message }); }
});

app.get('/api/categories', async (req, res) => {
  // sortOrder NULL은 맨 뒤, 같으면 id 알파벳순
  const result = await pool.query(
    'SELECT id, name, description AS desc, type, icon, "groupName", approval, "sortOrder", url FROM categories ORDER BY "sortOrder" NULLS LAST, id'
  );
  res.json({ categories: result.rows });
});

app.post('/api/categories', adminOnlyCat, async (req, res) => {
  try {
    const { id, name, description, desc, type, icon, groupName, approval, url } = req.body;
    // 새 카테고리는 가장 큰 sortOrder + 10 (목록 맨 뒤에)
    const maxRow = await pool.query(`SELECT COALESCE(MAX("sortOrder"), 0) AS m FROM categories`);
    const nextSort = (maxRow.rows[0].m || 0) + 10;
    const result = await pool.query(
      'INSERT INTO categories (id, name, description, type, icon, "groupName", approval, "sortOrder", url) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id, name, description AS desc, type, icon, "groupName", approval, "sortOrder", url',
      [id, name, description||desc||'', type||'board', icon||'file', groupName||'', approval||false, nextSort, url||null]
    );
    res.json({ category: result.rows[0] });
  } catch (e) {
    console.error('POST /api/categories 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/categories/:id', adminOnlyCat, async (req, res) => {
  try {
    // sortOrder는 reorder 엔드포인트 전용 — 일반 수정은 건드리지 않음
    const { name, description, desc, type, icon, groupName, approval, url } = req.body;
    const result = await pool.query(
      'UPDATE categories SET name=$1, description=$2, type=$3, icon=$4, "groupName"=$5, approval=$6, url=$7 WHERE id=$8 RETURNING id, name, description AS desc, type, icon, "groupName", approval, "sortOrder", url',
      [name, description||desc||'', type||'board', icon||'doc', groupName||'', approval||false, url||null, req.params.id]
    );
    res.json({ category: result.rows[0] });
  } catch (e) {
    console.error('PUT /api/categories 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/categories/:id', adminOnlyCat, async (req, res) => {
  await pool.query('DELETE FROM categories WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ── 홈 공지 배너 (관리자 직접 입력) ──
app.get('/api/banners', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM banners ORDER BY "sortOrder" ASC, id DESC');
    res.json({ banners: r.rows });
  } catch (e) { console.error('GET /api/banners 오류:', e); res.status(500).json({ error: e.message }); }
});
app.post('/api/banners', async (req, res) => {
  if (deny(isAdminLevel(req), res, '배너 관리는 관리자·안전관리자만 가능합니다.')) return;
  try {
    const { title, body, color, linkRoute, linkLabel, startAt, endAt, sortOrder, active, imageUrl } = req.body;
    const r = await pool.query(
      `INSERT INTO banners (title, body, color, "linkRoute", "linkLabel", "startAt", "endAt", "sortOrder", active, "imageUrl", "createdAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW()::TEXT) RETURNING *`,
      [title||'', body||'', color||'blue', linkRoute||'', linkLabel||'', startAt||'', endAt||'',
       Number.isFinite(+sortOrder)?+sortOrder:0, active===false?false:true, imageUrl||'']
    );
    res.json({ success: true, banner: r.rows[0] });
  } catch (e) { console.error('POST /api/banners 오류:', e); res.status(500).json({ error: e.message }); }
});
app.put('/api/banners/:id', async (req, res) => {
  if (deny(isAdminLevel(req), res, '배너 관리는 관리자·안전관리자만 가능합니다.')) return;
  try {
    const { title, body, color, linkRoute, linkLabel, startAt, endAt, sortOrder, active, imageUrl } = req.body;
    const r = await pool.query(
      `UPDATE banners SET title=$1, body=$2, color=$3, "linkRoute"=$4, "linkLabel"=$5, "startAt"=$6, "endAt"=$7, "sortOrder"=$8, active=$9, "imageUrl"=$10
       WHERE id=$11 RETURNING *`,
      [title||'', body||'', color||'blue', linkRoute||'', linkLabel||'', startAt||'', endAt||'',
       Number.isFinite(+sortOrder)?+sortOrder:0, active===false?false:true, imageUrl||'', req.params.id]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: '해당 배너가 없습니다.' });
    res.json({ success: true, banner: r.rows[0] });
  } catch (e) { console.error('PUT /api/banners 오류:', e); res.status(500).json({ error: e.message }); }
});
app.delete('/api/banners/:id', async (req, res) => {
  if (deny(isAdminLevel(req), res, '배너 관리는 관리자·안전관리자만 가능합니다.')) return;
  try {
    await pool.query('DELETE FROM banners WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { console.error('DELETE /api/banners 오류:', e); res.status(500).json({ error: e.message }); }
});

// ── 앱 설정 저장소 (key-value JSON). 하위메뉴 이름/순서/표시여부 등 ──
// 이 통로로 읽거나 쓰면 안 되는 설정(비밀번호 해시 등)
const SECRET_SETTINGS = new Set(['initial_pw_hash']);
// 설정마다 바꿀 수 있는 사람. 여기 없는 설정은 읽기는 시스템 관리자만, 바꾸기는 아무도 못 한다. 새 설정을 만들면 여기에 추가할 것
//   admin = 시스템 관리자만(메뉴·카테고리 관리 화면) · level = 관리자급(시스템 관리자·안전관리자·대표자·안전보건관리책임자)
const SETTING_WRITERS = {
  submenus: 'admin', menu_hidden: 'admin', menu_labels: 'admin', promoted_cats: 'admin', menu_moves: 'admin', library_order: 'admin',
  risk_guide: 'level', risk_rule_base: 'level', serious_disaster_docs: 'level', site_budget_guide: 'level', door_sign_logo: 'level',
};
const settingRule = (key) => (Object.prototype.hasOwnProperty.call(SETTING_WRITERS, key) ? SETTING_WRITERS[key] : '');
app.get('/api/settings/:key', async (req, res) => {
  if (deny(!SECRET_SETTINGS.has(req.params.key) && (settingRule(req.params.key) || roleOf(req) === 'admin'), res, '볼 수 없는 설정입니다.')) return;
  try {
    const r = await pool.query('SELECT value FROM app_settings WHERE key = $1', [req.params.key]);
    res.json({ value: r.rows[0] ? JSON.parse(r.rows[0].value) : null });
  } catch (e) {
    console.error('GET /api/settings 오류:', e);
    res.status(500).json({ error: e.message });
  }
});
app.put('/api/settings/:key', async (req, res) => {
  const rule = settingRule(req.params.key);
  if (deny(!SECRET_SETTINGS.has(req.params.key) && rule, res, '바꿀 수 없는 설정입니다.')) return;
  if (deny(rule === 'admin' ? roleOf(req) === 'admin' : isAdminLevel(req), res, rule === 'admin' ? '이 설정은 시스템 관리자만 바꿀 수 있습니다.' : '본사 설정은 관리자만 바꿀 수 있습니다.')) return;
  try {
    const val = JSON.stringify(req.body.value ?? null);
    // ON CONFLICT는 app_settings.key에 유니크/PK 제약이 있어야만 동작 →
    // 제약 유무와 무관하게 되도록 UPDATE 후 없으면 INSERT(업서트)로 처리.
    const upd = await pool.query('UPDATE app_settings SET value=$2 WHERE key=$1', [req.params.key, val]);
    if (upd.rowCount === 0) {
      await pool.query('INSERT INTO app_settings (key, value) VALUES ($1, $2)', [req.params.key, val]);
    }
    res.json({ success: true });
  } catch (e) {
    console.error('PUT /api/settings 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// 카테고리 순서 일괄 변경 — body: { order: ["id1", "id2", ...] }
app.post('/api/categories/reorder', adminOnlyCat, async (req, res) => {
  try {
    const { order } = req.body || {};
    if (!Array.isArray(order)) return res.status(400).json({ error: 'order 배열 필요' });
    // 트랜잭션으로 한꺼번에 갱신
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (let i = 0; i < order.length; i++) {
        await client.query(
          `UPDATE categories SET "sortOrder"=$1 WHERE id=$2`,
          [(i + 1) * 10, order[i]]
        );
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    res.json({ success: true, count: order.length });
  } catch (e) {
    console.error('POST /api/categories/reorder 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─── 안전보건 조직도 (본사용/사업장용) ───
app.get('/api/org-charts', async (req, res) => {
  try {
    const result = await pool.query('SELECT scope, data FROM org_charts');
    const out = {};
    result.rows.forEach(r => { out[r.scope] = r.data; });
    res.json(out);
  } catch (e) {
    console.error('GET /api/org-charts 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/org-charts/:scope', async (req, res) => {
  try {
    const scope = req.params.scope;
    const data = (req.body && req.body.data !== undefined) ? req.body.data : req.body;
    await pool.query(
      `INSERT INTO org_charts (scope, data, "updatedAt") VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (scope) DO UPDATE SET data = EXCLUDED.data, "updatedAt" = EXCLUDED."updatedAt"`,
      [scope, JSON.stringify(data), new Date().toISOString()]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error('PUT /api/org-charts 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── HQ (본부) ──
app.get('/api/hq', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM hq ORDER BY "sortOrder", id');
    if (result.rows.length === 0) {
      console.warn('[HQ] 본부 테이블이 비어 있음. 시드 데이터를 확인하세요');
    }
    res.json({ hq: result.rows });
  } catch (e) {
    console.error('GET /api/hq 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/hq', async (req, res) => {
  if (deny(isAdminLevel(req), res, '본부 추가는 관리자·안전관리자만 가능합니다.')) return;
  try {
    const { name, code, description, ownerDept, sortOrder, status } = req.body;
    if (!name) return res.status(400).json({ error: '본부명을 입력하세요.' });
    const result = await pool.query(
      `INSERT INTO hq (name, code, description, "ownerDept", "sortOrder", status, "createdAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [name, code||'', description||'', ownerDept||'', sortOrder||0, status||'active', new Date().toISOString()]
    );
    res.json({ hq: result.rows[0] });
  } catch (e) {
    console.error('POST /api/hq 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/hq/:id', async (req, res) => {
  if (deny(isAdminLevel(req), res, '본부 수정은 관리자·안전관리자만 가능합니다.')) return;
  try {
    const { name, code, description, ownerDept, sortOrder, status } = req.body;
    const result = await pool.query(
      `UPDATE hq SET name=$1, code=$2, description=$3, "ownerDept"=$4, "sortOrder"=$5, status=$6 WHERE id=$7 RETURNING *`,
      [name||'', code||'', description||'', ownerDept||'', sortOrder||0, status||'active', req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '본부를 찾을 수 없습니다.' });
    res.json({ hq: result.rows[0] });
  } catch (e) {
    console.error('PUT /api/hq 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/hq/:id', async (req, res) => {
  if (deny(isAdminLevel(req), res, '본부 삭제는 관리자·안전관리자만 가능합니다.')) return;
  try {
    // 본부 삭제 전: 소속 사업장 있는지 확인
    const inUse = await pool.query('SELECT COUNT(*) FROM sites WHERE "hqId"=$1', [req.params.id]);
    if (parseInt(inUse.rows[0].count) > 0) {
      return res.status(409).json({ error: `이 본부에 소속된 사업장이 ${inUse.rows[0].count}개 있습니다. 먼저 사업장의 본부를 변경하거나 삭제해주세요.` });
    }
    const result = await pool.query('DELETE FROM hq WHERE id=$1 RETURNING id, name', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ error: '본부를 찾을 수 없습니다.' });
    res.json({ success: true, deleted: result.rows[0] });
  } catch (e) {
    console.error('DELETE /api/hq 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 이행사항 매트릭스 자동 연동 (위험성평가 · 안전보건교육일지 · MSDS) ──
//   사업장이 따로 파일을 올리지 않아도, 각 화면에 저장된 내용으로 매트릭스 칸이 자동으로 채워진다.
//   year/q(분기) 기준. 반환: { items: { "<siteId>__<항목키>": { status, date } } }
//   status: submitted(완료) · in-progress(진행 중) · missing(미제출) · na(해당 없음)
const EDU_ITEMS = ['edu-onboarding', 'edu-customer', 'edu-special', 'edu-msds'];
const eduPeriod = (key, year, q) => (key === 'edu-customer' ? String(year) : year + '-Q' + q);   // 고객응대는 1년, 나머지는 분기
// 교육받은 사람 수: 여러 일지에 적힌 같은 이름은 한 명, 한 일지 안의 같은 이름은 동명이인. 이름 없이 인원수만 적힌 몫은 그대로 더한다
function countPeople(logs) {
  const seen = new Map(); let unnamed = 0;
  logs.forEach(l => {
    const here = new Map();
    l.names.forEach(n => here.set(n, (here.get(n) || 0) + 1));
    here.forEach((c, n) => seen.set(n, Math.max(seen.get(n) || 0, c)));
    unnamed += Math.max(0, l.count - l.names.length);
  });
  return [...seen.values()].reduce((x, y) => x + y, 0) + unnamed;
}
// 사업장 정보의 '근무 인원'(소유자 요청 2026-12-31). edu_targets 에 항목 'staff', 그 해 값으로 둔다. 산업재해 재해율의 근로자 수(workplace_headcounts)는 바꾸지 않는다
const STAFF_MSG = '근무 인원은 숫자로 적어 주세요.';
const staffOk = (v) => v == null || /^\d{0,5}$/.test(String(v).trim());
async function saveStaff(req, siteId, v) {
  if (v == null) return;   // 안 보낸 값은 그대로 둔다
  const raw = String(v).trim();
  if (raw === '') return void await pool.query(`DELETE FROM edu_targets WHERE "siteId"=$1 AND "itemKey"='staff'`, [siteId]);
  await pool.query(`INSERT INTO edu_targets ("siteId", "itemKey", period, target, "updatedBy", "updatedAt") VALUES ($1,'staff',$2,$3,$4,$5)
    ON CONFLICT ("siteId", "itemKey", period) DO UPDATE SET target=EXCLUDED.target, "updatedBy"=EXCLUDED."updatedBy", "updatedAt"=EXCLUDED."updatedAt"`,
    [siteId, String(kstYear()), parseInt(raw), parseInt(req.session.uid) || null, new Date().toISOString()]);
}
const kstYear = () => new Date(Date.now() + 9 * 3600e3).getUTCFullYear();
// 사업장 번호 → 그 해 인원. staff = 사업장 정보에 적은 값(가까운 앞선 해), head = 산업재해현황의 근로자 수(가까운 앞선 해)
async function staffCounts(year) {
  const m = new Map(), at = (id) => { if (!m.has(id)) m.set(id, { staff: null, head: null }); return m.get(id); };
  (await pool.query('SELECT DISTINCT ON ("siteId") "siteId", "workerCount" FROM workplace_headcounts WHERE year <= $1 AND "workerCount" > 0 ORDER BY "siteId", year DESC', [year])).rows
    .forEach(r => { at(String(r.siteId)).head = r.workerCount; });
  (await pool.query(`SELECT "siteId", period, target FROM edu_targets WHERE "itemKey"='staff' ORDER BY period DESC`)).rows.forEach(r => {
    const x = at(String(r.siteId));
    if (Number(r.period) > year) x.later = r.target;   // 앞선 해 값이 하나도 없을 때만 쓴다
    else if (x.staff == null) x.staff = r.target;
  });
  return m;
}
async function complianceAuto(year, q, detail) {
    const p2 = (n) => String(n).padStart(2, '0');
    const qStart = year + '-' + p2((q - 1) * 3 + 1) + '-01';
    const lastDay = new Date(year, q * 3, 0).getDate();
    const qEnd = year + '-' + p2(q * 3) + '-' + p2(lastDay);
    const normName = (n) => String(n || '').replace(/\s+/g, '').toLowerCase();
    const looseName = (n) => normName(n).replace(/\([^)]*\)/g, '');
    const toYmd = (v) => { const m = String(v || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); return m ? m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) : ''; };

    const sites = (await pool.query('SELECT id, name FROM sites')).rows;
    const byExact = new Map(), byLoose = new Map();
    sites.forEach(s => { byExact.set(normName(s.name), s.id); const l = looseName(s.name); if (!byLoose.has(l)) byLoose.set(l, s.id); });
    const siteOf = (name) => byExact.get(normName(name)) || byLoose.get(looseName(name)) || null;

    const items = {};
    const put = (siteId, key, status, date) => {
      if (!siteId) return;
      const k = siteId + '__' + key;
      const rank = { submitted: 3, 'in-progress': 2, missing: 1, na: 0 };
      if (!items[k] || rank[status] > rank[items[k].status]) items[k] = { status, date: date || '' };
    };

    // 1) 교육: 일지가 있는지가 아니라 '교육받은 사람 / 대상 인원'으로 본다 (소유자 요청 2026-12-30)
    const known = new Set(sites.map(s => String(s.id)));
    const kindOf = (t) => (/^채용\s*시/.test(t) ? 'edu-onboarding' : /고객응대/.test(t) ? 'edu-customer' : /^특별교육/.test(t) ? 'edu-special' : /MSDS|물질안전보건자료/.test(t) ? 'edu-msds' : '');
    const eduLogs = {};
    (await pool.query('SELECT id, "교육종류" AS t, "사업장명" AS n, "교육일자" AS d, "siteId", "authorId", "실시자수_계" AS c FROM education_logs')).rows.forEach(l => {
      // 이름으로 맞추는 것은 작성 계정 번호가 없는 옛 일지만. 새 일지는 번호가 없으면 등록 안 된 이름이라 세지 않는다
      const sid = known.has(String(l.siteId)) ? l.siteId : l.authorId ? null : siteOf(l.n), date = toYmd(l.d), key = kindOf(String(l.t || ''));
      if (!sid || !date || !key) return;
      if (key === 'edu-customer' ? date.slice(0, 4) !== String(year) : (date < qStart || date > qEnd)) return;
      (eduLogs[sid + '__' + key] = eduLogs[sid + '__' + key] || []).push({ id: l.id, date, count: parseInt(l.c) || 0, names: [] });
    });
    const logById = new Map(Object.values(eduLogs).flat().map(l => [l.id, l]));
    if (logById.size) (await pool.query('SELECT "educationId" AS id, "성명" AS n FROM education_attendees WHERE "educationId" = ANY($1::int[])', [[...logById.keys()]])).rows
      .forEach(r => { const n = noSpace(r.n); if (n) logById.get(r.id).names.push(n); });
    const targets = new Map((await pool.query('SELECT "siteId", "itemKey", target FROM edu_targets WHERE period = ANY($1::text[])', [[String(year), year + '-Q' + q]])).rows
      .map(r => [r.siteId + '__' + r.itemKey, r.target]));
    const counts = await staffCounts(year);
    const hasLedger = new Set((await pool.query('SELECT DISTINCT "siteId" FROM msds_ledger WHERE "siteId" IS NOT NULL')).rows.map(r => String(r.siteId)));
    sites.forEach(s => EDU_ITEMS.forEach(key => {
      const k = s.id + '__' + key, logs = eduLogs[k] || [], n = countPeople(logs), saved = targets.get(k);
      const c = counts.get(String(s.id)) || {}, head = c.staff ?? c.head ?? c.later ?? null;
      let target = saved != null ? saved : key === 'edu-customer' ? head : null;
      if (target === 0 && n > 0) target = null;   // 대상이 없다고 적었는데 교육받은 사람이 있으면 다시 적게 한다
      const status = target === 0 ? 'na' : target ? (n >= target ? 'submitted' : n ? 'in-progress' : 'missing')
        // 특별교육·MSDS는 일지도 관리대장도 없으면 해당 없음
        : !logs.length && (key === 'edu-special' || (key === 'edu-msds' && !hasLedger.has(String(s.id)))) ? 'na' : n ? 'in-progress' : 'missing';
      items[k] = { status, date: logs.map(l => l.date).sort().pop() || '', people: n, target };
      if (detail) detail[k] = { ...items[k], saved: saved != null, headcount: head, fromSite: c.staff != null, logs: logs.map(l => ({ date: l.date, count: Math.max(l.count, l.names.length) })).sort((x, y) => (x.date < y.date ? 1 : -1)) };
    }));

    // 3) 위험성평가: 공유 저장소의 평가 목록(최초·정기, 해당 연도) + 단계별 저장 여부
    const OWNER = 'org_shared_v1';
    const lr = await pool.query('SELECT v FROM risk_store WHERE owner=$1 AND k=$2', [OWNER, 'wv_risk_evalList']);
    let evals = []; try { evals = JSON.parse((lr.rows[0] && lr.rows[0].v) || '[]') || []; } catch (e) { evals = []; }
    const keyRows = (await pool.query(`SELECT k FROM risk_store WHERE owner=$1 AND k ~ '^wv_risk_(cover|meeting|photos|training|table)_'`, [OWNER])).rows;
    const has = (prefix, evalId) => keyRows.some(r => r.k === prefix + evalId || (prefix === 'wv_risk_table_' && r.k.startsWith(prefix + evalId + '_')));
    evals.forEach(ev => {
      if (!ev || ev.type === 'occasional') return;
      if (String(ev.year || '').slice(0, 4) !== String(year)) return;
      const sid = (ev.siteId && sites.some(s => String(s.id) === String(ev.siteId))) ? Number(ev.siteId) : siteOf(ev['사업장명']);
      if (!sid) return;
      const id = ev.evalId;
      const done = has('wv_risk_cover_', id) && has('wv_risk_meeting_', id) && has('wv_risk_table_', id) && has('wv_risk_photos_', id) && has('wv_risk_training_', id);
      put(sid, 'risk-regular', done ? 'submitted' : 'in-progress', String(ev.date || ev.createdAt || '').slice(0, 10));
    });

    return { year, q, from: qStart, to: qEnd, items };
}
const yearQuarter = (req) => ({
  year: parseInt(req.query.year) || new Date().getFullYear(),
  q: Math.min(4, Math.max(1, parseInt(req.query.q) || 1)),
});
app.get('/api/compliance-auto', async (req, res) => {
  try {
    const { year, q } = yearQuarter(req);
    const r = await complianceAuto(year, q);
    // 볼 수 있는 사업장 것만 보낸다
    const vis = new Set((await onlyVisibleSites(req, Object.keys(r.items).map(k => ({ siteId: k.split('__')[0] })))).map(x => x.siteId));
    res.json({ ...r, items: Object.fromEntries(Object.entries(r.items).filter(([k]) => vis.has(k.split('__')[0]))) });
  } catch (e) {
    console.error('GET /api/compliance-auto', e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── 교육 대상 인원 (소유자 확정 2026-12-30): 그 사업장 담당자와 관리자급이 적고, 볼 수 있는 사람은 보기만 ──
const canSetEduTarget = async (req, siteId) => (await onlyVisibleSites(req, [{ siteId }])).length > 0   // 본부 대표자도 관리자급이라 보이는 곳인지 먼저 본다
  && (isAdminLevel(req) || (await fieldDocAccess(req)).del({ siteId }));
app.get('/api/edu-target', async (req, res) => {
  try {
    const { year, q } = yearQuarter(req), siteId = parseInt(req.query.siteId), key = String(req.query.itemKey || '');
    if (!siteId || !EDU_ITEMS.includes(key)) return res.status(400).json({ error: '사업장과 교육을 확인해 주세요.' });
    if (deny((await onlyVisibleSites(req, [{ siteId }])).length, res, '볼 수 있는 사업장이 아닙니다.')) return;
    const detail = {};
    await complianceAuto(year, q, detail);
    if (!detail[siteId + '__' + key]) return res.status(404).json({ error: '사업장을 찾을 수 없습니다.' });
    res.json({ ...detail[siteId + '__' + key], canEdit: await canSetEduTarget(req, siteId) });
  } catch (e) { siteDocFail(res, e, 'GET /api/edu-target'); }
});
app.put('/api/edu-target', async (req, res) => {
  try {
    const b = req.body || {}, siteId = parseInt(b.siteId), key = String(b.itemKey || ''), year = parseInt(b.year), q = parseInt(b.q), raw = String(b.target == null ? '' : b.target).trim();
    if (!siteId || !EDU_ITEMS.includes(key) || !(year >= 2000 && year <= 2100) || !(q >= 1 && q <= 4)) return res.status(400).json({ error: '사업장과 교육을 확인해 주세요.' });
    if (!/^\d{1,5}$/.test(raw)) return res.status(400).json({ error: '대상 인원을 숫자로 적어 주세요. 없으면 0을 적습니다.' });
    if (deny(await canSetEduTarget(req, siteId), res, '대상 인원은 그 사업장 담당자와 관리자만 적을 수 있습니다.')) return;
    const r = await pool.query(`INSERT INTO edu_targets ("siteId", "itemKey", period, target, "updatedBy", "updatedAt")
      SELECT id, $2, $3, $4, $5, $6 FROM sites WHERE id=$1
      ON CONFLICT ("siteId", "itemKey", period) DO UPDATE SET target=EXCLUDED.target, "updatedBy"=EXCLUDED."updatedBy", "updatedAt"=EXCLUDED."updatedAt"`,
      [siteId, key, eduPeriod(key, year, q), parseInt(raw), parseInt(req.session.uid) || null, new Date().toISOString()]);
    if (!r.rowCount) return res.status(404).json({ error: '사업장을 찾을 수 없습니다.' });
    res.json({ success: true });
  } catch (e) { siteDocFail(res, e, 'PUT /api/edu-target'); }
});

// 사업장마다 어느 팀 것인지: 담당자의 팀. 담당자로 못 찾으면 그 사업장이 지정된 계정의 팀 (현황판과 사업장 고르는 칸이 함께 쓴다)
async function hqLinks() {   // 물류 ↔ KBCI 는 한 조직
  const hqs = (await pool.query('SELECT id, name FROM hq')).rows;
  const linked = new Set(hqs.filter(h => /물류|KBCI/i.test(noSpace(h.name))).map(h => String(h.id)));
  return { hqs, sameHq: (a, b) => String(a) === String(b) || (linked.has(String(a)) && linked.has(String(b))) };
}
async function siteTeams(sites) {
  const names = (v) => String(v || '').split(/[,·\/]/).map(noSpace).filter(Boolean);
  const { hqs, sameHq } = await hqLinks();
  const users = (await pool.query(`SELECT name, dept, team, "hqId", "siteIds" FROM users
    WHERE role NOT IN ('site_manager','site_staff') AND COALESCE(status,'active') <> 'pending' AND "hqId" IS NOT NULL`)).rows
    .map(u => ({ ...u, t: teamOfUser(u) })).filter(u => u.t);
  const teams = [], bySite = new Map();   // 이름이 조금 다른 같은 팀은 하나로
  sites.forEach(s => {
    const mg = names(s.manager);
    const u = users.find(x => sameHq(x.hqId, s.hqId) && mg.includes(noSpace(x.name)))
      || users.find(x => sameHq(x.hqId, s.hqId) && names(x.siteIds).includes(String(s.id)));
    if (!u) return;
    let t = teams.find(x => sameHq(x.hq, s.hqId) && sameTeam(x.name, u.t));
    if (!t) teams.push(t = { hq: s.hqId, name: u.t, key: 't' + teams.length });
    bySite.set(String(s.id), t);
  });
  return { bySite, hqs, sameHq };
}
const teamOfUser = (u) => String((u && u.team) || '').trim() || deptPieces(u && u.dept).find(x => /팀$/.test(x)) || '';
// 사람이 읽는 팀 이름: 운영3팀·3팀 → CRM3팀, 영업4팀 → CRM 영업4팀, 이미 본부 글자가 있으면 그대로. 팀이 없으면 본부 이름
const teamLabel = (hqName, team) => {
  const hq = String(hqName || '').replace(/^윌앤비전\s*/, '').trim(), short = hq.replace(/(사업|운영)?본부$/, '').trim();
  const t = String(team || '').trim();
  if (!t) return hq;
  const n = noSpace(t).match(/^(?:운영)?(\d+팀)$/);
  if (n) return short + n[1];
  return !short || noSpace(t).toUpperCase().startsWith(noSpace(short).toUpperCase()) ? t : short + ' ' + t;
};

// ── 이행현황판 (소유자 요청 2026-12-23): 로그인한 사람에 따라 묶는 단위가 다르다 ──
//   hq     = 본부별: 시스템 관리자·안전관리자·안전보건관리책임자·대표이사·교육 담당·전사 임원·지원부서
//   team   = 팀별(사업장 이름은 내려보내지 않음): 본부장(본부 임원·본부 대표자)·팀 공용·열람 전용
//   person = 팀원별 + 사업장: 팀장
//   site   = 자기 사업장: 사업 담당자·현장대리인·사업장이 지정된 팀원
//   본부별·팀별은 합친 숫자만 보낸다. 사업장 이름은 visibleSitesFor 로 볼 수 있는 것만 보낸다.
const BOARD_ITEMS = [
  ['risk-regular', '위험성평가'], ['edu-onboarding', '채용 시 교육'], ['edu-customer', '고객응대 교육'],
  ['edu-special', '특별교육'], ['edu-msds', 'MSDS 교육'], ['drill-h1', '상반기 훈련 보고서'], ['drill-h2', '하반기 훈련 보고서'],
];
app.get('/api/compliance-board', async (req, res) => {
  try {
    const { year, q } = yearQuarter(req);
    const role = roleOf(req);
    const me = (await pool.query('SELECT id, name, dept, team, "hqId", "extraHqIds", "siteIds" FROM users WHERE id=$1', [req.session && req.session.uid])).rows[0];
    if (!me) return res.status(401).json({ error: '로그인이 필요합니다.' });
    const hqs = (await pool.query('SELECT * FROM hq ORDER BY "sortOrder" NULLS LAST, id')).rows;
    const active = (r) => !['inactive', '종료', '비활성'].includes(String(r.status || ''));   // 옛 값 '운영중'도 운영 중으로 센다
    const allSites = (await pool.query('SELECT id, name, manager, "hqId", status FROM sites ORDER BY name')).rows.filter(active);

    const allCompany = ['admin', 'safety', 'hs_chief', 'edu'].includes(role) || (role === 'ceo' && /이화택/.test(String(me.name || '')));
    const wvOnly = role === 'exec' && String(me.extraHqIds || '').split(',').map(x => x.trim()).includes('*');
    // 지원부서 = 맡은 사업장이 없고, 소속 본부가 없거나 그 본부에 사업장이 없는 사람. 팀원(staff)이 아니면 부서 이름으로도 확인한다.
    const noHq = me.hqId == null || !allSites.some(s => String(s.hqId) === String(me.hqId));
    const support = !String(me.siteIds || '').trim() && ((role === 'staff' && SUPPORT_SITE_DEPT_RE.test(deptTeamText(me))) || viewOnlyDept(role, me) || noHq
      && (role === 'staff' || (['exec', 'viewer', 'manager', 'team'].includes(role) && SUPPORT_DEPT_RE.test(deptTeamText(me)))));

    let mode, sites;
    if (allCompany || wvOnly || support) {
      mode = 'hq';
      const wv = new Set(hqs.filter(h => /^윌앤비전/.test(String(h.name || '').trim())).map(h => String(h.id)));
      sites = wvOnly ? allSites.filter(s => wv.has(String(s.hqId))) : allSites;
      // 본부별 현황에는 위드윌을 넣지 않는다(소유자 요청). 제출현황 표(pages-admin accessibleSites)도 같은 기준
      const hide = new Set(hqs.filter(h => noSpace(h.name) === '위드윌').map(h => String(h.id)));
      sites = sites.filter(s => !hide.has(String(s.hqId)));
    } else {
      const ids = await editableSiteIds(req);   // 목록만 보는 부서(채용팀·IT)는 지정된 사업장만
      sites = allSites.filter(s => ids.has(String(s.id)));
      mode = ['exec', 'ceo', 'viewer', 'team'].includes(role) ? 'team' : role === 'manager' ? 'person' : 'site';
    }

    // 사업장 × 항목 상태 (이행사항 제출현황과 같은 우선순위: 자동 연동 > 대응훈련 보고서 > 직접 제출)
    const auto = (await complianceAuto(year, q)).items;
    const st = {};
    (await pool.query('SELECT "siteId", "itemKey", status FROM compliance_submissions WHERE period=$1', [`${year}년 ${q}분기`])).rows
      .forEach(r => { st[r.siteId + '__' + r.itemKey] = r.status || 'submitted'; });
    const drill = {};
    (await pool.query('SELECT "siteId", period, status FROM drill_reports WHERE period IN ($1,$2)', [year + '-H1', year + '-H2'])).rows.forEach(r => {
      const k = r.siteId + '__drill-' + String(r.period).slice(-2).toLowerCase();
      if (drill[k] !== 'submitted') drill[k] = r.status === 'submitted' ? 'submitted' : 'in-progress';
    });
    const statusOf = (id, key) => {
      const k = id + '__' + key;
      const s = (auto[k] && auto[k].status) || drill[k] || st[k] || (key === 'drill-h2' && q <= 2 ? 'na' : 'missing');
      return ['submitted', 'in-progress', 'na'].includes(s) ? s : 'missing';
    };
    const summarize = (list) => {
      const out = { siteCount: list.length, done: 0, total: 0, items: {} };
      BOARD_ITEMS.forEach(([key]) => {
        const it = out.items[key] = { done: 0, doing: 0, total: 0 };
        list.forEach(s => { const v = statusOf(s.id, key); if (v === 'na') return; it.total++; if (v === 'submitted') it.done++; else if (v === 'in-progress') it.doing++; });
        out.done += it.done; out.total += it.total;
      });
      return out;
    };
    const siteRow = (s) => ({ id: s.id, name: s.name, status: Object.fromEntries(BOARD_ITEMS.map(([k]) => { const v = statusOf(s.id, k), a = auto[s.id + '__' + k]; return [k, v !== 'na' && a && a.target === null ? 'no-target' : v]; })), ...summarize([s]) });
    const names = (v) => String(v || '').split(/[,·\/]/).map(x => x.trim()).filter(Boolean);

    const groups = new Map();
    const solo = (s) => hqs.find(h => String(h.id) === String(s.hqId) && isSoloCompany(h.name));   // 팀·담당자가 없어도 회사 이름으로 묶는다
    const add = (key, name, s, last) => { if (!groups.has(key)) groups.set(key, { key, name, last: !!last, list: [] }); groups.get(key).list.push(s); };
    if (mode === 'hq') {
      hqs.forEach(h => sites.filter(s => String(s.hqId) === String(h.id)).forEach(s => add('h' + h.id, h.name, s)));
      const known = new Set(hqs.map(h => String(h.id)));
      sites.filter(s => !known.has(String(s.hqId))).forEach(s => add('none', '본부 미지정', s, true));
    } else if (mode === 'team') {
      const { bySite } = await siteTeams(sites);
      sites.forEach(s => {
        const t = bySite.get(String(s.id));
        if (!t && solo(s)) return add('h' + s.hqId, solo(s).name, s);
        if (!t) return add('none', '팀 확인 안 됨', s, true);
        add(t.key, teamLabel((hqs.find(x => String(x.id) === String(t.hq)) || {}).name, t.name), s);
      });
    } else if (mode === 'person') {
      sites.forEach(s => { const n = names(s.manager)[0]; if (!n && solo(s)) return add('h' + s.hqId, solo(s).name, s); add(n ? 'p' + noSpace(n) : 'none', n || '담당자 미지정', s, !n); });
    }
    const list = [...groups.values()];
    if (mode !== 'hq') list.sort((a, b) => a.last - b.last || a.name.localeCompare(b.name, 'ko', { numeric: true }));
    res.json({
      mode, year, q, teamName: mode === 'person' ? teamLabel((hqs.find(h => String(h.id) === String(me.hqId)) || {}).name, teamOfUser(me)) : undefined, items: BOARD_ITEMS.map(([key, label]) => ({ key, label })), total: summarize(sites),
      groups: list.map(g => ({ key: g.key, name: g.name, unknown: g.last, solo: isSoloCompany(g.name) && g.list.length === 1, ...summarize(g.list), ...(mode === 'person' ? { sites: g.list.map(siteRow) } : {}) })),
      sites: mode === 'site' ? sites.map(siteRow) : undefined,
    });
  } catch (e) {
    console.error('GET /api/compliance-board', e.message);
    res.status(500).json({ error: '이행현황을 불러오지 못했습니다.' });
  }
});

// 전사를 보는 역할이 아니면 보이는 사업장의 기록만 남긴다(지원부서 팀원 등에게 다른 사업장 이름이 내려가지 않게)
// ── 현장 자료(교육일지·MSDS 대장·이행 제출)를 누가 고치고 지우는가 ── 소유자 확정 2026-12-24
//   지우기 = 시스템 관리자와 그 사업장 담당자. 교육일지는 교육 담당도.
//   고치기 = 관리자급, 그 사업장을 맡은 사람, 만든 본인. 교육일지는 교육 담당도.
//   열람 전용·임원은 둘 다 안 된다. 판단을 못 하면(DB 오류) 던져서 허용하지 않는다.
//   '담당자' = 현장 계정·사업 담당자·팀장·팀 공용은 자기 범위의 사업장, 그 밖(팀원 등)은 계정에 지정된 사업장만.
//     (노무지원·인사팀은 전 사업장을 보지만 담당자가 아니므로, 전부를 지울 수 있게 두지 않는다)
// 만든 본인인가. 만든 계정 번호가 없는 옛 자료는 작성자 이름으로 본다. 현장 계정 이름은 만드는 사람이 정하므로 믿지 않는다
const isMyDoc = (req, name) => (r) => (r.authorId ? String(r.authorId) === String(req.session.uid) : !isSiteAgent(req) && !!noSpace(name) && noSpace(r['작성자']) === noSpace(name));
// 교육일지·MSDS 관리대장을 볼 수 있는가 (소유자 지시 2026-12-30): 본인이 쓴 것 + 담당 사업장의 것. 범위는 위험성평가와 같고, 교육 담당은 전사
async function siteDocViewer(req) {
  if (roleOf(req) === 'edu') return () => true;
  const scope = await riskReadScope(req);
  if (!scope) return () => true;
  const mine = isMyDoc(req, ((await pool.query('SELECT name FROM users WHERE id=$1', [scope.uid])).rows[0] || {}).name);
  return (r) => mine(r) || (!!r.siteId && scope.ids.has(String(r.siteId)));
}
async function fieldDocAccess(req, { edu = false, view = edu } = {}) {
  const role = roleOf(req), uid = String((req.session && req.session.uid) || '');
  const none = { edit: () => false, del: () => false, siteEdit: () => false };
  if (!uid || ['viewer', 'exec'].includes(role)) return none;
  const all = role === 'admin' || (edu && role === 'edu');
  if (all) return { edit: () => true, del: () => true, siteEdit: () => true };
  const me = (await pool.query('SELECT name, "siteIds" FROM users WHERE id=$1', [uid])).rows[0];
  if (!me) return none;
  const scope = isAdminLevel(req) ? null : await drillSiteScope(req);   // null = 전체
  const canEditIds = scope && new Set(scope.map(String));
  const care = ['manager', 'team', 'biz_manager'].includes(role) ? canEditIds : new Set(csvIds(me.siteIds));
  // 사업장은 번호로만 판단한다. 이름으로 보면 그 이름으로 사업장을 등록하거나 이름을 바꿔 남의 자료를 열 수 있다
  const mine = isMyDoc(req, me.name);
  const canView = view ? await siteDocViewer(req) : () => true;   // 안 보이는 자료는 고칠 수도 없다
  const siteEdit = (r) => !r.siteId || !canEditIds || canEditIds.has(String(r.siteId));
  return {
    siteEdit,   // 이 사업장 것으로 올려도 되는가(번호가 없는 = 등록 안 된 이름은 허용)
    edit: (r) => canView(r) && (!canEditIds || (!!r.siteId && canEditIds.has(String(r.siteId))) || mine(r)),
    // 사업장 번호가 없으면 담당자를 알 수 없으므로 만든 본인이 지운다
    del: (r) => canView(r) && (r.siteId ? care.has(String(r.siteId)) : mine(r)),
  };
}
// 교육일지에 적힌 이름이 어느 사업장인지, 거기에 올려도 되는지. 담당 사업장에만 올린다(소유자 지시 2026-12-31, MSDS 와 같은 범위. 교육 담당은 전사)
//   괄호만 다르게 적어도 그 사업장 인원으로 세므로(complianceAuto) 괄호를 뺀 이름까지 본다. 등록 안 된 이름은 어느 사업장에도 세지 않으므로 허용
async function eduSiteFor(req, name) {
  const loose = (v) => nmKey(v).replace(/\([^)]*\)/g, ''), k = nmKey(name);
  if (!k) return { siteId: null, ok: true };
  const sites = (await pool.query('SELECT id, name FROM sites ORDER BY id')).rows;
  const exact = sites.filter(x => nmKey(x.name) === k), hits = exact.length ? exact : sites.filter(x => loose(x.name) === loose(name));
  if (!hits.length) return { siteId: null, ok: true };
  const scope = roleOf(req) === 'edu' ? null : await riskReadScope(req);   // null = 전체
  const mine = hits.find(x => !scope || scope.ids.has(String(x.id)));
  return { siteId: mine ? mine.id : null, ok: !!mine };
}
const EDU_SITE_MSG = '교육일지는 담당 사업장에만 올릴 수 있습니다. 담당 사업장이 맞으면 관리자에게 계정의 담당 사업장 지정을 요청해 주세요.';
// 참석자 명단을 한 번에 바꿔 넣는다(지우기와 넣기가 한 문장이라 중간에 실패해도 예전 명단이 남는다)
const saveEduAttendees = (eduId, list) => pool.query(
  `WITH gone AS (DELETE FROM education_attendees WHERE "educationId"=$1)
   INSERT INTO education_attendees ("educationId","번호","성명","소속","직급","사번","서명","createdAt")
   SELECT $1, x.n, x.name, x.org, x.job, '', '', NOW()::TEXT FROM jsonb_to_recordset($2::jsonb) AS x(n INTEGER, name TEXT, org TEXT, job TEXT)`,
  [eduId, JSON.stringify(list)]);
// 화면이 보낸 참석자 목록 정리. 안 보냈으면 null(명단을 건드리지 않음)
const eduAttendeeList = (b) => (Array.isArray(b.attendees) ? b.attendees.slice(0, 500).map((a, i) => ({
  n: parseInt(a && a['번호']) || i + 1, name: String((a && a['성명']) || '').trim(), org: String((a && a['소속']) || ''), job: String((a && a['직급']) || ''),
})).filter(a => a.name) : null);
const FIELD_DEL_MSG = '이 자료는 시스템 관리자와 그 사업장 담당자만 지울 수 있습니다.';
const FIELD_EDIT_MSG = '담당하는 사업장의 자료만 고칠 수 있습니다.';
const isReadOnlyRole = (req) => ['viewer', 'exec'].includes(roleOf(req));

async function onlyVisibleSites(req, rows) {
  if (['admin', 'safety', 'hs_chief', 'edu'].includes(roleOf(req))) return rows;
  const vis = await editableSiteIds(req);
  return rows.filter(x => vis.has(String(x.siteId)));
}

// ── Compliance Submissions (이행사항 제출) ──
app.get('/api/compliance-submissions', async (req, res) => {
  try {
    const { period } = req.query;
    const sql = period
      ? `SELECT * FROM compliance_submissions WHERE period=$1 ORDER BY "createdAt" DESC`
      : `SELECT * FROM compliance_submissions ORDER BY "createdAt" DESC`;
    const result = period
      ? await pool.query(sql, [period])
      : await pool.query(sql);
    res.json({ submissions: await onlyVisibleSites(req, result.rows) });
  } catch (e) {
    console.error('GET /api/compliance-submissions 오류:', e);
    res.status(500).json({ error: '제출 내역을 불러오지 못했습니다.' });
  }
});

app.post('/api/compliance-submissions', async (req, res) => {
  try {
    const {
      siteId, itemKey, itemLabel, period,
      submitterUserId, submitterName, fileName, fileUrl, note, status,
    } = req.body;
    if (!siteId || !itemKey) {
      return res.status(400).json({ error: '사업장과 이행항목이 필요합니다.' });
    }
    // 같은 칸에 다시 올리면 앞의 제출을 덮어쓰므로 담당하는 사업장만 받는다
    if (deny(!isReadOnlyRole(req) && (await fieldDocAccess(req)).siteEdit({ siteId }), res, FIELD_EDIT_MSG)) return;
    // UPSERT — (siteId, itemKey, period) 동일하면 UPDATE
    const result = await pool.query(
      `INSERT INTO compliance_submissions
        ("siteId", "itemKey", "itemLabel", status, "submittedAt", "submitterUserId", "submitterName",
         "fileName", "fileUrl", note, period, "createdAt", "updatedAt")
       VALUES ($1,$2,$3,$4,NOW()::TEXT,$5,$6,$7,$8,$9,$10,NOW()::TEXT,NOW()::TEXT)
       ON CONFLICT ("siteId", "itemKey", period) DO UPDATE SET
         "itemLabel" = EXCLUDED."itemLabel",
         status = EXCLUDED.status,
         "submittedAt" = NOW()::TEXT,
         "submitterUserId" = EXCLUDED."submitterUserId",
         "submitterName" = EXCLUDED."submitterName",
         "fileName" = COALESCE(NULLIF(EXCLUDED."fileName", ''), compliance_submissions."fileName"),
         "fileUrl" = COALESCE(NULLIF(EXCLUDED."fileUrl", ''), compliance_submissions."fileUrl"),
         note = EXCLUDED.note,
         "updatedAt" = NOW()::TEXT
       RETURNING *`,
      [siteId, itemKey, itemLabel||'', status||'submitted',
       submitterUserId||null, submitterName||'', fileName||'', fileUrl||'', note||'', period||'']
    );
    res.json({ success: true, submission: result.rows[0] });
  } catch (e) {
    console.error('POST /api/compliance-submissions 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/compliance-submissions/:id', async (req, res) => {
  try {
    const cur = await pool.query('SELECT "siteId" FROM compliance_submissions WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '제출 내역을 찾을 수 없습니다.' });
    if (deny((await fieldDocAccess(req)).del(cur.rows[0]), res, FIELD_DEL_MSG)) return;
    const result = await pool.query(
      'DELETE FROM compliance_submissions WHERE id=$1 RETURNING id', [req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '제출 내역을 찾을 수 없습니다.' });
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/compliance-submissions 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── Worker Feedback (종사자 의견 청취) ──
// 익명 의견은 누가 냈는지 알 수 있는 계정 번호를 화면으로 보내지 않는다
const hideReporter = (r) => (r && r.isAnonymous ? { ...r, reporterName: '익명', submitterUserId: null } : r);
app.get('/api/worker-feedback', async (req, res) => {
  if (deny(isAdminLevel(req), res, '종사자 의견은 관리자·안전관리자만 볼 수 있습니다.')) return;
  try {
    const result = await pool.query(
      `SELECT wf.*, hq.name AS "hqName", hq.code AS "hqCode"
       FROM worker_feedback wf
       LEFT JOIN hq ON hq.id = wf."hqId"
       ORDER BY wf."createdAt" DESC`
    );
    res.json({ feedback: result.rows.map(hideReporter) });
  } catch (e) {
    console.error('GET /api/worker-feedback 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/worker-feedback', async (req, res) => {
  try {
    const {
      privacyAgreed, hqId, siteName, reporterName, isAnonymous,
      category, detail, improvementSuggestion,
    } = req.body;
    // 필수 검증
    if (!privacyAgreed) return res.status(400).json({ error: '개인정보 수집·이용에 동의해주세요.' });
    if (!hqId) return res.status(400).json({ error: '소속 구분을 선택해주세요.' });
    if (!siteName || !String(siteName).trim()) return res.status(400).json({ error: '부서명 또는 사업장명을 입력해주세요.' });
    if (!category) return res.status(400).json({ error: '제안 내용 유형을 선택해주세요.' });
    if (!detail || !String(detail).trim()) return res.status(400).json({ error: '상세 내용을 입력해주세요.' });
    if (!isAnonymous && (!reporterName || !String(reporterName).trim())) {
      return res.status(400).json({ error: '제보자 성함을 입력하거나 익명을 선택해주세요.' });
    }
    const result = await pool.query(
      `INSERT INTO worker_feedback
       ("privacyAgreed", "hqId", "siteName", "reporterName", "isAnonymous",
        category, detail, "improvementSuggestion", "submitterUserId", status, "createdAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'new',NOW()::TEXT) RETURNING *`,
      [
        !!privacyAgreed, hqId || null, siteName || '',
        isAnonymous ? '익명' : (reporterName || ''),
        !!isAnonymous, category || '', detail || '',
        improvementSuggestion || '', isAnonymous ? null : ((req.session && req.session.uid) || null),   // 익명이면 계정 번호를 남기지 않는다
      ]
    );
    res.json({ success: true, feedback: result.rows[0] });
  } catch (e) {
    console.error('POST /api/worker-feedback 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/worker-feedback/:id', async (req, res) => {
  if (deny(isAdminLevel(req), res, '종사자 의견 회신은 관리자·안전관리자만 할 수 있습니다.')) return;
  try {
    const { status, response } = req.body;
    const result = await pool.query(
      `UPDATE worker_feedback SET status=$1, response=$2, "respondedAt"=NOW()::TEXT
       WHERE id=$3 RETURNING *`,
      [status || 'reviewing', response || '', req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '의견을 찾을 수 없습니다.' });
    res.json({ success: true, feedback: hideReporter(result.rows[0]) });
  } catch (e) {
    console.error('PUT /api/worker-feedback 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/worker-feedback/:id', async (req, res) => {
  // 현장에 대한 의견을 그 현장 담당자가 지우지 못하게 시스템 관리자만
  if (deny(roleOf(req) === 'admin', res, '종사자 의견은 시스템 관리자만 지울 수 있습니다.')) return;
  try {
    const result = await pool.query('DELETE FROM worker_feedback WHERE id=$1 RETURNING id', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ error: '의견을 찾을 수 없습니다.' });
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/worker-feedback 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 안전보건교육 일지 ──
app.get('/api/edu-logs', async (req, res) => {
  try {
    if (req.query.count) {   // 법령 점검 화면의 교육 건수용: 그 화면에서 볼 수 있는 사업장의 종류·날짜만(내용과 사람 이름은 보내지 않음)
      const ids = ['admin', 'safety', 'hs_chief', 'edu'].includes(roleOf(req)) ? null : (await visibleSitesFor(req)).rows.map(s => Number(s.id));
      const c = await pool.query(`SELECT "교육종류","사업장명","교육일자" FROM education_logs ${ids ? 'WHERE "siteId" = ANY($1::int[])' : ''}`, ids ? [ids] : []);
      return res.json({ logs: c.rows });
    }
    const result = await pool.query('SELECT * FROM education_logs ORDER BY "교육일자" DESC, id DESC');
    const canView = await siteDocViewer(req);
    const acc = await fieldDocAccess(req, { edu: true });
    res.json({ logs: result.rows.filter(canView).map(r => ({ ...r, canEdit: acc.edit(r), canDelete: acc.del(r) })) });
  } catch (e) {
    console.error('GET /api/edu-logs 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/edu-logs', async (req, res) => {
  if (deny(!isReadOnlyRole(req), res, '열람 전용 계정은 작성할 수 없습니다.')) return;
  try {
    const b = req.body || {};
    const { siteId, ok } = await eduSiteFor(req, b['사업장명']);
    if (deny(ok, res, EDU_SITE_MSG)) return;
    const result = await pool.query(
      `INSERT INTO education_logs (
        "교육종류","사업장명","교육일자","시작시간","종료시간","교육시간","교육장소",
        "강사명","강사직책","교육방법","교육내용","교육교재",
        "대상자수_계","대상자수_남","대상자수_여",
        "실시자수_계","실시자수_남","실시자수_여",
        "미실시사유","특이사항","담당서명","검토서명","승인서명","작성자","작성일","추가교육내용","실시사유","authorId","siteId","createdAt"
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,NOW()::TEXT
      ) RETURNING *`,
      [
        b['교육종류'] || '', b['사업장명'] || '', b['교육일자'] || '', b['시작시간'] || '', b['종료시간'] || '',
        b['교육시간'] || '', b['교육장소'] || '',
        b['강사명'] || '', b['강사직책'] || '', b['교육방법'] || '', b['교육내용'] || '', b['교육교재'] || '',
        parseInt(b['대상자수_계']) || 0, parseInt(b['대상자수_남']) || 0, parseInt(b['대상자수_여']) || 0,
        parseInt(b['실시자수_계']) || 0, parseInt(b['실시자수_남']) || 0, parseInt(b['실시자수_여']) || 0,
        b['미실시사유'] || '', b['특이사항'] || '',
        b['담당서명'] || '', b['검토서명'] || '', b['승인서명'] || '',
        b['작성자'] || '', b['작성일'] || new Date().toISOString(),
        b['추가교육내용'] || '', b['실시사유'] || '', parseInt(req.session && req.session.uid) || null, siteId,
      ]
    );
    const people = eduAttendeeList(b);
    if (people && people.length) {
      try { await saveEduAttendees(result.rows[0].id, people); }
      catch (e) { await pool.query('DELETE FROM education_logs WHERE id=$1', [result.rows[0].id]); throw e; }   // 절반만 저장된 일지를 남기지 않는다
    }
    res.json({ success: true, log: result.rows[0], 'EducationLog': result.rows[0] });
  } catch (e) {
    console.error('POST /api/edu-logs 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/edu-logs/:id', async (req, res) => {
  try {
    const b = req.body || {};
    const cur = await pool.query('SELECT "사업장명","작성자","authorId","siteId" FROM education_logs WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '교육일지를 찾을 수 없습니다.' });
    const acc = await fieldDocAccess(req, { edu: true });
    if (deny(acc.edit(cur.rows[0]), res, FIELD_EDIT_MSG)) return;
    const old = cur.rows[0];
    let siteId = old.siteId;
    if (nmKey(b['사업장명']) !== nmKey(old['사업장명']) || !old.siteId) {
      const to = await eduSiteFor(req, b['사업장명']);
      siteId = to.siteId;   // 맡은 곳이 아니면 null: 이름이 그대로인 옛 일지는 연결하지 않고 내용만 저장
      const renamed = nmKey(b['사업장명']) !== nmKey(old['사업장명']);
      if (renamed && deny(to.ok, res, '담당하지 않는 사업장으로는 바꿀 수 없습니다.')) return;
      if (String(siteId || '') !== String(old.siteId || '')) {
        // 사업장을 바꾼 뒤 지우는 길을 막는다: 원래 사업장의 담당자여야 하고, 옮길 곳도 내가 맡은 곳이거나 등록 안 된 이름이어야 한다
        if ((old.siteId || renamed) && deny(acc.del(old), res, '교육일지의 사업장은 시스템 관리자, 교육 담당, 그 사업장 담당자만 바꿀 수 있습니다.')) return;
      }
    }
    const people = eduAttendeeList(b);
    if (people && !people.length && !acc.del(old) && (await pool.query('SELECT 1 FROM education_attendees WHERE "educationId"=$1 LIMIT 1', [req.params.id])).rowCount) {
      return res.status(403).json({ error: '참석자 명단을 모두 비우는 것은 시스템 관리자, 교육 담당, 그 사업장 담당자만 할 수 있습니다.' });
    }
    const result = await pool.query(
      `UPDATE education_logs SET
         "교육종류"=$1, "사업장명"=$2, "교육일자"=$3, "시작시간"=$4, "종료시간"=$5,
         "교육시간"=$6, "교육장소"=$7,
         "강사명"=$8, "강사직책"=$9, "교육방법"=$10, "교육내용"=$11, "교육교재"=$12,
         "대상자수_계"=$13, "대상자수_남"=$14, "대상자수_여"=$15,
         "실시자수_계"=$16, "실시자수_남"=$17, "실시자수_여"=$18,
         "미실시사유"=$19, "특이사항"=$20,
         "담당서명"=$21, "검토서명"=$22, "승인서명"=$23,
         "추가교육내용"=$24, "실시사유"=$25, "siteId"=$27
       WHERE id=$26 RETURNING *`,
      [
        b['교육종류'] || '', b['사업장명'] || '', b['교육일자'] || '', b['시작시간'] || '', b['종료시간'] || '',
        b['교육시간'] || '', b['교육장소'] || '',
        b['강사명'] || '', b['강사직책'] || '', b['교육방법'] || '', b['교육내용'] || '', b['교육교재'] || '',
        parseInt(b['대상자수_계']) || 0, parseInt(b['대상자수_남']) || 0, parseInt(b['대상자수_여']) || 0,
        parseInt(b['실시자수_계']) || 0, parseInt(b['실시자수_남']) || 0, parseInt(b['실시자수_여']) || 0,
        b['미실시사유'] || '', b['특이사항'] || '',
        b['담당서명'] || '', b['검토서명'] || '', b['승인서명'] || '',
        b['추가교육내용'] || '', b['실시사유'] || '',
        req.params.id, siteId,
      ]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '교육일지를 찾을 수 없습니다.' });
    if (people) await saveEduAttendees(req.params.id, people);
    res.json({ success: true, log: result.rows[0] });
  } catch (e) {
    console.error('PUT /api/edu-logs 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/edu-logs/:id', async (req, res) => {
  try {
    const cur = await pool.query('SELECT "사업장명","작성자","authorId","siteId" FROM education_logs WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '교육일지를 찾을 수 없습니다.' });
    if (deny((await fieldDocAccess(req, { edu: true })).del(cur.rows[0]), res, '교육일지는 시스템 관리자, 교육 담당, 그 사업장 담당자만 지울 수 있습니다.')) return;
    // CASCADE로 참석자도 함께 삭제됨 (FK ON DELETE CASCADE)
    const result = await pool.query('DELETE FROM education_logs WHERE id=$1 RETURNING id', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ error: '교육일지를 찾을 수 없습니다.' });
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/edu-logs 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 교육 참석자 명단 ──
app.get('/api/edu-attendees', async (req, res) => {
  try {
    const eduId = req.query.educationId;
    if (eduId && !/^\d+$/.test(String(eduId))) return res.json({ attendees: [] });
    const logs = await pool.query(`SELECT id, "작성자", "authorId", "siteId" FROM education_logs ${eduId ? 'WHERE id=$1' : ''}`, eduId ? [eduId] : []);
    const canView = await siteDocViewer(req);
    if (eduId && logs.rowCount && deny(canView(logs.rows[0]), res, '본인이 작성했거나 담당하는 사업장의 교육일지만 볼 수 있습니다.')) return;
    const result = await pool.query('SELECT * FROM education_attendees WHERE "educationId" = ANY($1::int[]) ORDER BY "educationId", "번호", id', [logs.rows.filter(canView).map(r => r.id)]);
    res.json({ attendees: result.rows });
  } catch (e) {
    console.error('GET /api/edu-attendees 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// 참석자 명단은 교육일지의 일부라 그 일지를 고칠 수 있는 사람만 넣고, 통째로 지우는 것은 일지를 지울 수 있는 사람만 한다
//   (화면은 일지를 저장할 때 명단을 함께 보낸다. 이 두 주소는 예전 화면이 열려 있는 사람을 위해 남겨 둠)
async function eduLogEditable(req, res, eduId, del) {
  const cur = /^\d+$/.test(String(eduId || '')) ? await pool.query('SELECT "사업장명","작성자","authorId","siteId" FROM education_logs WHERE id=$1', [eduId]) : { rowCount: 0 };
  if (!cur.rowCount) { res.status(404).json({ error: '교육일지를 찾을 수 없습니다.' }); return false; }
  const acc = await fieldDocAccess(req, { edu: true });
  return !deny(del ? acc.del(cur.rows[0]) : acc.edit(cur.rows[0]), res, del ? FIELD_DEL_MSG : FIELD_EDIT_MSG);
}
app.post('/api/edu-attendees', async (req, res) => {
  try {
    const b = req.body || {};
    if (!(await eduLogEditable(req, res, b.educationId))) return;
    const result = await pool.query(
      `INSERT INTO education_attendees ("educationId","번호","성명","소속","직급","사번","서명","createdAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW()::TEXT) RETURNING *`,
      [
        b.educationId || null,
        parseInt(b['번호']) || 0,
        b['성명'] || '', b['소속'] || '', b['직급'] || '', b['사번'] || '', b['서명'] || '',
      ]
    );
    res.json({ success: true, attendee: result.rows[0] });
  } catch (e) {
    console.error('POST /api/edu-attendees 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// 특정 교육의 참석자 전체 삭제 — 수정 시 재저장 패턴용
app.delete('/api/edu-attendees', async (req, res) => {
  try {
    const eduId = req.query.educationId;
    if (!eduId) return res.status(400).json({ error: 'educationId 쿼리 파라미터 필요' });
    if (!(await eduLogEditable(req, res, eduId, true))) return;
    const result = await pool.query('DELETE FROM education_attendees WHERE "educationId"=$1', [eduId]);
    res.json({ success: true, deleted: result.rowCount });
  } catch (e) {
    console.error('DELETE /api/edu-attendees 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 안전보건교육 종류 마스터 (관리자 가감) ──
// ?includeHidden=true → 숨김 항목 포함 (관리 화면용)
// 기본은 visible만 반환 (드롭다운/필터용)
app.get('/api/edu-types', async (req, res) => {
  try {
    const includeHidden = req.query.includeHidden === 'true';
    const sql = includeHidden
      ? 'SELECT * FROM education_types ORDER BY "sortOrder", id'
      : 'SELECT * FROM education_types WHERE COALESCE(hidden, false) = false ORDER BY "sortOrder", id';
    const result = await pool.query(sql);
    res.json({ types: result.rows });
  } catch (e) {
    console.error('GET /api/edu-types 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/edu-types', async (req, res) => {
  if (deny(isEduAdmin(req), res, '교육종류 설정은 관리자·안전관리자·교육 담당만 가능합니다.')) return;
  try {
    const { id, label, hours, content, sortOrder } = req.body || {};
    if (!id || !String(id).trim()) return res.status(400).json({ error: 'id를 입력해주세요.' });
    if (!label || !String(label).trim()) return res.status(400).json({ error: '교육명을 입력해주세요.' });
    const dup = await pool.query('SELECT id FROM education_types WHERE id=$1', [id]);
    if (dup.rowCount > 0) return res.status(409).json({ error: `이미 존재하는 ID입니다: ${id}` });
    const result = await pool.query(
      `INSERT INTO education_types (id, label, hours, content, "sortOrder", "updatedAt")
       VALUES ($1,$2,$3,$4,$5,NOW()::TEXT) RETURNING *`,
      [id, label, hours || '', content || '', parseInt(sortOrder) || 999]
    );
    res.json({ success: true, type: result.rows[0] });
  } catch (e) {
    console.error('POST /api/edu-types 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/edu-types/:id', async (req, res) => {
  if (deny(isEduAdmin(req), res, '교육종류 설정은 관리자·안전관리자·교육 담당만 가능합니다.')) return;
  try {
    // 부분 업데이트 지원 — body에 들어온 필드만 갱신
    const b = req.body || {};
    // 현재 행 조회
    const cur = await pool.query('SELECT * FROM education_types WHERE id=$1', [req.params.id]);
    if (cur.rowCount === 0) return res.status(404).json({ error: '교육종류를 찾을 수 없습니다.' });
    const row = cur.rows[0];
    const next = {
      label:     b.label     !== undefined ? String(b.label)   : row.label,
      hours:     b.hours     !== undefined ? String(b.hours)   : row.hours,
      content:   b.content   !== undefined ? String(b.content) : row.content,
      sortOrder: b.sortOrder !== undefined ? (parseInt(b.sortOrder) || 999) : row.sortOrder,
      hidden:    b.hidden    !== undefined ? !!b.hidden : (row.hidden || false),
    };
    const result = await pool.query(
      `UPDATE education_types SET label=$1, hours=$2, content=$3, "sortOrder"=$4, hidden=$5, "updatedAt"=NOW()::TEXT
       WHERE id=$6 RETURNING *`,
      [next.label, next.hours, next.content, next.sortOrder, next.hidden, req.params.id]
    );
    res.json({ success: true, type: result.rows[0] });
  } catch (e) {
    console.error('PUT /api/edu-types 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/edu-types/:id', async (req, res) => {
  if (deny(isEduAdmin(req), res, '교육종류 삭제는 관리자·안전관리자·교육 담당만 가능합니다.')) return;
  try {
    const result = await pool.query('DELETE FROM education_types WHERE id=$1 RETURNING id', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ error: '교육종류를 찾을 수 없습니다.' });
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/edu-types 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 이 계정이 볼 수 있는 사업장 (서버 기준) ──
//   GET /api/sites 와 위험성평가 저장소(/api/risk-store)가 **같은 기준**을 쓰도록 함수로 뺐다.
//   두 곳에 규칙을 따로 적어 두면 한쪽만 고쳐져 범위가 어긋난다.
async function visibleSitesFor(req) {
  let result = await pool.query('SELECT * FROM sites ORDER BY "hqId" NULLS LAST, id');
  // 현장대리인·사업 담당자는 계정에 지정된 사업장만, 팀원(지원부서)은 노무지원·인사·총무·회계팀이면 전체,
  //   그 외 팀원은 지정된 사업장만(없으면 없음). 다른 사업장 정보가 브라우저로 전달되지 않게 서버에서 거름.
  const r0 = roleOf(req);
  if (await isSiteViewOnly(req)) return { rows: result.rows, hqSiteIds: null };   // 채용팀·IT사업본부: 목록은 전부 보기만
  // 본부 전체 현황(홈 화면 본부 박스)용 — 사업장 id만 모아둠. 이름·주소 등 다른 팀 정보는 보내지 않음.
  let hqSiteIds = null;
  // 팀장(manager)은 '우리 팀 사업장'만. 팀은 부서 글자의 '○○팀' 조각으로 구분한다(예: "CRM사업본부 / 3팀").
  //   우리 팀 = 같은 본부 + 같은 팀 이름. 그 팀원들이 담당자로 적힌 사업장 + 팀원 계정에 지정된 사업장.
  //   담당자가 비어 있는 사업장은 누구 것인지 알 수 없으므로 같은 본부면 보이게 둔다.
  //   부서에 팀 이름이 없으면 예전처럼 본부 전체를 본다.
  if (r0 === 'manager') {
    try {
      // ⚠ team 을 빠뜨리면 teamOf(me) 가 늘 빈 값이 되어 팀 거르기가 통째로 꺼진다
      //   (그래서 팀장에게 다른 팀 사업장·담당자가 전부 보였다. 2026-12-22 수정)
      const me = (await pool.query('SELECT dept, team, "hqId", "siteIds" FROM users WHERE id=$1',
        [req.session && req.session.uid])).rows[0] || {};
      // 팀 이름: 계정의 '팀' 칸을 먼저 보고, 비어 있으면 부서 글자에서 '○○팀' 조각을 찾음
      const teamOf = (u) => {
        const t = String((u && u.team) || '').trim();
        if (t) return t.replace(/\s/g, '');
        const part = String((u && u.dept) || '').split(/[\/·|,]/).map(x => x.trim()).find(x => /팀$/.test(x));
        return part ? part.replace(/\s/g, '') : '';
      };
      const myTeam = teamOf(me);
      if (myTeam && me.hqId != null) {
        // 본부 박스에 '본부 전체' 숫자를 띄우기 위해 id만 추려 보냄
        hqSiteIds = {};
        for (const r of result.rows) {
          if (r.hqId == null) continue;
          const k = String(r.hqId);
          if (!hqSiteIds[k]) hqSiteIds[k] = [];
          hqSiteIds[k].push(r.id);
        }
        const nm = (v) => String(v || '').replace(/\s/g, '');
        const mates = (await pool.query('SELECT name, dept, team, "siteIds" FROM users WHERE "hqId"=$1 AND role NOT IN (\'site_manager\',\'site_staff\') AND COALESCE(status,\'active\') <> \'pending\'', [me.hqId])).rows   // 현장 계정은 팀원이 아님(이름·팀을 아무나 적을 수 있음)
          .filter(u => sameTeam(teamOf(u), myTeam));   // 운영4팀 = CRM4팀(같은 본부 안)
        const names = new Set(mates.map(u => nm(u.name)).filter(Boolean));
        // 안전장치: 같은 본부에 같은 팀인 사람이 2명 미만이면(= 팀원들 '팀' 칸이 아직 비어 있음)
        //   거르지 않고 예전처럼 본부 전체를 보여준다. 안 그러면 팀장 화면이 거의 빈 목록이 된다.
        //   (CLAUDE.md 에 적혀 있던 규칙인데 코드에 없었다. 2026-12-22 실제로 구현)
        // 소유자 지시: 팀이 지정된 팀장은 **팀원이 아직 없어도 팀 단위로 자른다**.
        //   (팀원 수가 적으면 본부 전체를 보여주던 안전장치는 넣지 않는다. 소유자가 두 번 지적한 증상이 그것이다.)
        //   이렇게 해도 팀장 본인이 담당자로 적힌 사업장 + 계정에 지정된 사업장 + 담당자가 비어 있는 사업장은
        //   그대로 보이므로 화면이 통째로 비지는 않는다.
        const ids = new Set(String(me.siteIds || '').split(',').map(x => x.trim()).filter(Boolean));
        for (const u of mates) {
          for (const x of String(u.siteIds || '').split(',').map(y => y.trim()).filter(Boolean)) ids.add(x);
        }
        result = { rows: result.rows.filter(r => {
          if (String(r.hqId || '') !== String(me.hqId)) return true;   // 다른 본부는 아래 본부 단위 거르기가 막음
          if (ids.has(String(r.id))) return true;
          const mg = String(r.manager || '').split(/[,·\/]/).map(nm).filter(Boolean);
          if (!mg.length) return true;                                  // 담당자 없는 사업장
          return mg.some(n => names.has(n));
        }) };
      }
    } catch (e) { console.error('팀장 팀 단위 사업장 거르기 실패:', e); throw e; }   // 못 거르면 더 보여주지 않고 실패로 돌린다
  }
  // ── 본부 단위로 보는 역할: 팀 공용(team)·열람 전용(viewer)·임원(exec)·대표자(ceo) ──
  //   화면(data.js WV_siteScope)과 같은 결론을 서버에서도 내야 한다.
  //   예전에는 이 역할들에 서버 분기가 없어 **전 사업장이 그대로 내려갔다**(화면에서만 가렸다).
  //   · ceo: 윌앤비전 대표이사(이화택)만 전사, 나머지 대표자는 자기 본부
  //   · exec: extraHqIds 에 '*' 가 있으면 윌앤비전 전체(계열사 제외), 아니면 자기 본부
  //   · team·viewer: 자기 본부
  //   본부가 지정되지 않은 계정은 0건(화면도 어차피 0건으로 보여준다).
  if (['team', 'viewer', 'exec', 'ceo', 'manager'].includes(r0)) {
    try {
      const me = (await pool.query('SELECT name, "hqId", "extraHqIds" FROM users WHERE id=$1',
        [req.session && req.session.uid])).rows[0] || {};
      const extras = String(me.extraHqIds || '').split(',').map(x => x.trim()).filter(Boolean);
      let scope = 'hq';
      if (r0 === 'ceo') scope = /이화택/.test(String(me.name || '')) ? 'all' : 'hq';
      else if (r0 === 'exec') scope = extras.includes('*') ? 'wv' : 'hq';
      if (scope !== 'all') {
        // 본부가 지정되지 않은 계정은 화면도 0건으로 보여준다(app.jsx _accessibleHQIds). 서버만 열어두면
        // 주소를 직접 치는 것으로 전사 명단이 나가므로 서버도 0건으로 맞춘다. (wv 는 본부와 무관하게 적용)
        if (scope !== 'wv' && me.hqId == null) return { rows: [], hqSiteIds };
        const hqRows = (await pool.query('SELECT id, name FROM hq')).rows;
        const nameOf = (h) => String((h && h.name) || '').replace(/\s/g, '');
        let allow;
        if (scope === 'wv') {
          // 윌앤비전 본사·지사만(계열사 제외)
          allow = new Set(hqRows.filter(h => /^윌앤비전/.test(String(h.name || '').trim())).map(h => String(h.id)));
        } else {
          allow = new Set([String(me.hqId), ...extras.filter(x => /^\d+$/.test(x))]);
          // 물류사업본부 ↔ KBCI 는 같은 조직이라 함께 본다
          const linked = hqRows.filter(h => /물류|KBCI/i.test(nameOf(h))).map(h => String(h.id));
          if (linked.some(id => allow.has(id))) linked.forEach(id => allow.add(id));
        }
        result = { rows: result.rows.filter(r => allow.has(String(r.hqId))) };
      }
    } catch (e) { console.error('본부 단위 사업장 거르기 실패:', e); throw e; }
  }
  if (isSiteAgent(req) || r0 === 'biz_manager' || r0 === 'staff') {
    let mine = [], dept = '', myName = '';
    try {
      const u = await pool.query('SELECT "siteIds", dept, team, name FROM users WHERE id=$1', [req.session && req.session.uid]);
      mine = String((u.rows[0] && u.rows[0].siteIds) || '').split(',').map(x => x.trim()).filter(Boolean);
      dept = deptTeamText(u.rows[0]);   // 부서와 팀을 함께 봐야 인사팀 등의 권한이 유지된다
      myName = String((u.rows[0] && u.rows[0].name) || '').replace(/\s/g, '');
    } catch (e) { console.error('담당 사업장 조회 실패:', e); throw e; }
    if (!(r0 === 'staff' && SUPPORT_SITE_DEPT_RE.test(dept))) {
      // 계정에 지정된 사업장 + 사업장 '담당자' 칸에 본인 이름이 적힌 곳
      const isMine = (r) => {
        if (mine.includes(String(r.id))) return true;
        if (!myName || isSiteAgent(req)) return false;   // 현장 계정은 지정된 사업장만. 이름은 만드는 사람이 정하므로 믿지 않는다
        return String(r.manager || '').split(/[,·\/]/).map(x => x.replace(/\s/g, '')).includes(myName);
      };
      result = { rows: result.rows.filter(isMine) };
    }
  }
  // 모르는 역할(오타·새로 만든 역할)은 전 사업장이 아니라 0건으로 둔다.
  //   그러지 않으면 역할을 하나 추가하는 것만으로 전사 사업장이 내려간다.
  const KNOWN_ROLES = ['admin', 'safety', 'hs_chief', 'ceo', 'exec', 'team', 'manager',
                       'biz_manager', 'staff', 'site_manager', 'site_staff', 'edu', 'viewer'];
  if (!KNOWN_ROLES.includes(r0)) return { rows: [], hqSiteIds };
  return { rows: result.rows, hqSiteIds };
}

// ── Sites ──
app.get('/api/sites', async (req, res) => {
  let scoped;
  try { scoped = await visibleSitesFor(req); }
  catch (e) { return res.status(500).json({ error: '사업장 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' }); }
  const { rows, hqSiteIds } = scoped;
  // 사업장 고르는 칸의 묶음 제목('CRM3팀 담당 사업장')에 쓸 팀 이름. 못 구해도 목록은 그대로 보낸다(본부별로 묶임).
  let result = { rows };
  try {
    const { bySite, hqs, sameHq } = await siteTeams(rows);
    const me = (await pool.query('SELECT dept, team, "hqId" FROM users WHERE id=$1', [req.session && req.session.uid])).rows[0] || {};
    const hqName = (id) => (hqs.find(h => String(h.id) === String(id)) || {}).name || '';
    const mine = teamOfUser(me), personal = ['biz_manager', 'staff'].includes(roleOf(req));
    result = { rows: rows.map(s => {
      const t = bySite.get(String(s.id));
      const own = !!mine && sameHq(me.hqId, s.hqId) && (personal || !!(t && sameTeam(t.name, mine)));   // 개인 계정은 자기 담당이므로 자기 팀 이름으로
      return { ...s, teamName: own ? teamLabel(hqName(me.hqId), mine) : teamLabel(hqName(s.hqId), t && t.name), teamMine: own, teamUnknown: !own && !t && !isSoloCompany(hqName(s.hqId)) };
    }) };
  } catch (e) { console.error('사업장 팀 이름:', e.message); }
  try {
    const counts = await staffCounts(kstYear());
    // 보기만 하는 부서(채용팀·IT사업본부)에게는 담당 밖 사업장의 인원을 보내지 않는다
    const ok = new Set((await onlyVisibleSites(req, result.rows.map(s => ({ siteId: s.id })))).map(x => x.siteId));
    result.rows = result.rows.map(s => { if (!ok.has(s.id)) return s; const c = counts.get(String(s.id)) || {}; return { ...s, staffCount: c.staff ?? null, headcount: c.head ?? null }; });
  } catch (e) { console.error('사업장 근무 인원:', e.message); }
  // 최근(2024~) 급여기초 가져오기의 '실제 신규 등록 수'(마이그레이션 실행 시 기록된 값)
  let recentImport = null;
  try {
    const r = await pool.query("SELECT value FROM app_settings WHERE key='site_import_recent_result'");
    if (r.rowCount) recentImport = JSON.parse(r.rows[0].value);
  } catch (_) {}
  res.json({ sites: result.rows, recentImport, hqSiteIds });
});

// ── 사업장 ↔ 담당 직원 siteIds 동기화 헬퍼 ──
// 사업장 저장 시 호출. 해당 site id를:
//   - assigneeIds에 포함된 user의 siteIds(CSV)에 추가
//   - 그 외 user의 siteIds에서는 제거 (수정 시 옛 담당자 해제)
// ── 사업장 '담당자' 이름 → 그 직원 계정의 담당 사업장(siteIds) 자동 연결 ──
//   사업장 정보에서 담당자 이름을 저장하면, 같은 본부에 같은 이름을 가진 계정에 그 사업장을 붙여준다.
//   담당자가 바뀌면 전 담당자에게서는 뗀다(이름이 바뀐 경우에만 — 손으로 지정해 둔 다른 사업장은 건드리지 않음).
//   대상 역할: 사업 담당자·팀원 (이 두 역할만 '지정된 사업장'으로 화면이 정해지기 때문).
const MGR_LINK_ROLES = ['biz_manager', 'staff'];
const mgrNorm = (v) => String(v || '').replace(/\s/g, '');
const mgrNames = (v) => String(v || '').split(/[,·\/]/).map(mgrNorm).filter(Boolean);

async function syncManagerSiteLinks(pairs) {
  // pairs: [{ id, oldManager, newManager, hqId }]
  const todo = (pairs || []).filter(p => p && p.id != null &&
    mgrNames(p.oldManager).join('|') !== mgrNames(p.newManager).join('|'));
  if (!todo.length) return { added: 0, removed: 0 };
  const users = (await pool.query(
    `SELECT id, name, "hqId", "siteIds" FROM users WHERE role = ANY($1::text[])`, [MGR_LINK_ROLES])).rows;
  if (!users.length) return { added: 0, removed: 0 };
  // 계정별 현재 사업장 집합
  const cur = new Map();
  for (const u of users) {
    cur.set(u.id, new Set(String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean)));
  }
  let added = 0, removed = 0;
  const touched = new Set();
  for (const p of todo) {
    const sid = String(p.id);
    const oldN = mgrNames(p.oldManager), newN = mgrNames(p.newManager);
    const gone = oldN.filter(n => !newN.includes(n));
    for (const u of users) {
      // 본부가 지정된 계정은 같은 본부 사업장만 연결
      if (p.hqId != null && u.hqId != null && String(u.hqId) !== String(p.hqId)) continue;
      const n = mgrNorm(u.name);
      if (!n) continue;
      const set = cur.get(u.id);
      if (newN.includes(n)) {
        if (!set.has(sid)) { set.add(sid); added++; touched.add(u.id); }
      } else if (gone.includes(n)) {
        if (set.has(sid)) { set.delete(sid); removed++; touched.add(u.id); }
      }
    }
  }
  for (const uid of touched) {
    const list = Array.from(cur.get(uid));
    await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [list.join(',') || null, uid]);
  }
  return { added, removed, users: touched.size };
}

//   담당 '직원'만 붙이고 뗀다. 현장 계정은 화면 후보에도 없으므로 건드리지 않는다(예전에는 담당 직원을 고르면 현장 계정이 떼일 수 있었다).
//   관리자급이 아니면 그 사업장과 같은 본부(물류·KBCI 는 함께)의 담당 역할만. 현장 계정이 저장하면 아무것도 바꾸지 않는다.
async function syncSiteAssignees(req, siteId, assigneeIds, hqId, prevHqId) {   // prevHqId: 본부를 옮길 때 옛 본부 직원도 떼기 위함
  if (isSiteAgent(req)) return;
  const adm = isAdminLevel(req);
  const hqs = new Set([String(hqId || ''), String(prevHqId || '')].filter(Boolean));
  if (!adm) {
    const linked = (await pool.query('SELECT id, name FROM hq')).rows.filter(h => /물류|KBCI/i.test(String(h.name || '').replace(/\s/g, ''))).map(h => String(h.id));
    if (linked.some(x => hqs.has(x))) linked.forEach(x => hqs.add(x));
  }
  const sid = String(siteId);
  const wantIds = (assigneeIds || []).map(String);

  // 모든 사용자 중 (1) siteIds에 sid 가진 자 + (2) 새 담당자 후보
  const allUsers = await pool.query('SELECT id, role, "hqId", "siteIds" FROM users');
  for (const u of allUsers.rows) {
    if (['site_manager', 'site_staff'].includes(u.role)) continue;
    if (!adm && !(['manager', 'team', 'biz_manager', 'staff'].includes(u.role) && u.hqId != null && hqs.has(String(u.hqId)))) continue;
    const curIds = String(u.siteIds || '').split(',').map(s => s.trim()).filter(Boolean);
    const hasIt = curIds.includes(sid);
    const shouldHave = wantIds.includes(String(u.id));
    if (hasIt && !shouldHave) {
      // 제거
      const next = curIds.filter(x => x !== sid).join(',');
      await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [next, u.id]);
    } else if (!hasIt && shouldHave) {
      // 추가
      const next = [...curIds, sid].join(',');
      await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [next, u.id]);
    }
  }
}

// ── 윌앤비전 본사/지사면 사업장관리번호 자동 기입(비어있을 때만) ──
const WV_MGMT_NO = '907-16-15418-7';
async function wvHqIdSet() {
  try { const r = await pool.query("SELECT id FROM hq WHERE name LIKE '윌앤비전%'"); return new Set(r.rows.map(x => String(x.id))); }
  catch { return new Set(); }
}
const applyDefaultMgmtNo = (hqId, provided, wvSet) => {
  const p = String(provided || '').trim();
  if (p) return p;                                            // 입력값 있으면 그대로
  if (hqId != null && wvSet.has(String(hqId))) return WV_MGMT_NO;   // 윌앤비전 본사/지사면 자동
  return '';                                                 // 계열사 등은 비움
};

// 이름이 같은 '담당 밖' 사업장이 있는가. 남의 사업장과 같은 이름을 붙이면 이름으로 연결된 위험성평가가 열리므로 막는다.
async function siteNameTaken(name, scope, req) {
  const n = String(name || '').replace(/\s/g, '').toLowerCase();
  if (!n) return false;
  const r = await pool.query(`SELECT id FROM sites WHERE LOWER(REGEXP_REPLACE(name, '\\s', '', 'g')) = $1`, [n]);
  if (r.rows.some(x => !scope.has(String(x.id)))) return true;
  // 등록 안 된 이름으로 쓴 남의 평가와 같은 이름으로 사업장을 등록해 그 평가를 여는 것도 막는다
  const le = (await pool.query("SELECT v FROM risk_store WHERE k='wv_risk_evalList'")).rows;
  const rs = await riskReadScope(req);
  if (!rs) return false;
  return le.some(x => { let l; try { l = JSON.parse(x.v); } catch (e) { return false; }
    return Array.isArray(l) && l.some(e => e && !e.isTemplate && nmKey(e.사업장명) === nmKey(name) && !(e.siteId && rs.allIds.has(String(e.siteId))) && !riskEvalWritable({ ...e, siteId: '' }, rs, false)); });
}
// 관리자급이 아니면 사업장을 내 본부(겸임·물류↔KBCI 포함)에만 둘 수 있다. 본부를 바꿔 다른 본부 계정을 만드는 것을 막음
async function siteHqAllowed(req, hqId, curHqId) {
  if (isAdminLevel(req)) return true;
  if (!hqId || String(hqId) === String(curHqId || '')) return true;
  const { ids, seesAll } = await myHqs(req);
  return seesAll || ids.has(String(hqId));
}
const SITE_HQ_MSG = '다른 본부의 사업장으로는 등록하거나 옮길 수 없습니다. 본사 관리자에게 문의해 주세요.';
const SITE_NAME_TAKEN_MSG = '같은 이름의 사업장이 이미 다른 담당으로 등록되어 있습니다. 본사 관리자에게 문의해 주세요.';

app.post('/api/sites', async (req, res) => {
  if (deny(isSiteMgrLevel(req), res, '사업장 추가 권한이 없습니다.')) return;
  try {
    const { name, region, client, manager, phone, status, hqId, address, assigneeIds, expiresAt,
            orgType, affiliateName, mgmtNo, openNo, workType, contractType, startAt, openDate } = req.body;
    if (await isSiteViewOnly(req)) return res.status(403).json({ error: SITE_VIEW_ONLY_MSG });
    if (!staffOk(req.body.staffCount)) return res.status(400).json({ error: STAFF_MSG });
    if (!(await siteHqAllowed(req, hqId))) return res.status(403).json({ error: SITE_HQ_MSG });
    if (!isAdminLevel(req) && await siteNameTaken(name, await editableSiteIds(req), req)) return res.status(409).json({ error: SITE_NAME_TAKEN_MSG });
    const mgmtNoFinal = applyDefaultMgmtNo(hqId, mgmtNo, await wvHqIdSet());
    const result = await pool.query(
      `INSERT INTO sites (name, region, client, manager, phone, status, "hqId", address, "expiresAt",
        "orgType", "affiliateName", "mgmtNo", "openNo", "workType", "contractType", "startAt", "openDate")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
      [name||'', region||'', client||'', manager||'', phone||'', status||'active', hqId||null, address||'', expiresAt||null,
       orgType||'본사', affiliateName||'', mgmtNoFinal, openNo||'', workType||'', contractType||'', startAt||null, openDate||'']
    );
    const site = result.rows[0];
    let staffFailed = false;   // 사업장은 이미 등록됐으므로 오류로 끝내지 않는다(다시 누르면 두 번 등록됨)
    try { await saveStaff(req, site.id, req.body.staffCount); } catch (e) { staffFailed = true; console.error('근무 인원 저장 실패:', e.message); }
    // 담당자 동기화 (배열로 들어왔을 때만)
    if (Array.isArray(assigneeIds)) {
      await syncSiteAssignees(req, site.id, assigneeIds, site.hqId);
    }
    // 팀 공용계정(manager/staff)이 사업장을 직접 추가하면 그 계정의 담당 사업장(siteIds)에 자동 연결.
    // ⚠️ 이미 siteIds가 지정된(=팀 단위로 스코프된) 계정에만 적용.
    //    siteIds가 비어있는 계정은 "본부 전체" 접근이므로 append하면 오히려 1개로 축소돼 회귀 → 제외.
    try {
      const uid = req.session && req.session.uid;
      const urole = req.session && req.session.role;
      // 사업 담당자·팀원은 '지정된 사업장만' 보이므로, 직접 추가한 사업장은 항상 본인 담당으로 연결
      const always = urole === 'biz_manager' || urole === 'staff';
      if (uid && (urole === 'manager' || urole === 'team' || always)) {
        const ur = await pool.query('SELECT "siteIds" FROM users WHERE id=$1', [uid]);
        const cur = String((ur.rows[0] && ur.rows[0].siteIds) || '').split(',').map(s => s.trim()).filter(Boolean);
        if ((cur.length > 0 || always) && !cur.includes(String(site.id))) {
          cur.push(String(site.id));
          await pool.query('UPDATE users SET "siteIds"=$1 WHERE id=$2', [cur.join(','), uid]);
        }
      }
    } catch (e) {
      console.error('사업장 자동 연결(siteIds) 실패:', e);
    }
    // 담당자 이름 → 그 직원 계정에 자동 연결
    try { await syncManagerSiteLinks([{ id: site.id, oldManager: '', newManager: manager, hqId: site.hqId }]); }
    catch (e) { console.error('담당자 이름 자동 연결 실패:', e); }
    res.json({ site, staffFailed });
  } catch (e) {
    console.error('POST /api/sites 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 사업장 일괄 등록 (엑셀/CSV 가져오기) ──
// body: { rows: [{ name, manager, hqId, orgType, affiliateName, contractType,
//                  workType, address, mgmtNo, openNo, startAt, region, client, phone, status }],
//         skipDuplicates?: true }
// 사업장명(공백/대소문자 무시) 기준으로 기존 DB·배치 내 중복은 건너뜀.
app.post('/api/sites/bulk', async (req, res) => {
  if (deny(isSiteMgrLevel(req), res, '사업장 일괄 등록 권한이 없습니다.')) return;
  try {
    if (await isSiteViewOnly(req)) return res.status(403).json({ error: SITE_VIEW_ONLY_MSG });
    const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows : [];
    const skipDup = req.body.skipDuplicates !== false; // 기본 true
    const updateExisting = req.body.updateExisting === true; // 기존 사업장의 본부(hqId) 갱신
    if (rows.length === 0) return res.status(400).json({ error: '등록할 행이 없습니다.' });
    if (rows.length > 2000) return res.status(400).json({ error: '한 번에 최대 2000행까지 등록할 수 있습니다.' });

    const wvSet = await wvHqIdSet();   // 윌앤비전 본사/지사 hqId 집합(관리번호 자동기입용)
    const scope = isAdminLevel(req) ? null : await editableSiteIds(req);   // 관리자급이 아니면 담당 사업장만 갱신
    const OUT_MSG = '다른 담당의 사업장이라 바꾸지 않았습니다';
    // 담당자 자동 연결용 — 일괄 등록 전 담당자 상태를 찍어둔다(끝나고 바뀐 것만 반영)
    const mgrBefore = new Map();
    try {
      for (const row of (await pool.query('SELECT id, manager FROM sites')).rows) mgrBefore.set(String(row.id), row.manager || '');
    } catch (e) { console.error('담당자 스냅샷 실패:', e); }
    const norm = (v) => String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase();
    // 접미사 차이((주)/(FM)/(도급)/(NN일) 등)로 인한 중복 생성을 막는 관대한 정규화
    const strip = (v) => String(v == null ? '' : v)
      .replace(/\(\s*\d{1,2}\s*일\s*\)/g, '').replace(/\(\s*fm\s*\)/gi, '').replace(/\(\s*도급\s*\)/g, '')
      .replace(/주식회사|\(주\)|㈜/g, '').replace(/fm$/i, '')
      .replace(/[()\[\]{}]/g, '').replace(/[\s\-·.,"'’_]/g, '').toLowerCase();

    // 기존 사업장명 → id 목록 (중복 방지 + 본부 갱신용). 정확 매칭과 접미사 제거 매칭 둘 다 보관.
    const existingMap = new Map();     // 정확 norm → ids
    const existingStripMap = new Map(); // 접미사 제거 → ids
    const siteNameById = new Map(), siteHqById = new Map();
    for (const row of (await pool.query('SELECT id, name, "hqId" FROM sites')).rows) {
      siteHqById.set(String(row.id), row.hqId);
      siteNameById.set(String(row.id), row.name || '');
      const k = norm(row.name); if (k) { if (!existingMap.has(k)) existingMap.set(k, []); existingMap.get(k).push(row.id); }
      const sk = strip(row.name); if (sk) { if (!existingStripMap.has(sk)) existingStripMap.set(sk, []); existingStripMap.get(sk).push(row.id); }
    }
    const matchExisting = (name) => {
      const ids = existingMap.get(norm(name)); if (ids && ids.length) return ids;
      const sids = existingStripMap.get(strip(name)); if (sids && sids.length) return sids;
      return null;
    };

    let created = 0, skipped = 0, updated = 0, openNoIgnored = 0;
    const errors = [];
    const createdNames = [];
    // 개시번호 칸에 '미성립/미신고/신고예정' 같은 글자가 들어오면 번호가 아니므로 저장하지 않음(숫자 9자리 이상만 인정)
    const cleanOpenNo = (v) => {
      const t = String(v == null ? '' : v).trim();
      if (!t) return '';
      if ((t.match(/\d/g) || []).length >= 9) return t;
      openNoIgnored++; return '';
    };

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const name = String(r.name || '').trim();
      // ── ID가 있으면 'ID로 정확히 그 사업장을 갱신' — 이름이 어떻든 중복 생성 불가(내보내기→수정→업로드 라운드트립 안전) ──
      //   단, 파일의 ID가 DB에 없으면(=파일에 새로 추가한 사업장) 실패 처리하지 않고
      //   아래 '이름 매칭 → 신규 등록' 경로로 넘어간다.
      // 번호가 없으면 이름으로 찾은 내 사업장(한 곳일 때)의 현재 본부와 비교한다(다른 본부 사업장을 맡은 담당자)
      const mineByName = scope && !siteNameById.has(String(r.id)) ? (matchExisting(name) || []).filter(x => scope.has(String(x))) : [];
      const curSiteId = scope && siteNameById.has(String(r.id)) ? r.id : (mineByName.length === 1 ? mineByName[0] : '');
      if (scope && r.hqId && !(await siteHqAllowed(req, r.hqId, siteHqById.get(String(curSiteId))))) { errors.push({ row: i + 1, name, reason: '다른 본부의 사업장은 등록할 수 없습니다' }); continue; }
      r.openNo = cleanOpenNo(r.openNo);
      let staff = String(r.staffCount == null ? '' : r.staffCount).replace(/[,명\s]/g, '') || null;   // 빈칸은 지우지 않고 그대로 둔다
      if (!staffOk(staff)) { errors.push({ row: i + 1, name, reason: '근무 인원이 숫자가 아니라 인원만 저장하지 않았습니다' }); staff = null; }
      const rid = parseInt(r.id);
      if (scope && siteNameById.has(String(rid)) && !scope.has(String(rid))) { errors.push({ row: i + 1, name, reason: OUT_MSG }); continue; }
      if (Number.isInteger(rid) && rid > 0 && (!scope || scope.has(String(rid)))) {   // 이 파일에서 방금 생긴 번호를 짐작해 적어도 이름 확인으로 보낸다
        try {
          if (scope && name && name !== siteNameById.get(String(rid)) && await siteNameTaken(name, scope, req)) { errors.push({ row: i + 1, name, reason: '같은 이름의 사업장이 다른 담당으로 있습니다' }); continue; }
          const fields = [['name', name], ['manager', r.manager], ['openNo', r.openNo], ['mgmtNo', r.mgmtNo],
                          ['workType', r.workType], ['contractType', r.contractType], ['address', r.address],
                          ['startAt', r.startAt], ['openDate', r.openDate], ['status', r.status], ['altNames', r.altNames]];
          const sets = [], vals = [];
          for (const [col, v] of fields) { const t = String(v == null ? '' : v).trim(); if (t) { vals.push(t); sets.push(`"${col}" = $${vals.length}`); } }
          if (updateExisting && r.hqId) { vals.push(r.hqId); sets.push(`"hqId" = $${vals.length}`); }
          if (sets.length) {
            const rr = await pool.query(`UPDATE sites SET ${sets.join(', ')} WHERE id = $${vals.length + 1}`, [...vals, rid]);
            if (rr.rowCount > 0) { await saveStaff(req, rid, staff); updated++; continue; }
            // rr.rowCount === 0 → 그 ID가 DB에 없음 → 아래 이름 기준 로직으로 진행(continue 안 함)
          }
          // sets가 비어도(=갱신할 값 없음) 이름 기준 로직으로 진행
        } catch (e) { errors.push({ row: i + 1, name, reason: e.message }); continue; }
      }
      if (!name) { errors.push({ row: i + 1, name: '', reason: '사업장명 비어있음' }); continue; }
      let ids = matchExisting(name);
      if (scope && !ids && await siteNameTaken(name, scope, req)) { errors.push({ row: i + 1, name, reason: '같은 이름의 사업장이 다른 담당으로 있습니다' }); continue; }
      if (ids && scope) {
        ids = ids.filter(x => x === -1 || scope.has(String(x)));   // -1 = 이 파일에서 방금 등록한 행
        if (!ids.length) { errors.push({ row: i + 1, name, reason: OUT_MSG }); continue; }
      }
      if (ids) {
        // 기존 사업장(정확 또는 접미사 제거 매칭): 본부 갱신 옵션 시 hqId 갱신 + 업로드에 '값이 있는' 필드만 갱신.
        let touched = false;
        try {
          if (updateExisting && r.hqId) {
            for (const id of ids) await pool.query('UPDATE sites SET "hqId" = $1 WHERE id = $2', [r.hqId, id]);
            touched = true;
          }
          // 컬럼명은 코드에 고정(사용자 입력 아님). 업로드 값이 비어있지 않은 것만 반영.
          const fields = [['openNo', r.openNo], ['mgmtNo', r.mgmtNo], ['workType', r.workType],
                          ['contractType', r.contractType], ['address', r.address], ['startAt', r.startAt], ['openDate', r.openDate], ['altNames', r.altNames]];
          const sets = [], vals = [];
          for (const [col, v] of fields) { const t = String(v == null ? '' : v).trim(); if (t) { vals.push(t); sets.push(`"${col}" = $${vals.length}`); } }
          if (sets.length) {
            for (const id of ids) await pool.query(`UPDATE sites SET ${sets.join(', ')} WHERE id = $${vals.length + 1}`, [...vals, id]);
            touched = true;
          }
          if (staff != null) { for (const id of ids) if (id !== -1) await saveStaff(req, id, staff); touched = true; }
          if (touched) updated++; else skipped++;
        } catch (e) { errors.push({ row: i + 1, name, reason: e.message }); }
        continue;
      }
      try {
        const ins = await pool.query(
          `INSERT INTO sites (name, region, client, manager, phone, status, "hqId", address, "expiresAt",
            "orgType", "affiliateName", "mgmtNo", "openNo", "workType", "contractType", "startAt", "openDate", "altNames")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id`,
          [name, r.region || '', r.client || '', r.manager || '', r.phone || '', r.status || 'active',
           r.hqId || null, r.address || '', r.expiresAt || null,
           r.orgType || '본사', r.affiliateName || '', applyDefaultMgmtNo(r.hqId, r.mgmtNo, wvSet), r.openNo || '',
           r.workType || '', r.contractType || '', r.startAt || null, r.openDate || null, r.altNames || '']
        );
        await saveStaff(req, ins.rows[0].id, staff);
        // 같은 배치 내 뒤 행이 또 추가하지 않도록 등록
        const nk = norm(name), sk = strip(name);
        if (nk) { if (!existingMap.has(nk)) existingMap.set(nk, []); existingMap.get(nk).push(-1); }
        if (sk) { if (!existingStripMap.has(sk)) existingStripMap.set(sk, []); existingStripMap.get(sk).push(-1); }
        created++; createdNames.push(name);
      } catch (e) {
        errors.push({ row: i + 1, name, reason: e.message });
      }
    }
    // 담당자가 바뀐(또는 새로 생긴) 사업장만 직원 계정에 자동 연결
    let mgrLink = null;
    try {
      const pairs = [];
      for (const row of (await pool.query('SELECT id, manager, "hqId" FROM sites')).rows) {
        const before = mgrBefore.has(String(row.id)) ? mgrBefore.get(String(row.id)) : '';
        pairs.push({ id: row.id, oldManager: before, newManager: row.manager || '', hqId: row.hqId });
      }
      mgrLink = await syncManagerSiteLinks(pairs);
    } catch (e) { console.error('일괄 등록 담당자 자동 연결 실패:', e); }
    res.json({ total: rows.length, created, updated, skipped, errors, createdNames, openNoIgnored, mgrLink });
  } catch (e) {
    console.error('POST /api/sites/bulk 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 사업장명 일괄 변경 (접미사 정리 등) ──
// body: { renames: [{ id, name }] }  — name만 변경, 다른 필드는 손대지 않음
app.post('/api/sites/rename-bulk', async (req, res) => {
  if (deny(isSiteMgrLevel(req), res, '사업장명 일괄 변경 권한이 없습니다.')) return;
  try {
    const renames = Array.isArray(req.body && req.body.renames) ? req.body.renames : [];
    if (renames.length === 0) return res.status(400).json({ error: '변경할 항목이 없습니다.' });
    if (renames.length > 3000) return res.status(400).json({ error: '한 번에 최대 3000건까지 변경할 수 있습니다.' });
    let updated = 0;
    const errors = [];
    const scope = isAdminLevel(req) ? null : await editableSiteIds(req);
    for (const r of renames) {
      const id = r && r.id;
      const name = String((r && r.name) || '').trim();
      if (!id || !name) { errors.push({ id, reason: 'id 또는 name 누락' }); continue; }
      try {
        if (scope && !scope.has(String(id))) { errors.push({ id, name, reason: '다른 담당의 사업장이라 바꾸지 않았습니다' }); continue; }
        if (scope && name !== String((await pool.query('SELECT name FROM sites WHERE id=$1', [id])).rows[0]?.name || '') && await siteNameTaken(name, scope, req)) { errors.push({ id, name, reason: '같은 이름의 사업장이 다른 담당으로 있습니다' }); continue; }
        const rr = await pool.query('UPDATE sites SET name=$1 WHERE id=$2', [name, id]);
        if (rr.rowCount) updated++; else errors.push({ id, name, reason: '해당 사업장 없음' });
      } catch (e) {
        errors.push({ id, name, reason: e.message });
      }
    }
    res.json({ total: renames.length, updated, errors });
  } catch (e) {
    console.error('POST /api/sites/rename-bulk 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/sites/:id', async (req, res) => {
  // 관리자급은 전부, 그 밖의 사업장 관리 역할은 '보이는 사업장'만, 현장대리인은 계정에 지정된 사업장만 수정 가능.
  //   (예전에는 아무 사업장이나 담당자를 본인으로 바꿔 열 수 있었다)
  if (!isSiteMgrLevel(req)) {
    let allowed = false;
    if (isSiteAgent(req) && req.session && req.session.uid) {
      try {
        const ur = await pool.query('SELECT "siteIds" FROM users WHERE id=$1', [req.session.uid]);
        const ids = String((ur.rows[0] && ur.rows[0].siteIds) || '').split(',').map(s => s.trim()).filter(Boolean);
        allowed = ids.includes(String(req.params.id));
      } catch (e) {}
    }
    if (deny(allowed, res, '이 사업장을 수정할 권한이 없습니다.')) return;
  }
  try {
    if (!isAdminLevel(req)) {
      const scope = await editableSiteIds(req);
      if (deny(scope.has(String(req.params.id)), res, '담당하지 않는 사업장은 수정할 수 없습니다.')) return;
      const cur = (await pool.query('SELECT name, "hqId" FROM sites WHERE id=$1', [req.params.id])).rows[0] || {};
      if (!(await siteHqAllowed(req, req.body.hqId, cur.hqId))) return res.status(403).json({ error: SITE_HQ_MSG });
      if (String(cur.name || '') !== String(req.body.name || '') && await siteNameTaken(req.body.name, scope, req)) return res.status(409).json({ error: SITE_NAME_TAKEN_MSG });
    }
    const { name, region, client, manager, phone, status, hqId, address, assigneeIds, expiresAt,
            orgType, affiliateName, mgmtNo, openNo, workType, contractType, startAt, openDate } = req.body;
    if (!staffOk(req.body.staffCount)) return res.status(400).json({ error: STAFF_MSG });
    // 계약 종료일(expiresAt)은 본사 관리자·안전관리자·팀 공용계정만 변경 가능.
    // 현장대리인(site_manager/site_staff)이 자기 사업장 정보를 수정할 때는 기존 종료일을 그대로 유지.
    let finalExpiresAt = expiresAt || null;
    const urole = req.session && req.session.role;
    if (urole === 'site_manager' || urole === 'site_staff') {
      const cur = await pool.query('SELECT "expiresAt" FROM sites WHERE id=$1', [req.params.id]);
      finalExpiresAt = (cur.rows[0] && cur.rows[0].expiresAt) || null;
    }
    const mgmtNoFinal = applyDefaultMgmtNo(hqId, mgmtNo, await wvHqIdSet());  // 윌앤비전이면 비어있을 때 자동 기입
    // 담당자가 바뀌었는지 보려고 수정 전 값을 읽어둠
    const prevRow = (await pool.query('SELECT manager, "hqId" FROM sites WHERE id=$1', [req.params.id])).rows[0] || {};
    const result = await pool.query(
      `UPDATE sites SET name=$1, region=$2, client=$3, manager=$4, phone=$5, status=$6, "hqId"=$7, address=$8, "expiresAt"=$9,
        "orgType"=$10, "affiliateName"=$11, "mgmtNo"=$12, "openNo"=$13, "workType"=$14, "contractType"=$15, "startAt"=$16, "openDate"=$17
       WHERE id=$18 RETURNING *`,
      [name||'', region||'', client||'', manager||'', phone||'', status||'active', hqId||null, address||'', finalExpiresAt,
       orgType||'본사', affiliateName||'', mgmtNoFinal, openNo||'', workType||'', contractType||'', startAt||null, openDate||'', req.params.id]
    );
    if (result.rows[0]) await saveStaff(req, result.rows[0].id, req.body.staffCount);
    if (Array.isArray(assigneeIds)) {
      await syncSiteAssignees(req, req.params.id, assigneeIds, (result.rows[0] || {}).hqId, prevRow.hqId);
    }
    // 담당자 이름이 바뀌었으면 직원 계정의 담당 사업장도 따라서 바꿈
    try {
      const saved = result.rows[0] || {};
      await syncManagerSiteLinks([{ id: req.params.id, oldManager: prevRow.manager, newManager: manager, hqId: saved.hqId }]);
    } catch (e) { console.error('담당자 이름 자동 연결 실패:', e); }
    res.json({ site: result.rows[0] });
  } catch (e) {
    console.error('PUT /api/sites 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/sites/:id', async (req, res) => {
  if (deny(isAdminLevel(req), res, '사업장 삭제는 관리자·안전관리자만 가능합니다.')) return;
  try {
    const result = await pool.query('DELETE FROM sites WHERE id=$1 RETURNING id, name', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ error: '사업장을 찾을 수 없습니다.' });
    res.json({ success: true, deleted: result.rows[0] });
  } catch (e) {
    console.error('DELETE /api/sites 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 안전보건게시판 (벽면 게시판형 — 칸별 PDF 부착/다운로드) ──
//   조회: 로그인한 모든 사용자. 수정/업로드/추가/삭제: 관리자급(admin·safety)만.
app.get('/api/safety-board', async (req, res) => {
  try {
    const r = await pool.query('SELECT id, title, "fileUrl", "fileName", "thumbUrl", "sortOrder", "updatedAt" FROM safety_board ORDER BY "sortOrder" ASC, id ASC');
    res.json({ items: r.rows, canEdit: isAdminLevel(req), canDelete: roleOf(req) === 'admin' });
  } catch (e) { console.error('GET /api/safety-board', e.message); res.status(500).json({ error: e.message }); }
});
app.post('/api/safety-board', async (req, res) => {
  if (deny(isAdminLevel(req), res, '게시판 수정은 관리자만 가능합니다.')) return;
  try {
    const title = String((req.body && req.body.title) || '새 항목').slice(0, 100);
    const mx = await pool.query('SELECT COALESCE(MAX("sortOrder"),0)+1 AS n FROM safety_board');
    const r = await pool.query('INSERT INTO safety_board (title, "sortOrder", "updatedAt") VALUES ($1, $2, NOW()::TEXT) RETURNING *', [title, mx.rows[0].n]);
    res.json({ item: r.rows[0] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.put('/api/safety-board/:id', async (req, res) => {
  if (deny(isAdminLevel(req), res, '게시판 수정은 관리자만 가능합니다.')) return;
  try {
    const b = req.body || {};
    // 파일을 비우는 것은 지우는 것과 같으므로 시스템 관리자만(새 파일로 바꾸는 것은 관리자급)
    if (b.fileUrl !== undefined && !String(b.fileUrl || '').trim() && deny(roleOf(req) === 'admin', res, '안전보건게시판 자료는 시스템 관리자만 지울 수 있습니다.')) return;
    // 제공된 필드만 갱신(부분 수정 지원)
    const sets = [], vals = [];
    if (b.title !== undefined)    { vals.push(String(b.title).slice(0, 100)); sets.push(`title = $${vals.length}`); }
    if (b.fileUrl !== undefined)  { vals.push(b.fileUrl ? String(b.fileUrl) : null); sets.push(`"fileUrl" = $${vals.length}`); }
    if (b.fileName !== undefined) { vals.push(b.fileName ? String(b.fileName).slice(0, 200) : null); sets.push(`"fileName" = $${vals.length}`); }
    if (b.thumbUrl !== undefined) { vals.push(b.thumbUrl ? String(b.thumbUrl) : null); sets.push(`"thumbUrl" = $${vals.length}`); }
    if (b.sortOrder !== undefined){ vals.push(parseInt(b.sortOrder) || 0); sets.push(`"sortOrder" = $${vals.length}`); }
    if (!sets.length) return res.json({ ok: true });
    vals.push(new Date().toISOString()); sets.push(`"updatedAt" = $${vals.length}`);
    vals.push(req.params.id);
    const r = await pool.query(`UPDATE safety_board SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`, vals);
    if (r.rowCount === 0) return res.status(404).json({ error: '항목을 찾을 수 없습니다.' });
    res.json({ item: r.rows[0] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.delete('/api/safety-board/:id', async (req, res) => {
  if (deny(roleOf(req) === 'admin', res, '안전보건게시판 자료는 시스템 관리자만 지울 수 있습니다.')) return;
  try {
    const r = await pool.query('DELETE FROM safety_board WHERE id=$1 RETURNING id', [req.params.id]);
    if (r.rowCount === 0) return res.status(404).json({ error: '항목을 찾을 수 없습니다.' });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── 반기 대응훈련 보고서 (중대재해처벌법 대응) ──
//   사업장이 작성·저장하고 본사가 사업장별로 모아 본다.
//   조회/작성: 본사급은 전체, 현장 계정은 담당 사업장(users.siteIds)만. 열람 전용(viewer)은 쓰기 불가.
//   관리자·안전관리자·안전보건관리책임자(와 이화택 대표이사)는 전체, 나머지 본사 계정은 visibleSitesFor 와 같은 기준.
//   현장 계정·열람 전용·교육 담당은 계정에 지정된 사업장(users.siteIds).
async function drillSiteScope(req) {
  // null = 전체 허용, 배열 = 허용 사업장 ID 목록. 범위를 못 구하면 던진다(각 라우트가 오류로 돌려줌, 빈 목록으로 속이지 않음)
  const role = roleOf(req);
  if (['admin', 'safety', 'hs_chief'].includes(role)) return null;
  if (isSiteMgrLevel(req) || role === 'exec') {
    if (role === 'ceo') {
      const u = await pool.query('SELECT name FROM users WHERE id=$1', [req.session && req.session.uid]);
      if (/이화택/.test(String((u.rows[0] && u.rows[0].name) || ''))) return null;
    }
    const only = await isSiteViewOnly(req);
    if (only) return only.map(Number);
    return (await visibleSitesFor(req)).rows.map(r => Number(r.id));
  }
  const u = await pool.query('SELECT "siteIds" FROM users WHERE id=$1', [req.session && req.session.uid]);
  return String((u.rows[0] && u.rows[0].siteIds) || '').split(',').map(x => x.trim()).filter(Boolean).map(Number);
}
const siteDocFail = (res, e, where) => {
  console.error(where || '사업장 서류', e.message);
  res.status(500).json({ error: '서버 연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.' });
};
const drillPeriodOf = (dateStr) => {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})/);
  const d = new Date();
  const y = m ? parseInt(m[1]) : d.getFullYear();
  const mo = m ? parseInt(m[2]) : d.getMonth() + 1;
  return y + (mo <= 6 ? '-H1' : '-H2');
};
const drillLight = 'id, "siteId", "siteName", period, scenario, "trainDate", status, reports, "createdBy", "createdByName", "createdAt", "updatedAt", "submittedAt"';
app.get('/api/drill-reports', async (req, res) => {
  try {
    const scope = await drillSiteScope(req);
    const r = await pool.query(`SELECT ${drillLight} FROM drill_reports ORDER BY "trainDate" DESC NULLS LAST, id DESC`);
    res.json({ items: scope ? r.rows.filter(x => scope.includes(Number(x.siteId))) : r.rows });
  } catch (e) { siteDocFail(res, e, 'GET /api/drill-reports'); }
});
app.get('/api/drill-reports/:id', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM drill_reports WHERE id=$1', [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: '보고서를 찾을 수 없습니다.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(Number(r.rows[0].siteId))) return res.status(403).json({ error: '담당 사업장의 보고서만 볼 수 있습니다.' });
    res.json({ item: r.rows[0] });
  } catch (e) { siteDocFail(res, e); }
});
app.post('/api/drill-reports', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 작성할 수 없습니다.')) return;
  try {
    const b = req.body || {};
    const siteId = parseInt(b.siteId);
    if (!siteId) return res.status(400).json({ error: '사업장을 선택하세요.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(siteId)) return res.status(403).json({ error: '담당 사업장에만 작성할 수 있습니다.' });
    const sr = await pool.query('SELECT name FROM sites WHERE id=$1', [siteId]);
    const now = new Date().toISOString();
    const status = b.status === 'submitted' ? 'submitted' : 'draft';
    const me = await pool.query('SELECT name FROM users WHERE id=$1', [req.session.uid]);
    const r = await pool.query(
      `INSERT INTO drill_reports ("siteId","siteName",period,scenario,"trainDate",status,data,reports,"createdBy","createdByName","createdAt","updatedAt","submittedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12) RETURNING ${drillLight}`,
      [siteId, (sr.rows[0] && sr.rows[0].name) || '', drillPeriodOf(b.trainDate), parseInt(b.scenario) || null, String(b.trainDate || '').slice(0, 10),
       status, JSON.stringify(b.data || {}), JSON.stringify(b.reports || {}), req.session.uid, (me.rows[0] && me.rows[0].name) || '', now, status === 'submitted' ? now : null]);
    res.json({ item: r.rows[0] });
  } catch (e) { siteDocFail(res, e, 'POST /api/drill-reports'); }
});
app.put('/api/drill-reports/:id', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 수정할 수 없습니다.')) return;
  try {
    const cur = await pool.query('SELECT * FROM drill_reports WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '보고서를 찾을 수 없습니다.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(Number(cur.rows[0].siteId))) return res.status(403).json({ error: '담당 사업장의 보고서만 수정할 수 있습니다.' });
    const b = req.body || {};
    const now = new Date().toISOString();
    const sets = [], vals = [];
    const add = (col, v) => { vals.push(v); sets.push(`"${col}" = $${vals.length}`); };
    if (b.siteId !== undefined && parseInt(b.siteId)) {
      const sid = parseInt(b.siteId);
      if (scope && !scope.includes(sid)) return res.status(403).json({ error: '담당 사업장만 선택할 수 있습니다.' });
      const sr = await pool.query('SELECT name FROM sites WHERE id=$1', [sid]);
      add('siteId', sid); add('siteName', (sr.rows[0] && sr.rows[0].name) || '');
    }
    if (b.trainDate !== undefined) { add('trainDate', String(b.trainDate || '').slice(0, 10)); add('period', drillPeriodOf(b.trainDate)); }
    if (b.scenario !== undefined) add('scenario', parseInt(b.scenario) || null);
    if (b.data !== undefined) add('data', JSON.stringify(b.data || {}));
    if (b.reports !== undefined) add('reports', JSON.stringify(b.reports || {}));
    if (b.status !== undefined) {
      const st = b.status === 'submitted' ? 'submitted' : 'draft';
      add('status', st);
      if (st === 'submitted' && !cur.rows[0].submittedAt) add('submittedAt', now);
    }
    add('updatedAt', now);
    vals.push(req.params.id);
    const r = await pool.query(`UPDATE drill_reports SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING ${drillLight}`, vals);
    res.json({ item: r.rows[0] });
  } catch (e) { siteDocFail(res, e, 'PUT /api/drill-reports'); }
});
app.delete('/api/drill-reports/:id', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 삭제할 수 없습니다.')) return;
  try {
    const cur = await pool.query('SELECT "siteId", status FROM drill_reports WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '보고서를 찾을 수 없습니다.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(Number(cur.rows[0].siteId))) return res.status(403).json({ error: '담당 사업장의 보고서만 삭제할 수 있습니다.' });
    if (cur.rows[0].status === 'submitted' && !isAdminLevel(req)) return res.status(403).json({ error: '제출한 보고서는 관리자만 삭제할 수 있습니다.' });
    await pool.query('DELETE FROM drill_reports WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { siteDocFail(res, e); }
});

// ── 안전보건 관계법령 이행여부 점검 (중대재해처벌법 시행령 제5조, 반기 1회) ──
//   사업장·반기(YYYY-H1/H2)마다 1건. 권한은 반기 대응훈련 보고서와 같음(현장 계정은 담당 사업장만, 열람 전용·임원은 쓰기 불가).
const lawLight = 'id, "siteId", "siteName", period, status, "checkDate", "createdBy", "createdByName", "createdAt", "updatedAt", "submittedAt"';
const lawPeriodOk = (p) => /^\d{4}-H[12]$/.test(String(p || ''));
app.get('/api/law-checks', async (req, res) => {
  try {
    const scope = await drillSiteScope(req);
    const params = []; let where = '';
    if (lawPeriodOk(req.query.period)) { params.push(req.query.period); where = 'WHERE period=$1'; }
    const r = await pool.query(`SELECT ${lawLight} FROM law_checks ${where} ORDER BY id DESC`, params);
    res.json({ items: scope ? r.rows.filter(x => scope.includes(Number(x.siteId))) : r.rows });
  } catch (e) { siteDocFail(res, e, 'GET /api/law-checks'); }
});
app.get('/api/law-checks/:id', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM law_checks WHERE id=$1', [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: '점검표를 찾을 수 없습니다.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(Number(r.rows[0].siteId))) return res.status(403).json({ error: '담당 사업장의 점검표만 볼 수 있습니다.' });
    res.json({ item: r.rows[0] });
  } catch (e) { siteDocFail(res, e); }
});
// 저장(없으면 새로 만들고, 같은 사업장·반기가 있으면 그 건을 고침)
app.post('/api/law-checks', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 작성할 수 없습니다.')) return;
  try {
    const b = req.body || {};
    const siteId = parseInt(b.siteId);
    if (!siteId) return res.status(400).json({ error: '사업장을 선택하세요.' });
    if (!lawPeriodOk(b.period)) return res.status(400).json({ error: '반기를 선택하세요.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(siteId)) return res.status(403).json({ error: '담당 사업장에만 작성할 수 있습니다.' });
    const sr = await pool.query('SELECT name FROM sites WHERE id=$1', [siteId]);
    const me = await pool.query('SELECT name FROM users WHERE id=$1', [req.session.uid]);
    const now = new Date().toISOString();
    const status = b.status === 'submitted' ? 'submitted' : 'draft';
    const data = JSON.stringify(b.data || {});
    const checkDate = String((b.data && b.data.checkDate) || '').slice(0, 10);
    const ex = await pool.query('SELECT id, status, "submittedAt" FROM law_checks WHERE "siteId"=$1 AND period=$2 ORDER BY id LIMIT 1', [siteId, b.period]);
    let r;
    if (ex.rowCount) {
      if (ex.rows[0].status === 'submitted' && status === 'draft' && !isAdminLevel(req)) return res.status(403).json({ error: '제출한 점검표는 관리자만 임시저장으로 되돌릴 수 있습니다.' });
      r = await pool.query(`UPDATE law_checks SET status=$1, data=$2, "checkDate"=$3, "siteName"=$4, "updatedAt"=$5, "submittedAt"=COALESCE("submittedAt", $6) WHERE id=$7 RETURNING ${lawLight}`,
        [status, data, checkDate, (sr.rows[0] && sr.rows[0].name) || '', now, status === 'submitted' ? now : null, ex.rows[0].id]);
    } else {
      r = await pool.query(`INSERT INTO law_checks ("siteId","siteName",period,status,data,"checkDate","createdBy","createdByName","createdAt","updatedAt","submittedAt")
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10) RETURNING ${lawLight}`,
        [siteId, (sr.rows[0] && sr.rows[0].name) || '', b.period, status, data, checkDate, req.session.uid, (me.rows[0] && me.rows[0].name) || '', now, status === 'submitted' ? now : null]);
    }
    res.json({ item: r.rows[0] });
  } catch (e) { siteDocFail(res, e, 'POST /api/law-checks'); }
});
app.delete('/api/law-checks/:id', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 삭제할 수 없습니다.')) return;
  try {
    const cur = await pool.query('SELECT "siteId", status FROM law_checks WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '점검표를 찾을 수 없습니다.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(Number(cur.rows[0].siteId))) return res.status(403).json({ error: '담당 사업장의 점검표만 삭제할 수 있습니다.' });
    if (cur.rows[0].status === 'submitted' && !isAdminLevel(req)) return res.status(403).json({ error: '제출한 점검표는 관리자만 삭제할 수 있습니다.' });
    await pool.query('DELETE FROM law_checks WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { siteDocFail(res, e); }
});

// ── 안전보건예산 편성표 (시행령 제4조 제4호, 연 1회) ──
//   사업장·연도(YYYY)마다 1건. 권한은 반기 대응훈련 보고서와 같음.
const budLight = 'id, "siteId", "siteName", period, status, total, "createdBy", "createdByName", "createdAt", "updatedAt", "submittedAt"';
const budPeriodOk = (p) => /^\d{4}$/.test(String(p || ''));
app.get('/api/site-budgets', async (req, res) => {
  try {
    const scope = await drillSiteScope(req);
    const params = []; let where = '';
    if (budPeriodOk(req.query.period)) { params.push(req.query.period); where = 'WHERE period=$1'; }
    const r = await pool.query(`SELECT ${budLight} FROM site_budgets ${where} ORDER BY id DESC`, params);
    res.json({ items: scope ? r.rows.filter(x => scope.includes(Number(x.siteId))) : r.rows });
  } catch (e) { siteDocFail(res, e, 'GET /api/site-budgets'); }
});
app.get('/api/site-budgets/:id', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM site_budgets WHERE id=$1', [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: '예산 편성표를 찾을 수 없습니다.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(Number(r.rows[0].siteId))) return res.status(403).json({ error: '담당 사업장의 편성표만 볼 수 있습니다.' });
    res.json({ item: r.rows[0] });
  } catch (e) { siteDocFail(res, e); }
});
app.post('/api/site-budgets', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 작성할 수 없습니다.')) return;
  try {
    const b = req.body || {};
    const siteId = parseInt(b.siteId);
    if (!siteId) return res.status(400).json({ error: '사업장을 선택하세요.' });
    if (!budPeriodOk(b.period)) return res.status(400).json({ error: '연도를 선택하세요.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(siteId)) return res.status(403).json({ error: '담당 사업장에만 작성할 수 있습니다.' });
    const sr = await pool.query('SELECT name FROM sites WHERE id=$1', [siteId]);
    const me = await pool.query('SELECT name FROM users WHERE id=$1', [req.session.uid]);
    const now = new Date().toISOString();
    const status = b.status === 'submitted' ? 'submitted' : 'draft';
    const total = Number(b.total) || 0;
    const ex = await pool.query('SELECT id, status FROM site_budgets WHERE "siteId"=$1 AND period=$2 ORDER BY id LIMIT 1', [siteId, b.period]);
    let r;
    if (ex.rowCount) {
      if (ex.rows[0].status === 'submitted' && status === 'draft' && !isAdminLevel(req)) return res.status(403).json({ error: '제출한 편성표는 관리자만 임시저장으로 되돌릴 수 있습니다.' });
      r = await pool.query(`UPDATE site_budgets SET status=$1, data=$2, total=$3, "siteName"=$4, "updatedAt"=$5, "submittedAt"=COALESCE("submittedAt", $6) WHERE id=$7 RETURNING ${budLight}`,
        [status, JSON.stringify(b.data || {}), total, (sr.rows[0] && sr.rows[0].name) || '', now, status === 'submitted' ? now : null, ex.rows[0].id]);
    } else {
      r = await pool.query(`INSERT INTO site_budgets ("siteId","siteName",period,status,data,total,"createdBy","createdByName","createdAt","updatedAt","submittedAt")
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10) RETURNING ${budLight}`,
        [siteId, (sr.rows[0] && sr.rows[0].name) || '', b.period, status, JSON.stringify(b.data || {}), total, req.session.uid, (me.rows[0] && me.rows[0].name) || '', now, status === 'submitted' ? now : null]);
    }
    res.json({ item: r.rows[0] });
  } catch (e) { siteDocFail(res, e, 'POST /api/site-budgets'); }
});
app.delete('/api/site-budgets/:id', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 삭제할 수 없습니다.')) return;
  try {
    const cur = await pool.query('SELECT "siteId", status FROM site_budgets WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '예산 편성표를 찾을 수 없습니다.' });
    const scope = await drillSiteScope(req);
    if (scope && !scope.includes(Number(cur.rows[0].siteId))) return res.status(403).json({ error: '담당 사업장의 편성표만 삭제할 수 있습니다.' });
    if (cur.rows[0].status === 'submitted' && !isAdminLevel(req)) return res.status(403).json({ error: '제출한 편성표는 관리자만 삭제할 수 있습니다.' });
    await pool.query('DELETE FROM site_budgets WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { siteDocFail(res, e); }
});

// ── 사업장별 관리감독자 현황 (시행령 제4조 제5호) ──
//   현장 계정은 담당 사업장만, 열람 전용·임원은 보기만. 엑셀 일괄 등록은 본사급(isSiteMgrLevel).
const supLight = 'id, "siteId", "siteName", name, jikjong, "hqTeam", "appointedAt", "eduDate", "authNote", "evalDate", "evalResult", note, status, "createdByName", "updatedAt"';
async function supSave(req, b, id) {
  const siteId = parseInt(b.siteId) || null;
  let siteName = String(b.siteName || '').slice(0, 200);
  if (siteId) { const sr = await pool.query('SELECT name FROM sites WHERE id=$1', [siteId]); if (sr.rowCount) siteName = sr.rows[0].name; }
  const now = new Date().toISOString();
  const vals = [siteId, siteName, String(b.name || '').slice(0,60), String(b.jikjong || '').slice(0,30),
    String(b.hqTeam || '').slice(0,60), String(b.appointedAt || '').slice(0,10), String(b.eduDate || '').slice(0,10),
    String(b.authNote || '').slice(0,500), String(b.evalDate || '').slice(0,10), String(b.evalResult || '').slice(0,200), String(b.note || '').slice(0,500)];
  if (id) {
    const r = await pool.query(`UPDATE site_supervisors SET "siteId"=$1,"siteName"=$2,name=$3,jikjong=$4,"hqTeam"=$5,"appointedAt"=$6,"eduDate"=$7,"authNote"=$8,"evalDate"=$9,"evalResult"=$10,note=$11,"updatedAt"=$12 WHERE id=$13 RETURNING ${supLight}`,
      [...vals, now, id]);
    return r.rows[0];
  }
  const me = await pool.query('SELECT name FROM users WHERE id=$1', [req.session.uid]);
  const r = await pool.query(`INSERT INTO site_supervisors ("siteId","siteName",name,jikjong,"hqTeam","appointedAt","eduDate","authNote","evalDate","evalResult",note,status,"createdBy","createdByName","createdAt","updatedAt")
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'active',$12,$13,$14,$14) RETURNING ${supLight}`,
    [...vals, req.session.uid, (me.rows[0] && me.rows[0].name) || '', now]);
  return r.rows[0];
}
// 관리감독자 줄을 이 계정이 다룰 수 있는지. 사업장이 연결된 줄은 사업장으로,
//   본사 부서로 등록된 줄(siteId 없음)은 내 본부 이름이거나 내가 등록한 것만.
// 관리감독자 명단은 자기 사업본부 것만(소유자 지시 2026-12-24). 노무지원·인사·총무·회계 팀원은 사업장 목록은 전부 보지만
//   이 명단은 자기 본부와 계정에 지정된 사업장만 본다. 본부 단위 역할은 visibleSitesFor 가 이미 본부로 거른다.
async function supScope(req) {
  const scope = await drillSiteScope(req);
  if (!scope || !['staff', 'biz_manager'].includes(roleOf(req))) return scope;
  const u = (await pool.query('SELECT name, dept, team, "hqId", "siteIds" FROM users WHERE id=$1', [req.session.uid])).rows[0] || {};
  const nm = (v) => String(v || '').replace(/\s/g, '');
  // 노무지원·인사·총무·회계 팀원은 전 사업장의 담당자 칸을 고칠 수 있으므로 담당자 이름을 믿지 않는다
  const byName = u.hqId == null && nm(u.name) && !(roleOf(req) === 'staff' && SUPPORT_SITE_DEPT_RE.test(deptTeamText(u)));
  const mine = new Set(String(u.siteIds || '').split(',').map(x => x.trim()).filter(Boolean));
  const own = new Set(u.hqId != null ? [String(u.hqId)] : []);
  const linked = (await pool.query('SELECT id, name FROM hq')).rows.filter(h => /물류|KBCI/i.test(nm(h.name))).map(h => String(h.id));   // 물류와 KBCI 는 한 조직
  if (linked.some(id => own.has(id))) linked.forEach(id => own.add(id));
  const rows = (await pool.query('SELECT id, "hqId", manager FROM sites WHERE id = ANY($1::int[])', [scope])).rows;
  return rows.filter(s => mine.has(String(s.id)) || own.has(String(s.hqId))
    || (byName && String(s.manager || '').split(/[,·\/]/).map(nm).includes(nm(u.name))))   // 본부가 비어 있는 계정은 본인이 담당자인 곳
    .map(s => Number(s.id));
}
async function supAccess(req) {
  const scope = await supScope(req);
  if (!scope) return { scope: null, row: () => true, hqName: () => true };
  const nm = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
  const names = new Set(), all = new Set();
  if (isSiteMgrLevel(req) || roleOf(req) === 'exec') {
    const me = (await pool.query('SELECT "hqId" FROM users WHERE id=$1', [req.session.uid])).rows[0] || {};
    const ids = new Set(me.hqId != null ? [String(me.hqId)] : []);
    // 본부 단위로 보는 역할은 보이는 사업장의 본부(겸임·물류와 KBCI·전사 임원)까지
    if ((['team', 'manager', 'exec', 'ceo'].includes(roleOf(req)) || (roleOf(req) === 'staff' && me.hqId == null)) && scope.length) {
      (await pool.query('SELECT DISTINCT "hqId" FROM sites WHERE id = ANY($1::int[])', [scope])).rows.forEach(r => { if (r.hqId != null) ids.add(String(r.hqId)); });
    }
    const hqs = (await pool.query('SELECT id, name FROM hq')).rows, linked = hqs.filter(h => /물류|KBCI/i.test(nm(h.name))).map(h => String(h.id));
    // 물류와 KBCI 는 한 조직. 전체 열람(*) 임원에게 계열사 KBCI 가 딸려 가지 않게 본인 소속으로만 판단(임원은 위에서 정해짐)
    if (roleOf(req) !== 'exec' && linked.includes(String(me.hqId))) linked.forEach(id => ids.add(id));
    hqs.forEach(h => { all.add(nm(h.name)); if (ids.has(String(h.id))) names.add(nm(h.name)); });
  }
  const hqName = (n) => names.has(nm(n)) || !all.has(nm(n));   // 다른 본부 이름으로는 등록할 수 없다
  const row = (x) => x.siteId ? scope.includes(Number(x.siteId)) : (names.has(nm(x.siteName)) || (names.size > 0 && hqName(x.siteName) && String(x.createdBy) === String(req.session.uid)));   // 내가 올렸어도 다른 본부 이름이면 제외
  return { scope, row, hqName, none: !scope.length && !names.size };
}
app.get('/api/supervisors', async (req, res) => {
  try {
    const acc = await supAccess(req);
    const r = await pool.query(`SELECT ${supLight}, "createdBy" FROM site_supervisors WHERE status='active' ORDER BY "siteName", name`);
    // siteIds: 이 화면에서 고를 수 있는 사업장(null = 전체) · none: 본부도 사업장도 지정되지 않은 계정
    res.json({ items: r.rows.filter(acc.row).map(({ createdBy, ...x }) => x), siteIds: acc.scope, none: !!acc.none });
  } catch (e) { siteDocFail(res, e, 'GET /api/supervisors'); }
});
app.post('/api/supervisors', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 작성할 수 없습니다.')) return;
  try {
    const b = req.body || {};
    const siteId = parseInt(b.siteId);
    if (!siteId) return res.status(400).json({ error: '사업장을 선택하세요.' });
    if (!String(b.name || '').trim()) return res.status(400).json({ error: '성명을 입력하세요.' });
    const scope = await supScope(req);
    if (scope && !scope.includes(siteId)) return res.status(403).json({ error: '담당 사업장에만 작성할 수 있습니다.' });
    res.json({ item: await supSave(req, b, null) });
  } catch (e) { siteDocFail(res, e, 'POST /api/supervisors'); }
});
app.put('/api/supervisors/:id', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 수정할 수 없습니다.')) return;
  try {
    const cur = await pool.query('SELECT "siteId", "siteName", "createdBy" FROM site_supervisors WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '관리감독자를 찾을 수 없습니다.' });
    const acc = await supAccess(req), scope = acc.scope;
    if (!acc.row(cur.rows[0])) return res.status(403).json({ error: '담당 사업장만 수정할 수 있습니다.' });
    const b = { ...(req.body || {}) };
    if (scope && !parseInt(b.siteId)) { b.siteId = cur.rows[0].siteId; b.siteName = cur.rows[0].siteName; }   // 사업장을 비워 보내면 원래 연결을 유지
    if (parseInt(b.siteId) && scope && !scope.includes(parseInt(b.siteId))) return res.status(403).json({ error: '담당 사업장만 선택할 수 있습니다.' });
    res.json({ item: await supSave(req, b, parseInt(req.params.id)) });
  } catch (e) { siteDocFail(res, e, 'PUT /api/supervisors'); }
});
app.delete('/api/supervisors/:id', async (req, res) => {
  if (deny(!['viewer', 'exec'].includes(roleOf(req)), res, '열람 전용 계정은 삭제할 수 없습니다.')) return;
  try {
    const cur = await pool.query('SELECT "siteId", "siteName", "createdBy" FROM site_supervisors WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '관리감독자를 찾을 수 없습니다.' });
    const acc = await supAccess(req);
    if (!acc.row(cur.rows[0])) return res.status(403).json({ error: '담당 사업장만 삭제할 수 있습니다.' });
    await pool.query('DELETE FROM site_supervisors WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (e) { siteDocFail(res, e); }
});
// 엑셀 일괄 등록(본사급): [{siteName,name,jikjong,hqTeam,eduDate}] → 사업장명으로 siteId 매칭
app.post('/api/supervisors/bulk', async (req, res) => {
  if (deny(isSiteMgrLevel(req), res, '일괄 등록은 본사 관리자만 가능합니다.')) return;
  try {
    const list = Array.isArray(req.body && req.body.rows) ? req.body.rows : [];
    if (!list.length) return res.status(400).json({ error: '등록할 행이 없습니다.' });
    const acc = await supAccess(req);
    if (acc.none) return res.status(403).json({ error: '계정에 본부나 담당 사업장이 지정되어 있지 않아 등록할 수 없습니다. 시스템 관리자에게 지정을 요청해 주세요.' });
    const inScope = (id) => !acc.scope || acc.scope.includes(Number(id));
    // 이름이 비슷한 사업장이 여럿이면 내가 볼 수 있는 곳을 먼저 고른다
    const sites = (await pool.query('SELECT id, name FROM sites ORDER BY id')).rows.sort((a, b) => Number(inScope(b.id)) - Number(inScope(a.id)));
    const norm = (n) => String(n || '').replace(/\s+/g, '').toLowerCase();
    const loose = (n) => norm(n).replace(/\([^)]*\)/g, '');
    const corpStrip = (n) => loose(n).replace(/㈜/g, '(주)').replace(/\(주\)|주식회사/g, '');
    const hqAlias = { '광주지사':'윌앤비전광주사업본부','부산지사':'윌앤비전부산사업본부','대구지사':'윌앤비전대구사업본부','대전지사':'윌앤비전대전사업본부',
      'hr본부':'윌앤비전hr사업본부','crm본부':'윌앤비전crm사업본부','fm본부':'윌앤비전fm사업본부','fm사업부문':'윌앤비전fm사업본부',
      'hr':'윌앤비전hr사업본부','crm':'윌앤비전crm사업본부','fm':'윌앤비전fm사업본부',
      'hr사업본부':'윌앤비전hr사업본부','crm사업본부':'윌앤비전crm사업본부','fm사업본부':'윌앤비전fm사업본부',
      '광주사업본부':'윌앤비전광주사업본부','부산사업본부':'윌앤비전부산사업본부','대구사업본부':'윌앤비전대구사업본부','대전사업본부':'윌앤비전대전사업본부',
      '공항사업본부':'윌앤비전공항사업본부','물류사업본부':'윌앤비전물류사업본부','it사업본부':'윌앤비전it사업본부' };
    const byExact = new Map(), byLoose = new Map(), byCorp = new Map();
    sites.forEach(s => { if (!byExact.has(norm(s.name))) byExact.set(norm(s.name), s.id); const l = loose(s.name); if (!byLoose.has(l)) byLoose.set(l, s.id); const c = corpStrip(s.name); if (c && !byCorp.has(c)) byCorp.set(c, s.id); });
    const corpArr = [...byCorp.entries()];
    const hqs = (await pool.query('SELECT id, name FROM hq')).rows;
    const hqByNorm = new Map(); hqs.forEach(h => hqByNorm.set(norm(h.name), h));
    const existing = (await pool.query('SELECT "siteId", "siteName", name FROM site_supervisors')).rows;
    const existKey = new Set(existing.map(e => norm((e.siteId || 'hq:' + e.siteName) + '|' + e.name)));
    const me = await pool.query('SELECT name FROM users WHERE id=$1', [req.session.uid]);
    const now = new Date().toISOString();
    let added = 0, skipped = 0; const unmatched = [], outOfScope = [];
    for (const r of list) {
      const sn = r.siteName;
      let sid = byExact.get(norm(sn)) || byLoose.get(loose(sn)) || byCorp.get(corpStrip(sn)) || null;
      if (!sid) { const c = corpStrip(sn); if (c.length >= 3) { const hit = corpArr.find(([d]) => d.includes(c) || c.includes(d)); if (hit) sid = hit[1]; } }
      let resolvedName = sn;
      if (!sid) { const ak = hqAlias[norm(sn)] || hqAlias[norm(sn).replace(/\d+팀.*$/, '').replace(/운영팀$/, '')]; if (ak) { sid = byExact.get(ak) || byLoose.get(ak) || null; if (!sid) { const hq = hqByNorm.get(ak); resolvedName = hq ? hq.name : sn; } } }
      if (sid ? !inScope(sid) : !acc.hqName(resolvedName)) { outOfScope.push(String(sn || '').trim().slice(0, 200)); continue; }   // 담당 밖 사업장·다른 본부에는 등록하지 않음
      const pName = String(r.name||'').trim().slice(0,60);
      const dupKey = norm((sid || 'hq:' + String(resolvedName || sn || '').trim()) + '|' + pName);
      if (existKey.has(dupKey)) { skipped++; continue; }
      existKey.add(dupKey);
      const sName = sid ? ((sites.find(s => s.id === sid) || {}).name || sn) : String(resolvedName||sn||'').trim();
      if (!sid) unmatched.push(sName);
      await pool.query(`INSERT INTO site_supervisors ("siteId","siteName",name,jikjong,"hqTeam","eduDate",status,"createdBy","createdByName","createdAt","updatedAt")
        VALUES ($1,$2,$3,$4,$5,$6,'active',$7,$8,$9,$9)`,
        [sid, sName, pName, String(r.jikjong||'').slice(0,30), String(r.hqTeam||'').slice(0,60), String(r.eduDate||'').slice(0,10), req.session.uid, (me.rows[0]&&me.rows[0].name)||'', now]);
      added++;
    }
    res.json({ added, skipped, unmatched, outOfScope });
  } catch (e) { siteDocFail(res, e, 'POST /api/supervisors/bulk'); }
});

// ── 사이드바 고정 메뉴 순서(관리자만 변경) ──
app.get('/api/menu-order', async (req, res) => {
  try {
    const r = await pool.query("SELECT value FROM app_settings WHERE key='menu_order'");
    let order = [];
    if (r.rows[0]) { try { order = JSON.parse(r.rows[0].value); } catch (_) {} }
    res.json({ order: Array.isArray(order) ? order : [] });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.put('/api/menu-order', async (req, res) => {
  if (deny(roleOf(req) === 'admin', res, '메뉴 순서는 시스템 관리자만 바꿀 수 있습니다.')) return;
  try {
    const order = Array.isArray(req.body && req.body.order) ? req.body.order.map(String).slice(0, 50) : [];
    await pool.query("INSERT INTO app_settings (key, value) VALUES ('menu_order', $1) ON CONFLICT (key) DO UPDATE SET value=$1", [JSON.stringify(order)]);
    res.json({ ok: true, order });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── FM사업본부 사업장 담당자(담당AM) 명단 ──
//   · PDF 'FM운영팀 사업장별 담당자'(순번/부서/사업장명(BMP기준)/담당AM) 46건을 코드에 내장.
//   · 플랫폼 사업장명이 기준. PDF 사업장명은 매칭 비교용으로만 사용(정규화 후 비교).
//   · 실제 반영은 initDB()의 마커 기반 마이그레이션에서 자동 수행(배포 시 1회).
const FM_MANAGER_LIST = [
  ['삼성이앤에이평택캠프(FM)', '김용기'],
  ['에스원프로젝트107타워(FM)', '김용기'],
  ['초동오피스(FM)', '김용기'],
  ['라까사호텔광명점(FM)', '김용기'],
  ['라까사호텔광명점룸메이드(FM)', '김용기'],
  ['라까사호텔서울(FM)', '김용기'],
  ['에스원에스케이씨타워(FM)', '김용기'],
  ['젠스타메이트(FM)', '김용기'],
  ['샹제리제센터(FM)', '김용기'],
  ['서울숲포휴(FM)', '김용기'],
  ['생각공장당산(FM)', '송병학'],
  ['세브란스시설', '송병학'],
  ['신동진반포빌딩(FM)', '송병학'],
  ['에이치에스효성토요타 주식회사(FM)', '송병학'],
  ['유씨케이파트너스(FM)', '송병학'],
  ['효성공덕빌딩(FM)', '송병학'],
  ['효성첨단소재(주)-등촌동빌딩(FM)', '송병학'],
  ['용인세브란스병원(FM)', '송병학'],
  ['용인세브란스장례식장(FM)', '송병학'],
  ['원주세브란스기독병원(FM)', '송병학'],
  ['원주세브란스기독병원의과대학(FM)', '송병학'],
  ['원주세브란스기독병원장례식장(FM)', '송병학'],
  ['이투스교육주식회사선릉지점(도급)', '이준형'],
  ['당산에스케이브이원센터(FM)', '이준형'],
  ['더클래스효성(FM)', '이준형'],
  ['DM스퀘어(FM)', '이준형'],
  ['뉴고려병원(FM)', '이준형'],
  ['램프빌딩(FM)', '이준형'],
  ['벤틀리큐브(FM)', '이준형'],
  ['벤틀리타워(FM)', '이준형'],
  ['웰킵스타워(FM)', '이준형'],
  ['ICT폴리텍대학(FM)', '조승준'],
  ['강남하이퍼이과기숙학원(FM)', '조승준'],
  ['청솔학원(일산지점)FM', '조승준'],
  ['청솔학원노원지점(FM)', '조승준'],
  ['청솔학원부천지점(FM)', '조승준'],
  ['청솔학원분당지점(FM)', '조승준'],
  ['청솔학원평촌지점(FM)', '조승준'],
  ['유한대학교(FM)', '조승준'],
  ['디씨티(FM)', '조승준'],
  ['지엔씨에너지(FM)', '조승준'],
  ['타원벨라움오피스텔관리단(FM)', '조승준'],
  ['타원타크라2지식산업센터(FM)', '조승준'],
  ['타원타크라3관리단(FM)', '조승준'],
  ['타원타크라5관리단(FM)', '조승준'],
  ['타원타크라6관리단(FM)', '조승준'],
];
const fmNorm = (s) => String(s || '')
  .replace(/\(\s*fm\s*\)/gi, '')
  .replace(/\(\s*도급\s*\)/g, '')
  .replace(/fm$/i, '')              // 끝에 괄호 없이 붙은 FM (예: 청솔학원(일산지점)FM)
  .replace(/주식회사|\(주\)|㈜/g, '')
  .replace(/[()\[\]{}]/g, '')       // 괄호 문자는 제거하되 안쪽 글자는 보존
  .replace(/[\s\-·.,"'’_]/g, '')
  .toLowerCase();

// ── 산업재해 관리(통계) ──
// 입력/수정/삭제 = 관리자급(admin/safety)만.
// 재해자 실명 조회 = 관리자(admin)·안전/보건관리자(safety)·팀 공용/팀장(staff)만. 그 외(현장대리인 등)는 성씨만 보이고 이름은 마스킹.
const canWriteAccident = (req) => ['admin', 'safety', 'ceo', 'hs_chief'].includes(req.session && req.session.role);
// ── 산업재해 접근 권한 ── 대표자·안전보건관리책임자·안전관리자(+시스템관리자)만.
//   소유자 방침: 그 외에는 원천 차단. (일반 전파는 '사고 사례 전파' 카테고리로)
const hasAccidentAccess = (req) => ['admin', 'ceo', 'hs_chief', 'safety'].includes(roleOf(req));
// 재해 대장(명단) 탭 접근권 = 관리자·안전/보건관리자·대표자·팀장(팀 공용). 그 외는 재해율/대시보드만.
const canSeeRoster = (req) => ['admin', 'safety', 'ceo', 'hs_chief', 'team', 'staff'].includes(req.session && req.session.role);
// 성씨(첫 글자)만 남기고 이름은 전부 ○ 처리. 예: 홍길동 → 홍○○, 홍길 → 홍○
const maskKoreanName = (name) => {
  const s = String(name || '').trim();
  if (!s) return '';
  if (s.length <= 1) return s;
  return s[0] + '○'.repeat(s.length - 1);
};
const ACCIDENT_COLS = [
  'siteId','hqName','category','occurredAt','occurredTimeUnknown','location','victimName','birthDate','employmentType',
  'accidentType','agentObject','workDescription','circumstances','severity','isSerious',
  'lostDays','expectedReturnDate','reportSubmittedDate','compensationStatus',
  'preventionMeasures','actionOwner','actionDueDate','actionCompleted','actionCompletedDate',
  'riskReflected','createdBy'
];

app.get('/api/accidents', async (req, res) => {
  try {
    // 산업재해는 관리자 + 허용된 인사팀 담당자만 열람 가능. 그 외는 접근 차단.
    if (!(await hasAccidentAccess(req))) {
      return res.status(403).json({ error: '산업재해 열람 권한이 없습니다.' });
    }
    const result = await pool.query('SELECT * FROM accidents ORDER BY "occurredAt" DESC NULLS LAST, id DESC');
    // 접근이 허용된 사람만 여기에 도달하므로 실명 그대로 제공.
    res.json({ accidents: result.rows, canWrite: true, canSeeRoster: true });
  } catch (e) {
    console.error('GET /api/accidents 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/accidents', async (req, res) => {
  if (!(await hasAccidentAccess(req))) return res.status(403).json({ error: '산업재해 등록 권한이 없습니다.' });
  try {
    const b = req.body || {};
    const vals = ACCIDENT_COLS.map(c => b[c] === undefined ? null : b[c]);
    const now = new Date().toISOString();
    const cols = ACCIDENT_COLS.map(c => `"${c}"`).join(', ');
    const ph = ACCIDENT_COLS.map((_, i) => `$${i + 1}`).join(', ');
    const result = await pool.query(
      `INSERT INTO accidents (${cols}, "createdAt", "updatedAt") VALUES (${ph}, $${ACCIDENT_COLS.length + 1}, $${ACCIDENT_COLS.length + 2}) RETURNING *`,
      [...vals, now, now]
    );
    res.json({ success: true, accident: result.rows[0] });
  } catch (e) {
    console.error('POST /api/accidents 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// 재해 일괄등록 (과거 데이터 엑셀 업로드용)
app.post('/api/accidents/bulk', async (req, res) => {
  if (!(await hasAccidentAccess(req))) return res.status(403).json({ error: '산업재해 등록 권한이 없습니다.' });
  try {
    const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows : [];
    const now = new Date().toISOString();
    const cols = ACCIDENT_COLS.map(c => `"${c}"`).join(', ');
    const ph = ACCIDENT_COLS.map((_, i) => `$${i + 1}`).join(', ');
    let n = 0;
    for (const b of rows) {
      const vals = ACCIDENT_COLS.map(c => b[c] === undefined ? null : b[c]);
      await pool.query(
        `INSERT INTO accidents (${cols}, "createdAt", "updatedAt") VALUES (${ph}, $${ACCIDENT_COLS.length + 1}, $${ACCIDENT_COLS.length + 2})`,
        [...vals, now, now]
      );
      n++;
    }
    res.json({ success: true, count: n });
  } catch (e) {
    console.error('POST /api/accidents/bulk 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/accidents/:id', async (req, res) => {
  if (!(await hasAccidentAccess(req))) return res.status(403).json({ error: '산업재해 수정 권한이 없습니다.' });
  try {
    const b = req.body || {};
    const set = ACCIDENT_COLS.map((c, i) => `"${c}"=$${i + 1}`).join(', ');
    const vals = ACCIDENT_COLS.map(c => b[c] === undefined ? null : b[c]);
    const now = new Date().toISOString();
    const result = await pool.query(
      `UPDATE accidents SET ${set}, "updatedAt"=$${ACCIDENT_COLS.length + 1} WHERE id=$${ACCIDENT_COLS.length + 2} RETURNING *`,
      [...vals, now, req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: '재해 기록을 찾을 수 없습니다.' });
    res.json({ success: true, accident: result.rows[0] });
  } catch (e) {
    console.error('PUT /api/accidents 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/accidents/:id', async (req, res) => {
  if (!(await hasAccidentAccess(req))) return res.status(403).json({ error: '산업재해 삭제 권한이 없습니다.' });
  try {
    const result = await pool.query('DELETE FROM accidents WHERE id=$1 RETURNING id', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ error: '재해 기록을 찾을 수 없습니다.' });
    res.json({ success: true, deleted: result.rows[0] });
  } catch (e) {
    console.error('DELETE /api/accidents 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 사고 사례 전파 — 산업재해 기록을 '개인정보 뺀' 카드로 사고 사례 전파(accident-cases)에 공개.
//   · 열람 권한 있는 사람(관리자·대표자·안전보건책임자·안전관리자)만 실행.
//   · 재해자명·생년월일·현장(사업장)명은 저장/노출하지 않음(익명).
//   · sourceAccidentId로 중복 방지(같은 재해는 1장 → 다시 올리면 수정).
const BROADCAST_CAT = 'accident-cases';
// 서버가 만드는 기본 문안(개인정보 제외). 발생일은 '월'까지만.
const buildBroadcastDefault = (a) => {
  const ym = (() => { const s = String(a.occurredAt || ''); const m = s.match(/(\d{4})-(\d{1,2})/); return m ? `${m[1]}년 ${parseInt(m[2])}월` : ''; })();
  const sev = (a.severity || '') + (a.isSerious ? ' (중대재해)' : '');
  const type = a.accidentType || '재해';
  const lines = [];
  if (ym) lines.push(`● 발생시기: ${ym}`);
  if (a.accidentType) lines.push(`● 재해형태: ${a.accidentType}`);
  if (sev.trim()) lines.push(`● 재해정도: ${sev.trim()}`);
  if (a.agentObject) lines.push(`● 기인물·가해물: ${a.agentObject}`);
  if (a.workDescription) lines.push(`● 작업내용: ${a.workDescription}`);
  if (a.circumstances) lines.push(`\n[ 재해 경위 ]\n${a.circumstances}`);
  if (a.preventionMeasures) lines.push(`\n[ 재발방지대책 ]\n${a.preventionMeasures}`);
  return {
    title: `[사고사례] ${ym ? ym + ' · ' : ''}${type}`,
    subCategory: a.accidentType || '사고사례',
    content: lines.join('\n'),
  };
};

// 공개(올리기/수정). body로 검토·수정한 title/content/thumbUrl/subCategory를 받되, 개인정보 필드는 무시.
app.post('/api/accidents/:id/broadcast', async (req, res) => {
  if (!(await hasAccidentAccess(req))) return res.status(403).json({ error: '권한이 없습니다.' });
  try {
    const accId = parseInt(req.params.id);
    const ar = await pool.query('SELECT * FROM accidents WHERE id=$1', [accId]);
    if (ar.rowCount === 0) return res.status(404).json({ error: '재해 기록을 찾을 수 없습니다.' });
    const def = buildBroadcastDefault(ar.rows[0]);
    const b = req.body || {};
    const title = String(b.title || def.title).slice(0, 200);
    const content = String(b.content != null ? b.content : def.content).slice(0, 8000);
    const subCategory = String(b.subCategory || def.subCategory || '사고사례').slice(0, 60);
    const thumbUrl = String(b.thumbUrl || '').slice(0, 300000);
    const authorName = String(b.authorName || '안전보건').slice(0, 60);
    const now = new Date().toISOString();
    const ex = await pool.query('SELECT id FROM posts WHERE "categoryId"=$1 AND "sourceAccidentId"=$2 LIMIT 1', [BROADCAST_CAT, accId]);
    let row;
    if (ex.rowCount > 0) {
      const r = await pool.query(
        `UPDATE posts SET title=$1, content=$2, "subCategory"=$3, "thumbUrl"=$4 WHERE id=$5 RETURNING *`,
        [title, content, subCategory, thumbUrl, ex.rows[0].id]);
      row = r.rows[0];
    } else {
      const r = await pool.query(
        `INSERT INTO posts (title, content, "categoryId", "authorName", "createdAt", status, attachments, "thumbUrl", "subCategory", "sourceAccidentId")
         VALUES ($1,$2,$3,$4,$5,'active','',$6,$7,$8) RETURNING *`,
        [title, content, BROADCAST_CAT, authorName, now, thumbUrl, subCategory, accId]);
      row = r.rows[0];
    }
    res.json({ success: true, post: row });
  } catch (e) {
    console.error('POST /api/accidents/:id/broadcast 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// 어떤 재해가 이미 전파됐는지(버튼 상태 표시용) — sourceAccidentId↔postId 목록.
app.get('/api/accident-broadcasts', async (req, res) => {
  if (!(await hasAccidentAccess(req))) return res.status(403).json({ error: '권한이 없습니다.' });
  try {
    const r = await pool.query('SELECT id, "sourceAccidentId" FROM posts WHERE "categoryId"=$1 AND "sourceAccidentId" IS NOT NULL', [BROADCAST_CAT]);
    res.json({ broadcasts: r.rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// 전파 내리기(카드 삭제) — 재해 기준으로.
app.delete('/api/accidents/:id/broadcast', async (req, res) => {
  if (deny(roleOf(req) === 'admin', res, '전파한 사례를 내리는 것은 시스템 관리자만 할 수 있습니다.')) return;   // 게시글을 지우는 일이라 삭제와 같은 기준
  if (!(await hasAccidentAccess(req))) return res.status(403).json({ error: '권한이 없습니다.' });
  try {
    const r = await pool.query('DELETE FROM posts WHERE "categoryId"=$1 AND "sourceAccidentId"=$2 RETURNING id', [BROADCAST_CAT, parseInt(req.params.id)]);
    res.json({ success: true, deleted: r.rowCount });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── 연도별 근로자수(재해율 분모) ──
app.get('/api/headcounts', async (req, res) => {
  try {
    const r = await pool.query('SELECT "siteId", year, "workerCount" FROM workplace_headcounts');
    res.json({ rows: isAdminLevel(req) ? r.rows : await onlyVisibleSites(req, r.rows) });
  } catch (e) { console.error('GET /api/headcounts 오류:', e); res.status(500).json({ error: e.message }); }
});
app.put('/api/headcounts', async (req, res) => {
  if (!canWriteAccident(req)) return res.status(403).json({ error: '근로자수 수정 권한이 없습니다(관리자·안전관리자 전용).' });
  try {
    const b = req.body || {};
    const siteId = parseInt(b.siteId), year = parseInt(b.year);
    if (!siteId || !year) return res.status(400).json({ error: 'siteId/year 필요' });
    const wc = (b.workerCount === '' || b.workerCount == null) ? null : parseInt(b.workerCount);
    await pool.query(
      `INSERT INTO workplace_headcounts ("siteId", year, "workerCount", "updatedAt") VALUES ($1,$2,$3,$4)
       ON CONFLICT ("siteId", year) DO UPDATE SET "workerCount"=EXCLUDED."workerCount", "updatedAt"=EXCLUDED."updatedAt"`,
      [siteId, year, wc, new Date().toISOString()]
    );
    res.json({ success: true });
  } catch (e) { console.error('PUT /api/headcounts 오류:', e); res.status(500).json({ error: e.message }); }
});
app.post('/api/headcounts/bulk', async (req, res) => {
  if (!canWriteAccident(req)) return res.status(403).json({ error: '근로자수 등록 권한이 없습니다(관리자·안전관리자 전용).' });
  try {
    const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows : [];
    const now = new Date().toISOString();
    let n = 0;
    for (const r of rows) {
      const siteId = parseInt(r.siteId), year = parseInt(r.year);
      if (!siteId || !year) continue;
      const wc = (r.workerCount === '' || r.workerCount == null) ? null : parseInt(r.workerCount);
      await pool.query(
        `INSERT INTO workplace_headcounts ("siteId", year, "workerCount", "updatedAt") VALUES ($1,$2,$3,$4)
         ON CONFLICT ("siteId", year) DO UPDATE SET "workerCount"=EXCLUDED."workerCount", "updatedAt"=EXCLUDED."updatedAt"`,
        [siteId, year, wc, now]
      );
      n++;
    }
    res.json({ success: true, count: n });
  } catch (e) { console.error('POST /api/headcounts/bulk 오류:', e); res.status(500).json({ error: e.message }); }
});

// ── Approvals ──
//   기안자와 결재자는 화면이 보낸 번호가 아니라 로그인 정보로 정한다. 처리(승인·반려)는 결재선에 지정된 사람만 한 번씩.
const approvalLinesOf = (d) => { try { const l = JSON.parse((d && d.approvalLines) || '[]'); return Array.isArray(l) ? l.filter(Boolean) : []; } catch (e) { return []; } };
const approvalFail = (res, e, where) => { console.error(where + ' 오류:', e.message); res.status(500).json({ error: '결재를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' }); };
const deptTeamLabel = (u) => [u.dept, u.team].map(v => String(v || '').trim()).filter(Boolean).join(' ');
app.get('/api/approvals', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM approvals ORDER BY id DESC');
    res.json({ approvals: result.rows });
  } catch (e) { approvalFail(res, e, 'GET /api/approvals'); }
});

app.get('/api/approvals/:id', async (req, res) => {
  try {
    const doc = await pool.query('SELECT * FROM approvals WHERE id::text = $1', [req.params.id]);
    if (!doc.rowCount) return res.status(404).json({ error: '결재 문서를 찾을 수 없습니다.' });
    const actions = await pool.query('SELECT * FROM approval_actions WHERE "approvalId"::text = $1 ORDER BY step, id', [req.params.id]);
    res.json({ approval: doc.rows[0], actions: actions.rows });
  } catch (e) { approvalFail(res, e, 'GET /api/approvals/:id'); }
});

app.post('/api/approvals', async (req, res) => {
  try {
    const { title, content, categoryId, authorName, preservePeriod, approvalLines, referrers, recipients } = req.body || {};
    const me = (await pool.query('SELECT id, name, dept, team, role FROM users WHERE id=$1', [req.session && req.session.uid])).rows[0];
    if (!me) return res.status(401).json({ error: '로그인이 필요합니다.' });
    if (!String(title || '').trim()) return res.status(400).json({ error: '제목을 입력해 주세요.' });
    // 여러 사람이 함께 쓰는 계정만 화면에서 고른 작성자 이름을 쓴다
    const author = (['team', 'site_manager', 'site_staff'].includes(me.role) && String(authorName || '').trim()) || me.name;
    // 결재선의 이름은 계정에서 다시 읽는다(보낸 이름을 믿으면 다른 사람 이름으로 결재선을 꾸밀 수 있다)
    const want = (Array.isArray(approvalLines) ? approvalLines : []).slice(1, 20).filter(l => l && l.userId);
    const people = want.length ? (await pool.query(`SELECT id, name, dept, team FROM users WHERE id::text = ANY($1::text[]) AND COALESCE(status,'active')='active'`, [want.map(l => String(l.userId))])).rows : [];
    const lines = [{ step: 1, type: '기안', userId: me.id, userName: author, userDept: deptTeamLabel(me), status: 'draft' }];
    for (const l of want) {
      const u = people.find(p => String(p.id) === String(l.userId));
      if (!u) return res.status(400).json({ error: '결재자를 다시 선택해 주세요.' });
      if (lines.slice(1).some(x => String(x.userId) === String(u.id))) return res.status(400).json({ error: '같은 결재자를 두 번 넣을 수 없습니다.' });
      lines.push({ step: lines.length + 1, type: l.type === '합의' ? '합의' : '결재', userId: String(u.id), userName: u.name, userDept: deptTeamLabel(u), status: 'pending' });
    }
    if (lines.length < 2) return res.status(400).json({ error: '결재자를 선택해 주세요.' });
    const result = await pool.query(
      `INSERT INTO approvals (title, content, "categoryId", "authorId", "authorName", "authorDept", "preservePeriod", "createdAt", status, "approvalLines", "referrers", "recipients")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',$9,$10,$11) RETURNING *`,
      [title, content, categoryId, me.id, author, deptTeamLabel(me), preservePeriod||'영구', new Date().toISOString(),
       JSON.stringify(lines), JSON.stringify(referrers||[]), JSON.stringify(recipients||[])]
    );
    res.json({ approval: result.rows[0] });
  } catch (e) { approvalFail(res, e, 'POST /api/approvals'); }
});

app.post('/api/approvals/:id/action', async (req, res) => {
  const { action, comment } = req.body || {}, uid = String((req.session && req.session.uid) || '');
  if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: '승인 또는 반려를 선택해 주세요.' });
  let c;
  try {
    c = await pool.connect();
    await c.query('BEGIN');
    const stop = async (code, error) => { await c.query('ROLLBACK'); res.status(code).json({ error }); };
    // 문서를 잠그고 확인한다(두 사람이 동시에 눌러도 하나씩 처리)
    const doc = (await c.query('SELECT * FROM approvals WHERE id::text = $1 FOR UPDATE', [req.params.id])).rows[0];
    if (!doc) return await stop(404, '결재 문서를 찾을 수 없습니다.');
    const signers = approvalLinesOf(doc).slice(1).filter(l => l.userId);   // 첫 줄은 기안자
    const line = uid && signers.find(l => String(l.userId) === uid);
    if (!line) return await stop(403, '이 문서의 결재자로 지정된 사람만 처리할 수 있습니다.');
    if (doc.status !== 'pending') return await stop(409, '이미 처리가 끝난 문서입니다.');
    const done = (await c.query('SELECT "userId", action FROM approval_actions WHERE "approvalId"=$1', [doc.id])).rows;
    if (done.some(a => String(a.userId) === uid)) return await stop(409, '이미 처리한 문서입니다.');
    const me = (await c.query('SELECT id, name, dept, team FROM users WHERE id::text=$1', [uid])).rows[0];
    if (!me) return await stop(401, '로그인이 필요합니다.');
    await c.query(
      `INSERT INTO approval_actions ("approvalId", "userId", "userName", "userDept", action, comment, "actedAt", step)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [doc.id, me.id, me.name, deptTeamLabel(me), action, String(comment || ''), new Date().toISOString(), parseInt(line.step) || 0]);
    // 결재자가 모두 승인하면 완료(기안자 줄은 세지 않는다. 예전에는 함께 세어 끝까지 '대기'로 남았다)
    const ok = new Set(done.filter(a => a.action === 'approve').map(a => String(a.userId)).concat(action === 'approve' ? [uid] : []));
    const status = action === 'reject' ? 'rejected' : signers.every(l => ok.has(String(l.userId))) ? 'approved' : 'pending';
    await c.query('UPDATE approvals SET status = $1 WHERE id = $2', [status, doc.id]);
    await c.query('COMMIT');
    res.json({ success: true, status });
  } catch (e) {
    if (c) await c.query('ROLLBACK').catch(() => {});
    approvalFail(res, e, 'POST /api/approvals/:id/action');
  } finally { if (c) c.release(); }
});

app.delete('/api/approvals/:id', async (req, res) => {
  if (deny(roleOf(req) === 'admin', res, '결재 문서는 시스템 관리자만 지울 수 있습니다.')) return;
  await pool.query('DELETE FROM approval_actions WHERE "approvalId" = $1', [req.params.id]);
  await pool.query('DELETE FROM approvals WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ══════════════════════════════════════════════════════
//  MSDS 자동생성 API
// ══════════════════════════════════════════════════════

// AI 추출용 API 키 — 반드시 환경변수 OPENAI_API_KEY 로만 주입 (소스에 직접 입력 금지)
// 유효 문자(영문/숫자/_/-)만 남김 — Railway 등 환경변수 붙여넣기 시 딸려오는
// 개행·공백·따옴표 등 모든 이상문자 제거. (미제거 시 https 경로에 이상문자 →
// "Request path contains unescaped characters" 에러)
const OPENAI_API_KEY = (process.env.OPENAI_API_KEY || '').replace(/[^A-Za-z0-9_\-]/g, '');
// 제미나이(Google) API 키 — 설정되면 AI 기능이 OpenAI 대신 Gemini를 사용
// 유효 문자에 점(.)도 포함 — 새 형식 키(예: AQ.Ab8...)에 점이 들어가므로 제거하면 키가 깨짐.
// 공백/개행/따옴표만 걸러지도록 키 구성 문자(영문/숫자/_/-/.)를 허용.
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim().replace(/[^A-Za-z0-9_.\-]/g, '');
// 최신 모델 우선, 접근 불가 시 하위 모델로 자동 폴백.
// 2026년 기준 이 계정에서 유효한 모델은 3.x 계열뿐(2.0/2.5/1.5-flash는 전부 'no longer available').
//   진단(/api/ai-diag)으로 확인: gemini-3.8-flash·gemini-flash-latest 유효, 과부하 시에만 'high demand'.
// 특정 모델 고정이 필요하면 환경변수 GEMINI_MODEL 로 지정.
const GEMINI_MODELS = process.env.GEMINI_MODEL
  ? [process.env.GEMINI_MODEL]
  : ['gemini-3.8-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.7-flash', 'gemini-3.1-pro'];
// AI 사용 가능 여부(둘 중 하나라도 키가 있으면 true) — Gemini 우선
const AI_ENABLED = !!(GEMINI_API_KEY || OPENAI_API_KEY);

// 한국산업안전보건공단 MSDS OpenAPI 서비스 키 — 원문에 특수문자 포함될 수 있어 공백/개행만 제거
const MSDS_API_KEY = (process.env.MSDS_API_KEY || '').replace(/\s+/g, '');

// ── OpenAI API 호출 (PDF → JSON 추출) ──
const MSDS_PROMPT = `이 MSDS(물질안전보건자료) PDF를 분석하여 아래 JSON 형식으로만 반환하세요. 마크다운 코드블록(\`\`\`) 없이 순수 JSON만 반환하세요.

{
  "productName": "제품명(한국어)",
  "signalWord": "MSDS에 명시된 신호어. '위험' 또는 '경고'만. 신호어가 없는 물질이면 빈 문자열(\"\") — 억지로 채우지 말 것",
  "hazard": "유해성·위험성 요약 (MSDS 2절 내용, 줄바꿈 가능)",
  "handling": "취급 주의사항 (MSDS 7절)",
  "storage": "저장 주의사항 (MSDS 7절)",
  "eyeEmergency": "눈 접촉 시 응급조치 (MSDS 4절)",
  "skinEmergency": "피부 접촉 시 응급조치 (MSDS 4절)",
  "inhaleEmergency": "흡입 시 응급조치 (MSDS 4절)",
  "ingestEmergency": "섭취 시 응급조치 (MSDS 4절)",
  "otherEmergency": "기타 응급조치",
  "fireEmergency": "폭발·화재 시 대처방법 (MSDS 5절)",
  "spillEmergency": "누출사고 대처방법 (MSDS 6절)",
  "supplier": "제조사/공급자 정보 (업체명, 전화번호, 주소를 한 줄로)",
  "hazardCodes": "유해·위험문구 (MSDS 2절 H문구. 코드 제외하고 문구만, 한 줄에 하나씩 줄바꿈으로 구분)",
  "preventPhrases": "예방조치문구 중 예방(P2xx) 항목 (문구만, 한 줄에 하나씩)",
  "responsePhrases": "예방조치문구 중 대응(P3xx) 항목 (문구만, 한 줄에 하나씩)",
  "storagePhrases": "예방조치문구 중 저장(P4xx) 항목 (문구만, 한 줄에 하나씩)",
  "disposalPhrases": "예방조치문구 중 폐기(P5xx) 항목 (문구만, 한 줄에 하나씩)",
  "companyName": "공급자/제조사 업체명 (㈜ 등 회사명만, 부서·상담실 명칭 제외)",
  "companyPhone": "공급자 전화번호 — 숫자와 하이픈만 (예: 080-859-5757). '소비자 상담실:', '(업무시간 내)', '/ 119' 같은 부가 설명은 절대 포함하지 말 것. 번호 하나만",
  "companyAddress": "공급자 주소 (도로명/지번 주소만)",
  "revisionDate": "MSDS 최종 개정일(개정일자/작성일). 보통 문서 마지막 부분(16절 '그 밖의 참고사항' 등)에 표기됨. YYYY-MM-DD 형식으로 반환. 개정일과 작성일이 모두 있으면 가장 최근(개정)일. 없으면 빈 문자열",
  "ghsIds": [MSDS에 표시된 GHS 그림문자 번호를 숫자 배열로. 반드시 정수. 1=폭발물(폭탄) 2=인화성(불꽃) 3=급성독성(해골) 4=발암성/생식독성(사람실루엣) 5=수생환경유해성(나무물고기) 6=산화성(원위불꽃) 7=고압가스(가스통) 8=부식성(손과표면) 9=경고(느낌표)],
  "ppeIds": [MSDS에 명시된 개인보호구 번호를 숫자 배열로. 반드시 정수. 301=보안경 302=방독마스크 303=방진마스크 304=보안면 305=안전모 308=안전장갑 309=안전복 307=안전화],
  "components": [MSDS 3절 '구성성분의 명칭 및 함유량' 표의 각 성분을 객체로. 형식: {"name":"국문 성분명","cas":"CAS번호(예:108-88-3, 없으면 빈문자열)","content":"함유량 원문 그대로(예:30~40%, <1%, 영업비밀)"}. 표에 있는 모든 성분을 빠짐없이. 영업비밀·기타 표기도 name에 그대로 넣고 content는 원문대로]
}

주의: ghsIds와 ppeIds는 반드시 숫자(정수) 배열로 반환. 문자열 금지. 해당 항목이 없으면 [] 반환.`;

// MSDS 분석 — 무료 등급에서 덜 붐비는 경량(lite) 모델 우선 → 일반 flash → pro.
const MSDS_MODELS = ['gemini-3.8-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.7-flash', 'gemini-3.1-pro'];

// 순서대로 시도할 모델 목록 (앞쪽 모델 실패 시 다음으로)
const OPENAI_MODELS = ['gpt-4o-mini', 'gpt-4o'];

function callOpenAIModel(pdfBase64, model) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: MSDS_PROMPT },
          { type: 'file', file: { filename: 'msds.pdf', file_data: `data:application/pdf;base64,${pdfBase64}` } },
        ],
      }],
      max_tokens: 4096,
    });

    const options = {
      hostname: 'api.openai.com',
      path: '/v1/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
      },
    };

    const req = https.request(options, (res) => {
      // ⚠ string으로 누적하면 안 됨 — UTF-8 멀티바이트 글자(한글 3바이트)가
      //    chunk 경계에서 잘리면 각 chunk가 깨진 절반을 담고 += 시점에 �로 굳어짐.
      //    Buffer로 모았다가 한번에 toString('utf8')로 디코딩해야 안전.
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        try {
          const data = Buffer.concat(chunks).toString('utf8');
          const response = JSON.parse(data);
          // API 레벨 오류 (high demand, quota 등)
          if (response.error) {
            reject(new Error(response.error.message || 'OpenAI API 오류'));
            return;
          }
          const text = response.choices?.[0]?.message?.content || '{}';
          const jsonMatch = text.match(/\{[\s\S]*\}/);
          if (!jsonMatch) throw new Error('JSON을 찾을 수 없습니다.');
          resolve(JSON.parse(jsonMatch[0]));
        } catch (e) {
          reject(new Error(e.message));
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// 재시도 + 모델 폴백 포함 호출
async function callOpenAI(pdfBase64) {
  let lastErr;
  for (const model of OPENAI_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        console.log(`[OpenAI] 시도: ${model} (attempt ${attempt + 1})`);
        const result = await callOpenAIModel(pdfBase64, model);
        console.log(`[OpenAI] 성공: ${model}`);
        return result;
      } catch (err) {
        lastErr = err;
        const isRetryable = /rate limit|overload|429|500|503|quota/i.test(err.message);
        console.warn(`[OpenAI] 실패 (${model}): ${err.message.substring(0, 80)}`);
        if (isRetryable && attempt === 0) {
          console.log('[OpenAI] 3초 후 재시도...');
          await new Promise(r => setTimeout(r, 3000));
        } else {
          break; // 재시도 불필요 → 다음 모델로
        }
      }
    }
  }
  throw lastErr;
}

// ── 제미나이(Gemini) 호출 — PDF/이미지 + 프롬프트 → JSON ──
function callGeminiModel(promptText, mimeType, base64Data, model, timeoutMs) {
  return new Promise((resolve, reject) => {
    // base64Data가 있으면 파일(비전) 포함, 없으면 텍스트만 전송(훨씬 빠름).
    const parts = base64Data
      ? [ { text: promptText }, { inline_data: { mime_type: mimeType, data: base64Data } } ]
      : [ { text: promptText } ];
    const body = JSON.stringify({
      contents: [{ parts }],
      // 레거시 thinkingConfig.thinkingBudget:0 은 Gemini 3.x에서 오류(429/400)를 유발하므로 제거.
      // 대신 출력 한도를 크게 잡아, 기본 '사고' 토큰이 출력을 잠식해 JSON이 잘리는 것을 방지.
      generationConfig: { temperature: 0, maxOutputTokens: 32768 },
    });
    const options = {
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    };
    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try {
          const data = Buffer.concat(chunks).toString('utf8');
          const resp = JSON.parse(data);
          if (resp.error) { reject(new Error(resp.error.message || 'Gemini API 오류')); return; }
          const text = (resp.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('') || '{}';
          const m = text.match(/\{[\s\S]*\}/);
          if (!m) throw new Error('JSON을 찾을 수 없습니다.');
          resolve(JSON.parse(m[0]));
        } catch (e) { reject(new Error(e.message)); }
      });
    });
    // 단일 요청이 멈춰 함수 전체가 Vercel 60초 한도에 걸려 죽는 것 방지(= 프런트 '서버 연결 오류')
    //   타임아웃은 남은 예산에 맞춰 동적으로 전달(기본 42초). 응답이 느린 모델도 충분히 기다리되 한도는 안 넘김.
    req.setTimeout(Math.max(8000, timeoutMs || 42000), () => { req.destroy(new Error('Gemini 응답 지연(timeout)')); });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}
// 재시도 + 모델 폴백 포함
// "high demand/overload"(503 UNAVAILABLE)는 구글 서버가 잠깐 붐비는 일시 현상 →
// 모델별로 최대 3회, 지수 백오프(2s→4s)로 재시도하고, 그래도 안 되면 다음 모델로 폴백.
async function callGemini(promptText, mimeType, base64Data, modelsOverride, maxReqMs) {
  let lastErr, sawOverload = false, timedOut = false;
  const MAX_ATTEMPTS = 3;
  const modelList = (Array.isArray(modelsOverride) && modelsOverride.length) ? modelsOverride : GEMINI_MODELS;
  const perReqCap = maxReqMs || 42000;   // 요청당 최대 대기(모델을 더 많이 시도하려면 짧게)
  // Vercel 60초 한도 전에 반드시 '응답'을 돌려주기 위한 전체 예산(초과하면 중단하고 안내 메시지 반환)
  const DEADLINE = Date.now() + 56000;
  outer:
  for (const model of modelList) {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      // 남은 예산(마감 1.5초 전까지). 5초도 안 남으면 더 시도하지 않고 안내 메시지 반환.
      const budget = DEADLINE - Date.now() - 1500;
      if (budget < 5000) { timedOut = true; break outer; }
      try {
        console.log(`[Gemini] 시도: ${model} (attempt ${attempt + 1}, budget ${Math.round(budget/1000)}s)`);
        const r = await callGeminiModel(promptText, mimeType, base64Data, model, Math.min(perReqCap, budget));
        console.log(`[Gemini] 성공: ${model}`);
        return r;
      } catch (err) {
        lastErr = err;
        if (/timeout/i.test(err.message)) timedOut = true;
        const overload = /overload|high demand|429|503|quota|unavailable/i.test(err.message);
        const retryable = overload || /rate|500|timeout/i.test(err.message);
        if (overload) sawOverload = true;
        console.warn(`[Gemini] 실패 (${model}): ${err.message.substring(0, 80)}`);
        const sleepMs = Math.min(1200 * (attempt + 1), 4000); // 1.2→2.4→3.6s
        if (retryable && attempt < MAX_ATTEMPTS - 1 && (Date.now() + sleepMs) < DEADLINE) {
          await new Promise(r => setTimeout(r, sleepMs));
        } else {
          break; // 재시도 불가·마지막 시도·예산 초과 → 다음 모델로 폴백
        }
      }
    }
  }
  // 과부하/지연/한도로 끝내 실패하면 실제 원인(상세)을 함께 담아 반환
  const detail = (lastErr && lastErr.message ? String(lastErr.message) : '').replace(/\s+/g, ' ').slice(0, 180);
  const isQuota = /quota|resource.?exhausted|exhausted|daily|per.?day|billing|limit exceeded|rate limit|too many requests/i.test(detail);
  if (sawOverload || timedOut) {
    const base = isQuota
      ? 'Gemini 사용량/요청 한도를 초과한 것 같습니다. 잠시 후·다음날 다시 시도하거나 API 키 요금제를 확인하세요.'
      : 'AI 서버가 일시적으로 혼잡하거나 응답이 지연됩니다. 20~30초 후 다시 시도해 주세요.';
    const e = new Error(base + (detail ? ` (상세: ${detail})` : ''));
    e.overloaded = true;
    throw e;
  }
  throw lastErr;
}

// ── MSDS 정부 API XML 파싱 헬퍼 ──
function parseXml(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : '';
}
function parseXmlAll(xml, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'gi');
  const results = [];
  let m;
  while ((m = re.exec(xml)) !== null) results.push(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim());
  return results;
}
function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      // Buffer 누적 → 한번에 UTF-8 디코딩 (멀티바이트 한글 안전)
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode >= 400) {
          // data.go.kr은 500 본문에 실제 사유(키 미등록·트래픽 초과 등)를 담아 보냄 → 같이 노출
          const detail = body.replace(/\s+/g, ' ').trim().slice(0, 300);
          reject(new Error(`KOSHA API 연결 실패 (HTTP ${res.statusCode}): ${detail || '응답 본문 없음. 키 전파 지연이거나 API 서버 점검 중일 수 있습니다.'}`));
        } else {
          resolve(body);
        }
      });
    }).on('error', reject);
  });
}

// ── POST /api/msds/extract — PDF 업로드 → OpenAI AI 추출 ──
// AI 추출 결과 정제 — AI가 부가문구를 같이 가져오는 복불복 문제를 코드로 확정 처리
function sanitizeMsds(d) {
  if (!d || typeof d !== 'object') return d;
  // 전화번호: 첫 번째 "전화번호 패턴"만 남김 (지역번호/대표번호 형식)
  if (d.companyPhone) {
    const m = String(d.companyPhone).match(/0\d{1,3}[-\s.)]*\d{3,4}[-\s.]*\d{4}/);
    d.companyPhone = m ? m[0].replace(/[\s.)]+/g, '-').replace(/-+/g, '-') : '';
  }
  // 신호어: 위험/경고만 허용, 그 외(없음·문장 등)는 빈 값
  if (d.signalWord && d.signalWord !== '위험' && d.signalWord !== '경고') d.signalWord = '';
  // 업체명: 괄호 부가설명·상담실 명칭 제거, 첫 줄만
  if (d.companyName) {
    d.companyName = String(d.companyName).split('\n')[0]
      .replace(/\((?:업무시간|소비자|상담).*?\)/g, '')
      .replace(/(소비자\s*상담실|고객센터|상담실)\s*[:：].*/g, '')
      .trim();
  }
  return d;
}

// ── AI 진단(관리자 전용) — 각 Gemini 모델이 되는지/몇 초 걸리는지 측정 ──
//   브라우저에서 /api/ai-diag 접속(로그인 상태) → 표로 결과 확인.
app.get('/api/ai-diag', async (req, res) => {
  if (deny(isAdminLevel(req), res, '관리자 전용입니다.')) return;
  const gkey = GEMINI_API_KEY;
  if (!gkey) return res.send('<pre>GEMINI_API_KEY 미설정</pre>');
  const candidates = [
    'gemini-3.8-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-flash-latest',
    'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.1-flash', 'gemini-3.1-pro',
  ];
  const testOne = (model) => new Promise((resolve) => {
    const t0 = Date.now();
    const body = JSON.stringify({ contents: [{ parts: [{ text: '아래 지시만 따르세요. 정확히 이 JSON만 출력: {"ok":true}' }] }], generationConfig: { temperature: 0, maxOutputTokens: 256 } });
    const r = https.request({
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/${model}:generateContent?key=${gkey}`,
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    }, (resp) => {
      const chunks = []; resp.on('data', c => chunks.push(c));
      resp.on('end', () => {
        const ms = Date.now() - t0; let out;
        try {
          const d = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (d.error) out = { model, ms, status: 'ERR', msg: (d.error.message || '').slice(0, 120) };
          else { const txt = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim(); out = { model, ms, status: txt ? 'OK' : 'EMPTY', msg: txt.slice(0, 60) }; }
        } catch (e) { out = { model, ms, status: 'PARSE', msg: e.message.slice(0, 120) }; }
        resolve(out);
      });
    });
    r.setTimeout(15000, () => r.destroy(new Error('timeout(15s)')));
    r.on('error', (e) => resolve({ model, ms: Date.now() - t0, status: 'FAIL', msg: (e.message || '').slice(0, 120) }));
    r.write(body); r.end();
  });
  // 병렬 실행(총 ~15초 내 완료, Vercel 60초 한도 안전)
  const results = await Promise.all(candidates.map(testOne));
  const rows = results.map(x => `<tr><td>${x.model}</td><td style="text-align:right">${x.ms}ms</td><td><b>${x.status}</b></td><td style="color:#666">${(x.msg||'').replace(/</g,'&lt;')}</td></tr>`).join('');
  res.send(`<!doctype html><meta charset="utf-8"><title>AI 진단</title>
    <body style="font-family:system-ui,sans-serif;max-width:820px;margin:24px auto;padding:0 16px">
    <h2>Gemini 모델 진단</h2>
    <p style="color:#555">OK=정상 · ERR=모델거부(메시지) · FAIL=연결실패 · timeout=20초 무응답. 이 표를 캡처해 보내주세요.</p>
    <table border="1" cellpadding="7" style="border-collapse:collapse;width:100%;font-size:14px">
    <tr style="background:#f0f3f8"><th>모델</th><th>응답시간</th><th>결과</th><th>메시지</th></tr>${rows}</table>
    </body>`);
});

app.post('/api/msds/extract', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  // Supabase 모드=memoryStorage(req.file.buffer) / 로컬=diskStorage(req.file.path)
  const cleanup = () => { if (req.file.path) fs.unlink(req.file.path, () => {}); };
  if (!AI_ENABLED) {
    cleanup();
    return res.status(503).json({ error: 'AI 키(GEMINI_API_KEY 또는 OPENAI_API_KEY)가 설정되지 않았습니다.' });
  }
  try {
    const pdfBuffer = req.file.buffer || fs.readFileSync(req.file.path);
    cleanup();

    // 1) 먼저 PDF에서 '텍스트'를 추출 시도 — 텍스트 PDF면 파일 통째 전송(느린 비전처리) 대신
    //    텍스트만 Gemini에 보내 훨씬 빠르고 안정적으로 분석(타임아웃 방지).
    let pdfText = '';
    if (pdfParse) {
      try { const parsed = await pdfParse(pdfBuffer); pdfText = String((parsed && parsed.text) || '').trim(); } catch (_) {}
    }
    let raw;
    if (GEMINI_API_KEY && pdfText.length >= 300) {
      // 텍스트 경로(빠름): 원문 텍스트를 프롬프트에 포함, 파일 전송 없음.
      const textPrompt = MSDS_PROMPT + '\n\n[분석할 MSDS 원문 텍스트]\n' + pdfText.slice(0, 40000);
      raw = await callGemini(textPrompt, null, null, MSDS_MODELS, 22000);
    } else {
      // 스캔본(텍스트 거의 없음) 등 → 파일(비전) 경로로 폴백.
      const pdfBase64 = pdfBuffer.toString('base64');
      raw = GEMINI_API_KEY
        ? await callGemini(MSDS_PROMPT, 'application/pdf', pdfBase64, MSDS_MODELS, 22000)
        : await callOpenAI(pdfBase64);
    }
    const result = sanitizeMsds(raw);
    res.json(result);
  } catch (err) {
    console.error('[MSDS extract]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── 질의회시(행정해석 Q&A) 관리 ──
//   PDF 업로드 → Gemini가 질의/회시/관련법령을 추출 → legal_qa 테이블 저장 → AI 근거 정리가 검색해 활용.
const LEGALQA_PROMPT =
  '당신은 한국 산업안전보건·노동 분야의 질의회시(행정해석) 문서를 구조화하는 전문가입니다.\n' +
  '첨부한 PDF 안에 들어있는 모든 질의회시 사례를 찾아 아래 JSON 형식으로만 반환하세요. 마크다운(```) 없이 순수 JSON만.\n' +
  '하나의 PDF에 여러 건이 있으면 모두 배열에 담고, 한 건이면 1개만 담으세요.\n' +
  '형식: {"items":[{"title":"질의 제목(한 줄 요약)","question":"질의 내용 전문","answer":"회시 내용 전문","law":"관련 법령·조문(쉼표로 구분)","sourceDate":"YYYY-MM-DD 또는 YYYY.MM.","sourceOrg":"회시 기관(예: 고용노동부, 안전보건공단)"}]}\n' +
  '규칙: 원문 내용을 요약하지 말고 최대한 그대로 담되, 머리글호(【질의】【회시】 등)는 제거. 날짜·기관·법령이 없으면 빈 문자열. 내용이 없으면 items는 빈 배열.';

app.post('/api/legal-qa/upload', upload.single('file'), async (req, res) => {
  // 질의회시 DB는 시스템 관리자 전용(소유자 확정 2026-12-22). 화면만 숨기면 주소를 직접 쳐서 뚫리므로 서버에서도 막는다.
  if (deny(roleOf(req) === 'admin', res, '질의회시 DB는 시스템 관리자만 사용할 수 있습니다.')) return;
  if (!req.file) return res.status(400).json({ ok: false, message: '파일이 없습니다.' });
  const cleanup = () => { if (req.file.path) fs.unlink(req.file.path, () => {}); };
  if (!GEMINI_API_KEY) { cleanup(); return res.status(503).json({ ok: false, needKey: true, message: 'GEMINI_API_KEY 미설정' }); }
  try {
    const pdfBuffer = req.file.buffer || fs.readFileSync(req.file.path);
    const pdfBase64 = pdfBuffer.toString('base64');
    cleanup();
    const raw = await callGemini(LEGALQA_PROMPT, 'application/pdf', pdfBase64);
    const items = Array.isArray(raw && raw.items) ? raw.items : (Array.isArray(raw) ? raw : []);
    const who = String(req.body && req.body.createdBy || '').slice(0, 100);
    const fileName = (req.file.originalname || '').slice(0, 200);
    let saved = 0;
    for (const it of items) {
      const q = String(it.question || '').trim();
      const a = String(it.answer || '').trim();
      if (!q && !a) continue;
      await pool.query(
        `INSERT INTO legal_qa (title, question, answer, law, "sourceDate", "sourceOrg", "fileName", "createdBy", "createdAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8, NOW()::TEXT)`,
        [String(it.title || '').slice(0, 300), q, a, String(it.law || '').slice(0, 500),
         String(it.sourceDate || '').slice(0, 40), String(it.sourceOrg || '').slice(0, 100), fileName, who]
      );
      saved++;
    }
    res.json({ ok: true, saved, found: items.length, fileName });
  } catch (err) {
    console.error('[legal-qa/upload]', err.message);
    res.status(500).json({ ok: false, message: '추출/저장 중 오류: ' + err.message });
  }
});

app.get('/api/legal-qa', async (req, res) => {
  // 질의회시 DB는 시스템 관리자 전용(소유자 확정 2026-12-22). 화면만 숨기면 주소를 직접 쳐서 뚫리므로 서버에서도 막는다.
  if (deny(roleOf(req) === 'admin', res, '질의회시 DB는 시스템 관리자만 사용할 수 있습니다.')) return;
  try {
    const q = String(req.query.q || '').trim();
    let r;
    if (q) {
      const like = '%' + q.replace(/[%_]/g, '') + '%';
      r = await pool.query(
        `SELECT * FROM legal_qa WHERE title ILIKE $1 OR question ILIKE $1 OR answer ILIKE $1 OR law ILIKE $1 ORDER BY id DESC LIMIT 500`, [like]);
    } else {
      r = await pool.query(`SELECT * FROM legal_qa ORDER BY id DESC LIMIT 500`);
    }
    res.json({ ok: true, items: r.rows });
  } catch (e) { res.status(500).json({ ok: false, message: e.message }); }
});

app.delete('/api/legal-qa/:id', async (req, res) => {
  // 질의회시 DB는 시스템 관리자 전용(소유자 확정 2026-12-22). 화면만 숨기면 주소를 직접 쳐서 뚫리므로 서버에서도 막는다.
  if (deny(roleOf(req) === 'admin', res, '질의회시 DB는 시스템 관리자만 사용할 수 있습니다.')) return;
  try {
    await pool.query('DELETE FROM legal_qa WHERE id=$1', [parseInt(req.params.id)]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok: false, message: e.message }); }
});

// ── POST /api/substances/judge — 성분 목록 규제 판정 (작업환경측정/특수건강진단 등) ──
//  body: { components:[{name,cas,content}], product:{name,manufacturer,revisionDate} }
app.post('/api/substances/judge', (req, res) => {
  try {
    const components = Array.isArray(req.body.components) ? req.body.components : [];
    const result = judge.judgeAll(components, req.body.product || {});
    res.json(result);
  } catch (err) {
    console.error('[substances/judge]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/substances/meta — 데이터 기준일·출처 ──
app.get('/api/substances/meta', (req, res) => {
  res.json(judge.meta());
});

// ── 안전보건법령 스마트검색 (공공데이터포털 KOSHA OpenAPI 프록시) ──
//   공개 API(apis.data.go.kr/B552468/srch/smartSearch)를 서버에서 호출해 CORS·인증키 노출 없이 중계.
//   인증키 환경변수: law_key / LAW_KEY / KOSHA_API_KEY 중 아무거나(공공데이터포털 serviceKey, URL 인코딩된 값 권장).
// ── 법령 검색 결과 서버 캐시(메모리) — 같은 검색은 일정 시간 외부 기관에 다시 묻지 않음 ──
//   성공(ok:true) 응답만 저장, 진단(?debug) 요청은 제외. 서버리스 인스턴스가 살아있는 동안 유지.
const legalCache = new Map();
const legalCacheJson = (ttlMs) => (req, res, next) => {
  if (req.query.debug) return next();
  const key = req.path + '?' + Object.keys(req.query).sort().map(k => k + '=' + req.query[k]).join('&');
  const hit = legalCache.get(key);
  if (hit && hit.exp > Date.now()) { res.set('X-Cache', 'HIT'); return res.json(hit.body); }
  if (hit) legalCache.delete(key);
  const orig = res.json.bind(res);
  res.json = (body) => {
    if (body && body.ok === true && res.statusCode < 400) {
      if (legalCache.size >= 500) legalCache.delete(legalCache.keys().next().value);
      legalCache.set(key, { body, exp: Date.now() + ttlMs });
    }
    return orig(body);
  };
  next();
};

app.get('/api/kosha-search', legalCacheJson(10 * 60 * 1000), async (req, res) => {
  try {
    const key = process.env.law_key || process.env.LAW_KEY || process.env.KOSHA_API_KEY;
    if (!key) return res.json({ ok: false, needKey: true, message: 'KOSHA_API_KEY 미설정' });
    const searchValue = String(req.query.searchValue || '').trim();
    if (!searchValue) return res.status(400).json({ ok: false, message: '검색어를 입력하세요.' });
    const category = String(req.query.category || '0');
    const pageNo = String(parseInt(req.query.pageNo) || 1);
    const numOfRows = String(Math.min(parseInt(req.query.numOfRows) || 10, 50));
    const params = `pageNo=${pageNo}&numOfRows=${numOfRows}&searchValue=${encodeURIComponent(searchValue)}&category=${encodeURIComponent(category)}&type=json`;
    // serviceKey는 발급값 그대로 사용(이미 URL 인코딩된 키 가정 → 재인코딩하지 않음)
    const url = `http://apis.data.go.kr/B552468/srch/smartSearch?serviceKey=${key}&${params}`;
    const r = await fetch(url);
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); }
    catch (e) {
      return res.json({ ok: false, message: '공공데이터포털 응답 형식 오류입니다. 인증키와 활용신청 승인 상태를 확인하세요.', raw: String(text).slice(0, 300) });
    }
    const resp = data.response || {};
    const head = resp.header || {};
    if (head.resultCode && String(head.resultCode) !== '00') {
      return res.json({ ok: false, message: `공공데이터포털 오류(${head.resultCode}): ${head.resultMsg || ''}`.trim() });
    }
    const body = resp.body || {};
    const toArr = (x) => (x == null ? [] : (Array.isArray(x) ? x : [x]));
    const items = toArr(body.items && body.items.item);
    const media = toArr(body.total_media && (body.total_media.media || body.total_media));
    // 진단용: KOSHA가 실제로 무엇을 반환하는지 확인(별표 색인 여부 등)
    if (req.query.debug === '1') {
      return res.json({
        ok: true, debug: true, category, totalCount: body.totalCount || 0,
        categoryCount: body.categorycount || body.categoryCount || {},
        associated: toArr(body.associated_word),
        titles: items.slice(0, 25).map(it => ({ cat: it.category, title: String(it.title || '').replace(/<[^>]*>/g, ''), clen: String(it.content || '').length, hlen: String(it.highlight_content || '').length, hasLink: !!(Array.isArray(it.filepath) ? it.filepath[0] : it.filepath) })),
      });
    }
    res.json({
      ok: true,
      totalCount: body.totalCount || 0,
      pageNo: body.pageNo || pageNo,
      numOfRows: body.numOfRows || numOfRows,
      categoryCount: body.categorycount || body.categoryCount || {},
      associated: toArr(body.associated_word),
      items, media,
    });
  } catch (e) {
    console.error('[kosha-search]', e.message);
    res.status(500).json({ ok: false, message: '검색 중 오류: ' + e.message });
  }
});

// ── AI 근거 정리 (Gemini) ──
//   질문을 받아 KOSHA 안전보건법령 스마트검색으로 근거 자료를 모은 뒤, Gemini가 근거 기반으로 정리.
//   환경변수: GEMINI_API_KEY (또는 gemini_key / GOOGLE_API_KEY) · 근거수집은 기존 KOSHA 키 사용.
app.get('/api/ai-legal', async (req, res) => {
  try {
    const gkey = process.env.GEMINI_API_KEY || process.env.gemini_key || process.env.GOOGLE_API_KEY || process.env.gemini_api_key;
    if (!gkey) return res.json({ ok: false, needKey: true, message: 'GEMINI_API_KEY 미설정' });
    const q = String(req.query.q || req.query.question || '').trim();
    if (!q) return res.status(400).json({ ok: false, message: '질문을 입력하세요.' });

    // 약칭 자동 확장(검색 정확도) — 중처법→중대재해처벌법 등
    const normQ = q
      .replace(/중처법/g, '중대재해처벌법')
      .replace(/산안법/g, '산업안전보건법')
      .replace(/안전보건법(?!령|규칙)/g, '산업안전보건법')
      .replace(/기준규칙/g, '안전보건기준규칙');

    // 줄바꿈 표시(<br/>)가 &lt;br/&gt; 처럼 바뀌어 오기도 해서 글자를 먼저 되돌린 뒤 지운다(<개정 …> 같은 법령 표기는 남김)
    const stripTags = (s) => { let t = String(s || ''); for (let k = 0; k < 2; k++) t = t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
      return t.replace(/<\/?em(?:\s[^<>]*)?>/gi, '').replace(/<\/?(?:p|div|span|a|b|i|u|s|strong|em|font|center|pre|img|table|tbody|thead|tr|td|th|ul|ol|li|h[1-6]|sup|sub|br|hr|script|style)(?:\s[^<>]*)?\/?>/gi, ' ').replace(/\s+/g, ' ').trim(); };

    // 1) 근거 자료 수집 — KOSHA 안전보건법령 스마트검색(전체 분류)
    const CAT_LABEL = { '0': '전체', '1': '산업안전보건법', '2': '시행령', '3': '시행규칙', '4': '안전보건기준규칙', '5': '고시·훈령·예규', '6': '미디어', '7': 'KOSHA GUIDE', '8': '중대재해처벌법', '9': '중대재해처벌법 시행령', '11': '유해·위험작업 취업제한 규칙' };
    const sources = [];
    const koshaKey = process.env.law_key || process.env.LAW_KEY || process.env.KOSHA_API_KEY;
    if (koshaKey) {
      try {
        const kurl = `http://apis.data.go.kr/B552468/srch/smartSearch?serviceKey=${koshaKey}&pageNo=1&numOfRows=25&searchValue=${encodeURIComponent(normQ)}&category=0&type=json`;
        const kr = await fetch(kurl);
        const kd = JSON.parse(await kr.text());
        const body = (kd.response && kd.response.body) || {};
        const toArr = (x) => (x == null ? [] : (Array.isArray(x) ? x : [x]));
        // 공식 법령(법·령·규칙·기준규칙·중처법·취업제한·고시) 우선, KOSHA GUIDE는 뒤. 미디어(포스터·영상)는 근거에서 제외.
        const PRIO = { '1': 1, '2': 2, '3': 3, '4': 4, '8': 5, '9': 6, '11': 7, '5': 8, '7': 9 };
        const cand = toArr(body.items && body.items.item)
          .filter(it => String(it.category) !== '6')
          .map(it => ({ it, full: (stripTags(it.content) || stripTags(it.highlight_content)) }))
          .filter(x => x.full && x.full.length > 20)   // 제목만 있고 내용 없는 자료 제외
          .sort((a, b) => (PRIO[String(a.it.category)] || 99) - (PRIO[String(b.it.category)] || 99))
          .slice(0, 12);
        cand.forEach(({ it, full }) => {
          const link = Array.isArray(it.filepath) ? it.filepath[0] : it.filepath;
          sources.push({
            title: stripTags(it.title),
            category: CAT_LABEL[String(it.category)] || String(it.category || ''),
            content: full.slice(0, 1600),
            link: link || '',
          });
        });
      } catch (e) { /* 근거 수집 실패해도 계속 진행 */ }
    }

    // 1-2) 질의회시(행정해석 Q&A) — 질문 키워드가 충분히 맞는 것만 보충으로 추가(일반어 하나로 엉뚱한 자료 끌려오는 것 방지)
    try {
      const terms = normQ.replace(/[%_]/g, ' ').split(/\s+/).map(t => t.trim()).filter(t => t.length >= 2).slice(0, 6);
      if (terms.length) {
        const conds = []; const vals = [];
        terms.forEach(t => { vals.push('%' + t + '%'); const i = vals.length; conds.push(`(title ILIKE $${i} OR question ILIKE $${i} OR answer ILIKE $${i} OR law ILIKE $${i})`); });
        const qr = await pool.query(`SELECT title, question, answer, law, "sourceDate", "sourceOrg" FROM legal_qa WHERE ${conds.join(' OR ')} LIMIT 30`, vals);
        // 질문 키워드가 몇 개나 담겼는지 점수화 → 여러 개 맞는 것만(일반어 1개 매칭은 제외)
        const need = terms.length <= 1 ? 1 : 2;
        const scored = qr.rows.map(row => {
          const hay = `${row.title || ''} ${row.question || ''} ${row.answer || ''} ${row.law || ''}`.toLowerCase();
          const score = terms.filter(t => hay.includes(t.toLowerCase())).length;
          return { row, score };
        }).filter(x => x.score >= need).sort((a, b) => b.score - a.score).slice(0, 3);
        scored.forEach(({ row }) => {
          const body = `[질의] ${String(row.question || '').slice(0, 800)}\n[회시] ${String(row.answer || '').slice(0, 1000)}`;
          sources.push({   // 법령 근거 뒤(보충 자료)로 배치
            title: (row.title || '질의회시') + (row.sourceDate ? ` (${row.sourceDate})` : ''),
            category: '질의회시(보충)',
            content: (row.law ? `관련법령: ${row.law}\n` : '') + body,
            link: '',
          });
        });
      }
    } catch (e) { /* 질의회시 조회 실패해도 계속 */ }

    if (sources.length === 0) {
      return res.json({ ok: true, answer: '', noSource: true, sources: [], message: '관련 법령 자료를 찾지 못했습니다. 검색어를 바꿔 다시 질문해 주세요.' });
    }

    // 2) Gemini에 근거 기반 정리 요청
    const context = sources.map((s, i) => `[자료 ${i + 1}] (${s.category}) ${s.title}\n${s.content}`).join('\n\n');
    const prompt =
      '당신은 한국의 산업안전보건 법령 실무 전문가입니다. 아래 "자료"를 근거로, 현장 담당자가 바로 이해하고 쓸 수 있게 답하세요.\n\n' +
      '[답변 원칙]\n' +
      '1) 결론부터. 첫 1~2문장에 핵심 답을 먼저 쓴다. "의무 있음/없음/조건부", "처벌 가능/불가"를 명확히.\n' +
      '2) 처벌·불이익을 물으면 반드시 둘을 구분한다.\n' +
      '   · 직접 제재: 그 행위 자체에 바로 걸리는 과태료·벌칙 조항이 있는가(있으면 조문·금액, 없으면 "직접 조항은 없음"이라고 분명히).\n' +
      '   · 간접 리스크: 감독 시 시정명령·과태료 대상이 될 수 있는지, 그리고 "사고(재해) 발생 시 안전보건 의무 위반(과실)을 입증하는 불리한 정황으로 작용해 처벌 수위가 높아진다"는 점.\n' +
      '3) 중대재해처벌법과 산업안전보건법이 함께 걸리면 구조를 구분해 설명한다.\n' +
      '   · 중대재해처벌법: 결과범 — 의무 위반 + 중대재해 발생 + 인과관계가 모두 있어야 형사처벌. 재해가 없으면 이 법으로는 처벌 불가.\n' +
      '   · 산업안전보건법: 행위범 — 의무(안전보건조치·위험성평가·관리감독자 지정 등) 미이행 자체가 독립된 위반이라, 사고가 없어도 시정명령·과태료 대상.\n' +
      '4) 길이는 질문에 맞춘다. 단순한 질문이면 소제목 없이 3~5문장으로 간결하게. 복잡하면 **결론** / **근거 법령** / **실무 포인트** 소제목(굵게)으로 나눠 쓴다. 불필요하게 늘리지 않는다.\n\n' +
      '[정확성 규칙]\n' +
      '- 구체적 수치·기준·조문번호·과태료 금액은 자료에 있는 그대로만 쓴다. 자료에 없는 숫자는 지어내지 않는다(없으면 "구체 기준은 원문 확인 필요"로 둔다).\n' +
      '- 다만 위 2)·3)처럼 널리 확립된 법 구조·실무 해석은 설명해도 된다. 확신이 약하면 단정하지 말고 "일반적으로/통상"으로 표현한다.\n' +
      '- 근거의 중심은 법령·조문(산업안전보건법·시행령·시행규칙·기준규칙·중대재해처벌법 등). "질의회시(보충)"는 참고용이며, 관련 있을 때만 끝에 **참고 질의회시**로 짧게 덧붙인다(없으면 생략).\n' +
      '- 쉽고 명확한 한국어. 대시(—) 기호는 쓰지 말고 가운뎃점(·)이나 번호를 쓴다.\n' +
      '- 맨 마지막 줄에 "※ 이 답변은 참고용이며, 구체적 판단은 원문과 전문가 확인이 필요합니다." 를 붙인다.\n\n' +
      '[질문]\n' + q + '\n\n[자료]\n' + context;

    // 모델 폴백 — 유효한 3.x 계열만(옛 2.0/2.5는 제공 중단). 중복 제거.
    const base = (typeof GEMINI_MODELS !== 'undefined' && GEMINI_MODELS.length)
      ? GEMINI_MODELS : ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.7-flash'];
    const models = [...new Set(['gemini-3.8-flash', 'gemini-flash-latest', ...base])];
    let answer = '', lastErr = '', overloaded = false, quota = false;
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    // 과부하는 잠깐이므로 마감시간(약 40초) 안에서 모델을 바꿔가며 끈질기게 재시도.
    //   (Vercel 함수 60초 제한 — 마감 40초 + 요청 타임아웃 15초 = 최대 55초로 여유 확보)
    const DEADLINE = Date.now() + 40000;
    outer:
    for (const model of models) {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (Date.now() > DEADLINE) break outer;
        try {
          const gurl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(gkey)}`;
          // 요청 하나가 늘어져 전체 예산을 먹지 않도록 15초 타임아웃
          const ctl = new AbortController();
          const to = setTimeout(() => ctl.abort(), 15000);
          let gd;
          try {
            const gr = await fetch(gurl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.25, maxOutputTokens: 2400 } }),
              signal: ctl.signal,
            });
            gd = await gr.json();
          } finally { clearTimeout(to); }
          if (gd.error) {
            lastErr = gd.error.message || '';
            const isQuota = /quota|resource_exhausted|billing|limit exceeded|daily/i.test(lastErr);
            const over = /high demand|overload|unavailable|try again|429|503|rate/i.test(lastErr);
            if (isQuota) { quota = true; break; }             // 일일/요금 한도 → 다음 모델 시도(다른 모델은 한도 남아있을 수 있음)
            if (over) {
              overloaded = true;
              const sleepMs = 1200 * Math.pow(2, attempt);   // 1.2s → 2.4s → 4.8s 지수 백오프
              if (attempt < 2 && (Date.now() + sleepMs) < DEADLINE) { await sleep(sleepMs); continue; }
              break;   // 이 모델은 계속 붐빔 → 다음 모델로
            }
            break; // 모델 중단/미지원 등 → 다음 모델
          }
          answer = ((gd.candidates && gd.candidates[0] && gd.candidates[0].content && gd.candidates[0].content.parts) || []).map(p => p.text).join('').trim();
          if (answer) break outer;
          break;
        } catch (e) {
          lastErr = (e && e.name === 'AbortError') ? '응답 지연(timeout)' : (e && e.message) || String(e);
          const sleepMs = 900 * (attempt + 1);
          if (attempt < 2 && (Date.now() + sleepMs) < DEADLINE) await sleep(sleepMs);
        }
      }
    }
    if (!answer) {
      if (quota && !overloaded) return res.json({ ok: false, message: 'Gemini 일일 사용량(무료 한도)을 초과한 것 같아요. 잠시 후(또는 다음날) 다시 시도하거나, API 키의 요금제를 확인해 주세요.', sources });
      if (overloaded) return res.json({ ok: false, overloaded: true, message: 'AI 서버가 일시적으로 혼잡합니다. 20~30초 뒤 다시 질문해 주세요.', sources });
      return res.json({ ok: false, message: 'Gemini 오류: ' + String(lastErr).slice(0, 200), sources });
    }
    res.json({ ok: true, answer, sources });
  } catch (e) {
    console.error('[ai-legal]', e.message);
    res.status(500).json({ ok: false, message: 'AI 처리 중 오류: ' + e.message });
  }
});

// ── AI 답변에 적힌 조문이 법령 원문에 있는지 확인 ──
app.post('/api/law-cite-check', async (req, res) => {
  const oc = process.env.LAWGO_OC || process.env.lawgo_oc || process.env.LAW_GO_OC || process.env.LAW_OC;
  if (!oc) return res.json({ ok: false, message: '법령정보센터 인증키가 없습니다.' });
  try {
    res.json({ ok: true, cites: await require('./lawcite').checkCites(String((req.body && req.body.text) || '').slice(0, 20000), oc) });
  } catch (e) {
    console.error('[law-cite]', e.message);
    res.status(500).json({ ok: false, message: '조문 확인 중 오류가 났습니다.' });
  }
});

// ── 국가법령정보센터(law.go.kr) 법령 검색 프록시 ──
//   공동활용 OpenAPI. 인증키(OC)는 환경변수 LAWGO_OC(= open.law.go.kr 신청 ID, 보통 이메일 앞부분).
//   법령상세링크를 그대로 사용해 실제 법령 원문 페이지로 딥링크.
app.get('/api/lawgo-search', legalCacheJson(10 * 60 * 1000), async (req, res) => {
  try {
    const oc = process.env.LAWGO_OC || process.env.lawgo_oc || process.env.LAW_GO_OC || process.env.LAW_OC;
    if (!oc) return res.json({ ok: false, needKey: true, message: 'LAWGO_OC 미설정' });
    const query = String(req.query.query || '').trim();
    if (!query) return res.status(400).json({ ok: false, message: '검색어를 입력하세요.' });
    const page = String(parseInt(req.query.page) || 1);
    const target = String(req.query.target || 'law'); // law(법령) / admrul(행정규칙) / prec(판례)
    // 안전·보건·노무 관련만 남기므로 후보를 넉넉히(최대 50) 받아 서버에서 거른다.
    const display = String(Math.min(Math.max(parseInt(req.query.display) || 20, 50), 50));
    const search = req.query.search === '2' ? '2' : '1'; // 1=제목(법령명), 2=본문(내용)
    const base = (req.query.https === '1' ? 'https' : 'http') + '://www.law.go.kr';
    const url = `${base}/DRF/lawSearch.do?OC=${encodeURIComponent(oc)}&target=${encodeURIComponent(target)}&type=XML&search=${search}&display=${display}&page=${page}&query=${encodeURIComponent(query)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/xml,text/xml,*/*' } });
    // EUC-KR 가능성 대비: 바이트로 받아 UTF-8 우선 디코드, 한글 태그가 깨지면 EUC-KR로 재디코드
    const buf = Buffer.from(await r.arrayBuffer());
    let xml = buf.toString('utf8');
    if (!/<법령명한글>|<행정규칙명>|<사건명>|<totalCnt>/.test(xml)) {
      try { const dec = new TextDecoder('euc-kr'); const alt = dec.decode(buf); if (/<법령명한글>|<행정규칙명>|<사건명>|<totalCnt>/.test(alt)) xml = alt; } catch (_) {}
    }
    // 진단 모드: 실제 응답 확인용 (?debug=1)
    if (req.query.debug) {
      return res.json({ ok: true, debug: true, status: r.status, contentType: r.headers.get('content-type') || '',
        url: url.replace(encodeURIComponent(oc), '***').replace(oc, '***'), length: xml.length, sample: xml.slice(0, 1800) });
    }
    // ── 범용 파서(자료형 무관) ──
    const decodeEnt = (s) => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
    const clean = (s) => decodeEnt(String(s).replace(/<!\[CDATA\[|\]\]>/g, '').trim());
    const pick = (b, tag) => { const m = b.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>')); return m ? clean(m[1]) : ''; };
    const byTags = (b, tags) => { for (const t of tags) { const v = pick(b, t); if (v) return v; } return ''; };
    const bySuffix = (b, suf) => { const m = b.match(new RegExp('<([^<>/\\s]*' + suf + ')>([\\s\\S]*?)</\\1>')); return m ? clean(m[2]) : ''; };
    // 결과 항목 태그 자동 감지(각 항목이 id="N" 속성을 가짐)
    const itemTagMap = { law: 'law', admrul: 'admrul', prec: 'prec', detc: 'Detc', expc: 'expc', decc: 'decc' };
    let itemTag = (xml.match(/<([A-Za-z가-힣]+)\s+id="\d+">/) || [])[1] || itemTagMap[target] || 'law';
    const blockRe = new RegExp('<' + itemTag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + itemTag + '>', 'g');
    const blocks = []; let bm; while ((bm = blockRe.exec(xml)) !== null) blocks.push(bm[1]);
    if (blocks.length === 0) {
      // 정말 0건인 응답은 실패가 아니다(화면이 '불러오지 못했습니다'로 안내하지 않게). 검색어 글자로 인증 문제라 오해하지 않도록 먼저 본다
      if (/<totalCnt>\s*(?:<!\[CDATA\[)?\s*0\s*(?:\]\]>)?\s*<\/totalCnt>/.test(xml)) return res.json({ ok: true, target, totalCount: 0, items: [] });
      const authIssue = /<\s*html|등록되지 않은|미등록|인증|권한|로그인|사용자|승인/i.test(xml);
      return res.json({
        ok: false,
        message: authIssue
          ? '국가법령정보센터에서 결과를 받지 못했습니다. 인증(OC) 또는 공동활용 승인/해당 API 신청 상태를 확인하세요.'
          : '검색 결과가 없거나 응답 형식이 예상과 다릅니다.',
        raw: String(xml).slice(0, 300),
      });
    }
    const totalMatch = xml.match(/<totalCnt>(\d+)<\/totalCnt>/);
    const items = blocks.map(b => {
      const caseNo = byTags(b, ['사건번호', '안건번호', '의안번호']);
      // 제목: 알려진 후보 → '…명'/'…제목'으로 끝나는 임의 태그 → 사건번호 순으로 폭넓게
      let name = byTags(b, ['법령명한글', '행정규칙명', '사건명', '안건명', '제목', '법령명', '사건명칭', '민원표제', '안건표제']);
      if (!name) { const m = b.match(/<([^<>/\s]*(?:제목|명))>([\s\S]*?)<\/\1>/); if (m && !/기관명|부처명|법원명|신청인|피신청/.test(m[1])) name = clean(m[2]); }
      if (!name) name = caseNo;
      return {
        name,
        org: byTags(b, ['법원명', '질의기관명', '회신기관명', '소관부처명', '처리기관명', '담당부처명', '기관명']),
        date: byTags(b, ['선고일자', '종국일자', '의결일자', '회신일자', '결정일자', '등록일', '결정일', '처리일자', '재결일자', '시행일자', '발령일자']),
        caseNo,
        kind: byTags(b, ['법령구분명', '사건종류명', '행정규칙종류', '사건종류', '해석구분']),
        mst: pick(b, '법령일련번호'),
        id: pick(b, '법령ID') || bySuffix(b, '일련번호'),
      };
    }).filter(x => x.name || x.caseNo || x.id);
    // ── 안전·보건·노무 관련만 남기기 ──
    //   국가법령정보센터는 모든 분야의 법을 반환하므로, 소관부처(고용노동부 등) 또는
    //   법령명/사건명에 안전보건·노무 키워드가 있는 것만 통과시킨다.
    const LABOR_ORG = /고용노동부|안전보건공단|산업안전보건공단|근로복지공단/;
    const LABOR_NAME = /산업안전|안전보건|산업재해|중대재해|재해보상|근로|노동|노무|임금|퇴직급여|퇴직연금|고용보험|고용정책|고용상|직업안정|직업능력|파견근로|기간제|단시간|남녀고용|고용평등|일·?가정|노사|노동조합|산재|진폐|석면|작업환경|유해인자|유해·?위험|직업병|과로|감정노동|작업중지|위험성평가|안전관리자|보건관리자|근로감독|최저임금|임금채권|외국인근로|가사근로/;
    // 관련법(타 부처 소관이나 산업현장 안전·보건과 직접 연관) — 화학물질·고압가스·위험물·전기·승강기 등
    const RELATED_NAME = /화학물질|유해화학|화학사고|고압가스|액화석유가스|액화가스|위험물|전기안전|승강기|기계설비|건설기술\s*진흥|시설물의\s*안전|생활화학제품|석면안전|방사선|원자력안전|소방시설/;
    const isLaborRelated = (it) => LABOR_ORG.test(it.org || '') || LABOR_NAME.test(it.name || '') || RELATED_NAME.test(it.name || '');
    const laborItems = items.filter(isLaborRelated);
    res.json({ ok: true, target, laborFiltered: true, rawCount: items.length,
      totalCount: laborItems.length, page: parseInt(page), items: laborItems });
  } catch (e) {
    console.error('[lawgo-search]', e.message);
    res.status(500).json({ ok: false, message: '검색 중 오류: ' + e.message });
  }
});

// ── 국가법령정보센터 본문(조문) 조회 — 앱 안에서 법령 내용 읽기 ──
//   lawService.do(본문 API). '본문 XML' 활용 권한이 있어야 동작.
app.get('/api/lawgo-detail', legalCacheJson(60 * 60 * 1000), async (req, res) => {
  try {
    const oc = process.env.LAWGO_OC || process.env.lawgo_oc || process.env.LAW_GO_OC || process.env.LAW_OC;
    if (!oc) return res.json({ ok: false, needKey: true, message: 'LAWGO_OC 미설정' });
    const target = String(req.query.target || 'law');
    const mst = String(req.query.mst || '').trim();
    const id = String(req.query.id || '').trim();
    if (!mst && !id) return res.status(400).json({ ok: false, message: '식별번호(mst/id)가 필요합니다.' });
    const idParam = (target === 'law' && mst) ? `MST=${encodeURIComponent(mst)}` : `ID=${encodeURIComponent(id || mst)}`;
    const url = `http://www.law.go.kr/DRF/lawService.do?OC=${encodeURIComponent(oc)}&target=${encodeURIComponent(target)}&type=XML&${idParam}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/xml,text/xml,*/*' } });
    const buf = Buffer.from(await r.arrayBuffer());
    let xml = buf.toString('utf8');
    if (!/<조문|<법령|<행정규칙|조문내용|판례내용|판시사항/.test(xml)) {
      try { const alt = new TextDecoder('euc-kr').decode(buf); if (/<조문|<법령|조문내용/.test(alt)) xml = alt; } catch (_) {}
    }
    if (req.query.debug) {
      return res.json({ ok: true, debug: true, status: r.status, contentType: r.headers.get('content-type') || '', length: xml.length, sample: xml.slice(0, 2500) });
    }
    const decodeEnt = (s) => String(s).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
    const pick = (b, tag) => { const m = b.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>')); return m ? decodeEnt(m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim()) : ''; };
    const name = pick(xml, '법령명_한글') || pick(xml, '법령명한글') || pick(xml, '행정규칙명') || pick(xml, '사건명') || pick(xml, '안건명');
    const effDate = pick(xml, '시행일자') || pick(xml, '발령일자') || pick(xml, '선고일자') || pick(xml, '종국일자') || pick(xml, '의결일자') || pick(xml, '회신일자');

    // 법령/행정규칙 외(판례·헌재·해석·심판·각 위원회 결정문): 섹션형 본문
    if (!['law', 'admrul'].includes(target)) {
      const candidates = [
        '판시사항', '판결요지', '참조조문', '참조판례', '판례내용', '전문',          // 판례
        '쟁점', '결정요지', '종국결과', '주문', '이유', '재판관',                    // 헌재결정례
        '질의요지', '회답', '안건명',                                                // 법령해석례
        '재결요지', '청구취지',                                                      // 행정심판례
        '제목', '결정요지', '주문', '이유', '결정문내용', '재결내용', '의결내용', '내용', // 위원회 결정문(노동위 등)
      ];
      const seen = new Set(); const sections = [];
      for (const t of candidates) { if (seen.has(t)) continue; seen.add(t); const v = pick(xml, t); if (v) sections.push({ title: t, content: v }); }
      if (sections.length === 0) {
        const authIssue = /html|등록되지|미등록|인증|권한|로그인|승인/i.test(xml);
        return res.json({ ok: false, message: authIssue ? "본문 조회 권한('본문 XML')이 필요하거나 인증 문제입니다." : '본문을 가져오지 못했습니다(원문에서 확인하세요).', raw: xml.slice(0, 300) });
      }
      return res.json({ ok: true, name, effDate, prec: true, sections });
    }

    // 법령/행정규칙: 조문단위
    const articles = [];
    const artRe = /<조문단위[^>]*>([\s\S]*?)<\/조문단위>/g; let m;
    while ((m = artRe.exec(xml)) !== null) {
      const blk = m[1];
      // 조문내용에는 제목만 있고 항·호·목은 따로 오므로, 원문 순서대로 모두 모은다
      const content = [...blk.matchAll(/<(조문내용|항내용|호내용|목내용)>([\s\S]*?)<\/\1>/g)]
        .map(x => decodeEnt(x[2].replace(/<!\[CDATA\[|\]\]>/g, '').trim())).filter(Boolean).join('\n');
      if (content) articles.push({ no: pick(blk, '조문번호'), title: pick(blk, '조문제목'), content });
    }
    if (articles.length === 0) {
      const cRe = /<조문내용[^>]*>([\s\S]*?)<\/조문내용>/g; let mm;
      while ((mm = cRe.exec(xml)) !== null) { const c = decodeEnt(mm[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim()); if (c) articles.push({ content: c }); }
    }
    // 부칙(있으면 마지막에 하나로)
    const buchik = pick(xml, '부칙내용');
    if (articles.length === 0) {
      const authIssue = /html|등록되지|미등록|인증|권한|로그인|승인/i.test(xml);
      return res.json({ ok: false, message: authIssue ? "본문 조회 권한('본문 XML')이 필요하거나 인증 문제입니다." : '본문을 가져오지 못했습니다.', raw: xml.slice(0, 300) });
    }
    res.json({ ok: true, name, effDate, count: articles.length, articles, buchik: buchik || '' });
  } catch (e) {
    console.error('[lawgo-detail]', e.message);
    res.status(500).json({ ok: false, message: '본문 조회 오류: ' + e.message });
  }
});

// ── MSDS 관리대장 (사업장별 물질 목록) ──
app.get('/api/msds-ledger', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM msds_ledger ORDER BY "사업장명" ASC, id DESC');
    const acc = await fieldDocAccess(req, { view: true });
    const canView = await siteDocViewer(req);
    res.json({ items: result.rows.filter(canView).map(r => ({ ...r, canEdit: acc.edit(r), canDelete: acc.del(r) })) });
  } catch (e) {
    console.error('GET /api/msds-ledger 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/msds-ledger', async (req, res) => {
  if (deny(!isReadOnlyRole(req), res, '열람 전용 계정은 저장할 수 없습니다.')) return;
  try {
    const b = req.body || {};
    // 담당 사업장에만 올린다(소유자 지시 2026-12-30). 노무지원·인사·교육 담당 등은 계정에 지정된 사업장만
    const siteId = /^\d{1,9}$/.test(String(b['siteId'])) ? Number(b['siteId']) : 0;
    const site = (await pool.query('SELECT id, name FROM sites WHERE id=$1', [siteId])).rows[0];
    if (!site) return res.status(400).json({ error: '사업장을 목록에서 골라 주세요.' });
    const scope = await riskReadScope(req);   // null = 전체
    if (deny(!scope || scope.ids.has(String(site.id)), res, 'MSDS는 담당 사업장에만 올릴 수 있습니다. 담당 사업장이 맞으면 관리자에게 계정의 담당 사업장 지정을 요청해 주세요.')) return;
    const result = await pool.query(
      `INSERT INTO msds_ledger (
        "siteId","사업장명","부서","제품명","제조회사","개정일자","사용용도","사용빈도","비고",
        "신호어","ghsIds","ppeIds","측정대상","특검대상","특별관리물질","성분","판정결과","작성자","작성일","authorId","createdAt"
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,NOW()::TEXT) RETURNING *`,
      [
        site.id, site.name || '', b['부서'] || '', b['제품명'] || '', b['제조회사'] || '', b['개정일자'] || '',
        b['사용용도'] || '', b['사용빈도'] || '', b['비고'] || '',
        b['신호어'] || '', b['ghsIds'] || '', b['ppeIds'] || '',
        b['측정대상'] || '', b['특검대상'] || '', !!b['특별관리물질'],
        b['성분'] || '', b['판정결과'] || '', b['작성자'] || '', b['작성일'] || new Date().toISOString(),
        parseInt(req.session && req.session.uid) || null,
      ]
    );
    res.json({ success: true, item: result.rows[0] });
  } catch (e) {
    console.error('POST /api/msds-ledger 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// 관리대장 행 직접 수정 (목록 화면 연필 → 수정 팝업)
app.put('/api/msds-ledger/:id', async (req, res) => {
  try {
    const b = req.body || {};
    const cols = ['부서', '제품명', '제조회사', '개정일자', '사용용도', '사용빈도', '비고', '측정대상', '특검대상', '특별관리물질'];
    const sets = [];
    const vals = [];
    let n = 1;
    for (const c of cols) {
      if (Object.prototype.hasOwnProperty.call(b, c)) {
        sets.push(`"${c}" = $${n++}`);
        vals.push(c === '특별관리물질' ? !!b[c] : (b[c] == null ? '' : b[c]));
      }
    }
    if (sets.length === 0) return res.json({ success: true, item: null });
    const cur = await pool.query('SELECT "siteId","사업장명","작성자","authorId" FROM msds_ledger WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '관리대장 항목을 찾을 수 없습니다.' });
    if (deny((await fieldDocAccess(req, { view: true })).edit(cur.rows[0]), res, FIELD_EDIT_MSG)) return;
    vals.push(req.params.id);
    const result = await pool.query(
      `UPDATE msds_ledger SET ${sets.join(', ')} WHERE id = $${n} RETURNING *`,
      vals
    );
    res.json({ success: true, item: result.rows[0] });
  } catch (e) {
    console.error('PUT /api/msds-ledger 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/msds-ledger/:id', async (req, res) => {
  try {
    const cur = await pool.query('SELECT "siteId","사업장명","작성자","authorId" FROM msds_ledger WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: '관리대장 항목을 찾을 수 없습니다.' });
    if (deny((await fieldDocAccess(req, { view: true })).del(cur.rows[0]), res, FIELD_DEL_MSG)) return;
    await pool.query('DELETE FROM msds_ledger WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/msds-ledger 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── 위험성평가 저장소 (key-value, 기기 무관 동기화) ──
//   ⚠ 로그인은 /api 공통 검사로 이미 막혀 있었지만, 역할 확인이 없어서
//     **로그인한 사람이면 누구나**(열람 전용 계정 포함) 전사 위험성평가를 고치고 지울 수 있었다.
//     저장 창고 이름('org_shared_v1')이 화면 파일에 적혀 있어 누구나 알 수 있다. 2026-12-22 서버에서 막음.
//   쓰기(PUT/DELETE)는 열람 전용(viewer)·임원(exec)에게 막는다(이 둘은 보기만 하는 역할).
const RISK_STORE_READONLY_ROLES = ['viewer', 'exec'];
//   로그인은 /api 공통 검사가 401 로 막으므로 여기서 또 보지 않는다(deny 는 403 이라 안내문이 틀려진다).
const guardRiskStore = (req, res, write) => {
  if (write && deny(!RISK_STORE_READONLY_ROLES.includes(roleOf(req)), res, '열람 전용 계정은 위험성평가를 저장하거나 지울 수 없습니다.')) return true;
  return false;
};

// ── 위험성평가 읽기 범위 (소유자 요청 2026-12-22) ──
//   예전에는 로그인한 사람 누구에게나 **전사 평가가 통째로** 내려갔다(화면에서만 가렸다).
//   이제 서버에서 거른다: 자기 팀(= GET /api/sites 와 같은 기준으로 보이는 사업장)의 평가만,
//   현장대리인은 그 현장 한 곳만. '표준(최초) 평가'는 모두가 복사해 써야 하므로 그대로 보낸다.
//   관리자급(admin·safety·ceo·hs_chief)은 전체.
//   대표자(ceo)는 여기 넣지 않는다. 윌앤비전 대표이사만 전사이고 나머지는 자기 본부이므로,
//   visibleSitesFor 의 본부 단위 거르기(이화택 → 전체)를 그대로 따른다.
// 위험성평가를 지울 수 없는 역할 (소유자 지시 2026-12-24): 지원부서 팀원·교육 담당은 전 사업장을 보므로 실수로 다른 본부 것을 지울 수 있다.
//   단, **본인이 만든 평가**(ownerUid)는 지울 수 있다. 화면(pages-risk canDelete)과 같은 기준
const RISK_NO_DELETE_ROLES = ['staff', 'edu'];
const RISK_SCOPE_ALL_ROLES = ['admin', 'safety', 'hs_chief'];
//   화면(pages-risk.jsx normSite)과 같은 기준: 공백 제거 + 소문자
const nmKey = (v) => String(typeof v === 'string' || typeof v === 'number' ? v : '').replace(/\s/g, '').toLowerCase();
async function riskReadScope(req) {
  if (RISK_SCOPE_ALL_ROLES.includes(roleOf(req))) return null;   // null = 제한 없음
  // 전 사업장을 보는 계정은 '제한 없음'으로 둔다(사업장명이 등록 사업장과 안 맞는 평가도 보이게).
  //   건수 비교로 판정하면 사업장이 0건이거나 DB 오류일 때 모두에게 열려 버리므로 역할로 판정한다.
  const r = roleOf(req);
  const uid = String((req.session && req.session.uid) || '');
  const me = (await pool.query('SELECT name, "siteIds" FROM users WHERE id=$1', [uid])).rows[0] || {};
  if (r === 'ceo' && /이화택/.test(String(me.name || ''))) return null;      // 윌앤비전 대표이사만 전사
  // 원칙(소유자 지시 2026-12-24): **자기가 만든 평가 + 계정에 지정된 사업장의 평가**만 보인다.
  //   지원부서 팀원·교육 담당은 사업장 메뉴에서는 전 사업장을 보지만, 위험성평가는 이 원칙을 따른다.
  let { rows } = await visibleSitesFor(req);
  if (RISK_NO_DELETE_ROLES.includes(r) || await isSiteViewOnly(req)) { const own = new Set(csvIds(me.siteIds)); rows = rows.filter(x => own.has(String(x.id))); }
  const names = new Set();
  const ids = new Set();
  for (const r of rows) {
    if (r.name) names.add(nmKey(r.name));   // sites 표의 사업장명 칸 이름은 name
    if (r.id != null) ids.add(String(r.id));
  }
  // 실제로 있는 사업장 번호 전체: siteId 가 이 안에 있으면 이름이 아니라 번호로만 판정한다
  const all = (await pool.query('SELECT id, name FROM sites')).rows;
  const allIds = new Set(all.map(r => String(r.id)));
  const hq = await myHqs(req);
  return { names, ids, allIds, allNames: new Set(all.map(r => nmKey(r.name))), hqIds: hq.ids, hqNames: hq.names, uid, wide: ['ceo', 'exec', 'viewer', 'team', 'manager'].includes(r) };
}
// 내가 만든 평가인가 (ownerUid 는 새로 만들 때 한 번만 적히고 바뀌지 않는다)
const riskIsMine = (e, scope) => !!(e && scope && scope.uid && e.ownerUid && String(e.ownerUid) === scope.uid);
// 평가 한 건이 이 계정에 보여도 되는가
const riskEvalVisible = (e, scope) => {
  if (!scope) return true;
  if (!e) return false;
  if (e.isTemplate) return true;                       // 표준(최초) 평가는 모두 열람
  if (riskIsMine(e, scope)) return true;
  if (e.siteId && scope.ids.has(String(e.siteId))) return true;
  // 다른 사업장으로 연결된 평가는 이름이 같아도 열지 않는다. 이름 비교는 siteId 가 비었거나 없어진 사업장일 때만.
  if (e.siteId && scope.allIds.has(String(e.siteId))) return false;
  const n = nmKey(e.사업장명);
  if (n && scope.names.has(n)) return true;
  // 사업장이 비어 있는 옛 자료는 그 본부를 통째로 보는 계정에만 보인다(예전에는 누구에게나 보였다)
  if (!n && !e.siteId) return scope.wide && riskSameHq(e, scope);
  return false;
};
// 평가 한 건을 이 계정이 고치거나 지워도 되는가 (표준은 모두 읽지만 시스템 관리자만 고친다. 화면 RISK_TPL_ROLES 와 같은 기준)
const riskHqKey = (v) => nmKey(v).replace(/^윌앤비전/, '');
// 작성자 본부가 없는 예전 평가는 고른 공정표의 본부 이름으로 본다. 표가 없는 본부(부산·대구 등)의 예전 것은 관리자급이 지운다.
const riskSameHq = (e, scope) => e.ownerHq ? scope.hqIds.has(String(e.ownerHq)) : [...scope.hqNames].map(riskHqKey).includes(riskHqKey(e.company));
//   등록되지 않은 사업장 이름으로 만든 평가는 어느 담당 범위에도 안 걸리므로, 같은 본부 계정이면 고치고 지울 수 있게 한다.
const riskEvalWritable = (e, scope, isAdmin) => {
  if (e && e.isTemplate) return !!isAdmin;
  if (riskEvalVisible(e, scope)) return true;
  const n = nmKey(e && e.사업장명);
  // 만든 사람이 적힌 평가는 만든 사람(위에서 통과)만 고친다. 같은 본부 허용은 만든 사람 기록이 없는 옛 평가에만
  if (!e || e.ownerUid || e.siteId || (n && scope.allNames.has(n))) return false;
  return riskSameHq(e, scope);
};
// 평가 목록(JSON 문자열)에서 보여도 되는 것만 남기고, 허용된 evalId 집합을 돌려준다
function riskFilterEvalList(raw, scope) {
  let list;
  try { list = JSON.parse(raw); } catch (e) { return { value: raw, allowed: null }; }
  if (!Array.isArray(list)) return { value: raw, allowed: null };
  const kept = list.filter(e => riskEvalVisible(e, scope));
  return { value: JSON.stringify(kept), allowed: new Set(kept.map(e => e && e.evalId).filter(Boolean)) };
}
// 단계·표 키에서 평가 ID 추출 (화면의 evalIdOfKey 와 같은 규칙)
const riskEvalIdOfKey = (k) => {
  let m = k.match(/^wv_risk_(?:cover|site|meeting|photos|training)_(.+)$/); if (m) return m[1];
  m = k.match(/^wv_risk_mtgphotos_(?:meeting|training)_(.+)$/); if (m) return m[1];
  m = k.match(/^wv_risk_table_(.+)_([^_]+)$/); if (m) return m[1];
  return '';
};
// 이 평가의 자료를 고치거나 지울 수 있는가.
//   ⚠ '목록에 없으면 거부'로 만들면 정상 삭제가 막힌다. 화면은 (1)묘비 (2)목록에서 제거 (3)단계·표 키 삭제
//     순서로 지우는데, (2)가 먼저 반영되면 (3) 시점에는 목록에 그 평가가 없기 때문이다.
//     그래서 **목록에 없거나 묘비에 적힌 평가는 허용**한다(지우는 중인 자료).
//   write=true(저장)일 때는 **사업장이 연결되지 않은 평가(siteId 없음)는 허용**한다.
//     새 평가 창의 사업장명이 자유 입력이라, 등록 사업장과 글자가 조금만 달라도 siteId 가 비는데
//     그걸 막으면 **본인이 만든 평가를 본인이 이어서 못 쓴다**(담당 사업장이 없는 현장 계정도 전부 막힘).
async function riskKeyAllowed(owner, key, scope, write, isAdmin) {
  if (owner !== 'org_shared_v1') return true;   // 내 옛 개인 저장소(남의 것은 앞에서 막힘)
  if (!scope && isAdmin) return true;
  const id = riskEvalIdOfKey(key);
  if (!id) return true;                       // 목록·삭제기록 등 공통 키
  const le = await pool.query('SELECT v FROM risk_store WHERE owner=$1 AND k=$2', [owner, 'wv_risk_evalList']);
  if (!le.rows[0]) return true;               // 목록을 못 읽으면 가리지 않음
  let list;
  try { list = JSON.parse(le.rows[0].v); } catch (e) { return true; }
  if (!Array.isArray(list)) return true;
  const found = list.find(e => e && e.evalId === id);
  if (!found) return true;                    // 목록에 없음 = 지우는 중이거나 아직 안 만들어짐
  if (found.isTemplate) return !!isAdmin;  // 표준 평가는 여러 사업장이 복사해 쓰므로 시스템 관리자만 고치고 지운다(소유자 지시 2026-12-24)
  if (!scope || riskIsMine(found, scope)) return true;
  if (write && !found.siteId && !found.ownerUid) {
    // 등록 사업장에 **아예 없는 이름**일 때만 허용한다. 이름이 실제 사업장과 같으면
    //   (siteId 만 안 붙은 것이므로) 그 사업장 담당만 저장할 수 있어야 한다.
    const n2 = nmKey(found.사업장명);
    if (!n2) return riskSameHq(found, scope);
    try {
      const hit = await pool.query(
        `SELECT 1 FROM sites WHERE LOWER(REGEXP_REPLACE(name, '\\s', '', 'g')) = $1 LIMIT 1`, [n2]);
      if (hit.rowCount === 0) return !found.ownerHq || scope.hqIds.has(String(found.ownerHq));     // 등록되지 않은 이름 = 본인이 자유 입력으로 만든 평가
    } catch (e) { console.error('위험성평가 사업장명 확인 실패:', e.message); }   // 아래 범위 검사로 판정(예전에는 오류가 나면 누구나 저장됐다)
  }
  return riskEvalWritable(found, scope, isAdmin);
}
// 삭제·되살림 기록 저장: 평가별로 더 나중 시각만 남긴다. 형식이 틀리면 null.
//   화면은 서버에서 받은 기록까지 통째로 다시 올리므로, 남의 평가 기록이 섞여 있는 것은 정상이다(시각이 같아 그대로 유지됨).
const RISK_TOMB_KEYS = ['wv_risk_deletedEvals', 'wv_risk_undeletedEvals'];
const riskStampMap = (raw) => {
  let o; try { o = JSON.parse(raw); } catch (e) { return null; }
  if (Array.isArray(o)) o = Object.fromEntries(o.filter(Boolean).map(id => [String(id), '1970-01-01T00:00:00.000Z']));   // 옛 배열 형태
  if (!o || typeof o !== 'object') return null;
  return new Map(Object.entries(o).filter(([, v]) => typeof v === 'string' && !Number.isNaN(Date.parse(v))));
};
async function riskMergeStamps(owner, key, raw, scope, isAdmin, noDelete) {
  const sent = riskStampMap(raw);
  if (!sent) return null;
  const r = await pool.query('SELECT k, v FROM risk_store WHERE owner=$1 AND k = ANY($2::text[])', [owner, [key, 'wv_risk_evalList']]);
  const rowOf = (k) => (r.rows.find(x => x.k === k) || {}).v;
  const out = riskStampMap(rowOf(key)) || new Map();
  let list = []; try { const l = JSON.parse(rowOf('wv_risk_evalList')); if (Array.isArray(l)) list = l; } catch (e) {}
  const byId = new Map(list.filter(e => e && e.evalId).map(e => [String(e.evalId), e]));
  const now = Date.now();
  for (const [id, v] of sent) {
    const t = Math.min(Date.parse(v), now);   // 미래 시각을 적어 두고 나중 작업을 무효로 만드는 것을 막음
    if (out.has(id) && Date.parse(out.get(id)) >= t) continue;
    const e = byId.get(id);
    if (noDelete && key === 'wv_risk_deletedEvals' && !riskIsMine(e, scope)) continue;   // 삭제할 수 없는 계정이 보낸 새 삭제 기록은 본인이 만든 평가만 받는다
    if (e && !riskEvalWritable(e, scope, isAdmin)) continue;
    out.set(id, new Date(t).toISOString());
  }
  return JSON.stringify(Object.fromEntries(out));
}
// 지워진 평가 ID 모음 = 지운 시각이 되살린 시각보다 나중인 것 (화면 getDeletedEvals 와 같은 규칙)
async function riskDeletedIds(owner) {
  const r = await pool.query("SELECT k, v FROM risk_store WHERE owner=$1 AND k IN ('wv_risk_deletedEvals','wv_risk_undeletedEvals')", [owner]);
  const toMap = (k) => {
    try {
      const o = JSON.parse((r.rows.find(x => x.k === k) || {}).v);
      if (Array.isArray(o)) return Object.fromEntries(o.filter(Boolean).map(id => [String(id), '1970-01-01T00:00:00.000Z']));   // 옛 배열 형태
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  };
  const ms = (v) => { const t = typeof v === 'string' ? Date.parse(v) : NaN; return Number.isNaN(t) ? -Infinity : t; };
  const del = toMap('wv_risk_deletedEvals'), und = toMap('wv_risk_undeletedEvals');
  return new Set(Object.keys(del).filter(id => ms(del[id]) > ms(und[id])));
}
// 전체 목록 응답을 범위에 맞게 거른다
function riskFilterItems(items, scope) {
  if (!scope) return items;
  const le = items.find(it => it.k === 'wv_risk_evalList');
  const { value, allowed } = le ? riskFilterEvalList(le.v, scope) : { value: null, allowed: null };
  return items.map(it => (it.k === 'wv_risk_evalList' && value != null) ? { ...it, v: value } : it)
    .filter(it => {
      const id = riskEvalIdOfKey(it.k);
      if (!id) return true;                 // 목록·삭제기록 등 공통 키는 그대로
      if (!allowed) return true;            // 목록을 못 읽었으면 가리지 않음(자료 유실 방지)
      return allowed.has(id);
    });
}
async function riskFindEval(owner, id) {
  const r = await pool.query('SELECT v FROM risk_store WHERE owner=$1 AND k=$2', [owner, 'wv_risk_evalList']);
  try { return JSON.parse(r.rows[0].v).find(e => e && e.evalId === id) || null; } catch (e) { return null; }
}
// 화면이 물어보는 평가 번호 중
//   show  = 이 기기에 남아 있으면 보여도 되는 것(만든 사람 기록이 없고 등록 안 된 사업장 이름으로 쓴 우리 본부 옛 평가. 본인이 쓴 것일 수 있다)
//   exist = 보이든 안 보이든 이미 있는 것(복제할 때 덮어쓰지 않으려고 확인)
//   taken = 이미 있는데 이 계정이 볼 수 없는 것(같은 사업장·연도로 새로 만들면 저장이 거절된다)
app.post('/api/risk-store/check', async (req, res) => {
  if (guardRiskStore(req, res, false)) return;
  try {
    const ids = new Set((Array.isArray(req.body && req.body.ids) ? req.body.ids : []).slice(0, 2000).map(String));
    const scope = await riskReadScope(req);
    const r = await pool.query("SELECT v FROM risk_store WHERE owner='org_shared_v1' AND k='wv_risk_evalList'");
    const list = r.rows[0] ? JSON.parse(r.rows[0].v) : [];
    const gone = await riskDeletedIds('org_shared_v1');
    const all = list.filter(e => e && ids.has(String(e.evalId)) && !gone.has(e.evalId)), hit = all.filter(e => !riskEvalVisible(e, scope));
    res.json({ exist: all.map(e => e.evalId), show: hit.filter(e => !e.ownerUid && !e.isTemplate && riskEvalWritable(e, scope, false)).map(e => e.evalId), taken: hit.map(e => e.evalId) });
  } catch (e) {
    console.error('POST /api/risk-store/check 오류:', e);
    res.status(500).json({ error: '확인하지 못했습니다.' });
  }
});
// 읽고 쓰는 저장소는 공용 저장소와 내 옛 개인 저장소뿐이다(예전에는 남의 계정 번호를 넣으면 그 사람 저장소가 열렸다)
app.use('/api/risk-store', (req, res, next) => {
  // 주소와 본문의 owner 를 둘 다 본다(하나만 보면 다른 쪽에 남의 번호를 넣어 돌아갈 수 있다)
  const os = [req.body && req.body.owner, req.query && req.query.owner].flat().filter(Boolean).map(String);
  if (os.some(o => o !== 'org_shared_v1' && o !== String(req.session && req.session.uid))) return res.status(403).json({ error: '다른 사람의 저장소는 열 수 없습니다.' });
  next();
});
app.get('/api/risk-store', async (req, res) => {
  if (guardRiskStore(req, res, false)) return;
  try {
    const owner = String(req.query.owner || '');
    if (!owner) return res.json({ items: [] });
    // 예전 개인 저장소(owner = 내 계정 번호)는 내가 쓴 것이므로 거르지 않는다
    const scope = owner === String(req.session.uid) ? null : await riskReadScope(req);
    const key = String(req.query.key || '');
    if (key) {
      const r1 = await pool.query('SELECT v FROM risk_store WHERE owner=$1 AND k=$2', [owner, key]);
      let v = r1.rows[0] ? r1.rows[0].v : null;
      if (v != null && scope) {
        if (key === 'wv_risk_evalList') v = riskFilterEvalList(v, scope).value;
        else {
          const id = riskEvalIdOfKey(key);
          if (id) {
            const le = await pool.query('SELECT v FROM risk_store WHERE owner=$1 AND k=$2', [owner, 'wv_risk_evalList']);
            const allowed = le.rows[0] ? riskFilterEvalList(le.rows[0].v, scope).allowed : null;
            if (allowed && !allowed.has(id)) v = null;
          }
        }
      }
      return res.json({ value: v });
    }
    const r = await pool.query('SELECT k, v FROM risk_store WHERE owner = $1', [owner]);
    res.json({ items: riskFilterItems(r.rows, scope) });
  } catch (e) {
    console.error('GET /api/risk-store 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/risk-store', async (req, res) => {
  if (guardRiskStore(req, res, true)) return;
  try {
    const b = req.body || {};
    const owner = String(b.owner || ''), key = String(b.key || '');
    if (!owner || !key) return res.status(400).json({ error: 'owner/key 필요' });
    let value = b.value == null ? null : String(b.value);
    if (!String(value == null ? '' : value).trim() && RISK_NO_DELETE_ROLES.includes(roleOf(req))) return res.status(400).json({ error: '저장할 내용이 없습니다.' });
    // 남의 팀 평가 내용을 덮어쓰지 못하게 쓰기에도 같은 범위 검사를 한다(평가 ID는 규칙이 있어 추측 가능).
    const putScope = await riskReadScope(req);
    if (!(await riskKeyAllowed(owner, key, putScope, true, roleOf(req) === 'admin'))) {
      return res.status(403).json({ error: '담당하지 않는 사업장의 위험성평가는 저장할 수 없습니다.' });
    }
    // ⚠ 목록은 보낸 그대로 덮어쓰지 않고 서버에 있던 목록과 합친다.
    //   읽기를 좁혔기 때문에 브라우저는 '좁혀진 목록'을 올리고, 예전 창은 '옛 목록'을 올린다.
    //   그대로 저장하면 그 창이 몰랐던 평가가 통째로 지워진다(관리자 계정도 마찬가지).
    //   합치는 중 오류가 나면 저장하지 않고 500 으로 알린다(예전에는 보낸 값 그대로 덮어썼다).
    if (key === 'wv_risk_evalList') {
      let sent = null;
      try { sent = JSON.parse(value); } catch (e) {}
      if (!Array.isArray(sent)) return res.status(400).json({ error: '평가 목록 형식이 올바르지 않습니다.' });
      // 번호·이름 칸에 글자나 숫자가 아닌 값이 들어가면 다른 계정의 불러오기까지 멈추므로 받지 않는다
      if (sent.some(e => e && ['evalId', 'siteId', '사업장명'].some(f => e[f] != null && !['string', 'number'].includes(typeof e[f])))) return res.status(400).json({ error: '평가 목록 형식이 올바르지 않습니다.' });
      const cur = await pool.query('SELECT v FROM risk_store WHERE owner=$1 AND k=$2', [owner, key]);
      let old = [];
      try { const o = JSON.parse(cur.rows[0].v); if (Array.isArray(o)) old = o; } catch (e) {}
      const deleted = await riskDeletedIds(owner);
      const oldById = new Map(old.filter(e => e && e.evalId).map(e => [e.evalId, e]));
      const sentIds = new Set(sent.map(e => e && e.evalId).filter(Boolean));
      // (1) 범위 밖 평가는 보낸 내용으로 바꾸지 않고 서버 원본을 쓴다
      //     표준 지정·해제는 시스템 관리자만 할 수 있으므로, 그 밖의 계정이 보낸 표준 표시는 반영하지 않는다
      const adm = roleOf(req) === 'admin';
      const myHqId = String(((await pool.query('SELECT "hqId" FROM users WHERE id=$1', [req.session && req.session.uid])).rows[0] || {}).hqId || '');
      const mine = sent.map(e => {
        const o = e && oldById.get(e.evalId);
        if (o && !riskEvalWritable(o, putScope, adm)) return o;
        if (!e) return null;
        if (e.isTemplate && !adm) { if (!o) return null; e = { ...e, isTemplate: false }; }
        // 작성자 본부는 서버만 적는다(화면이 보낸 값은 쓰지 않음)
        const { ownerHq: _x, ownerUid: _u, ...rest } = e;
        const own = o ? o.ownerHq : myHqId;
        // 만든 사람은 새 평가일 때만 적는다. 이미 있는 평가의 만든 사람은 화면이 무엇을 보내도 바뀌지 않는다
        //   (화면이 안 보낸 것은 비워 둔다: 같은 PC에 남아 있던 앞사람 자료가 지금 로그인한 사람 것으로 적히지 않게)
        const by = o ? o.ownerUid : (/^\d+$/.test(String(e.ownerUid || '')) ? String(e.ownerUid) : '');
        if (by) rest.ownerUid = by;
        // 고칠 수는 있지만 안 보이는 평가(등록 안 된 이름)는 사업장·본부를 못 바꾼다. 내 사업장으로 옮겨 본문을 읽는 것을 막음
        if (o && !riskEvalVisible(o, putScope)) for (const f of ['siteId', '사업장명', 'company']) { if (o[f] === undefined) delete rest[f]; else rest[f] = o[f]; }
        return own ? { ...rest, ownerHq: own } : rest;
      }).filter(Boolean);
      // (2) 보낸 목록에 없는 평가는, 내 범위이면서 삭제 기록이 있는 것만 뺀다(화면은 삭제 기록을 먼저 남긴다)
      const gone = old.filter(e => e && e.evalId && !sentIds.has(e.evalId) && deleted.has(e.evalId) && riskEvalWritable(e, putScope, adm)).map(e => e.evalId);
      const keep = old.filter(e => e && e.evalId && !sentIds.has(e.evalId) && !gone.includes(e.evalId));
      // 목록에서 빠지는 평가의 본문도 함께 지운다. 남겨 두면 같은 번호로 다시 올려 남이 쓴 본문을 읽을 수 있다
      if (gone.length && owner === 'org_shared_v1') {
        const ks = (await pool.query("SELECT k FROM risk_store WHERE owner=$1 AND k ~ '^wv_risk_(cover|site|meeting|photos|training|mtgphotos|table)_'", [owner])).rows.map(r => r.k).filter(k => gone.includes(riskEvalIdOfKey(k)));
        if (ks.length) await pool.query('DELETE FROM risk_store WHERE owner=$1 AND k = ANY($2::text[])', [owner, ks]);
      }
      value = JSON.stringify([...mine, ...keep]);
    }
    // 삭제·되살림 기록도 덮어쓰지 않고 합친다. 내가 고칠 수 없는 평가의 새 기록은 받지 않는다.
    if (RISK_TOMB_KEYS.includes(key)) {
      value = await riskMergeStamps(owner, key, value, putScope, roleOf(req) === 'admin', RISK_NO_DELETE_ROLES.includes(roleOf(req)));
      if (value == null) return res.status(400).json({ error: '삭제 기록 형식이 올바르지 않습니다.' });
    }
    await pool.query(
      `INSERT INTO risk_store (owner, k, v, "updatedAt") VALUES ($1,$2,$3,NOW()::TEXT)
       ON CONFLICT (owner, k) DO UPDATE SET v = EXCLUDED.v, "updatedAt" = EXCLUDED."updatedAt"`,
      [owner, key, value]
    );
    res.json({ success: true });
  } catch (e) {
    console.error('PUT /api/risk-store 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/risk-store', async (req, res) => {
  if (guardRiskStore(req, res, true)) return;
  try {
    const b = req.body || {};
    const owner = String(b.owner || req.query.owner || ''), key = String(b.key || req.query.key || '');
    if (!owner || !key) return res.status(400).json({ error: 'owner/key 필요' });
    if (owner === 'org_shared_v1' && ['wv_risk_evalList', ...RISK_TOMB_KEYS].includes(key)) return res.status(400).json({ error: '평가 목록과 삭제 기록은 통째로 지울 수 없습니다.' });
    if (owner === 'org_shared_v1' && RISK_NO_DELETE_ROLES.includes(roleOf(req))) {   // 옛 개인 저장소 정리는 그대로 둔다
      // 다른 사람이 이미 지운 평가의 남은 조각을 화면이 자동으로 치우는 것만 받는다
      const id = riskEvalIdOfKey(key);
      if (id && !(await riskDeletedIds(owner)).has(id) && !riskIsMine(await riskFindEval(owner, id), { uid: String(req.session.uid) })) return res.status(403).json({ error: '지원부서 팀원과 교육 담당 계정은 본인이 만든 위험성평가만 지울 수 있습니다. 그 사업장 담당자나 관리자에게 요청해 주세요.' });
    }
    // 자기 범위 밖 평가의 자료는 지울 수 없다(목록·삭제기록 같은 공통 키, 지우는 중인 평가는 허용).
    const scope = await riskReadScope(req);
    if (!(await riskKeyAllowed(owner, key, scope, false, roleOf(req) === 'admin'))) {
      return res.status(403).json({ error: '담당하지 않는 사업장의 위험성평가는 지울 수 없습니다.' });
    }
    await pool.query('DELETE FROM risk_store WHERE owner = $1 AND k = $2', [owner, key]);
    res.json({ success: true });
  } catch (e) {
    console.error('DELETE /api/risk-store 오류:', e);
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/inspection/analyze — 현장점검 사진 AI 분석 ──
const INSPECTION_PROMPT = `당신은 산업안전보건 전문가입니다. 첨부한 현장 사진을 분석하여 아래 JSON 형식으로만 응답하세요. 다른 설명 없이 JSON만 출력.

{
  "title": "사진에 보이는 장소/구역 한 줄 명칭 (예: 화학물질 보관창고, 전기패널 구역)",
  "risk": "높음 또는 중간 또는 낮음 중 하나만 — 즉각 시정 필요 시 높음, 개선 권고 시 중간, 양호하나 주의 필요 시 낮음",
  "문제점": ["발견된 위험요인 또는 법적 위반 가능 항목을 구체적으로. 없으면 빈 배열"],
  "보완사항": ["즉시 또는 단기에 시정해야 할 조치 사항. 없으면 빈 배열"],
  "구매조치": ["구매 또는 설치가 필요한 안전장비·자재. 없으면 빈 배열"],
  "요청사항": ["담당 부서 또는 외부 기관에 요청할 사항. 없으면 빈 배열"]
}

주의사항:
- 각 배열 항목은 한국어로 구체적이고 간결하게 작성 (1~2문장)
- 사진에서 명확히 보이는 것만 기재, 추측 금지
- 안전보건 관련 없는 항목 제외
- 사진이 너무 흐리거나 판단 불가 시 모든 배열을 빈 배열로 반환하되 title에 "분석 불가" 기재`;

function callInspectionModel(imageBase64, mimeType, model) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: INSPECTION_PROMPT },
          { type: 'image_url', image_url: { url: `data:${mimeType || 'image/jpeg'};base64,${imageBase64}` } },
        ],
      }],
      max_tokens: 2048,
    });
    const options = {
      hostname: 'api.openai.com',
      path: '/v1/chat/completions',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'Authorization': `Bearer ${OPENAI_API_KEY}` },
    };
    const req2 = https.request(options, (r) => {
      const chunks = [];
      r.on('data', c => chunks.push(c));
      r.on('end', () => {
        try {
          const data = Buffer.concat(chunks).toString('utf8');
          const resp = JSON.parse(data);
          if (resp.error) { reject(new Error(resp.error.message)); return; }
          const text = resp.choices?.[0]?.message?.content || '{}';
          const m = text.match(/\{[\s\S]*\}/);
          if (!m) throw new Error('JSON을 찾을 수 없습니다.');
          resolve(JSON.parse(m[0]));
        } catch (e) { reject(e); }
      });
    });
    req2.on('error', reject);
    req2.write(body);
    req2.end();
  });
}

app.post('/api/inspection/analyze', async (req, res) => {
  if (!AI_ENABLED) return res.status(503).json({ error: 'AI 키(GEMINI_API_KEY 또는 OPENAI_API_KEY)가 설정되지 않았습니다.' });
  const { imageBase64, mimeType } = req.body;
  if (!imageBase64) return res.status(400).json({ error: 'imageBase64 필드가 없습니다.' });

  // Gemini 키가 있으면 Gemini 사용
  if (GEMINI_API_KEY) {
    try {
      const result = await callGemini(INSPECTION_PROMPT, mimeType || 'image/jpeg', imageBase64);
      return res.json(result);
    } catch (err) {
      console.warn('[inspection analyze] Gemini 실패:', err.message);
      if (!OPENAI_API_KEY) return res.status(500).json({ error: err.message });
      // OpenAI 폴백으로 계속
    }
  }

  const models = ['gpt-4o-mini', 'gpt-4o'];
  let lastErr;
  for (const model of models) {
    try {
      console.log(`[inspection analyze] 모델 시도: ${model}`);
      const result = await callInspectionModel(imageBase64, mimeType, model);
      console.log(`[inspection analyze] 성공: ${model}`);
      return res.json(result);
    } catch (err) {
      console.warn(`[inspection analyze] ${model} 실패:`, err.message);
      lastErr = err;
    }
  }
  res.status(500).json({ error: lastErr?.message || '모든 모델 시도 실패' });
});

// ── GET /api/msds/search?q=제품명 — 산업안전보건공단 MSDS DB 검색 ──
app.get('/api/msds/search', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ items: [] });

  if (!MSDS_API_KEY) {
    return res.status(503).json({ error: 'MSDS_API_KEY가 설정되지 않았습니다.' });
  }

  try {
    // 키가 이미 URL 인코딩된 형태(인코딩 키, %XX 포함)면 그대로 쓰고,
    // 아니면(디코딩 키) encodeURIComponent 적용 → 인코딩·디코딩 키 아무거나 동작 (이중 인코딩 방지)
    const encodedKey = /%[0-9A-Fa-f]{2}/.test(MSDS_API_KEY) ? MSDS_API_KEY : encodeURIComponent(MSDS_API_KEY);
    // ⚠️ 올바른 오퍼레이션은 /msdschem/getChemList (검색). 예전엔 /msdschem만 호출해 항상 HTTP 500이었음.
    const url = `https://apis.data.go.kr/B552468/msdschem/getChemList?serviceKey=${encodedKey}&searchWrd=${encodeURIComponent(q)}&searchCnd=0&numOfRows=15&pageNo=1`;
    console.log('[MSDS search] URL:', url.replace(encodedKey, '***'));
    const xml = await httpsGet(url);
    console.log('[MSDS search] Raw XML (first 800):', xml.substring(0, 800));

    // API 에러 확인
    const resultCode = parseXml(xml, 'resultCode');
    const resultMsg = parseXml(xml, 'resultMsg');
    if (resultCode && resultCode !== '00' && resultCode !== '0000') {
      console.error('[MSDS search] API 오류:', resultCode, resultMsg);
      return res.status(502).json({ error: `MSDS API 오류: ${resultCode} ${resultMsg}` });
    }

    // getChemList <item> 파싱 — 검색은 화학물질 식별정보(chemId·국문명·CAS 등)만 반환.
    //   상세 절(유해성·응급조치·취급저장 등)은 chemId로 getChemDetail01~16을 따로 호출(아래 /api/msds/detail).
    const itemsXml = parseXmlAll(xml, 'item');
    const items = itemsXml.map(itemXml => ({
      chemId:      parseXml(itemXml, 'chemId'),
      productName: parseXml(itemXml, 'chemNameKor'),   // 실제 필드명은 chemNameKor (chemNm 아님)
      casNo:       parseXml(itemXml, 'casNo'),
      enNo:        parseXml(itemXml, 'enNo'),
      unNo:        parseXml(itemXml, 'unNo'),
    })).filter(item => item.productName);

    res.json({ items });
  } catch (err) {
    console.error('[MSDS search]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/msds/detail?chemId= — getChemDetail01~08을 모아 MSDS 폼 데이터로 조립 (AI 불필요) ──
// KOSHA 상세 응답은 절마다 <item>{msdsItemCode, msdsItemNameKor, itemDetail(| 구분)} 행 구조.
const GHS_FILE_TO_APPID = { '01': 1, '02': 2, '03': 6, '04': 7, '05': 8, '06': 3, '07': 9, '08': 4, '09': 5 };
const PPE_KEYWORDS = [
  [/보안경|보호안경|고글/, 301], [/방독/, 302], [/방진/, 303], [/보안면|안면\s*보호/, 304],
  [/안전모|보호모|헬멧/, 305], [/안전화|보호화/, 307], [/장갑/, 308], [/보호복|안전복|보호의|앞치마/, 309],
];
const kosDecode = s => String(s || '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const kosClean = s => kosDecode(s).split('|').map(x => x.trim())
  .filter(x => x && !/^자료\s*없음$/.test(x)).join('\n');
function kosItems(xml) {
  return parseXmlAll(xml, 'item').map(it => ({
    code: parseXml(it, 'msdsItemCode') || '',
    name: parseXml(it, 'msdsItemNameKor') || '',
    detail: parseXml(it, 'itemDetail') || '',
  }));
}
function kosPick(items, ...kws) {
  const hit = items.find(i => kws.some(k => i.name.includes(k)) && i.detail && !/^자료\s*없음$/.test(i.detail.trim()));
  return hit ? kosClean(hit.detail) : '';
}
const kosJoin = items => items.map(i => kosClean(i.detail)).filter(Boolean).join('\n');
async function kosGetDetail(sec, chemId, key) {
  const url = `https://apis.data.go.kr/B552468/msdschem/getChemDetail${sec}?serviceKey=${key}&chemId=${encodeURIComponent(chemId)}&numOfRows=100&pageNo=1`;
  return kosItems(await httpsGet(url));
}

app.get('/api/msds/detail', async (req, res) => {
  const chemId = (req.query.chemId || '').trim();
  if (!chemId) return res.status(400).json({ error: 'chemId가 필요합니다.' });
  if (!MSDS_API_KEY) return res.status(503).json({ error: 'MSDS_API_KEY가 설정되지 않았습니다.' });
  try {
    const key = /%[0-9A-Fa-f]{2}/.test(MSDS_API_KEY) ? MSDS_API_KEY : encodeURIComponent(MSDS_API_KEY);
    const [s01, s02, s04, s05, s06, s07, s08] = await Promise.all(
      ['01', '02', '04', '05', '06', '07', '08'].map(s => kosGetDetail(s, chemId, key).catch(() => []))
    );

    // GHS 그림문자 (GHS02.gif …) → 앱 내부 id
    const ghsRaw = kosPick(s02, '그림문자');
    const ghsIds = [...new Set((ghsRaw.match(/GHS(\d{2})/g) || []).map(m => GHS_FILE_TO_APPID[m.slice(3)]).filter(Boolean))];

    // 예방조치문구 P코드 → 예방(P2)/대응(P3)/저장(P4)/폐기(P5) 분류
    const pAll = [...new Set((s02.map(i => kosDecode(i.detail)).join('|').match(/P\d{3}[^|]*/g) || []).map(x => x.trim()))];
    const pBucket = { '2': [], '3': [], '4': [], '5': [] };
    pAll.forEach(p => { const b = pBucket[p[1]]; if (b) b.push(p); });

    // 개인보호구 텍스트 → 앱 보호구 id
    const ppeText = s08.map(i => i.name + ' ' + kosDecode(i.detail)).join(' ');
    const ppeIds = PPE_KEYWORDS.filter(([re]) => re.test(ppeText)).map(([, id]) => id);

    const signalWord = kosPick(s02, '신호어');
    res.json({
      signalWord:      (signalWord === '위험' || signalWord === '경고') ? signalWord : '',
      hazard:          kosPick(s02, '유해성·위험성 분류', '위험성 분류', '분류'),
      hazardCodes:     kosPick(s02, '유해·위험문구', '유해위험문구'),
      preventPhrases:  pBucket['2'].join('\n'),
      responsePhrases: pBucket['3'].join('\n'),
      storagePhrases:  pBucket['4'].join('\n'),
      disposalPhrases: pBucket['5'].join('\n'),
      eyeEmergency:    kosPick(s04, '눈'),
      skinEmergency:   kosPick(s04, '피부'),
      inhaleEmergency: kosPick(s04, '흡입'),
      ingestEmergency: kosPick(s04, '먹었', '섭취'),
      fireEmergency:   kosJoin(s05),
      spillEmergency:  kosJoin(s06),
      handling:        kosPick(s07, '안전취급요령', '취급'),
      storage:         kosPick(s07, '안전한 저장방법', '저장'),
      companyName:     kosPick(s01, '회사명'),
      companyAddress:  kosPick(s01, '주소'),
      companyPhone:    kosPick(s01, '전화', '긴급전화', '긴급'),
      ghsIds,
      ppeIds,
    });
  } catch (err) {
    console.error('[MSDS detail]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── 위험성평가 PDF: 클라이언트(브라우저 인쇄)로 생성 ──
// 서버 Puppeteer 제거 → Vercel 서버리스 호환. 전체 출력은 프론트 window.print()로 처리.

// ── Express body 크기 제한 확장 (PDF 생성 시 사진 base64 + 모든 STEP 데이터 포함) ──
// app.use(express.json()) 보다 큰 limit 필요 — 기존 use 위치보다 후순위는 안되니까 별도 처리
// 위에서 이미 app.use(express.json()) 되어있으므로, 라우트 단위로 처리 필요시 추가

const PORT = process.env.PORT || 3000;
// 상주 서버(로컬/사내 서버 등)로 직접 실행할 때만 리슨.
// 서버리스(Vercel)에서는 이 파일을 함수로 로드하므로 아래 module.exports 로 app만 넘긴다.
if (require.main === module) {
  ensureDb().then(() => {
    app.listen(PORT, () => console.log('서버 실행중: http://localhost:' + PORT));
  });
}
module.exports = app;
