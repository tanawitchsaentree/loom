// Preview's "My machine" uses the port the prototype really runs on. A stand-in prototype answers on
// 4203 while 4200 is made to look closed (fetch to it fails), and look() must report 4203.
import { createRequire } from 'node:module';
import http from 'node:http';
const { ProtoServer } = createRequire(import.meta.url)('../console/electron/proto-server.cjs');
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(q.url === '/workspace/versions.json' ? '{"versions":[]}' : '{}'); });
await new Promise((ok) => srv.listen(4203, '127.0.0.1', ok));
const real = globalThis.fetch;
globalThis.fetch = (u, o) => (/:420[0-2]\//.test(String(u)) ? Promise.reject(new Error('closed')) : real(u, o));
const states = [];
const ps = new ProtoServer((s) => states.push(s));
const s = await ps.look();
const okUp = s.status === 'up' && /:4203$/.test(s.url) && s.ours === false;
console.log(`${okUp ? 'ok  ' : 'FAIL'} look() finds the prototype on ${s.url || 'nothing'} and does not claim it`);
srv.close(); await new Promise((r) => setTimeout(r, 50));
const s2 = await ps.look();
const okOff = s2.status === 'off' && !s2.url;
console.log(`${okOff ? 'ok  ' : 'FAIL'} once it stops, look() says off`);
process.exit(okUp && okOff ? 0 : 1);
