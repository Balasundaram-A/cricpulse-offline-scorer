import { getDatabase } from '../adapter';
import { generateId, nowIso } from '../../utils/id';

export interface AppSettingsData {
  theme: 'light' | 'dark';
  onboardingCompleted: boolean;
  deviceId: string;
  deviceName: string;
  hapticsEnabled: boolean;
  confirmEndOfOver: boolean;
}

const DEFAULT_SETTINGS: Omit<AppSettingsData, 'deviceId'> = {
  theme: 'light',
  onboardingCompleted: false,
  deviceName: 'Scorer Device',
  hapticsEnabled: true,
  confirmEndOfOver: false,
};

export const settingsRepo = {
  async getAll(): Promise<AppSettingsData> {
    const db = await getDatabase();
    const rows = await db.query<{ key: string; value: string }>('SELECT key, value FROM app_settings');
    const map = new Map<string, string>(rows.map((r) => [r.key, r.value]));

    let deviceId = map.get('device_id');
    if (!deviceId) {
      deviceId = generateId();
      await db.execute(
        'INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)',
        ['device_id', deviceId, nowIso()]
      );
    }

    return {
      theme: map.get('theme') === 'dark' ? 'dark' : DEFAULT_SETTINGS.theme,
      onboardingCompleted: map.get('onboarding_completed') === 'true',
      deviceId,
      deviceName: map.get('device_name') || DEFAULT_SETTINGS.deviceName,
      hapticsEnabled: map.get('haptics_enabled') !== 'false',
      confirmEndOfOver: map.get('confirm_end_of_over') === 'true',
    };
  },

  async set(key: string, value: string): Promise<void> {
    const db = await getDatabase();
    await db.execute('INSERT OR REPLACE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)', [
      key,
      value,
      nowIso(),
    ]);
  },
};

