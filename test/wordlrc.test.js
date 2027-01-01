const test = require('node:test');
const assert = require('node:assert');
const W = require('../wordlrc.js');
const Credits = require('../credits.js');
const LrcEdit = require('../lrcedit.js');
const { convert } = require('../romanize.js');

const lrc = t => W.toLrc(t).lrc;

test('detects square-bracket word timing only', () => {
  assert.ok(W.detect('[ti:x]\n[00:01.000]a [00:01.500]b[00:02.000]'));
  for (const x of ['', 'a', '[ti:x]\n[00:01.00]a', '[00:10.00][00:50.00]chorus', '[00:10.00][00:12.00][00:14.00]la', '[00:01.00]whole line[00:03.00]',
    '[00:01.00]<00:01.00>a <00:01.50>b<00:02.00>', '[00:05.00]a[00:01.00]b[00:02.00]', 'see [00:01.00]a[00:02.00]b', '[00:01.00]\n[00:02.00]']) assert.ok(!W.detect(x), x);
});
test('words, syllables and the closing tag keep their exact timestamps', () => {
  assert.equal(lrc('[00:33.271]Nun[00:33.421]eul [00:33.577]ttel[00:33.730]'), '[00:33.271]<00:33.271>Nun<00:33.421>eul <00:33.577>ttel<00:33.730>');
  assert.equal(lrc('[00:01.00]a [00:01.50]b'), '[00:01.00]<00:01.00>a <00:01.50>b');
});
test('a first word that starts after its line', () => {
  assert.equal(lrc('[00:01.00][00:01.20]a [00:01.50]b[00:02.00]'), '[00:01.00]<00:01.20>a <00:01.50>b<00:02.00>');
});
test('spaces timed on their own, leading spaces and pauses', () => {
  const r = W.toLrc('[00:01.00]Girl[00:01.10] [00:01.50]Front[00:01.60] - [00:01.70]  x[00:02.00] [00:02.10]');
  assert.equal(r.lrc, '[00:01.00]<00:01.00>Girl <00:01.10><00:01.50>Front <00:01.60>- <00:01.70>x<00:02.00>');
  assert.deepEqual(r.notes, []);
  assert.deepEqual(W.toLrc('[00:01.00]a [00:01.50]b[00:02.00]').notes, []);
});
test('single-word lines are converted too; other lines and line breaks stay', () => {
  const t = '\ufeff[ti:x]\r\n\r\n[00:01.00]a [00:01.50]b[00:02.00]\r\n[00:03.00]Woo[00:08.00]\r\n[00:10.00][00:50.00]chorus\r\n[00:09.00]\r\n';
  assert.equal(lrc(t), '\ufeff[ti:x]\r\n\r\n[00:01.00]<00:01.00>a <00:01.50>b<00:02.00>\r\n[00:03.00]<00:03.00>Woo<00:08.00>\r\n[00:10.00][00:50.00]chorus\r\n[00:09.00]\r\n');
  assert.ok(!W.detect(lrc(t)));
});
test('romanizing, credit removal and the editor work on the result', () => {
  const t = lrc('[ti:Song]\n[ar:Band]\n[00:00.00]Song [00:00.50]- [00:01.00]Band[00:01.50]\n[00:02.00]词[00:02.50]：[00:03.00]A[00:03.50]\n[00:13.340]눈[00:13.500]을 [00:13.611]뗄 [00:13.954]수[00:14.200]가[00:14.896]');
  const { text } = Credits.strip(t);
  assert.equal(text, '[ti:Song]\n[ar:Band]\n[00:13.340]<00:13.340>눈<00:13.500>을 <00:13.611>뗄 <00:13.954>수<00:14.200>가<00:14.896>');
  assert.equal(convert(text, { word: 'word' }, {}).text.split('\n')[2], '[00:13.340]<00:13.340>nuneul <00:13.611>ttel <00:13.954>suga<00:14.896>');
  const d = LrcEdit.open(text);
  assert.deepEqual(d.lines[0].words.map(w => w.t), [13340, 13500, 13611, 13954, 14200]);
  assert.equal(d.lines[0].end, 14896);
  assert.equal(LrcEdit.save(d), text);
});
