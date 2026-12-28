// Serves the design-options folder so the mockups load their web fonts.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join, extname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
createServer(async (req, res) => {
  const path = req.url === '/' ? '/option-1.html' : req.url.split('?')[0];
  try {
    const file = await readFile(join(root, path));
    res.writeHead(200, {'Content-Type': types[extname(path)] || 'application/octet-stream'});
    res.end(file);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}).listen(4173, '127.0.0.1', () => console.log('Design options on http://127.0.0.1:4173'));
