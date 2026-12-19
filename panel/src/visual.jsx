import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Database,
  Eye,
  Fingerprint,
  Layers3,
  LogOut,
  Maximize2,
  Minimize2,
  Network,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Users,
  X,
  Zap,
} from 'lucide-react';
import './visual.css';
import './light.css';
import './workspace.css';
import { CompanyMap, SignalBoard, Summary, Trend } from './Signals.jsx';
import NetworkArt from './NetworkArt.jsx';
import MonitorExterno from './MonitorExterno.jsx';
import AgentsPanel from './AgentsPanel.jsx';

const API = import.meta.env.VITE_API_BASE || '';
const names = {
  'cowrie-ssh': 'SSH · Cowrie',
  'canary-web': 'Web · OpenCanary',
  'canary-bd': 'MySQL · OpenCanary',
  'sensor-remoto-a': 'Señuelo web A',
  'sensor-remoto-b': 'Señuelo web B',
  'sensor-prueba': 'Sensor de prueba',
};
const eventName = (t) =>
  ({
    'cowrie.session.connect': 'Conexión SSH',
    'cowrie.session.closed': 'Sesión SSH cerrada',
    'cowrie.login.success': 'Autenticación aceptada',
    'cowrie.login.failed': 'Autenticación fallida',
    'cowrie.command.input': 'Comando registrado',
    'opencanary.http.3000': 'Solicitud web',
    'opencanary.http.3001': 'Intento de acceso web',
    'opencanary.http.3002': 'Método web no implementado',
    'opencanary.http.3003': 'Redirección web',
    'opencanary.mysql.9003': 'Conexión MySQL',
    'opencanary.mysql.8001': 'Intento de acceso MySQL',
    'honeypot.http.request': 'Solicitud al señuelo remoto',
  })[t] ||
  t ||
  'Evento';
const ruleName = (t) =>
  ({
    autenticaciones_fallidas: 'Autenticaciones fallidas',
    multiples_conexiones: 'Múltiples conexiones SSH',
    multiples_conexiones_web: 'Múltiples conexiones web',
    intento_acceso_web_local: 'Intento de acceso web',
    intento_acceso_mysql_local: 'Intento de acceso MySQL',
  })[t] || t;
const time = (d) =>
  d
    ? new Date(d).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '—';
const date = (d) => (d ? new Date(d).toLocaleString('es-EC') : 'Sin registros');
const num = (n) => Number(n || 0).toLocaleString('es-EC');
const companyName = (o) => (o?.id === 'lab' ? 'Laboratorio local' : o?.nombre || 'Mi organización');
async function request(path, token, { signal, body } = {}) {
  const r = await fetch(API + path, {
    method: body === undefined ? 'GET' : 'POST',
    cache: 'no-store',
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(
      v.mensaje ||
        {
          401: 'La sesión ha terminado. Vuelve a entrar.',
          403: 'Tu cuenta no tiene permiso para esta acción.',
          429: 'Espera un momento antes de volver a intentarlo.',
          502: 'El señuelo no respondió. Comprueba su estado y vuelve a intentarlo.',
        }[r.status] ||
        'No se pudo completar la solicitud. Comprueba los servicios.',
    );
    e.status = r.status;
    throw e;
  }
  return v;
}
function Brand() {
  return (
    <div className="brand">
      <span className="brand-symbol">
        <ShieldCheck size={27} />
      </span>
      <div>
        Deception<span>Net</span>
        <small>CENTRO DE SEGURIDAD</small>
      </div>
    </div>
  );
}
function Tag({ children, tone = 'cyan', dot = false }) {
  return (
    <span className={`tag ${tone}`}>
      {dot && <i />}
      {children}
    </span>
  );
}
function Origin({ simulado }) {
  return <Tag tone={simulado ? 'violet' : 'cyan'}>{simulado ? 'Dato simulado' : 'Registro del sensor'}</Tag>;
}
function Empty({ title = 'Todavía no hay actividad', children }) {
  return (
    <div className="empty">
      <Radio size={27} />
      <strong>{title}</strong>
      <p>{children || 'Los registros aparecerán cuando un sensor envíe eventos.'}</p>
    </div>
  );
}
function Modal({ title, children, close, wide = false }) {
  const ref = useRef(null),
    closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement,
      overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector('button,input,select')?.focus();
    function key(e) {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab') {
        const all = [
            ...ref.current.querySelectorAll(
              'button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]',
            ),
          ],
          first = all[0],
          last = all.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, []);
  return (
    <div className="overlay" onClick={close}>
      <section
        ref={ref}
        className={`modal ${wide ? 'wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="eyebrow">DECEPTIONNET / EXPLORAR</span>
            <h2 id="modal-title">{title}</h2>
          </div>
          <button className="icon-button" aria-label="Cerrar" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
function Login({ onLogin }) {
  const [visible, setVisible] = useState(false);
  const [setup, setSetup] = useState(null),
    [usuario, setUsuario] = useState('admin'),
    [password, setPassword] = useState(''),
    [analista, setAnalista] = useState(''),
    [codigo, setCodigo] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  function check() {
    setError('');
    fetch(API + '/api/auth/setup-status')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((x) => setSetup(x.requiere_configuracion))
      .catch(() => setError('No se pudo conectar con la API. Comprueba que DeceptionNet esté iniciado.'));
  }
  useEffect(check, []);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (setup) {
        await request('/api/auth/setup', '', {
          body: { codigo, admin_password: password, analista_password: analista },
        });
        setSetup(false);
      }
      onLogin(
        await request('/api/auth/login', '', { body: { usuario: setup ? 'admin' : usuario, password } }),
      );
    } catch (e) {
      setError(e.status === 401 ? 'Usuario o contraseña incorrectos.' : e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <div className="login-story">
        <Brand />
        <div className="welcome">
          <h1>
            Monitorea tus <span>señuelos</span>
          </h1>
          <p>Sigue cada conexión desde el primer evento hasta la alerta y la respuesta de tu defensa.</p>
        </div>
        <NetworkArt />
        <div className="story-footer">DeceptionNet · Laboratorio de ciberseguridad</div>
      </div>
      <section className="login-access">
        <div className="login-form">
          <span className="tiny-logo">
            <Fingerprint size={30} />
          </span>
          <div className="mobile-brand">
            <Brand />
          </div>
          <h2>{setup ? 'Prepara tu laboratorio' : 'Iniciar sesión'}</h2>
          <p>
            {setup
              ? 'Define las credenciales de tus cuentas locales.'
              : 'Usa tu cuenta del laboratorio o de una empresa.'}
          </p>
          {setup === null && !error && <p>Conectando con el laboratorio…</p>}
          {setup !== null && (
            <form onSubmit={submit}>
              {setup ? (
                <>
                  <label>
                    Código de configuración
                    <input
                      required
                      type="password"
                      autoComplete="off"
                      value={codigo}
                      onChange={(e) => setCodigo(e.target.value)}
                    />
                  </label>
                  <label>
                    Contraseña del administrador
                    <input
                      required
                      minLength={12}
                      maxLength={128}
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  <label>
                    Contraseña del analista
                    <input
                      required
                      minLength={12}
                      maxLength={128}
                      type="password"
                      autoComplete="new-password"
                      value={analista}
                      onChange={(e) => setAnalista(e.target.value)}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Usuario
                    <input
                      required
                      maxLength={80}
                      autoComplete="username"
                      value={usuario}
                      onChange={(e) => setUsuario(e.target.value)}
                    />
                  </label>
                  <label htmlFor="password">Contraseña</label>
                  <div className="password-wrap">
                    <input
                      id="password"
                      required
                      type={visible ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-pressed={visible}
                      aria-label="Mostrar contraseña"
                      onClick={() => setVisible((v) => !v)}
                    >
                      <Eye size={19} />
                    </button>
                  </div>
                </>
              )}
              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="button primary full" disabled={busy}>
                {busy ? 'Conectando…' : setup ? 'Configurar y entrar' : 'Entrar al panel'}
                <ArrowRight size={18} />
              </button>
            </form>
          )}
          {setup === null && error && (
            <>
              <p className="error-message" role="alert">
                {error}
              </p>
              <button className="button" onClick={check}>
                Reintentar conexión
              </button>
            </>
          )}
          <div className="login-note">
            <ShieldCheck size={17} />
            <span>Acceso autenticado · Datos separados por empresa</span>
          </div>
        </div>
        <span className="access-footer">PROTOTIPO ACADÉMICO · ENTORNO LOCAL</span>
      </section>
    </main>
  );
}
const nav = [
  ['overview', Layers3, 'Vista general'],
  ['demo', Radio, 'Monitoreo en vivo'],
  ['activity', Activity, 'Actividad en vivo'],
  ['defense', ShieldCheck, 'Defensa MTD'],
  ['companies', Building2, 'Empresas'],
];
function Severity({ rows = [] }) {
  const total = rows.reduce((s, r) => s + r.cantidad, 0),
    get = (k) => rows.find((r) => r.severidad === k)?.cantidad || 0,
    high = total ? (get('alta') / total) * 100 : 0,
    mid = total ? (get('media') / total) * 100 : 0;
  return (
    <section className="card">
      <div className="section-head">
        <div>
          <span className="eyebrow">ATENCIÓN POR NIVEL</span>
          <h2>Alertas por severidad</h2>
        </div>
        <Bell size={19} />
      </div>
      <div className="severity-body">
        <div
          className="donut"
          style={{
            background: total
              ? `conic-gradient(var(--pink) 0 ${high}%,var(--amber) ${high}% ${high + mid}%,var(--cyan) ${high + mid}% 100%)`
              : 'var(--line)',
          }}
          role="img"
          aria-label={`${get('alta')} altas, ${get('media')} medias, ${get('baja')} bajas`}
        >
          <div>
            <strong>{num(total)}</strong>
            <span>ALERTAS</span>
          </div>
        </div>
        <div className="severity-legend">
          {[
            ['alta', 'Alta', 'pink'],
            ['media', 'Media', 'amber'],
            ['baja', 'Baja', 'cyan'],
          ].map(([k, label, color]) => (
            <div key={k}>
              <i className={color + '-bg'} />
              <span>{label}</span>
              <strong>{num(get(k))}</strong>
            </div>
          ))}
        </div>
      </div>
      <p className="card-note">Historial completo. La severidad depende de la regla de detección.</p>
    </section>
  );
}
function Timeline({ rows = [], onDetail, limit = 6 }) {
  return (
    <div className="timeline">
      {rows.slice(0, limit).map((r, i) => (
        <button className="timeline-row" key={r.id} onClick={() => onDetail({ item: r, kind: 'event' })}>
          <span className={`timeline-icon ${i === 0 ? 'cyan' : ''}`}>
            <Activity size={16} />
          </span>
          <div>
            <strong>
              {eventName(r.tipo)}
              {r.comando ? `: ${r.comando}` : ''}
            </strong>
            <span>
              {names[r.sensor] || r.sensor} · {r.ip_origen || 'Sin origen'} {r.simulado && <em>Simulado</em>}
            </span>
          </div>
          <time>{time(r.fecha_recepcion)}</time>
          <ArrowUpRight size={15} />
        </button>
      ))}
      {!rows.length && <Empty />}
    </div>
  );
}
function Overview({ data, live, navigate, onDetail, onViewSensor }) {
  const lab = data.companies.actual === 'lab',
    empty = !lab && !data.overview.monitoreo.length;
  return (
    <>
      <div className="page-heading workspace-heading">
        <div>
          <h1>Vista general</h1>
          <p>
            {empty
              ? 'Conecta un agente para empezar a recibir solicitudes web.'
              : 'Consulta el historial y sigue los intentos recientes en cada señuelo.'}
          </p>
        </div>
        <button className="button primary" onClick={() => navigate(empty ? 'companies' : 'demo')}>
          <Radio size={18} />
          {empty ? 'Conectar un agente' : 'Abrir monitoreo'}
          <ArrowRight size={16} />
        </button>
      </div>
      <Summary
        data={data}
        navigate={(v) => (v === 'activity' ? onViewSensor('', 'events') : navigate(v))}
        showAlerts={() => onViewSensor('', 'alerts')}
      />
      <SignalBoard
        data={data}
        live={live}
        onViewSensor={onViewSensor}
        compact
        manage={lab ? null : () => navigate('companies')}
      />
      <div className="chart-layout">
        <Trend rows={data.overview.tendencia} />
        <Severity rows={data.overview.severidad} />
      </div>
      <section className="card">
        <div className="section-head">
          <h2>Últimos eventos</h2>
          <button className="text-button" onClick={() => onViewSensor('', 'events')}>
            Ver todos <ArrowRight size={16} />
          </button>
        </div>
        <Timeline rows={data.overview.recientes} onDetail={onDetail} />
      </section>
    </>
  );
}
function ActivityView({ data, tab, setTab, sensor, setSensor, origin, setOrigin, page, setPage, onDetail }) {
  const rows = tab === 'events' ? data.events : data.alerts,
    p = rows.pagination;
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Actividad en vivo</h1>
          <p>Un evento registra una interacción. Una alerta indica que se cumplió una regla.</p>
        </div>
        <Tag>
          <Database size={14} /> Datos de tu organización
        </Tag>
      </div>
      <section className="card activity-card">
        <div className="activity-toolbar">
          <div className="tabs">
            <button
              aria-pressed={tab === 'events'}
              className={tab === 'events' ? 'active' : ''}
              onClick={() => {
                setTab('events');
                setPage(1);
              }}
            >
              <Activity size={16} /> Eventos <span>{num(data.events.pagination.total)}</span>
            </button>
            <button
              aria-pressed={tab === 'alerts'}
              className={tab === 'alerts' ? 'active' : ''}
              onClick={() => {
                setTab('alerts');
                setPage(1);
              }}
            >
              <Bell size={16} /> Alertas <span>{num(data.alerts.pagination.total)}</span>
            </button>
          </div>
          <div className="filters">
            <label>
              <span className="sr-only">Filtrar por sensor</span>
              <select
                value={sensor}
                onChange={(e) => {
                  setSensor(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Todos los sensores</option>
                {data.sensors.data.map((s) => (
                  <option key={s.sensor} value={s.sensor}>
                    {names[s.sensor] || s.sensor}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Filtrar por procedencia</span>
              <select
                value={origin}
                onChange={(e) => {
                  setOrigin(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Toda procedencia</option>
                <option value="false">Registro del sensor</option>
                <option value="true">Dato simulado</option>
              </select>
            </label>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{tab === 'events' ? 'EVENTO' : 'ALERTA'}</th>
                <th>SENSOR / ORIGEN</th>
                <th>FECHA</th>
                <th>PROCEDENCIA</th>
                <th>
                  <span className="sr-only">Detalle</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.data.map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="table-title">
                      {tab === 'events' ? (
                        <Activity className="cyan" size={17} />
                      ) : (
                        <Bell className="amber" size={17} />
                      )}
                      <strong>
                        {tab === 'events'
                          ? `${eventName(r.tipo)}${r.comando ? `: ${r.comando}` : ''}`
                          : ruleName(r.regla)}
                      </strong>
                    </span>
                    <small>
                      #{r.id}
                      {tab === 'alerts' && ` · Severidad ${r.severidad} · ${r.estado}`}
                    </small>
                  </td>
                  <td>
                    {names[r.sensor] || r.sensor}
                    <small className="mono">{r.ip_origen || '—'}</small>
                  </td>
                  <td>{date(tab === 'events' ? r.fecha_evento : r.fecha_alerta)}</td>
                  <td>
                    <Origin simulado={r.simulado} />
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      aria-label={`Ver ${tab === 'events' ? 'evento' : 'alerta'} ${r.id}`}
                      onClick={() => onDetail({ item: r, kind: tab === 'events' ? 'event' : 'alert' })}
                    >
                      <ArrowUpRight size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.data.length && (
            <Empty title="Sin registros para estos filtros">
              Prueba otra procedencia o espera la actividad de tus sensores.
            </Empty>
          )}
        </div>
        <div className="pagination">
          <span>{p.total ? `Página ${page} de ${p.pages} · ${num(p.total)} registros` : '0 registros'}</span>
          <div>
            <button
              className="icon-button"
              disabled={page <= 1}
              aria-label="Página anterior"
              onClick={() => setPage((x) => x - 1)}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              className="icon-button"
              disabled={page >= p.pages}
              aria-label="Página siguiente"
              onClick={() => setPage((x) => x + 1)}
            >
              <ChevronRight size={19} />
            </button>
          </div>
        </div>
      </section>
      <div className="chart-layout">
        <Trend rows={data.overview.tendencia} />
        <Severity rows={data.overview.severidad} />
      </div>
      <section>
        <div className="section-head">
          <div>
            <span className="eyebrow">SUPERFICIE DE OBSERVACIÓN</span>
            <h2>Sensores con registros</h2>
          </div>
          <span className="muted">Última actividad conocida</span>
        </div>
        <div className="sensor-grid">
          {data.sensors.data.map((s) => (
            <article className="card sensor-card" key={s.sensor}>
              <Radio className="cyan" size={22} />
              <h3>{names[s.sensor] || s.sensor}</h3>
              <strong>
                {num(s.eventos)} <small>eventos</small>
              </strong>
              <p>{date(s.ultimo_evento)}</p>
              <Tag tone="slate">Actividad histórica</Tag>
            </article>
          ))}
        </div>
        {!data.sensors.data.length && <Empty />}
      </section>
    </>
  );
}
function Companies({ data, session, refresh, onExpired }) {
  const [selected, setSelected] = useState(session.tenant_id);
  const [agentCompany, setAgentCompany] = useState(null);
  useEffect(() => {
    if (agentCompany) {
      const heading = document.querySelector('.agent-panel h2');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        heading.closest('.agent-panel').scrollIntoView({ block: 'start' });
      }
    }
  }, [agentCompany]);
  const list = data.companies.data;
  const selectedCompany = list.find((o) => o.id === selected) || list[0];
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [created, setCreated] = useState(null);
  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget,
      fields = Object.fromEntries(new FormData(form));
    if (fields.password !== fields.confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    delete fields.confirm;
    setBusy(true);
    setError('');
    try {
      const result = await request('/api/companies', session.token, { body: fields });
      form.reset();
      setCreated(result);
      setSelected(result.id);
      setAgentCompany(null);
      setOpen(false);
      refresh();
    } catch (e) {
      if (e.status === 401) onExpired();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Empresas y agentes</h1>
          <p>Cada agente envía la actividad de sus señuelos a una sola empresa.</p>
        </div>
        {data.companies.puede_registrar && (
          <button
            className="button primary"
            onClick={() => {
              setError('');
              setOpen(true);
            }}
          >
            <Plus size={18} /> Registrar empresa
          </button>
        )}
      </div>
      {created && (
        <div className="success-message" role="status">
          <CheckCircle2 size={23} />
          <div>
            <strong>{created.nombre} ya tiene su espacio</strong>
            <p>
              Usuario administrador: <b>{created.usuario}</b>. Cierra esta sesión y entra con las credenciales
              que elegiste. Puedes registrar un agente y generar su credencial desde Gestionar agentes.
              Descarga el instalador desde Gestionar agentes para conectar su señuelo web en este equipo.
            </p>
          </div>
          <button className="icon-button" aria-label="Cerrar confirmación" onClick={() => setCreated(null)}>
            <X size={18} />
          </button>
        </div>
      )}
      <CompanyMap
        companies={list}
        selected={selected}
        select={(o) => {
          setSelected(o.id);
          setAgentCompany(null);
        }}
        admin={session.rol === 'admin'}
      />
      {selectedCompany && (
        <section className="card selected-company">
          <div>
            <h2>{companyName(selectedCompany)}</h2>
            <p>
              {selectedCompany.id === session.tenant_id
                ? 'Estás viendo la actividad de esta organización.'
                : 'Entra con la cuenta de esta empresa para ver sus eventos y alertas.'}
            </p>
          </div>
          {session.rol === 'admin' && (
            <button
              className="button primary"
              aria-expanded={!!agentCompany}
              onClick={() => setAgentCompany(agentCompany ? null : selectedCompany)}
            >
              {agentCompany ? 'Cerrar gestión de agentes' : 'Gestionar agentes'}
            </button>
          )}
        </section>
      )}
      {agentCompany && (
        <AgentsPanel key={agentCompany.id} company={agentCompany} session={session} onExpired={onExpired} />
      )}
      <section className="card onboarding">
        <div>
          <span className="eyebrow">DEL REGISTRO A LA OBSERVACIÓN</span>
          <h2>Una empresa se conecta en tres pasos</h2>
        </div>
        <div>
          {[
            ['01', 'Registra su espacio', 'Nombre y credenciales elegidos por ti.'],
            ['02', 'Registra su agente', 'Genera su credencial y descarga el instalador de su señuelo web.'],
            ['03', 'Observa su actividad', 'Entra con su usuario y consulta únicamente sus registros.'],
          ].map(([n, t, d]) => (
            <article key={n}>
              <b>{n}</b>
              <strong>{t}</strong>
              <p>{d}</p>
            </article>
          ))}
        </div>
      </section>
      {open && (
        <Modal
          title="Registrar una empresa"
          close={() => {
            if (!busy) setOpen(false);
          }}
        >
          <p className="modal-intro">
            Crea su espacio y una cuenta de administrador. La contraseña se guarda como hash. El registro no
            instala agentes ni genera actividad.
          </p>
          <form onSubmit={create}>
            <label>
              Nombre de la empresa
              <input name="nombre" required minLength={2} maxLength={80} placeholder="Ej. Empresa Andina" />
            </label>
            <label>
              Usuario administrador
              <input
                name="usuario"
                required
                minLength={3}
                maxLength={60}
                pattern="[a-zA-Z0-9_]+"
                autoComplete="off"
                placeholder="Ej. admin_andina"
              />
              <small>Solo letras, números y guion bajo.</small>
            </label>
            <div className="form-columns">
              <label>
                Contraseña
                <input
                  name="password"
                  type="password"
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                />
              </label>
              <label>
                Repetir contraseña
                <input
                  name="confirm"
                  type="password"
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                />
              </label>
            </div>
            <small className="muted">Mínimo 12 caracteres. Guárdala antes de continuar.</small>
            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}
            <div className="form-actions">
              <button type="button" className="button" disabled={busy} onClick={() => setOpen(false)}>
                Cancelar
              </button>
              <button className="button primary" disabled={busy}>
                {busy ? 'Creando espacio…' : 'Crear empresa'}
                <Plus size={17} />
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
function Decisions({ items = [] }) {
  return (
    <section className="card decision-card">
      <div className="section-head">
        <div>
          <span className="eyebrow">POR QUÉ ACTÚA LA DEFENSA</span>
          <h2>Decisiones del controlador</h2>
        </div>
        <Network size={20} />
      </div>
      {items.length ? (
        <div className="decision-list">
          {items.slice(0, 4).map((d) => (
            <article key={d.id}>
              <Tag
                tone={d.resultado === 'solicitada' ? 'lime' : d.resultado === 'cooldown' ? 'amber' : 'slate'}
              >
                {{ solicitada: 'Cambio solicitado', cooldown: 'En enfriamiento', sin_accion: 'Sin rotación' }[
                  d.resultado
                ] || d.resultado}
              </Tag>
              <div>
                <strong>
                  Alerta #{d.alerta_id} · Riesgo {d.puntuacion}
                </strong>
                <p>
                  {d.motivo === 'VERIFICACION INTERNA DEL GATEWAY'
                    ? 'El origen es el gateway. La política lo excluye para evitar rotaciones por sus comprobaciones internas.'
                    : d.motivo}
                </p>
              </div>
              <time>{time(d.creada_en)}</time>
            </article>
          ))}
        </div>
      ) : (
        <Empty title="Todavía no hay decisiones" />
      )}
    </section>
  );
}
function Defense({ data, session, refresh, onExpired }) {
  const [port, setPort] = useState(''),
    [reason, setReason] = useState('Demostración manual desde el panel'),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('');
  const local = session.tenant_id === 'lab',
    remote = ['empresa_a', 'empresa_b'].includes(session.tenant_id),
    allowed = session.rol === 'admin' && (local || remote),
    ports = local ? [2201, 2202, 2203] : [2301, 2302],
    config = data.mtd.config;
  async function change(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await request(local ? '/api/mtd/manual' : '/api/remote/commands', session.token, {
        body: local
          ? { puerto: Number(port), motivo: reason, clave: crypto.randomUUID() }
          : { puerto: Number(port), ttl_segundos: 60, clave: crypto.randomUUID() },
      });
      setMessage(`Solicitud ${r.id} registrada. Espera el resultado en el historial.`);
      refresh();
    } catch (e) {
      if (e.status === 401) onExpired();
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!local && !remote)
    return (
      <>
        <div className="page-heading">
          <div>
            <h1>Defensa MTD web</h1>
            <p>Cada agente puede alternar entre dos puertos. Una alerta web requiere una decisión manual.</p>
          </div>
        </div>
        {session.rol === 'admin' ? (
          <AgentsPanel
            company={data.companies.data.find((o) => o.id === session.tenant_id)}
            session={session}
            onExpired={onExpired}
          />
        ) : (
          <p className="notice">El administrador de esta empresa gestiona los cambios de puerto.</p>
        )}
      </>
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Defensa MTD</h1>
          <p>El gateway cambia el punto de entrada del señuelo. Observa cada respuesta y su resultado.</p>
        </div>
        <Tag tone="lime">
          <ShieldCheck size={14} /> Defensa MTD
        </Tag>
      </div>
      <div className="defense-layout">
        <section className="card">
          <span className="eyebrow">{local ? 'GATEWAY SSH LOCAL' : 'GATEWAY DE LA ORGANIZACIÓN'}</span>
          <div className="port-diagram">
            <span className="port-device">
              <TerminalSquare size={30} />
              <small>Conexión</small>
            </span>
            <span className="port-path" />
            <div className="port-current" key={config?.puerto} role="status">
              <ShieldCheck size={34} />
              <strong>{config ? `:${config.puerto}` : remote ? 'Remoto' : '—'}</strong>
              <span>
                {config ? 'Puerto configurado' : remote ? 'Consultar confirmación' : 'Sin gateway asignado'}
              </span>
            </div>
            <span className="port-path" />
            <span className="port-device">
              <Server size={30} />
              <small>Señuelo</small>
            </span>
          </div>
          <div className="notice">
            <CircleHelp size={18} />
            <span>
              {local
                ? 'MTD cambia el puerto del gateway. No bloquea una IP de forma general y el puerto directo 2222 sigue disponible.'
                : 'Las órdenes remotas requieren un agente conectado que confirme su ejecución.'}
            </span>
          </div>
          {local && (
            <div className="port-track" aria-label="Puertos del gateway">
              {ports.map((n) => (
                <span key={n} className={n === config?.puerto ? 'is-current' : ''}>
                  :{n}
                  <small>{n === config?.puerto ? 'Actual' : 'Alternativo'}</small>
                </span>
              ))}
            </div>
          )}
          <div className="port-footer">
            <span>
              Modo automático configurado: <b>{local ? data.overview.politica_mtd : 'No aplica'}</b>
            </span>
            <span>{config ? `Actualizada ${time(config.actualizado_en)}` : 'Sin configuración local'}</span>
          </div>
        </section>
        <section className="card">
          <div className="section-head">
            <div>
              <span className="eyebrow">TÚ DECIDES EL CAMBIO</span>
              <h2>Solicitar rotación manual</h2>
            </div>
            <Zap size={20} />
          </div>
          {allowed ? (
            <form onSubmit={change}>
              <label>
                Nuevo puerto
                <select required value={port} onChange={(e) => setPort(e.target.value)}>
                  <option value="">Selecciona un puerto</option>
                  {ports.map((p) => (
                    <option key={p} value={p} disabled={p === config?.puerto}>
                      :{p}
                      {p === config?.puerto ? ' · actual' : ''}
                    </option>
                  ))}
                </select>
              </label>
              {local && (
                <label>
                  Motivo
                  <input
                    required
                    minLength={4}
                    maxLength={180}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              )}
              <button
                className="button primary full"
                disabled={busy || !port || Number(port) === config?.puerto}
              >
                <RefreshCw size={17} />
                {busy ? 'Registrando…' : 'Solicitar cambio de puerto'}
              </button>
            </form>
          ) : (
            <p className="notice">
              {session.rol !== 'admin'
                ? 'La cuenta de analista puede observar el historial. Los cambios requieren un administrador.'
                : 'Para el MTD web de esta empresa, abre Empresas y luego Gestionar agentes.'}
            </p>
          )}
          {message && (
            <p className="success-message compact" role="status">
              {message}
            </p>
          )}
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          <p className="card-note">
            Una solicitud pendiente todavía no confirma un cambio. Comprueba su resultado abajo.
          </p>
        </section>
      </div>
      {local && <Decisions items={data.mtd.decisiones} />}
      <section className="card">
        <div className="section-head">
          <div>
            <span className="eyebrow">EVIDENCIA DE LA RESPUESTA</span>
            <h2>Historial de cambios</h2>
          </div>
          <Tag tone="slate">Últimas 30 acciones</Tag>
        </div>
        <div className="mtd-history">
          {local
            ? data.mtd.acciones.map((a) => (
                <article key={a.id}>
                  <span
                    className={`mtd-icon ${a.estado === 'aplicada' ? 'lime' : a.estado === 'fallida' ? 'pink' : 'amber'}`}
                  >
                    <ShieldCheck size={20} />
                  </span>
                  <div>
                    <strong>
                      :{a.puerto_anterior || '—'} <ArrowRight size={16} /> :{a.puerto_destino}
                    </strong>
                    <p>{a.motivo}</p>
                    <small>
                      #{a.id} · {a.tipo} · {date(a.solicitada_en)}
                      {a.alerta_id ? ` · Alerta relacionada #${a.alerta_id}` : ''}
                    </small>
                    {a.detalle && <small>{a.detalle}</small>}
                  </div>
                  <div>
                    <Tag tone={a.estado === 'aplicada' ? 'lime' : a.estado === 'fallida' ? 'pink' : 'amber'}>
                      {a.estado}
                    </Tag>
                    <small>{a.duracion_ms != null ? `${a.duracion_ms} ms` : ''}</small>
                  </div>
                </article>
              ))
            : data.remote.data.map((a) => (
                <article key={a.id}>
                  <ShieldCheck size={22} />
                  <div>
                    <strong>Puerto solicitado :{a.puerto}</strong>
                    <p>{a.sensor}</p>
                    <small>
                      {date(a.creada_en)} · Vence {time(a.vence_en)}
                    </small>
                  </div>
                  <Tag tone={a.estado === 'aplicada' ? 'lime' : 'amber'}>{a.estado}</Tag>
                </article>
              ))}
          {!(local ? data.mtd.acciones : data.remote.data).length && (
            <Empty
              title={
                !local && session.rol !== 'admin'
                  ? 'Las órdenes remotas requieren cuenta de administrador'
                  : 'Todavía no hay cambios MTD'
              }
            />
          )}
        </div>
      </section>
    </>
  );
}
function Detail({ detail, close }) {
  const { item: r, kind } = detail,
    fields =
      kind === 'event'
        ? [
            ['Evento', eventName(r.tipo)],
            ['Sensor', names[r.sensor] || r.sensor],
            ['IP de origen', r.ip_origen],
            ['Usuario registrado', r.usuario],
            ['Comando registrado', r.comando],
            ['Ocurrió', date(r.fecha_evento)],
            ['Recibido', date(r.fecha_recepcion)],
          ]
        : [
            ['Regla', ruleName(r.regla)],
            ['Sensor', names[r.sensor] || r.sensor],
            ['Severidad', r.severidad],
            ['IP de origen', r.ip_origen],
            ['Fecha', date(r.fecha_alerta)],
            ['Evento relacionado', r.evento_id ? `#${r.evento_id}` : 'No disponible'],
            ['Cantidad / umbral', r.cantidad != null ? `${r.cantidad} / ${r.umbral}` : 'No registrado'],
            ['Ventana', r.ventana_segundos ? `${r.ventana_segundos} segundos` : 'No registrada'],
            ['Estado', r.estado],
          ];
  return (
    <Modal title={`${kind === 'event' ? 'Evento' : 'Alerta'} #${r.id}`} close={close}>
      <Origin simulado={r.simulado} />
      {r.descripcion && <p className="modal-intro">{r.descripcion}</p>}
      <dl className="detail-list">
        {fields.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v || '—'}</dd>
          </div>
        ))}
      </dl>
      <p className="notice">
        Un registro del sensor puede provenir de una prueba controlada. Por sí solo no demuestra un ataque
        externo.
      </p>
    </Modal>
  );
}
function Dashboard({ session, onExit }) {
  const [view, setView] = useState('overview'),
    [presentation, setPresentation] = useState(false),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [tick, setTick] = useState(0),
    [loading, setLoading] = useState(true),
    [socketStatus, setSocketStatus] = useState('conectando'),
    [live, setLive] = useState(null),
    [liveAlert, setLiveAlert] = useState(null),
    [detail, setDetail] = useState(null),
    [explain, setExplain] = useState(null),
    [help, setHelp] = useState(false),
    [tab, setTab] = useState('events'),
    [sensor, setSensor] = useState(''),
    [origin, setOrigin] = useState(''),
    [page, setPage] = useState(1),
    [now, setNow] = useState(Date.now());
  const refresh = () => setTick((x) => x + 1);
  useEffect(() => {
    const timer = setInterval(refresh, 5000),
      clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, []);
  useEffect(() => {
    let debounce, pulse;
    const socket = io(API || undefined, { transports: ['websocket'], auth: { token: session.token } }),
      update = () => {
        if (!debounce)
          debounce = setTimeout(() => {
            debounce = null;
            refresh();
          }, 250);
      };
    socket.on('connect', () => {
      setSocketStatus('conectando');
      update();
    });
    socket.on('canal:estado', (s) => setSocketStatus(s.disponible ? 'conectado' : 'reconectando'));
    socket.on('sincronizar', update);
    socket.on('alerta:nueva', (alert) => {
      setLiveAlert(alert);
      update();
    });
    socket.on('actividad:cambio', (e) => {
      setLive(e);
      clearTimeout(pulse);
      pulse = setTimeout(() => setLive(null), 2200);
      update();
    });
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') onExit();
      else setSocketStatus('reconectando');
    });
    socket.on('connect_error', (e) => {
      if (e.message === 'NO_AUTENTICADO') onExit();
      else setSocketStatus('reconectando');
    });
    return () => {
      clearTimeout(debounce);
      clearTimeout(pulse);
      socket.disconnect();
    };
  }, [session.token]);
  useEffect(() => {
    const c = new AbortController(),
      q = new URLSearchParams({ page: String(page), limit: '10' });
    if (sensor) q.set('sensor', sensor);
    if (origin) q.set('simulado', origin);
    const read = (p) => request(p, session.token, { signal: c.signal });
    setLoading(true);
    Promise.all([
      read('/api/overview'),
      read('/api/events?' + q),
      read('/api/alerts?' + q),
      read('/api/sensors'),
      read('/api/mtd'),
      read('/api/companies'),
      session.rol === 'admin' && ['empresa_a', 'empresa_b'].includes(session.tenant_id)
        ? read('/api/remote/commands')
        : Promise.resolve({ data: [] }),
      read('/api/alerts?limit=25'),
    ])
      .then(([overview, events, alerts, sensors, mtd, companies, remote, latestAlerts]) => {
        setData({ overview, events, alerts, sensors, mtd, companies, remote, latestAlerts });
        setError('');
        setLoading(false);
      })
      .catch((e) => {
        if (e.name === 'AbortError') return;
        if (e.status === 401) {
          onExit();
          return;
        }
        setError(e.message);
        setLoading(false);
      });
    return () => c.abort();
  }, [session.token, tick, page, sensor, origin]);
  useEffect(() => {
    if (data && page > Math.max(1, data[tab].pagination.pages))
      setPage(Math.max(1, data[tab].pagination.pages));
  }, [data, page, tab]);
  const current = data?.companies.data.find((o) => o.id === session.tenant_id),
    stale = error || !data || now - new Date(data.overview.actualizado_en).getTime() > 15000;
  async function logout() {
    try {
      await request('/api/auth/logout', session.token, { body: {} });
    } finally {
      onExit();
    }
  }
  function navigate(next) {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function showRecords(id, kind) {
    setSensor(id);
    setOrigin('');
    setPage(1);
    setTab(kind);
    if (kind === 'alerts') setLiveAlert(null);
    navigate('activity');
  }
  useEffect(() => {
    const heading = document.querySelector('.content h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [view]);
  const local = session.tenant_id === 'lab';
  return (
    <div className={`app ${presentation ? 'presentation' : ''}`}>
      <aside className="sidebar">
        <Brand />
        <span className="nav-label">MENÚ PRINCIPAL</span>
        <nav aria-label="Navegación principal">
          {nav.map(([id, Icon, label]) => (
            <button
              key={id}
              aria-label={label}
              title={label}
              className={`nav-item ${view === id ? 'selected' : ''}`}
              onClick={() => navigate(id)}
              aria-current={view === id ? 'page' : undefined}
            >
              <Icon size={19} />
              <span>{label}</span>
              <small className="short-nav">
                {
                  {
                    overview: 'Inicio',
                    demo: 'Monitor',
                    activity: 'Actividad',
                    defense: 'MTD',
                    companies: 'Empresas',
                  }[id]
                }
              </small>
              {view === id && <i />}
            </button>
          ))}
        </nav>
        <div className="sidebar-guide">
          <Sparkles size={22} />
          <strong>Guía rápida</strong>
          <p>Aprende a seguir una conexión y su alerta.</p>
          <button onClick={() => setHelp(true)}>
            Ver el recorrido <ArrowRight size={15} />
          </button>
        </div>
        <div className="sidebar-footer">
          <span className="avatar">{session.usuario.slice(0, 2).toUpperCase()}</span>
          <div>
            <b>{session.usuario}</b>
            <small>{session.rol === 'admin' ? 'Administrador' : 'Analista'}</small>
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">
            <span className="organization-icon">
              <Building2 size={17} />
            </span>
            <strong>{companyName(current)}</strong>
            <span>/</span>
            <span>{nav.find((n) => n[0] === view)[2]}</span>
          </div>
          <div className="top-actions">
            <Tag tone={stale ? 'amber' : socketStatus === 'conectado' ? 'lime' : 'amber'} dot>
              {stale ? 'Sin sincronizar' : socketStatus === 'conectado' ? 'En vivo' : 'Consulta cada 5 s'}
            </Tag>
            <button className="icon-button" onClick={refresh} aria-label="Actualizar datos">
              <RefreshCw size={17} className={loading ? 'spin' : ''} />
            </button>
            <button
              aria-label={presentation ? 'Salir de presentación' : 'Presentar'}
              className="button presentation-button"
              onClick={() => {
                setPresentation((x) => !x);
                if (!presentation) {
                  navigate('demo');
                  setDetail(null);
                }
              }}
            >
              {presentation ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              <span>{presentation ? 'Salir de presentación' : 'Presentar'}</span>
            </button>
            <button className="icon-button" aria-label="Ayuda del recorrido" onClick={() => setHelp(true)}>
              <CircleHelp size={18} />
            </button>
            <button className="icon-button" aria-label="Cerrar sesión" onClick={logout}>
              <LogOut size={17} />
            </button>
          </div>
        </header>
        {presentation && (
          <nav className="presentation-nav" aria-label="Vistas de presentación">
            {nav.map(([id, Icon, label]) => (
              <button
                key={id}
                className={view === id ? 'active' : ''}
                aria-current={view === id ? 'page' : undefined}
                onClick={() => navigate(id)}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </nav>
        )}
        <div className="content">
          {liveAlert && (
            <div className={'alert-notice level-' + liveAlert.severidad} role="status" aria-live="polite">
              <span className="alert-notice-icon">
                <Bell size={23} />
              </span>
              <div>
                <span>ALERTA NUEVA · {liveAlert.severidad?.toUpperCase() || 'EN VIVO'}</span>
                <strong>{ruleName(liveAlert.regla)}</strong>
                <p>
                  {names[liveAlert.sensor] || liveAlert.sensor} · #{liveAlert.id} ·{' '}
                  {time(liveAlert.fecha_alerta)}
                  {liveAlert.simulado ? ' · Dato simulado' : ' · Registro del sensor'}
                </p>
              </div>
              <button
                className="button alert-action"
                onClick={() => {
                  showRecords(liveAlert.sensor || '', 'alerts');
                }}
              >
                Ver alertas <ArrowRight size={15} />
              </button>
              <button
                className="icon-button"
                aria-label="Cerrar aviso de alerta"
                onClick={() => setLiveAlert(null)}
              >
                <X size={18} />
              </button>
            </div>
          )}
          {error && (
            <div className="error-message" role="alert">
              <div>
                <strong>No se pudo actualizar el panel.</strong>
                <p>
                  {error} {data ? 'Se conservan los últimos datos disponibles.' : ''}
                </p>
              </div>
              <button className="button" onClick={refresh}>
                Reintentar
              </button>
            </div>
          )}
          {!data && !error && (
            <div className="initial-loading" role="status">
              <div className="skeleton" />
              <h2>Cargando tu espacio</h2>
              <p>Consultando los registros de tu organización…</p>
            </div>
          )}
          {data && (
            <>
              <div className="view-content">
                {view === 'overview' && (
                  <Overview
                    data={data}
                    onViewSensor={showRecords}
                    live={live}
                    navigate={navigate}
                    onDetail={setDetail}
                  />
                )}
                <div className="demo-view" hidden={view !== 'demo'}>
                  <MonitorExterno
                    data={data}
                    session={session}
                    live={live}
                    liveAlert={liveAlert}
                    onDefense={() => navigate('defense')}
                    onExplain={setExplain}
                    onDetail={setDetail}
                    onViewSensor={showRecords}
                    refresh={refresh}
                    onCompanies={() => navigate('companies')}
                    Timeline={Timeline}
                  />
                </div>
                {view === 'activity' && (
                  <ActivityView
                    data={data}
                    tab={tab}
                    setTab={setTab}
                    sensor={sensor}
                    setSensor={setSensor}
                    origin={origin}
                    setOrigin={setOrigin}
                    page={page}
                    setPage={setPage}
                    onDetail={setDetail}
                  />
                )}
                {view === 'companies' && (
                  <Companies data={data} session={session} refresh={refresh} onExpired={onExit} />
                )}
                {view === 'defense' && (
                  <Defense data={data} session={session} refresh={refresh} onExpired={onExit} />
                )}
              </div>
              <footer className="footer">
                <span>
                  <Shield size={14} /> DeceptionNet <i>·</i> Prototipo académico
                </span>
                <span>
                  Última sincronización {time(data.overview.actualizado_en)} <i>·</i> Laboratorio local
                </span>
              </footer>
            </>
          )}
        </div>
      </main>
      {detail && <Detail detail={detail} close={() => setDetail(null)} />}
      {explain && (
        <Modal title={explain.title} close={() => setExplain(null)}>
          <span className={`explain-icon ${explain.color}`}>
            <explain.Icon size={35} />
          </span>
          <p className="explanation">{explain.explanation}</p>
          <div className="notice">
            Puedes consultar el registro original desde «Ver evento» o «Ver alerta» cuando esté disponible.
          </div>
        </Modal>
      )}
      {help && (
        <Modal title="Cómo mostrar tu proyecto" close={() => setHelp(false)} wide>
          <p className="modal-intro">
            Una explicación que tus compañeros pueden seguir mientras tú haces la prueba.
          </p>
          <ol className="help-steps">
            {(local
              ? [
                  [
                    'Presenta la empresa.',
                    'Puedes registrar un espacio en Empresas. Para la prueba SSH usa el Laboratorio local, que ya tiene su señuelo conectado.',
                  ],
                  [
                    'Abre Monitoreo en vivo y pulsa Presentar.',
                    'Deja el panel abierto para observar los tres señuelos.',
                  ],
                  [
                    'Inicia las pruebas desde otra ventana.',
                    'Usa PowerShell para SSH y MySQL, y el navegador para el formulario web. La guía explica cada paso.',
                  ],
                  [
                    'Explica la detección.',
                    'La regla agrupa conexiones por origen. Al alcanzar el umbral dentro de su ventana, revisa la alerta y su evidencia en Actividad.',
                  ],
                  [
                    'Comprueba la respuesta.',
                    'En Defensa MTD observa el resultado, el puerto anterior y el nuevo. Las acciones enlazadas a alertas muestran su identificador.',
                  ],
                ]
              : [
                  [
                    'Conecta el agente.',
                    'En Empresas, abre Gestionar agentes. Registra tu agente, genera una credencial y descarga su instalador.',
                  ],
                  [
                    'Comprueba el acceso.',
                    'Abre en otra ventana la dirección del último puerto informado por el agente.',
                  ],
                  [
                    'Sigue las solicitudes.',
                    'En Monitoreo en vivo verás el conteo por origen y la alerta al alcanzar el umbral.',
                  ],
                  [
                    'Cambia el puerto.',
                    'En Defensa MTD, el administrador puede alternar entre los dos accesos web y comprobar el resultado.',
                  ],
                ]
            ).map(([t, d]) => (
              <li key={t}>
                <b>{t}</b>
                <span>{d}</span>
              </li>
            ))}
          </ol>
          <button
            className="button primary"
            onClick={() => {
              setHelp(false);
              navigate('demo');
            }}
          >
            Ir al monitoreo
            <ArrowRight size={17} />
          </button>
        </Modal>
      )}
    </div>
  );
}
function App() {
  const [session, setSession] = useState(null);
  return session ? (
    <Dashboard session={session} onExit={() => setSession(null)} />
  ) : (
    <Login onLogin={setSession} />
  );
}
createRoot(document.getElementById('root')).render(<App />);
