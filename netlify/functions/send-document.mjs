import nodemailer from 'nodemailer';

const reply = (status, message) => Response.json({ message }, { status });
const isEmail = v => typeof v === 'string' && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v);

export default async req => {
  if (req.method !== 'POST') return reply(405, 'Método não permitido.');
  const { GMAIL_USER, GMAIL_APP_PASSWORD, SEND_PASSWORD } = process.env;
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !SEND_PASSWORD) return reply(500, 'Envio não configurado na Netlify.');

  let body;
  try { body = await req.json(); } catch { return reply(400, 'Pedido inválido.'); }
  const { password, to, message, fileName, fileData } = body || {};

  // Sem a senha, qualquer visitante poderia usar o seu Gmail para enviar e-mails.
  if (password !== SEND_PASSWORD) return reply(401, 'Senha de envio incorreta.');
  if (!Array.isArray(to) || !to.length || to.length > 10 || !to.every(isEmail)) return reply(400, 'Informe de 1 a 10 e-mails válidos.');
  if (typeof fileData !== 'string' || !fileData.startsWith('JVBER')) return reply(400, 'O anexo precisa ser um PDF.');

  const name = String(fileName || 'documento.pdf').replace(/[\r\n\/\\]/g, ' ').slice(0, 120);
  try {
    const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } });
    await mail.sendMail({
      from: { name: 'SignFlow', address: GMAIL_USER },
      to,
      subject: `Documento: ${name}`,
      text: String(message || 'Segue o documento em anexo.').slice(0, 2000),
      attachments: [{ filename: name, content: Buffer.from(fileData, 'base64'), contentType: 'application/pdf' }],
    });
  } catch (e) {
    console.error(e);
    return reply(502, 'O Gmail recusou o envio. Confira o e-mail e a senha de app.');
  }
  return reply(200, 'E-mail enviado.');
};
