import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isCountable } from '../../src/studio/stats.js';
import { encodeHomework, encodeReport } from '../../src/studio/share.js';

describe('流量統計', () => {
  it('作業與回報的網址不統計，包含被編碼過的', () => {
    const hw = `#/hw=${encodeHomework({ title: '歡樂頌', who: '小安', hands: 'R', bpm: 60, times: 3 })}`;
    const report = `#/report=${encodeReport({ title: '歡樂頌', who: '小安' })}`;
    for (const x of [hw, report, hw.replace('/', '%2F'), hw.replace('=', '%3D')]) expect(isCountable(x), x).toBe(false);
    for (const x of ['', '#/', '#lessons', '#/start', '#/l/l4', '#/l/s-hot/3']) expect(isCountable(x), x).toBe(true);
  });
  it('老師頁不載入統計', () => { expect(readFileSync('src/pages/teacher.js', 'utf8')).not.toMatch(/stats/); });
});
