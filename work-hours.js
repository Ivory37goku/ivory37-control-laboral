(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IVORY37WorkHours = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function toMinutes(value) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value == null ? '' : value).trim());
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  }

  function minutesBetween(start, end) {
    const startMinutes = toMinutes(start);
    const endMinutes = toMinutes(end);
    if (startMinutes == null || endMinutes == null) return null;
    const minutes = endMinutes - startMinutes;
    return minutes < 0 ? minutes + 1440 : minutes;
  }

  function round2(value) { return Math.round((value + Number.EPSILON) * 100) / 100; }

  function hoursBetween(start, end) {
    const minutes = minutesBetween(start, end);
    return minutes == null ? null : round2(minutes / 60);
  }

  function netHoursBetween(start, end, pauseMinutes) {
    const minutes = minutesBetween(start, end);
    const pause = Number(pauseMinutes);
    if (minutes == null || !Number.isFinite(pause) || pause < 0) return null;
    return round2(Math.max(0, minutes - pause) / 60);
  }

  function interruptionMinutes(start, end, intervals) {
    const duration = minutesBetween(start, end);
    if (duration == null) return null;
    let previousEnd = 0;
    let total = 0;
    for (const interval of intervals) {
      const from = minutesBetween(start, interval.desde);
      const to = minutesBetween(start, interval.hasta);
      if (from == null || to == null || from < previousEnd || to <= from || to > duration) return null;
      total += to - from;
      previousEnd = to;
    }
    return total;
  }

  // Construct each local date independently so midnight rollover follows the calendar.
  function localMinute(date, minute, acceptGap = false) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(minute)) return NaN;
    const day = new Date(date + 'T00:00:00Z');
    if (!Number.isFinite(+day) || day.toISOString().slice(0, 10) !== date) return NaN;
    day.setUTCDate(day.getUTCDate() + Math.floor(minute / 1440));
    const time = minute % 1440;
    const hours = Math.floor(time / 60);
    const minutes = time % 60;
    const local = new Date(day.toISOString().slice(0, 10) + 'T' +
      String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0'));
    // Date selects the earlier occurrence of a repeated local time.
    return acceptGap || (local.getHours() === hours && local.getMinutes() === minutes) ? +local / 60000 : NaN;
  }

  function shiftTimeline(shift) {
    const { fecha, entrada, salida, entrada_epoch, salida_epoch } = shift;
    const startClock = toMinutes(entrada);
    const endClock = toMinutes(salida);
    if (startClock == null || endClock == null) return null;
    const offset = clock => clock < startClock ? clock + 1440 : clock;
    const start = entrada_epoch ?? localMinute(fecha, startClock);
    const end = salida_epoch ?? localMinute(fecha, offset(endClock));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
    const breaks = [];
    let previousEnd = start;
    let gaps = 0;
    for (const interval of shift.interrupciones || []) {
      const fromClock = toMinutes(interval.desde);
      const toClock = toMinutes(interval.hasta);
      if (fromClock == null || toClock == null) return null;
      const from = interval.desde_epoch ?? localMinute(fecha, offset(fromClock));
      const to = interval.hasta_epoch ?? localMinute(fecha, offset(toClock));
      if (!Number.isFinite(from) || !Number.isFinite(to) || from < previousEnd || to <= from || to > end) return null;
      breaks.push([from, to]);
      gaps += to - from;
      previousEnd = to;
    }
    return { start, end, breaks, gaps, duration: end - start };
  }

  function workingMinutes(timeline, from, to) {
    const start = Math.max(timeline.start, from);
    const end = Math.min(timeline.end, to);
    return Math.max(0, end - start) - timeline.breaks.reduce((sum, [a, b]) =>
      sum + Math.max(0, Math.min(end, b) - Math.max(start, a)), 0);
  }

  function dayBoundary(date, minute) {
    // A cutoff in a skipped hour takes effect at the first valid minute.
    const exact = localMinute(date, minute);
    if (Number.isFinite(exact)) return exact;
    const normalized = localMinute(date, minute, true);
    if (!Number.isFinite(normalized)) return NaN;
    const gap = (new Date(normalized * 60000).getHours() * 60 +
      new Date(normalized * 60000).getMinutes() - minute % 1440 + 1440) % 1440;
    for (let next = minute + 1; next <= minute + gap; next++) {
      const boundary = localMinute(date, next);
      if (Number.isFinite(boundary)) return boundary;
    }
    return normalized;
  }

  return { toMinutes, minutesBetween, hoursBetween, netHoursBetween, interruptionMinutes, localMinute, shiftTimeline, workingMinutes, dayBoundary };
});
