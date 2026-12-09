// 실행: node tools/selftest.js
var path = require('path');
var LabCore = require(path.join(__dirname, '..', 'assets', 'lab-core.js'));
var LabChecks = require(path.join(__dirname, '..', 'assets', 'lab-checks.js'));
var answers = require('./answers.js');

var failed = 0;
function expect(cond, msg) { if (!cond) { failed++; console.log('  실패: ' + msg); } else console.log('  ok: ' + msg); }

async function checkAll(lab) {
  var res = {};
  for (var c of LabChecks.checks) res[c.id] = await lab.runCheck(c.id);
  return res;
}

(async function () {
  var lab = LabCore.createLab(LabChecks.checks);
  console.log('판정 ' + LabChecks.checks.length + '개');

  console.log('1) 기본(취약) 서버: 전부 pass:false여야 함');
  var r1 = await checkAll(lab);
  Object.keys(r1).forEach(function (id) { expect(r1[id].pass === false, id + ' -> ' + r1[id].reason); });
  expect(!lab.dead, '판정 뒤 서버가 살아 있음(재시작됨)');

  console.log('2) 모범 답안 적용 뒤: 전부 pass:true여야 함');
  lab.reset();
  for (var k of Object.keys(answers)) {
    var a = await lab.apply(answers[k]);
    expect(a.ok, '적용 ' + k + (a.ok ? '' : ' ' + a.error));
  }
  var r2 = await checkAll(lab);
  Object.keys(r2).forEach(function (id) { expect(r2[id].pass === true, id + ' -> ' + r2[id].reason); });

  console.log('3) 서버 중단과 복구');
  lab.reset();
  var d = await lab.run("const ws = new WebSocket('ws://localhost:3000/ws'); ws.onopen = () => ws.send('{bad'); await sleep(100);");
  expect(lab.dead && d.dead, '깨진 JSON(인증된 연결)으로 서버 중단');
  var login = "await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'alice',password:'alice-pass'})});";
  // 인증 안 된 연결은 JSON.parse까지 못 가므로 위에서 죽지 않을 수 있다: 로그인 후 다시 시도
  lab.reset();
  await lab.run(login);
  d = await lab.run("const ws = new WebSocket('ws://localhost:3000/ws'); ws.onopen = () => ws.send('{bad'); await sleep(100);");
  expect(lab.dead && d.dead, '로그인한 연결의 깨진 JSON으로 서버 중단');
  d = await lab.run("await fetch('/api/me');");
  expect(d.out.some(function (o) { return /TypeError: Failed to fetch/.test(o.text); }), '중단 뒤 fetch가 TypeError로 reject');
  lab.reset();
  d = await lab.run("console.log((await fetch('/api/comments')).status);");
  expect(!lab.dead && d.out[0].text === '200', '초기화 뒤 복구');
  await lab.apply("app.get('/api/boom', () => { throw new Error('x'); });");
  d = await lab.run("console.log((await fetch('/api/boom')).status);");
  expect(d.out[0].text === '500' && !lab.dead, 'HTTP 핸들러 예외는 500이고 서버는 산다');
  d = await lab.run("await fetch('http://example.com/');");
  expect(/실습 서버 밖/.test(d.out[0].text), '외부 주소는 거부');

  console.log('4) 요청 블록: jar 유지와 lab.origin');
  lab.reset();
  await lab.run(login);
  d = await lab.run("console.log((await fetch('/api/me')).status);");
  expect(d.out[0].text === '200', '다음 실행에서 /api/me 200 (jar 유지)');
  await lab.apply("app.get('/api/o', (req, res) => { log('origin=' + req.headers.origin); res.json({ cookie: !!req.cookies.sid }); });");
  d = await lab.run("lab.origin = 'http://other.example'; console.log(await (await fetch('/api/o')).json());");
  expect(d.serverLog.some(function (l) { return /origin=http:\/\/other\.example/.test(l); }), 'Origin 헤더 반영');
  expect(/"cookie": true/.test(d.out[0].text), 'SameSite 없는 쿠키는 다른 출처에서도 붙음');
  await lab.apply(answers.w2);
  lab.reset(); // 기본 서버로 돌아가므로 w2 적용을 다시
  await lab.apply(answers.w2);
  await lab.apply("app.get('/api/o', (req, res) => res.json({ cookie: !!req.cookies.sid }));");
  d = await lab.run(login + "console.log(await (await fetch('/api/o')).json()); lab.origin = 'http://other.example'; console.log(await (await fetch('/api/o')).json());");
  expect(/true/.test(d.out[0].text) && /false/.test(d.out[1].text), 'SameSite=Lax 쿠키는 다른 출처에서 안 붙음');
  d = await lab.run("lab.renderText('<b>x</b>'); console.log({a:1});");
  expect(d.out[0].kind === 'render' && d.out[1].text.indexOf('"a": 1') >= 0, 'render / console 객체 출력');

  console.log(failed ? '\n실패 ' + failed + '건' : '\n전부 통과');
  process.exit(failed ? 1 : 0);
})().catch(function (e) { console.log(e); process.exit(1); });
