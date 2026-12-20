import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock3,
  Globe2,
  Network,
  Radio,
  ShieldCheck,
  TerminalSquare,
} from 'lucide-react';

const sensorNames = {
  'cowrie-ssh': 'SSH · Cowrie',
  'canary-web': 'Portal de proveedores',
  'canary-bd': 'MySQL ficticio · MariaDB',
  'sensor-remoto-a': 'Señuelo remoto A',
  'sensor-remoto-b': 'Señuelo remoto B',
};
const eventNames = {
  'cowrie.session.connect': 'Conexión SSH',
  'cowrie.session.closed': 'Sesión SSH cerrada',
  'cowrie.login.failed': 'Autenticación fallida',
  'cowrie.login.success': 'Acceso aceptado al señuelo SSH',
  'cowrie.command.input': 'Comando registrado',
  'opencanary.http.3000': 'Visita al portal',
  'opencanary.http.3001': 'Intento de inicio de sesión web',
  'opencanary.http.3004': 'Credencial ficticia aceptada',
  'opencanary.http.3003': 'Redirección web',
  'opencanary.mysql.9003': 'Conexión MySQL',
  'opencanary.mysql.8001': 'Intento de acceso MySQL',
  'mysql.connection': 'Conexión a la base ficticia',
  'mysql.auth.failed': 'Autenticación MySQL rechazada',
  'mysql.query': 'Consulta SQL en la base ficticia',
  'honeypot.http.request': 'Solicitud web remota',
};
const ruleNames = {
  acceso_senuelo_ssh: 'Acceso aceptado al señuelo SSH',
  multiples_conexiones: 'Múltiples conexiones SSH',
  autenticaciones_fallidas: 'Autenticaciones fallidas',
  intento_acceso_web_local: 'Intento de acceso web',
  credencial_honeypot_detectada: 'Credencial señuelo utilizada',
  intento_acceso_mysql_local: 'Intento de acceso MySQL',
  lectura_base_ficticia: 'Consulta a datos ficticios',
  multiples_conexiones_web: 'Múltiples conexiones web',
};
const time = (d) =>
  d
    ? new Date(d).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '—';
const API = import.meta.env.VITE_API_BASE || '';
const traceOrderStatus = {
  pendiente: 'Pendiente de entrega', entregada: 'Entregada',
  aplicada: 'Aplicada', fallida: 'Fallida', revertida: 'Revertida',
  caducada: 'Caducada', sin_confirmacion: 'Resultado no confirmado',
};
const decisionName = (x) =>
  ({
    sin_accion: 'Sin cambio solicitado',
    cooldown: 'En periodo de espera',
    solicitada: 'Cambio solicitado',
  })[x] || x;

function responseFor(alert, actions, decisions) {
  if (!alert)
    return {
      label: 'Sin respuesta vinculada',
      detail: 'La respuesta aparece cuando existe una decisión para una alerta.',
      tone: 'muted',
    };
  const decision = decisions.find((d) => String(d.alerta_id) === String(alert.id));
  const action =
    actions.find((a) => String(a.alerta_id) === String(alert.id)) ||
    actions.find((a) => decision?.accion_id && String(a.id) === String(decision.accion_id));
  if (action) {
    if (action.estado === 'aplicada')
      return {
        label: 'Cambio MTD aplicado',
        detail: `Gateway :${action.puerto_anterior || '—'} → :${action.puerto_destino}. ${action.puerto_anterior && action.puerto_anterior !== action.puerto_destino ? 'El puerto anterior se desactiva en el gateway.' : 'Consulta el historial para más detalles.'}`,
        tone: 'success',
      };
    if (action.estado === 'fallida' || action.estado === 'revertida')
      return {
        label: action.estado === 'revertida' ? 'Cambio revertido' : 'Cambio fallido',
        detail: 'Consulta el historial MTD para revisar el resultado.',
        tone: 'danger',
      };
    return {
      label: 'Cambio en proceso',
      detail: `Estado registrado: ${action.estado}. Aún no se confirma el cambio.`,
      tone: 'pending',
    };
  }
  if (decision)
    return {
      label: decisionName(decision.resultado),
      detail:
        decision.motivo === 'SENSOR NO HABILITADO'
          ? 'La política MTD automática solo actúa sobre el gateway SSH.'
          : decision.motivo === 'VERIFICACION INTERNA DEL GATEWAY'
            ? 'El origen corresponde a una comprobación del gateway.'
            : decision.motivo || 'Consulta el historial de decisiones.',
      tone: decision.resultado === 'sin_accion' ? 'muted' : 'pending',
    };
  return {
    label: 'Sin decisión visible',
    detail: 'No hay una decisión para esta alerta en el historial consultado.',
    tone: 'muted',
  };
}

export default function TracePanel({ data, session, liveAlert, onDetail, onDefense, onExplain }) {
  const [choice, setChoice] = useState('event'),
    [linkedEvent, setLinkedEvent] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const [webTrace, setWebTrace] = useState(null);
  const [sshEvents, setSshEvents] = useState([]),
    [sshEventsError, setSshEventsError] = useState('');
  const local = session.tenant_id === 'lab';
  const alerts = data.latestAlerts.data;
  useEffect(() => {
    if (liveAlert?.id) setChoice(`alert:${liveAlert.id}`);
  }, [liveAlert?.id]);
  useEffect(() => {
    if (
      choice !== 'event' &&
      !alerts.some((a) => 'alert:' + a.id === choice) &&
      choice !== 'alert:' + liveAlert?.id
    ) {
      setChoice('event');
    }
  }, [alerts, choice, liveAlert?.id]);
  const alertId = choice.startsWith('alert:') ? choice.slice(6) : null;
  const latestInteraction =
    data.overview.recientes.find((e) => e.sensor !== 'cowrie-ssh' ||
      ['cowrie.session.connect', 'cowrie.login.failed', 'cowrie.login.success', 'cowrie.command.input'].includes(e.tipo)) ||
    data.overview.recientes[0];
  const alert = alertId
    ? alerts.find((a) => String(a.id) === alertId)
    : alerts.find((a) => String(a.evento_id) === String(latestInteraction?.id));
  useEffect(() => {
    if (!alertId || !alert?.evento_id) {
      setLinkedEvent(null);
      setError('');
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLinkedEvent(null);
    setError('');
    setLoading(true);
    fetch(`${API}/api/events/${alert.evento_id}`, {
      signal: controller.signal,
      headers: { Authorization: `Bearer ${session.token}` },
      cache: 'no-store',
    })
      .then((r) => {
        if (!r.ok) throw Error('No se pudo consultar el evento relacionado.');
        return r.json();
      })
      .then((e) => {
        setLinkedEvent(e);
        setLoading(false);
      })
      .catch((e) => {
        if (e.name !== 'AbortError') {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [alertId, alert?.evento_id, session.token]);
  const webTraceAlert = !local && session.rol === 'admin' && alert?.regla === 'multiples_conexiones_web' && !alert.simulado
    ? String(alert.id) : null;
  useEffect(() => {
    if (!webTraceAlert) return;
    const controller = new AbortController();
    let active = true;
    const loadTrace = async () => {
      try {
        const r = await fetch(`${API}/api/companies/${encodeURIComponent(session.tenant_id)}/agents/trace/${encodeURIComponent(webTraceAlert)}`, {
          signal: controller.signal,
          headers: { Authorization: `Bearer ${session.token}` },
          cache: 'no-store',
        });
        if (!r.ok) throw Error('No se pudo consultar el historial de rotación.');
        const result = await r.json();
        if (active) setWebTrace({ alertId: webTraceAlert, token: session.token, ...result });
      } catch (e) {
        if (active && e.name !== 'AbortError') setWebTrace({ alertId: webTraceAlert, token: session.token, error: true });
      }
    };
    loadTrace();
    const timer = setInterval(loadTrace, 5000);
    return () => { active = false; controller.abort(); clearInterval(timer); };
  }, [webTraceAlert, session.token, session.tenant_id]);
  const currentWebTrace = webTrace?.alertId === webTraceAlert && webTrace.token === session.token ? webTrace : null;
  const event = alertId
    ? String(linkedEvent?.id) === String(alert?.evento_id)
      ? linkedEvent
      : null
    : latestInteraction;
  const sshSession = event?.sensor === 'cowrie-ssh' ? event.sesion : null;
  const visibleSshEvents = sshEvents.filter((item) =>
    ['cowrie.session.connect', 'cowrie.login.failed', 'cowrie.login.success', 'cowrie.command.input', 'cowrie.session.closed'].includes(item.tipo));
  useEffect(() => {
    if (!sshSession) {
      setSshEvents([]);
      setSshEventsError('');
      return;
    }
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      try {
        const r = await fetch(`${API}/api/ssh-sessions/${encodeURIComponent(sshSession)}/events`, {
          signal: controller.signal,
          headers: { Authorization: `Bearer ${session.token}` },
          cache: 'no-store',
        });
        if (!r.ok) throw Error('No se pudo cargar la sesión SSH.');
        const body = await r.json();
        if (active) {
          setSshEvents(body.data || []);
          setSshEventsError('');
        }
      } catch (e) {
        if (active && e.name !== 'AbortError') setSshEventsError(e.message);
      }
    };
    load();
    const timer = setInterval(load, 2500);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [sshSession, session.token]);
  const response = local
    ? responseFor(alert, data.mtd.acciones, data.mtd.decisiones)
    : {
        label: 'MTD web manual',
        detail: 'El administrador elige el puerto en la gestión del agente.',
        tone: 'blue',
      };
  const progress = data.overview.monitoreo.find(
    (s) => s.sensor === event?.sensor && s.origen_contado === event.ip_origen,
  );
  const analysis =
    alert?.cantidad != null
      ? alert.cantidad + ' eventos · umbral ' + alert.umbral
      : progress && !event.simulado && String(progress.evento_id) === String(event.id)
        ? 'Ahora · ' + progress.cantidad + ' de ' + progress.umbral
        : 'Evento guardado';
  const waiting = alertId && !alert;
  const explanations = [
    event
      ? event.sensor === 'cowrie-ssh' || event.sensor === 'canary-web' || event.sensor === 'canary-bd'
        ? `IP de origen preservada por el relé Host-Only para ${sensorNames[event.sensor] || event.sensor}.`
        : `Dirección de origen informada por ${sensorNames[event.sensor] || event.sensor}.`
          : 'La IP aparecerá cuando el sensor reciba una conexión de Kali.',
    local
      ? event?.tipo === 'cowrie.command.input'
        ? 'Cowrie registró el comando que escribió el cliente en su consola señuelo. El comando no se ejecuta en Windows.'
        : event?.tipo === 'cowrie.login.success'
          ? 'Cowrie aceptó el acceso al shell falso y DeceptionNet creó una alerta. No se verificó una cuenta real del sistema.'
        : event?.sensor === 'canary-bd' && event?.tipo === 'mysql.query'
          ? 'MariaDB recibió una consulta real a la base de datos ficticia y registró la sentencia observada.'
          : event?.sensor === 'canary-web'
            ? 'El portal ficticio registró la visita o el intento de acceso desde el navegador de Kali.'
            : 'El señuelo registró una interacción de red desde Kali.'
      : 'El agente envía al servidor los registros del señuelo web de esta empresa.',
    alert
      ? `La regla «${ruleNames[alert.regla] || alert.regla}» evaluó ${alert.cantidad} eventos del sensor y origen observados dentro de ${alert.ventana_segundos} segundos; su umbral era ${alert.umbral}.`
      : progress
        ? `La regla de ${sensorNames[event?.sensor] || event?.sensor} lleva ${progress.cantidad} de ${progress.umbral} eventos dentro de ${progress.ventana_segundos} segundos.`
        : event?.tipo === 'mysql.query'
          ? 'La lectura de datos ficticios tiene una regla inmediata independiente del umbral de autenticaciones fallidas MySQL.'
          : 'El evento se guarda aunque todavía no alcance ninguna regla configurada.',
    alert
      ? `La regla ${ruleNames[alert.regla] || alert.regla} alcanzó el umbral y guardó la alerta #${alert.id}. Los eventos posteriores siguen guardándose; la deduplicación evita repetir avisos para ese origen durante la ventana.`
      : 'No se creó una alerta para este evento. Revisa la regla configurada y el progreso por señuelo.',
    local
      ? response.detail
      : 'El administrador puede mover el acceso web desde Defensa MTD. El agente verifica el nuevo puerto antes de cerrar el anterior.',
  ];
  const stages = [
    {
      icon: Globe2,
      title: '1 · Origen',
      label: event?.ip_origen || 'Esperando actividad',
        detail: event
          ? ['cowrie-ssh', 'canary-web', 'canary-bd'].includes(event.sensor)
            ? 'IP preservada por relé Host-Only'
            : 'IP informada por el sensor'
          : 'Haz una prueba desde Kali.',
      tone: 'blue',
    },
    {
      icon: Radio,
      title: '2 · Señuelo',
      label: event ? sensorNames[event.sensor] || event.sensor : 'Sin evento',
      detail: event
        ? `${eventNames[event.tipo] || event.tipo}${event.comando ? `: ${event.comando}` : ''}`
        : 'El sensor registrará la interacción.',
      tone: 'cyan',
    },
    {
      icon: Network,
      title: '3 · Análisis',
      label: event ? analysis : 'En espera',
      detail: event
        ? `Evento #${event.id} · ${alert?.ventana_segundos ? 'Ventana de ' + alert.ventana_segundos + ' s' : time(event.fecha_recepcion)}`
        : 'Aún no hay un evento seleccionado.',
      tone: 'violet',
    },
    {
      icon: Bell,
      title: '4 · Alerta',
      label: alert ? ruleNames[alert.regla] || alert.regla : 'Sin alerta vinculada',
      detail: alert
        ? `#${alert.id} · ${time(alert.fecha_alerta)}${alert.simulado ? ' · Simulada' : ''}`
        : 'El evento puede no alcanzar una regla.',
      tone: alert ? 'amber' : 'muted',
    },
    {
      icon: ShieldCheck,
      title: '5 · Respuesta',
      label: response.label,
      detail: response.detail,
      tone: response.tone,
    },
  ];
  return (
    <section className="trace-card" aria-labelledby="trace-title">
      <div className="trace-head">
        <div>
          <span className="eyebrow">TRAZABILIDAD DEL REGISTRO</span>
          <h2 id="trace-title">Del primer contacto a la respuesta</h2>
          <p>El selector marca las alertas simuladas. Los contadores de Kali solo incluyen actividad observada por los sensores.</p>
        </div>
        <label className="trace-select">
          <span>Registro seleccionado</span>
          <select
            value={choice}
            onChange={(e) => {
              setChoice(e.target.value);
            }}
          >
            <option value="event">Última interacción recibida</option>
            {alerts.map((a) => (
              <option key={a.id} value={`alert:${a.id}`}>
                {a.simulado ? 'SIMULADA · ' : ''}Alerta #{a.id} · {ruleNames[a.regla] || a.regla}
              </option>
            ))}
          </select>
        </label>
      </div>
      {(waiting || loading) && (
        <p className="trace-info">
          <Clock3 size={15} /> Consultando el evento y la alerta confirmados…
        </p>
      )}
      {error && (
        <p className="trace-error" role="alert">
          {error}
        </p>
      )}
      <div className="trace-stages" key={String(event?.id) + String(alert?.id) + response.label}>
        {stages.map((s, i) => {
          const Icon = s.icon;
          return (
            <React.Fragment key={s.title}>
              <button
                type="button"
                className={`trace-stage ${s.tone}`}
                onClick={() =>
                  onExplain({ Icon, title: s.title, explanation: explanations[i], color: s.tone })
                }
              >
                <span className="trace-icon">
                  <Icon size={21} />
                </span>
                <span className="trace-stage-title">{s.title}</span>
                <strong>{s.label}</strong>
                <small>{s.detail}</small>
              </button>
              {i < stages.length - 1 && (
                <span className="trace-arrow">
                  <ArrowRight size={17} />
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
      {sshSession && (
        <section className="ssh-session" aria-label="Actividad de esta sesión SSH" aria-live="polite">
          <header>
            <TerminalSquare size={18} />
            <div>
              <strong>Sesión SSH desde Kali</strong>
              <small>Conexión, autenticación y comandos escritos; no se muestran respuestas de la shell</small>
            </div>
            <code>{sshSession}</code>
          </header>
          {sshEventsError ? <p role="alert">{sshEventsError}</p>
            : !visibleSshEvents.length ? <p>Esperando los eventos de esta sesión…</p>
            : <ol>{visibleSshEvents.map((item) => (
                <li key={item.id}>
                  <time>{time(item.fecha_evento)}</time>
                  <span className="ssh-session-mark" />
                  <div>
                    <strong>{eventNames[item.tipo] || item.tipo}</strong>
                    {item.tipo === 'cowrie.command.input' && <code>{item.comando || '(comando vacío)'}</code>}
                    {(item.tipo === 'cowrie.login.success' || item.tipo === 'cowrie.login.failed') && item.usuario &&
                      <small>Usuario: {item.usuario}</small>}
                  </div>
                </li>
              ))}</ol>}
        </section>
      )}
      {webTraceAlert && (
        <div className="trace-info">
          <strong>Órdenes manuales del mismo agente</strong>
          <p>Hasta cinco minutos después de la alerta. Coincidir en el tiempo no significa que la alerta haya iniciado la rotación.</p>
          {currentWebTrace?.error ? <p role="status">No se pudo consultar el historial.</p>
            : !currentWebTrace ? <p role="status">Consultando órdenes…</p>
            : !currentWebTrace.data.length ? <p>No hay órdenes registradas en esta ventana.</p>
            : <ul>{currentWebTrace.data.map((order) => (
                <li key={order.id}>
                  <strong>{order.solicitado_por || 'Solicitante no registrado'}</strong>
                  {' solicitó a las '}{time(order.creada_en)}{'. '}
                  {order.confirmada_en
                    ? `Agente #${order.agente_id} confirmó a las ${time(order.confirmada_en)}: ${traceOrderStatus[order.estado] || order.estado}.`
                    : `Agente #${order.agente_id}: ${traceOrderStatus[order.estado] || order.estado}; sin confirmación.`}
                </li>
              ))}</ul>}
          {currentWebTrace?.mas && <p>Mostrando las primeras cinco órdenes.</p>}
        </div>
      )}
      <div className="trace-footer">
        <span>
          <Activity size={15} />{' '}
          {event?.simulado ? 'Prueba local simulada' : event ? 'Origen preservado por relé Host-Only' : 'Esperando registros'}
        </span>
        <div>
          {event && (
            <button onClick={() => onDetail({ item: event, kind: 'event' })}>
              Ver evento <ArrowRight size={14} />
            </button>
          )}
          {alert && (
            <button onClick={() => onDetail({ item: alert, kind: 'alert' })}>
              Ver alerta <ArrowRight size={14} />
            </button>
          )}
          <button onClick={onDefense}>
            {local ? 'Ver MTD' : 'Defensa web'} <ArrowRight size={14} />
          </button>
        </div>
      </div>
      <p className="trace-limit">
        <CheckCircle2 size={15} />{' '}
        {local
          ? 'MTD cambia la entrada SSH de Kali entre 2201–2203. El puerto directo 2222 no se publica en el host.'
          : 'La rotación web requiere una orden manual. La alerta por sí sola no cambia el puerto.'}
      </p>
    </section>
  );
}
