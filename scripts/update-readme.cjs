'use strict';
// Recibe por la entrada estándar la última versión publicada en GitHub y actualiza las descargas del README.
const fs = require('node:fs');
const path = require('node:path');

function updateReadme(text, release) {
  const next = /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name)?.[1];
  const current = /Descargar-v(\d+\.\d+\.\d+)/.exec(text)?.[1];
  if (!next || release.draft || release.prerelease) throw new Error('Se requiere una versión estable.');
  if (!current) throw new Error('El README no indica la versión actual.');
  // «Novedades» describe una versión concreta y se redacta a mano.
  const updated = text.split(/^(?=## )/m)
    .map(section => section.startsWith('## Novedades') ? section : section.replaceAll(current, next)).join('');
  const published = new Set(release.assets.filter(asset => asset.state === 'uploaded').map(asset => asset.browser_download_url));
  const links = updated.match(/https:\/\/[^)\s"]+\/releases\/download\/[^)\s"]+/g) || [];
  const missing = links.filter(link => !published.has(link));
  if (!links.length || missing.length) throw new Error('Faltan instaladores publicados: ' + (missing.join(', ') || 'ninguno enlazado'));
  return updated;
}

if (require.main === module) {
  const file = path.resolve(__dirname, '..', 'README.md');
  fs.writeFileSync(file, updateReadme(fs.readFileSync(file, 'utf8'), JSON.parse(fs.readFileSync(0, 'utf8'))));
}

module.exports = { updateReadme };
