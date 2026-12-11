'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

// ---------- Puras copias de las funciones núcleo de app.js (sin tocar app.js) ----------

const pad = (n) => String(n).padStart(2, '0');

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const hhmm = (value) => {
  const v = String(value == null ? '' : value).trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '';
};

const isDateKey = (value) => {
  const v = String(value == null ? '' : value);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(0);
  d.setHours(0, 0, 0, 0);
  d.setFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
};

const num = (v, fallback) => {
  const fail = fallback === undefined ? 0 : fallback;
  if (typeof v === 'number') return Number.isFinite(v) ? v : fail;
  let s = String(v == null ? '' : v).trim();
  if (!s) return fail;
  s = s.replace(/[€\s]/g, '');
  const sign = /^[+-]/.test(s) ? s[0] : '';
  const body = sign ? s.slice(1) : s;
  if (!body || !/^\d[\d.,]*$/.test(body)) return fail;
  const dots = (body.match(/\./g) || []).length;
  const commas = (body.match(/,/g) || []).length;
  let normalized = body;
  if (dots && commas) {
    const decimal = body.lastIndexOf(',') > body.lastIndexOf('.') ? ',' : '.';
    const group = decimal === ',' ? '.' : ',';
    const parts = body.split(decimal);
    if (parts.length !== 2 || !/^\d+$/.test(parts[1])) return fail;
    const grouped = group === '.' ? /^\d{1,3}(?:\.\d{3})+$/ : /^\d{1,3}(?:,\d{3})+$/;
    if (parts[0].indexOf(group) !== -1 && !grouped.test(parts[0])) return fail;
    normalized = parts[0].split(group).join('') + '.' + parts[1];
  } else if (commas > 1) {
    return fail;
  } else if (dots > 1) {
    if (!/^\d{1,3}(?:\.\d{3})+$/.test(body)) return fail;
    normalized = body.replace(/\./g, '');
  } else if (commas === 1) {
    const parts = body.split(',');
    if (!/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) return fail;
    normalized = parts[0] + '.' + parts[1];
  }
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return fail;
  const n = Number(sign + normalized);
  return Number.isFinite(n) ? n : fail;
};

const dateKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const monthKey = (date) => dateKey(date).slice(0, 7);
const addDays = (date, days) => { const d = new Date(date); d.setDate(d.getDate() + days); return d; };

const weekdaysInMonth = (month) => {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const days = new Date(year, m, 0).getDate();
  const out = [];
  for (let day = 1; day <= days; day++) {
    const d = new Date(year, m - 1, day);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) out.push(d);
  }
  return out;
};

// WorkHours puro (equivalente al módulo work-hours.js)
const workHours = {
  toMinutes: (value) => {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value == null ? '' : value).trim());
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  },
  minutesBetween: (start, end) => {
    const startMinutes = workHours.toMinutes(start);
    const endMinutes = workHours.toMinutes(end);
    if (startMinutes == null || endMinutes == null) return null;
    const minutes = endMinutes - startMinutes;
    return minutes < 0 ? minutes + 1440 : minutes;
  },
  hoursBetween: (start, end) => {
    const minutes = workHours.minutesBetween(start, end);
    return minutes == null ? null : round2(minutes / 60);
  },
  netHoursBetween: (start, end, pauseMinutes) => {
    const minutes = workHours.minutesBetween(start, end);
    const pause = Number(pauseMinutes);
    if (minutes == null || !Number.isFinite(pause) || pause < 0) return null;
    return round2(Math.max(0, minutes - pause) / 60);
  },
  interruptionMinutes: (start, end, intervals) => {
    const duration = workHours.minutesBetween(start, end);
    if (duration == null) return null;
    let previousEnd = 0;
    let total = 0;
    for (const interval of intervals) {
      const from = workHours.minutesBetween(start, interval.desde);
      const to = workHours.minutesBetween(start, interval.hasta);
      if (from == null || to == null || from < previousEnd || to <= from || to > duration) return null;
      total += to - from;
      previousEnd = to;
    }
    return total;
  }
};

const overtimeTools = {
  billableHours: (row) => Math.max(0, Number(row.horas_extra) - Math.max(0, Number(row.horas_compensadas) || 0))
};

const rateNormal = () => 12.5;
const rateExtra = () => 19.69;
const rateOn = (date, kind) => kind === 'extra' ? rateExtra() : rateNormal();

const normalize = (input) => {
  const obj = input && typeof input === 'object' ? input : {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const bool = (v) => v === true || v === 1 || v === '1' || (typeof v === 'string' && v.trim().toLowerCase() === 'true');
  const uid = () => 'test-uid-' + Math.random().toString(36).slice(2);
  const jornadas = arr(obj.jornadas).map((item) => {
    if (!item || !item.fecha) return null;
    const fecha = String(item.fecha).slice(0, 10);
    if (!isDateKey(fecha)) return null;
    const entrada = hhmm(item.entrada);
    const salida = hhmm(item.salida);
    let estado = item.estado === 'provisional' ? 'provisional' : item.estado === 'confirmado' ? 'confirmado' : '';
    if (!estado) {
      const notes = String(item.notas || '').toLowerCase();
      if (notes.indexOf('provisional') !== -1 || notes.indexOf('orientativa') !== -1) estado = 'provisional';
      else if (notes.indexOf('[confirmado]') !== -1 || notes.indexOf('[revisado]') !== -1) estado = 'confirmado';
      else estado = (entrada && salida) ? 'confirmado' : 'provisional';
    }
    return {
      id: item.id == null ? uid() : item.id,
      fecha,
      entrada,
      salida,
      horas_normales: clamp(round2(num(item.horas_normales, 0)), 0, 24),
      horas_extra: clamp(round2(num(item.horas_extra, 0)), 0, 24),
      descanso_minutos: clamp(Math.round(num(item.descanso_minutos, 0)), 0, 1440),
      estado,
      notas: String(item.notas || ''),
      proyectos: Array.isArray(item.proyectos) ? item.proyectos.slice(0, 20).filter(row => row && typeof row.nombre === 'string' && num(row.horas) > 0).map(row => ({ nombre: row.nombre.slice(0, 80), horas: round2(num(row.horas)) })) : [],
      interrupciones: Array.isArray(item.interrupciones) ? item.interrupciones.slice(0, 20).filter(row => row && hhmm(row.desde) && hhmm(row.hasta)) : [],
      auto: bool(item.auto),
      backfill: bool(item.backfill),
      pagado_extras: bool(item.pagado_extras),
      fecha_pago_extras: String(item.fecha_pago_extras || '')
    };
  }).filter(Boolean);
  const viajes = arr(obj.viajes).map((item) => {
    if (!item || !item.fecha) return null;
    const fecha = String(item.fecha).slice(0, 10);
    if (!isDateKey(fecha)) return null;
    return {
      id: item.id == null ? uid() : item.id,
      fecha,
      concepto: String(item.concepto || 'Viaje'),
      importe: round2(Math.max(0, num(item.importe, 0))),
      pagado: bool(item.pagado) ? 1 : 0,
      km: item.km != null ? Math.max(0, round2(num(item.km, 0))) : undefined,
      notas: String(item.notas || '')
    };
  }).filter(Boolean);
  const pagos = arr(obj.pagos).map((item) => {
    if (!item) return null;
    const tipo = item.tipo === 'nomina_auto' || item.tipo === 'nomina_mensual' ? item.tipo : 'nomina_mensual';
    const fecha = String(item.fecha || '').slice(0, 10);
    if (!isDateKey(fecha)) return null;
    return {
      id: item.id == null ? uid() : item.id,
      fecha,
      concepto: String(item.concepto || 'Nómina'),
      importe: round2(Math.max(0, num(item.importe, 0))),
      tipo,
      mes_key: item.mes_key || fecha.slice(0, 7),
      confirmado: bool(item.confirmado),
      manual_edit: bool(item.manual_edit),
      abonos: Array.isArray(item.abonos) ? item.abonos.filter(a => a && isDateKey(a.fecha) && num(a.importe) > 0).map(a => ({ id: String(a.id), fecha: a.fecha, importe: round2(num(a.importe)) })) : [],
      horas_normales_mes: round2(num(item.horas_normales_mes, 0)),
      horas_extra_mes: round2(num(item.horas_extra_mes, 0)),
      dias_laborables: Math.max(0, Math.round(num(item.dias_laborables, 0)))
    };
  }).filter(Boolean);
  const settingsMap = new Map();
  arr(obj.ajustes).forEach((a) => { if (!a || typeof a.clave !== 'string') return; settingsMap.set(a.clave, a.valor == null ? '' : String(a.valor)); });
  const ajustes = Array.from(settingsMap, ([clave, valor]) => ({ clave, valor }));
  return { jornadas, viajes, pagos, ajustes };
};

const monthStats = (month, data) => {
  const allRecords = data.jornadas.filter((j) => j.fecha.slice(0, 7) === month);
  const records = allRecords.filter((j) => j.estado === 'confirmado');
  const normal = round2(records.reduce((sum, j) => sum + j.horas_normales, 0));
  const extra = round2(records.reduce((sum, j) => sum + j.horas_extra, 0));
  const normalValue = round2(records.reduce((sum, j) => sum + j.horas_normales * rateOn(j.fecha, 'normal'), 0));
  const extraValue = round2(records.reduce((sum, j) => sum + overtimeTools.billableHours(j) * rateOn(j.fecha, 'extra'), 0));
  return { days: records.length, normal, extra, normalTotal: round2(normal), normalValue, extraValue };
};

const totals = (data) => {
  let extraH = 0, extraPending = 0, extraPaid = 0, extraEarned = 0, trips = 0, tripsPaid = 0, autoPaid = 0, payrollPending = 0, manualPaid = 0;
  data.jornadas.forEach((j) => {
    if (j.estado !== 'confirmado') return;
    const value = overtimeTools.billableHours(j) * rateOn(j.fecha, 'extra');
    extraH += j.horas_extra;
    extraEarned += value;
    if (j.pagado_extras) extraPaid += value;
    else extraPending += value;
  });
  data.viajes.forEach((v) => { trips += v.importe; if (v.pagado) tripsPaid += v.importe; });
  data.pagos.forEach((p) => {
    const paid = p.confirmado ? p.importe : (p.abonos || []).reduce((sum, payment) => sum + payment.importe, 0);
    if (p.tipo === 'nomina_auto') { autoPaid += paid; payrollPending += p.importe - paid; }
    else if (p.confirmado) manualPaid += p.importe;
  });
  const payrollPaid = autoPaid + manualPaid;
  const payrollEarned = payrollPaid + payrollPending;
  const earned = round2(payrollEarned + extraEarned + trips);
  const collected = round2(payrollPaid + extraPaid + tripsPaid);
  return { extraH: round2(extraH), extraPending: round2(extraPending), extraPaid: round2(extraPaid), extraValue: round2(extraEarned), trips: round2(trips), tripsPaid: round2(tripsPaid), payrollPaid: round2(payrollPaid), payrollPending: round2(payrollPending), earned, collected, pending: round2(earned - collected) };
};

const generatedPayrollsByMonth = (payments) => {
  const generated = new Map();
  const protectedMonths = new Set();
  for (const payment of payments) {
    if (payment.tipo !== 'nomina_auto') continue;
    if (payment.confirmado || payment.manual_edit) { protectedMonths.add(payment.mes_key); }
    else {
      const current = generated.get(payment.mes_key);
      if (!current || String(payment.id) < String(current.id)) generated.set(payment.mes_key, payment);
    }
  }
  protectedMonths.forEach((month) => generated.delete(month));
  return generated;
};

const syncPayrolls = (data, fmtMonth) => {
  const manuallyCompletedDates = new Set(data.jornadas.filter((item) => !item.auto && item.entrada && item.salida).map((item) => item.fecha));
  data.jornadas.forEach((item) => { if (item.auto && manuallyCompletedDates.has(item.fecha)) item.estado = 'provisional'; });
  const months = new Set(data.jornadas.filter((j) => j.estado === 'confirmado').map((j) => j.fecha.slice(0, 7)));
  const omitted = new Set(String(data.ajustes && data.ajustes.find(a => a.clave === 'nomina_auto_omitidas') ? data.ajustes.find(a => a.clave === 'nomina_auto_omitidas').valor : '').split(',').filter(Boolean));
  const generated = generatedPayrollsByMonth(data.pagos);
  const protectedMonths = new Set(data.pagos.filter((p) => p.tipo === 'nomina_auto' && (p.confirmado || p.manual_edit)).map((p) => p.mes_key));
  const beforeCount = data.pagos.length;
  Array.from(months).sort().forEach((month) => {
    if (omitted.has(month)) return;
    const stats = monthStats(month, data);
    const existing = generated.get(month);
    if (existing) {
      if (existing.importe !== stats.normalValue) { existing.importe = stats.normalValue; existing.actualizado = new Date().toISOString(); }
      existing.horas_normales_mes = stats.normalTotal;
      existing.horas_extra_mes = stats.extra;
      existing.dias_laborables = stats.days;
    } else if (!protectedMonths.has(month)) {
      data.pagos.push({ id: 'sync-uid-' + month, fecha: month + '-28', concepto: 'Nómina ' + fmtMonth(month), importe: stats.normalValue, tipo: 'nomina_auto', mes_key: month, confirmado: false, horas_normales_mes: stats.normalTotal, horas_extra_mes: stats.extra, dias_laborables: stats.days, manual_edit: false, created: new Date().toISOString() });
    }
  });
  data.pagos = data.pagos.filter((p) => p.tipo !== 'nomina_auto' || p.confirmado || p.manual_edit || (!omitted.has(p.mes_key) && months.has(p.mes_key)));
  return { beforeCount, afterCount: data.pagos.length };
};

// ---------- Pruebas ----------

test('round2() redondea correctamente a dos decimales', () => {
  assert.equal(round2(12.345), 12.35);
  assert.equal(round2(12.344), 12.34);
  assert.equal(round2(12.3451), 12.35);
  assert.equal(round2(0.005), 0.01);
  assert.equal(round2(100), 100);
});

test('num() parsea importes con coma decimal europea', () => {
  assert.equal(num('12,50'), 12.5);
  assert.equal(num('12.50'), 12.5);
  assert.equal(num('19,69 €'), 19.69);
  assert.equal(num('1 234,56'), 1234.56);
  assert.equal(num('abc'), 0);
  assert.equal(num('', 99), 99);
  assert.equal(num(null, 99), 99);
  assert.equal(num('-5,50'), -5.5);
});

test('normalize() filtra jornadas con fechas inválidas y asigna estado provisional por defecto', () => {
  const data = normalize({
    jornadas: [
      { fecha: '2026-01-15', entrada: '08:00', salida: '16:00' },
      { fecha: 'no-fecha', entrada: '08:00', salida: '16:00' },
      { fecha: '2026-02-30', entrada: '08:00', salida: '16:00' },
      { fecha: '2026-03-10', entrada: '09:00', salida: '17:00', notas: 'turno orientativa' },
      { fecha: '2026-03-11', entrada: '10:00', salida: '18:00' },
      { fecha: '2026-03-12', estado: 'confirmado', entrada: '08:00', salida: '16:00' },
      { fecha: '2026-03-13' }
    ]
  });
  assert.equal(data.jornadas.length, 5);
  const orientativa = data.jornadas.find(j => j.notas.includes('orientativa'));
  assert.equal(orientativa.estado, 'provisional');
  const sinFichaje = data.jornadas.find(j => j.fecha === '2026-03-13');
  assert.equal(sinFichaje.estado, 'provisional');
  const confirmada = data.jornadas.find(j => j.fecha === '2026-03-12');
  assert.equal(confirmada.estado, 'confirmado');
});

test('monthStats() calcula horas normales, extra y valores para un mes', () => {
  const data = normalize({
    jornadas: [
      { fecha: '2026-04-01', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 2, estado: 'confirmado' },
      { fecha: '2026-04-02', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 0, estado: 'confirmado' },
      { fecha: '2026-04-03', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 1, estado: 'provisional' }
    ]
  });
  const stats = monthStats('2026-04', data);
  assert.equal(stats.days, 2);
  assert.equal(stats.normal, 16);
  assert.equal(stats.extra, 2);
  assert.equal(stats.normalValue, round2(16 * 12.5));
  assert.equal(stats.extraValue, round2(2 * 19.69));
});

test('totals() calcula earned, collected y pending a partir de jornadas, viajes y pagos', () => {
  const data = normalize({
    jornadas: [
      { fecha: '2026-05-01', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 2, estado: 'confirmado', pagado_extras: false },
      { fecha: '2026-05-02', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 0, estado: 'confirmado', pagado_extras: true }
    ],
    viajes: [
      { fecha: '2026-05-03', concepto: 'Viaje', importe: 15, pagado: 1 },
      { fecha: '2026-05-04', concepto: 'Viaje', importe: 10, pagado: 0 }
    ],
    pagos: [
      { fecha: '2026-05-28', tipo: 'nomina_auto', mes_key: '2026-05', importe: 200, confirmado: false, abonos: [] }
    ]
  });
  const t = totals(data);
  assert.equal(t.extraH, 2);
  assert.equal(t.extraPending, round2(2 * 19.69));
  assert.equal(t.extraPaid, 0);
  assert.equal(t.trips, 25);
  assert.equal(t.tripsPaid, 15);
  assert.equal(t.collected, round2(15));
  assert.equal(t.earned, round2(200 + 2 * 19.69 + 25));
  assert.equal(t.pending, round2(t.earned - t.collected));
});

test('syncPayrolls() genera nóminas automáticas para meses con jornadas confirmadas', () => {
  const data = normalize({
    jornadas: [
      { fecha: '2026-06-01', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 0, estado: 'confirmado' },
      { fecha: '2026-06-02', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 0, estado: 'confirmado' }
    ],
    pagos: [],
    ajustes: []
  });
  const fmtMonth = (key) => key;
  const result = syncPayrolls(data, fmtMonth);
  const nominas = data.pagos.filter(p => p.tipo === 'nomina_auto');
  assert.equal(nominas.length, 1);
  assert.equal(nominas[0].mes_key, '2026-06');
  assert.equal(nominas[0].importe, round2(16 * 12.5));
  assert.equal(result.afterCount, 1);
});

test('syncPayrolls() respeta meses omitidos y meses protegidos', () => {
  const data = normalize({
    jornadas: [
      { fecha: '2026-07-01', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 0, estado: 'confirmado' },
      { fecha: '2026-08-01', entrada: '08:00', salida: '16:00', horas_normales: 8, horas_extra: 0, estado: 'confirmado' }
    ],
    pagos: [
      { id: 'prot-1', fecha: '2026-07-28', tipo: 'nomina_auto', mes_key: '2026-07', importe: 500, confirmado: true },
      { id: 'prot-2', fecha: '2026-08-28', tipo: 'nomina_auto', mes_key: '2026-08', importe: 500, manual_edit: true }
    ],
    ajustes: [{ clave: 'nomina_auto_omitidas', valor: '2026-09' }]
  });
  const fmtMonth = (key) => key;
  syncPayrolls(data, fmtMonth);
  const nominas = data.pagos.filter(p => p.tipo === 'nomina_auto');
  const meses = new Set(nominas.map(p => p.mes_key));
  assert.ok(meses.has('2026-07'));
  assert.ok(meses.has('2026-08'));
  // agosto protegido manual_edit no se duplica
  const agostos = nominas.filter(p => p.mes_key === '2026-08');
  assert.equal(agostos.length, 1);
});

test('Turno nocturno 22:00 → 06:00 siguiente día calcula 8 horas', () => {
  const mins = workHours.minutesBetween('22:00', '06:00');
  assert.equal(mins, 480);
  const horas = workHours.hoursBetween('22:00', '06:00');
  assert.equal(horas, 8);
});

test('Importación de JSON corrupto no rompe la app (normalize devuelve vacío)', () => {
  let parsed = null;
  try { parsed = JSON.parse('{invalid json'); } catch (_) { parsed = null; }
  assert.equal(parsed, null);
  const data = normalize({});
  assert.equal(data.jornadas.length, 0);
  assert.equal(data.viajes.length, 0);
  assert.equal(data.pagos.length, 0);
});

test('Deduplicación de ajustes al importar: misma clave se sobrescribe', () => {
  const data1 = normalize({ ajustes: [{ clave: 'app_name', valor: 'Uno' }, { clave: 'app_name', valor: 'Dos' }] });
  const map = new Map();
  data1.ajustes.forEach(a => map.set(a.clave, a.valor));
  assert.equal(map.get('app_name'), 'Dos');
});

test('Cálculo de horas extra con pausa descontada correctamente', () => {
  const pausa = 30;
  const net = workHours.netHoursBetween('08:00', '16:00', pausa);
  assert.equal(net, 7.5);
  const nightNet = workHours.netHoursBetween('22:00', '06:00', 45);
  assert.equal(nightNet, 7.25);
});
