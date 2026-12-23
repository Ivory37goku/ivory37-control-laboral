'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'android-app/app/build/generated/webAssets');
const check = process.argv.includes('--check');
const mismatches = [];
const files = require('../package.json').build.files.filter(file => !file.startsWith('desktop/'));
for (const file of files) {
  const source = path.resolve(root, file);
  const target = path.resolve(destination, file);
  if (!source.startsWith(root + path.sep) || !target.startsWith(destination + path.sep)) throw new Error('Invalid asset path: ' + file);
  if (check) {
    if (!fs.existsSync(target) || !fs.readFileSync(source).equals(fs.readFileSync(target))) mismatches.push(file);
    continue;
  }
  if (fs.existsSync(target) && fs.readFileSync(source).equals(fs.readFileSync(target))) continue;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}
if (mismatches.length) {
  console.error('Recursos Android ausentes o distintos:\n' + mismatches.join('\n') + '\nEjecuta npm run sync:android.');
  process.exitCode = 1;
} else {
  console.log((check ? 'Recursos Android verificados: ' : 'Recursos Android sincronizados: ') + files.length);
}
