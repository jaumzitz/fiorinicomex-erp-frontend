import type {
  ConfiguracaoSeguranca,
  Empresa,
  EmpresaConfig,
  PreferenciasSistema,
  ProcessoImportacao,
  TributoCatalogo,
  Usuario,
} from '@/types/domain'
import { api } from './cliente'

export interface DadosIniciais {
  processos: ProcessoImportacao[]
  empresas: Empresa[]
  tributosCatalogo: TributoCatalogo[]
  usuarios: Usuario[]
  preferencias: PreferenciasSistema
  empresaConfig: EmpresaConfig
  configuracaoSeguranca: ConfiguracaoSeguranca
}

/** Tudo o que os Contexts precisam. Falha inteira se uma parte falhar: tela pela metade engana. */
export async function carregarDados(signal: AbortSignal): Promise<DadosIniciais> {
  const opcoes = { signal }
  const [
    processos,
    empresas,
    tributosCatalogo,
    usuarios,
    preferencias,
    empresaConfig,
    configuracaoSeguranca,
  ] = await Promise.all([
    api.get<ProcessoImportacao[]>('/interno/processos', opcoes),
    api.get<Empresa[]>('/interno/empresas', opcoes),
    api.get<TributoCatalogo[]>('/interno/tributos-catalogo', opcoes),
    api.get<Usuario[]>('/interno/usuarios', opcoes),
    api.get<PreferenciasSistema>('/interno/preferencias', opcoes),
    api.get<EmpresaConfig>('/interno/empresa-config', opcoes),
    api.get<ConfiguracaoSeguranca>('/interno/configuracao-seguranca', opcoes),
  ])
  return {
    processos,
    empresas,
    tributosCatalogo,
    usuarios,
    preferencias,
    empresaConfig,
    configuracaoSeguranca,
  }
}
