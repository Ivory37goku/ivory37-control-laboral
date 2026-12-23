'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');

const script = path.resolve(__dirname, '..', 'scripts', 'gitlab-release.cjs');
const VERSION = '1.2.3';
const TOKEN = 'token-secreto-de-prueba-9f8e7d';
const base = 'control-laboral-' + VERSION;
const NOMBRES = [
  base + '-windows.exe',
  base + '-android-paralelo.apk',
  base + '-linux-x64.AppImage',
  base + '-linux-amd64.deb',
  base + '-linux-x86_64.rpm'
];
const PREFIJO = '/api/v4/projects/42';
const PAQUETE = PREFIJO + '/packages/generic/control-laboral/' + VERSION + '/';
const contenido = nombre => 'contenido de ' + nombre + '\n';

function preparar(t, nombres = NOMBRES) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gitlab-release-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version: VERSION }));
  nombres.forEach((nombre, i) => {
    const sub = path.join(dir, 'salida', 'job' + i);
    fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(sub, nombre), contenido(nombre));
  });
  fs.mkdirSync(path.join(dir, 'salida'), { recursive: true });
  return dir;
}

// Imitación mínima de GitLab. "responder" puede cambiar el estado de cada petición.
async function servidor(t, responder = () => undefined) {
  const peticiones = [];
  const server = http.createServer((req, res) => {
    const trozos = [];
    req.on('data', d => trozos.push(d));
    req.on('end', () => {
      const p = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(trozos) };
      peticiones.push(p);
      const estado = responder(p, peticiones) || (req.method === 'GET' ? 404 : 201);
      res.writeHead(estado, estado >= 300 && estado < 400 ? { location: '/otro' } : {});
      res.end('{}');
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { peticiones, api: 'http://127.0.0.1:' + server.address().port + '/api/v4' };
}

function ejecutar(dir, api, { args = [], env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const hijo = spawn(process.execPath, [script, ...args, 'salida'], {
      cwd: dir,
      env: {
        PATH: process.env.PATH,
        CI_API_V4_URL: api,
        CI_PROJECT_ID: '42',
        CI_COMMIT_TAG: 'v' + VERSION,
        CI_JOB_TOKEN: TOKEN,
        GITLAB_ESPERA_MS: '5',
        ...env
      }
    });
    let salida = '';
    hijo.stdout.on('data', d => { salida += d; });
    hijo.stderr.on('data', d => { salida += d; });
    hijo.on('error', reject);
    hijo.on('close', codigo => {
      try {
        assert.ok(!salida.includes(TOKEN), 'el token aparece en la salida');
        resolve({ codigo, salida });
      } catch (error) {
        reject(error);
      }
    });
  });
}

test('publica los instaladores y después crea la versión', async t => {
  const gitlab = await servidor(t);
  const { codigo, salida } = await ejecutar(preparar(t), gitlab.api);
  assert.equal(codigo, 0, salida);
  const p = gitlab.peticiones;
  assert.deepEqual(p.map(x => x.method), ['GET', 'PUT', 'PUT', 'PUT', 'PUT', 'PUT', 'PUT', 'POST']);
  assert.equal(p[0].url, PREFIJO + '/releases/v' + VERSION);
  for (const x of p) assert.equal(x.headers['job-token'], TOKEN);
  NOMBRES.forEach((nombre, i) => {
    const subida = p[i + 1];
    assert.equal(subida.url, PAQUETE + nombre);
    assert.equal(subida.body.toString(), contenido(nombre));
    assert.equal(subida.headers['content-length'], String(Buffer.byteLength(contenido(nombre))));
  });
  assert.equal(p[6].url, PAQUETE + 'SHA256SUMS');
  assert.equal(p[6].body.toString(), NOMBRES.map(n => createHash('sha256').update(contenido(n)).digest('hex') + '  ' + n + '\n').join(''));
  assert.equal(p[7].url, PREFIJO + '/releases');
  const release = JSON.parse(p[7].body);
  assert.equal(release.tag_name, 'v' + VERSION);
  assert.equal(release.name, 'Control Laboral ' + VERSION);
  assert.match(release.description, /Android incluye el APK de la edición paralela\. Se instala por separado del APK estable\./);
  const origen = new URL(gitlab.api).origin;
  assert.deepEqual(release.assets.links, [...NOMBRES, 'SHA256SUMS'].map(n => ({
    name: n,
    url: origen + PAQUETE + n,
    link_type: n === 'SHA256SUMS' ? 'other' : 'package',
    direct_asset_path: '/' + n
  })));
});

test('la edición estable usa el APK estable', async t => {
  const gitlab = await servidor(t);
  const nombres = NOMBRES.map(n => n.replace('-android-paralelo', '-android'));
  const { codigo, salida } = await ejecutar(preparar(t, nombres), gitlab.api, { env: { ANDROID_EDICION: 'estable' } });
  assert.equal(codigo, 0, salida);
  assert.equal(gitlab.peticiones[2].url, PAQUETE + base + '-android.apk');
  assert.doesNotMatch(JSON.parse(gitlab.peticiones.at(-1).body).description, /paralela/);
});

test('no sube nada si la versión ya está publicada', async t => {
  const gitlab = await servidor(t, () => 200);
  const { codigo, salida } = await ejecutar(preparar(t), gitlab.api);
  assert.equal(codigo, 0, salida);
  assert.match(salida, /ya está publicada/);
  assert.equal(gitlab.peticiones.length, 1);
});

test('se detiene si la consulta inicial falla o redirige', async t => {
  for (const estado of [401, 500, 302]) {
    const gitlab = await servidor(t, () => estado);
    const { codigo } = await ejecutar(preparar(t), gitlab.api);
    assert.equal(codigo, 1);
    assert.equal(gitlab.peticiones.length, 1);
  }
});

test('lista todos los archivos que faltan sin usar la red', async t => {
  const gitlab = await servidor(t);
  const { codigo, salida } = await ejecutar(preparar(t, NOMBRES.slice(0, 3)), gitlab.api);
  assert.equal(codigo, 1);
  for (const nombre of NOMBRES.slice(3)) assert.ok(salida.includes('falta ' + nombre), salida);
  assert.equal(gitlab.peticiones.length, 0);
});

test('rechaza archivos vacíos o repetidos sin usar la red', async t => {
  const gitlab = await servidor(t);
  const dir = preparar(t);
  fs.writeFileSync(path.join(dir, 'salida', 'job0', NOMBRES[0]), '');
  fs.writeFileSync(path.join(dir, 'salida', NOMBRES[1]), 'copia');
  const { codigo, salida } = await ejecutar(dir, gitlab.api);
  assert.equal(codigo, 1);
  assert.match(salida, /está vacío/);
  assert.match(salida, /más de un/);
  assert.equal(gitlab.peticiones.length, 0);
});

test('una etiqueta o edición no válida falla sin usar la red', async t => {
  const gitlab = await servidor(t);
  const dir = preparar(t);
  for (const env of [{ CI_COMMIT_TAG: 'v9.9.9' }, { CI_COMMIT_TAG: VERSION }, { ANDROID_EDICION: 'otra' }]) {
    const { codigo } = await ejecutar(dir, gitlab.api, { env });
    assert.equal(codigo, 1);
  }
  assert.equal(gitlab.peticiones.length, 0);
});

test('reintenta una subida tras un error 500', async t => {
  let fallado = false;
  const gitlab = await servidor(t, p => {
    if (p.method === 'PUT' && !fallado) { fallado = true; return 500; }
  });
  const { codigo, salida } = await ejecutar(preparar(t), gitlab.api);
  assert.equal(codigo, 0, salida);
  const primeras = gitlab.peticiones.filter(p => p.url === PAQUETE + NOMBRES[0]);
  assert.equal(primeras.length, 2);
  assert.equal(primeras[1].body.toString(), contenido(NOMBRES[0]));
  assert.equal(gitlab.peticiones.at(-1).method, 'POST');
});

test('tras tres errores 500 no crea la versión', async t => {
  const gitlab = await servidor(t, p => (p.method === 'PUT' ? 503 : undefined));
  const { codigo } = await ejecutar(preparar(t), gitlab.api);
  assert.equal(codigo, 1);
  assert.deepEqual(gitlab.peticiones.map(p => p.method), ['GET', 'PUT', 'PUT', 'PUT']);
});

test('un 403 en la subida no se reintenta ni crea la versión', async t => {
  const gitlab = await servidor(t, p => (p.method === 'PUT' ? 403 : undefined));
  const { codigo, salida } = await ejecutar(preparar(t), gitlab.api);
  assert.equal(codigo, 1);
  assert.match(salida, /403/);
  assert.deepEqual(gitlab.peticiones.map(p => p.method), ['GET', 'PUT']);
});

test('solo acepta 201 al crear la versión', async t => {
  const gitlab = await servidor(t, p => (p.method === 'POST' ? 200 : undefined));
  const { codigo } = await ejecutar(preparar(t), gitlab.api);
  assert.equal(codigo, 1);
});

test('un token no válido como cabecera no se muestra', async t => {
  const gitlab = await servidor(t);
  const { codigo } = await ejecutar(preparar(t), gitlab.api, { env: { CI_JOB_TOKEN: TOKEN + '\nx' } });
  assert.equal(codigo, 1);
});

test('el ensayo comprueba los archivos sin red, token ni etiqueta', async t => {
  const gitlab = await servidor(t);
  const { codigo, salida } = await ejecutar(preparar(t), gitlab.api, {
    args: ['--ensayo'],
    env: { CI_JOB_TOKEN: '', CI_COMMIT_TAG: '' }
  });
  assert.equal(codigo, 0, salida);
  for (const n of NOMBRES) {
    const hash = createHash('sha256').update(contenido(n)).digest('hex');
    assert.ok(salida.includes(n + '  ' + Buffer.byteLength(contenido(n)) + ' bytes  SHA-256 ' + hash), salida);
  }
  assert.equal(gitlab.peticiones.length, 0);
});
