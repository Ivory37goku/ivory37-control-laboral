/* Sincronización privada entre PWA, APK y EXE. Requiere auth y RLS en Supabase. */
(function () {
  'use strict';
  const localStorage = window.IVORY37Storage || globalThis.localStorage;

  var LOCAL_KEY = '工V龱尺ㄚ㇌7_data_v1';
  var OWNER_KEY = 'ivory37_cloud_sync_owner_v1';
  var META_KEY = 'ivory37_cloud_sync_meta_v1';
  var SNAPSHOT_KEY = 'ivory37_cloud_sync_snapshot_v1';
  var SHARED_BASE_KEY = 'ivory37_cloud_sync_base_v1';
  var CONFLICT_KEY = 'ivory37_cloud_sync_conflicts_v1';
  var config = window.IVORY37_SUPABASE_CONFIG || {};
  var client = null;
  var initialized = false;
  var session = null;
  var authGeneration = 0;
  var snapshot = null;
  var sharedBaseSnapshot = null;
  var meta = { modified: {}, deleted: {} };
  var syncTimer = null;
  var pollTimer = null;
  var inFlight = null;
  var rerun = false;
  var rerunQuiet = true;
  var channel = null;
  var realtimeHealthy = false;
  var lastSuccess = 0;
  var recoveringPassword = false;

  var $ = function (selector) { return document.querySelector(selector); };
  var clone = function (value) { return JSON.parse(JSON.stringify(value)); };

  function showStatus(message, state) {
    var el = $('#cloud-status');
    if (!el) return;
    el.textContent = message;
    el.dataset.state = state || 'neutral';
  }

  function showUser(email) {
    var el = $('#cloud-user');
    if (el) el.textContent = email ? 'Conectado como ' + email : 'No has iniciado sesión.';
    var login = $('#cloud-login');
    var signup = $('#cloud-signup');
    var logout = $('#cloud-logout');
    var sync = $('#cloud-now');
    if (login) login.hidden = Boolean(email);
    if (signup) signup.hidden = Boolean(email);
    if (logout) logout.hidden = !email;
    if (sync) sync.hidden = !email;
  }

  function setBusy(busy) {
    ['#cloud-signup', '#cloud-login', '#cloud-logout', '#cloud-now'].forEach(function (selector) {
      var button = $(selector);
      if (button) button.disabled = Boolean(busy);
    });
  }

  function readJson(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (error) { console.warn('No se pudo guardar el estado local de sincronización:', error); }
  }

  function isDefaultPause(value) {
    return value == null || value === '' || (typeof value !== 'boolean' && Number.isFinite(Number(value)) && Number(value) === 0);
  }

  function normalizeData(input) {
    var obj = input && typeof input === 'object' ? input : {};
    var arrays = ['jornadas', 'viajes', 'pagos', 'ausencias'];
    var out = {};
    arrays.forEach(function (key) {
      out[key] = Array.isArray(obj[key]) ? obj[key].filter(function (row) { return row && row.id != null; }).map(function (row) {
        if (key !== 'jornadas' || !Object.prototype.hasOwnProperty.call(row, 'descanso_minutos') || !isDefaultPause(row.descanso_minutos)) return row;
        var normalized = Object.assign({}, row);
        delete normalized.descanso_minutos;
        return normalized;
      }) : [];
    });
    var calendarByDate = new Map();
    out.ausencias.slice().sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); }).forEach(function (row) { if (row.fecha) calendarByDate.set(String(row.fecha), row); });
    out.ausencias = Array.from(calendarByDate.values());
    out.ajustes = Array.isArray(obj.ajustes) ? obj.ajustes.filter(function (row) { return row && typeof row.clave === 'string'; }) : [];
    out.jornadas.sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
    out.viajes.sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
    out.pagos.sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
    out.ausencias.sort(function (a, b) { return String(a.id).localeCompare(String(b.id)); });
    out.ajustes.sort(function (a, b) { return a.clave.localeCompare(b.clave); });
    return out;
  }

  function signature(data) { return semanticSignature(normalizeData(data)); }
  function syncKey(collection, id) { return collection + '|' + String(id); }

  function stableMeta(value) {
    var valueMeta = cleanMeta(value);
    var stable = { modified: {}, deleted: {} };
    ['modified', 'deleted'].forEach(function (kind) {
      Object.keys(valueMeta[kind]).sort().forEach(function (key) { stable[kind][key] = valueMeta[kind][key]; });
    });
    return stable;
  }

  function cleanConflicts(value) {
    if (!Array.isArray(value)) return [];
    var allowed = ['jornadas', 'viajes', 'pagos', 'ausencias'];
    var byId = new Map();
    value.slice(-100).forEach(function (item) {
      if (!item || !allowed.includes(item.collection) || !item.id || !item.alternate || !item.chosen) return;
      var safe = {
        id: String(item.id).slice(0, 500), collection: item.collection,
        itemId: String(item.itemId == null ? '' : item.itemId).slice(0, 160),
        createdAt: Math.max(0, Number(item.createdAt) || 0), winner: item.winner === 'remote' ? 'remote' : 'local',
        chosen: item.chosen, alternate: item.alternate, resolved: item.resolved === true,
        resolution: item.resolution === 'restored' ? 'restored' : item.resolution === 'kept' ? 'kept' : ''
      };
      byId.set(safe.id, safe);
    });
    return Array.from(byId.values()).slice(-100);
  }

  function conflictSignature(value) {
    return JSON.stringify(cleanConflicts(value).map(function (item) { return { id: item.id, resolved: item.resolved, resolution: item.resolution }; }));
  }

  // Record creation/update timestamps describe when a device wrote a copy, not
  // a change to the employee's working or payment data. Sort keys as well so
  // JSON property order from different app versions cannot create conflicts.
  var NON_SEMANTIC_RECORD_FIELDS = ['creado', 'created', 'actualizado'];

  function semanticValue(value) {
    if (Array.isArray(value)) return value.map(semanticValue);
    if (!value || typeof value !== 'object') return value;
    var result = {};
    Object.keys(value).filter(function (key) {
      return NON_SEMANTIC_RECORD_FIELDS.indexOf(key) === -1
        && !(key === 'descanso_minutos' && isDefaultPause(value[key]));
    }).sort().forEach(function (key) {
      result[key] = semanticValue(value[key]);
    });
    return result;
  }

  function semanticSignature(value) { return JSON.stringify(semanticValue(value)); }
  function sameBusinessRecord(left, right) { return semanticSignature(left) === semanticSignature(right); }

  function removeNoopConflicts(list) {
    return cleanConflicts(list).filter(function (item) { return !sameBusinessRecord(item.chosen, item.alternate); });
  }

  function mergeConflictLogs() {
    var merged = new Map();
    Array.prototype.slice.call(arguments).forEach(function (list) {
      cleanConflicts(list).forEach(function (item) {
        var old = merged.get(item.id);
        if (!old || (!old.resolved && (item.resolved || item.createdAt > old.createdAt))) merged.set(item.id, item);
      });
    });
    return Array.from(merged.values()).sort(function (a, b) { return a.createdAt - b.createdAt; }).slice(-100);
  }

  function smallHash(value) {
    var text = semanticSignature(value); var hash = 2166136261;
    for (var i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0).toString(36);
  }

  function mergeInstallments(left, right, base) {
    if (!base || left.confirmado || right.confirmado || base.confirmado) return null;
    if (![left, right, base].some(row => Array.isArray(row.abonos))) return null;
    const header = row => {
      const copy = { ...row };
      delete copy.abonos;
      delete copy.historial_abonos;
      delete copy.manual_edit;
      return copy;
    };
    if (!sameBusinessRecord(header(left), header(right))) return null;
    const asMap = rows => new Map((rows || []).map(row => [String(row.id), row]));
    const a = asMap(left.abonos), b = asMap(right.abonos), original = asMap(base.abonos);
    const chosen = [], alternate = [];
    for (const id of [...new Set([...a.keys(), ...b.keys(), ...original.keys()])].sort()) {
      const l = a.get(id) || null, r = b.get(id) || null, old = original.get(id) || null;
      const leftChanged = !sameBusinessRecord(l, old);
      const rightChanged = !sameBusinessRecord(r, old);
      const first = leftChanged ? l : r;
      const second = rightChanged ? r : l;
      if (first) chosen.push(first);
      if (second) alternate.push(second);
    }
    const cents = rows => rows.reduce((sum, row) => sum + Math.round(Number(row.importe) * 100), 0);
    const limit = Math.round(Number(left.importe) * 100);
    if (cents(chosen) > limit || cents(alternate) > limit) return null;
    const history = [...asMap([...(left.historial_abonos || []), ...(right.historial_abonos || [])]).values()]
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || String(a.id).localeCompare(String(b.id))).slice(-50);
    const payment = { ...left, manual_edit: Boolean(left.manual_edit || right.manual_edit) };
    if (history.length) payment.historial_abonos = history;
    return { chosen: { ...payment, abonos: chosen }, alternate: { ...payment, abonos: alternate } };
  }

  function collectConflicts(local, remote, localMeta, remoteMeta, baseInput) {
    var base = normalizeData(baseInput || {});
    var found = [];
    ['jornadas', 'viajes', 'pagos', 'ausencias'].forEach(function (collection) {
      var left = itemMap(local, collection); var right = itemMap(remote, collection); var baseRows = itemMap(base, collection);
      left.forEach(function (localItem, id) {
        var remoteItem = right.get(id);
        if (!remoteItem || sameBusinessRecord(localItem, remoteItem)) return;
        var baseItem = baseRows.get(id);
        var localChanged = !baseItem || !sameBusinessRecord(localItem, baseItem);
        var remoteChanged = !baseItem || !sameBusinessRecord(remoteItem, baseItem);
        if (!localChanged || !remoteChanged) return;
        var key = syncKey(collection, id);
        var localRevision = Number(localMeta.modified[key] || 0);
        var remoteRevision = Number(remoteMeta.modified[key] || 0);
        // Both devices changed this record from the shared base. Keep this
        // device's working copy and expose the cloud edit as the alternative;
        // device clocks must not silently decide which jornada disappears.
        var winner = 'local';
        var installments = collection === 'pagos' && mergeInstallments(localItem, remoteItem, baseItem);
        var chosen = installments ? installments.chosen : localItem;
        var alternate = installments ? installments.alternate : remoteItem;
        if (sameBusinessRecord(chosen, alternate)) return;
        found.push({
          id: key + ':' + localRevision + ':' + remoteRevision + ':' + smallHash(localItem) + ':' + smallHash(remoteItem),
          collection: collection, itemId: id, createdAt: Date.now(), winner: winner,
          chosen: clone(chosen), alternate: clone(alternate), resolved: false, resolution: ''
        });
      });
    });
    return found;
  }

  function conflictAlreadyKnown(candidate, list) {
    return list.some(function (item) {
      if (item.collection !== candidate.collection || item.itemId !== candidate.itemId) return false;
      return (sameBusinessRecord(item.chosen, candidate.chosen) && sameBusinessRecord(item.alternate, candidate.alternate))
        || (sameBusinessRecord(item.chosen, candidate.alternate) && sameBusinessRecord(item.alternate, candidate.chosen));
    });
  }

  function payloadSignature(payload) {
    return JSON.stringify({ data: normalizeData(payload), meta: stableMeta(payload && payload._ivory37_sync), conflicts: conflictSignature(payload && payload._ivory37_conflicts) });
  }

  function cleanMeta(value) {
    var input = value && typeof value === 'object' ? value : {};
    var clean = { modified: {}, deleted: {} };
    ['modified', 'deleted'].forEach(function (kind) {
      var source = input[kind] && typeof input[kind] === 'object' ? input[kind] : {};
      Object.keys(source).slice(0, 100000).forEach(function (key) {
        var time = Number(source[key]);
        if (Number.isFinite(time) && time > 0) clean[kind][key] = Math.floor(time);
      });
    });
    return clean;
  }

  function persistTracking() {
    writeJson(META_KEY, meta);
    writeJson(SNAPSHOT_KEY, snapshot);
    writeJson(SHARED_BASE_KEY, sharedBaseSnapshot);
  }

  function itemMap(data, collection) {
    var map = new Map();
    (data[collection] || []).forEach(function (item) {
      var id = collection === 'ajustes' ? item.clave : collection === 'ausencias' ? item.fecha : item.id;
      if (id != null) map.set(String(id), item);
    });
    return map;
  }

  function trackLocalChanges(value) {
    var current = normalizeData(value);
    if (!snapshot) {
      snapshot = current;
      persistTracking();
      return;
    }
    var now = Object.values(meta.modified).concat(Object.values(meta.deleted)).reduce(function (max, value) { return Math.max(max, value); }, Date.now()) + 1;
    ['jornadas', 'viajes', 'pagos', 'ausencias', 'ajustes'].forEach(function (collection) {
      var before = itemMap(snapshot, collection);
      var after = itemMap(current, collection);
      var ids = new Set(Array.from(before.keys()).concat(Array.from(after.keys())));
      ids.forEach(function (id) {
        var key = syncKey(collection, id);
        var oldItem = before.get(id);
        var newItem = after.get(id);
        if (!newItem && oldItem) {
          meta.deleted[key] = Math.max(now, (meta.deleted[key] || 0) + 1);
        } else if (newItem && (!oldItem || !sameBusinessRecord(oldItem, newItem))) {
          meta.modified[key] = Math.max(now, (meta.modified[key] || 0) + 1);
        }
      });
    });
    snapshot = current;
    persistTracking();
  }

  function extractMeta(payload) {
    return cleanMeta(payload && payload._ivory37_sync);
  }

  function maxMaps(left, right) {
    var result = { modified: {}, deleted: {} };
    ['modified', 'deleted'].forEach(function (kind) {
      var keys = new Set(Object.keys(left[kind] || {}).concat(Object.keys(right[kind] || {})));
      keys.forEach(function (key) {
        var time = Math.max(Number(left[kind][key] || 0), Number(right[kind][key] || 0));
        if (time > 0) result[kind][key] = time;
      });
    });
    return result;
  }

  function mergeData(localInput, remoteInput, localMeta, remoteMeta, baseInput) {
    var local = normalizeData(localInput);
    var remote = normalizeData(remoteInput);
    var combinedMeta = maxMaps(localMeta, remoteMeta);
    var base = normalizeData(baseInput || {});
    var merged = { jornadas: [], viajes: [], pagos: [], ausencias: [], ajustes: [] };
    ['jornadas', 'viajes', 'pagos', 'ausencias', 'ajustes'].forEach(function (collection) {
      var localRows = itemMap(local, collection);
      var remoteRows = itemMap(remote, collection);
      var baseRows = itemMap(base, collection);
      var ids = new Set(Array.from(localRows.keys()).concat(Array.from(remoteRows.keys())));
      ids.forEach(function (id) {
        var key = syncKey(collection, id);
        var localItem = localRows.get(id);
        var remoteItem = remoteRows.get(id);
        var baseItem = baseRows.get(id);
        var localRevision = Number(localMeta.modified[key] || 0);
        var remoteRevision = Number(remoteMeta.modified[key] || 0);
        var deletedAt = Number(combinedMeta.deleted[key] || 0);
        var selected = null;
        var selectedAt = 0;
        var localChangedFromBase = Boolean(localItem && (!baseItem || !sameBusinessRecord(localItem, baseItem)));
        var remoteChangedFromBase = Boolean(remoteItem && (!baseItem || !sameBusinessRecord(remoteItem, baseItem)));
        if (localChangedFromBase) {
          selected = localItem;
          selectedAt = Math.max(Date.now(), localRevision, remoteRevision, deletedAt) + 1;
          combinedMeta.modified[key] = selectedAt;
          delete combinedMeta.deleted[key];
        } else if (localItem && remoteItem && remoteChangedFromBase) {
          selected = remoteItem;
          selectedAt = Math.max(Date.now(), localRevision, remoteRevision, deletedAt) + 1;
          combinedMeta.modified[key] = selectedAt;
          delete combinedMeta.deleted[key];
        } else if (localItem && remoteItem) {
          if (localRevision >= remoteRevision) { selected = localItem; selectedAt = localRevision; }
          else { selected = remoteItem; selectedAt = remoteRevision; }
        } else if (localItem) { selected = localItem; selectedAt = localRevision; }
        else if (remoteItem) { selected = remoteItem; selectedAt = remoteRevision; }
        if (selected && deletedAt <= selectedAt) {
          const installments = collection === 'pagos' && localItem && remoteItem && mergeInstallments(localItem, remoteItem, baseItem);
          merged[collection].push(installments ? installments.chosen : selected);
        }
      });
    });
    return { data: normalizeData(merged), meta: combinedMeta, conflicts: collectConflicts(local, remote, localMeta, remoteMeta, baseInput) };
  }

  function payloadFor(data, syncMeta, conflictLog) {
    var payload = normalizeData(data);
    payload._ivory37_sync = cleanMeta(syncMeta);
    payload._ivory37_conflicts = cleanConflicts(conflictLog);
    return payload;
  }

  function saveConflicts(list) {
    var safe = cleanConflicts(list);
    writeJson(CONFLICT_KEY, safe);
    window.dispatchEvent(new CustomEvent('ivory37:sync-conflicts', { detail: clone(safe) }));
  }

  function conflictLogFrom(payload) { return cleanConflicts(payload && payload._ivory37_conflicts); }

  function applyMerged(result) {
    var current = normalizeData(readJson(LOCAL_KEY, {}));
    meta = cleanMeta(result.meta);
    snapshot = normalizeData(result.data);
    sharedBaseSnapshot = normalizeData(result.data);
    persistTracking();
    if (signature(current) !== signature(result.data)) {
      window.dispatchEvent(new CustomEvent('ivory37:cloud-data', { detail: clone(result.data) }));
    }
  }

  function closeChannel() {
    realtimeHealthy = false;
    if (channel && client) {
      try { client.removeChannel(channel); } catch (_) {}
    }
    channel = null;
  }

  function watchUser(userId) {
    closeChannel();
    if (!client || !userId || typeof client.channel !== 'function') return;
    channel = client.channel('ivory37-sync-' + userId)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'ivory37_sync', filter: 'user_id=eq.' + userId
      }, function () { scheduleSync(100, true, true); })
      .subscribe(function (status) {
        realtimeHealthy = status === 'SUBSCRIBED';
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('Realtime no disponible; se mantiene la comprobación periódica.');
      });
  }

  var remoteRowCache;
  async function fetchRemote(userId) {
    if (remoteRowCache && remoteRowCache.userId === userId && remoteRowCache.row && remoteRowCache.row.updated_at) {
      var probe = await client.from('ivory37_sync').select('revision,updated_at').eq('user_id', userId).maybeSingle();
      if (probe.error) throw probe.error;
      if (!probe.data) { remoteRowCache = undefined; return null; }
      if (probe.data.revision === remoteRowCache.row.revision && probe.data.updated_at === remoteRowCache.row.updated_at) return remoteRowCache.row;
    }
    var response = await client.from('ivory37_sync')
      .select('payload,revision,updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (response.error) throw response.error;
    remoteRowCache = { userId: userId, row: response.data };
    return response.data || null;
  }

  async function writeRemote(userId, row, mergedPayload) {
    if (!row) {
      var inserted = await client.from('ivory37_sync')
        .insert({ user_id: userId, payload: mergedPayload })
        .select('revision,updated_at')
        .maybeSingle();
      if (inserted.error) {
        if (inserted.error.code === '23505') return false;
        throw inserted.error;
      }
      remoteRowCache = inserted.data ? { userId: userId, row: { revision: inserted.data.revision, updated_at: inserted.data.updated_at, payload: mergedPayload } } : undefined;
      return true;
    }
    var updated = await client.from('ivory37_sync')
      .update({ payload: mergedPayload })
      .eq('user_id', userId)
      .eq('revision', row.revision)
      .select('revision,updated_at')
      .maybeSingle();
    if (updated.error) throw updated.error;
    remoteRowCache = updated.data ? { userId: userId, row: { revision: updated.data.revision, updated_at: updated.data.updated_at, payload: mergedPayload } } : undefined;
    return Boolean(updated.data);
  }

  function localChangedSince(value) {
    var latest = normalizeData(readJson(LOCAL_KEY, {}));
    trackLocalChanges(latest);
    return signature(latest) !== signature(value);
  }

  function assertSyncOwner(userId) {
    if (!session || !session.user || session.user.id !== userId) throw new Error('La cuenta ha cambiado durante la sincronización. Vuelve a intentarlo.');
    var owner = localStorage.getItem(OWNER_KEY);
    if (owner && owner !== userId) throw new Error('Estos datos locales pertenecen a otra cuenta. Vuelve a esa cuenta o usa un perfil separado para evitar mezclar datos.');
    // Fallar antes de enviar nada si no puede persistirse la vinculación.
    if (!owner) localStorage.setItem(OWNER_KEY, userId);
  }

  async function performSync(options) {
    if (localStorage.flush) await localStorage.flush();
    var quiet = Boolean(options && options.quiet);
    if (!client) return;
    var startingGeneration = authGeneration;
    var startingSession = session;
    var authResult = await client.auth.getSession();
    if (startingGeneration !== authGeneration || session !== startingSession) throw new Error('La sesión ha cambiado. Vuelve a iniciar la sincronización.');
    if (authResult.error) throw authResult.error;
    session = authResult.data && authResult.data.session;
    var user = session && session.user;
    showUser(user && user.email);
    if (!user) {
      showStatus('Sin sesión · los datos siguen guardándose en este dispositivo.', 'neutral');
      return;
    }

    assertSyncOwner(user.id);
    var sharedBase = sharedBaseSnapshot ? normalizeData(sharedBaseSnapshot) : normalizeData(snapshot || readJson(LOCAL_KEY, {}));
    var attemptConflicts = [];
    for (var attempt = 0; attempt < 5; attempt++) {
      var local = normalizeData(readJson(LOCAL_KEY, {}));
      trackLocalChanges(local);
      assertSyncOwner(user.id);
      var row = await fetchRemote(user.id);
      assertSyncOwner(user.id);
      // The user can save while the network request is in flight. Never apply
      // or upload the stale snapshot if local data changed during that wait.
      if (localChangedSince(local)) continue;
      var remotePayload = row && row.payload && typeof row.payload === 'object' ? row.payload : {};
      var remoteMeta = extractMeta(remotePayload);
      var merged = mergeData(local, remotePayload, meta, remoteMeta, sharedBase);
      var existingConflicts = removeNoopConflicts(mergeConflictLogs(readJson(CONFLICT_KEY, []), conflictLogFrom(remotePayload), attemptConflicts));
      var newConflicts = merged.conflicts.filter(function (item) { return !conflictAlreadyKnown(item, existingConflicts); });
      attemptConflicts = mergeConflictLogs(attemptConflicts, newConflicts);
      var conflictLog = mergeConflictLogs(existingConflicts, attemptConflicts);
      var mergedPayload = payloadFor(merged.data, merged.meta, conflictLog);
      var remoteSignature = payloadSignature(remotePayload || {});
      var mergedSignature = payloadSignature(mergedPayload);
      if (row && remoteSignature === mergedSignature) {
        saveConflicts(conflictLog);
        applyMerged(merged);
        if (localStorage.flush) await localStorage.flush();
        lastSuccess = Date.now();
        showSyncResult(conflictLog, quiet, false);
        return;
      }
      assertSyncOwner(user.id);
      var saved = await writeRemote(user.id, row, mergedPayload);
      assertSyncOwner(user.id);
      if (!saved) continue;
      // A save can also happen during the conditional cloud write. Retry the
      // merge with the newest local data before applying anything to the UI.
      if (localChangedSince(local)) continue;
      saveConflicts(conflictLog);
      applyMerged(merged);
      if (localStorage.flush) await localStorage.flush();
      lastSuccess = Date.now();
      showSyncResult(conflictLog, quiet, true);
      return;
    }
    throw new Error('Hay cambios simultáneos en otro dispositivo. Pulsa «Sincronizar ahora» de nuevo.');
  }

  function showSyncResult(conflictLog, quiet, changed) {
    var pending = conflictLog.filter(function (item) { return !item.resolved; }).length;
    if (pending) showStatus('Sincronizado · ' + pending + ' conflicto(s) por revisar', 'error');
    else if (!quiet || changed) showStatus('Sincronizado', 'ok');
    window.dispatchEvent(new CustomEvent('ivory37:sync-acknowledged'));
  }

  function syncNow(options) {
    var quiet = Boolean(options && options.quiet);
    var rerunIfBusy = Boolean(options && options.rerunIfBusy);
    if (!client || !session) {
      if (client && !quiet) showStatus('Inicia sesión para sincronizar. Los datos locales están guardados.', 'neutral');
      return Promise.resolve();
    }
    if (inFlight) {
      if (rerunIfBusy || !quiet) {
        rerun = true;
        if (!quiet) rerunQuiet = false;
      }
      return inFlight;
    }
    clearTimeout(syncTimer);
    if (!quiet) {
      setBusy(true);
      showStatus(navigator.onLine === false ? 'Sin conexión · los cambios quedan en cola local.' : 'Sincronizando…', 'busy');
    }
    inFlight = performSync({ quiet: quiet })
      .catch(function (error) {
        console.error('Sincronización IVORY37:', error);
        showStatus(navigator.onLine === false ? 'Sin conexión · cambios guardados localmente; se reintentarán al volver internet.' : 'No se pudo sincronizar: ' + (error.message || 'error de conexión'), 'error');
      })
      .finally(function () {
        inFlight = null;
        if (!quiet) setBusy(false);
        if (rerun) {
          var nextQuiet = rerunQuiet;
          rerun = false;
          rerunQuiet = true;
          scheduleSync(100, true, nextQuiet);
        }
      });
    return inFlight;
  }

  function scheduleSync(delay, rerunIfBusy, quiet) {
    if (!client || !session) return;
    if (inFlight) {
      if (rerunIfBusy) rerun = true;
      if (quiet === false) rerunQuiet = false;
      return;
    }
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { syncNow({ quiet: quiet !== false, rerunIfBusy: Boolean(rerunIfBusy) }); }, delay == null ? 700 : delay);
  }

  function queue(data) {
    if (!initialized || !data) return;
    var changed = !snapshot || signature(normalizeData(data)) !== signature(snapshot);
    trackLocalChanges(data);
    if (changed && session) showStatus(navigator.onLine === false ? 'Guardado aquí · pendiente de conexión' : 'Guardado aquí · pendiente de nube', 'neutral');
    scheduleSync(700, true, true);
  }

  function readCredentials() {
    var email = $('#cloud-email');
    var password = $('#cloud-password');
    var credentials = { email: email ? email.value.trim() : '', password: password ? password.value : '' };
    if (password) password.value = '';
    return credentials;
  }

  function validSignupPassword(value) {
    var password = String(value || '');
    var hasBackslash = password.indexOf(String.fromCharCode(92)) !== -1;
    return password.length >= 12 && /[a-z]/.test(password) && /[A-Z]/.test(password)
      && /[0-9]/.test(password) && (hasBackslash || /[!@#$%^&*()_+\-=\[\]{};':"\|<>?,.\/`~]/.test(password));
  }

  function friendlyAuthError(error) {
    var message = String(error && error.message || 'No se pudo completar la operación.');
    if (/invalid login credentials/i.test(message)) return 'Correo o contraseña incorrectos.';
    if (/email not confirmed/i.test(message)) return 'Confirma tu correo desde el mensaje de Supabase y vuelve a iniciar sesión.';
    if (/already registered|user already registered/i.test(message)) return 'Ese correo ya tiene una cuenta. Usa «Iniciar sesión». ';
    if (/password should|weak.password|password.*(characters|requirements)/i.test(message)) return 'Para crear o cambiar una contraseña: mínimo 12 caracteres con mayúsculas, minúsculas, números y símbolos.';
    if (/rate limit/i.test(message)) return 'Se alcanzó el límite temporal de correos. Inténtalo más tarde.';
    if (/email_address_not_authorized/i.test(message)) return 'Supabase solo permite enviar correos a miembros de tu organización con el servicio gratuito. Usa el correo de tu cuenta Supabase o configura SMTP.';
    if (/over_email_send_rate_limit/i.test(message)) return 'Se alcanzó el límite de correos de confirmación. Espera una hora antes de volver a intentarlo.';
    return message;
  }

  function bindButtons() {
    if (typeof location !== 'undefined' && location.hash && location.hash.indexOf('type=recovery') !== -1) {
      var recoveryInput = $('#cloud-recovery-token');
      if (recoveryInput) recoveryInput.value = location.href;
      history.replaceState(null, '', location.pathname + location.search + '#ajustes');
    }
    var reset = $('#cloud-reset');
    var update = $('#cloud-update-password');
    if (reset) reset.addEventListener('click', async function () {
      var email = $('#cloud-email').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showStatus('Escribe tu correo para recuperar la contraseña.', 'error'); return; }
      reset.disabled = true;
      try {
        var response = await client.auth.resetPasswordForEmail(email);
        if (response.error) throw response.error;
        showStatus('Si la cuenta existe, recibirás el correo de recuperación. Revisa también spam.', 'neutral');
      } catch (error) { showStatus(friendlyAuthError(error), 'error'); }
      finally { reset.disabled = false; }
    });
    if (update) update.addEventListener('click', async function () {
      var tokenField = $('#cloud-recovery-token'); var passwordField = $('#cloud-new-password');
      var token = tokenField.value.trim(); var password = passwordField.value; var email = $('#cloud-email').value.trim();
      tokenField.value = ''; passwordField.value = '';
      if (!validSignupPassword(password) || !email || !token) { showStatus('Indica tu correo, recuperación válida y nueva contraseña de 12 caracteres con mayúsculas, minúsculas, números y símbolos.', 'error'); return; }
      update.disabled = true; recoveringPassword = true;
      try {
        var verified;
        if (/^\d{6,10}$/.test(token)) verified = await client.auth.verifyOtp({ email: email, token: token, type: 'recovery' });
        else {
          var url = new URL(token); var params = new URLSearchParams(url.hash.slice(1));
          if (url.protocol !== 'https:' || params.get('type') !== 'recovery' || !params.get('access_token') || !params.get('refresh_token')) throw new Error('Pega la dirección final del enlace de recuperación, después de abrirlo.');
          verified = await client.auth.setSession({ access_token: params.get('access_token'), refresh_token: params.get('refresh_token') });
        }
        if (verified.error) throw verified.error;
        var identity = await client.auth.getUser();
        if (identity.error) throw identity.error;
        if (!identity.data.user || identity.data.user.email.toLowerCase() !== email.toLowerCase()) throw new Error('El enlace no corresponde al correo indicado.');
        var changed = await client.auth.updateUser({ password: password });
        if (changed.error) throw changed.error;
        showStatus('Contraseña cambiada. Inicia sesión con la nueva contraseña.', 'ok');
      } catch (error) { showStatus(friendlyAuthError(error), 'error'); }
      finally { password = ''; token = ''; await client.auth.signOut().catch(function () {}); session = null; closeChannel(); recoveringPassword = false; update.disabled = false; }
    });
    var signup = $('#cloud-signup');
    var login = $('#cloud-login');
    var logout = $('#cloud-logout');
    var sync = $('#cloud-now');
    if (signup) signup.addEventListener('click', async function () {
      var credentials = readCredentials();
      if (!credentials.email || !validSignupPassword(credentials.password)) { credentials.password = ''; showStatus('Escribe un correo válido y una contraseña de al menos 12 caracteres con mayúsculas, minúsculas, números y símbolos.', 'error'); return; }
      setBusy(true); showStatus('Creando la cuenta…', 'busy');
      try {
        var result = await client.auth.signUp({ email: credentials.email, password: credentials.password });
        if (result.error) throw result.error;
        var password = $('#cloud-password'); if (password) password.value = '';
        if (result.data && result.data.session) {
          session = result.data.session;
          showUser(session.user && session.user.email);
          watchUser(session.user && session.user.id);
          showStatus('Cuenta creada. Sincronizando tus datos…', 'ok');
          await syncNow();
        } else {
          showStatus('Cuenta creada. Abre el correo de confirmación y luego vuelve aquí para iniciar sesión.', 'ok');
        }
      } catch (error) { showStatus(friendlyAuthError(error), 'error'); }
      finally { credentials.password = ''; setBusy(false); }
    });
    if (login) login.addEventListener('click', async function () {
      var credentials = readCredentials();
      if (!credentials.email || !credentials.password) { showStatus('Escribe tu correo y contraseña.', 'error'); return; }
      setBusy(true); showStatus('Iniciando sesión…', 'busy');
      try {
        var result = await client.auth.signInWithPassword({ email: credentials.email, password: credentials.password });
        if (result.error) throw result.error;
        var password = $('#cloud-password'); if (password) password.value = '';
        session = result.data.session;
        showUser(session.user && session.user.email);
        watchUser(session.user && session.user.id);
        await syncNow();
      } catch (error) { showStatus(friendlyAuthError(error), 'error'); }
      finally { credentials.password = ''; setBusy(false); }
    });
    if (logout) logout.addEventListener('click', async function () {
      setBusy(true);
      try {
        var result = await client.auth.signOut();
        if (result.error) throw result.error;
        session = null; closeChannel(); showUser('');
        showStatus('Sesión cerrada. Los datos locales siguen en este dispositivo.', 'neutral');
      } catch (error) { showStatus(friendlyAuthError(error), 'error'); }
      finally { setBusy(false); }
    });
    if (sync) sync.addEventListener('click', function () { syncNow(); });
  }

  function init(initialData) {
    if (initialized) return;
    initialized = true;
    var storedConflicts = cleanConflicts(readJson(CONFLICT_KEY, []));
    var usefulConflicts = removeNoopConflicts(storedConflicts);
    if (usefulConflicts.length !== storedConflicts.length) saveConflicts(usefulConflicts);
    meta = cleanMeta(readJson(META_KEY, {}));
    snapshot = normalizeData(readJson(SNAPSHOT_KEY, initialData || readJson(LOCAL_KEY, {})));
    sharedBaseSnapshot = normalizeData(readJson(SHARED_BASE_KEY, snapshot));
    if (!readJson(SNAPSHOT_KEY, null)) { snapshot = normalizeData(initialData || {}); persistTracking(); }
    if (!config.d1Url && (!config.url || !config.publishableKey || !window.supabase || !window.supabase.createClient)) {
      showUser(''); showStatus('La sincronización no está configurada. Esta app seguirá guardando en local.', 'error');
      return;
    }
    client = config.d1Url ? window.IvoryD1.createClient(config.d1Url, 'laboral') : window.supabase.createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    if (config.d1Url) {
      $('#cloud-password-help').textContent = 'Usa el código del dispositivo generado al migrar la cuenta.';
      $('#cloud-password').placeholder = 'Código de acceso a D1';
      $('#cloud-password').previousElementSibling.textContent = 'Código de acceso';
      $('#cloud-signup').hidden = true;
      $('#cloud-reset').closest('details').hidden = true;
    }
    bindButtons();
    showUser('');
    showStatus('Preparando la sincronización segura…', 'busy');
    client.auth.onAuthStateChange(function (event, nextSession) {
      authGeneration += 1;
      if (recoveringPassword) { session = null; closeChannel(); return; }
      session = nextSession;
      var user = session && session.user;
      showUser(user && user.email);
      if (user) {
        watchUser(user.id);
        setTimeout(function () { syncNow(); }, 0);
      } else {
        closeChannel();
        showStatus('Sin sesión · los datos siguen guardándose en este dispositivo.', 'neutral');
      }
    });
    var initialGeneration = authGeneration;
    client.auth.getSession().then(function (result) {
      if (initialGeneration !== authGeneration) return;
      if (result.error) throw result.error;
      session = result.data && result.data.session;
      var user = session && session.user;
      showUser(user && user.email);
      if (user) { watchUser(user.id); syncNow(); }
      else showStatus('Inicia sesión o crea una cuenta para compartir tus datos.', 'neutral');
    }).catch(function (error) {
      console.warn('No se pudo recuperar la sesión de Supabase:', error);
      showStatus('Sin conexión o sesión no disponible. Los datos locales están guardados.', 'neutral');
    });
    pollTimer = setInterval(function () {
      if (session && navigator.onLine !== false && (!realtimeHealthy || Date.now() - lastSuccess > 300000)) syncNow({ quiet: true });
    }, 30000);
    window.addEventListener('online', function () { if (session) syncNow({ quiet: true }); });
    window.addEventListener('focus', function () { if (session && Date.now() - lastSuccess > 5000) syncNow({ quiet: true }); });
  }

  function resolveConflict(id, restoreAlternate) {
    var conflicts = cleanConflicts(readJson(CONFLICT_KEY, []));
    var conflict = conflicts.find(function (item) { return item.id === String(id); });
    if (!conflict || conflict.resolved) return false;
    var data = normalizeData(readJson(LOCAL_KEY, {}));
    if (restoreAlternate) {
      var rows = data[conflict.collection] || [];
      var index = rows.findIndex(function (item) { return conflict.collection === 'ausencias' ? String(item.fecha) === conflict.itemId : String(item.id) === conflict.itemId; });
      const custom = typeof restoreAlternate === 'object';
      if (custom && (conflict.collection !== 'jornadas' || index < 0 || !sameBusinessRecord(rows[index], conflict.chosen))) return false;
      if (conflict.collection === 'pagos' && index >= 0 && !sameBusinessRecord(rows[index], conflict.chosen)) return false;
      if (index >= 0) rows[index] = clone(custom ? restoreAlternate : conflict.alternate);
      else rows.push(clone(conflict.alternate));
      data[conflict.collection] = rows;
      writeJson(LOCAL_KEY, data);
    }
    conflict.resolved = true;
    conflict.resolution = restoreAlternate ? 'restored' : 'kept';
    saveConflicts(conflicts);
    if (restoreAlternate) window.dispatchEvent(new CustomEvent('ivory37:cloud-data', { detail: clone(normalizeData(data)) }));
    scheduleSync(100, true, true);
    return true;
  }

  function jornadaSyncStatus(record) {
    if (!session || !session.user || localStorage.getItem(OWNER_KEY) !== session.user.id) return 'Guardada en este dispositivo';
    const acknowledged = sharedBaseSnapshot && sharedBaseSnapshot.jornadas.find(row => String(row.id) === String(record.id));
    return lastSuccess && acknowledged && sameBusinessRecord(acknowledged, record) ? 'Sincronizada' : 'Pendiente de sincronizar';
  }

  window.IVORY37CloudSync = { jornadaSyncStatus: jornadaSyncStatus, init: init, queue: queue, syncNow: syncNow, getConflicts: function () { return cleanConflicts(readJson(CONFLICT_KEY, [])); }, resolveConflict: resolveConflict };
  window.addEventListener('ivory37:cloud-data', function (event) {
    if (!event.detail) return;
    var current = normalizeData(event.detail);
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(current)); }
    catch (error) { console.error('No se pudo guardar la copia local sincronizada:', error); }
  });
})();
