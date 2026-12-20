import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import TracePanel from './TracePanel.jsx';

import { SignalBoard } from './Signals.jsx';
const ruleLabels = {
  multiples_conexiones: 'Conexiones SSH',
  intento_acceso_web_local: 'Intentos de acceso Web',
  intento_acceso_mysql_local: 'Autenticaciones fallidas MySQL',
};
function AlertSettings({ session, rules, onSaved }) {
  const [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    const form = new FormData(e.currentTarget),
      payload = {};
    for (const k of Object.keys(ruleLabels))
      payload[k] = {
        umbral: Number(form.get(k + '_umbral')),
        ventana_segundos: Number(form.get(k + '_ventana')),
      };
    try {
      const r = await fetch('/api/alert-rules', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await r.json();
      if (!r.ok) throw Error(body.mensaje || 'No se pudo guardar la configuración.');
      await onSaved();
      setMessage('Configuración guardada. Se aplicará a los próximos eventos.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (!rules) return null;
  return (
    <section id="configurar-alertas" className="card alert-settings">
      <div className="section-head">
        <div>
          <span className="eyebrow">REGLAS DEL LABORATORIO</span>
          <h2>Configurar alertas</h2>
          <p>Elige cuántos intentos del mismo origen deben ocurrir dentro de cada ventana.</p>
        </div>
      </div>
      {session.rol === 'admin' ? (
        <form onSubmit={save} key={JSON.stringify(rules)}>
          <div className="alert-settings-grid">
            {Object.entries(ruleLabels).map(([k, label]) => (
              <article key={k} role="group" aria-label={label}>
                <strong>{label}</strong>
                <label>
                  Cantidad mínima
                  <input
                    type="number"
                    name={k + '_umbral'}
                    min="1"
                    max="1000"
                    required
                    defaultValue={rules[k].umbral}
                  />
                </label>
                <label>
                  Ventana en segundos
                  <input
                    type="number"
                    name={k + '_ventana'}
                    min="10"
                    max="86400"
                    required
                    defaultValue={rules[k].ventana_segundos}
                  />
                </label>
              </article>
            ))}
          </div>
          <button className="button primary" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar reglas'}
          </button>
        </form>
      ) : (
        <p>Solo un administrador puede modificar estas reglas.</p>
      )}
      {message && (
        <p className="success-message" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      <p className="card-note">
        El detector cuenta eventos por señuelo y origen. Los eventos existentes dentro de la ventana pueden
        contar. Tras una alerta, se evita repetir la misma regla y origen durante esa ventana. Web y MySQL
        cuentan intentos fallidos de autenticación, no visitas o conexiones sin inicio de sesión. Una consulta a la tabla ficticia dispara además una alerta de acceso a datos; esa regla inmediata no se configura aquí.
      </p>
    </section>
  );
}

export default function MonitorExterno({
  data,
  live,
  liveAlert,
  onDetail,
  onViewSensor,
  onDefense,
  Timeline,
  session,
  refresh,
  onCompanies,
  onExplain,
}) {
  const lab = session.tenant_id === 'lab',
    rules = data.overview.configuracion;
  return (
    <>
      <div className="page-heading monitor-heading">
        <div>
          <h1>Monitoreo en vivo</h1>
          <p>
            {lab
              ? 'Haz una prueba en otra ventana y sigue el resultado aquí.'
              : 'Observa las solicitudes que reciben los sensores de tu empresa.'}
          </p>
        </div>
        {lab && (
          <a className="button" href="#configurar-alertas">
            Configurar alertas ↓
          </a>
        )}
      </div>
      <TracePanel
        onExplain={onExplain}
        data={data}
        session={session}
        live={live}
        liveAlert={liveAlert}
        onDetail={onDetail}
        onDefense={onDefense}
      />
      <SignalBoard
        data={data}
        live={live}
        onViewSensor={onViewSensor}
        manage={!lab && session.rol === 'admin' ? onCompanies : null}
      />
      <section className="card">
        <div className="section-head">
          <h2>Últimos eventos</h2>
          <Activity size={19} />
        </div>
        <Timeline rows={data.overview.recientes} limit={7} onDetail={onDetail} />
      </section>
      {lab && <AlertSettings session={session} rules={rules} onSaved={refresh} />}
    </>
  );
}
