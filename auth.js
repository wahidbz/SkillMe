import { initPi, isPiEnvironment, loginWithPi } from './pi.js';

const CACHE_KEY = 'skillme_auth_user';

export class AuthManager {
  constructor() {
    this.user = null;
  }

  async init() {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) {
      this.user = JSON.parse(cached);
      return this.user;
    }

    if (isPiEnvironment()) {
      await initPi();
    }

    return this.ensureGuest();
  }

  async loginPreferred() {
    try {
      const piUser = await loginWithPi();
      if (piUser) {
        this.user = piUser;
        localStorage.setItem(CACHE_KEY, JSON.stringify(piUser));
        return piUser;
      }
    } catch (error) {
      console.warn('Pi login failed, using guest profile.', error);
    }

    return this.ensureGuest();
  }

  ensureGuest() {
    if (!this.user) {
      const cachedGuestId = localStorage.getItem('skillme_guest_id') || `guest-${crypto.randomUUID?.() || Date.now()}`;
      localStorage.setItem('skillme_guest_id', cachedGuestId);
      this.user = {
        id: cachedGuestId,
        username: 'Guest Player',
        provider: 'guest'
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(this.user));
    }
    return this.user;
  }

  getCurrentUser() {
    return this.user || this.ensureGuest();
  }

  logout() {
    localStorage.removeItem(CACHE_KEY);
    this.user = null;
    return this.ensureGuest();
  }
}
