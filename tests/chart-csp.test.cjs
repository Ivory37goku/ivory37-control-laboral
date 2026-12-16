'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('dashboard chart sizes use stylesheet classes compatible with the strict CSP', () => {
  const app = read('app.js');
  const css = read('base-ui.css');
  assert.match(app, /cash-width-' \+ width/);
  assert.match(app, /week-height-' \+ height/);
  assert.match(app, /spark-height-' \+ height/);
  assert.match(css, /\.cash-track \.cash-width-1\s*\{\s*width:\s*1%/);
  assert.match(css, /\.cash-track \.cash-width-100\s*\{\s*width:\s*100%/);
  assert.match(css, /\.week-col \.bar\.week-height-100\s*\{\s*height:\s*100%/);
  assert.match(css, /\.kpi-hero-spark i\.spark-height-100\s*\{\s*height:\s*100%/);
  assert.doesNotMatch(app.slice(app.indexOf('function renderBars()'), app.indexOf('function renderOvertimeMonth')), /style=/);
  assert.doesNotMatch(app.slice(app.indexOf('function renderWeek()'), app.indexOf('function renderNextPayroll')), /style=/);
});
