import React,{useEffect,useState} from 'react';

export default function ProfileCard({session,request,onSaved,Modal,close}) {
  const [profile,setProfile]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{
    const ctl=new AbortController();
    request('/api/auth/profile',session.token,{signal:ctl.signal}).then(setProfile).catch(e=>{
      if(e.name!=='AbortError')setError(e.message);
    });
    return ()=>ctl.abort();
  },[session.token]);
  async function submit(e) {
    e.preventDefault();
    const values=Object.fromEntries(new FormData(e.currentTarget));
    if(values.password_nueva!==values.confirmar){setError('Las contraseñas nuevas no coinciden.');return;}
    delete values.confirmar;
    setBusy(true);setError('');
    try{onSaved(await request('/api/auth/profile',session.token,{body:values}));}
    catch(e){setError(e.message);}
    finally{setBusy(false);}
  }
  return <Modal title="Mi perfil" close={()=>{if(!busy)close();}}>
    {profile&&<p>Empresa: <strong>{profile.empresa}</strong></p>}
    {profile&&<form onSubmit={submit}>
      <label>Nombre de perfil<input name="nombre_perfil" maxLength={80} defaultValue={profile.nombre_perfil||''}/></label>
      <label>Usuario para iniciar sesión<input name="usuario" minLength={3} maxLength={60} pattern="[a-zA-Z0-9_]+" defaultValue={profile.usuario} required autoComplete="username"/></label>
      <label>Contraseña actual<input name="password_actual" type="password" required maxLength={128} autoComplete="current-password"/></label>
      <details><summary>Cambiar contraseña</summary>
        <label>Nueva contraseña<input name="password_nueva" type="password" minLength={12} maxLength={128} autoComplete="new-password"/></label>
        <label>Repetir nueva contraseña<input name="confirmar" type="password" minLength={12} maxLength={128} autoComplete="new-password"/></label>
      </details>
      <p className="muted">Cambiar el usuario o la contraseña cierra las sesiones de esta cuenta.</p>
      <div className="form-actions"><button type="button" className="button" disabled={busy} onClick={close}>Cancelar</button>
        <button className="button primary" disabled={busy}>{busy?'Guardando…':'Guardar perfil'}</button></div>
    </form>}
    {!profile&&!error&&<p>Cargando perfil…</p>}
    {error&&<p className="error-message" role="alert">{error}</p>}
  </Modal>;
}
