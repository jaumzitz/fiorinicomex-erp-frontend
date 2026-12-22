# Netuno ERP — front-end

ERP de **processos de importação** para a Fiorini Comex, uma despachante
aduaneira operada por uma pessoa só. "Netuno" é o codinome/nome provisório do
software; "Fiorini Comex" é a empresa cliente.

A unidade central do sistema é o **PI (Processo de Importação)**, que percorre
os estágios `Aberto → Contratação de Frete → Em Trânsito → Desembaraço →
Carregamento → Encerramento`.

## Estado atual

**Fase 1 — front-end sobre dados mockados.** Todo o estado vive em React
Context inicializado a partir de `src/data/mock-data.ts`; as telas ainda não
gravam em banco, e um reload descarta as alterações da sessão.

A implantação começa **local**, num computador Windows (programa Node +
SQLite, ver [`docs/09-implantacao-local.md`](docs/09-implantacao-local.md)). A
base do programa está em `server/` (sem CRUD ainda). O
[VPS](docs/08-implantacao-vps.md) ficou adiado.

## Rodando

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # tsc -b && vite build
npm run lint    # oxlint
```

Programa local (serve o front e grava em SQLite): `npm run build:local` e, em
`server/`, `npm install && npm run build && npm start`
(`http://127.0.0.1:4780`). Detalhes, variáveis e restauração em
[`docs/09-implantacao-local.md`](docs/09-implantacao-local.md).

Não há testes automatizados. A verificação padrão é `npm run build` (ou
`npx tsc -b --noEmit`), `npm run lint` e abrir a tela no navegador.

## Stack

React 19 · Vite · TypeScript · Tailwind CSS v4 · React Router · Radix UI
(primitivas no estilo shadcn/ui, escritas à mão em `src/components/ui/`) ·
lucide-react.

## Documentação

Leia nesta ordem se for a primeira vez no projeto:

| Documento | Conteúdo |
|---|---|
| [`docs/README.md`](docs/README.md) | Índice, estado do projeto e convenções |
| [`docs/01-dominio-negocio.md`](docs/01-dominio-negocio.md) | Glossário de comércio exterior, fluxo do PI, numerário |
| [`docs/02-frontend.md`](docs/02-frontend.md) | Arquitetura do front-end, rotas, padrões de UI, lacunas |
| [`docs/03-modelo-dominio.md`](docs/03-modelo-dominio.md) | Entidades e campos (espelha `src/types/domain.ts`) |
| [`docs/04-schema-banco.md`](docs/04-schema-banco.md) | Schema relacional proposto + diagrama ER |
| [`docs/06-seguranca.md`](docs/06-seguranca.md) | Autenticação, autorização e LGPD |
| [`docs/07-contrato-api.md`](docs/07-contrato-api.md) | Proposta do contrato REST |
| [`docs/08-implantacao-vps.md`](docs/08-implantacao-vps.md) | Implantação no VPS: servidor, banco, backup, deploy |
| [`fiorini-comex-contexto.md`](fiorini-comex-contexto.md) | Requisitos originais do cliente, com itens em aberto |

Para agentes de IA: [`CLAUDE.md`](CLAUDE.md) resume as convenções e as
armadilhas conhecidas do código.
