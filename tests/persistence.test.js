import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeed, STORAGE_KEY } from '../src/domain.js';
import { loadSnapshot } from '../src/persistence.js';

function quietErrors(callback) {
  const original = console.error;
  console.error = () => {};
  try {
    return callback();
  } finally {
    console.error = original;
  }
}

test('copia local inválida se rechaza sin reemplazarla por la semilla', () => {
  const raw = '{"schemaVersion":99}';
  let writes = 0;
  const storage = {
    getItem: () => raw,
    setItem: () => { writes += 1; },
  };
  const loaded = quietErrors(() => loadSnapshot(createSeed, storage));

  assert.equal(loaded.state, null);
  assert.equal(loaded.rawSnapshot, raw);
  assert.equal(writes, 0);
});

test('copia importada con familia inválida se rechaza y conserva exactamente el contenido anterior', () => {
  const invalid = createSeed();
  invalid.entities.find((item) => item.name === 'Limón').family = 'Familia desconocida';
  const raw = JSON.stringify(invalid);
  let stored = raw;
  let writes = 0;
  const storage = {
    getItem: () => stored,
    setItem: (_key, value) => {
      writes += 1;
      stored = value;
    },
  };
  const loaded = quietErrors(() => loadSnapshot(createSeed, storage));

  assert.equal(loaded.state, null);
  assert.equal(loaded.rawSnapshot, raw);
  assert.equal(stored, raw);
  assert.equal(writes, 0);
});

test('la semilla solo se guarda cuando la clave no existe', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const loaded = loadSnapshot(createSeed, storage, STORAGE_KEY);

  assert.ok(loaded.state);
  assert.equal(JSON.parse(values.get(STORAGE_KEY)).schemaVersion, 2);
  assert.equal(loadSnapshot(createSeed, storage, STORAGE_KEY).state.entities.length, loaded.state.entities.length);
});

test('la semilla inicial reabre agotados con fecha anterior antes de persistir', () => {
  const seed = createSeed();
  const lemon = seed.entities.find((item) => item.name === 'Limón');
  lemon.status = 'agotado';
  lemon.outSince = '2000-01-01';
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };

  const loaded = loadSnapshot(() => seed, storage, STORAGE_KEY);

  assert.equal(loaded.state.entities.find((item) => item.name === 'Limón').status, 'in_vitrina');
  assert.equal(loaded.state.entities.find((item) => item.name === 'Limón').outSince, null);
  assert.equal(JSON.parse(values.get(STORAGE_KEY)).entities.find((item) => item.name === 'Limón').status, 'in_vitrina');
});

test('una copia v1 válida se migra y persiste antes de usarla', () => {
  const seed = createSeed();
  const values = new Map([[STORAGE_KEY, JSON.stringify({
    schemaVersion: 1,
    entities: seed.entities.map(({ id, type, name, family, price }) => ({ id, type, name, family, price })),
  })]]);
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const loaded = loadSnapshot(createSeed, storage, STORAGE_KEY);

  assert.equal(loaded.state.schemaVersion, 2);
  assert.deepEqual(loaded.state.entities.map((item) => item.id), seed.entities.map((item) => item.id));
  assert.equal(JSON.parse(values.get(STORAGE_KEY)).schemaVersion, 2);
});

test('si falla la escritura de reapertura, conserva el snapshot anterior', () => {
  const seed = createSeed();
  const lemon = seed.entities.find((item) => item.name === 'Limón');
  lemon.status = 'agotado';
  lemon.outSince = '2000-01-01';
  const raw = JSON.stringify(seed);
  const storage = {
    getItem: () => raw,
    setItem: () => { throw new Error('QuotaExceededError'); },
  };
  const loaded = quietErrors(() => loadSnapshot(createSeed, storage));

  assert.equal(loaded.state.entities.find((item) => item.name === 'Limón').status, 'agotado');
  assert.match(loaded.warning, /no se pudo guardar/);
});
