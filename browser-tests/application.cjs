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
