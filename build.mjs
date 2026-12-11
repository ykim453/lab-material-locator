import { mkdir, readFile, writeFile } from 'node:fs/promises';

const routes = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/data.js': ['data.js', 'text/javascript'],
  '/scene.js': ['scene.js', 'text/javascript'],
  '/sheet.js': ['sheet.js', 'text/javascript']
};
const assets = Object.fromEntries(await Promise.all(Object.entries(routes).map(async ([path, [file, type]]) => {
  let text = await readFile(new URL('./dist/' + file, import.meta.url), 'utf8');
  if (path === '/') text = text.replace('<head>', '<head><meta name="hosted-site" content="true">');
  return [path, [type + '; charset=utf-8', text]];
})));
const source = await readFile(new URL('./worker.mjs', import.meta.url), 'utf8');
const inventoryData = assets['/data.js'][1].replace(/^export /gm, '');
await mkdir(new URL('./dist/server/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/server/index.js', import.meta.url), 'const assets = ' + JSON.stringify(assets) + ';\n' + inventoryData + '\n' + source);
