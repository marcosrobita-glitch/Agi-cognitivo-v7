import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { FirebaseProvider } from './contexts/FirebaseContext';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import './index.css';

// Prevent synchronous ResizeObserver feedback loops across canvas/layout libraries
if (typeof window !== 'undefined') {
  if (typeof window.ResizeObserver === 'function') {
    const NativeResizeObserver = window.ResizeObserver;
    window.ResizeObserver = class SafeResizeObserver extends NativeResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        let rafId: number | null = null;
        super((entries, observer) => {
          if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
          }
          rafId = window.requestAnimationFrame(() => {
            rafId = null;
            callback(entries, observer);
          });
        });
      }
    };
  }

  window.addEventListener(
    'error',
    (event) => {
      if (
        typeof event.message === 'string' &&
        event.message.includes('ResizeObserver loop')
      ) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true
  );
}

// Manage PWA Service Worker safely without breaking dev or restricted iframe contexts
try {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    if (process.env.NODE_ENV === 'production') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').then(
          (reg) => {
            reg.update().catch(() => {});
          },
          () => {}
        );
      });
    } else {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => {
          reg.unregister().catch(() => {});
        });
      }).catch(() => {});
    }
  }
} catch {
  // Ignore ServiceWorker access errors inside sandboxed iframes
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <AppErrorBoundary>
        <FirebaseProvider>
          <App />
        </FirebaseProvider>
      </AppErrorBoundary>
    </StrictMode>,
  );
}
