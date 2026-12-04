import { StorageAdapter } from './StorageAdapter';
import { WebStorageAdapter } from './WebStorageAdapter';
import { TauriStorageAdapter } from './TauriStorageAdapter';

let storageInstance: StorageAdapter | null = null;
let migrationComplete = false;

/**
 * Gets the singleton instance of the StorageAdapter.
 * Initializes it if it doesn't exist.
 */
export const getStorageAdapter = (): StorageAdapter => {
  if (storageInstance) {
    if (!migrationComplete) {
      console.warn('[Storage] Adapter accessed before migration completed');
    }
    return storageInstance;
  }

  // The desktop app keeps files; a browser keeps IndexedDB.
  storageInstance = '__TAURI_INTERNALS__' in window ? new TauriStorageAdapter() : new WebStorageAdapter();

  return storageInstance;
};

let migration: Promise<void> | null = null;

/**
 * Runs the storage migration once per page load, however many times it's
 * called (StrictMode runs App's effect twice; two concurrent migrations would
 * each rewrite the same projects). Resolves even if migration fails, so the
 * app can still start.
 */
export const runStorageMigration = (): Promise<void> => {
  if (!migration) {
    const adapter = storageInstance ?? getStorageAdapter();
    migration = adapter
      .migrate()
      .catch((err: unknown) => console.error('[Storage] Migration failed', err))
      .finally(() => { migrationComplete = true; });
  }
  return migration;
};
