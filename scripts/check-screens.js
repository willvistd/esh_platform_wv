// 화면 파일 검사: 문법 변환 + '선언된 적 없는 이름' 찾기
//   문법 변환만으로는 "setLoadErr is not defined" 같은 고장을 못 잡아 계정 목록이 멈춘 적이 있다(2026-12-22).
//   실행: npm i @babel/standalone --prefix /tmp/babel-check && node scripts/check-screens.js
//   한계: 이름만 본다. 실제로 열어 보는 확인을 대신하지 않는다.
const fs = require('fs'), path = require('path');
const B = require(process.env.BABEL_PATH || '/tmp/babel-check/node_modules/@babel/standalone');
const dir = path.join(__dirname, '..', 'public');
const known = new Set([...Object.getOwnPropertyNames(globalThis), ...('window document navigator localStorage sessionStorage React ReactDOM XLSX PDFLib pdfjsLib Babel '
  + 'alert confirm prompt location history Image FileReader HTMLElement Node Element requestAnimationFrame cancelAnimationFrame getComputedStyle CustomEvent '
  + 'MutationObserver IntersectionObserver ResizeObserver XMLHttpRequest DOMParser CSS File createImageBitmap arguments').split(' ')]);
const found = []; let bad = 0;
const files = fs.readdirSync(dir).filter(f => /\.jsx?$/.test(f));
for (const f of files) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const m of src.matchAll(/window\.([\w$]+)\s*=[^=]/g)) known.add(m[1]);
  for (const m of src.matchAll(/Object\.assign\(window,\s*\{([\s\S]*?)\}\)/g)) m[1].split(',').forEach(x => known.add(x.split(':')[0].trim()));
  try {
    B.transform(src, { filename: f, presets: ['react'], sourceType: 'script', code: false, plugins: [() => ({ visitor: { Program: { enter(p) {
      Object.keys(p.scope.bindings).forEach(k => known.add(k));   // 화면 파일끼리는 맨 바깥 이름을 함께 쓴다
      p.traverse({ ReferencedIdentifier(q) {
        const n = q.node.name;
        if (q.isJSXIdentifier() && /^[a-z]/.test(n)) return;
        if (q.scope.hasBinding(n, true) || q.parentPath.isUnaryExpression({ operator: 'typeof' })) return;
        // typeof 로 있는지 먼저 확인하고 쓰는 이름은 안전하다
        if (new RegExp('typeof\\s+' + n.replace(/\$/g, '\\$') + '\\b').test(src)) return;
        found.push([f, q.node.loc ? q.node.loc.start.line : '?', n]);
      } });
    } } } })] });
  } catch (e) { bad++; console.log('문법 오류', f, e.message.split('\n')[0]); }
}
const seen = new Set();
for (const [f, line, n] of found) {
  if (known.has(n) || seen.has(f + n)) continue;
  seen.add(f + n); bad++; console.log('선언 안 된 이름', f + ':' + line, n);
}
console.log(bad ? '실패 ' + bad + '건' : '통과 · 화면 파일 ' + files.length + '개');
process.exit(bad ? 1 : 0);
