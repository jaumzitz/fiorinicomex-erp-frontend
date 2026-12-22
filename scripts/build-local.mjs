// `npm run build:local`: build do front para o programa local (server/), sem
// login (mock, admin fixo). Script em Node para funcionar igual no PowerShell e
// no bash, sem dependência; o `npm run build` normal continua exigindo a API.
import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const raiz = new URL('../', import.meta.url)

execSync('npm run build', {
  cwd: raiz,
  stdio: 'inherit',
  env: { ...process.env, VITE_AUTH_MODE: 'mock' },
})

// Marca lida pelo programa para avisar quando o dist/ for de outro tipo de build
// (o Vite esvazia a pasta a cada build, então a marca não sobrevive).
writeFileSync(new URL('dist/netuno-local.json', raiz), '{ "modo": "local" }\n')
