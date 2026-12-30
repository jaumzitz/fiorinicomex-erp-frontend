import { PageHeader } from '@/components/layout/PageHeader'
import { Breadcrumb } from '@/components/layout/Breadcrumb'
import { Card, CardContent } from '@/components/ui/card'
import { CampoImagem } from '@/components/admin/CampoImagem'
import { useEmpresaConfig } from '@/store/EmpresaConfigContext'

export default function AdminIdentidade() {
  const { empresa, enviarImagem, removerImagem } = useEmpresaConfig()

  return (
    <div>
      <PageHeader
        voltarTo="/admin"
        breadcrumb={
          <Breadcrumb
            items={[{ label: 'Administração', to: '/admin' }, { label: 'Identidade visual' }]}
          />
        }
        title="Identidade visual"
        description="Logo e ícone usados no sistema e nos documentos gerados"
      />

      <div className="px-4 py-6 sm:px-8">
        <Card>
          <CardContent>
            <div className="flex max-w-lg flex-col gap-5">
              <CampoImagem
                label="Logo horizontal"
                descricao="Aparece na tela de login e no cabeçalho do Numerário. PNG, JPG ou WebP, até 2 MB e 4096 px."
                url={empresa.logoHorizontalUrl}
                onEnviar={(arquivo) => enviarImagem('logo', arquivo)}
                onRemover={() => removerImagem('logo')}
              />
              <CampoImagem
                label="Ícone"
                descricao="Usado no menu lateral. PNG, JPG ou WebP, até 2 MB e 1024 px."
                url={empresa.iconeUrl}
                onEnviar={(arquivo) => enviarImagem('icone', arquivo)}
                onRemover={() => removerImagem('icone')}
              />
              <p className="text-muted-foreground text-xs">
                As duas imagens são públicas: a tela de login as lê antes de haver sessão.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
