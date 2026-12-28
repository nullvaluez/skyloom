// The game as a program (npm run desktop): one fixed address, Next's own server inside, nothing of Node in the page. Not tried here: Electron is not installed.
//   GAME_DIR: a checkout with node_modules and a production build, this one if nothing is said.            (Linux without a card: LOOK=soft, under xvfb-run, --no-sandbox as root)
import { app, BrowserWindow, net, protocol, session, utilityProcess } from 'electron';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const HERE = import.meta.dirname, GAME_DIR = process.env.GAME_DIR || path.join(HERE, '..'), WORD = randomUUID(), HOME = 'skyloom://game/', T0 = Date.now(), say = (...x) => console.log(`${Date.now() - T0} ms`, ...x);
if (process.env.DATA_DIR) app.setPath('userData', process.env.DATA_DIR);
app.commandLine.appendSwitch('force_high_performance_gpu');
if (process.env.LOOK === 'soft') { app.commandLine.appendSwitch('use-angle', 'swiftshader'); app.commandLine.appendSwitch('enable-unsafe-swiftshader'); }
// Settings, saves and caches belong to an address. This one is the same at every start; http://127.0.0.1:<any free port> would lose them all.
protocol.registerSchemesAsPrivileged([{ scheme: 'skyloom', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
app.on('window-all-closed', () => app.quit());
app.whenReady().then(start); // never `await app.whenReady()` at the top level: Electron waits for this module, the module for Electron, for ever

async function start() {
  const child = utilityProcess.fork(path.join(HERE, 'server.mjs'), [], { env: { ...process.env, GAME_DIR, SKYLOOM_WORD: WORD }, stdio: 'inherit' });
  const { port } = await new Promise((ready) => child.once('message', ready)); say('server ready');
  protocol.handle('skyloom', (request) => {
    const { pathname, search } = new URL(request.url), headers = new Headers(request.headers);
    headers.set('x-skyloom-word', WORD); headers.delete('origin'); // with it net.fetch refuses fonts and whatever else is asked for as "cors"
    return net.fetch(`http://127.0.0.1:${port}${pathname}${search}`, { method: request.method, headers, body: request.body, duplex: 'half', signal: request.signal, bypassCustomProtocolHandlers: true })
      .catch((error) => { say('lost', pathname, error.message); return new Response(null, { status: 502 }); });
  });
  session.defaultSession.setPermissionRequestHandler((_, what, answer) => answer(['fullscreen', 'pointerLock'].includes(what)));
  const win = new BrowserWindow({ width: 1280, height: 720, webPreferences: { preload: path.join(HERE, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith(HOME)) event.preventDefault(); });
  win.webContents.on('render-process-gone', (_, why) => say('the page is gone', why.reason));
  await win.loadURL(HOME); say('page loaded', `Electron ${process.versions.electron}, Chromium ${process.versions.chrome}, Node ${process.versions.node}`);
}
