export default function StorageRecovery({ error, rawSnapshot, onRetry, onRestore, onResetDemo }) {
  const downloadSnapshot = () => {
    const blob = new Blob([rawSnapshot], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vitrina-copia-recuperacion.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="startup-recovery" role="alert">
      <p className="eyebrow">No se cargaron los datos</p>
      <h1>La copia local necesita revisión</h1>
      <p>{error}</p>
      <p>No reemplazamos la información guardada. Podés descargarla antes de intentar restaurar una copia válida.</p>
      <div className="recovery-actions">
        {rawSnapshot && <button onClick={downloadSnapshot}>Descargar copia actual</button>}
        <button onClick={onRetry}>Volver a intentar</button>
        <label className="upload">Restaurar una copia válida<input type="file" accept=".json,application/json" onChange={onRestore} /></label>
        <button className="danger-fill" onClick={onResetDemo}>Reiniciar con datos de demostración</button>
      </div>
    </main>
  );
}
