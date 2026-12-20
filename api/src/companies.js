import express from 'express';
import crypto from 'node:crypto';
import { activationDigest, newActivation } from './activation.js';

export function createCompaniesRouter(pool, auth) {
  const router = express.Router();
  const isLabAdmin = user => user.tenant_id === 'lab' && user.rol === 'admin';
  const labOnly = (req,res,next) => isLabAdmin(req.user)
    ? next() : res.status(403).json({error:'SOLO_ADMINISTRADOR_LOCAL'});
  router.get('/', async (req,res,next) => {
    try {
      const global = isLabAdmin(req.user);
      const data = await pool.query(`SELECT o.id,o.nombre,o.simulada,o.creada_en,o.desactivada_en,
        CASE WHEN $1::boolean THEN (SELECT CASE
          WHEN x.usada_en IS NOT NULL THEN 'activada'
          WHEN x.vence_en <= now() THEN 'vencida'
          ELSE 'pendiente' END FROM activaciones_empresa x WHERE x.tenant_id=o.id) END AS activacion,
        (SELECT count(*)::int FROM sensores_registro s WHERE s.tenant_id=o.id) AS sensores,
        CASE WHEN $3::boolean THEN (SELECT coalesce(json_agg(json_build_object(
          'id',a.id::text,'nombre',a.nombre,'ultima_comunicacion',a.ultima_comunicacion,'instalador_preparado_en',a.instalador_preparado_en,
          'reciente',a.ultima_comunicacion>now()-interval '30 seconds' AND EXISTS (SELECT 1 FROM agentes_credenciales k WHERE k.tenant_id=o.id AND k.agente_id=a.id AND k.revocada_en IS NULL AND (k.vence_en IS NULL OR k.vence_en>now())),
          'sensores',(SELECT count(*) FROM sensores_registro s WHERE s.tenant_id=o.id AND s.agente_id=a.id)
        ) ORDER BY a.id),'[]'::json) FROM agentes a WHERE a.tenant_id=o.id AND a.retirado_en IS NULL) END AS agentes
        FROM organizaciones o WHERE ($1::boolean OR o.id=$2) ORDER BY o.creada_en,o.nombre`,[global,req.user.tenant_id,req.user.rol==='admin']);
      res.json({data:data.rows,puede_registrar:global,actual:req.user.tenant_id});
    } catch(e) {next(e);}
  });
  router.post('/', labOnly, async (req,res,next) => {
    const {nombre, nombre_agente = "Agente 1"} = req.body || {};
    if (Object.keys(req.body || {}).some(k => !['nombre','nombre_agente'].includes(k)) ||
      typeof nombre !== 'string' || nombre.trim().length < 2 || nombre.trim().length > 80 || typeof nombre_agente !== 'string' || nombre_agente.trim().length<2 || nombre_agente.trim().length>80)
      return res.status(400).json({error:'DATOS_INVALIDOS',mensaje:'Escribe nombres de empresa y agente de 2 a 80 caracteres.'});
    let client;
    try {
      const id = 'org_' + crypto.randomBytes(16).toString('hex'), codigo = newActivation();
      client = await pool.connect();
      await client.query('BEGIN');
      await client.query('SELECT registrar_empresa_panel($1,$2,NULL,NULL)',[id,nombre.trim()]);
      const {rows:[agente]} = await client.query(
        "INSERT INTO agentes(tenant_id,nombre,simulado) VALUES($1,$2,false) RETURNING id::text,nombre",[id,nombre_agente.trim()]);
      const {rows:[activacion]} = await client.query(
        "INSERT INTO activaciones_empresa(tenant_id,codigo_hash,vence_en) VALUES($1,$2,now()+interval '24 hours') RETURNING vence_en",
        [id,activationDigest(codigo)]);
      await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES($1,'empresa.registro','creada',$2)",
        [req.user.id,JSON.stringify({empresa:id,agente:agente.id})]);
      await client.query('COMMIT');
      res.status(201).json({id,nombre:nombre.trim(),agente,codigo_activacion:codigo,vence_en:activacion.vence_en});
    } catch(e) {
      if(client) await client.query('ROLLBACK').catch(()=>{});
      if(e.code==='23505') return res.status(409).json({error:'REGISTRO_DUPLICADO',mensaje:'Ya existe una empresa con ese nombre.'});
      next(e);
    } finally {client?.release();}
  });
  router.post('/:tenant/activation', labOnly, async (req,res,next) => {
    if (!/^org_[a-f0-9]{32}$/.test(req.params.tenant)) return res.status(404).json({error:'EMPRESA_NO_ENCONTRADA'});
    let client;
    try {
      const codigo = newActivation();
      client = await pool.connect();
      await client.query('BEGIN');
      const {rows:[a]} = await client.query(
        "UPDATE activaciones_empresa SET codigo_hash=$2,vence_en=now()+interval '24 hours' WHERE tenant_id=$1 AND usada_en IS NULL AND EXISTS (SELECT 1 FROM organizaciones WHERE id=$1 AND desactivada_en IS NULL) RETURNING vence_en",
        [req.params.tenant,activationDigest(codigo)]);
      if (!a) {
        await client.query('ROLLBACK');
        return res.status(409).json({error:'SIN_ACTIVACION_PENDIENTE',mensaje:'Esta empresa no tiene una activación pendiente.'});
      }
      await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES($1,'empresa.activacion','renovada',$2)",[req.user.id,req.params.tenant]);
      await client.query('COMMIT');
      res.json({id:req.params.tenant,codigo_activacion:codigo,vence_en:a.vence_en});
    } catch(e) {
      if(client) await client.query('ROLLBACK').catch(()=>{});
      next(e);
    } finally {client?.release();}
  });
  router.post('/:tenant/deactivate', labOnly, async (req,res,next) => {
    if (!/^org_[a-f0-9]{32}$/.test(req.params.tenant))
      return res.status(403).json({error:'BAJA_NO_DISPONIBLE',mensaje:'No se pueden desactivar el laboratorio ni las empresas de demostración.'});
    const id=req.params.tenant;
    let client;
    try {
      client=await pool.connect();
      await client.query('BEGIN');
      const {rows:[org]}=await client.query('SELECT id,desactivada_en FROM organizaciones WHERE id=$1 FOR NO KEY UPDATE',[id]);
      if(!org){await client.query('ROLLBACK');return res.status(404).json({error:'EMPRESA_NO_ENCONTRADA'});}
      if(!org.desactivada_en){
        await client.query('UPDATE organizaciones SET desactivada_en=now() WHERE id=$1',[id]);
        await client.query("UPDATE activaciones_empresa SET vence_en=now() WHERE tenant_id=$1 AND usada_en IS NULL",[id]);
        await client.query("UPDATE sesiones_locales SET revocada_en=now() WHERE revocada_en IS NULL AND usuario_id IN (SELECT id FROM usuarios_locales WHERE tenant_id=$1)",[id]);
        await client.query("UPDATE agentes_credenciales SET revocada_en=now() WHERE tenant_id=$1 AND revocada_en IS NULL",[id]);
        await client.query("UPDATE agente_ordenes SET estado=CASE WHEN estado='pendiente' THEN 'caducada' ELSE 'sin_confirmacion' END WHERE tenant_id=$1 AND estado IN ('pendiente','entregada')",[id]);
        await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES($1,'empresa.baja','desactivada',$2)",[req.user.id,id]);
      }
      await client.query('COMMIT');
      auth.disconnectTenant?.(id);
      res.json({estado:'desactivada'});
    } catch(e) {
      if(client) await client.query('ROLLBACK').catch(()=>{});
      next(e);
    } finally {client?.release();}
  });
  router.post('/:tenant/reactivate', labOnly, async (req,res,next) => {
    if (!/^org_[a-f0-9]{32}$/.test(req.params.tenant))
      return res.status(403).json({error:'REACTIVACION_NO_DISPONIBLE'});
    const id=req.params.tenant;
    let client;
    try {
      client=await pool.connect();
      await client.query('BEGIN');
      const {rows:[org]}=await client.query('SELECT id,desactivada_en FROM organizaciones WHERE id=$1 FOR NO KEY UPDATE',[id]);
      if(!org){await client.query('ROLLBACK');return res.status(404).json({error:'EMPRESA_NO_ENCONTRADA'});}
      let issued={};
      if(org.desactivada_en) {
        await client.query('UPDATE organizaciones SET desactivada_en=NULL WHERE id=$1',[id]);
        const codigo=newActivation();
        const {rows:[pending]}=await client.query(
          "UPDATE activaciones_empresa SET codigo_hash=$2,vence_en=now()+interval '24 hours' WHERE tenant_id=$1 AND usada_en IS NULL RETURNING vence_en",
          [id,activationDigest(codigo)]);
        if(pending) issued={codigo_activacion:codigo,vence_en:pending.vence_en};
        await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES($1,'empresa.reactivacion','reactivada',$2)",[req.user.id,id]);
      }
      await client.query('COMMIT');
      res.json({id,estado:'activa',...issued});
    } catch(e) {
      if(client) await client.query('ROLLBACK').catch(()=>{});
      next(e);
    } finally {client?.release();}
  });
  return router;
}
