// Painel "Veículos alugados" (na categoria de locomoção dos gastos): notas de locação de veículos
// pagas com a cota, agrupadas por veículo, e a comparação do total pago com o valor na Tabela FIPE.
import { useEffect, useMemo, useState } from 'react'
import { NotaAnosAoVivo } from './ui.jsx'
import { MESES, data, linkDespesa, moeda, pct } from '../formato.js'
import { agruparVeiculos, ehLocacaoDeVeiculo } from '../veiculos.js'

import { URL_SITE_FIPE, avaliarVeiculo } from '../fipe.js'

const mesAno = (chave) => {
  if (!chave) return ''
  const [a, m] = chave.split('-')
  return `${MESES[Number(m) - 1]}/${a}`
}
const numero = (v, casas = 1) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas })

/** Valor FIPE de cada veículo (consultado aos poucos). */
export const useFipe = (veiculos) => {
  const [fipe, setFipe] = useState({})
  useEffect(() => {
    let vivo = true
    setFipe({})
    ;(async () => {
      for (const v of veiculos) {
        let r
        try { r = await avaliarVeiculo(v) } catch (e) { r = { motivo: `consulta à FIPE falhou (${e.message})`, falha: true } }
        if (!vivo) return
        setFipe((x) => ({ ...x, [v.chave]: r }))
      }
    })()
    return () => { vivo = false }
  }, [veiculos])
  return fipe
}

function Comparacao({ v, f }) {
  if (!f) return <div className="nota nota-esquerda">Consultando a Tabela FIPE…</div>
  if (!f.valor) {
    return (
      <div className="nota nota-esquerda">
        Valor FIPE não encontrado: {f.motivo}.{f.sugestao && <> Modelo mais próximo na FIPE: {f.sugestao.replace(/\.$/, '')}.</>}
      </div>
    )
  }
  const maior = Math.max(v.total, f.valor)
  const mesesParaFipe = v.mediaMensal > 0 ? f.valor / v.mediaMensal : null
  return (
    <div className="veiculo-comparacao">
      <div className="veiculo-barras">
        <span className="veiculo-barra-rotulo">Total pago</span>
        <span className="veiculo-barra-trilho"><span className="veiculo-barra pago" style={{ width: `${(v.total / maior) * 100}%` }} /></span>
        <strong className="num">{moeda.format(v.total)}</strong>
        <span className="veiculo-barra-rotulo">Valor FIPE</span>
        <span className="veiculo-barra-trilho"><span className="veiculo-barra fipe" style={{ width: `${(f.valor / maior) * 100}%` }} /></span>
        <strong className="num">{moeda.format(f.valor)}</strong>
      </div>
      <div className="veiculo-conclusao">
        O total pago equivale a <strong>{pct(v.total / f.valor)}</strong> do valor do veículo na FIPE
        {mesesParaFipe && <>; à média de {moeda.format(v.mediaMensal)} por mês, o aluguel alcança o valor FIPE em <strong>{numero(mesesParaFipe)} meses</strong></>}.
      </div>
      <div className="fraco">
        FIPE {f.referencia}: {f.modelo}, {f.anoModelo} ({String(f.combustivel || '').toLowerCase()}) · código {f.codigoFipe}
      </div>
    </div>
  )
}

function Veiculo({ v, f, acima, senador, categorias }) {
  const [aberto, setAberto] = useState(false)
  const fornecedores = v.fornecedores.map(([nome, doc]) => `${nome || 'Fornecedor não informado'}${doc ? ` (${doc})` : ''}`).join('; ')
  const ids = [v.placa && `placa ${v.placa.replace(/^(\w{3})/, '$1-')}`, v.renavam && `Renavam ${v.renavam}`, v.chassi && `chassi ${v.chassi}`].filter(Boolean).join(' · ')
  return (
    <div className={`veiculo${acima ? ' discrepante' : ''}`}>
      <div className="veiculo-cab">
        <h4>{acima && <span className="exclamacao" title="Aluguel acima do valor do veículo na Tabela FIPE" aria-label="Discrepância">!</span>}{v.descrito ? <>{v.modelo || 'Modelo não informado'}{v.ano ? <span className="fraco"> · {v.ano}</span> : <span className="fraco"> · ano não informado</span>}</> : 'Notas sem descrição do veículo'}</h4>
        <div className="fraco">{fornecedores}{ids && <> · {ids}</>}</div>
        <div className="veiculo-periodo">
          {v.inicio === v.fim ? mesAno(v.inicio) : `${mesAno(v.inicio)} a ${mesAno(v.fim)}`} · {v.meses} {v.meses === 1 ? 'mês' : 'meses'} com notas
          · {v.notas.length} {v.notas.length === 1 ? 'nota' : 'notas'} · média de {moeda.format(v.mediaMensal)} por mês
        </div>
      </div>
      {v.descrito
        ? <Comparacao v={v} f={f} />
        : <div className="nota nota-esquerda">Total de {moeda.format(v.total)}. Sem a descrição, não dá para saber qual veículo foi alugado (pode ser o mesmo de notas vizinhas do mesmo fornecedor).</div>}
      <button type="button" className="link-botao" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        {aberto ? (v.notas.length === 1 ? '▾ Ocultar a nota' : '▾ Ocultar as notas') : (v.notas.length === 1 ? '▸ Ver a nota' : `▸ Ver as ${v.notas.length} notas`)}
      </button>
      {aberto && (
        <div className="tabela-rolagem">
          <table className="tabela">
            <thead><tr><th>Mês</th><th>Data</th><th>Detalhamento</th><th className="num">Valor</th><th>Original</th></tr></thead>
            <tbody>
              {v.notas.map((n, i) => {
                const link = linkDespesa({ senador, categoria: categorias[n.cat], codigo: n.cod, ano: n.ano, mes: n.mes })
                return (
                  <tr key={`${n.cod}-${i}`}>
                    <td className="nowrap">{MESES[n.mes - 1]}/{n.ano}</td>
                    <td className="nowrap">{n.data ? data(n.data) : '—'}</td>
                    <td className="detalhamento">{n.det || <span className="fraco">sem detalhamento</span>}</td>
                    <td className="num nowrap">{moeda.format(n.valor)}</td>
                    <td className="nowrap">{link ? <a href={link.url} target="_blank" rel="noopener noreferrer">{link.comprovante ? 'Comprovante' : 'Detalhes'} ↗</a> : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** Veículos alugados (todas as notas de locação) e o valor FIPE de cada um. */
export const useAnaliseVeiculos = (linhas, categorias) => {
  const veiculos = useMemo(
    () => agruparVeiculos((linhas || []).filter((l) => ehLocacaoDeVeiculo(l, categorias[l.cat]))),
    [linhas, categorias]
  )
  const fipe = useFipe(veiculos)
  const acimaDaFipe = veiculos.filter((v) => fipe[v.chave] && fipe[v.chave].valor && v.total > fipe[v.chave].valor)
  return { veiculos, fipe, acimaDaFipe }
}

export default function Veiculos({ analise, anos, senador: s, indice }) {
  const { veiculos, fipe, acimaDaFipe } = analise
  const total = veiculos.reduce((a, v) => a + v.total, 0)
  const notas = veiculos.reduce((a, v) => a + v.notas.length, 0)
  const descritos = veiculos.filter((v) => v.descrito).length
  return (
    <div>
      <div className="detalhe-bloco">
        <p className="nota nota-esquerda">
          Notas de <strong>locação de veículos</strong> pagas com a cota ({anos[0]}–{anos.at(-1)}), agrupadas por veículo
          pela placa, Renavam, chassi ou pelo modelo e ano escritos nas notas, e comparadas com o valor do veículo
          na <a href={URL_SITE_FIPE} target="_blank" rel="noreferrer">Tabela FIPE</a> do mês atual.
        </p>
        <NotaAnosAoVivo tipo="ceaps" />
        {acimaDaFipe.length > 0 && (
          <div className="alerta-discrepancia" role="alert">
            <span className="exclamacao" aria-hidden="true">!</span>
            {acimaDaFipe.length === 1 ? 'Um veículo teve' : `${acimaDaFipe.length} veículos tiveram`} aluguel acima do valor do próprio veículo na Tabela FIPE:{' '}
            {acimaDaFipe.map((v) => `${v.modelo}${v.ano ? ` ${v.ano}` : ''} (${pct(v.total / fipe[v.chave].valor)})`).join('; ')}.
          </div>
        )}
        {veiculos.length === 0 ? <div className="nota nota-esquerda">Nenhuma nota de locação de veículo encontrada.</div> : (
          <h3 className="total-filtro">
            {moeda.format(total)} <span className="fraco">· {notas} {notas === 1 ? 'nota' : 'notas'} · {descritos} {descritos === 1 ? 'veículo identificado' : 'veículos identificados'}</span>
          </h3>
        )}
      </div>
      {veiculos.map((v) => <Veiculo key={v.chave} v={v} f={fipe[v.chave]} acima={acimaDaFipe.includes(v)} senador={s.id} categorias={indice.categorias} />)}
      {veiculos.length > 0 && (
        <p className="nota nota-esquerda">
          O valor FIPE é o preço médio de compra do veículo usado. O aluguel pode incluir seguro, manutenção, impostos e
          troca do veículo, que as notas em geral não detalham; e a cota não fixa preço para a locação. A identificação do
          modelo na FIPE é automática, a partir do texto das notas: confira o modelo usado em cada comparação.
        </p>
      )}
    </div>
  )
}
