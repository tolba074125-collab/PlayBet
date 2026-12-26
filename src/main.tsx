import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  const origin = window.location.origin;
  const pageUrl = origin + window.location.pathname;

  const setMeta = (selector: string, attr: 'content' | 'href', value: string) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  };

  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', pageUrl);

  let ogUrl = document.querySelector('meta[property="og:url"]');
  if (!ogUrl) {
    ogUrl = document.createElement('meta');
    ogUrl.setAttribute('property', 'og:url');
    document.head.appendChild(ogUrl);
  }
  ogUrl.setAttribute('content', pageUrl);

  setMeta('meta[property="og:image"]', 'content', `${origin}/og-image.jpg`);
  setMeta('meta[name="twitter:image"]', 'content', `${origin}/og-image.jpg`);

  const jsonLdEl = document.getElementById('playbet-jsonld');
  if (jsonLdEl && jsonLdEl.textContent) {
    try {
      const data = JSON.parse(jsonLdEl.textContent);
      if (Array.isArray(data['@graph'])) {
        data['@graph'] = data['@graph'].map((node: Record<string, unknown>) => {
          const next: Record<string, unknown> = {...node, url: origin + '/'};
          if (typeof next.logo === 'string' && next.logo.startsWith('/')) {
            next.logo = origin + next.logo;
          }
          if (typeof next.image === 'string' && next.image.startsWith('/')) {
            next.image = origin + next.image;
          }
          return next;
        });
        jsonLdEl.textContent = JSON.stringify(data);
      }
    } catch {
      // Leave static JSON-LD intact if parsing fails
    }
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisterError() {
      // Ignore registration restrictions inside sandboxed preview iframes
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
