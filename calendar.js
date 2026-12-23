/* Normalización y reglas de fechas de calendario. */
(function () {
  'use strict';
  const pad = (n) => String(n).padStart(2, '0');
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseKey(key) { const parts = String(key).split('-').map(Number); const d = new Date(0); d.setHours(0, 0, 0, 0); d.setFullYear(parts[0], (parts[1] || 1) - 1, parts[2] || 1); return d; }
  function monthKey(date) { return dateKey(date).slice(0, 7); }
  function addDays(date, days) { const d = new Date(date); d.setDate(d.getDate() + days); return d; }
  function isDateKey(value) { const v = String(value == null ? '' : value); const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (!m) return false; const d = parseKey(v); return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]); }

  var TYPES = ['descanso', 'vacaciones', 'baja', 'festivo', 'otro'];
  var LABELS = { descanso: 'Descanso', vacaciones: 'Vacaciones', baja: 'Baja', festivo: 'Festivo', otro: 'Otra incidencia' };

  function normalize(rows, isDateKey, uid) {
    var byDate = new Map();
    (Array.isArray(rows) ? rows : []).slice().sort(function (a, b) { return String(a && a.id).localeCompare(String(b && b.id)); }).forEach(function (item) {
      if (!item || !item.fecha) return null;
      var fecha = String(item.fecha).slice(0, 10);
      if (!isDateKey(fecha) || TYPES.indexOf(item.tipo) < 0) return;
      var id = item.id == null ? uid() : item.id;
      byDate.set(fecha, { id: id, grupo: String(item.grupo || id), fecha: fecha, tipo: item.tipo, concepto: String(item.concepto || ''), notas: String(item.notas || ''), creado: item.creado || new Date().toISOString() });
    });
    return Array.from(byDate.values()).sort(function (a, b) { return a.fecha.localeCompare(b.fecha); });
  }

  function datesInRange(from, to, parseKey, dateKey, addDays, maxDays) {
    if (typeof from !== 'string' || typeof to !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return [];
    var limit = Number.isInteger(maxDays) && maxDays > 0 ? maxDays : 366;
    var dates = [];
    var date = parseKey(from);
    if (!(date instanceof Date) || !Number.isFinite(date.getTime()) || dateKey(date) !== from) return [];
    for (var index = 0; index < limit; index++) {
      var current = dateKey(date);
      if (current > to) return dates;
      if (dates.length && current <= dates[dates.length - 1]) return [];
      dates.push(current);
      date = addDays(date, 1);
      if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return [];
    }
    return dateKey(date) > to ? dates : [];
  }

  function hasDate(rows, date) { return (rows || []).some(function (item) { return item.fecha === date; }); }
  function label(type) { return LABELS[type] || 'Incidencia'; }

  window.IVORY37Calendar = Object.freeze({ dateKey, parseKey, monthKey, addDays, isDateKey, types: TYPES.slice(), normalize: normalize, datesInRange: datesInRange, hasDate: hasDate, label: label });
})();
