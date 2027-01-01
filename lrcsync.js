/* LRC timing helpers. Public domain (Unlicense). Browser global `LrcSync` / Node module. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LrcSync = factory();
})(typeof self !== 'undefined' ? self : this, function () {

const reTag = /([\[<])(\d+):(\d+(?:[.:]\d+)?)([\]>])/g;
const reOffset = /^\s*\[offset:\s*([+-]?\d+)\s*\]\s*$/i;

const toMs = (m, s) => Math.round((+m * 60 + parseFloat(s.replace(':', '.'))) * 1000);
function fmt(ms) {
  const cs = Math.max(0, Math.round(ms / 10));
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(cs / 6000))}:${p(Math.floor(cs % 6000 / 100))}.${p(cs % 100)}`;
}

/* [offset:N] per the LRC convention: positive N makes lyrics appear EARLIER. Returns ms or 0. */
function readOffset(text) {
  for (const l of text.split(/\r?\n/)) { const m = l.match(reOffset); if (m) return +m[1]; }
  return 0;
}

/* Split "<00:01.00>a <00:01.50>b" into [{ t, text }]; text before the first tag starts at lineT. A closing tag gives an empty last item.
   A word followed by a pause, "a <00:01.20><00:01.50>b", also gets `end`, the time it stops. */
function parseWords(body, lineT) {
  const out = [];
  let t = lineT, last = 0;
  for (const m of body.matchAll(/<(\d+):(\d+(?:[.:]\d+)?)>/g)) {
    const seg = body.slice(last, m.index), prev = out[out.length - 1];
    if (seg.trim()) out.push({ t, text: seg });
    else if (prev) { // nothing sung from t to this tag: the word before ended at t
      if (seg && !/\s$/.test(prev.text)) prev.text += ' ';
      if (prev.end === undefined) prev.end = t;
    }
    t = toMs(m[1], m[2]); last = m.index + m[0].length;
  }
  out.push({ t, text: body.slice(last) });
  out.forEach((w, i) => { if (out[i + 1] && w.end === out[i + 1].t) delete w.end; }); // no pause
  return out;
}

/* Parsed lines for playback: [{ t (ms, offset tag applied), text, words? }] sorted by time.
   words: [{ t, text, end? }], only on lines that have <mm:ss.xx> tags. */
function parse(text) {
  const off = readOffset(text), out = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^((?:\[\d+:\d+(?:[.:]\d+)?\])+)(.*)$/);
    if (!m) continue;
    const body = m[2].replace(/<\d+:\d+(?:[.:]\d+)?>/g, '').trim();
    const times = [...m[1].matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)].map(t => toMs(t[1], t[2]));
    const tag = m[2].match(/<(\d+):(\d+(?:[.:]\d+)?)>/);
    if (!tag) { for (const t of times) out.push({ t: t - off, text: body }); continue; }
    // word tags are written for one of the line's timestamps (the last one before them); repeats keep the same rhythm
    const first = toMs(tag[1], tag[2]), before = times.filter(t => t <= first);
    const base = before.length ? Math.max(...before) : Math.min(...times), words = parseWords(m[2], base);
    for (const t of times) out.push({ t: t - off, text: body, words: words.map(w => ({ t: w.t - base + t - off, text: w.text, ...(w.end !== undefined && { end: w.end - base + t - off }) })) });
  }
  return out.sort((a, b) => a.t - b.t);
}

/* shiftMs > 0 makes lyrics appear LATER. mode 'stamps' rewrites every timestamp;
   mode 'tag' leaves timestamps alone and writes/updates a single [offset:] line. */
function shift(text, shiftMs, mode) {
  if (mode === 'tag') {
    const cur = readOffset(text), tag = `[offset:${cur - shiftMs}]`;
    const lines = text.split(/\r?\n/);
    const i = lines.findIndex(l => reOffset.test(l));
    if (i >= 0) lines[i] = tag;
    else {
      let at = 0;
      while (at < lines.length && /^\[[A-Za-z#]+:.*\]\s*$/.test(lines[at])) at++;
      lines.splice(at, 0, tag);
    }
    return lines.join('\n');
  }
  return text.replace(reTag, (_, o, m, s, c) => o + fmt(toMs(m, s) + shiftMs) + c);
}

return { parse, shift, readOffset, fmt };
});
