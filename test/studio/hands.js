/** 測試用:產生「鏡頭在對面」的手部關鍵點,並模擬手指抬起落下、相鄰牽動與雜訊。 */
export function handAt({ cx = 200, cy = 200, side = 'R', size = 80, lifts = [0, 0, 0, 0, 0] } = {}) {
  const dir = side === 'R' ? 1 : -1; // front 視角:右手的大拇指在影像右側
  const lm = Array.from({ length: 21 }, () => ({ x: cx, y: cy }));
  lm[0] = { x: cx, y: cy - size };
  const base = [[0.62, -0.35], [0.5, 0], [0.17, 0.05], [-0.17, 0.04], [-0.5, 0]];
  const tip = [[0.85, 0.35], [0.55, 0.75], [0.18, 0.85], [-0.2, 0.78], [-0.55, 0.6]];
  for (let f = 0; f < 5; f++) {
    for (let k = 0; k < 4; k++) {
      const u = k / 3;
      lm[1 + f * 4 + k] = {
        x: cx + dir * size * (base[f][0] + (tip[f][0] - base[f][0]) * u),
        y: cy + size * (base[f][1] + (tip[f][1] - base[f][1]) * u - lifts[f] * u * u),
      };
    }
  }
  return lm;
}
export function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
/** 敲一下的高度曲線:150ms 抬起、停 40ms、90ms 落下。 */
export function liftCurve(t, tapAt, amp) {
  const d = t - tapAt;
  if (d < -280 || d >= 0) return 0;
  if (d < -130) return amp * Math.sin(((d + 280) / 150) * (Math.PI / 2));
  if (d < -90) return amp;
  return amp * (1 - ((d + 90) / 90) ** 2);
}
/** 相鄰手指牽動比例 */
export const COUPLE = [[1, 0.1, 0, 0, 0], [0.05, 1, 0.25, 0.05, 0], [0, 0.25, 1, 0.35, 0.1], [0, 0.05, 0.45, 1, 0.5], [0, 0, 0.1, 0.45, 1]];
