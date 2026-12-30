import {
  Building2,
  ChevronRight,
  Image,
  Landmark,
  Paperclip,
  Receipt,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'

import { PageHeader } from '@/components/layout/PageHeader'
import { Card, CardContent } from '@/components/ui/card'
import { useAuth } from '@/store/AuthContext'
import type { PapelUsuario } from '@/types/domain'

const SECOES_ADMIN: {
  to: string
  icon: LucideIcon
  titulo: string
  descricao: string
  /** Ausente = qualquer usuário. Só UX: a API é quem barra. */
  papeis?: PapelUsuario[]
}[] = [
  {
    to: '/admin/empresa',
    icon: Building2,
    titulo: 'Dados da empresa',
    descricao: 'Nome, CNPJ, responsável, telefone e endereço',
  },
  {
    to: '/admin/pagamento',
    icon: Landmark,
    titulo: 'Dados para pagamento',
    descricao: 'Razão social e dados bancários exibidos no Numerário',
  },
  {
    to: '/admin/identidade',
    icon: Image,
    titulo: 'Identidade visual',
    descricao: 'Logo horizontal e ícone usados no sistema',
  },
  {
    to: '/admin/tributos',
    icon: Receipt,
    titulo: 'Tributos e despesas',
    descricao: 'Catálogo compartilhado usado no numerário dos processos',
  },
  {
    to: '/admin/usuarios',
    icon: Users,
    titulo: 'Usuários',
    descricao: 'Quem tem acesso ao sistema',
  },
  {
    to: '/admin/anexos',
    icon: Paperclip,
    titulo: 'Anexos',
    descricao: 'Tipos de arquivo aceitos e tamanho máximo',
    papeis: ['admin'],
  },
  {
    to: '/admin/preferencias',
    icon: SlidersHorizontal,
    titulo: 'Preferências do sistema',
    descricao: 'Parâmetros de comportamento do front-end',
  },
  {
    to: '/admin/seguranca',
    icon: ShieldCheck,
    titulo: 'Segurança e autenticação',
    descricao: 'Validade do código OTP, sessão do link e limites de envio',
  },
]

export default function Admin() {
  const { papel } = useAuth()
  const secoes = SECOES_ADMIN.filter((s) => !s.papeis || (papel && s.papeis.includes(papel)))

  return (
    <div>
      <PageHeader
        title="Administração"
        description="Configurações da empresa, identidade e usuários"
      />

      <div className="grid grid-cols-1 gap-4 px-4 py-6 sm:grid-cols-2 sm:px-8">
        {secoes.map((secao) => (
          <Link key={secao.to} to={secao.to}>
            <Card className="h-full transition-colors hover:bg-accent/40">
              <CardContent className="flex items-start gap-4">
                <div className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-md">
                  <secao.icon className="size-5" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-medium">{secao.titulo}</span>
                  <span className="text-muted-foreground text-sm">{secao.descricao}</span>
                </div>
                <ChevronRight className="text-muted-foreground size-4 shrink-0 self-center" />
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
