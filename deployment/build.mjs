import {cp, mkdir, rm, writeFile} from 'node:fs/promises';
import {build} from 'esbuild';

const origin = process.env.PM_API_ORIGIN?.trim();
const output = '.vercel/output';
const json = (file, data) => writeFile(file, JSON.stringify(data, null, 2));
if (origin) {
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin !== origin || url.host === process.env.VERCEL_URL) {
    throw Error('PM_API_ORIGIN must be a separate HTTPS origin without a trailing slash');
  }
} else if (process.env.PM_MODE === 'managed' || process.env.PM_DEMO === 'no') {
  throw Error('Set PM_API_ORIGIN for live use. Demo mode is disabled.');
} else {
  console.log('Building the shared sample-data demo. Set PM_API_ORIGIN for live service.');
}

await rm(output, {recursive: true, force: true});
await cp('dist', output + '/static', {recursive: true});
if (!origin) {
  const dir = output + '/functions/api.func';
  await mkdir(dir, {recursive: true});
  await build({
    entryPoints: ['deployment/demo.ts'],
    outfile: dir + '/index.cjs',
    bundle: true,
    platform: 'node',
    target: 'node24',
    footer: {js: 'module.exports = module.exports.default;'},
  });
  await json(dir + '/.vc-config.json', {
    runtime: 'nodejs24.x', launcherType: 'Nodejs', handler: 'index.cjs',
  });
}
await json(output + '/config.json', {
  version: 3,
  routes: [
    {src: '^/api(/.*)?$', dest: origin ? origin + '/api$1' : '/api'},
    {src: '^/(sw[.]js|index[.]html|manifest[.]webmanifest)?$', headers: {'Cache-Control': 'no-cache'}, continue: true},
    {handle: 'filesystem'},
    {src: '^/[^.]*$', dest: '/index.html'},
  ],
});
