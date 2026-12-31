const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const R = require('../romanize.js');
const { pinyin } = require('../vendor/pinyin-pro.js');
const fs = require('node:fs');
// The vendored kuromoji is the browser build, which loads its dictionary over XHR; read it from disk instead.
globalThis.XMLHttpRequest = class {
  open(_, url) { this.url = url; }
  send() {
    fs.readFile(this.url, (e, b) => {
      if (e) return this.onerror(e);
      this.status = 200; this.response = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); this.onload();
    });
  }
};
const kuromoji = require('../vendor/kuromoji.js');

// These use the real dictionary: alignment depends on how it splits and reads words.
const ready = new Promise((res, rej) =>
  kuromoji.builder({ dicPath: path.join(__dirname, '../vendor/dict/') }).build((e, t) => e ? rej(e) : res(t)));
const run = async (text, opts) => R.convert(text, opts || {}, { tokenizer: await ready, pinyin }).text;
const syl = { word: 'syllable' };
const strip = s => s.replace(/<[^>]*>/g, '');

test('Japanese: word mode keeps one tag per word, syllable mode splits where the reading allows', async () => {
  const src = '[00:01.00]<00:01.00>惹<00:01.40>か<00:01.60>れ<00:01.80>た<00:02.00>君<00:02.50>';
  assert.equal(await run(src), '[00:01.00]<00:01.00>hikareta <00:02.00>kimi<00:02.50>');
  assert.equal(await run(src, syl), '[00:01.00]<00:01.00>hi<00:01.40>ka<00:01.60>re<00:01.80>ta <00:02.00>kimi<00:02.50>');
});
test('Japanese: tags inside an unsplittable reading or digraph merge', async () => {
  assert.equal(await run('<00:01.00>今<00:01.20>日<00:01.40>は', syl), '<00:01.00>kyou <00:01.40>wa');
  assert.equal(await run('<00:01.00>き<00:01.20>ゃ<00:01.40>く', syl), '<00:01.00>kya<00:01.40>ku');
});
test('Japanese: small tsu owns the doubled consonant', async () => {
  assert.equal(await run('<00:01.00>待<00:01.20>っ<00:01.40>て', syl), '<00:01.00>ma<00:01.20>t<00:01.40>te');
});
test('Chinese and Korean', async () => {
  assert.equal(await run('<00:01.00>你<00:01.50>好，<00:02.00>世<00:02.50>界'), '<00:01.00>nǐ <00:01.50>hǎo， <00:02.00>shì <00:02.50>jiè');
  const ko = '<00:01.00>음<00:01.50>악 <00:02.00>사<00:02.20>랑';
  assert.equal(await run(ko), '<00:01.00>eumak <00:02.00>sarang');
  assert.equal(await run(ko, syl), '<00:01.00>eu<00:01.50>mak <00:02.00>sa<00:02.20>rang');
});
test('tags surrounded by spaces, and end tags, stay on the right side of the word', async () => {
  assert.equal(await run('[00:01.00] <00:01.00> hello <00:01.50> world <00:02.00>'), '[00:01.00]<00:01.00>hello <00:01.50>world<00:02.00>');
  assert.equal(await run('<00:01.00>hello<00:01.40> <00:01.50>world'), '<00:01.00>hello<00:01.40> <00:01.50>world');
});
test('off and no-timestamps remove word tags; line-synced input never gains any', async () => {
  const src = '[00:01.00]<00:01.00>君<00:01.50>の';
  assert.equal(await run(src, { word: 'off' }), '[00:01.00]kimi no');
  assert.equal(await run(src, { ts: false }), 'kimi no');
  assert.equal(await run('[00:01.00]君の', syl), '[00:01.00]kimi no');
});
test('fix readings match across word tags; capitalize and interleave still work', async () => {
  assert.equal(await run('<00:01.00>貴<00:01.20>方<00:01.40>様<00:01.60>の', { ...syl, fix: '貴方様=anatasama' }), '<00:01.00>anatasama <00:01.60>no');
  assert.equal(await run('<00:01.00>君', { han: 'ja', cap: true, both: true }), '<00:01.00>君\n<00:01.00>Kimi\n');
  assert.equal(await run('<00:01.00>hello', { both: true }), '<00:01.00>hello');
});
test('a tag on every character never changes the romanized text or the order of the tags', async () => {
  for (const line of ['夜空に星が光る', 'ありがとう、さようなら', '取り出した「約束」をもう一度', '君とLove Song 사랑해', '時々キャトったティータイム', '我爱你 baby，好不好？', 'もしもーし あっ圏外', '***QLOダウン']) {
    const tagged = [...line].map((c, i) => `<00:${String(i).padStart(2, '0')}.00>${c}`).join('');
    const plain = await run(line);
    for (const word of ['word', 'syllable']) {
      const out = await run(tagged, { word }), times = [...out.matchAll(/<([^>]*)>/g)].map(m => m[1]);
      assert.equal(strip(out), plain, `${word}: ${line}`);
      assert.ok(times.length > 1, out);
      assert.deepEqual(times, [...times].sort());
    }
  }
});
test('radical symbols that look like kanji are read as the kanji', async () => {
  assert.equal(await run('<00:16.64>さあ <00:17.48>\u2f92<00:17.62>つけにいくだけよ<00:18.59>'), await run('<00:16.64>さあ <00:17.48>見<00:17.62>つけにいくだけよ<00:18.59>'));
  assert.equal(await run('\u2f94いたいなら\u2f94ってよ'), await run('言いたいなら言ってよ'));
  assert.equal(await run('\u2f00\u2f63モノの'), 'isshou mono no');
  assert.equal(await run('\u2ed1い夜'), 'nagai yoru');
  assert.equal(await run('\u2f92つけ', { fix: '見つけ=MITSUKE' }), 'MITSUKE');
  assert.equal(await run('\u2f92つけ', { both: true }), '\u2f92つけ\nmitsuke\n');
});
test('hyphenated words keep a tag for each part', async () => {
  assert.equal(await run('<00:02.87>Oh-<00:03.61>oh, <00:05.70>oh-<00:06.35>whoa<00:06.82>'), '<00:02.87>Oh-<00:03.61>oh, <00:05.70>oh-<00:06.35>whoa<00:06.82>');
});
test('Korean double rieul is ll', async () => {
  assert.equal(await run('얼른 달라 사랑 빨리'), 'eolleun dalla sarang ppalli');
});
