// node tools/keep-check.js <원본.md> <고친.md>
// 글만 고쳤는지 확인한다: 머리말·코드·표시 줄·HTML 줄·제목 번호·링크 주소가 그대로면 exit 0.
var fs = require('fs');
function parts(file) {
  var s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/<!-- HUMANIZE-SUMMARY[\s\S]*$/, '').trimEnd() + '\n';
  var out = { front: (s.match(/^---\n[\s\S]*?\n---\n/) || [''])[0], fences: [], lines: [], inline: [], urls: [], heads: [] };
  var body = s.replace(/```[\s\S]*?\n```/g, function (m) { out.fences.push(m); return ''; });
  body.split('\n').forEach(function (l) {
    if (/^\{:.*\}$/.test(l) || /^<\/?(p|details|summary)\b/.test(l)) out.lines.push(l.replace(/<summary>.*<\/summary>/, '<summary/>'));
    var h = l.match(/^(#{2,3}) (\d+(-\d+)?\.)?/); if (h) out.heads.push(h[0]);
  });
  out.inline = (body.match(/`[^`\n]+`/g) || []).sort();
  out.urls = (body.match(/\]\([^)]+\)/g) || []).sort();
  return out;
}
var a = parts(process.argv[2]), b = parts(process.argv[3]), bad = 0;
Object.keys(a).forEach(function (k) {
  var x = JSON.stringify(a[k]), y = JSON.stringify(b[k]);
  if (x === y) return;
  bad++;
  var A = [].concat(a[k]), B = [].concat(b[k]);
  var miss = A.filter(function (v) { return B.indexOf(v) < 0; }), extra = B.filter(function (v) { return A.indexOf(v) < 0; });
  console.log('다름: ' + k + ' (원본 ' + A.length + '개, 고친 글 ' + B.length + '개)');
  miss.slice(0, 4).forEach(function (v) { console.log('  사라짐: ' + String(v).slice(0, 110).replace(/\n/g, '⏎')); });
  extra.slice(0, 4).forEach(function (v) { console.log('  생김:   ' + String(v).slice(0, 110).replace(/\n/g, '⏎')); });
});
process.exit(bad ? 1 : 0);
