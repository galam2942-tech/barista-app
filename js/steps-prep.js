'use strict';
/* =====================================================================
   준비 과정 — 12단계
   각 단계 = { name, cam(기본 장면), start(시작할 때 상태), missions:[미션…] }
   미션 종류: place(끌기) tap tapN hold rub circle wait say do
   ===================================================================== */
COURSES.prep = {
  name: '준비', color: '#2fb36b', endSay: '준비 과정 끝! 최고예요!',
  steps: [
    /* 1 */ { name: '시작 인사', cam: 'overview', missions: [M.say('hand', '준비 시작하겠습니다.', '손을 들고 말해요')] },

    /* 2 */ {
      name: '행주 다섯 장 놓기', cam: 'overview', missions: [
        M.drag('tW1', 'T.steamPlate', '흰 행주를 머신 앞에 놓아요', async id => { unlink(id); I[id].slot = 'steamPlate'; }),
        // 갈색 마른 행주 2장(tD, tB2)은 서로 바꿔 놓아도 정답
        M.multi('갈색 마른 행주는 워머 위에', [{ items: ['tD', 'tB2'], to: 'T.warmer', after: async id => { I[id].slot = 'warmer'; } }]),
        M.multi('갈색 행주를 드립트레이 앞에', [
          { items: ['tB1'], to: 'T.front1', say: '젖은 갈색 행주를 드립트레이 앞에', after: async id => { I[id].slot = 'front1'; } },
          { items: ['tD', 'tB2'], to: 'T.front2', say: '마른 갈색 행주를 드립트레이 앞에', after: async id => { I[id].slot = 'front2'; } },
        ], { start() { this.pairs[1].items = ['tD', 'tB2'].filter(id => !I[id].slot); } }),   // 워머에 이미 놓은 행주는 제외
        M.tap('tW2', '흰 접시 위 행주를 눌러요', async () => { I.tW2.slot = 'prepPlate'; }, { check: true, praise: '행주 다섯 장 완성!' }),
      ]
    },

    /* 3 */ {
      name: '압력 · 스팀 · 추출 · 그라인더 확인', cam: 'machine', missions: [
        M.tap('gauge', '압력을 확인해요', async () => { fxEye(HOTS.gauge.x, HOTS.gauge.y); await sleep(700); }, { check: true }),
        M.drag('tW1', 'wandL', '흰 행주로 노즐을 감싸요', id => FX.wrapTowel(id)),
        M.hold('steamL', 2000, '스팀을 확인해요', { cam: 'steam', on: () => FX.steamOn(), off: () => FX.steamOff(), done: async () => { FX.steamOff(); await FX.unwrapTowel('tW1'); } }),
        M.tap('btn1', '추출 버튼을 눌러요', () => FX.flush('pf1'), { late: true }),
        M.tap('power', '그라인더를 확인해요', () => FX.grind(1300), { cam: 'grinder', check: true, late: true }),
      ]
    },

    /* 4 */ {
      name: '잔 내리기 · 온수 받기', cam: 'overview', missions: [
        M.multi('잔을 작업대로 내려요', ['tbl1', 'tbl2', 'tbl3', 'tbl4'].map(s => ({ items: CUPS, to: s }))),
        M.drag('p1', 'hotOut', '피처를 온수구 아래에', null, { cam: 'overview' }),
        M.tap('hotBtn', '온수 버튼을 눌러요', async () => FX.startHotWater(), { cam: 'machine' }),
        M.wait({ job: 'fill', cam: 'machine', say: '물이 차요. 기다려요' }),
      ]
    },

    /* 5 */ {
      name: '잔 데우기', cam: 'overview', missions: [
        M.multi('잔 네 개를 따뜻하게 데워요', CUPS.map(c => ({ items: ['p1'], keep: true, to: () => pourSpot(c), after: () => FX.pourInto(c, 'p1') }))),
        M.drag('p1', 'drip', '남은 물은 드립트레이에', id => FX.dumpPitcher(id)),
        M.tap('p1', '피처를 눌러 엎어요', () => FX.flipPitcher('p1'), { late: true }),
      ]
    },

    /* 6 */ {
      name: '연습 추출', cam: 'machine', missions: () => [
        ...espressoMini('pf1'),
        // 예비샷: 워머에 있던 예비 샷글라스 2개로 받기
        M.multi('워머의 예비 샷글라스 두 개를 추출구 아래에', [{ items: ['xs1', 'xs2'], to: 'group1a' }, { items: ['xs1', 'xs2'], to: 'group1b' }], { cam: 'machine' }),
        M.tap('btn1', '추출 버튼을 눌러요', async () => FX.startExtract({ xs1: SHOT_LINE, xs2: SHOT_LINE }, 'pf1', G1), { cam: 'machine' }),
        M.wait({ job: 'extract', cam: 'machine', say: '연습 커피를 뽑아요' }),
        M.multi('샷글라스를 작업대 뒤로', [{ items: ['xs1', 'xs2'], to: 'shotBack1' }, { items: ['xs1', 'xs2'], to: 'shotBack2' }], { cam: 'overview' }),
      ]
    },

    /* 7 */ {
      name: '잔 비우고 닦기 · 워머에 올리기', cam: 'overview', missions: [
        M.multi('잔을 드립트레이에 비워요', CUPS.map(c => ({ items: [c], to: 'drip', after: (id, o) => FX.emptyCup(id, o) }))),
        // 잔 4개를 한 번에 닦기
        M.rub(() => towelAt('warmer'), () => ({ x: 714, y: 740, r: 190, rect: [490, 650, 450, 150] }), '마른 행주로 잔 네 개를 닦아요',
          p => CUPS.forEach(c => setP(c, { dirty: 1 - p })), async () => CUPS.forEach(c => setP(c, { dirty: 0, shine: true })),
          { start: () => CUPS.forEach(c => setP(c, { dirty: 1 })), need: 1500 }),
        M.multi('잔을 워머 위에 올려요', [
          { items: ['cap1', 'cap2'], to: 'warm1' }, { items: ['cap1', 'cap2'], to: 'warm2' },
          { items: ['esp'], to: 'warm3' }, { items: ['shot'], to: 'warm4' },
        ]),
        M.drag('p1', 'pRest', '피처를 작업대로', null),
        M.rub(() => towelAt('warmer'), 'p1', '피처를 닦아요', dirtySet('p1'), shineOn('p1'), { start: () => setP('p1', { dirty: 1 }) }),
        M.drag('p1', 'warmP', '피처를 워머 위에', null),
      ]
    },

    /* 8 */ {
      name: '잔받침 · 스푼 닦기', cam: 'table',
      start: () => ['sL1', 'sL2', 'sS', 'spL1', 'spL2', 'spS'].forEach(id => setP(id, { dirty: 1 })),
      missions: [
        M.do(async () => { const t = towelAt('warmer'); await tween(t, { x: SPOTS.stageTable.x, y: SPOTS.stageTable.y }, 500); sortItems(); }, { cam: 'overview' }),
        // 잔받침 3개 한 번에, 스푼 3개 한 번에
        M.rub(() => towelAt('warmer'), () => ({ x: 720, y: 872, r: 170, rect: [515, 828, 410, 84] }), '잔받침을 닦아요',
          p => ['sL1', 'sL2', 'sS'].forEach(id => setP(id, { dirty: 1 - p })), async () => ['sL1', 'sL2', 'sS'].forEach(id => setP(id, { dirty: 0, shine: true })), { cam: 'table', need: 1300 }),
        M.rub(() => towelAt('warmer'), () => ({ x: 1000, y: 860, r: 115, rect: [890, 812, 220, 92] }), '티스푼을 닦아요',
          p => ['spL1', 'spL2', 'spS'].forEach(id => setP(id, { dirty: 1 - p })), async () => ['spL1', 'spL2', 'spS'].forEach(id => setP(id, { dirty: 0, shine: true })), { cam: 'table', need: 1100 }),
        M.do(async () => { const t = towelAt('warmer'); await tween(t, { x: TOWEL_POSITIONS.warmer.x, y: TOWEL_POSITIONS.warmer.y }, 500); sortItems(); }, { cam: 'overview' }),
      ]
    },

    /* 9 */ { name: '우유 확인', cam: 'tableR', missions: [M.tap('milk', '우유를 확인해요', async () => setP('milk', { ok: true }))] },

    /* 10 */ {
      name: '포터필터 비우기 · 머신 닦기', cam: 'grinder', start: () => setP('stains', { a: 1 }), missions: [
        M.drag('pf1', 'knock', '포터필터를 넉박스에 탕탕', id => FX.knock(id, 'pfG1')),
        M.rub(() => towelAt('front1'), () => ({ x: 1000, y: 385, r: 130 }), '젖은 행주로 머신을 닦아요', p => setP('stains', { a: 1 - p }), null, { cam: 'machine', need: 1100 }),
      ]
    },

    /* 11 */ {
      name: '그라인더 청소', cam: 'grinder', start: () => setP('grounds', { a: 1 }), missions: [
        M.rub('brush', () => ({ x: 125, y: 520, r: 115 }), '솔로 가루를 쓸어요', p => setP('grounds', { a: 1 - .75 * p }), null, { need: 1100 }),
        M.do(async () => { const t = towelAt('front2'); await tween(t, { x: SPOTS.stageCounter.x, y: SPOTS.stageCounter.y }, 450); sortItems(); }),
        M.rub(() => towelAt('front2'), () => ({ x: 125, y: 520, r: 115 }), '행주로 닦아요', p => setP('grounds', { a: .25 * (1 - p) }), null, { need: 900 }),
        M.do(async () => { const t = towelAt('front2'); await tween(t, { x: TOWEL_POSITIONS.front2.x, y: TOWEL_POSITIONS.front2.y }, 500); sortItems(); }),
      ]
    },

    /* 12 */ { name: '마침 인사', cam: 'overview', missions: [M.say('hand', '준비 마치겠습니다.', '손을 들고 말해요')] },
  ]
};
