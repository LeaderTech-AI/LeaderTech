/**
 * Service worker registration, update prompting and the offline indicator.
 *
 * Updates are offered rather than applied: swapping the app out from under
 * someone part-way through a lesson would be worse than a short delay, so a
 * new version waits until the learner accepts it.
 */

const SW_URL = new URL('../sw.js', import.meta.url);

function banner(className, html) {
  const existing = document.querySelector(`.${className}`);
  if (existing) return existing;
  const node = document.createElement('div');
  node.className = className;
  node.innerHTML = html;
  document.body.prepend(node);
  return node;
}

// Set only when the learner accepts an update, so the controllerchange that
// follows is ours. The worker also claims clients on first install, which
// fires the same event — reloading on that would bounce every first visit.
let updateAccepted = false;

function showUpdatePrompt(worker) {
  const node = banner(
    'app-banner update',
    `<span>A new version of the app is ready.</span>
     <button type="button" data-reload>Reload</button>
     <button type="button" class="dismiss" data-dismiss aria-label="Dismiss">✕</button>`
  );
  node.querySelector('[data-reload]').addEventListener('click', () => {
    node.remove();
    updateAccepted = true;
    worker.postMessage('skip-waiting');
  });
  node.querySelector('[data-dismiss]').addEventListener('click', () => node.remove());
}

function watchConnection() {
  const sync = () => {
    const offline = !navigator.onLine;
    const existing = document.querySelector('.app-banner.offline');
    if (offline && !existing) {
      banner('app-banner offline', '<span>Offline — everything still works, and your progress is saved here.</span>');
    } else if (!offline && existing) {
      existing.remove();
    }
  };
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  sync();
}

export function initOffline() {
  watchConnection();

  // Service workers need a secure context, so this is a no-op when the app is
  // opened straight off the filesystem. Everything else still works there.
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register(SW_URL, {
        scope: new URL('./', SW_URL).pathname,
      });

      // A worker already waiting means an update landed on a previous visit.
      if (reg.waiting && navigator.serviceWorker.controller) showUpdatePrompt(reg.waiting);

      reg.addEventListener('updatefound', () => {
        const incoming = reg.installing;
        if (!incoming) return;
        incoming.addEventListener('statechange', () => {
          // Only prompt when replacing a live worker; on a first install
          // there is nothing to interrupt and nothing to announce.
          if (incoming.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdatePrompt(incoming);
          }
        });
      });

      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!updateAccepted || reloading) return;
        reloading = true;
        location.reload();
      });
    } catch {
      // An unavailable worker only costs offline support, so fail quietly.
    }
  });
}
