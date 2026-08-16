import { clickhouse } from '../db/client';

export type Settings = {
  discord_webhook_url?: string;
  speedtest_threshold_mbps?: string;
  subnet?: string;
  subnet_size?: string;
  router_admin_user?: string;
  router_admin_pass?: string;
  adguard_username?: string;
  adguard_password?: string;
  admin_username?: string;
  admin_password_hash?: string;
  /** Auto-detected during setup wizard — the host machine's real LAN IP */
  host_lan_ip?: string;
};

// Internal cache to avoid querying DB constantly for every check
let settingsCache: Record<string, string> | null = null;
let lastFetchTime = 0;
const CACHE_TTL = 30 * 1000; // 30 seconds

/**
 * Fetch all settings from the database (merged with process.env as fallback)
 */
export async function getSettings(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && settingsCache && Date.now() - lastFetchTime < CACHE_TTL) {
    return settingsCache;
  }

  try {
    const res = await clickhouse.query({
      query: 'SELECT key, value FROM settings FINAL',
      format: 'JSONEachRow',
    });
    const rows = await res.json<{ key: string; value: string }>();
    
    const dbSettings: Record<string, string> = {};
    for (const row of rows) {
      dbSettings[row.key] = row.value;
    }

    settingsCache = {
      discord_webhook_url: dbSettings.discord_webhook_url ?? process.env.DISCORD_WEBHOOK_URL ?? '',
      speedtest_threshold_mbps: dbSettings.speedtest_threshold_mbps ?? process.env.SPEEDTEST_THRESHOLD_MBPS ?? '10',
      subnet: dbSettings.subnet ?? process.env.SUBNET ?? '192.168.0',
      subnet_size: dbSettings.subnet_size ?? process.env.SUBNET_SIZE ?? '254',
      router_admin_user: dbSettings.router_admin_user ?? process.env.ROUTER_ADMIN_USER ?? 'admin',
      router_admin_pass: dbSettings.router_admin_pass ?? process.env.ROUTER_ADMIN_PASS ?? 'admin',
      adguard_username: dbSettings.adguard_username ?? process.env.ADGUARD_USERNAME ?? '',
      adguard_password: dbSettings.adguard_password ?? process.env.ADGUARD_PASSWORD ?? '',
      admin_username: dbSettings.admin_username ?? '',
      admin_password_hash: dbSettings.admin_password_hash ?? '',
      host_lan_ip: dbSettings.host_lan_ip ?? process.env.HOST_LAN_IP ?? '',
    };
    
    lastFetchTime = Date.now();
    return settingsCache;
  } catch (error) {
    console.error('Failed to fetch settings from DB:', error);
    // Fallback to environment variables
    return {
      discord_webhook_url: process.env.DISCORD_WEBHOOK_URL ?? '',
      speedtest_threshold_mbps: process.env.SPEEDTEST_THRESHOLD_MBPS ?? '10',
      subnet: process.env.SUBNET ?? '192.168.0',
      subnet_size: process.env.SUBNET_SIZE ?? '254',
      router_admin_user: process.env.ROUTER_ADMIN_USER ?? 'admin',
      router_admin_pass: process.env.ROUTER_ADMIN_PASS ?? 'admin',
      adguard_username: process.env.ADGUARD_USERNAME ?? '',
      adguard_password: process.env.ADGUARD_PASSWORD ?? '',
      admin_username: '',
      admin_password_hash: '',
      host_lan_ip: process.env.HOST_LAN_IP ?? '',
    };
  }

}

/**
 * Fetch a single setting
 */
export async function getSetting(key: keyof Settings): Promise<string> {
  const settings = await getSettings();
  return settings[key] ?? '';
}

/**
 * Update multiple settings in the database
 */
export async function updateSettings(newSettings: Partial<Settings>) {
  const valuesToInsert = Object.entries(newSettings)
    .filter(([_, value]) => value !== undefined)
    .map(([key, value]) => {
      // Escape strings for SQL
      const safeKey = key.replace(/'/g, "''");
      const safeVal = String(value).replace(/'/g, "''");
      return `('${safeKey}', '${safeVal}')`;
    });

  if (valuesToInsert.length === 0) return;

  const query = `
    INSERT INTO settings (key, value)
    VALUES ${valuesToInsert.join(', ')}
  `;

  await clickhouse.command({ query });
  
  // Force cache refresh on next read
  lastFetchTime = 0;
}
