import { useEffect, useState } from 'react'
import { carregarEmendas, useCarga } from '../dados.js'
import {
  GRUPOS, ORDEM_GRUPOS, NOMES_TIPO_APOIO, indicadoresDoAno, separarMunicipio, urlFavorecido, formatarCnpj,
  urlConsultaAutor, urlConsultaApoiador,
} from '../emendas.js'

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

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const moedaCurta = (v) => {
  const a = Math.abs(v)
  if (a >= 1e9) return `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi`
  if (a >= 1e6) return `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (a >= 1e3) return `R$ ${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`
  return moeda.format(v)
}
const pct = (x) => (x == null ? '—' : `${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: x < 0.1 ? 1 : 0 })}%`)
const data = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '')
const titulo = (s) => String(s || '').toLowerCase().replace(/(^|[\s(/-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase())

const Barra = ({ valor, max }) => (
  <span className="emendas-barra"><span style={{ width: `${max ? Math.max(1, (valor / max) * 100) : 0}%` }} /></span>
)

/** Lista dos maiores (até `n`, com "ver mais"). itens: [[rótulo, valor, extra]] */
const Maiores = ({ titulo: t, itens, total, n = 8, vazio }) => {
  const [todos, setTodos] = useState(false)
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

const entidades = (obj) => Object.entries(obj || {}).sort((a, b) => b[1][2] - a[1][2]).map(([cod, [nome, uf, v]]) => {
  const url = urlFavorecido(cod)
  return [url ? <a href={url} target="_blank" rel="noopener noreferrer">{titulo(nome)}</a> : titulo(nome), v, `${formatarCnpj(cod)}${uf ? ` · ${uf}` : ''}`]
})
const municipios = (obj) => Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
  const [m, uf] = separarMunicipio(k)
  return [`${titulo(m)}${uf ? ` (${uf})` : ''}`, v]
})
const simples = (obj) => Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v])

/** Indicadores do ano comparados à mediana da Casa. */
const Comparacao = ({ d, uf, med }) => {
  if (!med) return null
  const x = indicadoresDoAno(d, uf)
  const linhas = [
    ['Valor empenhado', moedaCurta(x.e), med.e == null ? '—' : moedaCurta(med.e)],
    [`Pago a favorecidos com sede em ${uf}`, pct(x.ufProp), pct(med.ufProp)],
    ['Municípios que receberam', x.nMun >= 40 ? '40 ou mais' : String(x.nMun), med.nMun == null ? '—' : String(Math.round(med.nMun))],
    ['Parte do município que mais recebeu', pct(x.maiorMun), pct(med.maiorMun)],
    ['Parte paga a entidades privadas sem fins lucrativos', pct(x.priv), pct(med.priv)],
    ['Parte paga diretamente a empresas', pct(x.emp), pct(med.emp)],
    ['Parte em transferências especiais ("Pix")', pct(x.pix), pct(med.pix)],
  ]
  return (
    <div className="emendas-bloco">
      <h5>Comparação com os colegas</h5>
      <table className="emendas-comp">
        <thead><tr><th /><th>Este parlamentar</th><th>Mediana ({med.n} {PARLAMENTARES})</th></tr></thead>
        <tbody>{linhas.map(([a, b, c]) => <tr key={a}><td>{a}</td><td>{b}</td><td>{c}</td></tr>)}</tbody>
      </table>
      <p className="emendas-muted">
        A mediana é o valor do meio entre os {PARLAMENTARES} com emendas no mesmo orçamento: metade fica acima, metade abaixo.
        As partes consideram só os pagamentos com destino conhecido (sem o Banco do Brasil como conta de repasse).
      </p>
    </div>
  )
}

const AnoIndividual = ({ ano, d, uf, med }) => {
  const destinos = ORDEM_GRUPOS.filter((g) => d.g && d.g[g] > 0).map((g) => [GRUPOS[g], d.g[g]])
  const totalDest = destinos.reduce((s, x) => s + x[1], 0)
  const pixBen = d.pix ? entidades(d.pix.ben) : []
  return (
    <div className="emendas-ano">
      <div className="emendas-cartoes">
        <div><span>Empenhado</span><strong>{moeda.format(d.e)}</strong></div>
        <div><span>Pago (inclui restos a pagar)</span><strong>{moeda.format(d.p + d.rp)}</strong></div>
        <div><span>Emendas</span><strong>{d.n}</strong></div>
        <div><span>Transferências especiais ("Pix")</span><strong>{pct(d.e ? ((d.mod && d.mod.pix) || 0) / d.e : null)}</strong></div>
      </div>
      <Maiores titulo="Quem recebeu os pagamentos" itens={destinos} total={totalDest} n={6} vazio="Ainda não há pagamentos registrados por favorecido." />
      <Comparacao d={d} uf={uf} med={med} />
      <Maiores titulo="Municípios que mais receberam" itens={municipios(d.mun)} total={totalDest} />
      <Maiores titulo="Entidades privadas e empresas que mais receberam" itens={entidades(d.ent)} total={totalDest} />
      <Maiores titulo="Áreas (função do orçamento), pelo valor empenhado" itens={simples(d.fun)} total={d.e} n={5} />
      {d.pix && d.pix.n > 0 && (
        <>
          <Maiores titulo={'Destinos declarados nos planos de ação das transferências especiais ("Pix")'} itens={pixBen} n={6} />
          {d.pix.imp > 0 && <p className="emendas-muted">{d.pix.imp} plano(s) de ação com impedimento (não entram na lista).</p>}
        </>
      )}
      <p className="emendas-muted">Orçamento de {ano}: as emendas são apresentadas no ano anterior, na votação do orçamento.</p>
    </div>
  )
}

const AnoApoio = ({ d }) => (
  <div className="emendas-ano">
    <div className="emendas-cartoes">
      <div><span>Empenhos apoiados</span><strong>{d.n}</strong></div>
      <div><span>Valor empenhado</span><strong>{moeda.format(d.e)}</strong></div>
      <div><span>Pago</span><strong>{moeda.format(d.p)}</strong></div>
      {d.ret > 0 && <div><span>Apoios retirados</span><strong>{d.ret}</strong></div>}
    </div>
    <Maiores titulo="Tipo de emenda" itens={simples(d.tipo).map(([k, v]) => [NOMES_TIPO_APOIO[k] || k, v])} total={d.e} n={3} />
    <Maiores titulo="Autor formal (comissão ou relator)" itens={simples(d.com).map(([k, v]) => [titulo(k), v])} total={d.e} n={5} />
    <Maiores titulo="Municípios" itens={municipios(d.mun)} total={d.e} />
    <Maiores titulo="Favorecidos" itens={entidades(d.fav)} total={d.e} />
  </div>
)

const anosOrdenados = (obj) => Object.keys(obj || {}).sort((a, b) => b - a)

const Emendas = ({ parlamentar, uf }) => {
  const { indice, dados } = useEmendas(parlamentar.id)
  const anos = anosOrdenados(dados && dados.anos)
  const anosAp = anosOrdenados(dados && dados.ap)
  const [ano, setAno] = useState(null)
  const [anoAp, setAnoAp] = useState(null)
  useEffect(() => { setAno(null); setAnoAp(null) }, [parlamentar.id])

  if (indice === null || dados === null) return <p className="emendas-muted">Carregando emendas…</p>
  if (indice === false) return <p className="emendas-muted">Os dados de emendas ainda não estão disponíveis neste site.</p>
  const anoSel = ano || anos.find((a) => dados.anos[a].e > 0) || anos[0]
  const anoApSel = anoAp || anosAp[0]
  const codigos = (dados && dados.autores) || []
  const codAp = (dados && dados.apoiadores) || []

  return (
    <section className="emendas">
      <p className="emendas-intro">
        Emendas individuais são a parte do Orçamento da União que cada parlamentar indica todo ano, com execução
        obrigatória. Os valores e os destinos vêm do Portal da Transparência (CGU), com dados de {data(indice.dadosDe)}.
        Concentração ou repetição de destinos não indica irregularidade: mostra onde vale olhar com mais atenção.
      </p>

      {!anos.length ? (
        <p className="emendas-muted">Nenhuma emenda individual encontrada no Portal da Transparência para este nome e mandato (dados desde o orçamento de 2015).</p>
      ) : (
        <>
          <h4>Emendas individuais</h4>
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
          {anoSel && <AnoIndividual key={anoSel} ano={anoSel} d={dados.anos[anoSel]} uf={uf} med={indice.medianas && indice.medianas[anoSel]} />}
          {codigos.length > 0 && (
            <p className="emendas-muted">
              <a href={urlConsultaAutor(codigos, anos[anos.length - 1], anos[0])} target="_blank" rel="noopener noreferrer">Ver as emendas no Portal da Transparência</a>
            </p>
          )}
        </>
      )}

      <h4>Apoios a emendas de comissão e de relator</h4>
      <p className="emendas-muted">
        Desde 2020, quem pede (apoia) a destinação de recursos de emendas de comissão (RP 8) e, até 2022, de relator (RP 9) é registrado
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
          {anoApSel && <AnoApoio key={anoApSel} d={dados.ap[anoApSel]} />}
          <p className="emendas-muted">
            <a href={urlConsultaApoiador(codAp, anosAp[anosAp.length - 1] - 1, anosAp[0])} target="_blank" rel="noopener noreferrer">Ver os apoios no Portal da Transparência</a>
          </p>
        </>
      )}

      <details className="emendas-notas">
        <summary>Como estes números são montados</summary>
        <ul>
          <li>Autor e apoiador são ligados ao parlamentar pelo nome no Portal, pelos anos do mandato na {CASA} e pelo estado que mais recebeu. Emendas apresentadas como parlamentar de outra Casa não entram.</li>
          <li>"Empenhado" e "pago" vêm da execução de cada emenda; "pago" soma o pago no próprio ano e os restos a pagar pagos depois.</li>
          <li>"Quem recebeu" usa os pagamentos por favorecido. Até 2024, parte dos repasses aparece como paga ao Banco do Brasil, a conta usada no repasse, sem o destino final; essa parte fica fora das porcentagens.</li>
          <li>Empresas aparecem quando o órgão federal paga o fornecedor diretamente (compras e obras feitas com a emenda). O estado é o da sede de quem recebeu: uma máquina comprada de um fornecedor de outro estado e entregue a um município do estado do parlamentar conta para o estado do fornecedor.</li>
          <li>As listas mostram até 40 municípios e 20 favorecidos por ano.</li>
        </ul>
      </details>
    </section>
  )
}

export default Emendas
