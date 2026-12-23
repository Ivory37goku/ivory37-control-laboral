const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('La primera activación conserva la sesión y una actualización recarga solo una vez', () => {
  let reloads = 0;
  let changed;
  const serviceWorker = {
    controller: null,
    register: () => new Promise(() => {}),
    addEventListener(name, fn) {
      if (name === 'controllerchange') changed = fn;
    }
  };
  const location = { protocol: 'https:', reload() { reloads++; } };
  vm.runInNewContext(fs.readFileSync('pwa.js', 'utf8'), {
    navigator: { serviceWorker },
    location,
    window: { location, setInterval() {}, addEventListener() {} },
    document: { getElementById() {}, querySelector() {}, addEventListener() {} }
  });
  serviceWorker.controller = {};
  changed();
  assert.equal(reloads, 0);
  serviceWorker.controller = {};
  changed();
  changed();
  assert.equal(reloads, 1);
});
