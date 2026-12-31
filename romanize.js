/* RomanLRC core: romanize CJK LRC lyrics. Public domain (Unlicense).
   Works in the browser (global `RomanLRC`) and in Node (module.exports). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RomanLRC = factory();
})(typeof self !== 'undefined' ? self : this, function () {

/* ---------- Japanese kana -> Hepburn ---------- */
const T = {};
function add(k, r) { const rs = r.split(' '); [...k].forEach((c, i) => T[c] = rs[i]); }
add('あいうえお','a i u e o'); add('かきくけこ','ka ki ku ke ko'); add('がぎぐげご','ga gi gu ge go');
add('さしすせそ','sa shi su se so'); add('ざじずぜぞ','za ji zu ze zo'); add('たちつてと','ta chi tsu te to');
add('だぢづでど','da ji zu de do'); add('なにぬねの','na ni nu ne no'); add('はひふへほ','ha hi fu he ho');
add('ばびぶべぼ','ba bi bu be bo'); add('ぱぴぷぺぽ','pa pi pu pe po'); add('まみむめも','ma mi mu me mo');
add('やゆよ','ya yu yo'); add('らりるれろ','ra ri ru re ro'); add('わゐゑを','wa i e o'); add('ゔ','vu');
add('ぁぃぅぇぉ','a i u e o'); add('ゎ','wa');
const SMALL_Y = { 'ゃ':'a', 'ゅ':'u', 'ょ':'o' }, SMALL_V = { 'ぁ':'a','ぃ':'i','ぅ':'u','ぇ':'e','ぉ':'o' };
const kata2hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

/* `at`, when given, is filled with the output offset of each kana (undefined for the second half of a digraph like きゃ). */
function kana2romaji(s, at = []) {
  s = kata2hira(s);
  let o = '', geminate = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    let r;
    at[i] = o.length;
    if (c === 'っ') { geminate = true; continue; }
    if (c === 'ー') { const m = o.match(/[aiueo]$/); if (m) o += m[0]; continue; }
    if (c === 'ん') {
      const nx = T[n] || '';
      r = /^[aiueoy]/.test(nx) ? "n'" : 'n';
    } else if (T[c] && n in SMALL_Y) {
      const b = T[c]; r = /^(shi|chi|ji)$/.test(b) ? b.slice(0, -1) + SMALL_Y[n] : b.slice(0, -1) + 'y' + SMALL_Y[n]; i++;
    } else if (T[c] && n in SMALL_V && c !== 'ぁ' && !(c in SMALL_V)) {
      const b = T[c], cons = b.replace(/[aiueo]$/, '') || 'w';
      r = (b === 'u' ? 'w' : cons) + SMALL_V[n]; i++;
    } else if (T[c]) r = T[c];
    else { r = c; geminate = false; }
    if (geminate && /^[a-z]/.test(r)) { r = (r.startsWith('ch') ? 't' : r[0]) + r; at[at.length - 1]++; } // the doubled consonant belongs to っ
    geminate = false;
    o += r;
  }
  at[s.length] = o.length;
  return o;
}

/* ---------- alignment for word timings ----------
   A map `m` says where text went: m[n] = non-space output characters before the n-th non-space input character,
   undefined where the output can't be split there. Ignoring spaces lets the romanizers add and remove them freely. */
const bare = s => s.replace(/\s+/g, '');

/* Offset in `kana` of each character of a token's surface form: 惹かれ/ヒカレ -> 0,1,2; undefined inside 今日/キョウ. */
function alignKana(surface, kana) {
  const at = [0], hs = kata2hira(surface);
  if (surface === kana || (surface.length === kana.length && /^[ぁ-ゖー]+$/.test(hs))) return [...Array(surface.length).keys()];
  const parts = hs.match(/[ぁ-ゖー]+|[^ぁ-ゖー]+/g) || [];
  const match = any => kata2hira(kana).match(new RegExp('^' + parts.map(p => /[ぁ-ゖー]/.test(p) ? `(${p})` : any).join('') + '$'));
  const a = match('(.+)'), b = match('(.+?)');
  if (!a || a.some((x, i) => x !== b[i])) return at; // no match, or more than one way to split
  let s = 0, k = 0;
  parts.forEach((p, i) => {
    at[s] = k;
    if (/[ぁ-ゖー]/.test(p)) for (let j = 1; j < p.length; j++) at[s + j] = k + j;
    s += p.length; k += a[i + 1].length;
  });
  return at;
}

/* A lone kanji with no dictionary reading (line split mid-word, e.g. 惹|かれ): borrow it from kanji+verb ending (惹か -> ヒカ -> ヒ). */
function kanjiReading(tokenizer, c) {
  for (const s of 'かきくけいるれっ') {
    const t = tokenizer.tokenize(c + s)[0], rest = t.surface_form.slice(c.length), r = t.reading;
    if (t.surface_form.startsWith(c) && rest && r && r !== '*' && kata2hira(r).endsWith(rest)) return r.slice(0, -rest.length);
  }
  return null;
}

/* Tokens that belong to the word before them: auxiliaries (nai, tai, masu), verb suffixes (reru), te/de and てる (kikoeteru).
   です/だ/じゃ stay separate ("sei desu"); the dictionary's separate verbs like いる/しまう stay separate too. */
const joins = t => t.pos === '助動詞' ? !['だ', 'です', 'じゃ'].includes(t.basic_form)
  : t.pos === '助詞' ? t.pos_detail_1 === '接続助詞' && ['て', 'で'].includes(t.surface_form)
  : t.pos === '動詞' && (t.pos_detail_1 === '接尾' || t.pos_detail_1 === '非自立' && ['てる', 'でる'].includes(t.basic_form));
const plain = t => t && t.surface_form.trim() && !/[぀-ヿ㐀-鿿豈-﫿]/.test(t.surface_form);

function japanese(tokenizer, text, map) {
  const words = [], refs = []; // refs: [word, kana offset] of each non-space input character
  let prev = null, glue = false, seen = '';
  for (const t of tokenizer.tokenize(text)) {
    const p = t.pronunciation !== '*' && t.pronunciation, r = t.reading !== '*' && t.reading;
    // pronunciation gives は=wa but writes long vowels as ー; when that is the only difference prefer the reading (daijoubu, not daijoobu)
    const k = p && r && p.length === r.length && [...p].every((c, i) => c === r[i] || (c === 'ー' && 'ウオイ'.includes(r[i]))) ? r : p || r
      || (t.surface_form.length === 1 && reHan.test(t.surface_form) ? kanjiReading(tokenizer, t.surface_form) : null);
    const kana = k || t.surface_form; // unknown words have no reading: still convert bare kana
    // join in kana, so a trailing っ doubles the next consonant (あっ+て -> atte); a leading っ or lone ー also sticks to its neighbours,
    // and adjacent non-Japanese tokens (*** + QLO) get no space between them
    const attach = joins(t) || t.surface_form === 'ー' || t.pos === '動詞' && /^[っッ]/.test(kana) || (glue && t.pos !== '記号') || plain(t) && plain(prev);
    if (words.length && attach) words[words.length - 1] += kana; else words.push(kana);
    if (map) {
      const w = words.length - 1, base = words[w].length - kana.length, at = alignKana(t.surface_form, kana);
      for (let i = 0; i < t.surface_form.length; i++) if (/\S/.test(t.surface_form[i])) refs.push([w, base + at[i]]);
      seen += t.surface_form;
    }
    glue = /[っッ]$/.test(kana) && t.pos !== '感動詞' || t.surface_form === 'ー'; // あっ (interjection) must not double the next word
    prev = t;
  }
  const ats = [], roma = words.map((w, i) => kana2romaji(w, ats[i] = []));
  if (map && seen === text) {
    const starts = [0];
    roma.forEach((r, i) => starts.push(starts[i] + bare(r).length));
    refs.forEach(([w, k], n) => { const o = ats[w][k]; if (o !== undefined) map[n] = starts[w] + bare(roma[w].slice(0, o)).length; });
  }
  return roma.join(' ').replace(/ +([,.!?;:、。！？)\]」』])/g, '$1').replace(/([(\[「『]) +/g, '$1').replace(/ {2,}/g, ' ').trim();
}

/* ---------- Korean (Revised Romanization, with basic liaison + final sounds) ---------- */
const KL = 'g kk n d tt r m b pp s ss  j jj ch k t p h'.split(' ');
const KV = 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' ');
const KT_FINAL = ['', 'k','k','k','n','n','n','t','l','k','m','l','l','l','p','l','m','p','p','t','t','ng','t','t','k','t','p','t'];
const KT_INIT = { 1:'g',2:'kk',4:'n',7:'d',8:'r',16:'m',17:'b',19:'s',20:'ss',22:'j',23:'ch',24:'k',25:'t',26:'p',27:'h' };
function korean(run, at = []) {
  const cs = [...run].map(c => c.charCodeAt(0) - 0xAC00);
  let o = '';
  cs.forEach((c, i) => {
    const L = Math.floor(c / 588), V = Math.floor(c % 588 / 28), Tt = c % 28;
    const nxt = cs[i + 1], link = nxt !== undefined && Math.floor(nxt / 588) === 11 && KT_INIT[Tt];
    at[i] = o.length;
    let init = KL[L];
    if (i > 0 && cs[i - 1] % 28 && KT_INIT[cs[i - 1] % 28] && L === 11) init = KT_INIT[cs[i - 1] % 28];
    if (i > 0 && L === 5 && KT_FINAL[cs[i - 1] % 28] === 'l') init = 'l'; // ㄹㄹ is ll: 얼른 -> eolleun
    o += init + KV[V] + (link ? '' : KT_FINAL[Tt]);
  });
  return o;
}

/* Some lyrics (often copied from PDFs) contain symbols that look exactly like kanji but are different characters, which no dictionary knows:
   Kangxi radicals and compatibility ideographs. Unicode maps those to the real kanji; the radicals below are ones it leaves out. */
const RADICALS = '⻑長⻓长⻘青⻝食⻄西⻤鬼⻩黄⻨麦⻫斉⻭歯⻯竜⻲亀⻁虎⻆角⻅见⻋车⻔门⻚页⻛风⻜飞⻢马⻥鱼⻦鸟⻬齐⻮齿⻰龙⻣骨';
const realKanji = s => s.replace(/[\u2e80-\u2fd5\uf900-\ufaff]/g, c => {
  const i = RADICALS.indexOf(c), r = i >= 0 && i % 2 === 0 ? RADICALS[i + 1] : c.normalize('NFKC');
  return r.length === 1 ? r : c; // same length, so word timings still line up
});

/* ---------- line handling ---------- */
const reKana = /[぀-ヿㇰ-ㇿ]/, reHan = /[㐀-鿿豈-﫿]/, reHangul = /[가-힣]/;
const reTime = /^((?:\[\d+:\d+(?:[.:]\d+)?\])+)(.*)$/;
const reMeta = /^(\[[A-Za-z#]+:)(.*)(\])\s*$/;
const reWordTime = /<\d+:\d+(?:[.:]\d+)?>/g;

/* Replace every match of `re`; `fn(match, at)` may fill `at` with the output offset of each matched character. */
function replaceMapped(t, re, fn, map) {
  let last = 0, i = 0, o = 0; // i, o: non-space characters consumed / produced
  const copy = s => { for (const _ of bare(s).split('')) map[i++] = o++; };
  const out = t.replace(re, (m, ...rest) => {
    const pos = rest.find(x => typeof x === 'number'), at = [0], r = fn(m, at);
    copy(t.slice(last, pos));
    for (let j = 0; j < m.length; j++) if (/\S/.test(m[j])) { if (at[j] !== undefined) map[i] = o + bare(r.slice(0, at[j])).length; i++; }
    o += bare(r).length; last = pos + m.length;
    return r;
  });
  copy(t.slice(last));
  return out;
}

/* pinyin-pro's array form has one item per Han character and one per run of anything else. */
function mapPinyin(t, out, items, map) {
  const src = bare(t), m = [];
  let i = 0, o = 0;
  for (const it of items.map(bare)) {
    if (reHan.test(src[i] || '')) m[i++] = o;
    else for (let j = 0; j < it.length; j++) m[i++] = o + j;
    o += it.length;
  }
  if (i === src.length && items.map(bare).join('') === bare(out)) m.forEach((x, n) => map[n] = x);
}

/* deps = { tokenizer, pinyin }. Sets deps-missing names on `missing` and returns null when a needed dep is absent.
   `maps`, when given, receives one alignment map per step that changed the text. */
function romanizeText(t, han, tone, deps, missing, maps) {
  const step = () => { const m = []; if (maps) maps.push(m); return m; };
  if (reHangul.test(t)) t = replaceMapped(t, /[가-힣]+/g, korean, step());
  if (reKana.test(t) || (reHan.test(t) && han === 'ja')) {
    if (!deps.tokenizer) { missing.add('tokenizer'); return null; }
    return japanese(deps.tokenizer, t, maps && step());
  }
  if (reHan.test(t)) {
    if (!deps.pinyin) { missing.add('pinyin'); return null; }
    const o = { toneType: tone, nonZh: 'consecutive' };
    const out = deps.pinyin(t, o).replace(/ {2,}/g, ' ').replace(/ +([，。！？、；：,.!?;:])/g, '$1');
    if (maps) mapPinyin(t, out, deps.pinyin(t, { ...o, type: 'array' }), step());
    return out;
  }
  return t;
}

/* Take the word tags out of a line: { text, stamps: [{ tag, n (non-space characters before it), end (closes a word) }] }. */
function splitWordTimes(body) {
  const stamps = [];
  let text = '', last = 0;
  for (const m of body.matchAll(reWordTime)) {
    text += body.slice(last, m.index); last = m.index + m[0].length;
    const next = body.slice(last).replace(reWordTime, '');
    stamps.push({ tag: m[0], n: bare(text).length, end: /\S$/.test(text) && !/^\S/.test(next) });
  }
  text += body.slice(last);
  return { text: stamps.length ? text.replace(/ {2,}/g, ' ').trim() : text, stamps };
}

/* Put the tags back into the romanized line. Tags where the output can't be split are dropped; so are tags inside a word unless `syllable`. */
function joinWordTimes(out, stamps, total, maps, syllable) {
  const pos = []; // index in `out` of each non-space character
  for (let i = 0; i < out.length; i++) if (/\S/.test(out[i])) pos.push(i);
  let res = '', last = 0;
  for (const { tag, n, end } of stamps) {
    let k = n;
    for (const m of maps) if (k !== undefined) k = m[k];
    if (n === 0) k = 0;
    if (n === total) k = pos.length;
    if (k === undefined) continue;
    const inside = k > 0 && k < pos.length && pos[k] === pos[k - 1] + 1 && out[pos[k - 1]] !== '-'; // oh-|oh is two sung words
    if (inside && !syllable) continue;
    const at = k > 0 && (end || k === pos.length) ? pos[k - 1] + 1 : k < pos.length ? pos[k] : out.length;
    if (at < last) continue;
    res += out.slice(last, at) + tag; last = at;
  }
  return res + out.slice(last);
}

/* opts = { han: 'auto'|'zh'|'ja', tone: 'symbol'|'num'|'none', ts, cap, both,
            word: 'word'|'syllable'|'off' (where to keep <mm:ss.xx> tags; ts: false drops them too) }
   returns { text, missing: Set<'tokenizer'|'pinyin'> } */
function convert(text, opts, deps) {
  const missing = new Set();
  // opts.fix: one "original=replacement" per line, applied before romanizing (for readings the dictionary gets wrong)
  const fixes = realKanji(opts.fix || '').split(/\r?\n/).map(l => l.split('=')).filter(p => p.length === 2 && p[0]);
  let han = opts.han || 'auto';
  if (han === 'auto') han = reKana.test(text) ? 'ja' : 'zh';
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^﻿/, '');
    let m, tags = '', body = line, pre = '', post = '';
    if ((m = line.match(reTime))) { tags = m[1]; body = m[2].trim(); }
    else if ((m = line.match(reMeta))) { pre = m[1]; body = m[2]; post = m[3]; }
    const { text: plainBody, stamps } = splitWordTimes(realKanji(body));
    const maps = stamps.length && opts.ts !== false && opts.word !== 'off' ? [] : null;
    const total = bare(plainBody).length;
    body = plainBody;
    for (const [a, b] of fixes) if (body.includes(a)) {
      const m = [];
      body = replaceMapped(body, new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), () => b, m);
      if (maps) maps.push(m);
    }
    let r = body.trim() ? romanizeText(body, han, opts.tone || 'symbol', deps, missing, maps) : body;
    const failed = r === null;
    if (failed) r = '…';
    if (opts.cap && r) r = r.replace(/[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/, c => c.toUpperCase());
    const same = r === body;
    if (maps && !failed) r = joinWordTimes(r, stamps, total, maps, opts.word === 'syllable');
    const rom = (opts.ts !== false ? tags : '') + pre + r + post;
    if (opts.both && body.trim() && !same) lines.push(line, rom, '');
    else lines.push(rom);
  }
  return { text: lines.join('\n'), missing };
}

return { kana2romaji, korean, japanese, convert };
});
