'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('shift detail notes are escaped before entering the DOM', () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'ui-shifts.js'), 'utf8'), context);
  const markup = context.window.IVORY37UIShifts.shiftDetailsMarkup({
    horas_normales: 8, horas_extra: 1, descanso_minutos: 0,
    notas: '<img id="qa-xss" src=x onerror="alert(1)">&'
  });
  assert.doesNotMatch(markup, /<img\b/i);
  assert.match(markup, /&lt;img id=&quot;qa-xss&quot;/);
  assert.match(markup, /&amp;/);
});
