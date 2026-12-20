import React, {useState} from 'react';

export default function CopyButton({label,value}) {
  const [status,setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copiado.');
    } catch {
      setStatus('No se pudo copiar. Muestra el valor y cópialo manualmente.');
    }
  }
  return <span className="dn-copy"><button type="button" className="button" onClick={copy}>{label}</button><small role="status">{status}</small></span>;
}
