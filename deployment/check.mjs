import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {existsSync, readFileSync} from 'node:fs';
import {request} from 'node:http';

// Run after npm run build. Leave the local output in preview mode.
function generate(env) {
  return spawnSync(process.execPath, ['deployment/build.mjs'], {
    encoding: 'utf8',
    env: {...process.env, PM_MODE: '', PM_API_ORIGIN: '', PM_DEMO: '', VERCEL_ENV: 'production', ...env},
  });
}
const production = generate({});
assert.equal(production.status, 0, production.stderr);
assert(existsSync('.vercel/output/functions/api.func/index.cjs'));
assert.match(generate({PM_MODE: 'managed'}).stderr, /Set PM_API_ORIGIN/);
assert.match(generate({PM_DEMO: 'no'}).stderr, /Set PM_API_ORIGIN/);
assert.match(generate({PM_API_ORIGIN: 'http://example.org'}).stderr, /separate HTTPS origin/);
const live = generate({PM_API_ORIGIN: 'https://api.example.org'});
assert.equal(live.status, 0, live.stderr);
const config = JSON.parse(readFileSync('.vercel/output/config.json', 'utf8'));
const route = config.routes[0];
assert.equal('/api/webhooks/stripe'.replace(new RegExp(route.src), route.dest),
  'https://api.example.org/api/webhooks/stripe');
assert(!existsSync('.vercel/output/functions'));
const preview = generate({VERCEL_ENV: 'preview'});
assert.equal(preview.status, 0, preview.stderr);
assert(existsSync('.vercel/output/static/sw.js'));
const {default: app} = await import('../.vercel/output/functions/api.func/index.cjs');
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
async function call(path, body, token = '') {
  const req = request({
    hostname: '127.0.0.1', port: server.address().port, path: '/api/' + path,
    method: body ? 'POST' : 'GET',
    headers: {Host: 'preview.example.org', Authorization: token, 'Content-Type': 'application/json'},
  });
  req.end(JSON.stringify(body));
  const [res] = await once(req, 'response');
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'no-store');
  let data = '';
  for await (const chunk of res) data += chunk;
  return JSON.parse(data);
}
try {
  assert.equal((await call('health')).demo, true);
  const owner = await call('portfolio');
  assert.equal(owner.role, 'owner');
  for (const key of ['live', 'scheduled', 'online', 'delivery']) assert.equal(owner[key], false);
  const lease = owner.db.leases[0].lease_id;
  const {token} = await call('demo-session', {lease});
  const tenant = await call('portfolio', undefined, token);
  assert.equal(tenant.role, lease);
  assert.equal(tenant.db.leases.length, 1);
  console.log('Vercel routing and packaged demo checks passed.');
} finally {
  server.close();
}
