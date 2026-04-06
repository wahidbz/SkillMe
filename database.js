import { initFirebaseIfConfigured } from './firebase.js';

const PROFILE_KEY = 'skillme_profiles';
const BOARD_KEY = 'skillme_leaderboard';
const DAILY_KEY = 'skillme_daily_claims';

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export class DatabaseManager {
  constructor() {
    this.remote = null;
  }

  async init() {
    this.remote = await initFirebaseIfConfigured();
    return this.remote;
  }

  defaultProfile(user) {
    return {
      id: user.id,
      username: user.username,
      score: 0,
      coins: 0,
      level: 1,
      highScore: 0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }

  async ensureProfile(user) {
    if (this.remote?.enabled) {
      const { firestoreApi, db } = this.remote;
      const ref = firestoreApi.doc(db, 'users', user.id);
      const snap = await firestoreApi.getDoc(ref);
      const base = this.defaultProfile(user);
      const profile = snap.exists() ? { ...base, ...snap.data(), username: user.username } : base;
      await firestoreApi.setDoc(ref, { ...profile, updatedAt: firestoreApi.serverTimestamp() }, { merge: true });
      return profile;
    }

    const profiles = readJson(PROFILE_KEY, {});
    profiles[user.id] = { ...(profiles[user.id] || this.defaultProfile(user)), username: user.username, id: user.id };
    writeJson(PROFILE_KEY, profiles);
    return profiles[user.id];
  }

  async saveProgress(userId, patch) {
    if (this.remote?.enabled) {
      const { firestoreApi, db } = this.remote;
      const ref = firestoreApi.doc(db, 'users', userId);
      await firestoreApi.setDoc(ref, { ...patch, updatedAt: firestoreApi.serverTimestamp() }, { merge: true });
      return patch;
    }

    const profiles = readJson(PROFILE_KEY, {});
    profiles[userId] = { ...(profiles[userId] || {}), ...patch, updatedAt: Date.now() };
    writeJson(PROFILE_KEY, profiles);
    return profiles[userId];
  }

  async submitScore(user, payload) {
    const entry = {
      id: `${user.id}-${Date.now()}`,
      userId: user.id,
      username: user.username,
      score: payload.score,
      mode: payload.mode,
      level: payload.level,
      dateKey: todayKey(),
      createdAt: Date.now()
    };

    if (this.remote?.enabled) {
      const { firestoreApi, db } = this.remote;
      await firestoreApi.addDoc(firestoreApi.collection(db, 'leaderboard'), {
        ...entry,
        createdAt: firestoreApi.serverTimestamp()
      });
      await firestoreApi.setDoc(firestoreApi.doc(db, 'users', user.id), {
        username: user.username,
        highScore: payload.highScore,
        score: payload.score,
        level: payload.unlockLevel,
        updatedAt: firestoreApi.serverTimestamp()
      }, { merge: true });
    } else {
      const board = readJson(BOARD_KEY, []);
      board.push(entry);
      board.sort((a, b) => b.score - a.score);
      writeJson(BOARD_KEY, board.slice(0, 200));
    }

    return entry;
  }

  async getLeaderboards() {
    if (this.remote?.enabled) {
      const { firestoreApi, db } = this.remote;
      const globalQ = firestoreApi.query(
        firestoreApi.collection(db, 'leaderboard'),
        firestoreApi.orderBy('score', 'desc'),
        firestoreApi.limit(10)
      );
      const dailyQ = firestoreApi.query(
        firestoreApi.collection(db, 'leaderboard'),
        firestoreApi.where('dateKey', '==', todayKey()),
        firestoreApi.orderBy('score', 'desc'),
        firestoreApi.limit(10)
      );
      const [globalSnap, dailySnap] = await Promise.all([
        firestoreApi.getDocs(globalQ),
        firestoreApi.getDocs(dailyQ)
      ]);

      return {
        global: globalSnap.docs.map((doc) => doc.data()),
        daily: dailySnap.docs.map((doc) => doc.data())
      };
    }

    const board = readJson(BOARD_KEY, []);
    const daily = board.filter((item) => item.dateKey === todayKey());
    return {
      global: board.slice(0, 10),
      daily: daily.slice(0, 10)
    };
  }

  async claimDailyReward(user) {
    const amount = 75;
    const dateKey = todayKey();

    if (this.remote?.enabled) {
      const { firestoreApi, db } = this.remote;
      const rewardRef = firestoreApi.doc(db, 'daily_rewards', `${user.id}_${dateKey}`);
      const snap = await firestoreApi.getDoc(rewardRef);
      if (snap.exists()) return { ok: false, amount: 0, dateKey };
      await firestoreApi.setDoc(rewardRef, {
        userId: user.id,
        username: user.username,
        amount,
        dateKey,
        createdAt: firestoreApi.serverTimestamp()
      });
      await firestoreApi.setDoc(firestoreApi.doc(db, 'users', user.id), {
        coins: firestoreApi.increment(amount),
        updatedAt: firestoreApi.serverTimestamp()
      }, { merge: true });
      return { ok: true, amount, dateKey };
    }

    const claimed = readJson(DAILY_KEY, {});
    if (claimed[user.id] === dateKey) return { ok: false, amount: 0, dateKey };
    claimed[user.id] = dateKey;
    writeJson(DAILY_KEY, claimed);
    return { ok: true, amount, dateKey };
  }
}
