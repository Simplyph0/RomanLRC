/* Lyricsfile 1.0 (YAML) -> LRC. Public domain (Unlicense). Browser global `Lyricsfile` / Node module.
   Format: https://github.com/tranxuanthang/lyricsfile */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./lrcsync.js'));
  else root.Lyricsfile = factory(root.LrcSync);
})(typeof self !== 'undefined' ? self : this, function (LrcSync) {

/* ---------- YAML ----------
   The part of YAML the spec allows: mappings, sequences and scalars in any style. Tags, anchors and aliases are errors.
   Unquoted scalars stay strings ("1.0", "007", "true"), except null/~/empty, so titles that look like numbers survive. */
const ESC = { 0: '\0', a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r', e: '\x1b', N: '\x85', _: '\xa0', L: '\u2028', P: '\u2029' };
const plainValue = s => /^(~|null|Null|NULL|)$/.test(s) ? null : s;
// line breaks inside quoted and plain scalars: one becomes a space, n+1 become n newlines
const fold = s => s.replace(/[ \t]*\n[ \t]*(?:\n[ \t]*)*/g, m => '\n'.repeat(m.split('\n').length - 2) || ' ');

/* Quoted scalars and [..] {..} collections, from s[pos]. Returns [value, end], or null when the text ends too early. */
function inline(s, pos, fail) {
  const ws = () => {
    for (; pos < s.length; pos++) {
      if (s[pos] === '#' && /\s/.test(s[pos - 1])) while (pos + 1 < s.length && s[pos + 1] !== '\n') pos++;
      else if (!/\s/.test(s[pos])) return;
    }
  };
  function value(key) {
    const c = s[pos];
    if (c === "'") {
      const m = /^'((?:[^']|'')*)'(?!')/.exec(s.slice(pos));
      if (!m) return;
      pos += m[0].length;
      return fold(m[1]).replace(/''/g, "'");
    }
    if (c === '"') {
      const m = /^"((?:[^"\\]|\\[^])*)"/.exec(s.slice(pos));
      if (!m) return;
      pos += m[0].length;
      return m[1].split(/(\\(?:x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8}|\n[ \t]*|[^]))/).map((p, i) => {
        if (i % 2 === 0) return fold(p);
        if (p[1] === '\n') return '';
        if (p.length > 2) return String.fromCodePoint(parseInt(p.slice(2), 16));
        return p[1] in ESC ? ESC[p[1]] : /[ "\/\\\t]/.test(p[1]) ? p[1] : fail(`unknown escape ${p}`);
      }).join('');
    }
    if (c === '[' || c === '{') {
      const list = c === '[', out = list ? [] : {};
      pos++;
      for (;;) {
        ws();
        if (pos >= s.length) return;
        if (s[pos] === (list ? ']' : '}')) { pos++; return out; }
        const k = value(!list);
        if (k === undefined) return;
        ws();
        if (list) out.push(k);
        else {
          let v = null;
          if (s[pos] === ':') { pos++; ws(); if (pos >= s.length) return; v = /[,}]/.test(s[pos]) ? null : value(); if (v === undefined) return; ws(); }
          set(out, String(k), v, fail);
        }
        if (pos >= s.length) return;
        if (s[pos] === ',') pos++;
        else if (s[pos] !== (list ? ']' : '}')) fail('expected a comma or closing bracket');
      }
    }
    if (/[&*!]/.test(c)) fail('tags, anchors and aliases are not supported');
    const m = (key ? /^(?:[^,\[\]{}:]|:(?=[^\s,\[\]{}]))+/ : /^[^,\[\]{}]+/).exec(s.slice(pos));
    if (!m) fail(`unexpected "${c}"`);
    pos += m[0].length;
    return plainValue(fold(m[0].replace(/\s#[^\n]*/g, '').trim()));
  }
  const v = value();
  return v === undefined ? null : [v, pos];
}
function set(obj, k, v, fail) {
  if (Object.prototype.hasOwnProperty.call(obj, k)) fail(`duplicate key "${k}"`);
  Object.defineProperty(obj, k, { value: v, enumerable: true, configurable: true, writable: true }); // safe for "__proto__"
}

const reKey = /^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^\s"'#\[\]{},&*!|>%@`](?:[^:#]|:(?=\S)|(?<=\S)#)*?)\s*:(?:\s+(.*))?$/;
const indentOf = l => /^ */.exec(l)[0].length;
const blank = l => /^\s*$/.test(l), skip = l => /^\s*(#.*)?$/.test(l);

function parseYaml(text) {
  const L = text.replace(/^\ufeff/, '').split(/\r\n|\r|\n/);
  let i = 0;
  const fail = msg => { throw new Error(`Line ${Math.min(i + 1, L.length)}: ${msg}`); };
  const peek = () => { while (i < L.length && skip(L[i])) i++; if (i >= L.length || /^\.\.\.(\s|$)/.test(L[i])) return null; if (/^ *\t/.test(L[i])) fail('tabs cannot be used for indentation'); return indentOf(L[i]); };
  const isItem = n => /^-(\s|$)/.test(L[i].slice(n));

  function node(parent, depth) {
    const n = peek();
    if (n === null || n <= parent) return null;
    if (depth > 50) fail('nested too deeply');
    if (isItem(n)) return seq(n, depth);
    if (reKey.test(L[i].slice(n))) return map(n, depth);
    return scalar(L[i].slice(n), parent);
  }
  function seq(n, depth) {
    const out = [];
    while (peek() === n && isItem(n)) {
      const l = L[i];
      if (skip(l.slice(n + 1))) { i++; out.push(node(n, depth + 1)); }
      else { L[i] = ' '.repeat(n + 1) + l.slice(n + 1); out.push(node(n, depth + 1)); }
    }
    if (peek() > n) fail('unexpected indentation');
    return out;
  }
  function map(n, depth) {
    const out = {};
    while (peek() === n && !isItem(n)) {
      const m = reKey.exec(L[i].slice(n));
      if (!m) fail('expected "key: value"');
      const key = /^["']/.test(m[1]) ? inline(m[1], 0, fail)[0] : m[1];
      if (Object.prototype.hasOwnProperty.call(out, key)) fail(`duplicate key "${key}"`);
      let v;
      if (m[2] === undefined || skip(m[2])) {
        i++;
        v = peek() === n && isItem(n) ? seq(n, depth + 1) : node(n, depth + 1);
      } else v = scalar(m[2], n);
      set(out, key, v, fail);
    }
    if (peek() > n) fail('unexpected indentation');
    return out;
  }
  /* A value starting with `s` on the current line; it may continue on lines indented deeper than `parent`. */
  function scalar(s, parent) {
    const more = () => i + 1 < L.length && (blank(L[i + 1]) || indentOf(L[i + 1]) > parent);
    const h = /^([|>])(?:([+-])([1-9])?|([1-9])([+-])?)?\s*(?:\s#.*)?$/.exec(s);
    if (h) return block(h[1], h[2] || h[5], +(h[3] || h[4] || 0), parent);
    if (/^["'\[{]/.test(s)) {
      let r;
      while (!(r = inline(s, 0, fail))) { if (!more()) fail('a quote or bracket is never closed'); s += '\n' + L[++i]; }
      if (!/^\s*(\s#.*)?$/.test(s.slice(r[1]))) fail('unexpected text after the value');
      i++;
      return r[0];
    }
    if (/^[&*!]/.test(s)) fail('tags, anchors and aliases are not supported');
    if (/^[|>%@`]/.test(s)) fail(`a value cannot start with "${s[0]}" unless it is quoted`);
    const strip = x => x.replace(/(^|\s)#.*$/, '');
    let out = strip(s);
    if (/:(\s|$)/.test(out)) fail('a value containing ": " must be quoted');
    if (out === s) while (more()) {
      const x = L[i + 1];
      if (/^\s*#/.test(x)) break;
      if (/:(\s|$)/.test(strip(x))) { i++; fail('unexpected "key: value" inside a value'); }
      i++; out += '\n' + strip(x);
      if (strip(x) !== x) break;
    }
    i++;
    return plainValue(fold(out.trim()));
  }
  function block(style, chomp, digit, parent) {
    const rows = [];
    let n = digit ? Math.max(parent, 0) + digit : 0;
    for (i++; i < L.length; i++) {
      const l = L[i];
      if (!n && !blank(l)) { if (indentOf(l) <= parent) break; n = indentOf(l); }
      if (n && !blank(l) && indentOf(l) < n) break;
      rows.push(n ? l.slice(n) : '');
    }
    let tail = 0;
    while (rows.length && !rows[rows.length - 1].trim()) { rows.pop(); tail++; }
    if (i === L.length && tail) tail--; // the final line break is not an extra empty row
    let out = '';
    rows.forEach((r, j) => {
      if (j === 0) { out = r; return; }
      const p = rows[j - 1];
      if (style === '|' || /^[ \t]/.test(r)) out += '\n' + r;
      else if (!r) out += '\n';
      else if (!p) { let k = j - 1; while (k >= 0 && !rows[k]) k--; out += (k < 0 || /^[ \t]/.test(rows[k]) ? '\n' : '') + r; }
      else out += (/^[ \t]/.test(p) ? '\n' : ' ') + r;
    });
    if (chomp === '-') return out;
    return out + (rows.length ? '\n' : '') + (chomp === '+' ? '\n'.repeat(tail) : '');
  }

  while (i < L.length && skip(L[i])) i++;
  if (/^---(\s|$)/.test(L[i] || '')) L[i] = '   ' + L[i].slice(3);
  const out = node(-1, 0);
  if (peek() !== null) fail(/^---/.test(L[i]) ? 'only one YAML document is allowed' : 'unexpected content');
  return out;
}

/* ---------- Lyricsfile ---------- */
const detect = text => /^(["']?)version\1\s*:/m.test(text) && /^(["']?)(metadata|lines|plain)\1\s*:/m.test(text);
const oneLine = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ');

/* Returns { lrc, notes }: notes are things worth telling the user. Throws an Error with a readable message on a bad file. */
function toLrc(text) {
  const doc = parseYaml(text), notes = [], isMap = x => x && typeof x === 'object' && !Array.isArray(x);
  if (!isMap(doc)) throw new Error('This is not a Lyricsfile.');
  if (!['1.0', '1'].includes(doc.version)) throw new Error(`Lyricsfile version ${doc.version || '(missing)'} is not supported, only 1.0.`);
  const ms = (o, k, where, need) => {
    if (o[k] == null && !need) return null;
    if (!/^\+?\d+$/.test(o[k])) throw new Error(`${where}: ${k} should be a whole number of milliseconds, 0 or more.`);
    return +o[k];
  };
  const list = (x, name) => { if (x == null) return []; if (!Array.isArray(x)) throw new Error(`${name} should be a list.`); return x; };
  const meta = isMap(doc.metadata) ? doc.metadata : {}, head = [];
  for (const [tag, k] of [['ti', 'title'], ['ar', 'artist'], ['al', 'album']]) if (meta[k]) head.push(`[${tag}:${oneLine(meta[k])}]`);
  const dur = ms(meta, 'duration_ms', 'metadata');
  if (dur) head.push(`[length:${LrcSync.fmt(dur).split('.')[0]}]`);
  if (meta.offset_ms && +meta.offset_ms) notes.push('offset_ms was ignored: the format does not define its direction yet');

  let gaps = false, differs = 0;
  const rows = list(doc.lines, 'lines').map((l, i) => {
    const where = `Lyric line ${i + 1}`;
    if (!isMap(l)) throw new Error(`${where} is not valid.`);
    const start = ms(l, 'start_ms', where, true), end = ms(l, 'end_ms', where);
    const words = list(l.words, `${where}: words`).map((w, j) => {
      const at = `${where}, word ${j + 1}`;
      if (!isMap(w)) throw new Error(`${at} is not valid.`);
      return { text: oneLine(w.text), start: ms(w, 'start_ms', at, true), end: ms(w, 'end_ms', at) };
    });
    const stamp = `[${LrcSync.fmt(start)}]`;
    if (!words.length) return { start, out: stamp + oneLine(l.text).trim() };
    if (words.map(w => w.text).join('').trim() !== oneLine(l.text).trim()) differs++;
    if (words.some((w, j) => j + 1 < words.length && w.end !== null && w.end < words[j + 1].start)) gaps = true;
    const last = words[words.length - 1], stop = last.end !== null ? last.end : end;
    const body = words.map(w => `<${LrcSync.fmt(w.start)}>${w.text}`).join('').trimEnd();
    return { start, out: stamp + body + (stop !== null && stop >= last.start ? `<${LrcSync.fmt(stop)}>` : '') };
  }).sort((a, b) => a.start - b.start);

  if (differs) notes.push(`${differs} line(s) have words that don't match the line text; the words were used`);
  if (gaps) notes.push('pauses between words were dropped (each word runs until the next)');
  let body = rows.map(r => r.out);
  if (!rows.length) {
    if (typeof doc.plain === 'string' && doc.plain.trim()) { body = doc.plain.trimEnd().split('\n'); notes.push('this file has no timings, only plain lyrics'); }
    else if (meta.instrumental === 'true') notes.push('this track is marked as instrumental');
    else throw new Error('This Lyricsfile has no lyrics in it.');
  }
  return { lrc: head.concat(body).join('\n') + '\n', notes };
}

return { detect, toLrc, parseYaml, name: 'Lyricsfile' };
});
