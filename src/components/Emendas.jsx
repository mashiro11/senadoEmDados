import React from 'react'
import { carregarEmendas, carregarEleicoes, useCarga } from '../dados.js'
import {
  GRUPOS, NOMES_TIPO_APOIO, indicadoresDoAno, separarMunicipio, urlFavorecido, formatarCnpj,
  urlConsultaAutor, urlConsultaApoiador, linhasApoio, linhasDestino, urlEmpenho, urlEmenda,
} from '../emendas.js'
import { chaveMunicipio, eleicaoDoOrcamento, eleicaoDoAno, votacaoPorMunicipio } from '../eleicoes.js'
import { EMENDAS } from '../custoMandato.js'
import { Termo, Glossario } from './Termo.jsx'

/*
 * Aba "Emendas" dos detalhes do parlamentar. O MESMO componente está no posicionamento-parlamentares
 * (src/Components/DeputadoDetalhe/Emendas.js); só mudam as importações e o nome da Casa.
 *
 * Duas partes: (1) emendas individuais, obrigatórias, valor igual para todos; (2) emendas não obrigatórias,
 * de comissão (RP 8) e de relator (RP 9), em que o parlamentar só aparece como apoiador. Em cada uma, a lista
 * de destinos pode ser agrupada de várias formas (município, área, tipo de favorecido…); clicar num grupo
 * mostra os pagamentos ou empenhos que o compõem.
 */
const CASA = 'Senado'
const PARLAMENTARES = 'senadores'
const VALOR_PARLAMENTAR = EMENDAS.porSenador
/** { indice, dados }: null enquanto carrega; false = indisponível / sem emendas. */
const useEmendas = (id) => {
  const { dados } = useCarga(() => carregarEmendas(id), [id])
  return dados ? { indice: dados[0], dados: dados[1] } : { indice: null, dados: null }
}
const useEleicoes = (id) => useCarga(() => carregarEleicoes(id), [id]).dados
const URL_CONSTITUICAO = 'https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm'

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
const destinoLocal = (k) => { const [m, u] = separarMunicipio(k); return m ? `${titulo(m)}${u ? ` (${u})` : ''}` : u }
/** Chave de lugar: "MUNICÍPIO|UF", ou "@texto" para localidades que não são um município. */
const mostrarLocal = (k) => (k.startsWith('@') ? `${titulo(k.slice(1)).replace(/\(Uf\)$/, '(estado inteiro)')} — sem município definido` : destinoLocal(k))

/** Favorecido como grupo: CNPJ, nome e sede (muitos se chamam só "Fundo Municipal de Saúde"). */
const chaveFavorecido = (l) => [l.cnpj, l.fav, l.mun || '', l.uf || ''].join('|')
const mostrarFavorecido = (k) => { const [, fav, mun, uf] = k.split('|'); return `${titulo(fav)}${mun ? ` (${titulo(mun)}/${uf})` : uf ? ` (${uf})` : ''}` }

const TERMO_GRUPO = { p: 'entidade', c: 'empresa', b: 'bancoBrasil' }
const TERMO_APOIO = { RP8: 'rp8', RP9: 'rp9' }
const NOMES_MOD = { pix: 'Transferência especial ("Pix")', fin: 'Transferência com finalidade definida' }

const Barra = ({ valor, max }) => (
  <span className="emendas-barra"><span style={{ width: `${max ? Math.max(1, (valor / max) * 100) : 0}%` }} /></span>
)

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

// ---------------------------------------------------------------------------------------------
// Explorador: a mesma lista agrupada de formas diferentes; clicar num grupo revela os itens
// ---------------------------------------------------------------------------------------------
const Explorador = ({ titulo: t, linhas, agrupamentos, valor, pago, Itens, rodape, extraGrupo }) => {
  const [por, setPor] = React.useState(agrupamentos[0][0])
  const [aberto, setAberto] = React.useState(null)
  const ag = agrupamentos.find((a) => a[0] === por) || agrupamentos[0]
  const [, rotulo, chave, mostrar] = ag
  const grupos = React.useMemo(() => {
    const m = new Map()
    for (const l of linhas) {
      const k = chave(l)
      const g = m.get(k) || { k, v: 0, p: 0, itens: [], cnpjs: new Set() }
      g.v += valor(l); g.p += pago ? pago(l) : 0; g.itens.push(l); g.cnpjs.add(l.cnpj)
      m.set(k, g)
    }
    return [...m.values()].sort((a, b) => b.v - a.v)
  }, [linhas, chave, valor, pago])
  const total = grupos.reduce((s, g) => s + g.v, 0)
  const max = grupos.length ? grupos[0].v : 0
  return (
    <div className="emendas-bloco">
      <h5>{t}</h5>
      <div className="emendas-chips" role="group" aria-label="Agrupar por">
        <span className="emendas-muted">Agrupar por:</span>
        {agrupamentos.map(([k, r]) => <button type="button" key={k} className={por === k ? 'sel' : ''} onClick={() => { setPor(k); setAberto(null) }}>{r}</button>)}
      </div>
      <ul className="apoios-grupos">
        {grupos.map((g) => {
          const ab = aberto === g.k
          const alternar = () => setAberto(ab ? null : g.k)
          return (
            <li key={g.k} className={ab ? 'aberto' : ''}>
              <div className="apoios-grupo">
                <button type="button" className="apoios-grupo-bt" aria-expanded={ab} aria-label={ab ? 'Recolher' : 'Ver os itens do grupo'} onClick={alternar}>
                  <span className="apoios-seta" aria-hidden="true">{ab ? '▾' : '▸'}</span>
                </button>
                <div className="apoios-grupo-rot" onClick={alternar}>
                  {mostrar(g.k)}
                  <div className="emendas-muted">
                    {g.itens.length} {g.itens.length === 1 ? 'item' : 'itens'}
                    {por !== 'fav' ? ` · ${g.cnpjs.size} favorecido(s)` : ''}
                    {pago ? ` · pago ${moedaCurta(g.p)}` : ''}
                    {extraGrupo ? extraGrupo(g, por) : ''}
                  </div>
                </div>
                <div className="apoios-grupo-val">{moedaCurta(g.v)}<span className="emendas-muted"> · {pct(total ? g.v / total : null)}</span><Barra valor={g.v} max={max} /></div>
              </div>
              {ab && <Itens itens={g.itens} por={por} />}
            </li>
          )
        })}
      </ul>
      <p className="emendas-muted">Clique num grupo para ver o que o compõe. Agrupado por {rotulo.toLowerCase()}; os mesmos valores podem ser vistos pelas outras opções acima. {rodape}</p>
    </div>
  )
}

/** Mostra todos os itens de um grupo, de 25 em 25. */
const useMostrarTodos = (itens) => {
  const [todos, setTodos] = React.useState(false)
  const botao = itens.length > 25 ? <button type="button" className="emendas-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Mostrar todos (${itens.length})`}</button> : null
  return [todos ? itens : itens.slice(0, 25), botao]
}

const Favorecido = ({ l }) => {
  const url = urlFavorecido(l.cnpj)
  return (
    <>
      {url ? <a href={url} target="_blank" rel="noopener noreferrer">{titulo(l.fav)}</a> : titulo(l.fav)}
      <div className="emendas-muted">{formatarCnpj(l.cnpj)}{l.mun ? ` · sede em ${titulo(l.mun)} (${l.uf})` : ''}</div>
    </>
  )
}

/** Votação do parlamentar num grupo de município (texto para o cabeçalho do grupo). */
const extraVotacao = (votos, eleicao, uf) => (g, por) => {
  if (por !== 'mun' || !votos || g.k.startsWith('@')) return ''
  const i = g.k.lastIndexOf('|')
  if (g.k.slice(i + 1) !== uf) return ''
  const x = votos.get(chaveMunicipio(g.k.slice(0, i)))
  return x && x[0] > 0 ? ` · votação em ${eleicao.ano}: ${int(x[0])} votos (${pct(x[1] ? x[0] / x[1] : null)} do município)` : ` · sem votos do parlamentar em ${eleicao.ano}`
}

// ---------------------------------------------------------------------------------------------
// 1. Emendas individuais (obrigatórias)
// ---------------------------------------------------------------------------------------------
/** Onde o dinheiro da emenda é aplicado: o município da emenda; a prefeitura ou fundo municipal que recebeu; ou a localidade. */
const lugarDestino = (l, docs) => {
  const m = /^(.+) - ([A-Z]{2})$/.exec(l.local || '')
  if (m) return `${m[1]}|${m[2]}`
  if (l.g === 'm' && l.mun) return `${l.mun}|${l.uf}`
  if (l.g === 'e') return `@${l.uf} (UF)`
  const d = docs && docs[String(l.cnpj).replace(/\D/g, '')]
  const ds = d ? Object.keys(d.d) : []
  if (ds.length === 1 && /\/[A-Z]{2}$/.test(ds[0])) { const i = ds[0].lastIndexOf('/'); return `${ds[0].slice(0, i)}|${ds[0].slice(i + 1)}` }
  if (l.g === 'b') return '@Destino final não informado (conta de repasse no Banco do Brasil)'
  return `@${l.local || 'sem localidade'}`
}

/** Para que foi cada pagamento: objetos de convênio, repasse/parceria e plano de trabalho, e a descrição da compra (API). */
const objetosDaLinha = (d, l, docs) => {
  const out = []
  for (const [num, x] of Object.entries(d.conv || {})) if (x[5] === l.emenda && (l.g === 'm' || l.g === 'e' || l.g === 'p')) out.push(`Convênio nº ${num}: ${frase(x[1])}`)
  for (const x of Object.values(d.parc || {})) if (x[6] === l.emenda && (!x[7] || x[7] === String(l.cnpj).replace(/\D/g, ''))) out.push(frase(x[2]))
  if (l.mod === 'pix' && d.pix && d.pix.obj) for (const o of d.pix.obj[l.cnpj] || []) out.push(`Plano de trabalho: ${frase(o)}`)
  const doc = docs && docs[String(l.cnpj).replace(/\D/g, '')]
  if (doc && l.g === 'c') for (const o of doc.o) out.push(`Nota de empenho: ${frase(o)}`)
  return [...new Set(out)]
}

const AGRUP_DESTINO = (docs) => [
  ['mun', 'Município', (l) => lugarDestino(l, docs), mostrarLocal],
  ['fun', 'Área do orçamento', (l) => l.fun || 'Sem informação', (k) => k],
  ['g', 'Tipo de favorecido', (l) => l.g, (k) => (TERMO_GRUPO[k] ? <Termo t={TERMO_GRUPO[k]}>{GRUPOS[k]}</Termo> : GRUPOS[k] || k)],
  ['mod', 'Modalidade', (l) => l.mod || 'fin', (k) => <Termo t={k === 'pix' ? 'pix' : 'finalidade'}>{NOMES_MOD[k] || k}</Termo>],
  ['fav', 'Favorecido', chaveFavorecido, mostrarFavorecido],
]

const ItensDestino = ({ itens, por, d, docs }) => {
  const [lista, botao] = useMostrarTodos(itens)
  return (
    <div className="apoios-itens">
      <div className="emendas-rolagem">
        <table className="apoios-tabela">
          <thead><tr>
            {por !== 'fav' && <th>Favorecido</th>}
            <th>Para quê</th>
            {por !== 'mun' && <th>Município</th>}
            <th><Termo t="pago">Recebido</Termo></th><th>Emenda</th>
          </tr></thead>
          <tbody>
            {lista.map((l, i) => {
              const objs = objetosDaLinha(d, l, docs)
              return (
                <tr key={i}>
                  {por !== 'fav' && <td><Favorecido l={l} /></td>}
                  <td>
                    {objs.length ? frase(objs[0].replace(/^(Plano de trabalho|Nota de empenho): /, '')) : <span className="emendas-muted">sem objeto registrado</span>}
                    <div className="emendas-muted">{[por !== 'fun' && l.fun, por !== 'mod' && (l.mod === 'pix' ? 'transferência especial' : 'finalidade definida'), por !== 'g' && GRUPOS[l.g]].filter(Boolean).join(' · ')}</div>
                    {objs.length > 1 && <Descricoes textos={objs} rotulo={`Ver ${objs.length} descrições`} />}
                  </td>
                  {por !== 'mun' && <td>{mostrarLocal(lugarDestino(l, docs))}</td>}
                  <td className="num">{moeda.format(l.v)}</td>
                  <td><a href={urlEmenda(l.emenda)} target="_blank" rel="noopener noreferrer" title="Abrir a emenda no Portal da Transparência">{l.emenda}</a></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {botao}
    </div>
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
    <details className="emendas-comparacao">
      <summary>Comparação com os colegas (<Termo t="mediana">mediana</Termo> de {med.n} {PARLAMENTARES})</summary>
      <table className="emendas-comp">
        <thead><tr><th /><th>Este parlamentar</th><th>Mediana</th></tr></thead>
        <tbody>{linhas.map(([a, b, c, t]) => <tr key={a}><td>{t ? <Termo t={t}>{a}</Termo> : a}</td><td>{b}</td><td>{c}</td></tr>)}</tbody>
      </table>
      <p className="emendas-muted">As partes consideram só os pagamentos com destino conhecido (sem o Banco do Brasil como conta de repasse).</p>
    </details>
  )
}

/** Resumo do cruzamento com a votação: quanto do valor foi para municípios onde o parlamentar teve votos. */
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
      parlamentar na eleição de {eleicao.ano} ({pct(total ? comVoto / total : null)} do valor). No conjunto desses municípios teve{' '}
      {pct(somaT ? somaV / somaT : null)} dos <Termo t="votosNominais">votos nominais</Termo>, contra {pct(eleicao.votosEstado ? eleicao.votos / eleicao.votosEstado : null)} no estado todo.
    </p>
  )
}

const RegrasObrigatorias = () => (
  <div className="emendas-regras">
    <strong>Regras (Constituição, art. 166, §§ 9º a 13, e art. 166-A)</strong>
    <ul>
      <li><strong>Mesmo valor para todos:</strong> as emendas individuais somam 2% da receita corrente líquida do ano anterior (1,55% para os deputados, 0,45% para os senadores), divididos igualmente. Em {EMENDAS.ano}, cerca de {moedaCurta(VALOR_PARLAMENTAR)} por parlamentar desta Casa.</li>
      <li><strong>Metade para a saúde:</strong> pelo menos metade do valor tem de ir para ações e serviços públicos de saúde, e essa parte não pode pagar pessoal nem encargos sociais.</li>
      <li><strong>Execução obrigatória:</strong> o governo tem de executar, salvo impedimento técnico; só pode cortar na mesma proporção das demais despesas não obrigatórias, se a meta fiscal estiver em risco.</li>
      <li><strong>Duas formas de mandar para estados e municípios:</strong> com <Termo t="finalidade">finalidade definida</Termo> (o dinheiro fica preso ao que a emenda diz) ou por <Termo t="pix">transferência especial</Termo> (o "Pix": sem convênio, o dinheiro passa a ser do ente; pelo menos 70% em investimentos e nada para pessoal ou dívida).</li>
    </ul>
    <p className="emendas-muted">As emendas de bancada estadual (<Termo t="rp7">RP 7</Termo>) também são obrigatórias, mas são coletivas e não aparecem aqui. <a href={URL_CONSTITUICAO} target="_blank" rel="noopener noreferrer">Texto da Constituição</a>.</p>
  </div>
)

const AnoIndividual = ({ ano, d, uf, med, eleicoes, resumo }) => {
  const docs = resumo.docs && resumo.docs[ano]
  const linhas = React.useMemo(() => linhasDestino(resumo, ano), [resumo, ano])
  const agrup = React.useMemo(() => AGRUP_DESTINO(docs), [docs])
  const eleicao = eleicaoDoOrcamento(eleicoes, ano)
  const votos = eleicao && eleicao.uf === uf ? votacaoPorMunicipio(eleicao) : null
  const saude = d.e ? ((d.fun && d.fun['Saúde']) || 0) / d.e : null
  const Itens = React.useCallback((p) => <ItensDestino {...p} d={d} docs={docs} />, [d, docs])
  return (
    <div className="emendas-ano">
      <div className="emendas-cartoes">
        <div><span><Termo t="empenhado">Empenhado</Termo></span><strong>{moeda.format(d.e)}</strong></div>
        <div><span><Termo t="pago">Pago</Termo> (com <Termo t="restos">restos a pagar</Termo>)</span><strong>{moeda.format(d.p + d.rp)}</strong></div>
        <div><span>Emendas</span><strong>{d.n}</strong></div>
        <div className={saude != null && saude < 0.5 ? 'alerta' : ''}><span>Para a saúde</span><strong>{pct(saude)}</strong><em>regra: ao menos metade</em></div>
        <div><span><Termo t="pix">Transferências especiais</Termo></span><strong>{pct(d.e ? ((d.mod && d.mod.pix) || 0) / d.e : null)}</strong></div>
      </div>
      {saude != null && saude < 0.5 && (
        <p className="emendas-muted">A regra da saúde vale para o conjunto das emendas aprovadas; a parte empenhada num ano pode ficar abaixo de metade por causa do ritmo de execução.</p>
      )}
      <ResumoVotacao mun={d.mun} uf={uf} eleicao={eleicao} rotulo="pagamentos destas emendas" />
      {linhas.length ? (
        <Explorador titulo="Para onde e para que foi o dinheiro" linhas={linhas} agrupamentos={agrup} valor={(l) => l.v} Itens={Itens}
          extraGrupo={extraVotacao(votos, eleicao, uf)}
          rodape={<>"Para quê" vem dos objetos registrados nos <Termo t="convenio">convênios</Termo>, <Termo t="parceria">repasses e parcerias</Termo> e planos de trabalho das transferências especiais{docs ? <>, e das <Termo t="notaEmpenho">notas de empenho</Termo> das compras pagas a empresas</> : ''}.</>} />
      ) : <p className="emendas-muted">Ainda não há pagamentos registrados por favorecido para este orçamento.</p>}
      <Comparacao d={d} uf={uf} med={med} />
      <p className="emendas-muted">Orçamento de {ano}: as emendas foram apresentadas em {Number(ano) - 1}{eleicao ? `, no mandato conquistado na eleição de ${eleicao.ano}` : ''}.</p>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// 2. Emendas não obrigatórias: de comissão (RP 8) e de relator (RP 9), por apoio do parlamentar
// ---------------------------------------------------------------------------------------------
const lugarApoio = (l) => {
  const m = /^(.+) - ([A-Z]{2})$/.exec(l.local || '')
  if (m) return `${m[1]}|${m[2]}`
  if (l.local) return `@${l.local}`
  return `${l.mun}|${l.uf}`
}

const AGRUP_APOIO = [
  ['tipo', 'Tipo de emenda', (l) => l.tipo, (k) => (TERMO_APOIO[k] ? <Termo t={TERMO_APOIO[k]}>{NOMES_TIPO_APOIO[k]}</Termo> : (NOMES_TIPO_APOIO[k] || k))],
  ['autor', 'Autor formal', (l) => l.autor, (k) => titulo(k)],
  ['mun', 'Município', lugarApoio, mostrarLocal],
  ['acao', 'Finalidade (ação)', (l) => l.acao, (k) => frase(k)],
  ['fav', 'Favorecido', chaveFavorecido, mostrarFavorecido],
]

const ItensApoio = ({ itens, por }) => {
  const [lista, botao] = useMostrarTodos(itens)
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
            {lista.map((l, i) => (
              <tr key={i}>
                {por !== 'fav' && <td><Favorecido l={l} /></td>}
                {por !== 'acao' && <td>{frase(l.acao)}<div className="emendas-muted">{titulo(l.ug)}</div></td>}
                {por !== 'autor' && <td>{titulo(l.autor)}<div className="emendas-muted">{l.tipo}</div></td>}
                {por !== 'mun' && <td>{mostrarLocal(lugarApoio(l))}</td>}
                <td className="num">{moeda.format(l.e)}{l.c > 0 && <div className="emendas-muted">cancelado {moedaCurta(l.c)}</div>}</td>
                <td className="num">{moeda.format(l.p)}</td>
                <td>{l.empenho ? <a href={urlEmpenho(l.empenho)} target="_blank" rel="noopener noreferrer" title="Abrir a nota de empenho no Portal da Transparência">{l.empenho.slice(-12)}</a> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {botao}
    </div>
  )
}

const RegrasNaoObrigatorias = () => (
  <div className="emendas-regras nao">
    <strong>Como funcionam</strong>
    <ul>
      <li><strong>Não há valor por parlamentar nem execução obrigatória:</strong> o dinheiro é de uma comissão (<Termo t="rp8">RP 8</Termo>) ou, até 2022, do relator-geral do orçamento (<Termo t="rp9">RP 9</Termo>), e o governo decide se e quando paga.</li>
      <li><strong>O parlamentar aparece como <Termo t="apoiador">apoiador</Termo>:</strong> é quem pediu que parte desses recursos fosse para um destino. Desde 2020 os pedidos são publicados empenho a empenho; o <Termo t="autorFormal">autor formal</Termo> continua sendo a comissão ou o relator.</li>
      <li><strong>RP 9:</strong> o STF declarou inconstitucional em dezembro de 2022 o uso das emendas de relator para distribuir recursos sem identificar quem pedia.</li>
    </ul>
    <p className="emendas-muted">Um mesmo empenho pode ter mais de um apoiador; o valor aparece inteiro para cada um.</p>
  </div>
)

const AnoApoio = ({ ano, d, uf, eleicoes, resumo }) => {
  const eleicao = eleicaoDoAno(eleicoes, ano)
  const votos = eleicao && eleicao.uf === uf ? votacaoPorMunicipio(eleicao) : null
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
      {linhas.length ? (
        <Explorador titulo="Empenhos apoiados" linhas={linhas} agrupamentos={AGRUP_APOIO} valor={(l) => l.e} pago={(l) => l.p} Itens={ItensApoio}
          extraGrupo={extraVotacao(votos, eleicao, uf)}
          rodape={<>O município é o de aplicação registrado no empenho; quando o registro não define um município, aparece a localidade ("Nacional", estado inteiro). A finalidade é a <Termo t="acao">ação orçamentária</Termo>; a descrição da compra está na nota de empenho (link "Empenho").</>} />
      ) : <p className="emendas-muted">Os detalhes dos empenhos deste ano ainda não estão nos dados do site.</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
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
        <Termo t="emenda">Emendas parlamentares</Termo> são mudanças que deputados e senadores fazem no Orçamento da União para mandar dinheiro
        a estados, municípios e entidades. Há dois tipos bem diferentes, separados abaixo. Valores e destinos do Portal da Transparência (CGU),
        com dados de {data(indice.dadosDe)}. Concentração ou repetição de destinos não indica irregularidade: mostra onde vale olhar com mais atenção.
      </p>

      <h4 className="emendas-parte">1. <Termo t="rp6">Emendas individuais</Termo>: obrigatórias, valor igual para todos</h4>
      <RegrasObrigatorias />
      {!anos.length ? (
        <p className="emendas-muted">Nenhuma emenda individual encontrada no Portal da Transparência para este nome e mandato (dados desde o orçamento de 2015).</p>
      ) : (
        <>
          <div className="emendas-rolagem">
            <table className="emendas-anos">
              <thead><tr><th>Orçamento</th><th>Empenhado</th><th>Pago</th><th>Emendas</th><th>Saúde</th><th title={`Parte paga a favorecidos com sede em ${uf}`}>Sede em {uf}</th></tr></thead>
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
                      <td>{pct(d.e ? ((d.fun && d.fun['Saúde']) || 0) / d.e : null)}</td>
                      <td>{pct(x.ufProp)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {anoSel && <AnoIndividual key={anoSel} ano={anoSel} d={dados.anos[anoSel]} uf={uf} med={indice.medianas && indice.medianas[anoSel]} eleicoes={eleicoes} resumo={dados} />}
          {codigos.length > 0 && (
            <p className="emendas-muted">
              <a href={urlConsultaAutor(codigos, anos[anos.length - 1], anos[0])} target="_blank" rel="noopener noreferrer">Ver as emendas individuais no Portal da Transparência</a>
            </p>
          )}
        </>
      )}

      <h4 className="emendas-parte">2. Emendas não obrigatórias: de <Termo t="rp8">comissão</Termo> e de <Termo t="rp9">relator</Termo></h4>
      <RegrasNaoObrigatorias />
      {!anosAp.length ? (
        <p className="emendas-muted">Nenhum apoio registrado para este nome e mandato.</p>
      ) : (
        <>
          <div className="emendas-chips" role="group" aria-label="Ano do apoio">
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
          <li>"Empenhado" e "pago" vêm da execução de cada emenda; "pago" soma o pago no próprio ano e os restos a pagar pagos depois. "Recebido", nos itens, é o que cada favorecido recebeu.</li>
          <li>Município, nas emendas individuais: o da emenda, quando ela tem um só; senão o da prefeitura ou fundo municipal que recebeu; nos demais casos, a localidade registrada (estado, "Múltiplo"). Com a chave da API, o destino das compras pagas a empresas vem da nota de empenho.</li>
          <li>Até 2024, parte dos repasses aparece como paga ao Banco do Brasil, a conta usada no repasse, sem o destino final.</li>
          <li>Empresas aparecem quando o órgão federal paga o fornecedor diretamente; a sede da empresa pode ficar fora do estado onde o bem é entregue.</li>
          <li>A votação nos municípios é a da eleição que deu o mandato em que a emenda foi apresentada (para os apoios, a do mandato em curso no ano do apoio). Municípios são comparados pelo nome.</li>
        </ul>
      </details>
    </section>
  )
}

export default Emendas
