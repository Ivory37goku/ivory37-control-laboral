'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const workHours = require('../work-hours.js');

test('split and overnight shifts count gaps once and reject overlapping intervals', () => {
  const minutes = workHours.interruptionMinutes;
  assert.equal(minutes('08:00', '20:00', [{ desde: '12:00', hasta: '16:00' }]), 240);
  assert.equal(minutes('22:00', '06:00', [{ desde: '23:45', hasta: '00:15' }, { desde: '03:00', hasta: '03:15' }]), 45);
  assert.equal(minutes('08:00', '20:00', [{ desde: '12:00', hasta: '16:00' }, { desde: '15:00', hasta: '17:00' }]), null);
  assert.equal(minutes('22:00', '06:00', [{ desde: '05:00', hasta: '07:00' }]), null);
});

test('normal shift duration and pause deduction are exact', () => {
  assert.equal(workHours.minutesBetween('08:00', '16:00'), 480);
  assert.equal(workHours.hoursBetween('08:00', '16:00'), 8);
  assert.equal(workHours.netHoursBetween('08:00', '16:00', 30), 7.5);
});

test('overnight shifts cross midnight without losing a minute', () => {
  assert.equal(workHours.minutesBetween('22:00', '06:00'), 480);
  assert.equal(workHours.netHoursBetween('22:00', '06:00', 45), 7.25);
  assert.equal(workHours.minutesBetween('23:59', '00:00'), 1);
  assert.equal(workHours.hoursBetween('23:59', '00:00'), 0.02);
});

test('invalid times and invalid pauses are rejected', () => {
  assert.equal(workHours.toMinutes('24:00'), null);
  assert.equal(workHours.minutesBetween('08:00', '8:00'), null);
  assert.equal(workHours.hoursBetween('', '16:00'), null);
  assert.equal(workHours.netHoursBetween('08:00', '16:00', -1), null);
  assert.equal(workHours.netHoursBetween('08:00', '16:00', NaN), null);
});

test('zero-length shifts and pauses at the full shift duration remain zero', () => {
  assert.equal(workHours.minutesBetween('08:00', '08:00'), 0);
  assert.equal(workHours.netHoursBetween('08:00', '08:00', 0), 0);
  assert.equal(workHours.netHoursBetween('08:00', '16:00', 480), 0);
});

test('dated shifts use elapsed time in Atlantic/Canary across both transitions', () => {
  const previousZone = process.env.TZ;
  process.env.TZ = 'Atlantic/Canary';
  try {
    const timeline = (fecha, entrada = '00:00', salida = '04:00', interrupciones = []) =>
      workHours.shiftTimeline({ fecha, entrada, salida, interrupciones });
    assert.equal(timeline('2026-03-29').duration, 180);
    assert.equal(timeline('2026-10-25').duration, 300);
    assert.equal(timeline('2026-03-28', '22:00', '04:00').duration, 300);
    assert.equal(timeline('2026-10-24', '22:00', '04:00').duration, 420);
    assert.equal(timeline('2026-03-29', '01:30'), null);
    assert.equal(timeline('2026-02-30'), null);
    assert.equal(timeline('2026-10-25', '01:30', '02:30').duration, 120);
    const spring = timeline('2026-03-29', '00:00', '04:00', [{ desde: '00:45', hasta: '02:15' }]);
    assert.equal(spring.gaps, 30);
    assert.equal(timeline('2026-03-29', '00:00', '04:00', [{ desde: '01:15', hasta: '02:15' }]), null);
    const fall = timeline('2026-10-25', '00:00', '04:00', [{ desde: '00:45', hasta: '02:15' }]);
    assert.equal(fall.gaps, 150);
    assert.equal(workHours.workingMinutes(fall, fall.start, workHours.dayBoundary('2026-10-25', 180)), 90);
    assert.equal(workHours.dayBoundary('2026-03-29', 90) - spring.start, 60);
  } finally {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  }
});

test('recorded instants distinguish identical and reversed wall times during a repeated hour', () => {
  const epoch = value => Date.parse('2026-10-25T' + value + 'Z') / 60000;
  const shift = {
    fecha: '2026-10-25',
    entrada: '01:10', entrada_epoch: epoch('00:10'),
    salida: '01:10', salida_epoch: epoch('01:10'),
    interrupciones: [{ desde: '01:50', desde_epoch: epoch('00:50'), hasta: '01:05', hasta_epoch: epoch('01:05') }]
  };
  const timing = workHours.shiftTimeline(shift);
  assert.equal(timing.duration, 60);
  assert.equal(timing.gaps, 15);
  assert.equal(workHours.workingMinutes(timing, timing.start, timing.end), 45);
});
