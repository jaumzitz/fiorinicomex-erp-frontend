# CLAUDE.md

Orientações para agentes trabalhando neste repositório.

## O que é

**Netuno ERP** (codinome provisório do software) — front-end de um ERP de
processos de importação para a **Fiorini Comex**, despachante aduaneira
operada por uma pessoa só. Entidade central: o **PI (Processo de
Importação)**.

**O front está ligado à API** (desde 2026-12-29): login com TOTP e dados no
PostgreSQL, pelo back-end em `../fiorinicomex-erp-backend`. Não há modo mock:
para usar o app é preciso o back-end rodando. Implantação decidida: **VPS
Hostinger** (API Node + PostgreSQL); a AWS foi descartada por custo e a opção
**local** foi avaliada e abandonada em 2026-12-22.

## Comandos

```bash
npm run dev                # Vite em http://localhost:5173, /api vai para :3000
npx tsc -b --noEmit        # type-check (mais rápido que o build)
npm run lint               # oxlint
npm run build              # tsc -b && vite build
```

Não há testes automatizados. Verificação padrão: type-check + lint + abrir a
tela no navegador.

## Documentação

`docs/` é a fonte de verdade sobre domínio e arquitetura — leia antes de
mexer em modelo de dados ou criar telas:

- `docs/01-dominio-negocio.md` — glossário (PI, DI, DUIMP, numerário, LPCO...) e fluxos
- `docs/02-frontend.md` — arquitetura, rotas, padrões de UI, lacunas conhecidas
- `docs/03-modelo-dominio.md` — entidades e campos, espelhando `src/types/domain.ts`
- `docs/04-schema-banco.md` — schema Postgres proposto (+ `db/migrations/`)
- `docs/06-seguranca.md` — autenticação, autorização, protocolos e LGPD (proposta)
- `docs/07-contrato-api.md` — proposta do contrato REST (`/interno`, `/portal`, `/link`), em revisão
- `docs/08-implantacao-vps.md` — implantação no VPS Hostinger
- `fiorini-comex-contexto.md` — requisitos originais do cliente

O **back-end** fica em repositório separado (`../fiorinicomex-erp-backend`),
que passa a ser a fonte de verdade de schema, contrato, segurança e
implantação. As cópias aqui (`db/`, `docs/04`, `06`, `07`, `08`) estão
congeladas: não as edite.

**Mantenha esses documentos em dia.** Mudou o modelo de domínio? Atualize
`03` aqui e o schema no repositório do back-end.

## Convenções

- **Domínio em português**: tipos, campos, funções e variáveis de negócio são
  em português (`processos`, `numerario`, `visivelNoPortal`, `atualizarProcesso`).
  `camelCase` no front, `snake_case` no banco. Não traduza para inglês.
- `src/types/domain.ts` é a **única fonte de verdade** do modelo. Enums são
  arrays `as const` + um `Record` de labels ao lado.
- Datas são strings `YYYY-MM-DD` (`src/lib/date.ts`), exibidas como `dd/mm/aaaa`;
  `criadoEm`, `atualizadoEm` e `enviadoEm` são instantes ISO do servidor.
- Estilo: Tailwind v4 com utilities; use `cn()` (`src/lib/utils.ts`) para
  compor classes condicionais. Primitivas de UI em `src/components/ui/` são
  shadcn/ui escritas à mão — **não rode o CLI do shadcn** (dá `EPERM` no
  Windows/OneDrive); copie e adapte o componente à mão.
- Breakpoint de "desktop" no projeto é **1024px** (`lg`), inclusive no hook
  `useMediaQuery('(min-width: 1024px)')`. Abaixo disso, layout mobile.
- Preferências de interface (colunas visíveis, modo de visualização, largura
  do drawer) vão para `localStorage` com prefixo `fiorini-comex:`. Dados de
  negócio **nunca** vão para `localStorage`.
- **Soft delete via `ativo`** é o padrão para empresas, contatos, comentários,
  usuários e catálogo de tributos. Exceções (exclusão real): produtos, anexos
  e itens de tributo. Exclusões destrutivas com consequência passam por
  `Dialog` de confirmação com botão `variant="destructive"`.
- Telas de configuração ficam sob `/admin/*` como rotas **irmãs** (sem
  `<Outlet/>` aninhado), listadas no hub `src/routes/Admin.tsx`
  (`SECOES_ADMIN`) e conectadas por `Breadcrumb`
  (`src/components/layout/Breadcrumb.tsx`, via a prop `breadcrumb` de
  `PageHeader`) mais um botão de voltar (prop `voltarTo` do `PageHeader`).
  Nova seção de admin = nova rota irmã, não uma sub-rota aninhada.
- **Preferências de sistema** (`/admin/preferencias`, `PreferenciasContext`)
  são distintas de **preferências de interface** (`localStorage`): a
  primeira é comportamento compartilhado do front-end (ex.: separador do
  número do PI), a segunda é conveniência client-side por navegador.
- Português do Brasil em toda a UI e nas mensagens ao usuário.

## Armadilhas conhecidas

- **O `<main>` é quem rola**, não a página: `AppLayout` é uma casca
  `h-svh overflow-hidden` com a sidebar fora da área rolável. Não assuma
  scroll de documento ao criar telas.
- **Sessão: `AuthContext` fica no topo, sessão em cookie `httpOnly`.** O
  `AuthProvider` (`src/store/AuthContext.tsx`, hook `useAuth()`) delega a um
  `ProvedorAutenticacao` (`src/lib/auth/provedor-api.ts`). O front não tem
  token; nada de sessão, senha ou segredo TOTP em `localStorage`, URL ou log. Os
  providers de negócio (`App.tsx`) levam `key={idSessao}`: `sair()` os remonta e
  descarta o estado em memória. Guardas de rota (`RotaProtegida`) são só UX; a
  autorização real é da API.
- **Chamadas à API passam por `src/lib/api/cliente.ts`** (`api.get/post/...`):
  base `/api` com cookie, 401 em rota interna dispara `sair()`, sem retry, sem
  log de corpo/token.
- **Escritas dos Contexts passam por `gravar()`** (`src/lib/api/gravacao.ts`):
  fila por entidade, sem valor otimista, falha visível. Campo de texto usa
  `InputSalvavel`/`useRascunho` (grava ao sair, não a cada tecla). Num `PATCH`,
  `null` limpa e ausente mantém.
- **Lookup de empresa/cliente**: use `useBuscarEmpresa()`
  (`EmpresasCadastradasContext`), que lê o estado vivo. Funções puras que
  precisam resolver empresa (`colunas.ts`, `countByCliente`) recebem o
  `buscarEmpresa` como parâmetro.
- **Radix escuta Escape em `document`, fase de captura**: `stopPropagation`
  num campo aninhado não impede o Sheet/Dialog de fechar. Use
  `onEscapeKeyDown` + `preventDefault()` no `SheetContent`/`DialogContent`
  (já feito no drawer do PI).
- **Arraste com Pointer Events**: guarde o "está arrastando" em `useRef`, não
  em `useState` (o primeiro `pointermove` pode ler estado velho), e envolva
  `setPointerCapture`/`releasePointerCapture` em `try/catch` — eles lançam
  `InvalidPointerId` e a exceção aborta o arraste em silêncio.
- **IDs e número do PI vêm do servidor**: use o que a API devolve.
- **Número do PI: armazenamento ≠ exibição.** `processo.numero` é sempre
  `"PI-{n}"`; o separador configurável em `/admin/preferencias` só formata
  na hora de exibir (`useFormatarNumeroPi()`) e de buscar
  (`normalizarNumeroPi()`, em `src/lib/numero-pi.ts`). Nunca gere nem
  compare `numero` já "achatado".
- **Nenhuma primitiva em `src/components/ui/` usa `forwardRef`** (nem
  `TableRow`, nem `Card`). Não dá pra fazer `<ContextMenuTrigger asChild>`
  em cada linha/card individual — envolva o container inteiro uma vez só e
  descubra o item clicado com `closest('[data-*]')` (ver
  `ProcessosTable.tsx`/`ProcessosCards.tsx`).
- **O item selecionado de uma lista pode/deve virar URL, não `useState`**,
  quando precisar ser linkável (ctrl+clique, "abrir em nova aba", menu de
  contexto). Ver `?pi=<número>` em `ProcessosImportacao.tsx`
  (`useSearchParams`) — mesma rota o tempo todo, sem remount.

## Fora de escopo por enquanto

Geração do numerário em PDF, envio de e-mail (exceção na Fase 2: convite,
recuperação de senha e OTP do link do PI) e o portal do cliente. As pendências
estão em `docs/02-frontend.md`.
