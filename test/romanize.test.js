const test = require('node:test');
const assert = require('node:assert');
const R = require('../romanize.js');
const { pinyin } = require('../vendor/pinyin-pro.js');

// Minimal stand-in for kuromoji: one token per call, pronunciation given by a lookup.
const fakeTok = map => ({ tokenize: t => (map[t] || [{ surface_form: t }]) });

test('kana to Hepburn', () => {
  assert.equal(R.kana2romaji('ありがとう'), 'arigatou');
  assert.equal(R.kana2romaji('きょうしゃ'), 'kyousha');
  assert.equal(R.kana2romaji('がっこう'), 'gakkou');
  assert.equal(R.kana2romaji('まっちゃ'), 'matcha');
  assert.equal(R.kana2romaji('ガッコー'), 'gakkoo');
  assert.equal(R.kana2romaji('ファイト'), 'faito');
  assert.equal(R.kana2romaji('しんあい'), "shin'ai");
  assert.equal(R.kana2romaji('じゃ'), 'ja');
});

test('Korean Revised Romanization', () => {
  assert.equal(R.korean('사랑해'), 'saranghae');
  assert.equal(R.korean('안녕하세요'), 'annyeonghaseyo');
  assert.equal(R.korean('음악'), 'eumak');
  assert.equal(R.korean('한국어'), 'hangugeo');
});

test('LRC tags are preserved and can be dropped', () => {
  const src = '[ti:Song]\n[00:01.00]사랑해\n[00:02.00][00:03.50]안녕\n\n[00:05.00]hello';
  const on = R.convert(src, {}, {}).text;
  assert.equal(on, '[ti:Song]\n[00:01.00]saranghae\n[00:02.00][00:03.50]annyeong\n\n[00:05.00]hello');
  const off = R.convert(src, { ts: false }, {}).text;
  assert.equal(off.split('\n')[1], 'saranghae');
});

test('Chinese via pinyin, tone styles', () => {
  const d = { pinyin };
  assert.equal(R.convert('[00:01.00]你好', { han: 'zh' }, d).text, '[00:01.00]nǐ hǎo');
  assert.equal(R.convert('你好', { han: 'zh', tone: 'num' }, d).text, 'ni3 hao3');
  assert.equal(R.convert('你好', { han: 'zh', tone: 'none' }, d).text, 'ni hao');
});

test('Japanese uses pronunciation (particles) and kana fallback', () => {
  const tok = fakeTok({ '私は': [{ surface_form: '私', pronunciation: 'ワタシ' }, { surface_form: 'は', pronunciation: 'ワ' }] });
  assert.equal(R.convert('私は', { han: 'ja' }, { tokenizer: tok }).text, 'watashi wa');
});

test('auto mode: kana anywhere makes Han-only lines Japanese', () => {
  const tok = fakeTok({ '世界': [{ surface_form: '世界', pronunciation: 'セカイ' }] });
  const r = R.convert('ありがとう\n世界', {}, { tokenizer: tok, pinyin });
  assert.equal(r.text.split('\n')[1], 'sekai');
});

test('missing dependencies are reported, not thrown', () => {
  const r = R.convert('你好\nありがとう', { han: 'zh' }, {});
  assert.deepEqual([...r.missing].sort(), ['pinyin', 'tokenizer']);
  assert.equal(r.text, '…\n…');
});

test('options: interleave and capitalize', () => {
  const r = R.convert('사랑해', { both: true, cap: true }, {}).text;
  assert.equal(r, '사랑해\nSaranghae\n');
});

test('CRLF and BOM input', () => {
  assert.equal(R.convert('﻿[00:01.00]사랑해\r\n[00:02.00]안녕', {}, {}).text, '[00:01.00]saranghae\n[00:02.00]annyeong');
});

test('unknown katakana tokens (no reading) are still romanized; Latin passes through', () => {
  const tok = fakeTok({ 'ティ ティ': [{ surface_form: 'ティ' }, { surface_form: ' ' }, { surface_form: 'ティ' }], 'Tic-Tac': [{ surface_form: 'Tic-Tac' }] });
  assert.equal(R.convert('ティ ティ', { han: 'ja' }, { tokenizer: tok }).text, 'ti ti');
  assert.equal(R.convert('Tic-Tac', { han: 'ja' }, { tokenizer: tok }).text, 'Tic-Tac');
});

test('no spaces after the timestamp, for romanized, passthrough and empty lines', () => {
  const r = R.convert('[00:01.00] 사랑해\n[00:02.00] Tic-Tac\n[00:03.00] ', {}, {}).text;
  assert.equal(r, '[00:01.00]saranghae\n[00:02.00]Tic-Tac\n[00:03.00]');
});

test('Japanese: auxiliaries and te/de join the word, っ carries across tokens, です stays apart', () => {
  const v = (s, p, x) => ({ surface_form: s, pronunciation: p, ...x });
  const te = { pos: '助詞', pos_detail_1: '接続助詞' }, aux = b => ({ pos: '助動詞', basic_form: b });
  const text = 'あってなりたいせいです';
  const tok = fakeTok({ [text]: [
    v('あっ', 'アッ', { pos: '動詞' }), v('て', 'テ', te),
    v('なり', 'ナリ', { pos: '動詞' }), v('たい', 'タイ', aux('たい')),
    v('せい', 'セイ', { pos: '名詞' }), v('です', 'デス', aux('です')),
  ] });
  assert.equal(R.convert(text, { han: 'ja' }, { tokenizer: tok }).text, 'atte naritai sei desu');
});

test('Japanese long vowels: ou/ei from the reading, particles from the pronunciation, katakana ー kept', () => {
  const v = (s, pronunciation, reading) => ({ surface_form: s, pronunciation, reading });
  const text = 'だいじょうぶはティータイム';
  const tok = fakeTok({ [text]: [v('大丈夫', 'ダイジョーブ', 'ダイジョウブ'), v('は', 'ワ', 'ハ'), v('ティータイム', 'ティータイム', 'ティータイム')] });
  assert.equal(R.convert(text, { han: 'ja' }, { tokenizer: tok }).text, 'daijoubu wa tiitaimu');
});

test('lone kanji without a reading borrows it from kanji + verb ending', () => {
  const tok = fakeTok({ '惹': [{ surface_form: '惹' }], '惹か': [{ surface_form: '惹か', reading: 'ヒカ' }] });
  assert.equal(R.convert('[00:08.51]惹', { han: 'ja' }, { tokenizer: tok }).text, '[00:08.51]hi');
});

test('Japanese: てる joins, leading っ joins verbs only, lone ー, あっ does not double, no space inside ***QLO, じゃ apart', () => {
  const v = (s, p, pos, x) => ({ surface_form: s, pronunciation: p, pos, ...x });
  const run = (text, toks) => R.convert(text, { han: 'ja' }, { tokenizer: fakeTok({ [text]: toks }) }).text;
  assert.equal(run('とっ散らかってる', [v('とっ', 'トッ', '動詞'), v('散らかっ', 'チラカッ', '動詞'),
    v('てる', 'テル', '動詞', { pos_detail_1: '非自立', basic_form: 'てる' })]), 'totchirakatteru');
  assert.equal(run('キャトった', [{ surface_form: 'キャト', pos: '名詞' }, v('っ', 'ッ', '動詞', { pos_detail_1: '非自立' }),
    v('た', 'タ', '助動詞', { basic_form: 'た' })]), 'kyatotta');
  assert.equal(run('たかったって', [v('たかっ', 'タカッ', '助動詞', { basic_form: 'たい' }), v('た', 'タ', '助動詞', { basic_form: 'た' }),
    v('って', 'ッテ', '助詞', { pos_detail_1: '格助詞' })]), 'takatta tte');
  assert.equal(run('あっ圏外', [v('あっ', 'アッ', '感動詞'), v('圏外', 'ケンガイ', '名詞')]), 'a kengai');
  assert.equal(run('もしもーし', [v('もしも', 'モシモ', '副詞'), { surface_form: 'ー', pos: '名詞' }, v('し', 'シ', '動詞')]), 'moshimooshi');
  assert.equal(run('***QLOダウンじゃ', [{ surface_form: '***', pos: '名詞' }, { surface_form: 'QLO', pos: '名詞' },
    v('ダウン', 'ダウン', '名詞'), v('じゃ', 'ジャ', '助動詞', { basic_form: 'じゃ' })]), '***QLO daun ja');
});

test('fix readings: original=replacement lines are applied before romanizing; bad lines are ignored', () => {
  const r = R.convert('[00:01.00]貴方様 x\n[00:02.00]y', { han: 'ja', fix: '貴方様=anatasama\nno equals here\n=empty\na=b=c' }, {}).text;
  assert.equal(r, '[00:01.00]anatasama x\n[00:02.00]y');
});

test('song info lines are copied, not romanized, capitalized or interleaved', () => {
  const info = '[ar:NewJeans (뉴진스)]\n[ti:right now]\n[al:夜空]\n[offset:0]\n[tool:LDDC v0.9.2 https://github.com/chenmozhijin/LDDC]\n';
  for (const o of [{}, { cap: true }, { both: true }, { fix: '뉴진스=x' }]) {
    const r = R.convert(info + '[00:01.00]hello', o, {});
    assert.ok(r.text.startsWith(info), r.text);
    assert.equal(r.missing.size, 0);
  }
});
