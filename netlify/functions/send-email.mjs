import { createHash, timingSafeEqual } from 'node:crypto';

const json = (status, error) => Response.json(error ? { error } : { ok: true }, { status });
const hash = value => createHash('sha256').update(String(value)).digest();

export default async request => {
  if (request.method !== 'POST') return json(405, 'Método não permitido.');
  const { RESEND_API_KEY, SEND_PASSWORD, EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !SEND_PASSWORD) return json(503, 'O envio de e-mail ainda não foi configurado no Netlify.');

  let body;
  try { body = await request.json() } catch { return json(400, 'Pedido inválido.') }
  const { password, to, name, pdf } = body ?? {};
  // Sem a senha, qualquer pessoa poderia usar o site para disparar e-mails em seu nome.
  if (!timingSafeEqual(hash(password), hash(SEND_PASSWORD))) return json(401, 'Senha de envio incorreta.');
  const valid = Array.isArray(to) && to.length > 0 && to.length <= 10 && to.every(e => typeof e === 'string' && /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(e));
  if (!valid || typeof name !== 'string' || typeof pdf !== 'string') return json(400, 'Confira os e-mails dos participantes.');

  const filename = name.slice(0, 120);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: EMAIL_FROM || 'SignFlow <onboarding@resend.dev>',
      to,
      subject: `Documento assinado: ${filename}`,
      text: `O documento "${filename}" foi assinado. O PDF está em anexo.`,
      attachments: [{ filename, content: pdf }],
    }),
  });
  if (response.ok) return json(200);
  const detail = await response.json().catch(() => ({}));
  return json(502, `O serviço de e-mail recusou o envio: ${detail.message || response.status}`);
};
