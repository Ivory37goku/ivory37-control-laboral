'use strict';
// Publica en GitLab los instaladores de una versión.
// Uso: node scripts/gitlab-release.cjs [--ensayo] <carpeta>
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const INTENTOS = 3;

class Fallo extends Error {}

function leerVersion() {
  let version;
  try {
    version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
  } catch {
    throw new Fallo('No se pudo leer package.json en el directorio de trabajo.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Fallo('La versión de package.json debe tener la forma X.Y.Z.');
  return version;
}

function nombresEsperados(version, edicion) {
  const base = 'control-laboral-' + version;
  return [
    base + '-windows.exe',
    base + (edicion === 'paralelo' ? '-android-paralelo.apk' : '-android.apk'),
    base + '-linux-x64.AppImage',
    base + '-linux-amd64.deb',
    base + '-linux-x86_64.rpm'
  ];
}

function buscarArchivos(carpeta, nombres) {
  let entradas;
  try {
    entradas = fs.readdirSync(carpeta, { recursive: true, withFileTypes: true });
  } catch {
    throw new Fallo('No se pudo leer la carpeta: ' + carpeta);
  }
  const problemas = [];
  const archivos = [];
  for (const nombre of nombres) {
    const rutas = entradas
      .filter(e => e.isFile() && e.name === nombre)
      .map(e => path.join(e.parentPath, e.name));
    if (rutas.length === 0) problemas.push('falta ' + nombre);
    else if (rutas.length > 1) problemas.push('hay más de un ' + nombre);
    else {
      const tamano = fs.statSync(rutas[0]).size;
      if (tamano === 0) problemas.push('está vacío ' + nombre);
      else archivos.push({ nombre, ruta: rutas[0], tamano });
    }
  }
  if (problemas.length) throw new Fallo('Revisa los instaladores:\n- ' + problemas.join('\n- '));
  return archivos;
}

async function sha256(ruta) {
  const hash = createHash('sha256');
  for await (const trozo of fs.createReadStream(ruta)) hash.update(trozo);
  return hash.digest('hex');
}

// Las redirecciones no se siguen: así el token nunca viaja a otro servidor.
async function pedir(url, token, opciones = {}) {
  const respuesta = await fetch(url, {
    ...opciones,
    redirect: 'manual',
    headers: { ...opciones.headers, 'JOB-TOKEN': token }
  });
  await respuesta.body?.cancel();
  return respuesta.status;
}

function motivoRed(error) {
  return error.cause?.code || error.code || 'sin conexión';
}

async function subir(url, token, nombre, cuerpo) {
  const espera = Number(process.env.GITLAB_ESPERA_MS ?? 5000);
  for (let intento = 1; ; intento++) {
    let motivo;
    try {
      const estado = await pedir(url, token, { method: 'PUT', body: cuerpo });
      if (estado === 200 || estado === 201) return;
      if (estado < 500) throw new Fallo('GitLab rechazó la subida de ' + nombre + ' (estado ' + estado + ').');
      motivo = 'estado ' + estado;
    } catch (error) {
      if (error instanceof Fallo) throw error;
      motivo = motivoRed(error);
    }
    if (intento >= INTENTOS) throw new Fallo('No se pudo subir ' + nombre + ' tras ' + INTENTOS + ' intentos (' + motivo + ').');
    console.log('Fallo al subir ' + nombre + ' (' + motivo + '). Se reintenta.');
    await new Promise(resolve => setTimeout(resolve, espera));
  }
}

async function main(args) {
  const ensayo = args.includes('--ensayo');
  const resto = args.filter(a => a !== '--ensayo');
  if (resto.length !== 1 || resto[0].startsWith('-')) {
    throw new Fallo('Uso: node scripts/gitlab-release.cjs [--ensayo] <carpeta>');
  }
  const edicion = process.env.ANDROID_EDICION || 'paralelo';
  if (edicion !== 'paralelo' && edicion !== 'estable') {
    throw new Fallo('ANDROID_EDICION debe ser "paralelo" o "estable".');
  }
  const version = leerVersion();
  const { CI_API_V4_URL: api, CI_PROJECT_ID: proyecto, CI_COMMIT_TAG: tag, CI_JOB_TOKEN: token } = process.env;
  if (!ensayo) {
    if (tag !== 'v' + version) throw new Fallo('La etiqueta CI_COMMIT_TAG debe ser v' + version + ' (es "' + (tag || '') + '").');
    const faltan = ['CI_API_V4_URL', 'CI_PROJECT_ID', 'CI_JOB_TOKEN'].filter(n => !process.env[n]);
    if (faltan.length) throw new Fallo('Faltan variables de entorno: ' + faltan.join(', '));
  }

  const archivos = buscarArchivos(resto[0], nombresEsperados(version, edicion));
  for (const archivo of archivos) archivo.hash = await sha256(archivo.ruta);

  if (ensayo) {
    for (const a of archivos) console.log(a.nombre + '  ' + a.tamano + ' bytes  SHA-256 ' + a.hash);
    console.log('Ensayo correcto: no se ha publicado nada.');
    return;
  }

  const urlProyecto = api + '/projects/' + encodeURIComponent(proyecto);
  let estado;
  try {
    estado = await pedir(urlProyecto + '/releases/' + encodeURIComponent(tag), token);
  } catch (error) {
    throw new Fallo('No se pudo consultar la versión en GitLab (' + motivoRed(error) + ').');
  }
  if (estado === 200) {
    console.log('La versión ' + tag + ' ya está publicada. No se sube nada.');
    return;
  }
  if (estado !== 404) throw new Fallo('No se pudo consultar la versión en GitLab (estado ' + estado + ').');

  const urlPaquete = urlProyecto + '/packages/generic/control-laboral/' + version + '/';
  const sumas = archivos.map(a => a.hash + '  ' + a.nombre + '\n').join('');
  for (const a of archivos) {
    console.log('Subiendo ' + a.nombre);
    await subir(urlPaquete + a.nombre, token, a.nombre, await fs.openAsBlob(a.ruta));
  }
  console.log('Subiendo SHA256SUMS');
  await subir(urlPaquete + 'SHA256SUMS', token, 'SHA256SUMS', new Blob([sumas]));

  let descripcion = 'Instaladores de Control Laboral ' + version + ' para Windows, Android y Linux.';
  if (edicion === 'paralelo') {
    descripcion += '\n\nAndroid incluye el APK de la edición paralela. Se instala por separado del APK estable.';
  }
  const enlaces = [...archivos.map(a => a.nombre), 'SHA256SUMS'].map(nombre => ({
    name: nombre,
    url: urlPaquete + nombre,
    link_type: nombre === 'SHA256SUMS' ? 'other' : 'package',
    direct_asset_path: '/' + nombre
  }));
  try {
    estado = await pedir(urlProyecto + '/releases', token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tag,
        name: 'Control Laboral ' + version,
        description: descripcion,
        assets: { links: enlaces }
      })
    });
  } catch (error) {
    throw new Fallo('No se pudo crear la versión en GitLab (' + motivoRed(error) + ').');
  }
  if (estado !== 201) throw new Fallo('GitLab no creó la versión (estado ' + estado + ').');
  console.log('Publicada la versión ' + tag + '.');
}

main(process.argv.slice(2)).catch(error => {
  let mensaje = error instanceof Fallo ? error.message : 'Error inesperado: ' + error.message;
  const token = process.env.CI_JOB_TOKEN;
  if (token) mensaje = mensaje.split(token).join('***');
  console.error(mensaje);
  process.exitCode = 1;
});
