'use strict';
/* =====================================================================
   시연 과정 — 14단계  (시작 상태 = 준비 과정을 마친 상태)
   ===================================================================== */

// 쟁반 위 자리 (쟁반 가운데 기준)
const TS = {
  sA: traySlot(-100, -5, { dy: -8 }), sB: traySlot(100, -5, { dy: -8 }),
  spA: traySlot(-95, 62, { dy: 0 }), spB: traySlot(105, 62, { dy: 0 }),
};
const CAP_A = SP(G1 - 48, 455, { r: 85 }), CAP_B = SP(G1 + 52, 455, { r: 85 });

// 심사위원 장면으로 쟁반 옮기기 / 되돌리기
async function trayToJudge(hide = []) {
  hide.forEach(id => { const it = I[id]; it.x = 9000; draw(it); });
  linkTray();
  place('tray', SPOTS.jStart.x, SPOTS.jStart.y); sortItems();
}
async function trayHome() { unlink('tray'); place('tray', 255, 795); sortItems(); }   // 잔은 심사위원 앞에 두고 쟁반만

// 우유팩 → 피처 (코 아래 선에서 멈춤)
async function milkPour() {
  const m = I.milk; m.z = 5000; sortItems();
  await tween('milk', { rot: -100 }, 320);
  const p = I.p2, line = fxLine(p.x - 4, p.y - 150, p.x - 4, p.y - 40, '#fffdf2', 12);
  await tween('p2', { 'p.milk': .62 }, 1400);
  line.remove();
  await tween('milk', { rot: 0 }, 260);
  await tween('milk', { x: SPOTS.milkRest.x, y: SPOTS.milkRest.y }, 420);
  m.z = null; sortItems();
}
async function heat() {
  const T = dur(9000, 4000);
  const j = startJob('heat', T, p => { setP('thermo', { t: p }); setP('p2', { foam: Math.max(I.p2.p.foam || 0, .9) }); });
  await j.done;
}
async function splitMilk() {
  I.p2.z = 5000; sortItems();
  await tween('p2', { rot: -40 }, 300);
  const line = fxLine(I.p2.x - 95, I.p2.y - 70, I.p1.x - 10, I.p1.y - 110, '#fffdf2', 10);
  await Promise.all([tween('p2', { 'p.milk': .31 }, 1000), tween('p1', { 'p.milk': .31, 'p.foam': .8 }, 1000)]);
  line.remove();
  await tween('p2', { rot: 0 }, 220);
  await tween('p2', { x: SPOTS.p2Rest.x, y: SPOTS.p2Rest.y }, 400);
  I.p2.z = null; sortItems();
}

// 푸어링 장면 : 잔 하나 완성하기 (손에 든 잔을 45도 기울이고 → 높이 붓기 → 가까이 → 앞으로)
const PCUP = { x: 4720, y: 720 };
const POUR = {
  high: () => SP(5105, 430, { cx: 5120, cy: 290, r: 150, rr: 95, rot: -50 }),
  close: () => SP(5100, 585, { cx: 5115, cy: 445, r: 140, rr: 90, rot: -55 }),
  fwd: () => SP(5030, 590, { cx: 4985, cy: 450, r: 140, rr: 90, rot: -58 }),
};
function pourCup(cupId) {
  const stream = h => { const pp = I.pp; return fxLine(pp.x - 285, pp.y - 60, 4835, 600, '#fffdf2', 14); };
  return [
    M.do(async () => {
      place('pcup', PCUP.x, PCUP.y, 0); setP('pcup', { fill: 0, circle: 0, heart: 0 });
      place('pp', 5260, 790, 0); setP('pp', { milk: .5, foam: .8 });
    }, { cam: 'pour' }),
    M.tap('pcup', '잔을 눌러 기울여요', () => tween('pcup', { rot: 40 }, 500), { cam: 'pour', late: true }),
    M.drag('pp', POUR.high, '피처를 높이 들고 부어요', async () => { const l = stream(); const h = SND.water(1.3); await Promise.all([tween('pcup', { 'p.fill': .55 }, 1300), tween('pp', { 'p.milk': .35 }, 1300)]); h.stop(); l.remove(); }, { cam: 'pour' }),
    M.drag('pp', POUR.close, '피처를 잔 가까이', async () => { const l = stream(); await Promise.all([tween('pcup', { 'p.circle': 1, 'p.fill': .85 }, 1300), tween('pp', { 'p.milk': .15 }, 1300)]); l.remove(); }, { cam: 'pour' }),
    M.drag('pp', POUR.fwd, '피처를 앞으로', async () => {
      const l = stream(); await Promise.all([tween('pcup', { 'p.heart': 1, 'p.circle': .35 }, 900), tween('pp', { 'p.milk': .05 }, 900)]); l.remove();
      await tween('pp', { x: 5260, y: 790, rot: 0 }, 400);
      await tween('pcup', { rot: 0 }, 400);
      setP(cupId, { art: 'heart', coffee: 1, steam: true });
    }, { cam: 'pour' }),
  ];
}

COURSES.demo = {
  name: '시연', color: '#f39233', endSay: '시연 과정 끝! 최고예요!', pre: 'prep',
  init: async () => { ['cap1', 'cap2', 'esp', 'shot', 'p1', 'sL1', 'sL2', 'sS', 'spL1', 'spL2', 'spS'].forEach(id => setP(id, { shine: false })); setP('milk', { ok: false }); },
  steps: [
    /* 1 */ { name: '시작 인사', cam: 'table', missions: [M.say('hand', '시연 시작하겠습니다.', '손을 들고 말해요')] },
    /* 2 */ { name: '인사 · 자기소개', cam: 'table', missions: [M.say('bow', () => `안녕하세요, 수험번호 ${cfg().number || '○'}번 ${cfg().name || '○○○'}입니다.`, '인사해요')] },
    /* 3 */ { name: '배운 이유', cam: 'table', missions: [M.say('bubble', '저는 커피 향기가 좋아서 커피를 배우게 되었고, 앞으로 카페에서 근무하고 싶습니다.', '말풍선을 눌러요')] },
    /* 4 */ { name: '원두 설명', cam: 'table', missions: [M.say('bubble', '오늘 제가 사용하는 원두는 풀시티로 로스팅되었습니다. 이 원두는 브라질, 콜롬비아, 과테말라의 아라비카 100% 원두로 블렌딩되었습니다.', '말풍선을 눌러요')] },
    /* 5 */ { name: '에스프레소 설명', cam: 'table', missions: [M.say('bubble', '오늘 제가 추출할 커피는 진하고, 바디감이 풍부하고, 마치 다크 초콜릿 같은 씁쓸함이 특징인 에스프레소입니다. 잠시만 기다려주세요!', '말풍선을 눌러요')] },

    /* 6 */ {
      name: '작은 잔받침 · 짧은 스푼 쟁반에', cam: 'table', missions: [
        M.multi('작은 잔받침과 짧은 스푼을 쟁반에', [{ items: ['sS'], to: TS.sA }, { items: ['spS'], to: TS.spA }],
          { distractors: ['sL1', 'sL2', 'spL1', 'spL2'] }),
      ]
    },

    /* 7 */ {
      name: '에스프레소 추출', cam: 'machine', badge: 1, missions: () => [
        ...espressoMini('pf1'),
        M.multi('에스프레소잔과 샷글라스를 추출구 아래에', [{ items: ['esp'], to: CAP_A }, { items: ['shot'], to: CAP_B }], { cam: 'machine' }),
        M.tap('btn1', '추출 버튼을 눌러요', async () => FX.startExtract({ esp: .9, shot: SHOT_LINE }), { cam: 'machine' }),
        M.wait({ job: 'extract', cam: 'machine', say: '커피를 뽑아요' }),
        M.multi('두 잔을 쟁반에', [
          { items: ['esp'], to: onSaucer('sS'), after: async () => link('esp', ['sS', 'spS']) },
          { items: ['shot'], to: TS.sB },
        ], { cam: 'overview' }),
      ]
    },

    /* 8 */ {
      name: '에스프레소 서빙', cam: 'judge', missions: [
        M.do(() => trayToJudge(), { cam: 'judge' }),
        M.drag('tray', 'jTray', '쟁반을 심사위원 앞에'),
        M.say('bubble', '실례합니다. 에스프레소 나왔습니다.', '말풍선을 눌러요'),
        M.multi('잔을 심사위원 앞에', [{ items: ['esp'], to: 'jCup1' }, { items: ['shot'], to: 'jCup2' }]),
        M.say('bubble', '맛있게 드세요.', '말풍선을 눌러요'),
        M.do(() => trayHome(), { cam: 'table' }),
      ]
    },

    /* 9 */ { name: '카푸치노 설명', cam: 'table', missions: [M.say('bubble', '다음으로 제공할 커피는 진한 에스프레소와 고소한 우유가 만나 부드럽고, 고소하면서, 쌉쌀한 카푸치노입니다. 잠시만 기다려주세요.', '말풍선을 눌러요')] },

    /* 10 */ {
      name: '큰 잔받침 · 긴 스푼 쟁반에', cam: 'table', missions: [
        M.multi('큰 잔받침과 긴 스푼을 쟁반에', [
          { items: ['sL1', 'sL2'], to: TS.sA }, { items: ['sL1', 'sL2'], to: TS.sB },
          { items: ['spL1', 'spL2'], to: TS.spA }, { items: ['spL1', 'spL2'], to: TS.spB },
        ]),
      ]
    },

    /* 11 */ {
      name: '카푸치노 에스프레소 추출', cam: 'machine', missions: () => [
        // 카푸치노용은 앞에서 쓰지 않은 오른쪽 포터필터로
        ...espressoMini('pf2'),
        M.multi('카푸치노잔을 오른쪽 추출구 아래에', [{ items: ['cap1', 'cap2'], to: 'group2a' }, { items: ['cap1', 'cap2'], to: 'group2b' }], { cam: 'machine' }),
        M.tap('btn2', '추출 버튼을 눌러요', async () => FX.startExtract({ cap1: .9, cap2: .9 }, 'pf2', G2), { cam: 'machine' }),
        M.wait({ job: 'extract', cam: 'machine', say: '커피를 뽑아요' }),
        M.multi('두 잔을 작업대로', [{ items: ['cap1', 'cap2'], to: 'tbl1' }, { items: ['cap1', 'cap2'], to: 'tbl2' }], { cam: 'overview' }),
      ]
    },

    /* 12 */ {
      name: '스티밍 · 푸어링', cam: 'tableR', badge: 2, missions: [
        // a. 우유 붓기
        M.drag('milk', () => SP(I.p2.x + 60, I.p2.y - 120, { cx: I.p2.x, cy: I.p2.y - 70, r: 140, rr: 80 }), '우유를 피처에 부어요', () => milkPour(), { cam: 'tableR' }),
        // b. 스팀 배출
        M.drag('tW1', 'wandL', '흰 행주로 노즐을 감싸요', id => FX.wrapTowel(id), { cam: 'machine' }),
        M.hold('steamL', 2000, '스팀 레버를 꾹', { cam: 'steam', on: () => FX.steamOn(), off: () => FX.steamOff(), done: async () => { FX.steamOff(); await FX.unwrapTowel('tW1'); } }),
        // c. 피처를 노즐 아래로
        M.drag('p2', 'wandPitch', '피처를 노즐 아래에', async () => setP('thermo', { show: true, t: 0 }), { cam: 'overview' }),
        // d. 레버 열기, 공기 주입 3번
        M.tap('steamL', '스팀 레버를 열어요', async () => FX.steamOn(), { cam: 'steam' }),
        M.tapN('p2', 3, '피처를 눌러 치직', async k => { SND.chik(); await tween('p2', { y: SPOTS.wandPitch.y + 12, 'p.foam': k / 3 }, 120); await tween('p2', { y: SPOTS.wandPitch.y }, 150); }, { cam: 'steam' }),
        // e. 온도 올리기 → 빨강이면 닫기
        M.wait({ cam: 'steam', say: '빨간색이 될 때까지', ms: 9000, fast: 4000, anim: p => setP('thermo', { t: p }) }),
        M.tap('steamL', '빨간색! 레버를 닫아요', async () => FX.steamOff(), { cam: 'steam' }),
        // f. 피처 내리기, 노즐 닦기, 배출
        M.drag('p2', 'p2Rest', '피처를 작업대에', async () => setP('thermo', { show: false }), { cam: 'overview' }),
        M.rub('tW1', () => ({ x: 709, y: 400, r: 70 }), '흰 행주로 노즐을 닦아요', null, null, { cam: 'machine', need: 800 }),
        M.hold('steamL', 2000, '스팀 레버를 꾹', { cam: 'steam', on: () => FX.steamOn(), off: () => FX.steamOff(), done: async () => FX.steamOff() }),
        // g. 탕탕, 빙글빙글
        M.tapN('p2', 2, '피처를 탕탕', async () => { await tween('p2', { y: SPOTS.p2Rest.y - 24 }, 90); await tween('p2', { y: SPOTS.p2Rest.y }, 90); SND.thump(); }, { cam: 'tableR' }),
        M.circle('p2', '피처를 빙글빙글', null, { cam: 'tableR' }),
        // h. 우유 반 나누기
        M.do(async () => { await tween('p1', { x: SPOTS.pRest.x, y: SPOTS.pRest.y }, 450); setP('p1', { flip: false }); sortItems(); }, { cam: 'overview' }),
        M.drag('p2', () => SP(I.p1.x + 100, I.p1.y - 50, { cx: I.p1.x, cy: I.p1.y - 60, r: 130, rr: 75 }), '우유를 반 나눠요', () => splitMilk(), { cam: 'tableR' }),
        // i·j. 두 잔 푸어링
        ...pourCup('cap1'),
        ...pourCup('cap2'),
      ]
    },

    /* 13 */ {
      name: '카푸치노 서빙', cam: 'table', missions: [
        M.multi('카푸치노잔을 잔받침 위에', [
          { items: ['cap1'], to: onSaucer('sL1'), after: async () => link('cap1', ['sL1', 'spL1']) },
          { items: ['cap2'], to: onSaucer('sL2'), after: async () => link('cap2', ['sL2', 'spL2']) },
        ]),
        M.do(() => trayToJudge(['esp', 'shot', 'sS', 'spS']), { cam: 'judge' }),
        M.drag('tray', 'jTray', '쟁반을 심사위원 앞에', null, { cam: 'judge' }),
        { ...M.say('bubble', '실례합니다. 카푸치노 나왔습니다.', '말풍선을 눌러요'), cam: 'judge' },
        M.multi('잔을 심사위원 앞에', [{ items: ['cap1'], to: 'jCup1' }, { items: ['cap2'], to: 'jCup2' }], { cam: 'judge' }),
        { ...M.say('bubble', '맛있게 드세요.', '말풍선을 눌러요'), cam: 'judge' },
        M.do(() => trayHome(), { cam: 'table' }),
      ]
    },

    /* 14 */ { name: '마침 인사', cam: 'table', missions: [M.say('hand', '시연 마치겠습니다.', '손을 들고 말해요')] },
  ]
};
