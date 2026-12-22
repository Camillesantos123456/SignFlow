import { getStore } from '@netlify/blobs';
import { randomUUID, randomBytes } from 'node:crypto';
import nodemailer from 'nodemailer';
import { PDFDocument, degrees } from 'pdf-lib';

const json = (data, status = 200) => Response.json(data, { status });
const fail = (message, status = 400) => json({ message }, status);
const isEmail = v => typeof v === 'string' && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v);
const mailer = () => nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
const mail = options => mailer().sendMail({ from: { name: 'SignFlow', address: process.env.GMAIL_USER }, ...options });

async function signatures(store, id, env) {
  return Promise.all(env.signers.map((_, i) => store.get(`${id}/sig-${i}`, { type: 'json' })));
}

async function stamp(env, sigs) {
  const pdf = await PDFDocument.load(Buffer.from(env.fileData, 'base64'));
  for (const f of env.fields) {
    const sig = sigs[f.signer], page = pdf.getPages()[f.page];
    if (!sig || !page) continue;
    const { x: x0, y: y0, width: w, height: h } = page.getCropBox();
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const u = f.x, v = f.y + f.h; // canto inferior esquerdo, como visto na tela
    const [x, y] = angle === 90 ? [x0 + v * w, y0 + u * h]
      : angle === 180 ? [x0 + (1 - u) * w, y0 + v * h]
      : angle === 270 ? [x0 + (1 - v) * w, y0 + (1 - u) * h]
      : [x0 + u * w, y0 + (1 - v) * h];
    const [vw, vh] = angle % 180 ? [h, w] : [w, h];
    const png = await pdf.embedPng(sig.image);
    const s = Math.min(f.w * vw / png.width, f.h * vh / png.height);
    page.drawImage(png, { x, y, width: png.width * s, height: png.height * s, rotate: degrees(angle) });
  }
  // Página de registro das assinaturas
  const log = pdf.addPage();
  log.drawText('Registro de assinaturas - SignFlow', { x: 40, y: log.getHeight() - 60, size: 14 });
  env.signers.forEach((s, i) => {
    const line = `${s.name} <${s.email}> | ${sigs[i]?.at || 'pendente'} | IP ${sigs[i]?.ip || '-'}`;
    log.drawText(line.replace(/[^\x20-\xff]/g, '?'), { x: 40, y: log.getHeight() - 90 - i * 18, size: 9 });
  });
  return Buffer.from(await pdf.save());
}

export default async (req, context) => {
  if (req.method !== 'POST') return fail('Método não permitido.', 405);
  let body;
  try { body = await req.json(); } catch { return fail('Pedido inválido.'); }
  const { GMAIL_USER, GMAIL_APP_PASSWORD, SEND_PASSWORD } = process.env;
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !SEND_PASSWORD) return fail('Envio não configurado na Netlify.', 500);
  const store = getStore({ name: 'envelopes', consistency: 'strong' });

  if (body.action === 'create') {
    const { password, name, fileData, signers, fields, message } = body;
    if (password !== SEND_PASSWORD) return fail('Senha de envio incorreta.', 401);
    if (typeof fileData !== 'string' || !fileData.startsWith('JVBER')) return fail('O arquivo precisa ser um PDF.');
    if (!Array.isArray(signers) || !signers.length || signers.length > 10 || !signers.every(s => isEmail(s.email))) return fail('Informe de 1 a 10 participantes válidos.');
    if (!Array.isArray(fields) || signers.some((_, i) => !fields.some(f => f.signer === i))) return fail('Marque o local de assinatura de cada pessoa.');
    const id = randomUUID();
    const env = { name: String(name).replace(/[\r\n\/\\]/g, ' ').slice(0, 120), fileData, fields,
      signers: signers.map(s => ({ name: String(s.name).slice(0, 100), email: s.email, token: randomBytes(24).toString('hex') })) };
    await store.setJSON(`${id}/doc`, env);
    const base = process.env.URL || new URL(req.url).origin;
    const links = [];
    for (const s of env.signers) {
      const url = `${base}/assinar/${id}#${s.token}`;
      let sent = true;
      try {
        await mail({ to: s.email, subject: `Assine o documento: ${env.name}`,
          text: `Olá, ${s.name}!\n\n${String(message || '').slice(0, 2000)}\n\nAbra o link para ler e assinar (é pessoal, não encaminhe):\n${url}` });
      } catch (e) { console.error(e); sent = false; }
      links.push({ name: s.name, url, sent });
    }
    return json({ id, links });
  }

  const { id, token } = body;
  if (!/^[0-9a-f-]{36}$/.test(id || '')) return fail('Link inválido.', 404);
  const env = await store.get(`${id}/doc`, { type: 'json' });
  if (!env) return fail('Documento não encontrado.', 404);

  if (body.action === 'status') {
    if (body.password !== SEND_PASSWORD) return fail('Senha de envio incorreta.', 401);
    return json({ signatures: await signatures(store, id, env) });
  }

  const i = env.signers.findIndex(s => s.token === token);
  if (i < 0) return fail('Link inválido.', 404);

  if (body.action === 'open') {
    const sig = await store.get(`${id}/sig-${i}`, { type: 'json' });
    return json({ name: env.name, signer: env.signers[i].name, signed: !!sig, fileData: env.fileData, fields: env.fields.filter(f => f.signer === i) });
  }

  if (body.action === 'sign') {
    const { image, consent } = body;
    if (!consent || typeof image !== 'string' || !image.startsWith('data:image/png;base64,') || image.length > 400000) return fail('Assinatura inválida.');
    const { modified } = await store.setJSON(`${id}/sig-${i}`, { image, at: new Date().toISOString(), ip: context.ip, agent: req.headers.get('user-agent') }, { onlyIfNew: true });
    if (!modified) return fail('Este documento já foi assinado por você.', 409);
    const sigs = await signatures(store, id, env);
    if (sigs.every(Boolean)) {
      try {
        await mail({ to: [...env.signers.map(s => s.email), GMAIL_USER], subject: `Documento assinado: ${env.name}`,
          text: 'Todas as pessoas assinaram. A cópia final vai em anexo.',
          attachments: [{ filename: env.name, content: await stamp(env, sigs), contentType: 'application/pdf' }] });
      } catch (e) { console.error(e); }
    }
    return json({ message: 'Assinado!' });
  }
  return fail('Ação desconhecida.');
};
