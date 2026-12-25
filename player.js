/* =====================================================================
 *  player.js — 학생 휴대폰 화면 (입장 → 빛으로 공격!)
 *  · 큰 금빛 버튼(탭/클릭) + 흔들기 센서(DeviceMotion) 둘 다 지원
 * ===================================================================== */
(function () {
  'use strict';

  var LPB = window.LPB;
  var Sync = window.LPBSync;
  var Audio = window.LPBAudio;
  var $ = function (id) { return document.getElementById(id); };

  var qs = new URLSearchParams(location.search);
  var dbParam = (qs.get('db') || '').trim();
  var dbUrl = dbParam || Sync.getSavedFirebaseUrl();

  var room = Sync.normalizeRoom(qs.get('room'));
  var identity = null;
  var playerSync = null;
  var currentState = null;
  var myRoundId = null;
  var shownPhaseIdx = -1;
  var overlayMode = '';
  var noSignalTimer = null;
  var lastResultRound = null;

  var myHits = 0;
  var myScore = 0;
  var combo = 0;
  var lastHitAt = 0;
  var comboTimer = null;

  var selectedEmblem = 'shield';

  var sensorOn = false;
  var gotMotion = false;
  var lastShakeAt = 0;
  var lastAcc = null;

  var crackNodes = [];
  var shakeRaf = false;
  var shakeAmp = 0;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function perfNow() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  /* ---------------- 저장된 신원/방 코드 ---------------- */
  function loadJSON(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
  function saveJSON(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* noop */ } }
  // 이름·문장은 다음 입장 때 미리 채워 주려고 localStorage 에, 플레이어 ID 는 탭마다 따로(sessionStorage) 기억해요.
  // (같은 브라우저에서 여러 탭을 열어도 서로 다른 용사로 들어갈 수 있게)
  function loadIdentity(r) {
    if (!r) return null;
    var ls = loadJSON('lpb_identity_' + r) || {};
    var id = null;
    try { id = sessionStorage.getItem('lpb_pid_' + r); } catch (e) { /* noop */ }
    if (id || ls.name || ls.icon) return { id: id, name: ls.name, icon: ls.icon };
    return null;
  }
  function saveIdentity(r, idt) {
    if (!r) return;
    saveJSON('lpb_identity_' + r, { name: idt.name, icon: idt.icon });
    try { sessionStorage.setItem('lpb_pid_' + r, idt.id); } catch (e) { /* noop */ }
  }

  /* ---------------- 시작 ---------------- */
  function boot() {
    $('landingMascot').innerHTML = LPB.bossMarkup();
    $('pBossArt').innerHTML = LPB.bossMarkup();
    crackNodes = Array.prototype.slice.call(document.querySelectorAll('#pBossArt .crack'));
    crackNodes.forEach(function (c) { c.style.strokeDasharray = '1'; c.style.strokeDashoffset = '1'; });

    buildEmblemPicker();
    selectEmblem('shield');

    Audio.paintButton($('pSoundBtn'));
    $('pSoundBtn').addEventListener('click', function () { Audio.unlock(); Audio.toggle(); });

    bindEvents();

    if (room) {
      openJoin(true);
    } else {
      openLanding();
    }
  }

  function showView(id) {
    ['viewLanding', 'viewJoin', 'viewPlay'].forEach(function (v) { $(v).hidden = (v !== id); });
    document.body.setAttribute('data-view', id);
  }

  function openLanding() {
    showView('viewLanding');
  }

  function openJoin(fromParam) {
    showView('viewJoin');
    var chip = $('roomChip'), inputWrap = $('roomInputWrap'), input = $('roomInput');
    if (room) {
      chip.hidden = false; inputWrap.hidden = true;
      $('roomChipCode').textContent = room;
    } else {
      chip.hidden = true; inputWrap.hidden = false;
      var last = '';
      try { last = localStorage.getItem('lpb_last_room') || ''; } catch (e) { /* noop */ }
      if (last && !input.value) input.value = Sync.normalizeRoom(last);
    }
    fillIdentity();
    $('joinError').textContent = '';
    if (!room) setTimeout(function () { try { input.focus(); } catch (e) { /* noop */ } }, 60);
  }

  function fillIdentity() {
    var r = room || Sync.normalizeRoom($('roomInput').value);
    var saved = loadIdentity(r);
    if (saved) {
      if (saved.name) $('nameInput').value = saved.name;
      if (saved.icon) selectEmblem(saved.icon);
    }
  }

  function buildEmblemPicker() {
    var wrap = $('emblemPicker');
    wrap.innerHTML = LPB.EMBLEMS.map(function (e) {
      return '<button type="button" class="emb-pick" role="radio" aria-checked="false" data-icon="' + e.id + '" style="--emb:' + e.color + '">' +
        LPB.emblemMarkup(e.id, 'emb--pick') +
        '<span class="emb-pick__name">' + e.name + '</span></button>';
    }).join('');
  }

  function selectEmblem(id) {
    selectedEmblem = id;
    var kids = $('emblemPicker').children;
    for (var i = 0; i < kids.length; i++) {
      var on = kids[i].dataset.icon === id;
      kids[i].classList.toggle('is-selected', on);
      kids[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }

  function bindEvents() {
    $('goJoinBtn').addEventListener('click', function () {
      Audio.unlock(); Audio.play('click');
      openJoin(false);
    });

    $('changeRoomBtn').addEventListener('click', function () {
      $('roomChip').hidden = true;
      $('roomInputWrap').hidden = false;
      $('roomInput').value = '';
      $('roomInput').focus();
    });

    $('roomInput').addEventListener('input', function () {
      this.value = this.value.replace(/[^0-9]/g, '').slice(0, 4);
    });
    $('roomInput').addEventListener('blur', function () { fillIdentity(); });

    $('emblemPicker').addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-icon]') : null;
      if (!b) return;
      selectEmblem(b.dataset.icon);
      Audio.unlock(); Audio.play('click');
    });

    $('joinForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      submitJoin();
    });

    // ---- 공격 버튼 ----
    var smash = $('smashBtn');
    smash.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      Audio.unlock();
      doAttack('tap');
    });
    smash.addEventListener('click', function (ev) {
      // 키보드(Enter/Space)로 누른 경우만 여기로
      if (ev.detail === 0) { Audio.unlock(); doAttack('tap'); }
    });
    smash.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

    // ---- 흔들기 센서 ----
    $('sensorBtn').addEventListener('click', function () {
      Audio.unlock();
      enableSensor();
    });

    document.addEventListener('visibilitychange', function () { /* 타이머는 state 로 갱신 */ });
  }

  /* ---------------- 입장 → 연결 ---------------- */
  function submitJoin() {
    var err = $('joinError');
    var r = room || Sync.normalizeRoom($('roomInput').value);
    if (!/^\d{4}$/.test(r)) {
      err.textContent = '방 코드 4자리를 입력해 주세요. (진행자 화면에 크게 보여요)';
      var wrap = $('roomInputWrap');
      wrap.classList.remove('is-shake'); void wrap.offsetWidth; wrap.classList.add('is-shake');
      try { $('roomInput').focus(); } catch (e) { /* noop */ }
      return;
    }
    var name = $('nameInput').value.trim().replace(/\s+/g, ' ').slice(0, 8);
    if (!name) {
      err.textContent = '닉네임을 적어 주세요! (예: 빛의용사)';
      try { $('nameInput').focus(); } catch (e) { /* noop */ }
      return;
    }
    err.textContent = '';
    room = r;

    var saved = loadIdentity(room);
    identity = { id: (saved && saved.id) ? saved.id : Sync.newPlayerId(), name: name, icon: selectedEmblem };
    connect();
  }

  function connect() {
    var btn = $('joinBtn');
    var err = $('joinError');
    btn.disabled = true;
    btn.textContent = '연결하는 중…';
    err.textContent = '';

    Sync.player({ room: room, databaseURL: dbUrl }).then(function (ps) {
      playerSync = ps;
      Audio.unlock();
      playerSync.onState(handleState);          // 데모 모드는 캐시된 state 즉시 알려 줌
      var st = playerSync.getState ? playerSync.getState() : null;
      return playerSync.join({
        id: identity.id, name: identity.name, icon: identity.icon,
        roundId: st ? (st.roundId || 0) : null
      }).then(function (p) {
        myScore = Number(p.score) || 0;
        myHits = Number(p.hits) || 0;
        combo = 0; lastHitAt = 0;
        saveIdentity(room, identity);
        try { localStorage.setItem('lpb_last_room', room); } catch (e) { /* noop */ }
        if (st) { currentState = st; myRoundId = st.roundId || 0; }
        btn.disabled = false;
        btn.textContent = '입장하기! ✨';
        showPlay();
        Audio.play('join');
      });
    }).catch(function (e) {
      console.warn('[LPB] 연결 실패', e);
      btn.disabled = false;
      btn.textContent = '입장하기! ✨';
      err.textContent = '실시간 서버에 연결하지 못했어요. 잠시 후 다시 시도하거나 선생님께 알려 주세요.';
    });
  }

  /* ---------------- 플레이 화면 ---------------- */
  function showPlay() {
    showView('viewPlay');
    $('pEmblem').innerHTML = LPB.emblemMarkup(identity.icon, 'emb--sm');
    $('pName').textContent = identity.name;
    $('pRoom').textContent = room;
    renderMyStats();
    overlayMode = '__init__'; // 강제로 다시 그리기

    if (currentState) {
      handleState(currentState);
    } else {
      renderOverlay('waiting');
      clearTimeout(noSignalTimer);
      noSignalTimer = setTimeout(function () {
        if (!currentState) renderOverlay('nosignal');
      }, 2200);
    }
  }

  function handleState(s) {
    if (!s) return;
    var prev = currentState;
    currentState = s;

    // 새 라운드 감지 → 내 점수/콤보 초기화 (호스트가 roundId 를 올림)
    if (myRoundId === null) {
      myRoundId = Number(s.roundId) || 0;
    } else if ((Number(s.roundId) || 0) !== myRoundId) {
      myRoundId = Number(s.roundId) || 0;
      resetMyRound();
      lastResultRound = null;
    }

    // 주기도문 단계 문구
    var idx = clamp(Number(s.phaseIdx) || 0, 0, 2);
    if (idx !== shownPhaseIdx) {
      var first = shownPhaseIdx === -1;
      shownPhaseIdx = idx;
      renderVerse(idx, !first);
    }

    updatePlayHUD(s);
    updateOverlay(s, prev);
  }

  function resetMyRound() {
    myHits = 0; myScore = 0; combo = 0; lastHitAt = 0;
    if (comboTimer) { clearTimeout(comboTimer); comboTimer = null; }
    if (playerSync) playerSync.resetScore(myRoundId);
    renderMyStats();
  }

  function renderVerse(idx, animate) {
    var ph = LPB.PHASES[idx] || LPB.PHASES[0];
    var el = $('pVerse');
    el.textContent = '“' + ph.verse + '”';
    el.className = 'p-verse p-verse--' + idx + (animate ? ' is-pop' : '');
    $('pPhase').textContent = ph.tag + ' · ' + ph.name;
  }

  function updatePlayHUD(s) {
    var max = Math.max(1, Number(s.bossMaxHp) || 1);
    var hp = clamp(Number(s.bossHp) || 0, 0, max);
    var pct = Math.round(hp / max * 100);
    $('pHpFill').style.width = (hp / max * 100).toFixed(2) + '%';
    $('pHpPct').textContent = pct + '%';
    var timeLeft = Math.max(0, Number(s.timeLeft) || 0);
    var tm = $('pTimer');
    tm.textContent = '⏱ ' + LPB.fmtTime(timeLeft);
    tm.classList.toggle('is-low', timeLeft <= 10 && s.phase === 'battle');

    // 보스 단계 표정/금 가기
    var idx = clamp(Number(s.phaseIdx) || 0, 0, 2);
    var art = $('pBossArt');
    art.classList.remove('boss--p0', 'boss--p1', 'boss--p2');
    art.classList.add('boss--p' + idx);
    var dmg = 1 - hp / max;
    for (var i = 0; i < crackNodes.length; i++) {
      var reveal = clamp((dmg - i * 0.085) / 0.15, 0, 1);
      crackNodes[i].style.strokeDashoffset = (1 - reveal).toFixed(3);
    }
    if (s.phase === 'victory') art.classList.add('is-defeated');
    else art.classList.remove('is-defeated');
  }

  function updateOverlay(s, prev) {
    if (s.phase === 'battle') {
      renderOverlay('');
      return;
    }
    if (s.phase === 'victory') {
      renderOverlay('victory');
      if (lastResultRound !== s.roundId) {
        lastResultRound = s.roundId;
        Audio.play('victory');
      }
      return;
    }
    if (s.phase === 'timeup') {
      renderOverlay('timeup');
      if (lastResultRound !== s.roundId) {
        lastResultRound = s.roundId;
        Audio.play('timeup');
      }
      return;
    }
    // lobby
    renderOverlay('waiting');
  }

  function renderOverlay(mode) {
    var ov = $('pOverlay');
    if (mode === '') {
      ov.hidden = true;
      overlayMode = '';
      return;
    }
    if (mode === overlayMode) return;
    overlayMode = mode;
    ov.hidden = false;

    var card = $('pOverlayCard');
    card.className = 'p-overlay__card p-overlay__card--' + mode;

    var title = $('overlayTitle'), verse = $('overlayVerse'), sub = $('overlaySub');
    var art = $('overlayArt'), stats = $('overlayStats'), wait = $('overlayWait'), dots = $('overlayDots');

    stats.hidden = true;
    dots.hidden = true;
    wait.hidden = true;
    card.classList.remove('is-victory');

    if (mode === 'waiting' || mode === 'nosignal') {
      art.innerHTML = LPB.emblemMarkup(identity ? identity.icon : 'shield', 'ov-emb');
      title.textContent = mode === 'nosignal' ? '진행자 화면을 기다리는 중…' : '준비 완료!';
      verse.textContent = '';
      verse.hidden = true;
      sub.textContent = mode === 'nosignal'
        ? '선생님이 진행자 화면(host)을 열면 바로 시작돼요!'
        : '선생님이 “게임 시작!”을 누르길 기다리는 중이에요…';
      dots.hidden = false;
      wait.hidden = false;
      wait.textContent = (playerSync && playerSync.mode === 'demo')
        ? '💡 데모 모드: 같은 브라우저(PC)에서 진행자 화면이 열려 있어야 연결돼요.'
        : '💡 게임이 시작되면 큰 금빛 버튼이 나타나요!';
    } else if (mode === 'victory') {
      card.classList.add('is-victory');
      art.textContent = '🏆';
      title.textContent = '빅토리! ✨';
      verse.hidden = false;
      verse.textContent = '“' + LPB.VICTORY_VERSE + '”';
      sub.textContent = '유혹과 악의 벽을 무찔렀어요!';
      stats.hidden = false;
      stats.innerHTML = '<span>내가 보낸 빛 <b>' + LPB.fmt(myScore) + '</b></span><span>공격 <b>' + LPB.fmt(myHits) + '</b>번</span>';
      wait.hidden = false;
      wait.textContent = '진행자 화면에서 빛의 용사 순위를 확인해요!';
    } else if (mode === 'timeup') {
      art.textContent = '⏰';
      title.textContent = '시간 종료!';
      verse.hidden = false;
      var pi = currentState ? LPB.phaseIndexFor(currentState.bossHp, currentState.bossMaxHp) : 0;
      verse.textContent = '“' + LPB.PHASES[pi].verse + '”';
      sub.textContent = '아쉽지만 여기까지! 다음엔 꼭 무찔러요';
      stats.hidden = false;
      stats.innerHTML = '<span>내가 보낸 빛 <b>' + LPB.fmt(myScore) + '</b></span><span>공격 <b>' + LPB.fmt(myHits) + '</b>번</span>';
      wait.hidden = false;
      wait.textContent = '진행자 화면에서 순위를 확인해요!';
    }
  }

  function renderMyStats() {
    $('pMyScore').textContent = LPB.fmt(myScore);
    $('pMyHits').textContent = LPB.fmt(myHits);
    $('pCombo').textContent = String(combo);
    $('pCombo').parentNode.classList.toggle('is-hot', combo >= 3);
  }

  /* ---------------- 공격! ---------------- */
  function doAttack(source) {
    if (!playerSync || !currentState || currentState.phase !== 'battle') return;
    if (overlayMode !== '') return;

    var now = perfNow();
    if (now - lastHitAt <= LPB.COMBO_WINDOW_MS) combo += 1; else combo = 1;
    lastHitAt = now;

    var crit = Math.random() < LPB.CRIT_RATE;
    var amount = crit ? LPB.CRIT_DAMAGE : 1;
    myHits += 1;
    myScore += amount;
    playerSync.attack(amount);

    renderMyStats();
    spawnBurst(crit);
    floatHit(amount, crit);

    if (combo >= 3) {
      var fx = $('comboPop');
      fx.textContent = '콤보 ×' + combo + '!';
      fx.classList.remove('is-pop'); void fx.offsetWidth; fx.classList.add('is-pop');
    }

    Audio.play(crit ? 'crit' : 'hit');
    if (navigator.vibrate) {
      try { navigator.vibrate(crit ? [16, 26, 22] : 12); } catch (e) { /* noop */ }
    }

    // 보스가 움찔
    var art = $('pBossArt');
    if (art) {
      art.classList.remove('is-hit'); void art.offsetWidth; art.classList.add('is-hit');
      clearTimeout(doAttack._hitT);
      doAttack._hitT = setTimeout(function () { art.classList.remove('is-hit'); }, 220);
    }
    bumpShake(crit ? 5 : 2);

    clearTimeout(comboTimer);
    comboTimer = setTimeout(function () {
      if (perfNow() - lastHitAt >= LPB.COMBO_WINDOW_MS) {
        combo = 0;
        renderMyStats();
      }
    }, LPB.COMBO_WINDOW_MS + 60);
  }

  function spawnBurst(crit) {
    var layer = $('burstLayer');
    if (!layer) return;
    var btn = $('smashBtn');
    var rim = (btn && btn.offsetWidth ? btn.offsetWidth : 200) / 2 + 4;   // 버튼 테두리에서 터뜨려 어두운 배경 위에서도 잘 보이게
    var n = crit ? 12 : 8;
    for (var i = 0; i < n; i++) {
      var s = document.createElement('i');
      s.className = 'spark' + (crit ? ' spark--crit' : '');
      var ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.7;
      var rr = rim + Math.random() * (crit ? 26 : 14);
      s.style.left = 'calc(50% + ' + (Math.cos(ang) * rr).toFixed(0) + 'px)';
      s.style.top = 'calc(50% + ' + (Math.sin(ang) * rr * 0.92).toFixed(0) + 'px)';
      var dist = 26 + Math.random() * (crit ? 90 : 55);
      s.style.setProperty('--tx', (Math.cos(ang) * dist).toFixed(0) + 'px');
      s.style.setProperty('--ty', (Math.sin(ang) * dist * 0.9).toFixed(0) + 'px');
      s.style.setProperty('--sz', (crit ? 18 + Math.random() * 12 : 12 + Math.random() * 10).toFixed(0) + 'px');
      layer.appendChild(s);
      (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 560); })(s);
    }
    // 오래된 파티클 정리
    while (layer.children.length > 48) layer.removeChild(layer.firstChild);
  }

  function floatHit(amount, crit) {
    var layer = $('burstLayer');
    if (!layer) return;
    var el = document.createElement('span');
    el.className = 'hit-float' + (crit ? ' hit-float--crit' : '');
    el.textContent = crit ? ('치명타! +' + amount) : ('+' + amount);
    el.style.left = (34 + Math.random() * 32) + '%';
    el.style.top = (8 + Math.random() * 12) + '%';
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 780);
  }

  function bumpShake(amp) {
    shakeAmp = Math.max(shakeAmp, amp);
    if (shakeRaf) return;
    shakeRaf = true;
    requestAnimationFrame(function frame() {
      var art = $('pBossArt');
      if (shakeAmp > 0.2) {
        if (art) art.style.setProperty('--p-shake', ((Math.random() * 2 - 1) * shakeAmp).toFixed(1) + 'px');
        shakeAmp *= 0.82;
        requestAnimationFrame(frame);
      } else {
        shakeAmp = 0;
        if (art) art.style.setProperty('--p-shake', '0px');
        shakeRaf = false;
      }
    });
  }

  /* ---------------- 흔들기 센서 ---------------- */
  function setSensorState(state) {
    var btn = $('sensorBtn'), hint = $('sensorHint');
    btn.classList.remove('is-on');
    if (state === 'on') {
      btn.textContent = '📳 흔들기 센서 켜짐 ✓';
      btn.classList.add('is-on');
      hint.textContent = '휴대폰을 좌우로 흔들어 공격! 큰 버튼도 계속 눌러도 돼요';
    } else if (state === 'denied') {
      btn.textContent = '📳 센서 권한이 거부됐어요';
      hint.textContent = '큰 버튼을 눌러 공격해요! (아이폰은 설정에서 동작 접근을 허용할 수 있어요)';
    } else if (state === 'silent') {
      btn.textContent = '📳 센서 반응 없음';
      hint.textContent = '이 기기에서는 흔들기 반응이 없어요. 큰 버튼을 눌러 공격!';
    } else if (state === 'unsupported') {
      btn.textContent = '📳 센서 사용 불가';
      hint.textContent = '이 브라우저는 흔들기를 지원하지 않아요. 큰 버튼을 눌러 공격!';
    } else {
      btn.textContent = '📳 흔들기 센서 켜기';
      hint.textContent = '버튼을 누르거나 휴대폰을 흔들어 공격!';
    }
  }

  function enableSensor() {
    if (sensorOn) return;
    var DME = window.DeviceMotionEvent;
    if (typeof DME === 'undefined') { setSensorState('unsupported'); return; }

    function start() {
      gotMotion = false;
      lastAcc = null;
      window.addEventListener('devicemotion', onMotion, { passive: true });
      sensorOn = true;
      setSensorState('on');
      setTimeout(function () {
        if (sensorOn && !gotMotion) setSensorState('silent');
      }, 1800);
    }

    if (typeof DME.requestPermission === 'function') {
      // iOS 13+ : 사용자 제스처(버튼 클릭) 안에서만 권한 요청 가능
      try {
        DME.requestPermission().then(function (res) {
          if (res === 'granted') start(); else setSensorState('denied');
        }).catch(function () { setSensorState('denied'); });
      } catch (e) { setSensorState('unsupported'); }
    } else {
      start();
    }
  }

  function onMotion(ev) {
    var a = ev.accelerationIncludingGravity || ev.acceleration;
    if (!a || a.x == null) return;
    gotMotion = true;
    if (lastAcc) {
      var delta = Math.abs(a.x - lastAcc.x) + Math.abs(a.y - lastAcc.y) + Math.abs(a.z - lastAcc.z);
      var now = perfNow();
      if (delta > 15 && now - lastShakeAt > 150) {
        lastShakeAt = now;
        doAttack('shake');
      }
    }
    lastAcc = { x: a.x, y: a.y, z: a.z };
  }

  /* ---------------- 테스트/디버그용 ---------------- */
  window.__lpbPlayer = {
    get state() { return currentState; },
    get me() { return playerSync && playerSync.player; },
    get mode() { return playerSync ? playerSync.mode : null; },
    get overlay() { return overlayMode; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})();
