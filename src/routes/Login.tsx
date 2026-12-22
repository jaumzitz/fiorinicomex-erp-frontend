import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Navigate, useSearchParams } from 'react-router-dom'

import { EtapaCadastroTotp } from '@/components/auth/EtapaCadastroTotp'
import { EtapaCodigo } from '@/components/auth/EtapaCodigo'
import { EtapaCodigosRecuperacao } from '@/components/auth/EtapaCodigosRecuperacao'
import { EtapaEsqueciSenha } from '@/components/auth/EtapaEsqueciSenha'
import { EtapaSenha } from '@/components/auth/EtapaSenha'
import { TelaAcesso } from '@/components/auth/TelaAcesso'
import type { CadastroTotp, EtapaLogin } from '@/lib/auth/provedor'
import {
  MOCK_CODIGO_RECUSADO,
  MOCK_EMAIL_PRIMEIRO_ACESSO,
  MOCK_SENHA_RECUSADA,
} from '@/lib/auth/provedor-mock'
import { caminhoInternoSeguro } from '@/lib/auth/redirecionamento'
import { useAuth } from '@/store/AuthContext'

type Passo =
  | { nome: 'senha' | 'codigo' | 'recuperacao' | 'esqueci' }
  | ({ nome: 'cadastro' } & CadastroTotp)
  | { nome: 'codigos'; codigos: string[] }

export default function Login() {
  const { status, falhaAoSair, cancelarLogin } = useAuth()
  const [searchParams] = useSearchParams()
  const [passo, setPasso] = useState<Passo>({ nome: 'senha' })
  const [email, setEmail] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)

  // Já autenticado (inclusive logo depois do segundo fator): segue para o destino.
  if (status === 'autenticado') {
    return <Navigate to={caminhoInternoSeguro(searchParams.get('next'))} replace />
  }

  // Restaurando a sessão: não pisca o formulário para quem já está logado.
  if (status === 'carregando') {
    return (
      <div role="status" className="text-muted-foreground flex h-dvh items-center justify-center gap-2 text-sm">
        <Loader2 className="size-4 animate-spin" />
        Carregando...
      </div>
    )
  }

  function avancar(etapa: EtapaLogin) {
    setAviso(null)
    if (etapa.tipo === 'codigo-totp') setPasso({ nome: 'codigo' })
    else setPasso({ nome: 'cadastro', chave: etapa.chave, uri: etapa.uri })
  }

  function voltar(mensagem: string | null = null) {
    cancelarLogin()
    setAviso(mensagem)
    setPasso({ nome: 'senha' })
  }

  switch (passo.nome) {
    case 'senha':
      return (
        <TelaAcesso
          titulo="Entrar no Netuno ERP"
          descricao="Acesse com seu e-mail e senha para continuar"
          dicaSimulacao={
            <>
              Qualquer senha serve, menos "{MOCK_SENHA_RECUSADA}". Primeiro acesso:{' '}
              <span className="break-words">{MOCK_EMAIL_PRIMEIRO_ACESSO}</span>.
            </>
          }
        >
          {(aviso || falhaAoSair) && (
            <p role="status" className="bg-muted rounded-md px-3 py-2 text-sm">
              {aviso ??
                'Não foi possível encerrar a sessão no servidor. Com a conexão restabelecida, entre e saia novamente.'}
            </p>
          )}
          <EtapaSenha
            email={email}
            aoMudarEmail={setEmail}
            aoAvancar={avancar}
            aoEsquecerSenha={() => {
              setAviso(null)
              setPasso({ nome: 'esqueci' })
            }}
          />
        </TelaAcesso>
      )

    case 'codigo':
    case 'recuperacao': {
      const recuperacao = passo.nome === 'recuperacao'
      return (
        <TelaAcesso
          titulo="Verificação em duas etapas"
          descricao={
            recuperacao
              ? 'Informe um dos seus códigos de recuperação'
              : 'Informe o código do seu app autenticador'
          }
          dicaSimulacao={
            recuperacao
              ? 'Qualquer código no formato XXXXX-XXXXX serve.'
              : `Qualquer código de 6 dígitos serve, menos ${MOCK_CODIGO_RECUSADO}.`
          }
        >
          <EtapaCodigo
            // Trocar de modo limpa o campo e o erro.
            key={passo.nome}
            modo={recuperacao ? 'recuperacao' : 'totp'}
            aoAlternarModo={() => setPasso({ nome: recuperacao ? 'codigo' : 'recuperacao' })}
            aoVoltar={() => voltar()}
            aoExpirar={voltar}
          />
        </TelaAcesso>
      )
    }

    case 'cadastro':
      return (
        <TelaAcesso
          titulo="Ative a verificação em duas etapas"
          descricao="Obrigatória no primeiro acesso"
          dicaSimulacao={`Não precisa cadastrar a chave: qualquer código de 6 dígitos serve, menos ${MOCK_CODIGO_RECUSADO}.`}
        >
          <EtapaCadastroTotp
            chave={passo.chave}
            uri={passo.uri}
            aoConfirmar={(codigos) => setPasso({ nome: 'codigos', codigos })}
            aoVoltar={() => voltar()}
            aoExpirar={voltar}
          />
        </TelaAcesso>
      )

    case 'codigos':
      return (
        <TelaAcesso titulo="Códigos de recuperação">
          <EtapaCodigosRecuperacao codigos={passo.codigos} />
        </TelaAcesso>
      )

    case 'esqueci':
      return (
        <TelaAcesso
          titulo="Recuperar senha"
          descricao="Enviaremos um link para definir uma nova senha"
          dicaSimulacao="Nenhum e-mail é enviado."
        >
          <EtapaEsqueciSenha
            email={email}
            aoMudarEmail={setEmail}
            aoVoltar={() => setPasso({ nome: 'senha' })}
          />
        </TelaAcesso>
      )
  }
}
