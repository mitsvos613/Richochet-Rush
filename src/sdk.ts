import type { AudioEngine } from './audio';

type CrazyApi = {
  init?: () => void | Promise<void>;
  game?: {
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    loadingStart?: () => void;
    loadingStop?: () => void;
    happytime?: () => void;
    requestAd?: (type: 'midgame' | 'rewarded', callbacks: { adStarted: () => void; adFinished: () => void; adError: () => void }) => void;
  };
};

declare global { interface Window { CrazyGames?: { SDK?: CrazyApi }; } }

function safeCall(callback?: () => void) {
  try { callback?.(); } catch { /* Host SDKs are optional and must not own the game loop. */ }
}

export class GameSdk {
  private api: CrazyApi | undefined;
  private loadPromise: Promise<void> | null = null;

  constructor(private audio: AudioEngine) {}

  async load() {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = new Promise((resolve) => {
      const existing = window.CrazyGames?.SDK;
      if (existing) { this.initialize(existing).finally(resolve); return; }
      if (location.protocol === 'file:' || !navigator.onLine) { resolve(); return; }
      const script = document.createElement('script');
      script.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
      script.async = true;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        const api = window.CrazyGames?.SDK;
        if (api) this.initialize(api).finally(resolve);
        else resolve();
      };
      const timeout = window.setTimeout(finish, 1800);
      script.onload = finish;
      script.onerror = finish;
      document.head.append(script);
    });
    return this.loadPromise;
  }

  private async initialize(api: CrazyApi) {
    this.api = api;
    try {
      await Promise.race([
        Promise.resolve(api.init?.()),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
      ]);
    } catch { /* SDK initialization is optional. */ }
  }

  gameplayStart() { safeCall(() => this.api?.game?.gameplayStart?.()); }
  gameplayStop() { safeCall(() => this.api?.game?.gameplayStop?.()); }
  loadingStart() { safeCall(() => this.api?.game?.loadingStart?.()); }
  loadingStop() { safeCall(() => this.api?.game?.loadingStop?.()); }
  happytime() { safeCall(() => this.api?.game?.happytime?.()); }

  requestAd(type: 'midgame' | 'rewarded', timeoutMs = 7000): Promise<boolean> {
    return new Promise((resolve) => {
      let finished = false;
      const wasMuted = this.audio.isMuted();
      const complete = (watched: boolean) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timeout);
        this.audio.setMuted(wasMuted);
        this.audio.resume().catch(() => undefined);
        resolve(watched);
      };
      const timeout = window.setTimeout(() => complete(false), timeoutMs);
      this.audio.setMuted(true);
      try {
        const request = this.api?.game?.requestAd;
        if (!request) { complete(false); return; }
        request.call(this.api?.game, type, { adStarted: () => this.audio.setMuted(true), adFinished: () => complete(true), adError: () => complete(false) });
      } catch { complete(false); }
    });
  }

  static readNumber(key: string, fallback = 0): number {
    try { const value = Number(localStorage.getItem(key)); return Number.isFinite(value) ? value : fallback; }
    catch { return fallback; }
  }

  static write(key: string, value: string | number) {
    try { localStorage.setItem(key, String(value)); } catch { /* Storage can be disabled in embedded contexts. */ }
  }
}