/* =========================================================
   التخزين: IndexedDB مع رجوع تلقائي لـ localStorage
   كل البيانات على الجهاز نفسه. مفيش أي اتصال بالنت.
   ========================================================= */
(function () {
  "use strict";

  var DB_NAME = "repair_intake";
  var DB_VERSION = 1;
  var STORE = "devices";
  var META = "meta";
  var LS_KEY = "repair_intake_v1";

  var backend = null;
  var readyPromise = null;

  /* ---------------- localStorage backend ---------------- */
  function makeLsBackend() {
    function readAll() {
      var obj = null;
      try { obj = JSON.parse(localStorage.getItem(LS_KEY) || "null"); } catch (e) { obj = null; }
      if (!obj || typeof obj !== "object") obj = {};
      if (!Array.isArray(obj.devices)) obj.devices = [];
      if (!obj.meta || typeof obj.meta !== "object") obj.meta = {};
      return obj;
    }
    function writeAll(obj) { localStorage.setItem(LS_KEY, JSON.stringify(obj)); }

    return {
      kind: "ls",
      getAll: function () { return Promise.resolve(readAll().devices.slice()); },
      put: function (rec) {
        var obj = readAll(), found = false;
        for (var i = 0; i < obj.devices.length; i++) {
          if (obj.devices[i].id === rec.id) { obj.devices[i] = rec; found = true; break; }
        }
        if (!found) obj.devices.push(rec);
        writeAll(obj);
        return Promise.resolve(rec);
      },
      remove: function (id) {
        var obj = readAll();
        obj.devices = obj.devices.filter(function (r) { return r.id !== id; });
        writeAll(obj);
        return Promise.resolve(true);
      },
      getMeta: function (k) { return Promise.resolve(readAll().meta[k]); },
      setMeta: function (k, v) {
        var obj = readAll();
        obj.meta[k] = v;
        writeAll(obj);
        return Promise.resolve(v);
      }
    };
  }

  /* ---------------- IndexedDB backend ---------------- */
  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error("no-idb")); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          var s = db.createObjectStore(STORE, { keyPath: "id" });
          s.createIndex("code", "code", { unique: false });
          s.createIndex("status", "status", { unique: false });
          s.createIndex("createdAt", "createdAt", { unique: false });
        }
        if (!db.objectStoreNames.contains(META)) {
          db.createObjectStore(META, { keyPath: "k" });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("idb-open-failed")); };
      req.onblocked = function () { reject(new Error("idb-blocked")); };
      setTimeout(function () { reject(new Error("idb-timeout")); }, 4000);
    });
  }

  function os(db, store, mode) {
    return db.transaction(store, mode).objectStore(store);
  }
  function reqP(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("idb-req-failed")); };
    });
  }

  function makeIdbBackend(db) {
    return {
      kind: "idb",
      getAll: function () {
        return reqP(os(db, STORE, "readonly").getAll()).then(function (rows) {
          return (rows || []).slice();
        });
      },
      put: function (rec) {
        return reqP(os(db, STORE, "readwrite").put(rec)).then(function () { return rec; });
      },
      remove: function (id) {
        return reqP(os(db, STORE, "readwrite").delete(id)).then(function () { return true; });
      },
      getMeta: function (k) {
        return reqP(os(db, META, "readonly").get(k)).then(function (row) {
          return row ? row.v : undefined;
        });
      },
      setMeta: function (k, v) {
        return reqP(os(db, META, "readwrite").put({ k: k, v: v })).then(function () { return v; });
      }
    };
  }

  /* ---------------- init ---------------- */
  function init() {
    if (readyPromise) return readyPromise;
    readyPromise = idbOpen()
      .then(function (db) {
        backend = makeIdbBackend(db);
        // اختبار كتابة حقيقي: بعض المتصفحات تفتح القاعدة لكن ترفض الكتابة
        return backend.setMeta("_probe", Date.now()).then(function () { return backend; });
      })
      .catch(function () {
        backend = makeLsBackend();
        return backend;
      });
    return readyPromise;
  }

  // الرقم التالي = أكبر رقم موجود فعلاً (أو العدّاد المحفوظ) + 1
  function nextSeq() {
    return init().then(function (b) {
      return Promise.all([b.getAll(), b.getMeta("seq")]).then(function (res) {
        var rows = res[0], stored = Number(res[1]) || 0, max = 0;
        for (var i = 0; i < rows.length; i++) {
          if (Number(rows[i].seq) > max) max = Number(rows[i].seq);
        }
        var next = Math.max(max, stored) + 1;
        return b.setMeta("seq", next).then(function () { return next; });
      });
    });
  }

  window.Store = {
    init: init,
    kind: function () { return backend ? backend.kind : null; },
    getAll: function () { return init().then(function (b) { return b.getAll(); }); },
    put: function (rec) { return init().then(function (b) { return b.put(rec); }); },
    remove: function (id) { return init().then(function (b) { return b.remove(id); }); },
    nextSeq: nextSeq
  };
})();
