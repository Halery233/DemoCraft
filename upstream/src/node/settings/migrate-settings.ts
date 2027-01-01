import { defaultSettings } from './default-settings';
import type { Settings } from './settings';
import { changeSettings } from './write-settings';
import { getAllMigrations } from './get-all-migrations';
import { CURRENT_SCHEMA_VERSION } from './schema-version';
import type { Migration } from './migration';

function getMigrationsForUpgrade(migrations: Migration[], currentSchemaVersion: number) {
  return migrations.filter((migration) => {
    return migration.schemaVersion > currentSchemaVersion && migration.schemaVersion <= CURRENT_SCHEMA_VERSION;
  });
}

export function migrateSettings(): Promise<Settings> {
  return changeSettings(async (settings, fresh) => {
    // A fresh install also needs migrations for machine-specific settings such as locale.
    const version = fresh ? 0 : settings.schemaVersion;
    if (version > CURRENT_SCHEMA_VERSION) return structuredClone(defaultSettings);
    if (version === CURRENT_SCHEMA_VERSION) return undefined;

    const migrations = getMigrationsForUpgrade(await getAllMigrations(), version);
    for (const migration of migrations) {
      await migration.run(settings);
    }
    settings.schemaVersion = CURRENT_SCHEMA_VERSION;
    return settings;
  }, true);
}
