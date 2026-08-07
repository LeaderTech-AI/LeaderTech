/**
 * Speech playback and learner recording.
 *
 * Playback uses the browser's built-in speech synthesis. Vietnamese voice
 * availability varies a lot by platform, so `voiceStatus()` reports what we
 * actually found and the UI degrades honestly rather than silently playing
 * an English voice mangling Vietnamese.
 *
 * Recording uses MediaRecorder purely locally — audio never leaves the
 * device, is never uploaded, and is dropped when you move to the next card.
 */

import { settings, save } from './storage.js';

let voices = [];
let settled = false; // true once we've stopped expecting more voices to appear
const listeners = new Set();

function refreshVoices() {
  voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
  if (voices.length) settled = true;
  listeners.forEach((fn) => fn());
}

if (window.speechSynthesis) {
  refreshVoices();
  // Chrome populates the list asynchronously and fires this once ready.
  window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
  // Safari sometimes never fires the event; poll briefly as a backstop. If
  // the list is still empty when the poll expires we stop reporting
  // "loading" and tell the learner plainly that there is no voice, rather
  // than leaving a spinner up forever.
  let tries = 0;
  const poll = setInterval(() => {
    if (voices.length || ++tries > 20) {
      clearInterval(poll);
      settled = true;
      listeners.forEach((fn) => fn());
    } else {
      refreshVoices();
    }
  }, 250);
} else {
  settled = true;
}

export function onVoicesChanged(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function vietnameseVoices() {
  return voices.filter((v) => /^vi\b|vi[-_]VN/i.test(v.lang));
}

export function allVoices() {
  return voices;
}

export function voiceStatus() {
  if (!window.speechSynthesis) return 'unsupported';
  if (!settled) return 'loading';
  return vietnameseVoices().length ? 'ok' : 'no-vietnamese';
}

export function canSpeak() {
  return voiceStatus() === 'ok';
}

function pickVoice() {
  const vi = vietnameseVoices();
  if (settings.voiceURI) {
    const chosen = voices.find((v) => v.voiceURI === settings.voiceURI);
    if (chosen) return chosen;
  }
  return vi[0] || null;
}

/**
 * Speaks Vietnamese text. Resolves when playback finishes so callers can
 * chain syllables without guessing at timings.
 */
export function speak(text, { slow = false, rate } = {}) {
  return new Promise((resolve) => {
    const voice = pickVoice();
    // Deliberately refuse rather than fall back to the default voice: an
    // English synth reading "phở" teaches the wrong sounds, which is worse
    // for a pronunciation course than no audio at all. The UI shows the
    // learner how to install a real Vietnamese voice instead.
    if (!window.speechSynthesis || !voice) {
      document.dispatchEvent(new CustomEvent('no-vietnamese-voice'));
      return resolve(false);
    }
    window.speechSynthesis.cancel();

    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang || 'vi-VN';
    u.rate = rate ?? (slow ? settings.slowRate : settings.rate);
    u.pitch = 1;

    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      resolve(ok);
    };
    u.onend = () => finish(true);
    u.onerror = () => finish(false);
    // Chrome can drop long utterances silently; a generous timeout keeps
    // any chained playback from stalling forever.
    setTimeout(() => finish(false), 1000 + text.length * 400);

    window.speechSynthesis.speak(u);
  });
}

/** Speaks each syllable in turn with a gap, for the tone-by-tone drill. */
export async function speakSyllables(syllables, gapMs = 420) {
  for (const s of syllables) {
    await speak(s, { slow: true });
    await new Promise((r) => setTimeout(r, gapMs));
  }
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel();
}

export function setVoice(voiceURI) {
  settings.voiceURI = voiceURI || null;
  save();
}

/* -------------------------------------------------------------- recording */

let recorder = null;
let chunks = [];
let stream = null;
let lastClipUrl = null;

export function canRecord() {
  return !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
}

export async function startRecording() {
  if (!canRecord()) throw new Error('Recording is not supported in this browser.');
  stopSpeaking();
  stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  recorder.start();
}

export function stopRecording() {
  return new Promise((resolve) => {
    if (!recorder || recorder.state === 'inactive') return resolve(null);
    recorder.onstop = () => {
      // Release the mic so the browser's recording indicator switches off.
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      recorder = null;
      revokeClip();
      lastClipUrl = URL.createObjectURL(blob);
      resolve(lastClipUrl);
    };
    recorder.stop();
  });
}

export function isRecording() {
  return !!recorder && recorder.state === 'recording';
}

/** Frees the previous clip's object URL; clips are per-card and disposable. */
export function revokeClip() {
  if (lastClipUrl) {
    URL.revokeObjectURL(lastClipUrl);
    lastClipUrl = null;
  }
}

export function currentClip() {
  return lastClipUrl;
}
