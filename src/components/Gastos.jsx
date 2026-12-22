import { useMemo, useState } from 'react'
import { carregarDespesas, useCarga, useFonte } from '../dados.js'
import { BarraCategorias, Carregando, Colunas, Erro, NotaAnosAoVivo, useMaisItens } from './ui.jsx'
import { MESES, PRIMEIRO_ANO_COMPROVANTE, PRIMEIRO_ANO_DETALHE, corCategoria, data, linkDespesa, moeda, moedaCurta, pct, rotuloCategoria } from '../formato.js'

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function Gastos({ senador: s, indice, anoInicial }) {
  const anos = Object.keys(s.g || {}).map(Number).sort((a, b) => a - b)
  const [ano, setAno] = useState(anos.includes(anoInicial) ? anoInicial : anos[anos.length - 1])
  const { modo } = useFonte()

  if (!anos.length) {
    return (
      <div>
        <div className="nota">Sem gastos da cota parlamentar registrados{modo === 'api' ? ' nos anos carregados' : ''} (a série começa em 2008).</div>
        <NotaAnosAoVivo tipo="ceaps" />
      </div>
    )
  }
  const anoMostrado = s.g[ano] ? ano : anos[anos.length - 1]

  const g = s.g[anoMostrado]
  const porAno = anos.map((a) => ({ chave: a, rotulo: String(a), valor: s.g[a][0] }))
  const totalGeral = anos.reduce((acc, a) => acc + s.g[a][0], 0)

  return (
    <div>
      <div className="detalhe-bloco">
        <h3>Total por ano <span className="fraco">· {moeda.format(totalGeral)} de {anos[0]} a {anos[anos.length - 1]}</span></h3>
        <Colunas itens={porAno} selecionado={anoMostrado} onSelect={setAno} />
        <p className="nota">Clique num ano para ver o detalhamento.</p>
        <NotaAnosAoVivo tipo="ceaps" />
      </div>

      <div className="detalhe-bloco">
        <h3>{anoMostrado}: {moeda.format(g[0])}</h3>
        <BarraCategorias partes={g[1]} categorias={indice.categorias} altura={14} />
        <table className="tabela-categorias">
          <tbody>
            {g[1].map(([c, v]) => (
              <tr key={c} title={indice.categorias[c]}>
                <td><span className="amostra" style={{ background: corCategoria(c) }} />{rotuloCategoria(indice.categorias[c])}</td>
                <td className="num">{moeda.format(v)}</td>
                <td className="num fraco">{pct(v / (g[0] || 1))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <DespesasDoAno key={`${s.id}-${anoMostrado}`} id={s.id} ano={anoMostrado} categorias={indice.categorias} />
    </div>
  )
}

function DespesasDoAno({ id, ano, categorias }) {
  const { dados, erro, carregando } = useCarga(() => carregarDespesas(id, ano), [id, ano])
  const [cat, setCat] = useState('')
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState('data')

  const filtradas = useMemo(() => {
    if (!dados) return []
    const termo = normalizar(busca.trim())
    const l = dados.d.filter((d) =>
      (cat === '' || d[1] === Number(cat)) &&
      (!termo || normalizar(`${dados.f[d[2]][0]} ${dados.f[d[2]][1]} ${d[6]}`).includes(termo)))
    if (ordem === 'valor') l.sort((a, b) => b[3] - a[3])
    else l.sort((a, b) => (b[4] || '').localeCompare(a[4] || ''))
    return l
  }, [dados, cat, busca, ordem])

  const fornecedores = useMemo(() => {
    if (!dados) return []
    const m = new Map()
    for (const d of filtradas) m.set(d[2], (m.get(d[2]) || 0) + d[3])
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
  }, [dados, filtradas])

  if (carregando) return <Carregando texto={`Carregando as despesas de ${ano}…`} />
  if (erro) return <Erro erro={erro} />

  const totalFiltrado = filtradas.reduce((a, d) => a + d[3], 0)
  const usadas = [...new Set(dados.d.map((d) => d[1]))].sort((a, b) => a - b)

  return (
    <>
      <div className="detalhe-bloco">
        <h3>Por mês em {ano}</h3>
        <Colunas itens={dados.m.map((v, i) => ({ chave: i, rotulo: MESES[i], valor: v }))} formatar={(v) => moeda.format(v)} />
      </div>

      <div className="detalhe-bloco">
        <h3>Despesas de {ano} <span className="fraco">· {filtradas.length} de {dados.d.length} · {moeda.format(totalFiltrado)}</span></h3>
        <div className="controles-linha esquerda">
          <label className="controle">
            <span>Categoria</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">Todas</option>
              {usadas.map((c) => <option key={c} value={c}>{rotuloCategoria(categorias[c])}</option>)}
            </select>
          </label>
          <label className="controle busca">
            <span>Fornecedor ou detalhe</span>
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, CNPJ/CPF, voo…" />
          </label>
          <label className="controle">
            <span>Ordem</span>
            <select value={ordem} onChange={(e) => setOrdem(e.target.value)}>
              <option value="data">Mais recentes</option>
              <option value="valor">Maior valor</option>
            </select>
          </label>
        </div>

        {fornecedores.length > 1 && (
          <details className="fornecedores">
            <summary>Principais fornecedores{cat !== '' || busca ? ' (com o filtro)' : ''}</summary>
            <ol>
              {fornecedores.map(([f, v]) => (
                <li key={f}><span>{dados.f[f][0] || 'Não informado'} <span className="fraco">{dados.f[f][1]}</span></span><span className="num">{moedaCurta.format(v)}</span></li>
              ))}
            </ol>
          </details>
        )}

        <p className="nota nota-esquerda">
          {ano >= PRIMEIRO_ANO_COMPROVANTE
            ? 'Clique em "Comprovante" para abrir a despesa no Portal da Transparência do Senado, com a nota fiscal, o recibo ou a fatura digitalizados (quando o senador os apresentou).'
            : ano >= PRIMEIRO_ANO_DETALHE
              ? `Clique em "Detalhes" para abrir a despesa no Portal da Transparência do Senado. O Senado publica os comprovantes digitalizados a partir de ${PRIMEIRO_ANO_COMPROVANTE}.`
              : `O Senado só publica o detalhe de cada despesa a partir de ${PRIMEIRO_ANO_DETALHE} (e os comprovantes digitalizados a partir de ${PRIMEIRO_ANO_COMPROVANTE}).`}
        </p>
        <ListaDespesas key={`${cat}|${busca}|${ordem}`} lista={filtradas} fornecedores={dados.f} categorias={categorias} senador={id} ano={ano} />
      </div>
    </>
  )
}

function ListaDespesas({ lista, fornecedores, categorias, senador, ano }) {
  const { visiveis, restantes, mais } = useMaisItens(lista, 50)
  if (!lista.length) return <div className="nota">Nenhuma despesa com esse filtro.</div>
  return (
    <>
      <div className="tabela-rolagem">
        <table className="tabela">
          <thead>
            <tr><th>Data</th><th>Fornecedor</th><th>Categoria</th><th className="num">Valor</th><th>Documento</th></tr>
          </thead>
          <tbody>
            {visiveis.map((d, i) => {
              const link = linkDespesa({ senador, categoria: categorias[d[1]], codigo: d[7], ano, mes: d[0] })
              return (
              <tr key={`${d[7]}-${i}`}>
                <td className="nowrap">{d[4] ? data(d[4]) : `${MESES[d[0] - 1] || ''}`}</td>
                <td>
                  {fornecedores[d[2]][0] || 'Não informado'} <span className="fraco">{fornecedores[d[2]][1]}</span>
                  {d[6] && <div className="fraco detalhamento">{d[6]}</div>}
                </td>
                <td><span className="amostra" style={{ background: corCategoria(d[1]) }} />{rotuloCategoria(categorias[d[1]])}</td>
                <td className="num nowrap">{moeda.format(d[3])}</td>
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
