import { useMemo, useRef, useState } from 'react';
import {
  FAMILY_NAMES,
  createProposal,
  decideProposal,
  executeCommand,
  recordRejectedCommand,
  ACCESS_KEY,
  migrateSnapshot,
  validateSnapshot,
} from './domain';
import { makeSeedWithHistory } from './demoSeed';
import { loadSnapshot, saveSnapshot } from './persistence';
import CatalogView from './components/CatalogView';
import DeleteDialog from './components/DeleteDialog';
import ManagementView from './components/ManagementView';
import ShowcaseView from './components/ShowcaseView';
import StorageRecovery from './components/StorageRecovery';

const emptyDraft = { name: '', type: 'sabor', family: '', price: '', reason: '', status: 'in_vitrina' };

export default function App() {
  const [loaded, setLoaded] = useState(() => loadSnapshot(makeSeedWithHistory));
  const [accessGranted, setAccessGranted] = useState(false);
  const [accessKey, setAccessKey] = useState('');
  const [accessError, setAccessError] = useState('');
  const submitAccess = (event) => {
    event.preventDefault();
    if (accessKey === ACCESS_KEY) {
      setAccessError('');
      setAccessGranted(true);
    } else {
      setAccessError('Clave incorrecta.');
    }
  };
  const onRestore = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => {
      setLoaded((current) => ({ ...current, error: 'No se pudo leer el archivo de recuperación.' }));
      event.target.value = '';
    };
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const restored = migrateSnapshot(parsed.snapshot || parsed);
        validateSnapshot(restored);
        if (!window.confirm('¿Querés reemplazar los datos locales por esta copia válida?')) return;
        saveSnapshot(restored);
        setLoaded({ state: restored, rawSnapshot: null });
      } catch (restoreError) {
        setLoaded((current) => ({
          ...current,
          error: `Restauración rechazada: ${restoreError.message}. Los datos guardados quedaron intactos.`,
        }));
      } finally {
        event.target.value = '';
      }
    };
    reader.readAsText(file);
  };
  const onResetDemo = () => {
    if (!window.confirm('Esto reemplazará la copia local por datos sintéticos. ¿Querés continuar?')) return;
    try {
      const seed = makeSeedWithHistory();
      saveSnapshot(seed);
      setLoaded({ state: seed, rawSnapshot: null });
    } catch (resetError) {
      setLoaded((current) => ({ ...current, error: `No se pudo crear la copia de demostración: ${resetError.message}` }));
    }
  };

  if (!accessGranted) {
    return (
      <main className="access-screen">
        <form className="access-card" onSubmit={submitAccess}>
          <p className="eyebrow">Gelatería Marco</p>
          <h1>Acceso al panel</h1>
          <p>Esta clave es solo una protección local de demostración. No verifica identidad ni sustituye autenticación segura.</p>
          <label>Clave de acceso
            <input type="password" value={accessKey} onChange={(event) => setAccessKey(event.target.value)} autoComplete="off" />
          </label>
          {accessError && <p className="access-error" role="alert">{accessError}</p>}
          <button className="primary" type="submit">Ingresar</button>
        </form>
      </main>
    );
  }

  if (!loaded.state) {
    return (
      <StorageRecovery
        error={loaded.error}
        rawSnapshot={loaded.rawSnapshot}
        onRetry={() => setLoaded(loadSnapshot(makeSeedWithHistory))}
        onRestore={onRestore}
        onResetDemo={onResetDemo}
      />
    );
  }
  return <Application initialState={loaded.state} initialWarning={loaded.warning} />;
}

function Application({ initialState, initialWarning = '' }) {
  const [state, setState] = useState(initialState);
  const [profile, setProfile] = useState('Operación');
  const [tab, setTab] = useState('carta');
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState('Todas');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(initialWarning);
  const [deleteId, setDeleteId] = useState(null);
  const pendingCommandRef = useRef(null);
  const pendingCreateRef = useRef(null);
  const pendingProposalRef = useRef(null);
  const pendingDecisionRef = useRef(null);

  const saveState = (next, successText = 'Cambios guardados') => {
    try {
      saveSnapshot(next);
      setState(next);
      setError('');
      setNotice(successText);
      setTimeout(() => setNotice(''), 2600);
      return true;
    } catch (saveError) {
      setError(`No se pudo guardar: ${saveError.message}. Conservamos el borrador y el estado anterior.`);
      return false;
    }
  };

  const runCommand = (command, successText) => {
    const { id, date, ...identity } = command;
    const fingerprint = JSON.stringify(identity);
    const pending = pendingCommandRef.current;
    const retryableCommand = pending?.fingerprint === fingerprint
      ? { ...command, id: pending.id, date: pending.date }
      : command;
    pendingCommandRef.current = {
      fingerprint,
      id: retryableCommand.id,
      date: retryableCommand.date,
    };
    try {
      const result = executeCommand(state, retryableCommand);
      const saved = saveState(result.state, result.duplicate ? 'Esta operación ya fue aplicada una sola vez.' : successText);
      if (saved) pendingCommandRef.current = null;
      return saved;
    } catch (commandError) {
      pendingCommandRef.current = null;
      const rejectedState = recordRejectedCommand(state, retryableCommand, commandError);
      try {
        saveSnapshot(rejectedState);
        setState(rejectedState);
        setError(`${commandError.message} La operación rechazada quedó registrada en el historial local.`);
      } catch (saveError) {
        setError(`${commandError.message} No se pudo registrar el rechazo: ${saveError.message}`);
      }
      return false;
    }
  };

  const visibleEntities = useMemo(() => {
    const term = search.trim().toLowerCase();
    return state.entities.filter((item) => {
      if (term && !item.name.toLowerCase().includes(term)) return false;
      if (familyFilter !== 'Todas' && item.family !== familyFilter) return false;
      if (statusFilter === 'En vitrina' && item.status !== 'in_vitrina') return false;
      if (statusFilter === 'Agotado hoy' && item.status !== 'agotado') return false;
      if (statusFilter === 'Fuera de temporada' && item.status !== 'temporada') return false;
      return true;
    });
  }, [state.entities, search, familyFilter, statusFilter]);

  const alerts = FAMILY_NAMES.map((family) => {
    const familyItems = state.entities.filter((item) => item.type === 'sabor' && item.family === family);
    const inShowcase = familyItems.filter((item) => item.status === 'in_vitrina').length;
    return { family, inShowcase, total: familyItems.length };
  }).filter((item) => item.inShowcase < 3);

  const openNew = () => {
    setEditingId(null);
    setDraft(emptyDraft);
    setError('');
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setDraft({
      name: item.name,
      type: item.type,
      family: item.family || '',
      price: item.price ?? '',
      reason: 'Corrección de datos del producto',
      status: item.status,
    });
    setTab('gestion');
  };

  const submitProduct = (event) => {
    event.preventDefault();
    if (profile !== 'Operación') {
      setError('Este perfil no puede cambiar datos. Operación usa el flujo de carga y edición.');
      return;
    }
    const existing = editingId ? state.entities.find((item) => item.id === editingId) : null;
    if (existing) {
      runCommand({
        id: `cmd-${Date.now()}`,
        type: 'edit_product',
        entityId: existing.id,
        actorProfile: profile,
        date: new Date().toISOString(),
        expectedRevision: state.revision,
        data: { name: draft.name, family: draft.family, price: draft.price, status: draft.type === 'sabor' ? draft.status : undefined, reason: draft.reason || 'Corrección de datos del producto' },
      }, 'Producto actualizado');
    } else {
      const name = draft.name.trim();
      if (!name) return setError('El nombre es obligatorio.');
      if (draft.type === 'sabor' && !draft.family) return setError('Los sabores requieren una familia.');
      if (draft.type === 'postre' && (!Number.isFinite(Number(draft.price)) || Number(draft.price) <= 0)) return setError('El postre requiere un precio mayor que 0.');
      const duplicate = state.entities.find((item) =>
        item.type === draft.type &&
        (draft.type === 'postre' || item.family === draft.family) &&
        item.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (duplicate) return setError('Ya existe un producto con ese nombre en la misma familia.');
      const reason = draft.reason.trim();
      const price = draft.type === 'postre' ? Number(draft.price) : null;
      const fingerprint = JSON.stringify({ type: draft.type, name, family: draft.family, price, reason });
      if (pendingCreateRef.current?.fingerprint !== fingerprint) {
        pendingCreateRef.current = {
          fingerprint,
          entityId: `${draft.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          commandId: `cmd-create-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          date: new Date().toISOString(),
        };
      }
      const pending = pendingCreateRef.current;
      const entity = {
        id: pending.entityId,
        type: draft.type,
        name,
        family: draft.type === 'sabor' ? draft.family : null,
        price,
        status: 'in_vitrina',
        outSince: null,
      };
      const saved = runCommand({
        id: pending.commandId,
        type: 'create_product',
        entityId: entity.id,
        actorProfile: profile,
        date: pending.date,
        expectedRevision: state.revision,
        data: { entity, reason: reason || 'Alta de producto' },
      }, 'Producto creado');
      if (saved) {
        pendingCreateRef.current = null;
        setDraft(emptyDraft);
      }
    }
  };

  const setStatus = (item, status) => {
    if (profile !== 'Operación') return setError('Este perfil no puede cambiar estados.');
    if (item.status === 'temporada' && status === 'in_vitrina') {
      return setError('Un sabor fuera de temporada solo se reactiva desde Editar.');
    }
    runCommand({
      id: `cmd-${item.id}-${Date.now()}`,
      type: 'set_status',
      entityId: item.id,
      actorProfile: profile,
      date: new Date().toISOString(),
      expectedRevision: state.revision,
      data: {
        status,
        reason: status === 'agotado' ? 'Agotado en el turno' : status === 'temporada' ? 'Retiro fuera de temporada' : 'Reactivación manual',
      },
    }, 'Estado actualizado');
  };

  const deleteProduct = () => {
    if (profile !== 'Operación') return setError('Este perfil no puede eliminar datos.');
    const saved = runCommand({
      id: `cmd-delete-${deleteId}-${Date.now()}`,
      type: 'delete_product',
      entityId: deleteId,
      actorProfile: profile,
      date: new Date().toISOString(),
      expectedRevision: state.revision,
      data: { reason: 'Retiro confirmado del catálogo' },
    }, 'Producto eliminado');
    if (saved) setDeleteId(null);
  };

  const submitProposal = (entityId, changes, reason) => {
    if (profile !== 'Operación') {
      setError('Solo Operación puede crear propuestas.');
      return false;
    }
    const fingerprint = JSON.stringify({ entityId, changes, reason, revision: state.revision });
    if (pendingProposalRef.current?.fingerprint !== fingerprint) {
      pendingProposalRef.current = {
        fingerprint,
        id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
    }
    try {
      const next = createProposal(state, pendingProposalRef.current.id, entityId, changes, reason, profile);
      const saved = saveState(next, 'Propuesta enviada para revisión');
      if (saved) pendingProposalRef.current = null;
      return saved;
    } catch (proposalError) {
      pendingProposalRef.current = null;
      setError(proposalError.message);
      return false;
    }
  };

  const decide = (proposalId, decision) => {
    const fingerprint = JSON.stringify({ proposalId, decision, profile, revision: state.revision });
    if (pendingDecisionRef.current?.fingerprint !== fingerprint) {
      pendingDecisionRef.current = {
        fingerprint,
        id: `cmd-proposal-${proposalId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: new Date().toISOString(),
      };
    }
    try {
      const pending = pendingDecisionRef.current;
      const next = decideProposal(state, proposalId, decision, profile, pending);
      const saved = saveState(next, decision === 'aprobar' ? 'Propuesta aprobada y aplicada' : 'Propuesta rechazada');
      if (saved) pendingDecisionRef.current = null;
    } catch (proposalError) {
      pendingDecisionRef.current = null;
      setError(proposalError.message);
    }
  };

  const exportCsv = () => {
    const rows = [['Nombre', 'Tipo', 'Familia', 'Estado', 'Precio']];
    visibleEntities.forEach((item) => rows.push([
      item.name,
      item.type,
      item.family || '',
      item.status,
      item.price ?? '',
    ]));
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    downloadFile(csv, 'text/csv;charset=utf-8', 'vitrina-catalogo.csv');
  };

  const exportHistoryCsv = (events) => {
    if (!events.length) return;
    const rows = [['Fecha', 'Producto', 'Comando', 'Actor', 'Motivo', 'Antes', 'Después', 'Efecto']];
    events.forEach((event) => {
      const entity = state.entities.find((item) => item.id === event.entityId);
      rows.push([
        event.date,
        entity?.name || event.before?.name || event.after?.name || event.entityId,
        event.commandId,
        event.actorProfile,
        event.reason,
        JSON.stringify(event.before),
        JSON.stringify(event.after),
        event.effect,
      ]);
    });
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    downloadFile(csv, 'text/csv;charset=utf-8', 'vitrina-historial.csv');
  };

  const exportJson = () => {
    downloadFile(JSON.stringify({ exportVersion: 2, exportedAt: new Date().toISOString(), snapshot: state }, null, 2), 'application/json', 'vitrina-copia.json');
  };

  const restoreJson = (event) => {
    if (profile !== 'Operación') {
      setError('Este perfil no puede restaurar copias.');
      event.target.value = '';
      return;
    }
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => {
      setError('No se pudo leer el archivo de copia.');
      event.target.value = '';
    };
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const snapshot = parsed.snapshot || parsed;
        const restored = migrateSnapshot(snapshot);
        validateSnapshot(restored);
        if (!window.confirm('¿Querés reemplazar la copia local por este archivo? Esta acción no admite restauración parcial.')) return;
        saveState(restored, 'Copia restaurada con validación');
      } catch (restoreError) {
        setError(`Restauración rechazada: ${restoreError.message}. La copia anterior quedó intacta.`);
      }
    };
    reader.readAsText(file);
  };

  const restoreDemo = () => {
    if (profile !== 'Operación') {
      setError('Este perfil no puede restaurar los datos de prueba.');
      return;
    }
    if (!window.confirm('¿Querés reemplazar los datos locales por la semilla sintética inicial?')) return;
    const saved = saveState(makeSeedWithHistory(), 'Datos de prueba restaurados');
    if (saved) {
      setDraft(emptyDraft);
      setEditingId(null);
      setDeleteId(null);
    }
  };

  const resetDraft = () => {
    setDraft(emptyDraft);
    setEditingId(null);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Heladería artesanal</p>
          <h1>Vitrina <span>&amp; carta</span></h1>
        </div>
        <label className="profile-select">
          Perfil de demo
          <select value={profile} onChange={(event) => setProfile(event.target.value)}>
            <option>Operación</option>
            <option>Revisor</option>
            <option>Auditor</option>
          </select>
        </label>
      </header>

      <nav className="tabs" aria-label="Pantallas">
        <button className={tab === 'carta' ? 'active' : ''} onClick={() => setTab('carta')}>Carta</button>
        <button className={tab === 'vitrina' ? 'active' : ''} onClick={() => setTab('vitrina')}>Vitrina</button>
        <button className={tab === 'gestion' ? 'active' : ''} onClick={() => setTab('gestion')}>Gestión</button>
      </nav>

      {(notice || error) && (
        <div className={error ? 'toast error' : 'toast'} role="status">
          {error || notice}
          {error && <button onClick={() => setError('')} aria-label="Cerrar">×</button>}
        </div>
      )}

      {tab === 'carta' && (
        <CatalogView
          entities={visibleEntities}
          profile={profile}
          search={search}
          onSearchChange={setSearch}
          familyFilter={familyFilter}
          onFamilyFilterChange={setFamilyFilter}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          onEdit={openEdit}
        />
      )}

      {tab === 'vitrina' && <ShowcaseView entities={state.entities} alerts={alerts} profile={profile} onSetStatus={setStatus} />}

      {tab === 'gestion' && (
        <ManagementView
          state={state}
          profile={profile}
          draft={draft}
          setDraft={setDraft}
          editingId={editingId}
          onSubmitProduct={submitProduct}
          onResetDraft={resetDraft}
          onEdit={openEdit}
          onRequestDelete={setDeleteId}
          onCreateProposal={submitProposal}
          onExportCsv={exportCsv}
          onExportHistory={exportHistoryCsv}
          onExportJson={exportJson}
          onRestoreJson={restoreJson}
          onRestoreDemo={restoreDemo}
          onDecide={decide}
        />
      )}

      {deleteId && <DeleteDialog onCancel={() => setDeleteId(null)} onConfirm={deleteProduct} />}
    </div>
  );
}

function downloadFile(content, type, filename) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
