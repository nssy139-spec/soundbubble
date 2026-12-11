/* 소리풍선 SoundBubble — 화면·마이크·Gemini 연결 */
(function () {
  'use strict';
  const C = window.SBCore;
  const L = window.SBLangs;
  const $ = (id) => document.getElementById(id);

  // ── 화면 문구 (한국어·영어, 그 외 언어는 영어로 표시) ──
  const I18N = {
    ko: {
      appName: '소리풍선', settings: '설정', start: '듣기 시작', stop: '멈추기', clear: '지우기', demo: '예시 보기',
      emptyHint: '주변에서 말소리가 들리면 사람마다 다른 색·모양의 풍선으로 떠올라요.',
      welcomeTitle: '소리풍선에 오신 걸 환영해요',
      welcomeLead: '로그인 없이 바로 써요. 주변 사람들의 말을 사람마다 다른 색·모양 풍선으로 구분해서, 내가 고른 언어로 보여줘요.',
      myLang: '내가 읽을 언어', apiKey: 'Gemini API 키', keyHelp: '무료로 발급: ', privacyTitle: '개인정보·이용 안내',
      privacy1: '말소리가 있는 짧은 구간만 Google Gemini로 보내 문자로 바꿔요. 녹음 파일은 휴대폰에도 서버에도 저장하지 않아요.',
      privacy2: '자막은 화면에만 잠시 보이고 앱을 닫으면 사라져요.',
      privacy3: '듣기 어려운 분의 보조, 여행 중 안전 확인용이에요. 다른 사람의 대화를 몰래 기록·공유하지 마세요 (나라마다 법으로 금지될 수 있어요).',
      privacy4: 'AI 자막·번역·화자 구분은 틀릴 수 있어요. 중요한 결정은 꼭 다시 확인하세요.',
      demoFirst: '키 없이 예시 먼저 보기', agreeStart: '동의하고 시작', spokenLang: '주변에서 쓰는 언어', auto: '자동 감지',
      showOriginal: '번역할 때 원래 말도 작게 보기', vibrate: '위험·속임 경고 때 진동', sensitivity: '소리 감도', fontSize: '글자 크기',
      model: 'AI 모델', forgetKey: '키 지우기', done: '완료',
      person: '사람', sound: '소리', renameAsk: '이 사람을 뭐라고 부를까요? (예: 택시기사)',
      needKey: 'Gemini API 키를 넣어 주세요. (예시 보기는 키 없이 가능)', micDenied: '마이크 권한이 필요해요. 브라우저 주소창의 자물쇠에서 마이크를 허용해 주세요.',
      needHttps: '마이크는 https 주소에서만 켜져요.', keyBad: 'API 키가 맞지 않아요. 설정에서 키를 확인해 주세요.',
      quota: '무료 사용량이 잠시 꽉 찼어요. 몇 초 뒤 자동으로 다시 시도해요.', netErr: '인터넷 연결이 불안정해요. 다시 시도하는 중…',
      listening: '듣는 중… 말소리가 나면 풍선이 떠올라요', demoOn: '예시 장면: 해외에서 택시를 타려는 순간',
      wait: '글자로 바꾸는 중', speaking: '말하는 중…',
      summary: '요약', sumTitle: '방금 무슨 얘기 했어?', sum1: '최근 1분', sum3: '최근 3분', sumAll: '전체 (10분)', sumImportant: '꼭 알아야 할 것',
      sumAgain: '다시 요약', summarizing: '요약하는 중…', sumEmpty: '아직 요약할 대화가 없어요.',
      calledYou: '누가 나를 부르고 있어요!', reply: '대답하기', replyTitle: '글로 쓰면 현지어 소리로 말해 줘요', replyLang: '말할 언어',
      replyPh: '할 말을 쓰세요 (예: 공항까지 얼마예요?)', speak: '🔊 번역해서 말하기', again: '🔁 다시 듣기', bigShow: '🖥️ 크게 보여주기',
      translating: '번역하는 중…', noVoice: '이 휴대폰에 그 언어 목소리가 없어 기본 목소리로 읽어요. 화면을 크게 보여주세요.', noTts: '이 브라우저는 소리 읽기를 지원하지 않아요. 화면을 크게 보여주세요.',
      myNames: '내 이름 (부르면 진동·깜빡임으로 알림, 쉼표로 여러 개)', myNamesPh: '예: 민수, 민수야, Minsu', myCurrency: '내 통화 (들린 가격을 이 돈으로 환산)', tapToClose: '화면을 누르면 닫혀요', voiceLoading: '목소리 구분 모델 준비 중… (처음 한 번 약 23MB 내려받기)', voiceReady: '목소리 구분 준비 완료 — 사람마다 다른 풍선으로 나눠요',
      voiceFail: '이 기기에서는 목소리 구분 모델을 못 써서 AI 추정으로 구분해요 (정확도 낮음)', whoAsk: '누가 말했나요? (고치면 다음부터 더 정확해져요)', other: '그 외', cancel: '취소', unsupported: '이 브라우저는 마이크 녹음을 지원하지 않아요. 최신 크롬·사파리를 써 주세요.',
    },
    en: {
      appName: 'SoundBubble', settings: 'Settings', start: 'Listen', stop: 'Stop', clear: 'Clear', demo: 'Demo',
      emptyHint: 'When people talk around you, each voice floats up as its own colored, shaped bubble.',
      welcomeTitle: 'Welcome to SoundBubble',
      welcomeLead: 'No login needed. See what people around you are saying — each speaker in a different colored bubble — in your language.',
      myLang: 'My language', apiKey: 'Gemini API key', keyHelp: 'Get one free: ', privacyTitle: 'Privacy & fair use',
      privacy1: 'Only short clips that contain speech are sent to Google Gemini for transcription. No recordings are stored on your phone or any server.',
      privacy2: 'Captions only stay on screen and disappear when you close the app.',
      privacy3: 'Made to help deaf/hard-of-hearing people and travelers stay aware. Do not secretly record or share other people\'s conversations — it can be illegal where you are.',
      privacy4: 'AI captions, translations and speaker labels can be wrong. Double-check before important decisions.',
      demoFirst: 'Try the demo first', agreeStart: 'Agree & start', spokenLang: 'Language spoken around me', auto: 'Auto-detect',
      showOriginal: 'Also show the original words', vibrate: 'Vibrate on danger / scam alerts', sensitivity: 'Sound sensitivity', fontSize: 'Text size',
      model: 'AI model', forgetKey: 'Delete key', done: 'Done',
      person: 'Person', sound: 'Sound', renameAsk: 'Name this person (e.g. Taxi driver)',
      needKey: 'Please enter a Gemini API key. (The demo works without one.)', micDenied: 'Microphone permission is needed. Allow it from the lock icon in the address bar.',
      needHttps: 'The microphone only works on an https address.', keyBad: 'The API key was rejected. Please check it in Settings.',
      quota: 'Free quota is busy. Retrying automatically in a few seconds.', netErr: 'Connection is unstable. Retrying…',
      listening: 'Listening… bubbles appear when someone talks', demoOn: 'Demo: about to take a taxi abroad',
      wait: 'transcribing', speaking: 'Someone is talking…',
      summary: 'Summary', sumTitle: 'What did I miss?', sum1: 'Last 1 min', sum3: 'Last 3 min', sumAll: 'All (10 min)', sumImportant: "Don't miss",
      sumAgain: 'Summarize again', summarizing: 'Summarizing…', sumEmpty: 'Nothing to summarize yet.',
      calledYou: 'Someone is calling you!', reply: 'Reply', replyTitle: 'Type it and I will say it in the local language', replyLang: 'Speak in',
      replyPh: 'Type what you want to say', speak: '🔊 Translate & speak', again: '🔁 Play again', bigShow: '🖥️ Show big',
      translating: 'Translating…', noVoice: 'No voice for that language on this phone — using the default voice. Show the screen instead.', noTts: 'This browser cannot speak text. Show the screen instead.',
      myNames: 'My name (vibrate + flash when called; comma-separate)', myNamesPh: 'e.g. Alex, Alexander', myCurrency: 'My currency (convert prices I hear)', tapToClose: 'Tap to close', voiceLoading: 'Preparing voice separation… (one-time ~23 MB download)', voiceReady: 'Voice separation ready — each person gets their own bubble',
      voiceFail: 'Voice model unavailable on this device — using AI guessing instead (less accurate)', whoAsk: 'Who said this? (corrections improve the next bubbles)', other: 'Other', cancel: 'Cancel', unsupported: 'This browser cannot record audio. Please use a recent Chrome or Safari.',
    },
  };
  const uiLang = /^ko/i.test(navigator.language) ? 'ko' : 'en';
  const T = (k) => (I18N[uiLang] && I18N[uiLang][k]) || I18N.en[k] || k;

  // ── 설정 (이 기기에만 저장) ──
  const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
  const store = {
    get(k, d) { try { const v = localStorage.getItem('sb_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('sb_' + k, JSON.stringify(v)); } catch (e) { /* 사생활 보호 모드 등 */ } },
    del(k) { try { localStorage.removeItem('sb_' + k); } catch (e) { /* 무시 */ } },
  };
  const S = {
    lang: store.get('lang', L.guess(navigator.language)),
    spoken: store.get('spoken', ''),
    showOriginal: store.get('showOriginal', true),
    vibrate: store.get('vibrate', true),
    sens: store.get('sens', 0.5),
    font: store.get('font', 19),
    key: store.get('key', ''),
    model: store.get('model', DEFAULT_MODELS[0]),
    welcomed: store.get('welcomed', false),
    names: store.get('names', ''),                                   // 내 이름 (부르면 알림)
    currency: store.get('currency', C.guessCurrency(navigator.language)), // 내 통화 (가격 환산)
    replyLang: store.get('replyLang', ''),                           // 대답할 언어 (비우면 자동)
  };
  const save = () => Object.entries(S).forEach(([k, v]) => store.set(k, v));

  // ── 상태 ──
  const book = new C.SpeakerBook();
  const refs = new C.VoiceRefs();
  const dedupe = new C.Dedupe(30000);  // 30초 안에 같은 말 두 번 안 띄움
  const debugLog = [];               // 테스트용: 요청별 결과 요약 (메모리에만)     // 화자별 목소리 샘플 (메모리에만, 앱 닫으면 사라짐)
  const names = {};           // 화자 번호 → 사용자가 붙인 이름 (이번 세션만)
  const seen = new Set();     // 등장한 화자 번호
  let audio = null;           // {ctx, stream, node, seg}
  let wakeLock = null;
  let backoffUntil = 0;
  let activeModel = '';

  // ── 화면 그리기 ──
  function applyI18n() {
    document.documentElement.lang = uiLang;
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = T(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', T(el.dataset.i18nAria)));
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => el.setAttribute('placeholder', T(el.dataset.i18nPh)));
    document.title = `${T('appName')} SoundBubble`;
  }

  function fillLangSelect(sel, value, withAuto) {
    sel.replaceChildren();
    if (withAuto) sel.add(new Option(T('auto'), ''));
    L.list(uiLang).forEach((l) => sel.add(new Option(l.label, l.code)));
    sel.value = value;
  }

  function refreshChrome() {
    document.documentElement.style.setProperty('--font', `${S.font}px`);
    $('langChip').textContent = `🌐 ${L.nameIn(S.lang, S.lang)}`;
  }

  function speakerName(n) {
    if (n === 0) return T('sound');
    return names[n] || `${T('person')} ${n === 4 ? '4+' : n}`;
  }

  function renderLegend() {
    const nav = $('legend');
    nav.replaceChildren();
    [1, 2, 3, 4].filter((n) => seen.has(n)).forEach((n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `leg c${n}`;
      b.setAttribute('aria-label', `${speakerName(n)} — ${T('renameAsk')}`);
      const sym = document.createElement('span'); sym.textContent = C.SHAPE_SYMBOL[C.SHAPES[n]];
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = speakerName(n);
      b.append(sym, nm);
      if (book.voices[n] && !names[n]) {
        const vc = document.createElement('span'); vc.className = 'vc'; vc.textContent = book.voices[n];
        b.append(vc);
      }
      b.addEventListener('click', () => {
        const v = window.prompt(T('renameAsk'), names[n] || '');
        if (v == null) return;
        if (v.trim()) names[n] = v.trim().slice(0, 20); else delete names[n];
        renderLegend();
        document.querySelectorAll(`.bubble.sp${n} .who .nm`).forEach((el) => { el.textContent = speakerName(n); });
      });
      nav.append(b);
    });
  }

  function addBubble(it, anchor) {
    $('emptyHint').hidden = true;
    const stage = $('stage');
    const b = document.createElement('div');
    b.className = `bubble sp${it.speaker}${it.alert ? ' alert' : ''}`;
    b.dataset.t = String(Date.now());
    const who = document.createElement('div'); who.className = 'who';
    const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = C.SHAPE_SYMBOL[it.shape];
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = speakerName(it.speaker);
    who.append(badge, nm);
    const main = document.createElement('div'); main.className = 'main';
    main.textContent = it.translation || it.text;
    b.append(who, main);
    if (it.translation && S.showOriginal) {
      const o = document.createElement('div'); o.className = 'orig'; o.textContent = it.text;
      b.append(o);
    }
    if (it.lang) b.dataset.lang = it.lang;
    addPrices(b, it.prices);
    if (isCalled(it)) {
      b.classList.add('called');
      const c = document.createElement('div'); c.className = 'call-tag'; c.textContent = `📣 ${T('calledYou')}`;
      b.prepend(c);
      callAlert(it.speaker);
    }
    if (it.alert) {
      const w = document.createElement('div'); w.className = 'warn';
      w.textContent = `⚠️ ${it.alertReason || ''}`.trim();
      b.append(w);
      if (S.vibrate && navigator.vibrate) navigator.vibrate([180, 80, 180]);
    }
    if (it.kind === 'speech') {
      b.dataset.speaker = String(it.speaker);
      if (it.emb) bubbleEmb.set(b, it.emb);
      b.tabIndex = 0;
      b.setAttribute('role', 'button');
      b.addEventListener('click', () => openWho(b));
    }
    if (anchor && anchor.isConnected) stage.insertBefore(b, anchor); else stage.append(b);
    const all = stage.querySelectorAll('.bubble');
    if (all.length > 30) all[0].remove();
  }

  const bubbleEmb = new WeakMap();
  let whoTarget = null;
  function openWho(b) {
    whoTarget = b;
    $('whoSheet').hidden = false;
  }
  function setBubbleSpeaker(b, to) {
    const from = Number(b.dataset.speaker);
    if (from === to) return;
    diarizer.correct(bubbleEmb.get(b), from, to);
    b.classList.remove(`sp${from}`); b.classList.add(`sp${to}`);
    b.dataset.speaker = String(to);
    b.querySelector('.badge').textContent = C.SHAPE_SYMBOL[C.SHAPES[to]];
    b.querySelector('.who .nm').textContent = speakerName(to);
    seen.add(to);
    renderLegend();
  }

  function renderResult(res, pendings) {
    res = { ...res, items: dedupe.filter(res.items) };
    logItems(res.items);
    book.update(res);
    const anchor = (pendings || []).find((p) => p && p.isConnected) || null;
    res.items.forEach((it) => { if (it.kind === 'speech') seen.add(it.speaker); });
    res.items.forEach((it) => addBubble(it, anchor));
    (pendings || []).forEach((p) => p && p.remove());
    markLatest();
    renderLegend();
  }

  // 가장 최근 (글자가 있는) 풍선 강조
  function markLatest() {
    const done = [...document.querySelectorAll('.bubble:not(.pending)')];
    done.forEach((b) => b.classList.remove('latest'));
    if (done.length) done[done.length - 1].classList.add('latest');
  }

  // 오래된 풍선은 흐려졌다가 사라짐
  setInterval(() => {
    const now = Date.now();
    document.querySelectorAll('.bubble').forEach((b) => {
      const age = (now - Number(b.dataset.t)) / 1000;
      if (b.classList.contains('pending')) { if (age > 90) b.remove(); return; } // 응답이 끝내 안 온 대기 풍선 정리
      if (age > 150) b.remove();
      else if (age > 140) b.classList.add('fading');
      else if (age > 90) b.classList.add('older');
      else if (age > 45) b.classList.add('old');
    });
  }, 2000);

  let noticeTimer = null;
  function notice(msg, isErr, ms) {
    const n = $('notice');
    n.textContent = msg;
    n.className = `notice${isErr ? ' err' : ''}`;
    n.hidden = !msg;
    clearTimeout(noticeTimer);
    if (msg && ms) noticeTimer = setTimeout(() => { n.hidden = true; }, ms);
  }

  // ── Gemini 호출 ──
  function models() {
    // 마지막으로 성공한 모델을 먼저 시도
    return [activeModel, S.model].concat(DEFAULT_MODELS).filter((m, i, a) => m && a.indexOf(m) === i);
  }

  async function callGemini(body) {
    let lastErr = null;
    for (const model of models()) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30000);
      try {
        const r = await fetch(C.apiUrl(model, S.key), {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal,
          referrerPolicy: 'no-referrer',
        });
        if (r.status === 404) { lastErr = new Error('model'); continue; } // 모델 이름이 바뀐 경우 다음 모델로
        if (r.status === 400 || r.status === 401 || r.status === 403) {
          const txt = await r.text();
          if (/API key|API_KEY|permission/i.test(txt)) throw Object.assign(new Error('key'), { kind: 'key' });
          throw new Error(`HTTP ${r.status}`);
        }
        if (r.status === 429 || r.status === 503) throw Object.assign(new Error('quota'), { kind: 'quota' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        activeModel = model;
        return await r.json();
      } catch (e) {
        if (e.kind) throw e;
        lastErr = e;
      } finally {
        clearTimeout(timer);
      }
    }
    throw Object.assign(lastErr || new Error('net'), { kind: 'net' });
  }

  function opts() {
    return {
      targetName: L.englishName(S.lang),
      spokenName: S.spoken ? L.englishName(S.spoken) : '',
      voices: book.voices,
      recent: book.recent,
      refs: refs.list(),
      myNames: C.parseNames(S.names),
    };
  }

  // ── 목소리로 사람 구분 (휴대폰 안 화자 인식 모델) ──
  const voice = { worker: null, ready: false, failed: false, waiters: [], pending: new Map(), seq: 0 };
  const diarizer = new SBDiarize.Diarizer({ threshold: 0.33 }); // 소음 10dB 실험 기준 최적값
  let lastSpeaker = 0;

  function initVoice() {
    if (voice.worker || voice.failed) return;
    try {
      voice.worker = new Worker('speaker-worker.js', { type: 'module' });
    } catch (e) { voiceFailed(e); return; }
    notice(T('voiceLoading'), false);
    const timer = setTimeout(() => { if (!voice.ready) voiceFailed(new Error('timeout')); }, 90000);
    voice.worker.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.type === 'ready') {
        clearTimeout(timer);
        voice.ready = true;
        voice.waiters.splice(0).forEach((f) => f(true));
        notice(T('voiceReady'), false, 3500);
      } else if (m.type === 'embedded' || m.type === 'error') {
        const p = voice.pending.get(m.id);
        if (p) { voice.pending.delete(m.id); m.type === 'error' ? p.reject(new Error(m.message)) : p.resolve(m.windows); }
        else if (m.type === 'error' && !voice.ready) { clearTimeout(timer); voiceFailed(new Error(m.message)); }
      }
    };
    voice.worker.onerror = (e) => { if (!voice.ready) { clearTimeout(timer); voiceFailed(e); } };
    voice.worker.postMessage({ type: 'init' });
  }

  function voiceFailed(e) {
    voice.failed = true;
    voice.waiters.splice(0).forEach((f) => f(false));
    try { if (voice.worker) voice.worker.terminate(); } catch (x) { /* 무시 */ }
    voice.worker = null;
    notice(T('voiceFail'), false, 6000);
    debugLog.push({ voiceError: String((e && e.message) || e) });
  }

  function voiceUsable() {
    if (voice.ready) return Promise.resolve(true);
    if (voice.failed || !voice.worker) return Promise.resolve(false);
    return new Promise((r) => voice.waiters.push(r));
  }

  function embedWindows(pcm, windows) {
    const id = ++voice.seq;
    return new Promise((resolve, reject) => {
      voice.pending.set(id, { resolve, reject });
      const copy = pcm.slice();
      voice.worker.postMessage({ type: 'embed', id, pcm: copy, windows }, [copy.buffer]);
    });
  }

  /** 구간 → 사람별 차례 [{start,end,speaker,emb}] (모델을 못 쓰면 null → Gemini가 사람 구분) */
  async function diarize(pcm) {
    if (!(await voiceUsable())) return null;
    const secs = pcm.length / C.TARGET_RATE;
    const wins = SBDiarize.planWindows(secs);
    if (!wins.length) { // 너무 짧은 말: 직전 사람으로
      return [{ start: 0, end: secs, speaker: lastSpeaker || 1, emb: null }];
    }
    try {
      const embs = await embedWindows(pcm, wins);
      const turns = diarizer.turns(embs);
      turns.forEach((t) => { if (!t.speaker) t.speaker = lastSpeaker || 1; }); // '모름'(짧은 소리)은 직전 사람으로 표시
      if (turns.length) lastSpeaker = turns[turns.length - 1].speaker;
      return turns.length ? turns : null;
    } catch (e) {
      debugLog.push({ embedError: String(e.message || e) });
      return null;
    }
  }

  // ── 말소리 → 자막 ──
  // 무료 키 대응: 요청은 한 번에 1개만. 응답을 기다리는 동안 들어온 말은 모아 두었다가 한 번에 묶어서 보냄
  // (요청 수가 줄어 분당 제한에 덜 걸리고, 밀려도 말한 순서 그대로 표시)
  const jobs = [];          // 아직 보내지 않은 구간 [{pcm, sec, ph, turnsP}]
  let busy = false;
  let livePh = null;        // 말 시작 즉시 뜨는 '말하는 중' 풍선
  const GAP = 0.35;         // 묶을 때 구간 사이에 넣는 무음(초)
  const MAX_BATCH_SEC = 24; // 한 번에 묶는 최대 길이
  const MAX_BACKLOG_SEC = 40;
  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

  function makePending() {
    $('emptyHint').hidden = true;
    const b = document.createElement('div');
    b.className = 'bubble pending';
    b.dataset.t = String(Date.now());
    const who = document.createElement('div'); who.className = 'who';
    const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = '💬';
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = T('speaking');
    who.append(badge, nm);
    const main = document.createElement('div'); main.className = 'main';
    const dots = document.createElement('span'); dots.className = 'dots';
    dots.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));
    main.append(dots);
    b.append(who, main);
    $('stage').append(b);
    return b;
  }

  function onSpeechStart() {
    if (!livePh || !livePh.isConnected) livePh = makePending();
  }

  // 누가 말했는지 알게 되면 대기 풍선을 그 사람 색으로
  function colorPending(ph, turns) {
    if (!ph || !ph.isConnected || !turns || !turns.length) return;
    const main = turns.reduce((a, t) => (t.end - t.start > a.end - a.start ? t : a), turns[0]);
    const n = main.speaker;
    ph.classList.add(`sp${n}`);
    ph.querySelector('.badge').textContent = C.SHAPE_SYMBOL[C.SHAPES[n]] || '💬';
    ph.querySelector('.nm').textContent = `${speakerName(n)} · ${T('wait')}`;
  }

  function dropJob(j) {
    if (j.ph) j.ph.remove();
    j.turnsP.then((t) => { if (t) diarizer.commit(t, t.map(() => false)); });
  }

  function onSegment(seg) {
    const pcm = C.downsample(seg.samples, seg.rate, C.TARGET_RATE);
    const ph = livePh && livePh.isConnected ? livePh : makePending();
    livePh = null;
    const job = { pcm, sec: pcm.length / C.TARGET_RATE, ph, turnsP: diarize(pcm) };
    job.turnsP.then((t) => colorPending(ph, t));
    jobs.push(job);
    // 너무 밀리면 가장 오래된 말은 버림 (실시간성 유지)
    let total = jobs.reduce((s, j) => s + j.sec, 0);
    while (total > MAX_BACKLOG_SEC && jobs.length > 1) { const old = jobs.shift(); total -= old.sec; dropJob(old); }
    drain();
  }

  function takeBatch(batch) {
    let sec = batch.reduce((s, j) => s + j.sec + GAP, 0);
    while (jobs.length && (batch.length === 0 || sec + jobs[0].sec <= MAX_BATCH_SEC)) {
      const j = jobs.shift(); batch.push(j); sec += j.sec + GAP;
    }
    return batch;
  }

  async function drain() {
    if (busy || !jobs.length) return;
    busy = true;
    try {
      await sleep(backoffUntil - Date.now());
      await sendBatch(takeBatch([]), 0);
    } finally {
      busy = false;
      if (jobs.length) drain();
    }
  }

  async function sendBatch(batch, attempt) {
    const turnsList = await Promise.all(batch.map((j) => j.turnsP));
    const useVoice = turnsList.every(Boolean);
    // 구간들을 이어 붙이고, 사람별 시간 구간도 이어 붙인 시각으로 옮김
    const SR = C.TARGET_RATE;
    const gapN = Math.round(GAP * SR);
    const pcm = new Float32Array(batch.reduce((s, j) => s + j.pcm.length, 0) + gapN * (batch.length - 1));
    const allTurns = [], owner = [];
    let off = 0;
    batch.forEach((j, k) => {
      pcm.set(j.pcm, off);
      if (useVoice) turnsList[k].forEach((t, ti) => {
        allTurns.push({ ...t, start: t.start + off / SR, end: t.end + off / SR });
        owner.push({ k, ti });
      });
      off += j.pcm.length + gapN;
    });
    const b64 = C.bytesToBase64(C.encodeWav(pcm, SR));
    const commitAll = (spoke) => batch.forEach((j, k) => {
      if (turnsList[k]) diarizer.commit(turnsList[k], turnsList[k].map((t, ti) => spoke(k, ti)));
    });
    try {
      const o = opts();
      if (useVoice) { o.turns = allTurns; o.refs = []; }
      const json = await callGemini(C.buildRequest(b64, o));
      const res = C.parseResult(json, useVoice ? allTurns : null);
      if (useVoice) {
        res.items.forEach((it) => { it.emb = it.turnIndex >= 0 ? allTurns[it.turnIndex].emb : null; });
        commitAll((k, ti) => res.items.some((it) => it.kind === 'speech' && owner[it.turnIndex] && owner[it.turnIndex].k === k && owner[it.turnIndex].ti === ti));
        const spoke = res.items.filter((it) => it.kind === 'speech');
        if (spoke.length) lastSpeaker = spoke[spoke.length - 1].speaker;
      } else {
        refs.learn(res.items, pcm);
      }
      debugLog.push({ t: Math.round(performance.now()), sec: Math.round((pcm.length / SR) * 10) / 10, clips: batch.length, mode: useVoice ? 'voice' : 'gemini',
        turns: useVoice ? allTurns.map((x) => `${x.speaker}@${x.start.toFixed(1)}-${x.end.toFixed(1)}`) : [], items: res.items.map((i) => `${i.speaker}:${i.text}`) });
      if (debugLog.length > 60) debugLog.shift();
      renderResult(res, batch.map((j) => j.ph));
      if (!$('notice').classList.contains('err')) notice('', false);
    } catch (e) {
      if (e.kind === 'key') {
        commitAll(() => false);
        batch.forEach((j) => j.ph && j.ph.remove());
        notice(T('keyBad'), true);
        stop();
        openSettings();
        return;
      }
      if ((e.kind === 'quota' || e.kind === 'net') && attempt < 3) {
        backoffUntil = Date.now() + 5000 * (attempt + 1);
        notice(T(e.kind === 'quota' ? 'quota' : 'netErr'), false, 6000);
        await sleep(backoffUntil - Date.now());
        return sendBatch(takeBatch(batch), attempt + 1); // 기다리는 동안 들어온 말도 함께
      }
      commitAll(() => false);
      batch.forEach((j) => j.ph && j.ph.remove());
      notice(T('netErr'), true, 6000);
    }
  }

  // ── 마이크 ──
  async function start() {
    if (!S.key) { openWelcome(T('needKey')); return; }
    initVoice();
    if (!window.isSecureContext) { notice(T('needHttps'), true); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.AudioWorkletNode) { notice(T('unsupported'), true); return; }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      notice(T('micDenied'), true);
      return;
    }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.audioWorklet.addModule('worklet.js');
    const src = ctx.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(ctx, 'sb-capture');
    const seg = new C.Segmenter({ sampleRate: ctx.sampleRate, sensitivity: S.sens, onSegment, onSpeechStart, silenceEnd: 0.6, maxSeconds: 6 });
    node.port.onmessage = (ev) => { if (!speaking) seg.push(ev.data); };
    src.connect(node);
    // 일부 브라우저는 출력에 연결돼야 처리하므로 무음으로 연결
    const mute = ctx.createGain(); mute.gain.value = 0; node.connect(mute).connect(ctx.destination);
    audio = { ctx, stream, node, seg };
    document.body.dataset.state = 'listening';
    $('micBtn').setAttribute('aria-pressed', 'true');
    $('micLabel').textContent = T('stop');
    notice(T('listening'), false, 4000);
    keepAwake();
    meter();
  }

  function stop() {
    if (!audio) return;
    try { audio.seg.flush(); } catch (e) { /* 무시 */ }
    if (livePh) { livePh.remove(); livePh = null; }
    audio.stream.getTracks().forEach((t) => t.stop());
    audio.ctx.close();
    audio = null;
    document.body.dataset.state = 'idle';
    $('micBtn').setAttribute('aria-pressed', 'false');
    $('micLabel').textContent = T('start');
    $('levelRing').style.transform = '';
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  }

  function meter() {
    if (!audio) return;
    const lv = Math.min(1, audio.seg.level / 0.08);
    // 소음·너무 짧은 소리로 뜬 '말하는 중' 풍선은 곧 치움
    if (livePh && !audio.seg._seg && Date.now() - Number(livePh.dataset.t) > 1500) { livePh.remove(); livePh = null; }
    $('levelRing').style.transform = `scale(${1 + lv * 0.25})`;
    requestAnimationFrame(meter);
  }

  async function keepAwake() {
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* 지원 안 함 */ }
  }
  document.addEventListener('visibilitychange', () => { if (audio && document.visibilityState === 'visible') keepAwake(); });

  // ── 예시 장면 (키 없이 체험) ──
  function demo() {
    clearAll();
    notice(T('demoOn'), false, 5000);
    const ko = S.lang === 'ko';
    const en = /^en/.test(S.lang);
    const tr = (k, e) => (ko ? k : en ? '' : e);
    const steps = [
      { speaker: 1, text: "Downtown? That'll be fifty dollars, cash only.", lang: 'en', translation: tr('시내요? 50달러예요, 현금만 받아요.', ''), prices: [{ amount: 50, currency: 'USD' }] },
      { speaker: 2, text: 'Fifty?! He is ripping off that tourist. It is fifteen with the meter.', lang: 'en', translation: tr('50달러?! 저 사람 관광객한테 바가지 씌우네. 미터기로 가면 15달러인데.', ''), prices: [{ amount: 50, currency: 'USD' }, { amount: 15, currency: 'USD' }],
        alert: true, alertReason: ko ? '요금을 부풀려 부르는 바가지일 수 있어요. 미터기 사용을 요청하세요.' : 'Possible overcharge. Ask for the meter.' },
      { speaker: 0, kind: 'sound', text: ko ? '자동차 경적 소리' : 'Car horn' },
      { speaker: 3, text: 'Excuse me, I think you dropped your wallet.', lang: 'en', translation: tr('저기요, 지갑 떨어뜨리신 것 같아요.', '') },
      { speaker: 1, text: 'OK, OK, meter is fine. Get in.', lang: 'en', translation: tr('알았어요, 미터기로 갈게요. 타세요.', '') },
    ];
    names[1] = ko ? '택시기사' : 'Taxi driver';
    names[2] = ko ? '지나가던 현지인' : 'Passer-by';
    steps.forEach((s, i) => setTimeout(() => {
      const kind = s.kind || 'speech';
      renderResult({ items: [{ kind, speaker: s.speaker, shape: C.SHAPES[s.speaker], text: s.text, lang: s.lang || '', translation: s.translation || '', alert: !!s.alert, alertReason: s.alertReason || '', prices: s.prices || [] }], speakers: [] });
    }, 600 + i * 1700));
  }

  function clearAll() {
    document.querySelectorAll('.bubble').forEach((b) => b.remove());
    $('emptyHint').hidden = false;
    book.reset(); refs.reset(); dedupe.reset(); diarizer.reset(); lastSpeaker = 0; seen.clear(); jobs.length = 0; livePh = null; transcript.length = 0; Object.keys(names).forEach((k) => delete names[k]);
    renderLegend();
  }

  // ── ① 내 이름 부름 알림 ──
  let lastCallAt = 0;
  function isCalled(it) {
    if (it.kind !== 'speech') return false;
    const names = C.parseNames(S.names);
    if (!names.length) return false;
    return it.called || C.mentionsName(it.text, names) || C.mentionsName(it.translation, names);
  }
  function callAlert(speaker) {
    const now = Date.now();
    if (now - lastCallAt < 5000) return;  // 같은 부름에 연속 알림 방지
    lastCallAt = now;
    if (navigator.vibrate) navigator.vibrate([500, 150, 500, 150, 500]);
    const f = $('flash');
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); // 초당 2번, 3회만 깜빡임 (광과민 안전 기준 이하)
    notice(`📣 ${T('calledYou')} — ${C.SHAPE_SYMBOL[C.SHAPES[speaker]] || ''} ${speakerName(speaker)}`, false, 7000);
  }

  // ── ② 가격 자동 환산 ──
  let ratesP = null;
  function getRates() {
    if (ratesP) return ratesP;
    const base = S.currency;
    const cached = store.get('rates', null);
    if (cached && cached.base === base && Date.now() - cached.t < 12 * 3600 * 1000) return (ratesP = Promise.resolve(cached.rates));
    const saveRates = (rates) => { store.set('rates', { base, t: Date.now(), rates }); return rates; };
    ratesP = fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`, { referrerPolicy: 'no-referrer' })
      .then((r) => r.json())
      .then((j) => { if (j.result !== 'success' || !j.rates) throw new Error('rates'); return saveRates(j.rates); })
      .catch(() => fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`, { referrerPolicy: 'no-referrer' })
        .then((r) => r.json())
        .then((j) => { if (!j.rates) throw new Error('rates'); return saveRates({ ...j.rates, [base]: 1 }); }))
      .catch(() => { ratesP = null; return cached && cached.base === base ? cached.rates : null; }); // 인터넷이 안 되면 예전 환율이라도
    return ratesP;
  }
  function addPrices(b, prices) {
    if (!prices || !prices.length) return;
    const line = document.createElement('div'); line.className = 'price';
    b.append(line);
    const uiLocale = uiLang === 'ko' ? 'ko-KR' : navigator.language || 'en';
    const render = (rates) => {
      line.textContent = prices.map((p) => {
        const orig = C.formatMoney(p.amount, p.currency, uiLocale);
        if (p.currency === S.currency) return `💰 ${orig}`;
        const v = rates ? C.convert(p.amount, p.currency, S.currency, rates) : null;
        return v == null ? `💰 ${orig}` : `💱 ${orig} ≈ ${C.formatMoney(v, S.currency, uiLocale)}`;
      }).join('   ');
    };
    render(null);
    getRates().then(render);
  }

  // ── ③ 글자 → 현지어 소리 대답 ──
  let speaking = false;
  let lastReply = { text: '', lang: '' };
  const PHRASES = {
    ko: ['미터기 켜 주세요', '얼마예요?', '천천히 말해 주세요', '다시 한 번 말해 주세요', '저는 잘 듣지 못해요. 화면을 봐 주세요', '글로 써 주실 수 있나요?', '화장실이 어디예요?', '도와주세요', '괜찮아요, 고마워요'],
    en: ['Please turn on the meter', 'How much is it?', 'Please speak slowly', 'Could you say that again?', "I can't hear well. Please look at my screen", 'Could you write it down?', 'Where is the restroom?', 'Please help me', "I'm fine, thank you"],
  };
  const base = (code) => String(code || '').split('-')[0].toLowerCase();

  /** 대답할 언어: 직접 고른 언어 > '주변에서 쓰는 언어' 설정 > 최근 들린 외국어 > 영어 */
  function guessReplyLang() {
    if (S.replyLang) return S.replyLang;
    if (S.spoken) return S.spoken;
    const counts = {};
    [...document.querySelectorAll('.bubble[data-lang]')].slice(-12).forEach((b) => {
      const l = b.dataset.lang;
      if (l && base(l) !== base(S.lang)) counts[l] = (counts[l] || 0) + 1;
    });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    if (top) return SBLangs.CODES.find((c) => c === top[0]) || SBLangs.CODES.find((c) => base(c) === base(top[0])) || 'en';
    return base(S.lang) === 'en' ? 'es' : 'en';
  }

  function openReply() {
    fillLangSelect($('rLang'), guessReplyLang(), false);
    const chips = $('rChips');
    chips.replaceChildren();
    (PHRASES[uiLang] || PHRASES.en).forEach((p) => {
      const c = document.createElement('button');
      c.type = 'button'; c.className = 'chip-btn'; c.textContent = p;
      c.addEventListener('click', () => { $('rText').value = p; replySpeak(); });
      chips.append(c);
    });
    $('rMsg').textContent = '';
    $('reply').hidden = false;
    setTimeout(() => $('rText').focus(), 50);
  }

  async function translateForReply(text, target) {
    if (base(target) === base(S.lang)) return text;
    if (!S.key) throw Object.assign(new Error('key'), { kind: 'key' });
    const out = C.parseTranslate(await callGemini(C.buildTranslateRequest(text, SBLangs.englishName(target))));
    if (!out) throw new Error('empty');
    return out;
  }

  function pickVoice(lang) {
    const want = C.ttsLocale(lang).toLowerCase();
    const voices = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
    const norm = (v) => String(v.lang || '').replace('_', '-').toLowerCase();
    return voices.find((v) => norm(v) === want) || voices.find((v) => base(norm(v)) === base(want)) || null;
  }

  function speakText(text, lang) {
    if (!('speechSynthesis' in window)) { $('rMsg').textContent = T('noTts'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = C.ttsLocale(lang);
    const v = pickVoice(lang);
    if (v) u.voice = v; else $('rMsg').textContent = T('noVoice');
    u.rate = 0.95;
    // 내가 튼 소리를 다시 받아 적지 않도록 말하는 동안 마이크 처리 잠시 멈춤
    speaking = true;
    if (livePh) { livePh.remove(); livePh = null; }
    const done = () => setTimeout(() => { speaking = false; }, 600);
    u.onend = done; u.onerror = done;
    speechSynthesis.speak(u);
  }

  async function replySpeak() {
    const text = $('rText').value.trim();
    if (!text) { $('rText').focus(); return; }
    const target = $('rLang').value;
    S.replyLang = target; save();
    $('rMsg').textContent = T('translating');
    $('rSpeak').disabled = true;
    try {
      const out = await translateForReply(text, target);
      lastReply = { text: out, lang: target };
      $('rOut').textContent = out;
      $('rOut').lang = C.ttsLocale(target);
      $('rOutWrap').hidden = false;
      $('rMsg').textContent = '';
      speakText(out, target);
    } catch (e) {
      $('rMsg').textContent = e.kind === 'key' ? T('needKey') : e.kind === 'quota' ? T('quota') : T('netErr');
    } finally {
      $('rSpeak').disabled = false;
    }
  }

  function showBig() {
    if (!lastReply.text) return;
    $('bigText').textContent = lastReply.text;
    $('bigText').lang = C.ttsLocale(lastReply.lang);
    $('bigShow').hidden = false;
  }

  // ── ④ 대화 요약 ──
  // 기록은 메모리에만 (최대 10분, 지우기·앱 닫기 시 사라짐). 사람 이름은 요약할 때 붙임 (나중에 이름을 바꿔도 반영)
  const transcript = [];
  const LOG_MINUTES = 10;
  function logItems(items) {
    const now = Date.now();
    items.forEach((it) => transcript.push({ t: now, kind: it.kind, speaker: it.speaker, text: it.text, translation: it.translation, alert: it.alert }));
    while (transcript.length && now - transcript[0].t > LOG_MINUTES * 60000) transcript.shift();
  }

  let sumMinutes = 3;
  function openSummary() {
    $('summary').hidden = false;
    document.querySelectorAll('#summary [data-min]').forEach((b) => b.classList.toggle('on', Number(b.dataset.min) === sumMinutes));
    runSummary();
  }

  async function runSummary() {
    const lines = SBCore.recentLines(transcript, sumMinutes).map((l) => ({ ...l, who: speakerName(l.speaker) }));
    const pts = $('sumPoints'), imp = $('sumImportant');
    pts.replaceChildren(); imp.replaceChildren();
    $('sumImpWrap').hidden = true;
    if (!lines.some((l) => l.kind === 'speech')) { $('sumMsg').textContent = T('sumEmpty'); return; }
    if (!S.key) { $('sumMsg').textContent = T('needKey'); return; }
    $('sumMsg').textContent = T('summarizing');
    $('sumAgain').disabled = true;
    try {
      const res = C.parseSummary(await callGemini(C.buildSummaryRequest(lines, L.englishName(S.lang), sumMinutes)));
      res.points.forEach((p) => { const li = document.createElement('li'); li.textContent = p; pts.append(li); });
      res.important.forEach((p) => { const li = document.createElement('li'); li.textContent = p; imp.append(li); });
      $('sumImpWrap').hidden = !res.important.length;
      $('sumMsg').textContent = res.points.length ? '' : T('sumEmpty');
    } catch (e) {
      $('sumMsg').textContent = e.kind === 'quota' ? T('quota') : e.kind === 'key' ? T('keyBad') : T('netErr');
    } finally {
      $('sumAgain').disabled = false;
    }
  }

  // ── 시트 ──
  function openWelcome(msg) {
    fillLangSelect($('wLang'), S.lang, false);
    $('wKey').value = S.key;
    $('wMsg').textContent = msg || '';
    $('welcome').hidden = false;
  }
  function openSettings() {
    fillLangSelect($('sLang'), S.lang, false);
    fillLangSelect($('sSpoken'), S.spoken, true);
    $('sOriginal').checked = S.showOriginal; $('sVibrate').checked = S.vibrate;
    $('sSens').value = S.sens; $('sFont').value = S.font; $('sKey').value = S.key; $('sModel').value = S.model;
    $('sNames').value = S.names;
    const cur = $('sCurrency'); cur.replaceChildren();
    C.CURRENCIES.forEach((c) => cur.add(new Option(c, c)));
    if (!C.CURRENCIES.includes(S.currency)) cur.add(new Option(S.currency, S.currency));
    cur.value = S.currency;
    $('settings').hidden = false;
  }

  $('wStart').addEventListener('click', () => {
    S.lang = $('wLang').value;
    S.key = $('wKey').value.trim();
    if (!S.key) { $('wMsg').textContent = T('needKey'); return; }
    S.welcomed = true; save(); refreshChrome();
    $('welcome').hidden = true;
    start();
  });
  $('wDemo').addEventListener('click', () => { S.lang = $('wLang').value; save(); refreshChrome(); $('welcome').hidden = true; demo(); });
  $('sClose').addEventListener('click', () => {
    S.lang = $('sLang').value; S.spoken = $('sSpoken').value; S.showOriginal = $('sOriginal').checked; S.vibrate = $('sVibrate').checked;
    S.sens = Number($('sSens').value); S.font = Number($('sFont').value); S.key = $('sKey').value.trim();
    S.model = $('sModel').value.trim() || DEFAULT_MODELS[0]; activeModel = '';
    S.names = $('sNames').value.trim().slice(0, 120);
    if ($('sCurrency').value !== S.currency) { S.currency = $('sCurrency').value; ratesP = null; }
    if (audio) audio.seg.sensitivity = S.sens;
    save(); refreshChrome(); $('settings').hidden = true;
  });
  $('sForget').addEventListener('click', () => { S.key = ''; $('sKey').value = ''; store.del('key'); });
  document.querySelectorAll('#whoSheet [data-who]').forEach((btn) => btn.addEventListener('click', () => {
    if (whoTarget) setBubbleSpeaker(whoTarget, Number(btn.dataset.who));
    whoTarget = null; $('whoSheet').hidden = true;
  }));
  $('whoCancel').addEventListener('click', () => { whoTarget = null; $('whoSheet').hidden = true; });
  $('settingsBtn').addEventListener('click', openSettings);
  $('langChip').addEventListener('click', openSettings);
  $('micBtn').addEventListener('click', () => (audio ? stop() : start()));
  $('clearBtn').addEventListener('click', clearAll);
  $('demoBtn').addEventListener('click', demo);
  $('replyBtn').addEventListener('click', openReply);
  $('sumBtn').addEventListener('click', openSummary);
  $('sumAgain').addEventListener('click', runSummary);
  $('sumClose').addEventListener('click', () => { $('summary').hidden = true; });
  document.querySelectorAll('#summary [data-min]').forEach((b) => b.addEventListener('click', () => {
    sumMinutes = Number(b.dataset.min);
    document.querySelectorAll('#summary [data-min]').forEach((x) => x.classList.toggle('on', x === b));
    runSummary();
  }));
  $('rSpeak').addEventListener('click', replySpeak);
  $('rText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); replySpeak(); } });
  $('rAgain').addEventListener('click', () => lastReply.text && speakText(lastReply.text, lastReply.lang));
  $('rBig').addEventListener('click', showBig);
  $('rClose').addEventListener('click', () => { $('reply').hidden = true; });
  $('bigShow').addEventListener('click', () => { $('bigShow').hidden = true; });
  if ('speechSynthesis' in window) speechSynthesis.getVoices(); // 목소리 목록 미리 불러오기
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { ['settings', 'reply', 'bigShow', 'whoSheet', 'summary'].forEach((id) => { $(id).hidden = true; }); } });

  applyI18n();
  refreshChrome();
  if (!S.welcomed) openWelcome('');
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

  // 자동 테스트용 (화면 상태 확인)
  window.__SB = { transcript, S, book, refs, debugLog, diarizer, voice, names, seen, get listening() { return !!audio; }, renderResult, start, stop };
})();
