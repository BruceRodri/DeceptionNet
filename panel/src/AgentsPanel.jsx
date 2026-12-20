import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import AgentMtd from './AgentMtd.jsx';
import CopyButton from './CopyButton.jsx';
const API = import.meta.env.VITE_API_BASE || '';
export default function AgentsPanel({ company, session, onExpired, onGuide, onCatalogChange }) {
  const canManage=session.tenant_id==='lab';
  const [agents, setAgents] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [secret, setSecret] = useState(null),
    [days, setDays] = useState(30),
    [message, setMessage] = useState('');
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    const hide = () => setReveal(false);
    window.addEventListener('blur', hide);
    return () => window.removeEventListener('blur', hide);
  }, []);
  useEffect(() => {
    setReveal(false);
  }, [secret?.id]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  const base = `/api/companies/${encodeURIComponent(company.id)}/agents`;
  async function call(path = '', body) {
    const r = await fetch(API + base + path, {
      method: body === undefined ? 'GET' : 'POST',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${session.token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const v = await r.json();
    if (!r.ok) {
      if (r.status === 401) onExpired();
      throw Error(
        v.mensaje ||
          (r.status === 403
            ? 'No tienes permiso para gestionar estos agentes.'
            : 'No se pudo completar la operación.'),
      );
    }
    return v;
  }
  async function load() {
    setAgents((await call()).data);
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
    const timer = setInterval(() => load().catch((e) => setError(e.message)), 5000);
    return () => clearInterval(timer);
  }, []);
  async function run(fn) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget,
      nombre = new FormData(form).get('nombre');
    await run(async () => {
      await call('', { nombre });
      form.reset();
      setMessage('Agente registrado. Ahora puedes generar su credencial.');
    });
  }
  function saveInstaller(file) {
    const url = URL.createObjectURL(new Blob([file.contenido], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = file.nombre;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function download(a) {
    await run(async () => {
      const file = await call(`/${a.id}/installer`);
      saveInstaller(file);
      setMessage('Instalador descargado. Ejecútalo en PowerShell y pega la credencial solo cuando te la pida.');
    });
  }
  async function retire(a) {
    if(!window.confirm('¿Eliminar a ' + a.nombre + ' (#' + a.id + ') de los agentes activos? Sus credenciales se revocarán. Se conserva su historial y no se desinstala de Windows.')) return;
    await run(async () => {
      await call('/' + a.id + '/retire',{});
      if(String(secret?.agente_id) === String(a.id)) setSecret(null);
      setMessage('Agente eliminado de la lista activa. Su historial se conserva.');
      onCatalogChange?.();
    });
  }
  function state(a) {
    if (!a.ultima_comunicacion) return 'Pendiente de instalación';
    if (!a.credenciales.some((c) => c.estado === 'vigente')) return 'Sin credencial vigente';
    if (!a.contacto_reciente) return 'Sin contacto reciente';
    if (a.ultimo_estado === 'error') return 'Requiere revisión';
    return a.ultimo_estado === 'operativo'
      ? 'Operativo · Contacto reciente'
      : 'Contacto recibido · Esperando estado';
  }
  const reasons = {
    listo: 'Envío disponible',
    fuente_ausente: 'No se encuentra el archivo del señuelo',
    archivo_modificado: 'El archivo de registros cambió; revisa la cola',
    envio_pendiente: 'Hay un error de envío; revisa conexión y registros',
    datos_invalidos: 'Revisa el formato de los registros',
  };
  async function issue(a) {
    if (
      a.credenciales.some((c) => c.estado === 'vigente') &&
      !window.confirm('La credencial anterior dejará de funcionar. ¿Generar una nueva?')
    )
      return;
    await run(async () => {
      const result = await call(`/${a.id}/credentials`, { dias: Number(days) });
      setSecret({ ...result, agente: a.nombre, agente_id: a.id });
    });
  }
  return (
    <section className="agent-workspace">
      <header className="agent-workspace-head">
        <div>
          <span className="eyebrow">CONTROL DE SENSORES</span>
          <h2>{company.nombre}</h2>
          <p>{canManage?'Gestiona los agentes de esta empresa.':'Consulta el estado de tus agentes. El laboratorio gestiona su instalación y sus credenciales.'}</p>
        </div>
        <span className="agent-refresh"><i /> Estado sincronizado cada 5 s</span>
      </header>
      <div className="agent-scope">
        <span className="agent-scope-icon"><ShieldCheck size={19} /></span>
        <p><b>Sensor disponible: Web</b><span>El agente instala un señuelo HTTP. Los honeypots SSH y MySQL se administran desde Laboratorio local.</span></p>
      </div>
      {canManage&&<>
      <div className="agent-setup-grid">
        <section className="agent-step-card">
          <span className="agent-step-index">01</span>
          <div className="agent-step-copy"><h3>Registra el agente</h3><p>Usa un nombre que identifique el equipo o servicio monitoreado.</p></div>
          <form className="agent-create" onSubmit={create}>
            <label>
              Nombre del agente
              <input name="nombre" required minLength={2} maxLength={80} placeholder="Ej. Servidor de oficina" />
            </label>
            <button className="button primary" disabled={busy}>
              {busy ? 'Registrando…' : 'Añadir agente'}
            </button>
          </form>
        </section>
        <section className="agent-step-card agent-credential-config">
          <span className="agent-step-index">02</span>
          <div className="agent-step-copy"><h3>Define la vigencia</h3><p>Se aplicará a la siguiente credencial que generes o renueves.</p></div>
          <label className="agent-days">
            Vigencia <span>1–365 días</span>
            <input type="number" min="1" max="365" step="1" value={days} onChange={(e) => setDays(e.target.value)} />
          </label>
        </section>
      </div>
      <details className="agent-install-help">
        <summary>Ver pasos de instalación y prueba</summary>
        <ol>
          <li>Registra el agente y genera su credencial. Guárdala en privado.</li>
          <li>Descarga el instalador y ejecútalo con PowerShell en el equipo que alojará el señuelo.</li>
          <li>El instalador elige dos puertos libres. Pega la credencial cuando te la solicite.</li>
          <li>Cuando el estado aparezca como operativo, abre la URL del señuelo y observa sus eventos en el panel.</li>
        </ol>
        <p>El instalador prepara un señuelo HTTP. Para consultar registros, ejecuta <code>docker compose logs --tail 30 agente</code> desde su carpeta. La regla inicial genera alerta con 10 solicitudes en 300 segundos.</p>
      </details>
      </>}
      {canManage&&secret && (
        <section className="agent-secret agent-secret-panel" role="status">
          <div><span className="eyebrow">ACCESO DEL AGENTE</span><strong>Guarda la credencial de {secret.agente}</strong>
          <p>Se muestra una sola vez. Copia y conserva el valor en un lugar privado; al cerrar este panel no se puede recuperar.</p></div>
          <label>
            Credencial del agente
            <input
              type={reveal ? 'text' : 'password'}
              readOnly
              value={secret.credencial}
              onFocus={(e) => e.target.select()}
              spellCheck={false}
              autoComplete="off"
            />
          </label>
          <button type="button" className="button" aria-pressed={reveal} onClick={() => setReveal((x) => !x)}>
            {reveal ? 'Ocultar valor' : 'Mostrar credencial'}
          </button>
          <CopyButton label="Copiar credencial" value={secret.credencial}/>
          <small>Vence: {new Date(secret.vence_en).toLocaleString('es-EC')}</small>
          <button type="button" className="button" onClick={() => setSecret(null)}>
            Ya la guardé · Ocultar
          </button>
        </section>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="success-message" role="status">
          {message}
        </p>
      )}
      <section className="agent-inventory">
        <div className="agent-inventory-head"><div><span className="eyebrow">INVENTARIO</span><h3>Agentes registrados</h3></div>
          {agents && <span className="agent-count">{agents.length} {agents.length === 1 ? 'agente' : 'agentes'}</span>}
        </div>
        {!agents ? <p className="agent-loading">Cargando inventario…</p> : agents.length === 0 ? (
          <div className="agent-empty"><span className="agent-empty-mark"><ShieldCheck size={22} /></span><div><strong>Aún no hay agentes en esta empresa</strong><p>El administrador del laboratorio puede registrar y conectar un agente.</p></div></div>
        ) : (
          <div className="agent-list">
            {agents.map((a) => {
              const hasCredential = a.credenciales.some((c) => c.estado === 'vigente');
              const operational = a.contacto_reciente && a.ultimo_estado === 'operativo' && hasCredential;
              return <article className="agent-card" key={a.id}>
                <header className="agent-card-head">
                  <div className="agent-identity"><span className="agent-device"><ShieldCheck size={20} /></span><div><h4>{a.nombre}</h4><small>Agente #{a.id} · Sensor Web</small></div></div>
                  <span className={`agent-state ${operational ? 'is-operational' : a.ultimo_estado === 'error' ? 'is-error' : 'is-pending'}`}><i />{state(a)}</span>
                </header>
                <div className="agent-card-facts">
                  <div><span>Último contacto</span><strong>{a.ultima_comunicacion ? new Date(a.ultima_comunicacion).toLocaleString('es-EC') : 'Aún no se instala'}</strong></div>
                  <div><span>Sensor</span><strong>{a.sensores?.length ? a.sensores.map((s) => s.nombre).join(', ') : 'Web · pendiente del primer contacto'}</strong></div>
                </div>
                {a.ultimo_detalle && <p className="agent-diagnostic">{reasons[a.ultimo_detalle] || 'Revisa la conexión y los registros del agente.'}</p>}
                {canManage&&<>
                <div className="agent-actions">
                  {!operational && <button className="button primary" disabled={busy} onClick={() => onGuide(a)}>Instalar paso a paso</button>}
                  <button className="button" disabled={busy || !Number.isInteger(Number(days)) || Number(days) < 1 || Number(days) > 365} onClick={() => issue(a)}>{hasCredential ? 'Renovar credencial' : 'Generar solo la credencial'}</button>
                  <button className="button" disabled={busy} onClick={() => download(a)}>Descargar solo el instalador</button>
                  {!a.simulado && <button className="button" disabled={busy} onClick={() => retire(a)}>Eliminar agente</button>}
                </div>
                <details className="agent-credentials">
                  <summary>Credenciales y revocación <span>{a.credenciales.length}</span></summary>
                  {a.credenciales.length ? <ul>{a.credenciales.map((c) => <li key={c.id}><span>Credencial #{c.id} · <b>{c.estado}</b> · Vence {c.vence_en ? new Date(c.vence_en).toLocaleDateString('es-EC') : 'sin vencimiento'}</span>{c.estado === 'vigente' && <button type="button" className="button" disabled={busy} onClick={() => { if (window.confirm('¿Revocar esta credencial? Dejará de ser válida.')) run(async () => { await call(`/${a.id}/credentials/${c.id}/revoke`, {}); if (String(secret?.id) === String(c.id)) setSecret(null); setMessage('Credencial revocada.'); }); }}>Revocar</button>}</li>)}</ul> : <p>Aún no se han generado credenciales.</p>}
                </details>
                </>}
                <AgentMtd agent={a} call={call} reload={load} readOnly={!canManage} />
              </article>;
            })}
          </div>
        )}
      </section>
    </section>
  );
}
