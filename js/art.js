'use strict';
/* =====================================================================
   그림 (인라인 SVG) — 장면과 물건
   머신·그라인더는 machine.jpg / grinder.jpg 의 사진 픽셀 좌표 그대로 그린 뒤
   transform 으로 장면에 맞게 줄여서 배치합니다. (사진 파일은 불러오지 않음)
   ===================================================================== */
const K = '#262220';   // 윤곽선 색

function dropShape(x, y, s = 1, c = '#4aa8e8') {
  return `<path d="M${x},${y - 10 * s} C${x + 7 * s},${y - 1 * s} ${x + 6 * s},${y + 6 * s} ${x},${y + 6 * s} C${x - 6 * s},${y + 6 * s} ${x - 7 * s},${y - 1 * s} ${x},${y - 10 * s}Z" fill="${c}" stroke="${K}" stroke-width="${1.6 * s}"/>`;
}
function sparkle(x, y, s = 1) {
  return `<path class="spark" d="M${x},${y - 15 * s} L${x + 4 * s},${y - 4 * s} L${x + 15 * s},${y} L${x + 4 * s},${y + 4 * s} L${x},${y + 15 * s} L${x - 4 * s},${y + 4 * s} L${x - 15 * s},${y} L${x - 4 * s},${y - 4 * s}Z" fill="#fff" stroke="#f2b705" stroke-width="2.5"/>`;
}
function wetSpots(a, pts) {
  if (!a || a <= .01) return '';
  return `<g opacity="${a.toFixed(2)}">${pts.map(([x, y, s]) => dropShape(x, y, s, '#8fd0f5')).join('')}</g>`;
}
function starPath(cx, cy, R, r) {
  let d = '';
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(1) + ',' + (cy + rr * Math.sin(a)).toFixed(1); }
  return d + 'Z';
}
function polar(cx, cy, r, deg) { const a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
const heartPath = (cx, cy, s) => `M${cx},${cy + 10 * s} C${cx - 4 * s},${cy + 5 * s} ${cx - 16 * s},${cy - 2 * s} ${cx - 15 * s},${cy - 9 * s} C${cx - 14 * s},${cy - 16 * s} ${cx - 4 * s},${cy - 15 * s} ${cx},${cy - 8 * s} C${cx + 4 * s},${cy - 15 * s} ${cx + 14 * s},${cy - 16 * s} ${cx + 15 * s},${cy - 9 * s} C${cx + 16 * s},${cy - 2 * s} ${cx + 4 * s},${cy + 5 * s} ${cx},${cy + 10 * s}Z`;

/* ---------------- 움직이는 물건 ---------------- */
const DRAW = {
  towel(p) {
    const w = p.c === 'w';
    let top, front;
    if (w) { top = p.wet ? '#e2edf6' : '#ffffff'; front = p.wet ? '#c4d8e8' : '#ebe9e1'; }
    else { top = p.wet ? '#7b4a22' : '#b07a45'; front = p.wet ? '#5e3717' : '#8f5e30'; }
    if (p.wrap) {   // 스팀 노즐을 감싼 모양
      return `<path d="M-34,-70 Q-44,-30 -30,10 Q0,22 30,10 Q44,-30 34,-70 Q0,-84 -34,-70Z" fill="${top}" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
        <path d="M-26,-52 Q0,-40 26,-54 M-28,-24 Q0,-12 28,-26 M-26,2 Q0,10 26,0" fill="none" stroke="${K}" stroke-opacity=".35" stroke-width="3"/>
        ${dropShape(-40, -78, 1.2)}${dropShape(42, -60, 1.2)}`;
    }
    let s = `<rect x="-72" y="-24" width="144" height="24" rx="5" fill="${front}" stroke="${K}" stroke-width="4"/>
      <path d="M-72,-24 L72,-24 L60,-62 L-60,-62Z" fill="${top}" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M-65,-43 L65,-43" stroke="${K}" stroke-opacity=".3" stroke-width="3"/>
      <path d="M-70,-11 L70,-11" stroke="${K}" stroke-opacity=".22" stroke-width="2.5"/>`;
    if (p.wet) {
      s += `<path d="M-50,-53 L-22,-53" stroke="#fff" stroke-opacity=".55" stroke-width="5" stroke-linecap="round"/>`;
      s += dropShape(-38, -78, 1.4) + dropShape(2, -88, 1.7) + dropShape(42, -76, 1.4);
    } else {
      let f = '';
      for (let x = -66; x <= 66; x += 12) f += `<circle cx="${x}" cy="0" r="6" fill="${front}" stroke="${K}" stroke-width="2.5"/>`;
      let c = '';
      [[-40, -51], [-8, -33], [26, -52], [46, -32], [-46, -31], [6, -54]].forEach(([x, y]) => {
        c += `<path d="M${x - 7},${y} q3.5,-7 7,0 q3.5,-7 7,0" fill="none" stroke="${K}" stroke-opacity=".4" stroke-width="2.5" stroke-linecap="round"/>`;
      });
      s += f + c;
    }
    return s;
  },
  cup(p) {
    if (p.t === 'shot') return DRAW.shot(p);
    const big = p.t === 'cap', W = big ? 54 : 38, H = big ? 72 : 56, bw = big ? 32 : 23, ry = big ? 11 : 8;
    const body = `M${-W},${-H} L${W},${-H} C${W - 1},${-H * .35} ${bw + 12},0 ${bw},0 L${-bw},0 C${-bw - 12},0 ${-W + 1},${-H * .35} ${-W},${-H}Z`;
    const hd = `M${W - 5},${-H + 16} C${W + 30},${-H + 10} ${W + 26},-16 ${W - 14},-13`;
    let s = `<path d="${hd}" fill="none" stroke="${K}" stroke-width="14" stroke-linecap="round"/>
      <path d="${hd}" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/>
      <path d="${body}" fill="#fff" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M${-W + 9},${-H + 12} C${-W + 10},${-H * .3} ${-bw - 2},-8 ${-bw + 6},-6" fill="none" stroke="#dfe3e6" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="0" cy="${-H}" rx="${W}" ry="${ry}" fill="#f2f2f2" stroke="${K}" stroke-width="4"/>
      <ellipse cx="0" cy="${-H + 1}" rx="${W - 6}" ry="${ry - 3}" fill="#dadde0"/>`;
    if (p.art === 'heart') {
      s += `<ellipse cx="0" cy="${-H + 1}" rx="${W - 6}" ry="${ry - 3}" fill="#a8693a"/>
        <path d="${heartPath(0, -H + 1, big ? 1.4 : 1)}" transform="translate(0 ${-H + 1}) scale(1 .45) translate(0 ${H - 1})" fill="#fff"/>`;
    } else if (p.coffee > .02) {
      s += `<ellipse cx="0" cy="${-H + 1}" rx="${W - 6}" ry="${ry - 3}" fill="#c8894a"/>
        <ellipse cx="0" cy="${-H + 1.5}" rx="${(W - 12) * clamp(1.2 - p.coffee, .25, 1)}" ry="${(ry - 5) * clamp(1.2 - p.coffee, .25, 1)}" fill="#5a3218"/>`;
    } else if (p.water > .02) {
      s += `<ellipse cx="0" cy="${-H + 1}" rx="${W - 6}" ry="${ry - 3}" fill="#9ad6f4" opacity="${(.4 + .6 * p.water).toFixed(2)}"/>
        <path d="M${-W * .4},${-H} q${W * .2},-3 ${W * .4},0" stroke="#fff" stroke-width="2.5" fill="none" opacity=".8"/>`;
    }
    if (p.steam) s += `<g class="steam" fill="none" stroke="#b9c6cf" stroke-width="5" stroke-linecap="round">
        <path d="M-16,${-H - 12} q-9,-12 0,-24 q9,-12 0,-24"/><path d="M0,${-H - 14} q-9,-12 0,-24 q9,-12 0,-24"/><path d="M16,${-H - 12} q-9,-12 0,-24 q9,-12 0,-24"/></g>`;
    s += wetSpots(p.dirty, big ? [[-28, -42, 1.2], [6, -26, 1.1], [30, -48, 1.2], [-6, -52, .9]] : [[-18, -32, 1], [12, -20, 1], [20, -40, .9]]);
    if (p.shine) s += sparkle(W - 4, -H - 8, 1.1);
    return s;
  },
  shot(p) {
    const H = 80, lvl = Math.max(p.coffee || 0, p.water || 0);
    const xAt = y => 23 + 4 * (-y / H);
    let s = `<path d="M-27,-80 L27,-80 L23,0 L-23,0Z" fill="rgba(215,238,252,.45)" stroke="${K}" stroke-width="3.5" stroke-linejoin="round"/>`;
    if (lvl > .01) {
      const y = -6 - lvl * 70, xs = xAt(y);
      const col = p.coffee > .01 ? '#4b2a14' : 'rgba(140,205,240,.8)';
      s += `<path d="M-21,-6 L21,-6 L${xs - 2},${y} L${-xs + 2},${y}Z" fill="${col}"/>`;
      if (p.coffee > .01) s += `<path d="M${-xs + 2},${y} L${xs - 2},${y} L${xs - 2.2},${y + 6} L${-xs + 2.2},${y + 6}Z" fill="#c58a4c"/>`;
    }
    if (p.used) s += `<path d="M-21,-10 L21,-10 L21,-6 L-21,-6Z" fill="#4b2a14" opacity=".6"/><path d="M-18,-40 L-16,-14" stroke="#4b2a14" stroke-width="3" opacity=".4"/>`;
    s += `<rect x="-22" y="-8" width="44" height="8" rx="2" fill="rgba(255,255,255,.55)"/>`;
    [-30, -6 - SHOT_LINE * 70].forEach(y => {
      s += `<path d="M-15,${y} L15,${y}" stroke="${K}" stroke-width="5.5" stroke-linecap="round" opacity=".35"/><path d="M-15,${y} L15,${y}" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>`;
    });
    s += `<ellipse cx="0" cy="-80" rx="27" ry="6" fill="none" stroke="${K}" stroke-width="3"/>
      <path d="M-18,-70 L-16,-14" stroke="#fff" stroke-width="3" opacity=".7" stroke-linecap="round"/>`;
    if (p.steam) s += `<g class="steam" fill="none" stroke="#b9c6cf" stroke-width="4" stroke-linecap="round"><path d="M-8,-92 q-7,-10 0,-20 q7,-10 0,-20"/><path d="M8,-92 q-7,-10 0,-20 q7,-10 0,-20"/></g>`;
    s += wetSpots(p.dirty, [[-10, -50, .9], [10, -30, .9]]);
    if (p.shine) s += sparkle(24, -88, 1);
    return s;
  },
  pitcher(p, id) {
    const body = 'M-48,0 L48,0 L40,-112 L-38,-112 L-68,-126 L-45,-92 Z';
    const water = p.water || 0, milk = p.milk || 0, foam = p.foam || 0;
    let liq = '';
    if (water > .01) {
      const y = -112 * water;
      liq = `<g clip-path="url(#cp_${id})"><rect x="-80" y="${y}" width="160" height="${-y + 2}" fill="#7cc5ee"/><path d="M-60,${y} L60,${y}" stroke="#fff" stroke-width="3" opacity=".8"/></g>`;
    } else if (milk > .01) {
      const y = -112 * milk, yf = -112 * Math.min(.95, milk + foam * .25);
      let bub = ''; if (foam > .05) for (let i = 0; i < 7; i++) bub += `<circle cx="${-34 + i * 11}" cy="${yf + 6 + (i % 2) * 4}" r="${2.5 + (i % 3)}" fill="none" stroke="#e2dccf" stroke-width="1.5"/>`;
      liq = `<g clip-path="url(#cp_${id})"><rect x="-80" y="${y}" width="160" height="${-y + 2}" fill="#fffdf2"/>${foam > .05 ? `<rect x="-80" y="${yf}" width="160" height="${y - yf + 1}" fill="#ffffff"/>${bub}` : ''}
        <path d="M-60,${yf} L60,${yf}" stroke="#e8e0cc" stroke-width="3"/></g>`;
    }
    const hd = 'M40,-98 C84,-96 82,-30 46,-24';
    let s = `<defs><clipPath id="cp_${id}"><path d="${body}"/></clipPath></defs>
      <path d="${hd}" fill="none" stroke="${K}" stroke-width="15" stroke-linecap="round"/>
      <path d="${hd}" fill="none" stroke="#cfd5da" stroke-width="7" stroke-linecap="round"/>
      ${liq}
      <path d="${body}" fill="url(#gSteelH)" fill-opacity="${liq ? .42 : 1}" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
      <rect x="16" y="-100" width="8" height="90" rx="4" fill="#fff" opacity=".55"/>
      <path d="M-40,-92 L36,-92" stroke="#fff" stroke-width="2.5" stroke-dasharray="6 5" opacity=".9"/>
      <path d="M-38,-112 L40,-112" stroke="${K}" stroke-width="5" stroke-linecap="round"/>`;
    s += wetSpots(p.dirty, [[-22, -60, 1.2], [10, -36, 1.1], [24, -80, 1]]);
    if (p.shine) s += sparkle(30, -120, 1.1);
    if (p.flip) s = `<g transform="rotate(180 0 -63)">${s}</g>`;
    return s;
  },
  milk(p) {   // 빨간색·흰색 1L 종이 우유팩 (글자 없음)
    let s = `<path d="M-40,0 L40,0 L40,-128 L-40,-128Z" fill="#fbfbfb" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M-40,-128 L40,-128 L40,-96 L-40,-96Z" fill="#e23b3b" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M-40,-128 L0,-158 L40,-128Z" fill="#d22f2f" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
      <rect x="-30" y="-170" width="60" height="12" rx="2" fill="#f0f0f0" stroke="${K}" stroke-width="3.5"/>
      <path d="M0,-84 C14,-64 16,-50 0,-46 C-16,-50 -14,-64 0,-84Z" fill="#e23b3b" opacity=".85"/>
      <path d="M-40,-30 L40,-30" stroke="#e23b3b" stroke-width="6"/>
      <rect x="-33" y="-122" width="7" height="114" rx="3" fill="#fff" opacity=".7"/>`;
    if (p.ok) s += `<g class="popstay"><circle cx="38" cy="-164" r="22" fill="#2ecc71" stroke="#fff" stroke-width="5"/><path d="M27,-164 L35,-156 L49,-172" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    return s;
  },
  saucer(p) {
    const L = p.s === 'L', rx = L ? 72 : 54, ry = L ? 19 : 15;
    let s = `<ellipse cx="0" cy="5" rx="${rx}" ry="${ry}" fill="#fff" stroke="${K}" stroke-width="4"/>
      <ellipse cx="0" cy="2" rx="${rx * .55}" ry="${ry * .5}" fill="#eceff1" stroke="#b5bdc3" stroke-width="2.5"/>`;
    s += wetSpots(p.dirty, [[-rx * .55, 4, .9], [rx * .5, 6, .9], [rx * .1, 14, .8]]);
    if (p.shine) s += sparkle(rx - 6, -10, 1);
    return s;
  },
  spoon(p) {
    const L = p.l === 'L', hx = L ? -96 : -62, bx = L ? 68 : 44, brx = L ? 26 : 20, bry = L ? 12 : 10;
    let s = `<rect x="${hx}" y="-5" width="${bx - brx - hx + 6}" height="10" rx="5" fill="url(#gSteel)" stroke="${K}" stroke-width="3"/>
      <ellipse cx="${bx}" cy="0" rx="${brx}" ry="${bry}" fill="url(#gSteel)" stroke="${K}" stroke-width="3.5"/>
      <ellipse cx="${bx + 3}" cy="-2" rx="${brx * .5}" ry="${bry * .4}" fill="#fff" opacity=".8"/>`;
    s += wetSpots(p.dirty, [[hx + 30, -8, .8], [bx - 4, -6, .8]]);
    if (p.shine) s += sparkle(bx + brx, -14, .9);
    return s;
  },
  pf(p) {   // 포터필터 (기준점 = 바스켓 윗면 가운데)
    let s = `<line x1="34" y1="18" x2="134" y2="58" stroke="${K}" stroke-width="27" stroke-linecap="round"/>
      <line x1="34" y1="18" x2="134" y2="58" stroke="#2c2c2c" stroke-width="19" stroke-linecap="round"/>
      <line x1="60" y1="24" x2="126" y2="50" stroke="#777" stroke-width="4" stroke-linecap="round"/>
      <rect x="-64" y="3" width="16" height="10" rx="3" fill="#9aa3ab" stroke="${K}" stroke-width="3"/>
      <rect x="48" y="3" width="16" height="10" rx="3" fill="#9aa3ab" stroke="${K}" stroke-width="3"/>
      <path d="M-50,0 L50,0 L44,36 L-44,36Z" fill="url(#gSteel)" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
      <rect x="-17" y="36" width="11" height="13" rx="2" fill="#8d969e" stroke="${K}" stroke-width="3"/>
      <rect x="6" y="36" width="11" height="13" rx="2" fill="#8d969e" stroke="${K}" stroke-width="3"/>`;
    if (!p.on) {
      s += `<ellipse cx="0" cy="0" rx="47" ry="11" fill="#3b3f44" stroke="${K}" stroke-width="3"/>`;
      if (p.used) s += `<ellipse cx="0" cy="1" rx="41" ry="8" fill="#3a2414"/><path d="M-18,0 L-4,3 L10,-1 L22,2" stroke="#21140b" stroke-width="2.5" fill="none"/>`;
      else if (p.dose > .01) {
        if (p.tamped) s += `<ellipse cx="0" cy="2" rx="41" ry="8" fill="#4a2c17"/><ellipse cx="0" cy="2" rx="30" ry="5" fill="none" stroke="#6b4426" stroke-width="2"/>`;
        else if (p.level) s += `<ellipse cx="0" cy="0" rx="43" ry="9" fill="#7a4b2a"/>` + [[-20, -1], [-5, 3], [12, -2], [25, 2], [0, -4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#a06a3e"/>`).join('');
        else {
          const h = 6 + 26 * p.dose;
          s += `<path d="M-43,1 Q-30,${1 - h} 0,${1 - h * 1.1} Q30,${1 - h} 43,1 Q0,10 -43,1Z" fill="#7a4b2a" stroke="#5a3519" stroke-width="2"/>`
            + [[-18, -h * .5], [4, -h * .8], [20, -h * .4], [-4, -h * .3]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.3" fill="#a06a3e"/>`).join('');
        }
      }
      if (p.rim > .01) s += `<g opacity="${p.rim.toFixed(2)}" fill="#7a4b2a">` + [[-46, 2], [-40, -6], [-26, -10], [26, -10], [40, -6], [47, 1], [-34, 9], [36, 8], [52, 6], [-52, 6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6"/>`).join('') + `</g>`;
      if (p.dirty > .01) s += `<g opacity="${p.dirty.toFixed(2)}"><circle cx="-20" cy="16" r="5" fill="#7a5a40"/><circle cx="14" cy="22" r="4" fill="#7a5a40"/><circle cx="-34" cy="-2" r="4" fill="#5a3a20"/><circle cx="24" cy="2" r="4" fill="#5a3a20"/>${dropShape(30, 18, .9, '#8fd0f5')}</g>`;
    } else if (p.dirty > .01) s += `<g opacity="${p.dirty.toFixed(2)}"><circle cx="-20" cy="16" r="5" fill="#7a5a40"/><circle cx="14" cy="22" r="4" fill="#7a5a40"/>${dropShape(30, 18, .9, '#8fd0f5')}</g>`;
    if (p.shine) s += sparkle(-48, -14, 1);
    return s;
  },
  tamper() {   // 검은 손잡이 + 은색 바닥 (사진과 같이)
    return `<rect x="-9" y="-40" width="18" height="22" fill="url(#gSteel)" stroke="${K}" stroke-width="3"/>
      <path d="M-14,-40 C-26,-60 -26,-80 -16,-92 Q0,-102 16,-92 C26,-80 26,-60 14,-40Z" fill="#1c1c1e" stroke="${K}" stroke-width="4"/>
      <ellipse cx="-7" cy="-76" rx="4" ry="10" fill="#fff" opacity=".3"/>
      <rect x="-38" y="-20" width="76" height="20" rx="5" fill="url(#gSteel)" stroke="${K}" stroke-width="4"/>`;
  },
  brush() {   // 솔 (손잡이는 아래, 털은 위)
    return `<rect x="-6" y="-62" width="12" height="62" rx="6" fill="#c98d4b" stroke="${K}" stroke-width="3.5"/>
      <rect x="-12" y="-76" width="24" height="16" rx="3" fill="#9aa3ab" stroke="${K}" stroke-width="3"/>
      <path d="M-14,-76 L-22,-124 Q0,-132 22,-124 L14,-76Z" fill="#d9b77a" stroke="${K}" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M-8,-80 L-12,-120 M0,-80 L0,-124 M8,-80 L12,-120" stroke="#a9874d" stroke-width="2.5"/>`;
  },
  mug() {   // 솔이 꽂힌 흰 컵 (다른 솔은 그림으로만)
    return `<path d="M-30,-60 L-34,-108 L-22,-112 L-20,-60Z" fill="#555" stroke="${K}" stroke-width="3"/>
      <path d="M18,-60 L28,-118 Q36,-122 40,-116 L30,-60Z" fill="#d9b77a" stroke="${K}" stroke-width="3"/>
      <path d="M24,-58 C44,-58 44,-22 24,-22" fill="none" stroke="${K}" stroke-width="10"/><path d="M24,-58 C44,-58 44,-22 24,-22" fill="none" stroke="#fff" stroke-width="4"/>
      <path d="M-30,-64 L30,-64 L28,-4 Q28,0 24,0 L-24,0 Q-28,0 -28,-4Z" fill="#fff" stroke="${K}" stroke-width="4" stroke-linejoin="round"/>
      <ellipse cx="0" cy="-64" rx="30" ry="6" fill="#eee" stroke="${K}" stroke-width="3"/>`;
  },
  tray() {   // 짙은 갈색 사각 쟁반
    return `<rect x="-225" y="-95" width="450" height="190" rx="18" fill="#3e220c" stroke="${K}" stroke-width="5"/>
      <rect x="-210" y="-80" width="420" height="162" rx="10" fill="#5e3517" stroke="#2a1606" stroke-width="3"/>
      <path d="M-202,-72 L202,-72" stroke="#7c4a24" stroke-width="4" opacity=".7"/>`;
  },
  plate(p) {
    const L = p.s === 'L', rx = L ? 86 : 66, ry = L ? 22 : 16;
    return `<ellipse cx="0" cy="0" rx="${rx}" ry="${ry}" fill="#fff" stroke="${K}" stroke-width="4"/><ellipse cx="0" cy="-2" rx="${rx * .62}" ry="${ry * .5}" fill="#eef1f3"/>`;
  },
  doser(p) {
    const h = 92 * p.fill;
    if (h < .5) return '';
    return `<path d="M-52,-2 L52,-2 L52,${-2 - h} Q0,${-2 - h - 12} -52,${-2 - h}Z" fill="#6b4024" opacity=".92"/>`
      + [[-30, -10], [-6, -16], [18, -9], [34, -18], [-18, -24]].filter(([, y]) => -y < h).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#94613a"/>`).join('');
  },
  grounds(p) {
    if (p.a <= .01) return '';
    const pts = [[70, 478], [96, 470], [130, 482], [158, 474], [178, 488], [84, 506], [118, 520], [150, 512], [176, 530], [100, 546], [140, 548],
      [30, 578], [62, 590], [210, 584], [236, 598], [44, 604], [190, 606], [120, 600], [96, 440], [146, 444]];
    return `<g opacity="${p.a.toFixed(2)}" fill="#6b4024">${pts.map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${5 + i % 3 * 2}" ry="${3 + i % 2}"/>`).join('')}</g>`;
  },
  stains(p) {
    if (p.a <= .01) return '';
    return `<g opacity="${p.a.toFixed(2)}">
      <path d="M915,300 q4,30 -2,62 q-3,8 4,10 q6,-2 3,-10 q-4,-34 2,-62Z" fill="#6b4024"/>
      <path d="M1012,296 q6,24 0,48 q-2,7 4,8 q6,-1 3,-8 q-5,-24 1,-48Z" fill="#6b4024"/>
      <ellipse cx="930" cy="432" rx="40" ry="7" fill="#5a3218"/><ellipse cx="1030" cy="440" rx="26" ry="6" fill="#5a3218"/>
      <ellipse cx="1110" cy="430" rx="18" ry="5" fill="#6b4024"/><ellipse cx="850" cy="446" rx="22" ry="5" fill="#8fd0f5" opacity=".8"/>
      <circle cx="880" cy="282" r="6" fill="#6b4024"/><circle cx="1050" cy="270" r="5" fill="#6b4024"/>
      <ellipse cx="1080" cy="350" rx="9" ry="13" fill="#8fd0f5" opacity=".7"/></g>`;
  },
  kb(p) {
    if (!p.n) return '';
    return `<path d="M-50,0 Q-30,-12 -10,-7 Q10,-16 30,-7 Q46,-10 52,0Z" fill="#3a2414" stroke="${K}" stroke-width="2.5"/>`;
  },
  stream(p) {
    if (!p.on) return '';
    const L = p.len;
    if (p.c === 'shower') return [-30, -15, 0, 15, 30].map(x => `<line x1="${x}" y1="0" x2="${x * 1.2}" y2="${L}" stroke="#8fd0f5" stroke-width="5" stroke-linecap="round"/><line x1="${x}" y1="0" x2="${x * 1.2}" y2="${L}" stroke="#fff" stroke-width="2.5" class="flow"/>`).join('');
    if (p.c === 'coffee' || p.c === 'water2') {
      const col = p.c === 'coffee' ? '#5a3218' : '#8fd0f5', hi = p.c === 'coffee' ? '#a5683a' : '#fff', w = (p.w || 22) / 2;
      return [-9, 9].map(x => `<line x1="${x}" y1="0" x2="${x * w / 9}" y2="${L}" stroke="${col}" stroke-width="5" stroke-linecap="round"/><line x1="${x}" y1="0" x2="${x * w / 9}" y2="${L}" stroke="${hi}" stroke-width="2" class="flow"/>`).join('');
    }
    if (p.c === 'grounds') return `<line x1="0" y1="0" x2="0" y2="${L}" stroke="#7a4b2a" stroke-width="12" stroke-dasharray="4 5" class="flow" stroke-linecap="round"/>`;
    return `<line x1="0" y1="0" x2="0" y2="${L}" stroke="#8fd0f5" stroke-width="11" stroke-linecap="round"/><line x1="0" y1="0" x2="0" y2="${L}" stroke="#fff" stroke-width="4" class="flow"/>`;
  },
  thermo(p) {   // 온도계 표시 (초록 → 주황 → 빨강)
    if (!p.show) return '';
    const t = p.t, col = t < .4 ? '#2ecc71' : t < .75 ? '#f39c12' : '#e74c3c', h = 20 + 150 * t;
    return `<rect x="-52" y="-230" width="104" height="270" rx="22" fill="#fff" stroke="${K}" stroke-width="5"/>
      <rect x="-14" y="-212" width="28" height="200" rx="14" fill="#eef1f3" stroke="${K}" stroke-width="4"/>
      <rect x="-8" y="${-12 - h}" width="16" height="${h}" rx="8" fill="${col}"/>
      <circle cx="0" cy="0" r="26" fill="${col}" stroke="${K}" stroke-width="5"/>
      <path d="M22,-180 L36,-180 M22,-120 L36,-120 M22,-60 L36,-60" stroke="${K}" stroke-width="4"/>
      <circle cx="-34" cy="-190" r="8" fill="#e74c3c"/><circle cx="-34" cy="-110" r="8" fill="#f39c12"/><circle cx="-34" cy="-40" r="8" fill="#2ecc71"/>`;
  },
  bigcup(p) {   // 푸어링 장면: 손에 든 큰 카푸치노잔
    const W = 140, H = 170, ry = 40;
    const base = p.fill > .02 ? '#c08a5a' : '#8a4f26';
    let s = `<path d="M-320,260 C-240,180 -150,120 -90,70 L-40,40 L60,60 L20,120 C-60,170 -160,240 -220,300Z" fill="#f2c39b" stroke="${K}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M${W - 10},${-H + 40} C${W + 80},${-H + 30} ${W + 70},-30 ${W - 30},-26" fill="none" stroke="${K}" stroke-width="30" stroke-linecap="round"/>
      <path d="M${W - 10},${-H + 40} C${W + 80},${-H + 30} ${W + 70},-30 ${W - 30},-26" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round"/>
      <path d="M${-W},${-H} L${W},${-H} C${W - 4},${-H * .35} 110,0 80,0 L-80,0 C-110,0 ${-W + 4},${-H * .35} ${-W},${-H}Z" fill="#fff" stroke="${K}" stroke-width="7" stroke-linejoin="round"/>
      <ellipse cx="0" cy="${-H}" rx="${W}" ry="${ry}" fill="#f2f2f2" stroke="${K}" stroke-width="7"/>
      <ellipse cx="0" cy="${-H + 4}" rx="${W - 16}" ry="${ry - 10}" fill="${base}"/>
      <ellipse cx="0" cy="${-H + 4}" rx="${(W - 40) * (1 - p.fill * .3)}" ry="${(ry - 18) * (1 - p.fill * .3)}" fill="#5a3218" opacity="${(1 - p.fill).toFixed(2)}"/>`;
    if (p.circle > .02) s += `<ellipse cx="0" cy="${-H + 4}" rx="${70 * p.circle}" ry="${22 * p.circle}" fill="#fffdf6"/>`;
    if (p.heart > .02) s += `<path d="${heartPath(0, 0, 5.2)}" transform="translate(0 ${-H + 6}) scale(1 .38)" fill="#fffdf6" opacity="${p.heart.toFixed(2)}"/>
      <path d="M0,${-H - 20} L0,${-H + 28}" stroke="#c08a5a" stroke-width="5" opacity="${p.heart.toFixed(2)}"/>`;
    s += `<path d="M-40,40 C-20,10 10,0 40,10 L70,30 C40,40 10,60 -10,70Z" fill="#f2c39b" stroke="${K}" stroke-width="6" stroke-linejoin="round"/>
      <path d="M${-W + 20},${-H + 30} C${-W + 22},${-H * .3} -100,-16 -78,-12" fill="none" stroke="#e2e6e9" stroke-width="14" stroke-linecap="round"/>`;
    return s;
  },
  bigpitch(p, id) { return `<g transform="scale(2)">${DRAW.pitcher(p, id + 'b')}</g>`; },
};

// 손가락 판정 영역 [x, y, 너비, 높이] (기준점에서) — 넉넉하게
const HIT = {
  towel: p => p.wrap ? [-60, -100, 120, 120] : [-84, -78, 168, 94],
  cup: p => p.t === 'cap' ? [-72, -100, 154, 108] : p.t === 'esp' ? [-60, -84, 128, 92] : [-48, -102, 96, 110],
  pitcher: () => [-80, -142, 168, 150],
  milk: () => [-62, -180, 124, 186],
  saucer: p => p.s === 'L' ? [-86, -34, 172, 68] : [-70, -32, 140, 64],
  spoon: p => p.l === 'L' ? [-112, -32, 214, 64] : [-82, -32, 154, 64],
  pf: () => [-72, -34, 222, 108],
  tamper: () => [-52, -110, 104, 120],
  brush: () => [-46, -140, 92, 150],
  tray: () => [-225, -95, 450, 190],
  plate: p => p.s === 'L' ? [-90, -26, 180, 52] : [-70, -22, 140, 44],
  bigcup: () => [-170, -230, 380, 260],
  bigpitch: () => [-150, -290, 330, 300],
};
const CTR = { pf: [0, 18] };

/* ---------------- 고정 장면 ---------------- */
// 에스프레소 머신 (machine.jpg 1440×1080 픽셀 좌표로 그림)
function machineSVG() {
  let grid = '';
  for (let i = 0; i <= 34; i++) { const t = i / 34; grid += `<line x1="${(180 + t * 1054).toFixed(1)}" y1="303" x2="${(118 + t * 1134).toFixed(1)}" y2="336" stroke="#6b7177" stroke-width="3"/>`; }
  let tray = '';
  for (let y = 764; y <= 832; y += 8) { const t = (y - 752) / 88; tray += `<line x1="${(146 - 36 * t).toFixed(1)}" y1="${y}" x2="${(1216 + 30 * t).toFixed(1)}" y2="${y}" stroke="#a7aeb5" stroke-width="3.5"/>`; }
  const blue = x => `<rect x="${x - 12}" y="431" width="24" height="5" rx="2.5" fill="#3d8bff"/>`;
  const key = (x, icon) => `<rect x="${x - 19}" y="391" width="38" height="37" rx="7" fill="#34363c" stroke="#0e0e10" stroke-width="3"/>${icon(x, 409)}${blue(x)}`;
  const cupI = (x, y) => `<path d="M${x - 9},${y - 6} h14 v8 a5,5 0 0 1 -5,5 h-4 a5,5 0 0 1 -5,-5z M${x + 5},${y - 3} q6,0 6,4 q0,4 -6,4" fill="none" stroke="#fff" stroke-width="2.4"/>`;
  const cup2I = (x, y) => `<path d="M${x - 11},${y - 8} h11 v7 a4,4 0 0 1 -4,4 h-3 a4,4 0 0 1 -4,-4z M${x - 3},${y - 2} h11 v7 a4,4 0 0 1 -4,4 h-3 a4,4 0 0 1 -4,-4z" fill="none" stroke="#fff" stroke-width="2.2"/>`;
  const powI = (x, y) => `<path d="M${x - 6},${y - 6} a9,9 0 1 0 12,0 M${x},${y - 11} v9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`;
  const stmI = (x, y) => `<path d="M${x - 8},${y + 2} h16 l-3,-9 h-10z M${x - 5},${y + 6} v4 M${x},${y + 6} v4 M${x + 5},${y + 6} v4" fill="none" stroke="#fff" stroke-width="2.2"/>`;
  const hotI = (x, y) => `<path d="M${x - 8},${y - 8} h12 v7 a4,4 0 0 1 -4,4 h-4 a4,4 0 0 1 -4,-4z M${x - 10},${y + 7} q3,-3 6,0 q3,3 6,0 q3,-3 6,0" fill="none" stroke="#fff" stroke-width="2.2"/>`;
  // 스팀 레버 하우징 (왼쪽, 오른쪽은 좌우 대칭)
  const lever = `<path d="M170,384 L250,384 L250,472 Q250,498 226,498 L194,498 Q170,498 170,472Z" fill="url(#gSteel)" stroke="${K}" stroke-width="6"/>
    <rect x="181" y="396" width="58" height="88" rx="10" fill="#151517"/>
    <path d="M166,392 Q170,378 186,380 L240,448 Q244,468 228,472 Z" fill="#1d1d20" stroke="${K}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M178,392 L222,446" stroke="#55575d" stroke-width="5" stroke-linecap="round"/>`;
  const groupHead = cx => `<path d="M${cx - 86},494 L${cx + 86},494 L${cx + 72},542 Q${cx},565 ${cx - 72},542Z" fill="url(#gChrome)" stroke="${K}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M${cx - 66},510 Q${cx},524 ${cx + 66},510" fill="none" stroke="#7d858c" stroke-width="5"/>
    <ellipse cx="${cx}" cy="548" rx="58" ry="10" fill="#4c5157" stroke="${K}" stroke-width="5"/>`;
  return `<g id="machine" transform="translate(600 -160) scale(.75) translate(-105 0)" stroke-linejoin="round">
    <path d="M112,870 L1244,870 L1238,928 Q1230,962 1190,962 L165,962 Q125,962 118,928Z" fill="#232326" stroke="${K}" stroke-width="7"/>
    <path d="M130,925 Q640,950 1225,925" fill="none" stroke="#3a3a3f" stroke-width="6"/>
    <rect x="142" y="488" width="112" height="282" fill="#26262a" stroke="${K}" stroke-width="6"/>
    <rect x="1118" y="488" width="122" height="282" fill="#26262a" stroke="${K}" stroke-width="6"/>
    <rect x="232" y="540" width="896" height="208" fill="url(#gChrome)" stroke="${K}" stroke-width="6"/>
    <path d="M300,560 L330,740 M620,560 L640,740 M860,560 L880,740" stroke="#fff" stroke-width="10" opacity=".35"/>
    <rect x="248" y="700" width="864" height="44" fill="#d5dade" stroke="${K}" stroke-width="5"/>
    <path d="M418,486 L1102,486 L1086,552 L434,552Z" fill="#7f868d" stroke="${K}" stroke-width="5"/>
    <path d="M108,356 L1262,356 L1262,468 Q1258,500 1226,506 L1150,514 L250,514 L140,506 Q112,500 108,468Z" fill="#1f1f23" stroke="${K}" stroke-width="7"/>
    <path d="M178,300 L1236,300 L1256,338 L112,338Z" fill="#a9afb5" stroke="${K}" stroke-width="6"/>
    ${grid}
    <path d="M150,319 L1246,319" stroke="#6b7177" stroke-width="3"/>
    <path d="M110,336 L1258,336 L1260,358 L108,358Z" fill="url(#gSteel)" stroke="${K}" stroke-width="5"/>
    <rect x="262" y="382" width="168" height="62" rx="10" fill="#26272c" stroke="#4a4c52" stroke-width="3"/>
    ${key(300, powI)}${key(347, stmI)}${key(394, hotI)}
    <rect x="478" y="382" width="230" height="62" rx="10" fill="#26272c" stroke="#4a4c52" stroke-width="3"/>
    ${key(503, cupI)}${key(548, cup2I)}${key(593, cupI)}${key(638, cupI)}${key(683, cup2I)}
    <rect x="710" y="382" width="126" height="62" rx="10" fill="#26272c" stroke="#4a4c52" stroke-width="3"/>
    <rect x="740" y="394" width="64" height="44" rx="4" fill="#cfe0ee" stroke="#0e0e10" stroke-width="3"/>
    <path d="M756,408 h22 v10 a6,6 0 0 1 -6,6 h-10 a6,6 0 0 1 -6,-6z" fill="none" stroke="#4a6a8a" stroke-width="3"/>
    <path d="M719,404 l6,-7 l6,7z M719,432 l6,7 l6,-7z" fill="#cfd3d7"/>
    <circle cx="822" cy="404" r="7" fill="none" stroke="#cfd3d7" stroke-width="2.5"/><circle cx="822" cy="432" r="7" fill="none" stroke="#cfd3d7" stroke-width="2.5"/>
    <rect x="838" y="382" width="214" height="62" rx="10" fill="#26272c" stroke="#4a4c52" stroke-width="3"/>
    ${key(863, cupI)}${key(905, cup2I)}${key(947, cupI)}${key(989, cupI)}${key(1031, cup2I)}
    ${lever}
    <g transform="translate(1395 0) scale(-1 1)">${lever}</g>
    ${groupHead(590)}${groupHead(910)}
    <rect x="350" y="512" width="54" height="26" rx="7" fill="#1b1b1d" stroke="${K}" stroke-width="5"/>
    <path d="M362,538 L392,538 L388,612 Q377,624 366,612Z" fill="url(#gSteelH)" stroke="${K}" stroke-width="5"/>
    <circle cx="405" cy="665" r="44" fill="url(#gSteel)" stroke="${K}" stroke-width="6"/>
    <circle cx="405" cy="665" r="34" fill="#fff" stroke="${K}" stroke-width="3"/>
    ${[-120, -80, -40, 0, 40, 80, 120].map(a => { const [x1, y1] = polar(405, 665, 26, a), [x2, y2] = polar(405, 665, 32, a); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${K}" stroke-width="3"/>`; }).join('')}
    <path d="M${polar(405, 665, 28, 20).join(',')} A28,28 0 0 1 ${polar(405, 665, 28, 70).join(',')}" fill="none" stroke="#2ecc71" stroke-width="6"/>
    <line x1="405" y1="665" x2="${polar(405, 665, 26, 40)[0]}" y2="${polar(405, 665, 26, 40)[1]}" stroke="#d63031" stroke-width="5" stroke-linecap="round"/>
    <circle cx="405" cy="665" r="5" fill="${K}"/>
    <path d="M140,752 L1222,752 L1252,842 L104,842Z" fill="#555c63" stroke="${K}" stroke-width="6"/>
    ${tray}
    <path d="M104,842 L1252,842 L1246,872 L110,872Z" fill="url(#gSteel)" stroke="${K}" stroke-width="6"/>
    <rect x="226" y="504" width="34" height="26" rx="5" fill="url(#gSteel)" stroke="${K}" stroke-width="4"/>
    <rect x="1106" y="504" width="34" height="26" rx="5" fill="url(#gSteel)" stroke="${K}" stroke-width="4"/>
    <path d="M244,520 L210,556 L213,640 L250,800" fill="none" stroke="${K}" stroke-width="20" stroke-linecap="round"/>
    <path d="M244,520 L210,556 L213,640 L250,800" fill="none" stroke="#d9dee2" stroke-width="10" stroke-linecap="round"/>
    <path d="M214,636 L229,712" stroke="${K}" stroke-width="30" stroke-linecap="round"/><path d="M214,636 L229,712" stroke="#1d1d20" stroke-width="22" stroke-linecap="round"/>
    <path d="M1122,520 L1146,556 L1142,640 L1102,800" fill="none" stroke="${K}" stroke-width="20" stroke-linecap="round"/>
    <path d="M1122,520 L1146,556 L1142,640 L1102,800" fill="none" stroke="#d9dee2" stroke-width="10" stroke-linecap="round"/>
    <path d="M1142,636 L1128,712" stroke="${K}" stroke-width="30" stroke-linecap="round"/><path d="M1142,636 L1128,712" stroke="#1d1d20" stroke-width="22" stroke-linecap="round"/>
  </g>`;
}
// 그라인더 (grinder.jpg 1080×1440 픽셀 좌표로 그림)
function grinderSVG() {
  let beans = '';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) {
    const y = 482 - r * 16, w = 118 - r * 4, x = 480 - w + c * (2 * w / 11) + (r % 2) * 8;
    if (r === 3 && (c < 3 || c > 8)) continue;
    beans += `<ellipse cx="${x.toFixed(0)}" cy="${y}" rx="12" ry="8" fill="${(r + c) % 3 ? '#4d2a14' : '#62361a'}" stroke="#2a160a" stroke-width="2" transform="rotate(${(r * 37 + c * 23) % 60 - 30} ${x.toFixed(0)} ${y})"/>`;
  }
  return `<g id="grinderG"><g transform="translate(30 -25) scale(.45) translate(-290 0)" stroke-linejoin="round">
    <path d="M338,1032 L642,1032 L648,1300 L332,1300Z" fill="#1b1b1d" stroke="${K}" stroke-width="9"/>
    <path d="M354,1046 L626,1046 L630,1284 L350,1284Z" fill="#2b2b2f"/>
    <path d="M346,540 L613,540 L637,566 L637,1010 L613,1035 L346,1035 L322,1010 L322,566Z" fill="#1f1f23" stroke="${K}" stroke-width="10"/>
    <path d="M336,580 L336,1000" stroke="#3c3c42" stroke-width="10"/>
    <rect x="308" y="610" width="16" height="24" rx="4" fill="#333" stroke="${K}" stroke-width="5"/>
    <rect x="343" y="486" width="274" height="58" rx="8" fill="#18181a" stroke="${K}" stroke-width="9"/>
    <circle cx="332" cy="548" r="12" fill="#18181a" stroke="${K}" stroke-width="5"/><circle cx="628" cy="548" r="12" fill="#18181a" stroke="${K}" stroke-width="5"/>
    <rect x="352" y="542" width="256" height="22" rx="4" fill="url(#gSteel)" stroke="${K}" stroke-width="5"/>
    ${Array.from({ length: 24 }, (_, i) => `<line x1="${362 + i * 10.4}" y1="546" x2="${362 + i * 10.4}" y2="556" stroke="#555" stroke-width="2"/>`).join('')}
    <rect x="356" y="612" width="254" height="232" rx="20" fill="rgba(215,232,248,.42)" stroke="${K}" stroke-width="8"/>
    <path d="M358,612 L608,612 L608,642 Q483,658 358,642Z" fill="#2b2b2f" stroke="${K}" stroke-width="6"/>
    <rect x="476" y="640" width="14" height="150" fill="#555"/>
    <path d="M540,690 L540,780 L520,780" fill="none" stroke="#8a8f94" stroke-width="5"/>
    <path d="M376,660 L376,820" stroke="#fff" stroke-width="10" opacity=".45" stroke-linecap="round"/>
    <rect x="358" y="842" width="250" height="160" rx="8" fill="url(#gChrome)" stroke="${K}" stroke-width="8"/>
    <path d="M362,878 L604,878 M362,962 L604,962" stroke="#8a9299" stroke-width="4"/>
    <circle cx="486" cy="938" r="6" fill="#333"/>
    <rect x="598" y="870" width="62" height="18" rx="8" fill="url(#gSteel)" stroke="${K}" stroke-width="5"/>
    <rect x="614" y="938" width="22" height="44" rx="6" fill="#f07b1e" stroke="${K}" stroke-width="5"/>
    <path d="M438,1000 L542,1000 L546,1150 L516,1150 L512,1065 Q490,1040 468,1065 L464,1150 L434,1150Z" fill="rgba(220,235,245,.6)" stroke="${K}" stroke-width="7"/>
    <path d="M300,142 L650,142 L614,470 Q608,490 588,490 L372,490 Q352,490 346,470Z" fill="rgba(215,232,248,.38)" stroke="${K}" stroke-width="8"/>
    ${beans}
    <path d="M330,160 L372,460" stroke="#fff" stroke-width="12" opacity=".5" stroke-linecap="round"/>
    <path d="M292,100 Q472,80 656,100 L656,144 L292,144Z" fill="#151517" stroke="${K}" stroke-width="8"/>
    <path d="M300,106 Q472,90 648,106" fill="none" stroke="#3d3d42" stroke-width="5"/>
  </g></g>`;
}
function sceneSVG() {
  return `<rect x="-800" y="-600" width="7200" height="2100" fill="#efe9e1"/>
    <rect x="-50" y="0" width="1700" height="560" fill="#efe9e1"/>
    <rect x="-50" y="556" width="1700" height="74" fill="#f6f7f8" stroke="${K}" stroke-width="4"/>
    ${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 97) % 1600}" cy="${566 + (i * 37) % 58}" r="2" fill="#c8ccd0"/>`).join('')}
    <rect x="-50" y="628" width="1700" height="14" fill="#e3e6e9" stroke="${K}" stroke-width="4"/>
    <rect x="-50" y="640" width="1700" height="30" fill="#ffffff" stroke="${K}" stroke-width="3"/>
    <path d="M400,642 L400,668 M800,642 L800,668 M1200,642 L1200,668" stroke="#c9ced3" stroke-width="3"/>
    <rect x="-50" y="668" width="1700" height="20" fill="#bdb6ad"/>
    <rect x="-50" y="686" width="1700" height="214" fill="url(#gTable)" stroke="${K}" stroke-width="4"/>
    <path d="M-50,694 L1650,694" stroke="#fff" stroke-width="4" opacity=".7"/>
    ${grinderSVG()}
    <path d="M290,478 L420,478 L410,462 L300,462Z" fill="#2c2c30" stroke="${K}" stroke-width="4"/>
    <path d="M300,476 L410,476 L403,465 L307,465Z" fill="#b9c0c6"/>
    <rect x="304" y="466" width="102" height="5" fill="#444"/>
    <rect x="290" y="476" width="130" height="84" rx="6" fill="#1f1f22" stroke="${K}" stroke-width="5"/>
    <path d="M298,486 L298,550" stroke="#3a3a3f" stroke-width="6"/>
    <path d="M440,546 L598,546 L606,586 L432,586Z" fill="#1b1b1d" stroke="${K}" stroke-width="4"/>
    <path d="M548,586 Q560,566 584,566 L600,566" fill="none" stroke="#333" stroke-width="5"/>
    ${machineSVG()}
    ${judgeSVG()}
    ${pourSVG()}`;
}
// 심사위원 장면 (x 2000~3600)
function judgeSVG() {
  return `<g id="judgeScene">
    <rect x="2000" y="0" width="1600" height="900" fill="#ece6dd"/>
    <rect x="2000" y="0" width="1600" height="30" fill="#e2dbd0"/>
    <rect x="2640" y="200" width="320" height="380" rx="30" fill="#5d6d7e" stroke="${K}" stroke-width="5"/>
    <path d="M2660,580 L2660,380 Q2660,300 2740,290 L2860,290 Q2940,300 2940,380 L2940,580Z" fill="#3a5a8c" stroke="${K}" stroke-width="6"/>
    <path d="M2770,292 L2800,350 L2830,292" fill="#fff" stroke="${K}" stroke-width="5" stroke-linejoin="round"/>
    <rect x="2776" y="226" width="48" height="60" fill="#f2c39b" stroke="${K}" stroke-width="5"/>
    <circle cx="2800" cy="190" r="70" fill="#f2c39b" stroke="${K}" stroke-width="6"/>
    <path d="M2732,180 Q2730,112 2800,112 Q2870,112 2868,180 Q2850,140 2800,140 Q2752,140 2732,180Z" fill="#3b2a20" stroke="${K}" stroke-width="5"/>
    <circle cx="2775" cy="192" r="7" fill="${K}"/><circle cx="2825" cy="192" r="7" fill="${K}"/>
    <path d="M2778,222 Q2800,238 2822,222" fill="none" stroke="${K}" stroke-width="5" stroke-linecap="round"/>
    <path d="M2150,560 L3450,560 L3540,800 L2060,800Z" fill="#fbfbfb" stroke="${K}" stroke-width="6" stroke-linejoin="round"/>
    <rect x="2060" y="798" width="1480" height="30" fill="#e6e8ea" stroke="${K}" stroke-width="5"/>
    <rect x="2110" y="828" width="26" height="80" fill="#c9ced3" stroke="${K}" stroke-width="4"/><rect x="3464" y="828" width="26" height="80" fill="#c9ced3" stroke="${K}" stroke-width="4"/>
    <rect x="2700" y="580" width="200" height="40" rx="6" fill="#fff" stroke="#c9ced3" stroke-width="3"/>
  </g>`;
}
// 푸어링 장면 (x 4000~5600)
function pourSVG() {
  return `<g id="pourScene"><rect x="4000" y="0" width="1600" height="900" fill="#efe9e1"/>
    <rect x="4000" y="780" width="1600" height="120" fill="url(#gTable)" stroke="${K}" stroke-width="4"/></g>`;
}

/* ---------------- 아이콘 ---------------- */
const HAND_SVG = `<g transform="rotate(-18)" opacity=".8">
  <path d="M-11,6 C-11,-6 11,-6 11,6 L11,52 L34,56 C44,58 48,64 46,74 L40,118 C38,132 26,138 10,138 L-14,138 C-30,138 -40,128 -44,112 L-60,70 C-64,58 -50,50 -42,60 L-11,92Z" fill="#fff" stroke="${K}" stroke-width="5" stroke-linejoin="round"/>
  <path d="M11,56 L11,80 M28,60 L26,82" stroke="${K}" stroke-width="3.5" stroke-linecap="round" opacity=".5"/></g>`;
const APP_ICON_INNER = `<rect width="100" height="100" rx="22" fill="#2fb36b"/>
  <ellipse cx="48" cy="78" rx="34" ry="8" fill="#fff" stroke="${K}" stroke-width="3"/>
  <path d="M70,46 C86,46 86,66 66,66" fill="none" stroke="${K}" stroke-width="7"/><path d="M70,46 C86,46 86,66 66,66" fill="none" stroke="#fff" stroke-width="3"/>
  <path d="M20,40 L76,40 C75,58 68,74 56,76 L40,76 C28,74 21,58 20,40Z" fill="#fff" stroke="${K}" stroke-width="3.5"/>
  <ellipse cx="48" cy="40" rx="28" ry="7" fill="#a8693a" stroke="${K}" stroke-width="3"/>
  <path d="M48,44 C46,42 40,39 40,36.5 C40,34 44,33.5 48,36.5 C52,33.5 56,34 56,36.5 C56,39 50,42 48,44Z" fill="#fff"/>
  <path d="M38,30 q-4,-6 0,-12 M48,28 q-4,-6 0,-12 M58,30 q-4,-6 0,-12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;
const ICON = {
  home: `<svg viewBox="0 0 100 100"><path d="M14,50 L50,16 L86,50" fill="none" stroke="${K}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/><path d="M26,46 L26,86 L74,86 L74,46" fill="#ffd84a" stroke="${K}" stroke-width="8" stroke-linejoin="round"/><rect x="42" y="60" width="16" height="26" fill="${K}"/></svg>`,
  speaker: `<svg viewBox="0 0 100 100"><path d="M14,38 L32,38 L54,18 L54,82 L32,62 L14,62Z" fill="#3a8ee6" stroke="${K}" stroke-width="7" stroke-linejoin="round"/><path d="M66,36 q10,14 0,28 M76,26 q18,24 0,48" fill="none" stroke="${K}" stroke-width="7" stroke-linecap="round"/></svg>`,
  redo: `<svg viewBox="0 0 100 100"><path d="M78,50 A28,28 0 1 1 64,25" fill="none" stroke="${K}" stroke-width="10" stroke-linecap="round"/><path d="M54,10 L70,26 L52,38" fill="none" stroke="${K}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  check: `<svg viewBox="0 0 100 100"><path d="M18,52 L42,76 L84,26" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  ear: `<svg viewBox="0 0 100 100"><path d="M30,40 C30,18 70,14 72,40 C74,56 58,58 56,70 C54,84 40,88 34,78" fill="#f6c89f" stroke="${K}" stroke-width="6" stroke-linecap="round"/><path d="M44,42 C44,32 60,32 60,42 C60,50 50,50 50,58" fill="none" stroke="${K}" stroke-width="5" stroke-linecap="round"/><path d="M80,30 q8,10 0,22 M88,22 q14,18 0,38" fill="none" stroke="#f2b705" stroke-width="5" stroke-linecap="round"/></svg>`,
  hand: `<svg viewBox="0 0 120 120"><g class="wave" style="transform-origin:60px 110px;transform-box:view-box">
    <rect x="34" y="56" width="54" height="52" rx="18" fill="#f6c89f" stroke="${K}" stroke-width="5"/>
    <rect x="34" y="20" width="13" height="52" rx="6.5" fill="#f6c89f" stroke="${K}" stroke-width="5"/>
    <rect x="49" y="10" width="13" height="60" rx="6.5" fill="#f6c89f" stroke="${K}" stroke-width="5"/>
    <rect x="64" y="14" width="13" height="56" rx="6.5" fill="#f6c89f" stroke="${K}" stroke-width="5"/>
    <rect x="79" y="26" width="12" height="46" rx="6" fill="#f6c89f" stroke="${K}" stroke-width="5"/>
    <path d="M36,78 C24,70 14,74 18,84 L34,100" fill="#f6c89f" stroke="${K}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M14,30 l-8,-6 M12,46 l-10,0 M100,22 l8,-6 M104,40 l10,0" stroke="#f2b705" stroke-width="5" stroke-linecap="round"/></g></svg>`,
  bow: `<svg viewBox="0 0 120 120"><g class="bowp"><circle cx="60" cy="26" r="16" fill="#f6c89f" stroke="${K}" stroke-width="5"/><path d="M46,20 q14,-16 28,0" stroke="${K}" stroke-width="6" fill="none"/>
    <path d="M40,48 Q60,40 80,48 L84,96 L36,96Z" fill="#2fb36b" stroke="${K}" stroke-width="5" stroke-linejoin="round"/></g>
    <rect x="36" y="94" width="20" height="20" rx="4" fill="#555" stroke="${K}" stroke-width="4"/><rect x="64" y="94" width="20" height="20" rx="4" fill="#555" stroke="${K}" stroke-width="4"/></svg>`,
  bubble: `<svg viewBox="0 0 120 120"><path d="M20,24 h80 a12,12 0 0 1 12,12 v40 a12,12 0 0 1 -12,12 h-46 l-22,20 v-20 h-12 a12,12 0 0 1 -12,-12 v-40 a12,12 0 0 1 12,-12Z" fill="#fff6c9" stroke="${K}" stroke-width="6" stroke-linejoin="round"/><circle cx="38" cy="56" r="8" fill="${K}"/><circle cx="60" cy="56" r="8" fill="${K}"/><circle cx="82" cy="56" r="8" fill="${K}"/></svg>`,
  gear: `<svg viewBox="0 0 70 70"><circle class="gp" cx="35" cy="35" r="31"/><g transform="translate(35 35)" fill="#ddd">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="-5" y="-25" width="10" height="12" rx="2" transform="rotate(${a})"/>`).join('')}<circle r="17"/><circle r="7" fill="#2b2724"/></g></svg>`,
  star: (f = '#ffd84a') => `<svg viewBox="0 0 100 100"><path d="${starPath(50, 54, 46, 20)}" fill="${f}" stroke="${K}" stroke-width="6" stroke-linejoin="round"/></svg>`,
};
const SAY_ICONS = { hand: ICON.hand, bow: ICON.bow, bubble: ICON.bubble };
function badgeSVG(n) {
  return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#f5c518" stroke="#8a6a00" stroke-width="6"/><circle cx="50" cy="50" r="34" fill="none" stroke="#fff3b0" stroke-width="4"/>
    <text x="50" y="66" text-anchor="middle" font-size="46" font-weight="900" fill="#6b4e00" font-family="sans-serif">${n}</text></svg>`;
}
function courseIcon(id) {
  if (id === 'prep') return `<svg class="icon" viewBox="-110 -150 220 200">
    <g transform="translate(0 30) scale(1.35)">${DRAW.towel({ c: 'b', wet: false })}</g>
    <g transform="translate(-6 -22) scale(1.25)">${DRAW.towel({ c: 'w', wet: true })}</g></svg>`;
  if (id === 'demo') return `<svg class="icon" viewBox="-110 -150 220 200">
    <g transform="translate(0 30) scale(1.4)">${DRAW.saucer({ s: 'L' })}</g>
    <g transform="translate(-6 30) scale(1.4)">${DRAW.cup({ t: 'cap', art: 'heart' })}</g></svg>`;
  return `<svg class="icon" viewBox="-130 -150 260 200">
    <g transform="translate(0 0) scale(.55)">${DRAW.tray()}</g>
    <g transform="translate(-62 18) scale(.75)">${DRAW.towel({ c: 'b' })}</g>
    <g transform="translate(30 20) scale(.8)">${DRAW.towel({ c: 'w' })}</g>
    <g transform="translate(92 30) scale(.8)">${DRAW.cup({ t: 'shot' })}</g></svg>`;
}
