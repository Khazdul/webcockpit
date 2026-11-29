// Public surface of the settings module (ADR 0010 "Settings").
export * from './types';
export { migrateAppearance, migrateCharacter, migrateComm, migrateDockLook, migrateGroup, migrateInput, migrateLayout, migrateMapper, migrateOutput, migrateSettings, migrateSpotlights, migrateTimers, migrateWeather, migrateWindows } from './migrate';
export type { MigrateOptions } from './migrate';
export {
  MIRROR_KEY,
  SETTINGS_KEY,
  type SettingsListener,
  SettingsStore,
  type SettingsStoreOptions,
  type SettingsUpdate,
  readAppearanceMirror,
} from './store';
