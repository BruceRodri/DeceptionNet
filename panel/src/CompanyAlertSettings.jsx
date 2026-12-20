import React,{useEffect,useState} from 'react';

export default function CompanyAlertSettings({session,request,onExpired}) {
 const [rule,setRule]=useState(null),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  const ctl=new AbortController();
  request('/api/alert-rules/company',session.token,{signal:ctl.signal}).then(setRule).catch(e=>{
   if(e.status===401)onExpired();else if(e.name!=='AbortError')setError(e.message);
  });
  return ()=>ctl.abort();
 },[session.token]);
 async function save(e){
  e.preventDefault();setError('');setSaved(false);setBusy(true);
  try{
   const v=await request('/api/alert-rules/company',session.token,{body:{umbral:Number(rule.umbral),ventana_segundos:Number(rule.ventana_segundos)}});
   setRule(v);setSaved(true);
  }catch(e){if(e.status===401)onExpired();else setError(e.message);}
  finally{setBusy(false);}
 }
 return <section className="card dn-alert-settings">
  <div className="section-head"><div><h1>Reglas de alerta</h1><p>Elige cuántas solicitudes al señuelo web generan una alerta para tu empresa.</p></div></div>
  {rule ? <form onSubmit={save}>
   <div className="form-columns">
    <label>Solicitudes para alertar <input type="number" name="umbral" min="1" max="1000" required value={rule.umbral}
     onChange={e=>{setRule({...rule,umbral:e.target.value});setSaved(false);}}/></label>
    <label>Ventana de tiempo (segundos) <input type="number" name="ventana_segundos" min="10" max="86400" required value={rule.ventana_segundos}
     onChange={e=>{setRule({...rule,ventana_segundos:e.target.value});setSaved(false);}}/></label>
   </div>
   <p className="muted">Se cuenta por señuelo y origen. Las solicitudes se guardan aunque no haya alerta. No modifica las reglas del laboratorio ni las de otras empresas.</p>
   <button className="button primary" disabled={busy}>{busy?'Guardando…':'Guardar regla'}</button>
  </form>:!error&&<p>Cargando regla…</p>}
  {saved&&<p role="status" className="success-message">Regla guardada. Se usará al procesar las próximas solicitudes.</p>}
  {error&&<p role="alert" className="error-message">{error}</p>}
 </section>;
}
