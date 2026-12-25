/* =====================================================================
 *  game-data.js — 「유혹·악의 벽 물리치기」 공용 데이터 & 작은 도우미
 *  host.html / index.html 둘 다에서 사용해요.
 * ===================================================================== */
(function (global) {
  'use strict';

  var LPB = global.LPB = global.LPB || {};

  /* ---------- 행사 브랜딩 (모든 화면에 표시) ---------- */
  LPB.EVENT = {
    church: '대구칠곡중앙교회 다니엘 초등부',
    event: '겨울성경학교 1월 22일 ~ 23일',
    churchShort: '대구칠곡중앙교회 다니엘 초등부',
    eventShort: '겨울성경학교 1월 22일 ~ 23일'
  };
  LPB.GAME_TITLE = '유혹·악의 벽 물리치기';

  /* ---------- 주기도문 3단계 + 승리 구절 ---------- */
  LPB.PHASES = [
    {
      step: 1,
      tag: '1단계',
      name: '일용할 양식',
      verse: '오늘 우리에게 일용할 양식을 주시옵고',
      palette: '#8b6bff'
    },
    {
      step: 2,
      tag: '2단계',
      name: '용서',
      verse: '우리가 우리에게 죄 지은 자를 사하여 준 것 같이 우리 죄를 사하여 주시옵고',
      palette: '#b06bff'
    },
    {
      step: 3,
      tag: '3단계',
      name: '시험과 악에서',
      verse: '우리를 시험에 들게 하지 마시고 다만 악에서 구하시옵소서',
      palette: '#ff8a3d'
    }
  ];
  LPB.VICTORY_VERSE = '나라와 권세와 영광이 아버지께 영원히 있사옵나이다. 아멘!';

  /* ---------- 벽 체력(난이도) / 제한 시간 ---------- */
  LPB.DIFFICULTIES = [
    { id: 'easy', label: '쉬움', hp: 1500, hint: '1,500' },
    { id: 'normal', label: '보통', hp: 3000, hint: '3,000' },
    { id: 'hard', label: '도전', hp: 5000, hint: '5,000' }
  ];
  LPB.TIMERS = [60, 90, 120];

  /* ---------- 빛의 문장(엠블럼) 8종 — 외부 이미지 없이 SVG로 그려요 ---------- */
  LPB.EMBLEMS = [
    {
      id: 'shield', name: '방패', color: '#4a72ff',
      glyph: '<path d="M32 10l21 7.4v15.2c0 13.2-8.4 21.6-21 25.4-12.6-3.8-21-12.2-21-25.4V17.4z" fill="#fff"/>' +
             '<path d="M32 18.5l13.2 4.6v9.6c0 8.1-5.2 13.6-13.2 16.4-8-2.8-13.2-8.3-13.2-16.4v-9.6z" fill="#4a72ff"/>' +
             '<path d="M32 23.5l2.7 5.6 6.1.8-4.4 4.2 1.1 6-5.5-3-5.5 3 1.1-6-4.4-4.2 6.1-.8z" fill="#fff"/>'
    },
    {
      id: 'star', name: '별빛', color: '#f5a800',
      glyph: '<path d="M32 8l7.3 14.8 16.3 2.4-11.8 11.5 2.8 16.3L32 45.3 17.4 53l2.8-16.3L8.4 25.2l16.3-2.4z" fill="#fff"/>' +
             '<path d="M32 22l2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.9z" fill="#f5a800"/>'
    },
    {
      id: 'sun', name: '햇살', color: '#ff7d2e',
      glyph: '<circle cx="32" cy="32" r="10.5" fill="#fff"/>' +
             '<g stroke="#fff" stroke-width="4.6" stroke-linecap="round" fill="none">' +
             '<path d="M32 8v6.5M32 49.5V56M8 32h6.5M49.5 32H56M15 15l4.6 4.6M44.4 44.4L49 49M49 15l-4.6 4.6M19.6 44.4L15 49"/></g>'
    },
    {
      id: 'rainbow', name: '무지개', color: '#a66bff',
      glyph: '<path d="M11 46a21 21 0 0 1 42 0" fill="none" stroke="#fff" stroke-width="5.6" stroke-linecap="round"/>' +
             '<path d="M20 46a12 12 0 0 1 24 0" fill="none" stroke="#fff" stroke-width="5.6" stroke-linecap="round"/>' +
             '<circle cx="32" cy="46" r="3.6" fill="#fff"/>'
    },
    {
      id: 'candle', name: '촛불', color: '#1fb3a1',
      glyph: '<rect x="24.5" y="31" width="15" height="20" rx="4.5" fill="#fff"/>' +
             '<rect x="30.8" y="26" width="2.4" height="6" fill="#fff"/>' +
             '<path d="M32 8.5c-5.4 7.4-4.6 12.6 0 16 4.6-3.4 5.4-8.6 0-16z" fill="#fff"/>' +
             '<path d="M32 16c-2.3 3.2-2 5.4 0 6.9 2-1.5 2.3-3.7 0-6.9z" fill="#1fb3a1"/>'
    },
    {
      id: 'heart', name: '사랑', color: '#ff5d8f',
      glyph: '<path d="M32 53C13 39.5 9.5 26 18.6 19.2 25.6 14 32 19 32 25.2 32 19 38.4 14 45.4 19.2 54.5 26 51 39.5 32 53z" fill="#fff"/>' +
             '<path d="M22 27.5c1.6-2.8 4.4-3.6 6.8-1.8" fill="none" stroke="#ff5d8f" stroke-width="3" stroke-linecap="round"/>'
    },
    {
      id: 'bolt', name: '번개', color: '#00a9d6',
      glyph: '<path d="M37.5 7L15 37.5h13.4L25.6 57 49 26.5H35.2z" fill="#fff" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>'
    },
    {
      id: 'sprout', name: '새싹', color: '#4fae42',
      glyph: '<path d="M32 53V29" stroke="#fff" stroke-width="5" stroke-linecap="round"/>' +
             '<path d="M32 31C32 20.5 24 13.5 12.5 13.5 12.5 24 20.5 31 32 31z" fill="#fff"/>' +
             '<path d="M32 37.5c0-8.7 7.2-14.6 18-14.6 0 8.7-7.2 14.6-18 14.6z" fill="#fff"/>'
    }
  ];
  LPB.EMBLEM_MAP = {};
  LPB.EMBLEMS.forEach(function (e) { LPB.EMBLEM_MAP[e.id] = e; });

  /* ---------- 가상 친구 19명 (혼자서도 20명처럼 테스트) ---------- */
  LPB.VIRTUAL_FRIENDS = [
    { name: '믿음이', icon: 'shield' }, { name: '소망이', icon: 'star' },
    { name: '사랑이', icon: 'heart' }, { name: '기쁨이', icon: 'sun' },
    { name: '평화야', icon: 'sprout' }, { name: '다니엘', icon: 'bolt' },
    { name: '예은', icon: 'star' }, { name: '하준', icon: 'shield' },
    { name: '서아', icon: 'rainbow' }, { name: '지우', icon: 'candle' },
    { name: '민서', icon: 'heart' }, { name: '도윤', icon: 'bolt' },
    { name: '수아', icon: 'sun' }, { name: '지호', icon: 'sprout' },
    { name: '하은', icon: 'rainbow' }, { name: '유진', icon: 'candle' },
    { name: '은총이', icon: 'star' }, { name: '찬양이', icon: 'shield' },
    { name: '아멘이', icon: 'candle' }
  ];

  /* ---------- 게임 규칙 상수 ---------- */
  LPB.CRIT_RATE = 0.08;       // 치명타 확률
  LPB.CRIT_DAMAGE = 5;        // 치명타가 주는 빛
  LPB.COMBO_WINDOW_MS = 1300; // 콤보 유지 시간

  /* ---------- 도우미 함수 ---------- */
  LPB.getEmblem = function (id) { return LPB.EMBLEM_MAP[id] || LPB.EMBLEMS[0]; };

  LPB.emblemMarkup = function (id, cls) {
    var e = LPB.getEmblem(id);
    return '<span class="emb ' + (cls || '') + '" style="--emb:' + e.color + '" aria-label="' + e.name + '" title="' + e.name + '">' +
      '<svg viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle cx="32" cy="32" r="32" fill="' + e.color + '"/>' +
      '<g class="emb__glyph">' + e.glyph + '</g>' +
      '</svg></span>';
  };

  LPB.escapeHTML = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  LPB.fmt = function (n) { return Number(n || 0).toLocaleString('ko-KR'); };

  LPB.fmtTime = function (sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };

  // 체력 비율로 현재 단계(0·1·2) 계산 — 100~66%: 1단계, 66~33%: 2단계, 33~0%: 3단계
  LPB.phaseIndexFor = function (hp, maxHp) {
    var r = maxHp > 0 ? Math.max(0, hp) / maxHp : 0;
    if (r > 0.66) return 0;
    if (r > 0.33) return 1;
    return 2;
  };

  LPB.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- 먹구름 벽 보스 SVG (한 문서에 여러 개를 그려도 되도록 id 를 매번 새로 만듦) ---------- */
  var _bossUid = 0;
  LPB.bossMarkup = function () {
    var u = '_' + (++_bossUid);
    var ID = function (name) { return name + u; };
    var U = function (name) { return 'url(#' + name + u + ')'; };
    return '' +
    '<svg class="boss-svg" viewBox="0 0 640 500" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="' + ID('lpbBossFill') + '" cx="46%" cy="26%" r="86%">' +
          '<stop offset="0" stop-color="#8870d8"/>' +
          '<stop offset="0.36" stop-color="#5a43a6"/>' +
          '<stop offset="0.72" stop-color="#3a2b7a"/>' +
          '<stop offset="1" stop-color="#281e5c"/>' +
        '</radialGradient>' +
        '<radialGradient id="' + ID('lpbBossBelly') + '" cx="50%" cy="76%" r="56%">' +
          '<stop offset="0" stop-color="#a996f5" stop-opacity=".34"/>' +
          '<stop offset="1" stop-color="#a996f5" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<linearGradient id="' + ID('lpbCrackGold') + '" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#fff7c9"/>' +
          '<stop offset="0.5" stop-color="#ffd84a"/>' +
          '<stop offset="1" stop-color="#ff9a2e"/>' +
        '</linearGradient>' +
        '<radialGradient id="' + ID('lpbEyeWhite') + '" cx="45%" cy="32%" r="78%">' +
          '<stop offset="0" stop-color="#ffffff"/>' +
          '<stop offset="1" stop-color="#e4dcff"/>' +
        '</radialGradient>' +
        '<filter id="' + ID('lpbGlowGold') + '" x="-60%" y="-60%" width="220%" height="220%">' +
          '<feGaussianBlur stdDeviation="4.2" result="b"/>' +
          '<feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
        '</filter>' +
        '<filter id="' + ID('lpbSoft') + '" x="-40%" y="-40%" width="180%" height="180%">' +
          '<feGaussianBlur stdDeviation="16"/>' +
        '</filter>' +
        '<mask id="' + ID('lpbBossMask') + '" maskUnits="userSpaceOnUse" x="0" y="0" width="640" height="500">' +
          '<g fill="#ffffff">' +
            /* 팔처럼 솟은 구름 덩어리 */
            '<circle cx="62" cy="308" r="34"/><circle cx="88" cy="284" r="30"/>' +
            '<circle cx="578" cy="308" r="34"/><circle cx="552" cy="284" r="30"/>' +
            /* 꼭대기 봉우리 */
            '<circle cx="320" cy="104" r="62"/><circle cx="258" cy="148" r="56"/><circle cx="382" cy="148" r="56"/>' +
            /* 위쪽 */
            '<circle cx="200" cy="196" r="66"/><circle cx="320" cy="168" r="88"/><circle cx="440" cy="196" r="66"/>' +
            /* 가운데 */
            '<circle cx="136" cy="268" r="66"/><circle cx="240" cy="272" r="78"/><circle cx="350" cy="258" r="88"/>' +
            '<circle cx="460" cy="268" r="74"/><circle cx="518" cy="286" r="56"/>' +
            /* 아래 */
            '<circle cx="122" cy="348" r="74"/><circle cx="205" cy="386" r="78"/><circle cx="320" cy="392" r="84"/>' +
            '<circle cx="435" cy="386" r="78"/><circle cx="518" cy="348" r="74"/>' +
            '<rect x="96" y="250" width="448" height="186" rx="74"/>' +
          '</g>' +
        '</mask>' +
      '</defs>' +
      /* 바닥 그림자 */
      '<ellipse cx="320" cy="474" rx="236" ry="20" fill="#0b0730" opacity=".55"/>' +
      /* 몸통 (마스크로 구름 실루엣 합치기) */
      '<g class="boss-svg__body" mask="' + U('lpbBossMask') + '">' +
        '<rect x="0" y="0" width="640" height="500" fill="' + U('lpbBossFill') + '"/>' +
        '<ellipse cx="320" cy="410" rx="250" ry="130" fill="' + U('lpbBossBelly') + '"/>' +
        '<ellipse cx="238" cy="128" rx="120" ry="66" fill="#c3b3ff" opacity=".2" filter="' + U('lpbSoft') + '"/>' +
        '<ellipse cx="420" cy="392" rx="120" ry="60" fill="#1c1450" opacity=".4" filter="' + U('lpbSoft') + '"/>' +
        /* 금 간 자리 (피해 비율만큼 차례로 드러남) */
        '<g class="boss-svg__cracks" fill="none" stroke="' + U('lpbCrackGold') + '" stroke-width="5.5" ' +
          'stroke-linecap="round" stroke-linejoin="round" filter="' + U('lpbGlowGold') + '">' +
          '<path class="crack" pathLength="1" d="M318 42 L298 100 L332 128 L314 160"/>' +
          '<path class="crack" pathLength="1" d="M152 150 L188 176 L176 206 L198 232"/>' +
          '<path class="crack" pathLength="1" d="M490 154 L456 184 L468 214 L446 240"/>' +
          '<path class="crack" pathLength="1" d="M64 300 L138 322 L170 360 L240 372"/>' +
          '<path class="crack" pathLength="1" d="M604 288 L536 312 L508 352 L452 372"/>' +
          '<path class="crack" pathLength="1" d="M210 420 L250 444 L238 476"/>' +
          '<path class="crack" pathLength="1" d="M300 426 L334 452 L322 486"/>' +
          '<path class="crack" pathLength="1" d="M420 420 L392 448 L410 480"/>' +
        '</g>' +
      '</g>' +
      /* 구름 조각 윤곽선 (살짝 보이는 봉긋한 결) */
      '<g class="boss-svg__puffs" fill="none" stroke="#c3b3ff" stroke-opacity=".16" stroke-width="3">' +
        '<circle cx="200" cy="196" r="66"/><circle cx="320" cy="168" r="88"/><circle cx="440" cy="196" r="66"/>' +
        '<circle cx="136" cy="268" r="66"/><circle cx="240" cy="272" r="78"/><circle cx="350" cy="258" r="88"/>' +
        '<circle cx="460" cy="268" r="74"/><circle cx="122" cy="348" r="74"/><circle cx="205" cy="386" r="78"/>' +
        '<circle cx="320" cy="392" r="84"/><circle cx="435" cy="386" r="78"/><circle cx="518" cy="348" r="74"/>' +
      '</g>' +
      /* 얼굴 — 장난스럽고 살짝 덜렁대는 표정 */
      '<g class="boss-svg__face">' +
        '<path class="boss-brow boss-brow--l" d="M196 206 Q238 174 292 200" fill="none" stroke="#221a58" stroke-width="15" stroke-linecap="round"/>' +
        '<path class="boss-brow boss-brow--r" d="M348 200 Q402 174 444 206" fill="none" stroke="#221a58" stroke-width="15" stroke-linecap="round"/>' +
        '<g class="boss-eye boss-eye--l">' +
          '<ellipse cx="252" cy="258" rx="46" ry="48" fill="' + U('lpbEyeWhite') + '"/>' +
          '<g class="boss-pupil"><circle cx="260" cy="265" r="19" fill="#2a1f68"/><circle cx="266" cy="258" r="6.6" fill="#fff"/></g>' +
        '</g>' +
        '<g class="boss-eye boss-eye--r">' +
          '<ellipse cx="388" cy="258" rx="43" ry="45" fill="' + U('lpbEyeWhite') + '"/>' +
          '<g class="boss-pupil"><circle cx="380" cy="265" r="18" fill="#2a1f68"/><circle cx="386" cy="259" r="6.2" fill="#fff"/></g>' +
        '</g>' +
        '<ellipse cx="196" cy="324" rx="27" ry="15" fill="#ff8fc0" opacity=".3"/>' +
        '<ellipse cx="446" cy="324" rx="27" ry="15" fill="#ff8fc0" opacity=".3"/>' +
        '<path class="boss-mouth" d="M286 330 q18 17 36 0 q18 -17 36 0" fill="none" stroke="#221a58" stroke-width="10" stroke-linecap="round"/>' +
      '</g>' +
    '</svg>';
  };

  /* ---------- 색종이(confetti) 뿌리기 ---------- */
  LPB.confettiColors = ['#ffd447', '#ff8a3d', '#ff5d8f', '#7fd7ff', '#8b6bff', '#5ef2c2', '#ffffff'];
  LPB.spawnConfetti = function (container, count) {
    if (!container) return;
    container.innerHTML = '';
    for (var i = 0; i < (count || 70); i++) {
      var c = document.createElement('i');
      var size = 0.5 + Math.random() * 0.65;
      c.className = 'confetti' + (Math.random() < 0.35 ? ' confetti--round' : '');
      c.style.left = (Math.random() * 100) + '%';
      c.style.background = LPB.confettiColors[i % LPB.confettiColors.length];
      c.style.width = (size * 0.62) + 'rem';
      c.style.height = (size * 1.05) + 'rem';
      c.style.setProperty('--dx', ((Math.random() - 0.5) * 14) + 'rem');
      c.style.setProperty('--rot', (Math.random() * 900 - 450) + 'deg');
      c.style.animationDuration = (3.6 + Math.random() * 3.4) + 's';
      c.style.animationDelay = (-Math.random() * 7) + 's';
      container.appendChild(c);
    }
  };

})(typeof window !== 'undefined' ? window : this);
