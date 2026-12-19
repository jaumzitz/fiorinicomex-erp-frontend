# Segurança: autenticação, autorização e comunicação (Fase 2)

Diretrizes para o início do back-end. Complementa
[05-implantacao-aws.md](05-implantacao-aws.md), que já fixa **o quê** (Cognito,
link assinado, S3 privado, filtragem no código). Este documento fixa **como**
e aponta lacunas. Status: **proposta (2026-12-19)**. Os itens marcados
**[DECIDIR]** precisam de confirmação do usuário.

## 1. Atores e níveis de acesso

| Ator | Autenticação | Escopo | Escrita |
|---|---|---|---|
| **Operador/admin** (Fiorini) | Cognito pool *interno* + MFA | Tudo | Sim |
| **Desenvolvedor** | Cognito pool *interno* + MFA, grupo próprio | Tudo, inclusive produção (decidido 2026-12-19) | Sim |
| **Cliente (conta do portal)** | Cognito pool *portal* (e-mail + senha) | PIs da sua `empresa_id`, só campos de portal | Não |
| **Visitante por link** | JWT `{processoId, ver}` | Um único PI, só campos de portal | Não |
| **Sistema** (Lambdas, CDK) | IAM | Menor privilégio por função | n/a |

### 1.1 Papéis internos (decidido 2026-12-19)

Hoje `Usuario` (`src/types/domain.ts`) não tem papel. Grupos do Cognito
`admin` e `desenvolvedor`, lidos da claim `cognito:groups`.

- `admin`: tudo, inclusive gestão de usuários e preferências.
- `desenvolvedor`: **pode acessar dados de produção**. Como o acesso é amplo,
  as compensações são: MFA obrigatório, **toda ação do desenvolvedor entra na
  auditoria** (seção 7) com o grupo registrado, e acesso direto ao banco/AWS
  só por SSO com menor privilégio, nunca por chave de longa duração.
- Não criar mais papéis até haver necessidade. O sistema tem uma pessoa só.

Regra de ouro: **autorização é sempre decidida na API**. Guardas de rota no
React (`/admin/*`, esconder botões) são só UX, nunca controle de acesso.

## 2. Autenticação

### 2.1 Pool interno
- Criação de usuários **só por admin** (`AdminCreateUser`). Auto-cadastro
  desligado.
- **MFA obrigatório (TOTP)**. SMS não, por causa de SIM swap.
- Política de senha: mínimo 12 caracteres, sem expiração periódica forçada
  (NIST 800-63B), bloqueio por tentativas (padrão do Cognito).
- Recuperação de conta: fluxo de e-mail do Cognito. Documentar o plano de
  *break-glass* (o que fazer se o único admin perder o TOTP).

### 2.2 Pool do portal
- **Sem auto-cadastro.** A Fiorini convida os contatos da empresa
  (`AdminCreateUser`) e cria a linha em `portal_usuarios` (`cognito_sub`,
  `empresa_id`). Auto-cadastro deixaria qualquer pessoa pedir uma conta.
- `PreventUserExistenceErrors` ligado (evita enumeração de e-mails).
- **MFA obrigatório** (decidido 2026-12-19), porque o portal expõe dados
  bancários no estágio "Pagamento Disponível". Cadastro do autenticador (TOTP)
  é forçado no primeiro login. MFA por e-mail do Cognito existe, mas depende
  do plano de recursos do User Pool (tier) e tem custo: confirmar na hora de
  implementar. Fornecer códigos de recuperação/redefinição de MFA via admin.
- Desativar conta = `portal_usuarios.ativo = false` **e** `AdminDisableUser`.
  A API checa `ativo` a cada request, porque o token vale até expirar.

### 2.3 Tokens e fluxo no SPA
- **Authorization Code + PKCE** (Hosted UI ou biblioteca oficial). Nunca fluxo
  implícito, nunca `USER_PASSWORD_AUTH` direto sem necessidade.
- Access token curto (**15 a 60 min**), refresh token com validade moderada
  (ex.: 7 dias no interno, 30 no portal), com rotação ligada.
- SPA sem BFF não consegue cookie `httpOnly`. Então o risco de XSS é o que
  protege os tokens: **CSP restritiva** (seção 5) e nada de
  `dangerouslySetInnerHTML` com dado de usuário. Hoje não há uso disso no
  código; manter.
- CLAUDE.md diz que dados de negócio não vão para `localStorage`. **Tokens
  também não devem ir para lá se der.** Preferir memória + armazenamento da
  biblioteca de auth. Sem silêncio: documentar a escolha final na
  implementação.
- Logout: revogar o refresh token (`RevokeToken`) e limpar o estado.

### 2.4 Link assinado por PI
O desenho de 05 está bom. Endurecimentos necessários:

1. **O link carrega bearer secret.** Quem tem a URL vê o PI. Por isso:
   - Colocar o token no **fragmento** (`/p/…#t=<jwt>`), que não vai em logs
     de servidor nem em `Referer`. O front lê e envia no header
     `Authorization`.
   - `Referrer-Policy: no-referrer` e `Cache-Control: no-store` nas páginas
     e respostas.
2. **Segundo fator por OTP de e-mail (decidido 2026-12-19).** O link sozinho
   **não** dá acesso aos dados; ele só abre a etapa de verificação. Fluxo:
   1. O front abre `/p/…#t=<jwt>`; a API valida o JWT (seção acima) e devolve
      **somente os e-mails dos contatos ativos da empresa, mascarados**
      (ex.: `j***@fiorini.com.br`, mantendo 1 caractere e o domínio). Nunca o
      e-mail inteiro, e nada mais do PI antes da verificação.
   2. O usuário escolhe um e-mail. O front envia o **índice/id do contato**,
      não digita o endereço. Assim ninguém consegue mandar o código para um
      endereço arbitrário.
   3. A API gera código de **6 dígitos** (CSPRNG), guarda **só o hash**
      (HMAC) com `processo_id`, `contato_id`, expiração de **5 min** (padrão,
      configurável, ver 2.5),
      contador de tentativas e `usado_em`, e envia por e-mail.
   4. Confirmado o código, a API emite uma **sessão** de **4 h** (padrão,
      configurável), **duração absoluta** (não renova sozinha; ao expirar,
      novo OTP), escopada àquele PI. É esse token de sessão,
      e não o JWT do link, que libera a leitura.
   - Limites: **5 tentativas** por código (depois invalida); novo envio com
     intervalo mínimo de **60 s** e teto de **5 envios/hora por PI** e por
     contato (evita e-mail bombing e força bruta); resposta de erro idêntica
     para código errado/expirado/usado; código de uso único.
   - Contatos sem e-mail ou todos inativos: o link fica inutilizável e o admin
     é avisado na UI. Empresa/contato inativo invalida OTP em andamento.
   - Mascarar não é segredo absoluto: o JWT do link continua sendo credencial
     e quem o possui vê os e-mails mascarados. Aceitável. O valor sensível
     (dados bancários, QR) só aparece **após** o OTP.
   - Este fluxo **traz o envio de e-mail para dentro do escopo da Fase 2**
     (era pendência). Para e-mail transacional recomendo **Amazon SES** com
     SPF/DKIM/DMARC, em vez de Google Workspace SMTP (limites, suspensão de
     conta e menos observabilidade). **[DECIDIR]** na hora de implementar.
   - Dado novo no banco: tabela `link_otp` (id, processo_id, contato_id,
     codigo_hash, expira_em, tentativas, usado_em, criado_em) e limpeza das
     linhas expiradas (job ou TTL). Passa ao `especialista-banco`.
3. **Assinatura**: algoritmo assimétrico (ES256) ou HMAC-SHA256 com chave de
   256 bits em Secrets Manager, com `kid` para rotação. Verificar `alg`
   explicitamente (rejeitar `none` e troca de algoritmo), `iss`, `aud` e `exp`.
4. **Sem cache do authorizer** (TTL 0, ou no máximo 30 a 60 s). A revogação por
   `link_token_version` e a expiração por `data_encerramento` precisam valer
   na hora.
5. Checar a cada request: `ver == link_token_version`, status do PI, expiração
   (30 dias após encerramento/cancelamento) **e empresa ativa**.
6. Rota de leitura única e separada. O JWT de link **nunca** serve em rota
   interna nem em rota de conta.
7. Registrar acessos por link (PI, hora, IP truncado) para o admin ver quando
   um link foi aberto.

### 2.5 Parâmetros configuráveis (decidido 2026-12-19)

Tela **Administração → Segurança e autenticação** (`/admin/seguranca`, rota
irmã listada em `SECOES_ADMIN`, ver CLAUDE.md). Acesso só do grupo `admin`
(e `desenvolvedor`). Persistência numa tabela singleton
`configuracao_seguranca` (mesmo padrão de `empresa_config`), **não** em
`localStorage`: é política de sistema, não preferência de interface.

| Parâmetro | Padrão | Limites (validados no servidor) |
|---|---|---|
| Validade do OTP | 5 min | 1 a 30 min |
| Duração da sessão do link (absoluta) | 4 h | 15 min a 12 h |
| Tentativas por código | 5 | 3 a 10 |
| Intervalo mínimo entre envios | 60 s | 30 s a 10 min |
| Envios de OTP por hora, por PI e por contato | 5 | 1 a 20 |
| Validade do link após encerramento/cancelamento do PI | 30 dias | 1 a 365 dias |

Regras:
- **A UI nunca é a barreira.** A API valida cada valor contra os limites
  acima (fixos no código, não editáveis) e rejeita o resto. Sem os limites,
  um valor errado na tela (OTP de 30 dias, tentativas ilimitadas) anularia
  a proteção.
- OTP de 5 min (decidido 2026-12-19, depois de ter sido 1 h): janela curta de
  interceptação. O teto máximo configurável é 30 min, para ninguém reabrir
  a janela longa por engano. Tentativas por código e envios por hora têm piso
  e teto próprios contra força bruta e e-mail bombing.
- Toda alteração entra na **auditoria** (quem, valor anterior e novo).
- Os authorizers/handlers leem a configuração com cache curto (até 60 s),
  para a mudança valer logo sem consulta ao banco a cada request.
- **Não configuráveis na tela** (ficam na infra, via CDK, e mudam com deploy):
  MFA obrigatório dos pools, tempo de vida dos tokens do Cognito, política
  de senha, CORS. Mexer nisso por tela exigiria dar à aplicação permissão
  de alterar o Cognito, o que amplia demais o IAM.
- Já existe `PreferenciasContext` (`/admin/preferencias`) para comportamento
  do front-end. Segurança fica em seção própria porque tem outro risco e
  outra trilha de auditoria. Na Fase 1 a tela pode existir com dados mockados.

## 3. Autorização na API

- **Dois conjuntos de rotas, dois authorizers**: `/interno/*` (JWT authorizer
  do pool interno) e `/portal/*` (pool do portal). A rota de link tem o Lambda
  authorizer próprio. Um token de um pool nunca é aceito em outro (checar
  `iss`, `aud`/`client_id` e `token_use`).
- **Papel e empresa vêm só do token + banco, nunca do corpo ou da query.** O
  `empresa_id` do portal sai de `portal_usuarios` (via `cognito_sub`), e o
  cliente nunca informa `clienteId`.
- **Risco principal: IDOR/BOLA**, porque a decisão é "sem RLS, filtro no
  código". Mitigações obrigatórias:
  - Todo acesso do portal passa por um módulo único (`buscarProcessosDoCliente`
    e equivalentes). **Proibido SQL solto em handler do portal.**
  - Acesso a recurso por id (`/portal/processos/:id`) retorna **404** (não 403)
    quando o PI não é da empresa, para não confirmar existência.
  - Testes automatizados de isolamento entre empresas (o projeto não tem
    testes hoje; esta área deve ser a primeira a ter).
- **Defesa em profundidade no banco** (sem abrir mão da decisão de não usar
  RLS): handlers do portal usam **outro secret/usuário do banco**, somente
  leitura e só em **views** com as colunas de portal. Assim, um bug de filtro
  não expõe campos internos, e uma injeção no portal não escreve.
- **Allowlist de resposta (DTO do portal)**: o portal nunca devolve a entidade
  `ProcessoImportacao` inteira. Monta-se um tipo próprio com os campos
  permitidos. Filtrar `visivelNoPortal` de comentários e anexos **no servidor**
  (padrão é oculto). Campos internos (honorários, margens, comentários
  privados, `Usuario`) nunca saem.
- **Validação de entrada** em toda rota (schema, ex. Zod): tipos, tamanhos,
  enums de `domain.ts`. Consultas **sempre parametrizadas** (Data API aceita
  parâmetros); nunca concatenar string em SQL.
- **Mass assignment**: handlers de escrita aceitam lista explícita de campos.
  `id`, `ativo`, `criado_em`, `link_token_version` nunca vêm do cliente.
- Número do PI e IDs são gerados no client hoje (CLAUDE.md). Com banco, o
  servidor gera e ignora o que vier do cliente.

## 4. Protocolos e comunicação

- **TLS 1.2+ em tudo** (Amplify, API Gateway e S3 já impõem; `enforceSSL` do
  bucket já está ligado). HSTS com `includeSubDomains`.
- **CORS da API**: lista explícita das origens (app interno e portal), sem
  `*`, sem credenciais desnecessárias. O bucket hoje tem `allowedHeaders: ['*']`
  e só localhost; restringir headers e preencher origens reais quando o
  Amplify existir.
- **Domínios separados** para ERP interno e portal (já são dois apps Amplify),
  para isolar cookies, CSP e CORS.
- **Throttling**: limites por rota no API Gateway, bem mais baixos para a rota
  de link e para o login. **Atenção:** o AWS WAF **não** associa a HTTP API
  diretamente. Para rate limit por IP, as opções são CloudFront + WAF na
  frente da API, ou REST API. **Recomendação inicial (a confirmar):** só
  throttling do API Gateway **mais** os limites de aplicação do OTP (2.4), sem
  WAF. Reavaliar se aparecer tráfego anômalo. Os custos abaixo **não** foram
  calculados por número de usuários: são os preços de lista do WAF (web ACL
  ~US$ 5/mês, ~US$ 1/mês por regra/grupo de regras, ~US$ 0,60 por milhão de
  requisições) com uma configuração mínima de 3 a 5 regras. Com poucos
  usuários o custo é praticamente **fixo**; o volume pesa pouco.

  | Opção | Proteção | Custo aprox.* | Esforço |
  |---|---|---|---|
  | A. HTTP API + throttling + limites do OTP | Limite global/por rota, sem filtro por IP | ~0 | Baixo |
  | B. CloudFront + WAF na frente da HTTP API | Rate limit por IP, regras gerenciadas (SQLi, bots comuns), bloqueio por país | ~US$ 8 a 15/mês fixos + por requisição | Médio |
  | C. Trocar para REST API + WAF | Igual a B | REST API é mais cara por requisição, mais WAF | Médio |

  \*Valores aproximados, conferir a tabela de preços atual da AWS.
- **Erros**: mensagens genéricas ao cliente, detalhe só no log. Sem stack trace
  na resposta.
- **Upload/download via presigned URL** (regras em 6).
- **E-mail** (fora de escopo agora): quando vier, SPF/DKIM/DMARC no domínio e
  links de e-mail sem credenciais embutidas.

## 5. Front-end (Amplify Hosting)

Configurar headers via `customHttp.yml`:

- `Content-Security-Policy`: `default-src 'self'`; `connect-src` só com a API,
  Cognito e o bucket; `frame-ancestors 'none'`; `object-src 'none'`. Sem
  `unsafe-inline` em script.
- `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer` (portal) / `strict-origin-when-cross-origin`
  (interno), `Permissions-Policy` mínimo.
- Variáveis `VITE_*` são **públicas** no bundle. Só IDs de pool/client e URL da
  API. Nenhum segredo.
- Dependências: `npm audit` no CI e Dependabot/Renovate. O front tem pouca
  superfície (React, Radix, lucide), o que ajuda.
- Rotas protegidas e sessão expirada: redirecionar ao login ao receber 401 e
  limpar o estado de negócio em memória (hoje os Contexts guardam tudo).

## 6. Dados e arquivos (S3, banco, LGPD)

**S3 (anexos)** — além do que o 05 e `storage-stack.ts` já fazem:
- **Chave gerada no servidor** (`anexo_id` uuid). O `nome_arquivo` do usuário é
  sanitizado (sem `/`, `..`, caracteres de controle) e guardado também no banco.
  Não confiar no nome do arquivo para nada.
- URL de **upload**: validade de 1 a 5 min, método PUT fixo, `Content-Type`
  e `Content-Length` limitados (condições assinadas), allowlist de tipos
  (PDF, imagens, planilhas, XML). Máximo por arquivo definido.
- URL de **download**: validade de 1 a 5 min, gerada **após** checar acesso
  ao PI (e `visivelNoPortal` no portal). Forçar
  `ResponseContentDisposition: attachment` para tipos não-imagem.
- **Malware**: avaliar GuardDuty Malware Protection for S3 (anexos vêm de
  terceiros e são abertos pelo operador).
- Logo/ícone: só imagem raster/SVG sanitizado (SVG pode carregar script).
  Preferir PNG/JPG/WebP. Rejeitar SVG, a menos que sanitizado.
- Logs de acesso do bucket e CloudTrail data events para o prefixo `anexos/`.

**Banco / segredos**
- Credenciais só no Secrets Manager (já é o desenho do Aurora). Uma role IAM
  por Lambda com acesso a **apenas** o secret e as ações de Data API que ela
  precisa. Nada de `*`.
- Criptografia em repouso (Aurora e S3) e em trânsito. Considerar CMK do KMS
  só se surgir exigência. A chave gerenciada pela AWS serve ao porte atual.
- Backups automáticos do Aurora e `deletion protection` ligado; testar a
  restauração uma vez.

**LGPD** — o sistema guarda pessoa física (contatos, e-mails, nomes) e dados
bancários de empresa.
- Base legal e finalidade: execução de contrato/serviço aduaneiro. Registrar
  isso.
- *Soft delete* (`ativo`) é a regra do projeto, mas **não atende pedido de
  eliminação** de titular. Prever rotina de anonimização de `contatos`,
  `portal_usuarios` e `comentarios` quando solicitado.
- **Retenção: 5 anos (inicial, decidido 2026-12-19)**, contados a partir de
  `data_encerramento` (ou do cancelamento) do PI, para PI, anexos, numerários e
  auditoria. Após isso: anonimizar/excluir dados pessoais e remover anexos
  (lifecycle por tag `retencao_ate` no S3, ou job que expira por PI). Hoje só
  versões antigas expiram em 90 dias, correto. Confirmar com contador/jurídico
  o prazo mínimo exigido, pois pode ser maior. OTPs expirados e logs de acesso
  por link têm retenção bem menor (ex.: 90 dias).
- Não colocar dados pessoais em logs de aplicação (mascarar e-mail, CNPJ
  completo só quando necessário).

## 7. Auditoria e monitoramento

- `Comentario.autor` hoje é texto livre. Com auth real vira `usuario_id`
  (migração com o `especialista-banco`).
- Tabela de **auditoria** append-only (quem, o quê, quando, entidade) para
  escritas sensíveis: status do PI, numerário/valores, dados bancários,
  geração/revogação de link, gestão de usuários e visibilidade no portal.
- **CloudTrail** ligado na conta. Logs estruturados do Lambda em CloudWatch
  com retenção definida (ex.: 90 dias), sem token nem senha.
- Alarmes simples (SNS para o e-mail do admin): picos de 401/403, falhas de
  login, muitos acessos de link, uso do usuário root, mudança de IAM.
- Conta AWS: MFA no root, sem chaves de acesso do root, usuário de
  deploy/SSO com menor privilégio, orçamento com alerta.

## 8. Mudanças necessárias por área

| Área | O que fazer |
|---|---|
| **especialista-aws** | `AuthStack` (dois pools, grupos, MFA, clients PKCE, sem self-signup), authorizers, roles IAM mínimas, secrets, headers do Amplify, CORS restrito, alarmes, decisão WAF |
| **especialista-banco** | `configuracao_seguranca` (singleton, 2.5), `link_otp`, `usuarios.cognito_sub` e papel; `comentarios.usuario_id`; tabela `auditoria`; views de portal e usuário de banco somente leitura; `link_token_version` (já previsto); colunas de anexo (nome original, tamanho, tipo) |
| **desenvolvedor** | Módulo `buscarProcessosDoCliente`, DTOs do portal, validação com schema, cliente de API com tratamento de 401, `AuthContext` (sem rota protegida só visual), fluxo de link por fragmento |
| **ui** | `/login` real, tela de MFA, gestão de usuários/convites, tela "gerar/revogar link" com aviso de que o link dá acesso, estados de sessão expirada |

### Status em 2026-12-19

Feito: migração `20261219000000_seguranca_auth_auditoria.sql` (não executada
em Postgres ainda), `infra/lib/auth-stack.ts` (só `cdk synth`), tipos e
Context de `ConfiguracaoSeguranca` e a tela mock `/admin/seguranca`.

Falta: role de **escrita** para o fluxo do OTP (`netuno_portal_leitura` só
lê), job da `limpar_link_efemeros()`, expurgo da auditoria após 5 anos,
stack do SES e domínio verificado, plano de break-glass do TOTP, domínio real
do Hosted UI (hoje placeholder), conferir callbacks/CORS com as rotas do
front, authorizers e API, `buscarProcessosDoCliente` e DTOs do portal,
`AuthContext`, fluxo do link por fragmento, login/MFA reais e convites.

## 9. Decisões pendentes

Decididas em 2026-12-19: desenvolvedor com acesso a produção (1.1); link com
OTP por e-mail mascarado (2.4); MFA obrigatório no portal (2.2); retenção de
5 anos (6).

Fechadas em 2026-12-19 com as recomendações: **sem WAF/CloudFront no início**
(4), **Amazon SES** para o e-mail do OTP (2.4) e **TOTP** no MFA do portal
(2.2).

Em aberto:
1. Confirmar o prazo legal mínimo de retenção com contador/jurídico (6).

## 10. Fora de escopo agora

Mantido do CLAUDE.md: autenticação real no front, upload real, PDF, e-mail e
portal só entram quando o usuário pedir. Este documento é planejamento, **não
implementa nada**.
