import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import type { Doc, Field } from '../types';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export const toBytes = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

export function toBase64(data: ArrayBuffer) {
  const bytes = new Uint8Array(data);
  let bin = '';
  // Em blocos: passar o arquivo inteiro de uma vez estoura a pilha em PDFs grandes.
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export const openPdf = (b64: string) => pdfjs.getDocument({ data: toBytes(b64) });

/** Gera o PDF final com cada assinatura no local marcado. */
export async function buildSignedPdf(doc: Doc) {
  let pdf: PDFDocument;
  if (doc.fileData) pdf = await PDFDocument.load(toBytes(doc.fileData));
  else {
    pdf = await PDFDocument.create();
    pdf.addPage().drawText('Documento de demonstração: ' + doc.name, { x: 50, y: 740, size: 14 });
  }
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const fields: Field[] = doc.fields ?? [];
  const task = doc.fileData && fields.length ? openPdf(doc.fileData) : null;
  const view = task ? await task.promise : null;

  try {
    for (const field of fields) {
      const signer = doc.signers[field.signer];
      if (!signer || signer.status !== 'Assinado' || !view) continue;
      const page = pdf.getPages()[field.page];
      const viewport = (await view.getPage(field.page + 1)).getViewport({ scale: 1 });
      // Converte o canto inferior esquerdo da tela para coordenadas do PDF (considera rotação e recorte).
      const [x, y] = viewport.convertToPdfPoint(field.x * viewport.width, (field.y + field.h) * viewport.height);
      const angle = viewport.rotation;
      const boxW = field.w * viewport.width;
      const boxH = field.h * viewport.height;

      if (signer.signatureData) {
        const png = await pdf.embedPng(signer.signatureData);
        const scale = Math.min(boxW / png.width, boxH / png.height);
        page.drawImage(png, { x, y, width: png.width * scale, height: png.height * scale, rotate: degrees(angle) });
      } else if (signer.signature) {
        const size = Math.min(boxH * 0.6, boxW / italic.widthOfTextAtSize(signer.signature, 1));
        page.drawText(signer.signature, { x, y, size, font: italic, rotate: degrees(angle), color: rgb(.1, .1, .3) });
      }
    }
  } finally {
    await task?.destroy();
  }

  const names = doc.signers.filter(s => s.status === 'Assinado').map(s => s.name).join(', ');
  pdf.getPages()[0].drawText('Registro SignFlow | ' + (names || doc.signature || 'Pendente'), { x: 40, y: 20, size: 8, font, color: rgb(.45, .42, .52) });
  return pdf.save();
}
