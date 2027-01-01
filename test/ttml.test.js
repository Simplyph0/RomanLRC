const test = require('node:test');
const assert = require('node:assert');
const T = require('../ttml.js');

const doc = (body, head = '', attr = 'itunes:timing="Word"') => `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" ${attr}><head><metadata>${head}</metadata></head><body><div>${body}</div></body></tt>`;
const s = (b, e, t) => `<span begin="${b}" end="${e}">${t}</span>`;
const lrc = (...a) => T.toLrc(doc(...a)).lrc;

test('detects TTML only', () => {
  assert.ok(T.detect('\ufeff<?xml version="1.0"?>\n<!-- x --><tt xmlns="a">'));
  assert.ok(T.detect('<tt:tt xmlns:tt="a">'));
  for (const x of ['[00:01.00]<00:01.00>a', '<html><tt>', '<title>x', 'version: "1.0"\nlines:', '']) assert.ok(!T.detect(x), x);
});
test('words, syllables and closing tag come from the file', () => {
  assert.equal(lrc(`<p begin="0:01.000" end="0:03.000">${s('0:01.000', '0:01.500', 'Hel')}${s('0:01.500', '0:02.000', 'lo')} ${s('0:02.000', '0:02.900', 'you')}</p>`),
    '[00:01.00]<00:01.00>Hel<00:01.50>lo <00:02.00>you<00:02.90>\n');
});
test('metadata, entities and length', () => {
  const r = T.toLrc(`<tt><head><metadata><amll:meta key="musicName" value="A &amp; B"/><amll:meta key="artists" value="X"/><amll:meta key='artists' value='Y'/><amll:meta key="album" value="Z"/></metadata></head><body dur="1:02:03.4"><p begin="1" end="2">I&#39;m &lt;3</p></body></tt>`);
  assert.equal(r.lrc, '[ti:A & B]\n[ar:X/Y]\n[al:Z]\n[length:62:03]\n[00:01.00]I\'m <3\n');
});
test('line-synced files never gain word tags', () => {
  assert.equal(lrc('<p begin="1.5" end="2">one <br/>two</p>', '', 'itunes:timing="Line"'), '[00:01.50]one two\n');
  assert.equal(lrc(`<p begin="1.5" end="2">${s('1.5', '2', 'one two')}</p>`, '', 'itunes:timing="Line"'), '[00:01.50]one two\n');
});
test('translations and romanizations are left out with a note', () => {
  const r = T.toLrc(doc(`<p begin="1" end="2">${s(1, 2, '君')}<span ttm:role="x-translation" xml:lang="en">you</span><span ttm:role="x-roman">kimi</span></p>`));
  assert.equal(r.lrc, '[00:01.00]<00:01.00>君<00:02.00>\n');
  assert.match(r.notes.join(), /left out/);
});
test('background vocals join the line where they fit, else get their own line', () => {
  const bg = (a, b) => `<span ttm:role="x-bg" begin="${a}" end="${b}">${s(a, b, '(ooh)')}<span ttm:role="x-translation">x</span></span>`;
  const main = `${s(1, 2, 'one')} ${s(4, 5, 'two')}`;
  assert.equal(lrc(`<p begin="1" end="6">${main}${bg(5, 6)}</p>`), '[00:01.00]<00:01.00>one <00:02.00><00:04.00>two <00:05.00>(ooh)<00:06.00>\n');
  assert.equal(lrc(`<p begin="1" end="6">${main}${bg(2, 3)}</p>`), '[00:01.00]<00:01.00>one <00:02.00>(ooh) <00:03.00><00:04.00>two<00:05.00>\n');
  const r = T.toLrc(doc(`<p begin="1" end="6">${main}${bg(4.5, 6)}</p>`));
  assert.equal(r.lrc, '[00:01.00]<00:01.00>one <00:02.00><00:04.00>two<00:05.00>\n[00:04.50]<00:04.50>(ooh)<00:06.00>\n');
  assert.match(r.notes.join(), /own line/);
});
test('indented files: line breaks are layout only if spaces are marked another way', () => {
  assert.equal(lrc(`<p begin="1" end="3">\n  ${s(1, 2, 'one')}\n  ${s(2, 3, 'two')}\n</p>`), '[00:01.00]<00:01.00>one <00:02.00>two<00:03.00>\n');
  assert.equal(lrc(`<p begin="1" end="4">\n  ${s(1, 2, 'one ')}\n  ${s(2, 3, 'to')}\n  ${s(3, 4, 'night')}\n</p>`), '[00:01.00]<00:01.00>one <00:02.00>to<00:03.00>night<00:04.00>\n');
});
test('time formats', () => {
  for (const [t, want] of [['9.5', '00:09.50'], ['1:02.5', '01:02.50'], ['01:00:03.25', '60:03.25'], ['00:00:01:15', '00:01.50'], ['1500ms', '00:01.50'], ['2s', '00:02.00'], ['1.5m', '01:30.00'], ['45f', '00:01.50']])
    assert.equal(lrc(`<p begin="${t}">x</p>`), `[${want}]x\n`);
  assert.equal(lrc('<p begin="1"><span begin="1" dur="0.5">x</span></p>'), '[00:01.00]<00:01.00>x<00:01.50>\n');
});
test('kanji with ruby readings keep the kanji', () => {
  assert.equal(lrc(`<p begin="1" end="3"><span tts:ruby="container"><span tts:ruby="base">君</span><span tts:ruby="textContainer"><span tts:ruby="text" begin="1" end="1.5">き</span><span tts:ruby="text" begin="1.5" end="2">み</span></span></span>${s(2, 3, 'の')}</p>`),
    '[00:01.00]<00:01.00>君<00:02.00>の<00:03.00>\n');
});
test('untimed punctuation is kept, and lines are sorted', () => {
  assert.equal(lrc(`<p begin="5" end="6">b</p><p begin="1" end="2">“${s(1, 2, 'a')}”</p>`), '[00:01.00]<00:01.00>“a”<00:02.00>\n[00:05.00]b\n');
});
test('bad files give readable errors', () => {
  assert.throws(() => T.toLrc('<tt><body>\n<p begin="1">x'), /Line 2: <p> is never closed/);
  assert.throws(() => T.toLrc('<tt><body></p></body></tt>'), /unexpected <\/p>/);
  assert.throws(() => T.toLrc('<tt><body><p begin="soon">x</p></body></tt>'), /"soon"/);
  assert.throws(() => T.toLrc('<tt><body/></tt>'), /no lyrics/);
});
