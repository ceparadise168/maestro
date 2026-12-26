import { describe, it, expect } from 'vitest';
import { createWaitSession, mostMissedMeasure } from '../../src/studio/judge.js';
import { buildScore, sliceScore } from '../../src/studio/theory.js';
import { decodeHomework, encodeHomework } from '../../src/studio/share.js';

describe('不計時練習和分手作業', () => {
  it('全對時不用重練', () => {
    expect(mostMissedMeasure([])).toBeUndefined();
  });
  it('以不同的錯音位置決定小節，忽略同一處連按，並保留原曲的編號', () => {
    const score = buildScore({ R: '1--- | 2--- | 1- 2-' });
    const s = createWaitSession(sliceScore(score, 1, 2));
    for (const finger of [4, 4, 4, 2, 4, 1, 4, 2]) s.input('R', finger);
    expect(s.done).toBe(true);
    expect(mostMissedMeasure(s.mistakes)).toBe(2);
  });
  it('左手誤按右手的指號，提示應該用的手', () => {
    const s = createWaitSession(buildScore({ R: '1---', L: '0---' }));
    s.input('L', 1);
    expect(s.mistakes[0]).toMatchObject({ hand: 'L', wantHand: 'R', want: 1 });
  });
  it('作業連結保留老師指定的手、速度與跟拍次數', () => {
    const hw = { lessonId: 'l11', hands: 'L', bpm: 56, times: 2 };
    expect(decodeHomework(encodeHomework(hw))).toMatchObject(hw);
  });
});
