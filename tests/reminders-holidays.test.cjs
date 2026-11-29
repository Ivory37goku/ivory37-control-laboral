'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('../holidays.js');
require('../reminders.js');

const { forRegion } = globalThis.IVORY37Holidays;
const { due } = globalThis.IVORY37Reminders;
const close = { entrada: '22:00', salida: '06:00' };
const open = { entrada: '22:00' };

test('island and Arán holidays follow local substitutions in both BOE years', () => {
  const dates = (year, region) => forRegion(year, region).map(record => record.date);
  assert.ok(dates(2026, 'Fuerteventura').includes('2026-09-18'));
  assert.ok(dates('2027', 'Fuerteventura').includes('2027-09-17'));
  assert.ok(!dates(2027, 'Canarias').includes('2027-09-17'));
  assert.ok(dates(2026, 'Arán').includes('2026-06-17'));
  assert.ok(!dates(2026, 'Arán').includes('2026-12-26'));
  assert.ok(!dates(2027, 'Arán').includes('2027-03-29'));
  assert.deepEqual(dates(2030, 'Arán'), []);
});

test('schedule reminders handle overnight shifts, holidays and the catch-up boundary', () => {
  const overnight = { start: '22:00', end: '06:00', startMin: 1320, endMin: 360, overnight: true };
  assert.deepEqual(due(overnight, 380, null, open, false), { kind: 'salida', time: '06:00', previous: true });
  assert.equal(due(overnight, 390, null, open, false), null);
  assert.equal(due(overnight, 360, null, close, true), null);
  assert.equal(due(overnight, 1320, null, null, false), null);
  assert.deepEqual(due(overnight, 1329, null, null, true), { kind: 'entrada', time: '22:00', previous: false });
});

test('weekends and recorded holidays block every time of day', () => {
  const { allowsReminders } = globalThis.IVORY37Reminders;
  assert.equal(allowsReminders(6), false);
  assert.equal(allowsReminders(0), false);
  assert.equal(allowsReminders(3, 'festivo'), false);
  assert.equal(allowsReminders(3), true);
});
