const SETTINGS_KEY = 'decodify.settings.v1';

export interface SettingsData {
  music: boolean;
  sfx: boolean;
  /** 'auto' follows each level's theme; otherwise forces a background theme. */
  environment: 'auto' | 'meadow' | 'cave' | 'dusk' | 'night';
  /** Playable hero variant (tint). Index into HERO_TINTS. */
  hero: number;
}

export const HERO_NAMES = ['Explorer', 'Ruby', 'Violet', 'Mint'] as const;
export const HERO_TINTS = [0xffffff, 0xffb347, 0xb18cff, 0x7ef2d0] as const;
export const HERO_COUNT = HERO_TINTS.length;

/**
 * Player-facing options (audio toggles today, more later).
 * Persisted like the save file and the tuning overrides. Audio itself is
 * challenge 11 — these flags are what that feature reads.
 */
class Settings {
  music = true;
  sfx = true;
  environment: SettingsData['environment'] = 'auto';
  hero = 0;

  private static readonly ENVIRONMENTS: SettingsData['environment'][] = [
    'auto',
    'meadow',
    'cave',
    'dusk',
    'night',
  ];

  cycleEnvironment(): void {
    const i = Settings.ENVIRONMENTS.indexOf(this.environment);
    this.environment = Settings.ENVIRONMENTS[(i + 1) % Settings.ENVIRONMENTS.length];
    this.save();
  }

  cycleHero(): void {
    this.hero = (this.hero + 1) % HERO_COUNT;
    this.save();
  }

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<SettingsData>;
      if (typeof data.music === 'boolean') this.music = data.music;
      if (typeof data.sfx === 'boolean') this.sfx = data.sfx;
      if (typeof data.environment === 'string' && Settings.ENVIRONMENTS.includes(data.environment as SettingsData['environment'])) {
        this.environment = data.environment as SettingsData['environment'];
      }
      if (typeof data.hero === 'number' && data.hero >= 0 && data.hero < HERO_COUNT) {
        this.hero = data.hero;
      }
    } catch {
      // Corrupt settings should never stop the game booting.
    }
  }

  save(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({
          music: this.music,
          sfx: this.sfx,
          environment: this.environment,
          hero: this.hero,
        }),
      );
    } catch {
      // Ignore quota/private-mode errors.
    }
  }

  toggleMusic(): void {
    this.music = !this.music;
    this.save();
  }

  toggleSfx(): void {
    this.sfx = !this.sfx;
    this.save();
  }
}

export const settings = new Settings();
