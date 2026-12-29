// Consulta à Tabela FIPE pela API pública da Parallelum (espelho da tabela oficial; aceita chamadas
// do navegador). As respostas ficam em memória e no localStorage do navegador, por mês, para não
// repetir consultas. Usado pela aba "Veículos".
import { anoFipe, candidatosFipe, valorFipe } from './veiculos.js'

export const URL_FIPE = 'https://parallelum.com.br/fipe/api/v1/carros'
export const URL_SITE_FIPE = 'https://veiculos.fipe.org.br/'

const memoria = new Map()
const mesAtual = () => new Date().toISOString().slice(0, 7)

const lerCache = (chave) => {
  try {
    const x = JSON.parse(localStorage.getItem(chave) || 'null')
    return x && x.mes === mesAtual() ? x.dados : null
  } catch { return null }
}
const gravarCache = (chave, dados) => {
  try { localStorage.setItem(chave, JSON.stringify({ mes: mesAtual(), dados })) } catch { /* sem armazenamento: só memória */ }
}

const buscar = async (caminho, tentativas = 2) => {
  const chave = `fipe:${caminho}`
  if (memoria.has(chave)) return memoria.get(chave)
  const guardado = lerCache(chave)
  if (guardado) { memoria.set(chave, Promise.resolve(guardado)); return guardado }
  const p = (async () => {
    for (let i = 0; ; i++) {
      const r = await fetch(`${URL_FIPE}${caminho}`)
      if (r.ok) {
        const dados = await r.json()
        gravarCache(chave, dados)
        return dados
      }
      if (i + 1 >= tentativas || (r.status !== 429 && r.status < 500)) throw new Error(r.status === 429 ? 'limite de consultas da API da FIPE atingido; tente mais tarde' : `API da FIPE respondeu ${r.status}`)
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)))
    }
  })()
  memoria.set(chave, p)
  p.catch(() => memoria.delete(chave))
  return p
}

/**
 * Valor FIPE de um veículo agrupado (ver agruparVeiculos). Devolve
 * { valor, modelo, codigoFipe, anoModelo, combustivel, referencia } ou { motivo } quando não dá.
 */
export const avaliarVeiculo = async (v) => {
  if (!v.descrito || !v.modelo) return { motivo: 'a nota não descreve o veículo' }
  if (!v.marca) return { motivo: 'marca não identificada na descrição' }
  const marcas = await buscar('/marcas')
  const marca = marcas.find((m) => v.marca.fipe.test(m.nome))
  if (!marca) return { motivo: `marca ${v.marca.chave} não encontrada na FIPE` }
  const { modelos } = await buscar(`/marcas/${marca.codigo}/modelos`)
  const candidatos = candidatosFipe(v.modelo, v.marca, modelos)
  if (!candidatos.length) return { motivo: 'modelo não encontrado na FIPE' }
  if (!v.ano) return { motivo: 'a nota não informa o ano do veículo', sugestao: candidatos[0].nome }
  // o melhor candidato que tenha o ano do veículo
  for (const c of candidatos.filter((x) => x.pontos === candidatos[0].pontos || x.pontos >= 2).slice(0, 8)) {
    const anos = await buscar(`/marcas/${marca.codigo}/modelos/${c.codigo}/anos`)
    const codAno = anoFipe(anos, v.ano, v.modelo)
    if (!codAno) continue
    const p = await buscar(`/marcas/${marca.codigo}/modelos/${c.codigo}/anos/${codAno}`)
    return {
      valor: valorFipe(p.Valor),
      modelo: `${marca.nome} ${p.Modelo}`,
      codigoFipe: p.CodigoFipe,
      anoModelo: p.AnoModelo,
      combustivel: p.Combustivel,
      referencia: String(p.MesReferencia || '').trim(),
    }
  }
  return { motivo: `modelo de ${v.ano} não encontrado na FIPE`, sugestao: candidatos[0].nome }
}
