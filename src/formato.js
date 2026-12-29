// Formatação e rótulos usados em todo o site.

export const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const moedaCurta = new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1,
})
export const inteiro = new Intl.NumberFormat('pt-BR')
export const pct = (x) => `${Math.round(x * 100)}%`

export const data = (iso) => {
  if (!iso) return ''
  const [a, m, d] = iso.slice(0, 10).split('-')
  return d ? `${d}/${m}/${a}` : iso
}

export const dataHora = (iso) => {
  const d = iso ? new Date(iso) : null
  return d && !isNaN(d) ? d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''
}

export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// Os nomes das categorias da cota no CSV do Senado são longos; estes são os rótulos curtos.
const ROTULOS = [
  [/^Aluguel de im/i, 'Aluguel de escritório'],
  [/^Locomo/i, 'Locomoção, hospedagem e combustível'],
  [/^Contrata..o de consultorias/i, 'Consultorias e assessorias'],
  [/^Divulga/i, 'Divulgação do mandato'],
  [/^Aquisi..o de material/i, 'Material e serviços de escritório'],
  [/^Passagens a/i, 'Passagens'],
  [/Seguran/i, 'Segurança privada'],
  [/^Servi.os postais/i, 'Serviços postais'],
]
export const rotuloCategoria = (nome) => {
  const r = ROTULOS.find(([re]) => re.test(nome || ''))
  if (r) return r[1]
  return nome && nome.length > 40 ? nome.slice(0, 38) + '…' : nome || 'Outras'
}

// Cores das categorias: as mesmas do posicionamento-parlamentares, pela categoria equivalente da
// cota da Câmara (CEAP). O Senado agrupa os gastos em menos categorias, com outros nomes:
//   Senado (CEAPS)                                      → Câmara (CEAP)
export const EQUIVALENCIAS_CAMARA = [
  [/^Divulga/i, '#2a78d6', 'Divulgação da atividade parlamentar'],                         // azul
  [/^Aluguel de im/i, '#e87ba4', 'Manutenção de escritório de apoio à atividade parlamentar'], // rosa
  [/^Contrata..o de consultorias/i, '#6250d6', 'Consultorias, pesquisas e trabalhos técnicos'], // violeta
  [/^Passagens a/i, '#eb6834', 'Passagem aérea - SIGEPA'],                                   // laranja
  [/^Locomo/i, '#814a8d', 'Locomoção, alimentação e hospedagem'],                            // ameixa
  [/^Aquisi..o de material/i, '#92ba66', 'Aquisição ou loc. de software; serv. postais; ass.'], // verde-sálvia
  [/Seguran/i, '#a4932e', 'Serviço de segurança prestado por empresa especializada'],        // oliva
  [/^Servi.os postais/i, '#7fe06a', 'Serviços postais'],                                     // verde-limão
]
// Cores para uma categoria nova do Senado, sem equivalente conhecido (demais cores da paleta da Câmara)
export const CORES = ['#1baf7a', '#eda100', '#008300', '#e34948', '#841c58', '#39b5ff', '#b249ac', '#984b16', '#004f8b', '#50ddd5']

/** Cor de uma categoria pelo nome (a mesma do tipo de gasto equivalente no posicionamento-parlamentares). */
export const corDoNome = (nome, i = 0) => {
  const e = EQUIVALENCIAS_CAMARA.find(([re]) => re.test(nome || ''))
  return e ? e[1] : CORES[i % CORES.length]
}

// As categorias são referidas pela posição na lista do índice (indice.categorias), que depende dos
// dados; registrarCategorias guarda os nomes para que corCategoria(posição) ache a cor pelo nome.
let nomesCategorias = []
export const registrarCategorias = (nomes) => { if (nomes) nomesCategorias = nomes }
export const corCategoria = (i) => corDoNome(nomesCategorias[i], i)

export const ESTADOS = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
  ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí',
  RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima',
  SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
}

// Votos no Plenário do Senado
export const VOTOS = {
  Sim: 'Sim',
  'Não': 'Não',
  'Abstenção': 'Abstenção',
  Votou: 'Votou (votação secreta)',
  'P-NRV': 'Presente, não registrou voto',
  'P-OD': 'Presente (obstrução declarada)',
  'Presidente (art. 51 RISF)': 'Presidiu a sessão (não vota)',
  AP: 'Ausente: atividade parlamentar',
  NCom: 'Não compareceu',
  LS: 'Licença saúde',
  LP: 'Licença particular',
  LAP: 'Licença: atividade parlamentar',
  MIS: 'Missão oficial',
  REP: 'Representação da Casa',
  LG: 'Licença gestante',
  AUS: 'Ausente',
}
export const rotuloVoto = (s) => VOTOS[s] || s

export const grupoDoVoto = (s) => {
  if (s === 'Sim') return 'sim'
  if (s === 'Não') return 'nao'
  if (/^Absten/.test(s)) return 'abstencao'
  if (s === 'Votou') return 'votou'
  if (/^P-|^Presidente/.test(s)) return 'presente'
  return 'ausente'
}

export const GRUPOS_VOTO = [
  ['sim', 'Sim', '#2f8f4e'],
  ['nao', 'Não', '#c2452d'],
  ['abstencao', 'Abstenção', '#d4a72c'],
  ['votou', 'Votou (secreta)', '#4aa3df'],
  ['presente', 'Presente sem voto', '#8a63c9'],
  ['ausente', 'Ausente / licença', '#9a9a92'],
]

export const RESULTADOS = { A: 'Aprovada', R: 'Rejeitada', P: 'Prejudicada', S: 'Sim' }

export const linkMateria = (codigoMateria) =>
  codigoMateria ? `https://www25.senado.leg.br/web/atividade/materias/-/materia/${codigoMateria}` : null

/** Presença em votações: votou ou estava presente, sobre o total de votações em que constou. */
export const presenca = (vt) =>
  vt && vt.total ? (vt.sim + vt.nao + vt.abstencao + vt.votou + vt.presente) / vt.total : null

// ---------------------------------------------------------------------------------------
// Link para a despesa no Portal da Transparência do Senado
//
// Cada despesa da cota tem uma página de detalhe (fornecedor, documento, valor) e, desde 2020,
// o comprovante digitalizado (nota fiscal, recibo, fatura) em PDF. O endereço usa:
//   - o código do senador (o mesmo da API legislativa);
//   - o número da categoria no sistema do Senado (diferente da ordem do índice);
//   - o id da despesa = COD_DOCUMENTO do CSV menos 2.000.000 (vale a partir de 2015; os
//     códigos anteriores são de outro sistema e não têm página de detalhe);
//   - o mês/ano de competência (MES/ANO do CSV).
// Ex.: https://www6g.senado.leg.br/transparencia/sen/5672/ceaps/1/detalhe/249003?mesAno=01/2025
const CATEGORIA_NO_SENADO = [
  [/^Aluguel de im/i, 1],
  [/^Aquisi..o de material/i, 2],
  [/^Locomo/i, 3],
  [/^Contrata..o de /i, 4],
  [/^Divulga/i, 5],
  [/^Passagens a/i, 8],
  [/Seguran.a privada/i, 9],
]
export const PRIMEIRO_ANO_DETALHE = 2015
export const PRIMEIRO_ANO_COMPROVANTE = 2020

export const linkDespesa = ({ senador, categoria, codigo, ano, mes }) => {
  if (!/^\d+$/.test(String(senador || '')) || !mes || !ano) return null
  const cod = Number(codigo)
  if (!Number.isInteger(cod) || cod < 2000000) return null
  const c = CATEGORIA_NO_SENADO.find(([re]) => re.test(categoria || ''))
  if (!c) return null
  return {
    url: `https://www6g.senado.leg.br/transparencia/sen/${senador}/ceaps/${c[1]}/detalhe/${cod - 2000000}?mesAno=${String(mes).padStart(2, '0')}/${ano}`,
    comprovante: ano >= PRIMEIRO_ANO_COMPROVANTE,
  }
}

// ---------------------------------------------------------------------------------------
// Mandatos: md = [[início, fim, UF, 1 = titular / 0 = suplente], ...]
export const resumoMandatos = (md) => {
  if (!md || !md.length) return null
  const titular = md.filter((m) => m[3]).length
  return { titular, suplente: md.length - titular, total: md.length }
}
export const textoMandatos = (md, { marcarSuplente = true } = {}) =>
  (md || []).map(([i, f, uf, t]) => `${i}–${f}${uf ? ` (${uf})` : ''}${t || !marcarSuplente ? '' : ' como suplente'}`).join(', ')
