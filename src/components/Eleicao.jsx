import React from 'react'
import { carregarEleicoes, carregarMapa, carregarEmendas, useCarga } from '../dados.js'
import { CAMPOS_MUN as M, NOMES_CARGO, FAIXAS_COR, faixa, limitesPorQuantis, indicadoresEleicao, cruzarEleicaoEmendas } from '../eleicoes.js'
import { Termo, Glossario } from './Termo.jsx'

/*
 * Aba "Eleição" dos detalhes do parlamentar. O MESMO componente está no posicionamento-parlamentares
 * (src/Components/DeputadoDetalhe/Eleicao.js); só mudam as importações e o nome da Casa.
 */
const CASA = 'Senado'
const useEleicoes = (id) => { const { dados, carregando } = useCarga(() => carregarEleicoes(id), [id]); return carregando ? null : dados }
const useMapa = (uf) => { const { dados, carregando } = useCarga(() => (uf ? carregarMapa(uf) : Promise.resolve(false)), [uf]); return carregando ? null : dados }
const useEmendasDados = (id) => { const { dados } = useCarga(() => carregarEmendas(id), [id]); return dados ? dados[1] : null }

const moedaCurta = (v) => {
  const a = Math.abs(v)
  if (a >= 1e9) return `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi`
  if (a >= 1e6) return `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (a >= 1e3) return `R$ ${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`
  return `R$ ${Math.round(v).toLocaleString('pt-BR')}`
}
const int = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'))
const pct = (x, casas) => (x == null || !Number.isFinite(x) ? '—' : `${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: casas != null ? casas : (x < 0.1 ? 1 : 0) })}%`)
const titulo = (s) => String(s || '').toLowerCase().replace(/(^|[\s(/-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase())
const situacao = (s) => {
  const t = String(s || '').toUpperCase()
  if (/QP/.test(t)) return <Termo t="quociente">Eleito(a) pelo quociente partidário</Termo>
  if (/M[ÉE]DIA/.test(t)) return <Termo t="media">Eleito(a) por média</Termo>
  if (/^ELEITO/.test(t)) return 'Eleito(a)'
  if (/SUPLENTE/.test(t)) return <Termo t="suplente">Suplente (assumiu depois)</Termo>
  return titulo(s) || '—'
}
const rotuloEleicao = (r) => (r.legislatura ? `${r.legislatura}ª legislatura` : r.mandato ? `mandato ${r.mandato[0]}–${r.mandato[1]}` : '')

const MODOS = [
  ['pct', '% dos votos do município'],
  ['votos', 'Votos'],
  ['primeiro', 'Onde foi o mais votado'],
  ['emAntes', 'Emendas antes da eleição'],
  ['emMandato', 'Emendas no mandato'],
]
const modoEmendas = (modo) => modo === 'emAntes' || modo === 'emMandato'

const Mapa = ({ r, modo, cruz }) => {
  const mapa = useMapa(r.uf)
  const [sel, setSel] = React.useState(null)
  const dados = React.useMemo(() => {
    const porCod = new Map(r.mun.map((m) => [String(m[M.cod]), m]))
    const em = (cod) => (cruz && cruz.porCod.get(String(cod))) || [0, 0]
    const valorCod = (cod, m) => (modo === 'emAntes' ? em(cod)[0] : modo === 'emMandato' ? em(cod)[1]
      : !m ? 0 : modo === 'pct' ? (m[M.total] ? m[M.votos] / m[M.total] : 0) : modo === 'votos' ? m[M.votos] : m[M.primeiro])
    const valores = modoEmendas(modo) ? [...(cruz ? cruz.porCod.values() : [])].map((x) => x[modo === 'emAntes' ? 0 : 1]) : r.mun.map((m) => valorCod(m[M.cod], m))
    const lim = modo === 'primeiro' ? null : limitesPorQuantis(valores)
    return { porCod, valorCod, lim, em }
  }, [r, modo, cruz])
  if (mapa === null) return <p className="eleicao-muted">Carregando mapa…</p>
  if (!mapa) return <p className="eleicao-muted">Mapa indisponível.</p>
  const cor = (cod, m) => {
    const v = dados.valorCod(cod, m)
    if (modo === 'primeiro') return v ? FAIXAS_COR[4] : FAIXAS_COR[0]
    return modoEmendas(modo) ? CORES_EMENDA[faixa(v, dados.lim)] : FAIXAS_COR[faixa(v, dados.lim)]
  }
  const fmt = (v) => (modo === 'pct' ? pct(v, 1) : modoEmendas(modo) ? moedaCurta(v) : int(Math.round(v)))
  const coresLegenda = modoEmendas(modo) ? CORES_EMENDA : FAIXAS_COR
  const info = sel && dados.porCod.get(sel)
  const nomeSel = sel && (info ? info[M.nome] : sel)
  return (
    <div className="eleicao-mapa">
      <svg viewBox={`-4 -4 ${mapa.w + 8} ${mapa.h + 8}`} role="img" aria-label={`Mapa dos municípios de ${r.uf}`}>
        {Object.entries(mapa.m).map(([cod, [d]]) => {
          const m = dados.porCod.get(cod)
          return (
            <path key={cod} d={d} fill={cor(cod, m)} className={sel === cod ? 'sel' : ''}
              onMouseEnter={() => setSel(cod)} onClick={() => setSel(cod)}>
              <title>{m ? `${m[M.nome]}: ${int(m[M.votos])} votos (${pct(m[M.total] ? m[M.votos] / m[M.total] : null, 1)} do município)` : ''}</title>
            </path>
          )
        })}
      </svg>
      <div className="eleicao-mapa-info">
        {info ? (
          <>
            <strong>{nomeSel}</strong>: {int(info[M.votos])} votos · {pct(info[M.total] ? info[M.votos] / info[M.total] : null, 1)} dos votos nominais do município
            · {pct(r.votos ? info[M.votos] / r.votos : null, 1)} da votação do candidato{info[M.primeiro] ? ' · foi o mais votado' : ''}
            {cruz && (dados.em(sel)[0] > 0 || dados.em(sel)[1] > 0) ? <> · emendas: {moedaCurta(dados.em(sel)[0])} antes da eleição, {moedaCurta(dados.em(sel)[1])} no mandato</> : null}
          </>
        ) : <span className="eleicao-muted">Passe o mouse ou toque num município para ver os números.</span>}
      </div>
      {modo !== 'primeiro' ? (
        <div className="eleicao-legenda">
          <span><i style={{ background: coresLegenda[0] }} />{modoEmendas(modo) ? 'sem emenda' : 'sem votos'}</span>
          {coresLegenda.slice(1).map((c, i) => {
            const de = i === 0 ? 0 : dados.lim[i - 1]
            const ate = dados.lim[i]
            return <span key={c}><i style={{ background: c }} />{ate != null ? `${i === 0 ? 'até' : fmt(de) + ' a'} ${fmt(ate)}` : `acima de ${fmt(de)}`}</span>
          })}
        </div>
      ) : (
        <div className="eleicao-legenda">
          <span><i style={{ background: FAIXAS_COR[4] }} />foi o candidato mais votado do cargo</span>
          <span><i style={{ background: FAIXAS_COR[0] }} />outro candidato foi o mais votado</span>
        </div>
      )}
    </div>
  )
}

const CORES_EMENDA = ['#f1f5f9', '#fef3c7', '#fcd34d', '#f59e0b', '#d97706', '#92400e']

const Municipios = ({ r, cruz }) => {
  const [todos, setTodos] = React.useState(false)
  const com = r.mun.filter((m) => m[M.votos] > 0)
  const lista = todos ? com : com.slice(0, 10)
  return (
    <div className="eleicao-bloco">
      <h5>Municípios que mais deram votos</h5>
      <div className="eleicao-rolagem">
        <table className="eleicao-tabela">
          <thead><tr><th>Município</th><th>Votos</th><th>% do município</th><th>% da votação</th><th>Acumulado</th>
            {cruz && cruz.temAntes && <th><Termo t="antesEleicao">Emendas antes</Termo></th>}
            {cruz && cruz.temMandato && <th><Termo t="noMandato">Emendas no mandato</Termo></th>}</tr></thead>
          <tbody>
            {(() => {
              let acum = 0
              return lista.map((m) => {
                acum += m[M.votos]
                return (
                  <tr key={m[M.cod]}>
                    <td>{m[M.nome]}{m[M.primeiro] ? <span className="eleicao-1o" title="Foi o mais votado do cargo no município"> 1º</span> : null}</td>
                    <td>{int(m[M.votos])}</td>
                    <td>{pct(m[M.total] ? m[M.votos] / m[M.total] : null, 1)}</td>
                    <td>{pct(r.votos ? m[M.votos] / r.votos : null, 1)}</td>
                    <td>{pct(r.votos ? acum / r.votos : null)}</td>
                    {cruz && cruz.temAntes && <td>{(cruz.porCod.get(String(m[M.cod])) || [0])[0] ? moedaCurta(cruz.porCod.get(String(m[M.cod]))[0]) : '—'}</td>}
                    {cruz && cruz.temMandato && <td>{(cruz.porCod.get(String(m[M.cod])) || [0, 0])[1] ? moedaCurta(cruz.porCod.get(String(m[M.cod]))[1]) : '—'}</td>}
                  </tr>
                )
              })
            })()}
          </tbody>
        </table>
      </div>
      {com.length > 10 && (
        <button type="button" className="eleicao-mais" onClick={() => setTodos(!todos)}>
          {todos ? 'Mostrar menos' : `Mostrar todos (${com.length})`}
        </button>
      )}
    </div>
  )
}

/** Bloco do cruzamento com as emendas individuais do parlamentar. */
const BlocoEmendas = ({ r, cruz }) => {
  if (!cruz || (!cruz.temAntes && !cruz.temMandato)) return null
  const q = cruz.resumo
  const fa = (l) => `${l[0]}–${l[l.length - 1]}`
  return (
    <div className="eleicao-emendas">
      <h5>Votação e <Termo t="rp6">emendas individuais</Termo> do parlamentar</h5>
      <ul>
        {cruz.temAntes ? (
          <li>
            <Termo t="antesEleicao">Antes desta eleição</Termo> (orçamentos {fa(cruz.antes)}), {int(q.municipiosComEmenda)} municípios de {r.uf} receberam{' '}
            {moedaCurta(q.valorComVoto)} em emendas dele. Deles vieram <strong>{pct(q.parteDosVotos)}</strong> dos seus votos. No conjunto desses municípios teve{' '}
            <strong>{pct(q.mediaCom, 1)}</strong> dos votos nominais, contra <strong>{pct(q.mediaSem, 1)}</strong> no conjunto dos que não receberam.
          </li>
        ) : <li>Nenhuma emenda individual deste parlamentar nesta Casa nos orçamentos {fa(cruz.antes)}, antes desta eleição (por exemplo, por não ter mandato na época){r.ano < 2018 ? '; os dados do Portal começam no orçamento de 2015' : ''}.</li>}
        {cruz.temMandato
          ? <li><Termo t="noMandato">No mandato conquistado</Termo> (orçamentos {fa(cruz.mandato)}), as emendas pagas a municípios somam {moedaCurta(cruz.totalMandato)}.</li>
          : null}
      </ul>
      <p className="eleicao-muted">Os dois dados lado a lado não provam relação de causa: municípios onde o parlamentar já tinha base eleitoral também tendem a receber suas emendas. Valores pagos a prefeituras e fundos municipais.</p>
    </div>
  )
}

const Resultado = ({ r, emendas }) => {
  const [modo, setModo] = React.useState('pct')
  const x = indicadoresEleicao(r)
  const cruz = React.useMemo(() => (emendas ? cruzarEleicaoEmendas(r, emendas) : null), [r, emendas])
  const modos = MODOS.filter(([k]) => !modoEmendas(k) || (cruz && (k === 'emAntes' ? cruz.temAntes : cruz.temMandato)))
  return (
    <div className="eleicao-ano">
      {r.suplenteDe && (
        <p className="eleicao-aviso">
          Assumiu como {String(r.suplencia || 'suplente').toLowerCase()} na chapa de <strong>{titulo(r.suplenteDe)}</strong>.
          O suplente não recebe votos próprios: os números abaixo são da votação do titular.
        </p>
      )}
      <div className="eleicao-cartoes">
        <div><span>Votos</span><strong>{int(r.votos)}</strong></div>
        <div><span>Dos <Termo t="votosNominais">votos nominais</Termo> em {r.uf}</span><strong>{pct(x.pctEstado, 1)}</strong></div>
        <div><span>Posição no estado</span><strong>{r.posicao}º</strong><em>de {int(r.candidatos)} candidatos · {int(r.eleitos)} {r.eleitos === 1 ? 'vaga' : 'vagas'}</em></div>
        <div><span>Resultado</span><strong className="eleicao-sit">{situacao(r.situacao)}</strong></div>
      </div>
      <p className="eleicao-candidato">
        {titulo(r.urna)} ({r.partido}, nº {r.numero}){r.nome && r.nome !== r.urna ? ` — ${titulo(r.nome)}` : ''}
        {r.coligacao && r.coligacao !== r.partido ? <span className="eleicao-muted"> · <Termo t="coligacao">{r.coligacao}</Termo></span> : null}
      </p>
      <ul className="eleicao-indicadores">
        <li>Teve votos em <strong>{int(x.municipios)}</strong> de {int(x.municipiosEstado)} municípios e foi o <Termo t="maisVotado">mais votado do cargo</Termo> em <strong>{int(x.primeiroEm)}</strong>.</li>
        <li><Termo t="concentracao">Concentração</Termo>: metade dos votos veio de <strong>{int(x.metade)}</strong> {x.metade === 1 ? 'município' : 'municípios'}; os 10 que mais deram votos somam <strong>{pct(x.pct10)}</strong> e o maior, <strong>{pct(x.pctMaior)}</strong>.</li>
      </ul>
      <div className="eleicao-chips eleicao-modos" role="group" aria-label="O que o mapa mostra">
        {modos.map(([k, rot]) => <button type="button" key={k} className={modo === k ? 'sel' : ''} onClick={() => setModo(k)}>{rot}</button>)}
      </div>
      <Mapa r={r} modo={modo} cruz={cruz} />
      <BlocoEmendas r={r} cruz={cruz} />
      <Municipios r={r} cruz={cruz} />
    </div>
  )
}

const Eleicao = ({ parlamentar }) => {
  const d = useEleicoes(parlamentar.id)
  const emendas = useEmendasDados(parlamentar.id)
  const lista = (d && d.eleicoes) || []
  const [ano, setAno] = React.useState(null)
  React.useEffect(() => { setAno(null) }, [parlamentar.id])
  if (d === null) return <p className="eleicao-muted">Carregando votação…</p>
  const sel = lista.find((r) => r.ano === ano) || lista[lista.length - 1]
  return (
    <section className="eleicao">
      <p className="eleicao-intro">
        Votação em cada eleição que levou ao cargo, por município, segundo o Tribunal Superior Eleitoral. Os percentuais usam os{' '}
        <Termo t="votosNominais">votos nominais</Termo> do cargo (sem <Termo t="legenda">votos de legenda</Termo>, brancos e nulos).
        Quando há dados, os municípios mostram também as emendas individuais do parlamentar (aba "Emendas").
      </p>
      {!lista.length ? (
        <p className="eleicao-muted">Nenhuma votação encontrada nos dados do TSE para este parlamentar (há dados por município desde a eleição de 1994).</p>
      ) : (
        <>
          <div className="eleicao-chips" role="group" aria-label="Eleição">
            {lista.map((r) => (
              <button type="button" key={`${r.ano}-${r.legislatura || r.mandato}`} className={r === sel ? 'sel' : ''} onClick={() => setAno(r.ano)}>
                {r.ano} · {int(r.votos)} votos{r.suplenteDe ? ' (titular)' : ''}
                <small>{NOMES_CARGO[r.cargo]} · {rotuloEleicao(r)}</small>
              </button>
            ))}
          </div>
          {sel && <Resultado key={`${sel.ano}-${sel.uf}`} r={sel} emendas={emendas || null} />}
        </>
      )}
      <Glossario titulo="Glossário: termos desta aba" termos={['votosNominais', 'legenda', 'quociente', 'media', 'suplente', 'coligacao', 'maisVotado', 'concentracao', 'rp6', 'antesEleicao', 'noMandato', 'pago']} />
      <details className="eleicao-notas">
        <summary>Sobre estes dados</summary>
        <ul>
          <li>Fonte: TSE, Portal de Dados Abertos, "Votação nominal por município e zona" das eleições gerais de 1994 a 2026. Mapas: malha municipal do IBGE.</li>
          <li>O candidato é ligado ao parlamentar da {CASA} pelo nome (de urna ou civil), pelo estado e pelo ano da eleição.</li>
          <li>Na eleição de 1998 o arquivo do TSE não traz o Distrito Federal.</li>
          <li>"Mais votado" compara os candidatos ao mesmo cargo em cada município.</li>
          <li>Emendas: valor pago a prefeituras e fundos municipais por emendas individuais do parlamentar (Portal da Transparência, desde o orçamento de 2015). "Antes da eleição" são os quatro orçamentos até o ano da eleição; "no mandato", os orçamentos emendados durante o mandato conquistado. Os municípios são comparados pelo nome.</li>
        </ul>
      </details>
    </section>
  )
}

export default Eleicao
