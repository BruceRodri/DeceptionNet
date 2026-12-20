import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  Database,
  Globe2,
  Network,
  Radio,
  Server,
  ShieldCheck,
  TerminalSquare,
  Waypoints,
} from 'lucide-react';

const profiles = {
  'cowrie-ssh': ['SSH', TerminalSquare, 'Conexiones al gateway MTD', '2201–2203', 'ocean'],
  'canary-web': ['Portal web', Globe2, 'Intentos fallidos', '8088', 'iris'],
  'canary-bd': ['MySQL ficticio', Database, 'Autenticaciones fallidas', '3307', 'gold'],
};
const eventLabels = {
  'cowrie.session.connect': 'Conexión SSH',
  'cowrie.session.closed': 'Sesión SSH cerrada',
  'cowrie.login.failed': 'Intento SSH fallido',
  'cowrie.login.success': 'Acceso aceptado al señuelo SSH',
  'cowrie.command.input': 'Comando introducido',
  'opencanary.http.3000': 'Visita al portal',
  'opencanary.http.3001': 'Intento de inicio web',
  'opencanary.http.3004': 'Credencial señuelo aceptada',
  'mysql.connection': 'Conexión a la base ficticia',
  'mysql.auth.failed': 'Acceso MySQL rechazado',
  'mysql.query': 'Consulta SQL ejecutada',
};
const clock = (d) =>
  new Date(d).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false });
const date = (d) =>
  new Date(d).toLocaleString('es-EC', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
const number = (n) => Number(n || 0).toLocaleString('es-EC');

export function SignalBoard({ data, onViewSensor, compact = false, manage, live }) {
  const sensors = data.overview.monitoreo;
  return (
    <section className="card signal-board">
      <div className="section-head">
        <div>
          <h2>Progreso por señuelo</h2>
          <p>El progreso cuenta intentos fallidos por origen. Los accesos aceptados y las consultas se muestran como eventos y alertas propios.</p>
        </div>
        {manage && (
          <button className="text-button" onClick={manage}>
            Gestionar agentes <ArrowRight size={16} />
          </button>
        )}
      </div>
      {sensors.length === 0 ? (
        <div className="first-contact">
          <Radio size={26} />
          <div>
            <strong>Sin sensores vinculados</strong>
            <p>El sensor web aparecerá cuando el agente se conecte por primera vez.</p>
          </div>
        </div>
      ) : (
        <div className="signals">
          {sensors.map((s) => {
            const [name, Icon, unit, port, color] = profiles[s.sensor] || [
              s.sensor,
              Globe2,
              'Solicitudes HTTP',
              null,
              'ocean',
            ];
            const sec = s.ventana_segundos,
              count = s.cantidad,
              left = Math.max(0, s.umbral - count);
            return (
              <article
                key={s.sensor}
                className={
                  'signal ' +
                  color +
                  (live?.tipo === 'eventos' && String(live.id) === String(s.evento_id) ? ' arriving' : '')
                }
              >
                <div className="signal-title">
                  <span className="sig-icon">
                    <Icon size={20} />
                  </span>
                  <h3>{name}</h3>
                  {port && (
                    <span className="port-label">
                      {s.sensor === 'cowrie-ssh'
                        ? `Activo :${data.mtd?.config?.puerto ?? '—'} · rango ${port}`
                        : `:${port}`}
                    </span>
                  )}
                </div>
                <div className="readout">
                  <div>
                    <b>{number(count)}</b> / {number(s.umbral)}
                  </div>
                  <span>{sec % 60 === 0 ? sec / 60 + ' min' : sec + ' s'}</span>
                </div>
                <progress
                  aria-label={unit + ' en ' + name}
                  max={s.umbral}
                  value={Math.min(count, s.umbral)}
                />
                <p>
                  {unit} ·{' '}
                  {count === 0
                    ? 'En espera'
                    : left === 0
                      ? 'Umbral alcanzado'
                      : left === 1
                        ? 'Falta 1'
                        : 'Faltan ' + left}
                </p>
                {!compact && (
                  <div className="sensor-context">
                    <p>
                      Origen contado <b>{s.origen_contado || 'Sin actividad reciente'}</b>
                    </p>
                    <p>
                      Última actividad <b>{eventLabels[s.evento_tipo] || s.evento_tipo || 'Sin registros'}</b>
                    </p>
                    <p>
                      Última alerta{' '}
                      <b>{s.alerta_id ? '#' + s.alerta_id + ' · ' + date(s.fecha_alerta) : 'Ninguna'}</b>
                    </p>
                  </div>
                )}
                <div className="signal-links">
                  <button
                    onClick={() => onViewSensor(s.sensor, 'events')}
                    aria-label={'Ver eventos de ' + name}
                  >
                    Ver eventos <ArrowUpRight size={14} />
                  </button>
                  <button
                    onClick={() => onViewSensor(s.sensor, 'alerts')}
                    aria-label={'Ver alertas de ' + name}
                  >
                    Ver alertas <ArrowUpRight size={14} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {!compact && sensors.length > 0 && (
        <p className="card-note">
          El contador cubre los últimos segundos o minutos indicados y excluye simulaciones. Si ya hubo una
          alerta de la misma regla y origen, el sistema evita repetirla durante esa ventana. En Kali, un solo
          puerto del gateway ofrece SSH; al rotar, el relé deja de publicar el puerto anterior.
          Abrir el shell falso de Cowrie genera una alerta SSH inmediata, independiente del contador de conexiones.
          La primera consulta SQL en la ventana abre una alerta por acceso a datos ficticios; las consultas siguientes se registran sin repetir el aviso.
        </p>
      )}
    </section>
  );
}

export function Summary({ data, navigate, showAlerts }) {
  const lab = data.companies.actual === 'lab',
    o = data.overview.totales,
    port = data.mtd.config?.puerto;
  const metrics = [
    [
      Activity,
      'Eventos',
      number(o.eventos),
      number(o.recientes) + ' de Kali en 30 min · ' + number(o.eventos_simulados) + ' simulados aparte',
      'ocean',
      () => navigate('activity'),
    ],
    [Bell, 'Alertas', number(o.alertas), number(o.alertas_simuladas) + ' simuladas aparte', 'gold', showAlerts],
    [Radio, 'Sensores', number(o.sensores) + ' / ' + number(data.overview.monitoreo.length), 'Con actividad real', 'iris', () => navigate('demo')],
    lab
      ? [
          ShieldCheck,
          'Acceso SSH',
          port ? ':' + port : '—',
          'Puerto del gateway',
          'mint',
          () => navigate('defense'),
        ]
      : [
          Building2,
          'Empresa',
          number(data.overview.monitoreo.length),
          'Sensores vinculados',
          'mint',
          () => navigate('companies'),
        ],
  ];
  return (
    <div className="summary-grid">
      {metrics.map(([Icon, title, value, caption, tone, go]) => (
        <button key={title} className={'summary-cell ' + tone} onClick={go}>
          <span className="sig-icon">
            <Icon size={21} />
          </span>
          <span className="summary-label">{title}</span>
          <ArrowUpRight size={16} />
          <strong>{value}</strong>
          <small>{caption}</small>
        </button>
      ))}
    </div>
  );
}

export function Trend({ rows = [] }) {
  const [selected, setSelected] = useState(null);
  const total = rows.reduce((n, x) => n + x.eventos, 0),
    alerts = rows.reduce((n, x) => n + x.alertas, 0);
  const max = Math.max(2, ...rows.flatMap((r) => [r.eventos, r.alertas]));
  const active = rows[selected];
  return (
    <section className="card readings">
      <div className="section-head">
        <h2>Actividad reciente</h2>
        <span className="period">Últimos 30 min</span>
      </div>
      <p className="plot-key">
        <span>
          <i />
          {number(total)} eventos
        </span>
        <span>
          <i />
          {number(alerts)} alertas
        </span>
      </p>
      <div className="plot">
        {[max, Math.round(max / 2), 0].map((n) => (
          <div key={n} className="plot-line" style={{ bottom: (n / max) * 100 + '%' }}>
            <span>{n}</span>
          </div>
        ))}
        {rows.map((r, i) => (
          <button
            key={i}
            aria-label={clock(r.inicio) + ', ' + r.eventos + ' eventos y ' + r.alertas + ' alertas'}
            aria-pressed={selected === i}
            onFocus={() => setSelected(i)}
            onMouseEnter={() => setSelected(i)}
            onClick={() => setSelected(i)}
            className="sample"
          >
            <i style={{ height: (r.eventos / max) * 100 + '%' }} />
            <i style={{ height: (r.alertas / max) * 100 + '%' }} />
            <small>{i % 3 === 0 ? clock(r.inicio) : ''}</small>
          </button>
        ))}
        {!total && !alerts && <span className="plot-calm">Sin actividad en estos 30 minutos</span>}
      </div>
      <p className="plot-hint" aria-live="polite">
        {active
          ? clock(active.inicio) +
            ' a ' +
            clock(new Date(active.inicio).getTime() + 180000) +
            ' · ' +
            active.eventos +
            ' eventos y ' +
            active.alertas +
            ' alertas'
          : 'Selecciona un intervalo para ver sus cifras.'}
      </p>
    </section>
  );
}

export function CompanyMap({ companies, selected, select, admin }) {
  const current = companies.find((o) => o.id === selected) || companies[0];
  if (!current) return null;
  return (
    <section className="card network-map">
      <div className="section-head">
        <div>
          <h2>Mapa de empresas y agentes</h2>
          <p>
            Elige una organización para ver sus conexiones. Los gráficos pertenecen a la cuenta con la que
            entraste.
          </p>
        </div>
        <Network size={22} />
      </div>
      <div className="map-grid">
        <div className="map-source">
          <Waypoints size={28} />
          <strong>DeceptionNet</strong>
          <small>Servidor central</small>
        </div>
        <div className="map-choices">
          {companies.map((o) => (
            <button key={o.id} aria-pressed={o.id === current.id} onClick={() => select(o)}>
              <Building2 size={18} />
              <span>{o.id === 'lab' ? 'Laboratorio local' : o.nombre}</span>
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
        <div className="map-dest" aria-live="polite">
          <b>{current.id === 'lab' ? 'Señuelos locales' : 'Agentes de la empresa'}</b>
          {current.id === 'lab' && <p>SSH · Web · MySQL</p>}
          {current.id !== 'lab' && current.agentes?.map((a) => (
            <div className="map-agent" key={a.id}>
              <Server size={18} />
              <div>
                <strong>{a.nombre}</strong>
                <small>
                  {a.reciente
                    ? 'Contacto reciente'
                    : a.ultima_comunicacion
                      ? 'Sin contacto reciente'
                      : 'Esperando instalación'}
                  {a.sensores ? ' · ' + a.sensores + ' sensores' : ''}
                </small>
              </div>
            </div>
          ))}
          {current.id !== 'lab' && !current.agentes?.length && (
            <p>
              {admin
                ? 'Registra un agente para conectar el señuelo web.'
                : current.sensores + ' sensores registrados'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
