/* Word-by-word LRC with square brackets, [00:01.00]a [00:01.50]word[00:02.00] (LDDC and others) -> <00:01.00> word tags.
   Public domain (Unlicense). Browser global `WordLrc` / Node module. Timestamps are copied as written; other lines are unchanged. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WordLrc = factory();
})(typeof self !== 'undefined' ? self : this, function () {

const reStamp = /\[(\d+):(\d+(?:[.:]\d+)?)\]/g;
const ms = (m, s) => Math.round((+m * 60 + parseFloat(s.replace(':', '.'))) * 1000);

/* { lead, start, words: [{ tag, t, text }], end } or null if the line has no word timing in square brackets. */
function read(raw) {
  const lead = /^\ufeff?\s*/.exec(raw)[0], body = raw.slice(lead.length), marks = [...body.matchAll(reStamp)];
  if (marks.length < 2 || marks[0].index || /<\d+:\d/.test(body)) return null;
  const segs = marks.map((m, i) => ({ tag: m[0].slice(1, -1), t: ms(m[1], m[2]), text: body.slice(m.index + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined) }));
  if (segs.some((s, i) => i && s.t < segs[i - 1].t)) return null;
  const first = segs.findIndex(s => s.text.trim());
  // [line][first word]: LDDC writes both when they differ. Further apart, or more of them, they are repeats: [00:10.00][00:50.00]text
  if (first < 0 || first > 1 || first === segs.length - 1 || first && segs[1].t - segs[0].t > 5000) return null;
  const words = []; let end = null, pause = false;
  for (const s of segs.slice(first)) {
    const last = words[words.length - 1];
    if (!s.text.trim()) { if (end === null) end = s; if (s.text) last.text += ' '; continue; } // the word before ends here
    if (end && s.t - end.t > 9) pause = true;
    if (last && /^\s/.test(s.text)) last.text += ' ';
    end = null; words.push({ tag: s.tag, text: s.text.trimStart() });
  }
  return { lead, start: segs[0].tag, words, end, pause, inner: words.length > 1 };
}

/* At least one line needs a timestamp between two words; [start]a whole line[end] alone is line timing. */
const detect = text => text.split(/\r?\n/).some(l => { const r = read(l); return !!r && r.inner; });

function toLrc(text) {
  let pause = false;
  const lrc = text.split(/(\r?\n)/).map((raw, i) => {
    const r = i % 2 ? null : read(raw);
    if (!r) return raw;
    pause = pause || r.pause;
    return `${r.lead}[${r.start}]` + r.words.map(w => `<${w.tag}>${w.text.replace(/\s+/g, ' ')}`).join('').trimEnd() + (r.end ? `<${r.end.tag}>` : '');
  }).join('');
  return { lrc, notes: pause ? ['pauses between words were dropped (each word runs until the next)'] : [] };
}

return { detect, toLrc, name: 'square-bracket word timing' };
});
