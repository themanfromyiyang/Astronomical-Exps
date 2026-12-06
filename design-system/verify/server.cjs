const http = require('node:http');
const { createReadStream } = require('node:fs');
const { realpath, stat } = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'
};

async function serve(port = 8794) {
  const canonicalRoot = await realpath(root);
  const server = http.createServer(async (request, response) => {
    try {
      if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
      let route = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      if (route === '/' || route === '/site') {
        response.writeHead(302, { Location: '/site/' }).end(); return;
      }
      if (route.endsWith('/')) route += 'index.html';
      if (!/^\/(?:site|library|spec)\//.test(route) || route.includes('\\') || route.includes('\0')) {
        response.writeHead(404).end(); return;
      }
      const file = await realpath(path.resolve(canonicalRoot, '.' + route));
      const relative = path.relative(canonicalRoot, file);
      const type = types[path.extname(file).toLowerCase()];
      if (!/^(site|library|spec)[\\/]/.test(relative) || !type) { response.writeHead(404).end(); return; }
      const info = await stat(file);
      if (!info.isFile()) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size, 'X-Content-Type-Options': 'nosniff' });
      if (request.method === 'HEAD') response.end();
      else createReadStream(file).on('error', () => response.destroy()).pipe(response);
    } catch (error) {
      response.writeHead(error instanceof URIError ? 400 : error.code === 'ENOENT' ? 404 : 500).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return { server, url: 'http://127.0.0.1:' + server.address().port };
}

if (require.main === module) {
  serve(process.argv[2] === undefined ? undefined : Number(process.argv[2])).then(({ url }) => console.log(url + '/site/')).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { root, serve };
