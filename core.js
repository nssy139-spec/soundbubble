/* 소리풍선 SoundBubble — 핵심 로직 (브라우저·Node 테스트 공용, UI 없음)
 * - Segmenter: 마이크 소리에서 "말소리 구간"만 잘라냄 (조용할 땐 아무것도 보내지 않아 비용 절약)
 * - encodeWav: 16kHz 모노 WAV로 변환
 * - buildRequest / parseResult: Gemini에 보낼 요청과 받은 결과 정리
 * - SpeakerBook: 화자 1·2·3의 목소리 특징을 기억해 다음 조각에서도 같은 번호를 유지
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SBCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TARGET_RATE = 16000;
  const SHAPES = { 0: 'sound', 1: 'circle', 2: 'triangle', 3: 'square', 4: 'diamond' };
  const SHAPE_SYMBOL = { circle: '●', triangle: '▲', square: '■', diamond: '◆', sound: '🔊' };

  // ── 오디오 ──────────────────────────────────────────
  function downsample(samples, fromRate, toRate) {
    if (fromRate === toRate) return Float32Array.from(samples);
    const ratio = fromRate / toRate;
    const outLen = Math.floor(samples.length / ratio);
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      // 구간 평균 (간단한 저역통과 효과)
      const start = Math.floor(i * ratio);
      const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      for (let j = start; j < end; j++) sum += samples[j];
      out[i] = end > start ? sum / (end - start) : 0;
    }
    return out;
  }

  function encodeWav(samples, sampleRate) {
    const buf = new ArrayBuffer(44 + samples.length * 2);
    const v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Uint8Array(buf);
  }

  function bytesToBase64(bytes) {
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  function rms(frame) {
    let s = 0;
    for (let i = 0; i < frame.length; i++) s += frame[i] * frame[i];
    return Math.sqrt(s / (frame.length || 1));
  }

  /**
   * 말소리 구간 자르기 (에너지 기반 VAD).
   * push(frame)로 소리를 넣으면, 한 구간이 끝날 때 onSegment({samples, rate, seconds}) 호출.
   * - 말이 시작되면 0.3초 앞부분까지 포함해서 모음
   * - 0.7초 조용하면 구간 종료, 최대 maxSeconds 에서 강제 종료 (긴 대화도 계속 자막이 뜨도록)
   */
  class Segmenter {
    constructor(opts) {
      const o = opts || {};
      this.rate = o.sampleRate || 48000;
      this.onSegment = o.onSegment || function () {};
      this.onSpeechStart = o.onSpeechStart || null;
      this.sensitivity = o.sensitivity == null ? 0.5 : o.sensitivity; // 0(둔감)~1(민감)
      this.maxSeconds = o.maxSeconds || 7;
      this.minSpeechSeconds = o.minSpeechSeconds || 0.35;
      this.silenceEnd = o.silenceEnd || 0.9;
      this.preRoll = o.preRoll || 0.3;
      this.blockSize = Math.round(this.rate * 0.03); // 30ms 단위로 판정
      this.noise = 0.004;
      this.level = 0;
      this._pending = [];
      this._pendingLen = 0;
      this._pre = [];
      this._seg = null;
    }

    threshold() {
      // 민감할수록 낮은 문턱. 주변 소음 수준(noise)의 배수 + 최소값
      const mult = 3.2 - this.sensitivity * 1.8; // 3.2 ~ 1.4
      const floor = 0.012 - this.sensitivity * 0.009; // 0.012 ~ 0.003
      return Math.max(floor, this.noise * mult);
    }

    push(frame) {
      this._pending.push(Float32Array.from(frame));
      this._pendingLen += frame.length;
      while (this._pendingLen >= this.blockSize) this._processBlock(this._takeBlock());
    }

    _takeBlock() {
      const out = new Float32Array(this.blockSize);
      let filled = 0;
      while (filled < this.blockSize) {
        const head = this._pending[0];
        const need = this.blockSize - filled;
        if (head.length <= need) {
          out.set(head, filled); filled += head.length; this._pending.shift();
        } else {
          out.set(head.subarray(0, need), filled); filled += need; this._pending[0] = head.subarray(need);
        }
      }
      this._pendingLen -= this.blockSize;
      return out;
    }

    _processBlock(block) {
      const level = rms(block);
      this.level = level;
      const thr = this.threshold();
      const speech = level > thr;
      if (!speech) this.noise = this.noise * 0.97 + level * 0.03; // 조용할 때만 소음 수준 학습
      const blockSec = this.blockSize / this.rate;

      if (!this._seg) {
        this._pre.push(block);
        while (this._pre.length * blockSec > this.preRoll) this._pre.shift();
        if (speech) {
          this._seg = { blocks: this._pre.slice(), speechSec: blockSec, silenceSec: 0 };
          if (this.onSpeechStart) this.onSpeechStart();   // 말 시작 즉시 알림 → '말하는 중' 풍선
          this._pre = [];
        }
        return;
      }
      const seg = this._seg;
      seg.blocks.push(block);
      if (speech) { seg.speechSec += blockSec; seg.silenceSec = 0; } else seg.silenceSec += blockSec;
      const total = seg.blocks.length * blockSec;
      if (seg.silenceSec >= this.silenceEnd || total >= this.maxSeconds) this._finish();
    }

    _finish() {
      const seg = this._seg;
      this._seg = null;
      if (!seg || seg.speechSec < this.minSpeechSeconds) return;
      // 끝의 긴 무음은 잘라서 전송량 절약 (0.2초만 남김)
      const blockSec = this.blockSize / this.rate;
      const trimBlocks = Math.max(0, Math.floor((seg.silenceSec - 0.2) / blockSec));
      const blocks = trimBlocks ? seg.blocks.slice(0, seg.blocks.length - trimBlocks) : seg.blocks;
      const samples = new Float32Array(blocks.length * this.blockSize);
      blocks.forEach((b, i) => samples.set(b, i * this.blockSize));
      this.onSegment({ samples, rate: this.rate, seconds: samples.length / this.rate });
    }

    flush() { if (this._seg) { this._seg.silenceSec = this.silenceEnd; this._finish(); } }
  }

  // ── 화자 기억 ────────────────────────────────────────
  class SpeakerBook {
    constructor() { this.voices = {}; this.recent = []; }
    update(result) {
      (result.speakers || []).forEach((s) => {
        const id = clampSpeaker(s.id);
        if (id >= 1 && s.voice) this.voices[id] = String(s.voice).slice(0, 120);
      });
      (result.items || []).forEach((it) => {
        if (it.kind === 'speech') this.recent.push({ speaker: it.speaker, text: it.text });
      });
      this.recent = this.recent.slice(-8);
    }
    reset() { this.voices = {}; this.recent = []; }
  }

  // ── 중복 자막 거르기 (참조 음성이 다시 받아써지거나, 구간 경계에서 같은 말이 두 번 나오는 경우) ──
  function normText(s) { return String(s || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, ''); }
  function similarity(a, b) {
    a = normText(a); b = normText(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) return Math.min(a.length, b.length) / Math.max(a.length, b.length) >= 0.6 ? 0.95 : 0.7;
    const grams = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); } return m; };
    const ga = grams(a), gb = grams(b);
    let inter = 0;
    ga.forEach((n, g) => { inter += Math.min(n, gb.get(g) || 0); });
    const total = Math.max(1, a.length - 1 + b.length - 1);
    return (2 * inter) / total;
  }
  /** 최근(기본 30초) 이미 띄운 말과 거의 같은 말은 버림. recent: [{text, t}] */
  class Dedupe {
    constructor(windowMs) { this.windowMs = windowMs || 30000; this.recent = []; }
    filter(items, now) {
      now = now == null ? Date.now() : now;
      this.recent = this.recent.filter((r) => now - r.t < this.windowMs);
      const out = [];
      (items || []).forEach((it) => {
        if (it.kind === 'speech' && normText(it.text).length >= 3 &&
            this.recent.some((r) => similarity(r.text, it.text) >= 0.85)) return;
        out.push(it);
        if (it.kind === 'speech') this.recent.push({ text: it.text, t: now });
      });
      return out;
    }
    reset() { this.recent = []; }
  }

  function clampSpeaker(n) {
    n = Number(n);
    if (!Number.isFinite(n) || n < 0) return 4;
    if (n === 0) return 0;
    return Math.min(4, Math.max(1, Math.round(n)));
  }

  /**
   * 화자별 목소리 샘플(16kHz PCM, 0.8~4초)을 보관 → 다음 요청에 '참조 음성'으로 함께 보내 같은 사람은 같은 번호 유지.
   * 이미 있으면 더 긴(최대 4초) 샘플로만 교체.
   */
  class VoiceRefs {
    constructor() { this.refs = {}; this._b64 = {}; }
    learn(items, pcm16k) {
      (items || []).forEach((it) => {
        if (it.kind !== 'speech' || !(it.speaker >= 1 && it.speaker <= 3)) return;
        const s = Number(it.start), e = Number(it.end);
        if (!Number.isFinite(s) || !Number.isFinite(e) || e - s < 0.8) return;
        const a = Math.max(0, Math.floor(s * TARGET_RATE));
        const b = Math.min(pcm16k.length, Math.floor(Math.min(e, s + 4) * TARGET_RATE));
        if (b - a < 0.8 * TARGET_RATE) return;
        const cur = this.refs[it.speaker];
        if (cur && cur.length >= b - a) return;
        this.refs[it.speaker] = pcm16k.slice(a, b);
        delete this._b64[it.speaker];
      });
    }
    list() {
      return Object.keys(this.refs).map((id) => {
        if (!this._b64[id]) this._b64[id] = bytesToBase64(encodeWav(this.refs[id], TARGET_RATE));
        return { id: Number(id), b64: this._b64[id] };
      });
    }
    reset() { this.refs = {}; this._b64 = {}; }
  }

  // ── Gemini 요청 ─────────────────────────────────────
  const RESPONSE_SCHEMA = {
    type: 'OBJECT',
    properties: {
      speakers: {
        type: 'ARRAY',
        items: { type: 'OBJECT', properties: { id: { type: 'INTEGER' }, voice: { type: 'STRING' } }, required: ['id', 'voice'] },
      },
      items: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            speaker: { type: 'INTEGER' },
            kind: { type: 'STRING', enum: ['speech', 'sound'] },
            text: { type: 'STRING' },
            lang: { type: 'STRING' },
            translation: { type: 'STRING' },
            alert: { type: 'BOOLEAN' },
            alert_reason: { type: 'STRING' },
            called: { type: 'BOOLEAN' },
            prices: {
              type: 'ARRAY',
              items: { type: 'OBJECT', properties: { amount: { type: 'NUMBER' }, currency: { type: 'STRING' } }, required: ['amount', 'currency'] },
            },
            start: { type: 'NUMBER' },
            end: { type: 'NUMBER' },
            turn: { type: 'INTEGER' },
          },
          // 번역을 빼먹지 않도록 필수 + 순서 지정 (실험: 번역 누락 6/12 → 0/18)
          required: ['turn', 'start', 'kind', 'lang', 'text', 'translation', 'speaker'],
          propertyOrdering: ['turn', 'start', 'kind', 'lang', 'text', 'translation', 'prices', 'called', 'alert', 'alert_reason', 'speaker', 'end'],
        },
      },
    },
    required: ['items'],
  };

  // 가격 추출·내 이름 부름 감지 규칙 (두 모드 공통)
  function extraRules(opts) {
    const rules = ['7. "prices": every money amount said in the sentence as {"amount": number, "currency": ISO 4217 code}. Infer the currency from words and context (e.g. "fifty dollars" → 50 USD, "만원" → 10000 KRW, "500 baht" → 500 THB). [] if none.'];
    const names = (opts && opts.myNames) || [];
    if (names.length) {
      rules.push(`8. "called": true only if someone calls or addresses the listener by name — the listener is called: ${names.map((n) => JSON.stringify(n)).join(', ')} (also count nicknames, honorifics like -야/-씨/Mr., and other spellings). Otherwise false.`);
    }
    return rules;
  }

  function buildPrompt(opts) {
    const target = opts.targetName || 'English';
    const spoken = opts.spokenName ? `Most people around probably speak ${opts.spokenName}, but other languages may appear.` : 'Detect the spoken language(s) automatically.';
    const voices = Object.keys(opts.voices || {}).length
      ? Object.entries(opts.voices).map(([id, v]) => `- Speaker ${id}: ${v}`).join('\n')
      : '- (none yet — this is the start of the session)';
    // 최근 자막은 넣지 않음: 넣으면 AI가 대화를 '이어서 지어내는' 문제가 생김 (실험으로 확인)
    return [
      'You are the live caption engine of an app for deaf / hard-of-hearing people and travelers.',
      'The NEW CLIP (the last audio part) is a short recording from a phone microphone in a real place (street, taxi, shop, home). Several people may talk.',
      'Earlier audio parts, if any, are REFERENCE VOICE SAMPLES of already-known speakers. Never caption them — use them only to recognise who is speaking in the NEW CLIP.',
      '',
      'Do this:',
      '1. Transcribe every clearly intelligible utterance in the NEW CLIP (only the last audio) verbatim in its ORIGINAL language, one item per sentence or turn. "text" must be exactly what was said in the language it was said in — never translate "text".',
      '   Precision over recall: if you are not confident what was said, omit it. Never turn noise, horns, music or breathing into words. If nothing is intelligible return "items": [].',
      '2. Speaker diarization: give each utterance a speaker id 1, 2 or 3 (the 3 most prominent voices). Use 4 for any additional voices.',
      '   Keep ids CONSISTENT: compare each voice with the reference samples and the known-speaker descriptions (pitch, gender presentation, age, timbre, accent, language). Same voice = same id, even many clips later.',
      `   A new voice gets the lowest free id. Return "speakers" with a short trait description in ${target} for every id you used (max 6 words, e.g. pitch, gender presentation, language).`,
      `3. Translation: if an utterance is not in ${target}, put a natural ${target} translation in "translation"; otherwise "translation": "".`,
      `4. Important non-speech sounds (siren, car horn, alarm, doorbell/knock, dog barking, baby crying, glass breaking, shouting, announcement chime) → kind "sound", speaker 0, text = very short description in ${target}. Only report a sound you can clearly identify; steady hiss, hum, rumble, crowd murmur, music and background noise are NOT sounds to report (never call noise an alarm).`,
      `5. "alert": true ONLY when the words themselves clearly say the listener is in danger or being cheated (e.g. "he is ripping you off", "watch out", "thief", "fire", a threat) or for emergency sounds (siren, alarm, glass breaking). A price, a greeting, "hey" or a raised voice alone is NOT an alert. "alert_reason": one short sentence in ${target}.`,
      '6. "lang": BCP-47 code of the utterance (e.g. ko, en, ja). "start"/"end": seconds from the beginning of the NEW CLIP. Keep items in spoken order.',
      ...extraRules(opts),
      '',
      spoken,
      'Known speakers so far:',
      voices,
      'Caption ONLY what is actually audible in the NEW CLIP. Do not continue, complete or guess the conversation.',
    ].join('\n');
  }

  /** 차례(turn) 모드: 사람 구분은 휴대폰의 화자 인식 모델이 이미 끝냈고, Gemini는 받아쓰기·번역만 */
  function buildTurnPrompt(opts) {
    const target = opts.targetName || 'English';
    const turns = opts.turns || [];
    const spoken = opts.spokenName ? `Most people around probably speak ${opts.spokenName}, but other languages may appear.` : 'Detect the spoken language(s) automatically.';
    const ranges = turns.map((t, i) => `- TURN ${i + 1}: ${t.start.toFixed(1)}s – ${t.end.toFixed(1)}s`).join('\n');
    return [
      'You are the live caption engine of an app for deaf / hard-of-hearing people and travelers.',
      'The audio was recorded by a phone microphone in a real place. The app has already split it by voice into these time ranges (TURNs) — do not guess speakers yourself:',
      ranges,
      '',
      'Do this:',
      '1. Transcribe every clearly intelligible sentence in the whole audio verbatim in its ORIGINAL language. "text" must be exactly what was said, in the language it was said in — never translate "text".',
      '   Precision over recall: if you are not confident what was said, omit it. Never turn noise, horns, music or breathing into words. Caption only what is audible; do not continue or guess the conversation.',
      '2. "start": the second at which the sentence starts. "turn": the TURN whose time range contains that start (1-based). "speaker": 1 (ignored).',
      `3. Translation is REQUIRED: for EVERY sentence that is not in ${target}, "translation" must contain a natural ${target} translation (never leave it empty and never copy the original). Only sentences already in ${target} get "translation": "".`,
      `4. Important non-speech sounds (siren, car horn, alarm, doorbell/knock, dog barking, baby crying, glass breaking, shouting, announcement chime) → kind "sound", speaker 0, text = very short description in ${target}. Only report a sound you can clearly identify; steady hiss, hum, rumble, crowd murmur, music and background noise are NOT sounds to report (never call noise an alarm).`,
      `5. "alert": true ONLY when the words themselves clearly say the listener is in danger or being cheated (e.g. "he is ripping you off", "watch out", "thief", "fire", a threat) or for emergency sounds (siren, alarm, glass breaking). A price, a greeting, "hey" or a raised voice alone is NOT an alert. "alert_reason": one short sentence in ${target}.`,
      '6. "lang": BCP-47 code (e.g. ko, en, ja). Keep items in spoken order. If nothing is intelligible return "items": [].',
      ...extraRules(opts),
      '',
      spoken,
    ].join('\n');
  }

  function buildRequest(wavBase64, opts) {
    if (opts && Array.isArray(opts.turns) && opts.turns.length) {
      // 소리는 자르지 않고 통째로 (잘게 자르면 Gemini가 못 알아듣는 문제 확인) + 사람별 시간 구간만 알려줌
      const parts = [
        { text: buildTurnPrompt(opts) },
        { inline_data: { mime_type: 'audio/wav', data: wavBase64 } },
      ];
      return {
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA, maxOutputTokens: 2048 },
      };
    }
    // 목소리 샘플은 '앞선 대화 턴'으로 분리해서 보냄 — 같은 턴에 넣으면 AI가 샘플까지 받아쓰는 문제 확인됨
    const contents = [];
    const refList = (opts && opts.refs) || [];
    if (refList.length) {
      const refParts = [{ text: 'Voice samples of the speakers heard so far, for identification only. Do NOT transcribe these.' }];
      refList.forEach((r) => {
        refParts.push({ text: `Speaker ${r.id}:` });
        refParts.push({ inline_data: { mime_type: 'audio/wav', data: r.b64 } });
      });
      contents.push({ role: 'user', parts: refParts });
      contents.push({ role: 'model', parts: [{ text: 'Noted. I will only use these samples to recognise who is speaking and will not caption them.' }] });
    }
    contents.push({ role: 'user', parts: [
      { text: buildPrompt(opts || {}) },
      { text: 'NEW CLIP to caption:' },
      { inline_data: { mime_type: 'audio/wav', data: wavBase64 } },
    ] });
    return {
      contents,
      generationConfig: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA, maxOutputTokens: 2048 },
    };
  }

  // AI가 가끔 붙이는 깨진 결합 문자(̀́ 등)·제어 문자 제거 (한국어·악센트 문자는 유지)
  function cleanText(s) {
    return String(s || '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/(^|[\s\p{P}])\p{M}+/gu, '$1')
      .replace(/\p{M}{3,}/gu, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractJson(text) {
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { /* 아래에서 다시 시도 */ }
    const m = String(text).match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch (e) { return null; } }
    return null;
  }

  /** 문장이 어느 차례(사람)인지: Gemini가 고른 turn 번호 우선, 없거나 이상하면 시작 시각으로 */
  function pickTurn(turns, it) {
    const n = Number(it && it.turn);
    if (Number.isInteger(n) && n >= 1 && n <= turns.length) return n - 1;
    const st = Number(it && it.start);
    if (Number.isFinite(st)) {
      let best = 0, dist = Infinity;
      turns.forEach((t, i) => {
        const d = st < t.start ? t.start - st : st > t.end ? st - t.end : 0;
        if (d < dist) { dist = d; best = i; }
      });
      return best;
    }
    return 0;
  }

  /** Gemini 응답 → 화면에 띄울 풍선 목록 (잘못된 값은 걸러냄) */
  function parseResult(apiJson, turns) {
    const parts = (((apiJson || {}).candidates || [])[0] || {}).content;
    const text = ((parts && parts.parts) || []).map((p) => p.text || '').join('');
    const data = extractJson(text) || {};
    const items = (Array.isArray(data.items) ? data.items : [])
      .map((it) => {
        const kind = it && it.kind === 'sound' ? 'sound' : 'speech';
        let speaker = kind === 'sound' ? 0 : clampSpeaker(it.speaker || 1) || 1;
        let turnIndex = -1;
        if (turns && turns.length) { // 차례 모드: 사람 번호는 화자 인식 모델이 정한 값
          turnIndex = pickTurn(turns, it);
          if (kind === 'speech') speaker = clampSpeaker(turns[turnIndex].speaker) || 4;
        }
        const t = cleanText(it && it.text);
        const tr = cleanText(it && it.translation);
        return {
          kind,
          speaker,
          shape: SHAPES[speaker],
          text: t,
          lang: String((it && it.lang) || '').trim().slice(0, 12),
          translation: tr && tr !== t ? tr : '',
          alert: Boolean(it && it.alert),
          alertReason: String((it && it.alert_reason) || '').trim(),
          called: Boolean(it && it.called),
          prices: cleanPrices(it && it.prices),
          start: Number(it && it.start),
          end: Number(it && it.end),
          turnIndex,
        };
      })
      .filter((it) => it.text);
    const speakers = (Array.isArray(data.speakers) ? data.speakers : [])
      .filter((s) => s && s.voice != null)
      .map((s) => ({ id: clampSpeaker(s.id), voice: String(s.voice) }));
    // 차례 모드에선 사람 구분을 휴대폰 모델이 하므로 Gemini의 목소리 설명은 쓰지 않음
    return { items, speakers: turns && turns.length ? [] : speakers };
  }

  function apiUrl(model, key) {
    return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  }

  /** 순서 보장 큐: 여러 요청이 동시에 돌아도 말한 순서대로 화면에 표시 */
  class OrderedQueue {
    constructor(onReady) { this.next = 0; this.done = new Map(); this.onReady = onReady; this.seq = 0; }
    ticket() { return this.seq++; }
    resolve(n, value) {
      this.done.set(n, value);
      while (this.done.has(this.next)) {
        const v = this.done.get(this.next);
        this.done.delete(this.next);
        this.next++;
        if (v) this.onReady(v);
      }
    }
  }

  // ── 내 이름 부름 감지 ─────────────────────────────────
  function parseNames(str) {
    return String(str || '').split(/[,，、;\n]/).map((s) => s.trim()).filter((s) => s.length >= 1).slice(0, 8);
  }
  function normName(s) { return String(s || '').toLowerCase().replace(/[\s\-·.,'’]/g, ''); }
  /** 문장에 내 이름(2글자 이상)이 들어 있는지 — 띄어쓰기·대소문자 무시, '민수야'·'민수씨'도 잡힘 */
  function mentionsName(text, names) {
    const t = normName(text);
    return (names || []).some((n) => { const k = normName(n); return k.length >= 2 && t.includes(k); });
  }

  // ── 가격·통화 ─────────────────────────────────────────
  const REGION_CURRENCY = {
    KR: 'KRW', US: 'USD', JP: 'JPY', CN: 'CNY', TW: 'TWD', HK: 'HKD', MO: 'MOP', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD',
    TH: 'THB', VN: 'VND', PH: 'PHP', ID: 'IDR', MY: 'MYR', SG: 'SGD', IN: 'INR', RU: 'RUB', TR: 'TRY', MX: 'MXN', BR: 'BRL',
    CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', AE: 'AED', SA: 'SAR', IL: 'ILS', ZA: 'ZAR',
    EG: 'EGP', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', UA: 'UAH', KZ: 'KZT', MN: 'MNT', KH: 'KHR', LA: 'LAK', MM: 'MMK',
    NP: 'NPR', LK: 'LKR', PK: 'PKR', BD: 'BDT', QA: 'QAR', KW: 'KWD', MA: 'MAD', KE: 'KES', NG: 'NGN', IS: 'ISK', RO: 'RON', BG: 'BGN',
  };
  const EURO_REGIONS = ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'FI', 'IE', 'GR', 'SK', 'SI', 'EE', 'LV', 'LT', 'LU', 'MT', 'CY', 'HR'];
  const LANG_CURRENCY = {
    ko: 'KRW', ja: 'JPY', zh: 'CNY', th: 'THB', vi: 'VND', id: 'IDR', ms: 'MYR', hi: 'INR', ru: 'RUB', tr: 'TRY', de: 'EUR', fr: 'EUR',
    it: 'EUR', es: 'EUR', nl: 'EUR', pt: 'EUR', el: 'EUR', fi: 'EUR', pl: 'PLN', cs: 'CZK', hu: 'HUF', sv: 'SEK', da: 'DKK', no: 'NOK',
    he: 'ILS', ar: 'SAR', uk: 'UAH', en: 'USD', fil: 'PHP', mn: 'MNT', km: 'KHR', lo: 'LAK', my: 'MMK', ne: 'NPR', bn: 'BDT', ur: 'PKR',
  };
  const CURRENCIES = Array.from(new Set(Object.values(REGION_CURRENCY).concat(['EUR']))).sort();

  /** 휴대폰 언어 설정(ko-KR, en-US, pt-BR…) → 내 통화 */
  function guessCurrency(locale) {
    const m = /^([a-z]{2,3})(?:-[A-Za-z]{4})?(?:-([A-Z]{2}))?/.exec(String(locale || ''));
    if (!m) return 'USD';
    const region = m[2];
    if (region) {
      if (EURO_REGIONS.includes(region)) return 'EUR';
      if (REGION_CURRENCY[region]) return REGION_CURRENCY[region];
    }
    return LANG_CURRENCY[m[1]] || 'USD';
  }

  function cleanPrices(list) {
    return (Array.isArray(list) ? list : [])
      .map((p) => ({ amount: Number(p && p.amount), currency: String((p && p.currency) || '').toUpperCase().trim() }))
      .filter((p) => Number.isFinite(p.amount) && p.amount > 0 && p.amount < 1e12 && /^[A-Z]{3}$/.test(p.currency))
      .slice(0, 3);
  }

  /** rates = 내 통화 1단위가 각 통화로 얼마인지 {USD: 0.00073, …} → amount(from) 를 내 통화로 */
  function convert(amount, from, home, rates) {
    if (from === home) return amount;
    const r = rates && rates[from];
    return r > 0 ? amount / r : null;
  }

  function formatMoney(value, currency, locale) {
    try {
      const whole = value >= 100 || Number.isInteger(value);
      return new Intl.NumberFormat(locale || 'en', { style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(value);
    } catch (e) {
      return `${Math.round(value)} ${currency}`;
    }
  }

  // ── 대답 번역 (글자 → 현지어) ─────────────────────────
  function buildTranslateRequest(text, targetName) {
    return {
      contents: [{ role: 'user', parts: [{ text: [
        `Translate the message below into ${targetName}, the way a polite local would say it out loud (short, natural, spoken style).`,
        'Keep names, numbers and addresses exactly. Return only the translation.',
        '',
        `MESSAGE: ${String(text || '').slice(0, 500)}`,
      ].join('\n') }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: { type: 'OBJECT', properties: { translation: { type: 'STRING' } }, required: ['translation'] },
        maxOutputTokens: 512,
      },
    };
  }
  function parseTranslate(apiJson) {
    const parts = (((apiJson || {}).candidates || [])[0] || {}).content;
    const text = ((parts && parts.parts) || []).map((p) => p.text || '').join('');
    const data = extractJson(text) || {};
    return cleanText(data.translation || '');
  }

  /** 소리로 읽을 언어 코드 → 음성 합성용 BCP-47 (ko → ko-KR 등) */
  const TTS_LOCALE = {
    ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', 'zh-CN': 'zh-CN', 'zh-TW': 'zh-TW', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT',
    'pt-BR': 'pt-BR', 'pt-PT': 'pt-PT', ru: 'ru-RU', ar: 'ar-SA', hi: 'hi-IN', th: 'th-TH', vi: 'vi-VN', id: 'id-ID', ms: 'ms-MY',
    tr: 'tr-TR', nl: 'nl-NL', pl: 'pl-PL', sv: 'sv-SE', uk: 'uk-UA', el: 'el-GR', he: 'he-IL', fil: 'fil-PH', cs: 'cs-CZ', hu: 'hu-HU',
  };
  function ttsLocale(code) { return TTS_LOCALE[code] || code; }

  // ── 대화 요약 ─────────────────────────────────────────
  /** lines: [{who, text, translation, kind, alert}] → Gemini 요약 요청 (텍스트만, 소리 파일 없음) */
  function buildSummaryRequest(lines, targetName, minutes) {
    const log = (lines || []).slice(-120).map((l) => {
      if (l.kind === 'sound') return `[sound] ${l.text}`;
      const tr = l.translation ? ` (${l.translation})` : '';
      return `${l.who}: ${l.text}${tr}${l.alert ? ' [WARNING]' : ''}`;
    }).join('\n');
    return {
      contents: [{ role: 'user', parts: [{ text: [
        `Below is the live caption log of the last ${minutes} minute(s) around a deaf / hard-of-hearing person (or a traveler) who is joining the conversation late.`,
        `Write in ${targetName}. Use ONLY what is in the log — never invent or guess.`,
        '"points": at most 3 very short sentences: what the conversation is about and what is happening now. Mention people by their label.',
        '"important": short items the listener must not miss — questions asked to the listener, times, places, prices, numbers, instructions, warnings. [] if none.',
        '',
        'LOG:',
        log || '(empty)',
      ].join('\n') }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            points: { type: 'ARRAY', items: { type: 'STRING' } },
            important: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['points', 'important'],
        },
        maxOutputTokens: 1024,
      },
    };
  }

  function parseSummary(apiJson) {
    const parts = (((apiJson || {}).candidates || [])[0] || {}).content;
    const text = ((parts && parts.parts) || []).map((p) => p.text || '').join('');
    const data = extractJson(text) || {};
    const clean = (a, n) => (Array.isArray(a) ? a : []).map((x) => cleanText(x)).filter(Boolean).slice(0, n);
    return { points: clean(data.points, 3), important: clean(data.important, 6) };
  }

  /** 기록에서 최근 N분만 (기록: [{t, ...}]) */
  function recentLines(log, minutes, now) {
    const from = (now == null ? Date.now() : now) - minutes * 60000;
    return (log || []).filter((l) => l.t >= from);
  }

  return {
    buildSummaryRequest, parseSummary, recentLines,
    parseNames, mentionsName, guessCurrency, cleanPrices, convert, formatMoney, CURRENCIES,
    buildTranslateRequest, parseTranslate, ttsLocale,
    TARGET_RATE, SHAPES, SHAPE_SYMBOL, RESPONSE_SCHEMA,
    downsample, encodeWav, bytesToBase64, rms, Segmenter, SpeakerBook, VoiceRefs, clampSpeaker,
    buildPrompt, buildTurnPrompt, buildRequest, parseResult, pickTurn, extractJson, apiUrl, OrderedQueue, cleanText, Dedupe, similarity,
  };
});
