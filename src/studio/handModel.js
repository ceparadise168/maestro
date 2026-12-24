/**
 * handModel.js — 把偵測到的手對應到使用者的左右手，並估計手型（純函數）。
 */

/** 指尖在手腕下方 = 鏡頭在對面、朝著你拍；反之 = 鏡頭在你這一側往前拍。 */
export function viewOf(lm) {
  const tips = (lm[8].y + lm[12].y + lm[16].y) / 3;
  return tips > lm[0].y ? 'front' : 'user';
}

/** 手掌朝下時，用大拇指在哪一側判斷左右手；不依賴模型的 handedness 標籤（會受鏡像影響）。 */
export function sideOf(lm, view) {
  const thumbRight = lm[4].x + lm[2].x > lm[17].x + lm[20].x;
  return (view === 'front') === thumbRight ? 'R' : 'L';
}

/**
 * @param {Array<Array<{x,y}>>} list 1–2 隻手
 * @param {'front'|'user'|null} lockedView 已穩定的視角
 * @param {'R'|'L'|null} only 這一課只練這隻手：畫面裡只有一隻手時就當成它，不因左右手誤判而沒反應
 */
export function assignHands(list, lockedView = null, only = null) {
  if (!list.length) return { view: lockedView, hands: {}, index: {} };
  const votes = list.filter((lm) => viewOf(lm) === 'front').length;
  const view = lockedView || (votes * 2 >= list.length ? 'front' : 'user');
  const hands = {};
  const index = {};
  const put = (side, i) => { hands[side] = list[i]; index[side] = i; };
  if (list.length === 1) put(only || sideOf(list[0], view), 0);
  else {
    const order = [0, 1].sort((a, b) => list[a][9].x - list[b][9].x); // 影像由左到右
    if (view === 'front') { put('R', order[0]); put('L', order[1]); } else { put('L', order[0]); put('R', order[1]); }
  }
  return { view, hands, index };
}

const angle = (a, b, c) => {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z];
  const v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const n = Math.hypot(...u) * Math.hypot(...v) || 1;
  return (Math.acos(Math.max(-1, Math.min(1, d / n))) * 180) / Math.PI;
};

/** 2–5 指第一個大關節的彎曲角度(0 = 完全伸直)。需要 3D 世界座標。 */
export function fingerCurl(world) {
  return [5, 9, 13, 17].map((m) => 180 - angle(world[m], world[m + 1], world[m + 2]));
}

/** 手型提醒。單鏡頭估的角度有誤差，只抓明顯的「手指整排躺平」。 */
export function handShape(world) {
  if (!world) return null;
  const mean = fingerCurl(world).reduce((a, b) => a + b, 0) / 4;
  return { curl: mean, flat: mean < 14 };
}
