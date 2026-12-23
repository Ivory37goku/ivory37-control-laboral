/* Renderizado principal de pantallas. Patrón IIFE/global del proyecto.
   Recibe las funciones helper (esc, fmtMoney, etc.) como parámetros para no
   depender del scope de app.js. */
(function (root) {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');

  function monthKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function visibleJornadas(data, ui, hoursToBill) {
    let list = data.jornadas.slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
    if (ui.filter === 'confirmado') list = list.filter((j) => j.estado === 'confirmado');
    else if (ui.filter === 'provisional') list = list.filter((j) => j.estado === 'provisional');
    else if (ui.filter === 'extra') list = list.filter((j) => j.horas_extra > 0);
    else if (ui.filter === 'pendiente') list = list.filter((j) => j.estado === 'confirmado' && hoursToBill(j) > 0 && !j.pagado_extras);
    const monthEl = document.getElementById('jornadas-month');
    const month = monthEl ? monthEl.value : '';
    if (month) list = list.filter(j => j.fecha.startsWith(month));
    const projectEl = document.getElementById('jornadas-project');
    const project = projectEl ? projectEl.value.trim().toLowerCase() : '';
    if (project) list = list.filter(j => j.proyectos?.some(row => row.nombre.toLocaleLowerCase().includes(project)));
    const q = (ui.query || '').trim().toLowerCase();
    if (q) list = list.filter((j) => (j.fecha + ' ' + j.notas + ' ' + j.estado).toLowerCase().indexOf(q) !== -1);
    return list;
  }

  function renderJornadas(data, ui, esc, fmtHours, hoursFmt, badgeFor, shiftDetailsMarkup, hoursToBill) {
    const all = visibleJornadas(data, ui, hoursToBill);
    const limit = ui.limit || 30;
    const shown = all.slice(0, limit);
    const cards = document.getElementById('jornadas-cards');
    const rows = document.getElementById('jornadas-rows');
    const empty = document.getElementById('jornadas-empty');
    const more = document.getElementById('load-more');
    const countEl = document.getElementById('jornadas-count');

    if (countEl) {
      countEl.textContent = all.length + (all.length === 1 ? ' jornada' : ' jornadas') +
        (shown.length < all.length ? ' (mostrando ' + shown.length + ')' : '') +
        (ui.query ? ' para «' + ui.query + '»' : '');
    }

    if (!shown.length) {
      if (cards) cards.innerHTML = '';
      if (rows) rows.innerHTML = '';
      if (empty) {
        empty.hidden = false;
        empty.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-calendar"></use></svg><strong>Sin jornadas</strong>' +
          (data.jornadas.length ? '<p>Prueba otro filtro.</p>' : '<p>Ficha la entrada o apunta tu primera jornada.</p><button class="btn primary" type="button" data-action="new-jornada">Añadir la primera jornada</button>');
      }
      if (more) more.hidden = true;
      return;
    }
    if (empty) empty.hidden = true;

    if (cards) {
      cards.innerHTML = shown.map((j) => {
        const date = new Date(j.fecha + 'T12:00:00');
        const day = date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
        const weekday = date.toLocaleDateString('es-ES', { weekday: 'long' });
        const clock = j.entrada && j.salida ? esc(j.entrada + ' – ' + j.salida) : (j.entrada ? esc(j.entrada + ' – …') : 'Sin fichaje');
        const net = j.entrada && !j.salida ? 'En curso' : fmtHours(j.horas_normales + j.horas_extra) + ' netas';
        return '<article class="card day-card"><div class="top"><div><div class="day-date">' + esc(day) + '</div><div class="day-week">' + esc(weekday) + '</div></div>' + badgeFor(j) + '</div><div class="day-hours"><span class="mono">' + clock + '</span><strong>' + esc(net) + '</strong></div>' + shiftDetailsMarkup(j) + '<div class="day-actions" style="margin-top:10px"><button class="btn ghost sm" type="button" data-action="add-extra" data-id="' + esc(j.id) + '"><svg class="i"><use href="#i-plus"></use></svg> Extra</button><button class="btn ghost sm" type="button" data-action="edit-jornada" data-id="' + esc(j.id) + '"><svg class="i"><use href="#i-pen"></use></svg> Editar</button></div></article>';
      }).join('');
    }

    if (rows) {
      rows.innerHTML = shown.map((j) => {
        const date = new Date(j.fecha + 'T12:00:00');
        const clock = j.entrada && j.salida ? esc(j.entrada + ' – ' + j.salida) : (j.entrada ? esc(j.entrada + ' – …') : '<span class="muted">Sin fichaje</span>');
        return '<tr><td><div class="t-date">' + esc(date.toLocaleDateString('es-ES')) + '</div><div class="t-week">' + esc(date.toLocaleDateString('es-ES', { weekday: 'short' })) + '</div></td><td class="mono">' + clock + shiftDetailsMarkup(j) + '</td><td class="t-num">' + (j.entrada && !j.salida ? 'En curso' : hoursFmt.format(j.horas_normales + j.horas_extra)) + '</td><td class="t-num" style="color:' + (j.horas_extra > 0 ? 'var(--brand)' : 'var(--muted)') + '">' + (j.horas_extra > 0 ? '+' + hoursFmt.format(j.horas_extra) : '—') + '</td><td>' + badgeFor(j) + '</td><td><div class="t-actions"><button class="icon-btn" type="button" data-action="add-extra" data-id="' + esc(j.id) + '" aria-label="Añadir extra"><svg class="i"><use href="#i-plus"></use></svg></button><button class="icon-btn" type="button" data-action="edit-jornada" data-id="' + esc(j.id) + '" aria-label="Editar"><svg class="i"><use href="#i-pen"></use></svg></button></div></td></tr>';
      }).join('');
    }

    if (more) more.hidden = all.length <= limit;
  }

  function renderTrips(data, esc, fmtDate, fmtMoney) {
    const list = data.viajes.slice().sort((a, b) => b.fecha.localeCompare(a.fecha));
    const box = document.getElementById('trips-list');
    const empty = document.getElementById('trips-empty');
    if (!box) return;
    if (!list.length) {
      box.innerHTML = '';
      if (empty) {
        empty.hidden = false;
        empty.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-car"></use></svg><strong>Sin viajes todavía</strong><p>Apunta dietas o kilómetros y sabrás qué te deben.</p><button class="btn primary" type="button" data-action="new-trip">Añadir el primer viaje</button>';
      }
      return;
    }
    if (empty) empty.hidden = true;
    box.innerHTML = list.map((v) => {
      const paid = v.pagado === 1;
      const id = esc(v.id);
      const meta = [fmtDate(v.fecha), v.km ? String(v.km).replace('.', ',') + ' km' : '', v.proyecto || '', v.notas || ''].filter(Boolean);
      return '<div class="row trip-row" data-paid="' + paid + '"><div class="main"><p class="title">' + esc(v.concepto) + '</p><p class="sub">' +
        meta.map((text) => '<span>' + esc(text) + '</span>').join('') + '</p></div>' +
        '<div class="trip-side"><span class="amount">' + fmtMoney(v.importe) + '</span><span class="badge ' + (paid ? 'ok' : 'warn') + '">' + (paid ? 'Cobrado' : 'Pendiente') + '</span></div>' +
        '<div class="row-actions">' +
        (paid ? '<button class="btn ghost sm" type="button" data-action="unmark-trip" data-id="' + id + '">Deshacer cobro</button>'
          : '<button class="btn ghost sm" type="button" data-action="mark-trip" data-id="' + id + '"><svg class="i" aria-hidden="true"><use href="#i-check"></use></svg> Marcar cobrado</button>') +
        '<button class="btn ghost sm" type="button" data-action="edit-trip" data-id="' + id + '"><svg class="i" aria-hidden="true"><use href="#i-pen"></use></svg> Editar</button>' +
        '<details class="more-menu"><summary aria-label="Más opciones">⋮</summary><button class="btn danger-ghost sm" type="button" data-action="delete-trip" data-id="' + id + '"><svg class="i" aria-hidden="true"><use href="#i-trash"></use></svg> Eliminar viaje</button></details>' +
        '</div></div>';
    }).join('');
  }

  function renderPayrolls(products, esc, fmtMonth, fmtHours, fmtMoney, paidPayroll, round2) {
    const box = document.getElementById('payroll-list');
    if (!box) return;
    if (!products.length) {
      box.innerHTML = '<div class="empty" style="padding:22px"><strong>Sin nóminas</strong>Se generan al añadir jornadas.</div>';
      return;
    }
    box.innerHTML = products.map((p) => {
      const ok = p.confirmado;
      const meta = [fmtMonth(p.mes_key || p.fecha.slice(0, 7))];
      if (p.dias_laborables) meta.push(p.dias_laborables + ' días');
      if (p.horas_normales_mes) meta.push(fmtHours(p.horas_normales_mes));
      return '<div class="row payroll-record" style="--edge:' + (ok ? 'var(--ok)' : 'var(--warn)') + '"><div class="main"><p class="title">' + esc(p.concepto) + '</p><p class="sub">' + esc(meta.join(' · ')) + ' <span class="badge ' + (p.tipo === 'nomina_auto' ? 'info' : 'muted') + '">' + (p.tipo === 'nomina_auto' ? 'Auto' : 'Manual') + '</span></p><details class="record-details"><summary><span>Previsto <b>' + fmtMoney(p.importe) + '</b></span><span>Cobrado <b>' + fmtMoney(paidPayroll(p)) + '</b></span><span>Pendiente <b>' + fmtMoney(round2(p.importe - paidPayroll(p))) + '</b></span></summary></details></div><div class="row-actions"><button class="btn ghost sm" type="button" data-action="' + (ok ? 'unconfirm-payroll' : 'confirm-payroll') + '" data-id="' + esc(p.id) + '">' + (ok ? 'Deshacer' : p.abonos?.length ? 'Ver abonos' : 'Confirmar') + '</button>' + (!ok && p.tipo === 'nomina_auto' && !p.abonos?.length ? '<button class="btn ghost sm" type="button" data-action="partial-payroll" data-id="' + esc(p.id) + '">Abono</button>' : '') + '<button class="btn ghost sm" type="button" data-action="receipt-payroll" data-id="' + esc(p.id) + '">Justificante</button><button class="icon-btn" type="button" data-action="edit-payroll" data-id="' + esc(p.id) + '" aria-label="Editar"><svg class="i"><use href="#i-pen"></use></svg></button><button class="icon-btn bad" type="button" data-action="delete-payroll" data-id="' + esc(p.id) + '" aria-label="Eliminar"><svg class="i"><use href="#i-trash"></use></svg></button></div></div>';
    }).join('');
  }

  root.IVORY37UIRenderer = {
    renderJornadas,
    renderTrips,
    renderPayrolls,
    visibleJornadas,
  };
})(typeof window !== 'undefined' ? window : globalThis);
