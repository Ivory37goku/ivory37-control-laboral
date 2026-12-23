'use strict';
// Uso único: copia a GitLab versiones ya publicadas en GitHub (versiones.json).
// Descarga, comprueba la huella de los cinco instaladores y solo entonces publica.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const { CI_API_V4_URL: api, CI_PROJECT_ID: proyecto, GITLAB_TOKEN_TEMPORAL: token, VERSIONES: lista = 'versiones.json' } = process.env;
const espera = Number(process.env.ESPERA_MS ?? 5000);
const url = api + '/projects/' + proyecto;

async function gitlab(ruta, opciones = {}) {
  const r = await fetch(url + ruta, { ...opciones, redirect: 'manual', headers: { ...opciones.headers, 'PRIVATE-TOKEN': token } });
  await r.body?.cancel();
  return r.status;
}

async function reintentar(que, accion) {
  for (let intento = 1; ; intento++) {
    try { return await accion(); } catch (error) {
      if (intento === 3 || error.definitivo) throw new Error(que + ': ' + error.message);
      await new Promise(r => setTimeout(r, espera));
    }
  }
}

async function descargar(origen, archivo, destino) {
  const r = await fetch(origen + archivo.nombre);
  if (!r.ok) throw new Error('descarga con estado ' + r.status);
  const hash = createHash('sha256');
  await pipeline(Readable.fromWeb(r.body), async function* (datos) {
    for await (const d of datos) { hash.update(d); yield d; }
  }, fs.createWriteStream(destino));
  if (hash.digest('hex') !== archivo.sha256) throw new Error('la huella no coincide');
}

async function subir(ruta, cuerpo) {
  const estado = await gitlab(ruta, { method: 'PUT', body: await cuerpo() });
  if (estado !== 200 && estado !== 201) throw Object.assign(new Error('subida con estado ' + estado), { definitivo: estado < 500 });
}

async function main() {
  if (!token) throw new Error('Falta el secreto GITLAB_TOKEN_TEMPORAL. No se ha hecho nada.');
  const { paquete, versiones } = JSON.parse(fs.readFileSync(lista, 'utf8'));
  for (const v of versiones) {
    const existe = await gitlab('/releases/' + v.tag);
    if (existe === 200) { console.log(v.tag + ': ya estaba publicada.'); continue; }
    if (existe !== 404) throw new Error(v.tag + ': consulta con estado ' + existe);
    fs.mkdirSync('copia', { recursive: true });
    for (const a of v.archivos) await reintentar(a.nombre, () => descargar(v.origen, a, path.join('copia', a.nombre)));
    console.log(v.tag + ': huellas correctas.');
    const base = '/packages/generic/' + paquete + '/' + v.tag.slice(1) + '/';
    for (const a of v.archivos) await reintentar(a.nombre, () => subir(base + a.nombre, () => fs.openAsBlob(path.join('copia', a.nombre))));
    const sumas = v.archivos.map(a => a.sha256 + '  ' + a.nombre + '\n').join('');
    await reintentar('SHA256SUMS', () => subir(base + 'SHA256SUMS', () => new Blob([sumas])));
    const links = [...v.archivos.map(a => a.nombre), 'SHA256SUMS'].map(n => ({
      name: n, url: url + base + n, direct_asset_path: '/' + n, link_type: n === 'SHA256SUMS' ? 'other' : 'package'
    }));
    const estado = await gitlab('/releases', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_name: v.tag, name: v.nombre, description: v.descripcion, released_at: v.fecha, assets: { links } })
    });
    if (estado !== 201) throw new Error(v.tag + ': GitLab no creó la versión (' + estado + ')');
    fs.rmSync('copia', { recursive: true });
    console.log(v.tag + ': publicada con ' + v.archivos.length + ' instaladores.');
  }
}

main().catch(e => { console.error(token ? String(e.message).split(token).join('***') : e.message); process.exitCode = 1; });
