'use strict';
/* =====================================================================
   바리스타 2급 실기 가상 실습 — 엔진
   (장면 전환, 끌기·누르기 등 동작 처리, 음성·효과음, 힌트, 설정, 기록)
   ===================================================================== */

/* ---------- 1. 설정값 (위치를 바꾸려면 여기만 고치면 됩니다) ---------- */

// 행주 배치 위치 : x, y = 행주가 놓이는 바닥면 가운데 (장면 좌표 1600×900)
const TOWEL_POSITIONS = {
  steamPlate: { x: 700,  y: 606, name: '머신 왼쪽 앞 상판 (흰 접시 + 스팀행주)' },  // 1. 흰색 젖은 행주 1
  warmer:     { x: 1368, y: 94,  name: '머신 워머 오른쪽' },                       // 2. 갈색 마른 행주 1
  front1:     { x: 1215, y: 612, name: '드립트레이 아래 오른쪽' },                  // 3. 갈색 젖은 행주
  front2:     { x: 1372, y: 612, name: '3번 행주 바로 옆' },                        // 4. 갈색 마른 행주 2
  prepPlate:  { x: 1480, y: 784, name: '작업대 흰 접시 (제자리)' },                  // 5. 흰색 젖은 행주 2
};

// 카메라(장면) : [x, y, 너비, 높이] — 모두 16:9
const CAMS = {
  overview: [0, 0, 1600, 900],             // 1. 전체
  machine:  [500, -40, 1150, 646.88],      // 2. 머신 확대
  grinder:  [0, 20, 1066.67, 600],         // 3. 그라인더 확대 (넉박스·매트·솔 컵, 왼쪽 그룹까지)
  table:    [0, 225, 1200, 675],           // 4. 작업대 확대
  tableR:   [400, 190, 1200, 675],         // 4-2. 작업대 오른쪽 (우유·피처)
  steam:    [480, 90, 800, 450],           // 5. 스티밍 확대 (왼쪽 스팀 노즐)
  pour:     [4000, 0, 1600, 900],          // 6. 푸어링
  judge:    [2000, 0, 1600, 900],          // 7. 심사위원
};
// 사용 기록을 보낼 선생님 구글 설문지 (비워 두면 아무것도 보내지 않음)
//   url  = https://docs.google.com/forms/d/e/....../formResponse
//   나머지 = 각 질문의 entry 번호 (예: 'entry.123456789')
const LOG_FORM = {
  url: 'https://docs.google.com/forms/d/e/1FAIpQLSflT1uXc77amDZSRAk72DuN2XpfwnsvNeOZXe4LRujPpaG-9w/formResponse',
  school: 'entry.153273048',    // 학교
  nick: 'entry.224710908',      // 닉네임
  course: 'entry.2142997932',   // 과정 (준비/시연/정리)
  status: 'entry.228211350',    // 상태 (시작/완료)
};

const CAM_MS = 380;            // 장면 전환 시간 (0.4초 이내)
const SHOT_LINE = 0.68;        // 샷글라스 하얀 선 높이
const PRAISE = ['좋아요!', '잘했어요!', '최고예요!', '멋져요!', '맞아요!'];
const NEXT_SAY_MS = 600;       // 성공 후 다음 안내까지

/* ---------- 2. 공용 도구 ---------- */
const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const pick = a => a[Math.floor(Math.random() * a.length)];
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
const HASH = (location.hash || '').toLowerCase();
const DEBUG = HASH.includes('debug');
const TEST = HASH.includes('autotest');

/* ---------- 3. 저장 (그 기기 안에만, 실패해도 동작) ---------- */
const STORE_KEY = 'barista2-sim-v2';
const DEFAULTS = { text: true, rate: 'normal', hint: '5', wait: 'real', esp: 'detail', name: '', number: '', school: '', nick: '' };
const S = { settings: { ...DEFAULTS }, records: { prep: 0, demo: 0, clean: 0 } };
function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) { const d = JSON.parse(raw); Object.assign(S.settings, d.settings || {}); Object.assign(S.records, d.records || {}); }
  } catch (e) { }
}
function saveStore() { if (TEST) return; try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { } }
const cfg = () => S.settings;
const dur = (real, fast) => cfg().wait === 'fast' ? fast : real;

/* ---------- 4. 효과음 (Web Audio로 생성) ---------- */
let FF = false;   // 빨리감기 중 (소리·애니메이션 생략)
const SND = (() => {
  let ctx = null, out = null, nbuf = null;
  const live = new Set(), dummy = { stop() { } };
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => { }); return ctx; }
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C(); out = ctx.createGain(); out.gain.value = .9; out.connect(ctx.destination);
      nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = nbuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (ctx.state === 'suspended') ctx.resume().catch(() => { });
    } catch (e) { ctx = null; }
    return ctx;
  }
  const ok = () => !FF && init();
  function tone(f, at, len, type = 'sine', vol = .25, f2 = null) {
    try {
      const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012);
      g.gain.exponentialRampToValueAtTime(.0001, t + len);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .05);
    } catch (e) { }
  }
  function osc(len, type, f, vol, lp) {
    try {
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = lp;
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .08);
      o.connect(fl); fl.connect(g); g.connect(out); o.start(t);
      const h = { stop(r = .15) { try { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(.0001, n + r); o.stop(n + r + .05); } catch (e) { } live.delete(h); } };
      live.add(h); if (len > 0) setTimeout(() => h.stop(), len * 1000);
      return h;
    } catch (e) { return dummy; }
  }
  function noise({ len = 1, type = 'bandpass', freq = 1000, q = 1, vol = .2, attack = .05, release = .2, am = 0 }) {
    try {
      const t = ctx.currentTime, s = ctx.createBufferSource();
      s.buffer = nbuf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack);
      let lfo = null;
      if (am) { lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = am; const lg = ctx.createGain(); lg.gain.value = vol * .45; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); }
      s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random());
      const h = {
        stop(r = release) {
          try { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(.0001, n + r); s.stop(n + r + .05); if (lfo) lfo.stop(n + r + .05); } catch (e) { }
          live.delete(h);
        }
      };
      live.add(h); if (len > 0) setTimeout(() => h.stop(), len * 1000);
      return h;
    } catch (e) { return dummy; }
  }
  return {
    unlock() { return init(); },
    ding() { if (!ok()) return; tone(1319, 0, .4, 'sine', .3); tone(1047, .16, .6, 'sine', .3); },
    err() { if (!ok()) return; tone(196, 0, .25, 'square', .17); tone(147, .26, .45, 'square', .17); },
    pop() { if (ok()) tone(520, 0, .14, 'sine', .28, 900); },
    click() { if (ok()) tone(1700, 0, .05, 'square', .07); },
    tick() { if (ok()) tone(1250, 0, .09, 'triangle', .2); },
    thump() { if (!ok()) return; tone(150, 0, .28, 'sine', .7, 45); noise({ len: .07, type: 'lowpass', freq: 900, vol: .4, attack: .002, release: .05 }); },
    water(len) { if (!ok()) return dummy; return noise({ len, type: 'bandpass', freq: 1500, q: .6, vol: .24, attack: .2, release: .4 }); },
    trickle(len) { if (!ok()) return dummy; return noise({ len, type: 'bandpass', freq: 2600, q: 2.5, vol: .1, attack: .4, release: .4, am: 9 }); },
    steam(len) { if (!ok()) return dummy; return noise({ len, type: 'highpass', freq: 3200, q: .7, vol: .2, attack: .04, release: .3, am: 23 }); },
    chik() { if (!ok()) return; noise({ len: .35, type: 'highpass', freq: 2500, q: .8, vol: .28, attack: .01, release: .1, am: 31 }); },
    grind(len) { if (!ok()) return dummy; const a = noise({ len, type: 'bandpass', freq: 1700, q: 1.3, vol: .26, attack: .08, release: .2, am: 36 }); const b = osc(len, 'sawtooth', 92, .09, 600); return { stop() { a.stop(); b.stop(); } }; },
    swish() { if (ok()) noise({ len: .13, type: 'bandpass', freq: 2400, q: .9, vol: .08, attack: .03, release: .08 }); },
    star() { if (!ok()) return; [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, i * .08, .35, 'sine', .2)); },
    applause(len = 3.5) { if (!ok()) return; for (let i = 0; i < len * 30; i++) { const at = Math.random() * len; setTimeout(() => noise({ len: .05, type: 'bandpass', freq: 1300 + Math.random() * 2200, q: 1.4, vol: .1 + Math.random() * .12, attack: .002, release: .04 }), at * 1000); } },
    stopAll() { [...live].forEach(h => h.stop(.08)); }
  };
})();

/* ---------- 5. 음성 (줄 세우지 않음: 말하기 전 항상 cancel) ---------- */
const TTS = { ok: false, voice: null };
try { TTS.ok = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'; } catch (e) { }
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices() || [];
    TTS.voice = vs.find(v => /ko[-_]KR/i.test(v.lang)) || vs.find(v => /^ko/i.test(v.lang)) || TTS.voice || null;
  } catch (e) { }
}
if (TTS.ok) { pickVoice(); try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) { try { speechSynthesis.onvoiceschanged = pickVoice; } catch (_) { } } }
let sayTimer = null;
function speechCancel() { clearTimeout(sayTimer); try { if (TTS.ok) speechSynthesis.cancel(); } catch (e) { } }
// 말하기: 이전 음성은 즉시 끊음. 끝나면(또는 예상 시간이 지나면) resolve
function speak(text) {
  speechCancel();
  if (FF || TEST || !text) return Promise.resolve();
  return new Promise(res => {
    let done = false; const fin = () => { if (!done) { done = true; res(); } };
    const slow = cfg().rate === 'slow';
    const est = 500 + text.length * (slow ? 230 : 170);
    setTimeout(fin, est + (TTS.ok ? 1500 : 0));
    if (!TTS.ok) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR'; if (TTS.voice) u.voice = TTS.voice;
      u.rate = slow ? .8 : 1.05; u.pitch = 1.05;
      u.onend = fin; u.onerror = fin;
      speechSynthesis.speak(u);
    } catch (e) { fin(); }
  });
}
function speakLater(text, ms) { clearTimeout(sayTimer); if (FF || TEST) return; if (ms <= 0) { speak(text); return; } sayTimer = setTimeout(() => speak(text), ms); }
function unlockMedia() {
  SND.unlock();
  if (!TTS.ok) return;
  pickVoice();
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'ko-KR'; speechSynthesis.speak(u); } catch (e) { }
}

/* ---------- 6. 장면 · 물건 상태 ---------- */
let svg, layerScene, layerItems, layerHots, layerFx, layerDbg;
let I = {};            // 모든 물건
const JOBS = {};       // 뒤에서 진행 중인 일 (물 채우기, 추출 등)
let RUN = 0;           // 실행 번호 (다시 시작하면 증가 → 이전 진행은 멈춤)
let CAM = CAMS.overview.slice();
let stageW = 1000;
const ZOFF = { tray: -1000, plate: -40, saucer: -30, spoon: -25, mug: 6, thermo: 2000 };
const MOVABLE = ['towel', 'cup', 'pitcher', 'saucer', 'spoon', 'plate', 'milk'];

function hitOf(it) { const f = HIT[it.kind]; return f ? f(it.p) : null; }
function draw(it) {
  if (!it || !it.g) return;
  let tr = `translate(${it.x.toFixed(1)} ${it.y.toFixed(1)})`;
  if (it.rot) tr += ` rotate(${it.rot.toFixed(1)})`;
  if (it.sc && it.sc !== 1) tr += ` scale(${it.sc})`;
  it.g.setAttribute('transform', tr);
  const key = JSON.stringify(it.p);
  if (key !== it._k) {
    it._k = key;
    const h = hitOf(it);
    it.inner.innerHTML = (h ? `<rect class="hit" x="${h[0]}" y="${h[1]}" width="${h[2]}" height="${h[3]}" fill="#fff" fill-opacity="0.001"/>` : '') + DRAW[it.kind](it.p, it.id);
  }
  it.g.style.opacity = it.op == null ? '' : it.op;
  if (it.carry) for (const c of it.carry) { const o = I[c.id]; if (o) { o.x = it.x + c.dx; o.y = it.y + c.dy; draw(o); } }
}
function add(id, kind, x, y, p = {}, o = {}) {
  const it = { id, kind, x, y, rot: 0, p, ...o };
  const g = el('g', { 'data-item': id }, layerItems);
  it.g = g; it.inner = el('g', { class: 'inner' }, g);
  I[id] = it; draw(it);
  return it;
}
const zKey = it => it.z ?? (it.y + (ZOFF[it.kind] || 0));
function sortItems() { Object.values(I).sort((a, b) => zKey(a) - zKey(b)).forEach(it => layerItems.appendChild(it.g)); }
function setP(id, props) { const it = I[id]; if (!it) return; it.p = { ...it.p, ...props }; draw(it); }
function place(id, x, y, rot = 0) { const it = I[id]; it.x = x; it.y = y; it.rot = rot; draw(it); }
function link(parent, ids) { const p = I[parent]; p.carry = ids.filter(id => I[id]).map(id => ({ id, dx: I[id].x - p.x, dy: I[id].y - p.y })); }
function unlink(parent) { if (I[parent]) I[parent].carry = null; }
function trayRect() { const t = I.tray; return [t.x - 225, t.y - 95, 450, 190]; }
function onTray(id) { const [x, y, w, h] = trayRect(), it = I[id]; return it.x > x && it.x < x + w && it.y > y + 10 && it.y < y + h + 10; }
function linkTray() { link('tray', Object.values(I).filter(it => it.id !== 'tray' && MOVABLE.includes(it.kind) && onTray(it.id)).map(it => it.id)); }
function centerOf(id) {
  const it = I[id], h = hitOf(it) || [-40, -40, 80, 80], c = CTR[it.kind], sc = it.sc || 1;
  return c ? { x: it.x + c[0] * sc, y: it.y + c[1] * sc } : { x: it.x + (h[0] + h[2] / 2) * sc, y: it.y + (h[1] + h[3] / 2) * sc };
}
function itemGeom(id) {
  const it = I[id], h = hitOf(it) || [0, 0, 100, 100], c = centerOf(id), sc = it.sc || 1;
  return { x: c.x, y: c.y, r: Math.max(60, Math.min(h[2], h[3]) * sc / 2 + 12) };
}

// 놓는 자리 : x,y = 물건 기준점이 붙는 곳, cx,cy = 판정·표시 중심, r = 판정 반지름(넉넉하게)
function SP(x, y, o = {}) { return { x, y, cx: o.cx ?? x, cy: o.cy ?? (y + (o.dy ?? -42)), r: o.r ?? 110, rot: o.rot ?? 0, ...o }; }
const G1 = 964, G2 = 1204, GY = 258;   // 그룹헤드 가운데 x, 포터필터 붙는 높이
const SPOTS = {
  // 작업대
  tbl1: SP(560, 776), tbl2: SP(668, 776), tbl3: SP(775, 776), tbl4: SP(868, 776),
  shotBack: SP(960, 760), shotBack1: SP(930, 760, { r: 70 }), shotBack2: SP(990, 760, { r: 70 }), pRest: SP(1330, 815, { dy: -60 }), p2Rest: SP(1210, 815, { dy: -60 }),
  milkRest: SP(1110, 822, { dy: -70 }), stageTable: SP(560, 770, { dy: -30 }), stageCounter: SP(520, 612, { dy: -30 }),
  // 워머
  warm1: SP(750, 92, { r: 85 }), warm2: SP(855, 92, { r: 85 }), warm3: SP(948, 92, { r: 72 }), warm4: SP(1018, 92, { r: 68 }),
  warmP: SP(1112, 92, { dy: -62, r: 90 }), warmX1: SP(1212, 92), warmX2: SP(1266, 92),
  // 머신
  hotOut: SP(805, 455, { dy: -60, r: 115 }),
  group1: SP(G1, 455, { r: 105 }), group1a: SP(G1 - 34, 455, { r: 80 }), group1b: SP(G1 + 40, 455, { r: 80 }),
  pfG1: SP(G1, GY, { dy: 14, r: 115 }), pfG2: SP(G2, GY, { dy: 14, r: 115 }),
  pfHold: SP(G1, 330, { dy: 14, r: 110 }), pfHold2: SP(G2, 330, { dy: 14, r: 110 }),
  group2a: SP(G2 - 48, 455, { r: 85 }), group2b: SP(G2 + 52, 455, { r: 85 }), pfDrip1: SP(735, 372, { dy: 14 }), pfDrip2: SP(1295, 372, { dy: 14 }),
  pfRest: SP(118, 430, { dy: 14, r: 115 }),
  knock: SP(345, 428, { dy: 26, r: 120 }),
  wandL: SP(709, 428, { dy: -28, r: 105 }),
  wandPitch: SP(712, 532, { dy: -60, r: 120 }),
  tamperHome: SP(512, 563),
  brushHome: SP(262, 548),
  drip: { rect: [610, 395, 840, 90], x: 1100, y: 455, cx: 1030, cy: 440, r: 0, snapFn: it => it.kind === 'pitcher' ? { x: 1330, y: 455, rot: 0 } : { x: clamp(it.x, 700, 1180), y: 455, rot: 0 } },
  // 심사위원
  jTray: SP(2800, 712, { dy: -10, r: 160 }), jCup1: SP(2690, 640, { r: 110 }), jCup2: SP(2910, 640, { r: 110 }), jStart: SP(2230, 860),
};
function tgt(to) {
  if (typeof to === 'function') return to();
  if (typeof to === 'string') {
    if (to.startsWith('T.')) { const t = TOWEL_POSITIONS[to.slice(2)]; return SP(t.x, t.y, { dy: -32, r: 105, rr: 80 }); }
    return SPOTS[to];
  }
  return to;
}
// 누르는 곳
const HOTS = {
  gauge: { x: 825, y: 339, r: 56 },
  btn1: { x: 934, y: 149, r: 48 }, btn2: { x: 1173, y: 149, r: 48 }, hotBtn: { x: 818, y: 149, r: 46 },
  steamL: { x: 676, y: 166, r: 58 }, steamR: { x: 1398, y: 166, r: 58 },
  power: { x: 181, y: 407, r: 52 },
};
function toGeom(ref) {
  if (typeof ref === 'function') ref = ref();
  if (typeof ref === 'string') {
    if (HOTS[ref]) return { ...HOTS[ref] };
    if (I[ref]) return itemGeom(ref);
    const t = tgt(ref); return { x: t.cx, y: t.cy, r: t.r };
  }
  return ref;
}

/* ---------- 7. 시간·움직임 (다시 시작하면 이전 것은 멈춤) ---------- */
function sleep(ms) {
  if (FF) return Promise.resolve();
  const run = RUN;
  return new Promise(r => setTimeout(() => { if (run === RUN) r(); }, ms));
}
function getK(o, k) { return k.split('.').reduce((a, b) => a == null ? a : a[b], o); }
function setK(o, k, v) { const ks = k.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) a = a[ks[i]]; a[ks[ks.length - 1]] = v; }
function tween(id, to, ms = 400, ez = ease) {
  const it = typeof id === 'string' ? I[id] : id;
  if (!it) return Promise.resolve();
  if (Object.keys(to).some(k => k.startsWith('p.'))) it.p = { ...it.p };
  if (FF || ms <= 0) { for (const k in to) setK(it, k, to[k]); it.p = { ...it.p }; draw(it); return Promise.resolve(); }
  const from = {}; for (const k in to) from[k] = getK(it, k) ?? 0;
  const run = RUN, t0 = performance.now();
  return new Promise(res => {
    function f(t) {
      if (run !== RUN) return;
      const k = clamp((t - t0) / ms, 0, 1), e = ez(k);
      for (const key in to) { const b = to[key]; setK(it, key, typeof b === 'number' ? lerp(from[key], b, e) : (k >= 1 ? b : from[key])); }
      it.p = { ...it.p }; draw(it);
      if (k < 1) requestAnimationFrame(f); else res();
    }
    requestAnimationFrame(f);
  });
}
function startJob(name, ms, onP) {
  const j = { p: 0 };
  if (FF) { onP && onP(1); j.p = 1; j.done = Promise.resolve(); JOBS[name] = j; return j; }
  const run = RUN, t0 = performance.now();
  j.done = new Promise(res => {
    function f(t) {
      if (run !== RUN) return;
      j.p = clamp((t - t0) / ms, 0, 1); onP && onP(j.p);
      if (j.p < 1) requestAnimationFrame(f); else res();
    }
    requestAnimationFrame(f);
  });
  JOBS[name] = j;
  return j;
}
function applyCam() { svg.setAttribute('viewBox', CAM.map(v => v.toFixed(1)).join(' ')); }
let camName = 'overview';
function moveCam(name) {
  const to = CAMS[name] || CAMS.overview; camName = name;
  if (FF) { CAM = to.slice(); applyCam(); return Promise.resolve(); }
  if (CAM.every((v, i) => Math.abs(v - to[i]) < .5)) return Promise.resolve();
  const from = CAM.slice(), run = RUN, t0 = performance.now();
  const far = Math.abs(from[0] - to[0]) > 1500;   // 다른 장면(심사위원·푸어링)으로는 바로 전환
  if (far) { CAM = to.slice(); applyCam(); return Promise.resolve(); }
  return new Promise(res => {
    function f(t) {
      if (run !== RUN) return;
      const k = ease(clamp((t - t0) / CAM_MS, 0, 1));
      CAM = from.map((v, i) => lerp(v, to[i], k)); applyCam();
      if (k < 1) requestAnimationFrame(f); else res();
    }
    requestAnimationFrame(f);
  });
}
const ppu = () => stageW / CAM[2];
const U = px => px / (ppu() || 1);
function svgPt(e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
function toScreen(p) { const m = svg.getScreenCTM(); return { x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f }; }

/* ---------- 8. 화면 효과 ---------- */
function fxTemp(html, ms) {
  if (FF) return null;
  const g = el('g', {}, layerFx); g.innerHTML = html;
  setTimeout(() => g.remove(), ms);
  return g;
}
function fxCheck(x, y) {
  const s = U(50) / 46;
  fxTemp(`<g transform="translate(${x} ${y}) scale(${s})"><g class="popin"><circle r="46" fill="#2ecc71" stroke="#fff" stroke-width="8"/><path d="M-22,2 L-6,18 L24,-16" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></g></g>`, 1350);
}
function fxX(x, y) {
  const s = U(56) / 46;
  fxTemp(`<g transform="translate(${x} ${y}) scale(${s})"><g class="xmark"><circle r="46" fill="#e74c3c" stroke="#fff" stroke-width="8"/><path d="M-18,-18 L18,18 M18,-18 L-18,18" stroke="#fff" stroke-width="13" stroke-linecap="round"/></g></g>`, 1150);
}
function fxBurst(x, y, r = 70) {
  let s = '';
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .3; s += `<g transform="translate(${(x + Math.cos(a) * r).toFixed(1)} ${(y + Math.sin(a) * r).toFixed(1)})"><g class="burst">${sparkle(0, 0, U(1.1) * 1.2)}</g></g>`; }
  fxTemp(s, 850);
}
function fxGlow(x, y, r = 80) {
  fxTemp(`<g transform="translate(${x} ${y})"><circle class="glow" r="${r}" fill="rgba(46,204,113,.3)" stroke="#2ecc71" stroke-width="${U(8)}"/></g>`, 750);
  fxBurst(x, y, r * .9);
}
function fxEye(x, y) {
  const s = U(46) / 40;
  fxTemp(`<g transform="translate(${x} ${y - U(80)}) scale(${s})"><g class="popin"><ellipse rx="40" ry="24" fill="#fff" stroke="${K}" stroke-width="6"/><circle r="14" fill="#3a8ee6" stroke="${K}" stroke-width="4"/><circle r="6" fill="${K}"/><circle cx="-4" cy="-5" r="3" fill="#fff"/></g></g>`, 1300);
}
function fxPuck(x, y) { fxTemp(`<g transform="translate(${x} ${y})"><ellipse class="fall" rx="30" ry="10" fill="#3a2414" stroke="${K}" stroke-width="3"/></g>`, 750); }
function fxSteam(x, y, ms) { fxTemp(`<g transform="translate(${x} ${y})">${[0, 1, 2, 3].map(i => `<circle class="puff" style="animation-delay:${i * .25}s" cx="${(i % 2 ? 1 : -1) * 10}" cy="${-i * 6}" r="${22 + i * 4}" fill="#fff" opacity=".9"/>`).join('')}</g>`, ms); }
function fxLine(x1, y1, x2, y2, col, w = 9) {
  if (FF) return { remove() { } };
  const g = el('g', {}, layerFx);
  g.innerHTML = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="${w / 3}" class="flow"/>`;
  return g;
}
function drawRing(t) {
  const g = el('g', { class: 'hlg' }, layerFx);
  if (t.rect) { const [x, y, w, h] = t.rect; g.innerHTML = `<rect class="hl" x="${x}" y="${y}" width="${w}" height="${h}" rx="18"/>`; }
  else { const cx = t.cx ?? t.x, cy = t.cy ?? t.y, r = t.rr ?? Math.min(t.r, 90); g.innerHTML = `<circle class="hl" cx="${cx}" cy="${cy}" r="${r}"/>`; }
  return g;
}
function ringCenter(t) { return t.rect ? { x: t.cx, y: t.cy } : { x: t.cx ?? t.x, y: t.cy ?? t.y }; }
function fxDots(x, y, n) {
  const g = el('g', {}, layerFx), gap = U(42), r = U(15);
  const set = k => { let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${x + (i - (n - 1) / 2) * gap}" cy="${y}" r="${r}" fill="${i < k ? '#2ecc71' : '#fff'}" stroke="${K}" stroke-width="${U(4)}"/>`; g.innerHTML = s; };
  set(0);
  return { set, remove: () => g.remove() };
}
function fxHoldRing(x, y, r) {
  const g = el('g', {}, layerFx), C = 2 * Math.PI * r;
  g.innerHTML = `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="${U(16)}"/>
    <circle class="pr" cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#2ecc71" stroke-width="${U(12)}" stroke-dasharray="0 ${C}" transform="rotate(-90 ${x} ${y})" stroke-linecap="round"/>`;
  const pr = g.querySelector('.pr');
  return { set: p => pr.setAttribute('stroke-dasharray', `${C * p} ${C}`), remove: () => g.remove() };
}
function wiggle(id) {
  const it = I[id]; if (!it || FF) return;
  it.inner.classList.remove('wig'); void it.inner.getBoundingClientRect(); it.inner.classList.add('wig');
  setTimeout(() => it.inner.classList.remove('wig'), 380);
}
async function demoHand(c) {
  const h = c.hintNow; if (!h || !h.to) return;
  const g = el('g', {}, layerFx); g.innerHTML = HAND_SVG; c.demoEl = g;
  const s = U(1.15), from = h.from || h.to, to = h.to, kind = h.kind || 'tap', fr = [];
  if (kind === 'drag') fr.push([0, from.x, from.y, 1, 0], [300, from.x, from.y, 1, 1], [520, from.x, from.y, .85, 1], [1600, to.x, to.y, .85, 1], [1850, to.x, to.y, 1, 1], [2200, to.x, to.y, 1, 0]);
  else if (kind === 'rub') {
    fr.push([0, from.x, from.y, 1, 0], [280, from.x, from.y, .85, 1], [1000, to.x, to.y, .85, 1]);
    const w = U(55); let t = 1000;
    for (let i = 0; i < 4; i++) { t += 240; fr.push([t, to.x + (i % 2 ? -w : w), to.y, .85, 1]); }
    fr.push([t + 280, to.x, to.y, 1, 1], [t + 560, to.x, to.y, 1, 0]);
  } else if (kind === 'circle') {
    fr.push([0, to.x + U(60), to.y, 1, 0], [280, to.x + U(60), to.y, .85, 1]);
    for (let i = 1; i <= 16; i++) { const a = i / 16 * Math.PI * 2; fr.push([280 + i * 100, to.x + Math.cos(a) * U(60), to.y + Math.sin(a) * U(40), .85, 1]); }
    fr.push([2100, to.x + U(60), to.y, 1, 0]);
  } else if (kind === 'hold') fr.push([0, to.x, to.y + U(30), 1, 0], [280, to.x, to.y, 1, 1], [460, to.x, to.y, .8, 1], [1900, to.x, to.y, .8, 1], [2100, to.x, to.y, 1, 1], [2400, to.x, to.y, 1, 0]);
  else fr.push([0, to.x, to.y + U(40), 1, 0], [280, to.x, to.y, 1, 1], [420, to.x, to.y, .8, 1], [560, to.x, to.y, 1, 1], [840, to.x, to.y, .8, 1], [980, to.x, to.y, 1, 1], [1300, to.x, to.y, 1, 0]);
  const total = fr[fr.length - 1][0], t0 = performance.now();
  await new Promise(res => {
    function f(t) {
      if (!c.alive || c.demoEl !== g) { g.remove(); return res(); }
      const e = t - t0; let i = 0; while (i < fr.length - 2 && fr[i + 1][0] < e) i++;
      const a = fr[i], b = fr[i + 1], k = ease(clamp((e - a[0]) / Math.max(1, b[0] - a[0]), 0, 1));
      g.setAttribute('transform', `translate(${lerp(a[1], b[1], k)} ${lerp(a[2], b[2], k)}) scale(${s * lerp(a[3], b[3], k)})`);
      g.setAttribute('opacity', lerp(a[4], b[4], k));
      if (e < total) requestAnimationFrame(f); else { g.remove(); if (c.demoEl === g) c.demoEl = null; res(); }
    }
    requestAnimationFrame(f);
  });
}

/* ---------- 9. 미션 엔진 ---------- */
let CUR = null, PID = null, LAST_GOOD = 0;
function hintTimes() { const h = cfg().hint; return h === '10' ? [10000, 20000] : h === 'nofinger' ? [5000, 0] : [5000, 10000]; }
function setSub(t) { $('#sub').textContent = t || ''; }
function clearHints(c) {
  (c.bobbed || []).forEach(id => I[id] && I[id].inner.classList.remove('bob'));
  c.bobbed = [];
  if (c.ring) { c.ring.remove(); c.ring = null; }
  if (c.demoEl) { c.demoEl.remove(); c.demoEl = null; }
}
function refreshHints(c) {
  clearHints(c);
  if (!c.alive) return;
  const h = c.h.hint ? c.h.hint() : null;
  c.hintNow = h;
  if (!h) return;
  c.bobbed = (h.items || []).filter(id => I[id]);
  c.bobbed.forEach(id => I[id].inner.classList.add('bob'));
  if (h.ring) c.ring = drawRing(h.ring);
}
function clearIdle(c) { clearTimeout(c.t1); clearTimeout(c.t2); }
function armIdle(c) {
  clearIdle(c);
  if (!c.alive || c.h.noIdle || TEST) return;
  const [a, b] = hintTimes();
  c.t1 = setTimeout(() => {
    if (!c.alive || c.busy || PID !== null) return;
    if (c.ring) c.ring.classList.add('big');
    c.repeat();
    if (!b) c.t2 = setTimeout(() => armIdle(c), a);
  }, a);
  if (b) c.t2 = setTimeout(async () => {
    if (!c.alive || c.busy || PID !== null) return;
    await demoHand(c);
    if (c.alive && !c.busy && PID === null) armIdle(c);
  }, b);
}
// 성공: 효과음·초록 반짝임 즉시, 칭찬 음성 즉시 (안내 음성은 끊음)
function good(c, g, say) {
  SND.ding(); LAST_GOOD = performance.now();
  if (g) fxGlow(g.x, g.y, g.r ? Math.min(g.r, 90) : 80);
  speak(say || pick(PRAISE));
}
function wrongDrop(id) {
  const cc = centerOf(id);
  fxX(cc.x, cc.y); SND.err();
  speak('다시 해볼까요?');
}

/* 끌기 공통 */
function chainOf(id) { const out = [id]; const it = I[id]; if (it.carry) it.carry.forEach(c => out.push(...chainOf(c.id))); return out; }
function beginDrag(id, pt) {
  const it = I[id];
  if (id === 'tray') linkTray();
  const d = { id, origin: { x: it.x, y: it.y, rot: it.rot || 0 }, gx: it.x - pt.x, gy: it.y - pt.y, lift: U(72), sx: pt.x, sy: pt.y, moved: 0 };
  it.inner.classList.remove('bob');
  chainOf(id).forEach(i => layerItems.appendChild(I[i].g));
  it.g.setAttribute('filter', 'url(#lift)');
  SND.click();
  moveDrag(d, pt);
  return d;
}
// 손가락보다 살짝 위 (72px). 장면 아래 끝 가까이에서는 덜 띄워서 끝까지 놓을 수 있게
function liftAt(clientY) { const r = svg.getBoundingClientRect(); return U(clamp(r.bottom - clientY - 10, 12, 72)); }
function moveDrag(d, pt) {
  const it = I[d.id];
  d.moved = Math.max(d.moved, dist(pt.x, pt.y, d.sx, d.sy));
  if (!d.fixedLift) d.lift = liftAt(toScreen(pt).y);
  it.x = pt.x + d.gx; it.y = pt.y + d.gy - d.lift;   // 손가락보다 살짝 위에 뜸
  draw(it);
}
function endLift(d) { const it = I[d.id]; if (it) it.g.removeAttribute('filter'); }
async function returnDrag(d) { await tween(d.id, { x: d.origin.x, y: d.origin.y, rot: d.origin.rot }, 320); sortItems(); }
function hitDist(id, t) {
  const c = centerOf(id);
  if (t.rect) { const [x, y, w, h] = t.rect, m = 45; return (c.x > x - m && c.x < x + w + m && c.y > y - m && c.y < y + h + m) ? 0 : null; }
  const dd = dist(c.x, c.y, t.cx, t.cy);
  return dd <= t.r ? dd : null;
}
function snapPos(it, t) { return t.snapFn ? t.snapFn(it) : { x: t.x, y: t.y, rot: t.rot || 0 }; }
function outsideStage(e) { const r = svg.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; }

const HANDLERS = {};

// 끌어다 놓기 (여러 개를 순서 상관없이 놓는 것도 이것 하나로)
HANDLERS.place = c => {
  const m = c.m, pairs = m.pairs.map(p => ({ ...p, done: false })), locked = new Set(), distract = m.distractors || [];
  const undone = () => pairs.filter(p => !p.done);
  const canDrag = id => undone().some(p => p.items.includes(id) && !locked.has(id));
  let drag = null;
  return {
    sayText() { const p = undone()[0]; return (p && p.say) || m.say; },
    hint() {
      const p = undone()[0]; if (!p) return null;
      const id = p.items.find(i => !locked.has(i)), t = tgt(p.to);
      return { items: [id], ring: t, from: centerOf(id), to: ringCenter(t), kind: 'drag' };
    },
    down(e, ref, pt) {
      if (!ref.item) return false;
      if (canDrag(ref.item) || distract.includes(ref.item)) { drag = beginDrag(ref.item, pt); return true; }
      return false;
    },
    move(e, pt) { if (drag) moveDrag(drag, pt); },
    async up(e, pt, outside) {
      if (!drag) return;
      const d = drag; drag = null; endLift(d);
      if (outside) { c.busy = true; await returnDrag(d); c.busy = false; return; }
      let best = null, bd = 1e9;
      if (!distract.includes(d.id)) for (const p of undone()) {
        if (!p.items.includes(d.id)) continue;
        const t = tgt(p.to), dd = hitDist(d.id, t);
        if (dd !== null && dd < bd) { bd = dd; best = { p, t }; }
      }
      // 거의 안 움직였고 맞는 자리도 아니면: 그냥 살짝 누른 것 → 조용히 제자리
      if (!best && d.moved < U(14)) { c.busy = true; await returnDrag(d); c.busy = false; return; }
      c.busy = true; clearHints(c); clearIdle(c);
      if (!best) { wrongDrop(d.id); await returnDrag(d); c.busy = false; return; }
      // 맞음: 즉시 효과음 + 반짝임
      const it = I[d.id], rc = ringCenter(best.t);
      if (!best.p.keep) locked.add(d.id);
      best.p.done = true;
      const last = !undone().length;
      if (last) good(c, { x: rc.x, y: rc.y, r: best.t.rr || 80 }, m.doneSay);
      else { SND.pop(); fxGlow(rc.x, rc.y, 60); }
      await tween(d.id, snapPos(it, best.t), 120);
      sortItems();
      if (best.p.after) await best.p.after(d.id, d.origin);
      c.busy = false;
      if (last) c.end();
      else { refreshHints(c); const s = c.h.sayText(); setSub(s); if (best.p.after || s !== best.p.say) speak(s); armIdle(c); }
    },
    cancel() { if (drag) { const d = drag; drag = null; endLift(d); returnDrag(d); } }
  };
};

// 누르기
HANDLERS.tap = c => {
  const m = c.m, isItem = !!I[m.target];
  if (!isItem) hotCircle(c, m.target);
  return {
    hint() { const g = toGeom(m.target); return { items: isItem ? [m.target] : [], ring: { x: g.x, y: g.y, r: g.r }, to: g, kind: 'tap' }; },
    async down(e, ref) {
      if (ref.item !== m.target && ref.hot !== m.target) return false;
      c.busy = true; clearHints(c); clearIdle(c);
      const g = toGeom(m.target);
      SND.click();
      if (m.check) fxCheck(g.x, g.y - (m.checkDy || 0));
      if (!m.late) good(c, g, m.praise);
      if (m.fx) await m.fx();
      if (m.late) good(c, g, m.praise);
      c.end();
      return true;
    }
  };
};

// 여러 번 누르기
HANDLERS.tapN = c => {
  const m = c.m, isItem = !!I[m.target];
  if (!isItem) hotCircle(c, m.target);
  let k = 0;
  const g0 = toGeom(m.target);
  const dots = fxDots(g0.x, g0.y - g0.r - U(46), m.n);
  c.cleanups.push(() => dots.remove());
  return {
    hint() { const g = toGeom(m.target); return { items: [], ring: { x: g.x, y: g.y, r: g.r }, to: g, kind: 'tap' }; },
    async down(e, ref) {
      if (ref.item !== m.target && ref.hot !== m.target) return false;
      c.busy = true; k++; dots.set(k); SND.tick(); clearIdle(c);
      if (m.fx) await m.fx(k);
      if (k >= m.n) { clearHints(c); good(c, toGeom(m.target)); await sleep(150); c.end(); return true; }
      c.busy = false; armIdle(c);
      return true;
    }
  };
};

// 길게 누르기
HANDLERS.hold = c => {
  const m = c.m, isItem = !!I[m.target];
  if (!isItem) hotCircle(c, m.target);
  const g = toGeom(m.target);
  const ring = fxHoldRing(g.x, g.y, g.r + U(16));
  c.cleanups.push(() => ring.remove());
  let p = 0, holding = false, last = 0, raf = 0;
  function loop(t) {
    if (!c.alive) return;
    const dt = t - last; last = t;
    p = clamp(p + (holding ? dt / m.ms : -dt / m.ms * 1.5), 0, 1);
    ring.set(p);
    if (p >= 1) { holding = false; finish(); return; }
    if (holding || p > 0) raf = requestAnimationFrame(loop);
  }
  async function finish() {
    c.busy = true; clearHints(c); clearIdle(c);
    good(c, g);
    if (m.done) await m.done();
    c.end();
  }
  return {
    hint() { return { items: [], ring: { x: g.x, y: g.y, r: g.r }, to: g, kind: 'hold' }; },
    down(e, ref, pt) {
      if (ref.item !== m.target && ref.hot !== m.target && dist(pt.x, pt.y, g.x, g.y) > g.r + 20) return false;
      holding = true; if (m.on) m.on();
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop);
      return true;
    },
    up() { if (holding) { holding = false; if (m.off) m.off(); } }
  };
};

// 문지르기 (행주·솔을 집어서, 또는 손가락으로) — 1.5초 정도 문지르면 완료
HANDLERS.rub = c => {
  const m = c.m, tool = m.toolId, t = m.atG;
  const need = U(m.need || 1000);
  let prog = 0, drag = null, finger = false, last = null, lastSw = 0;
  if (!tool) {
    const z = el('circle', { cx: t.x, cy: t.y, r: t.r + 40, fill: '#fff', 'fill-opacity': '0.001', 'data-hot': '_rub' }, layerHots);
    c.cleanups.push(() => z.remove());
  }
  function feed(px, py) {
    if (last) {
      const dd = dist(px, py, last.x, last.y);
      if (dist(px, py, t.x, t.y) <= t.r + 45) {
        prog += dd;
        if (m.set) m.set(Math.min(1, prog / need));
        const now = performance.now();
        if (now - lastSw > 150 && dd > 1) { SND.swish(); lastSw = now; if (Math.random() < .3) fxBurst(px, py, U(20)); }
      }
    }
    last = { x: px, y: py };
    if (prog >= need) finish();
  }
  async function finish() {
    if (c.busy) return;
    c.busy = true; clearHints(c); clearIdle(c);
    const d = drag; drag = null; finger = false;
    if (m.set) m.set(1);
    good(c, t);
    if (d) { endLift(d); await returnDrag(d); }
    if (m.done) await m.done();
    c.end();
  }
  return {
    hint() { return { items: tool ? [tool] : [], ring: t.rect ? { rect: t.rect, cx: t.x, cy: t.y } : { x: t.x, y: t.y, r: t.r, rr: t.rr }, from: tool ? centerOf(tool) : { x: t.x - t.r * .6, y: t.y }, to: { x: t.x, y: t.y }, kind: 'rub' }; },
    down(e, ref, pt) {
      if (tool && ref.item === tool) { drag = beginDrag(tool, pt); last = null; return true; }
      if (!tool && dist(pt.x, pt.y, t.x, t.y) <= t.r + 45) { finger = true; last = { x: pt.x, y: pt.y }; return true; }
      return false;
    },
    move(e, pt) {
      if (drag) { moveDrag(drag, pt); const cc = centerOf(drag.id); feed(cc.x, cc.y); }
      else if (finger) feed(pt.x, pt.y);
    },
    async up() {
      finger = false; last = null;
      if (drag) { const d = drag; drag = null; endLift(d); c.busy = true; await returnDrag(d); c.busy = false; }
    },
    cancel() { if (drag) { const d = drag; drag = null; endLift(d); returnDrag(d); } }
  };
};

// 원 그리기
HANDLERS.circle = c => {
  const m = c.m, need = (m.turns || 1.2) * Math.PI * 2;
  let drag = null, ang = 0, prev = null;
  const g0 = toGeom(m.item);
  const ring = fxHoldRing(g0.x, g0.y, g0.r + U(30));
  c.cleanups.push(() => ring.remove());
  return {
    hint() { const g = toGeom(m.item); return { items: [m.item], ring: null, to: g, kind: 'circle' }; },
    down(e, ref, pt) { if (ref.item !== m.item) return false; drag = beginDrag(m.item, pt); drag.lift = U(20); drag.fixedLift = true; moveDrag(drag, pt); prev = null; return true; },
    async move(e, pt) {
      if (!drag) return;
      moveDrag(drag, pt);
      const cc = centerOf(m.item), a = Math.atan2(cc.y - g0.y, cc.x - g0.x);
      if (dist(cc.x, cc.y, g0.x, g0.y) > U(12)) {
        if (prev !== null) { let da = a - prev; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; ang += da; }
        prev = a;
      }
      ring.set(Math.min(1, Math.abs(ang) / need));
      if (Math.abs(ang) >= need && !c.busy) {
        c.busy = true; const d = drag; drag = null; endLift(d); clearHints(c); clearIdle(c);
        good(c, g0);
        await returnDrag(d); if (m.done) await m.done(); c.end();
      }
    },
    async up() { if (drag) { const d = drag; drag = null; endLift(d); c.busy = true; await returnDrag(d); c.busy = false; } prev = null; },
    cancel() { if (drag) { const d = drag; drag = null; endLift(d); returnDrag(d); } }
  };
};

// 기다리기 (점이 하나씩 채워지는 원)
HANDLERS.wait = c => {
  const m = c.m;
  const j = m.job ? (JOBS[m.job] || { p: 1, done: Promise.resolve() }) : startJob('_wait', dur(m.ms, m.fast || m.ms), m.anim);
  const box = $('#waitClock'); box.classList.remove('hidden');
  const N = 10;
  const drawClock = p => {
    let s = '<svg viewBox="-60 -60 120 120">';
    for (let i = 0; i < N; i++) {
      const a = -Math.PI / 2 + i / N * Math.PI * 2, on = p >= (i + 1) / N - .001;
      s += `<circle cx="${(Math.cos(a) * 42).toFixed(1)}" cy="${(Math.sin(a) * 42).toFixed(1)}" r="10" fill="${on ? '#f39233' : '#fff'}" stroke="${K}" stroke-width="3.5"/>`;
    }
    s += `<path d="M-14,-22 L14,-22 L2,0 L14,22 L-14,22 L-2,0Z" fill="#ffe7a8" stroke="${K}" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M${-10 * (1 - p)},${-18 + 16 * p} L${10 * (1 - p)},${-18 + 16 * p} L0,-2Z M${-12 * p},20 L${12 * p},20 L0,${20 - 14 * p}Z" fill="#c58a4c"/></svg>`;
    box.innerHTML = s;
  };
  let raf = 0;
  const loop = () => { if (!c.alive) return; drawClock(j.p); raf = requestAnimationFrame(loop); };
  loop();
  c.cleanups.push(() => { cancelAnimationFrame(raf); box.classList.add('hidden'); });
  const run = RUN;
  j.done.then(() => { if (!c.alive || run !== RUN) return; drawClock(1); SND.ding(); LAST_GOOD = performance.now() - 300; setTimeout(() => c.end(), 300); });
  return { noIdle: true, hint: () => m.ring ? { ring: toGeom(m.ring) } : null };
};

// 말하기
HANDLERS.say = c => {
  const m = c.m, text = typeof m.text === 'function' ? m.text() : m.text;
  const box = $('#sayBox'), btn = $('#sayBtn'), ear = $('#sayEar'), okb = $('#sayOk');
  btn.innerHTML = SAY_ICONS[m.icon || 'hand']; ear.innerHTML = ICON.ear; okb.innerHTML = ICON.check;
  $('#sayText').textContent = '“' + text + '”';
  box.classList.remove('hidden'); btn.classList.remove('hidden', 'act'); btn.classList.add('bob');
  ear.classList.add('hidden'); okb.classList.add('hidden');
  c.mode = 'btn';
  btn.onclick = async () => {
    if (c.mode !== 'btn' || !c.alive) return;
    c.mode = 'speaking'; c.busy = true; clearIdle(c);
    btn.classList.remove('bob'); btn.classList.add('act');
    await speak(text);
    if (!c.alive) return;
    ear.classList.remove('hidden');
    speak('따라 말해요');
    await sleep(3000);
    if (!c.alive) return;
    ear.classList.add('hidden'); okb.classList.remove('hidden'); okb.classList.add('bob');
    c.mode = 'ok'; c.busy = false; armIdle(c);
  };
  okb.onclick = () => {
    if (c.mode !== 'ok' || !c.alive) return;
    c.mode = 'done'; box.classList.add('hidden');
    good(c, null); c.end();
  };
  c.cleanups.push(() => { box.classList.add('hidden'); btn.onclick = null; okb.onclick = null; });
  return {
    hint: () => null,
    sayText: () => c.mode === 'ok' ? '다 말했으면 눌러요' : m.say,
    repeatText: () => c.mode === 'ok' ? text : m.say,
  };
};
function hotCircle(c, name) {
  const h = HOTS[name];
  const e = el('circle', { cx: h.x, cy: h.y, r: h.r, fill: '#fff', 'fill-opacity': '0.001', 'data-hot': name }, layerHots);
  c.cleanups.push(() => e.remove());
}

// 빨리감기 · 자동시험용: 미션을 성공 처리
const AUTO = {
  async place(m) {
    const locked = new Set();
    for (const p of m.pairs) {
      const id = p.items.find(i => !locked.has(i)), it = I[id];
      const origin = { x: it.x, y: it.y, rot: it.rot || 0 };
      if (id === 'tray') linkTray();
      await tween(id, snapPos(it, tgt(p.to)), 180);
      if (!p.keep) locked.add(id);
      if (p.after) await p.after(id, origin);
      sortItems();
    }
  },
  async rub(m) { if (m.set) m.set(1); await sleep(150); if (m.done) await m.done(); },
  async tap(m) { if (m.fx) await m.fx(); },
  async tapN(m) { for (let k = 1; k <= m.n; k++) if (m.fx) await m.fx(k); },
  async hold(m) { if (m.on) m.on(); await sleep(300); if (m.done) await m.done(); },
  async wait(m) { if (m.job) { if (JOBS[m.job]) await JOBS[m.job].done; } else { const j = startJob('_wait', dur(m.ms, m.fast || m.ms), m.anim); await j.done; } },
  async circle(m) { await sleep(200); if (m.done) await m.done(); },
  async say() { await sleep(250); },
};

function startCtrl(m) {
  return new Promise(resolve => {
    const c = { m, alive: true, busy: false, cleanups: [], bobbed: [] };
    c.end = () => {
      if (!c.alive) return;
      c.alive = false; clearIdle(c); clearHints(c);
      c.cleanups.forEach(f => { try { f(); } catch (e) { } });
      if (CUR === c) CUR = null;
      resolve();
    };
    CUR = c;
    c.h = HANDLERS[m.type](c);
    c.guide = () => (c.h.sayText ? c.h.sayText() : m.say) || '';
    c.repeat = () => { speak(c.h.repeatText ? c.h.repeatText() : c.guide()); setSub(c.guide()); };
    refreshHints(c);
    const wait = Math.max(0, LAST_GOOD + NEXT_SAY_MS - performance.now());
    speakLater(c.guide(), wait);
    setSub(c.guide());
    armIdle(c);
  });
}
function missionName(m) { return `${m.type}${m.say ? ' · ' + m.say : (m.text ? ' · ' + (typeof m.text === 'function' ? m.text() : m.text) : '')}`; }
async function runMission(m, step) {
  const run = RUN;
  await moveCam(m.cam || step.cam || 'overview');
  if (run !== RUN) return;
  if (m.start) await m.start();
  if (m.type === 'rub') { m.toolId = typeof m.tool === 'function' ? m.tool() : m.tool; m.atG = toGeom(m.at); }
  if (!FF) setDbg(step, m);
  if (m.type === 'do') { await m.fn(); return; }
  if (FF) { await AUTO[m.type](m); return; }
  if (TEST) {
    const okRun = await Promise.race([AUTO[m.type](m).then(() => true), new Promise(r => setTimeout(() => r(false), 30000))]);
    if (run !== RUN) return;
    if (!okRun) { testFail(`${COURSES[CID].name} ${STEP + 1}단계 · ${missionName(m)}`); await new Promise(() => { }); }
    await sleep(60);
    return;
  }
  await startCtrl(m);
}

/* 손가락 입력 */
function refOf(t) {
  const it = t.closest && t.closest('[data-item]');
  if (it) return { item: it.getAttribute('data-item') };
  const h = t.closest && t.closest('[data-hot]');
  if (h) return { hot: h.getAttribute('data-hot') };
  return {};
}
function bindPointer() {
  svg.addEventListener('pointerdown', e => {
    unlockMedia();
    if (PID !== null) return;
    const c = CUR;
    const ref = refOf(e.target);
    if (!c || c.busy || !c.h.down) { if (ref.item) wiggle(ref.item); return; }
    PID = e.pointerId;
    try { svg.setPointerCapture(PID); } catch (_) { }
    clearIdle(c);
    if (c.ring) c.ring.classList.remove('big');
    if (c.demoEl) { c.demoEl.remove(); c.demoEl = null; }
    const pt = svgPt(e);
    let r = c.h.down(e, ref, pt);
    if (r === false) {   // 위에 다른 물건이 겹쳐 있어도 아래에 있는 '지금 쓸 물건'을 찾음
      const seen = new Set([ref.item]);
      for (const n of document.elementsFromPoint(e.clientX, e.clientY)) {
        const it = n.closest && n.closest('[data-item]'); if (!it) continue;
        const id = it.getAttribute('data-item'); if (seen.has(id)) continue; seen.add(id);
        r = c.h.down(e, { item: id }, pt); if (r !== false) break;
      }
    }
    if (r === false) { if (ref.item) wiggle(ref.item); PID = null; }   // 지금 미션과 상관없는 물건: 흔들리기만
    e.preventDefault();
  });
  svg.addEventListener('pointermove', e => {
    if (e.pointerId !== PID) return;
    const c = CUR; if (c && c.h.move) c.h.move(e, svgPt(e));
  });
  async function onUp(e) {
    if (e.pointerId !== PID) return;
    PID = null;
    const c = CUR; if (!c) return;
    const out = e.type === 'pointercancel' || outsideStage(e);
    if (c.h.up) await c.h.up(e, svgPt(e), out);
    if (c.alive && !c.busy) { refreshHints(c); armIdle(c); }
  }
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onUp);
  svg.addEventListener('lostpointercapture', e => { if (e.pointerId === PID) onUp(e); });
  svg.addEventListener('contextmenu', e => e.preventDefault());
}

/* ---------- 10. 동작 효과 (과정 데이터에서 공통으로 사용) ---------- */
const FX = {
  async grind(ms, toPF, pf = 'pf1') {
    const g = $('#grinderG'); if (!FF) g.classList.add('shake');
    const h = SND.grind(ms / 1000);
    if (toPF) {
      await tween('doser', { 'p.fill': .75 }, ms * .45, t => t);
      setP('gd', { on: true });
      await Promise.all([tween('doser', { 'p.fill': .12 }, ms * .55, t => t), tween(pf, { 'p.dose': 1 }, ms * .55)]);
      setP('gd', { on: false });
    } else await sleep(ms);
    g.classList.remove('shake'); h.stop();
  },
  async tamperOver(pf = 'pf1') { I.tamper.z = 5000; sortItems(); await tween('tamper', { x: I[pf].x, y: I[pf].y - 28 }, 380); },
  async tamperTap(k, pf = 'pf1') {
    await tween('tamper', { y: I[pf].y + 2 }, 90); SND.thump();
    if (k >= 2) setP(pf, { level: true });
    await tween('tamper', { y: I[pf].y - 28 }, 120);
  },
  tamperDown(pf = 'pf1') { tween('tamper', { y: I[pf].y + 7 }, 300); },
  tamperUp(pf = 'pf1') { tween('tamper', { y: I[pf].y - 28 }, 200); },
  async tamperDone(pf = 'pf1') {
    SND.pop(); setP(pf, { tamped: true, level: true });
    await tween('tamper', { y: I[pf].y - 40 }, 160);
    await tween('tamper', { x: SPOTS.tamperHome.x, y: SPOTS.tamperHome.y }, 420);
    I.tamper.z = null; sortItems();
  },
  // 그룹헤드 물 흘리기 (포터필터가 끼워져 있으면 추출구로)
  async flush(pf = 'pf1', gx = G1) {
    const s = I.gs; const on = I[pf] && I[pf].p.on && Math.abs(I[pf].x - gx) < 5;
    s.x = gx; s.y = on ? GY + 37 : GY - 2;
    s.p = { on: true, c: on ? 'water2' : 'shower', len: 455 - s.y }; draw(s);
    const h = SND.water(1.6);
    await sleep(1600);
    h.stop(); setP('gs', { on: false });
  },
  // 포터필터를 그룹헤드 아래에 대고 추출구 물로 헹구기
  async rinse(pf, gx) {
    const s = I.gs; s.x = gx; s.y = GY - 2;
    s.p = { on: true, c: 'shower', len: I[pf].y - s.y }; draw(s);
    const h = SND.water(1.8);
    await tween(pf, { 'p.dirty': 0 }, 1800);
    h.stop(); setP('gs', { on: false }); setP(pf, { shine: true });
  },
  async attachPF(id, gx = G1) {
    const pf = I[id];
    pf.rot = 22; pf.x = gx; pf.y = GY + 14; draw(pf);
    await tween(id, { y: GY, rot: 0 }, 380);
    SND.click(); setP(id, { on: true });
  },
  startHotWater() {
    const T = dur(9000, 4000);
    setP('hw', { on: true, len: (I.p1.y - 112) - I.hw.y });
    const h = SND.water(T / 1000);
    const j = startJob('fill', T, p => setP('p1', { water: .85 * p }));
    j.done.then(() => { setP('hw', { on: false }); h.stop(); });
  },
  startExtract(targets, pf = 'pf1', gx = G1) {
    const T = dur(25000, 8000);
    const s = I.gs; s.x = gx; s.y = GY + 37;
    const tops = Object.keys(targets).map(id => I[id].y - cupH(id));
    s.p = { on: true, c: 'coffee', len: Math.max(14, Math.min(...tops) - s.y + 6), w: Object.keys(targets).length > 1 ? 44 : 22 }; draw(s);
    const h = SND.trickle(T / 1000);
    const j = startJob('extract', T, p => { for (const id in targets) setP(id, { coffee: targets[id] * p, water: 0, steam: false }); });
    j.done.then(() => { setP('gs', { on: false }); h.stop(); setP(pf, { used: true, dose: 0, tamped: false, level: false }); });
  },
  async pourInto(c, pid = 'p1') {
    const p = I[pid], cup = I[c], H = cupH(c);
    p.z = 4000; sortItems();
    await tween(pid, { rot: -38 }, 260);
    const line = fxLine(cup.x + 2, cup.y - H - 12, cup.x, cup.y - H + 4, '#8fd0f5');
    const h = SND.water(1);
    await Promise.all([tween(c, { 'p.water': 1 }, 900), tween(pid, { 'p.water': Math.max(.12, p.p.water - .17) }, 900)]);
    h.stop(); line.remove();
    setP(c, { steam: true });
    await tween(pid, { rot: 0 }, 220);
    await tween(pid, { x: SPOTS.p2Rest.x + 120, y: SPOTS.p2Rest.y }, 380);
    p.z = null; sortItems();
  },
  async dumpPitcher(pid = 'p1') {
    await tween(pid, { rot: -70 }, 300);
    const h = SND.water(.9);
    const it = I[pid], line = fxLine(it.x - 118, it.y - 70, it.x - 118, it.y - 2, '#8fd0f5');
    await tween(pid, { 'p.water': 0, 'p.milk': 0, 'p.foam': 0 }, 800);
    h.stop(); line.remove();
    await tween(pid, { rot: 0 }, 260);
  },
  async flipPitcher(pid = 'p1') {
    const y = I[pid].y;
    await tween(pid, { y: y - 50 }, 200);
    setP(pid, { flip: true });
    await tween(pid, { y }, 200); SND.thump();
  },
  async emptyCup(c, origin) {
    const cup = I[c], y = cup.y;
    cup.z = 4000; sortItems();
    await tween(c, { rot: -105, y: y - 36 }, 280);
    const h = SND.water(.7);
    await tween(c, { 'p.water': 0, 'p.coffee': 0, 'p.steam': false }, 600);
    h.stop();
    await tween(c, { rot: 0, y }, 220);
    await tween(c, { x: origin.x, y: origin.y }, 400);
    cup.z = null; sortItems();
  },
  // 넉박스에 탕탕 → 지정한 곳으로 (그룹헤드면 다시 끼움)
  async knock(id, back) {
    const pf = I[id];
    setP(id, { on: false }); pf.z = 4000; sortItems();
    for (let i = 0; i < 2; i++) {
      await tween(id, { y: SPOTS.knock.y + 14, rot: 6 }, 100); SND.thump();
      if (i === 0) { fxPuck(pf.x, pf.y + 24); setP(id, { used: false, dose: 0, tamped: false, level: false }); setP('kb', { n: I.kb.p.n + 1 }); }
      await tween(id, { y: SPOTS.knock.y - 8, rot: 0 }, 140);
    }
    await sleep(200);
    if (back === 'pfG1' || back === 'pfG2') {
      const gx = back === 'pfG1' ? G1 : G2;
      await tween(id, { x: gx, y: GY + 14, rot: 22 }, 560);
      await tween(id, { y: GY, rot: 0 }, 300);
      SND.click(); setP(id, { on: true });
    } else {
      const t = SPOTS[back]; await tween(id, { x: t.x, y: t.y, rot: 0 }, 560);
    }
    pf.z = null; sortItems();
  },
  // 스팀행주를 왼쪽 노즐에 감싸기 / 풀기
  async wrapTowel(tid) { setP(tid, { wrap: true }); },
  async unwrapTowel(tid) {
    setP(tid, { wrap: false });
    await tween(tid, { x: TOWEL_POSITIONS.steamPlate.x, y: TOWEL_POSITIONS.steamPlate.y }, 420); sortItems();
  },
  steamOn() { if (FX._st) return; FX._st = SND.steam(0); FX._sf = fxSteamLoop(); },
  steamOff() { if (FX._st) { FX._st.stop(); FX._st = null; } if (FX._sf) { FX._sf.remove(); FX._sf = null; } },
  async steamBurst(ms = 900) { FX.steamOn(); await sleep(ms); FX.steamOff(); },
};
function fxSteamLoop() {
  if (FF) return null;
  const g = el('g', { transform: 'translate(709 445)' }, layerFx);
  g.innerHTML = [0, 1, 2, 3].map(i => `<circle class="puff" style="animation-delay:${i * .25}s" cx="${(i % 2 ? 1 : -1) * 12}" cy="${-i * 4}" r="${18 + i * 5}" fill="#fff" opacity=".9"/>`).join('');
  return g;
}
function cupH(id) { const t = I[id].p.t; return t === 'shot' ? 80 : t === 'esp' ? 56 : 72; }
function pourSpot(c, pid = 'p1') {
  const cup = I[c], H = cupH(c);
  return { x: cup.x + 126, y: cup.y - H - 16 + 57, cx: cup.x, cy: cup.y - H / 2, r: 140, rr: 70 };
}
function towelAt(slot) {
  const ids = ['tD', 'tB1', 'tB2', 'tW1', 'tW2'];
  return ids.find(id => I[id].slot === slot) || ids.find(id => dist(I[id].x, I[id].y, TOWEL_POSITIONS[slot].x, TOWEL_POSITIONS[slot].y) < 8) || 'tD';
}
const dirtySet = id => p => setP(id, { dirty: 1 - p });
const shineOn = id => async () => setP(id, { dirty: 0, shine: true });
// 쟁반 위 자리 (쟁반이 어디 있든 따라감)
function traySlot(dx, dy, o = {}) { return () => SP(I.tray.x + dx, I.tray.y + dy, { r: 95, ...o }); }
function onSaucer(sid) { return () => { const s = I[sid]; return SP(s.x, s.y + 2, { dy: -32, r: 105 }); }; }

/* 미션 만들기 도우미 */
const M = {
  drag: (item, to, say, after, o = {}) => ({ type: 'place', say, pairs: [{ items: [].concat(item), to, say, after }], ...o }),
  multi: (say, pairs, o = {}) => ({ type: 'place', say, pairs: pairs.map(p => ({ say, ...p })), ...o }),
  tap: (target, say, fx, o = {}) => ({ type: 'tap', target, say, fx, ...o }),
  tapN: (target, n, say, fx, o = {}) => ({ type: 'tapN', target, n, say, fx, ...o }),
  hold: (target, ms, say, o = {}) => ({ type: 'hold', target, ms, say, ...o }),
  rub: (tool, at, say, set, done, o = {}) => ({ type: 'rub', tool, at, say, set, done, ...o }),
  circle: (item, say, done, o = {}) => ({ type: 'circle', item, say, done, ...o }),
  say: (icon, text, say) => ({ type: 'say', icon, text, say }),
  wait: o => ({ type: 'wait', ...o }),
  do: (fn, o = {}) => ({ type: 'do', fn, ...o }),
};
const CUPS = ['cap1', 'cap2', 'esp', 'shot'];

// 공통 미니 과정: 에스프레소 추출 준비 ("자세히" / "간단히")
//   pf = 쓸 포터필터 ('pf1' 왼쪽 / 'pf2' 오른쪽)
function espressoMini(pf = 'pf1') {
  const right = pf === 'pf2', gx = right ? G2 : G1, btn = right ? 'btn2' : 'btn1';
  const flushM = M.tap(btn, '추출 버튼을 눌러요', () => FX.flush(pf, gx), { cam: 'machine' });
  const attachM = M.drag(pf, right ? 'pfG2' : 'pfG1', '포터필터를 끼워요', id => FX.attachPF(id, gx), { cam: right ? 'overview' : 'grinder' });
  if (cfg().esp === 'simple') {
    return [
      M.do(async () => {
        const it = I[pf];
        Object.assign(it, { x: SPOTS.pfRest.x, y: SPOTS.pfRest.y, rot: 0, op: FF ? null : 0 });
        it.p = { ...it.p, on: false, dose: 1, level: true, tamped: true, used: false, rim: 0, dirty: 0 };
        draw(it); sortItems();
        if (!FF) { await tween(pf, { op: 1 }, 300); it.op = null; draw(it); }
      }, { cam: 'grinder' }),
      flushM, attachM,
    ];
  }
  return [
    M.drag(pf, right ? 'pfHold2' : 'pfHold', '포터필터를 빼요', async () => setP(pf, { on: false }), { cam: 'machine' }),
    M.drag(pf, 'pfRest', '그라인더에 걸어요', null, { cam: right ? 'overview' : 'grinder' }),
    M.tap('power', '그라인더를 켜요', () => FX.grind(2600, true, pf), { cam: 'grinder', late: true }),
    M.tapN('tamper', 2, '탬퍼로 통통', k => FX.tamperTap(k, pf), { cam: 'grinder', start: () => FX.tamperOver(pf) }),
    M.hold('tamper', 2000, '꾹 눌러요', { cam: 'grinder', on: () => FX.tamperDown(pf), off: () => FX.tamperUp(pf), done: () => FX.tamperDone(pf) }),
    M.rub(null, () => ({ x: I[pf].x, y: I[pf].y + 6, r: 72 }), '가장자리를 털어요', p => setP(pf, { rim: 1 - p }), null,
      { cam: 'grinder', need: 700, start: () => setP(pf, { rim: 1 }) }),
    flushM, attachM,
  ];
}

/* ---------- 11. 처음 상태 ---------- */
function initWorld() {
  layerItems.innerHTML = ''; layerHots.innerHTML = ''; layerFx.innerHTML = '';
  I = {};
  for (const k in JOBS) delete JOBS[k];
  const gg = $('#grinderG'); if (gg) gg.classList.remove('shake');
  FX.steamOff();
  const T = TOWEL_POSITIONS;
  add('stains', 'stains', 0, 0, { a: 0 }, { z: -10 });
  add('grounds', 'grounds', 0, 0, { a: 0 }, { z: -9 });
  add('doser', 'doser', 116, 352, { fill: 0 }, { z: -8 });
  add('kb', 'kb', 355, 472, { n: 0 }, { z: -7 });
  add('hw', 'stream', 805, 305, { on: false, c: 'water', len: 38 }, { z: 900 });
  add('gs', 'stream', G1, GY + 37, { on: false, c: 'coffee', len: 22 }, { z: 900 });
  add('gd', 'stream', 116, 425, { on: false, c: 'grounds', len: 10 }, { z: 900 });
  add('pf1', 'pf', G1, GY, { on: true, dose: 0 }, { sc: .75 });
  add('pf2', 'pf', G2, GY, { on: true, dose: 0 }, { sc: .75 });
  add('tamper', 'tamper', SPOTS.tamperHome.x, SPOTS.tamperHome.y, {});
  add('brush', 'brush', SPOTS.brushHome.x, SPOTS.brushHome.y, {});
  add('mug', 'mug', 262, 562, {});
  add('tray', 'tray', 255, 795, {});
  // 쟁반 위: 흰 접시 + 흰 젖은 행주1, 갈색 마른, 갈색 젖은 1·2
  add('plate1', 'plate', 110, 778, { s: 'S' });
  add('tW1', 'towel', 110, 770, { c: 'w', wet: true });
  link('tW1', ['plate1']);
  add('tD', 'towel', 258, 772, { c: 'b', wet: false });
  add('tB1', 'towel', 400, 772, { c: 'b', wet: true });
  add('tB2', 'towel', 330, 878, { c: 'b', wet: false });   // 갈색 마른 행주 2 (드립트레이 앞)
  // 작업대 흰 접시 + 흰 젖은 행주2 (제자리)
  add('plate2', 'plate', T.prepPlate.x, T.prepPlate.y + 8, { s: 'L' });
  add('tW2', 'towel', T.prepPlate.x, T.prepPlate.y, { c: 'w', wet: true });
  // 워머: 잔 4개 + 피처
  add('cap1', 'cup', SPOTS.warm1.x, 92, { t: 'cap' });
  add('cap2', 'cup', SPOTS.warm2.x, 92, { t: 'cap' });
  add('esp', 'cup', SPOTS.warm3.x, 92, { t: 'esp' });
  add('shot', 'cup', SPOTS.warm4.x, 92, { t: 'shot' });
  add('p1', 'pitcher', SPOTS.pRest.x, SPOTS.pRest.y, {});   // 스팀피처 2개 모두 처음부터 작업대에
  add('xs1', 'cup', SPOTS.warmX1.x, 92, { t: 'shot' });   // 예비샷용 샷글라스 2개
  add('xs2', 'cup', SPOTS.warmX2.x, 92, { t: 'shot' });
  // 작업대
  add('p2', 'pitcher', SPOTS.p2Rest.x, SPOTS.p2Rest.y, {});
  add('milk', 'milk', SPOTS.milkRest.x, SPOTS.milkRest.y, {});
  add('sL1', 'saucer', 590, 872, { s: 'L' });
  add('sL2', 'saucer', 728, 872, { s: 'L' });
  add('sS', 'saucer', 850, 872, { s: 'S' });
  add('spL1', 'spoon', 1010, 836, { l: 'L' });
  add('spL2', 'spoon', 1010, 860, { l: 'L' });
  add('spS', 'spoon', 990, 884, { l: 'S' });
  add('thermo', 'thermo', 1080, 420, { t: 0, show: false }, { z: 6000 });
  // 푸어링 장면
  add('pcup', 'bigcup', 4720, 720, { fill: 0, circle: 0, heart: 0 }, { z: 100 });
  add('pp', 'bigpitch', 5260, 790, { milk: .5 }, { z: 200 });
  sortItems();
  drawDebug();
}

/* ---------- 12. 과정 진행 ---------- */
const COURSES = {};   // steps-*.js 에서 채움
let CID = null, STEP = 0;
function killCurrent() {
  RUN++;
  if (CUR) { const c = CUR; c.alive = false; clearIdle(c); clearHints(c); c.cleanups.forEach(f => { try { f(); } catch (e) { } }); CUR = null; }
  PID = null; SND.stopAll(); speechCancel(); FX.steamOff();
  layerFx.innerHTML = ''; layerHots.innerHTML = '';
  $('#sayBox').classList.add('hidden'); $('#waitClock').classList.add('hidden');
  $('#starFx').classList.remove('go');
}
async function runStep(step, run) {
  if (step.start) await step.start();
  const ms = typeof step.missions === 'function' ? step.missions() : step.missions;
  for (const m of ms) { if (run !== RUN) return; await runMission(m, step); }
}
// 사용 기록 보내기 (학교 · 닉네임 · 과정 · 시작/완료). 실패해도 앱은 그대로 진행
function logEvent(cid, status) {
  if (TEST || !LOG_FORM.url || !COURSES[cid]) return;
  try {
    const body = new URLSearchParams();
    body.append(LOG_FORM.school, cfg().school || '(미입력)');
    body.append(LOG_FORM.nick, cfg().nick || '(미입력)');
    body.append(LOG_FORM.course, COURSES[cid].name);
    body.append(LOG_FORM.status, status);
    fetch(LOG_FORM.url, { method: 'POST', mode: 'no-cors', body, keepalive: true }).catch(() => { });
  } catch (e) { }
}
function preChain(cid) { const c = COURSES[cid]; return c && c.pre ? [...preChain(c.pre), c.pre] : []; }
async function playCourse(cid, from = 0) {
  const course = COURSES[cid];
  if (!course || !course.steps) return;
  killCurrent();
  const run = RUN;
  CID = cid; STEP = from;
  if (from === 0) logEvent(cid, '시작');
  document.documentElement.style.setProperty('--cc', course.color);
  showScreen('play'); layout(); buildTop(); updateTop();
  initWorld();
  FF = true;
  try {
    for (const p of preChain(cid)) { for (const st of COURSES[p].steps) await runStep(st, run); if (COURSES[p].finish) await COURSES[p].finish(); }
    if (course.init) await course.init();
    for (let s = 0; s < from; s++) { STEP = s; await runStep(course.steps[s], run); }
  } finally { FF = false; }
  if (run !== RUN) return;
  sortItems();
  for (let s = from; s < course.steps.length; s++) {
    STEP = s; updateTop();
    await runStep(course.steps[s], run);
    if (run !== RUN) return;
    await starDrop();
    if (run !== RUN) return;
  }
  finishCourse(cid);
}
function starDrop() {
  const run = RUN, st = $('#starFx');
  st.innerHTML = ICON.star();
  st.classList.remove('go'); void st.offsetWidth; st.classList.add('go');
  SND.star();
  const dots = document.querySelectorAll('.dot');
  return new Promise(r => setTimeout(() => {
    if (run !== RUN) return;
    st.classList.remove('go');
    if (dots[STEP]) dots[STEP].classList.add('done');
    r();
  }, TEST ? 300 : 1300));
}
function finishCourse(cid) {
  const course = COURSES[cid];
  S.records[cid] = (S.records[cid] || 0) + 1; saveStore();
  logEvent(cid, '완료');
  showScreen('celebrate');
  const big = $('#celebrate .big');
  big.innerHTML = `<circle r="150" fill="#fff" opacity=".35"/>
    <path class="s s2" d="${starPath(-120, 20, 62, 27)}" fill="#ffd84a" stroke="${K}" stroke-width="7" stroke-linejoin="round"/>
    <path class="s s3" d="${starPath(120, 20, 62, 27)}" fill="#ffd84a" stroke="${K}" stroke-width="7" stroke-linejoin="round"/>
    <path class="s" d="${starPath(0, -20, 105, 45)}" fill="#ffd84a" stroke="${K}" stroke-width="8" stroke-linejoin="round"/>
    <circle cx="-30" cy="-26" r="9" fill="${K}"/><circle cx="30" cy="-26" r="9" fill="${K}"/>
    <path d="M-30,6 Q0,36 30,6" fill="none" stroke="${K}" stroke-width="8" stroke-linecap="round"/>`;
  $('#celText').textContent = course.endSay;
  const cel = $('#celebrate');
  cel.querySelectorAll('.conf').forEach(e => e.remove());
  const cols = ['#ffd84a', '#e74c3c', '#3a8ee6', '#2ecc71', '#f39233', '#fff'];
  for (let i = 0; i < 50; i++) {
    const d = document.createElement('div'); d.className = 'conf';
    d.style.left = Math.random() * 100 + 'vw'; d.style.background = pick(cols);
    d.style.animationDuration = (2.5 + Math.random() * 2.5) + 's'; d.style.animationDelay = (Math.random() * 1.5) + 's';
    cel.appendChild(d);
  }
  SND.applause(3.5); SND.star();
  speak(course.endSay);
  if (TEST) testNext(cid);
}

/* ---------- 13. 화면 (시작 · 홈 · 위/아래 막대 · 설정) ---------- */
function showScreen(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }
function layout() {
  const wrap = $('#stageWrap'), box = $('#stageBox');
  const W = wrap.clientWidth, H = wrap.clientHeight;
  if (!W || !H) return;
  let w = W, h = W * 9 / 16;
  if (h > H) { h = H; w = H * 16 / 9; }
  box.style.width = w + 'px'; box.style.height = h + 'px';
  stageW = w;
}
// 같은 버튼을 빠르게 두 번 눌러도 한 번만
function once(fn, ms = 600) { let t = -1e9; return (...a) => { const n = performance.now(); if (n - t < ms) return; t = n; fn(...a); }; }

function buildHome() {
  const wrap = $('#courseBtns'); wrap.innerHTML = '';
  ['prep', 'demo', 'clean'].forEach(id => {
    const c = COURSES[id]; if (!c) return;
    const cw = document.createElement('div'); cw.className = 'cwrap';
    const b = document.createElement('button');
    b.className = 'cbtn'; b.style.background = c.color;
    b.innerHTML = courseIcon(id);
    b.onclick = once(() => { unlockMedia(); SND.pop(); playCourse(id, 0); });
    const n = S.records[id] || 0;
    const stars = document.createElement('div'); stars.className = 'stars';
    stars.innerHTML = Array.from({ length: Math.min(n, 8) }, () => ICON.star()).join('') + (n > 8 ? `<span class="more">+${n - 8}</span>` : '');
    const lab = document.createElement('div'); lab.className = 'clabel tt';
    lab.textContent = `${c.name} · ${c.steps.length}단계 · 완료 ${n}회`;
    cw.append(b, stars, lab); wrap.appendChild(cw);
  });
}
function buildTop() {
  const c = COURSES[CID];
  $('#courseIcon').innerHTML = courseIcon(CID);
  const dots = $('#dots'); dots.innerHTML = '';
  const size = c.steps.length > 12 ? 24 : 28;
  c.steps.forEach((s, i) => {
    const d = document.createElement('button'); d.className = 'dot';
    d.style.width = d.style.height = size + 'px';
    d.onclick = once(() => { unlockMedia(); playCourse(CID, i); });
    dots.appendChild(d);
  });
}
function updateTop() {
  const c = COURSES[CID], st = c.steps[STEP];
  document.querySelectorAll('.dot').forEach((d, i) => { d.classList.toggle('done', i < STEP); d.classList.toggle('cur', i === STEP); });
  $('#stepLabel').textContent = `${c.name} ${STEP + 1}/${c.steps.length} · ${st.name}`;
  $('#badge').innerHTML = st.badge ? badgeSVG(st.badge) : '';
}
function openProfile() {
  $('#pSchool').value = cfg().school; $('#pNick').value = cfg().nick;
  $('#pNote').textContent = LOG_FORM.url ? '학교와 닉네임은 선생님께 사용 기록으로 전달돼요.' : '';
  showScreen('profile');
}
function goHome() { killCurrent(); CID = null; buildHome(); showScreen('home'); }

const SET_SCHEMA = [
  { k: 'text', label: '글자 표시', opts: [[true, '켜기'], [false, '끄기']] },
  { k: 'rate', label: '음성 속도', opts: [['slow', '느림'], ['normal', '보통']] },
  { k: 'hint', label: '힌트 시간', opts: [['5', '5초 · 10초'], ['10', '10초 · 20초'], ['nofinger', '손가락 시범 끄기']] },
  { k: 'wait', label: '기다리는 시간', opts: [['real', '실제 시간'], ['fast', '빠르게']] },
  { k: 'esp', label: '추출 동작', opts: [['detail', '자세히'], ['simple', '간단히']] },
];
function openSettings() {
  const P = $('#setPanel');
  let h = `<h2>선생님 설정</h2>`;
  SET_SCHEMA.forEach(r => {
    h += `<div class="srow"><div class="lab">${r.label}</div>` + r.opts.map(([v, t]) => `<button class="opt${cfg()[r.k] === v ? ' on' : ''}" data-k="${r.k}" data-v='${JSON.stringify(v)}'>${t}</button>`).join('') + `</div>`;
  });
  h += `<div class="srow"><div class="lab">학교</div><input id="inSchool" maxlength="30"></div>
    <div class="srow"><div class="lab">닉네임</div><input id="inNick" maxlength="20"></div>
    <div class="srow"><span class="note">${LOG_FORM.url ? '학교·닉네임과 과정 시작/완료 기록은 선생님의 구글 설문지로 전송돼요.' : '사용 기록 전송이 아직 설정되지 않았어요 (이 기기에만 저장).'}</span></div>
    <div class="srow"><div class="lab">학생 이름</div><input id="inName" maxlength="20"></div>
    <div class="srow"><div class="lab">수험번호</div><input id="inNum" maxlength="10" inputmode="numeric"></div>
    <div class="srow"><span class="note">학생 이름과 수험번호(자기소개 멘트용)는 이 기기 안에만 저장되고 어디에도 전송되지 않아요.</span></div>
    <div class="srow"><div class="lab">기록</div><span>준비 ${S.records.prep}회 · 시연 ${S.records.demo}회 · 정리 ${S.records.clean}회</span><button class="opt danger" id="resetRec">기록 초기화</button></div>
    <div class="srow"><div class="lab">음성</div><span class="note">${TTS.ok ? (TTS.voice ? '한국어 음성 사용 가능' : '음성 가능 (한국어 음성이 없으면 기기 설정에서 추가)') : '이 기기는 음성을 지원하지 않아요 (효과음만)'}</span></div>
    <button class="sclose" id="setClose">닫기</button>`;
  P.innerHTML = h;
  $('#inName').value = cfg().name; $('#inNum').value = cfg().number;
  $('#inSchool').value = cfg().school; $('#inNick').value = cfg().nick;
  $('#inSchool').oninput = e => { cfg().school = e.target.value.trim(); saveStore(); };
  $('#inNick').oninput = e => { cfg().nick = e.target.value.trim(); saveStore(); };
  P.querySelectorAll('.opt[data-k]').forEach(b => b.onclick = () => {
    cfg()[b.dataset.k] = JSON.parse(b.dataset.v); saveStore(); applySettings();
    P.querySelectorAll(`.opt[data-k="${b.dataset.k}"]`).forEach(x => x.classList.toggle('on', x === b));
  });
  $('#inName').oninput = e => { cfg().name = e.target.value.trim(); saveStore(); };
  $('#inNum').oninput = e => { cfg().number = e.target.value.trim(); saveStore(); };
  let armed = false;
  $('#resetRec').onclick = e => {
    if (!armed) { armed = true; e.target.textContent = '한 번 더 누르면 초기화'; return; }
    S.records = { prep: 0, demo: 0, clean: 0 }; saveStore(); buildHome(); openSettings();
  };
  $('#setClose').onclick = () => { $('#settings').classList.remove('on'); buildHome(); };
  $('#settings').classList.add('on');
}
function applySettings() { document.body.classList.toggle('notext', !cfg().text); }

/* ---------- 14. 디버그 · 자동시험 ---------- */
function drawDebug() {
  if (!DEBUG) return;
  let s = '';
  const ring = (x, y, r, label) => s += `<circle class="dbgT" cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y}" font-size="16" fill="#ff2d55" text-anchor="middle">${label}</text>`;
  for (const k in SPOTS) { const t = SPOTS[k]; if (t.rect) s += `<rect class="dbgT" x="${t.rect[0]}" y="${t.rect[1]}" width="${t.rect[2]}" height="${t.rect[3]}"/><text x="${t.cx}" y="${t.cy}" font-size="16" fill="#ff2d55">${k}</text>`; else ring(t.cx, t.cy, t.r, k); }
  for (const k in TOWEL_POSITIONS) { const t = tgt('T.' + k); ring(t.cx, t.cy, t.r, 'T.' + k); }
  for (const k in HOTS) { const h = HOTS[k]; s += `<circle class="dbgT" style="stroke:#0a84ff" cx="${h.x}" cy="${h.y}" r="${h.r}"/><text x="${h.x}" y="${h.y}" font-size="16" fill="#0a84ff" text-anchor="middle">${k}</text>`; }
  layerDbg.innerHTML = s;
}
function setDbg(step, m) {
  if (!DEBUG && !TEST) return;
  const L = $('#dbgLabel'); L.classList.remove('hidden');
  const c = COURSES[CID];
  L.textContent = `${c ? c.name : ''} ${STEP + 1}단계 「${step.name}」 · ${missionName(m)}`;
}
function testFail(name) { const t = $('#testMsg'); t.className = 'fail'; t.textContent = '막힘: ' + name; }
const TEST_ORDER = ['prep', 'demo', 'clean'];
function testNext(cid) {
  const i = TEST_ORDER.indexOf(cid);
  const t = $('#testMsg'); t.className = 'ok';
  if (i < TEST_ORDER.length - 1) { t.textContent = `${COURSES[cid].name} 끝 ✓ → ${COURSES[TEST_ORDER[i + 1]].name}`; setTimeout(() => playCourse(TEST_ORDER[i + 1], 0), 1200); }
  else { t.textContent = 'AUTOTEST OK · 준비·시연·정리 모두 끝까지 진행됨'; window.__autotestDone = true; }
}

function fingerFor(yt) { const B = svg.getBoundingClientRect().bottom; return yt <= B - 154 ? yt + 72 : Math.min((yt + B - 10) / 2, yt + 72); }
/* ---------- 15. 시작 ---------- */
function boot() {
  svg = $('#stage');
  layerScene = $('#scene'); layerItems = $('#items'); layerHots = $('#hots'); layerFx = $('#fx'); layerDbg = $('#dbg');
  layerScene.innerHTML = sceneSVG();
  loadStore();
  if (TEST) { cfg().wait = 'fast'; }
  applySettings();
  bindPointer();
  $('#startLogo').innerHTML = APP_ICON_INNER;
  $('#bHome').innerHTML = ICON.home; $('#bSpeak').innerHTML = ICON.speaker; $('#bRedo').innerHTML = ICON.redo;
  $('#cHome').innerHTML = ICON.home; $('#cAgain').innerHTML = ICON.redo;
  $('#bHome').onclick = once(() => { unlockMedia(); goHome(); });
  $('#bSpeak').onclick = once(() => { unlockMedia(); if (CUR) CUR.repeat(); }, 400);
  $('#bRedo').onclick = once(() => { unlockMedia(); if (CID) playCourse(CID, STEP); });
  $('#cHome').onclick = once(() => { unlockMedia(); goHome(); });
  $('#cAgain').onclick = once(() => { unlockMedia(); if (CID) playCourse(CID, 0); });
  // 시작 버튼: 소리·음성 준비를 여기서 끝내 둠
  $('#startBtn').onclick = once(() => {
    unlockMedia();
    try { if (TTS.ok) { speechSynthesis.getVoices(); setTimeout(pickVoice, 300); } } catch (e) { }
    SND.pop(); openProfile();
  });
  // 누가 하나요? (매번 확인, 지난번 값이 미리 채워져 있음)
  $('#pOk').innerHTML = ICON.check;
  $('#pOk').onclick = once(() => {
    const sc = $('#pSchool'), nk = $('#pNick');
    let ok = true;
    [sc, nk].forEach(i => { i.classList.remove('bad'); if (!i.value.trim()) { void i.offsetWidth; i.classList.add('bad'); ok = false; } });
    if (!ok) { SND.err(); return; }
    cfg().school = sc.value.trim(); cfg().nick = nk.value.trim(); saveStore();
    SND.pop(); buildHome(); showScreen('home');
  }, 400);
  // 톱니: 2초 길게 눌러야 열림
  const gear = $('#gear'); gear.innerHTML = ICON.gear;
  let gearT = null;
  gear.addEventListener('pointerdown', e => { e.preventDefault(); gear.classList.add('pressing'); gearT = setTimeout(() => { gear.classList.remove('pressing'); openSettings(); }, 2000); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => gear.addEventListener(ev, () => { clearTimeout(gearT); gear.classList.remove('pressing'); }));
  gear.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 300));
  document.addEventListener('gesturestart', e => e.preventDefault());
  buildHome();
  if (DEBUG) layerDbg.style.display = '';
  if (TEST) { showScreen('play'); setTimeout(() => playCourse('prep', 0), 300); }
  // 시험용 정보 (화면에는 영향 없음)
  window.__dbg = {
    state() {
      const c = CUR, scr = (document.querySelector('.screen.on') || {}).id;
      if (!c) return { scr, type: null, cid: CID, step: STEP };
      const h = c.h.hint ? c.h.hint() : null, conv = p => p && toScreen(p);
      const fin = h && h.to ? fingerFor(toScreen(h.to).y) : null;
      return { scr, fin, cid: CID, step: STEP, type: c.m.type, busy: c.busy, mode: c.mode, n: c.m.n, ms: c.m.ms, from: conv(h && h.from), to: conv(h && h.to), lift: 72, say: c.guide() };
    },
    I: () => I,
  };
}
