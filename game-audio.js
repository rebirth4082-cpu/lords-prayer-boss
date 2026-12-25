/* =====================================================================
 *  game-audio.js — Web Audio API 로 만드는 신나는 효과음 (외부 파일 0개)
 *  LPBAudio.play('hit') 처럼 쓰고, 🔇 버튼으로 음소거를 바꿔요.
 * ===================================================================== */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'lpb_sound_muted';
  var ctx = null;
  var master = null;
  var muted = false;
  try { muted = global.localStorage.getItem(STORAGE_KEY) === '1'; } catch (e) { /* noop */ }
  var listeners = [];
  var lastAt = {};

  // 도레미파솔라시 — 밝은 5음 음계 (C D E G A)
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  function ensure() {
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; return null; }
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* noop */ } }
    return ctx;
  }

  function tone(freq, startIn, dur, opt) {
    if (!ctx) return;
    opt = opt || {};
    var t0 = ctx.currentTime + (startIn || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = opt.type || 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    if (opt.to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, opt.to), t0 + dur);
    var vol = opt.vol == null ? 0.16 : opt.vol;
    var attack = opt.attack == null ? 0.012 : opt.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  var SFX = {
    click: function () { tone(720, 0, 0.06, { type: 'triangle', vol: 0.1 }); },
    join: function () {
      tone(660, 0, 0.09, { type: 'sine', vol: 0.16 });
      tone(880, 0.08, 0.14, { type: 'sine', vol: 0.16 });
    },
    start: function () {
      tone(280, 0, 0.34, { type: 'sawtooth', vol: 0.1, to: 1040 });
      tone(1046.5, 0.3, 0.18, { type: 'triangle', vol: 0.15 });
      tone(1318.5, 0.4, 0.22, { type: 'triangle', vol: 0.14 });
    },
    hit: function () {
      var f = PENTA[Math.floor(Math.random() * PENTA.length)];
      tone(f, 0, 0.085, { type: 'triangle', vol: 0.13 });
      tone(f * 2, 0, 0.05, { type: 'sine', vol: 0.05 });
    },
    crit: function () {
      tone(1046.5, 0, 0.12, { type: 'triangle', vol: 0.16 });
      tone(1568.0, 0.05, 0.14, { type: 'triangle', vol: 0.15 });
      tone(2093.0, 0.1, 0.22, { type: 'sine', vol: 0.12 });
    },
    phase: function () {
      var arp = [523.25, 659.25, 783.99, 1046.5];
      arp.forEach(function (f, i) { tone(f, i * 0.085, 0.16, { type: 'triangle', vol: 0.17 }); });
      tone(261.63, 0, 0.5, { type: 'sine', vol: 0.12 });
      tone(1568.0, 0.34, 0.3, { type: 'sine', vol: 0.09 });
    },
    victory: function () {
      var mel = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0, 2093.0];
      mel.forEach(function (f, i) { tone(f, i * 0.115, 0.2, { type: 'triangle', vol: 0.17 }); });
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f) { tone(f, 0.86, 1.5, { type: 'sine', vol: 0.09, attack: 0.04 }); });
      for (var i = 0; i < 7; i++) {
        tone(PENTA[Math.floor(Math.random() * PENTA.length)] * 2, 0.95 + i * 0.09, 0.16, { type: 'sine', vol: 0.05 });
      }
    },
    timeup: function () {
      [659.25, 523.25, 440.0, 349.23].forEach(function (f, i) { tone(f, i * 0.16, 0.3, { type: 'sine', vol: 0.15 }); });
    },
    tick: function () { tone(1400, 0, 0.045, { type: 'square', vol: 0.05 }); }
  };

  // 같은 소리가 너무 자주 겹치지 않게 최소 간격
  var MIN_GAP = { hit: 45, crit: 60, click: 30, tick: 120 };

  var LPBAudio = {
    unlock: function () { ensure(); },
    play: function (name) {
      if (muted) return;
      var fn = SFX[name];
      if (!fn) return;
      var now = Date.now();
      var gap = MIN_GAP[name] || 0;
      if (gap && lastAt[name] && now - lastAt[name] < gap) return;
      lastAt[name] = now;
      if (!ensure()) return;
      try { fn(); } catch (e) { /* noop */ }
    },
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      try { global.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0'); } catch (e) { /* noop */ }
      listeners.forEach(function (cb) { try { cb(muted); } catch (e) { /* noop */ } });
      if (!muted) { ensure(); this.play('click'); }
    },
    toggle: function () { this.setMuted(!muted); return muted; },
    onChange: function (cb) { listeners.push(cb); },
    paintButton: function (btn) {
      if (!btn) return;
      btn.textContent = muted ? '🔇' : '🔊';
      btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      btn.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
      btn.title = muted ? '소리 켜기' : '소리 끄기';
    }
  };

  global.LPBAudio = LPBAudio;

})(typeof window !== 'undefined' ? window : this);
