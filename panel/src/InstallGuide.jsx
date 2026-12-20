import React,{useEffect,useRef,useState} from 'react';
import CopyButton from './CopyButton.jsx';
import './onboarding.css';

const api=import.meta.env.VITE_API_BASE || '';
const tabs=['Registrar','Descargar','Instalar'];
export function InstallSteps({step}) {
  return <ol className="dn-install-steps" aria-label="Pasos del alta">{tabs.map((label,i)=><li key={label}
    aria-current={step===i+1?'step':undefined} className={step>i+1?'is-complete':''}><span>{i+1}</span>{label}</li>)}</ol>;
}

export default function InstallGuide({company,agent,session,onExpired,onBusy,close,drafts}) {
  const [step,setStep]=useState(()=>drafts.has(String(agent.id))?3:null),
    [draft,setDraft]=useState(()=>drafts.get(String(agent.id))),
    [error,setError]=useState(''),[busy,setBusy]=useState(false),[agentState,setAgentState]=useState(null);
  const title=useRef(null);
  const base='/api/companies/'+encodeURIComponent(company.id)+'/agents';
  const agentBase='/'+encodeURIComponent(agent.id);
  const hasContact=Boolean(agentState?.ultima_comunicacion);
  const valid=agentState?.credenciales.some(c=>c.estado==='vigente');
  const operational=agentState?.contacto_reciente && agentState?.ultimo_estado==='operativo' && valid;
  const file=draft?.file || (agentState?.instalador_preparado_en ? 'Instalar-agente-'+agent.id+'.ps1' : '');
  const secret=draft&&agentState?.credenciales.some(c=>String(c.id)===String(draft.id)&&c.estado==='vigente') ? draft.credencial : '';
  const command=/^Instalar-agente-[0-9]+\.ps1$/.test(file)
    ? "Set-Location (Join-Path $env:USERPROFILE 'Downloads')\npowershell.exe -NoProfile -ExecutionPolicy Bypass -File '.\\"+file+"'"
    : '';
  async function call(path,body,signal){
    const r=await fetch(api+base+path,{method:body===undefined?'GET':'POST',cache:'no-store',signal,
      headers:{Authorization:'Bearer '+session.token,...(body===undefined?{}:{'Content-Type':'application/json'})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    const data=await r.json();
    if(!r.ok){if(r.status===401)onExpired();throw Error(data.mensaje || ('No se pudo completar el paso ('+r.status+').'));}
    return data;
  }
  useEffect(()=>{title.current?.focus();},[step]);
  useEffect(()=>{
    const ctl=new AbortController();
    async function poll(){
      try{
        const v=await call('',undefined,ctl.signal);
        const a=v.data.find(x=>String(x.id)===String(agent.id));
        if(!a){setError('Este agente ya no está disponible.');return;}
        setAgentState(a);
        setStep(old=>old??(a.instalador_preparado_en||a.ultima_comunicacion?3:2));
      }catch(e){if(e.name!=='AbortError')setError(e.message);}
    }
    poll();
    const timer=setInterval(poll,4000);
    return ()=>{ctl.abort();clearInterval(timer);};
  },[base,agent.id]);
  function saveInstaller(installer){
    const url=URL.createObjectURL(new Blob([installer.contenido],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=installer.nombre;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function run(fn){
    if(busy||!agentState)return;
    setBusy(true);onBusy(true);setError('');
    try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);onBusy(false);}
  }
  async function issue(fileName){
    if(valid&&!window.confirm('Esto revoca la credencial anterior. ¿Generar una nueva?'))return false;
    const issued=await call(agentBase+'/credentials',{dias:30});
    const value={...issued,file:fileName};
    drafts.set(String(agent.id),value);setDraft(value);
    setAgentState(prev=>({...prev,credenciales:[{...issued,estado:'vigente'},...prev.credenciales.map(c=>({...c,estado:'revocada'}))]}));
    return value;
  }
  function prepare(){
    run(async()=>{
      const filename='Instalar-agente-'+agent.id+'.ps1';
      const issued=await issue('');
      if(!issued)return;
      const installer=await call(agentBase+'/installer');
      saveInstaller(installer);
      const ready={...issued,file:filename};
      drafts.set(String(agent.id),ready);setDraft(ready);
      setAgentState(prev=>({...prev,instalador_preparado_en:new Date().toISOString()}));
    });
  }
  function downloadOnly(){
    run(async()=>{saveInstaller(await call(agentBase+'/installer'));});
  }
  return <div className="dn-guide">
    <InstallSteps step={step||2}/>
    <p className="dn-guide-company">{company.nombre} · {agent.nombre} (#{agent.id})</p>
    {!step&&!error&&<p>Consultando el estado del agente…</p>}
    {step===2&&<>
      <h3 ref={title} tabIndex={-1}>Descarga el instalador</h3>
      {file&&secret?<p role="status">Instalador listo: <strong>{file}</strong>. Copia la credencial en el próximo paso.</p>:
        <><p>Descarga el archivo para conectar este agente.</p><button className="button primary" type="button" disabled={busy} onClick={prepare}>{busy?'Preparando…':'Descargar instalador'}</button></>}
      <div className="form-actions">
        <button className="button" type="button" disabled={busy} onClick={close}>Continuar más tarde</button>
        {file&&secret&&<button className="button primary" type="button" onClick={()=>setStep(3)}>Siguiente: abrir PowerShell</button>}
      </div>
    </>}
    {step===3&&<>
      <h3 ref={title} tabIndex={-1}>{hasContact?'Comprueba la conexión':'Continúa la instalación'}</h3>
      {!hasContact&&<>
        <p>Usa el instalador que ya descargaste. No necesitas descargarlo otra vez.</p>
        <ol className="dn-install-instructions">
          <li>Abre Docker Desktop y busca <strong>Windows PowerShell</strong> en Inicio.</li>
          <li>Pega el comando y presiona Enter. Cuando te pida la credencial, pégala y presiona Enter otra vez.</li>
        </ol>
        {command&&<CopyButton label="Copiar comando" value={command}/>}
        {secret&&<CopyButton label="Copiar credencial" value={secret}/>}
        {!secret&&agentState&&<p className="muted">Usa la credencial que guardaste. Si ya no la tienes, puedes generar otra sin descargar el instalador.</p>}
        {!secret&&agentState&&<button className="button" type="button" disabled={busy} onClick={()=>run(()=>issue(file))}>Generar credencial nueva</button>}
        <details>
          <summary>Ayuda con el instalador</summary>
          {command&&<pre className="dn-guide-command">{command}</pre>}
          {secret&&<details><summary>Ver credencial manualmente</summary><input aria-label="Credencial del agente" readOnly value={secret} onFocus={e=>e.target.select()}/></details>}
          <button className="button" type="button" disabled={busy} onClick={downloadOnly}>Volver a descargar</button>
        </details>
      </>}
      {hasContact&&!operational&&<p>El agente ya se comunicó antes. Revisa que sus contenedores sigan activos en Docker Desktop; no hace falta reinstalarlo para comprobarlo.</p>}
      <p role="status" className="dn-guide-state">{operational?'Operativo: el agente ya está conectado.':agentState?.ultimo_estado==='error'?'El agente reportó un error. Revisa Docker Desktop.':'Esperando conexión…'}</p>
      <div className="form-actions"><button className="button primary" type="button" disabled={busy} onClick={close}>{operational?'Terminar':'Cerrar y revisar después'}</button></div>
    </>}
    {error&&<p role="alert" className="error-message">{error}</p>}
  </div>;
}
