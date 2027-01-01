/* LRC document model for the word timing editor. Public domain (Unlicense). Browser global `LrcEdit` / Node module.
   Lines that were not changed are saved exactly as they were read, and a line without word tags never gets any. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lrcsync.js'));
  else root.LrcEdit = factory(root.LrcSync);
})(typeof self !== 'undefined' ? self : this, function (LrcSync) {

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const key = L => [L.start, L.plain || L.open ? '' : L.end, ...L.words.map(w => [w.t, w.end])].join();

/* Returns { rows, eol, off, blanks, lines }; plain data, so it can be copied with JSON.
   lines: [{ row, start, end, words: [{ t, text, end? }], plain?, open? }] sorted by start, times in ms with [offset:] applied.
   plain: no word tags, the whole line is one "word". open: no closing tag. In both cases `end` is only a guess for display. */
function open(text) {
  const off = LrcSync.readOffset(text), rows = text.split(/\r?\n/), blanks = [], lines = [];
  rows.forEach((raw, row) => LrcSync.parse(raw).forEach(p => {
    const start = p.t - off;
    if (!p.text) { blanks.push(start); return; }
    if (!p.words) { lines.push({ row, start, plain: true, words: [{ t: start, text: p.text }] }); return; }
    const words = p.words.map(w => ({ t: w.t - off, text: w.text, ...(w.end !== undefined && { end: w.end - off }) }));
    if (words.length > 1 && !words[words.length - 1].text.trim()) lines.push({ row, start, end: words.pop().t, words });
    else lines.push({ row, start, open: true, words });
  }));
  lines.sort((a, b) => a.start - b.start);
  const doc = { rows, eol: /\r\n/.test(text) ? '\r\n' : '\n', off, blanks: blanks.sort((a, b) => a - b), lines };
  settle(doc);
  for (const L of lines) L.was = key(L);
  return doc;
}

/* When the next line (or empty timed line) starts, or null after the last one. */
function next(doc, l) {
  const t = [doc.blanks.find(b => b > doc.lines[l].start), doc.lines[l + 1] && doc.lines[l + 1].start].filter(x => x !== undefined);
  return t.length ? Math.min(...t) : null;
}
function settle(doc) {
  doc.lines.forEach((L, l) => {
    if (!L.plain && !L.open) return;
    const n = next(doc, l), last = L.words[L.words.length - 1].t;
    L.end = Math.max(n === null ? last + 4000 : n, last + 100);
  });
}

/* Start of word w; w === words.length is the end of the line. */
const at = (doc, l, w) => w < doc.lines[l].words.length ? doc.lines[l].words[w].t : doc.lines[l].end;

/* When word w stops: its own end if it is followed by a pause, else the next word's start (or the line end). */
const endOf = (doc, l, w) => pause(doc.lines[l], w) ? doc.lines[l].words[w].end : at(doc, l, w + 1);

/* Move where word w stops, kept after its start and no later than the next word. At the next word there is no pause.
   The last word stops where the line ends. */
function setEnd(doc, l, w, t, max) {
  const L = doc.lines[l], W = L.words;
  if (L.plain || w >= W.length) return;
  if (w === W.length - 1) { delete W[w].end; return setT(doc, l, W.length, t, max); }
  const next = W[w + 1].t;
  t = Math.round(clamp(t, W[w].t + 10, next) / 10) * 10;
  if (t < next) W[w].end = t; else delete W[w].end;
}

/* Move a word start (or the line end) to t, kept between its neighbours. `max` is the end of the song. */
function setT(doc, l, w, t, max) {
  const L = doc.lines[l], W = L.words, before = doc.lines[l - 1], after = doc.lines[l + 1];
  if (w === W.length && L.plain) return;
  const lo = w ? W[w - 1].t + 10 : before ? Math.min(before.start, L.start) : 0;
  let hi = max;
  if (w < W.length) {
    if (w + 1 < W.length || !(L.plain || L.open)) hi = at(doc, l, w + 1) - 10;
    else { const n = next(doc, l); if (n !== null) hi = Math.max(n - 10, W[w].t); }
    if (!w && after) hi = Math.min(hi, Math.max(after.start, W[0].t));
  }
  t = Math.round(clamp(t, lo, hi) / 10) * 10;
  if (w === W.length) { L.end = t; delete L.open; }
  else { if (!w && (L.start === W[0].t || L.start > t)) L.start = t; W[w].t = t; }
  settle(doc);
}

/* How many taps re-time line l: one per word and one for the end; only the start for a line without word tags. */
const taps = (doc, l) => doc.lines[l].plain ? 1 : doc.lines[l].words.length + 1;
function retime(doc, l, times) {
  const L = doc.lines[l];
  L.words.forEach((w, i) => { if (w.end !== undefined) w.end += times[i] - w.t; w.t = times[i]; }); // a re-tapped word keeps its length
  L.start = times[0];
  if (!L.plain) { L.end = times[L.words.length]; delete L.open; }
  settle(doc);
}

/* A word's own end is written only while it still falls between its start and the next word (or the line end). */
function pause(L, i) {
  const w = L.words[i], next = i + 1 < L.words.length ? L.words[i + 1].t : L.open ? Infinity : L.end;
  return w.end !== undefined && w.end >= w.t && w.end < next;
}

function save(doc) {
  const f = t => LrcSync.fmt(t + doc.off), byRow = {};
  for (const L of doc.lines) (byRow[L.row] = byRow[L.row] || []).push(L);
  return doc.rows.map((raw, r) => {
    const ls = byRow[r];
    if (!ls || ls.every(L => key(L) === L.was)) return raw;
    // a row with several timestamps becomes one row for each, because their timings now differ
    return ls.map(L => `[${f(L.start)}]` + (L.plain ? L.words[0].text
      : L.words.map((w, i) => `<${f(w.t)}>${w.text}` + (pause(L, i) ? `<${f(w.end)}>` : '')).join('').trimEnd() + (L.open ? '' : `<${f(L.end)}>`))).join(doc.eol);
  }).join(doc.eol);
}

return { open, save, at, endOf, setT, setEnd, taps, retime };
});
