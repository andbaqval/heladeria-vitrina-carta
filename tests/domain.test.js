import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSeed,
  executeCommand,
  reopenByBusinessDate,
  migrateSnapshot,
  validateSnapshot,
  decideProposal,
  createProposal,
  reconcileSnapshot,
  recordRejectedCommand,
  saveSnapshot,
} from '../src/domain.js';
import { makeSeedWithHistory } from '../src/demoSeed.js';

const find = (state, name) => state.entities.find((item) => item.name === name);

test('semilla contiene el catálogo y sus estados iniciales', () => {
  const seed = createSeed();
  assert.equal(seed.entities.filter((item) => item.type === 'sabor').length, 24);
  assert.equal(seed.entities.filter((item) => item.type === 'postre').length, 6);
  assert.equal(find(seed, 'Mango').status, 'agotado');
  assert.equal(find(seed, 'Sambayón').status, 'agotado');
  assert.equal(find(seed, 'Piña colada').status, 'temporada');
  assert.equal(find(seed, 'Arándanos').status, 'temporada');
  assert.equal(find(seed, 'Crema del cielo').status, 'temporada');
});

test('reapertura cambia agotados por fecha y conserva fuera de temporada; es idempotente', () => {
  const seed = createSeed();
  seed.entities = seed.entities.map((item) =>
    item.name === 'Limón' || item.name === 'Sambayón'
      ? { ...item, status: 'agotado', outSince: '2026-11-23' }
      : item
  );
  const date = new Date(2026, 10, 24, 12);
  const reopened = reopenByBusinessDate(seed, date);
  assert.equal(find(reopened, 'Limón').status, 'in_vitrina');
  assert.equal(find(reopened, 'Piña colada').status, 'temporada');
  assert.equal(find(reopened, 'Sambayón').status, 'in_vitrina');
  assert.equal(reopenByBusinessDate(reopened, date), reopened);
});

test('mismo id y datos aplica una sola vez; mismo id con datos distintos se rechaza', () => {
  const seed = createSeed();
  const lemon = find(seed, 'Limón');
  const command = {
    id: 'cmd-test-1',
    type: 'set_status',
    entityId: lemon.id,
    actorProfile: 'Operación',
    date: new Date(2026, 10, 24).toISOString(),
    expectedRevision: seed.revision,
    data: { status: 'agotado', reason: 'Fin de turno' },
  };
  const first = executeCommand(seed, command);
  assert.equal(first.state.revision, seed.revision + 1);
  const second = executeCommand(first.state, command);
  assert.equal(second.duplicate, true);
  assert.equal(second.state.events.length, first.state.events.length);
  assert.throws(
    () => executeCommand(first.state, { ...command, data: { status: 'temporada', reason: 'Cambio distinto' } }),
    /otros datos/
  );
});

test('alta de producto pasa por el motor, deja trazabilidad y se aplica una sola vez', () => {
  const seed = createSeed();
  const entity = {
    id: 'fl-albahaca-frutales-al-agua',
    type: 'sabor',
    name: 'Limón y albahaca',
    family: 'Frutales al agua',
  };
  const command = {
    id: 'cmd-create-product',
    type: 'create_product',
    entityId: entity.id,
    actorProfile: 'Operación',
    expectedRevision: seed.revision,
    data: { entity, reason: 'Nuevo sabor de temporada' },
  };
  const created = executeCommand(seed, command);
  assert.equal(find(created.state, entity.name).id, entity.id);
  assert.equal(created.state.events.at(-1).before, null);
  assert.equal(created.state.events.at(-1).after.name, entity.name);
  assert.equal(created.state.commandsApplied.at(-1).id, command.id);
  assert.equal(executeCommand(created.state, command).duplicate, true);
  assert.equal(reconcileSnapshot(created.state).consistent, true);
  assert.doesNotThrow(() => saveSnapshot(created.state, { setItem() {} }, 'test-key'));
  assert.throws(() => executeCommand(seed, {
    ...command,
    actorProfile: 'Revisor',
    id: 'cmd-create-by-reviewer',
  }), /propuestas aprobadas/);
});

test('revisión desactualizada, requisito inválido y Auditor no cambian el estado', () => {
  const seed = createSeed();
  const lemon = find(seed, 'Limón');
  assert.throws(() => executeCommand(seed, {
    id: 'cmd-old', type: 'set_status', entityId: lemon.id, actorProfile: 'Operación',
    expectedRevision: seed.revision - 1, data: { status: 'agotado', reason: 'Prueba' },
  }), /desactualizada/);

  assert.throws(() => executeCommand(seed, {
    id: 'cmd-invalid', type: 'edit_product', entityId: lemon.id, actorProfile: 'Operación',
    expectedRevision: seed.revision, data: { name: 'Limón', family: '', reason: 'Prueba' },
  }), /familia/);

  assert.throws(() => executeCommand(seed, {
    id: 'cmd-auditor', type: 'set_status', entityId: lemon.id, actorProfile: 'Auditor',
    expectedRevision: seed.revision, data: { status: 'agotado', reason: 'Prueba' },
  }), /Auditor/);
});

test('nombre repetido en la misma familia se rechaza', () => {
  const seed = createSeed();
  const lemon = find(seed, 'Limón');
  assert.throws(() => executeCommand(seed, {
    id: 'cmd-name', type: 'edit_product', entityId: lemon.id, actorProfile: 'Operación',
    expectedRevision: seed.revision,
    data: { name: 'Frambuesa', family: 'Frutales al agua', reason: 'Corrección' },
  }), /Ya existe/);
});

test('eliminar un producto conserva y permite guardar su historial', () => {
  const seed = createSeed();
  const pistachio = find(seed, 'Pistacho');
  const deleted = executeCommand(seed, {
    id: 'cmd-delete-pistachio',
    type: 'delete_product',
    entityId: pistachio.id,
    actorProfile: 'Operación',
    expectedRevision: seed.revision,
    data: { reason: 'Retiro confirmado del catálogo' },
  }).state;
  const deletionEvent = deleted.events.at(-1);

  assert.equal(find(deleted, 'Pistacho'), undefined);
  assert.equal(deletionEvent.before.id, pistachio.id);
  assert.equal(deletionEvent.after, null);
  assert.equal(deletionEvent.effect, 'Eliminación del catálogo');
  assert.doesNotThrow(() => validateSnapshot(deleted));
  assert.doesNotThrow(() => saveSnapshot(deleted, { setItem() {} }, 'test-key'));

  deleted.commandsApplied.push({
    id: 'cmd-invalid-deleted-state',
    type: 'set_status',
    entityId: pistachio.id,
    data: { reason: 'Cambio inválido sobre entidad eliminada' },
  });
  assert.throws(() => validateSnapshot(deleted), /comando con referencias inválidas/);
});

test('precio exige > 0 y fuera de temporada solo se reactiva por edición', () => {
  const seed = createSeed();
  const cassata = find(seed, 'Cassata chica');
  assert.throws(() => executeCommand(seed, {
    id: 'cmd-price', type: 'edit_product', entityId: cassata.id, actorProfile: 'Operación',
    expectedRevision: seed.revision,
    data: { name: 'Cassata chica', price: 0, reason: 'Corrección' },
  }), /precio mayor/);

  const pina = find(seed, 'Piña colada');
  assert.throws(() => executeCommand(seed, {
    id: 'cmd-set-season-status',
    type: 'set_status',
    entityId: pina.id,
    actorProfile: 'Operación',
    expectedRevision: seed.revision,
    data: { status: 'in_vitrina', reason: 'Prueba' },
  }), /solo se reactiva mediante edición/);
  const reactivated = executeCommand(seed, {
    id: 'cmd-edit-season', type: 'edit_product', entityId: pina.id, actorProfile: 'Operación',
    expectedRevision: seed.revision,
    data: { name: 'Piña colada', family: 'Frutas a la crema', status: 'in_vitrina', reason: 'Volvió la temporada' },
  }).state;
  assert.equal(find(reactivated, 'Piña colada').status, 'in_vitrina');
});

test('migración v1 conserva ids y copia válida; copia inválida se rechaza', () => {
  const seed = createSeed();
  const v1 = {
    schemaVersion: 1,
    entities: seed.entities.map((item) => ({ id: item.id, type: item.type, name: item.name, family: item.family, price: item.price })),
  };
  const migrated = migrateSnapshot(v1);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.revision, 1);
  assert.deepEqual(migrated.entities.map((item) => item.id), v1.entities.map((item) => item.id));
  assert.equal(migrated.events.length, 0);
  assert.equal(migrated.commandsApplied.length, 0);
  assert.doesNotThrow(() => validateSnapshot(migrated));
  assert.throws(() => migrateSnapshot({ schemaVersion: 2, revision: 1, entities: [{ id: 'x', type: 'sabor', name: 'X' }], events: [{ id: 'e', entityId: 'missing' }], commandsApplied: [] }), /familia|referencias/);
  assert.throws(() => migrateSnapshot({ schemaVersion: 2, entities: null }), /incompleta|desconocida/);

  const legacyDemo = createSeed();
  legacyDemo.proposals = [{
    id: 'prop-002',
    entityId: find(legacyDemo, 'Cassata chica').id,
    fromRevision: 1,
    changes: { price: 700 },
    reason: 'Ajustar precio publicado',
    creator: 'Revisor',
    state: 'rechazada',
    decision: 'rechazar',
    decisor: 'Auditor',
  }];
  const migratedDemo = migrateSnapshot(legacyDemo);
  assert.equal(migratedDemo.proposals[0].creator, 'Operación');
  assert.equal(migratedDemo.proposals[0].decisor, 'Revisor');
});

test('propuesta no cambia recursos y creador distinto puede decidir', () => {
  const seed = createSeed();
  seed.revision = 10;
  seed.proposals = [{
    id: 'prop-test',
    entityId: find(seed, 'Limón').id,
    fromRevision: 10,
    changes: { status: 'agotado' },
    reason: 'Fin de turno',
    creator: 'Operación',
    state: 'pendiente',
    decision: null,
    decisor: null,
  }];
  const before = JSON.stringify(seed.entities);
  const rejected = decideProposal(seed, 'prop-test', 'rechazar', 'Revisor');
  assert.equal(JSON.stringify(rejected.entities), before);
  assert.equal(rejected.proposals[0].decisor, 'Revisor');

  seed.proposals[0].state = 'pendiente';
  assert.throws(() => decideProposal(seed, 'prop-test', 'aprobar', 'Operación'), /Solo Revisor/);
  assert.throws(() => decideProposal(seed, 'prop-test', 'aprobar', 'Auditor'), /Solo Revisor/);
});

test('Operación crea propuestas; Revisor las aplica con evento y reconcilian', () => {
  const seed = createSeed();
  const lemon = find(seed, 'Limón');
  const proposal = createProposal(seed, 'prop-create', lemon.id, { status: 'agotado' }, 'Cierre del turno', 'Operación');
  assert.equal(find(proposal, 'Limón').status, 'in_vitrina');
  assert.equal(proposal.proposals[0].fromRevision, seed.revision);
  assert.throws(
    () => createProposal(seed, 'prop-reviewer', lemon.id, { status: 'agotado' }, 'Cierre', 'Revisor'),
    /Solo Operación/
  );
  const forgedApproval = {
    ...proposal,
    proposals: proposal.proposals.map((item) => ({
      ...item,
      state: 'aprobada',
      decision: 'aprobar',
      decisor: 'Revisor',
    })),
  };
  assert.throws(() => executeCommand(forgedApproval, {
    id: 'cmd-forged-review',
    type: 'set_status',
    entityId: lemon.id,
    proposalId: 'prop-create',
    actorProfile: 'Revisor',
    expectedRevision: proposal.revision,
    data: { status: 'temporada', reason: 'Cambio distinto al aprobado' },
  }), /propuestas aprobadas/);

  const approved = decideProposal(proposal, 'prop-create', 'aprobar', 'Revisor', {
    id: 'cmd-approved-prop-create',
    date: '2026-11-25T18:00:00.000Z',
  });
  assert.equal(find(approved, 'Limón').status, 'agotado');
  assert.equal(approved.proposals[0].decisor, 'Revisor');
  assert.equal(approved.commandsApplied.at(-1).proposalId, 'prop-create');
  assert.equal(reconcileSnapshot(approved).consistent, true);

  const dessertState = createSeed();
  const cassata = find(dessertState, 'Cassata chica');
  const priceProposal = createProposal(dessertState, 'prop-price', cassata.id, { price: 700 }, 'Ajuste autorizado', 'Operación');
  const priceApproved = decideProposal(priceProposal, 'prop-price', 'aprobar', 'Revisor', {
    id: 'cmd-approved-price',
    date: '2026-11-25T18:00:00.000Z',
  });
  assert.equal(find(priceApproved, 'Cassata chica').price, 700);
});

test('rechazo real se registra sin crear evento ni cambiar entidades', () => {
  const seed = createSeed();
  const lemon = find(seed, 'Limón');
  const command = {
    id: 'cmd-real-reject',
    type: 'edit_product',
    entityId: lemon.id,
    actorProfile: 'Operación',
    expectedRevision: seed.revision - 1,
    date: '2026-11-25T18:00:00.000Z',
    data: { name: 'Limón', family: '', reason: 'Rechazo de prueba' },
  };
  const before = JSON.stringify(seed.entities);
  const rejected = recordRejectedCommand(seed, command, new Error('Revisión desactualizada'));
  assert.equal(JSON.stringify(rejected.entities), before);
  assert.equal(rejected.rejectedCommands.at(-1).id, command.id);
  assert.equal(rejected.events.length, 0);
  assert.doesNotThrow(() => validateSnapshot(rejected));
  assert.equal(reconcileSnapshot(rejected).consistent, true);
});

test('alta rechazada queda registrada aunque el producto no exista en el catálogo', () => {
  const seed = createSeed();
  const command = {
    id: 'cmd-rejected-create',
    type: 'create_product',
    entityId: 'fl-limon-duplicado',
    actorProfile: 'Operación',
    expectedRevision: seed.revision,
    date: '2026-11-25T18:00:00.000Z',
    data: {
      entity: {
        id: 'fl-limon-duplicado',
        type: 'sabor',
        name: 'Limón',
        family: 'Frutales al agua',
      },
      reason: 'Alta duplicada de prueba',
    },
  };
  const beforeEntities = JSON.stringify(seed.entities);
  let commandError;
  try {
    executeCommand(seed, command);
  } catch (error) {
    commandError = error;
  }
  assert.match(commandError.message, /Ya existe/);
  const rejected = recordRejectedCommand(seed, command, commandError);

  assert.equal(JSON.stringify(rejected.entities), beforeEntities);
  assert.equal(rejected.revision, seed.revision);
  assert.equal(rejected.events.length, 0);
  assert.equal(rejected.rejectedCommands[0].entityId, command.entityId);
  assert.doesNotThrow(() => validateSnapshot(rejected));
  assert.equal(reconcileSnapshot(rejected).consistent, true);
});

test('la historia de demostración aplica cinco operaciones reales y conserva los precios originales', () => {
  const demo = makeSeedWithHistory();
  const byId = (id) => demo.entities.find((item) => item.id === id);
  const cassataEvents = demo.events.filter((event) => event.entityId === 'cassata-chica');
  const lemonEvents = demo.events.filter((event) => event.entityId === 'fl-limon-frutales-al-agua');

  assert.equal(demo.commandsApplied.length, 5);
  assert.equal(demo.events.length, 5);
  assert.equal(reconcileSnapshot(demo).consistent, true);
  assert.doesNotThrow(() => validateSnapshot(demo));
  assert.deepEqual(cassataEvents.map(({ before, after }) => [before.price, after.price]), [[680, 700], [700, 680]]);
  assert.equal(byId('cassata-chica').price, 680);
  assert.deepEqual(lemonEvents.map(({ before, after }) => [before.status, after.status]), [
    ['in_vitrina', 'agotado'],
    ['agotado', 'in_vitrina'],
  ]);
  assert.deepEqual(demo.events.map((event) => event.commandId), demo.commandsApplied.map((command) => command.id));

  const changedCommand = structuredClone(demo);
  changedCommand.commandsApplied[3].data.price = 710;
  assert.equal(reconcileSnapshot(changedCommand).consistent, false);
  assert.throws(() => validateSnapshot(changedCommand), /no coincide con su comando/);

  const changedCatalog = structuredClone(demo);
  changedCatalog.entities.find((item) => item.id === 'cassata-chica').price = 700;
  assert.equal(reconcileSnapshot(changedCatalog).consistent, false);

  const brokenSequence = structuredClone(demo);
  brokenSequence.events[4].before = { ...brokenSequence.events[4].before, price: 680 };
  assert.equal(reconcileSnapshot(brokenSequence).consistent, false);
  assert.throws(() => validateSnapshot(brokenSequence), /no continúa el registro anterior/);
});

test('la copia valida familias, estados, precios, revisión e integridad de eventos', () => {
  const invalidCases = [
    (state) => { find(state, 'Limón').family = 'Familia inexistente'; },
    (state) => { find(state, 'Limón').status = 'disponible'; },
    (state) => { find(state, 'Cassata chica').price = 0; },
    (state) => { state.revision = 0; },
  ];
  for (const corrupt of invalidCases) {
    const invalid = structuredClone(createSeed());
    corrupt(invalid);
    assert.throws(() => validateSnapshot(invalid));
  }
  const duplicateIds = structuredClone(createSeed());
  duplicateIds.entities[1].id = duplicateIds.entities[0].id;
  assert.throws(() => validateSnapshot(duplicateIds), /ids de entidad repetidos/);

  const valid = executeCommand(createSeed(), {
    id: 'cmd-snapshot-integrity',
    type: 'set_status',
    entityId: find(createSeed(), 'Limón').id,
    actorProfile: 'Operación',
    date: '2026-11-25T18:00:00.000Z',
    expectedRevision: 1,
    data: { status: 'agotado', reason: 'Prueba de integridad' },
  }).state;
  const corrupted = structuredClone(valid);
  corrupted.events[0].after.status = 'temporada';
  corrupted.events[0].after.outSince = null;

  assert.throws(() => validateSnapshot(corrupted), /no coincide con su comando/);
  assert.equal(reconcileSnapshot(corrupted).consistent, false);
});

test('conciliación informa comandos sin evento de origen', () => {
  const unloggedChange = createSeed();
  find(unloggedChange, 'Cassata chica').price = 681;
  assert.ok(reconcileSnapshot(unloggedChange).issues.some((issue) => issue.includes('cassata-chica')));
  const unloggedStatus = createSeed();
  const lemonWithoutEvent = find(unloggedStatus, 'Limón');
  lemonWithoutEvent.status = 'agotado';
  lemonWithoutEvent.outSince = '2026-11-25';
  assert.ok(reconcileSnapshot(unloggedStatus).issues.some((issue) => issue.includes(lemonWithoutEvent.id)));

  const untraced = createSeed();
  untraced.entities.push({
    id: 'legacy-untraced',
    type: 'sabor',
    name: 'Sabor sin alta',
    family: 'Cremas',
    status: 'in_vitrina',
  });
  assert.ok(reconcileSnapshot(untraced).issues.some((issue) => issue.includes('legacy-untraced')));

  const seed = createSeed();
  const lemon = find(seed, 'Limón');
  const result = executeCommand(seed, {
    id: 'cmd-no-event',
    type: 'set_status',
    entityId: lemon.id,
    actorProfile: 'Operación',
    expectedRevision: seed.revision,
    data: { status: 'agotado', reason: 'Prueba de conciliación' },
  }).state;
  result.events.pop();
  const report = reconcileSnapshot(result);
  assert.equal(report.consistent, false);
  assert.match(report.issues[0], /cmd-no-event/);

  const rejectedState = createSeed();
  rejectedState.rejectedCommands.push({
    id: 'cmd-rejected',
    type: 'delete_product',
    entityId: find(rejectedState, 'Limón').id,
  });
  assert.equal(reconcileSnapshot(rejectedState).rejectedCommands, 1);
  rejectedState.events.push({
    id: 'evt-rejected',
    commandId: 'cmd-rejected',
    entityId: find(rejectedState, 'Limón').id,
  });
  assert.equal(reconcileSnapshot(rejectedState).consistent, false);
});

test('Revisor no aprueba propuesta creada por Revisor', () => {
  const seed = createSeed();
  seed.revision = 10;
  seed.proposals = [{
    id: 'prop-self',
    entityId: find(seed, 'Limón').id,
    fromRevision: 10,
    changes: { status: 'agotado' },
    reason: 'Corrección',
    creator: 'Revisor',
    state: 'pendiente',
  }];
  assert.throws(() => decideProposal(seed, 'prop-self', 'aprobar', 'Revisor'), /él mismo creó/);

  const forgedApproval = structuredClone(seed);
  forgedApproval.proposals[0] = {
    ...forgedApproval.proposals[0],
    state: 'aprobada',
    decision: 'aprobar',
    decisor: 'Revisor',
  };
  assert.throws(() => validateSnapshot(forgedApproval), /propuesta/);
  assert.throws(() => executeCommand(forgedApproval, {
    id: 'cmd-self-approved-proposal',
    type: 'set_status',
    entityId: find(forgedApproval, 'Limón').id,
    proposalId: 'prop-self',
    actorProfile: 'Revisor',
    expectedRevision: forgedApproval.revision,
    data: { status: 'agotado', reason: 'Autoaprobación forjada' },
  }), /propuestas aprobadas/);

  const rejected = decideProposal(seed, 'prop-self', 'rechazar', 'Revisor');
  assert.equal(rejected.proposals[0].decisor, 'Revisor');
  assert.equal(find(rejected, 'Limón').status, 'in_vitrina');
});

test('fallo real del adaptador conserva el estado previo', () => {
  const seed = createSeed();
  const failingStorage = {
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  assert.throws(
    () => saveSnapshot(seed, failingStorage, 'test-key'),
    /QuotaExceededError/
  );
  assert.equal(find(seed, 'Limón').status, 'in_vitrina');
});
