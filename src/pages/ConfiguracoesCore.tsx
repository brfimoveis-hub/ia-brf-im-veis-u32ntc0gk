import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom'
import { MetaCapiConfig } from './MetaCapiConfig'
import { MetaControlCopy } from './settings/MetaControlCopy'

ConfiguracoesCore.displayName = 'ConfiguracoesCore'
export default function ConfiguracoesCore() {
  const location = useLocation()

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-10">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Conexões (APIs)</h2>
        <p className="text-muted-foreground">Gerencie as integrações e parâmetros do sistema.</p>
      </div>

      <div className="flex flex-col space-y-8 lg:flex-row lg:space-x-12 lg:space-y-0">
        <aside className="-mx-4 lg:w-1/5">
          <nav className="flex space-x-2 lg:flex-col lg:space-x-0 lg:space-y-1">
            <Link
              to="/configuracoes/conexoes/meta-capi"
              className={`justify-start px-4 py-2 rounded-md ${location.pathname.includes('/meta-capi') ? 'bg-muted font-bold' : 'hover:bg-transparent hover:underline'}`}
            >
              Configurações Meta CAPI
            </Link>
            <Link
              to="/configuracoes/meta"
              className={`justify-start px-4 py-2 rounded-md flex items-center gap-2 ${location.pathname === '/configuracoes/meta' ? 'bg-muted font-bold' : 'hover:bg-transparent hover:underline'}`}
            >
              Cópia de Controle Meta
            </Link>
          </nav>
        </aside>
        <div className="flex-1 lg:max-w-3xl">
          <Routes>
            <Route path="/" element={<Navigate to="meta-capi" replace />} />
            <Route path="meta-capi" element={<MetaCapiConfig />} />
            <Route path="meta" element={<MetaControlCopy />} />
          </Routes>
        </div>
      </div>
    </div>
  )
}
