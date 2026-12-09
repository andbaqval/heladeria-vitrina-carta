import { STORAGE_KEY, migrateSnapshot, reopenByBusinessDate, validateSnapshot } from './domain.js';

export function saveSnapshot(state) {
  validateSnapshot(state);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  return state;
}

export function loadSnapshot(seedFactory) {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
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
      saveSnapshot(seed);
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
    saveSnapshot(reopened);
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
