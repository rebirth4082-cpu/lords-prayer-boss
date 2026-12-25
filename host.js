/* =====================================================================
 *  host.js — 진행자(프로젝터) 화면 로직
 *  로비(QR·방 코드·명단) → 전투(먹구름 벽 보스전) → 결과(MVP 시상대)
 * ===================================================================== */
(function () {
  'use strict';

  var LPB = window.LPB;
  var Sync = window.LPBSync;
  var Audio = window.LPBAudio;

  var SESSION_KEY = 'lpb_host_room';
  var VIRTUAL_KEY = 'lpb_host_virtual';
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- 상태 ---------------- */
  var roomCode = '';
  var sync = null;
  var mode = 'demo';
  var modeNote = '';
  var state = null;          // 호스트가 쓰는 공식 state
  var virtualOn = false;
  var settings = { hp: 3000, time: 90 };
  var realPlayers = [];      // sync 에서 받은 실제 플레이어
  var virtualPlayers = [];   // 가상 친구 19명
  var seenScore = {}, seenHits = {};   // 플레이어별 마지막으로 본 누적 점수
  var roundScore = {}, roundHits = {}; // 이번 라운드에서 올린 빛/공격 수
  var pendingFx = [];        // 아직 화면에 띄우지 않은 피해 이벤트
  var pendingDamage = 0;
  var pendingCrit = false;
  var mvpDirty = false;
  var stateDirty = false;
  var lastStateWrite = 0;
  var lastTickSecond = -1;
  var tickTimer = null;
  var lastPerf = 0;
  var victoryTimeout = null;
  var crackNodes = null;
  var resetArmTimer = null;

  var COLORS = { 1: '#ffd447', 2: '#cfd8ff', 3: '#ffb27a' };

  /* ---------------- 유틸 ---------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function nowMs() { return Date.now(); }

  function toast(msg, ms) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('is-on'); }, ms || 2800);
  }

  function readSessionRoom() {
    try { return sessionStorage.getItem(SESSION_KEY) || ''; } catch (e) { return ''; }
  }
  function writeSessionRoom(code) {
    try { sessionStorage.setItem(SESSION_KEY, code); } catch (e) { /* noop */ }
  }

  /* ---------------- 방 코드 & 시작 ---------------- */
  function boot() {
    var params = new URLSearchParams(location.search);
    var fromQuery = Sync.normalizeRoom(params.get('room'));
    var code = fromQuery || Sync.normalizeRoom(readSessionRoom());
    if (!code) code = Sync.newRoomCode();
    roomCode = code;
    writeSessionRoom(code);
    try {
      var url = new URL(location.href);
      url.searchParams.set('room', code);
      url.searchParams.delete('mode');
      history.replaceState(null, '', url.pathname + '?' + url.searchParams.toString());
    } catch (e) { /* noop */ }

    $('roomCode').textContent = code;
    $('battleRoom').textContent = code;

    bindUI();
    Audio.paintButton($('soundBtn'));
    Audio.paintButton($('battleSoundBtn'));
    Audio.onChange(function () { Audio.paintButton($('soundBtn')); Audio.paintButton($('battleSoundBtn')); });

    // 보스 SVG 넣기
    $('bossWrap').innerHTML = LPB.bossMarkup();
    crackNodes = Array.prototype.slice.call(document.querySelectorAll('#bossWrap .crack'));
    crackNodes.forEach(function (c) { c.style.strokeDasharray = '1'; c.style.strokeDashoffset = '1'; });

    initSync();
  }

  function initSync() {
    var savedUrl = Sync.getSavedFirebaseUrl();
    return Sync.host({ room: roomCode }).then(function (s) {
      sync = s;
      mode = s.mode;
      return bootEngine();
    }).catch(function (err) {
      // 실시간 Firebase 연결 실패 → 데모 모드로 계속 진행
      console.warn('[LPB] Firebase 연결 실패, 데모 모드로 전환:', err);
      modeNote = '실시간 연결 실패';
      return Sync.host({ room: roomCode, databaseURL: '' }).then(function (s) {
        sync = s;
        mode = 'demo';
        return bootEngine().then(function () {
          toast('실시간 Firebase 연결에 실패해 데모 모드로 시작했어요. ⚙ 설정에서 주소를 확인해 주세요.', 5200);
          var st = $('dbStatus');
          if (st) { st.textContent = '연결 실패: ' + (err && err.message ? err.message : '주소를 확인해 주세요.'); st.className = 'modal__status is-err'; }
        });
      });
    });
  }

  function bootEngine() {
    renderModeBadge();
    renderQR();
    sync.onPlayers(handlePlayers);

    var loaded = sync.loadedState();
    if (loaded && loaded.phase && String(loaded.roomCode) === String(roomCode)) {
      state = normalizeState(loaded);
      settings.hp = Number(state.bossMaxHp) || 3000;
      settings.time = Number(state.totalTime) || 90;
    } else {
      state = freshState();
      stateDirty = true;
      writeState();
    }
    syncSettingsUI();
    // 새로고침해도 '가상 친구 19명' 선택이 유지되게
    try {
      if (sessionStorage.getItem(VIRTUAL_KEY) === '1' && !virtualOn) {
        virtualOn = true;
        virtualPlayers = makeVirtualPlayers();
        $('virtualToggle').checked = true;
      }
    } catch (e) { /* noop */ }
    handlePlayers(sync.getPlayers(), true);

    if (state.phase === 'battle') {
      if (!state.endsAt) state.endsAt = nowMs() + state.timeLeft * 1000;
      // 새로고침으로 이어서 할 때: 지금 점수를 이번 라운드 기록의 기준으로 삼기
      sync.getPlayers().forEach(function (p) {
        seenScore[p.id] = p.score || 0; seenHits[p.id] = p.hits || 0;
        roundScore[p.id] = p.score || 0; roundHits[p.id] = p.hits || 0;
      });
      showScreen('battle');
      renderVerse(state.phaseIdx, true);
      updateBattleHUD();
      renderMvp();
      startTick();
    } else if (state.phase === 'victory' || state.phase === 'timeup') {
      renderResult(state.results || buildResults());
      showScreen('result');
      if (state.phase === 'victory') LPB.spawnConfetti($('confettiLayer'), 80);
    } else {
      state.phase = 'lobby';
      renderLobby();
      showScreen('lobby');
      if (stateDirty) writeState();
    }
  }

  function freshState() {
    return {
      phase: 'lobby', roomCode: roomCode, roundId: 0,
      bossMaxHp: settings.hp, bossHp: settings.hp,
      totalTime: settings.time, timeLeft: settings.time,
      phaseIdx: 0, startedAt: 0, endsAt: 0,
      results: null, updatedAt: nowMs()
    };
  }

  function normalizeState(s) {
    return {
      phase: s.phase === 'victory' || s.phase === 'timeup' ? s.phase : (s.phase === 'battle' ? 'battle' : 'lobby'),
      roomCode: roomCode,
      roundId: Number(s.roundId) || 0,
      bossMaxHp: Number(s.bossMaxHp) || 3000,
      bossHp: s.bossHp == null ? (Number(s.bossMaxHp) || 3000) : Number(s.bossHp),
      totalTime: Number(s.totalTime) || 90,
      timeLeft: s.timeLeft == null ? (Number(s.totalTime) || 90) : Number(s.timeLeft),
      phaseIdx: Number(s.phaseIdx) || 0,
      startedAt: Number(s.startedAt) || 0,
      endsAt: Number(s.endsAt) || 0,
      results: Array.isArray(s.results) ? s.results : null,
      updatedAt: Number(s.updatedAt) || nowMs()
    };
  }

  function writeState() {
    if (!state) return;
    state.updatedAt = nowMs();
    stateDirty = false;
    lastStateWrite = nowMs();
    sync.saveState(state);
  }

  /* ---------------- 모드/QR ---------------- */
  function renderModeBadge() {
    var label = mode === 'firebase' ? '실시간 Firebase' : '데모 모드';
    if (mode === 'demo' && modeNote) label = '데모 모드 · ' + modeNote;
    [$('modeBadge'), $('battleModeBadge')].forEach(function (b) {
      b.textContent = label;
      b.classList.toggle('badge--live', mode === 'firebase');
    });
  }

  function buildJoinUrl() {
    var base;
    if (location.protocol === 'file:') {
      base = location.href.replace(/[^\/]*$/, '');
    } else {
      base = location.origin + location.pathname.replace(/[^\/]*$/, '');
    }
    var url = base + '?room=' + roomCode;
    if (mode === 'firebase' && sync && sync.dbUrl) url += '&db=' + encodeURIComponent(sync.dbUrl);
    return url;
  }

  function renderQR() {
    var url = buildJoinUrl();
    var box = $('qrBox');
    try {
      window.LPBQR.renderSVG(box, url, { ecl: url.length > 110 ? 'L' : 'M', label: '참여 QR 코드' });
    } catch (e) {
      box.textContent = 'QR을 만들 수 없어요. 방 코드 ' + roomCode + ' 를 입력해 주세요.';
      console.warn('[LPB] QR render error', e);
    }
    var shortUrl = url.length > 64 ? url.slice(0, 60) + '…' : url;
    $('joinUrl').textContent = shortUrl;
    $('joinUrl').title = url;
    var hint = $('modeHint');
    if (location.protocol === 'file:') {
      hint.textContent = '⚠ file:// 주소로 열면 다른 기기에서 접속할 수 없어요. README대로 웹 주소(http/https)로 열어 주세요.';
      hint.className = 'qr-hint is-warn';
    } else if (mode === 'firebase') {
      hint.textContent = '실시간 Firebase 연결됨 · 학생 휴대폰으로 QR을 찍으면 바로 입장!';
      hint.className = 'qr-hint is-live';
    } else {
      hint.textContent = '지금은 데모 모드예요 · 같은 PC의 창끼리 연결돼요. 휴대폰 여러 대와 연결하려면 ⚙ 설정에서 Firebase 주소를 넣어 주세요.';
      hint.className = 'qr-hint';
    }
  }

  /* ---------------- 플레이어/가상 친구 ---------------- */
  function makeVirtualPlayers() {
    var list = [];
    LPB.VIRTUAL_FRIENDS.forEach(function (f, i) {
      list.push({
        id: 'v' + (i + 1), name: f.name, icon: f.icon, virtual: true,
        score: 0, hits: 0, acc: 0,
        cps: 1.25 + Math.random() * 1.15   // 초당 공격 횟수 (친구마다 다르게)
      });
    });
    return list;
  }

  function setVirtual(on) {
    virtualOn = !!on;
    $('virtualToggle').checked = virtualOn;
    if (virtualOn && (!virtualPlayers || !virtualPlayers.length)) virtualPlayers = makeVirtualPlayers();
    if (!virtualOn) virtualPlayers = [];
    try { sessionStorage.setItem(VIRTUAL_KEY, virtualOn ? '1' : '0'); } catch (e) { /* noop */ }
    renderLobby();
  }

  function allPlayers() {
    return realPlayers.concat(virtualOn ? virtualPlayers : []);
  }

  function handlePlayers(players, quiet) {
    players = players || [];
    realPlayers = players.slice();
    if (!state) return;

    var isBattle = state.phase === 'battle';
    var changed = false;
    players.forEach(function (p) {
      if (!(p.id in seenScore)) {
        // 새로 들어온 용사 (전투 도중 입장 포함)
        seenScore[p.id] = p.score || 0;
        seenHits[p.id] = p.hits || 0;
        if (!(p.id in roundScore)) { roundScore[p.id] = 0; roundHits[p.id] = 0; }
        changed = true;
        return;
      }
      var dScore = (p.score || 0) - seenScore[p.id];
      var dHits = (p.hits || 0) - seenHits[p.id];
      if (dScore < 0 || dHits < 0) {
        // 새 라운드를 위해 플레이어가 스스로 0으로 초기화한 것
        seenScore[p.id] = p.score || 0;
        seenHits[p.id] = p.hits || 0;
        return;
      }
      if (dScore > 0 || dHits > 0) {
        seenScore[p.id] = p.score || 0;
        seenHits[p.id] = p.hits || 0;
        changed = true;
        if (isBattle) {
          roundScore[p.id] = (roundScore[p.id] || 0) + dScore;
          roundHits[p.id] = (roundHits[p.id] || 0) + dHits;
          if (dScore > 0) {
            pendingFx.push({
              name: p.name, icon: p.icon, amount: dScore,
              crit: dScore >= LPB.CRIT_DAMAGE, real: true
            });
            pendingDamage += dScore;
            if (dScore >= LPB.CRIT_DAMAGE) pendingCrit = true;
          }
        }
      }
    });
    // 명단에서 사라진 플레이어 정리(초기화 등)
    Object.keys(seenScore).forEach(function (id) {
      if (id.charAt(0) === 'v') return;
      var still = players.some(function (p) { return p.id === id; });
      if (!still) { delete seenScore[id]; delete seenHits[id]; }
    });

    if (isBattle) {
      if (changed) { applyPendingDamage(); mvpDirty = true; }
    } else if (state.phase === 'lobby') {
      if (!quiet) renderLobby();
    }
  }

  function applyPendingDamage() {
    if (!state || state.phase !== 'battle') { pendingFx = []; pendingDamage = 0; return; }
    if (pendingDamage <= 0) return;
    var amount = pendingDamage;
    pendingDamage = 0;
    state.bossHp = Math.max(0, state.bossHp - amount);
    stateDirty = true;
    bumpShake(Math.min(7, 1.2 + amount * 0.2), pendingCrit);
    pendingCrit = false;
    if (Math.random() < 0.65) Audio.play('hit');
    updateBattleHUD();
    if (state.bossHp <= 0) finish('victory');
  }

  /* ---------------- 전투 틱 ---------------- */
  function startTick() {
    stopTick();
    lastPerf = (window.performance && performance.now) ? performance.now() : Date.now();
    tickTimer = setInterval(tick, 200);
  }
  function stopTick() {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  }

  function simulateVirtual(dt) {
    if (!virtualPlayers.length) return;
    var events = [];
    var dmg = 0;
    virtualPlayers.forEach(function (v) {
      v.acc += v.cps * dt;
      var guard = 0;
      while (v.acc >= 1 && guard < 4) {
        v.acc -= 1; guard++;
        var crit = Math.random() < LPB.CRIT_RATE;
        var amount = crit ? LPB.CRIT_DAMAGE : 1;
        v.score += amount; v.hits += 1;
        roundScore[v.id] = (roundScore[v.id] || 0) + amount;
        roundHits[v.id] = (roundHits[v.id] || 0) + 1;
        dmg += amount;
        events.push({ name: v.name, icon: v.icon, amount: amount, crit: crit, real: false });
      }
    });
    if (dmg > 0) {
      pendingDamage += dmg;
      if (events.some(function (e) { return e.crit; })) pendingCrit = true;
      // 팝업은 한 틱에 몇 개만 골라서 (화면이 너무 시끄럽지 않게)
      if (events.length) {
        events.sort(function () { return Math.random() - 0.5; });
        var picks = Math.random() < 0.45 ? 1 : (Math.random() < 0.18 ? 2 : 0);
        if (picks === 0 && (events[0].crit || events.length > 3)) picks = 1;
        for (var i = 0; i < Math.min(picks, events.length); i++) pendingFx.push(events[i]);
      }
      mvpDirty = true;
    }
  }

  function tick() {
    if (!state) return;
    var pnow = (window.performance && performance.now) ? performance.now() : Date.now();
    var dt = clamp((pnow - lastPerf) / 1000, 0.05, 0.6);
    lastPerf = pnow;
    var now = nowMs();

    if (state.phase !== 'battle') { stopTick(); return; }

    if (virtualOn && virtualPlayers.length) simulateVirtual(dt);
    applyPendingDamage();
    if (state.phase !== 'battle') return;

    // 남은 시간
    var timeLeft = Math.max(0, Math.ceil((state.endsAt - now) / 1000));
    if (timeLeft !== state.timeLeft) {
      state.timeLeft = timeLeft;
      stateDirty = true;
      if (timeLeft <= 10 && timeLeft > 0 && timeLeft !== lastTickSecond) {
        lastTickSecond = timeLeft;
        Audio.play('tick');
      }
    }

    // 단계 (100~66 / 66~33 / 33~0)
    var idx = LPB.phaseIndexFor(state.bossHp, state.bossMaxHp);
    if (idx !== state.phaseIdx) {
      state.phaseIdx = idx;
      stateDirty = true;
      onPhaseChange(idx);
    }

    flushFx();
    updateBattleHUD();
    if (mvpDirty) renderMvp();

    if (state.bossHp <= 0) { finish('victory'); return; }
    if (now >= state.endsAt) { finish('timeup'); return; }

    // 상태 쓰기 (4~5Hz + 바뀐 즉시)
    if (stateDirty || now - lastStateWrite >= 480) writeState();
  }

  /* ---------------- 효과 (팝업/빛줄기/흔들림) ---------------- */
  var shakeAmp = 0;
  var shakeRaf = false;

  function bumpShake(amp, crit) {
    shakeAmp = Math.min(14, Math.max(shakeAmp, amp * (crit ? 1.7 : 1)));
    if (!shakeRaf) {
      shakeRaf = true;
      requestAnimationFrame(shakeFrame);
    }
  }
  function shakeFrame() {
    var boss = $('bossWrap');
    if (shakeAmp > 0.2) {
      var x = (Math.random() * 2 - 1) * shakeAmp;
      var y = (Math.random() * 2 - 1) * shakeAmp * 0.6;
      var r = (Math.random() * 2 - 1) * shakeAmp * 0.12;
      if (boss) boss.style.setProperty('--shake-x', x.toFixed(2) + 'px'), boss.style.setProperty('--shake-y', y.toFixed(2) + 'px'), boss.style.setProperty('--shake-r', r.toFixed(2) + 'deg');
      shakeAmp *= 0.88;
      requestAnimationFrame(shakeFrame);
    } else {
      shakeAmp = 0;
      if (boss) { boss.style.setProperty('--shake-x', '0px'); boss.style.setProperty('--shake-y', '0px'); boss.style.setProperty('--shake-r', '0deg'); }
      shakeRaf = false;
    }
  }

  function flushFx() {
    var arena = document.querySelector('.arena');
    var popLayer = $('popupLayer');
    var beamLayer = $('beamLayer');
    if (!arena || !state || state.phase !== 'battle') { pendingFx = []; return; }

    // ---- 피해 팝업 (한 번에 최대 3개, 얼굴을 가리지 않게 좌우로 흩어서) ----
    if (pendingFx.length) {
      var list = pendingFx.slice(-14);
      pendingFx = [];
      // 실제 플레이어·치명타 우선, 나머지는 섞어서
      list.sort(function (a, b) {
        var sa = (a.real ? 2 : 0) + (a.crit ? 2 : 0) + Math.random();
        var sb = (b.real ? 2 : 0) + (b.crit ? 2 : 0) + Math.random();
        return sb - sa;
      });
      list.slice(0, 3).forEach(function (ev) {
        var el = document.createElement('div');
        el.className = 'popup' + (ev.crit ? ' popup--crit' : '') + (ev.real ? ' popup--real' : '');
        var xBand = Math.random() < 0.5 ? (6 + Math.random() * 26) : (66 + Math.random() * 28);
        el.style.left = xBand.toFixed(1) + '%';
        el.style.top = (16 + Math.random() * 48).toFixed(1) + '%';
        el.innerHTML = LPB.emblemMarkup(ev.icon, 'emb--xs') +
          '<span class="popup__name">' + LPB.escapeHTML(ev.name) + '</span>' +
          '<span class="popup__amt">' + (ev.crit ? '치명타! +' + ev.amount : '+' + ev.amount) + '</span>';
        popLayer.appendChild(el);
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 980);
      });
      while (popLayer.children.length > 12) popLayer.removeChild(popLayer.firstChild);

      // ---- 금빛 빛줄기 ----
      var beams = 3 + Math.floor(Math.random() * 3) + (pendingCrit ? 2 : 0);
      for (var i = 0; i < beams; i++) {
        var b = document.createElement('div');
        b.className = 'beam' + (Math.random() < 0.3 ? ' beam--wide' : '');
        b.style.left = (10 + Math.random() * 80) + '%';
        b.style.height = (30 + Math.random() * 48) + '%';
        b.style.animationDelay = (Math.random() * 90) + 'ms';
        beamLayer.appendChild(b);
        (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 760); })(b);
      }
      while (beamLayer.children.length > 22) beamLayer.removeChild(beamLayer.firstChild);

      // 보스 살짝 움찔
      var boss = $('bossWrap');
      if (boss) {
        boss.classList.remove('is-hit');
        void boss.offsetWidth;
        boss.classList.add('is-hit');
        clearTimeout(flushFx._hitT);
        flushFx._hitT = setTimeout(function () { boss.classList.remove('is-hit'); }, 240);
      }
    }
  }

  /* ---------------- 화면 그리기 ---------------- */
  function showScreen(name) {
    $('screenLobby').hidden = name !== 'lobby';
    $('screenBattle').hidden = name !== 'battle';
    $('screenResult').hidden = name !== 'result';
    document.body.setAttribute('data-screen', name);
  }

  function syncSettingsUI() {
    Array.prototype.forEach.call($('difficultySeg').children, function (b) {
      b.classList.toggle('is-active', Number(b.dataset.hp) === settings.hp);
    });
    Array.prototype.forEach.call($('timerSeg').children, function (b) {
      b.classList.toggle('is-active', Number(b.dataset.time) === settings.time);
    });
  }

  function renderLobby() {
    var roster = $('roster');
    var list = allPlayers();
    roster.innerHTML = list.map(function (p) {
      return '<div class="roster__item' + (p.virtual ? ' roster__item--virtual' : '') + '">' +
        LPB.emblemMarkup(p.icon, 'emb--sm') +
        '<span class="roster__name">' + LPB.escapeHTML(p.name) + '</span>' +
        (p.virtual ? '<span class="roster__tag">연습</span>' : '') +
        '</div>';
    }).join('');
    var empty = $('rosterEmpty');
    empty.hidden = list.length > 0;
    var count = $('playerCount');
    if (virtualOn) count.textContent = realPlayers.length + '명 접속 · 연습 ' + virtualPlayers.length + '명';
    else count.textContent = realPlayers.length + '명 접속';

    var canStart = realPlayers.length > 0 || virtualOn;
    var btn = $('startBtn');
    btn.disabled = !canStart;
    $('startSub').textContent = !canStart ? '학생을 기다리는 중…' : (realPlayers.length === 0 ? '연습 친구 19명과 시작 ▶' : '눌러서 시작 ▶');
  }

  var shownPhase = -1;
  function renderVerse(idx, silent) {
    var ph = LPB.PHASES[idx] || LPB.PHASES[0];
    var banner = $('verseBanner');
    if (shownPhase === idx && !silent) return;
    shownPhase = idx;
    $('verseStep').textContent = ph.tag;
    $('verseText').textContent = '“' + ph.verse + '”';
    $('battlePhaseTag').textContent = ph.tag + ' · ' + ph.name;
    banner.classList.remove('verse-banner--p0', 'verse-banner--p1', 'verse-banner--p2', 'is-pop');
    banner.classList.add('verse-banner--p' + idx);
    if (!silent) {
      void banner.offsetWidth;
      banner.classList.add('is-pop');
    }
  }

  function onPhaseChange(idx) {
    renderVerse(idx);
    Audio.play('phase');
    var flash = $('phaseFlash');
    flash.classList.remove('is-on');
    void flash.offsetWidth;
    flash.classList.add('is-on');
    var boss = $('bossWrap');
    boss.classList.remove('boss--p0', 'boss--p1', 'boss--p2');
    boss.classList.add('boss--p' + idx);
  }

  function updateBattleHUD() {
    if (!state) return;
    var max = Math.max(1, state.bossMaxHp);
    var hp = clamp(state.bossHp, 0, max);
    var pct = Math.round((hp / max) * 100);
    $('hpFill').style.width = (hp / max * 100).toFixed(2) + '%';
    $('hpPct').textContent = pct + '%';
    $('hpNums').textContent = LPB.fmt(hp) + ' / ' + LPB.fmt(max);

    // 금 간 자리 드러내기
    if (crackNodes && crackNodes.length) {
      var dmg = 1 - hp / max;
      var n = crackNodes.length;
      for (var i = 0; i < n; i++) {
        var start = i * 0.085;
        var reveal = clamp((dmg - start) / 0.15, 0, 1);
        crackNodes[i].style.strokeDashoffset = (1 - reveal).toFixed(3);
      }
    }

    // 타이머
    $('timerText').textContent = LPB.fmtTime(state.timeLeft);
    var frac = state.totalTime > 0 ? clamp(state.timeLeft / state.totalTime, 0, 1) : 0;
    var C = 2 * Math.PI * 52;
    $('timerArc').style.strokeDashoffset = (C * (1 - frac)).toFixed(2);
    $('timerArc').style.strokeDasharray = C.toFixed(2);
    document.querySelector('.timer-card').classList.toggle('is-low', state.timeLeft <= 10);
    document.querySelector('.timer-card').classList.toggle('is-paused', state.phase !== 'battle');
  }

  function scoreOf(p) {
    var s = roundScore[p.id];
    if (p.virtual) s = p.score;
    return Number(s) || 0;
  }
  function hitsOf(p) {
    var h = roundHits[p.id];
    if (p.virtual) h = p.hits;
    return Number(h) || 0;
  }

  function sortedPlayers() {
    var list = allPlayers().slice();
    list.forEach(function (p) { p._s = scoreOf(p); p._h = hitsOf(p); });
    list.sort(function (a, b) { return (b._s - a._s) || (b._h - a._h) || a.name.localeCompare(b.name); });
    return list;
  }

  function renderMvp() {
    mvpDirty = false;
    var top = sortedPlayers().slice(0, 3);
    var html = '';
    for (var i = 0; i < 3; i++) {
      var p = top[i];
      if (!p) {
        html += '<li class="mvp-list__item mvp-list__item--empty"><span class="mvp-list__rank">' + (i + 1) + '</span><span class="mvp-list__name">아직 없음</span><span class="mvp-list__score">-</span></li>';
        continue;
      }
      html += '<li class="mvp-list__item">' +
        '<span class="mvp-list__rank mvp-list__rank--' + (i + 1) + '">' + (i + 1) + '</span>' +
        LPB.emblemMarkup(p.icon, 'emb--sm') +
        '<span class="mvp-list__name">' + LPB.escapeHTML(p.name) + '</span>' +
        '<span class="mvp-list__score">' + LPB.fmt(p._s) + '</span>' +
        '</li>';
    }
    $('mvpList').innerHTML = html;
    $('battlePlayers').textContent = allPlayers().length;
  }

  function startRound() {
    Audio.unlock();
    if (!state) return;
    // 라운드 점수 초기화 + 현재 누적값을 기준선으로 기억 (플레이어가 0으로 되돌린 것을 피해로 세지 않기 위해)
    roundScore = {}; roundHits = {};
    realPlayers.forEach(function (p) {
      seenScore[p.id] = p.score || 0;
      seenHits[p.id] = p.hits || 0;
      roundScore[p.id] = 0; roundHits[p.id] = 0;
    });
    virtualPlayers.forEach(function (v) { v.score = 0; v.hits = 0; v.acc = 0; roundScore[v.id] = 0; roundHits[v.id] = 0; });
    pendingFx = []; pendingDamage = 0; pendingCrit = false;
    shownPhase = -1;

    var now = nowMs();
    state.phase = 'battle';
    state.roundId = (Number(state.roundId) || 0) + 1;
    state.bossMaxHp = settings.hp;
    state.bossHp = settings.hp;
    state.totalTime = settings.time;
    state.timeLeft = settings.time;
    state.phaseIdx = 0;
    state.startedAt = now;
    state.endsAt = now + settings.time * 1000;
    state.results = null;
    lastTickSecond = -1;
    writeState();

    var boss = $('bossWrap');
    boss.classList.remove('is-defeated', 'is-hit', 'boss--p0', 'boss--p1', 'boss--p2');
    boss.classList.add('boss--p0');
    $('burstFlash').classList.remove('is-on');
    $('phaseFlash').classList.remove('is-on');
    document.body.classList.remove('flash-gold');

    showScreen('battle');
    renderVerse(0, true);
    updateBattleHUD();
    renderMvp();
    Audio.play('start');
    startTick();
  }

  function buildResults() {
    return sortedPlayers().map(function (p) {
      return { id: p.id, name: p.name, icon: p.icon, score: p._s, hits: p._h, virtual: !!p.virtual };
    });
  }

  function finish(phase) {
    if (!state || state.phase !== 'battle') return;
    state.phase = phase;
    if (phase === 'victory') state.timeLeft = Math.max(0, Math.ceil((state.endsAt - nowMs()) / 1000));
    else state.timeLeft = 0;
    state.results = buildResults();
    stateDirty = false;
    writeState();
    stopTick();
    updateBattleHUD();
    flushFxFinal();

    if (phase === 'victory') {
      Audio.play('victory');
      var boss = $('bossWrap');
      boss.classList.add('is-defeated');
      $('burstFlash').classList.add('is-on');
      document.body.classList.add('flash-gold');
      victoryTimeout = setTimeout(showResult, 1200);
    } else {
      Audio.play('timeup');
      victoryTimeout = setTimeout(showResult, 450);
    }
  }

  function flushFxFinal() {
    // 승리 순간에도 팝업 하나쯤 남겨 두기
    var popLayer = $('popupLayer');
    if (state.phase === 'victory' && popLayer && pendingFx.length) {
      var ev = pendingFx[pendingFx.length - 1];
      var el = document.createElement('div');
      el.className = 'popup popup--crit popup--real';
      el.style.left = '46%'; el.style.top = '30%';
      el.innerHTML = LPB.emblemMarkup(ev.icon, 'emb--xs') + '<span class="popup__name">' + LPB.escapeHTML(ev.name) + '</span><span class="popup__amt">+' + ev.amount + '</span>';
      popLayer.appendChild(el);
    }
    pendingFx = [];
  }

  function showResult() {
    var res = state.results || buildResults();
    renderResult(res);
    showScreen('result');
    var conf = $('confettiLayer');
    if (state.phase === 'victory') LPB.spawnConfetti(conf, 96);
    else LPB.spawnConfetti(conf, 36);
  }

  function renderResult(res) {
    res = res || [];
    var victory = state.phase === 'victory';
    var dealt = Math.round((1 - state.bossHp / Math.max(1, state.bossMaxHp)) * 100);
    var elapsed = Math.max(0, state.totalTime - state.timeLeft);
    var remainPct = Math.max(0, Math.round((state.bossHp / Math.max(1, state.bossMaxHp)) * 100));
    var correct = res.length;

    document.body.setAttribute('data-result', victory ? 'victory' : 'timeup');
    $('resultEyebrow').textContent = victory ? '주기도문 빛 파티 · 완료!' : '주기도문 빛 파티 · 시간 종료';
    $('resultTitle').textContent = victory ? '빅토리!' : '시간 종료!';
    $('resultSubtitle').textContent = victory ? '유혹과 악의 벽을 무찔렀어요!' : '아쉽게 벽이 남았어요! 다음엔 꼭 무찔러요';
    $('victoryVerse').textContent = victory
      ? '“' + LPB.VICTORY_VERSE + '”'
      : '“' + LPB.PHASES[LPB.phaseIndexFor(state.bossHp, state.bossMaxHp)].verse + '”';
    $('resultMeta').textContent = victory
      ? correct + '명의 용사가 ' + elapsed + '초 만에 벽을 무찔렀어요! (벽 체력 ' + dealt + '% 무너뜨림)'
      : '벽 체력이 ' + remainPct + '% 남았어요 · ' + correct + '명의 용사가 함께 기도했어요';

    // 시상대: 2위 - 1위 - 3위 순서로 배치
    var order = [1, 0, 2]; // res index
    var podium = $('podium');
    podium.innerHTML = order.map(function (ri, slot) {
      var p = res[ri];
      var rank = ri + 1;
      if (!p) {
        return '<div class="podium__card podium__card--' + (rank === 1 ? 'first' : rank === 2 ? 'second' : 'third') + ' podium__card--empty">' +
          '<div class="podium__medal">' + rank + '</div><div class="podium__name">—</div><div class="podium__base">' + rank + '위</div></div>';
      }
      return '<div class="podium__card podium__card--' + (rank === 1 ? 'first' : rank === 2 ? 'second' : 'third') + '">' +
        (rank === 1 ? '<div class="podium__crown" aria-hidden="true">👑</div>' : '') +
        '<div class="podium__medal">' + (rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉') + '</div>' +
        LPB.emblemMarkup(p.icon, 'podium__emb') +
        '<div class="podium__name">' + LPB.escapeHTML(p.name) + '</div>' +
        '<div class="podium__stats">공격 ' + LPB.fmt(p.hits) + '번</div>' +
        '<div class="podium__score"><b>' + LPB.fmt(p.score) + '</b> 빛</div>' +
        '<div class="podium__base">' + rank + '위</div>' +
        '</div>';
    }).join('');

    // 전체 순위
    $('rankCount').textContent = res.length + '명';
    $('leaderboardList').innerHTML = res.map(function (p, i) {
      var rank = i + 1;
      var medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : String(rank);
      return '<li class="lb-row' + (rank <= 3 ? ' lb-row--top' : '') + '">' +
        '<span class="lb-row__rank">' + medal + '</span>' +
        LPB.emblemMarkup(p.icon, 'emb--xs') +
        '<span class="lb-row__name">' + LPB.escapeHTML(p.name) + '</span>' +
        '<span class="lb-row__hits">' + LPB.fmt(p.hits) + '번</span>' +
        '<span class="lb-row__score">' + LPB.fmt(p.score) + '</span>' +
        '</li>';
    }).join('');
  }

  function backToLobby() {
    if (victoryTimeout) { clearTimeout(victoryTimeout); victoryTimeout = null; }
    stopTick();
    if (!state) return;
    state.phase = 'lobby';
    state.bossHp = state.bossMaxHp;
    state.timeLeft = state.totalTime;
    state.phaseIdx = 0;
    state.results = null;
    state.startedAt = 0;
    state.endsAt = 0;
    roundScore = {}; roundHits = {}; seenScore = {}; seenHits = {};
    realPlayers.forEach(function (p) { seenScore[p.id] = p.score || 0; seenHits[p.id] = p.hits || 0; });
    virtualPlayers.forEach(function (v) { v.score = 0; v.hits = 0; v.acc = 0; });
    pendingFx = []; pendingDamage = 0; pendingCrit = false;
    shownPhase = -1;
    document.body.classList.remove('flash-gold');
    $('bossWrap').classList.remove('is-defeated', 'is-hit');
    $('burstFlash').classList.remove('is-on');
    $('phaseFlash').classList.remove('is-on');
    writeState();
    renderLobby();
    showScreen('lobby');
  }

  /* ---------------- UI 이벤트 ---------------- */
  function armConfirm(btn, normalText, confirmText, action) {
    // 두 번 눌러야 실행 (실수 방지). 3초 안에 다시 누르지 않으면 원래대로.
    var armed = false;
    btn.addEventListener('click', function () {
      if (!armed) {
        armed = true;
        btn.dataset.orig = btn.textContent;
        btn.textContent = confirmText;
        btn.classList.add('is-armed');
        clearTimeout(resetArmTimer);
        resetArmTimer = setTimeout(function () { armed = false; btn.textContent = normalText; btn.classList.remove('is-armed'); }, 3000);
        return;
      }
      armed = false;
      clearTimeout(resetArmTimer);
      btn.textContent = normalText;
      btn.classList.remove('is-armed');
      action();
    });
  }

  function openSettings() {
    $('settingsModal').hidden = false;
    $('dbUrlInput').value = Sync.getSavedFirebaseUrl();
    $('dbStatus').textContent = mode === 'firebase' ? '지금 실시간 Firebase 모드로 연결되어 있어요.' : (modeNote ? '지금은 데모 모드예요 (' + modeNote + ').' : '지금은 데모 모드예요.');
    $('dbStatus').className = 'modal__status';
  }
  function closeSettings() { $('settingsModal').hidden = true; }

  function bindUI() {
    // 소리
    [$('soundBtn'), $('battleSoundBtn')].forEach(function (b) {
      b.addEventListener('click', function () { Audio.unlock(); Audio.toggle(); });
    });

    // 설정 모달
    $('settingsBtn').addEventListener('click', openSettings);
    $('closeModalBtn').addEventListener('click', closeSettings);
    $('settingsModal').addEventListener('click', function (ev) {
      if (ev.target && ev.target.getAttribute && ev.target.getAttribute('data-close')) closeSettings();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !$('settingsModal').hidden) closeSettings();
    });
    $('saveDbBtn').addEventListener('click', function () {
      var url = $('dbUrlInput').value.trim().replace(/\/+$/, '');
      var st = $('dbStatus');
      if (!url) { st.textContent = '주소를 입력하거나, 데모 모드로 되돌리기를 눌러 주세요.'; st.className = 'modal__status is-err'; return; }
      if (!Sync.isValidDbUrl(url)) {
        st.textContent = '주소 형식이 올바르지 않아요. https:// 로 시작하는 Firebase databaseURL 을 넣어 주세요.';
        st.className = 'modal__status is-err';
        return;
      }
      Sync.saveFirebaseUrl(url);
      st.textContent = '저장했어요! 실시간 모드로 다시 연결합니다…';
      st.className = 'modal__status is-ok';
      setTimeout(function () { location.reload(); }, 500);
    });
    $('clearDbBtn').addEventListener('click', function () {
      Sync.clearFirebaseUrl();
      var st = $('dbStatus');
      st.textContent = '데모 모드로 되돌리고 다시 연결합니다…';
      st.className = 'modal__status is-ok';
      setTimeout(function () { location.reload(); }, 500);
    });

    // 방 초기화 (두 번 눌러 실행)
    $('resetRoomBtn').addEventListener('click', function () {
      var btn = $('resetRoomBtn');
      if (!btn.classList.contains('is-armed')) {
        btn.classList.add('is-armed');
        btn.textContent = '한 번 더 누르면 초기화돼요!';
        clearTimeout(resetArmTimer);
        resetArmTimer = setTimeout(function () { btn.classList.remove('is-armed'); btn.textContent = '명단·점수 초기화'; }, 3000);
        return;
      }
      btn.classList.remove('is-armed');
      btn.textContent = '명단·점수 초기화';
      stopTick();
      Promise.resolve(sync.clearRoom()).then(function () {
        virtualPlayers = makeVirtualPlayers();
        roundScore = {}; roundHits = {}; seenScore = {}; seenHits = {};
        pendingFx = []; pendingDamage = 0;
        state = freshState();
        state.roundId = Date.now() % 100000;   // 열려 있는 플레이어 화면도 점수를 0으로 되돌리게
        writeState();
        closeSettings();
        renderLobby();
        showScreen('lobby');
        toast('명단과 점수를 초기화했어요. 새로 모여요!');
      });
    });

    // 벽 체력 / 제한 시간 고르기
    $('difficultySeg').addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-hp]') : null;
      if (!b || state.phase !== 'lobby') return;
      settings.hp = Number(b.dataset.hp);
      state.bossMaxHp = settings.hp; state.bossHp = settings.hp;
      stateDirty = true; writeState();
      syncSettingsUI(); Audio.play('click');
      updateBattleHUD();
    });
    $('timerSeg').addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-time]') : null;
      if (!b || state.phase !== 'lobby') return;
      settings.time = Number(b.dataset.time);
      state.totalTime = settings.time; state.timeLeft = settings.time;
      stateDirty = true; writeState();
      syncSettingsUI(); Audio.play('click');
      updateBattleHUD();
    });

    // 가상 친구 토글
    $('virtualToggle').addEventListener('change', function () {
      Audio.unlock(); Audio.play('click');
      setVirtual($('virtualToggle').checked);
    });

    // 시작!
    $('startBtn').addEventListener('click', function () {
      if ($('startBtn').disabled) return;
      startRound();
    });

    // 다시 하기
    $('againBtn').addEventListener('click', function () {
      Audio.unlock(); Audio.play('click');
      backToLobby();
      toast('새 라운드를 준비했어요! “게임 시작!”을 누르면 다시 시작돼요.');
    });

    // 전투 중 로비로 (두 번 눌러 실행)
    (function () {
      var btn = $('toLobbyBtn');
      var armed = false; var t = null;
      btn.addEventListener('click', function () {
        if (state && state.phase !== 'battle') return;
        if (!armed) {
          armed = true;
          btn.textContent = '한 번 더 누르면 로비로 돌아가요';
          btn.classList.add('is-armed');
          t = setTimeout(function () { armed = false; btn.textContent = '← 로비로 돌아가기'; btn.classList.remove('is-armed'); }, 3000);
          return;
        }
        armed = false; clearTimeout(t);
        btn.textContent = '← 로비로 돌아가기'; btn.classList.remove('is-armed');
        backToLobby();
        toast('게임을 멈추고 로비로 돌아왔어요.');
      });
    })();
  }

  // 테스트/디버그용 (콘솔에서 확인)
  window.__lpbHost = {
    get state() { return state; },
    get mode() { return mode; },
    get room() { return roomCode; },
    get players() { return allPlayers(); },
    get sync() { return sync; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})();
