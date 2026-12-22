import { renderAsync } from 'docx-preview';
import { toCanvas } from 'html-to-image';
import { PDFDocument } from 'pdf-lib';

// Acha a linha mais "vazia" perto do corte, para não partir o texto ao meio.
function findBreak(canvas: HTMLCanvasElement, from: number, to: number) {
  const data = canvas.getContext('2d')!.getImageData(0, from, canvas.width, to - from).data;
  let best = to, bestInk = Infinity;
  for (let y = to - from - 1; y >= 0; y--) {
    let ink = 0;
    for (let x = 0; x < canvas.width; x += 2) {
      const i = (y * canvas.width + x) * 4;
      if (data[i] + data[i + 1] + data[i + 2] < 720) ink++;
    }
    if (ink < bestInk) { bestInk = ink; best = from + y; }
    if (ink === 0) break;
  }
  return best;
}

export async function wordToPdf(file: File): Promise<ArrayBuffer> {
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;left:-10000px;top:0;background:#fff;color:#000';
  document.body.appendChild(host);
  // Shadow DOM: o CSS do app não vaza para dentro do documento Word.
  const root = host.attachShadow({ mode: 'open' });
  const body = document.createElement('div');
  const styles = document.createElement('div');
  root.append(styles, body);
  try {
    await renderAsync(file, body, styles, { inWrapper: false, breakPages: true, useBase64URL: true });
    await document.fonts.ready;
    const sections = Array.from(body.querySelectorAll<HTMLElement>('section.docx'));
    if (!sections.length) throw new Error('Documento vazio');
    const pdf = await PDFDocument.create();
    for (const section of sections) {
      const style = getComputedStyle(section);
      const width = section.offsetWidth;
      const pageHeight = parseFloat(style.minHeight) || width * 1.4142;
      const canvas = await toCanvas(section, { pixelRatio: 1.5, backgroundColor: '#ffffff' });
      const ratio = canvas.width / width;
      const slice = Math.floor(pageHeight * ratio);
      const margin = Math.round((parseFloat(style.paddingTop) || 0) * ratio);
      let start = 0;
      while (start < canvas.height - 2) {
        const top = start === 0 ? 0 : margin;
        const room = slice - top - (canvas.height - start > slice - top ? margin : 0);
        let end = canvas.height;
        if (end - start > room) end = findBreak(canvas, start + Math.floor(room * 0.8), start + room);
        const part = document.createElement('canvas');
        part.width = canvas.width;
        part.height = slice;
        const ctx = part.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, part.width, part.height);
        ctx.drawImage(canvas, 0, start, canvas.width, end - start, 0, top, canvas.width, end - start);
        const image = await pdf.embedJpg(part.toDataURL('image/jpeg', 0.85));
        // px (96 dpi) -> pontos do PDF (72 dpi)
        const size: [number, number] = [width * 0.75, pageHeight * 0.75];
        pdf.addPage(size).drawImage(image, { x: 0, y: 0, width: size[0], height: size[1] });
        start = end;
      }
    }
    const bytes = await pdf.save();
    return bytes.slice().buffer as ArrayBuffer;
  } finally {
    host.remove();
  }
}
