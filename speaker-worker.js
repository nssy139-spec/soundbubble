// 소리풍선 — 목소리 지문 계산 작업자 (화면이 버벅이지 않도록 별도 스레드에서 실행)
// 입력: 16kHz 소리 + 창 목록 → 출력: 창마다 192차원 목소리 지문
import * as ort from './vendor/ort.wasm.min.mjs';
import './diarize.js';

const D = self.SBDiarize;
let session = null;
let inputName = 'x';

ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
ort.env.wasm.numThreads = 1;   // GitHub Pages 는 다중 스레드(교차 출처 격리) 불가
ort.env.wasm.proxy = false;

async function init() {
  const t = performance.now();
  session = await ort.InferenceSession.create(new URL('./models/campplus_int8.onnx', import.meta.url).href, {
    executionProviders: ['wasm'], graphOptimizationLevel: 'all',
  });
  inputName = session.inputNames[0];
  // 첫 실행 준비(워밍업)
  await embed(new Float32Array(D.SR * 1.5));
  return Math.round(performance.now() - t);
}

async function embed(pcm) {
  const f = D.fbank(pcm);
  if (!f.frames) return null;
  const out = await session.run({ [inputName]: new ort.Tensor('float32', f.data, [1, f.frames, D.NMEL]) });
  return D.norm(out[session.outputNames[0]].data);
}

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  try {
    if (msg.type === 'init') {
      const ms = await init();
      self.postMessage({ type: 'ready', ms });
      return;
    }
    if (msg.type === 'embed') {
      const t = performance.now();
      const res = [];
      for (const w of msg.windows) {
        const a = Math.max(0, Math.floor(w.start * D.SR));
        const b = Math.min(msg.pcm.length, Math.ceil(w.end * D.SR));
        const e = b - a >= D.SR * 0.5 ? await embed(msg.pcm.subarray(a, b)) : null;
        res.push({ start: w.start, end: w.end, emb: e });
      }
      self.postMessage({ type: 'embedded', id: msg.id, windows: res, ms: Math.round(performance.now() - t) });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: msg.id, message: String((err && err.message) || err) });
  }
};
