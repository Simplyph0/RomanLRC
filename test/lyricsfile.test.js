const test = require('node:test');
const assert = require('node:assert');
const L = require('../lyricsfile.js');
const R = require('../romanize.js');
const Y = L.parseYaml;

const head = "version: '1.0'\nmetadata:\n  title: 'Small Hours'\n  artist: Example Artist\n";
const words = head + `  album: Demo
  duration_ms: 185400
lines:
  - text: 'Stay until morning'
    start_ms: 4200
    end_ms: 6800
    words:
      - text: 'Stay '
        start_ms: 4200
      - text: 'until '
        start_ms: 4804
      - text: morning
        start_ms: 5756
`;

test('word-synced Lyricsfile becomes enhanced LRC', () => {
  const r = L.toLrc(words);
  assert.equal(r.lrc, '[ti:Small Hours]\n[ar:Example Artist]\n[al:Demo]\n[length:03:05]\n'
    + '[00:04.20]<00:04.20>Stay <00:04.80>until <00:05.76>morning<00:06.80>\n');
  assert.deepEqual(r.notes, []);
});
test('line-synced lines get no word tags; lines are sorted; list items may be unindented; CRLF', () => {
  const r = L.toLrc((head + 'lines:\n- text: second\n  start_ms: 12500\n- text: first\n  start_ms: 10000\n').replace(/\n/g, '\r\n'));
  assert.equal(r.lrc.split('\n').slice(2).join('\n'), '[00:10.00]first\n[00:12.50]second\n');
});
test('the last word end wins over the line end; pauses are kept and mismatched text is reported', () => {
  const r = L.toLrc(head + "lines:\n- text: a c\n  start_ms: 0\n  end_ms: 900\n  words:\n  - {text: 'a ', start_ms: 0, end_ms: 100}\n  - {text: b, start_ms: 500, end_ms: 800}\n");
  assert.match(r.lrc, /<00:00\.00>a <00:00\.10><00:00\.50>b<00:00\.80>/);
  assert.equal(r.notes.length, 1);
});
test('plain-only and instrumental files', () => {
  const p = L.toLrc(head + 'plain: |\n  one\n\n  two\n');
  assert.equal(p.lrc.split('\n').slice(2).join('\n'), 'one\n\ntwo\n');
  assert.equal(p.notes.length, 1);
  assert.match(L.toLrc(head + '  instrumental: true\n').notes[0], /instrumental/);
});
test('bad files give readable errors', () => {
  assert.throws(() => L.toLrc(words.replace("'1.0'", "'2.0'")), /version 2\.0/);
  assert.throws(() => L.toLrc(words.replace('start_ms: 4804', 'start_ms: soon')), /Lyric line 1, word 2: start_ms/);
  assert.throws(() => L.toLrc(words.replace('start_ms: 4200\n    end', 'end')), /Lyric line 1: start_ms/);
  assert.throws(() => L.toLrc(head), /no lyrics/);
  assert.throws(() => L.toLrc(head + "lines:\n- text: 'oops\n"), /never closed/);
});
test('detect: Lyricsfile yes, LRC and ordinary text no', () => {
  assert.ok(L.detect(words));
  assert.ok(!L.detect('[ti:version: 1]\n[00:01.00]lines: a'));
  assert.ok(!L.detect('version: 2\nhello'));
});
test('converted lyrics go through the romanizer with their timings', () => {
  const y = head + "lines:\n- text: 사랑 해\n  start_ms: 1000\n  end_ms: 2000\n  words:\n  - text: '사랑 '\n    start_ms: 1000\n  - text: 해\n    start_ms: 1500\n";
  assert.match(R.convert(L.toLrc(y).lrc, {}, {}).text, /\[00:01\.00\]<00:01\.00>sarang <00:01\.50>hae<00:02\.00>/);
});
test('YAML scalars: quotes, escapes, comments, folding, block styles', () => {
  assert.deepEqual(Y(`a: 'it''s' # note\nb: "x\\ty \\u00e9 \\"q\\""\nc: don't # stop\nd: a#b http://x\ne: ~\nf:\n`),
    { a: "it's", b: 'x\ty é "q"', c: "don't", d: 'a#b http://x', e: null, f: null });
  assert.deepEqual(Y('a: long\n  text\n\n  here\nb: >-\n  one\n  two\n\n  three\nc: |+\n  x\n\nd: "p\n  q"\ne: |2\n    in\n'),
    { a: 'long text\nhere', b: 'one two\nthree', c: 'x\n\n', d: 'p q', e: '  in\n' });
  assert.deepEqual(Y('---\na: {b: [1, "2, 3"], c: }\nd: []\n...\n'), { a: { b: ['1', '2, 3'], c: null }, d: [] });
});
test('YAML: an escaped quote in a value that wraps onto the next line', () => {
  assert.deepEqual(Y("a: '''don''t\n  stop'\nb: 'x''\n  y'"), { a: "'don't stop", b: "x' y" });
});
test('YAML the format forbids is rejected', () => {
  for (const s of ['a: 1\na: 2', 'a: &x 1', 'a: *x', 'a: !!str 1', 'a: 1\n---\nb: 2', '{a: 1, a: 2}', 'a:\n\tb: 1', 'a: b: c', 'a: 1\n  b: 2']) assert.throws(() => Y(s), /Line \d+/, s);
});
