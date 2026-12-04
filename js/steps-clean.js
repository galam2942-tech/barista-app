'use strict';
/* =====================================================================
   정리 과정 — 5단계  (시작 상태 = 준비 + 시연을 마친 상태)
   ===================================================================== */

// 쟁반 위 정리 자리 (행주 5 + 샷글라스 + 피처)
const CLEAN_SLOTS = {
  towel: [[-140, -23], [0, -23], [140, -23], [-155, 83], [-20, 83]],
  shot: [[75, 85], [125, 85]],
  pitcher: [[186, 92]],
};
function trayDrop(kind) {
  return () => {
    const [x, y, w, h] = trayRect(), t = I.tray;
    return {
      rect: [x, y, w, h], cx: t.x, cy: t.y, r: 0,
      snapFn: it => {
        const slots = CLEAN_SLOTS[kind].map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy }));
        const free = slots.find(s => !Object.values(I).some(o => o !== it && MOVABLE.includes(o.kind) && dist(o.x, o.y, s.x, s.y) < 10)) || slots[0];
        return { x: free.x, y: free.y, rot: 0 };
      }
    };
  };
}

COURSES.clean = {
  name: '정리', color: '#3a8ee6', endSay: '정리 과정 끝! 최고예요!', pre: 'demo',
  init: async () => {
    // 준비 과정에서 예비샷을 받았던 샷글라스 2개 (쓴 흔적)
    ['xs1', 'xs2'].forEach(id => setP(id, { coffee: 0, water: 0, used: true }));
    sortItems();
  },
  steps: [
    /* 1 */ { name: '시작 인사', cam: 'table', missions: [M.say('hand', '정리 시작하겠습니다.', '손을 들고 말해요')] },

    /* 2 */ {
      name: '포터필터 · 머신 정리', cam: 'overview', start: () => setP('stains', { a: 1 }), missions: [
        // 왼쪽: 탕탕 → 그룹헤드 물 흘리기 → 추출구 물로 헹구기 → 다시 끼우기
        M.drag('pf1', 'knock', '왼쪽 포터필터를 넉박스에 탕탕', async id => { await FX.knock(id, 'pfDrip1'); setP(id, { dirty: 1 }); }),
        M.tap('btn1', '추출 버튼을 눌러 물을 흘려요', () => FX.flush('pf1'), { cam: 'machine', late: true }),
        M.drag('pf1', 'pfHold', '포터필터를 추출구 아래에 대요', null, { cam: 'machine' }),
        M.tap('btn1', '추출 버튼을 눌러 헹궈요', () => FX.rinse('pf1', G1), { cam: 'machine', late: true }),
        M.drag('pf1', 'pfG1', '포터필터를 끼워요', id => FX.attachPF(id, G1), { cam: 'machine' }),
        // 오른쪽도 같이
        M.drag('pf2', 'knock', '오른쪽 포터필터도 탕탕', async id => { await FX.knock(id, 'pfDrip2'); setP(id, { dirty: 1 }); }, { cam: 'overview' }),
        M.drag('pf2', 'pfHold2', '포터필터를 추출구 아래에 대요', null, { cam: 'machine' }),
        M.tap('btn2', '추출 버튼을 눌러 헹궈요', () => FX.rinse('pf2', G2), { cam: 'machine', late: true }),
        M.drag('pf2', 'pfG2', '포터필터를 끼워요', id => FX.attachPF(id, G2), { cam: 'machine' }),
        M.rub(() => towelAt('front1'), () => ({ x: 1000, y: 385, r: 130 }), '머신 앞과 드립트레이를 닦아요', p => setP('stains', { a: 1 - p }), null, { cam: 'machine', need: 1100 }),
      ]
    },

    /* 3 */ {
      name: '그라인더 청소', cam: 'grinder', start: () => setP('grounds', { a: 1 }), missions: [
        M.rub('brush', () => ({ x: 125, y: 520, r: 115 }), '솔로 가루를 쓸어요', p => setP('grounds', { a: 1 - .75 * p }), null, { need: 1100 }),
        M.do(async () => { const t = towelAt('front2'); await tween(t, { x: SPOTS.stageCounter.x, y: SPOTS.stageCounter.y }, 450); sortItems(); }),
        M.rub(() => towelAt('front2'), () => ({ x: 125, y: 520, r: 115 }), '행주로 닦아요', p => setP('grounds', { a: .25 * (1 - p) }), null, { need: 900 }),
        M.do(async () => { const t = towelAt('front2'); await tween(t, { x: TOWEL_POSITIONS.front2.x, y: TOWEL_POSITIONS.front2.y }, 500); sortItems(); }),
      ]
    },

    /* 4 */ {
      name: '행주 · 샷글라스 · 피처 쟁반에', cam: 'overview', missions: [
        M.multi('하나씩 쟁반 위에 놓아요', [
          { items: ['tW1'], to: trayDrop('towel'), say: '흰 행주를 쟁반에' },
          { items: ['tD'], to: trayDrop('towel'), say: '워머 위 행주를 쟁반에' },
          { items: ['tB1', 'tB2'], to: trayDrop('towel'), say: '머신 앞 행주를 쟁반에' },
          { items: ['tB1', 'tB2'], to: trayDrop('towel'), say: '머신 앞 행주를 쟁반에' },
          { items: ['tW2'], to: trayDrop('towel'), say: '작업대 행주를 쟁반에' },
          { items: ['xs1', 'xs2'], to: trayDrop('shot'), say: '샷글라스를 쟁반에' },
          { items: ['xs1', 'xs2'], to: trayDrop('shot'), say: '샷글라스를 쟁반에' },
          { items: ['p2'], to: trayDrop('pitcher'), say: '스팀피처를 쟁반에' },
        ]),
      ]
    },

    /* 5 */ { name: '마침 인사', cam: 'overview', missions: [M.say('hand', '정리 마치겠습니다.', '손을 들고 말해요')] },
  ]
};
