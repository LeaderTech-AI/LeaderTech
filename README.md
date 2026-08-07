# Tania Lea B learning Vietnamese

A web app for Australian English speakers learning Vietnamese, built around
pronunciation rather than vocabulary lists. It remembers exactly where you
stopped and drops you back there next time.

There is no build step, no bundler and no dependencies — plain ES modules, so
it runs from any static host (GitHub Pages, S3).

```bash
npx http-server -p 8080 .   # or: python3 -m http.server 8080
```

It has to be **served**, not opened as a file. Browsers block ES module
imports over `file://` as cross-origin requests, so double-clicking
`index.html` renders a blank page. Use the single-file build below if you
want something you can just open.

## Single-file offline build

`tania-lea-b-vietnamese.html` is the whole app — content, styles and code — in
one file with nothing external. Double-click it and it runs: no server, no
install, no internet, at any time. Copy it to a phone, a USB stick or an email
attachment and it still works.

```bash
node build-standalone.mjs     # regenerates it from js/ and css/
```

The build flattens the ES modules into one classic script (rebuilding the
`store` and `audio` namespaces from each module's real export list) and
inlines the CSS. Edit the files in `js/` and re-run it — do not hand-edit the
generated HTML.

Everything works in that file: lessons, tone contours, recording yourself,
spaced review, and progress that resumes where you left off. `localStorage`
functions on `file://`, so your place is remembered between sessions. The
service worker is omitted, since a local file has nothing to cache.

Two caveats specific to this build. Progress is stored per file location, so
moving the file resets it — Settings → Export gives you a backup you can
re-import. And a browser treats all `file://` pages as one origin, so progress
is shared with any other local page that uses the same storage keys.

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
- **Works offline.** A service worker precaches the whole app on first visit.

## Offline

After one visit the app runs with no connection at all — every lesson, the
review queue, recording and your progress. Nothing here needs a server:
speech uses voices installed on the device, recording is local, and progress
lives in `localStorage`. A quiet banner appears when you lose connection to
confirm nothing is broken.

It also installs to a phone home screen (Add to Home Screen / Install) and
launches full-screen from there.

New versions are offered rather than applied: when an update is cached, a
banner asks before reloading, so the app never swaps out mid-lesson. Accepting
it reloads and clears the old cache.

Because service workers need a secure context, offline support activates over
`http://localhost` or any HTTPS host. Opening `index.html` directly off the
filesystem still runs the app — it just skips the caching layer.

**Changing files?** Bump `VERSION` in `sw.js`, otherwise returning visitors
keep the cached copy. Any file you add also needs listing in `ASSETS` there.

## Deployment

`.github/workflows/deploy-pages.yml` publishes the repository root to GitHub
Pages on every push to the default branch, and can be run manually from the
Actions tab. There is no build step — the files are uploaded as they are, and
the upload action excludes `.git` and `.github` on its own.

The site is served from a subdirectory:

```
https://leadertech-ai.github.io/LeaderTech/
```

Everything in the app uses relative paths for that reason, and the service
worker resolves its scope and asset list against its own location, so the app
works from a subpath and from a domain root without changes.

**One-time setup.** Pages has to be switched on by hand first, under Settings
→ Pages → Source. The workflow's `GITHUB_TOKEN` can deploy to Pages but cannot
create the Pages site, so runs fail with `Resource not accessible by
integration` until the site exists.

Selecting **GitHub Actions** as the source on a repository that has never had
Pages enabled can deadlock: the setting does not create the site, so the
workflow keeps failing on `Get Pages site … Not Found`. Selecting **Deploy
from a branch** does create it. Two ways out:

- *Simplest.* Set Source to **Deploy from a branch**, branch = the default
  branch, folder = **/ (root)**. The app lives at the repository root, so this
  publishes it directly and the Actions workflow is not needed at all.
- *Or, to use the workflow.* Set Source to **Deploy from a branch** first to
  bring the site into existence, then switch it to **GitHub Actions**. The
  workflow succeeds from then on.

`.nojekyll` at the repository root matters for the branch-based option: it
stops Pages running the files through Jekyll, which is not wanted for a
hand-written static app. It is harmless for the Actions-based deploy, which
never invokes Jekyll.

Two things to know about repository visibility:

- Pages on a **private** repository requires GitHub Pro or higher. On a free
  plan the repository has to be public.
- A Pages site is **publicly reachable either way**. Restricting a site to
  people with repository access is a GitHub Enterprise Cloud feature, so
  publishing from a private repository does not keep the site private.

**Deploying an update.** Push to the default branch. Returning visitors keep
the cached version until they accept the update banner, so bump `VERSION` in
`sw.js` as part of any change to a cached file, or they will not be offered
the new build at all.

If the default branch is ever renamed, update the `branches:` filter in the
workflow or deploys will silently stop firing.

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
index.html             app shell
manifest.webmanifest   installable-app metadata
sw.js                  service worker (offline precache)
icons/                 app icons
css/styles.css         styles, light and dark
js/data.js             lesson content, tone definitions, tone detection
js/storage.js          progress, Leitner scheduling, streaks
js/audio.js            speech playback and recording
js/offline.js          worker registration, update prompt, offline banner
js/app.js              routing, rendering, study loop
```

Content lives entirely in `js/data.js`. Tones are derived from the diacritics
at runtime, so adding a card only means writing the Vietnamese, the English and
a respelling — keep the respelling's space-separated chunk count equal to the
number of Vietnamese syllables and the per-syllable breakdown builds itself.
