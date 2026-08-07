/**
 * App shell: routing, rendering and the study loop.
 *
 * Routes are hash-based so the whole thing runs from a static host or even a
 * local file, and so the learner's position is in the URL as well as in
 * storage — a bookmark resumes exactly where they were.
 */

import { LESSONS, LESSON_BY_ID, TONES, TOTAL_CARDS, VOWEL_KEY, cardId, syllablesOf } from './data.js';
import * as store from './storage.js';
import { settings } from './storage.js';
import * as audio from './audio.js';
import { initOffline } from './offline.js';

const app = document.getElementById('app');

/* ---------------------------------------------------------------- helpers */

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function toneChip(toneKey) {
  const t = TONES[toneKey];
  return `<span class="tone-chip" style="--tone:${t.colour}">
    <svg viewBox="0 0 36 24" aria-hidden="true"><path d="${t.contour}"/></svg>
    <span>${t.name}</span>
  </span>`;
}

function progressRing(pct, size = 40) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}"/>
  </svg>`;
}

function navigate(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

/**
 * Index of the first card in a lesson the learner hasn't studied yet.
 * Falls back to 0 when the lesson is fully covered, so re-opening it starts
 * a clean pass rather than dead-ending on the completion screen.
 */
function firstUnstudied(lesson) {
  const i = lesson.items.findIndex((_, idx) => !store.isSeen(cardId(lesson.id, idx)));
  return i === -1 ? 0 : i;
}

/* ------------------------------------------------------------------- home */

function renderHome() {
  const place = store.getPlace();
  const due = store.dueCards().length;
  // Coverage and mastery are tracked separately: "studied" moves the moment
  // you work a card, while "mastered" only counts cards that have survived
  // a couple of spaced reviews. Conflating them made a finished lesson read
  // as zero progress.
  const seenTotal = LESSONS.reduce((n, l) => n + store.lessonProgress(l).seen, 0);
  const knownTotal = LESSONS.reduce((n, l) => n + store.lessonProgress(l).known, 0);

  let resumeHtml = '';
  if (place && LESSON_BY_ID[place.lessonId]) {
    const lesson = LESSON_BY_ID[place.lessonId];
    const item = lesson.items[place.index];
    resumeHtml = `
      <button class="resume card-surface" data-go="#/lesson/${lesson.id}/${place.index}">
        <div class="resume-label">Pick up where you left off</div>
        <div class="resume-lesson">${lesson.icon} ${esc(lesson.title)}</div>
        <div class="resume-item">${item ? esc(item.vi) : ''} <span>· card ${place.index + 1} of ${lesson.items.length}</span></div>
        <div class="resume-cta">Continue →</div>
      </button>`;
  }

  const streak = store.currentStreak();

  const lessonCards = LESSONS.map((l) => {
    const p = store.lessonProgress(l);
    // The bar tracks coverage so it responds to the work you just did; the
    // mastered count is called out separately.
    const pct = p.total ? p.seen / p.total : 0;
    const meta = p.seen
      ? `${p.seen} of ${p.total} studied${p.known ? ` · ${p.known} mastered` : ''}`
      : `${p.total} cards`;
    // Fresh lesson opens its intro; a part-finished one picks up at the first
    // card you haven't worked yet rather than restarting from the top.
    const target = p.seen ? firstUnstudied(l) : 'intro';
    return `<button class="lesson-card card-surface" data-go="#/lesson/${l.id}/${target}">
      <div class="lesson-icon">${l.icon}</div>
      <div class="lesson-body">
        <div class="lesson-title">${esc(l.title)}</div>
        <div class="lesson-sub">${esc(l.subtitle)}</div>
        <div class="bar"><i style="width:${Math.round(pct * 100)}%"></i></div>
        <div class="lesson-meta">${meta}</div>
      </div>
      ${progressRing(pct, 34)}
    </button>`;
  }).join('');

  return `
    <section class="hero">
      <h1>Tania Lea B learning Vietnamese</h1>
      <p class="lede">Vietnamese for Australians — built around how the words actually sound.</p>
      <div class="stat-row">
        <div class="stat"><b>${seenTotal}<small>/${TOTAL_CARDS}</small></b><span>studied</span></div>
        <div class="stat"><b>${knownTotal}</b><span>mastered</span></div>
        <div class="stat"><b>${streak}</b><span>day streak</span></div>
      </div>
    </section>

    ${resumeHtml}

    <div class="quick-row">
      <button class="quick card-surface" data-go="#/review">
        <span class="quick-icon">🔁</span>
        <span><b>Review</b><small>${due ? `${due} card${due === 1 ? '' : 's'} ready` : 'Nothing due yet'}</small></span>
      </button>
      <button class="quick card-surface" data-go="#/ears">
        <span class="quick-icon">👂</span>
        <span><b>Tone training</b><small>Hear the six tones apart</small></span>
      </button>
    </div>

    <h2 class="section-head">Lessons</h2>
    <div class="lesson-list">${lessonCards}</div>

    <h2 class="section-head">How to read the respellings</h2>
    <div class="key card-surface">
      <p class="key-intro">Respellings are written for an Australian ear. Because we don't pronounce our r's, "er" is a very close match for Vietnamese <b>ơ</b>.</p>
      <dl>${VOWEL_KEY.map((k) => `<div><dt>${esc(k.sym)}</dt><dd>${esc(k.as)}</dd></div>`).join('')}</dl>
    </div>`;
}

/* ----------------------------------------------------------------- lesson */

let recordingState = { active: false, clip: null };

function renderCard(lesson, index, { reviewQueue = null } = {}) {
  const item = lesson.items[index];
  const id = cardId(lesson.id, index);
  const sylls = syllablesOf(item);
  const card = store.getCard(id);
  const north = settings.dialect === 'north';

  const syllHtml = sylls.map((s, i) => {
    const t = TONES[s.tone];
    return `<button class="syll" data-say="${esc(s.text)}" style="--tone:${t.colour}" title="Tap to hear this syllable">
      <span class="syll-vi">${esc(s.text)}</span>
      ${s.respell ? `<span class="syll-re">${esc(s.respell)}</span>` : ''}
      <svg class="syll-contour" viewBox="0 0 36 24" aria-hidden="true"><path d="${t.contour}"/></svg>
      <span class="syll-tone">${t.name}</span>
    </button>`;
  }).join('');

  const toneHints = [...new Set(sylls.map((s) => s.tone))]
    .map((k) => `<li>${toneChip(k)} <span>${esc(TONES[k].hint)}</span></li>`)
    .join('');

  const dialectNote = north && item.northNote
    ? `<p class="note north"><b>Northern:</b> ${esc(item.northNote)}</p>`
    : (!north && item.northNote ? `<p class="note north"><b>Up north they'd say:</b> ${esc(item.northNote)}</p>` : '');

  const total = reviewQueue ? reviewQueue.ids.length : lesson.items.length;
  const position = reviewQueue ? reviewQueue.index + 1 : index + 1;

  // Be upfront when playback can't work, rather than shipping dead buttons.
  const speakable = audio.canSpeak();
  const audioWarning = speakable ? '' : `
    <div class="audio-warning">
      <b>No Vietnamese voice on this device.</b>
      Playback is switched off — an English voice would teach you the wrong sounds.
      The written cues below still work, and you can still record yourself.
      <button class="linkish" data-go="#/settings">How to add a voice →</button>
    </div>`;
  const dis = speakable ? '' : ' disabled';

  return `
    <div class="lesson-top">
      <button class="back" data-go="#/">← Lessons</button>
      <div class="lesson-crumb">${lesson.icon} ${esc(lesson.title)}</div>
      <div class="counter">${position} / ${total}</div>
    </div>
    <div class="bar lesson-bar"><i style="width:${Math.round((position / total) * 100)}%"></i></div>

    <article class="card card-surface" data-card="${id}">
      <div class="card-en">${esc(item.en)}</div>
      <h2 class="card-vi" data-say="${esc(item.vi)}" title="Tap to hear it">${esc(item.vi)}</h2>
      <div class="card-re">${esc(item.respell)}</div>

      ${audioWarning}

      <div class="controls">
        <button class="btn primary" data-act="play"${dis}>▶ Play</button>
        <button class="btn" data-act="slow"${dis}>🐢 Slow</button>
        <button class="btn" data-act="syllables"${dis}>🎵 Syllable by syllable</button>
      </div>

      <div class="sylls">${syllHtml}</div>

      ${item.note ? `<p class="note">${esc(item.note)}</p>` : ''}
      ${dialectNote}

      <details class="tone-help"${card ? '' : ' open'}>
        <summary>Tone cues in this ${sylls.length > 1 ? 'phrase' : 'word'}</summary>
        <ul class="tone-hints">${toneHints}</ul>
      </details>

      <div class="record">
        <button class="btn record-btn" data-act="record">${recordingState.active ? '⏹ Stop' : '🎙 Record yourself'}</button>
        <button class="btn" data-act="playback"${recordingState.clip ? '' : ' disabled'}>🔊 Hear your take</button>
        <button class="btn" data-act="compare"${recordingState.clip ? '' : ' disabled'}>⇄ Compare</button>
      </div>
      <p class="record-hint">Recording stays on your device — nothing is uploaded.</p>
    </article>

    <div class="rate">
      <button class="btn wide again" data-act="again">Needs work</button>
      <button class="btn wide good" data-act="good">${card && card.box >= 2 ? 'Still got it' : 'Got it'}</button>
    </div>

    <div class="cardnav">
      <button class="btn ghost" data-act="prev"${position === 1 ? ' disabled' : ''}>← Previous</button>
      <button class="btn ghost" data-act="next">Skip →</button>
    </div>`;
}

function renderLessonIntro(lesson) {
  const p = store.lessonProgress(lesson);
  return `
    <div class="lesson-top">
      <button class="back" data-go="#/">← Lessons</button>
      <div class="lesson-crumb">${lesson.icon} ${esc(lesson.title)}</div>
      <div class="counter"></div>
    </div>
    <article class="card card-surface intro">
      <h2>${esc(lesson.title)}</h2>
      <p class="lede">${esc(lesson.subtitle)}</p>
      <p class="intro-body">${lesson.intro}</p>
      <button class="btn primary wide" data-go="#/lesson/${lesson.id}/0">
        ${p.seen ? 'Continue this lesson' : `Start · ${p.total} cards`}
      </button>
    </article>`;
}

function renderLessonDone(lesson) {
  const p = store.lessonProgress(lesson);
  const next = LESSONS[LESSONS.findIndex((l) => l.id === lesson.id) + 1];
  return `
    <div class="lesson-top">
      <button class="back" data-go="#/">← Lessons</button>
      <div class="lesson-crumb">${lesson.icon} ${esc(lesson.title)}</div>
      <div class="counter"></div>
    </div>
    <article class="card card-surface done">
      <div class="done-mark">✓</div>
      <h2>End of ${esc(lesson.title)}</h2>
      <p class="lede">${p.seen} of ${p.total} cards studied${p.known ? `, ${p.known} mastered` : ''}.</p>
      <p class="intro-body">Nothing counts as mastered until it has survived a couple of spaced reviews, so these will come back over the next few days — that spacing is what moves them into long-term memory.</p>
      <div class="done-actions">
        <button class="btn primary wide" data-go="#/lesson/${lesson.id}/0">Go through it again</button>
        ${next ? `<button class="btn wide" data-go="#/lesson/${next.id}/intro">Next: ${esc(next.title)} →</button>` : ''}
        <button class="btn wide" data-go="#/ears">Tone ear training</button>
        <button class="btn ghost wide" data-go="#/">Back to lessons</button>
      </div>
    </article>`;
}

/* ----------------------------------------------------------------- review */

let reviewQueue = null;
// Cards cleared since entering the review view. Held separately from the
// queue so the "finished" message survives incidental re-renders, which
// would otherwise see an empty queue and report nothing was ever due.
let reviewCleared = 0;

function startReview() {
  reviewQueue = { ids: store.dueCards(), index: 0 };
  return reviewQueue;
}

function resetReviewSession() {
  reviewQueue = null;
  reviewCleared = 0;
}

function renderReview() {
  if (!reviewQueue || reviewQueue.index >= reviewQueue.ids.length) {
    if (reviewQueue) reviewCleared += reviewQueue.ids.length;
    startReview();
  }
  if (!reviewQueue.ids.length) {
    return `
      <div class="lesson-top"><button class="back" data-go="#/">← Lessons</button>
      <div class="lesson-crumb">🔁 Review</div><div class="counter"></div></div>
      <article class="card card-surface done">
        <div class="done-mark">${reviewCleared ? '✓' : '🌱'}</div>
        <h2>${reviewCleared ? 'Review finished' : 'Nothing due right now'}</h2>
        <p class="intro-body">${reviewCleared
          ? `${reviewCleared} card${reviewCleared === 1 ? '' : 's'} cleared. Come back tomorrow and the next batch will be waiting.`
          : 'Work through a lesson first — cards appear here on a spaced schedule once you have studied them.'}</p>
        <button class="btn primary wide" data-go="#/">Back to lessons</button>
      </article>`;
  }
  const [lessonId, idx] = reviewQueue.ids[reviewQueue.index].split(':');
  const lesson = LESSON_BY_ID[lessonId];
  if (!lesson || !lesson.items[Number(idx)]) {
    // Content changed under an old save; drop the stale card and carry on.
    reviewQueue.index += 1;
    return renderReview();
  }
  return renderCard(lesson, Number(idx), { reviewQueue });
}

/* ---------------------------------------------------- tone ear training */

let ear = null;

function newEarRound() {
  const pool = ['ngang', 'huyen', 'sac', 'hoi', 'nga', 'nang'];
  const syllables = ['ma', 'la', 'ba', 'ca', 'da', 'ta'];
  const base = syllables[Math.floor(Math.random() * syllables.length)];
  const tone = pool[Math.floor(Math.random() * pool.length)];
  const forms = {
    ngang: base,
    huyen: base.replace('a', 'à'),
    sac: base.replace('a', 'á'),
    hoi: base.replace('a', 'ả'),
    nga: base.replace('a', 'ã'),
    nang: base.replace('a', 'ạ'),
  };
  ear = { ...ear, tone, text: forms[tone], answered: null, forms };
  return ear;
}

function renderEars() {
  if (!ear) ear = { score: 0, asked: 0 };
  if (!ear.text) newEarRound();

  const options = ['ngang', 'huyen', 'sac', 'hoi', 'nga', 'nang'].map((k) => {
    let cls = 'ear-opt';
    if (ear.answered) {
      if (k === ear.tone) cls += ' correct';
      else if (k === ear.answered) cls += ' wrong';
    }
    return `<button class="${cls}" data-tone="${k}" style="--tone:${TONES[k].colour}" ${ear.answered ? 'disabled' : ''}>
      <svg viewBox="0 0 36 24" aria-hidden="true"><path d="${TONES[k].contour}"/></svg>
      <b>${TONES[k].name}</b><small>${TONES[k].label}</small>
    </button>`;
  }).join('');

  // Ear training is audio-only by definition, so say so plainly instead of
  // presenting a quiz that cannot be answered.
  if (!audio.canSpeak()) {
    return `
      <div class="lesson-top">
        <button class="back" data-go="#/">← Lessons</button>
        <div class="lesson-crumb">👂 Tone training</div>
        <div class="counter"></div>
      </div>
      <article class="card card-surface done">
        <div class="done-mark">🔇</div>
        <h2>Needs a Vietnamese voice</h2>
        <p class="intro-body">This exercise plays a syllable and asks you to name the tone, so it needs a Vietnamese voice installed on your device. The lessons themselves still work without one.</p>
        <button class="btn primary wide" data-go="#/settings">How to add a voice</button>
        <button class="btn ghost wide" data-go="#/">Back to lessons</button>
      </article>`;
  }

  return `
    <div class="lesson-top">
      <button class="back" data-go="#/">← Lessons</button>
      <div class="lesson-crumb">👂 Tone training</div>
      <div class="counter">${ear.score} / ${ear.asked}</div>
    </div>
    <article class="card card-surface ear">
      <p class="lede">Play the syllable and pick the tone you hear.</p>
      <button class="btn primary big-play" data-act="ear-play">▶ Play sound</button>
      <div class="ear-grid">${options}</div>
      ${ear.answered ? `
        <div class="ear-reveal">
          <div class="ear-answer ${ear.answered === ear.tone ? 'ok' : 'no'}">
            ${ear.answered === ear.tone ? 'Correct' : 'Not quite'} — that was
            <b style="color:${TONES[ear.tone].colour}">${ear.text}</b> (${TONES[ear.tone].name}).
          </div>
          <p class="note">${esc(TONES[ear.tone].hint)}</p>
          <div class="ear-compare">
            ${Object.entries(ear.forms).map(([k, v]) => `<button class="mini" data-say="${esc(v)}" style="--tone:${TONES[k].colour}">${esc(v)}</button>`).join('')}
          </div>
          <button class="btn primary wide" data-act="ear-next">Next →</button>
        </div>` : ''}
    </article>`;
}

/* --------------------------------------------------------------- settings */

function renderSettings() {
  const status = audio.voiceStatus();
  const vi = audio.vietnameseVoices();
  const statusText = {
    unsupported: 'This browser has no speech synthesis, so playback is unavailable. Recording yourself still works.',
    loading: 'Looking for installed voices…',
    'no-vietnamese': 'No Vietnamese voice is installed. Playback would read the words with an English voice, which teaches the wrong sounds, so it is switched off. See the note below to add one.',
    ok: `Using a Vietnamese voice — ${vi.length} available.`,
  }[status];

  const voiceOpts = vi.map((v) =>
    `<option value="${esc(v.voiceURI)}"${settings.voiceURI === v.voiceURI ? ' selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`
  ).join('');

  return `
    <div class="lesson-top">
      <button class="back" data-go="#/">← Lessons</button>
      <div class="lesson-crumb">⚙️ Settings</div>
      <div class="counter"></div>
    </div>

    <section class="card card-surface">
      <h3>Pronunciation</h3>
      <label class="field">
        <span>Dialect</span>
        <select data-set="dialect">
          <option value="south"${settings.dialect === 'south' ? ' selected' : ''}>Southern (Saigon)</option>
          <option value="north"${settings.dialect === 'north' ? ' selected' : ''}>Northern (Hanoi)</option>
        </select>
      </label>
      <p class="note">Most Vietnamese-Australian communities speak southern, so that is the default and what the respellings follow.</p>
    </section>

    <section class="card card-surface">
      <h3>Audio</h3>
      <p class="note voice-status ${status}">${esc(statusText)}</p>
      ${vi.length ? `<label class="field"><span>Voice</span><select data-set="voiceURI">${voiceOpts}</select></label>` : ''}
      <label class="field">
        <span>Normal speed <i>${settings.rate.toFixed(2)}×</i></span>
        <input type="range" min="0.5" max="1.2" step="0.05" value="${settings.rate}" data-set="rate">
      </label>
      <label class="field">
        <span>Slow speed <i>${settings.slowRate.toFixed(2)}×</i></span>
        <input type="range" min="0.3" max="0.9" step="0.05" value="${settings.slowRate}" data-set="slowRate">
      </label>
      <label class="field check">
        <input type="checkbox" data-set="autoplay"${settings.autoplay ? ' checked' : ''}>
        <span>Play each card automatically when it appears</span>
      </label>
      ${status === 'no-vietnamese' ? `
        <details class="tone-help">
          <summary>How to install a Vietnamese voice</summary>
          <ul class="tone-hints plain">
            <li><b>Windows:</b> Settings → Time &amp; language → Language &amp; region → Add a language → Vietnamese, and tick Speech.</li>
            <li><b>macOS / iOS:</b> System Settings → Accessibility → Spoken Content → System Voice → Manage Voices → Vietnamese.</li>
            <li><b>Android:</b> Settings → Accessibility → Text-to-speech output → install the Vietnamese voice data.</li>
            <li><b>Chrome</b> on desktop also ships network voices — check you are online and reload.</li>
          </ul>
        </details>` : ''}
    </section>

    <section class="card card-surface">
      <h3>Your progress</h3>
      <p class="note">Progress is stored in this browser on this device. It is not sent anywhere, so clearing site data will erase it — export a copy if you want a backup.</p>
      <div class="settings-actions">
        <button class="btn" data-act="export">Export progress</button>
        <button class="btn" data-act="import">Import progress</button>
        <button class="btn danger" data-act="reset">Reset everything</button>
      </div>
      <input type="file" accept="application/json" hidden data-import-file>
    </section>`;
}

/* ---------------------------------------------------------------- routing */

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  if (!parts.length) return { view: 'home' };
  if (parts[0] === 'lesson') {
    const lesson = LESSON_BY_ID[parts[1]];
    if (!lesson) return { view: 'home' };
    if (parts[2] === 'intro' || parts[2] === undefined) return { view: 'intro', lesson };
    if (parts[2] === 'done') return { view: 'done', lesson };
    const index = Number(parts[2]);
    if (!Number.isInteger(index) || index < 0) return { view: 'intro', lesson };
    if (index >= lesson.items.length) return { view: 'done', lesson };
    return { view: 'card', lesson, index };
  }
  if (parts[0] === 'review') return { view: 'review' };
  if (parts[0] === 'ears') return { view: 'ears' };
  if (parts[0] === 'settings') return { view: 'settings' };
  return { view: 'home' };
}

let current = null;

function render() {
  audio.stopSpeaking();
  const route = parseRoute();
  const changedCard = !current || current.view !== route.view
    || current.lesson?.id !== route.lesson?.id || current.index !== route.index;
  if (changedCard) {
    audio.revokeClip();
    recordingState = { active: false, clip: null };
  }
  // Arriving at review from anywhere else starts a fresh session, so the
  // "cards cleared" tally counts this visit rather than accumulating.
  if (route.view === 'review' && current?.view !== 'review') resetReviewSession();
  current = route;

  let html;
  switch (route.view) {
    case 'intro': html = renderLessonIntro(route.lesson); break;
    case 'card': html = renderCard(route.lesson, route.index); break;
    case 'done': html = renderLessonDone(route.lesson); break;
    case 'review': html = renderReview(); break;
    case 'ears': html = renderEars(); break;
    case 'settings': html = renderSettings(); break;
    default: html = renderHome();
  }
  app.innerHTML = html;
  app.scrollTop = 0;
  window.scrollTo(0, 0);
  document.getElementById('nav-settings')?.classList.toggle('active', route.view === 'settings');

  if (route.view === 'card') {
    store.setPlace(route.lesson.id, route.index);
    if (settings.autoplay && audio.voiceStatus() === 'ok') {
      audio.speak(route.lesson.items[route.index].vi);
    }
  }
  if (route.view === 'review' && reviewQueue?.ids.length) {
    const [lid, idx] = reviewQueue.ids[reviewQueue.index]?.split(':') || [];
    if (lid) store.setPlace(lid, Number(idx));
  }
}

/* ----------------------------------------------------------------- events */

function advance(delta) {
  if (current.view === 'review') {
    reviewQueue.index += delta;
    if (reviewQueue.index < 0) reviewQueue.index = 0;
    render();
    return;
  }
  const next = current.index + delta;
  if (next < 0) return;
  navigate(`#/lesson/${current.lesson.id}/${next}`);
}

function currentCardRef() {
  if (current.view === 'review') {
    const [lid, idx] = reviewQueue.ids[reviewQueue.index].split(':');
    return { lesson: LESSON_BY_ID[lid], index: Number(idx) };
  }
  return { lesson: current.lesson, index: current.index };
}

async function toggleRecording(btn) {
  try {
    if (audio.isRecording()) {
      const clip = await audio.stopRecording();
      recordingState = { active: false, clip };
      render();
      // Hearing yourself straight back is the whole point, so play it.
      if (clip) new Audio(clip).play().catch(() => {});
    } else {
      await audio.startRecording();
      recordingState.active = true;
      btn.textContent = '⏹ Stop';
      btn.classList.add('recording');
    }
  } catch (err) {
    recordingState.active = false;
    alert(
      err && err.name === 'NotAllowedError'
        ? 'Microphone access was blocked. Allow it in your browser settings to record yourself.'
        : `Could not record: ${err.message}`
    );
    render();
  }
}

app.addEventListener('click', async (e) => {
  const goEl = e.target.closest('[data-go]');
  if (goEl) return navigate(goEl.dataset.go);

  const sayEl = e.target.closest('[data-say]');
  if (sayEl) return void audio.speak(sayEl.dataset.say, { slow: true });

  const toneEl = e.target.closest('[data-tone]');
  if (toneEl && current.view === 'ears' && !ear.answered) {
    ear.answered = toneEl.dataset.tone;
    ear.asked += 1;
    if (ear.answered === ear.tone) ear.score += 1;
    store.touchStreak();
    render();
    return;
  }

  const actEl = e.target.closest('[data-act]');
  if (!actEl) return;
  const act = actEl.dataset.act;

  if (act === 'ear-play') return void audio.speak(ear.text, { slow: true });
  if (act === 'ear-next') {
    newEarRound();
    render();
    await audio.speak(ear.text, { slow: true });
    return;
  }

  if (current.view === 'card' || current.view === 'review') {
    const { lesson, index } = currentCardRef();
    const item = lesson.items[index];

    switch (act) {
      case 'play': return void audio.speak(item.vi);
      case 'slow': return void audio.speak(item.vi, { slow: true });
      case 'syllables':
        return void audio.speakSyllables(syllablesOf(item).map((s) => s.text));
      case 'record': return void toggleRecording(actEl);
      case 'playback':
        if (recordingState.clip) new Audio(recordingState.clip).play().catch(() => {});
        return;
      case 'compare':
        await audio.speak(item.vi, { slow: true });
        await new Promise((r) => setTimeout(r, 350));
        if (recordingState.clip) {
          const a = new Audio(recordingState.clip);
          await a.play().catch(() => {});
        }
        return;
      case 'good':
      case 'again':
        store.review(cardId(lesson.id, index), act === 'good');
        advance(1);
        return;
      case 'prev': return advance(-1);
      case 'next': return advance(1);
    }
  }

  if (current.view === 'settings') {
    if (act === 'reset') {
      if (confirm('Erase all progress, streaks and settings on this device? This cannot be undone.')) {
        store.resetProgress();
        navigate('#/');
      }
      return;
    }
    if (act === 'export') {
      const blob = new Blob([store.exportProgress()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `vietnamese-progress-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    }
    if (act === 'import') {
      app.querySelector('[data-import-file]')?.click();
      return;
    }
  }
});

app.addEventListener('change', (e) => {
  const fileInput = e.target.closest('[data-import-file]');
  if (fileInput?.files?.[0]) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        store.importProgress(reader.result);
        alert('Progress restored.');
        navigate('#/');
      } catch (err) {
        alert(`Could not read that file: ${err.message}`);
      }
    };
    reader.readAsText(fileInput.files[0]);
    return;
  }

  const setEl = e.target.closest('[data-set]');
  if (!setEl) return;
  const key = setEl.dataset.set;
  if (key === 'voiceURI') audio.setVoice(setEl.value);
  else if (setEl.type === 'checkbox') settings[key] = setEl.checked;
  else if (setEl.type === 'range') settings[key] = Number(setEl.value);
  else settings[key] = setEl.value;
  store.save();
  if (setEl.type !== 'range') render();
});

// Live-update the slider read-outs without a full re-render.
app.addEventListener('input', (e) => {
  const setEl = e.target.closest('input[type="range"][data-set]');
  if (!setEl) return;
  const out = setEl.parentElement.querySelector('i');
  if (out) out.textContent = `${Number(setEl.value).toFixed(2)}×`;
});

// Keyboard shortcuts for desktop drilling.
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  if (current?.view !== 'card' && current?.view !== 'review') return;
  const { lesson, index } = currentCardRef();
  const item = lesson.items[index];
  if (e.key === ' ') { e.preventDefault(); audio.speak(item.vi); }
  else if (e.key === 's') audio.speak(item.vi, { slow: true });
  else if (e.key === 'ArrowRight') advance(1);
  else if (e.key === 'ArrowLeft') advance(-1);
  else if (e.key === '1') { store.review(cardId(lesson.id, index), false); advance(1); }
  else if (e.key === '2') { store.review(cardId(lesson.id, index), true); advance(1); }
});

document.addEventListener('storage-unavailable', () => {
  if (document.querySelector('.storage-warning')) return;
  document.body.prepend(el(`<div class="storage-warning">Your browser is blocking local storage, so progress won't be saved between visits. Private browsing is the usual cause.</div>`));
}, { once: true });

window.addEventListener('hashchange', render);
// Voices often arrive after first paint. Re-render the views whose controls
// depend on them so buttons enable themselves once a voice shows up.
audio.onVoicesChanged(() => {
  if (['settings', 'card', 'review', 'ears'].includes(current?.view)) render();
});

store.touchStreak();
render();
initOffline();
