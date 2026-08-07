# Học tiếng Việt — Vietnamese for Australians

A web app for Australian English speakers learning Vietnamese, built around
pronunciation rather than vocabulary lists. It remembers exactly where you
stopped and drops you back there next time.

Open `index.html` in a browser. There is no build step, no bundler and no
dependencies — it is plain ES modules, so it also runs from any static host
(GitHub Pages, S3, a folder on your desktop).

```bash
npx http-server -p 8080 .   # or: python3 -m http.server 8080
```

## Why it is built this way

**Pronunciation first.** Vietnamese is tonal, and the usual flashcard format
hides exactly the information a beginner needs. Every card breaks the phrase
into syllables and shows each one's tone by name, by colour and by a pitch
contour drawn as a little curve, so you can see the melody before you attempt
it.

**Respellings tuned to Australian vowels.** Because Australian English is
non-rhotic, our "her" vowel is a very close match for Vietnamese `ơ` — so
`cảm ơn` is respelled `kahm ern`, which lands much closer than the American-
oriented "kam uhn" you find in most textbooks. The full key is on the home
screen.

**Southern by default.** Most Vietnamese-Australian communities are southern,
so respellings follow Saigon pronunciation. Where a northern speaker would
sound noticeably different the card says so, and you can switch dialects in
settings.

**No English text-to-speech fallback.** If the device has no Vietnamese voice
installed, playback is switched off and the app says so, with instructions for
adding one. An English synthesiser reading `phở` teaches the wrong sounds,
which is worse than silence in a course about pronunciation. Everything else —
written cues, tone contours, recording yourself, progress — still works.

## What's in it

- **11 lessons, 142 cards.** Three on the sound system itself (tones, vowels,
  consonants and unreleased final consonants), then greetings, pronouns,
  numbers, ordering food, directions, shopping, small talk, and repair phrases
  for when a conversation gets away from you.
- **Record and compare.** Record yourself, play it back, or play the native
  audio and your attempt back to back. Audio never leaves the device and is
  discarded when you move on.
- **Tone ear training.** Hear a syllable, name the tone, then compare all six
  side by side.
- **Spaced review.** A Leitner schedule (1, 3, 7, 16, 35 days) brings cards
  back as they are about to fade. Cards you miss reset to the start.

## Resuming where you left off

Three layers, so it holds up however you leave:

1. Your position is written to `localStorage` immediately on every card view —
   not debounced — so closing the tab mid-card cannot lose it.
2. The home screen shows a **Pick up where you left off** card naming the
   lesson and card you were on.
3. The position is also in the URL (`#/lesson/greetings/3`), so a bookmark or
   a shared link resumes exactly there.

Tapping a part-finished lesson resumes at the first card you have not studied
yet, rather than restarting from the top.

Progress lives only in that browser on that device — nothing is uploaded and
there are no accounts. Clearing site data erases it, so Settings has export and
import for moving between devices or keeping a backup.

## Progress model

Two different things are tracked, and the UI keeps them apart:

- **Studied** — you have worked the card at least once. Moves immediately, and
  drives the lesson progress bars.
- **Mastered** — the card has survived a couple of spaced reviews (Leitner box
  2 or higher). Deliberately slower, because one correct look is not learning.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play the phrase |
| `S` | Play slowly |
| `←` / `→` | Previous / next card |
| `1` / `2` | Mark "needs work" / "got it" |

## Browser support

Needs a modern browser with ES modules. Speech playback uses the Web Speech
API and requires a Vietnamese voice installed on the device (Settings explains
how to add one per platform). Recording uses `MediaRecorder` and needs
microphone permission; it is unavailable on some older iOS versions, and the
rest of the app works without it.

## Layout

```
index.html        app shell
css/styles.css    styles, light and dark
js/data.js        lesson content, tone definitions, tone detection
js/storage.js     progress, Leitner scheduling, streaks
js/audio.js       speech playback and recording
js/app.js         routing, rendering, study loop
```

Content lives entirely in `js/data.js`. Tones are derived from the diacritics
at runtime, so adding a card only means writing the Vietnamese, the English and
a respelling — keep the respelling's space-separated chunk count equal to the
number of Vietnamese syllables and the per-syllable breakdown builds itself.
