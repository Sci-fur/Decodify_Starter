const SETTINGS_KEY = 'decodify.settings.v1';

export interface SettingsData {
  music: boolean;
  sfx: boolean;
}

/**
 * Player-facing options (audio toggles today, more later).
 * Persisted like the save file and the tuning overrides. Audio itself is
 * challenge 11 — these flags are what that feature reads.
 */
class Settings {
  music = true;
  sfx = true;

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
    } catch {
      // Corrupt settings should never stop the game booting.
    }
  }

  save(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ music: this.music, sfx: this.sfx }));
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
