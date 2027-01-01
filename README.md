<img src="presentacion.png" width="100%" alt="工V龱尺ㄚ㇌7 · Control Laboral · Jornadas · Horas extra · Nóminas">

# Control Laboral

Registra el turno aunque estés sin conexión. Al cerrar el mes, compara las horas normales y extra con los viajes, la nómina y los pagos que aún faltan. La sincronización entre dispositivos es opcional.

<p align="center">
  <strong>Tu jornada, tus extras y tus cobros en un solo lugar.</strong><br>
  Android · Windows · Linux · Web instalable
</p>

<p align="center">
  <a href="https://github.com/Ivory37goku/ivory37-control-laboral/releases/latest"><img src="https://img.shields.io/badge/Descargar-v3.3.46-9bd83f?style=for-the-badge" alt="Descargar Control Laboral 3.3.46"></a>
  <a href="https://ivory37goku.github.io/ivory37-control-laboral/"><img src="https://img.shields.io/badge/Abrir_app_web-152824?style=for-the-badge&amp;logo=googlechrome&amp;logoColor=b5eed8" alt="Abrir la aplicación web"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/Historial_de_cambios-152824?style=for-the-badge&amp;logo=github&amp;logoColor=b5eed8" alt="Consultar cambios"></a>
</p>

<p align="center">
  <a href="#descargas">Descargas</a> ·
  <a href="#novedades">Novedades</a> ·
  <a href="#funciones">Funciones</a> ·
  <a href="#empezar">Empezar</a> ·
  <a href="#datos-y-privacidad">Datos y privacidad</a> ·
  <a href="#desarrollo">Desarrollo</a>
</p>

## Descargas

La versión estable actual es **3.3.46**. Descarga el instalador correspondiente a tu dispositivo:

| Plataforma | Instalador |
| --- | --- |
| Android | [APK paralelo](https://github.com/Ivory37goku/ivory37-control-laboral/releases/download/v3.3.46/control-laboral-3.3.46-android-paralelo.apk) |
| Windows x64 | [Instalador EXE](https://github.com/Ivory37goku/ivory37-control-laboral/releases/download/v3.3.46/control-laboral-3.3.46-windows.exe) |
| Linux · Ubuntu, Debian y Mint | [Paquete DEB](https://github.com/Ivory37goku/ivory37-control-laboral/releases/download/v3.3.46/control-laboral-3.3.46-linux-amd64.deb) |
| Linux · Fedora y derivados | [Paquete RPM](https://github.com/Ivory37goku/ivory37-control-laboral/releases/download/v3.3.46/control-laboral-3.3.46-linux-x86_64.rpm) |
| Linux · portátil | [AppImage](https://github.com/Ivory37goku/ivory37-control-laboral/releases/download/v3.3.46/control-laboral-3.3.46-linux-x64.AppImage) |
| Web / PWA | [Abrir la app](https://ivory37goku.github.io/ivory37-control-laboral/) |

También puedes consultar [todos los instaladores y sus sumas SHA-256](https://github.com/Ivory37goku/ivory37-control-laboral/releases/tag/v3.3.46) o abrir el [catálogo Creaciones](https://creaciones.widelemon6.chatgpt.site/?app=ivory37-control-laboral).

El APK publicado es la edición paralela: se instala junto a la edición original y conserva sus propios datos. Para instalarlo, descarga el archivo y autoriza la instalación desde el navegador o gestor de archivos cuando Android lo solicite. En Windows, ejecuta el EXE y sigue el asistente. En iPhone y iPad, abre la web en Safari y elige **Compartir → Añadir a pantalla de inicio**.

## Novedades

La versión **3.3.47** mejora el PIN y los avisos:

- Pulsar «Desbloquear» dos veces seguidas cuenta como un solo intento; con dos pestañas abiertas no se pierde ninguno de la cuenta.
- El PIN correcto desbloquea aunque falle el almacenamiento del navegador.
- La app avisa si tu sesión de sincronización caduca mientras la usas.
- Los consejos del arranque ya no tapan el error de un formulario.

La versión **3.3.46** hizo más seguras las ediciones:

- «Calcular» y «Cargar valores anteriores» vuelven a funcionar al editar una jornada ya modificada.
- Al cambiar las horas extra se descarta la compensación anterior, que reducía el importe pendiente.
- Escape, tocar fuera del formulario y el botón Atrás de Android avisan antes de descartar cambios.
- Los errores de un formulario siguen visibles hasta que los corriges.
- Las vacaciones de varios días avisan si cambiaron en otro dispositivo.
- La espera tras cinco PIN incorrectos se mantiene al reabrir la app.
- «Borrar todo» elimina también los borradores y la copia de recuperación.
- La app avisa una vez cuando falla la sincronización.

En Android, **Ajustes → Privacidad y recordatorios** muestra por separado si los recordatorios están activados, el permiso de notificaciones y la precisión del horario. Android puede aplazar alarmas por ahorro de batería; la precisión al minuto depende del dispositivo.

## Funciones

- **Jornadas y fichaje:** registra entrada, salida, pausas, turnos nocturnos, incidencias y jornadas provisionales o confirmadas.
- **Horas y tarifas:** calcula horas normales y extra, admite tarifas con vigencia por fecha y conserva los valores de jornadas ya registradas.
- **Calendario:** consulta turnos, vacaciones, festivos e incidencias.
- **Nóminas y cobros:** organiza pagos, extras y viajes; revisa importes cobrados y pendientes por periodo.
- **Viajes y dietas:** guarda fechas, conceptos e importes y marca su estado de cobro.
- **Informes:** consulta y exporta información de jornadas y pagos.
- **Copias de seguridad:** exporta o restaura registros mediante archivos JSON; puedes exportar registros a CSV.
- **Sincronización privada opcional:** usa una cuenta para mantener registros en varios dispositivos.
- **Uso sin conexión:** la app instalada y la PWA con recursos en caché permiten trabajar sin conexión; el acceso a la nube requiere Internet.

## Empezar

1. Abre Control Laboral y completa tu perfil y horario en **Ajustes**.
2. Configura la tarifa normal y las tarifas de horas extra que necesites.
3. Registra el turno con el fichaje o añádelo manualmente desde **Jornadas**.
4. Revisa las horas, los viajes y los pagos en el resumen y las secciones correspondientes.
5. Exporta una copia desde **Ajustes → Datos y copias**. Hazlo antes de cambiar de dispositivo o reinstalar.

### Actualizar

- **Android:** la actualización directa requiere que el APK conserve la misma firma que la app instalada. Si Android indica que no se puede actualizar, exporta una copia y no desinstales la app hasta confirmar cómo conservar tus datos.
- **Windows:** ejecuta el nuevo instalador sobre la instalación existente.
- **Web / PWA:** abre la aplicación y sigue el aviso de actualización cuando aparezca.

## Datos y privacidad

Los registros se guardan en el dispositivo. Si activas la cuenta de sincronización, la aplicación también intercambia datos con el servicio privado de nube. La cuenta y la sincronización no son necesarias para el uso local.

Las copias JSON contienen datos personales y **no están cifradas**. Guárdalas en un lugar protegido y evita compartirlas. El PIN de la aplicación bloquea la pantalla, pero no cifra por sí mismo los datos del dispositivo. Protege el móvil o el PC con el bloqueo y cifrado del sistema operativo. Borrar los datos del navegador o desinstalar puede eliminar información local; conserva una copia antes.

En Android, los recordatorios usan alarmas del sistema. El ahorro de batería puede retrasarlas; forzar la detención desde Ajustes puede impedir que se ejecuten hasta volver a abrir la aplicación.

## Capturas

Las imágenes del repositorio muestran la interfaz con datos de demostración:

<p align="center"><img src="capturas/control.jpg" alt="Panel Aurora de Control Laboral en escritorio" width="100%"></p>

<p align="center">
  <img src="capturas/control-movil.jpg" alt="Vista móvil de fichaje y resumen" width="31%">
  <img src="capturas/jornadas.jpg" alt="Jornadas y calendario" width="31%">
  <img src="docs/pagos.jpg" alt="Nóminas y pagos" width="31%">
</p>

## Desarrollo

**Requisitos:** Node.js y npm para las herramientas web y Windows. Android se compila con JDK 17 y Android SDK Platform 36.

```bash
npm ci
npm run check
```

Para abrir la aplicación de escritorio en desarrollo:

```bash
npm start
```

Para compilar el instalador Windows, ejecuta en Windows:

```powershell
npm run dist:win:setup
```

Para compilar Android desde PowerShell:

```powershell
cd android-app
.\gradlew.bat assembleRelease
```

Las guías de plataforma están en [Android](android-app/README.md) y [Windows](desktop/README.md). El proyecto incluye pruebas automáticas con `npm test` y pruebas de interfaz y fiabilidad documentadas en `docs/`.

## Documentación y soporte

- [Historial de cambios](CHANGELOG.md)
- [Guía de Android](android-app/README.md)
- [Guía de Windows](desktop/README.md)
- [Documentación de calidad](docs/QUALITY-CHECKLIST.md)
- [Catálogo de descargas](https://creaciones.widelemon6.chatgpt.site/)
- [Informar de un problema](https://github.com/Ivory37goku/ivory37-control-laboral/issues)

Al comunicar un fallo, indica **3.3.46**, el dispositivo y los pasos para reproducirlo. Oculta datos personales en capturas o archivos de ejemplo.

## Créditos y licencia

Creado por **工V龱尺ㄚ㇌7** · [GitHub](https://github.com/Ivory37goku). Distribuido bajo [licencia MIT](LICENSE). Los componentes de terceros conservan sus licencias correspondientes.
