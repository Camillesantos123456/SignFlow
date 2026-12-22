import { useEffect, useRef, useState } from 'react';
import { openPdf } from '../lib/pdf';
import type { Field } from '../types';

export async function api(body: object) {
  const res = await fetch('/.netlify/functions/envelope', { method: 'POST', body: JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.message || 'Falha de comunicação. Funciona no site publicado na Netlify.');
  return data;
}

export default function SignPage() {
  const id = location.pathname.split('/')[2], token = location.hash.slice(1);
  const [doc, setDoc] = useState<{ name: string; signer: string; signed: boolean; fileData: string; fields: Field[] } | null>(null);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const [drawn, setDrawn] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const pages = useRef<HTMLDivElement>(null);
  const pad = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  useEffect(() => { api({ action: 'open', id, token }).then(d => { setDoc(d); setDone(d.signed) }).catch(e => setError(e.message)) }, []);

  useEffect(() => {
    if (!doc || done) return;
    const box = pages.current!;
    const task = openPdf(doc.fileData);
    let alive = true;
    (async () => {
      const pdf = await task.promise;
      box.innerHTML = '';
      for (let n = 0; n < pdf.numPages && alive; n++) {
        const page = await pdf.getPage(n + 1), viewport = page.getViewport({ scale: 1.5 });
        const sheet = document.createElement('div'), c = document.createElement('canvas');
        sheet.style.cssText = 'position:relative;margin-bottom:12px';
        c.style.cssText = 'width:100%;display:block;background:#fff';
        c.width = viewport.width; c.height = viewport.height;
        sheet.appendChild(c);
        for (const f of doc.fields.filter(f => f.page === n)) {
          const mark = document.createElement('div');
          mark.textContent = 'Assine aqui';
          mark.style.cssText = `position:absolute;left:${f.x * 100}%;top:${f.y * 100}%;width:${f.w * 100}%;height:${f.h * 100}%;border:2px dashed #7c4dff;background:#7c4dff22;color:#4a22b8;font-size:12px;display:grid;place-items:center`;
          sheet.appendChild(mark);
        }
        box.appendChild(sheet);
        await page.render({ canvasContext: c.getContext('2d')!, viewport }).promise;
      }
    })().catch(() => { if (alive) setError('Não foi possível abrir o PDF.') });
    return () => { alive = false; task.destroy() };
  }, [doc, done]);

  const point = (e: React.PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    return [(e.clientX - r.left) * 500 / r.width, (e.clientY - r.top) * 150 / r.height] as const;
  };
  const ink = () => { const x = pad.current!.getContext('2d')!; x.lineWidth = 3; x.lineCap = 'round'; x.strokeStyle = x.fillStyle = '#1a1a4d'; return x };
  const clear = () => { ink().clearRect(0, 0, 500, 150); setDrawn(false); setTyped('') };
  const type = (v: string) => { const x = ink(); x.clearRect(0, 0, 500, 150); x.font = 'italic 44px cursive'; x.textBaseline = 'middle'; x.fillText(v, 10, 75, 480); setTyped(v); setDrawn(false) };

  const sign = async () => {
    setBusy(true); setError('');
    try { await api({ action: 'sign', id, token, consent, image: pad.current!.toDataURL('image/png') }); setDone(true) }
    catch (e) { setError((e as Error).message) }
    finally { setBusy(false) }
  };

  const wrap = { maxWidth: 760, margin: '0 auto', padding: 16 };
  if (done) return <div style={wrap}><h2>✅ Assinatura registrada</h2><p>Quando todas as pessoas assinarem, a cópia final chega por e-mail.</p></div>;
  if (!doc) return <div style={wrap}><p>{error || 'Carregando documento...'}</p></div>;
  return <div style={wrap}>
    <h2>{doc.name}</h2><p>Olá, {doc.signer}. Leia o documento e assine no final.</p>
    <div ref={pages} />
    <label className="field-label">Digite seu nome ou desenhe abaixo</label>
    <input className="field" value={typed} onChange={e => type(e.target.value)} />
    <canvas ref={pad} width={500} height={150} style={{ width: '100%', background: '#fff', borderRadius: 8, touchAction: 'none', marginTop: 8 }}
      onPointerDown={e => { if (typed) clear(); e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; const x = ink(); x.beginPath(); x.moveTo(...point(e)) }}
      onPointerMove={e => { if (!drawing.current) return; const x = ink(); x.lineTo(...point(e)); x.stroke(); setDrawn(true) }}
      onPointerUp={() => { drawing.current = false }} />
    <button className="secondary" onClick={clear}>Limpar</button>
    <p><label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> Li o documento e concordo em assiná-lo eletronicamente.</label></p>
    {error && <div className="error">{error}</div>}
    <button className="primary full" disabled={busy || !consent || (!drawn && !typed.trim())} onClick={sign}>{busy ? 'Enviando...' : 'Assinar documento'}</button>
  </div>;
}
