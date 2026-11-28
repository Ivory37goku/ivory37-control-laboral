(function (root) {
  'use strict';

  function open(key, storage, indexedDB) {
    const migrated = key + '_indexeddb';
    const revisionKey = key + '_revision';
    if (!indexedDB) return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('control-laboral', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('IndexedDB bloqueado por otra pestaña.'));
      request.onsuccess = () => resolve(request.result);
    }).then((database) => new Promise((resolve, reject) => {
      database.onversionchange = () => database.close();
      const transaction = database.transaction('snapshots', 'readonly');
      const request = transaction.objectStore('snapshots').get(key);
      transaction.onabort = () => reject(transaction.error);
      transaction.oncomplete = () => {
        let latest = request.result ?? null;
        let revision;
        function write(raw) {
          if (raw === latest && storage.getItem(migrated) === '1' && storage.getItem(key) === null) return;
          // El registro local permite recuperar una escritura interrumpida al cerrar la app.
          if (storage.getItem(revisionKey) !== revision) throw new Error('Los datos cambiaron en otra pestaña. Vuelve a abrir la aplicación.');
          const nextRevision = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
          storage.setItem(revisionKey, nextRevision);
          revision = nextRevision;
          storage.setItem(key, raw);
          latest = raw;
          try {
            const writeTransaction = database.transaction('snapshots', 'readwrite');
            const store = writeTransaction.objectStore('snapshots');
            const pending = store.get(key);
            let saved;
            pending.onsuccess = () => {
              saved = storage.getItem(key);
              if (saved !== null) store.put(saved, key);
            };
            writeTransaction.oncomplete = () => {
              if (saved === null || saved === undefined) return;
              try {
                storage.setItem(migrated, '1');
                if (storage.getItem(key) === saved) storage.removeItem(key);
              } catch (error) { console.warn('Se conservó la copia de recuperación.', error); }
            };
            writeTransaction.onabort = () => console.warn('El guardado se recuperará desde la copia local.', writeTransaction.error);
          } catch (error) { console.warn('Se guardó la copia local de recuperación.', error); }
        }
        try {
          revision = storage.getItem(revisionKey);
          const legacy = storage.getItem(key);
          if (legacy !== null) latest = legacy;
          if (latest === null && storage.getItem(migrated) === '1') throw new Error('Falta la copia de IndexedDB.');
          resolve({ read: () => latest, write });
        } catch (error) {
          database.close();
          reject(error);
        }
      };
    }));
  }

  root.IVORY37AppStorage = { open };
})(window);
