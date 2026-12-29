// AI 답변에 적힌 조문이 국가법령정보센터 원문에 실제로 있는지 확인(순수 함수 + 조회)
// 순서가 중요: 긴 이름(시행령·시행규칙)을 먼저 맞춰야 본법으로 잘못 잡히지 않는다
const LAWS = [
  ['중대재해 처벌 등에 관한 법률 시행령', '중대재해\\s*처벌\\s*(?:등에\\s*관한\\s*법률|법)\\s*시행령'],
  ['중대재해 처벌 등에 관한 법률', '중대재해\\s*처벌\\s*(?:등에\\s*관한\\s*법률|법)'],
  ['산업안전보건기준에 관한 규칙', '(?:산업\\s*)?안전보건\\s*기준에\\s*관한\\s*규칙|(?:안전보건)?기준\\s*규칙'],
  ['산업안전보건법 시행령', '(?:산업안전보건법|산안법)\\s*시행령'],
  ['산업안전보건법 시행규칙', '(?:산업안전보건법|산안법)\\s*시행규칙'],
  ['산업안전보건법', '산업안전보건법|산안법'],
];
const ART = '제\\s*\\d+\\s*조(?:\\s*의\\s*\\d+)?';
const RUN = `(?:\\s*[」』]?\\s*(?:및|와|과|[,·ㆍ])?\\s*${ART}(?:\\s*\\([^)]{0,40}\\))?(?:\\s*제\\s*\\d+\\s*[항호])*)+`;
const CITE_RE = new RegExp(`(?:${LAWS.map(l => `(${l[1]})`).join('|')})(${RUN})`, 'g');

// 긴 공백은 아래 정규식을 몇 분씩 붙잡으므로 먼저 한 칸으로 줄인다
function extractCites(text) {
  const out = new Map();
  for (const m of String(text || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').matchAll(CITE_RE)) {
    const law = LAWS[m.slice(1, LAWS.length + 1).findIndex(Boolean)][0];
    for (const a of m[LAWS.length + 1].matchAll(/제\s*(\d+)\s*조(?:\s*의\s*(\d+))?/g)) {
      const no = `제${a[1]}조${a[2] ? '의' + a[2] : ''}`;
      out.set(law + no, { law, no });
    }
  }
  return [...out.values()].slice(0, 30);
}

const tag = (b, t) => ((b.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
// 조문 번호 → 제목. 장·절 제목 줄(조문여부가 '조문'이 아닌 것)은 뺀다
function parseArticles(xml) {
  const map = new Map();
  for (const m of String(xml).matchAll(/<조문단위[^>]*>([\s\S]*?)<\/조문단위>/g)) {
    const b = m[1], kind = tag(b, '조문여부'), n = parseInt(tag(b, '조문번호'), 10), sub = parseInt(tag(b, '조문가지번호'), 10);
    if ((kind && kind !== '조문') || !n) continue;
    map.set(`제${n}조${sub ? '의' + sub : ''}`, tag(b, '조문제목'));
  }
  return map;
}

const cache = new Map();
async function articlesOf(law, oc) {
  const hit = cache.get(law);
  if (hit && hit.exp > Date.now()) return hit.map;
  const get = async (path) => (await fetch(`http://www.law.go.kr/DRF/${path}&OC=${encodeURIComponent(oc)}&target=law&type=XML`,
    { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) })).text();
  const list = await get(`lawSearch.do?display=50&query=${encodeURIComponent(law)}`);
  const same = (s) => s.replace(/\s/g, '') === law.replace(/\s/g, '');
  const row = [...list.matchAll(/<law\s+id="\d+">([\s\S]*?)<\/law>/g)].map(m => m[1]).find(b => same(tag(b, '법령명한글')));
  if (!row) return null;
  const map = parseArticles(await get(`lawService.do?MST=${encodeURIComponent(tag(row, '법령일련번호'))}`));
  if (!map.size) return null;   // 못 읽은 것을 '없는 조문'으로 말하지 않는다
  cache.set(law, { map, exp: Date.now() + 24 * 3600 * 1000 });
  return map;
}

// status: ok(있음) · missing(없음) · unknown(확인 못 함)
async function checkCites(text, oc, load = articlesOf) {
  const cites = extractCites(text);
  const maps = new Map(await Promise.all([...new Set(cites.map(c => c.law))].map(async law =>
    [law, await load(law, oc).catch(e => { console.error('[law-cite]', law, e.message); return null; })])));
  return cites.map(c => {
    const map = maps.get(c.law);
    return { ...c, status: !map ? 'unknown' : map.has(c.no) ? 'ok' : 'missing', title: (map && map.get(c.no)) || '' };
  });
}

module.exports = { extractCites, parseArticles, checkCites };
