'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { unzipSync, strFromU8 } = require('../vendor/fflate.js');
const { openApp } = require('./fixture.cjs');

const key = '工V龱尺ㄚ㇌7_data_v1';
const initial = {
  jornadas: [{
    id: 'jornada-antigua', fecha: '2026-11-02', entrada: '08:00', salida: '16:00',
    descanso_minutos: 0, horas_normales: 8, horas_extra: 0, estado: 'confirmado', notas: '=2+2 & <texto>'
  }],
  ausencias: [{ id: 'vacaciones', fecha: '2026-11-02', tipo: 'vacaciones', concepto: 'Vacaciones existentes' }],
  ajustes: [{ clave: 'auto_fichaje', valor: '0' }]
};

test('migrates a legacy snapshot, preserves existing dates and downloads numeric Excel cells', async (t) => {
  const { page, url } = await openApp(t);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ key, initial }) => {
    if (!localStorage.getItem(key + '_test_loaded')) {
      localStorage.setItem(key, JSON.stringify(initial));
      localStorage.setItem(key + '_test_loaded', '1');
    }
  }, { key, initial });
  await page.goto(url + '/#jornadas');
  await page.waitForFunction(key => window.IVORY37AppReady && window.IVORY37Storage.getItem(key) && !localStorage.getItem(key), key);
  await page.reload();
  await page.getByText('Vacaciones existentes', { exact: false }).waitFor({ state: 'visible' });

  const importHolidays = async () => {
    await page.locator('[data-action="import-holidays"]').click();
    await page.locator('#holiday-region').selectOption('Andalucía');
    await page.locator('#holiday-year').selectOption('2026');
    await page.locator('#modal-save').click();
    await page.locator('#modal').waitFor({ state: 'hidden' });
  };
  await importHolidays();
  await importHolidays();
  assert.equal(await page.locator('#calendar-list .row').count(), 12);
  await page.getByText('Vacaciones existentes', { exact: false }).waitFor({ state: 'visible' });
  await page.locator('[data-action="export-csv"]:visible').click();
  await page.locator('#report-from').fill('2026-11-01');
  await page.locator('#report-to').fill('2026-11-30');
  await page.locator('#report-private').uncheck();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar Excel' }).click()
  ]);
  assert.equal(download.suggestedFilename(), 'informe_2026-11-01_2026-11-30.xlsx');
  const files = unzipSync(await fs.readFile(await download.path()));
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']);
  assert.match(sheet, /<c r="F2"><v>8<\/v><\/c>/);
  assert.match(sheet, /t="inlineStr"><is><t xml:space="preserve">=2\+2 &amp; &lt;texto&gt;/);
  assert.doesNotMatch(sheet, /<f>/);
  assert.deepEqual(errors, []);
});

test('keeps the new clock panel first and can clock in from a narrow screen', async (t) => {
  const { page, url } = await openApp(t, { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  // Un día laborable fuera de la ventana de entrada automática (08:00–08:30).
  await page.clock.setFixedTime(new Date('2026-03-10T11:00:00Z'));
  await page.goto(url);
  await page.getByRole('heading', { name: 'Resumen de tu jornada' }).waitFor();
  const clock = page.getByRole('button', { name: 'Fichar entrada' });
  const clockBox = await clock.boundingBox();
  const periodBox = await page.locator('#dashboard-period').boundingBox();
  assert.ok(clockBox && periodBox && clockBox.y + clockBox.height < periodBox.y);
  assert.ok(clockBox.y + clockBox.height < 780);
  assert.equal(await page.locator('#hero-today-hours').evaluate(el => getComputedStyle(el).color), 'rgb(255, 181, 58)');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await clock.click();
  await page.getByRole('button', { name: 'Fichar salida' }).waitFor();
  await page.locator('#hero-clock-state[data-state="working"]').waitFor();
});

test('automatic clock-in starts only one shift inside the local schedule window', async t => {
  const { page, url } = await openApp(t, { timezoneId: 'Europe/Madrid' });
  await page.clock.setFixedTime(new Date('2026-03-10T07:15:00Z'));
  await page.goto(url);
  await page.getByRole('button', { name: 'Fichar salida' }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Fichar salida' }).waitFor();
  const shifts = await page.evaluate(key => JSON.parse(window.IVORY37Storage.getItem(key)).jornadas, key);
  assert.equal(shifts.length, 1);
  assert.equal(shifts[0].entrada, '08:00');
  assert.equal(shifts[0].auto, true);
});

test('can restore a shift draft and distribute a payment across extras and mileage', async t => {
  const { page, url } = await openApp(t);
  await page.addInitScript(({ key, initial }) => {
    if (localStorage.getItem(key + '_test_loaded')) return;
    const seed = structuredClone(initial);
    Object.assign(seed.jornadas[0], { horas_extra: 2 });
    seed.jornadas.push({ id: 'sin-salida', fecha: '2026-10-01', entrada: '08:00', estado: 'provisional' });
    seed.viajes = [{ id: 'viaje', fecha: '2026-11-02', concepto: 'Visita de obra', tipo: 'dieta', importe: 25, pagado: 0 }];
    localStorage.setItem(key, JSON.stringify(seed));
    localStorage.setItem(key + '_test_loaded', '1');
  }, { key, initial });
  await page.goto(url);
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.locator('#review-queue summary').click();
  await page.getByText('sin fichaje de salida', { exact: false }).waitFor();
  await page.locator('#review-queue [data-id="sin-salida"]').click();
  await page.locator('#f-salida').fill('16:00');
  await page.reload();
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.locator('#review-queue summary').click();
  await page.locator('#review-queue [data-id="sin-salida"]').click();
  await page.getByRole('button', { name: 'Recuperar borrador de jornada' }).click();
  assert.equal(await page.locator('#f-salida').inputValue(), '16:00');
  await page.reload();
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.locator('[data-action="tab"][data-tab="pagos"]:visible').first().click();
  await page.getByRole('button', { name: 'Repartir un ingreso' }).click();
  const extras = page.locator('[data-split-item="extra:jornada-antigua"]');
  const trip = page.locator('[data-split-item="trip:viaje"]');
  await extras.check();
  await trip.check();
  const assigned = await page.locator('#split-progress').textContent();
  const amount = /Asignado: ([\d,.]+)/.exec(assigned)[1];
  await page.locator('#split-total').fill(amount);
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  const stored = await page.evaluate(key => JSON.parse(window.IVORY37Storage.getItem(key)), key);
  assert.equal(stored.jornadas.find(row => row.id === 'jornada-antigua').pagado_extras, true);
  assert.ok(stored.viajes.find(row => row.id === 'viaje').pagado);
  await page.getByText('Historial de repartos', { exact: true }).click();
  await page.locator('#income-splits').getByRole('button', { name: 'Deshacer reparto' }).click();
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  const reverted = await page.evaluate(key => JSON.parse(window.IVORY37Storage.getItem(key)), key);
  assert.equal(reverted.jornadas.find(row => row.id === 'jornada-antigua').pagado_extras, false);
  assert.equal(reverted.viajes.find(row => row.id === 'viaje').pagado, 0);
});

test('shows a weekly overnight shift, applies an overtime rule and records a month reopening', async t => {
  const { page, url } = await openApp(t);
  await page.addInitScript(({ key }) => {
    if (localStorage.getItem(key + '_extra_test')) return;
    localStorage.setItem(key + '_extra_test', '1');
    localStorage.setItem(key, JSON.stringify({
      jornadas: [{ id: 'noche', fecha: '2026-10-31', entrada: '22:00', salida: '04:00',
        horas_normales: 6, estado: 'confirmado' }],
      ausencias: [{ id: 'festivo', fecha: '2026-11-01', tipo: 'festivo', concepto: 'Festivo de prueba' }],
      ajustes: [{ clave: 'auto_fichaje', valor: '0' }]
    }));
  }, { key });
  await page.goto(url + '/#jornadas');
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.getByText('Vista semanal', { exact: true }).click();
  await page.locator('#week-reference').fill('2026-10-31');
  const week = page.locator('#weekly-shifts');
  await week.getByText(/2 h este día/).waitFor();
  await week.getByText(/4 h este día/).waitFor();
  await week.getByText(/domingo.*Festivo/i).waitFor();
  await page.getByText('Filtros y herramientas', { exact: true }).click();
  await page.getByRole('button', { name: 'Regla de horas extra' }).click();
  await page.locator('#rule-limit').fill('4');
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await week.getByRole('button', { name: 'Abrir jornada' }).first().click();
  await page.getByRole('button', { name: 'Aplicar regla de extras' }).click();
  assert.match(await page.locator('#f-extra').inputValue(), /^2(?:,00)?$/);
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await page.locator('[data-action="tab"][data-tab="pagos"]:visible').first().click();
  await page.locator('#closing-month').fill('2026-10');
  await page.getByRole('button', { name: 'Comparar con la nómina' }).click();
  await page.locator('#compare-extras').fill('120');
  await page.locator('#delta-extras').filter({ hasText: 'Diferencia' }).waitFor();
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Marcar mes revisado' }).click();
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Reabrir con motivo' }).click();
  await page.locator('#review-reason').fill('Corregir el parte de horas');
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await page.getByText('Historial del cierre', { exact: true }).click();
  await page.getByText(/Corregir el parte de horas/).waitFor();
});

test('reuses a mileage route, warns on a duplicate and includes the trip in its project', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block' });
  // Los gastos de esta prueba pertenecen al mismo mes, sin fichajes implícitos.
  await page.clock.setFixedTime(new Date('2026-03-10T11:00:00Z'));
  await page.goto(url + '/#viajes');
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.locator('[data-action="new-trip"]:visible').first().click();
  await page.locator('#t-concepto').fill('Almacén a obra');
  await page.locator('#t-importe').fill('18');
  await page.locator('#trip-km').fill('22,5');
  await page.locator('#trip-project').fill('Obra del norte');
  await page.locator('#trip-favorite').check();
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await page.locator('[data-action="new-trip"]:visible').first().click();
  await page.locator('#trip-route').selectOption({ index: 1 });
  assert.equal(await page.locator('#trip-km').inputValue(), '22,5');
  await page.locator('#t-importe').fill('18');
  await page.locator('#modal-save').click();
  await page.locator('#trip-warning').filter({ hasText: 'Ya existe un viaje parecido' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByText('Hay cambios sin guardar', { exact: false }).waitFor();
  assert.equal(await page.locator('#modal').isVisible(), true);
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await page.locator('[data-action="tab"][data-tab="pagos"]:visible').first().click();
  await page.getByText('Horas y viajes por obra o empresa', { exact: true }).click();
  const project = page.locator('#monthly-closing .incident-row').filter({ hasText: 'Obra del norte' });
  await project.waitFor();
  assert.match(await project.textContent(), /22,5.* km.*18,00/);
});

test('fichaje and editing preserve real intervals over the repeated Canary hour', async (t) => {
  const { page, url } = await openApp(t, { timezoneId: 'Atlantic/Canary' });
  await page.clock.setFixedTime(new Date('2026-10-25T00:10:00Z'));
  await page.goto(url);
  await page.getByRole('button', { name: 'Fichar entrada' }).click();
  await page.getByRole('button', { name: 'Fichar salida' }).waitFor();
  await page.clock.setFixedTime(new Date('2026-10-25T00:50:00Z'));
  await page.locator('#hero-pause').click();
  await page.getByRole('button', { name: 'Volver al trabajo' }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Volver al trabajo' }).waitFor();
  await page.clock.setFixedTime(new Date('2026-10-25T01:05:00Z'));
  await page.locator('#hero-pause').click();
  await page.getByRole('button', { name: 'Iniciar pausa' }).waitFor();
  await page.clock.setFixedTime(new Date('2026-10-25T01:10:00Z'));
  await page.getByRole('button', { name: 'Fichar salida' }).click();
  await page.getByText('Jornada cerrada', { exact: true }).first().waitFor();
  await page.locator('#hero-manual-action').click();
  assert.equal(await page.locator('#f-entrada').inputValue(), '01:10');
  assert.equal(await page.locator('#f-salida').inputValue(), '01:10');
  assert.equal(await page.locator('#shift-gaps').inputValue(), '01:50-01:05');
  await page.locator('#calc-hours').click();
  assert.match(await page.locator('#f-normales').inputValue(), /^0[,.]75$/);
  await page.locator('#f-notas').fill('Pausa registrada en el cambio de hora');
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  const stored = await page.evaluate(key => JSON.parse(window.IVORY37Storage.getItem(key)), key);
  assert.equal(stored.jornadas[0].horas_normales, 0.75);
  assert.equal(stored.jornadas[0].salida_epoch - stored.jornadas[0].entrada_epoch, 60);
});

test('manual calculation and overtime use the dated Canary shift', async (t) => {
  const { page, url } = await openApp(t, { timezoneId: 'Atlantic/Canary' });
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({
      ajustes: [{ clave: 'auto_fichaje', valor: '0' }, { clave: 'extra_rule', valor: JSON.stringify({ mode: 'clock', start: '02:00' }) }]
    }));
  }, key);
  await page.goto(url);
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.locator('#hero-manual-action').click();
  await page.locator('#f-fecha').fill('2026-03-29');
  await page.locator('#f-entrada').fill('00:00');
  await page.locator('#f-salida').fill('04:00');
  await page.locator('#calc-hours').click();
  assert.equal(Number(await page.locator('#f-normales').inputValue()), 3);
  await page.locator('#shift-gaps').fill('00:45-02:15');
  await page.locator('#calc-hours').click();
  assert.equal(Number(await page.locator('#f-normales').inputValue()), 2.5);
  await page.locator('#f-fecha').fill('2026-10-25');
  await page.locator('#shift-gaps').fill('');
  await page.getByRole('button', { name: 'Aplicar regla de extras' }).click();
  assert.match(await page.locator('#f-normales').inputValue(), /^3(?:,00)?$/);
  assert.match(await page.locator('#f-extra').inputValue(), /^2(?:,00)?$/);
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
});

test('saves and edits vacations around existing holidays', async (t) => {
  const { page, url } = await openApp(t);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ key }) => {
    if (!localStorage.getItem(key + '_test_loaded')) {
      localStorage.setItem(key, JSON.stringify({
        jornadas: [],
        ausencias: [{ id: 'festivo', fecha: '2026-12-08', tipo: 'festivo', concepto: 'Inmaculada' }],
        ajustes: [{ clave: 'auto_fichaje', valor: '0' }]
      }));
      localStorage.setItem(key + '_test_loaded', '1');
    }
  }, { key });
  await page.goto(url + '/#jornadas');
  await page.waitForFunction(key => window.IVORY37AppReady && window.IVORY37Storage.getItem(key), key);
  const rows = () => page.evaluate(key => JSON.parse(window.IVORY37Storage.getItem(key)).ausencias, key);
  const save = async (from, to, name) => {
    await page.locator('#c-desde').fill(from);
    await page.locator('#c-hasta').fill(to);
    await page.locator('#c-tipo').selectOption('vacaciones');
    await page.locator('#c-concepto').fill(name);
    await page.locator('#modal-save').click();
  };

  await page.locator('[data-action="new-calendar-entry"]:visible').first().click();
  await save('2026-12-07', '2026-12-09', 'Puente');
  await page.locator('#modal').waitFor({ state: 'hidden' });
  let saved = await rows();
  assert.deepEqual(saved.map(row => [row.fecha, row.tipo]).sort(), [
    ['2026-12-07', 'vacaciones'], ['2026-12-08', 'festivo'], ['2026-12-09', 'vacaciones']
  ]);
  const vacations = saved.filter(row => row.tipo === 'vacaciones');
  assert.ok(vacations[0].grupo);
  assert.equal(vacations[0].grupo, vacations[1].grupo);

  await page.locator('#calendar-list .row', { hasText: 'Puente' }).locator('[data-action="edit-calendar"]').first().click();
  await save('2026-12-07', '2026-12-10', 'Puente largo');
  await page.locator('#modal').waitFor({ state: 'hidden' });
  saved = await rows();
  assert.equal(saved.filter(row => row.concepto === 'Puente largo').length, 3);
  assert.equal(saved.filter(row => row.tipo === 'festivo').length, 1);

  await page.locator('[data-action="new-calendar-entry"]:visible').first().click();
  await save('2026-12-08', '2026-12-08', 'Solo festivo');
  await page.getByText('Todas las fechas del periodo ya son festivos.').waitFor();
  assert.equal((await rows()).length, 4);
  assert.deepEqual(errors, []);
});

test('opening a form does not steal focus from a field already in use', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block' });
  await page.goto(url + '/#viajes');
  await page.waitForFunction(() => window.IVORY37AppReady);
  const focused = await page.evaluate(async () => {
    const button = [...document.querySelectorAll('[data-action="new-trip"]')].find(item => item.offsetParent);
    button.click();
    document.querySelector('#trip-km').focus();
    await new Promise(resolve => setTimeout(resolve, 150));
    return document.activeElement.id;
  });
  assert.equal(focused, 'trip-km');
});

test('keeps trip deletion in a menu, paints the month calendar and folds settings on a phone', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block', viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const snapshot = {
    ...initial,
    jornadas: [{ ...initial.jornadas[0], fecha: '2026-11-03', salida: '17:30', horas_extra: 1.5 }],
    viajes: [{ id: 'uno', fecha: '2026-11-04', concepto: 'Obra', importe: 20, pagado: 0 }]
  };
  await page.addInitScript(({ key, snapshot }) => localStorage.setItem(key, JSON.stringify(snapshot)), { key, snapshot });
  const noOverflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.goto(url);
  await page.waitForFunction(() => window.IVORY37AppReady);
  assert.equal(await page.locator('#hero-name').isVisible(), false);
  await page.locator('#review-queue').getByText('1 viaje pendiente de cobro', { exact: true }).waitFor();
  assert.equal(await page.locator('#weeks-chart g').count(), 8);
  assert.equal(await page.locator('#week-chart .week-col').count(), 7);
  await noOverflow();

  await page.locator('.tabbar [data-tab="viajes"]').click();
  const remove = page.locator('#trips-list [data-action="delete-trip"]');
  assert.equal(await remove.isVisible(), false);
  assert.ok((await page.locator('.trip-row').boundingBox()).height < 190);
  await page.locator('#trips-list .more-menu summary').click();
  await remove.click();
  await page.locator('#modal-save').click();
  await page.getByRole('button', { name: 'Añadir el primer viaje' }).waitFor();

  await page.locator('.tabbar [data-tab="jornadas"]').click();
  await page.locator('#jornadas-cards').getByText('9 h 30 min netas').waitFor();
  await page.locator('#calendar-inspect').fill('2026-11-03');
  await page.locator('.cal-day[data-date="2026-11-03"][data-kind="extra"][aria-pressed="true"]').waitFor();
  await page.locator('.cal-day[data-date="2026-11-02"][data-kind="vacaciones"]').click();
  assert.equal(await page.locator('#calendar-inspect').inputValue(), '2026-11-02');
  await page.locator('[data-action="calendar-month"][data-step="1"]').click();
  await page.locator('.cal-day[data-date="2026-12-31"]').waitFor();
  await noOverflow();

  await page.locator('.tabbar [data-tab="ajustes"]').click();
  assert.ok((await page.locator('#data-card').boundingBox()).height < 60);
  await page.locator('[data-action="settings-jump"][data-target="#data-card"]').click();
  assert.ok((await page.locator('#data-card').boundingBox()).height > 60);
  await noOverflow();
  assert.deepEqual(errors, []);
});

test('shows a running clock and progress ring while working', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block' });
  await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ ajustes: [{ clave: 'auto_fichaje', valor: '0' }] })), { key });
  await page.clock.install({ time: new Date('2026-11-03T08:00:00') });
  await page.goto(url);
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.locator('#hero-clock-action').click();
  await page.locator('#hero-clock-state[data-state="working"]').waitFor();
  await page.clock.fastForward('02:00:15');
  await page.clock.runFor(1100);
  assert.match(await page.locator('#hero-today-hours').textContent(), /^2:00:\d\d$/);
  assert.ok(parseFloat(await page.locator('#hero-ring').getAttribute('stroke-dasharray')) > 50);
});

test('editing overtime drops its compensation and a remotely shortened absence is not resurrected', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block' });
  await page.clock.setFixedTime(new Date('2026-11-14T11:00:00Z'));
  const leave = ['2026-11-09', '2026-11-10', '2026-11-11'].map((fecha, index) => ({
    id: 'dia-' + index, grupo: 'vacas', fecha, tipo: 'vacaciones', concepto: 'Puente' }));
  await page.addInitScript(({ key, leave }) => {
    if (localStorage.getItem(key + '_test_loaded')) return;
    localStorage.setItem(key + '_test_loaded', '1');
    localStorage.setItem(key, JSON.stringify({
      jornadas: [{ id: 'compensada', fecha: '2026-11-04', horas_normales: 8, horas_extra: 5,
        horas_compensadas: 3, fecha_compensacion: '2026-11-10', estado: 'confirmado' }],
      ausencias: leave,
      ajustes: [{ clave: 'auto_fichaje', valor: '0' }]
    }));
  }, { key, leave });
  await page.goto(url + '/#jornadas');
  await page.waitForFunction(() => window.IVORY37AppReady);
  const stored = () => page.evaluate(key => JSON.parse(window.IVORY37Storage.getItem(key)), key);

  await page.locator('[data-action="edit-jornada"][data-id="compensada"]:visible').first().click();
  await page.locator('#f-extra').fill('2');
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });
  const [shift] = (await stored()).jornadas;
  assert.equal(shift.horas_extra, 2);
  assert.equal('horas_compensadas' in shift, false);
  assert.equal('fecha_compensacion' in shift, false);

  await page.locator('[data-action="edit-calendar"][data-id="dia-0"]:visible').first().click();
  await page.locator('#c-hasta').fill('2026-11-11');
  const current = await stored();
  await page.evaluate(detail => dispatchEvent(new CustomEvent('ivory37:cloud-data', { detail })),
    { ...current, ausencias: current.ausencias.slice(0, 1) });
  await page.locator('#modal-save').click();
  await page.getByText('La incidencia cambió en otro dispositivo', { exact: false }).waitFor();
  assert.equal(await page.locator('#modal').isVisible(), true);
  assert.deepEqual((await stored()).ausencias.map(row => row.fecha), ['2026-11-09']);
});

test('form errors stay visible and Escape, backdrop and Back do not discard edits at once', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block' });
  await page.goto(url + '/#viajes');
  await page.waitForFunction(() => window.IVORY37AppReady);
  const back = () => page.evaluate(() => window.IVORY37Back());
  const modal = page.locator('#modal');
  assert.equal(await back(), false);
  const open = () => page.locator('[data-action="new-trip"]:visible').first().click();

  await open();
  assert.equal(await back(), true);
  await modal.waitFor({ state: 'hidden' });

  await open();
  await page.locator('#modal-save').click();
  await page.waitForTimeout(4200);
  assert.equal(await page.locator('#toast.error.show').count(), 1);
  const formError = await page.locator('#toast-text').textContent();
  await page.evaluate(() => dispatchEvent(new CustomEvent('ivory37:sync-error', { detail: { message: 'Fallo de nube' } })));
  assert.equal(await page.locator('#toast-text').textContent(), formError);

  await page.locator('#t-importe').fill('18');
  await page.locator('.modal-backdrop').click({ position: { x: 5, y: 5 } });
  assert.equal(await modal.isVisible(), true);
  await page.locator('#t-importe').fill('19');
  assert.equal(await back(), true);
  assert.equal(await modal.isVisible(), true);
  await back();
  await modal.waitFor({ state: 'hidden' });
  await page.locator('#toast-text').filter({ hasText: 'Fallo de nube' }).waitFor();
  await page.waitForFunction(() => !document.querySelector('#toast').classList.contains('show'));
});

test('wiping all data also removes shift drafts and the recovery copy', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block' });
  await page.goto(url);
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.evaluate(key => {
    localStorage.setItem(key + '_shift_draft_new', '{"values":{"f-notas":"privado"}}');
    localStorage.setItem('ajeno', '1');
    window.IVORY37Storage.setItem(key + '_recovery', '{"jornadas":[]}');
  }, key);
  const wipe = async () => {
    await page.evaluate(() => document.querySelector('[data-action="reset"]').click());
    await page.locator('#modal-save').click();
    await page.locator('#modal').waitFor({ state: 'hidden' });
  };
  const draft = () => page.evaluate(key => localStorage.getItem(key + '_shift_draft_new'), key);
  await page.goto(url + '/?demo=1');
  await page.waitForFunction(() => window.IVORY37AppReady);
  await wipe();
  assert.notEqual(await draft(), null, 'the demo never touches real drafts');
  await page.goto(url);
  await page.waitForFunction(() => window.IVORY37AppReady);
  await wipe();
  assert.equal(await draft(), null);
  assert.equal(await page.evaluate(() => localStorage.getItem('ajeno')), '1');
  assert.equal(await page.evaluate(key => window.IVORY37Storage.getItem(key + '_recovery'), key), null);
});

test('the PIN delay survives reopening the app and a correct PIN clears it', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block' });
  await page.goto(url);
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.evaluate(() => {
    document.querySelector('#lock-new').value = document.querySelector('#lock-confirm').value = '123456';
    document.querySelector('#lock-enable').click();
  });
  await page.waitForFunction(() => document.querySelector('#lock-status').textContent.startsWith('PIN activado'));
  await page.reload();
  const attempt = async pin => {
    await page.locator('#privacy-pin').fill(pin);
    await page.locator('#privacy-unlock').click();
  };
  for (let left = 19; left >= 15; left--) {
    await attempt('000000');
    await page.getByText('Intentos restantes: ' + left + '.', { exact: false }).waitFor();
  }
  await page.evaluate(() => {
    // Pulsar dos veces cuenta como un solo intento.
    localStorage.setItem('ivory37_local_lock_attempts_v1', JSON.stringify({ failed: 4, blockedUntil: 0 }));
    for (let i = 0; i < 2; i++) {
      document.querySelector('#privacy-pin').value = '000000';
      document.querySelector('#privacy-unlock').click();
    }
  });
  await page.getByText('Intentos restantes: 14.', { exact: false }).waitFor();
  await page.waitForTimeout(500);
  assert.match(await page.locator('#privacy-error').textContent(), /restantes: 14\./);
  await page.reload();
  await attempt('123456');
  await page.getByText('Espera 30 segundos', { exact: false }).waitFor();
  await page.clock.setFixedTime(new Date(Date.now() + 31000));
  await attempt('123456');
  await page.locator('#privacy-overlay').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => localStorage.getItem('ivory37_local_lock_attempts_v1')), null);
  // Un fallo no reescribe el PIN: otra pestaña podría haberlo cambiado.
  const pin = () => page.evaluate(() => window.IVORY37Storage.getItem('ivory37_local_lock_v1'));
  const saved = await pin();
  await page.reload();
  await attempt('000000');
  await page.getByText('Intentos restantes: 19.', { exact: false }).waitFor();
  assert.equal(await pin(), saved);
});

test('a shift with history can be calculated, restored and is not lost after a failed save', async t => {
  const { page, url } = await openApp(t, { viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ key, initial }) => {
    if (localStorage.getItem(key + '_test_loaded')) return;
    localStorage.setItem(key + '_test_loaded', '1');
    localStorage.setItem(key, JSON.stringify(initial));
  }, { key, initial });
  await page.goto(url + '/#jornadas');
  await page.waitForFunction(() => window.IVORY37AppReady);
  const edit = () => page.locator('[data-action="edit-jornada"][data-id="jornada-antigua"]:visible').first().click();
  await edit();
  await page.locator('#f-notas').fill('Nota corregida');
  await page.locator('#modal-save').click();
  await page.locator('#modal').waitFor({ state: 'hidden' });

  await edit();
  await page.locator('#f-salida').fill('20:00');
  await page.locator('#calc-hours').click();
  assert.equal(await page.locator('#f-extra').inputValue(), '4');
  await page.getByText('Historial de esta jornada').click();
  await page.locator('[data-history-index]').click();
  assert.equal(await page.locator('#f-notas').inputValue(), initial.jornadas[0].notas);

  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#modal').isVisible(), true, 'changes made by buttons also count');
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'hidden' });
  await edit();
  await page.locator('[data-history-index]').evaluate(button => button.click());
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#modal').isVisible(), true, 'restoring history alone counts as a change');

  await page.locator('#f-extra').fill('30');
  await page.keyboard.press('Escape');
  await page.locator('#modal-save').click();
  await page.locator('#toast.error.show').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#modal').isVisible(), true);
  await page.keyboard.press('Escape');
  await page.locator('#modal').waitFor({ state: 'hidden' });

  await page.locator('[data-action="tab"][data-tab="dashboard"]:visible').first().click();
  await page.locator('[data-action="open-schedule"]').click();
  await page.waitForFunction(() => document.activeElement.id === 'cfg-schedule');
  assert.deepEqual(errors, []);
});

test('startup tips and alerts from a closed session do not hide or replace messages', async t => {
  const { page, url } = await openApp(t, { serviceWorkers: 'block' });
  await page.goto(url + '/#viajes');
  await page.waitForFunction(() => window.IVORY37AppReady);
  const text = () => page.locator('#toast-text').textContent();
  await page.evaluate(() => {
    [...document.querySelectorAll('[data-action="new-trip"]')].find(button => button.offsetParent).click();
    document.querySelector('#modal-save').click();
    dispatchEvent(new CustomEvent('ivory37:sync-error', { detail: { message: 'Fallo antiguo' } }));
  });
  await page.waitForTimeout(1300);
  assert.equal(await text(), 'Indica concepto.');
  await page.evaluate(() => {
    document.querySelector('.modal-foot [data-action="close-modal"]').click();
    dispatchEvent(new CustomEvent('ivory37:sync-signed-out'));
  });
  await page.waitForTimeout(1300);
  assert.equal(await text(), 'Indica concepto.');
});

test('a failing browser storage does not block the right PIN, and tabs share the failed attempts', async t => {
  const { page: first, url } = await openApp(t);
  const context = await first.context().browser().newContext({ serviceWorkers: 'block' });
  context.setDefaultTimeout(5000);
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.IVORY37AppReady);
  await page.evaluate(() => {
    document.querySelector('#lock-new').value = document.querySelector('#lock-confirm').value = '123456';
    document.querySelector('#lock-enable').click();
  });
  await page.waitForFunction(() => document.querySelector('#lock-status').textContent.startsWith('PIN activado'));
  const other = await context.newPage();
  await other.goto(url);
  await page.reload();
  const attempt = (tab, pin) => tab.evaluate(value => {
    document.querySelector('#privacy-pin').value = value;
    document.querySelector('#privacy-unlock').click();
  }, pin);
  await Promise.all([page, other].map(tab => tab.locator('#privacy-pin').waitFor()));
  await Promise.all([page, other].map(tab => attempt(tab, '000000')));
  await Promise.all([page, other].map(tab => tab.getByText('Intentos restantes: 19.', { exact: false }).waitFor()));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ivory37_local_lock_attempts_v1')).failed), 2);

  await page.evaluate(() => { Storage.prototype.setItem = Storage.prototype.removeItem = () => { throw new Error('sin almacenamiento'); }; });
  await attempt(page, '000000');
  await page.getByText('No se pudo guardar el intento', { exact: false }).waitFor();
  await attempt(page, '123456');
  await page.locator('#privacy-overlay').waitFor({ state: 'detached' });
});
