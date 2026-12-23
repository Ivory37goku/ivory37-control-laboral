# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Control Laboral: app en español para registrar jornadas, horas extra, viajes y nóminas. Los textos de la interfaz, el changelog y los commits van en español.

## Comandos

```bash
npm run check                                   # sintaxis (node --check) + tests unitarios
npm test                                        # sincroniza los recursos de Android y ejecuta tests/*.test.cjs
npm run sync:android                            # necesario antes de lanzar release-integrity por separado
node --test tests/rates.test.cjs                # un solo archivo
node --test --test-name-pattern="calendar" tests/reports-calendar.test.cjs
npm run test:browser                            # flujos reales con Playwright (browser-tests/)
npm run test:ui                                 # QA en Electron
npm run test:reliability
python3 -m http.server 8080                      # web local en http://localhost:8080
npm start                                       # app de escritorio
npm run dist:win / npm run dist:linux
cd android-app && bash ./gradlew assembleDebug  # Java 17, SDK 36
```

- `npm run check` no necesita `npm ci`; las pruebas de navegador sí. CI usa Node 22 y `TZ=Europe/Madrid`.
- `TEST_CHROMIUM_PATH` indica un Chromium ya instalado para `test:browser`. `ELECTRON_SKIP_BINARY_DOWNLOAD=1` evita descargar Electron.
- No hay linter ni paso de compilación para la web.

## Arquitectura

Una única app web de JavaScript sin framework ni bundler, servida desde la raíz y empaquetada tres veces:

- **Web/PWA:** GitHub Pages publica `main`; `sw.js` guarda la app para usarla sin conexión.
- **Android** (`android-app/`): WebView con los archivos web incluidos. `scripts/sync-android.cjs` los copia a `app/build/generated/webAssets`, que no se versiona ni se edita. El puente nativo es `AndroidBridge` en `MainActivity.java`.
- **Escritorio** (`desktop/`): Electron; `preload.cjs` expone `IVORY37DesktopBridge`.

Los scripts se cargan en orden desde `index.html` y se comunican mediante globales `window.IVORY37*`. `app.js` contiene el estado, los formularios y casi toda la lógica; los demás módulos aportan utilidades (`calendar.js`, `rates.js`, `work-hours.js`…).

**Al añadir un archivo web** hay que incluirlo en `index.html`, en `ASSETS` de `sw.js` y en `build.files` de `package.json` (de esa lista salen también los recursos de Android).

### Datos

- El estado es un único objeto `data` guardado bajo la clave `工V龱尺ㄚ㇌7_data_v1`. `normalize()` en `app.js` valida todo lo que entra.
- Dentro de la app, `localStorage` suele ser un alias de `IVORY37Storage` (`storage.js`): caché en memoria respaldada por IndexedDB, que solo acepta las claves de `ownedKeys`.
- Los cambios se hacen sobre `data` y se confirman con `persist(mensaje)`, que recalcula nóminas, guarda, encola la sincronización, copia al almacenamiento nativo y repinta. Puede devolver una promesa; si falla, revierte.
- Los formularios usan `openModal({ onSave })`; devolver `false` lo mantiene abierto. Al editar, `editableRecord()` y la comparación de campos detectan cambios llegados de otro dispositivo mientras el formulario estaba abierto.
- `ausencias` admite una sola incidencia por fecha. Las de varios días son una fila por día unidas por `grupo`. Las vacaciones omiten las fechas que ya son festivos.

### Sincronización

`d1-sync.js` sincroniza de forma opcional con un Worker de Cloudflare D1 (URL en `cloud-config.js`; el código del Worker no está en este repositorio). Fusiona contra una copia base y conserva conflictos y borrados. `supabase/` corresponde al servicio anterior.

## Restricciones que comprueban los tests

- La CSP es estricta: los gráficos usan clases CSS, no atributos `style`, y cada servidor externo debe figurar en `connect-src` (`index.html`).
- Hay que escapar con `esc()` cualquier dato del usuario antes de insertarlo como HTML.
- Varios tests buscan expresiones regulares en el código fuente, y `tests/app-core.test.cjs` prueba **copias** de funciones de `app.js`: que pase no demuestra que `app.js` funcione. Para cambios en formularios, añade un caso en `browser-tests/application.cjs`.

## Publicar una versión

**Subir a `main` una versión nueva en `package.json` publica la release** (`publish-release.yml`) si todavía no existe `v<versión>`. No subas otros commits a `main` mientras se compila.

La versión debe coincidir en `package.json`, `package-lock.json` (2 veces), `index.html` (2), `app.js`, `sw.js`, `android-app/app/build.gradle` (y subir `versionCode`) y una entrada `## X.Y.Z — Título` en `CHANGELOG.md`.

`publish-release.yml` tiene una lista de versiones de la edición paralela de Android (paquete `.preview`, con otro certificado). Si la versión nueva no se añade a esa lista, se compila la edición estable, que no actualiza las instalaciones paralelas.

En GitLab (`.gitlab-ci.yml`) solo publica una etiqueta `vX.Y.Z` igual a la versión de `package.json`: `scripts/gitlab-android.sh` firma el APK y `scripts/gitlab-release.cjs` sube los instaladores y crea la versión. La edición de Android la decide `ANDROID_EDICION` (`paralelo` o `estable`). Las ramas `claude/publicar*` hacen un ensayo sin subir nada. Las claves de firma son variables protegidas, así que las etiquetas `v*` deben estar protegidas.

Los enlaces de descarga del README los actualiza un workflow después de publicar; no los edites a mano.
