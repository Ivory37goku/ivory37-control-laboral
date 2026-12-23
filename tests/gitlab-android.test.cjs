'use strict';
// Usa bash y herramientas GNU; el job de Windows también ejecuta npm test.
const test = process.platform === 'linux' ? require('node:test') : require('node:test').skip;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const script = path.join(__dirname, '..', 'scripts', 'gitlab-android.sh');
const CERT_ESTABLE = '623d2634046d6d36ad340f231e0dced2b2846dd6ee9a63d35751bd23df4a1b4b';
const CERT_PARALELO = '631fc0414babbaa044378bd0a52e0bb7464d7dc8c14d2314dc51001aac27de1a';
const PASSWORD = 'clave-falsa-de-prueba-91';
const KEYSTORE = Buffer.from('almacen de claves falso para pruebas').toString('base64');

const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, { mode: 0o755 });
};

const badging = ({ paralelo = true, version = '1.2.3', code = '7', extra = '' } = {}) => [
  `package: name='com.ivory37.controllaboral${paralelo ? '.preview' : ''}' versionCode='${code}' versionName='${version}${paralelo ? '-preview' : ''}'`,
  "application-label:'Control Laboral'",
  extra,
].join('\n');

function run(t, { env = {}, cert = CERT_PARALELO, info = badging(), fallos = 0, sdk = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gitlab-android-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = path.join(root, 'project');
  const home = path.join(root, 'sdk');
  const tmp = path.join(root, 'tmp');
  const out = path.join(root, 'out');
  const log = path.join(root, 'log');
  fs.mkdirSync(tmp);

  write(path.join(project, 'package.json'), '{"version":"1.2.3"}');
  write(path.join(project, 'android-app/app/build.gradle'), 'android {\n  defaultConfig {\n    versionCode 7\n  }\n}\n');
  write(path.join(project, 'android-app/gradlew'), `
echo "gradle $* password=\${ANDROID_KEYSTORE_PASSWORD+si} file=\${ANDROID_KEYSTORE_FILE+si} base64=\${ANDROID_KEYSTORE_BASE64+si}" >> "$LOG"
if [[ -n "\${ANDROID_KEYSTORE_FILE:-}" ]]; then echo "keystore-mode $(stat -c %a "$ANDROID_KEYSTORE_FILE")" >> "$LOG"; fi
(( $(grep -c '^gradle' "$LOG") > ${fallos} )) || exit 1
for variant in preview/app-preview release/app-release-unsigned; do
  mkdir -p "app/build/outputs/apk/\${variant%/*}"
  echo apk > "app/build/outputs/apk/$variant.apk"
done
`);

  const tools = path.join(root, 'fake-tools');
  write(path.join(tools, 'apksigner'), `#!/usr/bin/env bash
echo "apksigner $*" >> "$LOG"
if [[ "$1" == sign ]]; then
  while (( $# > 1 )); do [[ "$1" != --out ]] || out="$2"; shift; done
  cp "$1" "$out"
else
  echo "Signer #1 certificate SHA-256 digest: ${cert}"
fi
`);
  write(path.join(root, 'badging.txt'), `${info}\n`);
  write(path.join(tools, 'aapt'), `#!/usr/bin/env bash\ncat '${path.join(root, 'badging.txt')}'\n`);
  fs.mkdirSync(home);
  if (sdk) {
    fs.cpSync(tools, path.join(home, 'build-tools/37.0.0'), { recursive: true });
    write(path.join(home, 'platforms/android-36/android.jar'), '');
  }
  write(path.join(home, 'cmdline-tools/latest/bin/sdkmanager'), `#!/usr/bin/env bash
echo "sdkmanager $*" >> "$LOG"
if [[ "$*" == *--licenses* ]]; then read -r answer; exit 0; fi
mkdir -p '${home}/build-tools' '${home}/platforms/android-36'
cp -r '${tools}' '${home}/build-tools/37.0.0'
touch '${home}/platforms/android-36/android.jar'
`);

  const result = spawnSync('bash', [script, out], {
    cwd: project,
    encoding: 'utf8',
    timeout: 30000,
    env: {
      PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`,
      TMPDIR: tmp,
      ANDROID_HOME: home,
      LOG: log,
      ANDROID_KEYSTORE_BASE64: KEYSTORE,
      ANDROID_KEYSTORE_PASSWORD: PASSWORD,
      ANDROID_ESPERA_REINTENTO: '0',
      ...env,
    },
  });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  const output = result.stdout + result.stderr;
  const apks = fs.existsSync(out) ? fs.readdirSync(out) : [];

  // Invariantes de todos los casos: sin secretos a la vista y sin restos de la firma.
  for (const secret of [PASSWORD, KEYSTORE, env.ANDROID_KEYSTORE_BASE64]) {
    if (!secret) continue;
    assert.ok(!output.includes(secret), 'secreto en la salida');
    assert.ok(!calls.includes(secret), 'secreto en los argumentos');
  }
  assert.deepEqual(fs.readdirSync(tmp), [], 'quedan restos en TMPDIR');
  return { status: result.status, output, calls, apks };
}

const estable = { env: { ANDROID_EDICION: 'estable' }, cert: CERT_ESTABLE, info: badging({ paralelo: false }) };

test('paralelo correcto (edición por defecto)', (t) => {
  const r = run(t);
  assert.equal(r.status, 0, r.output);
  assert.deepEqual(r.apks, ['control-laboral-1.2.3-android-paralelo.apk']);
  assert.match(r.calls, /gradle --no-daemon assemblePreview password=si file=si base64=\n/);
  assert.match(r.calls, /keystore-mode 600/);
  assert.doesNotMatch(r.calls, /sdkmanager/);
});

test('estable correcto: gradle sin contraseña ni ANDROID_KEYSTORE_FILE', (t) => {
  const r = run(t, { ...estable, env: { ANDROID_EDICION: 'estable', ANDROID_KEYSTORE_FILE: '/heredada' } });
  assert.equal(r.status, 0, r.output);
  assert.deepEqual(r.apks, ['control-laboral-1.2.3-android.apk']);
  assert.match(r.calls, /gradle --no-daemon assembleRelease password= file= base64=\n/);
  assert.match(r.calls, /apksigner sign .*--ks-pass env:ANDROID_KEYSTORE_PASSWORD/);
});

test('instala con sdkmanager lo que falte', (t) => {
  const r = run(t, { sdk: false });
  assert.equal(r.status, 0, r.output);
  assert.match(r.calls, /sdkmanager .*--licenses/);
  assert.match(r.calls, /sdkmanager .*build-tools;37\.0\.0 platforms;android-36/);
});

for (const name of ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD']) {
  test(`falta ${name}: no se compila`, (t) => {
    const r = run(t, { env: { [name]: '' } });
    assert.notEqual(r.status, 0);
    assert.match(r.output, /Ajustes > CI\/CD > Variables/);
    assert.equal(r.calls, '');
  });
}

test('edición no válida', (t) => {
  const r = run(t, { env: { ANDROID_EDICION: 'otra' } });
  assert.notEqual(r.status, 0);
  assert.match(r.output, /ANDROID_EDICION no válida/);
  assert.equal(r.calls, '');
});

test('base64 no válido', (t) => {
  const r = run(t, { env: { ANDROID_KEYSTORE_BASE64: '%%%esto-no-es-base64' } });
  assert.notEqual(r.status, 0);
  assert.match(r.output, /no es un base64 válido/);
  assert.equal(r.calls, '');
});

for (const [name, options, message] of [
  ['certificado distinto (paralelo)', { cert: CERT_ESTABLE }, /certificado del APK/],
  ['certificado distinto (estable)', { ...estable, cert: CERT_PARALELO }, /certificado del APK/],
  ['APK depurable', { info: badging({ extra: 'application-debuggable' }) }, /depuración/],
  ['versión distinta', { info: badging({ version: '1.2.4' }) }, /versión del APK no coincide/],
  ['paquete distinto', { info: badging({ paralelo: false }) }, /versión del APK no coincide/],
  ['versionCode distinto', { info: badging({ code: '8' }) }, /versionCode/],
  ['nombre visible distinto', { info: badging().replace("'Control Laboral'", "'Otra'") }, /nombre visible/],
]) {
  test(`rechaza: ${name}`, (t) => {
    const r = run(t, options);
    assert.notEqual(r.status, 0);
    assert.match(r.output, message);
    assert.deepEqual(r.apks, []);
  });
}

test('reintenta assemblePreview hasta la tercera vez', (t) => {
  const r = run(t, { fallos: 2 });
  assert.equal(r.status, 0, r.output);
  assert.equal(r.calls.match(/^gradle/gm).length, 3);
});

test('tres fallos de gradle: error y sin APK', (t) => {
  const r = run(t, { fallos: 3 });
  assert.notEqual(r.status, 0);
  assert.equal(r.calls.match(/^gradle/gm).length, 3);
  assert.deepEqual(r.apks, []);
});
