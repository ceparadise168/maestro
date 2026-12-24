/**
 * content.js — 曲目與課程（教材的單一來源）。
 *
 * 編排原則（老師視角）：
 *  - 一課只多一個新東西，而且說清楚「為什麼要練這個」。
 *  - 先手指、再節奏、再旋律、再左手、最後才雙手；雙手先反向（兩手同指號）再各走各的。
 *  - 最後換到 G 位置，避免學生以為「1 指永遠是 Do」。
 * 旋律皆為公版民謠或古典主題。
 */

export const PIECES = {
  wake: { title: '五指起床', R: '1- 2- | 3- 4- | 5- 4- | 3- 2- | 1---', L: '1- 2- | 3- 4- | 5- 4- | 3- 2- | 1---', bpm: 60 },
  steady: { title: '一拍一下', R: '1 1 1 1 | 2 2 2 2 | 3 3 3 3 | 1---', bpm: 66 },
  hotcross: { title: '熱十字麵包', R: '3 2 1- | 3 2 1- | 1/ 1/ 1/ 1/ 2/ 2/ 2/ 2/ | 3 2 1-', L: '3 2 1- | 3 2 1- | 1/ 1/ 1/ 1/ 2/ 2/ 2/ 2/ | 3 2 1-', bpm: 66 },
  long: { title: '長音數滿', R: '1--- | 3--- | 5- 3- | 1--- | 2- 4- | 3- 2- | 1---', bpm: 66 },
  ode: { title: '歡樂頌', by: '貝多芬', R: '3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2/ 2- | 3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2. 1/ 1-', L: '1--- | 5--- | 1--- | 5--- | 1--- | 5--- | 1--- | 5- 1-', bpm: 76 },
  odeR: { title: '歡樂頌', by: '貝多芬', R: '3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3. 2/ 2- | 3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2. 1/ 1-', bpm: 76 },
  ring: { title: '叫醒無名指', R: '3 4 3 4 | 5 4 5 4 | 3 4 5 4 | 3---', L: '3 2 3 2 | 1 2 1 2 | 3 2 1 2 | 3---', bpm: 60 },
  skips: { title: '跳著走', R: '1 3 2 4 | 3 5 4 2 | 1 3 5 3 | 1---', L: '1 3 2 4 | 3 5 4 2 | 1 3 5 3 | 1---', bpm: 63 },
  bee: { title: '小蜜蜂', by: '德國民謠', R: '5 3 3- | 4 2 2- | 1 2 3 4 | 5 5 5- | 5 3 3- | 4 2 2- | 1 3 5 5 | 1--- | 2 2 2 2 | 2 3 4- | 3 3 3 3 | 3 4 5- | 5 3 3- | 4 2 2- | 1 3 5 5 | 1---', bpm: 80 },
  mary: { title: '瑪莉有隻小綿羊', by: '美國民謠', R: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1---', bpm: 80 },
  maryL: { title: '瑪莉有隻小綿羊（左手）', by: '美國民謠', L: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1---', bpm: 72 },
  maryG: { title: '瑪莉搬到 G 位置', by: '美國民謠', position: 'G', R: '3 2 1 2 | 3 3 3- | 2 2 2- | 3 5 5- | 3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1---', bpm: 76 },
  mirror: { title: '兩手照鏡子', R: '1 2 3 4 | 5 4 3 2 | 1 3 5 3 | 1---', L: '5 4 3 2 | 1 2 3 4 | 5 3 1 3 | 5---', bpm: 60 },
  jingle: { title: '聖誕鈴聲', by: 'J. Pierpont', R: '3 3 3- | 3 3 3- | 3 5 1. 2/ | 3--- | 4 4 4. 4/ | 4 3 3 3/ 3/ | 3 2 2 3 | 2- 5- | 3 3 3- | 3 3 3- | 3 5 1. 2/ | 3--- | 4 4 4. 4/ | 4 3 3 3/ 3/ | 5 5 4 2 | 1---', bpm: 88 },
  moon: { title: '在月光下', by: '法國民謠', R: '1 1 1 2 | 3- 2- | 1 3 2 2 | 1--- | 1 1 1 2 | 3- 2- | 1 3 2 2 | 1---', bpm: 80 },
  saints: { title: '聖者的行進', by: '美國靈歌', R: '0 1 3 4 | 5--- | 0 1 3 4 | 5--- | 0 1 3 4 | 5- 3- | 1- 3- | 2--- | 0 3 3 2 | 1-- 1 | 3- 5 5 | 4- 3 4 | 5- 3- | 1- 2- | 1---', bpm: 92 },
  read: { title: '看譜找手指', random: { hand: 'R', bars: 4 }, bpm: 60 },
  readL: { title: '看譜找手指（左手）', random: { hand: 'L', bars: 4 }, bpm: 60 },
};

/** hints: full = 指號 + 唱名；finger = 只有指號；none = 只看五線譜。 */
export const LESSONS = [
  { id: 'l1', piece: 'wake', hands: 'R', stage: '認識右手', title: '五根手指，五個音', hints: 'full',
    why: '樂譜上的小數字 1 到 5 是「指號」：1 是大拇指，5 是小指。老師第一堂課就會教，之後每一首都用得到。',
    tips: ['手像輕輕握著一顆小橘子，用指尖碰桌面。', '沒輪到的手指留在桌上休息，不要翹起來。', '一次只動一根手指，手腕不跟著跳。'] },
  { id: 'l2', piece: 'steady', hands: 'R', stage: '認識右手', title: '跟著拍子走', hints: 'full',
    why: '音彈對、拍子不穩，聽起來還是不像音樂。先用最簡單的音，把「一拍一下」練到不用想。',
    tips: ['開始前會先數四下，第五下才進來。', '嘴巴小聲數「一、二、三、四」。', '敲下去的那一刻要跟節拍器疊在一起。'] },
  { id: 'l3', piece: 'long', hands: 'R', stage: '認識右手', title: '長音要數滿', hints: 'full',
    why: '初學最常見的毛病是長音沒數完就急著彈下一個。空心音符有兩拍，沒有桿子的有四拍。',
    tips: ['空心有桿的音數兩拍，空心沒桿的數四拍。', '數拍時手指停在桌上，不要提早抬起來。'] },
  { id: 'l4', piece: 'odeR', hands: 'R', stage: '第一首曲子', title: '歡樂頌', hints: 'full',
    why: '貝多芬第九號交響曲的主題，五根手指就彈得完，而且大多是走到隔壁的音。',
    tips: ['第 4 小節「3 指彈一拍半、2 指彈半拍」是全曲最難的地方，可以先單獨練。', '先把前四小節彈順，再接後四小節。'] },
  { id: 'l5', piece: 'ring', hands: 'R', stage: '第一首曲子', title: '叫醒無名指', hints: 'finger',
    why: '無名指和中指、小指共用一部分肌腱，天生比較不聽話。每天一分鐘，比一次練半小時有用。',
    tips: ['抬不高沒關係，動得清楚就好。', '手覺得痠就停下來甩一甩，不要硬撐。'] },
  { id: 'l6', piece: 'bee', hands: 'R', stage: '第一首曲子', title: '小蜜蜂', hints: 'finger',
    why: '開始出現跳過一個音的地方（5 到 3、4 到 2）。先想好下一根手指，再彈。',
    tips: ['整首只有第三句不一樣，其他都是同一句，找找看。', '這一課只剩指號，試著自己唱出音名。'] },
  { id: 'l7', piece: 'read', hands: 'R', stage: '看懂五線譜', title: '看譜找手指', hints: 'none',
    why: '一直看指號，離開指號就不會彈了。這裡每次題目都不同，只看音符在哪條線、哪個間。',
    tips: ['大拇指的 Do 有自己的一條短線。', '從線走到間是隔壁的手指；從線跳到線是跳過一根。', '彈錯兩次，會先給你看答案。'] },
  { id: 'l8', piece: 'wake', hands: 'L', stage: '換左手', title: '左手也有五個音', hints: 'full',
    why: '左手的指號一樣是大拇指 1、小指 5，但方向相反：最低音是小指。',
    tips: ['左手的 Do 是小指。', '低音譜號的兩個點，夾著 Fa 那條線。'] },
  { id: 'l9', piece: 'maryL', hands: 'L', stage: '換左手', title: '左手彈瑪莉', hints: 'finger',
    why: '左手常常只負責伴奏，練得少就跟不上。單獨彈一首旋律，最能把它補起來。',
    tips: ['覺得卡很正常，把速度降到右手的一半。', '小指站好，不要整根躺在桌上。'] },
  { id: 'l10', piece: 'mirror', hands: 'both', stage: '兩手一起', title: '兩手照鏡子', hints: 'finger',
    why: '第一次合手，先讓兩手用同樣的手指，往相反方向走。腦袋只要想一件事。',
    tips: ['先各自單手彈順，再合起來。', '兩手要同時落下，聽起來像一個聲音。'] },
  { id: 'l11', piece: 'ode', hands: 'both', stage: '兩手一起', title: '雙手歡樂頌', hints: 'finger',
    why: '右手彈旋律，左手每小節只彈一個長音。兩手第一次做不同的事，這是初學的大關卡。',
    tips: ['兩手一起彈的只有每小節第一拍，先只練那一拍。', '左手按下去就留著，讓右手自己走。'] },
  { id: 'l12', piece: 'maryG', hands: 'R', stage: '換位置', title: '同一首歌，搬家再彈', hints: 'finger',
    why: '1 指不是永遠都是 Do。手搬到 G 位置，手指動作一模一樣，音卻全都變高了。真的鋼琴有 88 個鍵，就是這樣換位置彈的。',
    tips: ['手指照舊，看五線譜上的音高到哪裡去了。', '這一課之後，很適合開始用真的琴鍵練。'] },
];

/** 不在課程裡、想彈就彈的曲子。 */
export const EXTRA_SONGS = [
  { id: 's-jingle', piece: 'jingle', hands: 'R', title: '聖誕鈴聲', hints: 'finger' },
  { id: 's-mary', piece: 'mary', hands: 'R', title: '瑪莉有隻小綿羊', hints: 'finger' },
  { id: 's-moon', piece: 'moon', hands: 'R', title: '在月光下', hints: 'finger' },
  { id: 's-hot', piece: 'hotcross', hands: 'R', title: '熱十字麵包', hints: 'finger' },
  { id: 's-saints', piece: 'saints', hands: 'R', title: '聖者的行進', hints: 'finger' },
  { id: 's-ringL', piece: 'ring', hands: 'L', title: '叫醒左手無名指', hints: 'finger' },
  { id: 's-skips', piece: 'skips', hands: 'R', title: '跳著走', hints: 'finger' },
  { id: 's-readL', piece: 'readL', hands: 'L', title: '看譜找手指（左手）', hints: 'none' },
];

export const findLesson = (id) => LESSONS.find((l) => l.id === id) || EXTRA_SONGS.find((l) => l.id === id) || null;

/** 看譜題目：相鄰音差不超過三度起跳、不連續重複，最後回到主音。 */
export function randomPiece({ hand, bars }, rnd = Math.random) {
  const out = [];
  let prev = 1 + Math.floor(rnd() * 5);
  for (let i = 0; i < bars * 4; i++) {
    let next;
    do next = 1 + Math.floor(rnd() * 5); while (next === prev || Math.abs(next - prev) > 3);
    out.push(next);
    prev = next;
  }
  return { [hand]: out.join(' ') };
}

export function resolvePiece(pieceId, rnd) {
  const p = PIECES[pieceId];
  return p.random ? { ...p, ...randomPiece(p.random, rnd) } : p;
}
