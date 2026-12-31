/* Remembers the last opened audio file in this browser (IndexedDB), shared by the editor and the Sync tester.
   Nothing is uploaded. Public domain (Unlicense). Browser global `AudioStore`. */
const AudioStore = (() => {
  const run = (mode, fn) => new Promise((res, rej) => {
    const o = indexedDB.open('romanlrc', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('audio');
    o.onerror = () => rej(o.error);
    o.onsuccess = () => {
      const db = o.result, tx = db.transaction('audio', mode), r = fn(tx.objectStore('audio'));
      tx.oncomplete = () => { db.close(); res(r.result); };
      tx.onabort = () => { db.close(); rej(tx.error); };
    };
  });
  return {
    /* Each resolves to false/null instead of failing (private window, full disk): remembering is only a convenience. */
    save: file => run('readwrite', s => s.put({ file, name: file.name }, 'last')).then(() => true, () => false),
    load: () => run('readonly', s => s.get('last')).then(r => r || null, () => null),
    clear: () => run('readwrite', s => s.delete('last')).then(() => true, () => false),
  };
})();
