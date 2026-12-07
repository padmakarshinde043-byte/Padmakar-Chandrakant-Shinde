import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Prevent browser "Install to Home Screen" / "Install App" prompts across mobile & desktop
if (typeof window !== 'undefined') {
  window.addEventListener(
    'beforeinstallprompt',
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true }
  );

  // Auto-recover once if a stale cached tab attempts to load a deleted chunk hash after a new deployment
  const recoverFromStaleChunkError = () => {
    try {
      const key = 'mahasangh_chunk_reload_ts';
      const lastTs = Number(sessionStorage.getItem(key) || '0');
      if (Date.now() - lastTs < 15000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch {}
    window.location.reload();
  };

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    recoverFromStaleChunkError();
  });

  window.addEventListener('unhandledrejection', (event) => {
    const msg = String((event.reason && (event.reason.message || event.reason)) || '');
    if (
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed/i.test(
        msg
      )
    ) {
      recoverFromStaleChunkError();
    }
  });

  // Register Service Worker for Web Push Notifications and check immediately for newer SW builds
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch((err) => {
          console.warn('Mahasangh Service Worker registration failed:', err);
        });
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
