# SignFlow

Aplicativo web de gestão de solicitações de assinatura eletrônica, com interface dark, preparado para GitHub e Netlify.

## O que já está implementado
- Dashboard com indicadores e documentos recentes.
- Criação de solicitação com upload de PDF e participantes.
- Pesquisa de documentos e visualização de status.
- Assinatura digitada ou desenhada em canvas.
- Download do PDF com registro textual da assinatura.
- Layout responsivo.
- Persistência local no navegador para demonstração.
- Esquema SQL inicial e políticas RLS para Supabase.

## Rodar localmente
Requer Node.js 20 ou superior.

```bash
npm install
npm run dev
```

## Publicar no GitHub e Netlify
1. Crie um repositório no GitHub e envie os arquivos deste projeto.
2. No Netlify, selecione **Add new site → Import an existing project**.
3. Conecte o GitHub e escolha o repositório.
4. Build command: `npm run build`
5. Publish directory: `dist`
6. Faça o deploy.

O arquivo `netlify.toml` já contém as configurações de build e redirecionamento SPA.

## Supabase (configuração opcional; recursos de nuvem ainda não implementados)
1. Crie um projeto no Supabase.
2. Abra SQL Editor e execute `supabase/schema.sql`.
3. Em Project Settings → API, copie Project URL e anon/public key.
4. Configure no Netlify → Site configuration → Environment variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Faça novo deploy.

**Importante:** esta versão inicial usa `localStorage` para o fluxo demonstrativo. O cliente Supabase é inicializado quando as variáveis de ambiente existem e o esquema SQL inicial está incluído. Entretanto, autenticação, upload privado, envio de convites por e-mail, links individuais de assinatura e sincronização multiusuário ainda não estão implementados. O app atual continua usando localStorage para os dados de demonstração. Não coloque a `service_role` key no frontend.

## Limites jurídicos e de segurança
A assinatura desenhada/digitada nesta versão é uma demonstração de assinatura eletrônica simples. O app não verifica identidade, não gera certificado ICP-Brasil, não oferece carimbo do tempo confiável nem trilha de auditoria inviolável. O texto inserido no PDF não equivale a um certificado digital ou a uma prova técnica completa de autoria. Para produção, implemente autenticação forte, consentimento, evidências (data/hora UTC, IP quando permitido, user-agent, hash do documento, eventos imutáveis), links seguros com expiração, e-mail transacional, controles de acesso, backups e revisão jurídica/LGPD.

## Correção de tipagem do Vite

O arquivo `src/vite-env.d.ts` declara os tipos de ambiente do Vite, permitindo que o TypeScript reconheça `import.meta.env` em `src/lib/supabase.ts`.
