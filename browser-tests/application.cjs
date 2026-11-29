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
  assert.equal(await page.locator('#hero-clock-state').getAttribute('data-state'), 'working');
});
