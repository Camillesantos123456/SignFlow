import { useState } from 'react';
import { api } from './SignPage';
import type { Doc } from '../types';

export default function RequestSignature({ doc, onUpdate, onClose }: { doc: Doc; onUpdate: (d: Doc) => void; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('Segue um documento para você assinar.');
  const [links, setLinks] = useState<{ name: string; url: string; sent: boolean }[]>([]);
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true); setResult('');
    try {
      if (doc.envelopeId) {
        const { signatures } = await api({ action: 'status', id: doc.envelopeId, password });
        const signers = doc.signers.map((s, i) => signatures[i] ? { ...s, status: 'Assinado' as const, signatureData: signatures[i].image } : s);
        onUpdate({ ...doc, signers, status: signers.every(s => s.status === 'Assinado') ? 'Assinado' : 'Pendente' });
        setResult(`${signatures.filter(Boolean).length} de ${signers.length} assinaram.`);
      } else {
        if (doc.fileData!.length > 5_500_000) throw new Error('PDF grande demais (máximo de cerca de 4 MB).');
        const data = await api({ action: 'create', password, message, name: doc.name, fileData: doc.fileData, signers: doc.signers, fields: doc.fields ?? [] });
        setLinks(data.links);
        onUpdate({ ...doc, envelopeId: data.id });
        setResult('Solicitação criada. Guarde os links se quiser enviar também por WhatsApp.');
      }
    } catch (e) { setResult((e as Error).message) }
    finally { setBusy(false) }
  };

  return <div className="overlay inner" onMouseDown={e => { e.stopPropagation(); onClose() }}>
    <div className="modal sign-modal" onMouseDown={e => e.stopPropagation()}>
      <div className="modal-head"><h2>{doc.envelopeId ? 'Acompanhar assinaturas' : 'Enviar para assinar'}</h2></div>
      <div className="modal-body">
        {!doc.envelopeId && <><label className="field-label">Mensagem</label><textarea className="field" rows={3} value={message} onChange={e => setMessage(e.target.value)} /></>}
        <label className="field-label">Senha de envio</label>
        <input className="field" type="password" value={password} onChange={e => setPassword(e.target.value)} />
        {result && <div className="notice">{result}</div>}
        {links.map(l => <p key={l.url}><b>{l.name}</b> {l.sent ? '(e-mail enviado)' : '(e-mail falhou, envie o link)'}<input className="field" readOnly value={l.url} onFocus={e => e.target.select()} /></p>)}
      </div>
      <div className="modal-actions"><button className="secondary" onClick={onClose}>Fechar</button><button className="primary" disabled={busy || !password} onClick={run}>{busy ? 'Aguarde...' : doc.envelopeId ? 'Atualizar status' : 'Enviar'}</button></div>
    </div>
  </div>;
}
