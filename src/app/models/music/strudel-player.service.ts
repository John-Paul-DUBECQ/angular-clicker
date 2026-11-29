import { Injectable } from '@angular/core';

interface StrudelApi {
  evaluate: (code: string) => Promise<unknown>;
  hush: () => void;
}

/**
 * Charge Strudel dans le navigateur et joue un morceau.
 * Le script vient du CDN : la lecture a besoin d'un accès réseau la première fois.
 */
@Injectable({ providedIn: 'root' })
export class StrudelPlayerService {
  private booted: Promise<StrudelApi> | null = null;
  private lastError: string | null = null;

  getError(): string | null {
    return this.lastError;
  }

  play(code: string): void {
    this.lastError = null;
    void this.start(code);
  }

  hush(): void {
    const api = (window as Window & { __strudel?: StrudelApi }).__strudel;
    try {
      api?.hush();
    } catch {
      /* Strudel n'est pas encore prêt. */
    }
  }

  private async start(code: string): Promise<void> {
    if (typeof document === 'undefined') return;
    try {
      const api = await this.boot();
      await api.evaluate(code);
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : 'Lecture impossible';
      console.warn('[Strudel]', this.lastError);
    }
  }

  private boot(): Promise<StrudelApi> {
    if (this.booted) return this.booted;
    this.booted = new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Strudel n\'a pas répondu')), 20000);
      const finish = () => {
        window.clearTimeout(timeout);
        const api = (window as Window & { __strudel?: StrudelApi }).__strudel;
        if (!api) {
          reject(new Error('Strudel est introuvable'));
          return;
        }
        resolve(api);
      };
      window.addEventListener('strudel-ready', finish, { once: true });
      const script = document.createElement('script');
      script.type = 'module';
      script.textContent = `
        import { initStrudel, evaluate, hush } from 'https://unpkg.com/@strudel/web@1.3.0/dist/index.mjs';
        const ready = initStrudel();
        window.__strudel = {
          evaluate: async (code) => { await ready; return evaluate(code); },
          hush: () => { try { hush(); } catch (error) { /* pas encore démarré */ } }
        };
        window.dispatchEvent(new Event('strudel-ready'));
      `;
      script.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Impossible de charger Strudel'));
      };
      document.head.appendChild(script);
    });
    this.booted.catch(() => {
      this.booted = null;
    });
    return this.booted;
  }
}
