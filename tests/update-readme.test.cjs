'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { updateReadme } = require('../scripts/update-readme.cjs');
const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
const current = /Descargar-v(\d+\.\d+\.\d+)/.exec(readme)[1];
const next = '99.0.1';
const assets = readme.match(/https:\/\/[^)\s"]+\/releases\/download\/[^)\s"]+/g)
  .map(url => ({ state: 'uploaded', browser_download_url: url.replaceAll(current, next) }));
const release = { tag_name: 'v' + next, draft: false, prerelease: false, assets };
const news = text => text.split('## Novedades')[1].split(/^## /m)[0];

test('the real README points every download to the new release and keeps the written news', () => {
  const updated = updateReadme(readme, release);
  assert.equal(assets.length, 5);
  assert.ok(assets.every(asset => updated.includes(asset.browser_download_url)));
  assert.equal(news(updated), news(readme));
  assert.ok(!updated.replace(news(updated), '').includes(current));
});

test('the README is not updated with a missing installer or an unstable release', () => {
  assert.throws(() => updateReadme(readme, { ...release, assets: assets.slice(1) }), /Faltan instaladores/);
  assert.throws(() => updateReadme(readme, { ...release, prerelease: true }), /versión estable/);
});
