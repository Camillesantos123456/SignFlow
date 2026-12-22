import { buildSignedPdf, toBase64 } from './pdf';
import type { Doc } from '../types';

// Acima disso o pedido passa do limite das funções do Netlify.
const MAX_BYTES = 4 * 1024 * 1024;
const KEY = 'sf-send-password';

/** Envia o PDF assinado a todos os participantes. Devolve a mensagem para a tela. */
export async function emailSignedPdf(doc: Doc): Promise<string> {
  const bytes = await buildSignedPdf(doc);
  if (bytes.length > MAX_BYTES) return 'O PDF tem mais de 4 MB e não pode ser enviado. Use "Baixar PDF".';
  const password = sessionStorage.getItem(KEY) || window.prompt('Senha de envio de e-mail:');
  if (!password) return 'Envio cancelado.';
  const response = await fetch('/.netlify/functions/send-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      password,
      to: [...new Set(doc.signers.map(s => s.email.trim()))],
      name: doc.name,
      pdf: toBase64(bytes.slice().buffer as ArrayBuffer),
    }),
  });
  const result = await response.json().catch(() => null);
  if (response.ok && result?.ok) {
    sessionStorage.setItem(KEY, password);
    return 'E-mail enviado aos participantes.';
  }
  if (response.status === 401) sessionStorage.removeItem(KEY);
  return result?.error || 'Não foi possível enviar o e-mail.';
}
