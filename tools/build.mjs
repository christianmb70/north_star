// Bundle the site's code: node build.mjs [--watch]
import * as esbuild from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opts = {
  entryPoints: [path.join(root, 'src/main.js')],
  outfile: path.join(root, 'js/app.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['safari14', 'chrome90', 'firefox90'],
  nodePaths: [path.join(root, 'tools/node_modules')],
  legalComments: 'none',
  logLevel: 'info',
};
if (process.argv.includes('--watch')) {
  const ctx = await esbuild.context(opts);
  await ctx.watch();
} else {
  await esbuild.build(opts);
}
