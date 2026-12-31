/* TTML lyrics (Apple Music style, AMLL TTML DB) -> LRC. Public domain (Unlicense). Browser global `Ttml` / Node module.
   All timings are read from the file; a line without word timings stays line-synced. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lrcsync.js'));
  else root.Ttml = factory(root.LrcSync);
})(typeof self !== 'undefined' ? self : this, function (LrcSync) {

/* ---------- XML ----------
   Elements become { name, attr, kids } with namespace prefixes removed; text becomes a string. */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, hex, dec, name) => {
  if (name) return Object.prototype.hasOwnProperty.call(ENT, name) ? ENT[name] : m;
  const n = hex ? parseInt(hex, 16) : +dec;
  return n <= 0x10ffff ? String.fromCodePoint(n) : m;
});
const local = s => s.slice(s.indexOf(':') + 1);
const reTag = /<!--[^]*?-->|<\?[^]*?\?>|<!\[CDATA\[([^]*?)\]\]>|<!DOCTYPE[^>[]*>|<(\/?)([^\s<>\/=]+)((?:\s+[^\s<>\/=]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/gy;

function parseXml(text) {
  const root = { name: '', attr: {}, kids: [] }, stack = [root];
  const fail = (msg, at) => { throw new Error(`Line ${text.slice(0, at).split('\n').length}: ${msg}`); };
  let pos = 0;
  while (pos < text.length) {
    const top = stack[stack.length - 1], lt = text.indexOf('<', pos);
    if (lt !== pos) { top.kids.push(decode(text.slice(pos, lt < 0 ? text.length : lt))); if (lt < 0) break; }
    reTag.lastIndex = lt;
    const m = reTag.exec(text);
    if (!m) fail('this tag is not valid XML', lt);
    pos = reTag.lastIndex;
    if (m[1] !== undefined) top.kids.push(m[1]);
    if (!m[3]) continue;
    const name = local(m[3]);
    if (m[2]) { if (stack.length < 2 || top.name !== name) fail(`unexpected </${m[3]}>`, lt); stack.pop(); continue; }
    const el = { name, attr: {}, kids: [] };
    for (const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) if (!/^xmlns(:|$)/.test(a[1])) el.attr[local(a[1])] = decode(a[2] !== undefined ? a[2] : a[3]);
    top.kids.push(el);
    if (!m[5]) stack.push(el);
  }
  if (stack.length > 1) fail(`<${stack[stack.length - 1].name}> is never closed, so the file may be cut off`, text.length);
  return root;
}
const find = (el, name) => el.kids.flatMap(k => typeof k === 'string' ? [] : k.name === name ? [k, ...find(k, name)] : find(k, name)); // at any depth
const textOf = el => typeof el === 'string' ? el : el.name === 'br' ? ' ' : el.kids.map(textOf).join('');

/* ---------- TTML ---------- */
const detect = text => /^\s*(?:<\?xml[^>]*>\s*|<!--[^]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<(?:[\w-]+:)?tt[\s>]/.test(text.replace(/^\ufeff/, ''));
const LEFT_OUT = /^x-(translation|roman|romanization|transliteration)$/;
const squash = s => s.replace(/\s+/g, ' ');

/* Returns { lrc, notes }, like Lyricsfile.toLrc. Throws an Error with a readable message on a bad file. */
function toLrc(text) {
  const tt = find(parseXml(text.replace(/^\ufeff/, '')), 'tt')[0];
  if (!tt) throw new Error('This is not a TTML file.');
  const fps = +tt.attr.frameRate || 30, ticks = +tt.attr.tickRate || 1;
  const ms = s => { // 9.5, 1:02.5, 01:02:03.5, 01:02:03:12 (frames), 5s, 500ms, 2m, 1h, 12f, 100t
    if (s === undefined) return null;
    let m = /^\s*(?:(?:(\d+):)?(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(s);
    if (m) return Math.round(((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + +m[3]) * 1000);
    if ((m = /^\s*(\d+):(\d+):(\d+):(\d+)\s*$/.exec(s))) return Math.round((+m[1] * 3600 + +m[2] * 60 + +m[3] + m[4] / fps) * 1000);
    if ((m = /^\s*(\d+(?:\.\d+)?)(h|ms|m|s|f|t)\s*$/.exec(s))) return Math.round(m[1] * { h: 3600000, m: 60000, s: 1000, ms: 1, f: 1000 / fps, t: 1000 / ticks }[m[2]]);
    throw new Error(`"${s}" is not a time this page understands.`);
  };
  const span = el => { const start = ms(el.attr.begin), dur = ms(el.attr.dur), end = ms(el.attr.end); return { start, end: end === null && start !== null && dur !== null ? start + dur : end }; };

  const notes = [], head = [], body = find(tt, 'body')[0], ps = body ? find(body, 'p') : [];
  const meta = key => find(tt, 'meta').filter(m => m.attr.key === key && m.attr.value).map(m => squash(m.attr.value).trim());
  const title = meta('musicName')[0] || squash(find(find(tt, 'head')[0] || tt, 'title').map(textOf)[0] || '').trim();
  if (title) head.push(`[ti:${title}]`);
  if (meta('artists').length) head.push(`[ar:${meta('artists').join('/')}]`);
  if (meta('album').length) head.push(`[al:${meta('album')[0]}]`);
  const length = body && ms(body.attr.dur);
  if (length) head.push(`[length:${LrcSync.fmt(length).split('.')[0]}]`);

  // Space between two spans separates words, but in an indented file a line break there may only be layout.
  // It is layout if the file marks its spaces some other way: inside the spans, or as plain spaces between them.
  const marked = ps.some(p => find(p, 'span').some((s, _, all) => s.attr.begin !== undefined && !s.kids.some(k => k.name) && /\S\s+$|^\s+\S/.test(textOf(s)))
    || [p, ...find(p, 'span')].some(el => el.kids.some(k => typeof k === 'string' && /^[^\S\n\r]+$/.test(k))));

  let leftOut = false, gaps = false, apart = 0;
  /* Timed words of a line; background vocals go to their own groups in `bg`. */
  function collect(el, words, bg) {
    const add = s => { if (words.length) words[words.length - 1].text += s; else words.lead = (words.lead || '') + s; };
    for (const k of el.kids) {
      if (typeof k === 'string') { if (k.trim()) add(squash(k)); else if (!(marked && /[\n\r]/.test(k))) add(' '); continue; }
      if (k.name === 'br') { add(' '); continue; }
      if (k.name !== 'span') continue;
      const role = k.attr.role || '';
      if (LEFT_OUT.test(role)) { leftOut = true; continue; }
      if (role === 'x-bg') { const g = []; collect(k, g, bg); finish(g, span(k)); if (g.length) bg.push(g); add(' '); continue; }
      if (k.attr.ruby === 'container') { // kanji with its reading above: keep the kanji, timed by its reading
        const parts = find(k, 'span'), t = [k, ...parts].map(span).filter(x => x.start !== null);
        const base = parts.filter(x => x.attr.ruby === 'base').map(textOf).join('');
        if (t.length) words.push({ text: base, start: Math.min(...t.map(x => x.start)), end: Math.max(...t.map(x => x.end || 0)) || null }); else add(base);
        continue;
      }
      const t = span(k);
      if (t.start === null || find(k, 'span').some(s => s.attr.begin !== undefined)) collectInto(k, words, bg, add);
      else if (textOf(k).trim()) words.push({ text: squash(textOf(k)), ...t });
      else add(' '); // a timed pause
    }
  }
  function collectInto(k, words, bg, add) { const g = []; collect(k, g, bg); if (g.lead) add(g.lead); words.push(...g); }
  function finish(words, t) { // text before the first timed word belongs to it; a group with only its own time is one word
    const lead = words.lead || '';
    if (words.length) words[0].text = lead.replace(/^\s+/, '') + words[0].text;
    else if (lead.trim() && t.start !== null) words.push({ text: lead.trim(), ...t });
  }

  const rows = [];
  let untimed = 0;
  for (const p of ps) {
    const words = [], bg = [], t = span(p);
    collect(p, words, bg);
    const whole = squash((words.lead || '') + words.map(w => w.text).join('')).trim();
    const own = words.length > 0; // the line has word timings
    if (own) finish(words, t);
    if ((!own || tt.attr.timing === 'Line') && whole) {
      const start = t.start !== null ? t.start : own ? words[0].start : null;
      if (start === null) untimed++;
      rows.push({ start, out: (start === null ? '' : `[${LrcSync.fmt(start)}]`) + whole });
      words.length = 0;
    }
    // LRC has one voice at a time: background vocals fit into the line where nothing else is sung, otherwise they get their own line
    const groups = words.length ? [words] : [];
    for (const g of bg) {
      const from = g[0].start, to = g[g.length - 1].end || from, end = (w, i) => w.end !== null ? w.end : words[i + 1] ? words[i + 1].start : w.start + 1;
      const free = words.length && words.every((w, i) => end(w, i) <= from || w.start >= to);
      if (!free) { groups.push(g); if (whole) apart++; continue; }
      let at = words.findIndex(w => w.start >= to); if (at < 0) at = words.length;
      if (at) words[at - 1].text += ' ';
      if (at < words.length) g[g.length - 1].text += ' ';
      words.splice(at, 0, ...g);
    }
    for (const g of groups) {
      const main = g === words, last = g[g.length - 1], start = main && t.start !== null ? Math.min(t.start, g[0].start) : g[0].start;
      if (g.some((w, i) => g[i + 1] && w.end !== null && w.end < g[i + 1].start - 9)) gaps = true;
      const line = squash(g.map(w => `<${LrcSync.fmt(w.start)}>${w.text}`).join('')).trimEnd();
      rows.push({ start, out: `[${LrcSync.fmt(start)}]${line}` + (last.end !== null && last.end >= last.start ? `<${LrcSync.fmt(last.end)}>` : '') });
    }
  }
  if (!rows.length) throw new Error('This TTML file has no lyrics in it.');
  if (!untimed) rows.sort((a, b) => a.start - b.start);
  else notes.push(untimed === rows.length ? 'this file has no timings, only plain lyrics' : `${untimed} line(s) have no timing`);
  if (leftOut) notes.push('translations and romanizations in the file were left out');
  if (apart) notes.push(`${apart} background vocal(s) sung over the main line were put on their own line`);
  if (gaps) notes.push('pauses between words were dropped (each word runs until the next)');
  return { lrc: head.concat(rows.map(r => r.out)).join('\n') + '\n', notes };
}

return { detect, toLrc, name: 'TTML' };
});
