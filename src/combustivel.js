// Gastos com combustível pagos com a cota, comparados com os preços da ANP (Levantamento de Preços
// de Combustíveis, médias mensais por estado). Lógica pura, sem React e sem rede: usada pelo
// gerador de dados (que publica dados/anp.json), pelo modo ao vivo e pelo painel de combustível.
import { ehLocacaoDeVeiculo, normalizar } from './veiculos.js'

export { ARQUIVOS_ANP, PAGINA_ANP, PRIMEIRO_MES_ANP, PRODUTOS, URL_ANP, montarPrecosAnp, precoAnp } from '../scripts/dados/lib/anp.mjs'
import { precoAnp } from '../scripts/dados/lib/anp.mjs'

// ---------------------------------------------------------------------------------------------
// Notas de combustível
// ---------------------------------------------------------------------------------------------

const RE_COMBUSTIVEL = /COMBUST|GASOLINA|ETANOL|ALCOOL|DIESEL|ABASTEC|LUBRIFICANTE/
const RE_POSTO = /\bPOSTOS?\b|COMBUSTIVE|PETROLEO|DERIVADOS DE PETROLEO|\bPETRO\b|AUTO POSTO|ABASTECEDORA|REVENDEDORA DE COMBUST/
const RE_AVIACAO = /AERONAVE|AVIACAO|\bQAV\b|QUEROSENE|AVGAS|HELICOPTERO|JET ?A/

/** Nota de combustível para veículo terrestre (exclui aeronaves e locação de veículos). */
export const ehCombustivel = (linha, nomeCategoria) => {
  if (!/^Locomo/i.test(nomeCategoria || '')) return false
  if (ehLocacaoDeVeiculo(linha, nomeCategoria)) return false
  const det = normalizar(linha.det)
  const forn = normalizar(linha.forn && linha.forn[0])
  if (RE_AVIACAO.test(det) || RE_AVIACAO.test(forn)) return false
  if (det) return RE_COMBUSTIVEL.test(det) && !/HOSPEDAGEM|PASSAGE|ALIMENTACAO|REFEICAO/.test(det)
  return RE_POSTO.test(forn)
}

/** Combustível citado na nota (gasolina quando não diz). */
export const produtoDaNota = (det) => {
  const t = normalizar(det)
  if (/DIESEL|\bS-?10\b|\bS-?500\b/.test(t)) return { produto: 'diesel', presumido: false }
  if (/ETANOL|ALCOOL/.test(t)) return { produto: 'etanol', presumido: false }
  if (/GASOLINA/.test(t)) return { produto: 'gasolina', presumido: false }
  return { produto: 'gasolina', presumido: true }
}

const numeroBR = (s) => {
  const t = String(s).trim()
  // "1.234,56" / "22,733" / "22.733" (milhar ou decimal?) / "4.399"
  if (/,/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'))
  return Number(t)
}

/** Litros e preço por litro escritos na nota (quando há). */
export const litrosEPreco = (det, valor) => {
  const t = normalizar(det)
  const ml = /(\d{1,5}(?:[.,]\d{1,3})?)\s*(?:L|LT|LTS|LITROS?)\b(?!\s*\/)/.exec(t)
  const mp = /(?:VALOR|PRECO)\s*(?:UNITARIO\s*)?(?:DO|POR|P\/)?\s*LITRO\s*(?:DE\s*)?:?\s*(?:R\$)?\s*(\d{1,2}[.,]\d{2,3})/.exec(t)
    || /R\$\s*(\d{1,2}[.,]\d{2,3})\s*(?:\/|POR|O)\s*(?:L|LT|LITRO)\b/.exec(t)
  let litros = ml ? numeroBR(ml[1]) : null
  let preco = mp ? numeroBR(mp[1]) : null
  if (litros && !(litros > 0 && litros < 5000)) litros = null
  if (preco && !(preco > 0.5 && preco < 20)) preco = null
  if (litros && !preco && valor > 0) preco = Math.round((valor / litros) * 1000) / 1000
  if (preco && !litros && valor > 0) litros = Math.round((valor / preco) * 1000) / 1000
  return { litros, preco }
}

// ---------------------------------------------------------------------------------------------
// Análise
// ---------------------------------------------------------------------------------------------

/**
 * Limite de litros por mês para o alerta: 500 L correspondem a cerca de 5.000 km num carro que faz
 * 10 km/l (≈ 230 km por dia útil). A cota é do gabinete e pode abastecer mais de um veículo.
 */
export const LIMITE_LITROS_MES = 500
/** Tolerância sobre o preço máximo da ANP antes de apontar o preço por litro da nota. */
export const TOLERANCIA_PRECO = 0.02

/**
 * Analisa as notas de combustível de um senador. Para estimar litros e conferir preços usa o preço
 * do estado do senador ou o do DF (onde fica o Senado), o maior dos dois: assim a estimativa de
 * litros é conservadora (menor) e o preço da nota só é apontado se passar do máximo dos dois.
 */
export const analisarCombustivel = (linhas, precos, uf, { limite = LIMITE_LITROS_MES } = {}) => {
  const notas = linhas.map((l) => {
    const { produto, presumido } = produtoDaNota(l.det)
    const refUf = precoAnp(precos, uf, produto, l.ano, l.mes)
    const refDf = uf === 'DF' ? null : precoAnp(precos, 'DF', produto, l.ano, l.mes)
    const media = Math.max(refUf ? refUf.media : 0, refDf ? refDf.media : 0) || null
    const maximo = Math.max(refUf ? refUf.maximo : 0, refDf ? refDf.maximo : 0) || null
    const declarado = litrosEPreco(l.det, l.valor)
    const litros = declarado.litros ?? (media && l.valor > 0 ? l.valor / media : null)
    const acima = declarado.preco != null && maximo != null && declarado.preco > maximo * (1 + TOLERANCIA_PRECO)
    return {
      ...l, produto, presumido, litros, litrosDeclarados: declarado.litros != null, precoLitro: declarado.preco,
      anp: { media, maximo, mes: (refUf || refDf || {}).mes || null }, precoAcima: acima,
    }
  })
  const porMes = new Map()
  for (const n of notas) {
    const k = `${n.ano}-${String(n.mes).padStart(2, '0')}`
    const m = porMes.get(k) || { mes: k, ano: n.ano, m: n.mes, valor: 0, litros: 0, notas: [] }
    m.valor += n.valor
    m.litros += n.litros || 0
    m.notas.push(n)
    porMes.set(k, m)
  }
  const meses = [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes))
  for (const m of meses) m.alto = m.litros > limite
  const total = notas.reduce((a, n) => a + n.valor, 0)
  const litros = notas.reduce((a, n) => a + (n.litros || 0), 0)
  return {
    notas,
    meses,
    total,
    litros,
    mediaLitrosMes: meses.length ? litros / meses.length : 0,
    precoAcima: notas.filter((n) => n.precoAcima),
    mesesAltos: meses.filter((m) => m.alto),
    comLitros: notas.filter((n) => n.litrosDeclarados).length,
    limite,
  }
}

/** Há discrepância (para o alerta no botão)? */
export const temDiscrepanciaCombustivel = (a) => !!a && (a.precoAcima.length > 0 || a.mesesAltos.length > 0)
