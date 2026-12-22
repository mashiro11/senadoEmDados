// Aba "Gastos da cota" do senador.
//
// Um único conjunto de filtros (legislatura, ano, mês, categoria, fornecedor) define tudo o que
// aparece: o total, o gráfico, a divisão por categoria, os principais fornecedores e a lista.
// Os gráficos e a tabela de categorias também são controles: clicar num ano, num mês ou numa
// categoria ajusta os filtros correspondentes (e clicar de novo desfaz).
import { useMemo, useState } from 'react'
import { carregarDespesas, useCarga, useFonte } from '../dados.js'
import { BarraCategorias, Carregando, Colunas, Erro, LegendaCategorias, NotaAnosAoVivo, Segmentado, useMaisItens } from './ui.jsx'
import {
  MESES, PRIMEIRO_ANO_COMPROVANTE, PRIMEIRO_ANO_DETALHE, corCategoria, data, linkDespesa, moeda, moedaCurta, pct, rotuloCategoria,
} from '../formato.js'
import { cotaAnual, cotaMensal } from '../cota.js'

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Legislatura de um ano de gastos: a 57ª corresponde a 2023–2026 (a 53ª a 2007–2010).
// (A legislatura começa em fevereiro; os gastos de janeiro ficam com o ano em que ocorreram.)
const legislaturaDoAno = (ano) => 57 + Math.floor((ano - 2023) / 4)
const anosDaLegislatura = (leg) => {
  const inicio = 2023 + 4 * (leg - 57)
  return [inicio, inicio + 1, inicio + 2, inicio + 3]
}
const TODAS = 'todas'

/** Despesas de vários anos, como objetos (ano incluído). */
const useDespesas = (id, anos) =>
  useCarga(
    () =>
      Promise.all(anos.map((ano) => carregarDespesas(id, ano).then((arq) => ({ ano, arq })))).then((arquivos) =>
        arquivos.flatMap(({ ano, arq }) =>
          arq.d.map((d) => ({
            ano, mes: d[0], cat: d[1], forn: arq.f[d[2]] || ['', ''], valor: d[3], data: d[4], doc: d[5], det: d[6], cod: d[7],
          })))),
    [id, anos.join(',')]
  )

/** Soma por categoria: [[categoria, valor], ...] */
const porCategoria = (linhas) => {
  const m = new Map()
  for (const l of linhas) m.set(l.cat, (m.get(l.cat) || 0) + l.valor)
  return [...m.entries()]
}

export default function Gastos({ senador: s, indice, anoInicial }) {
  const { modo } = useFonte()
  const anos = Object.keys(s.g || {}).map(Number).sort((a, b) => a - b)
  const legs = [...new Set(anos.map(legislaturaDoAno))]

  // Filtros (a "fonte da verdade" de tudo o que aparece na aba)
  const anoPadrao = anos.includes(anoInicial) ? anoInicial : anos[anos.length - 1]
  const [leg, setLeg] = useState(anoPadrao ? legislaturaDoAno(anoPadrao) : null)
  const [ano, setAno] = useState(anoPadrao ?? null) // null = toda a legislatura
  const [mes, setMes] = useState(null) // 1–12; null = o ano todo
  const [cat, setCat] = useState(null) // índice da categoria; null = todas
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState('data')
  const [grafico, setGrafico] = useState('ano') // ano | mes | nenhum

  const anosDoEscopo = leg === TODAS ? anos : anos.filter((a) => legislaturaDoAno(a) === leg)
  const { dados: linhas, erro, carregando } = useDespesas(s.id, anosDoEscopo)

  const termo = normalizar(busca.trim())
  const passaBusca = (l) => !termo || normalizar(`${l.forn[0]} ${l.forn[1]} ${l.det} ${l.doc}`).includes(termo)
  const noPeriodo = (l) => (ano == null || l.ano === ano) && (mes == null || l.mes === mes)

  // Base dos gráficos: escopo + categoria + busca (ano e mês são o que se escolhe no gráfico)
  const base = useMemo(() => (linhas || []).filter((l) => (cat == null || l.cat === cat) && passaBusca(l)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linhas, cat, termo])
  // Base da tabela de categorias: escopo + período + busca (a categoria é o que se escolhe nela)
  const baseCategorias = useMemo(() => (linhas || []).filter((l) => noPeriodo(l) && passaBusca(l)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linhas, ano, mes, termo])
  // Lista: todos os filtros
  const filtradas = useMemo(() => {
    const l = base.filter(noPeriodo)
    if (ordem === 'valor') l.sort((a, b) => b.valor - a.valor)
    else l.sort((a, b) => (b.data || '').localeCompare(a.data || '') || b.ano - a.ano || b.mes - a.mes)
    return l
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, ano, mes, ordem])

  if (!anos.length) {
    return (
      <div>
        <div className="nota">Sem gastos da cota parlamentar registrados{modo === 'api' ? ' nos anos carregados' : ''} (a série começa em 2008).</div>
        <NotaAnosAoVivo tipo="ceaps" />
      </div>
    )
  }

  // ---- ações (filtros e cliques nos gráficos) -------------------------------------------
  const escolherLeg = (v) => {
    setLeg(v === TODAS ? TODAS : Number(v))
    setAno(null)
    setMes(null)
  }
  const escolherAno = (a) => {
    // um ano de outra legislatura muda também a legislatura
    if (a != null && leg !== TODAS && legislaturaDoAno(a) !== leg) setLeg(legislaturaDoAno(a))
    setAno(a)
    setMes(null)
  }
  const clicarAno = (a) => (ano === a && mes == null ? escolherAno(null) : escolherAno(a))
  const clicarMes = (chave) => {
    const [a, m] = chave.split('-').map(Number)
    if (ano === a && mes === m) setMes(null)
    else {
      escolherAno(a)
      setMes(m)
    }
  }
  const limpar = () => {
    setAno(null)
    setMes(null)
    setCat(null)
    setBusca('')
  }
  const temFiltro = ano != null || mes != null || cat != null || termo

  // ---- dados dos gráficos ----------------------------------------------------------------
  const somar = (lista) => lista.reduce((a, l) => a + l.valor, 0)
  const colunasAno = anosDoEscopo.map((a) => {
    const doAno = base.filter((l) => l.ano === a)
    return { chave: a, rotulo: String(a), valor: somar(doAno), partes: porCategoria(doAno) }
  })
  const anosDoGraficoMensal = ano != null ? [ano] : anosDoEscopo
  const colunasMes = anosDoGraficoMensal.flatMap((a) => MESES.map((nome, i) => {
    const doMes = base.filter((l) => l.ano === a && l.mes === i + 1)
    const varios = anosDoGraficoMensal.length > 1
    return {
      chave: `${a}-${i + 1}`,
      rotulo: varios ? (i === 0 ? String(a) : '') : nome,
      dica: `${nome}/${a}`,
      valor: somar(doMes),
      partes: porCategoria(doMes),
    }
  }))

  const partesCategorias = porCategoria(baseCategorias).sort((a, b) => b[1] - a[1])
  const totalCategorias = somar(baseCategorias)
  const total = somar(filtradas)
  const usadas = new Set((linhas || []).map((l) => l.cat))

  const fornecedores = (() => {
    const m = new Map()
    for (const l of filtradas) {
      const k = `${l.forn[0]}|${l.forn[1]}`
      const f = m.get(k) || { nome: l.forn[0], doc: l.forn[1], valor: 0, n: 0 }
      f.valor += l.valor
      f.n++
      m.set(k, f)
    }
    return [...m.values()].sort((a, b) => b.valor - a.valor).slice(0, 10)
  })()

  const descricaoPeriodo = [
    mes != null ? `${MESES[mes - 1]}/${ano}` : ano != null ? String(ano) : leg === TODAS ? `${anos[0]}–${anos[anos.length - 1]}` : `${leg}ª legislatura`,
    cat != null && rotuloCategoria(indice.categorias[cat]),
    termo && `"${busca.trim()}"`,
  ].filter(Boolean).join(' · ')

  const anosVisiveis = anosDoEscopo
  const comprovantes = anosVisiveis.some((a) => a >= PRIMEIRO_ANO_COMPROVANTE)
  const detalhes = anosVisiveis.some((a) => a >= PRIMEIRO_ANO_DETALHE)

  return (
    <div>
      {/* Filtros: tudo abaixo segue estes campos; os gráficos e a tabela de categorias também os ajustam */}
      <div className="detalhe-bloco filtros-gastos">
        <div className="controles-linha esquerda">
          <label className="controle">
            <span>Legislatura</span>
            <select value={leg} onChange={(e) => escolherLeg(e.target.value)}>
              {legs.slice().reverse().map((l) => {
                const [i, , , f] = anosDaLegislatura(l)
                return <option key={l} value={l}>{l}ª ({i}–{f})</option>
              })}
              {legs.length > 1 && <option value={TODAS}>Todo o período ({anos[0]}–{anos[anos.length - 1]})</option>}
            </select>
          </label>
          <label className="controle">
            <span>Ano</span>
            <select value={ano ?? ''} onChange={(e) => escolherAno(e.target.value ? Number(e.target.value) : null)}>
              <option value="">{leg === TODAS ? 'Todos' : 'Toda a legislatura'}</option>
              {anosDoEscopo.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <label className="controle">
            <span>Mês</span>
            <select value={mes ?? ''} disabled={ano == null} title={ano == null ? 'Escolha um ano para filtrar por mês' : undefined}
              onChange={(e) => setMes(e.target.value ? Number(e.target.value) : null)}>
              <option value="">O ano todo</option>
              {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </label>
          <label className="controle">
            <span>Categoria</span>
            <select value={cat ?? ''} onChange={(e) => setCat(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">Todas</option>
              {indice.categorias.map((c, i) => (usadas.has(i) ? <option key={i} value={i}>{rotuloCategoria(c)}</option> : null))}
            </select>
          </label>
          <label className="controle busca">
            <span>Fornecedor ou detalhe</span>
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, CNPJ/CPF, voo…" />
          </label>
          {temFiltro && <button type="button" className="link limpar" onClick={limpar}>Limpar filtros</button>}
        </div>
        <NotaAnosAoVivo tipo="ceaps" />
      </div>

      {carregando && <Carregando texto="Carregando as despesas…" />}
      {erro && <Erro erro={erro} />}
      {linhas && (
        <>
          <div className="detalhe-bloco">
            <h3 className="total-filtro">
              {moeda.format(total)} <span className="fraco">· {filtradas.length} despesas · {descricaoPeriodo}</span>
            </h3>
            {(() => {
              // Uso da cota no período (só sem filtro de categoria/fornecedor, e se a tabela do período for conhecida)
              if (cat != null || termo || ano == null) return null
              const limite = mes != null ? cotaMensal(s.uf, ano, mes) : cotaAnual(s.uf, ano)
              if (!limite) return null
              return (
                <div className="uso-cota" title="Gasto do período dividido pela cota do estado no mesmo período. Para quem exerceu só parte do período, a proporção é sobre o período inteiro.">
                  <div className="barra" style={{ height: 8 }}>
                    <div className="barra-preenchida" style={{ width: `${Math.min(total / limite, 1) * 100}%` }}><span style={{ width: '100%', background: total > limite ? '#c2452d' : '#1d4f9e' }} /></div>
                  </div>
                  <span className="nota nota-esquerda">
                    {pct(total / limite)} da cota {mes != null ? `de ${MESES[mes - 1]}/${ano}` : `de ${ano}`} ({moeda.format(limite)} para {s.uf})
                  </span>
                </div>
              )
            })()}

            <div className="grafico-cab">
              <Segmentado rotulo="Gráfico" valor={grafico} onChange={setGrafico}
                opcoes={[['ano', 'Por ano'], ['mes', 'Por mês'], ['nenhum', 'Sem gráfico']]} />
              {grafico !== 'nenhum' && (
                <span className="nota">
                  {grafico === 'ano' ? 'Clique num ano para filtrar os gastos daquele ano.' : 'Clique num mês para filtrar os gastos daquele mês.'}
                  {' '}Clique de novo para desfazer.
                </span>
              )}
            </div>
            {grafico === 'ano' && (
              <Colunas itens={colunasAno} selecionado={mes == null ? ano : null} onSelect={clicarAno} categorias={indice.categorias} />
            )}
            {grafico === 'mes' && (
              <Colunas itens={colunasMes} selecionado={ano != null && mes != null ? `${ano}-${mes}` : null}
                onSelect={clicarMes} categorias={indice.categorias} denso={anosDoGraficoMensal.length > 1} />
            )}
            {grafico !== 'nenhum' && <LegendaCategorias categorias={indice.categorias} usadas={usadas} />}
          </div>

          <div className="detalhe-bloco">
            <h3>Por categoria <span className="fraco">· clique numa categoria para filtrar</span></h3>
            <BarraCategorias partes={partesCategorias} categorias={indice.categorias} altura={14} />
            <table className="tabela-categorias tabela-clicavel">
              <tbody>
                {partesCategorias.map(([c, v]) => (
                  <tr key={c} title={indice.categorias[c]} className={cat === c ? 'ativa' : cat != null ? 'apagada' : ''}
                    onClick={() => setCat(cat === c ? null : c)} tabIndex={0}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setCat(cat === c ? null : c))}>
                    <td><span className="amostra" style={{ background: corCategoria(c) }} />{rotuloCategoria(indice.categorias[c])}</td>
                    <td className="num">{moeda.format(v)}</td>
                    <td className="num fraco">{pct(v / (totalCategorias || 1))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="detalhe-bloco">
            <div className="controles-linha esquerda lista-cab">
              <h3>Despesas <span className="fraco">· {filtradas.length}</span></h3>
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
                <summary>Principais fornecedores ({descricaoPeriodo})</summary>
                <ol>
                  {fornecedores.map((f) => (
                    <li key={`${f.nome}|${f.doc}`}>
                      <button type="button" className="link" title="Filtrar por este fornecedor" onClick={() => setBusca(f.doc || f.nome)}>
                        {f.nome || 'Não informado'}
                      </button>{' '}
                      <span className="fraco">{f.doc} · {f.n} despesa(s)</span>
                      <span className="num">{moedaCurta.format(f.valor)}</span>
                    </li>
                  ))}
                </ol>
              </details>
            )}

            <p className="nota nota-esquerda">
              {comprovantes
                ? `"Comprovante" abre a despesa no Portal da Transparência do Senado, com a nota fiscal, o recibo ou a fatura digitalizados (a partir de ${PRIMEIRO_ANO_COMPROVANTE}, quando apresentados).`
                : detalhes
                  ? `"Detalhes" abre a despesa no Portal da Transparência do Senado; os comprovantes digitalizados existem a partir de ${PRIMEIRO_ANO_COMPROVANTE}.`
                  : `O Senado só publica o detalhe de cada despesa a partir de ${PRIMEIRO_ANO_DETALHE}.`}
            </p>
            <ListaDespesas key={`${leg}|${ano}|${mes}|${cat}|${termo}|${ordem}`} lista={filtradas} categorias={indice.categorias} senador={s.id} />
          </div>
        </>
      )}
    </div>
  )
}

function ListaDespesas({ lista, categorias, senador }) {
  const { visiveis, restantes, mais } = useMaisItens(lista, 50)
  if (!lista.length) return <div className="nota">Nenhuma despesa com esses filtros.</div>
  return (
    <>
      <div className="tabela-rolagem">
        <table className="tabela">
          <thead>
            <tr><th>Data</th><th>Fornecedor</th><th>Categoria</th><th className="num">Valor</th><th>Documento</th></tr>
          </thead>
          <tbody>
            {visiveis.map((d, i) => {
              const link = linkDespesa({ senador, categoria: categorias[d.cat], codigo: d.cod, ano: d.ano, mes: d.mes })
              return (
                <tr key={`${d.cod}-${i}`}>
                  <td className="nowrap">{d.data ? data(d.data) : `${MESES[d.mes - 1] || ''}/${d.ano}`}</td>
                  <td>
                    {d.forn[0] || 'Não informado'} <span className="fraco">{d.forn[1]}</span>
                    {d.det && <div className="fraco detalhamento">{d.det}</div>}
                  </td>
                  <td><span className="amostra" style={{ background: corCategoria(d.cat) }} />{rotuloCategoria(categorias[d.cat])}</td>
                  <td className="num nowrap">{moeda.format(d.valor)}</td>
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
