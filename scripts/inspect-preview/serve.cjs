// Local-only replay. Point this at the loopback port of a production build.
// Neither this shell nor the simulated feed is part of the player application.
const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const sourcePort = Number(process.argv[2] || 3256);
const port = Number(process.argv[3] || 3255);
const scenario = readFileSync(join(__dirname, 'scenario.js'), 'utf8');
const local = '127.0.0.1';
const server = http.createServer((request, response) => {
  if (request.method !== 'GET' || !request.url.startsWith('/')) return response.writeHead(405).end();
  const url = new URL('http://' + local + request.url);
  const path = url.pathname;
  const weather = path === '/manhattan' ? 'corrected' : url.searchParams.get('weatherReview');
  if ((path === '/' || path === '/manhattan') && ['corrected','previous','fog','clear'].includes(weather)) {
    const flag = weather === 'previous' ? '-WEATHER_VISIBILITY' : 'WEATHER_VISIBILITY';
    const query = '?graphicsReview=1&weatherReview=' + weather + '&flags=' + flag;
    if (path !== '/' || url.search !== query) return response.writeHead(302,{location:'/'+query}).end();
  } else if (path === '/' || path === '/before' || path === '/west' || path === '/south' || path === '/hills') {
    const before = path === '/before' || url.searchParams.get('flags') === '-QUICK_INSPECT';
    const city = path === '/' ? url.searchParams.get('cityReview') : path.slice(1);
    const query = city === 'west' || city === 'south' || city === 'hills'
      ? '?graphicsReview=1&cityReview=' + city
      : '?graphicsReview=1&flags=' + (before ? '-' : '') + 'QUICK_INSPECT';
    if (path !== '/' || url.search !== query) return response.writeHead(302, {location:'/'+query}).end();
  }
  if (path === '/scenario.js') {
    return response.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'}).end(scenario);
  }
  const upstream = http.get({hostname:local, port:sourcePort, path:request.url, headers:{'accept-encoding':'identity'}}, res=>{
    if (path !== '/') {
      response.writeHead(res.statusCode, res.headers);
      res.pipe(response);
      return;
    }
    let html = '';
    res.setEncoding('utf8');
    res.on('data', part=>{html+=part;});
    res.on('end', ()=>{
      response.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      response.end(html.replace('<head>', '<head><script src="/scenario.js"></script>'));
    });
  });
  upstream.on('error',()=>response.writeHead(502).end('Start the local Skyloom build on port '+sourcePort));
});
server.listen(port, local, ()=>console.log('Local replay at http://'+local+':'+port+'/ and /before'));
