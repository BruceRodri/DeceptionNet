// AUTENTICAR USUARIOS LOCALES CON SCRYPT Y SESIONES JWT REVOCABLES.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import express from 'express';
import { activationDigest, validActivation } from './activation.js';

const scrypt = promisify(crypto.scrypt);
const opciones = { N: 32768, r: 8, p: 1, maxmem: 128*1024*1024 };
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const seguro = (a,b) => { const x=Buffer.from(String(a)),y=Buffer.from(String(b)); return x.length===y.length && crypto.timingSafeEqual(x,y); };
export async function hashPassword(password) {
  const salt=crypto.randomBytes(16); const clave=await scrypt(password,salt,32,opciones);
  return `scrypt$32768$8$1$${salt.toString('hex')}$${clave.toString('hex')}`;
}
export async function verifyPassword(password, stored) {
  const [alg,n,r,p,salt,hash]=String(stored).split('$');
  if(alg!=='scrypt'||n!=='32768'||r!=='8'||p!=='1'||!/^[0-9a-f]{32}$/.test(salt||'')||!/^[0-9a-f]{64}$/.test(hash||'')) return false;
  const actual=await scrypt(password,Buffer.from(salt,'hex'),32,opciones);
  return crypto.timingSafeEqual(actual,Buffer.from(hash,'hex'));
}
const extraer = request => {
  const header=request.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
};

export function createAuth(pool, secret, bootstrap) {
  const attempts=new Map();
  let onLogout=()=>{};
  async function audit(user,action,result,detail='') {
    await pool.query('INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle) VALUES ($1,$2,$3,$4)', [user,action,result,detail]);
  }
  async function verify(token) {
    let claims;
    try { claims=jwt.verify(token,secret,{ algorithms:['HS256'],issuer:'deceptionnet-local',audience:'deceptionnet-panel' }); }
    catch { return null; }
    if(typeof claims.jti!=='string'||!/^[a-f0-9]{64}$/.test(claims.jti)) return null;
    const hash=digest(claims.jti);
    const r=await pool.query(`SELECT u.id,u.usuario,u.rol,u.tenant_id,s.vence_en FROM sesiones_locales s
      JOIN usuarios_locales u ON u.id=s.usuario_id JOIN organizaciones o ON o.id=u.tenant_id AND o.desactivada_en IS NULL WHERE s.id_hash=$1 AND s.revocada_en IS NULL
      AND s.vence_en>now() AND u.activo=true`,[hash]);
    if(!r.rows.length) return null;
    const user=r.rows[0];
    if(String(user.id)!==claims.sub || user.rol!==claims.rol || user.tenant_id!==claims.tenant) return null;
    return {...user,sessionHash:hash,exp:claims.exp};
  }
  async function requireAuth(req,res,next) {
    try { const user=await verify(extraer(req)); if(!user) return res.status(401).json({error:'NO_AUTENTICADO'}); req.user=user; next(); }
    catch { res.status(503).json({error:'AUTENTICACION_NO_DISPONIBLE'}); }
  }
  function requireAdmin(req,res,next) {
    if(req.user.rol==='admin') return next();
    audit(req.user.id,'admin.acceso','denegado').then(()=>res.status(403).json({error:'PROHIBIDO'})).catch(()=>res.status(503).json({error:'AUDITORIA_NO_DISPONIBLE'}));
  }
  const router=express.Router();
  router.get('/setup-status',async (_req,res,next)=>{try {const r=await pool.query('SELECT count(*)::int AS n FROM usuarios_locales WHERE prueba=false AND tenant_id=\'lab\''); res.json({requiere_configuracion:r.rows[0].n===0});}catch(e){next(e)}});
  router.post('/setup',async (req,res,next)=>{
    const {codigo,admin_password}=req.body || {};
    if(!seguro(codigo||'',bootstrap)||typeof admin_password!=='string'||
       admin_password.length<12||admin_password.length>128)
      return res.status(400).json({error:'CONFIGURACION_INVALIDA',mensaje:'Código incorrecto o contraseña inválida (mínimo 12 caracteres).'});
    try {
      const hash=await hashPassword(admin_password);
      const client=await pool.connect();
      try { await client.query('BEGIN'); await client.query('SELECT pg_advisory_xact_lock(772110)');
        const actual=await client.query('SELECT count(*)::int AS n FROM usuarios_locales WHERE prueba=false AND tenant_id=\'lab\'');
        if(actual.rows[0].n) {await client.query('ROLLBACK');return res.status(409).json({error:'YA_CONFIGURADO'});}
        await client.query("INSERT INTO usuarios_locales(usuario,password_hash,rol,tenant_id) VALUES ('admin',$1,'admin','lab')",[hash]);
        await client.query("INSERT INTO auditoria_local(accion,resultado,detalle) VALUES ('configuracion.inicial','permitido','Usuario administrador local creado')");
        await client.query('COMMIT'); res.status(201).json({estado:'configurado'});
      } catch(e) {await client.query('ROLLBACK');throw e;} finally {client.release();}
    } catch(e) {next(e);}
  });
  // El código de alta no es una credencial de agente y nunca se escribe en auditoría.
  let activationWindow = 0, activationAttempts = 0;
  router.post('/activate-company', async (req,res,next) => {
    const {codigo,usuario,password} = req.body || {};
    const cleanCode = typeof codigo === 'string' ? codigo.trim() : '';
    const invalid = () => res.status(400).json({error:'CODIGO_INVALIDO',mensaje:'Código de activación incorrecto, vencido o ya utilizado.'});
    if (!validActivation(cleanCode)) return invalid();
    if (Object.keys(req.body || {}).some(k => !['codigo','usuario','password'].includes(k)) ||
      typeof usuario !== 'string' || !/^[a-zA-Z0-9_]{3,60}$/.test(usuario) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128)
      return res.status(400).json({error:'DATOS_INVALIDOS',mensaje:'Revisa el usuario y la contraseña (mínimo 12 caracteres).'});
    const now = Date.now();
    if (now >= activationWindow) {activationWindow = now + 60_000; activationAttempts = 0;}
    if (++activationAttempts > 30) return res.status(429).json({error:'DEMASIADOS_INTENTOS',mensaje:'Espera un minuto antes de volver a intentar.'});
    let client;
    try {
      const digest = activationDigest(cleanCode);
      const available = await pool.query(
        'SELECT 1 FROM activaciones_empresa x JOIN organizaciones o ON o.id=x.tenant_id AND o.desactivada_en IS NULL WHERE x.codigo_hash=$1 AND x.usada_en IS NULL AND x.vence_en>now()',[digest]);
      if (!available.rowCount) return invalid();
      const hash = await hashPassword(password);
      client = await pool.connect();
      await client.query('BEGIN');
      const {rows:[a]} = await client.query(
        'UPDATE activaciones_empresa SET usada_en=now() WHERE codigo_hash=$1 AND usada_en IS NULL AND vence_en>now() AND EXISTS (SELECT 1 FROM organizaciones o WHERE o.id=activaciones_empresa.tenant_id AND o.desactivada_en IS NULL) RETURNING tenant_id',
        [digest]);
      if (!a) {await client.query('ROLLBACK'); return invalid();}
      const {rows:[u]} = await client.query(
        "INSERT INTO usuarios_locales(usuario,password_hash,rol,tenant_id) VALUES($1,$2,'admin',$3) RETURNING id",
        [usuario,hash,a.tenant_id]);
      await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado,detalle,tenant_id) VALUES($1,'empresa.activacion','activada','',$2)",[u.id,a.tenant_id]);
      await client.query('COMMIT');
      activationAttempts = Math.max(0, activationAttempts - 1);
      const {rows:[org]} = await client.query('SELECT nombre FROM organizaciones WHERE id=$1',[a.tenant_id]);
      res.status(201).json({estado:'activada',usuario,empresa:org.nombre});
    } catch(e) {
      if(client) await client.query('ROLLBACK').catch(()=>{});
      if(e.code==='23505') return res.status(409).json({error:'USUARIO_DUPLICADO',mensaje:'Ese nombre de usuario ya está en uso en DeceptionNet. Elige otro.'});
      next(e);
    } finally {client?.release();}
  });
  router.post('/login',async (req,res,next)=>{
    const {usuario,password}=req.body || {};
    if(Object.keys(req.body||{}).some(k=>!['usuario','password'].includes(k))||
       typeof usuario!=='string'||!usuario.trim()||usuario.trim().length>80||
       typeof password!=='string'||password.length<1||password.length>128)
      return res.status(400).json({error:'ENTRADA_INVALIDA',mensaje:'Escribe tu usuario y contraseña.'});
    const key=req.ip; const ahora=Date.now(); let intento=attempts.get(key);
    if(!intento||ahora-intento.inicio>60000) {intento={inicio:ahora,n:0};attempts.set(key,intento);}
    if(intento.n>=10) return res.status(429).json({error:'DEMASIADOS_INTENTOS'});
    intento.n++;
    let client;
    try {
      client=await pool.connect();
      await client.query('BEGIN');
      const r=await client.query(`SELECT u.id,u.usuario,u.nombre_perfil,u.password_hash,u.rol,u.tenant_id,u.activo,o.nombre AS empresa
        FROM usuarios_locales u JOIN organizaciones o ON o.id=u.tenant_id AND o.desactivada_en IS NULL
        WHERE lower(u.usuario)=lower($1)
        FOR SHARE OF u,o`,[usuario.trim()]);
      const user=r.rows[0];
      const dummy='scrypt$32768$8$1$'+'0'.repeat(32)+'$'+'0'.repeat(64);
      const coincide=await verifyPassword(password,user?.password_hash||dummy);
      if(!user||!user.activo||!coincide) {
        await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado) VALUES ($1,'sesion.inicio','denegado')",[user?.id||null]);
        await client.query('COMMIT');
        return res.status(401).json({error:'CREDENCIALES_INVALIDAS'});
      }
      attempts.delete(key);
      const jti=crypto.randomBytes(32).toString('hex');
      const token=jwt.sign({rol:user.rol,tenant:user.tenant_id},secret,{algorithm:'HS256',subject:String(user.id),jwtid:jti,expiresIn:'10m',issuer:'deceptionnet-local',audience:'deceptionnet-panel'});
      await client.query("INSERT INTO sesiones_locales(id_hash,usuario_id,vence_en) VALUES ($1,$2,now()+interval '10 minutes')",[digest(jti),user.id]);
      await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado) VALUES ($1,'sesion.inicio','permitido')",[user.id]);
      await client.query('COMMIT');
      res.json({token,usuario:user.usuario,nombre_perfil:user.nombre_perfil,empresa:user.empresa,rol:user.rol,tenant_id:user.tenant_id,expires_in:600});
    } catch(e) {
      if(client)await client.query('ROLLBACK').catch(()=>{});
      next(e);
    } finally {client?.release();}
  });

  router.get('/profile',requireAuth,async (req,res,next)=>{
    try {
      const {rows:[profile]}=await pool.query(`SELECT u.usuario,u.nombre_perfil,o.nombre AS empresa
        FROM usuarios_locales u JOIN organizaciones o ON o.id=u.tenant_id WHERE u.id=$1 AND u.tenant_id=$2`,
        [req.user.id,req.user.tenant_id]);
      if(!profile)return res.status(404).json({error:'PERFIL_NO_ENCONTRADO'});
      res.json(profile);
    }catch(e){next(e);}
  });
  router.post('/profile',requireAuth,async (req,res,next)=>{
    const {usuario,nombre_perfil,password_actual,password_nueva=''}=req.body||{};
    if(Object.keys(req.body||{}).some(k=>!['usuario','nombre_perfil','password_actual','password_nueva'].includes(k)) ||
       typeof usuario!=='string'||!/^[a-zA-Z0-9_]{3,60}$/.test(usuario) ||
       typeof nombre_perfil!=='string'||nombre_perfil.trim().length>80 ||
       typeof password_actual!=='string'||password_actual.length<1||password_actual.length>128 ||
       typeof password_nueva!=='string'||(password_nueva.length!==0&&(password_nueva.length<12||password_nueva.length>128)))
      return res.status(400).json({error:'DATOS_INVALIDOS',mensaje:'Revisa el nombre, el usuario y la contraseña nueva (mínimo 12 caracteres).'});
    const key='perfil:'+req.user.id;
    const now=Date.now();
    let attempt=attempts.get(key);
    if(!attempt||now-attempt.inicio>=60000){attempt={inicio:now,n:0};attempts.set(key,attempt);}
    if(++attempt.n>10)return res.status(429).json({error:'DEMASIADOS_INTENTOS',mensaje:'Espera un minuto y vuelve a intentarlo.'});
    let client;
    try {
      client=await pool.connect();
      await client.query('BEGIN');
      const {rows:[user]}=await client.query(`SELECT u.id,u.usuario,u.password_hash FROM usuarios_locales u
        JOIN organizaciones o ON o.id=u.tenant_id AND o.desactivada_en IS NULL
        WHERE u.id=$1 AND u.tenant_id=$2 AND u.activo
        FOR UPDATE OF u`,[req.user.id,req.user.tenant_id]);
      if(!user||!await verifyPassword(password_actual,user.password_hash)){
        await client.query('ROLLBACK');
        return res.status(400).json({error:'PASSWORD_ACTUAL_INVALIDA',mensaje:'La contraseña actual no es correcta.'});
      }
      const requiresLogin=usuario!==user.usuario || password_nueva.length>0;
      const hash=password_nueva ? await hashPassword(password_nueva):user.password_hash;
      const {rows:[profile]}=await client.query(`UPDATE usuarios_locales SET usuario=$2,nombre_perfil=$3,password_hash=$4
        WHERE id=$1 RETURNING usuario,nombre_perfil`,[user.id,usuario,nombre_perfil.trim()||null,hash]);
      const revoked=requiresLogin ? (await client.query('UPDATE sesiones_locales SET revocada_en=now() WHERE usuario_id=$1 AND revocada_en IS NULL RETURNING id_hash',[user.id])).rows : [];
      await client.query("INSERT INTO auditoria_local(usuario_id,accion,resultado) VALUES($1,'perfil.actualizado','permitido')",[user.id]);
      await client.query('COMMIT');
      attempts.delete(key);
      res.json({...profile,requiere_reingreso:requiresLogin});
      for(const {id_hash} of revoked)onLogout(id_hash);
    } catch(e) {
      if(client)await client.query('ROLLBACK').catch(()=>{});
      if(e.code==='23505')return res.status(409).json({error:'USUARIO_DUPLICADO',mensaje:'Ese nombre de usuario ya está en uso en DeceptionNet. Elige otro.'});
      next(e);
    } finally {client?.release();}
  });
  router.post('/logout',requireAuth,async (req,res,next)=>{
    try {await pool.query('UPDATE sesiones_locales SET revocada_en=now() WHERE id_hash=$1',[req.user.sessionHash]); await audit(req.user.id,'sesion.cierre','permitido'); onLogout(req.user.sessionHash); res.json({estado:'cerrada'});}
    catch(e){next(e);}
  });
  return {router,verify,requireAuth,requireAdmin,audit,
    setLogoutHandler(handler){onLogout=handler;}};
}
