// Gráfico em degraus do histórico de um valor (cota ou verba de gabinete). Cada ponto é uma
// mudança; clicar num ponto mostra o documento que a estabeleceu.
import { useState } from 'react'
import { moeda } from '../formato.js'
import { anoDecimal, dataBR } from '../historico.js'

const L = 640
const A = 200
const M = { esq: 58, dir: 14, topo: 14, base: 26 }

/** Passo "redondo" (1, 2, 2,5 ou 5 × 10^n) para o eixo dos valores. */
const passoBonito = (bruto) => {
  const base = 10 ** Math.floor(Math.log10(bruto))
  return [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto)
}

const curto = (v) => (v >= 1000 ? `${Math.round(v / 1000)} mil` : String(Math.round(v)))

/**
 * pontos: [{ data, valor, faixa?: [min, max] }]; o último degrau vai até `ate` (ISO, padrão hoje).
 */
export function GraficoDegraus({ pontos, selecionado, onSelect, rotuloValor = 'valor', cor = '#1d4f9e', ate }) {
  const fimIso = ate || new Date().toISOString().slice(0, 10)
  const x0 = Math.floor(anoDecimal(pontos[0].data))
  const x1 = Math.max(anoDecimal(fimIso), anoDecimal(pontos[pontos.length - 1].data) + 0.3)
  const altos = pontos.map((p) => (p.faixa ? p.faixa[1] : p.valor))
  const passo = passoBonito(Math.max(...altos) / 4)
  const yMax = Math.ceil((Math.max(...altos) * 1.05) / passo) * passo
  const X = (iso) => M.esq + ((anoDecimal(iso) - x0) / (x1 - x0)) * (L - M.esq - M.dir)
  const Xn = (n) => M.esq + ((n - x0) / (x1 - x0)) * (L - M.esq - M.dir)
  const Y = (v) => A - M.base - (v / yMax) * (A - M.base - M.topo)

  const fimX = Xn(x1)
  const degraus = (f) => pontos.map((p, i) => {
    const xa = X(p.data)
    const xb = i < pontos.length - 1 ? X(pontos[i + 1].data) : fimX
    return { xa, xb, y: f(p) }
  })
  const linha = degraus((p) => Y(p.valor))
  const caminho = linha.map((d, i) => `${i ? 'L' : 'M'}${d.xa},${d.y} L${d.xb},${d.y}`).join(' ')
  const faixa = pontos[0].faixa
    ? degraus((p) => p.faixa).map((d, i) => <rect key={i} x={d.xa} width={d.xb - d.xa} y={Y(d.y[1])} height={Y(d.y[0]) - Y(d.y[1])} fill={cor} opacity="0.12" />)
    : null

  const anos = []
  const passoAno = x1 - x0 > 10 ? 2 : 1
  for (let a = x0; a <= Math.floor(x1); a += passoAno) anos.push(a)

  return (
    <svg className="grafico-degraus" viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Histórico do ${rotuloValor}`}>
      {Array.from({ length: Math.round(yMax / passo) + 1 }, (_, i) => i * passo).map((v) => (
        <g key={v}>
          <line x1={M.esq} x2={L - M.dir} y1={Y(v)} y2={Y(v)} stroke="#e3e6ec" />
          <text x={M.esq - 6} y={Y(v) + 4} textAnchor="end" className="eixo">{curto(v)}</text>
        </g>
      ))}
      {anos.map((a) => <text key={a} x={Xn(a)} y={A - 8} textAnchor="middle" className="eixo">{a}</text>)}
      {faixa}
      <path d={caminho} fill="none" stroke={cor} strokeWidth="2.5" />
      {pontos.map((p, i) => {
        const ativo = i === selecionado
        return (
          <g key={p.data} className="ponto-historico" onClick={() => onSelect(i)} role="button" tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(i))}
            aria-label={`${dataBR(p.data)}: ${moeda.format(p.valor)}`} aria-pressed={ativo}>
            <title>{`${dataBR(p.data)}: ${moeda.format(p.valor)}${p.documento ? ` · ${p.documento}` : ''}`}</title>
            <circle cx={X(p.data)} cy={Y(p.valor)} r="12" fill="transparent" />
            <circle cx={X(p.data)} cy={Y(p.valor)} r={ativo ? 7 : 5} fill={ativo ? cor : '#fff'} stroke={cor} strokeWidth="2.5" />
          </g>
        )
      })}
    </svg>
  )
}

/** Gráfico + quadro com o documento do ponto escolhido. */
export function HistoricoComDocumento({ titulo, pontos, rotuloValor, detalhe, nota }) {
  const [sel, setSel] = useState(pontos.length - 1)
  const p = pontos[sel]
  return (
    <div className="historico">
      <h3>{titulo} <span className="fraco">· clique num ponto para ver o documento que fixou o valor</span></h3>
      <GraficoDegraus pontos={pontos} selecionado={sel} onSelect={setSel} rotuloValor={rotuloValor} />
      <div className="historico-doc" aria-live="polite">
        <div className="historico-doc-cab">
          <strong>{dataBR(p.data)}</strong> · <a href={p.url} target="_blank" rel="noreferrer">{p.documento}</a>
        </div>
        {detalhe(p, sel > 0 ? pontos[sel - 1] : null)}
        <div className="fraco">{p.descricao}</div>
        {p.fonteValores && (
          <div className="fraco">Valores: <a href={p.fonteValores.url} target="_blank" rel="noreferrer">{p.fonteValores.rotulo}</a>.</div>
        )}
      </div>
      {nota && <p className="nota">{nota}</p>}
    </div>
  )
}
