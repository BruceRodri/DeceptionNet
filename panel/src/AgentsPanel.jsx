import React, { useEffect, useState } from 'react';
import AgentMtd from './AgentMtd.jsx';
const API = import.meta.env.VITE_API_BASE || '';
export default function AgentsPanel({ company, session, onExpired }) {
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
  async function download(a) {
    await run(async () => {
      const file = await call(`/${a.id}/installer`);
      const url = URL.createObjectURL(new Blob([file.contenido], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.nombre;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Instalador descargado. Abre «Cómo instalar y probar el agente» para continuar.');
    });
  }
  function state(a) {
    if (!a.credenciales.some((c) => c.estado === 'vigente')) return 'Sin credencial vigente';
    if (!a.ultima_comunicacion) return 'Pendiente de instalación';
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
    <section className="card agent-panel">
      <div className="section-head">
        <div>
          <span className="eyebrow">AGENTES DE LA EMPRESA</span>
          <h2>{company.nombre}</h2>
          <p>El agente registra y envía al panel las solicitudes recibidas por el señuelo web de esta empresa.</p>
        </div>
      </div>
      <div className="notice">
        <strong>Qué instala:</strong> un agente y un señuelo HTTP local en este equipo con Docker Desktop. No instala SSH ni MySQL; esos señuelos pertenecen al laboratorio. El panel consulta su
        estado cada 5 segundos; sin contacto durante 30 segundos se indica que requiere revisión.
      </div>
      <details className="agent-install-help">
        <summary>Cómo instalar y probar el agente</summary>
        <ol>
          <li>Registra el agente y genera su credencial. Guárdala en privado.</li>
          <li>Pulsa Descargar instalador. Abre PowerShell en la carpeta donde se descargó.</li>
          <li>
            Ejecuta <code>powershell -NoProfile -ExecutionPolicy Bypass -File .\Instalar-agente-ID.ps1</code>,
            sustituyendo ID por el número del archivo.
          </li>
          <li>
            Elige el primer puerto de una pareja libre (8090 y 8091 para el primero, 8092 y 8093 para otro) y
            pega la credencial cuando se solicite. No se mostrará en pantalla. Docker Desktop y DeceptionNet
            central deben estar iniciados.
          </li>
          <li>
            Espera a que el estado indique Operativo. Abre manualmente la URL que muestra el instalador y
            consulta los eventos con la cuenta de esta empresa.
          </li>
        </ol>
        <p>
          Cada visita al señuelo web cuenta como una solicitud. Su regla remota inicial es 10 solicitudes en
          300 segundos; la configuración de alertas del laboratorio no modifica esta regla.
        </p>
        <p>
          Para diagnosticar, entra en la carpeta DeceptionNet-agente-ID y ejecuta{' '}
          <code>docker compose logs --tail 30 agente</code>. Para detenerlo usa{' '}
          <code>docker compose stop</code>. Si renuevas la credencial, vuelve a ejecutar el instalador con
          ella.
        </p>
        <p>
          Este instalador prepara un señuelo HTTP por agente. El MTD web permite cambiar manualmente entre dos
          puertos. SSH y MySQL pertenecen al laboratorio. Los tres honeypots locales siguen disponibles en
          Laboratorio local.
        </p>
      </details>
      <form className="agent-create" onSubmit={create}>
        <label>
          Nombre del agente
          <input
            name="nombre"
            required
            minLength={2}
            maxLength={80}
            placeholder="Ej. Servidor de la oficina"
          />
        </label>
        <button className="button primary" disabled={busy}>
          Registrar agente
        </button>
      </form>
      <label className="agent-days">
        Vigencia de nuevas credenciales (días)
        <input
          type="number"
          min="1"
          max="365"
          step="1"
          value={days}
          onChange={(e) => setDays(e.target.value)}
        />
      </label>
      {secret && (
        <section className="agent-secret" role="status">
          <strong>Guarda ahora la credencial de {secret.agente}</strong>
          <p>
            Selecciona y copia el valor oculto con Ctrl+C. Solo está disponible en esta pantalla. Al cerrarla
            no se puede recuperar; si la pierdes, genera otra. No la compartas ni la proyectes en clase.
          </p>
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
          <button className="button" aria-pressed={reveal} onClick={() => setReveal((x) => !x)}>
            {reveal ? 'Ocultar valor' : 'Mostrar credencial'}
          </button>
          <small>Vence: {new Date(secret.vence_en).toLocaleString('es-EC')}</small>
          <button className="button" onClick={() => setSecret(null)}>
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
      {!agents ? (
        <p>Cargando agentes…</p>
      ) : agents.length === 0 ? (
        <p>Todavía no hay agentes registrados en esta empresa.</p>
      ) : (
        <div className="agent-list">
          {agents.map((a) => (
            <article key={a.id}>
              <div>
                <h3>{a.nombre}</h3>
                <span
                  className={`tag ${a.contacto_reciente && a.ultimo_estado === 'operativo' && a.credenciales.some((c) => c.estado === 'vigente') ? 'lime' : 'amber'}`}
                >
                  {state(a)}
                </span>
                <p>
                  {a.ultima_comunicacion
                    ? 'Último contacto: ' + new Date(a.ultima_comunicacion).toLocaleString('es-EC')
                    : 'Todavía no se recibió ninguna comunicación.'}
                </p>
                {a.ultimo_detalle && (
                  <small>{reasons[a.ultimo_detalle] || 'Consultar registros del agente'}</small>
                )}
              </div>
              <button
                className="button primary"
                disabled={busy || !Number.isInteger(Number(days)) || Number(days) < 1 || Number(days) > 365}
                onClick={() => issue(a)}
              >
                {a.credenciales.some((c) => c.estado === 'vigente')
                  ? 'Renovar credencial'
                  : 'Generar credencial'}
              </button>
              <button className="button" disabled={busy} onClick={() => download(a)}>
                Descargar instalador
              </button>
              <div className="agent-sensors">
                <b>Sensores registrados</b>
                {a.sensores?.length ? (
                  a.sensores.map((s) => <p key={s.id}>Web · {s.nombre}</p>)
                ) : (
                  <p>El sensor web aparecerá tras el primer contacto autenticado.</p>
                )}
              </div>
              <ul>
                {a.credenciales.map((c) => (
                  <li key={c.id}>
                    <span>
                      Credencial #{c.id} · <b>{c.estado}</b> · Vence{' '}
                      {c.vence_en ? new Date(c.vence_en).toLocaleDateString('es-EC') : 'sin vencimiento'}
                    </span>
                    {c.estado === 'vigente' && (
                      <button
                        className="button"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('¿Revocar esta credencial? Dejará de ser válida.'))
                            run(async () => {
                              await call(`/${a.id}/credentials/${c.id}/revoke`, {});
                              if (String(secret?.id) === String(c.id)) setSecret(null);
                              setMessage('Credencial revocada.');
                            });
                        }}
                      >
                        Revocar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <AgentMtd agent={a} call={call} reload={load} />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
