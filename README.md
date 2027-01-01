# RomanLRC

Paste or drop CJK `.lrc` lyrics and get romanized lyrics in a separate pane, live. Runs entirely in your browser and works offline: nothing is uploaded.

- **Japanese** → Hepburn romaji (kanji read via the kuromoji dictionary; particles は/を/へ read as *wa/o/e*)
- **Chinese** → pinyin (tone marks, numbers, or none)
- **Korean** → Revised Romanization (with basic linking of final consonants)
- LRC timestamps and `[ti:]`/`[ar:]` metadata are kept as they are (timestamps optional)
- **Word-synced lyrics**: enhanced LRC tags `<mm:ss.xx>` are kept. A pause after a word is kept as a second tag. *Word timing* picks one start tag per romanized word, *Syllable* (also keeps tags inside words where the reading can be split), or *Off*. Files without word tags are not given any
- **Lyricsfile** input: paste, drop or open a [Lyricsfile](https://github.com/tranxuanthang/lyricsfile) (the YAML format used by LRCGET and LRCLIB) on either page and it is converted to LRC, with word timings
- **TTML** input: the Apple Music style used by the [AMLL TTML DB](https://github.com/amll-dev/amll-ttml-db) is converted to LRC the same way. Translations are left out, and background vocals sung over the main line get their own line
- **Square-bracket word timing** input: word-by-word LRC like `[00:01.00]a [00:01.50]word[00:02.00]` (an export option in [LDDC](https://github.com/chenmozhijin/LDDC)) is converted to `<mm:ss.xx>` word tags, with the timestamps as written. Lines with normal or repeated timestamps are left alone
- **Remove credits** (on by default): lines like “Lyrics by” or 词：that some services time as if they were sung are taken out of the intro when you load lyrics. A note says what was removed, and switching it off puts them back
- **Sync tester** page: play lyrics against your audio, with the current word highlighted if the file has word tags, and shift the timing
- **Word timing editor** page: fix the timing of individual words, with six ways to do it: *Timeline*, *Line strips*, *Re-tap*, *Table*, *Lyric sheet* and *One word at a time*. *Edit word timing* on the main page opens the romanized lyrics in it; you can also paste, type, open or drop lyrics there, next to any of the six views. Where a word stops before the next one starts, that pause is kept (`word <end><next start>`), shown, and can be adjusted in every view. Lines without word tags stay that way, and lines you don't touch are saved exactly as they were
- **Remembered in your browser**: the last audio file (shared by the editor and Sync tester) and the lyrics in the editor stay on your device. The options on each page (for example *Capitalize lines*, *Remove credits* and the editor's view, speed and zoom) are kept in cookies
- Options: interleave original lines, capitalize lines, copy, download as `.lrc`
- **Fix readings** box: one `original=replacement` per line (e.g. `貴方様=anatasama`) for words the dictionary reads wrong; applied before romanizing and remembered in your browser

## Use

Online: the GitHub Pages site for this repo (see the repo's *About* link).

Locally (Python 3 only; a server is needed because browsers block the dictionary load from `file://`):

```bash
python3 serve.py        # opens http://127.0.0.1:8000/
```

Everything it needs is in `vendor/`, so no internet is required after you have the folder.

## Develop

```bash
npm test                # Node 18+, no dependencies to install
```

The converter is `romanize.js`, the Lyricsfile, TTML and square-bracket readers are `lyricsfile.js`, `ttml.js` and `wordlrc.js`, and the editor's file handling is `lrcedit.js` (all five work in browser and Node). The pages are `index.html`, `sync.html` and `editor.html`.

## Limitations

- Han-only lines are ambiguous between Chinese and Japanese. *Auto* treats them as Japanese if the file contains any kana; use the dropdown to force one.
- Chinese polyphonic characters are chosen by pinyin-pro's heuristics and can be wrong in lyrics.
- Japanese readings come from the dictionary, with corrections for common lyric words (一人 → *hitori*, 失くした → *nakushita*), and can still be wrong for names and unusual readings. Some words have two (昨夜: *sakuya* or *yuube*); use *Fix readings* for those.
- Korean romanization does not model every sound change (e.g. nasalization, tensification).

## License

Public domain ([Unlicense](LICENSE)). Bundled third-party files keep their own licenses: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
