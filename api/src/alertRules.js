import express from 'express';

const defaults=()=>({
 multiples_conexiones:{umbral:Number(process.env.UMBRAL_CONEXIONES||5),ventana_segundos:Number(process.env.VENTANA_SEGUNDOS||300)},
 intento_acceso_web_local:{umbral:4,ventana_segundos:Number(process.env.VENTANA_SEGUNDOS||300)},
 intento_acceso_mysql_local:{umbral:4,ventana_segundos:Number(process.env.VENTANA_SEGUNDOS||300)}
});
export async function readRules(pool) {
 const result=defaults();
 const {rows}=await pool.query('SELECT regla,umbral,ventana_segundos FROM configuracion_alertas');
 for(const {regla,umbral,ventana_segundos} of rows)result[regla]={umbral,ventana_segundos};
 return result;
}
export function createAlertRulesRouter(pool,auth){
 const router=express.Router();
 // The company scope comes from the authenticated session, never from the request body.
 const companyOnly=(req,res,next)=>req.user.tenant_id!=='lab'?next():res.status(403).json({error:'SOLO_EMPRESA'});
 router.get('/company',companyOnly,async(req,res,next)=>{
  try{
   const {rows:[row]}=await pool.query('SELECT umbral,ventana_segundos FROM configuracion_alertas_empresa WHERE tenant_id=$1',[req.user.tenant_id]);
   res.json(row||{umbral:Number(process.env.UMBRAL_CONEXIONES||10),ventana_segundos:Number(process.env.VENTANA_SEGUNDOS||300)});
  }catch(e){next(e);}
 });
 router.post('/company',companyOnly,auth.requireAdmin,async(req,res,next)=>{
  const rules=req.body;
  if(!rules||typeof rules!=='object'||Array.isArray(rules)||Object.keys(rules).some(k=>!['umbral','ventana_segundos'].includes(k))||
     !Number.isInteger(rules.umbral)||rules.umbral<1||rules.umbral>1000||
     !Number.isInteger(rules.ventana_segundos)||rules.ventana_segundos<10||rules.ventana_segundos>86400)
    return res.status(400).json({error:'PARAMETROS_INVALIDOS',mensaje:'Usa de 1 a 1000 solicitudes y una ventana de 10 a 86400 segundos.'});
  let c;
  try{
   c=await pool.connect();await c.query('BEGIN');
   const save=await c.query(`INSERT INTO configuracion_alertas_empresa(tenant_id,umbral,ventana_segundos)
      SELECT id,$2,$3 FROM organizaciones WHERE id=$1 AND desactivada_en IS NULL
      ON CONFLICT (tenant_id) DO UPDATE SET umbral=EXCLUDED.umbral,ventana_segundos=EXCLUDED.ventana_segundos,actualizado_en=now()
      RETURNING umbral,ventana_segundos`,[req.user.tenant_id,rules.umbral,rules.ventana_segundos]);
   if(!save.rowCount){await c.query('ROLLBACK');return res.status(403).json({error:'EMPRESA_DESACTIVADA'});}
   await c.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES($1,'alertas.empresa','configurada',$2)",[req.user.id,JSON.stringify(rules)]);
   await c.query('COMMIT');
   res.json(save.rows[0]);
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});next(e);}
  finally{c?.release();}
 });
 router.use((req,res,next)=>req.user.tenant_id==='lab'?next():res.status(403).json({error:'SOLO_LABORATORIO'}));
 router.get('/',async(req,res,next)=>{try{res.json(await readRules(pool))}catch(e){next(e)}});
 router.post('/',auth.requireAdmin,async(req,res,next)=>{
  const reglas=req.body, names=Object.keys(defaults());
  if(!reglas||typeof reglas!=='object'||Array.isArray(reglas)||Object.keys(reglas).length!==names.length||!names.every(name=>{const r=reglas[name];return r&&Number.isInteger(r.umbral)&&r.umbral>=1&&r.umbral<=1000&&Number.isInteger(r.ventana_segundos)&&r.ventana_segundos>=10&&r.ventana_segundos<=86400}))return res.status(400).json({error:'PARAMETROS_INVALIDOS',mensaje:'Usa umbrales de 1 a 1000 y ventanas de 10 a 86400 segundos.'});
  let client;try{client=await pool.connect();await client.query('BEGIN');for(const name of names){const r=reglas[name];await client.query(`INSERT INTO configuracion_alertas(regla,umbral,ventana_segundos) VALUES ($1,$2,$3) ON CONFLICT (regla) DO UPDATE SET umbral=EXCLUDED.umbral,ventana_segundos=EXCLUDED.ventana_segundos,actualizado_en=now()`,[name,r.umbral,r.ventana_segundos]);}await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES ($1,'alertas.configuracion','permitido',$2)",[req.user.id,JSON.stringify(reglas)]);await client.query('COMMIT');res.json({estado:'guardada'});}catch(e){if(client)await client.query('ROLLBACK').catch(()=>{});next(e)}finally{client?.release()}
 });
 return router;
}
