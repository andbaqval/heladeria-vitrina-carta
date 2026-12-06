import {
  createSeed,
  executeCommand,
  localDateKey,
  recordRejectedCommand,
} from './domain.js';

export function makeSeedWithHistory() {
  let state = createSeed();
  const operations = [
    {
      id: 'cmd-hist-001',
      type: 'set_status',
      entityId: 'fl-limon-frutales-al-agua',
      reason: 'Limón agotado al cierre del turno',
      data: { status: 'agotado' },
    },
    {
      id: 'cmd-hist-002',
      type: 'set_status',
      entityId: 'fl-limon-frutales-al-agua',
      reason: 'Reposición de Limón en vitrina',
      data: { status: 'in_vitrina' },
    },
    {
      id: 'cmd-hist-003',
      type: 'set_status',
      entityId: 'fl-vainilla-cremas',
      reason: 'Vainilla agotada al cierre del turno',
      data: { status: 'agotado' },
    },
    {
      id: 'cmd-hist-004',
      type: 'edit_product',
      entityId: 'cassata-chica',
      reason: 'Ajuste temporal de precio autorizado',
      data: { name: 'Cassata chica', price: 700 },
    },
    {
      id: 'cmd-hist-005',
      type: 'edit_product',
      entityId: 'cassata-chica',
      reason: 'Restitución del precio original',
      data: { name: 'Cassata chica', price: 680 },
    },
  ];

  operations.forEach((operation, index) => {
    const date = new Date(2026, 10, 20 + index, 12).toISOString();
    const command = {
      id: operation.id,
      type: operation.type,
      entityId: operation.entityId,
      actorProfile: 'Operación',
      date,
      expectedRevision: state.revision,
      data: { ...operation.data, reason: operation.reason },
    };
    state = executeCommand(state, command).state;
  });

  const rejectedCommand = {
    id: 'cmd-hist-006',
    type: 'delete_product',
    entityId: 'fl-mango-frutales-al-agua',
    actorProfile: 'Operación',
    date: new Date(2026, 10, 25, 12).toISOString(),
    expectedRevision: state.revision - 1,
    data: { reason: 'Intento rechazado: revisión desactualizada' },
  };
  let rejection;
  try {
    executeCommand(state, rejectedCommand);
  } catch (error) {
    rejection = error;
  }
  if (!rejection) throw new Error('El comando de demostración debía ser rechazado.');
  state = recordRejectedCommand(state, rejectedCommand, rejection);
  state.proposals = [
    {
      id: 'prop-001',
      entityId: 'fl-limon-frutales-al-agua',
      fromRevision: state.revision,
      changes: { status: 'agotado' },
      reason: 'Agotar Limón por fin de turno',
      creator: 'Operación',
      state: 'pendiente',
      decision: null,
      decisor: null,
    },
    {
      id: 'prop-002',
      entityId: 'cassata-chica',
      fromRevision: state.revision - 1,
      changes: { price: 700 },
      reason: 'Ajustar precio publicado',
      creator: 'Operación',
      state: 'rechazada',
      decision: 'rechazar',
      decisor: 'Revisor',
    },
  ];
  state.lastBusinessDate = localDateKey();
  return state;
}
