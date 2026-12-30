import { BrowserRouter, Outlet, Routes, Route } from 'react-router-dom'

import { Avisos } from '@/components/Avisos'
import { CarregamentoDados } from '@/components/CarregamentoDados'
import { AppLayout } from '@/components/layout/AppLayout'
import { RotaProtegida } from '@/components/RotaProtegida'
import { PAPEIS_ADMINISTRATIVOS } from '@/lib/auth/papeis'
import { AuthProvider, useAuth } from '@/store/AuthContext'
import { ProcessosProvider } from '@/store/ProcessosContext'
import { EmpresaConfigProvider } from '@/store/EmpresaConfigContext'
import { EmpresasCadastradasProvider } from '@/store/EmpresasCadastradasContext'
import { TributosCatalogoProvider } from '@/store/TributosCatalogoContext'
import { UsuariosProvider } from '@/store/UsuariosContext'
import { PreferenciasProvider } from '@/store/PreferenciasContext'
import { ConfiguracaoSegurancaProvider } from '@/store/ConfiguracaoSegurancaContext'
import Welcome from '@/routes/Welcome'
import ProcessosImportacao from '@/routes/ProcessosImportacao'
import EmpresasCadastro from '@/routes/EmpresasCadastro'
import BI from '@/routes/BI'
import Admin from '@/routes/Admin'
import AdminEmpresa from '@/routes/admin/AdminEmpresa'
import AdminPagamento from '@/routes/admin/AdminPagamento'
import AdminIdentidade from '@/routes/admin/AdminIdentidade'
import AdminTributos from '@/routes/admin/AdminTributos'
import AdminUsuarios from '@/routes/admin/AdminUsuarios'
import AdminPreferencias from '@/routes/admin/AdminPreferencias'
import AdminSeguranca from '@/routes/admin/AdminSeguranca'
import AdminAnexos from '@/routes/admin/AdminAnexos'
import Login from '@/routes/Login'
import RedefinirSenha from '@/routes/RedefinirSenha'

/**
 * Providers de negócio, só depois de os dados chegarem da API. O `key` é o
 * `idSessao` do Auth: ao sair, tudo é remontado e o estado em memória do usuário
 * anterior é descartado (docs/06-seguranca.md, seção 5).
 */
function DadosDeNegocio() {
  const { idSessao } = useAuth()
  return (
    <CarregamentoDados key={idSessao}>
      {(dados) => (
        <EmpresaConfigProvider inicial={dados.empresaConfig}>
          <PreferenciasProvider inicial={dados.preferencias}>
            <ConfiguracaoSegurancaProvider inicial={dados.configuracaoSeguranca}>
              <ProcessosProvider inicial={dados.processos}>
                <EmpresasCadastradasProvider inicial={dados.empresas}>
                  <TributosCatalogoProvider inicial={dados.tributosCatalogo}>
                    <UsuariosProvider inicial={dados.usuarios}>
                      <Outlet />
                    </UsuariosProvider>
                  </TributosCatalogoProvider>
                </EmpresasCadastradasProvider>
              </ProcessosProvider>
            </ConfiguracaoSegurancaProvider>
          </PreferenciasProvider>
        </EmpresaConfigProvider>
      )}
    </CarregamentoDados>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="login" element={<Login />} />
          <Route path="redefinir-senha" element={<RedefinirSenha />} />
          <Route element={<RotaProtegida />}>
            <Route element={<DadosDeNegocio />}>
              <Route element={<AppLayout />}>
                <Route index element={<Welcome />} />
                <Route path="processos" element={<ProcessosImportacao />} />
                <Route path="empresas" element={<EmpresasCadastro />} />
                <Route path="bi" element={<BI />} />
                <Route path="admin" element={<Admin />} />
                <Route path="admin/empresa" element={<AdminEmpresa />} />
                <Route path="admin/pagamento" element={<AdminPagamento />} />
                <Route path="admin/identidade" element={<AdminIdentidade />} />
                <Route path="admin/tributos" element={<AdminTributos />} />
                <Route path="admin/preferencias" element={<AdminPreferencias />} />
                {/* Só UX: a API é quem barra de verdade (docs/06, seção 1.1). */}
                <Route element={<RotaProtegida papeis={PAPEIS_ADMINISTRATIVOS} />}>
                  <Route path="admin/usuarios" element={<AdminUsuarios />} />
                  <Route path="admin/seguranca" element={<AdminSeguranca />} />
                </Route>
                <Route element={<RotaProtegida papeis={['admin']} />}>
                  <Route path="admin/anexos" element={<AdminAnexos />} />
                </Route>
              </Route>
            </Route>
          </Route>
        </Routes>
        <Avisos />
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
