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

  root.IVORY37UIShifts = {
    shiftDetailsMarkup,
  };
})(typeof window !== 'undefined' ? window : globalThis);
