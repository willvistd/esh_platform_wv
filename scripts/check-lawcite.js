// 실행: node scripts/check-lawcite.js
const assert = require('assert');
const { extractCites, parseArticles, checkCites } = require('../lawcite');
const s = (t) => extractCites(t).map(c => c.law + ' ' + c.no);
assert.deepStrictEqual(s('**산업안전보건법** 제36조 제1항 및 제38조, 산업안전보건법 시행령 제25조의2'),
  ['산업안전보건법 제36조', '산업안전보건법 제38조', '산업안전보건법 시행령 제25조의2']);
assert.deepStrictEqual(s('「산업안전보건기준에 관한 규칙」 제619조(밀폐공간), 기준규칙 제24조'),
  ['산업안전보건기준에 관한 규칙 제619조', '산업안전보건기준에 관한 규칙 제24조']);
assert.deepStrictEqual(s('중대재해처벌법 시행령 제4조와 중대재해 처벌 등에 관한 법률 제4조'),
  ['중대재해 처벌 등에 관한 법률 시행령 제4조', '중대재해 처벌 등에 관한 법률 제4조']);
assert.deepStrictEqual(s('같은 법 제5조, 근로기준법 제50조'), []);
const t0 = Date.now(); extractCites('산안법' + ' '.repeat(20000)); assert(Date.now() - t0 < 500, '긴 공백에서 느림');
const xml = '<조문단위><조문번호>4</조문번호><조문여부>전문</조문여부><조문내용>제2장</조문내용></조문단위>'
  + '<조문단위><조문번호>36</조문번호><조문여부>조문</조문여부><조문제목><![CDATA[위험성평가의 실시]]></조문제목></조문단위>';
assert.deepStrictEqual([...parseArticles(xml)], [['제36조', '위험성평가의 실시']]);
(async () => {
  const r = await checkCites('산업안전보건법 제36조, 제999조, 중대재해처벌법 제4조', 'x',
    async (law) => { if (law !== '산업안전보건법') throw new Error('끊김'); return parseArticles(xml); });
  assert.deepStrictEqual(r.map(x => x.status), ['ok', 'missing', 'unknown']);
  console.log('통과');
})();
