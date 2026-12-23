#!/usr/bin/env bash
# Prepara y verifica el APK de producción en GitLab CI.
# Misma lógica que el job «android» de .github/workflows/publish-release.yml.
# Uso (desde la raíz del repo): bash scripts/gitlab-android.sh <carpeta-salida>
set -euo pipefail

error() {
  echo "ERROR: $*" >&2
  exit 1
}

[[ $# -eq 1 && -n "$1" ]] || error "Uso: bash scripts/gitlab-android.sh <carpeta-salida>"
salida="$1"
edicion="${ANDROID_EDICION:-paralelo}"
[[ "$edicion" == paralelo || "$edicion" == estable ]] \
  || error "ANDROID_EDICION no válida: usa «paralelo» o «estable»."
if [[ -z "${ANDROID_KEYSTORE_BASE64:-}" || -z "${ANDROID_KEYSTORE_PASSWORD:-}" ]]; then
  error "Faltan ANDROID_KEYSTORE_BASE64 y/o ANDROID_KEYSTORE_PASSWORD. Añádelas en GitLab, Ajustes > CI/CD > Variables."
fi
[[ -n "${ANDROID_HOME:-}" ]] || error "ANDROID_HOME no está definida."
espera="${ANDROID_ESPERA_REINTENTO:-15}"
[[ "$espera" =~ ^[0-9]+$ ]] || error "ANDROID_ESPERA_REINTENTO debe ser un número de segundos."
export ANDROID_KEYSTORE_PASSWORD
# build.gradle firma si existe esta variable: solo se pasa a Gradle en la edición paralela.
unset ANDROID_KEYSTORE_FILE

version="$(node -p 'require("./package.json").version')"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || error "Versión no válida en package.json."

nombre="control-laboral-$version-android.apk"
expected_package='com.ivory37.controllaboral'
expected_name="$version"
expected_cert='623d2634046d6d36ad340f231e0dced2b2846dd6ee9a63d35751bd23df4a1b4b'
if [[ "$edicion" == paralelo ]]; then
  nombre="control-laboral-$version-android-paralelo.apk"
  expected_package="$expected_package.preview"
  expected_name="$version-preview"
  expected_cert='631fc0414babbaa044378bd0a52e0bb7464d7dc8c14d2314dc51001aac27de1a'
fi

# La firma y el APK sin verificar viven en una carpeta temporal privada.
umask 077
signing_dir="$(mktemp -d)"
trap 'rm -rf "$signing_dir"' EXIT
apk="$signing_dir/$nombre"
if ! printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$signing_dir/release.p12" 2>/dev/null \
  || [[ ! -s "$signing_dir/release.p12" ]]; then
  error "ANDROID_KEYSTORE_BASE64 no es un base64 válido. Revísala en GitLab, Ajustes > CI/CD > Variables."
fi
unset ANDROID_KEYSTORE_BASE64

tools="$ANDROID_HOME/build-tools/37.0.0"
paquetes=()
[[ -x "$tools/apksigner" && -x "$tools/aapt" ]] || paquetes+=('build-tools;37.0.0')
[[ -f "$ANDROID_HOME/platforms/android-36/android.jar" ]] || paquetes+=('platforms;android-36')
if (( ${#paquetes[@]} )); then
  sdkmanager="$(command -v sdkmanager || echo "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager")"
  [[ -x "$sdkmanager" ]] || error "No se encontró sdkmanager."
  # Sin tubería: con pipefail, el SIGPIPE de «yes» contaría como fallo.
  "$sdkmanager" --sdk_root="$ANDROID_HOME" --licenses < <(yes) > /dev/null
  "$sdkmanager" --sdk_root="$ANDROID_HOME" "${paquetes[@]}"
fi

if [[ "$edicion" == paralelo ]]; then
  for attempt in 1 2 3; do
    if (cd android-app && ANDROID_KEYSTORE_FILE="$signing_dir/release.p12" bash ./gradlew --no-daemon assemblePreview); then break; fi
    [[ "$attempt" != 3 ]] || error "Gradle falló tres veces."
    sleep "$((attempt * espera))"
  done
  cp android-app/app/build/outputs/apk/preview/app-preview.apk "$apk"
else
  (cd android-app && env -u ANDROID_KEYSTORE_PASSWORD bash ./gradlew --no-daemon assembleRelease)
  "$tools/apksigner" sign --ks "$signing_dir/release.p12" --ks-pass env:ANDROID_KEYSTORE_PASSWORD --out "$apk" android-app/app/build/outputs/apk/release/app-release-unsigned.apk
fi

certs="$("$tools/apksigner" verify --print-certs "$apk")"
if ! grep -Fiq "certificate SHA-256 digest: $expected_cert" <<< "$certs"; then
  grep -i 'certificate SHA-256 digest:' <<< "$certs" || true
  error "El certificado del APK no coincide con la versión publicada."
fi
badging="$("$tools/aapt" dump badging "$apk")"
package_line="$(grep '^package:' <<< "$badging")" || error "El APK no declara ningún paquete."
if [[ "$package_line" != *"name='$expected_package'"* || "$package_line" != *"versionName='$expected_name'"* ]]; then
  echo "$package_line"
  error "El paquete o la versión del APK no coincide. Se esperaba Control Laboral $version."
fi
if [[ "$edicion" == paralelo ]]; then
  grep -Fxq "application-label:'Control Laboral'" <<< "$badging" \
    || error "El nombre visible del APK no es «Control Laboral»."
  expected_code="$(awk '$1 == "versionCode" { print $2 }' android-app/app/build.gradle)"
  [[ "$expected_code" =~ ^[0-9]+$ && "$package_line" == *"versionCode='$expected_code'"* ]] \
    || error "El versionCode del APK no coincide con build.gradle."
fi
if grep -q '^application-debuggable' <<< "$badging"; then
  error "El APK de producción tiene habilitada la depuración."
fi

mkdir -p "$salida"
install -m 644 "$apk" "$salida/$nombre"
echo "APK verificado: $salida/$nombre"
