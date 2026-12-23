const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('Fechas locales, años bisiestos y cambio de año', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync('calendar.js', 'utf8'), {window});
  const calendar = window.IVORY37Calendar;
  assert.equal(calendar.isDateKey('2024-02-29'), true);
  assert.equal(calendar.isDateKey('2025-02-29'), false);
  const date = calendar.parseKey('2026-12-31');
  assert.equal(calendar.monthKey(calendar.addDays(date, 1)), '2027-01');
  assert.equal(calendar.dateKey(date), '2026-12-31');
});
