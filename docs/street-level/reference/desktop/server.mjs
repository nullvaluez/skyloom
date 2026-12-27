// Next's own server in a utility process. It listens on this computer only, on any free port, and answers nobody who does not know the word of this start.
import http from 'node:http';
import { createRequire } from 'node:module';

const dir = process.env.GAME_DIR, next = createRequire(`${dir}/package.json`)('next');
process.chdir(dir);
const app = next({ dev: false, dir }); await app.prepare();
const answer = app.getRequestHandler(), server = http.createServer((q, a) => { if (q.headers['x-skyloom-word'] === process.env.SKYLOOM_WORD) return answer(q, a); a.writeHead(404); a.end(); });
server.listen(0, '127.0.0.1', () => process.parentPort.postMessage({ port: server.address().port }));
