import { renderAsync } from 'docx-preview';
import html2canvas from 'html2canvas';
import { PDFDocument } from 'pdf-lib';

// Procura, de baixo para cima, uma linha toda branca para não cortar o texto no meio.
function findCut(canvas: HTMLCanvasElement, start: number, height: number) {
  const ctx = canvas.getContext('2d')!;
  const end = start + height;
  for (let y = end - 1; y > end - height * 0.15; y--) {
    const row = ctx.getImageData(0, y, canvas.width, 1).data;
    if (row.every(v => v > 245)) return y;
  }
  return end;
}

/** Converte um .docx em PDF no navegador. Cada página vira uma imagem. */
export async function docxToPdf(file: File): Promise<Uint8Array> {
  // Renderiza num iframe para o CSS do app não mudar a aparência do documento.
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1600px;height:1200px;border:0';
  document.body.appendChild(frame);
  const host = frame.contentDocument!.body;
  host.style.cssText = 'margin:0;background:#fff;color:#000';
  try {
    await renderAsync(file, host, undefined, { inWrapper: false, breakPages: true, useBase64URL: true });
    await frame.contentDocument!.fonts.ready;
    const sections = [...host.querySelectorAll<HTMLElement>('section.docx')];
    if (!sections.length) throw new Error('Documento vazio');
    const pdf = await PDFDocument.create();
    for (const section of sections) {
      const width = section.offsetWidth;
      const pageHeight = parseFloat(getComputedStyle(section).minHeight) || width * Math.SQRT2;
      const canvas = await html2canvas(section, { scale: 1.5, backgroundColor: '#fff' });
      const scale = canvas.width / width;
      const full = Math.round(pageHeight * scale);
      const style = getComputedStyle(section);
      const marginTop = Math.round(parseFloat(style.paddingTop) * scale);
      const marginBottom = Math.round(parseFloat(style.paddingBottom) * scale);
      const body = full - marginTop - marginBottom;
      const end = canvas.height - marginBottom;
      // Fatia só o conteúdo e repete as margens em cada página.
      for (let top = marginTop; top === marginTop || end - top > 8;) {
        const bottom = end - top > body + 8 ? findCut(canvas, top, body) : end;
        const height = Math.max(1, Math.min(bottom - top, body));
        const part = document.createElement('canvas');
        part.width = canvas.width;
        part.height = full;
        const ctx = part.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, part.width, part.height);
        ctx.drawImage(canvas, 0, top, canvas.width, height, 0, marginTop, canvas.width, height);
        const image = await pdf.embedJpg(part.toDataURL('image/jpeg', 0.85));
        // 96 px do navegador = 72 pontos do PDF.
        const page = pdf.addPage([width * 0.75, pageHeight * 0.75]);
        page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
        top = bottom;
      }
    }
    return await pdf.save();
  } finally {
    frame.remove();
  }
}
