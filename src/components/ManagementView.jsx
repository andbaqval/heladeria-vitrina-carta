import { useState } from 'react';
import { FAMILY_NAMES, localDateKey, reconcileSnapshot } from '../domain';
import { statusClass, statusLabel } from './status';

function ProductEditor({ draft, setDraft, editingId, onSubmit, onCancel }) {
  return (
    <section className="editor">
      <div className="section-heading">
        <div><p className="eyebrow">Catálogo</p><h2>{editingId ? 'Editar producto' : 'Nuevo producto'}</h2></div>
        {editingId && <button className="text-button" onClick={onCancel}>Cancelar edición</button>}
      </div>
      <form onSubmit={onSubmit}>
        <label>Nombre<input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ej. Limón y albahaca" /></label>
        <div className="form-row">
          <label>Tipo<select value={draft.type} disabled={Boolean(editingId)} onChange={(event) => setDraft({ ...draft, type: event.target.value, family: '', price: '' })}><option value="sabor">Sabor</option><option value="postre">Postre helado</option></select></label>
          {draft.type === 'sabor'
            ? <label>Familia<select value={draft.family} onChange={(event) => setDraft({ ...draft, family: event.target.value })}><option value="">Elegir familia</option>{FAMILY_NAMES.map((family) => <option key={family}>{family}</option>)}</select></label>
            : <label>Precio en pesos<input type="number" min="1" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} placeholder="680" /></label>}
        </div>
        {editingId && draft.type === 'sabor' && (
          <label>Estado de vitrina
            <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
              <option value="in_vitrina">En vitrina</option>
              <option value="agotado">Agotado hoy</option>
              <option value="temporada">Fuera de temporada</option>
            </select>
          </label>
        )}
        <label>Motivo<input value={draft.reason} onChange={(event) => setDraft({ ...draft, reason: event.target.value })} placeholder="Motivo del cambio" /></label>
        <button className="primary" type="submit">{editingId ? 'Guardar cambios' : 'Agregar producto'}</button>
      </form>
    </section>
  );
}

function describeRecord(record) {
  if (!record) return 'Sin registro';
  return [
    record.name,
    record.family,
    record.status ? statusLabel(record.status) : null,
    record.price ? `$${record.price}` : null,
  ].filter(Boolean).join(' · ');
}

function HistoryPanel({ events, entities, onExportHistory }) {
  const [entityId, setEntityId] = useState('todas');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const names = new Map(entities.map((item) => [item.id, item.name]));
  events.forEach((event) => {
    names.set(event.entityId, event.before?.name || event.after?.name || names.get(event.entityId) || event.entityId);
  });
  const filteredEvents = events.filter((event) => {
    const date = event.date ? localDateKey(new Date(event.date)) : '';
    return (entityId === 'todas' || event.entityId === entityId) &&
      (!fromDate || date >= fromDate) &&
      (!toDate || date <= toDate);
  });

  return (
    <div className="history">
      <div className="section-heading">
        <div><p className="eyebrow">Trazabilidad</p><h2>Historial de movimientos</h2></div>
        <button className="text-button" onClick={() => onExportHistory(filteredEvents)} disabled={!filteredEvents.length}>
          Exportar CSV
        </button>
      </div>
      <div className="history-filters" aria-label="Filtros del historial">
        <label>Producto<select value={entityId} onChange={(event) => setEntityId(event.target.value)}><option value="todas">Todos</option>{[...names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label>Desde<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
        <label>Hasta<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
      </div>
      {filteredEvents.length ? [...filteredEvents].reverse().map((event) => (
        <article className="history-item" key={event.id}>
          <div><b>{event.id}</b><small>Comando: {event.commandId}</small></div>
          <div className="history-change">
            <p>{names.get(event.entityId) || event.entityId} · {event.reason}</p>
            <small>{describeRecord(event.before)} → {describeRecord(event.after)}</small>
            <small>{event.effect}</small>
          </div>
          <span>{event.actorProfile} · {new Date(event.date).toLocaleString('es-UY')}</span>
        </article>
      )) : <p className="empty">No hay movimientos para esos filtros.</p>}
    </div>
  );
}

function OperationsPanel({ state, profile, onExportCsv, onExportJson, onRestoreJson, onRestoreDemo }) {
  const reconciliation = reconcileSnapshot(state);
  const { issues } = reconciliation;

  return (
    <div className="controls">
      <div className="section-heading"><div><p className="eyebrow">Control</p><h2>Conciliación y exportación</h2></div></div>
      <div className="reconcile">
        <span><b>{state.entities.length}</b> entidades</span>
        <span><b>{state.events.length}</b> eventos</span>
        <span><b>{state.commandsApplied.length}</b> comandos aplicados</span>
        <span><b>{reconciliation.rejectedCommands}</b> comandos rechazados</span>
      </div>
      <div className={`reconciliation-result ${issues.length ? 'inconsistent' : ''}`} role="status">
        <b>{issues.length ? `Diferencias encontradas: ${issues.length}` : 'Registros conciliados'}</b>
        {issues.length
          ? <ul>{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
          : <p>Los comandos aplicados tienen un único evento de origen; los rechazados no tienen eventos y las referencias coinciden. Los totales se calculan desde el catálogo y sus registros, sin contadores independientes.</p>}
      </div>
      <p className="access-note">Perfiles locales de demostración; no son autenticación real ni sincronización entre dispositivos.</p>
      <div className="export-actions">
        <button onClick={onExportCsv}>Exportar CSV</button>
        <button onClick={onExportJson}>Exportar copia JSON</button>
        {profile === 'Operación' && (
          <>
            <label className="upload">Restaurar copia JSON<input type="file" accept=".json,application/json" onChange={onRestoreJson} /></label>
            <button className="danger" onClick={onRestoreDemo}>Restaurar datos de prueba</button>
          </>
        )}
      </div>
    </div>
  );
}

function ProposalEditor({ entities, onCreateProposal }) {
  const availableEntities = entities;
  const [entityId, setEntityId] = useState(availableEntities[0]?.id || '');
  const selected = availableEntities.find((item) => item.id === entityId) || availableEntities[0];
  const [status, setStatus] = useState('agotado');
  const [price, setPrice] = useState('');
  const [reason, setReason] = useState('');

  const submit = (event) => {
    event.preventDefault();
    if (!selected) return;
    const changes = selected.type === 'sabor' ? { status } : { price: Number(price) };
    if (onCreateProposal(selected.id, changes, reason)) {
      setReason('');
      setPrice('');
    }
  };

  return (
    <form className="proposal-editor" onSubmit={submit}>
      <label>Producto<select value={selected?.id || ''} onChange={(event) => setEntityId(event.target.value)}>{availableEntities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      {selected?.type === 'sabor'
        ? <label>Estado propuesto<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="in_vitrina">En vitrina</option><option value="agotado">Agotado hoy</option><option value="temporada">Fuera de temporada</option></select></label>
        : <label>Precio propuesto<input type="number" min="1" value={price} onChange={(event) => setPrice(event.target.value)} required /></label>}
      <label>Motivo<input value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
      <button className="primary" type="submit">Enviar propuesta</button>
    </form>
  );
}

function ProposalsPanel({ proposals, entities, profile, onDecide, onCreateProposal }) {
  return (
    <section className="proposals">
      <div className="section-heading"><div><p className="eyebrow">Revisión</p><h2>Propuestas</h2></div></div>
      {profile === 'Operación' && <ProposalEditor entities={entities} onCreateProposal={onCreateProposal} />}
      {proposals.map((proposal) => {
        const entity = entities.find((item) => item.id === proposal.entityId);
        const proposedChange = proposal.changes.status
          ? `Estado: ${statusLabel(proposal.changes.status)}`
          : `Precio: $${proposal.changes.price}`;
        return (
          <article className="proposal-row" key={proposal.id}>
            <div><b>{proposal.id}</b><small>{entity?.name || proposal.entityId} · revisión {proposal.fromRevision}</small></div>
            <p>{proposal.reason}<small>{proposedChange} · creador: {proposal.creator}{proposal.decisor ? ` · decisión de: ${proposal.decisor}` : ''}</small></p>
            <span className={`proposal-state ${proposal.state}`}>{proposal.state}</span>
            {profile === 'Revisor' && proposal.state === 'pendiente' && (
              <div className="proposal-actions">
                <button onClick={() => onDecide(proposal.id, 'rechazar')}>Rechazar</button>
                {proposal.creator !== 'Revisor' && <button className="approve" onClick={() => onDecide(proposal.id, 'aprobar')}>Aprobar</button>}
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

function ProductListPanel({ entities, profile, onEdit, onRequestDelete }) {
  return (
    <section className="catalogue-manager">
      <div className="section-heading"><div><p className="eyebrow">Base local</p><h2>Productos registrados</h2></div></div>
      {entities.map((item) => (
        <article className="manager-row" key={item.id}>
          <div><b>{item.name}</b><small>{item.type === 'sabor' ? item.family : `Postre · $${item.price}`}</small></div>
          <span className={statusClass(item.status)}>{statusLabel(item.status)}</span>
          {profile === 'Operación' && <div className="row-actions"><button onClick={() => onEdit(item)}>Editar</button><button className="danger" onClick={() => onRequestDelete(item.id)}>Eliminar</button></div>}
        </article>
      ))}
    </section>
  );
}

export default function ManagementView({
  state,
  profile,
  draft,
  setDraft,
  editingId,
  onSubmitProduct,
  onResetDraft,
  onEdit,
  onRequestDelete,
  onCreateProposal,
  onExportCsv,
  onExportHistory,
  onExportJson,
  onRestoreJson,
  onRestoreDemo,
  onDecide,
}) {
  return (
    <main className="management">
      {profile === 'Operación' && (
        <ProductEditor draft={draft} setDraft={setDraft} editingId={editingId} onSubmit={onSubmitProduct} onCancel={onResetDraft} />
      )}

      <section className="management-grid">
        <HistoryPanel events={state.events} entities={state.entities} onExportHistory={onExportHistory} />
        <OperationsPanel
          state={state}
          profile={profile}
          onExportCsv={onExportCsv}
          onExportJson={onExportJson}
          onRestoreJson={onRestoreJson}
          onRestoreDemo={onRestoreDemo}
        />
      </section>

      <ProposalsPanel proposals={state.proposals} entities={state.entities} profile={profile} onDecide={onDecide} onCreateProposal={onCreateProposal} />
      <ProductListPanel entities={state.entities} profile={profile} onEdit={onEdit} onRequestDelete={onRequestDelete} />
    </main>
  );
}
