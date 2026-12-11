/* 소리풍선 — 언어 목록 (Gemini 음성 인식·번역 지원 언어 중심, 약 110개)
 * 이름은 브라우저 내장 Intl.DisplayNames로 각 언어 고유 이름 + 화면 언어 이름을 함께 표시 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SBLangs = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CODES = [
    'ko', 'en', 'ja', 'zh-CN', 'zh-TW', 'es', 'fr', 'de', 'it', 'pt-BR', 'pt-PT', 'ru', 'ar', 'hi', 'bn', 'ur',
    'id', 'ms', 'th', 'vi', 'fil', 'tr', 'fa', 'he', 'pl', 'uk', 'nl', 'sv', 'no', 'da', 'fi', 'el', 'cs', 'sk',
    'hu', 'ro', 'bg', 'hr', 'sr', 'sl', 'bs', 'mk', 'sq', 'lt', 'lv', 'et', 'is', 'ga', 'cy', 'mt', 'ca', 'eu',
    'gl', 'af', 'sw', 'am', 'ha', 'ig', 'yo', 'zu', 'xh', 'so', 'mg', 'ny', 'sn', 'st', 'rw', 'om', 'ti',
    'ta', 'te', 'kn', 'ml', 'mr', 'gu', 'pa', 'or', 'as', 'ne', 'si', 'my', 'km', 'lo', 'mn', 'kk', 'ky', 'uz',
    'tg', 'tk', 'az', 'ka', 'hy', 'be', 'ps', 'ku', 'ckb', 'sd', 'jv', 'su', 'ceb', 'haw', 'mi', 'sm', 'ht',
    'lb', 'yi', 'ug', 'tt', 'la', 'eo', 'fy', 'gd', 'co', 'hmn',
  ];

  function nameIn(code, displayLang) {
    try {
      const n = new Intl.DisplayNames([displayLang], { type: 'language' }).of(code);
      if (n && n !== code) return n;
    } catch (e) { /* 지원 안 하는 브라우저 */ }
    return code;
  }

  /** 선택 목록: "한국어 — Korean" 처럼 고유 이름 + 화면 언어 이름 */
  function list(uiLang) {
    return CODES.map((code) => {
      const native = nameIn(code, code);
      const local = nameIn(code, uiLang || 'en');
      const cap = native.charAt(0).toLocaleUpperCase(code) + native.slice(1);
      return { code, native: cap, local, label: cap === local ? cap : `${cap} — ${local}` };
    }).sort((a, b) => {
      // 화면 언어·영어를 맨 위로, 나머지는 화면 언어 이름순
      const pri = (x) => (x.code === uiLang ? 0 : x.code === 'en' ? 1 : 2);
      return pri(a) - pri(b) || a.local.localeCompare(b.local, uiLang || 'en');
    });
  }

  /** Gemini 프롬프트용 영어 이름 */
  function englishName(code) { return nameIn(code, 'en'); }

  /** 휴대폰 언어 설정 → 목록의 가장 가까운 코드 */
  function guess(navLang) {
    const l = String(navLang || 'en');
    if (CODES.includes(l)) return l;
    if (/^zh/i.test(l)) return /TW|HK|Hant/i.test(l) ? 'zh-TW' : 'zh-CN';
    if (/^pt/i.test(l)) return /PT/i.test(l) ? 'pt-PT' : 'pt-BR';
    if (/^(tl|fil)/i.test(l)) return 'fil';
    if (/^(nb|nn|no)/i.test(l)) return 'no';
    const base = l.split('-')[0].toLowerCase();
    return CODES.includes(base) ? base : 'en';
  }

  return { CODES, list, englishName, guess, nameIn };
});
