/*
 * Votação dos parlamentares nas eleições (TSE). O MESMO arquivo é usado no posicionamento-parlamentares
 * (src/analises/eleicoes.js) e no senadoEmDados (src/eleicoes.js): altere os dois juntos.
 *
 * Fonte: Portal de Dados Abertos do TSE, "Votação nominal por município e zona"
 * (cdn.tse.jus.br/estatistica/sead/odsele/votacao_candidato_munzona/votacao_candidato_munzona_<ano>.zip),
 * eleições gerais de 1994 a 2026, cargos de deputado federal e senador.
 *
 * Semente (eleicoes-semente.json.gz, gerada uma vez a partir desses arquivos, ver
 * scripts/.../tse-semente.mjs): { geradoEm, fonte, municipios: { <cód. TSE>: [nome, uf, cód. IBGE|null] },
 *   anos: { <ano>: { tot: { dep|sen: { <uf>: { v, n, eleitos, mun: { <cód. TSE>: votos nominais válidos } } } },
 *   cand: [[sq, cargo, uf, número, nome de urna, nome, partido, situação, coligação, votos, posição no estado,
 *   { <cód. TSE>: votos }, [cód. TSE dos municípios onde foi o mais votado do cargo]], ...] } } }
 * Só ficam na semente os eleitos, os primeiros suplentes de cada coligação e quem tem nome igual ao de algum
 * parlamentar dos dois sites (os demais candidatos entram só nos totais).
 */

export const URL_TSE_DADOS = 'https://dadosabertos.tse.jus.br/dataset/?groups=resultados'
export const urlVotacaoTse = (ano) => `https://cdn.tse.jus.br/estatistica/sead/odsele/votacao_candidato_munzona/votacao_candidato_munzona_${ano}.zip`
export const PRIMEIRA_ELEICAO_TSE = 1994
export const NOMES_CARGO = { dep: 'Deputado(a) federal', sen: 'Senador(a)' }

/** Ano da eleição de uma legislatura da Câmara (57ª: 2023–2027, eleita em 2022). */
export const anoDaEleicao = (legislatura) => 1794 + 4 * Number(legislatura)

const TITULOS = /^(DR|DRA|DOUTOR|DOUTORA|PR|PASTOR|PASTORA|PROF|PROFESSOR|PROFESSORA|DELEGADO|DELEGADA|CAPITAO|CORONEL|GENERAL|SARGENTO|CABO|MISSIONARIO|SUBTENENTE|TENENTE|COMANDANTE|MAJOR|PADRE|IRMAO|IRMA|DEP|DEPUTADO|DEPUTADA|SEN|SENADOR|SENADORA)\s+/

/** Nome para comparar: sem acentos, pontuação, observações entre parênteses e títulos. */
export const normNome = (s) => String(s || '').replace(/\s*\(.*$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase().replace(/[.,'`´-]/g, ' ').replace(/\s+/g, ' ').trim().replace(TITULOS, '')

const LIGA = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'JR', 'JUNIOR', 'FILHO', 'NETO', 'SOBRINHO'])
const termos = (s) => normNome(s).split(' ').filter((t) => t && !LIGA.has(t))

const distancia = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return 2
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
// termos iguais, ou com uma letra de diferença nos mais longos (FOLLETTO/FOLETTO, ZACHARIAS/ZACARIAS)
const mesmoTermo = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && distancia(a, b) <= 1)
const contidos = (ta, tb) => ta.length > 0 && ta.every((t) => tb.some((u) => mesmoTermo(t, u)))

/**
 * Semelhança entre um nome do parlamentar (a) e um nome do candidato (b): 1 iguais; 0,85 todos os termos de a
 * estão em b; 0,8 todos os termos de b estão em a (nome de urna curto: "DUARTE" para "Duarte Jr."); senão a
 * proporção de termos em comum (no máximo 0,7).
 */
export const semelhanca = (a, b) => {
  const na = normNome(a)
  const nb = normNome(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  const ta = termos(a)
  const tb = termos(b)
  if (contidos(ta, tb)) return 0.85
  if (tb.every((t) => t.length >= 3) && contidos(tb, ta)) return 0.8
  const comuns = ta.filter((t) => tb.some((u) => mesmoTermo(t, u))).length
  return (comuns / (new Set([...ta, ...tb]).size || 1)) * 0.7
}

const eleito = (sit) => /^ELEITO|^M[ÉE]DIA$/i.test(sit || '')
const C = { sq: 0, cargo: 1, uf: 2, nr: 3, urna: 4, nome: 5, partido: 6, sit: 7, colig: 8, v: 9, pos: 10, mun: 11, pri: 12 }

/** Índice da semente: por ano e cargo, a lista de candidatos (como objetos). */
export const indexarSemente = (semente) => {
  const porAno = {}
  for (const [ano, a] of Object.entries(semente.anos || {})) {
    porAno[ano] = { dep: [], sen: [] }
    for (const c of a.cand) {
      porAno[ano][c[C.cargo]].push({ sq: c[C.sq], cargo: c[C.cargo], uf: c[C.uf], nr: c[C.nr], urna: c[C.urna], nome: c[C.nome], partido: c[C.partido], sit: c[C.sit], colig: c[C.colig], v: c[C.v], pos: c[C.pos], mun: c[C.mun], pri: c[C.pri] || [] })
    }
  }
  return porAno
}

/**
 * Candidatos possíveis de um parlamentar numa eleição, do mais provável ao menos: semelhança do nome
 * (parlamentar ou civil, com o nome de urna ou o civil do candidato) no mesmo estado; eleitos e mais votados
 * primeiro nos empates. Em outro estado, só com nome igual.
 */
export const candidatosPossiveis = (lista, nomes, uf, { minimo = 0.8, civis = [] } = {}) => {
  const out = []
  const avaliar = (c, outroEstado) => {
    let s = 0
    for (const n of nomes) if (n) s = Math.max(s, semelhanca(n, c.urna), semelhanca(n, c.nome))
    if (outroEstado ? s < 1 : s < minimo) return
    // com o nome civil dos dois lados, um nome de urna parecido não basta: os nomes civis têm de combinar
    if (s < 1 && civis.length && c.nome && !civis.some((n) => semelhanca(n, c.nome) >= 0.5 || semelhanca(c.nome, n) >= 0.5)) return
    out.push({ c, s })
  }
  for (const c of lista) if (c.uf === uf) avaliar(c, false)
  if (!out.length) for (const c of lista) if (c.uf !== uf) avaliar(c, true)
  return out.sort((x, y) => y.s - x.s || (eleito(y.c.sit) ? 1 : 0) - (eleito(x.c.sit) ? 1 : 0) || y.c.v - x.c.v)
}
export const acharCandidato = (lista, nomes, uf, op) => { const r = candidatosPossiveis(lista, nomes, uf, op); return r.length ? r[0].c : null }

/** Resultado de um candidato numa eleição, pronto para o site (municípios pelo código IBGE quando houver). */
export const resultadoDoCandidato = (semente, ano, c, extra = {}) => {
  const t = semente.anos[ano].tot[c.cargo][c.uf] || { v: 0, mun: {} }
  const pri = new Set((c.pri || []).map(String))
  // um município pode ter mais de um código do TSE ao longo dos anos: soma pelo código IBGE
  const porMun = new Map()
  for (const [cd, tv] of Object.entries(t.mun)) {
    const m = semente.municipios[cd] || [cd, c.uf, null]
    const k = m[2] || `tse${cd}`
    const x = porMun.get(k) || { nome: m[0], v: 0, t: 0, p: 0 }
    x.v += (c.mun && c.mun[cd]) || 0
    x.t += tv
    if (pri.has(cd)) x.p = 1
    porMun.set(k, x)
  }
  // só os municípios com votos (no mapa, os demais aparecem como "sem votos")
  const mun = [...porMun].filter(([, x]) => x.v > 0).map(([k, x]) => [k, x.nome, x.v, x.t, x.p]).sort((a, b) => b[2] - a[2] || b[3] - a[3])
  return {
    ano: Number(ano), cargo: c.cargo, uf: c.uf, numero: c.nr, urna: c.urna, nome: c.nome, partido: c.partido,
    coligacao: c.colig, situacao: c.sit, votos: c.v, posicao: c.pos, candidatos: t.n || null, eleitos: t.eleitos || null,
    votosEstado: t.v, municipiosEstado: porMun.size, mun, ...extra,
  }
}

/** Pedidos de um deputado: uma eleição por legislatura (desde 1994). pessoa: { nome, outrosNomes, uf, legislaturas } */
export const pedidosDoDeputado = (pessoa) => [...new Set(pessoa.legislaturas || [])].sort((a, b) => a - b)
  .map((l) => ({ ano: anoDaEleicao(l), cargo: 'dep', uf: pessoa.uf, nomes: [pessoa.nome, ...(pessoa.outrosNomes || [])], civis: pessoa.outrosNomes || [], extra: { legislatura: l } }))
  .filter((p) => p.ano >= PRIMEIRA_ELEICAO_TSE)

/**
 * Pedidos de um senador, pelos mandatos [início, fim, uf, titular(1|0), { p: suplência, t: [cód., nome do titular] }]:
 * eleição no ano anterior ao início. O suplente não recebe votos: usa a votação do titular da chapa.
 */
export const pedidosDoSenador = (pessoa) => (pessoa.mandatos || []).map((m) => {
  const base = { ano: Number(m[0]) - 1, cargo: 'sen', uf: m[2] || pessoa.uf, extra: { mandato: [m[0], m[1]] } }
  if (m[3]) return { ...base, nomes: [pessoa.nome, ...(pessoa.outrosNomes || [])], civis: pessoa.outrosNomes || [] }
  const tit = m[4] && m[4].t
  return tit ? { ...base, nomes: [tit[1]], soEleitos: true, compartilhado: true, extra: { ...base.extra, suplenteDe: tit[1], suplencia: (m[4] && m[4].p) || 'Suplente' } } : null
}).filter((p) => p && p.ano >= PRIMEIRA_ELEICAO_TSE)

/**
 * Liga todos os parlamentares de uma Casa às candidaturas, sem dar a mesma candidatura a duas pessoas (fica com
 * quem tem o nome mais parecido; a outra tenta a próxima opção). pessoas: [{ id, ...}]; pedidos(pessoa) -> pedidos.
 * Devolve Map(id -> [resultado por eleição, em ordem de ano]).
 */
export const atribuirEleicoes = (semente, idx, pessoas, pedidos) => {
  const fila = []
  for (const p of pessoas) {
    for (const q of pedidos(p)) {
      if (!idx[q.ano]) continue
      const lista = q.soEleitos ? idx[q.ano][q.cargo].filter((c) => eleito(c.sit)) : idx[q.ano][q.cargo]
      const opcoes = candidatosPossiveis(lista, q.nomes, q.uf, { civis: q.civis || [] }).slice(0, 4)
      if (opcoes.length) fila.push({ id: p.id, q, opcoes })
    }
  }
  const ocupado = new Map() // ano|sq -> semelhança de quem ficou
  const escolha = new Map() // item -> candidato
  // os de nome mais parecido escolhem primeiro
  const ordem = fila.slice().sort((a, b) => b.opcoes[0].s - a.opcoes[0].s)
  for (const item of ordem) {
    for (const o of item.opcoes) {
      const k = `${item.q.ano}|${o.c.uf}|${o.c.cargo}|${o.c.sq}` // nos anos antigos o sequencial só é único no estado
      if (!item.q.compartilhado && ocupado.has(k)) continue
      if (!item.q.compartilhado) ocupado.set(k, o.s)
      escolha.set(item, o.c)
      break
    }
  }
  const out = new Map()
  for (const item of fila) {
    const c = escolha.get(item)
    if (!c) continue
    if (!out.has(item.id)) out.set(item.id, [])
    out.get(item.id).push(resultadoDoCandidato(semente, item.q.ano, c, item.q.extra))
  }
  for (const l of out.values()) l.sort((a, b) => a.ano - b.ano)
  return out
}

// ---------------------------------------------------------------------------------------------
// Apresentação
// ---------------------------------------------------------------------------------------------
const M = { cod: 0, nome: 1, votos: 2, total: 3, primeiro: 4 }
export const CAMPOS_MUN = M

/** Indicadores de uma eleição: concentração e alcance dos votos. */
export const indicadoresEleicao = (r) => {
  const com = r.mun.filter((m) => m[M.votos] > 0)
  const ord = com.slice().sort((a, b) => b[M.votos] - a[M.votos])
  const soma = (n) => ord.slice(0, n).reduce((s, m) => s + m[M.votos], 0)
  // menor número de municípios que reúne metade dos votos
  let acum = 0
  let metade = 0
  for (const m of ord) { acum += m[M.votos]; metade += 1; if (acum * 2 >= r.votos) break }
  return {
    municipios: com.length,
    municipiosEstado: r.municipiosEstado || r.mun.length,
    pctEstado: r.votosEstado ? r.votos / r.votosEstado : null,
    pctMaior: r.votos ? soma(1) / r.votos : null,
    pct10: r.votos ? soma(10) / r.votos : null,
    metade,
    primeiroEm: r.mun.filter((m) => m[M.primeiro]).length,
  }
}

/** Escala de cor (0..1) em 6 faixas, do claro ao escuro. */
export const FAIXAS_COR = ['#f1f5f9', '#dbeafe', '#93c5fd', '#3b82f6', '#1d4ed8', '#1e3a8a']
export const faixa = (x, limites) => {
  if (!x) return 0
  for (let i = 0; i < limites.length; i++) if (x <= limites[i]) return i + 1
  return limites.length + 1
}
/** Limites das faixas (5 cortes) por quantis dos valores positivos. */
export const limitesPorQuantis = (valores) => {
  const v = valores.filter((x) => x > 0).sort((a, b) => a - b)
  if (!v.length) return [0, 0, 0, 0]
  return [0.2, 0.4, 0.6, 0.8].map((q) => v[Math.min(v.length - 1, Math.floor(q * v.length))])
}

// ---------------------------------------------------------------------------------------------
// Cruzamento com as emendas (arquivo emendas/<id>.json, ver emendas.js)
// ---------------------------------------------------------------------------------------------

/** Chave para comparar nomes de município (IBGE x Portal da Transparência). */
export const chaveMunicipio = (nome) => String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  .replace(/[^A-Z0-9]+/g, ' ').replace(/\b(D|DE|DA|DO|DAS|DOS)\b/g, ' ').replace(/\s+/g, '').trim()

/**
 * Orçamentos ligados a uma eleição. "antes": os quatro orçamentos até o ano da eleição (emendas que já
 * chegavam aos municípios quando o eleitor votou). "mandato": os orçamentos emendados durante o mandato
 * conquistado (a emenda do orçamento do ano Y é apresentada em Y-1).
 */
export const orcamentosDaEleicao = (r) => {
  const antes = [r.ano - 3, r.ano - 2, r.ano - 1, r.ano]
  let mandato = []
  if (r.legislatura) { const ini = 1795 + 4 * r.legislatura; mandato = [ini + 1, ini + 2, ini + 3, ini + 4] }
  else if (r.mandato) for (let a = Number(r.mandato[0]) + 1; a <= Number(r.mandato[1]); a++) mandato.push(a)
  return { antes, mandato }
}

/** Valor pago a municípios (emendas individuais) por chave de município, nos orçamentos dados, num estado. */
export const emendasPorMunicipio = (emendas, anos, uf) => {
  const out = new Map()
  if (!emendas || !emendas.anos) return out
  for (const a of anos) {
    const d = emendas.anos[a]
    if (!d || !d.mun) continue
    for (const [k, v] of Object.entries(d.mun)) {
      const i = k.lastIndexOf('|')
      if (i >= 0 && k.slice(i + 1) !== uf) continue
      const c = chaveMunicipio(i >= 0 ? k.slice(0, i) : k)
      out.set(c, (out.get(c) || 0) + v)
    }
  }
  return out
}

/**
 * Cruza uma eleição com as emendas: por município (pelo código usado no mapa) o valor antes da eleição e no
 * mandato, e um resumo de como votaram os municípios que receberam emendas antes da eleição.
 */
export const cruzarEleicaoEmendas = (r, emendas) => {
  const { antes, mandato } = orcamentosDaEleicao(r)
  const ea = emendasPorMunicipio(emendas, antes, r.uf)
  const em = emendasPorMunicipio(emendas, mandato, r.uf)
  const porCod = new Map()
  const acum = { com: { v: 0, t: 0, n: 0, valor: 0 }, sem: { v: 0, t: 0, n: 0 } }
  for (const m of r.mun) {
    const c = chaveMunicipio(m[M.nome])
    const a = ea.get(c) || 0
    const b = em.get(c) || 0
    if (a || b) porCod.set(String(m[M.cod]), [a, b])
    const g = a > 0 ? acum.com : acum.sem
    g.v += m[M.votos]; g.t += m[M.total]; g.n += 1
    if (a > 0) acum.com.valor += a
  }
  const temAntes = [...ea.values()].some((v) => v > 0)
  const temMandato = [...em.values()].some((v) => v > 0)
  return {
    antes, mandato, porCod, temAntes, temMandato,
    totalAntes: [...ea.values()].reduce((s, v) => s + v, 0),
    totalMandato: [...em.values()].reduce((s, v) => s + v, 0),
    resumo: {
      municipiosComEmenda: acum.com.n,
      valorComVoto: acum.com.valor,
      parteDosVotos: r.votos ? acum.com.v / r.votos : null,
      mediaCom: acum.com.t ? acum.com.v / acum.com.t : null, // % dos votos do município, onde houve emenda
      mediaSem: acum.sem.t ? acum.sem.v / acum.sem.t : null, // e onde não houve (só municípios em que teve voto)
    },
  }
}

/** Eleição que deu o mandato em que o orçamento do ano Y foi emendado (a última com ano <= Y-2). */
export const eleicaoDoOrcamento = (eleicoes, ano) => (eleicoes || []).filter((r) => r.ano <= Number(ano) - 2).sort((a, b) => b.ano - a.ano)[0] || null
/** Eleição que deu o mandato vigente no ano Y (para os apoios, registrados no próprio ano). */
export const eleicaoDoAno = (eleicoes, ano) => (eleicoes || []).filter((r) => r.ano <= Number(ano) - 1).sort((a, b) => b.ano - a.ano)[0] || null

/** Votação de uma eleição por chave de município: Map(chave -> [votos, total do município, foi o mais votado]). */
export const votacaoPorMunicipio = (r) => new Map((r ? r.mun : []).map((m) => [chaveMunicipio(m[M.nome]), [m[M.votos], m[M.total], m[M.primeiro]]]))
