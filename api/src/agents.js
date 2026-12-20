import express from 'express';
import crypto from 'node:crypto';
import {buildInstaller} from './agentInstaller.js';

export function createAgentsRouter(pool,auth,repository){
 const router=express.Router({mergeParams:true});
 router.use(auth.requireAdmin);
 router.use((req,res,next)=>{
  if (req.user.tenant_id!=='lab' && !['GET','HEAD'].includes(req.method))
   return res.status(403).json({error:'SOLO_ADMINISTRADOR_LOCAL',mensaje:'Solo el administrador del laboratorio puede gestionar agentes y credenciales.'});
  next();
 });
 router.use(async(req,res,next)=>{
  const tenant=req.params.tenant;
  if(tenant==='lab')return res.status(403).json({error:'AGENTES_SOLO_EMPRESAS',mensaje:'Los agentes solo se registran en empresas creadas. LAB_LOCAL usa sus propios señuelos.'});
  if(req.user.tenant_id!=='lab'&&req.user.tenant_id!==tenant)return res.status(403).json({error:'PROHIBIDO'});
  try{if(!(await pool.query('SELECT id FROM organizaciones WHERE id=$1 AND desactivada_en IS NULL',[tenant])).rows.length)return res.status(404).json({error:'EMPRESA_NO_ENCONTRADA'});next()}catch(e){next(e)}
 });
 router.get('/',async(req,res,next)=>{try{
  const agents=await pool.query("SELECT id,nombre,simulado,instalador_preparado_en,ultima_comunicacion,ultimo_estado,ultimo_detalle,mtd_puerto,puerto_web_base, (ultima_comunicacion > now()-interval '30 seconds') AS contacto_reciente FROM agentes WHERE tenant_id=$1 AND retirado_en IS NULL ORDER BY id",[req.params.tenant]);
  const creds=await pool.query(`SELECT id,agente_id,creada_en,vence_en,revocada_en,
   CASE WHEN revocada_en IS NOT NULL THEN 'revocada' WHEN vence_en<=now() THEN 'vencida' ELSE 'vigente' END AS estado
   FROM agentes_credenciales WHERE tenant_id=$1 ORDER BY id DESC`,[req.params.tenant]);
  const sensors=await pool.query('SELECT id,nombre,agente_id FROM sensores_registro WHERE tenant_id=$1',[req.params.tenant]);
  res.json({data:agents.rows.map(a=>({...a,sensores:sensors.rows.filter(s=>String(s.agente_id)===String(a.id)),conexion:a.ultima_comunicacion?'comunicacion_registrada':'sin_comunicacion',credenciales:creds.rows.filter(c=>String(c.agente_id)===String(a.id))}))});
 }catch(e){next(e)}});
 router.get('/trace/:alertId',async(req,res,next)=>{
  if(req.user.tenant_id!==req.params.tenant)return res.status(403).json({error:'PROHIBIDO'});
  if(!/^[1-9][0-9]{0,18}$/.test(req.params.alertId))return res.status(400).json({error:'ID_INVALIDO'});
  try{
   const alert=await repository.alertForTenant(req.params.alertId,req.user.tenant_id);
   if(!alert)return res.status(404).json({error:'NO_ENCONTRADO'});
   const event=await repository.eventById(alert.evento_id,req.user.tenant_id);
   if(!event || alert.simulado || event.tipo!=='honeypot.http.request')return res.json({data:[]});
   const {rows}=await pool.query(`SELECT o.id,o.agente_id,o.creada_en,o.confirmada_en,o.solicitado_por,
     CASE WHEN o.estado='pendiente' AND o.vence_en<=now() THEN 'caducada'
          WHEN o.estado='entregada' AND o.vence_en<=now() THEN 'sin_confirmacion' ELSE o.estado END AS estado
     FROM sensores_registro s JOIN agente_ordenes o ON o.tenant_id=s.tenant_id AND o.agente_id=s.agente_id
     WHERE s.tenant_id=$1 AND s.nombre=$2
       AND o.creada_en >= $3::timestamptz AND o.creada_en < $3::timestamptz + interval '5 minutes'
     ORDER BY o.creada_en,o.id LIMIT 6`,[req.user.tenant_id,event.sensor,alert.fecha_alerta]);
   res.json({data:rows.slice(0,5),mas:rows.length>5});
  }catch(e){next(e)}
 });
 router.get('/:agent/installer',(req,res,next)=>req.user.tenant_id==='lab'?next():res.status(403).json({error:'SOLO_ADMINISTRADOR_LOCAL'}),async(req,res,next)=>{
  if(!/^[1-9][0-9]{0,18}$/.test(req.params.agent))return res.status(400).json({error:'ID_INVALIDO'});
  try{const a=(await pool.query('SELECT id,nombre FROM agentes WHERE tenant_id=$1 AND id=$2 AND retirado_en IS NULL',[req.params.tenant,req.params.agent])).rows[0];if(!a)return res.status(404).json({error:'AGENTE_NO_ENCONTRADO'});
   const script=buildInstaller(req.params.tenant,a.id);
   await pool.query('UPDATE agentes SET instalador_preparado_en=COALESCE(instalador_preparado_en,now()) WHERE tenant_id=$1 AND id=$2 AND retirado_en IS NULL',[req.params.tenant,a.id]);
   await auth.audit(req.user.id,'agente.instalador','descargado',JSON.stringify({empresa:req.params.tenant,agente:a.id}));
   res.json({nombre:`Instalar-agente-${a.id}.ps1`,contenido:script});
  }catch(e){next(e)}
 });
 router.get('/:agent/mtd',async(req,res,next)=>{if(!/^[1-9][0-9]{0,18}$/.test(req.params.agent))return res.status(400).json({error:'ID_INVALIDO'});try{
  const rows=await pool.query(`SELECT id,puerto,CASE WHEN estado='pendiente' AND vence_en<=now() THEN 'caducada' WHEN estado='entregada' AND vence_en<=now() THEN 'sin_confirmacion' ELSE estado END AS estado,creada_en,vence_en,confirmada_en,resultado FROM agente_ordenes WHERE tenant_id=$1 AND agente_id=$2 ORDER BY creada_en DESC LIMIT 20`,[req.params.tenant,req.params.agent]);res.json({data:rows.rows});
 }catch(e){next(e)}});
 router.post('/:agent/mtd',async(req,res,next)=>{
  const {puerto,clave}=req.body||{};
  if(![2301,2302].includes(puerto)||typeof clave!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(clave)||!(/^[1-9][0-9]{0,18}$/.test(req.params.agent)))return res.status(400).json({mensaje:'Puerto o clave inválidos.'});
  let c;try{c=await pool.connect();await c.query('BEGIN');
   const a=(await c.query('SELECT id,mtd_puerto,ultima_comunicacion FROM agentes WHERE tenant_id=$1 AND id=$2 AND retirado_en IS NULL FOR UPDATE',[req.params.tenant,req.params.agent])).rows[0];
   if(!a){await c.query('ROLLBACK');return res.status(404).json({error:'AGENTE_NO_ENCONTRADO'})}
   if(!a.mtd_puerto){await c.query('ROLLBACK');return res.status(409).json({mensaje:'Instala o actualiza el agente con el instalador MTD antes de solicitar cambios.'})}
   await c.query("UPDATE agente_ordenes SET estado=CASE WHEN estado='pendiente' THEN 'caducada' ELSE 'sin_confirmacion' END WHERE tenant_id=$1 AND agente_id=$2 AND estado IN ('pendiente','entregada') AND vence_en<=now()",[req.params.tenant,req.params.agent]);
   const r=await c.query(`INSERT INTO agente_ordenes(id,tenant_id,agente_id,puerto,clave,vence_en,solicitado_por) VALUES($1,$2,$3,$4,$5,now()+interval '60 seconds',$6) ON CONFLICT(tenant_id,clave) DO NOTHING RETURNING id,estado,puerto,agente_id`,[crypto.randomUUID(),req.params.tenant,req.params.agent,puerto,clave,req.user.usuario]);
   const row=r.rows[0]||(await c.query('SELECT id,estado,puerto,agente_id FROM agente_ordenes WHERE tenant_id=$1 AND clave=$2',[req.params.tenant,clave])).rows[0];
   if(!row||row.puerto!==puerto||String(row.agente_id)!==req.params.agent){await c.query('ROLLBACK');return res.status(409).json({mensaje:'La clave ya se usó para otra solicitud.'})}
   if(r.rowCount)await c.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES($1,'agente.mtd','solicitada',$2)",[req.user.id,JSON.stringify({empresa:req.params.tenant,agente:req.params.agent,orden:row.id,puerto})]);
   await c.query('COMMIT');res.status(r.rowCount?202:200).json(row);
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e.code==='23505')return res.status(409).json({mensaje:'Hay una orden en curso. Espera su confirmación o reconecta el agente.'});next(e)}finally{c?.release()}
 });
 router.post('/',async(req,res,next)=>{
  const {nombre}=req.body||{};
  if(typeof nombre!=='string'||nombre.trim().length<2||nombre.trim().length>80||Object.keys(req.body).some(k=>k!=='nombre'))return res.status(400).json({mensaje:'El nombre debe tener entre 2 y 80 caracteres.'});
  let c;try{c=await pool.connect();await c.query('BEGIN');const a=(await c.query('INSERT INTO agentes(tenant_id,nombre,simulado) VALUES ($1,$2,false) RETURNING id,nombre',[req.params.tenant,nombre.trim()])).rows[0];
   await c.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES ($1,'agente.registro','creado',$2)",[req.user.id,JSON.stringify({empresa:req.params.tenant,agente:a.id})]);await c.query('COMMIT');res.status(201).json(a);
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e.code==='23505')return res.status(409).json({mensaje:'Ya existe un agente con ese nombre en esta empresa.'});next(e)}finally{c?.release()}
 });
 router.post('/:agent/credentials',async(req,res,next)=>{
  const {dias}=req.body||{};
  if(!/^[1-9][0-9]{0,18}$/.test(req.params.agent)||!Number.isInteger(dias)||dias<1||dias>365||Object.keys(req.body).some(k=>k!=='dias'))return res.status(400).json({mensaje:'Elige una vigencia de 1 a 365 días.'});
  let c;try{c=await pool.connect();await c.query('BEGIN');
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`agent-credential:${req.params.tenant}:${req.params.agent}`]);
   const a=await c.query('SELECT id FROM agentes WHERE tenant_id=$1 AND id=$2 AND retirado_en IS NULL FOR UPDATE',[req.params.tenant,req.params.agent]);
   if(!a.rows.length){await c.query('ROLLBACK');return res.status(404).json({error:'AGENTE_NO_ENCONTRADO'})}
   const token='dnag_'+crypto.randomBytes(32).toString('base64url');const hash=crypto.createHash('sha256').update(token,'ascii').digest();
   await c.query('UPDATE agentes_credenciales SET revocada_en=now() WHERE tenant_id=$1 AND agente_id=$2 AND revocada_en IS NULL',[req.params.tenant,req.params.agent]);
   const result=(await c.query(`INSERT INTO agentes_credenciales(tenant_id,agente_id,token_hash,vence_en) VALUES ($1,$2,$3,now()+($4*interval '1 day')) RETURNING id,vence_en`,[req.params.tenant,req.params.agent,hash,dias])).rows[0];
   await c.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES ($1,'agente.credencial','emitida',$2)",[req.user.id,JSON.stringify({empresa:req.params.tenant,agente:req.params.agent,credencial:result.id})]);await c.query('COMMIT');res.status(201).json({...result,credencial:token});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});next(e)}finally{c?.release()}
 });
 router.post('/:agent/retire',async(req,res,next)=>{
  if(!/^[1-9][0-9]{0,18}$/.test(req.params.agent))return res.status(400).json({error:'ID_INVALIDO'});
  const args=[req.params.tenant,req.params.agent];
  let c;try{c=await pool.connect();await c.query('BEGIN');
   const {rows:[agent]}=await c.query('SELECT id,simulado,retirado_en FROM agentes WHERE tenant_id=$1 AND id=$2 FOR UPDATE',args);
   if(!agent){await c.query('ROLLBACK');return res.status(404).json({error:'AGENTE_NO_ENCONTRADO'});}
   if(agent.simulado){await c.query('ROLLBACK');return res.status(409).json({mensaje:'Los agentes de demostración no se pueden eliminar aquí.'});}
   if(agent.retirado_en){await c.query('COMMIT');return res.json({estado:'retirado'});}
   const active=await c.query("SELECT 1 FROM agente_ordenes WHERE tenant_id=$1 AND agente_id=$2 AND estado IN ('pendiente','entregada') AND vence_en>now()",args);
   if(active.rowCount){await c.query('ROLLBACK');return res.status(409).json({mensaje:'Todavía hay una rotación en curso. Espera a que termine e inténtalo de nuevo.'});}
   await c.query('UPDATE agentes SET retirado_en=now() WHERE tenant_id=$1 AND id=$2',args);
   await c.query('UPDATE agentes_credenciales SET revocada_en=now() WHERE tenant_id=$1 AND agente_id=$2 AND revocada_en IS NULL',args);
   await c.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle,tenant_id) VALUES($1,'agente.retiro','retirado',$2,$3)",[req.user.id,JSON.stringify({agente:agent.id}),req.params.tenant]);
   await c.query('COMMIT');res.json({estado:'retirado'});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});next(e)}finally{c?.release()}
 });
 router.post('/:agent/credentials/:credential/revoke',async(req,res,next)=>{
  if(![req.params.agent,req.params.credential].every(x=>/^[1-9][0-9]{0,18}$/.test(x)))return res.status(400).json({error:'ID_INVALIDO'});
  let c;try{c=await pool.connect();await c.query('BEGIN');
   const r=await c.query('UPDATE agentes_credenciales SET revocada_en=coalesce(revocada_en,now()) WHERE tenant_id=$1 AND agente_id=$2 AND id=$3 RETURNING id',[req.params.tenant,req.params.agent,req.params.credential]);
   if(!r.rows.length){await c.query('ROLLBACK');return res.status(404).json({error:'CREDENCIAL_NO_ENCONTRADA'})}
   await c.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES ($1,'agente.credencial','revocada',$2)",[req.user.id,JSON.stringify({empresa:req.params.tenant,agente:req.params.agent,credencial:req.params.credential})]);await c.query('COMMIT');res.json({estado:'revocada'});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});next(e)}finally{c?.release()}
 });return router;
}
