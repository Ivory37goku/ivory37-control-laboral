(function (root) {
  'use strict';

  function allowsReminders(weekday, incidenceType) {
    return weekday !== 0 && weekday !== 6 && incidenceType !== 'festivo';
  }

  function due(schedule, minute, today, previous, workday) {
    const within = (target) => minute >= target && minute < target + 30;
    if (schedule.overnight && within(schedule.endMin) && previous?.entrada && !previous.salida) {
      return { kind: 'salida', time: schedule.end, previous: true };
    }
    if (!workday && !today?.entrada) return null;
    if (!schedule.overnight && within(schedule.endMin) && today?.entrada && !today.salida) {
      return { kind: 'salida', time: schedule.end, previous: false };
    }
    if (workday && within(schedule.startMin) && !today?.entrada) {
      return { kind: 'entrada', time: schedule.start, previous: false };
    }
    return null;
  }

  root.IVORY37Reminders = { allowsReminders, due };
})(typeof window === 'undefined' ? globalThis : window);
