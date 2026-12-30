/*
 * Eleições (TSE) no gerador de dados. O MESMO arquivo está no posicionamento-parlamentares
 * (scripts/dados-estaticos/eleicoes.mjs) e no senadoEmDados (scripts/dados/lib/eleicoesTse.mjs).
 * As regras ficam no módulo comum `e` (src/analises/eleicoes.js / src/eleicoes.js).
 *
 * A votação de eleições passadas não muda: vem da semente do repositório (eleicoes-semente.json.gz,
 * gerada por tse-semente.mjs a partir dos arquivos do TSE). Os mapas municipais ficam em public/mapas.
 *
 *   eleicoes/indice.json  { geradoEm, fonte, anos, parlamentares }
 *   eleicoes/<id>.json    { geradoEm, fonte, eleicoes: [resultado por eleição (ver resultadoDoCandidato)] }
 */
import fs from 'fs'
import zlib from 'zlib'

export const lerSemente = (arquivo) => (fs.existsSync(arquivo) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(arquivo)).toString('utf8')) : null)

/**
 * pessoas: [{ id, nome, outrosNomes, uf, legislaturas | mandatos }]; casa: 'dep' | 'sen'.
 * gravar(rel, objeto). Devolve { parlamentares, comEleicao, eleicoes }.
 */
export function gravarEleicoes({ e, semente, pessoas, casa, gravar, agora, log = console.log }) {
  const idx = e.indexarSemente(semente)
  const pedidos = casa === 'dep' ? e.pedidosDoDeputado : e.pedidosDoSenador
  const porPessoa = e.atribuirEleicoes(semente, idx, pessoas, pedidos)
  const fonte = semente.fonte
  let eleicoes = 0
  let esperadas = 0
  for (const p of pessoas) esperadas += pedidos(p).filter((q) => idx[q.ano]).length
  for (const [id, lista] of porPessoa) {
    eleicoes += lista.length
    gravar(`eleicoes/${id}.json`, { geradoEm: agora, fonte, eleicoes: lista })
  }
  gravar('eleicoes/indice.json', { geradoEm: agora, fonte, anos: Object.keys(semente.anos).map(Number), parlamentares: porPessoa.size })
  log(`Eleições: ${porPessoa.size} parlamentares, ${eleicoes} de ${esperadas} eleições encontradas no TSE.`)
  return { parlamentares: pessoas.length, comEleicao: porPessoa.size, eleicoes, esperadas }
}
