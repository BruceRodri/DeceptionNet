import React, { useEffect, useState } from 'react';

const states = {
  pendiente: 'Pendiente de entrega',
  entregada: 'Esperando confirmación',
  aplicada: 'Aplicada',
  fallida: 'Fallida',
  revertida: 'Puerto anterior conservado',
  caducada: 'Caducada sin entregar',
  sin_confirmacion: 'Sin confirmación',
};
export default function AgentMtd({ agent, call, reload, readOnly = false }) {
  const [orders, setOrders] = useState([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  const path = `/${agent.id}/mtd`;
  async function load() {
    setOrders((await call(path)).data);
  }
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const r = await call(path);
        if (active) {
          setOrders(r.data);
          setError('');
        }
      } catch (e) {
        if (active) setError(e.message);
      }
    };
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [agent.id]);
  async function change(port) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await call(path, { puerto: port, clave: crypto.randomUUID() });
      setMessage('Solicitud registrada. Espera la confirmación del agente.');
      await load();
      await reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const base = agent.puerto_web_base,
    current = agent.mtd_puerto,
    waiting = orders.some((o) => ['pendiente', 'entregada'].includes(o.estado)),
    valid = agent.credenciales.some((c) => c.estado === 'vigente');
  return (
    <section className="agent-mtd">
      <span className="eyebrow">MTD WEB DE ESTA EMPRESA</span>
      <h4>{readOnly?"Acceso web del agente":"Cambia el punto de entrada web"}</h4>
      {base && current ? (
        <>
          <p role="status">
            Acceso web activo ahora: <strong>http://127.0.0.1:{base + current - 2301}</strong>
            {!agent.contacto_reciente && ' · Sin contacto reciente; comprueba el agente.'}
          </p>
          <div className="agent-port-options">
            {[2301, 2302].map((port) => (
              <div key={port + '-' + current} className={current === port ? 'selected' : ''}>
                <strong>:{base + port - 2301}</strong>
                <a href={`http://127.0.0.1:${base + port - 2301}`} target="_blank" rel="noreferrer">
                  Abrir puerto {base + port - 2301} ↗
                </a>
                {!readOnly&&<button
                  className="button"
                  disabled={busy || waiting || current === port || !valid || !agent.contacto_reciente}
                  onClick={() => change(port)}
                >
                  {current === port ? 'Último acceso activo' : 'Cambiar a este puerto'}
                </button>}
              </div>
            ))}
          </div>
          {!readOnly&&<p className="card-note">
            Pulsa «Cambiar a este puerto», espera «Aplicada» y prueba ambos enlaces. El anterior debe dejar de aceptar
            conexiones nuevas y el nuevo debe responder. El agente comprueba el acceso nuevo antes de cerrar el anterior. Prueba ambas
            direcciones. No es un bloqueo general de IP. Las direcciones corresponden al equipo donde se
            instaló el agente.
          </p>}
        </>
      ) : (
        <p>
          {readOnly?'El laboratorio debe instalar y conectar este agente.':'Instala y conecta el agente. El instalador elige dos puertos libres.'}
        </p>
      )}
      <p className="card-note">
        Rotación manual. La alerta web no cambia el puerto automáticamente. Una orden vence en 60 segundos;
        «Sin confirmación» requiere reconectar el agente y revisar el resultado.
      </p>
      {message && waiting && <p role="status">{message}</p>}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {orders.length > 0 && (
        <ol className="agent-mtd-history">
          {orders.slice(0, 5).map((o) => (
            <li key={o.id}>
              <strong>{states[o.estado] || o.estado}</strong>
              <span>
                Acceso {o.puerto === 2301 ? '1' : '2'}
                {base ? ` · :${base + o.puerto - 2301}` : ''} ·{' '}
                {new Date(o.creada_en).toLocaleString('es-EC')}
              </span>
              {o.resultado && <small>{o.resultado}</small>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
