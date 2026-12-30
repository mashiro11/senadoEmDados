import React from 'react'
import { carregarEmendas, carregarEleicoes, useCarga } from '../dados.js'
import {
  GRUPOS, ORDEM_GRUPOS, NOMES_TIPO_APOIO, indicadoresDoAno, separarMunicipio, urlFavorecido, formatarCnpj,
  urlConsultaAutor, urlConsultaApoiador, linhasApoio, urlEmpenho,
} from '../emendas.js'
import { chaveMunicipio, eleicaoDoOrcamento, eleicaoDoAno, votacaoPorMunicipio } from '../eleicoes.js'
import { Termo, Glossario } from './Termo.jsx'

/*
 * Aba "Emendas" dos detalhes do parlamentar. O MESMO componente está no posicionamento-parlamentares
 * (src/Components/DeputadoDetalhe/Emendas.js); só mudam as importações e o nome da Casa.
 */
const CASA = 'Senado'
const PARLAMENTARES = 'senadores'
/** { indice, dados }: null enquanto carrega; false = indisponível / sem emendas. */
const useEmendas = (id) => {
  const { dados } = useCarga(() => carregarEmendas(id), [id])
  return dados ? { indice: dados[0], dados: dados[1] } : { indice: null, dados: null }
}
const useEleicoes = (id) => useCarga(() => carregarEleicoes(id), [id]).dados

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const moedaCurta = (v) => {
  const a = Math.abs(v)
  if (a >= 1e9) return `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi`
  if (a >= 1e6) return `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (a >= 1e3) return `R$ ${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`
  return moeda.format(v)
}
const pct = (x) => (x == null || !Number.isFinite(x) ? '—' : `${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: x < 0.1 ? 1 : 0 })}%`)
const int = (n) => Number(n).toLocaleString('pt-BR')
const data = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '')
const titulo = (s) => String(s || '').toLowerCase().replace(/(^|[\s(/-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase())

/** Texto todo em maiúsculas vira frase ("AQUISICAO DE TRATORES (MAC)" -> "Aquisicao de tratores (MAC)"). */
const frase = (t) => {
  const x = String(t || '').trim()
  if (x !== x.toUpperCase()) return x
  return x.toLowerCase().replace(/^./, (c) => c.toUpperCase()).replace(/\(([a-zà-ÿ]{2,6})\)/g, (m, g) => `(${g.toUpperCase()})`)
}
/** "BARRA DO GARÇAS/MT" -> "Barra do Garças/MT" */
const local = (l) => { const i = String(l).lastIndexOf('/'); return i < 0 ? titulo(l) : `${titulo(l.slice(0, i))}/${l.slice(i + 1).toUpperCase()}` }

const TERMO_GRUPO = { p: 'entidade', c: 'empresa', b: 'bancoBrasil' }
const TERMO_APOIO = { RP8: 'rp8', RP9: 'rp9' }

const Barra = ({ valor, max }) => (
  <span className="emendas-barra"><span style={{ width: `${max ? Math.max(1, (valor / max) * 100) : 0}%` }} /></span>
)

/** Lista dos maiores (até `n`, com "ver mais"). itens: [[rótulo, valor, extra]] */
const Maiores = ({ titulo: t, itens, total, n = 8, vazio }) => {
  const [todos, setTodos] = React.useState(false)
  if (!itens.length) return vazio ? <p className="emendas-muted">{vazio}</p> : null
  const max = itens[0][1]
  const lista = todos ? itens : itens.slice(0, n)
  return (
    <div className="emendas-bloco">
      <h5>{t}</h5>
      <table className="emendas-lista">
        <tbody>
          {lista.map(([rot, v, extra], i) => (
            <tr key={i}>
              <td className="emendas-rot">{rot}{extra && <div className="emendas-muted">{extra}</div>}</td>
              <td className="emendas-val">{moedaCurta(v)}{total ? <span className="emendas-muted"> · {pct(v / total)}</span> : null}</td>
              <td className="emendas-bar"><Barra valor={v} max={max} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {itens.length > n && (
        <button type="button" className="emendas-mais" onClick={() => setTodos(!todos)}>
          {todos ? 'Mostrar menos' : `Mostrar todos (${itens.length})`}
        </button>
      )}
    </div>
  )
}

/** Textos longos (descrições) recolhidos atrás de um botão. */
const Descricoes = ({ textos, rotulo = 'Ver descrição' }) => {
  const [aberto, setAberto] = React.useState(false)
  if (!textos || !textos.length) return null
  return (
    <>
      <button type="button" className="emendas-desc-bt" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? 'Ocultar descrição' : rotulo}</button>
      {aberto && <ul className="emendas-desc">{textos.map((t, i) => <li key={i}>{t}</li>)}</ul>}
    </>
  )
}

/** Favorecidos; com os documentos da API (docsAno), o destino do gasto e a descrição da compra de cada empresa. */
const entidades = (obj, docsAno) => Object.entries(obj || {}).sort((a, b) => b[1][2] - a[1][2]).map(([cod, [nome, uf, v]]) => {
  const url = urlFavorecido(cod)
  const doc = docsAno && docsAno[String(cod).replace(/\D/g, '')]
  const destinos = doc ? Object.entries(doc.d).sort((a, b) => b[1] - a[1]) : []
  const extra = (
    <>
      {formatarCnpj(cod)}{uf ? ` · sede em ${uf}` : ''}
      {destinos.length > 0 && (
        <div><Termo t="regionalizacao">Destino</Termo>: {destinos.slice(0, 3).map(([l, x]) => `${local(l)} (${moedaCurta(x)})`).join('; ')}{destinos.length > 3 ? ` e mais ${destinos.length - 3}` : ''}</div>
      )}
      {doc && <Descricoes textos={doc.o.map(frase)} rotulo="Ver descrição da compra (nota de empenho)" />}
    </>
  )
  return [url ? <a href={url} target="_blank" rel="noopener noreferrer">{titulo(nome)}</a> : titulo(nome), v, extra]
})

const destinoLocal = (k) => { const [m, u] = separarMunicipio(k); return m ? `${titulo(m)}${u ? ` (${u})` : ''}` : u }

/** Para que foi o dinheiro: convênios, repasses/parcerias e planos das transferências especiais. */
const Finalidades = ({ d }) => {
  const [todos, setTodos] = React.useState(false)
  const conv = Object.entries(d.conv || {}).map(([num, [convenente, objeto, local, v, data]]) => ({ tipo: 'convenio', rot: 'Convênio', objeto, quem: titulo(convenente), onde: titulo(local), v, info: `nº ${num}${data ? ` · ${data}` : ''}` }))
  const parc = Object.entries(d.parc || {}).map(([cod, [ben, local, objeto, v, sit, rep]]) => ({ tipo: 'parceria', rot: 'Repasse/parceria', objeto, quem: titulo(ben), onde: destinoLocal(local), v, info: [sit, rep && titulo(rep)].filter(Boolean).join(' · ') }))
  const pix = Object.entries((d.pix && d.pix.obj) || {}).flatMap(([cnpj, objs]) => {
    const b = d.pix.ben[cnpj]
    return b ? [{ tipo: 'pix', rot: 'Transferência especial', objeto: objs.join(' / '), quem: titulo(b[0]), onde: b[1], v: b[2], info: 'plano de trabalho' }] : []
  })
  const itens = [...conv, ...parc, ...pix].sort((a, b) => b.v - a.v)
  if (!itens.length) return null
  const lista = todos ? itens : itens.slice(0, 6)
  return (
    <div className="emendas-bloco">
      <h5>Para que foi o dinheiro</h5>
      <p className="emendas-muted">
        Objetos registrados nos <Termo t="convenio">convênios</Termo>, nos <Termo t="parceria">repasses e parcerias</Termo> e nos planos de
        trabalho das <Termo t="pix">transferências especiais</Termo> destas emendas (os de maior valor).
      </p>
      <ul className="emendas-finalidades">
        {lista.map((x, i) => (
          <li key={i}>
            <div className="emendas-fin-topo"><span className={`emendas-fin-tipo t-${x.tipo}`}>{x.rot}</span><strong>{moedaCurta(x.v)}</strong></div>
            <div className="emendas-fin-objeto">{frase(x.objeto)}</div>
            <div className="emendas-muted">{[x.quem, x.onde, x.info].filter(Boolean).join(' · ')}</div>
          </li>
        ))}
      </ul>
      {itens.length > 6 && <button type="button" className="emendas-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Mostrar todos (${itens.length})`}</button>}
    </div>
  )
}
/** Municípios, com a votação do parlamentar ali na eleição de referência (quando houver). */
const municipios = (obj, uf, eleicao) => {
  const votos = eleicao && eleicao.uf === uf ? votacaoPorMunicipio(eleicao) : null
  return Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
    const [m, u] = separarMunicipio(k)
    const x = votos && u === uf ? votos.get(chaveMunicipio(m)) : null
    const extra = !votos || u !== uf ? null
      : x && x[0] > 0 ? `Votação em ${eleicao.ano}: ${int(x[0])} votos (${pct(x[1] ? x[0] / x[1] : null)} do município)${x[2] ? ' · foi o mais votado' : ''}`
        : `Sem votos no município em ${eleicao.ano}`
    return [`${titulo(m)}${u ? ` (${u})` : ''}`, v, extra]
  })
}
const simples = (obj) => Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v])

/** Resumo do cruzamento: quanto do valor pago a municípios foi para onde o parlamentar teve votos. */
const ResumoVotacao = ({ mun, uf, eleicao, rotulo }) => {
  if (!eleicao || eleicao.uf !== uf) return null
  const votos = votacaoPorMunicipio(eleicao)
  let total = 0, comVoto = 0, nCom = 0, nTot = 0, somaV = 0, somaT = 0
  for (const [k, v] of Object.entries(mun || {})) {
    const [m, u] = separarMunicipio(k)
    if (u !== uf) continue
    total += v; nTot += 1
    const x = votos.get(chaveMunicipio(m))
    if (x && x[0] > 0) { comVoto += v; nCom += 1; somaV += x[0]; somaT += x[1] }
  }
  if (!total) return null
  return (
    <p className="emendas-cruzamento">
      <strong>Votação nos municípios:</strong> {nCom} de {nTot} municípios de {uf} que receberam {rotulo} deram votos ao
      parlamentar na eleição de {eleicao.ano} ({pct(total ? comVoto / total : null)} do valor).
      No conjunto desses municípios teve {pct(somaT ? somaV / somaT : null)} dos votos nominais, contra {pct(eleicao.votosEstado ? eleicao.votos / eleicao.votosEstado : null)} no estado todo.
    </p>
  )
}

/** Indicadores do ano comparados à mediana da Casa. */
const Comparacao = ({ d, uf, med }) => {
  if (!med) return null
  const x = indicadoresDoAno(d, uf)
  const linhas = [
    ['Valor empenhado', moedaCurta(x.e), med.e == null ? '—' : moedaCurta(med.e), 'empenhado'],
    [`Pago a favorecidos com sede em ${uf}`, pct(x.ufProp), pct(med.ufProp), 'favorecido'],
    ['Municípios que receberam', String(x.nMun), med.nMun == null ? '—' : String(Math.round(med.nMun))],
    ['Parte do município que mais recebeu', pct(x.maiorMun), pct(med.maiorMun)],
    ['Parte paga a entidades privadas sem fins lucrativos', pct(x.priv), pct(med.priv), 'entidade'],
    ['Parte paga diretamente a empresas', pct(x.emp), pct(med.emp), 'empresa'],
    ['Parte em transferências especiais ("Pix")', pct(x.pix), pct(med.pix), 'pix'],
  ]
  return (
    <div className="emendas-bloco">
      <h5>Comparação com os colegas</h5>
      <table className="emendas-comp">
        <thead><tr><th /><th>Este parlamentar</th><th><Termo t="mediana">Mediana</Termo> ({med.n} {PARLAMENTARES})</th></tr></thead>
        <tbody>{linhas.map(([a, b, c, t]) => <tr key={a}><td>{t ? <Termo t={t}>{a}</Termo> : a}</td><td>{b}</td><td>{c}</td></tr>)}</tbody>
      </table>
      <p className="emendas-muted">
        As partes consideram só os pagamentos com destino conhecido (sem o Banco do Brasil como conta de repasse).
      </p>
    </div>
  )
}

const AnoIndividual = ({ ano, d, uf, med, eleicoes, docs }) => {
  const destinos = ORDEM_GRUPOS.filter((g) => d.g && d.g[g] > 0).map((g) => [TERMO_GRUPO[g] ? <Termo t={TERMO_GRUPO[g]}>{GRUPOS[g]}</Termo> : GRUPOS[g], d.g[g]])
  const totalDest = destinos.reduce((s, x) => s + x[1], 0)
  const pixBen = d.pix ? entidades(d.pix.ben) : []
  const eleicao = eleicaoDoOrcamento(eleicoes, ano)
  return (
    <div className="emendas-ano">
      <div className="emendas-cartoes">
        <div><span><Termo t="empenhado">Empenhado</Termo></span><strong>{moeda.format(d.e)}</strong></div>
        <div><span><Termo t="pago">Pago</Termo> (inclui <Termo t="restos">restos a pagar</Termo>)</span><strong>{moeda.format(d.p + d.rp)}</strong></div>
        <div><span>Emendas</span><strong>{d.n}</strong></div>
        <div><span><Termo t="pix">Transferências especiais</Termo></span><strong>{pct(d.e ? ((d.mod && d.mod.pix) || 0) / d.e : null)}</strong></div>
      </div>
      <Maiores titulo={<Termo t="favorecido">Quem recebeu os pagamentos</Termo>} itens={destinos} total={totalDest} n={6} vazio="Ainda não há pagamentos registrados por favorecido." />
      <Comparacao d={d} uf={uf} med={med} />
      <ResumoVotacao mun={d.mun} uf={uf} eleicao={eleicao} rotulo="pagamentos destas emendas" />
      <Maiores titulo="Municípios que mais receberam" itens={municipios(d.mun, uf, eleicao)} total={totalDest} />
      <Finalidades d={d} />
      <Maiores titulo="Entidades privadas e empresas que mais receberam" itens={entidades(d.ent, docs)} total={totalDest} />
      {docs && <p className="emendas-muted">Destino e descrição das compras vêm das <Termo t="notaEmpenho">notas de empenho</Termo> (API do Portal da Transparência).</p>}
      <Maiores titulo={<>Áreas (<Termo t="funcao">função do orçamento</Termo>), pelo valor empenhado</>} itens={simples(d.fun)} total={d.e} n={5} />
      {d.pix && d.pix.n > 0 && (
        <>
          <Maiores titulo={<>Destinos declarados nos planos de ação das <Termo t="pix">transferências especiais</Termo></>} itens={pixBen} n={6} />
          {d.pix.imp > 0 && <p className="emendas-muted">{d.pix.imp} plano(s) de ação com impedimento (não entram na lista).</p>}
        </>
      )}
      <p className="emendas-muted">
        Orçamento de {ano}: as emendas foram apresentadas em {Number(ano) - 1}
        {eleicao ? `, no mandato conquistado na eleição de ${eleicao.ano}` : ''}.
      </p>
    </div>
  )
}

/*
 * Apoios de um ano, agrupáveis: por tipo de emenda, autor formal, município, finalidade ou favorecido.
 * Clicar num grupo mostra os empenhos que o compõem (como o agrupamento por CNPJ nos gastos da cota).
 */
/**
 * Local de aplicação do recurso: o município ("SÃO MIGUEL DOS CAMPOS - AL" -> "SÃO MIGUEL DOS CAMPOS|AL"); se a
 * localidade não for um município ("Nacional", "AMAPÁ (UF)"), ela mesma; sem localidade, a sede do favorecido.
 */
const municipioAplicacao = (l) => {
  const m = /^(.+) - ([A-Z]{2})$/.exec(l.local || '')
  if (m) return `${m[1]}|${m[2]}`
  if (l.local) return `@${l.local}`
  return `${l.mun}|${l.uf}`
}
const mostrarLocal = (k) => (k.startsWith('@') ? `${titulo(k.slice(1)).replace(/\(Uf\)$/, '(estado inteiro)')} — sem município definido` : destinoLocal(k))

const AGRUPAMENTOS = [
  ['tipo', 'Tipo de emenda', (l) => l.tipo, (k) => (TERMO_APOIO[k] ? <Termo t={TERMO_APOIO[k]}>{NOMES_TIPO_APOIO[k]}</Termo> : (NOMES_TIPO_APOIO[k] || k))],
  ['autor', 'Autor formal', (l) => l.autor, (k) => titulo(k)],
  ['mun', 'Município', municipioAplicacao, mostrarLocal],
  ['acao', 'Finalidade (ação)', (l) => l.acao, (k) => frase(k)],
  ['fav', 'Favorecido', (l) => `${l.cnpj}|${l.fav}`, (k) => titulo(k.slice(k.indexOf('|') + 1))],
]

const ItensApoio = ({ itens, por }) => {
  const [todos, setTodos] = React.useState(false)
  const lista = todos ? itens : itens.slice(0, 25)
  return (
    <div className="apoios-itens">
      <div className="emendas-rolagem">
        <table className="apoios-tabela">
          <thead><tr>
            {por !== 'fav' && <th>Favorecido</th>}
            {por !== 'acao' && <th><Termo t="acao">Finalidade</Termo></th>}
            {por !== 'autor' && <th><Termo t="autorFormal">Autor formal</Termo></th>}
            {por !== 'mun' && <th>Município</th>}
            <th><Termo t="empenhado">Empenhado</Termo></th><th><Termo t="pago">Pago</Termo></th><th>Empenho</th>
          </tr></thead>
          <tbody>
            {lista.map((l, i) => {
              const url = urlFavorecido(l.cnpj)
              return (
                <tr key={i}>
                  {por !== 'fav' && <td>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{titulo(l.fav)}</a> : titulo(l.fav)}<div className="emendas-muted">{formatarCnpj(l.cnpj)}{l.mun ? ` · sede em ${titulo(l.mun)} (${l.uf})` : ''}</div></td>}
                  {por !== 'acao' && <td>{frase(l.acao)}<div className="emendas-muted">{titulo(l.ug)}</div></td>}
                  {por !== 'autor' && <td>{titulo(l.autor)}<div className="emendas-muted">{l.tipo}</div></td>}
                  {por !== 'mun' && <td>{mostrarLocal(municipioAplicacao(l))}</td>}
                  <td className="num">{moeda.format(l.e)}{l.c > 0 && <div className="emendas-muted">cancelado {moedaCurta(l.c)}</div>}</td>
                  <td className="num">{moeda.format(l.p)}</td>
                  <td>{l.empenho ? <a href={urlEmpenho(l.empenho)} target="_blank" rel="noopener noreferrer" title="Abrir a nota de empenho no Portal da Transparência">{l.empenho.slice(-12)}</a> : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {itens.length > 25 && <button type="button" className="emendas-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Mostrar todos (${itens.length})`}</button>}
    </div>
  )
}

const ExploradorApoios = ({ linhas, uf, eleicao }) => {
  const [por, setPor] = React.useState('tipo')
  const [aberto, setAberto] = React.useState(null)
  const [, rotulo, chave, mostrar] = AGRUPAMENTOS.find((a) => a[0] === por)
  const grupos = React.useMemo(() => {
    const m = new Map()
    for (const l of linhas) {
      const k = chave(l)
      const g = m.get(k) || { k, e: 0, p: 0, itens: [] }
      g.e += l.e; g.p += l.p; g.itens.push(l)
      m.set(k, g)
    }
    return [...m.values()].sort((a, b) => b.e - a.e)
  }, [linhas, chave])
  const votos = por === 'mun' && eleicao && eleicao.uf === uf ? votacaoPorMunicipio(eleicao) : null
  const total = grupos.reduce((s, g) => s + g.e, 0)
  const max = grupos.length ? grupos[0].e : 0
  return (
    <div className="emendas-bloco">
      <h5>Empenhos apoiados</h5>
      <div className="emendas-chips" role="group" aria-label="Agrupar por">
        <span className="emendas-muted">Agrupar por:</span>
        {AGRUPAMENTOS.map(([k, r]) => <button type="button" key={k} className={por === k ? 'sel' : ''} onClick={() => { setPor(k); setAberto(null) }}>{r}</button>)}
      </div>
      <ul className="apoios-grupos">
        {grupos.map((g) => {
          const ab = aberto === g.k
          const ehMunicipio = por === 'mun' && !g.k.startsWith('@') && g.k.slice(g.k.lastIndexOf('|') + 1) === uf
          const x = votos && ehMunicipio ? votos.get(chaveMunicipio(g.k.slice(0, g.k.lastIndexOf('|')))) : null
          return (
            <li key={g.k} className={ab ? 'aberto' : ''}>
              <div className="apoios-grupo">
                <button type="button" className="apoios-grupo-bt" aria-expanded={ab} onClick={() => setAberto(ab ? null : g.k)}>
                  <span className="apoios-seta" aria-hidden="true">{ab ? '▾' : '▸'}</span>
                </button>
                <div className="apoios-grupo-rot" onClick={() => setAberto(ab ? null : g.k)}>
                  {mostrar(g.k)}
                  <div className="emendas-muted">
                    {g.itens.length} {g.itens.length === 1 ? 'empenho' : 'empenhos'}
                    {por !== 'fav' ? ` · ${new Set(g.itens.map((l) => l.cnpj)).size} favorecido(s)` : ''} · pago {moedaCurta(g.p)}
                    {x ? ` · votação em ${eleicao.ano}: ${int(x[0])} votos (${pct(x[1] ? x[0] / x[1] : null)} do município)` : votos && ehMunicipio ? ` · sem votos do parlamentar em ${eleicao.ano}` : ''}
                  </div>
                </div>
                <div className="apoios-grupo-val">{moedaCurta(g.e)}<span className="emendas-muted"> · {pct(total ? g.e / total : null)}</span><Barra valor={g.e} max={max} /></div>
              </div>
              {ab && <ItensApoio itens={g.itens} por={por} />}
            </li>
          )
        })}
      </ul>
      <p className="emendas-muted">Clique num grupo para ver os empenhos que o compõem. Agrupado por {rotulo.toLowerCase()}; os mesmos valores podem ser vistos por tipo de emenda, autor formal, município, finalidade ou favorecido. O município é o de aplicação do recurso registrado no empenho; quando o registro não define um município, aparece a localidade ("Nacional", estado inteiro).</p>
    </div>
  )
}

const AnoApoio = ({ ano, d, uf, eleicoes, resumo }) => {
  const eleicao = eleicaoDoAno(eleicoes, ano)
  const linhas = React.useMemo(() => linhasApoio(resumo, ano), [resumo, ano])
  return (
    <div className="emendas-ano">
      <div className="emendas-cartoes">
        <div><span>Empenhos apoiados</span><strong>{d.n}</strong></div>
        <div><span><Termo t="empenhado">Valor empenhado</Termo></span><strong>{moeda.format(d.e)}</strong></div>
        <div><span><Termo t="pago">Pago</Termo></span><strong>{moeda.format(d.p)}</strong></div>
        {d.ret > 0 && <div><span><Termo t="apoioRetirado">Apoios retirados</Termo></span><strong>{d.ret}</strong></div>}
      </div>
      <ResumoVotacao mun={d.mun} uf={uf} eleicao={eleicao} rotulo="os apoios" />
      {linhas.length ? <ExploradorApoios linhas={linhas} uf={uf} eleicao={eleicao} /> : (
        <>
          <Maiores titulo="Tipo de emenda" itens={simples(d.tipo).map(([k, v]) => [TERMO_APOIO[k] ? <Termo t={TERMO_APOIO[k]}>{NOMES_TIPO_APOIO[k]}</Termo> : (NOMES_TIPO_APOIO[k] || k), v])} total={d.e} n={3} />
          <Maiores titulo={<Termo t="autorFormal">Autor formal (comissão ou relator)</Termo>} itens={simples(d.com).map(([k, v]) => [titulo(k), v])} total={d.e} n={5} />
          <Maiores titulo="Municípios" itens={municipios(d.mun, uf, eleicao)} total={d.e} />
          <Maiores titulo={<Termo t="favorecido">Favorecidos</Termo>} itens={entidades(d.fav)} total={d.e} />
        </>
      )}
    </div>
  )
}

const anosOrdenados = (obj) => Object.keys(obj || {}).sort((a, b) => b - a)

const Emendas = ({ parlamentar, uf }) => {
  const { indice, dados } = useEmendas(parlamentar.id)
  const el = useEleicoes(parlamentar.id)
  const eleicoes = (el && el.eleicoes) || []
  const anos = anosOrdenados(dados && dados.anos)
  const anosAp = anosOrdenados(dados && dados.ap)
  const [ano, setAno] = React.useState(null)
  const [anoAp, setAnoAp] = React.useState(null)
  React.useEffect(() => { setAno(null); setAnoAp(null) }, [parlamentar.id])

  if (indice === null || dados === null) return <p className="emendas-muted">Carregando emendas…</p>
  if (indice === false) return <p className="emendas-muted">Os dados de emendas ainda não estão disponíveis neste site.</p>
  const anoSel = ano || anos.find((a) => dados.anos[a].e > 0) || anos[0]
  const anoApSel = anoAp || anosAp[0]
  const codigos = (dados && dados.autores) || []
  const codAp = (dados && dados.apoiadores) || []

  return (
    <section className="emendas">
      <p className="emendas-intro">
        <Termo t="rp6">Emendas individuais</Termo> são a parte do Orçamento da União que cada parlamentar indica todo ano, com execução
        obrigatória. Os valores e os destinos vêm do Portal da Transparência (CGU), com dados de {data(indice.dadosDe)}.
        Concentração ou repetição de destinos não indica irregularidade: mostra onde vale olhar com mais atenção.
        Nos municípios, aparece também a votação do parlamentar na eleição que deu o mandato (aba "Eleição").
      </p>

      {!anos.length ? (
        <p className="emendas-muted">Nenhuma emenda individual encontrada no Portal da Transparência para este nome e mandato (dados desde o orçamento de 2015).</p>
      ) : (
        <>
          <h4><Termo t="rp6">Emendas individuais</Termo></h4>
          <div className="emendas-rolagem">
            <table className="emendas-anos">
              <thead><tr><th>Orçamento</th><th>Empenhado</th><th>Pago</th><th>Emendas</th><th title={`Parte paga a favorecidos com sede em ${uf}`}>Sede em {uf}</th></tr></thead>
              <tbody>
                {anos.map((a) => {
                  const d = dados.anos[a]
                  const x = indicadoresDoAno(d, uf)
                  return (
                    <tr key={a} className={a === anoSel ? 'sel' : ''} onClick={() => setAno(a)}>
                      <td><button type="button" className="emendas-ano-bt">{a}</button></td>
                      <td>{moedaCurta(d.e)}</td>
                      <td>{moedaCurta(d.p + d.rp)}</td>
                      <td>{d.n}</td>
                      <td>{pct(x.ufProp)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {anoSel && <AnoIndividual key={anoSel} ano={anoSel} d={dados.anos[anoSel]} uf={uf} med={indice.medianas && indice.medianas[anoSel]} eleicoes={eleicoes} docs={dados.docs && dados.docs[anoSel]} />}
          {codigos.length > 0 && (
            <p className="emendas-muted">
              <a href={urlConsultaAutor(codigos, anos[anos.length - 1], anos[0])} target="_blank" rel="noopener noreferrer">Ver as emendas no Portal da Transparência</a>
            </p>
          )}
        </>
      )}

      <h4>Apoios a <Termo t="rp8">emendas de comissão</Termo> e de <Termo t="rp9">relator</Termo></h4>
      <p className="emendas-muted">
        Desde 2020, quem pede a destinação de recursos dessas emendas (o <Termo t="apoiador">apoiador</Termo>) é registrado
        empenho a empenho. Um mesmo empenho pode ter mais de um apoiador; o valor aparece inteiro para cada um.
      </p>
      {!anosAp.length ? (
        <p className="emendas-muted">Nenhum apoio registrado para este nome e mandato.</p>
      ) : (
        <>
          <div className="emendas-chips">
            {anosAp.map((a) => (
              <button type="button" key={a} className={a === anoApSel ? 'sel' : ''} onClick={() => setAnoAp(a)}>
                {a} · {moedaCurta(dados.ap[a].e)}
              </button>
            ))}
          </div>
          {anoApSel && <AnoApoio key={anoApSel} ano={anoApSel} d={dados.ap[anoApSel]} uf={uf} eleicoes={eleicoes} resumo={dados} />}
          <p className="emendas-muted">
            <a href={urlConsultaApoiador(codAp, anosAp[anosAp.length - 1] - 1, anosAp[0])} target="_blank" rel="noopener noreferrer">Ver os apoios no Portal da Transparência</a>
          </p>
        </>
      )}

      <Glossario titulo="Glossário: termos desta aba" termos={['emenda', 'rp6', 'rp7', 'rp8', 'rp9', 'autorFormal', 'apoiador', 'apoioRetirado', 'pix', 'finalidade', 'acao', 'convenio', 'parceria', 'empenhado', 'pago', 'restos', 'notaEmpenho', 'regionalizacao', 'favorecido', 'entidade', 'empresa', 'bancoBrasil', 'funcao', 'mediana']} />

      <details className="emendas-notas">
        <summary>Como estes números são montados</summary>
        <ul>
          <li>Autor e apoiador são ligados ao parlamentar pelo nome no Portal, pelos anos do mandato na {CASA} e pelo estado que mais recebeu. Emendas apresentadas como parlamentar de outra Casa não entram.</li>
          <li>"Empenhado" e "pago" vêm da execução de cada emenda; "pago" soma o pago no próprio ano e os restos a pagar pagos depois.</li>
          <li>"Quem recebeu" usa os pagamentos por favorecido. Até 2024, parte dos repasses aparece como paga ao Banco do Brasil, a conta usada no repasse, sem o destino final; essa parte fica fora das porcentagens.</li>
          <li>Empresas aparecem quando o órgão federal paga o fornecedor diretamente. O estado é o da sede de quem recebeu: uma máquina comprada de um fornecedor de outro estado e entregue a um município do estado do parlamentar conta para o estado do fornecedor.</li>
          <li>"Para que foi o dinheiro" usa os objetos registrados com a emenda (convênios, repasses e parcerias, planos de trabalho das transferências especiais), até 15 de cada tipo por ano, os de maior valor. O destino e a descrição das compras pagas a empresas vêm das notas de empenho, lidas aos poucos na API do Portal da Transparência; enquanto a leitura não chega a uma emenda, a empresa aparece só com a sede.</li>
          <li>A votação nos municípios é a da eleição que deu o mandato em que a emenda foi apresentada (para os apoios, a do mandato em curso no ano do apoio). Municípios são comparados pelo nome.</li>
        </ul>
      </details>
    </section>
  )
}

export default Emendas
