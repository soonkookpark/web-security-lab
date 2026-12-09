// 과정 글(.md)의 실행기 블록을 위에서 아래로 실제 실행해 출력을 보여 준다.
// 글에 적은 "나와야 할 결과"가 맞는지 확인하는 용도.
// 실행: node tools/lesson-run.js w04-authorization.md
var fs = require('fs');
var path = require('path');
var LabCore = require(path.join(__dirname, '..', 'assets', 'lab-core.js'));
var LabChecks = require(path.join(__dirname, '..', 'assets', 'lab-checks.js'));

var file = process.argv[2];
if (!file) { console.error('사용법: node tools/lesson-run.js <글.md>'); process.exit(2); }
var md = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

// 순서대로: 코드 블록 + {: .run|.server}, 판정, 초기화
var re = /```js\n((?:(?!\n```)[\s\S])*)\n```\n\{: \.(run|server)\}|<p class="lab-check" data-check="([^"]+)">|<p class="lab-reset">/g;
var steps = [], m;
while ((m = re.exec(md))) {
  if (m[2]) steps.push({ kind: m[2], code: m[1] });
  else if (m[3]) steps.push({ kind: 'check', id: m[3] });
  else steps.push({ kind: 'reset' });
}

(async function () {
  var lab = LabCore.createLab(LabChecks.checks);
  var ids = [], n = 0, bad = 0;
  for (var s of steps) {
    n++;
    if (s.kind === 'reset') { lab.reset(); console.log('\n#' + n + ' [초기화]'); continue; }
    if (s.kind === 'check') {
      if (ids.indexOf(s.id) < 0) ids.push(s.id);
      var c = await lab.runCheck(s.id);
      console.log('\n#' + n + ' [판정 ' + s.id + '] ' + (c.pass ? '통과' : '아직 취약') + ' — ' + c.reason);
      continue;
    }
    console.log('\n#' + n + ' [' + (s.kind === 'run' ? '요청' : '서버') + '] ' + s.code.split('\n')[0]);
    if (s.kind === 'server') {
      var a = await lab.apply(s.code);
      console.log('  ' + (a.ok ? '적용됨' : '적용 실패: ' + a.error));
      if (!a.ok) bad++;
    } else {
      var r = await lab.run(s.code);
      r.out.forEach(function (o) { console.log('  ' + (o.kind === 'render' ? '[미리보기] ' + o.html : (o.kind === 'error' ? '[오류] ' : '') + o.text)); });
      if (r.serverLog.length) console.log('  (서버 로그) ' + r.serverLog.join(' | '));
      if (r.dead) console.log('  ** 서버 중단 상태 **');
    }
  }
  // 글 끝 시점(모범 답까지 다 적용된 상태)에는 글에 나온 판정이 전부 통과해야 한다
  console.log('\n== 글 끝 시점의 판정 ==');
  if (lab.dead) { console.log('서버가 중단 상태로 끝났습니다'); bad++; }
  for (var id of ids) {
    var f = await lab.runCheck(id);
    console.log((f.pass ? '통과  ' : '취약  ') + id + ' — ' + f.reason);
    if (!f.pass) bad++;
  }
  process.exit(bad ? 1 : 0);
})();
