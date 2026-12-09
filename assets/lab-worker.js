/* Worker 진입점: postMessage 프로토콜만 처리한다. */
importScripts('lab-core.js', 'lab-checks.js');

var lab = LabCore.createLab(LabChecks.checks);

// 실제 네트워크 수단을 막는다 (사용자 코드는 가짜 fetch/WebSocket만 쓴다)
['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'Worker', 'SharedWorker', 'importScripts'].forEach(function (n) {
  try {
    Object.defineProperty(self, n, { configurable: true, writable: true, value: function () { throw new Error('실습 서버 밖으로는 요청할 수 없습니다'); } });
  } catch (e) { /* 무시 */ }
});

// 메시지: {id, type: run|apply|check|reset|db, code, checkId, tables}
// 응답: {id, ...결과, dbs: {표이름: 행 배열}}
self.onmessage = async function (e) {
  var m = e.data, r;
  try {
    if (m.type === 'run') r = await lab.run(m.code);
    else if (m.type === 'apply') r = await lab.apply(m.code);
    else if (m.type === 'check') r = await lab.runCheck(m.checkId);
    else if (m.type === 'reset') { lab.reset(); r = {}; }
    else r = {};
    r.dbs = {};
    for (var t of (m.tables || [])) { try { r.dbs[t] = await lab.db(t); } catch (x) { r.dbs[t] = null; } }
    r.dead = lab.dead;
  } catch (err) {
    r = { fatal: String(err && err.message || err), dead: lab.dead };
  }
  r.id = m.id;
  postMessage(r);
};
