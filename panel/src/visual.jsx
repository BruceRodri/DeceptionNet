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
  TerminalSquare,
  Users,
  X,
  Zap,
} from 'lucide-react';
import './visual.css';
import './light.css';
import './workspace.css';
import './redesign.css';
import { CompanyMap, SignalBoard, Summary, Trend } from './Signals.jsx';
import NetworkArt from './NetworkArt.jsx';
import MonitorExterno from './MonitorExterno.jsx';
import AgentsPanel from './AgentsPanel.jsx';
import InstallGuide, {InstallSteps} from './InstallGuide.jsx';
import CopyButton from './CopyButton.jsx';
import ProfileCard from './ProfileCard.jsx';
import CompanyAlertSettings from './CompanyAlertSettings.jsx';

const API = import.meta.env.VITE_API_BASE || '';
const names = {
  'cowrie-ssh': 'SSH · Cowrie',
  'canary-web': 'Portal de proveedores',
  'canary-bd': 'MySQL ficticio · MariaDB',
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
    'opencanary.http.3000': 'Visita al portal',
    'opencanary.http.3001': 'Intento de inicio de sesión web',
    'opencanary.http.3004': 'Credencial ficticia aceptada',
    'opencanary.http.3002': 'Método web no implementado',
    'opencanary.http.3003': 'Redirección web',
    'opencanary.mysql.9003': 'Conexión MySQL',
    'opencanary.mysql.8001': 'Intento de acceso MySQL',
    'mysql.connection': 'Conexión a la base ficticia',
    'mysql.auth.failed': 'Autenticación MySQL rechazada',
    'mysql.query': 'Consulta SQL en la base ficticia',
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
    credencial_honeypot_detectada: 'Credencial señuelo utilizada',
    intento_acceso_mysql_local: 'Intento de acceso MySQL',
    lectura_base_ficticia: 'Consulta a datos ficticios',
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
  const [activating, setActivating] = useState(false), [notice, setNotice] = useState('');
  const [visible, setVisible] = useState(false);
  const [setup, setSetup] = useState(null),
    [usuario, setUsuario] = useState(''),
    [password, setPassword] = useState(''),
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
    if (activating) {
      const data = Object.fromEntries(new FormData(e.currentTarget));
      setError(''); setNotice('');
      if (password !== data.confirm) {setError('Las contraseñas no coinciden.'); return;}
      setBusy(true);
      try {
        await request('/api/auth/activate-company', '', {body:{codigo,usuario,password}});
        setActivating(false); setPassword(''); setCodigo('');
        setNotice('Cuenta activada. Inicia sesión con el usuario y la contraseña que elegiste.');
      } catch (err) {setError(err.message);} finally {setBusy(false);}
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (setup) {
        await request('/api/auth/setup', '', {
          body: { codigo, admin_password: password },
        });
        setSetup(false);
      }
      onLogin(await request('/api/auth/login', '', { body: {usuario:setup?'admin':usuario,password} }));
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
          <h2>{activating ? 'Activa tu cuenta de empresa' : setup ? 'Prepara tu laboratorio' : 'Iniciar sesión'}</h2>
          <p>
            {setup
              ? 'Define la contraseña de la cuenta administradora local.'
              : activating ? 'Usa el código que te entregó el administrador del laboratorio.' : 'Usa tu cuenta del laboratorio o de una empresa.'}
          </p>
          {setup === null && !error && <p>Conectando con el laboratorio…</p>}
          {notice && <p role="status">{notice}</p>}
          {setup !== null && (
            <form onSubmit={submit}>
              {activating ? (
                <>
                  <label>Código de activación
                    <input type="password" autoComplete="off" maxLength={60} required value={codigo} onChange={(e) => setCodigo(e.target.value)} />
                  </label>
                  <label>Elige tu usuario
                    <input autoComplete="username" minLength={3} maxLength={60} pattern="[a-zA-Z0-9_]+" required value={usuario} onChange={(e) => setUsuario(e.target.value)} />
                  </label>
                  <label>Elige tu contraseña
                    <input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} />
                  </label>
                  <label>Repite tu contraseña
                    <input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
                  </label>
                </>
              ) : setup ? (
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
                {busy ? 'Conectando…' : activating ? 'Activar mi cuenta' : setup ? 'Configurar y entrar' : 'Entrar al panel'}
                <ArrowRight size={18} />
              </button>
            </form>
          )}
          {setup === false && (
            <button type="button" className="button full" disabled={busy} onClick={() => {
              setActivating(!activating); setError(''); setNotice(''); setPassword(''); setCodigo('');
            }}>
              {activating ? 'Volver al inicio de sesión' : 'Activar cuenta de empresa'}
            </button>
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
  ['company-alerts', Bell, 'Reglas de alerta'],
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
          <h1>Centro de seguridad</h1>
          <p>
            {empty
              ? 'Cuando el laboratorio conecte tu agente, aquí verás las solicitudes web.'
              : 'Sigue lo que llega a tus señuelos, las reglas que se activan y la respuesta del sistema.'}
          </p>
        </div>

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
        manage={null}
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
function Companies({ data, session, refresh, onExpired, installDrafts }) {
  const [selected,setSelected]=useState(session.tenant_id);
  const [agentCompany,setAgentCompany]=useState(null);
  const [wizard,setWizard]=useState(null),[account,setAccount]=useState(null),[change,setChange]=useState(null);
  const [busy,setBusy]=useState(false),[guideBusy,setGuideBusy]=useState(false);
  const [error,setError]=useState(''),[notice,setNotice]=useState('');
  const [invites,setInvites]=useState({}),[optimistic,setOptimistic]=useState({});
  const {data:companies,puede_registrar:labAdmin}=data.companies;
  useEffect(()=>{
    setOptimistic(prev=>{
      const pending=Object.fromEntries(Object.entries(prev).filter(([id,disabled])=>
        !companies.some(c=>c.id===id && Boolean(c.desactivada_en)===disabled)));
      return Object.keys(pending).length===Object.keys(prev).length ? prev : pending;
    });
  },[companies]);
  const disabled=c=>optimistic[c.id]??Boolean(c.desactivada_en);
  const active=companies.filter(c=>!disabled(c));
  const archived=companies.filter(disabled);
  const company=active.find(c=>c.id===selected)||active[0];
  const companySelected=Boolean(agentCompany && agentCompany.id===company?.id);
  const pendingAccount=c=>['pendiente','vencida'].includes(c?.activacion);
  const missingAgent=company?.agentes?.find(a=>!a.reciente);
  function resetFeedback(){setError('');setNotice('');}
  function closeWizard(){if(!busy&&!guideBusy){setWizard(null);setError('');refresh();}}
  function openGuide(c,a){resetFeedback();setWizard({company:c,agent:a});}
  function keepInvite(v) {
    if(v.codigo_activacion)setInvites(prev=>({...prev,[v.id]:{codigo_activacion:v.codigo_activacion,vence_en:v.vence_en}}));
  }
  async function run(fn) {
    setBusy(true);setError('');
    try {await fn();}
    catch(e){if(e.status===401)onExpired();setError(e.message);}
    finally{setBusy(false);}
  }
  async function create(e) {
    e.preventDefault();
    const fields=new FormData(e.currentTarget);
    const nombre=fields.get('nombre'), nombre_agente=fields.get('nombre_agente');
    await run(async()=>{
      const v=await request('/api/companies',session.token,{body:{nombre,nombre_agente}});
      keepInvite(v);
      setSelected(v.id); setAgentCompany(null);
      setWizard({company:v,agent:v.agente});
      refresh();
    });
  }
  async function renew() {
    if(!window.confirm('El código anterior dejará de funcionar. ¿Generar otro?'))return;
    await run(async()=>{
      const v=await request('/api/companies/'+encodeURIComponent(account.id)+'/activation',session.token,{body:{}});
      keepInvite(v);refresh();
    });
  }
  async function changeStatus(e){
    e.preventDefault();
    if(!change||busy)return;
    const {company:c,restore}=change;
    await run(async()=>{
      const v=await request('/api/companies/'+encodeURIComponent(c.id)+(restore?'/reactivate':'/deactivate'),session.token,{body:{}});
      setOptimistic(prev=>({...prev,[c.id]:!restore}));
      if(restore){
        keepInvite(v);setSelected(c.id);
        setNotice(c.nombre+' volvió al mapa. Si vas a reconectar sus agentes, genera credenciales nuevas.');
      }else{
        setInvites(prev=>{const copy={...prev}; delete copy[c.id];return copy;});
        if(selected===c.id)setSelected(session.tenant_id);
        setNotice(c.nombre+' está en Empresas desactivadas. Su historial se conserva.');
      }
      setAgentCompany(null);setChange(null);refresh();
    });
  }
  const invite=account && invites[account.id];
  const currentInvite=invite && Date.parse(invite.vence_en)>Date.now() ? invite : null;
  return <>
    <div className="page-heading">
      <div><h1>Empresas y agentes</h1><p>Gestiona la cuenta de cada empresa y los agentes que tiene conectados.</p></div>
      {labAdmin&&<button className="button primary" type="button" onClick={()=>{resetFeedback();setWizard({});}}><Plus size={18}/> Registrar empresa</button>}
    </div>
    {notice&&<p className="success-message" role="status">{notice}</p>}
    <CompanyMap companies={active} selected={selected} admin={session.rol==='admin'} select={c=>{
      setSelected(c.id);setAgentCompany(null);resetFeedback();
    }}/>
    {company && company.id!=='lab' && <section className="card dn-company-actions" aria-label="Gestión de la empresa">
      <header><h2>{companyName(company)}</h2></header>
      <div className="dn-company-row">
        <div><strong>Agente</strong><small>{!company.agentes?.length?'Sin agentes':missingAgent?'Instalación o conexión pendiente':'Conectado'}</small></div>
        <div className="dn-company-buttons">
          {labAdmin&&missingAgent&&<button className="button primary" type="button" onClick={()=>openGuide(company,missingAgent)}>{missingAgent.ultima_comunicacion?'Comprobar conexión':missingAgent.instalador_preparado_en?'Retomar instalación':'Continuar instalación'}</button>}
          <button className="button" type="button" aria-expanded={!!companySelected} onClick={()=>setAgentCompany(companySelected?null:company)}>
            {companySelected?'Cerrar agentes':labAdmin?'Gestionar agentes':'Ver agentes'}
          </button>
        </div>
      </div>
      {labAdmin&&company.id.startsWith('org_')&&<>
        <div className="dn-company-row">
          <div><strong>Cuenta del administrador</strong><small>{pendingAccount(company)?'Pendiente de activar':'Activada'}</small></div>
          <div className="dn-company-buttons">
            {pendingAccount(company)&&<button className="button" type="button" onClick={()=>{resetFeedback();setAccount(company);}}>Activar cuenta</button>}
          </div>
        </div>
        <div className="dn-company-row dn-company-footer">
          <button className="button" type="button" onClick={()=>{resetFeedback();setChange({company,restore:false});}}>Desactivar empresa</button>
        </div>
      </>}
    </section>}
    {companySelected&&<AgentsPanel key={agentCompany.id} company={agentCompany} session={session} onExpired={onExpired}
      onGuide={agent=>openGuide(agentCompany,agent)} onCatalogChange={refresh}/>}
    {labAdmin&&archived.length>0&&<details className="card dn-archived">
      <summary>Empresas desactivadas ({archived.length})</summary>
      <ul>{archived.map(c=><li key={c.id}>
        <strong>{c.nombre}</strong><button className="button" type="button" onClick={()=>{resetFeedback();setChange({company:c,restore:true});}}>Reactivar empresa</button>
      </li>)}</ul>
    </details>}
    {change&&<Modal title={change.restore?'Reactivar empresa':'Desactivar empresa'} close={()=>{if(!busy){setChange(null);setError('');}}}>
      <p><strong>{change.company.nombre}</strong></p>
      <p>{change.restore
        ? 'Volverá al mapa y su administrador podrá entrar con su cuenta. Las credenciales de los agentes deberán generarse de nuevo.'
        : 'Saldrá del mapa y perderá el acceso. Sus eventos y alertas se conservan. Docker no se detiene automáticamente.'}</p>
      <form onSubmit={changeStatus}>{error&&<p className="error-message" role="alert">{error}</p>}
        <div className="form-actions"><button className="button" type="button" disabled={busy} onClick={()=>setChange(null)}>Cancelar</button>
          <button className="button primary" disabled={busy}>{busy?'Guardando…':change.restore?'Confirmar reactivación':'Confirmar desactivación'}</button>
        </div>
      </form>
    </Modal>}
    {account&&<Modal title="Activar cuenta" close={()=>{if(!busy){setAccount(null);setError('');}}}>
      <p>Solo se usa una vez. En el inicio de sesión, el administrador de <strong>{account.nombre}</strong> pulsa <strong>Activar cuenta de empresa</strong> y crea su usuario y contraseña.</p>
      {currentInvite?<>
        <details><summary>Mostrar código</summary><code style={{overflowWrap:'anywhere'}}>{currentInvite.codigo_activacion}</code></details>
        <CopyButton label="Copiar código de activación" value={currentInvite.codigo_activacion}/>
      </>:<p>No se puede recuperar el código anterior. Puedes emitir otro.</p>}
      {error&&<p className="error-message" role="alert">{error}</p>}
      <div className="form-actions"><button className="button" type="button" disabled={busy} onClick={renew}>Generar código nuevo</button>
        <button className="button primary" type="button" disabled={busy} onClick={()=>setAccount(null)}>Cerrar</button></div>
    </Modal>}
    {wizard&&<Modal title={wizard.agent?'Instalar agente':'Registrar empresa'} close={closeWizard}>
      {wizard.agent?<InstallGuide key={wizard.agent.id} company={wizard.company} agent={wizard.agent}
        session={session} onBusy={setGuideBusy} onExpired={onExpired} close={closeWizard} drafts={installDrafts.current}/>:
        <>
          <InstallSteps step={1}/>
          <p>Al registrar la empresa se crea también su primer agente.</p>
          <form onSubmit={create}>
            <label>Nombre de la empresa<input name="nombre" required minLength={2} maxLength={80} placeholder="Ej. Empresa Andina"/></label>
            <label>Nombre del primer agente<input name="nombre_agente" required minLength={2} maxLength={80} defaultValue="Agente 1" /></label>
            {error&&<p role="alert" className="error-message">{error}</p>}
            <div className="form-actions"><button className="button" type="button" disabled={busy} onClick={closeWizard}>Cancelar</button>
              <button className="button primary" disabled={busy}>{busy?'Creando…':'Crear empresa y continuar'}</button></div>
          </form>
        </>
      }
    </Modal>}
  </>;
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
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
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
          <p>El MTD mueve la puerta SSH del gateway. Kali conserva la misma IP, pero debe reconectar al nuevo puerto.</p>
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
              <small>Kali Linux</small>
            </span>
            <span className="port-path" />
            <div className="port-current" key={config?.puerto} role="status">
              <ShieldCheck size={34} />
              <strong>{config ? `:${config.puerto}` : remote ? 'Remoto' : '—'}</strong>
              <span>
                {config ? 'Entrada SSH activa' : remote ? 'Consultar confirmación' : 'Sin gateway asignado'}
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
                ? 'MTD cambia la puerta de entrada del gateway entre 2201–2203. La IP y Cowrie no cambian; el puerto directo 2222 no se publica. Esto mueve el acceso SSH, no bloquea toda la IP de Kali.'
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
              Para el MTD web de esta empresa, abre Empresas y luego Gestionar agentes.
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
function Dashboard({ session, onExit, onProfile }) {
  const installDrafts=useRef(new Map());
  const [profileOpen,setProfileOpen]=useState(false);
  const [view, setView] = useState('overview'),
    [data, setData] = useState(null),
    [error, setError] = useState(''),
    [tick, setTick] = useState(0),
    [loading, setLoading] = useState(true),
    [socketStatus, setSocketStatus] = useState('conectando'),
    [live, setLive] = useState(null),
    [liveAlert, setLiveAlert] = useState(null),
    [detail, setDetail] = useState(null),
    [explain, setExplain] = useState(null),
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
    if (session.tenant_id !== 'lab' && ['companies','defense'].includes(next)) return;
    if (session.tenant_id === 'lab' && next === 'company-alerts') return;
    setView(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function showRecords(id, kind) {
    setSensor(id);
    setOrigin('');
    setPage(1);
    setTab(kind);
    setDetail(null);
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
    <div className="app">
      <aside className="sidebar">
        <Brand />
        <span className="nav-label">MENÚ PRINCIPAL</span>
        <nav aria-label="Navegación principal">
          {nav.filter(([id])=>local ? id!=='company-alerts' : !['companies','defense'].includes(id)).map(([id, Icon, label]) => (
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
                    'company-alerts': 'Reglas',
                  }[id]
                }
              </small>
              {view === id && <i />}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="avatar">{session.usuario.slice(0, 2).toUpperCase()}</span>
          <div>
            <b>{session.nombre_perfil || session.usuario}</b>
            <small>Administrador</small>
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
            <button className="button" type="button" onClick={()=>setProfileOpen(true)}>Mi perfil</button>
            <button className="icon-button" onClick={refresh} aria-label="Actualizar datos">
              <RefreshCw size={17} className={loading ? 'spin' : ''} />
            </button>
            <button className="icon-button" aria-label="Cerrar sesión" onClick={logout}>
              <LogOut size={17} />
            </button>
          </div>
        </header>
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
                    onDefense={local?()=>navigate('defense'):null}
                    onExplain={setExplain}
                    onDetail={setDetail}
                    onViewSensor={showRecords}
                    refresh={refresh}
                    onCompanies={null}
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
                {local && view === 'companies' && (
                  <Companies data={data} session={session} refresh={refresh} onExpired={onExit} installDrafts={installDrafts} />
                )}
                {!local && view === 'company-alerts' && <CompanyAlertSettings session={session} request={request} onExpired={onExit}/>}
                {local && view === 'defense' && (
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
      {profileOpen && <ProfileCard session={session} request={request} Modal={Modal} close={()=>setProfileOpen(false)}
        onSaved={v=>{setProfileOpen(false);if(v.requiere_reingreso)onExit();else onProfile(v);}} />}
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
    </div>
  );
}
function App() {
  const [session, setSession] = useState(null);
  return session ? (
    <Dashboard session={session} onExit={() => setSession(null)} onProfile={v=>setSession(current=>({...current,...v}))} />
  ) : (
    <Login onLogin={setSession} />
  );
}
createRoot(document.getElementById('root')).render(<App />);
