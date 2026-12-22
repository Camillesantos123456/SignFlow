import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { buildSignedPdf, toBase64 } from '../lib/pdf';
import type { Doc, Signer } from '../types';

export default function SendEmail({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const [to, setTo] = useState(doc.signers.map((s: Signer) => s.email).join(', '));
  const [message, setMessage] = useState(`Olá! Segue em anexo o documento "${doc.name}".`);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  const send = async () => {
    setBusy(true);
    setResult('');
    try {
      const bytes = await buildSignedPdf(doc);
      const fileData = toBase64(new Uint8Array(bytes).slice().buffer);
      // A Netlify limita o tamanho do pedido (cerca de 6 MB).
      if (fileData.length > 5_500_000) { setResult('O PDF é grande demais para enviar (máximo de cerca de 4 MB).'); return; }
      const res = await fetch('/.netlify/functions/send-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: to.split(/[,;\s]+/).filter(Boolean), message, password, fileName: doc.name, fileData }),
      });
      const data = await res.json().catch(() => null);
      setResult(data?.message || 'Não foi possível enviar. O envio só funciona no site publicado na Netlify.');
    } catch {
      setResult('Não foi possível enviar. Verifique a internet e o arquivo.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="overlay inner" onMouseDown={e => { e.stopPropagation(); onClose(); }}>
    <div className="modal sign-modal" onMouseDown={e => e.stopPropagation()}>
      <div className="modal-head"><div><div className="eyebrow">COMPARTILHAR</div><h2>Enviar por e-mail</h2><p>O PDF vai como anexo.</p></div><button className="icon-btn" onClick={onClose}><X /></button></div>
      <div className="modal-body">
        <label className="field-label">Para (separe por vírgula)</label>
        <input className="field" value={to} onChange={e => setTo(e.target.value)} />
        <label className="field-label">Mensagem</label>
        <textarea className="field" rows={3} value={message} onChange={e => setMessage(e.target.value)} />
        <label className="field-label">Senha de envio</label>
        <input className="field" type="password" value={password} onChange={e => setPassword(e.target.value)} />
        {result && <div className="notice">{result}</div>}
      </div>
      <div className="modal-actions"><button className="secondary" onClick={onClose}>Fechar</button><button className="primary" disabled={busy || !to.trim() || !password} onClick={send}><Send size={16} />{busy ? 'Enviando...' : 'Enviar'}</button></div>
    </div>
  </div>;
}
