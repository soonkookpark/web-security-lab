// 실행: node tools/local-test.js  (local/에서 npm install을 먼저)
// 진짜 Node 서버(local/server.js)가 가짜 서버와 같은 판정 결과를 내는지 확인한다.
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const { DEFAULT_SERVER } = require('../assets/lab-core.js');
const answers = require('./answers.js');

const LOCAL = path.join(__dirname, '..', 'local');
const PORT = 3111;
const BASE = 'http://localhost:' + PORT;
const { runCheck, ids } = require(path.join(LOCAL, 'check.js'));
let failed = 0;
const expect = (cond, msg) => { if (!cond) { failed++; console.log('  실패: ' + msg); } else console.log('  ok: ' + msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function up() {
  return new Promise((r) => net.connect(PORT, '127.0.0.1').on('connect', function () { this.destroy(); r(true); }).on('error', () => r(false)));
}

// 서버를 띄운다. 이미 죽었으면 다시 띄운다.
let child = null;
async function ensure(file, env) {
  if (child && child.exitCode === null && (await up())) return;
  if (child && child.exitCode === null) { child.kill(); await wait(100); }
  child = spawn(process.execPath, [file], { cwd: LOCAL, env: { ...process.env, ...env, PORT: String(PORT) }, stdio: 'ignore' });
  for (let i = 0; i < 100 && !(await up()); i++) await wait(50);
  if (!(await up())) throw new Error('서버가 켜지지 않았습니다: ' + file);
}
async function stop() {
  if (child && child.exitCode === null) { child.kill(); await wait(200); }
  child = null;
}

async function runAll(file, env, want) {
  for (const id of ids) {
    await ensure(file, env);
    const r = await runCheck(id, BASE);
    expect(r.pass === want, id + ' -> ' + (r.pass ? '통과' : '아직 취약') + ' — ' + r.reason);
    if (r.dead) { child.kill(); await wait(300); }
  }
  await stop();
}

(async function () {
  const orig = fs.readFileSync(path.join(LOCAL, 'server.js'), 'utf8');

  console.log('0) local/server.js가 DEFAULT_SERVER와 같은 코드를 담고 있음');
  expect(orig.includes(DEFAULT_SERVER.trimEnd()), 'DEFAULT_SERVER 전체 포함');
  expect(orig.trimEnd().endsWith('start();'), '맨 끝이 start();');

  console.log('1) 원본 서버: 전부 "아직 취약"');
  await runAll('server.js', {}, false);

  console.log('2) 모범 답안을 끼운 서버: 전부 통과');
  const tmp = path.join(LOCAL, 'server.__test.js');
  const code = Object.keys(answers).map((k) => answers[k]).join('\n');
  const i = orig.lastIndexOf('start();');
  fs.writeFileSync(tmp, orig.slice(0, i) + code + '\n' + orig.slice(i));
  try { await runAll('server.__test.js', { LAB_REPLACE: '1' }, true); }
  finally { await stop(); fs.unlinkSync(tmp); }

  console.log(failed ? '\n실패 ' + failed + '건' : '\n전부 통과');
  process.exit(failed ? 1 : 0);
})().catch(async (e) => { console.log(e); await stop(); process.exit(1); });
