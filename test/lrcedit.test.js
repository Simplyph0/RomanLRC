const test = require('node:test');
const assert = require('node:assert');
const E = require('../lrcedit.js');

const WORDS = '[00:01.00]<00:01.00>one <00:01.50>two <00:02.00>three<00:02.60>';

test('an unedited file is saved exactly as it was', () => {
  for (const t of [
    '[ti:X]\n[offset:+250]\n\nplain text\n[00:01.234]line\n[00:03.00]\n[00:05.0]<00:05.123>a <00:05.6>b\n',
    '[00:01.00][00:09.00]chorus\r\n[00:02.00]  spaced  \r\n', '[00:01.00] <00:01.00>a <00:02.00> <00:03.00>b', WORDS, '',
  ]) assert.strictEqual(E.save(E.open(t)), t);
});

test('moving a word changes only that tag', () => {
  const d = E.open('[ti:X]\n' + WORDS + '\n[00:04.123]next');
  E.setT(d, 0, 1, 1700, 9000);
  assert.strictEqual(E.save(d), '[ti:X]\n[00:01.00]<00:01.00>one <00:01.70>two <00:02.00>three<00:02.60>\n[00:04.123]next');
});

test('a line without word tags never gets any', () => {
  const d = E.open('[00:01.00]first line\n[00:04.00]second');
  E.setT(d, 0, 0, 1500, 9000);
  E.setT(d, 0, 1, 2000, 9000); // its end is not stored in the file
  E.retime(d, 1, [4200]);
  assert.strictEqual(E.taps(d, 1), 1);
  assert.strictEqual(E.save(d), '[00:01.50]first line\n[00:04.20]second');
});

test('times stay between their neighbours', () => {
  const d = E.open(WORDS + '\n[00:04.00]x\n[00:06.00]y');
  E.setT(d, 0, 1, 0, 9000); assert.strictEqual(E.at(d, 0, 1), 1010);
  E.setT(d, 0, 1, 9999, 9000); assert.strictEqual(E.at(d, 0, 1), 1990);
  E.setT(d, 0, 3, 99999, 9000); assert.strictEqual(E.at(d, 0, 3), 9000);
  E.setT(d, 1, 0, 0, 9000); assert.strictEqual(E.at(d, 1, 0), 1000);
  E.setT(d, 1, 0, 99999, 9000); assert.strictEqual(E.at(d, 1, 0), 5990);
  E.setT(d, 2, 0, 99999, 9000); assert.strictEqual(E.at(d, 2, 0), 9000);
});

test('moving the first word moves the line start with it, unless the line starts earlier', () => {
  const a = E.open(WORDS); E.setT(a, 0, 0, 1200, 9000);
  assert.match(E.save(a), /^\[00:01\.20\]<00:01\.20>/);
  const b = E.open('[00:00.50]<00:01.00>a <00:02.00>b'); E.setT(b, 0, 0, 1200, 9000);
  assert.match(E.save(b), /^\[00:00\.50\]<00:01\.20>/);
});

test('a missing closing tag is only added when the end is set', () => {
  const t = '[00:01.00]<00:01.00>a <00:02.00>b\n[00:03.00]';
  const d = E.open(t); assert.strictEqual(d.lines[0].end, 3000);
  E.setT(d, 0, 1, 2100, 9000);
  assert.strictEqual(E.save(d), '[00:01.00]<00:01.00>a <00:02.10>b\n[00:03.00]');
  E.setT(d, 0, 2, 2500, 9000);
  assert.strictEqual(E.save(d), '[00:01.00]<00:01.00>a <00:02.10>b<00:02.50>\n[00:03.00]');
});

test('the offset tag is kept and edits are written relative to it', () => {
  const d = E.open('[offset:500]\n' + WORDS);
  assert.strictEqual(E.at(d, 0, 1), 1000);
  E.setT(d, 0, 1, 1100, 9000);
  assert.match(E.save(d), /^\[offset:500\]\n\[00:01\.00\]<00:01\.00>one <00:01\.60>two /);
});

test('editing one repeat of a line splits the row', () => {
  const d = E.open('[00:01.00][00:09.00]chorus\n[00:05.00]verse');
  E.setT(d, 2, 0, 9500, 20000);
  assert.strictEqual(E.save(d), '[00:01.00]chorus\n[00:09.50]chorus\n[00:05.00]verse');
});

test('re-tapping sets every word and the end, and survives a JSON copy', () => {
  const d = JSON.parse(JSON.stringify(E.open(WORDS)));
  assert.strictEqual(E.taps(d, 0), 4);
  E.retime(d, 0, [1100, 1600, 2100, 2700]);
  assert.strictEqual(E.save(d), '[00:01.10]<00:01.10>one <00:01.60>two <00:02.10>three<00:02.70>');
});

const PAUSED = '[00:01.00]<00:01.00>one <00:01.20><00:01.50>two <00:02.00>three<00:02.60>';

test('editing a line keeps the times its words stop', () => {
  const d = E.open(PAUSED);
  E.setT(d, 0, 2, 2100, 9000);
  assert.strictEqual(E.save(d), '[00:01.00]<00:01.00>one <00:01.20><00:01.50>two <00:02.10>three<00:02.60>');
});

test('a lone space between two tags does not join the words when saved', () => {
  const d = E.open('[00:01.00]<00:01.00>one<00:01.20> <00:01.20><00:01.50>two<00:02.00>');
  E.setT(d, 0, 2, 2100, 9000);
  assert.strictEqual(E.save(d), '[00:01.00]<00:01.00>one <00:01.20><00:01.50>two<00:02.10>');
});

test('a word end is left out once the next word starts before it', () => {
  const d = E.open(PAUSED);
  E.setT(d, 0, 1, 1100, 9000);
  assert.strictEqual(E.save(d), '[00:01.00]<00:01.00>one <00:01.10>two <00:02.00>three<00:02.60>');
  E.setT(d, 0, 1, 1500, 9000);
  assert.strictEqual(E.save(d), PAUSED);
});

test('re-tapped words keep their length', () => {
  const d = E.open(PAUSED);
  E.retime(d, 0, [2000, 2500, 3000, 3600]);
  assert.strictEqual(E.save(d), '[00:02.00]<00:02.00>one <00:02.20><00:02.50>two <00:03.00>three<00:03.60>');
});

test('a word end can be moved, and removed by moving it to the next word', () => {
  const d = E.open(WORDS);
  assert.strictEqual(E.endOf(d, 0, 0), 1500);
  E.setEnd(d, 0, 0, 1200, 9000);
  assert.strictEqual(E.save(d), '[00:01.00]<00:01.00>one <00:01.20><00:01.50>two <00:02.00>three<00:02.60>');
  E.setEnd(d, 0, 0, 0, 9000); assert.strictEqual(E.endOf(d, 0, 0), 1010);
  E.setEnd(d, 0, 0, 9999, 9000); assert.strictEqual(E.save(d), WORDS);
});

test('the end of the last word is the end of the line', () => {
  const d = E.open(WORDS);
  E.setEnd(d, 0, 2, 3000, 9000);
  assert.strictEqual(E.endOf(d, 0, 2), 3000);
  assert.strictEqual(E.save(d), WORDS.replace('<00:02.60>', '<00:03.00>'));
});

test('a line without word tags has no word end to move', () => {
  const d = E.open('[00:01.00]first line');
  E.setEnd(d, 0, 0, 2000, 9000);
  assert.strictEqual(E.save(d), '[00:01.00]first line');
});
