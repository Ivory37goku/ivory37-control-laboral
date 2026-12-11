/* Renderizado de nóminas y pagos. Patrón IIFE/global del proyecto. */
(function (root) {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');

  function payrollBreakdownMarkup(payment, data, fmtDate, fmtHours, fmtMoney, esc, hoursToBill, rateOn) {
    const month = payment.mes_key || payment.fecha.slice(0, 7);
    const shifts = payment.tipo === 'nomina_auto' ? data.jornadas.filter(row =>
      row.estado === 'confirmado' && row.fecha.slice(0, 7) === month) : [];
    const amounts = (payment.abonos || []).slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
    return (shifts.length ? '<h4>Jornadas confirmadas del mes</h4><ul>' + shifts.map(row =>
      '<li><button type="button" class="btn ghost sm" data-action="edit-jornada" data-id="' + esc(row.id) + '">' +
      esc(fmtDate(row.fecha) + ' · ' + fmtHours(row.horas_normales) + ' normales') + '</button></li>').join('') + '</ul>' : '') +
      (amounts.length ? '<h4>Abonos registrados</h4><ul>' + amounts.map(row =>
        '<li>' + esc(fmtDate(row.fecha) + ' · ' + fmtMoney(row.importe)) + '</li>').join('') + '</ul>' :
        '<p>' + (payment.confirmado ? 'Cobro confirmado.' : 'Sin abonos registrados.') + '</p>');
  }

  function renderPayrollRow(p, esc, fmtMonth, fmtHours, fmtMoney, paidPayroll, round2) {
    const ok = p.confirmado;
    const meta = [fmtMonth(p.mes_key || p.fecha.slice(0, 7))];
    if (p.dias_laborables) meta.push(p.dias_laborables + ' días');
    if (p.horas_normales_mes) meta.push(fmtHours(p.horas_normales_mes));
    return '<div class="row payroll-record" style="--edge:' + (ok ? 'var(--ok)' : 'var(--warn)') + '"><div class="main"><p class="title">' + esc(p.concepto) + '</p><p class="sub">' + esc(meta.join(' · ')) + ' <span class="badge ' + (p.tipo === 'nomina_auto' ? 'info' : 'muted') + '">' + (p.tipo === 'nomina_auto' ? 'Auto' : 'Manual') + '</span></p><details class="record-details"><summary><span>Previsto <b>' + fmtMoney(p.importe) + '</b></span><span>Cobrado <b>' + fmtMoney(paidPayroll(p)) + '</b></span><span>Pendiente <b>' + fmtMoney(round2(p.importe - paidPayroll(p))) + '</b></span></summary>' + '' + '</details></div><div class="row-actions"><button class="btn ghost sm" type="button" data-action="' + (ok ? 'unconfirm-payroll' : 'confirm-payroll') + '" data-id="' + esc(p.id) + '">' + (ok ? 'Deshacer' : p.abonos?.length ? 'Ver abonos' : 'Confirmar') + '</button>' + (!ok && p.tipo === 'nomina_auto' && !p.abonos?.length ? '<button class="btn ghost sm" type="button" data-action="partial-payroll" data-id="' + esc(p.id) + '">Abono</button>' : '') + '<button class="btn ghost sm" type="button" data-action="receipt-payroll" data-id="' + esc(p.id) + '">Justificante</button><button class="icon-btn" type="button" data-action="edit-payroll" data-id="' + esc(p.id) + '" aria-label="Editar"><svg class="i"><use href="#i-pen"></use></svg></button><button class="icon-btn bad" type="button" data-action="delete-payroll" data-id="' + esc(p.id) + '" aria-label="Eliminar"><svg class="i"><use href="#i-trash"></use></svg></button></div></div>';
  }

  root.IVORY37UIPayroll = {
    payrollBreakdownMarkup,
    renderPayrollRow,
  };
})(typeof window !== 'undefined' ? window : globalThis);
