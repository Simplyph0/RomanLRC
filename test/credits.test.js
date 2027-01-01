const test = require('node:test');
const assert = require('node:assert');
const { strip } = require('../credits.js');

const info = '[ti:Attention]\n[ar:NewJeans (뉴진스)]\n[offset:0]\n\n';
test('Kugou intro: title and Chinese credits go, everything else is unchanged', () => {
  const song = '[00:28.025]<00:28.025>You <00:28.354>and <00:28.640>me<00:29.016>\n[00:29.016]내 맘이\n';
  const r = strip(info + '[00:00.000]<00:00.000>Attention<00:00.922> <00:01.025>-<00:01.127> <00:01.230>NewJeans<00:02.050>\n[00:02.051]<00:02.051>词：Gigi/Duckbay (<00:02.659>Cosmos)<00:04.563>\n[00:04.563]曲：250/Duckbay\n' + song);
  assert.equal(r.text, info + song);
  assert.equal(r.removed.length, 3);
  assert.match(r.note, /^Removed 3 credit lines from the intro: “Attention - NewJeans”/);
});
test('English credits', () => {
  assert.equal(strip('[00:00.92]NewJeans - Right Now\r\n[00:01.86]Lyrics by：Gigi / Lolo\r\n[00:02.86]Composed by：FRNK\r\n[00:03.80]Arranged by: FRNK\r\n[00:04.54]Produced by FRNK\r\n[00:08.55]Right Now\r\n').text, '[00:08.55]Right Now\r\n');
});
test('other role names', () => {
  for (const c of ['作词 : A', '作詞：A', '作曲/编曲：A', '制作人 Producer：A', '编曲 Arranger: A', '混音师：A', '작사: A', 'OP：X', 'Music & Lyrics: A', 'Mixing Engineer: A', 'Written and produced by A', '未经著作权人许可，不得翻唱', '以下歌词翻译由文曲大模型提供'])
    assert.equal(strip(`[00:01.00]${c}\n[00:09.00]hello`).text, '[00:09.00]hello', c);
});
test('sung lines are never credits', () => {
  for (const c of ['Attention is what I want', 'NewJeans: hello', '词不达意', '曲终人散', 'Music in my head', 'Oh - oh', 'She said: goodbye', 'Drop the bass', '作'])
    assert.equal(strip(`[00:01.00]${c}\n[00:09.00]hello`).note, '', c);
});
test('only the intro is checked, and a title needs proof', () => {
  const a = '[00:01.00]hello\n[00:02.00]词：Gigi\n[00:03.00]bye'; assert.equal(strip(a).text, a);
  const b = '[ti:Stay]\n[ar:Someone]\n[00:01.00]Stay - with me\n[00:02.00]bye'; assert.equal(strip(b).text, b);
});
test('untimed lines stay, and a file with only credits is left alone', () => {
  const a = '词：Gigi\nhello'; assert.equal(strip(a).text, a);
  const b = '[00:00.00]作曲 : A\n[00:01.00]编曲 : B'; assert.equal(strip(b).text, b);
  assert.equal(strip('').text, '');
});
test('an unfamiliar role does not hide the credits after it', () => {
  assert.equal(strip('[00:02.52]日文词：Natsumi\n[00:04.13]曲：KENZIE\n[00:08.36]编曲：KENZIE\n[00:16.92]How you feeling').text, '[00:16.92]How you feeling');
  assert.equal(strip('[00:02.52]Something new: A\n[00:04.13]曲：B\n[00:16.92]hello').text, '[00:16.92]hello');
  for (const c of ['韩文词：A', '日语歌词：A', 'Vocals Directed by: A']) assert.equal(strip(`[00:01.00]${c}\n[00:09.00]hello`).text, '[00:09.00]hello', c);
});
test('a line with a colon after the last credit is sung', () => {
  assert.equal(strip('[00:01.00]曲：A\n[00:09.00]Girl: hello\n[00:10.00]bye').text, '[00:09.00]Girl: hello\n[00:10.00]bye');
});
