// Painel "Combustível" (na categoria de locomoção dos gastos): notas de combustível pagas com a
// cota comparadas com os preços da ANP — preço por litro (quando a nota informa) e litros por mês.
import { useMemo, useState } from 'react'
import { carregar, useCarga } from '../dados.js'
import { MESES, data, linkDespesa, moeda } from '../formato.js'
import { NotaAnosAoVivo } from './ui.jsx'
import {
  LIMITE_LITROS_MES, PAGINA_ANP, PRODUTOS, TOLERANCIA_PRECO, analisarCombustivel, ehCombustivel, temDiscrepanciaCombustivel,
} from '../combustivel.js'

const litrosFmt = (v) => `${Math.round(v).toLocaleString('pt-BR')} L`
const precoFmt = (v) => (v == null ? '—' : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`)
const mesAno = (ano, mes) => `${MESES[mes - 1]}/${ano}`

/** Notas de combustível analisadas com os preços da ANP (carregados uma vez). */
export const useAnaliseCombustivel = (linhas, categorias, uf) => {
  const { dados: precos, erro } = useCarga(() => carregar('anp.json'), [])
  const notas = useMemo(() => (linhas || []).filter((l) => ehCombustivel(l, categorias[l.cat])), [linhas, categorias])
  const analise = useMemo(() => (precos && notas.length ? analisarCombustivel(notas, precos, uf) : null), [precos, notas, uf])
  return { notas, precos, erroAnp: erro, analise, alerta: temDiscrepanciaCombustivel(analise) }
}

function TabelaNotas({ notas, senador, categorias, mostrarAnp = true }) {
  return (
    <div className="tabela-rolagem">
      <table className="tabela">
        <thead>
          <tr>
            <th>Mês</th><th>Fornecedor</th><th>Detalhamento</th><th className="num">Valor</th>
            <th className="num">Litros</th>{mostrarAnp && <><th className="num">R$/litro</th><th className="num">ANP (média · máx.)</th></>}<th>Original</th>
          </tr>
        </thead>
        <tbody>
          {notas.map((n, i) => {
            const link = linkDespesa({ senador, categoria: categorias[n.cat], codigo: n.cod, ano: n.ano, mes: n.mes })
            return (
              <tr key={`${n.cod}-${i}`} className={n.precoAcima ? 'linha-discrepante' : ''}>
                <td className="nowrap">{mesAno(n.ano, n.mes)}{n.data && <div className="fraco">{data(n.data)}</div>}</td>
                <td>{n.forn[0] || '—'}</td>
                <td className="detalhamento">{n.det || <span className="fraco">sem detalhamento</span>}
                  <div className="fraco">{PRODUTOS[n.produto].rotulo}{n.presumido ? ' (presumida)' : ''}</div></td>
                <td className="num nowrap">{moeda.format(n.valor)}</td>
                <td className="num nowrap">{n.litros != null ? <>{litrosFmt(n.litros)}{!n.litrosDeclarados && <div className="fraco">estimado</div>}</> : '—'}</td>
                {mostrarAnp && (
                  <>
                    <td className="num nowrap">{n.precoAcima && <span className="exclamacao" title="Preço por litro acima do máximo da ANP">!</span>}{precoFmt(n.precoLitro)}</td>
                    <td className="num nowrap">{n.anp.media ? `${precoFmt(n.anp.media)} · ${precoFmt(n.anp.maximo)}` : '—'}</td>
                  </>
                )}
                <td className="nowrap">{link ? <a href={link.url} target="_blank" rel="noopener noreferrer">{link.comprovante ? 'Comprovante' : 'Detalhes'} ↗</a> : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Ano({ ano, meses, limite, senador, categorias }) {
  const [aberto, setAberto] = useState(false)
  const [mesAberto, setMesAberto] = useState(null)
  const total = meses.reduce((a, m) => a + m.valor, 0)
  const litros = meses.reduce((a, m) => a + m.litros, 0)
  const altos = meses.filter((m) => m.alto).length
  const acima = meses.reduce((a, m) => a + m.notas.filter((n) => n.precoAcima).length, 0)
  const maxLitros = Math.max(limite * 1.25, ...meses.map((m) => m.litros))
  return (
    <div className={`combustivel-ano${altos || acima ? ' discrepante' : ''}`}>
      <button type="button" className="combustivel-ano-cab" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <span className="grupo-forn-seta" aria-hidden="true">{aberto ? '▾' : '▸'}</span>
        <strong>{ano}</strong>
        <span>{moeda.format(total)}</span>
        <span>{litrosFmt(litros)} estimados · {litrosFmt(litros / meses.length)} por mês</span>
        <span className="combustivel-ano-alertas">
          {altos > 0 && <><span className="exclamacao">!</span>{altos} {altos === 1 ? 'mês' : 'meses'} acima de {limite} L</>}
          {acima > 0 && <><span className="exclamacao">!</span>{acima} {acima === 1 ? 'nota' : 'notas'} com preço acima da ANP</>}
        </span>
      </button>
      {aberto && (
        <div className="combustivel-meses">
          {meses.map((m) => (
            <div key={m.mes}>
              <button type="button" className={`combustivel-mes${m.alto ? ' alto' : ''}`} onClick={() => setMesAberto(mesAberto === m.mes ? null : m.mes)} aria-expanded={mesAberto === m.mes}
                title={`${litrosFmt(m.litros)} estimados em ${mesAno(m.ano, m.m)} (${m.notas.length} ${m.notas.length === 1 ? 'nota' : 'notas'})`}>
                <span className="combustivel-mes-rotulo">{m.alto && <span className="exclamacao">!</span>}{mesAno(m.ano, m.m)}</span>
                <span className="combustivel-mes-trilho">
                  <span className="combustivel-mes-barra" style={{ width: `${(m.litros / maxLitros) * 100}%` }} />
                  <span className="combustivel-mes-limite" style={{ left: `${(limite / maxLitros) * 100}%` }} title={`limite de ${limite} L`} />
                </span>
                <span className="num nowrap">{litrosFmt(m.litros)}</span>
                <span className="num nowrap fraco">{moeda.format(m.valor)} · {m.notas.length} {m.notas.length === 1 ? 'nota' : 'notas'}</span>
              </button>
              {mesAberto === m.mes && <TabelaNotas notas={m.notas} senador={senador} categorias={categorias} />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Combustivel({ analise: a, notas, erroAnp, senador: s, indice, anos }) {
  if (erroAnp) {
    return <div className="aviso">Os preços da ANP não puderam ser carregados ({String(erroAnp.message || erroAnp)}). Sem eles não é possível estimar litros nem conferir preços.</div>
  }
  if (!notas.length) return <div className="nota nota-esquerda">Nenhuma nota de combustível encontrada ({anos[0]}–{anos.at(-1)}).</div>
  if (!a) return <div className="nota nota-esquerda">Carregando os preços da ANP…</div>
  const porAno = new Map()
  for (const m of a.meses) porAno.set(m.ano, [...(porAno.get(m.ano) || []), m])
  const anosOrdem = [...porAno.keys()].sort((x, y) => y - x)
  return (
    <div>
      <p className="nota nota-esquerda">
        Notas de <strong>combustível</strong> pagas com a cota ({anos[0]}–{anos.at(-1)}; sem combustível de aeronaves), comparadas com
        o <a href={PAGINA_ANP} target="_blank" rel="noreferrer">levantamento de preços da ANP</a> (média e máximo mensais por estado).
        Quase nenhuma nota informa os litros: eles são <strong>estimados</strong> dividindo o valor pelo preço médio do mês no estado do
        senador ou no DF (o maior dos dois, o que dá a estimativa mais baixa). O combustível é considerado gasolina quando a nota não diz.
      </p>
      <NotaAnosAoVivo tipo="ceaps" />
      <h3 className="total-filtro">
        {moeda.format(a.total)} <span className="fraco">· {a.notas.length} notas · ≈ {litrosFmt(a.litros)} · média de {litrosFmt(a.mediaLitrosMes)} por mês com notas</span>
      </h3>

      {(a.mesesAltos.length > 0 || a.precoAcima.length > 0) ? (
        <div className="alerta-discrepancia" role="alert">
          <span className="exclamacao" aria-hidden="true">!</span>
          <div>
            {a.mesesAltos.length > 0 && (
              <div>
                <strong>{a.mesesAltos.length} {a.mesesAltos.length === 1 ? 'mês' : 'meses'} com mais de {a.limite} litros</strong> estimados
                (≈ {Math.round(a.limite * 10).toLocaleString('pt-BR')} km num carro que faz 10 km/l): {a.mesesAltos.slice(-6).reverse().map((m) => `${mesAno(m.ano, m.m)} (${litrosFmt(m.litros)})`).join(', ')}
                {a.mesesAltos.length > 6 && ' e outros'}.
              </div>
            )}
            {a.precoAcima.length > 0 && (
              <div>
                <strong>{a.precoAcima.length} {a.precoAcima.length === 1 ? 'nota' : 'notas'} com preço por litro acima do máximo da ANP</strong>
                {' '}(no estado ou no DF, com {Math.round(TOLERANCIA_PRECO * 100)}% de tolerância) — listadas abaixo.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="nota nota-esquerda">Nenhum mês acima de {LIMITE_LITROS_MES} litros estimados{a.comLitros ? ' e nenhuma nota com preço por litro acima do máximo da ANP' : ''}.</div>
      )}
      <div className="nota nota-esquerda">
        {a.comLitros} de {a.notas.length} notas informam litros ou preço por litro{a.comLitros ? '; só nelas o preço pode ser conferido' : '; por isso o preço por litro não pôde ser conferido'}.
      </div>

      {a.precoAcima.length > 0 && (
        <>
          <h4>Notas com preço acima do máximo da ANP</h4>
          <TabelaNotas notas={a.precoAcima} senador={s.id} categorias={indice.categorias} />
        </>
      )}

      <h4>Litros estimados por mês <span className="fraco">· clique num ano e num mês para ver as notas; a linha vermelha marca {LIMITE_LITROS_MES} L</span></h4>
      {anosOrdem.map((ano) => <Ano key={ano} ano={ano} meses={porAno.get(ano)} limite={a.limite} senador={s.id} categorias={indice.categorias} />)}
      <p className="nota nota-esquerda">
        A cota é do gabinete e pode abastecer mais de um veículo; e o preço de referência é o do estado do senador ou do DF, não o do
        município do posto. Os alertas indicam onde vale olhar as notas, não uma irregularidade.
      </p>
    </div>
  )
}
