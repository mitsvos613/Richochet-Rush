import { arenas } from './arenas';
import { GameSdk } from './sdk';

export const UPGRADE_DEFS = {
  thrusters: { name: 'Thrusters', description: 'Faster launches', costs: [90, 180, 320] },
  stabilizer: { name: 'Fuse Stabilizer', description: 'More time on every parcel', costs: [110, 220, 360] },
  dampener: { name: 'Bank Dampener', description: 'Soften hazard hits', costs: [100, 200, 340] },
  magnet: { name: 'Magnet Dock', description: 'Wider delivery radius', costs: [85, 170, 300] },
} as const;

export type UpgradeId = keyof typeof UPGRADE_DEFS;

interface CareerData {
  cash: number;
  upgrades: Record<UpgradeId, number>;
  overclock: boolean;
  medals: number[];
}

const STORAGE_KEY = 'ricochet-rush-career';
const freshData = (): CareerData => ({
  cash: 120,
  upgrades: { thrusters: 0, stabilizer: 0, dampener: 0, magnet: 0 },
  overclock: false,
  medals: Array(arenas.length).fill(0),
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function loadData(): CareerData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshData();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return freshData();
    const defaults = freshData();
    const savedUpgrades = isRecord(parsed.upgrades) ? parsed.upgrades : {};
    const savedMedals = Array.isArray(parsed.medals) ? parsed.medals : [];
    const upgrades = { ...defaults.upgrades };
    for (const id of Object.keys(UPGRADE_DEFS) as UpgradeId[]) {
      const value = savedUpgrades[id];
      if (typeof value === 'number' && Number.isInteger(value)) upgrades[id] = Math.max(0, Math.min(3, value));
    }
    return {
      cash: typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) ? Math.max(0, Math.floor(parsed.cash)) : defaults.cash,
      upgrades,
      overclock: parsed.overclock === true,
      medals: Array.from({ length: arenas.length }, (_, index) => {
        const medal = savedMedals[index];
        return typeof medal === 'number' && Number.isInteger(medal) ? Math.max(0, Math.min(3, medal)) : 0;
      }),
    };
  } catch {
    return freshData();
  }
}

export class Career {
  private data = loadData();

  get cash() { return this.data.cash; }
  get overclock() { return this.data.overclock; }
  get medals() { return [...this.data.medals]; }
  level(id: UpgradeId) { return this.data.upgrades[id]; }

  purchase(id: UpgradeId): boolean {
    const level = this.data.upgrades[id];
    const cost = UPGRADE_DEFS[id].costs[level];
    if (cost === undefined || this.data.cash < cost) return false;
    this.data.cash -= cost;
    this.data.upgrades[id] += 1;
    this.save();
    return true;
  }

  setOverclock(enabled: boolean) {
    this.data.overclock = enabled;
    this.save();
  }

  earn(amount: number) {
    this.data.cash += Math.max(0, Math.floor(amount));
    this.save();
  }

  recordRoute(route: number, medal: number) {
    if (route < 0 || route >= this.data.medals.length) return 0;
    const improvement = Math.max(0, Math.min(3, medal) - this.data.medals[route]);
    if (improvement === 0) return 0;
    this.data.medals[route] += improvement;
    const bonus = improvement * 25;
    this.data.cash += bonus;
    this.save();
    return bonus;
  }

  private save() {
    GameSdk.write(STORAGE_KEY, JSON.stringify(this.data));
  }
}
