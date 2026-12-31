/* Removes "lyrics by / composed by" lines that music services time as if they were sung. Public domain (Unlicense).
   Browser global `Credits` / Node module. Only the intro is checked: the first line that is not a credit ends the search. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Credits = factory();
})(typeof self !== 'undefined' ? self : this, function () {

// what may stand before the colon, as in 词：Gigi or 制作人 Producer: 250
const ROLE_ONLY = /^(词|詞|曲|译|譯|鼓|词曲|詞曲|op|sp|isrc|노래)$/i;
const ROLE_CJK = /[作填]?[词詞]\s*[\/、&]\s*[作谱]?曲|作[词詞曲]|填[词詞]|谱曲|譜曲|[编編]曲|[制製]作|[监監][制製]|出品|[发發]行|混音|母[带帶]|[录錄]音|和[声聲音]|配唱|吉他|[贝貝]斯|弦[乐樂]|[键鍵][盘盤]|[钢鋼]琴|企[划劃]|[统統][筹籌]|[原翻演]唱|歌手|翻[译譯]|策[划劃]|版[权權]|작사|작곡|편곡|프로듀[서싱]|プロデュ/;
const EN = '(?:lyrics?|words|music|songs?|written|writers?|songwriters?|composed|composers?|composition|arranged|arrangers?|arrangement|produced|producers?|production|mixed|mixing|mastered|mastering|recorded|recording|engineered|engineers?|vocals?|background vocals?|guitars?|bass|drums|keyboards?|piano|strings|synthesizers?|programming|publishers?|label)';
const ROLE_EN = new RegExp(`^${EN}(?:\\s*(?:&|and|,|/)\\s*${EN})*(?:\\s+(?:by|engineers?|producers?|directors?))?$`, 'i');
const BY = /^(?:lyrics|music|words|written|composed|arranged|produced|mixed|mastered|recorded)(?:\s*(?:&|and|,)\s*(?:lyrics|music|words|written|composed|arranged|produced|mixed|mastered|recorded))*\s+by\b/i;
const LEGAL = /著作[权權]|版[权權]所有|未[经經].{0,20}[许許]可|歌[词詞]翻[译譯]/;

function isCredit(s) {
  const m = /^([^:：]{1,40})[:：]/.exec(s);
  if (m) { const role = m[1].trim(); if (ROLE_ONLY.test(role) || role.length <= 24 && ROLE_CJK.test(role) || ROLE_EN.test(role)) return true; }
  return BY.test(s) || LEGAL.test(s);
}
const norm = s => s.replace(/\([^)]*\)|（[^）]*）/g, '').replace(/[\s'’"“”.,!?]+/g, '').toLowerCase();

/* Returns { text, removed: the lines taken out, note: what to tell the user, or '' }. Every other line is unchanged. */
function strip(text) {
  const parts = text.split(/(\r?\n)/), drop = [], removed = [], timed = []; // odd items are the line breaks
  for (let i = 0; i < parts.length; i += 2) {
    const m = /^\ufeff?\s*(?:\[\d+:\d+(?:[.:]\d+)?\])+(.*)$/.exec(parts[i]);
    const s = m && m[1].replace(/<\d+:\d+(?:[.:]\d+)?>/g, '').replace(/\s+/g, ' ').trim();
    if (s) timed.push([i, s]);
  }
  const tag = k => norm((new RegExp(`^\\ufeff?\\s*\\[${k}:(.*)\\]\\s*$`, 'im').exec(text) || [])[1] || '');
  let n = 0;
  // "Attention - NewJeans" counts only as the first line, and only if it names the song and artist or a credit follows it
  if (timed.length && /\S\s*[-–—]\s*\S/.test(timed[0][1])) {
    const s = norm(timed[0][1]), ti = tag('ti'), ar = tag('ar');
    if (ti && ar && s.includes(ti) && s.includes(ar) || timed[1] && / [-–—] /.test(timed[0][1]) && isCredit(timed[1][1])) n = 1;
  }
  while (n < timed.length && isCredit(timed[n][1])) n++;
  if (!n || n === timed.length) return { text, removed, note: '' }; // nothing to remove, or nothing would be left
  for (const [i, s] of timed.slice(0, n)) { drop.push(i, i + 1); removed.push(s); }
  const short = s => '“' + (s.length > 32 ? s.slice(0, 31) + '…' : s) + '”';
  return { text: parts.filter((_, i) => !drop.includes(i)).join(''), removed,
    note: `Removed ${n} credit line${n > 1 ? 's' : ''} from the intro: ${removed.slice(0, 3).map(short).join(', ')}${n > 3 ? ` and ${n - 3} more` : ''}` };
}

return { strip };
});
