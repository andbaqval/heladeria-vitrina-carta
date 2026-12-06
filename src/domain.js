export const STORAGE_KEY = 'heladeria-vitrina-carta:v2';
export const ACCESS_KEY = 'gelateria-marco';

export const FAMILY_NAMES = [
  'Frutales al agua',
  'Frutas a la crema',
  'Cremas',
  'Dulce de leche',
  'Chocolate',
  'Sin azúcar',
];

export const POT_SIZES = [
  { name: 'Pote 1/4 litro', price: 410 },
  { name: 'Pote 1/2 litro', price: 580 },
  { name: 'Pote 1 litro', price: 980 },
  { name: 'Pote 1,5 litros', price: 1340 },
  { name: 'Pote 2 litros', price: 1560 },
];

const VITRINE_STATUSES = ['in_vitrina', 'agotado', 'temporada'];
const COMMAND_TYPES = ['create_product', 'edit_product', 'set_status', 'delete_product'];
const PROFILES = ['Operación', 'Revisor', 'Auditor'];

function id(name) {
  return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function validDate(value) {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value));
}

function validEntityRecord(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item) ||
    typeof item.id !== 'string' || !item.id.trim() ||
    typeof item.name !== 'string' || !item.name.trim() ||
    !['sabor', 'postre'].includes(item.type) ||
    !VITRINE_STATUSES.includes(item.status)) return false;
  if (item.status === 'agotado') {
    if (typeof item.outSince !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.outSince) ||
      Number.isNaN(Date.parse(`${item.outSince}T00:00:00Z`)) ||
      new Date(`${item.outSince}T00:00:00Z`).toISOString().slice(0, 10) !== item.outSince) return false;
  } else if (item.outSince != null) {
    return false;
  }
  if (item.type === 'sabor') return FAMILY_NAMES.includes(item.family) && item.price == null;
  return item.family == null && Number.isFinite(item.price) && item.price > 0;
}

function sameValue(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return leftKeys.length === rightKeys.length &&
    leftKeys.every((key, index) => key === rightKeys[index] && sameValue(left[key], right[key]));
}

function matchesLatestEntity(current, expected) {
  if (expected === null) return !current;
  if (!current) return false;
  if (sameValue(current, expected)) return true;
  return expected.type === 'sabor' &&
    expected.status === 'agotado' &&
    current.status === 'in_vitrina' &&
    current.outSince == null &&
    sameValue(
      Object.fromEntries(Object.entries(current).filter(([key]) => !['status', 'outSince'].includes(key))),
      Object.fromEntries(Object.entries(expected).filter(([key]) => !['status', 'outSince'].includes(key)))
    );
}

function expectedEventResult(command, event) {
  if (command.type === 'create_product') {
    const created = command.data?.entity;
    if (!created || created.id !== command.entityId || event.before !== null) return null;
    const after = {
      ...created,
      name: String(created.name || '').trim(),
      family: created.type === 'sabor' ? created.family : null,
      price: created.type === 'postre' ? Number(created.price) : null,
      status: 'in_vitrina',
      outSince: null,
    };
    return { after, effect: `Alta de ${after.name}` };
  }
  if (!validEntityRecord(event.before) || event.before.id !== command.entityId) return null;
  if (command.type === 'delete_product') {
    return { after: null, effect: 'Eliminación del catálogo' };
  }
  const after = { ...event.before };
  if (command.type === 'set_status') {
    const status = command.data?.status;
    if (event.before.type !== 'sabor' || !VITRINE_STATUSES.includes(status)) return null;
    after.status = status;
    after.outSince = status === 'agotado' ? localDateKey(new Date(event.date)) : null;
  } else if (command.type === 'edit_product') {
    const name = String(command.data?.name || '').trim();
    if (!name) return null;
    after.name = name;
    if (event.before.type === 'sabor') {
      if (!FAMILY_NAMES.includes(command.data?.family)) return null;
      after.family = command.data.family;
      if (command.data.status) {
        if (!VITRINE_STATUSES.includes(command.data.status)) return null;
        after.status = command.data.status;
        after.outSince = command.data.status === 'agotado' ? localDateKey(new Date(event.date)) : null;
      }
    } else {
      const price = Number(command.data?.price);
      if (!Number.isFinite(price) || price <= 0) return null;
      after.price = price;
    }
  } else {
    return null;
  }
  return { after, effect: `Cambio aplicado a ${event.before.name}` };
}

export function createSeed() {
  const flavors = [
    ['Frutales al agua', 'Limón'], ['Frutales al agua', 'Frambuesa'],
    ['Frutales al agua', 'Mango'], ['Frutales al agua', 'Maracuyá'],
    ['Frutas a la crema', 'Frutilla'], ['Frutas a la crema', 'Arándanos'],
    ['Frutas a la crema', 'Banana split'], ['Frutas a la crema', 'Piña colada'],
    ['Cremas', 'Vainilla'], ['Cremas', 'Tiramisú'], ['Cremas', 'Crema del cielo'],
    ['Cremas', 'Sambayón'], ['Cremas', 'Pistacho'],
    ['Dulce de leche', 'Dulce de leche'], ['Dulce de leche', 'Dulce de leche granizado'],
    ['Dulce de leche', 'Dulce de leche con nueces'],
    ['Chocolate', 'Chocolate'], ['Chocolate', 'Chocolate con almendras'],
    ['Chocolate', 'Nocciolatto'], ['Chocolate', 'Chocolate granizado'],
    ['Sin azúcar', 'Crema'], ['Sin azúcar', 'Café'], ['Sin azúcar', 'Frutilla'],
    ['Sin azúcar', 'Chocolate'],
  ].map(([family, name]) => ({
    id: `fl-${id(name)}-${id(family)}`,
    type: 'sabor',
    name,
    family,
    price: null,
    status: 'in_vitrina',
    outSince: null,
  }));

  const outNow = ['Mango', 'Sambayón'];
  const outSeason = ['Piña colada', 'Arándanos', 'Crema del cielo'];
  const today = localDateKey();
  flavors.forEach((flavor) => {
    if (outNow.includes(flavor.name)) {
      flavor.status = 'agotado';
      flavor.outSince = today;
    }
    if (outSeason.includes(flavor.name)) flavor.status = 'temporada';
  });

  const desserts = [
    ['cassata-chica', 'Cassata chica', 680],
    ['cassata-grande', 'Cassata grande', 1150],
    ['torta-helada-chica', 'Torta helada chica', 950],
    ['torta-helada-grande', 'Torta helada grande', 1550],
    ['tronco-helado', 'Tronco helado', 1550],
    ['omelette-surprise-grande', 'Omelette surprise grande', 1550],
  ].map(([recordId, name, price]) => ({
    id: recordId,
    type: 'postre',
    name,
    family: null,
    price,
    status: 'in_vitrina',
    outSince: null,
  }));

  return {
    schemaVersion: 2,
    revision: 1,
    entities: [...flavors, ...desserts],
    events: [],
    commandsApplied: [],
    rejectedCommands: [],
    proposals: [],
  };
}

export function migrateSnapshot(input) {
  if (!input || typeof input !== 'object') throw new Error('La copia está truncada o no es válida.');
  if (input.schemaVersion === 1) {
    if (!Array.isArray(input.entities)) throw new Error('Falta la lista de entidades.');
    const ids = input.entities.map((item) => item.id);
    if (new Set(ids).size !== ids.length) throw new Error('Hay ids repetidos en la copia.');
    for (const item of input.entities) {
      if (!item.id || !item.name || !['sabor', 'postre'].includes(item.type)) {
        throw new Error('Hay una entidad con referencias o campos inválidos.');
      }
    }
    return {
      schemaVersion: 2,
      revision: 1,
      entities: input.entities.map((item) => ({ ...item, status: item.status || 'in_vitrina', outSince: item.outSince || null })),
      events: [],
      commandsApplied: [],
      rejectedCommands: [],
      proposals: [],
    };
  }
  if (input.schemaVersion === 2) {
    const proposals = input.proposals === undefined ? [] : input.proposals;
    const rejectedCommands = input.rejectedCommands === undefined ? [] : input.rejectedCommands;
    const hasLegacyDemoDecision = Array.isArray(proposals) && proposals.some((proposal) =>
      proposal.id === 'prop-002' && proposal.creator === 'Revisor' &&
      proposal.decision === 'rechazar' && proposal.decisor === 'Auditor'
    );
    const hasUnlabeledRejection = Array.isArray(rejectedCommands) &&
      rejectedCommands.some((command) => !command?.reason);
    if (input.proposals === undefined || input.rejectedCommands === undefined || hasLegacyDemoDecision || hasUnlabeledRejection) {
      input = {
        ...input,
        proposals: hasLegacyDemoDecision
          ? proposals.map((proposal) => proposal.id === 'prop-002'
            ? { ...proposal, creator: 'Operación', decisor: 'Revisor' }
            : proposal)
          : proposals,
        rejectedCommands: Array.isArray(rejectedCommands)
          ? rejectedCommands.map((command) => ({
            ...command,
            reason: command?.reason || command?.data?.reason || 'Comando rechazado',
          }))
          : rejectedCommands,
      };
    }
  }
  validateSnapshot(input);
  return input;
}

export function validateSnapshot(state) {
  if (!state || state.schemaVersion !== 2) throw new Error('Versión de esquema desconocida.');
  if (!Array.isArray(state.entities) || !Array.isArray(state.events) || !Array.isArray(state.commandsApplied) ||
    !Array.isArray(state.rejectedCommands) || !Array.isArray(state.proposals)) {
    throw new Error('La copia está incompleta.');
  }
  if (!Number.isSafeInteger(state.revision) || state.revision < 1) throw new Error('La revisión de la copia no es válida.');
  if (state.entities.some((item) => !validEntityRecord(item))) throw new Error('Hay entidades con campos, familia, estado o precio inválidos.');
  const ids = state.entities.map((item) => item.id);
  if (new Set(ids).size !== ids.length) throw new Error('Hay ids de entidad repetidos.');
  const names = state.entities.map((item) =>
    `${item.type}:${item.type === 'sabor' ? item.family : ''}:${item.name.trim().toLowerCase()}`
  );
  if (new Set(names).size !== ids.length) throw new Error('Hay nombres de entidad repetidos.');
  if (state.events.some((event) => !event || typeof event !== 'object' || Array.isArray(event)) ||
    new Set(state.events.map((event) => event.id)).size !== state.events.length) throw new Error('Hay ids de evento repetidos o eventos inválidos.');
  if (state.commandsApplied.some((command) => !command || typeof command !== 'object' || Array.isArray(command)) ||
    new Set(state.commandsApplied.map((command) => command.id)).size !== state.commandsApplied.length) throw new Error('Hay ids de comando repetidos o comandos inválidos.');
  if (state.rejectedCommands.some((command) => !command || typeof command !== 'object' || Array.isArray(command)) ||
    new Set(state.rejectedCommands.map((command) => command.id)).size !== state.rejectedCommands.length) throw new Error('Hay ids de comando rechazado repetidos o registros inválidos.');
  if (state.proposals.some((proposal) => !proposal || typeof proposal !== 'object' || Array.isArray(proposal)) ||
    new Set(state.proposals.map((proposal) => proposal.id)).size !== state.proposals.length) throw new Error('Hay ids de propuesta repetidos o propuestas inválidas.');
  const appliedCommandIds = new Set(state.commandsApplied.map((command) => command.id));
  if (state.rejectedCommands.some((command) => appliedCommandIds.has(command.id))) {
    throw new Error('Un comando no puede figurar aplicado y rechazado.');
  }
  if (state.events.some((event, index) =>
    state.commandsApplied[index] && event.commandId !== state.commandsApplied[index].id
  )) {
    throw new Error('La secuencia de eventos no coincide con los comandos aplicados.');
  }
  const entityIds = new Set(ids);
  const commandsById = new Map(state.commandsApplied.map((command) => [command.id, command]));
  for (const event of state.events) {
    if (typeof event.id !== 'string' || !event.id.trim() ||
      typeof event.commandId !== 'string' || !event.commandId.trim() ||
      typeof event.entityId !== 'string' || !event.entityId.trim() ||
      !PROFILES.includes(event.actorProfile) || typeof event.reason !== 'string' || !event.reason.trim() ||
      !validDate(event.date) || (event.before !== null && !validEntityRecord(event.before)) ||
      (event.after !== null && !validEntityRecord(event.after))) {
      throw new Error('Hay un evento con campos o fecha inválidos.');
    }
  }
  const deletedEntityIds = new Set(state.events
    .filter((event) => {
      const command = commandsById.get(event.commandId);
      return event.after === null &&
        event.before?.id === event.entityId &&
        command?.type === 'delete_product' &&
        command.entityId === event.entityId;
    })
    .map((event) => event.entityId));
  const eventCounts = new Map();
  const previousEntityStates = new Map();
  const latestEntityStates = new Map();
  for (const event of state.events) {
    eventCounts.set(event.commandId, (eventCounts.get(event.commandId) || 0) + 1);
    if (previousEntityStates.has(event.entityId) &&
      !sameValue(event.before, previousEntityStates.get(event.entityId))) {
      throw new Error(`El evento ${event.id} no continúa el registro anterior del producto.`);
    }
    previousEntityStates.set(event.entityId, event.after);
    latestEntityStates.set(event.entityId, event.after);
  }
  for (const event of state.events) {
    if (!entityIds.has(event.entityId) && !deletedEntityIds.has(event.entityId)) {
      throw new Error(`El evento ${event.id} refiere una entidad inexistente.`);
    }
    const command = commandsById.get(event.commandId);
    if (!command || command.entityId !== event.entityId) throw new Error(`El evento ${event.id} no tiene un comando de origen válido.`);
    const expected = expectedEventResult(command, event);
    if (!expected || !sameValue(event.after, expected.after) || event.effect !== expected.effect ||
      event.actorProfile !== command.actorProfile || event.reason !== command.data?.reason ||
      (command.date && event.date !== command.date)) {
      throw new Error(`El evento ${event.id} no coincide con su comando de origen.`);
    }
  }
  for (const [entityId, expected] of latestEntityStates) {
    const current = state.entities.find((item) => item.id === entityId);
    if (!matchesLatestEntity(current, expected)) {
      throw new Error(`El registro actual del producto ${entityId} no coincide con su último evento.`);
    }
  }
  let previousRevision = 0;
  for (const command of state.commandsApplied) {
    if (typeof command.id !== 'string' || !command.id.trim() ||
      typeof command.entityId !== 'string' || !command.entityId.trim() ||
      !COMMAND_TYPES.includes(command.type) || !['Operación', 'Revisor'].includes(command.actorProfile) ||
      !Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 1 ||
      command.expectedRevision >= state.revision ||
      (command.date !== undefined && !validDate(command.date)) ||
      !command.data || typeof command.data !== 'object' || Array.isArray(command.data) ||
      typeof command.data.reason !== 'string' || !command.data.reason.trim() ||
      command.expectedRevision <= previousRevision) {
      throw new Error('Hay un comando con referencias inválidas.');
    }
    previousRevision = command.expectedRevision;
    if (!entityIds.has(command.entityId) && !deletedEntityIds.has(command.entityId)) {
      throw new Error('Hay un comando con referencias inválidas.');
    }
    if (eventCounts.get(command.id) !== 1) {
      throw new Error(`El comando ${command.id} no tiene exactamente un evento de origen.`);
    }
  }
  for (const command of state.rejectedCommands) {
    const rejectedCreate = command.type === 'create_product' && command.data?.entity?.id === command.entityId;
    if (typeof command.id !== 'string' || !command.id.trim() ||
      typeof command.entityId !== 'string' || !command.entityId.trim() ||
      !COMMAND_TYPES.includes(command.type) || !PROFILES.includes(command.actorProfile) ||
      !validDate(command.date) || !Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0 ||
      !command.data || typeof command.data !== 'object' || Array.isArray(command.data) ||
      typeof command.reason !== 'string' || !command.reason.trim() ||
      (!entityIds.has(command.entityId) && !deletedEntityIds.has(command.entityId) && !rejectedCreate)) {
      throw new Error('Hay un comando rechazado con referencias inválidas.');
    }
    if (state.events.some((event) => event.commandId === command.id)) {
      throw new Error(`El comando rechazado ${command.id} no puede tener evento.`);
    }
  }
  for (const proposal of state.proposals) {
    const validChanges = proposal.changes && typeof proposal.changes === 'object' && !Array.isArray(proposal.changes) &&
      (Object.hasOwn(proposal.changes, 'status')
        ? Object.keys(proposal.changes).length === 1 && VITRINE_STATUSES.includes(proposal.changes.status)
        : Object.keys(proposal.changes).length === 1 && Number.isFinite(proposal.changes.price) && proposal.changes.price > 0);
    const proposedEntity = state.entities.find((item) => item.id === proposal.entityId);
    const validDecision = proposal.state === 'pendiente'
      ? proposal.decision == null && proposal.decisor == null
      : proposal.state === 'aprobada'
        ? proposal.decision === 'aprobar' && proposal.decisor === 'Revisor'
        : proposal.decision === 'rechazar' && proposal.decisor === 'Revisor';
    if (typeof proposal.id !== 'string' || !proposal.id.trim() ||
      typeof proposal.entityId !== 'string' || !proposal.entityId.trim() ||
      typeof proposal.reason !== 'string' || !proposal.reason.trim() || !proposal.creator ||
      !['Operación', 'Revisor'].includes(proposal.creator) || !proposal.changes ||
      !validChanges || !validDecision ||
      !['pendiente', 'aprobada', 'rechazada'].includes(proposal.state) ||
      (proposal.state === 'aprobada' && proposal.creator === proposal.decisor) ||
      !Number.isSafeInteger(proposal.fromRevision) || proposal.fromRevision < 1 || proposal.fromRevision > state.revision ||
      (proposedEntity && (proposedEntity.type === 'sabor') !== Object.hasOwn(proposal.changes, 'status')) ||
      (!entityIds.has(proposal.entityId) && !deletedEntityIds.has(proposal.entityId))) {
      throw new Error('Hay una propuesta con referencias o campos inválidos.');
    }
  }
  return true;
}

export function saveSnapshot(state, storage = globalThis.localStorage, key = STORAGE_KEY) {
  validateSnapshot(state);
  storage.setItem(key, JSON.stringify(state));
  return state;
}

export function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function reopenByBusinessDate(state, date = new Date()) {
  const today = localDateKey(date);
  let changed = false;
  const entities = state.entities.map((item) => {
    if (item.status === 'agotado' && item.outSince && item.outSince !== today) {
      changed = true;
      return { ...item, status: 'in_vitrina', outSince: null };
    }
    return item;
  });
  return changed ? { ...state, entities } : state;
}

export function executeCommand(state, command) {
  if (!command.id || !command.entityId || !command.type) throw new Error('Falta el id, la entidad o el tipo de comando.');
  const entity = state.entities.find((item) => item.id === command.entityId);
  const existing = state.commandsApplied.find((item) => item.id === command.id);
  const sameCommand = existing &&
    existing.type === command.type &&
    existing.entityId === command.entityId &&
    existing.actorProfile === command.actorProfile &&
    existing.expectedRevision === command.expectedRevision &&
    existing.proposalId === command.proposalId &&
    JSON.stringify(existing.data) === JSON.stringify(command.data);
  const proposal = command.proposalId && state.proposals?.find((item) =>
    item.id === command.proposalId &&
    item.entityId === command.entityId &&
    item.state === 'aprobada' &&
    item.decision === 'aprobar' &&
    item.decisor === 'Revisor' &&
    item.creator !== command.actorProfile
  );
  const proposalMatchesCommand = proposal && (
    proposal.changes.status
      ? command.type === 'set_status' && command.data?.status === proposal.changes.status
      : command.type === 'edit_product' &&
        entity?.type === 'postre' &&
        Number(command.data?.price) === Number(proposal.changes.price) &&
        command.data?.name === entity.name &&
        command.data?.family === entity.family
  );
  if (command.actorProfile === 'Auditor') throw new Error('Auditor no puede cambiar datos.');
  if (command.actorProfile === 'Revisor' && !proposalMatchesCommand) {
    throw new Error('Revisor solo puede ejecutar los cambios de propuestas aprobadas.');
  }

  if (command.actorProfile !== 'Operación' && command.actorProfile !== 'Revisor') throw new Error('El perfil no puede ejecutar este comando.');
  if (existing) {
    if (!sameCommand) throw new Error('El id de operación ya existe con otros datos.');
    return { state, duplicate: true };
  }
  if (command.type !== 'create_product' && !entity) throw new Error('La entidad no existe.');
  if (command.expectedRevision !== state.revision) throw new Error('Revisión desactualizada. Actualizá los datos y volvé a revisar.');
  if (!String(command.data?.reason || '').trim()) throw new Error('El motivo es obligatorio.');

  let nextEntity = entity ? { ...entity } : null;
  if (command.type === 'create_product') {
    const created = command.data.entity;
    if (!created || created.id !== command.entityId || !['sabor', 'postre'].includes(created.type)) {
      throw new Error('El producto nuevo tiene datos inválidos.');
    }
    if (state.entities.some((item) => item.id === created.id)) throw new Error('El id de producto ya existe.');
    const name = String(created.name || '').trim();
    if (!name) throw new Error('El nombre es obligatorio.');
    if (created.type === 'sabor' && !FAMILY_NAMES.includes(created.family)) throw new Error('El sabor requiere una familia válida.');
    if (created.type === 'postre' && (!Number.isFinite(Number(created.price)) || Number(created.price) <= 0)) {
      throw new Error('El postre requiere un precio mayor que 0.');
    }
    const duplicate = state.entities.find((item) =>
      item.type === created.type &&
      (created.type === 'postre' || item.family === created.family) &&
      item.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) throw new Error('Ya existe un producto con ese nombre en la misma familia.');
    nextEntity = {
      ...created,
      name,
      family: created.type === 'sabor' ? created.family : null,
      price: created.type === 'postre' ? Number(created.price) : null,
      status: 'in_vitrina',
      outSince: null,
    };
  } else if (command.type === 'set_status') {
    if (entity.type !== 'sabor') throw new Error('Solo los sabores tienen estado de vitrina.');
    if (!['in_vitrina', 'agotado', 'temporada'].includes(command.data.status)) throw new Error('Estado inválido.');
    if (entity.status === 'temporada' && command.data.status === 'in_vitrina') {
      throw new Error('Un sabor fuera de temporada solo se reactiva mediante edición.');
    }
    nextEntity.status = command.data.status;
    nextEntity.outSince = command.data.status === 'agotado' ? localDateKey(command.date ? new Date(command.date) : new Date()) : null;
  } else if (command.type === 'edit_product') {
    const name = String(command.data.name || '').trim();
    if (!name) throw new Error('El nombre es obligatorio.');
    if (entity.type === 'sabor' && !FAMILY_NAMES.includes(command.data.family)) throw new Error('El sabor requiere una familia válida.');
    if (entity.type === 'postre' && (!Number.isFinite(Number(command.data.price)) || Number(command.data.price) <= 0)) {
      throw new Error('El postre requiere un precio mayor que 0.');
    }
    const duplicate = state.entities.find((item) =>
      item.id !== entity.id &&
      item.type === entity.type &&
      (entity.type === 'postre' || item.family === command.data.family) &&
      item.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) throw new Error('Ya existe un producto con ese nombre en la misma familia.');
    nextEntity.name = name;
    if (entity.type === 'sabor') nextEntity.family = command.data.family;
    if (entity.type === 'postre') nextEntity.price = Number(command.data.price);
    if (entity.type === 'sabor' && command.data.status) {
      if (!['in_vitrina', 'agotado', 'temporada'].includes(command.data.status)) throw new Error('Estado inválido.');
      nextEntity.status = command.data.status;
      nextEntity.outSince = command.data.status === 'agotado'
        ? localDateKey(command.date ? new Date(command.date) : new Date())
        : null;
    }
  } else if (command.type === 'delete_product') {
    if (command.actorProfile !== 'Operación') throw new Error('Solo Operación puede eliminar productos.');
    nextEntity = null;
  } else {
    throw new Error('Tipo de comando no válido.');
  }

  const revision = state.revision + 1;
  const entities = command.type === 'create_product'
    ? [...state.entities, nextEntity]
    : nextEntity
      ? state.entities.map((item) => item.id === entity.id ? nextEntity : item)
      : state.entities.filter((item) => item.id !== entity.id);
  const eventId = `evt-${command.id}`;
  const event = {
    id: eventId,
    commandId: command.id,
    entityId: command.entityId,
    date: command.date || new Date().toISOString(),
    actorProfile: command.actorProfile,
    reason: command.data.reason,
    before: command.type === 'create_product' ? null : entity,
    after: nextEntity,
    effect: command.type === 'create_product'
      ? `Alta de ${nextEntity.name}`
      : command.type === 'delete_product' ? 'Eliminación del catálogo' : `Cambio aplicado a ${entity.name}`,
  };
  return {
    duplicate: false,
    state: {
      ...state,
      revision,
      entities,
      events: [...state.events, event],
      commandsApplied: [...state.commandsApplied, command],
    },
  };
}

export function recordRejectedCommand(state, command, error) {
  const cleanError = String(error?.message || error || 'Comando rechazado');
  const rejected = {
    ...command,
    date: command.date || new Date().toISOString(),
    reason: cleanError,
  };
  return {
    ...state,
    rejectedCommands: [...(state.rejectedCommands || []), rejected],
  };
}

export function decideProposal(state, proposalId, decision, actorProfile, operation = {}) {
  if (actorProfile !== 'Revisor') throw new Error('Solo Revisor puede decidir propuestas.');
  const proposal = state.proposals.find((item) => item.id === proposalId);
  if (!proposal) throw new Error('La propuesta no existe.');
  if (proposal.state !== 'pendiente') throw new Error('La propuesta ya fue decidida.');
  if (!proposal.creator) throw new Error('La propuesta no tiene creador.');
  if (proposal.fromRevision !== state.revision) throw new Error('La propuesta quedó desactualizada por una revisión nueva.');
  if (!['aprobar', 'rechazar'].includes(decision)) throw new Error('Decisión inválida.');
  if (decision === 'aprobar' && proposal.creator === actorProfile) {
    throw new Error('Revisor no puede aprobar una propuesta que él mismo creó.');
  }

  const next = {
    ...state,
    proposals: state.proposals.map((item) => item.id === proposalId ? {
      ...item,
      state: decision === 'aprobar' ? 'aprobada' : 'rechazada',
      decision,
      decisor: actorProfile,
    } : item),
  };
  if (decision === 'rechazar') return { ...next, revision: state.revision + 1 };

  const command = {
    id: operation.id || `cmd-${proposalId}-${Date.now()}`,
    type: proposal.changes.status ? 'set_status' : 'edit_product',
    entityId: proposal.entityId,
    proposalId,
    actorProfile,
    date: operation.date || new Date().toISOString(),
    expectedRevision: state.revision,
    data: {
      name: state.entities.find((item) => item.id === proposal.entityId)?.name,
      family: state.entities.find((item) => item.id === proposal.entityId)?.family,
      price: state.entities.find((item) => item.id === proposal.entityId)?.price,
      ...proposal.changes,
      reason: `Corrección aprobada: ${proposal.reason}`,
    },
  };
  const result = executeCommand(next, command);
  if (result.duplicate) return result.state;
  return result.state;
}

export function createProposal(state, proposalId, entityId, changes, reason, creator) {
  if (creator !== 'Operación') throw new Error('Solo Operación puede crear propuestas.');
  if (!proposalId || state.proposals.some((item) => item.id === proposalId)) throw new Error('El id de propuesta ya existe o no es válido.');
  const entity = state.entities.find((item) => item.id === entityId);
  if (!entity) throw new Error('La entidad no existe.');
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) throw new Error('El motivo es obligatorio.');

  const requestedChanges = { ...changes };
  if (entity.type === 'sabor') {
    if (!['in_vitrina', 'agotado', 'temporada'].includes(requestedChanges.status)) throw new Error('La propuesta requiere un estado de vitrina válido.');
    if (requestedChanges.status === entity.status) throw new Error('El producto ya tiene ese estado.');
  } else if (!Number.isFinite(Number(requestedChanges.price)) || Number(requestedChanges.price) <= 0) {
    throw new Error('La propuesta requiere un precio mayor que 0.');
  } else {
    requestedChanges.price = Number(requestedChanges.price);
    if (requestedChanges.price === entity.price) throw new Error('El producto ya tiene ese precio.');
  }

  return {
    ...state,
    proposals: [...state.proposals, {
      id: proposalId,
      entityId,
      fromRevision: state.revision,
      changes: requestedChanges,
      reason: cleanReason,
      creator,
      state: 'pendiente',
      decision: null,
      decisor: null,
    }],
  };
}

export function reconcileSnapshot(state) {
  const issues = [];
  const commandCounts = new Map();
  const eventCounts = new Map();
  const commands = new Map();
  const rejectedCommands = Array.isArray(state.rejectedCommands) ? state.rejectedCommands : [];
  const commandsApplied = Array.isArray(state.commandsApplied) ? state.commandsApplied : [];
  const events = Array.isArray(state.events) ? state.events : [];
  const entities = Array.isArray(state.entities) ? state.entities : [];
  const previousEntityStates = new Map();
  const latestEntityStates = new Map();

  for (const command of commandsApplied) {
    if (!command || typeof command !== 'object') {
      issues.push('Hay un comando aplicado inválido.');
      continue;
    }
    commandCounts.set(command.id, (commandCounts.get(command.id) || 0) + 1);
    commands.set(command.id, command);
  }
  for (const event of events) {
    if (!event || typeof event !== 'object') {
      issues.push('Hay un evento inválido.');
      continue;
    }
    eventCounts.set(event.commandId, (eventCounts.get(event.commandId) || 0) + 1);
    const command = commands.get(event.commandId);
    if (!command) issues.push(`El evento ${event.id} no tiene un comando aplicado de origen.`);
    else {
      if (command.entityId !== event.entityId) issues.push(`El evento ${event.id} y su comando refieren productos distintos.`);
      const expected = expectedEventResult(command, event);
      if (!expected || !sameValue(event.after, expected.after) || event.effect !== expected.effect ||
        event.actorProfile !== command.actorProfile || event.reason !== command.data?.reason ||
        (command.date && event.date !== command.date)) {
        issues.push(`El evento ${event.id} no coincide con los cambios de su comando.`);
      }
      if (event.date && !validDate(event.date)) issues.push(`El evento ${event.id} tiene una fecha inválida.`);
      if (previousEntityStates.has(event.entityId) &&
        !sameValue(event.before, previousEntityStates.get(event.entityId))) {
        issues.push(`El evento ${event.id} no continúa el registro anterior del producto.`);
      }
      previousEntityStates.set(event.entityId, event.after);
      latestEntityStates.set(event.entityId, event.after);
    }
  }
  commandsApplied.forEach((command, index) => {
    if (events[index] && events[index].commandId !== command?.id) {
      issues.push(`El comando ${command?.id || '(sin id)'} no está en la misma secuencia que sus eventos.`);
    }
  });
  for (const [commandId, count] of commandCounts) {
    if (count !== 1) issues.push(`El comando ${commandId} aparece ${count} veces.`);
    const eventCount = eventCounts.get(commandId) || 0;
    if (eventCount !== 1) issues.push(`El comando ${commandId} tiene ${eventCount} eventos; se esperaba 1.`);
  }
  for (const [commandId, count] of eventCounts) {
    if (count !== 1) issues.push(`El comando ${commandId} tiene ${count} eventos.`);
  }
  const initialEntities = new Map(createSeed().entities.map((item) => [item.id, item]));
  const initialEntityIds = new Set(initialEntities.keys());
  const tracedCreations = new Set(events
    .filter((event) => commands.get(event.commandId)?.type === 'create_product')
    .map((event) => event.entityId));
  const auditedEntityIds = new Set([
    ...entities.map((entity) => entity.id),
    ...events.map((event) => event.entityId),
  ]);
  for (const entityId of auditedEntityIds) {
    if (!initialEntityIds.has(entityId) && !tracedCreations.has(entityId)) {
      issues.push(`El producto ${entityId} no tiene un evento de alta de origen.`);
    }
  }
  const entitiesById = new Map(entities.map((entity) => [entity.id, entity]));
  for (const entity of entities) {
    if (!validEntityRecord(entity)) issues.push(`El registro del producto ${entity?.id || '(sin id)'} no es válido.`);
  }
  for (const [entityId, initial] of initialEntities) {
    if (latestEntityStates.has(entityId)) continue;
    const current = entitiesById.get(entityId);
    if (!current) {
      issues.push(`El producto inicial ${entityId} falta del catálogo sin evento de eliminación.`);
      continue;
    }
    const sameStatus = initial.type !== 'sabor' ||
      (current.status === initial.status &&
        (initial.status === 'agotado' || current.outSince == null)) ||
      (initial.status === 'agotado' && current.status === 'in_vitrina' && current.outSince == null);
    const initialRecord = Object.fromEntries(Object.entries(initial).filter(([key]) =>
      initial.type === 'sabor' ? !['status', 'outSince'].includes(key) : true
    ));
    const currentRecord = Object.fromEntries(Object.entries(current).filter(([key]) =>
      initial.type === 'sabor' ? !['status', 'outSince'].includes(key) : true
    ));
    if (!sameStatus || !sameValue(currentRecord, initialRecord)) {
      issues.push(`El producto inicial ${entityId} cambió sin un evento de origen.`);
    }
  }
  for (const [entityId, expected] of latestEntityStates) {
    const current = entitiesById.get(entityId);
    if (expected === null) {
      if (current) issues.push(`El producto ${entityId} sigue en el catálogo después de su eliminación.`);
      continue;
    }
    if (!current) {
      issues.push(`El producto ${entityId} falta del catálogo después de su último evento.`);
      continue;
    }
    if (!matchesLatestEntity(current, expected)) {
      issues.push(`El registro actual del producto ${entityId} no coincide con su último evento.`);
    }
  }
  const rejectedIds = new Set(rejectedCommands.map((command) => command.id));
  if (rejectedIds.size !== rejectedCommands.length) issues.push('Hay ids duplicados entre los comandos rechazados.');
  for (const command of rejectedCommands) {
    if (!command || typeof command !== 'object') {
      issues.push('Hay un registro de comando rechazado inválido.');
      continue;
    }
    if (commands.has(command.id)) issues.push(`El comando ${command.id} figura aplicado y rechazado.`);
    if (eventCounts.has(command.id)) issues.push(`El comando rechazado ${command.id} tiene un evento.`);
    const rejectedCreate = command.type === 'create_product' && command.data?.entity?.id === command.entityId;
    if (!command.id || !command.entityId ||
      (!entitiesById.has(command.entityId) && !rejectedCreate &&
        ![...latestEntityStates].some(([id, value]) => id === command.entityId && value === null))) {
      issues.push(`El comando rechazado ${command.id || '(sin id)'} tiene una referencia inválida.`);
    }
  }
  return {
    consistent: issues.length === 0,
    appliedCommands: commandsApplied.length,
    rejectedCommands: rejectedIds.size,
    events: events.length,
    entities: entities.length,
    issues,
  };
}
