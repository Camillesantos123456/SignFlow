import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openPdf } from '../lib/pdf';
import type { Field, Signer } from '../types';

export const COLORS = ['#7c4dff', '#e0792b', '#1f9d6b', '#d9468b', '#2479d0'];
const WIDTH = 0.28, HEIGHT = 0.07;
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

type Props = { fileData: string; signers: Signer[]; fields: Field[]; onChange: (fields: Field[]) => void };

export default function FieldPlacer({ fileData, signers, fields, onChange }: Props) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(0);
  const [signer, setSigner] = useState(0);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; resize: boolean; startX: number; startY: number; from: Field } | null>(null);

  useEffect(() => {
    let alive = true;
    const task = openPdf(fileData);
    task.promise.then(doc => { if (alive) setPdf(doc) }).catch(() => { if (alive) setError('Não foi possível abrir este PDF. Verifique se o arquivo é válido e não tem senha.') });
    return () => { alive = false; task.destroy() };
  }, [fileData]);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let render: { cancel: () => void; promise: Promise<void> } | undefined;
    pdf.getPage(page + 1).then(p => {
      const c = canvas.current;
      if (cancelled || !c) return;
      const viewport = p.getViewport({ scale: 1.5 });
      c.width = viewport.width;
      c.height = viewport.height;
      render = p.render({ canvasContext: c.getContext('2d')!, viewport });
      render.promise.catch(() => {});
    }).catch(() => {});
    return () => { cancelled = true; render?.cancel() };
  }, [pdf, page]);

  const addField = (e: React.MouseEvent) => {
    if (e.target !== canvas.current) return;
    const r = sheet.current!.getBoundingClientRect();
    onChange([...fields, {
      id: crypto.randomUUID(), signer, page, w: WIDTH, h: HEIGHT,
      x: clamp((e.clientX - r.left) / r.width - WIDTH / 2, 0, 1 - WIDTH),
      y: clamp((e.clientY - r.top) / r.height - HEIGHT / 2, 0, 1 - HEIGHT),
    }]);
  };

  const startDrag = (e: React.PointerEvent, field: Field, resize: boolean) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: field.id, resize, startX: e.clientX, startY: e.clientY, from: field };
  };
  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const r = sheet.current!.getBoundingClientRect();
    const dx = (e.clientX - d.startX) / r.width, dy = (e.clientY - d.startY) / r.height;
    const next = d.resize
      ? { w: clamp(d.from.w + dx, 0.1, 1 - d.from.x), h: clamp(d.from.h + dy, 0.03, 1 - d.from.y) }
      : { x: clamp(d.from.x + dx, 0, 1 - d.from.w), y: clamp(d.from.y + dy, 0, 1 - d.from.h) };
    onChange(fields.map(f => f.id === d.id ? { ...f, ...next } : f));
  };
  const endDrag = () => { drag.current = null };

  if (error) return <div className="error">{error}</div>;

  return <div>
    <p className="placer-help">Escolha a pessoa e clique na página onde ela deve assinar. Arraste para mover e use o canto para redimensionar.</p>
    <div className="placer-signers">
      {signers.map((s, i) => <button type="button" key={i} className={signer === i ? 'active' : ''} style={{ borderColor: COLORS[i % COLORS.length] }} onClick={() => setSigner(i)}>
        <i style={{ background: COLORS[i % COLORS.length] }} />{s.name} ({fields.filter(f => f.signer === i).length})
      </button>)}
    </div>
    <div className="placer-pages">
      <button type="button" className="icon-btn" aria-label="Página anterior" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button>
      <span>{pdf ? `Página ${page + 1} de ${pdf.numPages}` : 'Carregando PDF...'}</span>
      <button type="button" className="icon-btn" aria-label="Próxima página" disabled={!pdf || page >= pdf.numPages - 1} onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button>
    </div>
    <div className="placer-sheet" ref={sheet} onClick={addField}>
      <canvas ref={canvas} />
      {pdf && fields.filter(f => f.page === page).map(f => <div key={f.id} className="sign-field"
        style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%`, borderColor: COLORS[f.signer % COLORS.length], color: COLORS[f.signer % COLORS.length] }}
        onPointerDown={e => startDrag(e, f, false)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
        <span>{signers[f.signer]?.name}</span>
        <button type="button" aria-label="Remover campo" onPointerDown={e => e.stopPropagation()} onClick={() => onChange(fields.filter(x => x.id !== f.id))}><X size={11} /></button>
        <b onPointerDown={e => startDrag(e, f, true)} onPointerMove={moveDrag} onPointerUp={e => { e.stopPropagation(); endDrag() }} />
      </div>)}
    </div>
  </div>;
}
