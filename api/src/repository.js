// CONSULTAS PARAMETRIZADAS SOBRE LAS COLUMNAS PERMITIDAS.
export function createRepository(pools, dynamicPool, labRules) {
  const poolFor = tenant => {const pool=pools[tenant] || dynamicPool?.(tenant);if(!pool)throw new Error('TENANT_NO_DISPONIBLE');return pool;};
  return {
    async health() { await poolFor('lab').query('SELECT 1'); },
    async overview(tenant) {
      const pool=poolFor(tenant);
      const window=Number(process.env.VENTANA_SEGUNDOS||300);
      const rules=tenant==='lab'?await labRules():null;
      const sources=rules?[
        {sensor:'cowrie-ssh',tipo:'cowrie.session.connect',...rules.multiples_conexiones},
        {sensor:'canary-web',tipo:'opencanary.http.3001',...rules.intento_acceso_web_local},
        {sensor:'canary-bd',tipo:'mysql.auth.failed',...rules.intento_acceso_mysql_local}
      ]:[];
      const [totals, trend, severity, windowCounts, latest, monitoring] = await Promise.all([
        pool.query(`SELECT (SELECT count(*)::int FROM eventos WHERE tenant_id=$1 AND simulado=false
          AND (sensor<>'cowrie-ssh' OR tipo IN ('cowrie.session.connect','cowrie.session.closed','cowrie.login.failed','cowrie.login.success','cowrie.command.input'))) eventos,
          (SELECT count(*)::int FROM eventos WHERE tenant_id=$1 AND simulado=true
          AND (sensor<>'cowrie-ssh' OR tipo IN ('cowrie.session.connect','cowrie.session.closed','cowrie.login.failed','cowrie.login.success','cowrie.command.input'))) eventos_simulados,
          (SELECT count(*)::int FROM alertas WHERE tenant_id=$1 AND simulado=false) alertas,
          (SELECT count(*)::int FROM alertas WHERE tenant_id=$1 AND simulado=true) alertas_simuladas,
          (SELECT count(DISTINCT sensor)::int FROM eventos WHERE tenant_id=$1 AND simulado=false) sensores,
          (SELECT count(*)::int FROM eventos WHERE tenant_id=$1 AND simulado=false AND fecha_recepcion>now()-interval '30 minutes'
          AND (sensor<>'cowrie-ssh' OR tipo IN ('cowrie.session.connect','cowrie.session.closed','cowrie.login.failed','cowrie.login.success','cowrie.command.input'))) recientes`,[tenant]),
        pool.query(`WITH buckets AS (SELECT generate_series(now()-interval '30 minutes',now()-interval '3 minutes',interval '3 minutes') AS inicio)
          SELECT inicio,(SELECT count(*)::int FROM eventos WHERE tenant_id=$1 AND simulado=false AND fecha_recepcion>=inicio AND fecha_recepcion<inicio+interval '3 minutes'
          AND (sensor<>'cowrie-ssh' OR tipo IN ('cowrie.session.connect','cowrie.session.closed','cowrie.login.failed','cowrie.login.success','cowrie.command.input'))) eventos,
          (SELECT count(*)::int FROM alertas WHERE tenant_id=$1 AND simulado=false AND fecha_alerta>=inicio AND fecha_alerta<inicio+interval '3 minutes') alertas FROM buckets ORDER BY inicio`,[tenant]),
        pool.query('SELECT severidad,count(*)::int cantidad FROM alertas WHERE tenant_id=$1 AND simulado=false GROUP BY severidad',[tenant]),
        pool.query(`SELECT ip_origen,count(*)::int cantidad,max(fecha_evento) ultima FROM eventos WHERE tenant_id=$1
          AND sensor='cowrie-ssh' AND tipo='cowrie.session.connect' AND simulado=false
          AND fecha_evento>now()-($2*interval '1 second') AND fecha_evento<=now() GROUP BY ip_origen ORDER BY cantidad DESC LIMIT 6`,[tenant,window]),
        pool.query(`SELECT id,sensor,tipo,fecha_evento,fecha_recepcion,ip_origen,simulado,usuario,comando,sesion FROM eventos
          WHERE tenant_id=$1 AND simulado=false AND (sensor<>'cowrie-ssh' OR tipo IN ('cowrie.session.connect','cowrie.session.closed','cowrie.login.failed','cowrie.login.success','cowrie.command.input'))
          ORDER BY id DESC LIMIT 12`,[tenant]),
        pool.query(`WITH sources AS (
          SELECT * FROM jsonb_to_recordset($2::jsonb) AS r(sensor text,tipo text,umbral int,ventana_segundos int)
          UNION ALL
          SELECT nombre,'honeypot.http.request',$3::int,$4::int FROM sensores_registro
          WHERE tenant_id=$1 AND ($1<>'lab' OR nombre ~ '^agente-[0-9]+-web$')
        )
        SELECT s.sensor,s.umbral,s.ventana_segundos,progress.cantidad,origin.ip_origen AS origen_contado,
          e.id AS evento_id,e.tipo AS evento_tipo,e.fecha_recepcion AS evento_fecha,e.ip_origen AS evento_origen,e.simulado AS evento_simulado,
          a.id AS alerta_id,a.regla AS alerta_regla,a.fecha_alerta,a.severidad,a.simulado AS alerta_simulado
          FROM sources s
          LEFT JOIN LATERAL (SELECT ip_origen FROM eventos WHERE tenant_id=$1 AND sensor=s.sensor
            AND tipo=s.tipo AND simulado=false AND ip_origen IS NOT NULL
            AND fecha_evento BETWEEN now()-s.ventana_segundos*interval '1 second' AND now()
            ORDER BY fecha_evento DESC,id DESC LIMIT 1) origin ON true
          LEFT JOIN LATERAL (SELECT count(*)::int AS cantidad FROM eventos WHERE tenant_id=$1 AND sensor=s.sensor
            AND tipo=s.tipo AND simulado=false AND ip_origen=origin.ip_origen
            AND fecha_evento BETWEEN now()-s.ventana_segundos*interval '1 second' AND now()) progress ON true
          LEFT JOIN LATERAL (SELECT id,tipo,fecha_recepcion,ip_origen,simulado FROM eventos
            WHERE tenant_id=$1 AND sensor=s.sensor AND simulado=false ORDER BY id DESC LIMIT 1) e ON true
          LEFT JOIN LATERAL (SELECT a.id,a.regla,a.fecha_alerta,a.severidad,a.simulado FROM alertas a JOIN eventos ev ON ev.id=a.evento_id
            WHERE ev.tenant_id=$1 AND ev.sensor=s.sensor AND a.simulado=false ORDER BY a.id DESC LIMIT 1) a ON true`,
          [tenant,JSON.stringify(sources),Number(process.env.UMBRAL_CONEXIONES||10),window])
      ]);
      return {configuracion:rules,totales:totals.rows[0],tendencia:trend.rows,severidad:severity.rows,ventana:windowCounts.rows,recientes:latest.rows,monitoreo:monitoring.rows,
        reglas:{conexiones:Number(process.env.UMBRAL_CONEXIONES||10),fallos:Number(process.env.UMBRAL_FALLOS||5),ventana_segundos:window},
        politica_mtd:process.env.MTD_POLITICA||'adaptativa',actualizado_en:new Date().toISOString()};
    },
    async events({ page, limit, sensor, simulated, tenant }) {
      const pool=poolFor(tenant);
      const args = [tenant]; const conditions = ["tenant_id = $1",
        "(sensor<>'cowrie-ssh' OR tipo IN ('cowrie.session.connect','cowrie.session.closed','cowrie.login.failed','cowrie.login.success','cowrie.command.input'))"];
      if (sensor) { args.push(sensor); conditions.push(`sensor = $${args.length}`); }
      if (simulated !== undefined) { args.push(simulated); conditions.push(`simulado = $${args.length}`); }
      const where = conditions.join(' AND ');
      const total = Number((await pool.query(`SELECT count(*) AS n FROM eventos WHERE ${where}`, args)).rows[0].n);
      const values = [...args, limit, (page - 1) * limit];
      const rows = (await pool.query(`SELECT id,sensor,tipo,fecha_evento,fecha_recepcion,ip_origen,simulado,usuario,comando
        FROM eventos WHERE ${where} ORDER BY id DESC LIMIT $${args.length + 1} OFFSET $${args.length + 2}`, values)).rows;
      return { data: rows, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
    },
    async alerts({ page, limit, sensor, simulated, tenant }) {
      const pool=poolFor(tenant);
      const args = [tenant]; const conditions = ['e.tenant_id = $1'];
      if (sensor) { args.push(sensor); conditions.push(`e.sensor = $${args.length}`); }
      if (simulated !== undefined) { args.push(simulated); conditions.push(`a.simulado = $${args.length}`); }
      const where = conditions.join(' AND ');
      const total = Number((await pool.query(`SELECT count(*) AS n FROM alertas a JOIN eventos e ON e.id=a.evento_id WHERE ${where}`, args)).rows[0].n);
      const rows = (await pool.query(`SELECT a.id,a.evento_id,a.regla,a.severidad,a.descripcion,a.ip_origen,
        a.fecha_alerta,a.simulado,a.estado,a.umbral,a.ventana_segundos,a.cantidad,e.sensor
        FROM alertas a JOIN eventos e ON e.id=a.evento_id WHERE ${where} ORDER BY a.id DESC
        LIMIT $${args.length + 1} OFFSET $${args.length + 2}`, [...args, limit, (page - 1) * limit])).rows;
      return { data: rows, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
    },
    async sensors(tenant) {
      const pool=poolFor(tenant);
      return (await pool.query(`SELECT sensor,count(*)::int AS eventos,max(fecha_evento) AS ultimo_evento
        FROM eventos WHERE tenant_id=$1 GROUP BY sensor ORDER BY sensor`, [tenant])).rows;
    },
    async alertById(id,tenant) {
      for (const pool of (tenant?[poolFor(tenant)]:Object.values(pools))) {
      const result = await pool.query(`SELECT a.id,a.regla,a.severidad,a.fecha_alerta,a.simulado,e.sensor,e.tenant_id
        FROM alertas a JOIN eventos e ON e.id=a.evento_id
        WHERE a.id=$1`, [id]);
      if(result.rows[0])return result.rows[0];
      }
      return null;
    },
    async eventById(id,tenant) {return (await poolFor(tenant).query('SELECT id,sensor,tipo,fecha_evento,fecha_recepcion,ip_origen,simulado,usuario,comando,sesion FROM eventos WHERE id=$1',[id])).rows[0]||null;},
    async sshSessionEvents(session,tenant) {
      return (await poolFor(tenant).query(`SELECT id,tipo,fecha_evento,ip_origen,simulado,usuario,comando FROM (
          SELECT id,tipo,fecha_evento,ip_origen,simulado,usuario,comando
          FROM eventos WHERE tenant_id=$1 AND sensor='cowrie-ssh' AND sesion=$2
          ORDER BY fecha_evento DESC,id DESC LIMIT 100
        ) recientes ORDER BY fecha_evento,id`,[tenant,session])).rows;
    },
    async alertForTenant(id,tenant) {return (await poolFor(tenant).query('SELECT id,evento_id,regla,severidad,descripcion,fecha_alerta,simulado FROM alertas WHERE id=$1',[id])).rows[0]||null;},
    async policies(tenant) {return (await poolFor(tenant).query('SELECT id,nombre,activa,sensor_id FROM politicas_mtd ORDER BY id')).rows;},
    async audit(tenant) {return (await poolFor(tenant).query('SELECT id,usuario_id,accion,resultado,fecha,detalle FROM auditoria_local ORDER BY id DESC LIMIT 100')).rows;},
  };
}
