/**
 * Progress persistence.
 *
 * Everything lives in one localStorage key so a save is a single atomic write.
 * The state records three separate things:
 *   - `place`  : exactly where the learner was, so we can drop them back there
 *   - `cards`  : per-card Leitner box + due date, driving the review queue
 *   - `streak` : day-to-day consistency
 *
 * Writes are debounced because card interactions come in bursts, but we also
 * flush on page hide so closing the tab mid-lesson never loses your spot.
 */

const KEY = 'tvo.progress.v1';
const SETTINGS_KEY = 'tvo.settings.v1';

/** Leitner intervals in days, indexed by box. Box 0 is "just learned". */
const INTERVALS = [0, 1, 3, 7, 16, 35];
export const MAX_BOX = INTERVALS.length - 1;

const DEFAULT_STATE = {
  place: null, // { lessonId, index }
  cards: {}, // cardId -> { box, due, seen, lapses }
  streak: { count: 0, lastDay: null, best: 0 },
  stats: { cardsStudied: 0, sessions: 0 },
  lastVisit: null,
};

const DEFAULT_SETTINGS = {
  dialect: 'south', // 'south' | 'north'
  rate: 0.85, // TTS playback rate for normal speed
  slowRate: 0.5,
  voiceURI: null,
  autoplay: true, // speak a card automatically when it appears
};

function today() {
  // Local calendar day, so a streak rolls over at the learner's midnight.
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    // Merge rather than replace, so a state saved by an older build still
    // loads once new fields are added.
    return { ...structuredClone(fallback), ...JSON.parse(raw) };
  } catch {
    return structuredClone(fallback);
  }
}

export const state = read(KEY, DEFAULT_STATE);
export const settings = read(SETTINGS_KEY, DEFAULT_SETTINGS);

let pending = null;
let storageWorks = true;

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full quota. Everything still works for this
    // session; the UI warns once so the learner is not surprised later.
    storageWorks = false;
    document.dispatchEvent(new CustomEvent('storage-unavailable'));
  }
}

export function save() {
  if (pending) clearTimeout(pending);
  pending = setTimeout(flush, 250);
}

export function flush() {
  if (pending) {
    clearTimeout(pending);
    pending = null;
  }
  state.lastVisit = Date.now();
  write(KEY, state);
  write(SETTINGS_KEY, settings);
}

export function isStorageWorking() {
  return storageWorks;
}

// Never lose a spot to a closed tab or a backgrounded phone.
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
});

/* ------------------------------------------------------------------ place */

export function setPlace(lessonId, index) {
  state.place = { lessonId, index, at: Date.now() };
  // Written straight through rather than debounced: this is the one value a
  // learner actively relies on surviving an abrupt close, and it changes at
  // most once per card view, so there is nothing to batch.
  flush();
}

export function getPlace() {
  return state.place;
}

export function clearPlace() {
  state.place = null;
  save();
}

/* ------------------------------------------------------------------ cards */

export function getCard(id) {
  return state.cards[id] || null;
}

export function isKnown(id) {
  const c = state.cards[id];
  return !!c && c.box >= 2;
}

export function isSeen(id) {
  return !!state.cards[id];
}

/**
 * Records a review. `good` promotes the card to the next Leitner box;
 * a miss knocks it back to box 0 so it comes round again quickly.
 */
export function review(id, good) {
  const existing = state.cards[id];
  const box = good ? Math.min((existing?.box ?? -1) + 1, MAX_BOX) : 0;
  const due = today();
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + INTERVALS[box]);

  state.cards[id] = {
    box,
    due: `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}`,
    seen: (existing?.seen ?? 0) + 1,
    lapses: (existing?.lapses ?? 0) + (good ? 0 : 1),
    last: due,
  };
  state.stats.cardsStudied += 1;
  touchStreak();
  save();
}

/** Cards whose due date has arrived, hardest (lowest box) first. */
export function dueCards() {
  const now = today();
  return Object.entries(state.cards)
    .filter(([, c]) => daysBetween(c.due, now) >= 0)
    .sort((a, b) => a[1].box - b[1].box || a[1].due.localeCompare(b[1].due))
    .map(([id]) => id);
}

export function lessonProgress(lesson) {
  let seen = 0;
  let known = 0;
  lesson.items.forEach((_, i) => {
    const id = `${lesson.id}:${i}`;
    if (isSeen(id)) seen += 1;
    if (isKnown(id)) known += 1;
  });
  return { seen, known, total: lesson.items.length };
}

/* ----------------------------------------------------------------- streak */

export function touchStreak() {
  const now = today();
  const s = state.streak;
  if (s.lastDay === now) return;
  const gap = s.lastDay ? daysBetween(s.lastDay, now) : null;
  s.count = gap === 1 ? s.count + 1 : 1;
  s.lastDay = now;
  s.best = Math.max(s.best || 0, s.count);
  save();
}

/** A streak is only current if it was touched today or yesterday. */
export function currentStreak() {
  const s = state.streak;
  if (!s.lastDay) return 0;
  const gap = daysBetween(s.lastDay, today());
  return gap <= 1 ? s.count : 0;
}

/* ------------------------------------------------------------------ admin */

export function resetProgress() {
  Object.assign(state, structuredClone(DEFAULT_STATE));
  flush();
}

export function exportProgress() {
  return JSON.stringify({ state, settings }, null, 2);
}

export function importProgress(json) {
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object' || !parsed.state) {
    throw new Error('That file does not look like a saved progress file.');
  }
  Object.assign(state, structuredClone(DEFAULT_STATE), parsed.state);
  if (parsed.settings) Object.assign(settings, parsed.settings);
  flush();
}
