/* 소리풍선 — 휴대폰 안에서 목소리로 사람 구분 (Gemini 추측 대신 화자 인식 모델 사용)
 *
 * 1) fbank: 소리 → 80개 주파수 특징 (Kaldi 방식, tests/speaker_eval.py 와 같은 계산)
 * 2) 화자 인식 모델(3D-Speaker CAM++, int8 8.6MB)이 1.5초 창마다 '목소리 지문'(192차원) 계산 — speaker-worker.js
 * 3) Diarizer: 지문을 지금까지 나온 사람(최대 3명 + 그 외)과 비교해 번호를 붙이고,
 *    한 구간 안에서 사람이 바뀌면 '차례(turn)'로 나눔
 *
 * 실험(LibriSpeech 실제 음성 26명): 1.5초 조각 오류율 1.4%, 3명 대화 정확도 97~100% (임계값 0.40 근처)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SBDiarize = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SR = 16000;
  const FLEN = 400, SHIFT = 160, NFFT = 512, NMEL = 80;

  // ── fbank ─────────────────────────────────────────
  let _tables = null;
  function tables() {
    if (_tables) return _tables;
    const win = new Float64Array(FLEN);
    for (let i = 0; i < FLEN; i++) win[i] = Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FLEN - 1)), 0.85);
    const mel = (f) => 1127.0 * Math.log(1 + f / 700.0);
    const lo = mel(20), hi = mel(SR / 2);
    const nb = NFFT / 2 + 1;
    const banks = [];
    for (let m = 0; m < NMEL; m++) {
      const l = lo + ((hi - lo) * m) / (NMEL + 1);
      const c = lo + ((hi - lo) * (m + 1)) / (NMEL + 1);
      const r = lo + ((hi - lo) * (m + 2)) / (NMEL + 1);
      const w = new Float64Array(nb);
      let first = -1, last = -1;
      for (let k = 1; k < nb; k++) { // 0Hz 빈 제외 (kaldi와 동일)
        const fm = mel((k * SR) / NFFT);
        const v = Math.max(0, Math.min((fm - l) / (c - l), (r - fm) / (r - c)));
        if (v > 0) { w[k] = v; if (first < 0) first = k; last = k; }
      }
      banks.push({ w, first, last });
    }
    // 512점 FFT용 비트 반전·회전 인자
    const rev = new Uint16Array(NFFT);
    for (let i = 0, bits = Math.log2(NFFT); i < NFFT; i++) {
      let x = i, y = 0;
      for (let b = 0; b < bits; b++) { y = (y << 1) | (x & 1); x >>= 1; }
      rev[i] = y;
    }
    const cos = new Float64Array(NFFT / 2), sin = new Float64Array(NFFT / 2);
    for (let i = 0; i < NFFT / 2; i++) { cos[i] = Math.cos((-2 * Math.PI * i) / NFFT); sin[i] = Math.sin((-2 * Math.PI * i) / NFFT); }
    _tables = { win, banks, rev, cos, sin };
    return _tables;
  }

  function fftPower(re, im, t) {
    const n = NFFT;
    for (let i = 0; i < n; i++) {
      const j = t.rev[i];
      if (j > i) { let a = re[i]; re[i] = re[j]; re[j] = a; a = im[i]; im[i] = im[j]; im[j] = a; }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let s = 0; s < n; s += size) {
        for (let k = 0; k < half; k++) {
          const wr = t.cos[k * step], wi = t.sin[k * step];
          const a = s + k, b = a + half;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        }
      }
    }
    const p = new Float64Array(n / 2 + 1);
    for (let k = 0; k <= n / 2; k++) p[k] = re[k] * re[k] + im[k] * im[k];
    return p;
  }

  /** samples(16kHz, -1~1) → Float32Array(frames*80), 시간 평균을 뺀(global-mean) 값 */
  function fbank(samples) {
    const t = tables();
    const nFrames = samples.length < FLEN ? 0 : 1 + Math.floor((samples.length - FLEN) / SHIFT);
    const out = new Float32Array(nFrames * NMEL);
    const re = new Float64Array(NFFT), im = new Float64Array(NFFT);
    const eps = 1.1920928955078125e-7;
    for (let f = 0; f < nFrames; f++) {
      const off = f * SHIFT;
      let mean = 0;
      for (let i = 0; i < FLEN; i++) mean += samples[off + i];
      mean /= FLEN;
      re.fill(0); im.fill(0);
      let prev = samples[off] - mean;
      re[0] = (prev - 0.97 * prev) * t.win[0];
      for (let i = 1; i < FLEN; i++) {
        const cur = samples[off + i] - mean;
        re[i] = (cur - 0.97 * prev) * t.win[i];
        prev = cur;
      }
      const p = fftPower(re, im, t);
      for (let m = 0; m < NMEL; m++) {
        const b = t.banks[m];
        let e = 0;
        for (let k = b.first; k <= b.last; k++) e += p[k] * b.w[k];
        out[f * NMEL + m] = Math.log(Math.max(e, eps));
      }
    }
    if (nFrames) { // 시간축 평균 빼기
      for (let m = 0; m < NMEL; m++) {
        let s = 0;
        for (let f = 0; f < nFrames; f++) s += out[f * NMEL + m];
        s /= nFrames;
        for (let f = 0; f < nFrames; f++) out[f * NMEL + m] -= s;
      }
    }
    return { data: out, frames: nFrames };
  }

  // ── 창 나누기 ──────────────────────────────────────
  /** 구간 길이(초) → 지문을 계산할 창 목록 [{start,end}] (1.5초 창, 0.75초 간격, 마지막 창은 끝에 맞춤) */
  function planWindows(seconds, win, hop) {
    win = win || 1.5; hop = hop || 0.75;
    if (seconds < 0.6) return [];
    if (seconds <= win + 0.25) return [{ start: 0, end: seconds }];
    const out = [];
    for (let s = 0; s + win <= seconds + 1e-6; s += hop) out.push({ start: s, end: s + win });
    const lastEnd = out[out.length - 1].end;
    if (seconds - lastEnd > 0.2) out.push({ start: seconds - win, end: seconds });
    return out;
  }

  // ── 벡터 ──────────────────────────────────────────
  function norm(v) {
    let s = 0;
    for (let i = 0; i < v.length; i++) s += v[i] * v[i];
    s = Math.sqrt(s) || 1;
    const o = new Float32Array(v.length);
    for (let i = 0; i < v.length; i++) o[i] = v[i] / s;
    return o;
  }
  function cos(a, b) {
    let s = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    return s / (Math.sqrt(na * nb) || 1);
  }
  function mean(list) {
    const o = new Float32Array(list[0].length);
    list.forEach((v) => { for (let i = 0; i < o.length; i++) o[i] += v[i]; });
    return norm(o);
  }

  // ── 사람 구분 ──────────────────────────────────────
  class Diarizer {
    constructor(opts) {
      const o = opts || {};
      this.thr = o.threshold == null ? 0.4 : o.threshold;   // 이 이상 비슷하면 같은 사람
      this.maxSpk = o.maxSpeakers || 3;
      this.minTurn = o.minTurn == null ? 1.4 : o.minTurn;            // 이보다 짧은 차례는 옆 사람에 합침
      this.minNewSec = o.minNewSec == null ? 1.2 : o.minNewSec;      // 이보다 짧은 구간으로는 새 사람을 만들지 않음 (짧은 소음 방지)
      this.speakers = [];                                     // [{id, sum: Float32Array, n}]
    }

    _best(emb) {
      let best = null, sim = -1;
      this.speakers.forEach((s) => { const c = cos(s.sum, emb); if (c > sim) { sim = c; best = s; } });
      return { spk: best, sim };
    }

    _add(id, emb, weight) {
      let s = this.speakers.find((x) => x.id === id);
      if (!s) { s = { id, sum: new Float32Array(emb.length), n: 0 }; this.speakers.push(s); }
      const w = weight || 1;
      // 최근 목소리에 조금 더 무게 (최대 20개 분량까지만 누적)
      const keep = Math.min(s.n, 20);
      for (let i = 0; i < emb.length; i++) s.sum[i] = (s.sum[i] * keep + emb[i] * w) / (keep + w);
      s.n = keep + w;
    }

    _newId() {
      for (let id = 1; id <= this.maxSpk; id++) if (!this.speakers.some((s) => s.id === id)) return id;
      return 0;
    }

    /**
     * 한 구간의 창별 지문 → 차례 목록 [{start, end, speaker, emb, sim}]
     * windows: [{start, end, emb}]
     */
    turns(windows) {
      const wins = (windows || []).filter((w) => w && w.emb);
      if (!wins.length) return [];
      // 1) 창마다 가장 가까운 사람
      let labels = wins.map((w) => {
        const b = this._best(w.emb);
        return b.spk && b.sim >= this.thr ? { id: b.spk.id, sim: b.sim } : { id: 'new', sim: b.sim };
      });
      // 2) 새 목소리 처리
      //    - 구간 전체가 새 목소리 → 새 사람
      //    - 아는 사람 목소리와 섞인 구간 → 새 목소리가 3창(약 2.25초) 이상 이어질 때만 새 사람
      //      (실제 마이크에서 한 사람 목소리가 잠깐 흔들려 '새 사람'으로 착각하는 문제 방지)
      //    - 그보다 짧으면 이웃 사람으로
      const allNew = labels.every((l) => l.id === 'new');
      const segSec = wins[wins.length - 1].end - wins[0].start;
      if (allNew && segSec < this.minNewSec) {
        // 짧은 소리(딸깍·짧은 소음·'네' 한마디)로는 사람을 새로 만들지 않음 → 0 = '모름' (화면에선 직전 사람)
        return [{ start: 0, end: wins[wins.length - 1].end, speaker: 0, created: false, emb: mean(wins.map((w) => w.emb)), updateEmb: null }];
      }
      for (let i = 0; i < labels.length; i++) {
        if (labels[i].id !== 'new') continue;
        let j = i;
        while (j + 1 < labels.length && labels[j + 1].id === 'new') j++;
        const runLen = j - i + 1;
        const neighbor = (i > 0 && labels[i - 1].id) || (j + 1 < labels.length && labels[j + 1].id) || null;
        let id;
        let created = false;
        if (allNew || runLen >= 3 || !neighbor) {
          const emb = mean(wins.slice(i, j + 1).map((w) => w.emb));
          id = this._newId();
          if (!id) { // 이미 3명 → 가장 비슷한 사람, 그래도 너무 다르면 '그 외(4)'
            const b = this._best(emb);
            id = b.spk && b.sim >= this.thr * 0.6 ? b.spk.id : 4;
          } else {
            // 임시 등록: Gemini가 이 차례에서 실제 말소리를 찾았을 때만 확정 (소음이 '사람'으로 등록되는 것 방지)
            this._add(id, emb, 1);
            this.speakers.find((s) => s.id === id).tentative = true;
            created = true;
          }
        } else {
          id = neighbor;
        }
        for (let k = i; k <= j; k++) labels[k] = { id, sim: created ? 1 : labels[k].sim, created };
        i = j;
      }
      // 3) A B A 처럼 1창만 튀는 경우, 확신이 낮으면 앞뒤 사람으로
      for (let i = 1; i + 1 < labels.length; i++) {
        if (labels[i - 1].id === labels[i + 1].id && labels[i].id !== labels[i - 1].id && labels[i].sim < this.thr + 0.1) {
          labels[i] = { id: labels[i - 1].id, sim: labels[i].sim };
        }
      }
      // 4) 같은 사람끼리 이어 붙여 차례 만들기 (경계는 겹친 창의 가운데)
      const turns = [];
      for (let i = 0; i < wins.length; i++) {
        const id = labels[i].id;
        const last = turns[turns.length - 1];
        if (last && last.speaker === id) {
          last.end = wins[i].end; last.embs.push(wins[i].emb); last.sims.push(labels[i].sim);
          last.created = last.created || !!labels[i].created;
          continue;
        }
        const start = last ? (last.end > wins[i].start ? (wins[i].start + last.end) / 2 : wins[i].start) : 0;
        if (last) last.end = Math.max(last.start + 0.1, start);
        turns.push({ start, end: wins[i].end, speaker: id, embs: [wins[i].emb], sims: [labels[i].sim], created: !!labels[i].created });
      }
      // 4.5) 너무 짧은 차례(실제 마이크에서 한 사람 목소리가 흔들려 생기는 가짜 전환)는 옆 차례에 합침
      for (let guard = 0; turns.length > 1 && guard < 20; guard++) {
        const i = turns.findIndex((t) => t.end - t.start < this.minTurn);
        if (i < 0) break;
        const t = turns[i];
        const prev = turns[i - 1], next = turns[i + 1];
        const into = !prev ? next : !next ? prev : (prev.end - prev.start >= next.end - next.start ? prev : next);
        into.start = Math.min(into.start, t.start);
        into.end = Math.max(into.end, t.end);
        if (t.created) { // 이 짧은 차례 때문에 임시로 생긴 사람은 취소
          const s = this.speakers.find((x) => x.id === t.speaker);
          if (s && s.tentative) this.speakers = this.speakers.filter((x) => x !== s);
        }
        turns.splice(i, 1);
        // 합친 뒤 같은 사람끼리 붙어 있으면 하나로
        for (let k = turns.length - 1; k > 0; k--) {
          if (turns[k].speaker === turns[k - 1].speaker) {
            turns[k - 1].end = turns[k].end;
            turns[k - 1].embs = turns[k - 1].embs.concat(turns[k].embs);
            turns[k - 1].sims = turns[k - 1].sims.concat(turns[k].sims);
            turns.splice(k, 1);
          }
        }
      }
      // 사람 지문 갱신은 commit() 에서 (Gemini가 말소리를 확인한 차례만)
      return turns.map((t) => {
        // 차례 경계에 걸친 창(두 사람 목소리가 섞임)은 지문 갱신에서 제외: 확신 높은 창만 사용
        const good = t.embs.filter((e, k) => t.sims[k] >= this.thr + 0.05);
        return {
          start: t.start, end: t.end, speaker: t.speaker, created: t.created,
          emb: mean(t.embs), updateEmb: good.length ? mean(good) : null,
        };
      });
    }

    /**
     * Gemini 결과 반영: hadSpeech[i] = i번째 차례에서 실제 말을 받아 적었는지
     * - 말이 있었던 차례: 임시 등록 사람 확정 + 지문 갱신(1초 이상, 확신 높은 창만)
     * - 말이 없었던 차례(소음·경적 등): 이 차례로 임시 등록된 사람은 삭제
     */
    commit(turns, hadSpeech) {
      (turns || []).forEach((t, i) => {
        const s = this.speakers.find((x) => x.id === t.speaker);
        if (!s) return;
        if (hadSpeech && hadSpeech[i]) {
          s.tentative = false;
          if (!t.created && t.updateEmb && t.end - t.start >= 1.0) this._add(t.speaker, t.updateEmb, 1);
        } else if (t.created && s.tentative) {
          this.speakers = this.speakers.filter((x) => x !== s);
        }
      });
    }

    /** 사용자가 풍선의 사람을 고쳐 주면 지문도 그쪽으로 옮김 */
    correct(emb, fromId, toId) {
      if (!emb || fromId === toId) return;
      const from = this.speakers.find((s) => s.id === fromId);
      if (from && from.n <= 1.5) this.speakers = this.speakers.filter((s) => s !== from); // 그 차례로만 생긴 사람이면 삭제
      if (toId >= 1 && toId <= this.maxSpk) this._add(toId, emb, 3);
    }

    reset() { this.speakers = []; }
  }

  /** 차례(turn)별로 소리 잘라내기 (16kHz PCM) */
  function sliceTurn(pcm, t) {
    const a = Math.max(0, Math.floor(t.start * SR));
    const b = Math.min(pcm.length, Math.ceil(t.end * SR));
    return pcm.slice(a, b);
  }

  return { SR, fbank, planWindows, Diarizer, sliceTurn, cos, norm, NMEL };
});
