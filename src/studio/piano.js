/**
 * piano.js — 鋼琴取樣播放與節拍器（原生 Web Audio，延遲最低）。
 */
const SAMPLE_NOTES = [42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75];

export function createPiano() {
  let ctx = null;
  let master = null;
  let loading = null;
  const buffers = new Map();
  const live = new Set();

  function ensure() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
  }

  /** 必須在使用者點擊 / 按鍵時呼叫。 */
  function unlock() {
    ensure();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!loading) {
      loading = Promise.all(SAMPLE_NOTES.map(async (n) => {
        try {
          const res = await fetch(`/samples/${n}.mp3`);
          if (!res.ok) return;
          buffers.set(n, await ctx.decodeAudioData(await res.arrayBuffer()));
        } catch { /* 取樣載不到時，用合成音頂著 */ }
      }));
    }
    return loading;
  }

  function play(midi, { when = 0, dur = 1.6, gain = 0.8 } = {}) {
    if (!ctx) return;
    const t = Math.max(ctx.currentTime, when);
    const g = ctx.createGain();
    g.connect(master);
    let near = null;
    for (const n of buffers.keys()) if (near === null || Math.abs(n - midi) < Math.abs(near - midi)) near = n;
    let src;
    if (near !== null) {
      src = ctx.createBufferSource();
      src.buffer = buffers.get(near);
      src.playbackRate.value = 2 ** ((midi - near) / 12);
      g.gain.setValueAtTime(gain, t);
    } else {
      src = ctx.createOscillator();
      src.type = 'triangle';
      src.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain * 0.5, t + 0.008);
    }
    g.gain.setTargetAtTime(0, t + dur, 0.12);
    src.connect(g);
    src.start(t);
    src.stop(t + dur + 0.9);
    live.add(src);
    src.onended = () => { live.delete(src); g.disconnect(); };
  }

  function click(when, accent) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = accent ? 1560 : 1040;
    g.gain.setValueAtTime(accent ? 0.32 : 0.2, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
    o.connect(g).connect(master);
    o.start(when);
    o.stop(when + 0.06);
    live.add(o);
    o.onended = () => { live.delete(o); g.disconnect(); };
  }

  return {
    unlock,
    play,
    click,
    now: () => (ctx ? ctx.currentTime : 0),
    /** 音訊時間 → performance.now() 時間（加上喇叭輸出延遲）。 */
    toPerf: (t) => performance.now() + (t - ctx.currentTime + (ctx.outputLatency || ctx.baseLatency || 0)) * 1000,
    stopAll() { for (const s of live) { try { s.stop(); } catch { /* 尚未開始 */ } } live.clear(); },
  };
}
