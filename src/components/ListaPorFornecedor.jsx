// Gastos de uma categoria, agrupados por fornecedor (CNPJ/CPF) — como no posicionamento-parlamentares.
// Cada fornecedor mostra o total e o número de gastos; clicar abre a lista dos gastos dele.
// Com "agrupar" desligado, mostra os gastos item a item (com a coluna do fornecedor).
import { useMemo, useState } from 'react'
import { MESES, data, linkDespesa, moeda } from '../formato.js'
import { useMaisItens } from './ui.jsx'
import { agruparPorFornecedor } from '../fornecedores.js'

const POR_PAGINA_FORNECEDORES = 30
const POR_PAGINA_GASTOS = 50

const compararTexto = (a, b) => String(a || '').localeCompare(String(b || ''), 'pt-BR', { numeric: true, sensitivity: 'base' })
const chaveData = (d) => d.data || `${d.ano}-${String(d.mes).padStart(2, '0')}-01`
const ORDENS_GASTOS = {
  data: { rotulo: 'Data', padrao: 'desc', cmp: (a, b) => compararTexto(chaveData(a), chaveData(b)) },
  doc: { rotulo: 'Documento', padrao: 'asc', cmp: (a, b) => compararTexto(a.doc, b.doc) || compararTexto(chaveData(a), chaveData(b)) },
  valor: { rotulo: 'Valor', padrao: 'desc', cmp: (a, b) => a.valor - b.valor },
}
const ORDENS_FORNECEDORES = {
  valor: { rotulo: 'Valor total', padrao: 'desc', cmp: (a, b) => a.total - b.total || compararTexto(b.nome, a.nome) },
  nome: { rotulo: 'Nome (A–Z)', padrao: 'asc', cmp: (a, b) => compararTexto(a.nome, b.nome) },
}

const ordenar = (lista, opcoes, { campo, direcao }) => {
  const sinal = direcao === 'asc' ? 1 : -1
  return lista.slice().sort((a, b) => sinal * opcoes[campo].cmp(a, b))
}

/** Botões de ordenação: clicar no critério ativo inverte a direção. */
function BotoesOrdem({ rotulo, opcoes, ordem, onChange }) {
  return (
    <div className="ordem-botoes" role="group" aria-label={rotulo}>
      <span className="fraco">{rotulo}</span>
      {Object.entries(opcoes).map(([k, o]) => {
        const ativo = k === ordem.campo
        return (
          <button key={k} type="button" className={`ordem-botao${ativo ? ' ativo' : ''}`} aria-pressed={ativo}
            title={ativo ? 'Clique para inverter a ordem' : `Ordenar por ${o.rotulo.toLowerCase()}`}
            onClick={() => onChange({ campo: k, direcao: ativo ? (ordem.direcao === 'asc' ? 'desc' : 'asc') : o.padrao })}>
            {o.rotulo}{ativo && (ordem.direcao === 'asc' ? ' ↑' : ' ↓')}
          </button>
        )
      })}
    </div>
  )
}

function TabelaGastos({ itens, mostrarFornecedor, categorias, senador }) {
  const { visiveis, restantes, mais } = useMaisItens(itens, POR_PAGINA_GASTOS)
  return (
    <>
      <div className="tabela-rolagem">
        <table className="tabela">
          <thead>
            <tr>
              <th>Data</th>
              {mostrarFornecedor && <th>Fornecedor</th>}
              <th>Documento</th>
              <th className="num">Valor</th>
              <th>Original</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((d, i) => {
              const link = linkDespesa({ senador, categoria: categorias[d.cat], codigo: d.cod, ano: d.ano, mes: d.mes })
              return (
                <tr key={`${d.cod}-${i}`} className={d.valor < 0 ? 'credito' : ''}>
                  <td className="nowrap">{d.data ? data(d.data) : `${MESES[d.mes - 1] || ''}/${d.ano}`}</td>
                  {mostrarFornecedor && (
                    <td>{d.forn[0] || 'Não informado'} <span className="fraco">{d.forn[1] || 'sem CNPJ/CPF'}</span></td>
                  )}
                  <td>
                    {d.doc ? <>nº {d.doc}</> : <span className="fraco">sem número</span>}
                    {d.det && <div className="fraco detalhamento">{d.det}</div>}
                  </td>
                  <td className="num nowrap">
                    {moeda.format(d.valor)}
                    {d.valor < 0 && <div className="fraco">crédito / estorno</div>}
                  </td>
                  <td className="nowrap">
                    {link
                      ? <a href={link.url} target="_blank" rel="noopener noreferrer"
                          title={link.comprovante ? 'Abre a despesa no Portal da Transparência do Senado, com o comprovante em PDF quando houver' : 'Abre a despesa no Portal da Transparência do Senado'}>
                          {link.comprovante ? 'Comprovante' : 'Detalhes'} ↗
                        </a>
                      : <span className="fraco" title="O Senado não publica o detalhe desta despesa">—</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {restantes > 0 && <button type="button" className="botao" onClick={mais}>Mostrar mais ({restantes} restantes)</button>}
    </>
  )
}

function Fornecedor({ f, totalCategoria, categorias, senador }) {
  const [aberto, setAberto] = useState(false)
  const [ordem, setOrdem] = useState({ campo: 'data', direcao: 'desc' })
  const itens = useMemo(() => ordenar(f.itens, ORDENS_GASTOS, ordem), [f.itens, ordem])
  return (
    <div className={`grupo-forn${aberto ? ' aberto' : ''}`}>
      <button type="button" className="grupo-forn-cab" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <span className="grupo-forn-seta" aria-hidden="true">{aberto ? '▾' : '▸'}</span>
        <span className="grupo-forn-id">
          <span className="grupo-forn-nome">{f.nome || 'Fornecedor não informado'}</span>
          <span className="fraco">{f.doc || 'sem CNPJ/CPF'} · {f.itens.length} {f.itens.length === 1 ? 'gasto' : 'gastos'}</span>
        </span>
        <span className="grupo-forn-total">
          {moeda.format(f.total)}
          {totalCategoria > 0 && (
            <span className="fraco">{(100 * f.total / totalCategoria).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da categoria</span>
          )}
        </span>
      </button>
      {aberto && (
        <div className="grupo-forn-corpo">
          {f.itens.length > 1 && <BotoesOrdem rotulo="Ordenar gastos por:" opcoes={ORDENS_GASTOS} ordem={ordem} onChange={setOrdem} />}
          <TabelaGastos itens={itens} categorias={categorias} senador={senador} />
        </div>
      )}
    </div>
  )
}

export default function ListaPorFornecedor({ lista, agrupar = true, categorias, senador }) {
  const [ordem, setOrdem] = useState({ campo: 'valor', direcao: 'desc' })
  const fornecedores = useMemo(() => agruparPorFornecedor(lista), [lista])
  const ordenados = useMemo(() => ordenar(fornecedores, ORDENS_FORNECEDORES, ordem), [fornecedores, ordem])
  const { visiveis, restantes, mais } = useMaisItens(ordenados, POR_PAGINA_FORNECEDORES)
  const totalCategoria = lista.reduce((a, d) => a + d.valor, 0)

  if (!lista.length) return <div className="nota">Nenhuma despesa com esses filtros.</div>
  if (!agrupar) return <TabelaGastos itens={lista} mostrarFornecedor categorias={categorias} senador={senador} />
  return (
    <div>
      <div className="controles-linha esquerda">
        <span className="fraco">{fornecedores.length} {fornecedores.length === 1 ? 'fornecedor' : 'fornecedores'}</span>
        {fornecedores.length > 1 && <BotoesOrdem rotulo="Ordenar fornecedores por:" opcoes={ORDENS_FORNECEDORES} ordem={ordem} onChange={setOrdem} />}
      </div>
      <div className="grupos-forn">
        {visiveis.map((f) => <Fornecedor key={f.chave} f={f} totalCategoria={totalCategoria} categorias={categorias} senador={senador} />)}
      </div>
      {restantes > 0 && <button type="button" className="botao" onClick={mais}>Mostrar mais fornecedores ({restantes} restantes)</button>}
    </div>
  )
}
