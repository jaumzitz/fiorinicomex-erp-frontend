# CLAUDE.md

Orientações para agentes trabalhando neste repositório.

## O que é

**Netuno ERP** (codinome provisório do software) — front-end de um ERP de
processos de importação para a **Fiorini Comex**, despachante aduaneira
operada por uma pessoa só. Entidade central: o **PI (Processo de
Importação)**.

**Fase 1: front-end sobre dados mockados.** Não existe back-end nem banco, e a
autenticação é um **mock** (sessão e rotas protegidas funcionam, mas o
provedor ignora a senha). Todo o estado vive em React Context inicializado por
`src/data/mock-data.ts`, e um reload descarta as alterações. A Fase 2 ainda
não começou. Decidido em 2026-12-22: começar **local**, num único Windows,
com um programa Node + SQLite (sem Docker), ver `docs/09-implantacao-local.md`.
O VPS (`docs/08`) fica adiado e a AWS foi descartada. Princípios de segurança em
`docs/06-seguranca.md`; parâmetros em `/admin/seguranca` (mock na Fase 1).

## Comandos

```bash
npm run dev                # Vite em http://localhost:5173
npx tsc -b --noEmit        # type-check (mais rápido que o build)
npm run lint               # oxlint
npm run build              # tsc -b && vite build
npm run build:local        # front sem login, para o programa local (server/)
# em server/: npm run dev | build | start | backup | restaurar | typecheck
```

Não há testes automatizados. Verificação padrão: type-check + lint + abrir a
tela no navegador.

## Documentação

`docs/` é a fonte de verdade sobre domínio e arquitetura — leia antes de
mexer em modelo de dados ou criar telas:

- `docs/01-dominio-negocio.md` — glossário (PI, DI, DUIMP, numerário, LPCO...) e fluxos
- `docs/02-frontend.md` — arquitetura, rotas, padrões de UI, lacunas conhecidas
- `docs/03-modelo-dominio.md` — entidades e campos, espelhando `src/types/domain.ts`
- `docs/04-schema-banco.md` — schema SQLite (+ `db/migrations/`)
- `docs/06-seguranca.md` — autenticação, autorização, protocolos e LGPD (proposta)
- `docs/07-contrato-api.md` — proposta do contrato REST (`/interno`, `/portal`, `/link`), em revisão
- `docs/08-implantacao-vps.md` — VPS Hostinger (adiado)
- `docs/09-implantacao-local.md` — implantação atual: local no Windows (Node + SQLite)
- `fiorini-comex-contexto.md` — requisitos originais do cliente

**Mantenha esses documentos em dia.** Mudou o modelo de domínio? Atualize
`03`, `04` e a migração SQL na mesma leva.

## Convenções

- **Domínio em português**: tipos, campos, funções e variáveis de negócio são
  em português (`processos`, `numerario`, `visivelNoPortal`, `atualizarProcesso`).
  `camelCase` no front, `snake_case` no banco. Não traduza para inglês.
- `src/types/domain.ts` é a **única fonte de verdade** do modelo. Enums são
  arrays `as const` + um `Record` de labels ao lado.
- Datas são strings `YYYY-MM-DD` (`src/lib/date.ts`), exibidas como `dd/mm/aaaa`.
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

- **`npm run build` sobrescreve o `dist/` do programa local** com a versão que
  pede login; rode `npm run build:local` depois. No PowerShell o npm engole
  opções após `--` (ex.: `--dev`), e `backup`/`restaurar` agem nos dados reais.
- **O `<main>` é quem rola**, não a página: `AppLayout` é uma casca
  `h-svh overflow-hidden` com a sidebar fora da área rolável. Não assuma
  scroll de documento ao criar telas.
- **Sessão: `AuthContext` fica no topo, sessão em cookie `httpOnly`.** O
  `AuthProvider` (`src/store/AuthContext.tsx`, hook `useAuth()`) delega a um
  `ProvedorAutenticacao` (`src/lib/auth/`): `api` (padrão em produção; a API
  ainda não existe) ou `mock`, que aceita qualquer senha (padrão em dev, abre
  autenticado; `VITE_AUTH_MODE=mock-login` inicia anônimo, ver
  `.env.example`). O front não tem token; nada de sessão, senha ou segredo TOTP
  em `localStorage`, URL ou log. Os providers de negócio (`App.tsx`)
  levam `key={idSessao}`: `sair()` os remonta e descarta o estado em memória.
  Guardas de rota (`RotaProtegida`) são só UX; a autorização real é da API.
- **Chamadas à API passam por `src/lib/api/cliente.ts`** (`api.get/post/...`):
  base `/api` com cookie, 401 em rota interna dispara `sair()`, sem retry, sem
  log de corpo/token. Ainda não é usado pelos Contexts.
- **Lookup de empresa/cliente**: use `useBuscarEmpresa()`
  (`EmpresasCadastradasContext`), que lê o estado vivo. Funções puras que
  precisam resolver empresa (`colunas.ts`, `countByCliente`) recebem o
  `buscarEmpresa` como parâmetro. Não importe `empresas` de `mock-data.ts`
  fora do Context.
- **Radix escuta Escape em `document`, fase de captura**: `stopPropagation`
  num campo aninhado não impede o Sheet/Dialog de fechar. Use
  `onEscapeKeyDown` + `preventDefault()` no `SheetContent`/`DialogContent`
  (já feito no drawer do PI).
- **Arraste com Pointer Events**: guarde o "está arrastando" em `useRef`, não
  em `useState` (o primeiro `pointermove` pode ler estado velho), e envolva
  `setPointerCapture`/`releasePointerCapture` em `try/catch` — eles lançam
  `InvalidPointerId` e a exceção aborta o arraste em silêncio.
- **IDs e número do PI são gerados no client** (`crypto.randomUUID()`,
  `PI-{maior + 1}`). Ao ligar o banco, passe a usar o que o insert retorna.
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

Autenticação real no servidor (o front está pronto; falta a API), upload real de anexos, geração do numerário em PDF, envio de
e-mail (exceção na Fase 2: convite, recuperação de senha e OTP do link do PI) e o portal
do cliente. Todos estão detalhados como pendências em
`docs/02-frontend.md`.
