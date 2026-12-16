/* Renderizado de jornadas (tarjetas, filas y detalle). Patrón IIFE/global del proyecto. */
(function (root) {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);

  function shiftDetailsMarkup(j) {
    return '<details class="record-details"><summary>Detalle de jornada</summary><p>' +
      pad(j.horas_normales) + ' normales · ' + pad(j.horas_extra) + ' extra · Pausa ' +
      (j.descanso_minutos || 0) + ' min</p>' +
      (j.notas ? '<p class="notes">' + escapeHtml(j.notas) + '</p>' : '') + '</details>';
  }

  function renderShiftCard(j, esc, fmtHours, fmtDate, badgeFor) {
    const date = new Date(j.fecha + 'T12:00:00');
    const day = date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
    const weekday = date.toLocaleDateString('es-ES', { weekday: 'long' });
    const clock = j.entrada && j.salida ? esc(j.entrada + ' – ' + j.salida) : (j.entrada ? esc(j.entrada + ' – …') : 'Sin fichaje');
    const net = j.entrada && !j.salida ? 'En curso' : fmtHours(j.horas_normales + j.horas_extra) + ' netas';
    return '<article class="card day-card"><div class="top"><div><div class="day-date">' + esc(day) + '</div><div class="day-week">' + esc(weekday) + '</div></div>' + badgeFor(j) + '</div><div class="day-hours"><span class="mono">' + clock + '</span><strong>' + esc(net) + '</strong></div>' + shiftDetailsMarkup(j) + '<div class="day-actions" style="margin-top:10px"><button class="btn ghost sm" type="button" data-action="add-extra" data-id="' + esc(j.id) + '"><svg class="i"><use href="#i-plus"></use></svg> Extra</button><button class="btn ghost sm" type="button" data-action="edit-jornada" data-id="' + esc(j.id) + '"><svg class="i"><use href="#i-pen"></use></svg> Editar</button></div></article>';
  }

  function renderShiftRow(j, esc, hoursFmt, fmtDate, badgeFor) {
    const date = new Date(j.fecha + 'T12:00:00');
    const clock = j.entrada && j.salida ? esc(j.entrada + ' – ' + j.salida) : (j.entrada ? esc(j.entrada + ' – …') : '<span class="muted">Sin fichaje</span>');
    return '<tr><td><div class="t-date">' + esc(date.toLocaleDateString('es-ES')) + '</div><div class="t-week">' + esc(date.toLocaleDateString('es-ES', { weekday: 'short' })) + '</div></td><td class="mono">' + clock + shiftDetailsMarkup(j) + '</td><td class="t-num">' + (j.entrada && !j.salida ? 'En curso' : hoursFmt.format(j.horas_normales + j.horas_extra)) + '</td><td class="t-num" style="color:' + (j.horas_extra > 0 ? 'var(--brand)' : 'var(--muted)') + '">' + (j.horas_extra > 0 ? '+' + hoursFmt.format(j.horas_extra) : '—') + '</td><td>' + badgeFor(j) + '</td><td><div class="t-actions"><button class="icon-btn" type="button" data-action="add-extra" data-id="' + esc(j.id) + '" aria-label="Añadir extra"><svg class="i"><use href="#i-plus"></use></svg></button><button class="icon-btn" type="button" data-action="edit-jornada" data-id="' + esc(j.id) + '" aria-label="Editar"><svg class="i"><use href="#i-pen"></use></svg></button></div></td></tr>';
  }

  root.IVORY37UIShifts = {
    shiftDetailsMarkup,
    renderShiftCard,
    renderShiftRow,
  };
})(typeof window !== 'undefined' ? window : globalThis);
