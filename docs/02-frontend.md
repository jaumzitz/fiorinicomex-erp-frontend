# Front-end

Ligado à API desde 2026-12-29: os dados vêm do back-end
(`../fiorinicomex-erp-backend`, fonte de verdade do contrato) e são gravados no
PostgreSQL.

## Stack

- **React 19** + **Vite** + **TypeScript**, **Tailwind CSS v4**.
- Componentes de UI no estilo shadcn/ui, mas **escritos à mão** em
  `src/components/ui/` (não instalados via CLI shadcn — houve um bug de
  `EPERM` do CLI escaneando pastas especiais do Windows/OneDrive, então os
  componentes primitivos foram copiados/adaptados diretamente do padrão
  shadcn, sobre primitivas Radix UI).
- **React Router** para navegação entre telas.
- **React Context + `useState`** para estado da aplicação — não há Redux nem
  outra lib de state management. Cada domínio principal tem seu próprio
  Context Provider (ver "Estado" abaixo).
- Ícones: `lucide-react`.
- Sem framework de testes configurado ainda.
- **PWA** via `vite-plugin-pwa` (ver seção "PWA" abaixo).

## Estrutura de pastas

```
src/
  assets/
    login-navio.jpg  # imagem de fundo da tela de login
  components/
    ui/            # primitivas estilo shadcn (button, input, select, sheet, dialog, table, context-menu, ...)
    layout/         # AppLayout, Sidebar, MobileTopBar, MobileTabBar, OfflineBanner, PageHeader
    RotaProtegida.tsx   # layout route: anônimo -> /login?next=..., papel insuficiente -> "Acesso restrito"
    processos/      # tabela/cards/kanban de PIs + configuração de colunas + AbaAnexos + DialogoAuditoria (logs do PI)
    CarregamentoDados.tsx / TelasCarga.tsx  # carga inicial, "Servidor indisponível"
    Avisos.tsx          # falhas de gravação, por cima de qualquer tela
    InputSalvavel.tsx   # input que grava ao sair do campo
    empresas/       # tabela/cards/drawer de empresas cadastradas
    auth/            # etapas do login (senha, TOTP, primeiro acesso, recuperação) e TelaAcesso
    ProcessoDrawer.tsx    # o drawer de detalhe do PI — o componente mais complexo do app
    SecaoDrawer.tsx       # seção colapsável reutilizável dentro do drawer
    NumerarioPreview.tsx  # prévia HTML do numerário (documento a ser gerado em PDF no back-end)
    EditableField.tsx     # input com label, usado nos campos do drawer
    StatusBadge.tsx / ModalIcon.tsx  # badges/ícones por enum
  hooks/
    use-media-query.ts
    use-rascunho.ts       # texto digitado até sair do campo; marca o que não foi salvo
    use-estado-atual.ts   # useState com ref, para as escritas em fila
    use-online-status.ts  # window online/offline, usado pelo OfflineBanner
    use-envio-acesso.ts   # envio/erro dos formulários de acesso
    use-auditoria.ts      # logs de auditoria do PI, paginados por cursor
  lib/
    api/cliente.ts       # cliente HTTP tipado (fetch): base /api com cookie, ErroApi, 401 -> sair(), timeout, sem retry
    api/dados.ts         # carga inicial dos Contexts
    api/gravacao.ts      # fila de escrita por entidade e mensagens de falha
    avisos.ts            # fila de avisos (fora do React)
    auditoria.ts         # rótulos e formatação dos eventos de auditoria
    auth/                # ProvedorAutenticacao (interface), provedor-api, ?next= seguro
    date.ts             # formatação de datas
    domain-queries.ts    # consultas derivadas (contagens, próximos embarques, etc.) — candidatas a virar queries SQL/RPC
    numero-pi.ts          # formatarNumeroPi()/normalizarNumeroPi() — ver "Número do PI" abaixo
    utils.ts             # cn() (clsx + tailwind-merge)
  routes/
    Welcome.tsx, ProcessosImportacao.tsx, EmpresasCadastro.tsx, BI.tsx, Admin.tsx, Login.tsx, RedefinirSenha.tsx
  store/
    AuthContext.tsx                # sessão (usuario, papel, status), entrar/sair — topo da árvore
    ProcessosContext.tsx           # estado de processos (PIs) + todas as mutações
    EmpresasCadastradasContext.tsx # estado de empresas cadastradas + mutações
    EmpresaConfigContext.tsx       # perfil da própria Fiorini (linha única)
    TributosCatalogoContext.tsx    # catálogo compartilhado de tributos/despesas
    UsuariosContext.tsx            # usuários do sistema (tela /admin/usuarios) — não é sessão/auth
    PreferenciasContext.tsx        # preferências de sistema (linha única) — separador do número do PI
  types/
    domain.ts       # única fonte de verdade do modelo de domínio (ver 03-modelo-dominio.md)
```

## Rotas

| Caminho | Tela | Layout | Descrição |
|---|---|---|---|
| `/` | Welcome | AppLayout | Dashboard com KPIs (processos ativos, numerários pendentes, embarques/chegadas) |
| `/processos` | ProcessosImportacao | AppLayout | Tela principal — tabela/cards/kanban de PIs, drawer de detalhe |
| `/empresas` | EmpresasCadastro | AppLayout | CRUD de empresas (clientes, exportadores, fornecedores, etc.) |
| `/bi` | BI | AppLayout | Indicadores: processos por estágio, por cliente, próximos embarques/chegadas |
| `/admin` | Admin | AppLayout | Hub — cards de navegação para cada seção abaixo |
| `/admin/empresa` | AdminEmpresa | AppLayout | Nome, CNPJ, responsável, telefone, endereço |
| `/admin/pagamento` | AdminPagamento | AppLayout | Razão social e dados bancários exibidos no Numerário |
| `/admin/identidade` | AdminIdentidade | AppLayout | Logo horizontal e ícone do sistema |
| `/admin/tributos` | AdminTributos | AppLayout | Catálogo de tributos/despesas do numerário |
| `/admin/usuarios` | AdminUsuarios | AppLayout | CRUD de usuários (não é gestão de sessão/login). Exige papel `admin`/`desenvolvedor` (só UX) |
| `/admin/anexos` | AdminAnexos | AppLayout | Tipos de anexo aceitos e tamanho máximo. Só papel `admin` (a API recusa os demais) |
| `/admin/preferencias` | AdminPreferencias | AppLayout | Separador do número do PI e próximo número |
| `/admin/seguranca` | AdminSeguranca | AppLayout | Parâmetros do OTP/sessão do link, com limites min/max (`ConfiguracaoSegurancaContext`; a API valida de novo). Exige papel `admin`/`desenvolvedor` (só UX) |
| `/login` | Login | nenhum | Tela de acesso (split screen: imagem + formulário), em etapas: senha, TOTP (ou código de recuperação), cadastro do TOTP no primeiro acesso e "Esqueci a senha". Respeita `?next=` (só caminho interno). Já autenticado, redireciona para `next`/`/` |
| `/redefinir-senha` | RedefinirSenha | nenhum | Destino dos links de e-mail (`?token=`; convite com `&convite=1`). O token sai da barra de endereço assim que é lido |

`AppLayout` é uma casca fixa: o container raiz tem `h-svh overflow-hidden`, a
sidebar (desktop) e a MobileTopBar/MobileTabBar ficam fora da área rolável e
só o `<main>` rola (`overflow-y-auto`). Quem criar telas novas não deve
assumir que a página inteira rola — o scroll vive no `<main>`. `/login` fica
**fora** do `AppLayout` (sem menu lateral).

Abaixo de `lg` a navegação principal é **dupla**: `MobileTopBar` (hambúrguer
+ menu lateral completo, todas as 5 seções) no topo, e `MobileTabBar` (Início,
Processos, BI, Empresas — os 4 destinos mais usados) fixo no rodapé. O menu
lateral continua com a lista completa (inclusive Administração); a tab bar é
um atalho para os 4 principais, não uma substituição.

As rotas `/admin/*` são todas **irmãs no `App.tsx`** (não usam `<Outlet/>`
aninhado) — é o mesmo padrão flat das demais rotas do app. A navegação entre
elas é feita pelos cards do hub e por um breadcrumb (`Breadcrumb`, em
`src/components/layout/Breadcrumb.tsx`, renderizado via a prop `breadcrumb`
de `PageHeader`) que sempre volta para `/admin`. Cada subtela também passa
`voltarTo="/admin"` para o `PageHeader`, que desenha um botão de seta
(`ArrowLeft`) ao lado do breadcrumb — mesmo destino do primeiro item do
breadcrumb, só que como ação explícita de "voltar". Se `/admin` ganhar mais
seções no futuro, siga esse padrão: uma rota irmã + entrada no array
`SECOES_ADMIN` (`src/routes/Admin.tsx`) + `voltarTo` + breadcrumb de dois
níveis — evite aninhar uma terceira camada de navegação sem necessidade
real.

## Sessão e rotas protegidas

`AuthProvider` (`src/store/AuthContext.tsx`, hook `useAuth()`) é o provider
mais externo e expõe `usuario`, `papel`, `status` (`carregando` |
`autenticado` | `anonimo`), as etapas do login e `sair()`. Quem de fato
autentica é um `ProvedorAutenticacao` (`src/lib/auth/provedor.ts`); o
contexto só conhece essa interface.

- **Sessão em cookie `httpOnly`** (docs/06, 2.3): o front não tem token. O
  cliente de API usa `credentials: 'same-origin'` e a base `/api`.
- **Login em etapas**: `entrar(email, senha)` nunca autentica sozinho; devolve
  `codigo-totp` ou `cadastrar-totp`. No primeiro acesso a sessão só é aplicada
  depois de o usuário confirmar que guardou os códigos de recuperação. Senha,
  código e segredo TOTP não vão para log, URL nem `localStorage`.
- **`provedor-api`** (Better Auth) é o único provedor; o modo mock foi removido.
  Trata TOTP, código de recuperação, redefinição de senha e convite
  (`/redefinir-senha?token=...&convite=1`), a expiração do desafio
  (`INVALID_TWO_FACTOR_COOKIE`), o excesso de códigos errados e o 429.
- **Servidor fora do ar**: `status === 'indisponivel'` (também no `/login`), com
  "Tentar de novo". Sessão recusada no meio do uso leva ao login com "Sua sessão
  expirou".
- As telas de acesso ficam fora dos providers de negócio e usam só o logo público
  (`/api/publico/identidade/logo`).
- **`RotaProtegida`** envolve o `AppLayout` em `App.tsx`: anônimo vai para
  `/login?next=<rota>`; `carregando` não renderiza nada de negócio.
  `/admin/usuarios` e `/admin/seguranca` ficam sob uma segunda
  `RotaProtegida` com `PAPEIS_ADMINISTRATIVOS`, e `/admin/anexos` sob uma só de
  `admin`. O `desenvolvedor` não cria, inativa nem reativa usuários, e só edita o
  próprio nome e cargo. **É só UX**: a autorização real é da API.
- **Logout limpa o estado de negócio**: os providers de negócio ficam dentro de
  `DadosDeNegocio` (`App.tsx`) com `key={idSessao}`; `sair()` espera as
  escritas pendentes, incrementa `idSessao` e tudo remonta. O `BrowserRouter`
  fica **acima** desse `key`, então a URL é preservada.
- **Cliente de API** (`src/lib/api/cliente.ts`): `api.get/post/put/patch/delete`
  sobre `/api` (`VITE_API_URL` sobrescreve), aceita `FormData`. O `AuthProvider`
  injeta `aoNaoAutorizado` (401 numa rota interna dispara `sair()`); erros viram
  `ErroApi`. Sem retry. `autenticada: false` é para rotas em que 401 não é sessão
  expirada (login); `token` é só para as rotas `/link/*`.
- **Proxy**: `npm run dev` e `npm run preview` repassam `/api` para
  `http://127.0.0.1:3000` (`API_PROXY_ALVO` muda o destino). Abra por
  `http://localhost:5173`: a API recusa escritas de outras origens.

## Estado (Context providers, aninhados em `App.tsx`)

```
AuthProvider
  BrowserRouter
    RotaProtegida
      DadosDeNegocio (key = idSessao) > CarregamentoDados
        EmpresaConfigProvider
          PreferenciasProvider
            ConfiguracaoSegurancaProvider
              ProcessosProvider
                EmpresasCadastradasProvider
                  TributosCatalogoProvider
                    UsuariosProvider
                      <AppLayout>
```

`CarregamentoDados` busca tudo antes de montar as telas; cada provider recebe o
`inicial` e grava pela API.

- **Sem valor otimista**: a tela só muda com o que o servidor devolveu. A
  assinatura das funções dos Contexts devolve `false`/`null` quando nada foi
  gravado.
- **Uma escrita por vez em cada entidade** (`gravar()`), na ordem pedida, porque
  cada resposta traz a entidade inteira. Falha vira aviso na tela e a entidade é
  relida.
- **Texto grava ao sair do campo** (blur, Enter ou desmontagem), nunca a cada
  tecla (`InputSalvavel`/`useRascunho`). Se falhar, o texto continua no campo,
  marcado. Ao fechar a aba com algo pendente o navegador pergunta.
- Num `PATCH`, ausente mantém e `null` limpa (`corpoPatch()`).
- **Anexos**: um `multipart` por arquivo, na mesma fila do PI. A lista de tipos
  e o tamanho vêm de `/interno/anexos/tipos-aceitos`, relida ao abrir a aba.
- IDs e número do PI vêm do servidor.

### Gap das duas fontes de verdade para `Empresa` (resolvido 2026-12-19)

`EmpresasCadastradasContext` é a única fonte de `Empresa`. O hook
`useBuscarEmpresa()` resolve empresa/cliente por id no estado vivo, e as
funções puras (`colunas.ts`, `countByCliente` em `domain-queries.ts`)
recebem o `buscarEmpresa` por parâmetro.

## Padrões de UI que valem a pena conhecer

- **O drawer do PI é endereçável pela URL.** Em `ProcessosImportacao.tsx`, o
  processo aberto vive em `?pi=<número>` (ex.: `?pi=PI-1024`, via
  `useSearchParams`), não em `useState` local — é o que permite ctrl/cmd+clique
  numa linha/card e o item "Abrir em nova aba" do menu de contexto (botão
  direito) apontarem para uma URL de verdade via `window.open(...)`. Usa o
  **número** do PI, não o `id` (uuid interno) — é o identificador estável e
  visível; a leitura do parâmetro passa por `normalizarNumeroPi()` para aceitar
  o número com ou sem hífen. Um clique normal navega no mesmo componente (sem
  reload, sem perder os filtros locais). Se uma tela nova precisar do mesmo
  comportamento ("abrir item em nova aba"), siga este padrão — não invente
  estado local para o item selecionado.
  Menu de contexto usa o primitive novo `src/components/ui/context-menu.tsx`
  (`@radix-ui/react-context-menu`); como `TableRow`/`Card` não são
  `forwardRef`, o `ContextMenuTrigger asChild` **não** envolve cada
  linha/card — envolve o container inteiro (tabela/grid) uma única vez, e o
  handler de `onContextMenu` descobre o item clicado via
  `closest('[data-processo-id]')`.
- **Número do PI: armazenamento ≠ exibição.** `processo.numero` é sempre
  `PI-{sequência}` — nunca comparar/gerar esse valor com o separador
  "achatado". Quem exibe o número usa `useFormatarNumeroPi()`
  (`src/store/PreferenciasContext.tsx`); quem busca por número usa
  `normalizarNumeroPi()` (`src/lib/numero-pi.ts`) para casar `"PI-123"`,
  `"pi123"` e `"123"` com o mesmo processo, seja qual for a preferência
  configurada em `/admin/preferencias`. Ao adicionar uma tela nova que
  mostra ou busca `numero`, use essas funções em vez de ler o campo cru.
- **`SheetContent` tem `showCloseButton`/`closeButtonPosition`** (padrão:
  mostrar, à direita). O X embutido é a exceção hoje — só o menu mobile
  (`MobileTopBar`) usa `closeButtonPosition="left"` para alinhar com o botão
  de hambúrguer que o abre. `ProcessoDrawer` e `EmpresaDrawer` desligam esse
  X (`showCloseButton={false}`) e desenham o próprio botão de fechar como
  elemento normal do cabeçalho (antes do título) — evita o X sobrepor outro
  conteúdo do header e deixa a posição sob controle de cada drawer. Um
  drawer novo com necessidades de cabeçalho simples pode só usar o X padrão;
  um com título/badges/ações no cabeçalho deve seguir o padrão dos dois
  drawers existentes.
- **Ordenação por coluna na tabela de PIs** (`ProcessosTable.tsx`): clicar num
  cabeçalho ordena asc → desc → volta à ordem original (3 estados), com um
  ícone indicando a direção ativa. `colunas.ts` expõe
  `valorOrdenacaoColuna()` — os valores "crus" comparáveis (datas ISO,
  números, índice do enum de estágio/status do numerário), **diferente** de
  `celulaColuna()`, que devolve texto já formatado para exibição (uma data
  `dd/mm/aaaa` não ordena certo como string). Uma coluna nova só precisa de
  um `case` em cada uma das duas funções. Estado de ordenação é local ao
  componente (como o de colunas visíveis/reordenadas) — não afeta as visões
  Cards/Kanban.
- **`localStorage`** é usado para persistir *preferências de interface* (não
  dados de negócio): colunas visíveis da tabela de PIs
  (`fiorini-comex:colunas-processos`), modo de visualização (tabela/cards/kanban,
  `fiorini-comex:visualizacao-processos`) e largura do drawer do PI
  (`fiorini-comex:largura-drawer-processo`). Esse padrão deve continuar mesmo
  depois do back-end existir — são preferências client-side, não pertencem
  ao banco.
- **Abas do drawer do PI**: Processo, Transporte, Desembaraço, Financeiro, DI
  (placeholder, "em construção"), Anexos, Comentários. Transporte e Frete
  internacional viviam como seções dentro da aba Processo — viraram aba
  própria (Transporte) por clareza, já que cresceram bastante. Cada aba
  reseta para o estado padrão ao trocar de PI (não fica "lembrando" qual
  aba/seção estava aberta de um PI para outro). A barra de abas rola
  horizontalmente (`overflow-x-auto` + utility `scrollbar-hide` definida em
  `src/index.css`, mais um `onWheel` que converte scroll vertical em
  horizontal), porque em telas estreitas as sete abas não cabem. O
  `overflow-y-hidden` ao lado **não é redundante**: `overflow-x: auto`
  sozinho faz o `overflow-y` computar para `auto`, e o `-mb-px` dos botões
  (que sobrepõe a borda inferior do container) deixa 1px de sobra vertical —
  o bastante para a faixa arrastar na vertical no toque.
- **Barra de ações dinâmica do Numerário** (aba Financeiro): os botões
  visíveis (Liberar, Excluir, Registrar pagamento, Enviar por e-mail, Ver
  Numerário, Desfazer liberação) mudam conforme `numerario.status` — só
  aparece o que é uma transição válida a partir do estado atual, não uma
  lista fixa com itens desabilitados. Ver o fluxo completo (estados e
  motivo de cada transição) em
  [01-dominio-negocio.md](01-dominio-negocio.md#fluxo-do-numerário-dentro-do-pi-aba-financeiro).
  "Registrar pagamento" e "Enviar por e-mail" também preenchem
  `numerarioPagoEm`/`numerarioEnviadoEm` com a data de hoje quando esses
  campos ainda estão vazios (sem sobrescrever se já preenchidos manualmente).
- **Drawer do PI redimensionável** (desktop, `min-width: 1024px`): um puxador
  na borda esquerda ajusta a largura entre 420px e 90% da janela, com o valor
  persistido em `localStorage`. Dois detalhes não óbvios na implementação
  (`ProcessoDrawer.tsx`), ambos resolvendo bugs reais:
  - o estado "arrastando" vive num `useRef`, não em `useState` — com estado o
    primeiro `pointermove` podia ler um valor desatualizado e o arraste
    simplesmente não começava;
  - `setPointerCapture`/`releasePointerCapture` estão em `try/catch`, porque
    lançam `InvalidPointerId` quando o ponteiro não está "ativo" e uma
    exceção ali abortaria o início do arraste em silêncio.
- **Escape dentro de um campo não fecha o drawer**: o `SheetContent` recebe
  `onEscapeKeyDown` que dá `preventDefault()` quando o alvo é `input`/
  `textarea`. Sem isso, cancelar a edição do nome de um anexo com Esc fechava
  o drawer inteiro (o Radix escuta Escape em `document`, fase de captura —
  `stopPropagation` no handler do campo não resolve).
- **`EditableField` precisa de `min-w-0`**: os campos são itens de um
  `grid grid-cols-2`, e item de grid tem `min-width: auto` — sem o `min-w-0`
  a célula não encolhe abaixo do conteúdo e os campos se sobrepõem em telas
  estreitas. O `appearance-none` nos campos `type="date"` é pelo mesmo
  motivo: o `input[type=date]` do iOS Safari usa a largura intrínseca do
  controle nativo e ignora o `w-full` (o `pl-8` do ícone de calendário
  agrava). Nenhum dos dois é decoração — removê-los traz a sobreposição de
  volta no iPhone.
- **Combobox reutilizável** (`ComboBoxTexto` dentro de `ProcessoDrawer.tsx`):
  input de texto livre com sugestões filtráveis vindas de uma lista, usado
  tanto para o catálogo de tributos quanto para o campo Exportador. Os dois
  casos resolvem "criar item novo" de formas diferentes: tributos usa a prop
  `permitirNovo` + `aoCriarNovo` do próprio componente (mostra um item
  "Adicionar 'X'" explícito no dropdown); Exportador não usa `permitirNovo` —
  em vez disso, o `onChange` passado pelo pai (`selecionarExportador`) faz a
  resolução: procura uma `Empresa` existente com `tiposRelacionamento`
  incluindo `exportador` e mesmo `nomeFantasia` (case-insensitive) e, se não
  achar, chama `criarEmpresa(...)` automaticamente antes de gravar
  `exportadorId` no PI (resolvido 2026-08-15).
- **Soft delete via `ativo`**: o catálogo de tributos, comentários, contatos
  de empresa e empresas nunca são excluídos de verdade, só alternam
  `ativo: true/false` — os itens somem das sugestões/listagens padrão mas
  ficam preservados para não quebrar referências existentes (numerários que
  citam um tributo do catálogo, PIs que apontam para uma empresa inativada,
  etc.). Esse é o padrão a replicar no banco (coluna `ativo`, sem `DELETE`).
  **Exceções, que são exclusão real**: produtos e anexos de um PI, e os itens
  de tributo de um numerário — nada aponta para eles. Exclusões destrutivas
  com consequência (numerário inteiro, anexo) passam por um `Dialog` de
  confirmação com botão `variant="destructive"`; remover uma linha de produto
  ou de tributo é direto, sem confirmação.
## PWA

O app é instalável. Offline, só o *shell* abre: os dados vêm sempre da API e não
há sincronização.

- **`vite-plugin-pwa`** (`vite.config.ts`) gera o manifest
  (`manifest.webmanifest`) e o service worker (`sw.js` + `workbox-*.js`) no
  build (`generateSW`, `registerType: 'autoUpdate'`). O service worker só é
  gerado/registrado em build de produção — `npm run dev` não tem um (o plugin
  desativa isso por padrão); para testar o comportamento de PWA de verdade,
  use `npm run build && npm run preview` (há uma config `fiorini-comex-preview`
  em `.claude/launch.json`, porta 4173).
- `registerSW()` é chamado uma vez em `src/main.tsx`.
- `/api` fica fora do fallback de navegação do service worker
  (`navigateFallbackDenylist`). Um reload **offline** mostra "Servidor
  indisponível": a sessão depende do servidor.
- Ícones em `public/` (`pwa-192x192.png`, `pwa-512x512.png`,
  `maskable-icon-512x512.png`, `apple-touch-icon.png`) foram gerados a partir
  de um SVG fonte (ícone "navio" do lucide sobre fundo quadrado escuro) — não
  são o mesmo arquivo do `favicon.png` da aba do navegador, que continua
  como estava.
- **Indicador de offline**: `useOnlineStatus()` (`src/hooks/use-online-status.ts`)
  escuta os eventos `online`/`offline` do `window`; `OfflineBanner`
  (`src/components/layout/OfflineBanner.tsx`) some quando `online` e mostra uma
  faixa fixa no topo quando não. Fica fora da coluna sidebar+conteúdo em
  `AppLayout.tsx` (envolve as duas), para aparecer por cima do app inteiro sem
  quebrar a regra de "só o `<main>` rola" — o layout virou
  `flex-col` (banner + linha sidebar/conteúdo) em vez de só a linha.
  A tela `/login` (fora do `AppLayout`) não tem o banner.

## O que falta

1. Implantar no VPS (ver o repositório do back-end). Em produção a API ainda não
   envia e-mail: convite e recuperação de senha dependem do SMTP.
2. Geração do Numerário em PDF (hoje só existe a prévia em HTML/tela) e envio
   por e-mail.
3. Acesso: QR code no cadastro do TOTP (hoje a chave e o link `otpauth://`);
   tela para gerar novos códigos de recuperação e trocar o TOTP; reenviar convite.
4. Portal do cliente e link do PI (fora do escopo deste front-end interno).
