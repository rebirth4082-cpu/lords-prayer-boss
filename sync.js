/* =====================================================================
 *  sync.js — 「유혹·악의 벽 물리치기」 동기화 계층
 *
 *  · 데모 모드(기본값, 설정 필요 없음)
 *      같은 브라우저(같은 주소)에서 열린 호스트 탭 ↔ 플레이어 탭이
 *      BroadcastChannel 로 실시간 연결돼요. (localStorage는 새로고침 대비 백업)
 *  · 실시간 Firebase 모드
 *      Host Settings 창에 databaseURL 을 넣거나 firebase-config.js 에 적으면 켜져요.
 *      충돌 없는 구조:
 *        - 플레이어는 자기 칸(/rooms/{roomCode}/players/{playerId})에만 쓴다
 *          (name, icon, score, hits, lastActive)
 *        - 호스트는 전체 피해량·순위를 모아 /rooms/{roomCode}/state 에 쓴다
 *          (phase, bossHp, bossMaxHp, timeLeft, phaseIdx, startedAt ...)
 * ===================================================================== */
(function (global) {
  'use strict';

  var LS_URL_KEY = 'lpb_firebase_url';
  var BC_PREFIX = 'lpb_chan_';
  var LS_ROOM_PREFIX = 'lpb_room_';
  var FB_SDK_BASE = 'https://www.gstatic.com/firebasejs/10.12.5/';

  function safeGet(key) { try { return global.localStorage.getItem(key); } catch (e) { return null; } }
  function safeSet(key, val) { try { global.localStorage.setItem(key, val); return true; } catch (e) { return false; } }
  function safeRemove(key) { try { global.localStorage.removeItem(key); } catch (e) { /* noop */ } }
  function safeJSON(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  var Sync = {};
  Sync.FB_SDK_BASE = FB_SDK_BASE;

  /* ---------------- 공용 도우미 ---------------- */
  Sync.normalizeRoom = function (code) {
    return String(code == null ? '' : code).replace(/[^0-9]/g, '').slice(0, 4);
  };
  Sync.newRoomCode = function () {
    return String(1000 + Math.floor(Math.random() * 9000));
  };
  Sync.newPlayerId = function () {
    return 'p' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
  };
  Sync.isValidDbUrl = function (url) {
    url = String(url || '').trim();
    if (!url) return false;
    try {
      var u = new URL(url);
      return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname;
    } catch (e) { return false; }
  };
  // Host Settings 창에 넣은 주소 → firebase-config.js 순서로 사용
  // ("데모 모드로 되돌리기"를 누르면 파일 설정이 있어도 데모 모드로 동작)
  Sync.getSavedFirebaseUrl = function () {
    if (safeGet('lpb_force_demo') === '1') return '';
    var saved = String(safeGet(LS_URL_KEY) || '').trim();
    if (saved) return saved;
    var cfg = global.LPB_FIREBASE_CONFIG && global.LPB_FIREBASE_CONFIG.databaseURL;
    return typeof cfg === 'string' ? cfg.trim() : '';
  };
  Sync.saveFirebaseUrl = function (url) {
    url = String(url || '').trim();
    safeRemove('lpb_force_demo');
    if (url) safeSet(LS_URL_KEY, url); else safeRemove(LS_URL_KEY);
  };
  Sync.clearFirebaseUrl = function () {
    safeRemove(LS_URL_KEY);
    safeSet('lpb_force_demo', '1');
  };
  Sync.stateKey = function (room) { return LS_ROOM_PREFIX + room + '_state'; };
  Sync.playerKey = function (room, id) { return LS_ROOM_PREFIX + room + '_pl_' + id; };

  /* =====================================================================
   *  데모 모드 — Host
   * ===================================================================== */
  function LocalHost(room) {
    this.mode = 'demo';
    this.room = room;
    this.players = {};
    this.lastState = null;
    this.lastError = null;
    this._onPlayers = null;
    this._bc = null;
    var self = this;
    if (typeof global.BroadcastChannel === 'function') {
      try { this._bc = new global.BroadcastChannel(BC_PREFIX + room); } catch (e) { this._bc = null; }
    }
    if (this._bc) {
      this._bc.onmessage = function (ev) { self._handle(ev.data); };
    }
    // BroadcastChannel 이 없는 아주 오래된 브라우저용 보조 채널
    this._storageHandler = function (ev) {
      if (!ev || !ev.key) return;
      var pfx = LS_ROOM_PREFIX + room + '_pl_';
      if (ev.key.indexOf(pfx) === 0 && ev.newValue) {
        var p = safeJSON(ev.newValue);
        if (p && p.id) self._mergePlayer(p);
      }
    };
    global.addEventListener('storage', this._storageHandler);
  }

  LocalHost.prototype.init = function () {
    var self = this;
    var st = safeJSON(safeGet(Sync.stateKey(this.room)));
    if (st && typeof st === 'object') this.lastState = st;
    // 같은 브라우저에서 새로고침해도 명단이 이어지게
    var prefix = LS_ROOM_PREFIX + this.room + '_pl_';
    var now = Date.now();
    try {
      for (var i = 0; i < global.localStorage.length; i++) {
        var k = global.localStorage.key(i);
        if (k && k.indexOf(prefix) === 0) {
          var p = safeJSON(safeGet(k));
          if (p && p.id && now - (Number(p.lastActive) || 0) < 4 * 3600 * 1000) {
            this.players[p.id] = {
              id: p.id, name: p.name || '친구', icon: p.icon || 'shield',
              score: Number(p.score) || 0, hits: Number(p.hits) || 0,
              lastActive: Number(p.lastActive) || 0
            };
          }
        }
      }
    } catch (e) { /* noop */ }
    // 열려 있는 플레이어 탭들에게 자기 기록을 다시 알려 달라고 요청
    this._post({ t: 'ask' });
    if (this._onPlayers) this._onPlayers(this.getPlayers());
    return Promise.resolve(self);
  };
  LocalHost.prototype._post = function (msg) {
    if (this._bc) { try { this._bc.postMessage(msg); } catch (e) { /* noop */ } }
  };
  LocalHost.prototype._mergePlayer = function (p) {
    var prev = this.players[p.id];
    if (prev && (Number(p.lastActive) || 0) < (Number(prev.lastActive) || 0) && (p.roundId == null || p.roundId === prev.roundId)) {
      return; // 더 오래된 소식은 무시
    }
    this.players[p.id] = {
      id: p.id, name: p.name || '친구', icon: p.icon || 'shield',
      score: Number(p.score) || 0, hits: Number(p.hits) || 0,
      lastActive: Number(p.lastActive) || 0
    };
    // localStorage 는 새로고침 대비 백업
    safeSet(Sync.playerKey(this.room, p.id), JSON.stringify(p));
    if (this._onPlayers) this._onPlayers(this.getPlayers());
  };
  LocalHost.prototype._handle = function (msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'player' && msg.p && msg.p.id) {
      this._mergePlayer(msg.p);
    } else if (msg.t === 'hello') {
      this._broadcastState();
    }
  };
  LocalHost.prototype._broadcastState = function () {
    if (this.lastState) this._post({ t: 'state', s: this.lastState });
  };
  LocalHost.prototype.onPlayers = function (cb) { this._onPlayers = cb; };
  LocalHost.prototype.getPlayers = function () {
    var out = [];
    for (var k in this.players) {
      if (Object.prototype.hasOwnProperty.call(this.players, k)) out.push(this.players[k]);
    }
    return out;
  };
  LocalHost.prototype.loadedState = function () { return this.lastState; };
  LocalHost.prototype.saveState = function (state) {
    this.lastState = state;
    safeSet(Sync.stateKey(this.room), JSON.stringify(state));
    this._post({ t: 'state', s: state });
  };
  LocalHost.prototype.rebroadcastState = function () { this._broadcastState(); };
  LocalHost.prototype.clearRoom = function () {
    try {
      var prefix = LS_ROOM_PREFIX + this.room + '_pl_';
      var keys = [];
      for (var i = 0; i < global.localStorage.length; i++) {
        var k = global.localStorage.key(i);
        if (k && k.indexOf(prefix) === 0) keys.push(k);
      }
      keys.forEach(safeRemove);
    } catch (e) { /* noop */ }
    this.players = {};
    if (this._onPlayers) this._onPlayers([]);
    return Promise.resolve();
  };
  LocalHost.prototype.close = function () {
    if (this._bc) { try { this._bc.close(); } catch (e) { /* noop */ } this._bc = null; }
    if (this._storageHandler) global.removeEventListener('storage', this._storageHandler);
  };

  /* =====================================================================
   *  데모 모드 — Player
   * ===================================================================== */
  function LocalPlayer(room) {
    this.mode = 'demo';
    this.room = room;
    this.player = null;
    this.roundId = null;
    this.lastError = null;
    this._state = null;
    this._stateCb = null;
    this._bc = null;
    this._flushTimer = null;
    var self = this;
    if (typeof global.BroadcastChannel === 'function') {
      try { this._bc = new global.BroadcastChannel(BC_PREFIX + room); } catch (e) { this._bc = null; }
      if (this._bc) this._bc.onmessage = function (ev) { self._handle(ev.data); };
    }
    global.addEventListener('storage', function (ev) {
      if (ev && ev.key === Sync.stateKey(self.room) && ev.newValue) {
        var s = safeJSON(ev.newValue);
        if (s) self._setState(s);
      }
    });
  }
  LocalPlayer.prototype.init = function () {
    var s = safeJSON(safeGet(Sync.stateKey(this.room)));
    if (s) this._state = s;
    return Promise.resolve(this);
  };
  LocalPlayer.prototype.onState = function (cb) {
    this._stateCb = cb;
    if (this._state && cb) cb(this._state);
  };
  LocalPlayer.prototype.getState = function () { return this._state; };
  LocalPlayer.prototype._setState = function (s) {
    this._state = s;
    if (this._stateCb) this._stateCb(s);
  };
  LocalPlayer.prototype._post = function (msg) {
    if (this._bc) { try { this._bc.postMessage(msg); } catch (e) { /* noop */ } }
  };
  LocalPlayer.prototype._handle = function (msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'state' && msg.s) this._setState(msg.s);
    else if (msg.t === 'ask') { if (this.player) this._flushNow(); }
  };
  LocalPlayer.prototype.join = function (info) {
    var id = info.id || Sync.newPlayerId();
    var existing = safeJSON(safeGet(Sync.playerKey(this.room, id)));
    var roundId = info.roundId == null ? null : info.roundId;
    // 같은 라운드에서 새로고침한 경우엔 점수를 이어 받아요
    var keep = !!(existing && roundId != null && existing.roundId === roundId);
    this.roundId = roundId;
    this.player = {
      id: id,
      name: info.name,
      icon: info.icon,
      score: keep ? (Number(existing.score) || 0) : 0,
      hits: keep ? (Number(existing.hits) || 0) : 0,
      roundId: roundId,
      lastActive: Date.now()
    };
    this._flushNow();
    this._post({ t: 'hello', id: id });
    return Promise.resolve(this.player);
  };
  LocalPlayer.prototype._flushNow = function () {
    if (!this.player) return;
    this.player.lastActive = Date.now();
    var rec = {
      id: this.player.id, name: this.player.name, icon: this.player.icon,
      score: this.player.score, hits: this.player.hits,
      roundId: this.player.roundId, lastActive: this.player.lastActive
    };
    safeSet(Sync.playerKey(this.room, rec.id), JSON.stringify(rec));
    this._post({ t: 'player', p: rec });
  };
  LocalPlayer.prototype._scheduleFlush = function () {
    var self = this;
    if (this._flushTimer) return;
    this._flushTimer = setTimeout(function () {
      self._flushTimer = null;
      self._flushNow();
    }, 90);
  };
  LocalPlayer.prototype.attack = function (amount) {
    if (!this.player) return null;
    this.player.score += Math.max(0, Number(amount) || 0);
    this.player.hits += 1;
    this._scheduleFlush();
    return { score: this.player.score, hits: this.player.hits };
  };
  LocalPlayer.prototype.resetScore = function (roundId) {
    if (!this.player) return;
    this.player.score = 0;
    this.player.hits = 0;
    if (roundId != null) { this.player.roundId = roundId; this.roundId = roundId; }
    if (this._flushTimer) { clearTimeout(this._flushTimer); this._flushTimer = null; }
    this._flushNow();
  };
  LocalPlayer.prototype.updateIdentity = function (name, icon) {
    if (!this.player) return;
    this.player.name = name; this.player.icon = icon;
    this._flushNow();
  };
  LocalPlayer.prototype.close = function () {
    if (this._flushTimer) { clearTimeout(this._flushTimer); this._flushTimer = null; }
    if (this._bc) { try { this._bc.close(); } catch (e) { /* noop */ } this._bc = null; }
  };

  /* =====================================================================
   *  실시간 Firebase 모드
   * ===================================================================== */
  var _fbSdkPromise = null;
  function loadFirebaseSDK() {
    if (!_fbSdkPromise) {
      _fbSdkPromise = Promise.all([
        import(FB_SDK_BASE + 'firebase-app.js'),
        import(FB_SDK_BASE + 'firebase-database.js')
      ]).then(function (mods) {
        return { app: mods[0], db: mods[1] };
      }).catch(function (err) {
        _fbSdkPromise = null;
        throw err;
      });
    }
    return _fbSdkPromise;
  }
  function makeAppName(room, role) {
    return 'lpb-' + role + '-' + room + '-' + Date.now().toString(36) + Math.floor(Math.random() * 999);
  }

  function FirebaseHost(room, dbUrl) {
    this.mode = 'firebase';
    this.room = room;
    this.dbUrl = dbUrl;
    this.players = {};
    this.lastState = null;
    this.lastError = null;
    this.onError = null;
    this._onPlayers = null;
    this._sdk = null;
    this._db = null;
    this._app = null;
  }
  FirebaseHost.prototype.init = function () {
    var self = this;
    return loadFirebaseSDK().then(function (sdk) {
      self._sdk = sdk;
      self._app = sdk.app.initializeApp({ databaseURL: self.dbUrl }, makeAppName(self.room, 'host'));
      self._db = sdk.db.getDatabase(self._app);
      var playersRef = sdk.db.ref(self._db, 'rooms/' + self.room + '/players');
      self._playersRef = playersRef;
      self._unsubPlayers = sdk.db.onValue(playersRef, function (snap) {
        var val = snap.val() || {};
        self.players = {};
        Object.keys(val).forEach(function (id) {
          var p = val[id] || {};
          self.players[id] = {
            id: id, name: p.name || '친구', icon: p.icon || 'shield',
            score: Number(p.score) || 0, hits: Number(p.hits) || 0,
            lastActive: Number(p.lastActive) || 0
          };
        });
        if (self._onPlayers) self._onPlayers(self.getPlayers());
      }, function (err) {
        self.lastError = err;
        if (self.onError) self.onError(err);
      });
      return sdk.db.get(sdk.db.ref(self._db, 'rooms/' + self.room + '/state')).then(function (snap) {
        self.lastState = snap.val() || null;
        return self;
      }).catch(function () { return self; });
    });
  };
  FirebaseHost.prototype.onPlayers = function (cb) { this._onPlayers = cb; };
  FirebaseHost.prototype.getPlayers = function () {
    var out = [];
    for (var k in this.players) {
      if (Object.prototype.hasOwnProperty.call(this.players, k)) out.push(this.players[k]);
    }
    return out;
  };
  FirebaseHost.prototype.loadedState = function () { return this.lastState; };
  FirebaseHost.prototype.saveState = function (state) {
    var self = this;
    this.lastState = state;
    if (!this._db) return;
    this._sdk.db.set(this._sdk.db.ref(this._db, 'rooms/' + this.room + '/state'), state)
      .catch(function (err) {
        self.lastError = err;
        if (self.onError) self.onError(err);
      });
  };
  FirebaseHost.prototype.rebroadcastState = function () { /* onValue 가 알아서 전달해요 */ };
  FirebaseHost.prototype.clearRoom = function () {
    var self = this;
    if (!this._db) return Promise.resolve();
    this.players = {};
    if (this._onPlayers) this._onPlayers([]);
    return Promise.all([
      this._sdk.db.remove(this._sdk.db.ref(this._db, 'rooms/' + this.room + '/players')),
      this._sdk.db.remove(this._sdk.db.ref(this._db, 'rooms/' + this.room + '/state'))
    ]).catch(function (err) { self.lastError = err; });
  };
  FirebaseHost.prototype.close = function () {
    try {
      if (this._sdk && this._playersRef) this._sdk.db.off(this._playersRef);
      if (this._sdk && this._app) this._sdk.app.deleteApp(this._app);
    } catch (e) { /* noop */ }
  };

  function FirebasePlayer(room, dbUrl) {
    this.mode = 'firebase';
    this.room = room;
    this.dbUrl = dbUrl;
    this.player = null;
    this.lastError = null;
    this._state = null;
    this._stateCb = null;
    this._flushTimer = null;
    this._sdk = null;
    this._db = null;
    this._app = null;
    this._myRef = null;
    this._stateRef = null;
  }
  FirebasePlayer.prototype.init = function () {
    var self = this;
    return loadFirebaseSDK().then(function (sdk) {
      self._sdk = sdk;
      self._app = sdk.app.initializeApp({ databaseURL: self.dbUrl }, makeAppName(self.room, 'player'));
      self._db = sdk.db.getDatabase(self._app);
      self._stateRef = sdk.db.ref(self._db, 'rooms/' + self.room + '/state');
      self._unsubState = sdk.db.onValue(self._stateRef, function (snap) {
        var s = snap.val();
        if (s) { self._state = s; if (self._stateCb) self._stateCb(s); }
      }, function (err) {
        self.lastError = err;
      });
      return self;
    });
  };
  FirebasePlayer.prototype.onState = function (cb) {
    this._stateCb = cb;
    if (this._state && cb) cb(this._state);
  };
  FirebasePlayer.prototype.getState = function () { return this._state; };
  FirebasePlayer.prototype.join = function (info) {
    var self = this;
    var sdk = this._sdk;
    var id = info.id || Sync.newPlayerId();
    var ref = sdk.db.ref(this._db, 'rooms/' + this.room + '/players/' + id);
    this._myRef = ref;
    return sdk.db.get(ref).then(function (snap) {
      var ex = snap.exists() ? snap.val() : null;
      var score = ex ? (Number(ex.score) || 0) : 0;
      var hits = ex ? (Number(ex.hits) || 0) : 0;
      self.player = { id: id, name: info.name, icon: info.icon, score: score, hits: hits };
      return sdk.db.set(ref, {
        name: info.name, icon: info.icon, score: score, hits: hits, lastActive: Date.now()
      }).then(function () { return self.player; });
    });
  };
  FirebasePlayer.prototype._flushNow = function () {
    if (!this.player || !this._myRef) return;
    var self = this;
    this._sdk.db.update(this._myRef, {
      score: this.player.score,
      hits: this.player.hits,
      lastActive: Date.now()
    }).catch(function (err) { self.lastError = err; });
  };
  FirebasePlayer.prototype._scheduleFlush = function () {
    var self = this;
    if (this._flushTimer) return;
    this._flushTimer = setTimeout(function () {
      self._flushTimer = null;
      self._flushNow();
    }, 90);
  };
  FirebasePlayer.prototype.attack = function (amount) {
    if (!this.player) return null;
    this.player.score += Math.max(0, Number(amount) || 0);
    this.player.hits += 1;
    this._scheduleFlush();
    return { score: this.player.score, hits: this.player.hits };
  };
  FirebasePlayer.prototype.resetScore = function () {
    if (!this.player) return;
    this.player.score = 0;
    this.player.hits = 0;
    if (this._flushTimer) { clearTimeout(this._flushTimer); this._flushTimer = null; }
    this._flushNow();
  };
  FirebasePlayer.prototype.close = function () {
    if (this._flushTimer) { clearTimeout(this._flushTimer); this._flushTimer = null; }
    try {
      if (this._sdk && this._stateRef) this._sdk.db.off(this._stateRef);
    } catch (e) { /* noop */ }
  };

  /* =====================================================================
   *  팩토리
   * ===================================================================== */
  Sync.host = function (opts) {
    opts = opts || {};
    var room = Sync.normalizeRoom(opts.room);
    var dbUrl = opts.databaseURL != null ? String(opts.databaseURL || '').trim() : Sync.getSavedFirebaseUrl();
    if (dbUrl && Sync.isValidDbUrl(dbUrl)) {
      var fh = new FirebaseHost(room, dbUrl);
      return fh.init().then(function () { return fh; }).catch(function (err) {
        err.lpbFirebase = true;
        throw err;
      });
    }
    var lh = new LocalHost(room);
    return lh.init().then(function () { return lh; });
  };

  Sync.player = function (opts) {
    opts = opts || {};
    var room = Sync.normalizeRoom(opts.room);
    var dbUrl = opts.databaseURL != null ? String(opts.databaseURL || '').trim() : Sync.getSavedFirebaseUrl();
    if (dbUrl && Sync.isValidDbUrl(dbUrl)) {
      var fp = new FirebasePlayer(room, dbUrl);
      return fp.init().then(function () { return fp; }).catch(function (err) {
        err.lpbFirebase = true;
        throw err;
      });
    }
    var lp = new LocalPlayer(room);
    return lp.init().then(function () { return lp; });
  };

  Sync.createHost = Sync.host;
  Sync.createPlayer = Sync.player;

  global.LPBSync = Sync;

})(typeof window !== 'undefined' ? window : this);
