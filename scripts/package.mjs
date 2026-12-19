import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const htmlPath = join(dist, 'index.html');
if (!existsSync(htmlPath)) throw new Error('dist/index.html is missing; run npm run build first.');

const checkReferences = (filePath) => {
  const source = readFileSync(filePath, 'utf8');
  if (/^\s*@import\s/m.test(source)) throw new Error(`CSS imports are not self-contained: ${filePath}`);
  const references = [...source.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map((match) => match[1]);
  for (const reference of references) {
    if (reference.startsWith('#')) continue;
    if (/^(?:https?:|\/\/|data:)/i.test(reference)) throw new Error(`External asset reference in ${filePath}: ${reference}`);
    if (reference.startsWith('/')) throw new Error(`Rooted asset reference in ${filePath}: ${reference}`);
    const target = resolve(dirname(filePath), decodeURIComponent(reference.split(/[?#]/)[0]));
    if (!target.startsWith(dist + sep) || !existsSync(target)) throw new Error(`Broken or non-relative asset path: ${reference}`);
  }
  for (const match of source.matchAll(/url\(["']?([^)'"\s]+)["']?\)/g)) {
    const reference = match[1];
    if (reference.startsWith('#')) continue;
    if (/^(?:https?:|\/\/|data:)/i.test(reference)) throw new Error(`External CSS asset reference in ${filePath}: ${reference}`);
    if (reference.startsWith('/')) throw new Error(`Rooted CSS asset reference in ${filePath}: ${reference}`);
    const target = resolve(dirname(filePath), decodeURIComponent(reference.split(/[?#]/)[0]));
    if (!target.startsWith(dist + sep) || !existsSync(target)) throw new Error(`Broken CSS asset path: ${reference}`);
  }
};

function inspect(directory) {
  for (const item of readdirSync(directory)) {
    const path = join(directory, item);
    if (statSync(path).isDirectory()) inspect(path);
    else if (/\.(?:html|css)$/i.test(path)) checkReferences(path);
  }
}

inspect(dist);
const archive = join(root, 'ricochet-rush.zip');
rmSync(archive, { force: true });
execFileSync('zip', ['-qr', archive, '.'], { cwd: dist, stdio: 'inherit' });
console.log(`Validated ${dist} and created ${archive}`);