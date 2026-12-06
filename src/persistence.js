import { STORAGE_KEY, migrateSnapshot, reopenByBusinessDate, saveSnapshot } from './domain.js';

export function loadSnapshot(seedFactory, storage = globalThis.localStorage, key = STORAGE_KEY) {
  let raw = null;
  try {
    raw = storage.getItem(key);
  } catch (error) {
    console.error(error);
    return {
      state: null,
      rawSnapshot: null,
      error: `No se pudo acceder al almacenamiento local: ${error.message}`,
    };
  }

  if (raw === null) {
    const seed = reopenByBusinessDate(seedFactory());
    try {
      saveSnapshot(seed, storage, key);
      return { state: seed, rawSnapshot: null };
    } catch (error) {
      console.error(error);
      return { state: seed, rawSnapshot: null, warning: `No se pudo guardar la semilla local: ${error.message}` };
    }
  }

  let parsed;
  let migrated;
  try {
    parsed = JSON.parse(raw);
    migrated = migrateSnapshot(parsed);
  } catch (error) {
    console.error(error);
    return {
      state: null,
      rawSnapshot: raw,
      error: `No se pudieron leer o validar los datos guardados: ${error.message}`,
    };
  }

  const reopened = reopenByBusinessDate(migrated);
  if (migrated === parsed && reopened === migrated) return { state: migrated, rawSnapshot: null };
  try {
    saveSnapshot(reopened, storage, key);
    return { state: reopened, rawSnapshot: null };
  } catch (error) {
    console.error(error);
    return {
      state: migrated,
      rawSnapshot: null,
      warning: `La copia es válida, pero no se pudo guardar la migración o reapertura: ${error.message}`,
    };
  }
}
