/* Internacionalización — Control Laboral. Patrón IIFE/global del proyecto. */
(function (root) {
  'use strict';

  const translations = {
    // Navegación
    'Resumen': { es: 'Resumen', en: 'Summary' },
    'Jornadas': { es: 'Jornadas', en: 'Shifts' },
    'Viajes y dietas': { es: 'Viajes y dietas', en: 'Trips and allowances' },
    'Pagos': { es: 'Pagos', en: 'Payments' },
    'Ajustes': { es: 'Ajustes', en: 'Settings' },

    // Dashboard / Hero
    'Buenos días': { es: 'Buenos días', en: 'Good morning' },
    'Buenas tardes': { es: 'Buenas tardes', en: 'Good afternoon' },
    'Buenas noches': { es: 'Buenas noches', en: 'Good evening' },
    'Control Laboral': { es: 'Control Laboral', en: 'Labor Control' },
    'Jornadas · Nóminas': { es: 'Jornadas · Nóminas', en: 'Shifts · Payrolls' },
    'Resumen de tu jornada': { es: 'Resumen de tu jornada', en: 'Your shift summary' },
    'Sin fichar': { es: 'Sin fichar', en: 'Not clocked in' },
    'Fichar entrada': { es: 'Fichar entrada', en: 'Clock in' },
    'Fichar salida': { es: 'Fichar salida', en: 'Clock out' },
    'Registrar jornada': { es: 'Registrar jornada', en: 'Register shift' },
    'Revisar jornada': { es: 'Revisar jornada', en: 'Review shift' },
    'Iniciar pausa': { es: 'Iniciar pausa', en: 'Start break' },
    'Volver al trabajo': { es: 'Volver al trabajo', en: 'Return to work' },
    'En curso': { es: 'En curso', en: 'In progress' },
    'Jornada cerrada': { es: 'Jornada cerrada', en: 'Shift closed' },
    'Registro manual': { es: 'Registro manual', en: 'Manual entry' },
    'Desde': { es: 'Desde', en: 'From' },
    'Habitual': { es: 'Habitual', en: 'Usual' },
    'Estimación activa': { es: 'Estimación activa', en: 'Estimation active' },

    // KPIs
    'Cobrado': { es: 'Cobrado', en: 'Collected' },
    'Pendiente': { es: 'Pendiente', en: 'Pending' },
    'Horas extra': { es: 'Horas extra', en: 'Overtime hours' },
    'Valor de extras': { es: 'Valor de extras', en: 'Overtime value' },
    'Previsto': { es: 'Previsto', en: 'Expected' },
    'Horas trabajadas': { es: 'Horas trabajadas', en: 'Hours worked' },
    'Pendiente de cobro': { es: 'Pendiente de cobro', en: 'Pending collection' },

    // Acciones rápidas
    'Hora extra': { es: 'Hora extra', en: 'Overtime hour' },
    'Añadir rápido': { es: 'Añadir rápido', en: 'Add quickly' },
    'Nuevo viaje': { es: 'Nuevo viaje', en: 'New trip' },
    'Dieta o km': { es: 'Dieta o km', en: 'Allowance or km' },

    // Jornadas
    'Sin jornadas': { es: 'Sin jornadas', en: 'No shifts' },
    'Crea la primera con «Nueva».': { es: 'Crea la primera con «Nueva».', en: 'Create the first one with «New».' },
    'Prueba otro filtro.': { es: 'Prueba otro filtro.', en: 'Try another filter.' },
    'jornadas': { es: 'jornadas', en: 'shifts' },
    'jornada': { es: 'jornada', en: 'shift' },
    'para': { es: 'para', en: 'for' },
    'Confirmar': { es: 'Confirmar', en: 'Confirm' },
    'Confirmar 1 provisional': { es: 'Confirmar 1 provisional', en: 'Confirm 1 provisional' },
    'Confirmar provisionales': { es: 'Confirmar provisionales', en: 'Confirm provisionals' },
    'Editar': { es: 'Editar', en: 'Edit' },
    'Extra': { es: 'Extra', en: 'Extra' },
    'Añadir extra': { es: 'Añadir extra', en: 'Add overtime' },
    'Detalle de jornada': { es: 'Detalle de jornada', en: 'Shift details' },
    'normales': { es: 'normales', en: 'normal' },
    'extra': { es: 'extra', en: 'overtime' },
    'Pausa': { es: 'Pausa', en: 'Break' },
    'min': { es: 'min', en: 'min' },
    'Sin fichaje': { es: 'Sin fichaje', en: 'No clock' },
    'Provisional': { es: 'Provisional', en: 'Provisional' },
    'Confirmada': { es: 'Confirmada', en: 'Confirmed' },
    'Auto': { es: 'Auto', en: 'Auto' },
    'Guardada en este dispositivo': { es: 'Guardada en este dispositivo', en: 'Saved on this device' },

    // Viajes
    'Sin viajes': { es: 'Sin viajes', en: 'No trips' },
    'Añade dietas o kilometraje.': { es: 'Añade dietas o kilometraje.', en: 'Add allowances or mileage.' },
    'Viaje': { es: 'Viaje', en: 'Trip' },
    'Concepto': { es: 'Concepto', en: 'Concept' },
    'Cobrado': { es: 'Cobrado', en: 'Paid' },
    'Pendiente': { es: 'Pendiente', en: 'Pending' },
    'Deshacer': { es: 'Deshacer', en: 'Undo' },
    'Editar viaje': { es: 'Editar viaje', en: 'Edit trip' },
    'Eliminar': { es: 'Eliminar', en: 'Delete' },

    // Pagos
    'Sin nóminas': { es: 'Sin nóminas', en: 'No payrolls' },
    'Se generan al añadir jornadas.': { es: 'Se generan al añadir jornadas.', en: 'Generated when adding shifts.' },
    'sin confirmar': { es: 'sin confirmar', en: 'unconfirmed' },
    'Auto': { es: 'Auto', en: 'Auto' },
    'Manual': { es: 'Manual', en: 'Manual' },
    'Previsto': { es: 'Previsto', en: 'Expected' },
    'Cobrado': { es: 'Cobrado', en: 'Collected' },
    'Pendiente': { es: 'Pendiente', en: 'Pending' },
    'Ver abonos': { es: 'Ver abonos', en: 'View installments' },
    'Abono': { es: 'Abono', en: 'Installment' },
    'Justificante': { es: 'Justificante', en: 'Receipt' },
    'Confirmar nómina': { es: 'Confirmar nómina', en: 'Confirm payroll' },
    'Deshacer': { es: 'Deshacer', en: 'Undo' },
    'Sin horas extra': { es: 'Sin horas extra', en: 'No overtime hours' },
    'Añádelas desde una jornada.': { es: 'Añádelas desde una jornada.', en: 'Add them from a shift.' },
    'Pagado': { es: 'Pagado', en: 'Paid' },
    'Compensado con descanso': { es: 'Compensado con descanso', en: 'Compensated with rest' },
    'Deshacer': { es: 'Deshacer', en: 'Undo' },
    'Compensar con descanso': { es: 'Compensar con descanso', en: 'Compensate with rest' },
    'Editar descanso': { es: 'Editar descanso', en: 'Edit rest' },

    // Ajustes
    'Pon tu nombre': { es: 'Pon tu nombre', en: 'Set your name' },
    'Configura tu horario': { es: 'Configura tu horario', en: 'Set your schedule' },
    'Registra tu primera jornada': { es: 'Registra tu primera jornada', en: 'Register your first shift' },
    'Descarga copia de seguridad': { es: 'Descarga copia de seguridad', en: 'Download backup' },
    'Mi perfil': { es: 'Mi perfil', en: 'My profile' },
    'Nombre': { es: 'Nombre', en: 'Name' },
    'Rol': { es: 'Rol', en: 'Role' },
    'Tarifa normal': { es: 'Tarifa normal', en: 'Normal rate' },
    'Tarifa extra': { es: 'Tarifa extra', en: 'Overtime rate' },
    'Horas normales al día': { es: 'Horas normales al día', en: 'Normal hours per day' },
    'Pausa habitual (min)': { es: 'Pausa habitual (min)', en: 'Usual break (min)' },
    'Horario habitual': { es: 'Horario habitual', en: 'Usual schedule' },
    'Idioma': { es: 'Idioma', en: 'Language' },
    'Español': { es: 'Español', en: 'Spanish' },
    'Inglés': { es: 'Inglés', en: 'English' },
    'Color de la marca': { es: 'Color de la marca', en: 'Brand color' },
    'Logo': { es: 'Logo', en: 'Logo' },
    'Fondo del logo': { es: 'Fondo del logo', en: 'Logo background' },
    'Oscuro': { es: 'Oscuro', en: 'Dark' },
    'Claro': { es: 'Claro', en: 'Light' },
    'Estimación': { es: 'Estimación', en: 'Estimation' },
    'Fichaje automático': { es: 'Fichaje automático', en: 'Automatic clock' },
    'Datos y copias': { es: 'Datos y copias', en: 'Data and backups' },
    'Backup JSON': { es: 'Backup JSON', en: 'JSON backup' },
    'Restaurar': { es: 'Restaurar', en: 'Restore' },
    'Guardar copia cifrada': { es: 'Guardar copia cifrada', en: 'Save encrypted backup' },
    'Exportar CSV': { es: 'Exportar CSV', en: 'Export CSV' },
    'Informe PDF': { es: 'Informe PDF', en: 'PDF report' },
    'Borrar todo': { es: 'Borrar todo', en: 'Clear all' },
    'Quitar autogeneradas': { es: 'Quitar autogeneradas', en: 'Remove auto-generated' },
    'Completar mes': { es: 'Completar mes', en: 'Fill month' },
    'Mostrar primeros pasos': { es: 'Mostrar primeros pasos', en: 'Show getting started' },
    'Avisos': { es: 'Avisos', en: 'Notifications' },
    'Activar recordatorios': { es: 'Activar recordatorios', en: 'Activate reminders' },
    'Notificaciones push (PWA)': { es: 'Notificaciones push (PWA)', en: 'Push notifications (PWA)' },
    'Recibir avisos incluso con la app cerrada.': { es: 'Recibir avisos incluso con la app cerrada.', en: 'Receive notices even with the app closed.' },
    'Última copia de seguridad': { es: 'Última copia de seguridad', en: 'Last backup' },
    'nunca': { es: 'nunca', en: 'never' },

    // Toasts y mensajes
    'Entrada guardada en este dispositivo': { es: 'Entrada guardada en este dispositivo', en: 'Clock-in saved on this device' },
    'Salida guardada en este dispositivo': { es: 'Salida guardada en este dispositivo', en: 'Clock-out saved on this device' },
    'Pausa iniciada': { es: 'Pausa iniciada', en: 'Break started' },
    'Pausa guardada': { es: 'Pausa guardada', en: 'Break saved' },
    'Jornada cerrada': { es: 'Jornada cerrada', en: 'Shift closed' },
    'Has trabajado': { es: 'Has trabajado', en: 'You have worked' },
    'La jornada ya está cerrada. Edítala si necesitas corregirla.': { es: 'La jornada ya está cerrada. Edítala si necesitas corregirla.', en: 'The shift is already closed. Edit it if you need to correct it.' },
    'Primero registra la entrada.': { es: 'Primero registra la entrada.', en: 'First register clock-in.' },
    'Ya has fichado la salida.': { es: 'Ya has fichado la salida.', en: 'You already clocked out.' },
    'Revisa la hora de entrada.': { es: 'Revisa la hora de entrada.', en: 'Check clock-in time.' },
    'La pausa supera el tiempo fichado. Edita la pausa de la jornada antes de cerrar.': { es: 'La pausa supera el tiempo fichado. Edita la pausa de la jornada antes de cerrar.', en: 'Break exceeds clocked time. Edit the shift break before closing.' },
    'Ya hay una jornada registrada hoy.': { es: 'Ya hay una jornada registrada hoy.', en: 'A shift is already registered today.' },
    'No faltan días laborables este mes.': { es: 'No faltan días laborables este mes.', en: 'No missing workdays this month.' },
    'La nómina ya está confirmada. Deshazla antes.': { es: 'La nómina ya está confirmada. Deshazla antes.', en: 'Payroll is already confirmed. Undo it first.' },
    'No se pudo guardar. Libera espacio o exporta un backup.': { es: 'No se pudo guardar. Libera espacio o exporta un backup.', en: 'Could not save. Free up space or export a backup.' },
    'No se pudo leer el almacenamiento local.': { es: 'No se pudo leer el almacenamiento local.', en: 'Could not read local storage.' },
    'Comprueba la fecha, las unidades, el importe y la fecha de ingreso.': { es: 'Comprueba la fecha, las unidades, el importe y la fecha de ingreso.', en: 'Check date, units, amount and income date.' },
    'El registro cambió. Cierra el formulario y vuelve a abrirlo.': { es: 'El registro cambió. Cierra el formulario y vuelve a abrirlo.', en: 'The record changed. Close the form and reopen it.' },
    'Comprueba el importe de la nómina.': { es: 'Comprueba el importe de la nómina.', en: 'Check the payroll amount.' },
    'Escribe un importe válido igual o superior a 0 €.': { es: 'Escribe un importe válido igual o superior a 0 €.', en: 'Enter a valid amount equal to or greater than 0 €.' },
    'Usa al menos 12 caracteres.': { es: 'Usa al menos 12 caracteres.', en: 'Use at least 12 characters.' },
    'No se reconoce el mes.': { es: 'No se reconoce el mes.', en: 'Month not recognized.' },
    'Datos ficticios': { es: 'Datos ficticios', en: 'Demo data' },
    'Volver a mis datos': { es: 'Volver a mis datos', en: 'Return to my data' },
    'Sin movimientos': { es: 'Sin movimientos', en: 'No movements' },
    'Al día': { es: 'Al día', en: 'Up to date' },
    'Casi al día': { es: 'Casi al día', en: 'Almost up to date' },
    'Parcial': { es: 'Parcial', en: 'Partial' },
    'Guardar': { es: 'Guardar', en: 'Save' },
    'Cancelar': { es: 'Cancelar', en: 'Cancel' },
    'Eliminar': { es: 'Eliminar', en: 'Delete' },
    'Confirmar': { es: 'Confirmar', en: 'Confirm' },
    'Aceptar': { es: 'Aceptar', en: 'Accept' },
    'Cerrar': { es: 'Cerrar', en: 'Close' },

    // Fechas y meses
    'enero': { es: 'enero', en: 'January' },
    'febrero': { es: 'febrero', en: 'February' },
    'marzo': { es: 'marzo', en: 'March' },
    'abril': { es: 'abril', en: 'April' },
    'mayo': { es: 'mayo', en: 'May' },
    'junio': { es: 'junio', en: 'June' },
    'julio': { es: 'julio', en: 'July' },
    'agosto': { es: 'agosto', en: 'August' },
    'septiembre': { es: 'septiembre', en: 'September' },
    'octubre': { es: 'octubre', en: 'October' },
    'noviembre': { es: 'noviembre', en: 'November' },
    'diciembre': { es: 'diciembre', en: 'December' },
    'lunes': { es: 'lunes', en: 'Monday' },
    'martes': { es: 'martes', en: 'Tuesday' },
    'miércoles': { es: 'miércoles', en: 'Wednesday' },
    'jueves': { es: 'jueves', en: 'Thursday' },
    'viernes': { es: 'viernes', en: 'Friday' },
    'sábado': { es: 'sábado', en: 'Saturday' },
    'domingo': { es: 'domingo', en: 'Sunday' },
    'Hoy': { es: 'Hoy', en: 'Today' },
    'Semana': { es: 'Semana', en: 'Week' },
    'Mes': { es: 'Mes', en: 'Month' },
  };

  let currentLang = 'es';

  function t(key, lang) {
    const entry = translations[key];
    if (!entry) return key;
    const l = lang || currentLang || 'es';
    return entry[l] || entry.es || key;
  }

  function setLang(lang) {
    if (lang === 'es' || lang === 'en') currentLang = lang;
  }

  function getLang() {
    return currentLang;
  }

  function translateElements(rootEl) {
    const els = (rootEl || document).querySelectorAll('[data-i18n]');
    for (const el of els) {
      const key = el.getAttribute('data-i18n');
      const value = t(key);
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        if (el.type === 'submit' || el.type === 'button') el.value = value;
        else if (!el.value || el.dataset.i18nValue === '1') el.placeholder = value;
      } else {
        el.textContent = value;
      }
    }
    // Translate document title if it has data-i18n
    const title = document.querySelector('title[data-i18n]');
    if (title) title.textContent = t(title.getAttribute('data-i18n'));
  }

  root.IVORY37I18n = {
    translations,
    t,
    setLang,
    getLang,
    translateElements,
  };
})(typeof window !== 'undefined' ? window : globalThis);
