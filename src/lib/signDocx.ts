import JSZip from 'jszip';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const paragraph = (text: string) => `<w:p><w:r><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;

// Mantém o arquivo em Word e acrescenta o registro da assinatura no fim do documento.
export async function signDocx(original: Uint8Array, signature: string, imageDataUrl?: string): Promise<Blob> {
  const zip = await JSZip.loadAsync(original);
  const read = async (path: string) => {
    const entry = zip.file(path);
    if (!entry) throw new Error('Arquivo Word inválido');
    return entry.async('string');
  };
  const doc = await read('word/document.xml');
  let block = paragraph('') + paragraph('Registro SignFlow | ' + signature);

  if (imageDataUrl) {
    const id = 'rIdSignFlow';
    zip.file('word/media/signflow-assinatura.png', imageDataUrl.split(',')[1], { base64: true });

    const rels = await read('word/_rels/document.xml.rels');
    zip.file('word/_rels/document.xml.rels', rels.replace('</Relationships>',
      `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/signflow-assinatura.png"/></Relationships>`));

    const types = await read('[Content_Types].xml');
    if (!/Extension="png"/i.test(types)) {
      zip.file('[Content_Types].xml', types.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>'));
    }

    // 180 x 51 px (mesma proporção do quadro de assinatura), em EMUs
    const cx = 1714500, cy = 484500;
    block += `<w:p><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="9001" name="Assinatura"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="9001" name="assinatura.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  }

  // O bloco precisa vir antes das configurações de página (último sectPr do corpo).
  const end = doc.lastIndexOf('</w:body>');
  if (end < 0) throw new Error('Arquivo Word inválido');
  const sect = doc.lastIndexOf('<w:sectPr', end);
  const at = sect > doc.lastIndexOf('</w:p>', end) ? sect : end;
  zip.file('word/document.xml', doc.slice(0, at) + block + doc.slice(at));

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
