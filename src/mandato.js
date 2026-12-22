// Mandato no Senado: 8 anos (duas legislaturas). A cada 4 anos a eleição renova, alternadamente,
// 1/3 (27) e 2/3 (54) das 81 cadeiras (Constituição, art. 46, §§ 1º e 2º).
// A legislatura de início do mandato identifica o "grupo" do senador e dá a cor usada no site.

export const CADEIRAS = 81
export const UM_TERCO = 27
export const DOIS_TERCOS = 54

/** Legislatura que começa em fevereiro de `ano` (57ª = 2023). */
export const legislaturaQueComecaEm = (ano) => 57 + Math.round((ano - 2023) / 4)
export const inicioDaLegislatura = (leg) => 2023 + 4 * (leg - 57)

/** Quantas cadeiras a eleição que antecede a legislatura `leg` renovou: alterna 2/3 (56ª, 58ª...) e 1/3 (57ª, 59ª...). */
export const cadeirasRenovadas = (leg) => (leg % 2 === 0 ? DOIS_TERCOS : UM_TERCO)

// Cores por legislatura de início do mandato (as mais recentes bem distintas; as antigas em tons neutros)
const CORES = {
  58: '#7c3aed', // 2027–2035 (eleitos em 2026)
  57: '#0f766e', // 2023–2031 (eleitos em 2022)
  56: '#c2620c', // 2019–2027 (eleitos em 2018)
  55: '#8f6b4a', // 2015–2023
  54: '#5b7b9a', // 2011–2019
}
export const corDaLegislatura = (leg) => CORES[leg] || '#7b7f86'

/** O ano "efetivo" de hoje para mandatos: janeiro ainda pertence à legislatura anterior. */
const anoDeReferencia = (hoje = new Date()) => (hoje.getMonth() === 0 ? hoje.getFullYear() - 1 : hoje.getFullYear())

/**
 * Mandato atual (ou o último) de um senador a partir de md = [[início, fim, UF, titular], ...].
 * @returns { inicio, fim, uf, titular, leg, atual } ou null
 */
export const mandatoAtual = (md, hoje = new Date()) => {
  if (!md || !md.length) return null
  const ano = anoDeReferencia(hoje)
  const vigente = md.filter(([i, f]) => i <= ano && ano < f).sort((a, b) => b[0] - a[0])[0]
  const m = vigente || md.slice().sort((a, b) => b[0] - a[0])[0]
  return { inicio: m[0], fim: m[1], uf: m[2], titular: !!m[3], leg: legislaturaQueComecaEm(m[0]), atual: !!vigente, suplencia: (!m[3] && m[4]) || null }
}

/** Grupos de mandato vigentes hoje e o próximo (eleição já realizada ou a próxima). */
export const gruposDeMandato = (hoje = new Date()) => {
  const ano = anoDeReferencia(hoje)
  const legAtual = 57 + Math.floor((ano - 2023) / 4)
  // os dois grupos em exercício começaram na legislatura atual e na anterior
  const grupos = [legAtual - 1, legAtual].map((leg) => {
    const inicio = inicioDaLegislatura(leg)
    return { leg, inicio, fim: inicio + 8, eleicao: inicio - 1, cadeiras: cadeirasRenovadas(leg), emExercicio: true }
  })
  // o grupo que substitui o mais antigo, eleito na próxima eleição (ou na que já ocorreu, se a posse ainda não aconteceu)
  const proxima = legAtual + 1
  const inicioProx = inicioDaLegislatura(proxima)
  grupos.push({ leg: proxima, inicio: inicioProx, fim: inicioProx + 8, eleicao: inicioProx - 1, cadeiras: cadeirasRenovadas(proxima), emExercicio: false })
  return grupos
}

/** "1º Suplente" -> "1ª suplente" (senadora) ou "1º suplente" */
export const rotuloSuplencia = (participacao, sexo) => {
  const t = String(participacao || 'Suplente').toLowerCase()
  return sexo === 'F' ? t.replace('º', 'ª') : t
}

// ---------------------------------------------------------------------------------------
// Exercício do mandato (a partir do 5º elemento de cada mandato em `md`)
//   titular:  { ex: [[inicio, fim, causa]], sb: [[id, nome, participacao, inicio, fim, causa]] }
//   suplente: { p, t: [id, nome], ex: [[inicio, fim, causa]], at: [[fim, causa]] }
// ---------------------------------------------------------------------------------------

/** Quando e por que o senador deixou o exercício (último período conhecido). null se não se sabe. */
export const saidaDoExercicio = (md, hoje = new Date()) => {
  const ano = anoDeReferencia(hoje)
  const lista = (md || []).slice().sort((a, b) => a[0] - b[0])
  const periodos = lista.flatMap((m) => ((m[4] && m[4].ex) || []).map(([inicio, fim, causa]) => ({ inicio, fim, causa, fimMandato: m[1] })))
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
  const ultimo = periodos[periodos.length - 1]
  if (ultimo && ultimo.fim) return { data: ultimo.fim, causa: ultimo.causa || '' }
  // sem data de saída: se o mandato já terminou, a saída foi no fim do mandato (31 de janeiro)
  const fimMandato = ultimo ? ultimo.fimMandato : lista.length ? lista[lista.length - 1][1] : null
  if (fimMandato && fimMandato <= ano) return { data: `${fimMandato}-01-31`, causa: 'Fim do mandato' }
  return null
}

/** Períodos do titular e dos suplentes que o substituíram, em ordem. */
export const linhaDoExercicio = (mandato) => {
  const x = mandato && mandato[3] && mandato[4]
  if (!x) return []
  return [
    ...(x.ex || []).map(([inicio, fim, causa]) => ({ titular: true, inicio, fim, causa })),
    ...(x.sb || []).map(([id, nome, participacao, inicio, fim, causa]) => ({ titular: false, id, nome, participacao, inicio, fim, causa })),
  ].sort((a, b) => a.inicio.localeCompare(b.inicio) || (a.titular ? -1 : 1))
}

/** Houve afastamento do titular nesse mandato (saiu e outro exerceu, ou saiu e voltou)? */
export const teveAfastamento = (mandato) => {
  const x = mandato && mandato[3] && mandato[4]
  return !!x && ((x.sb && x.sb.length > 0) || (x.ex || []).length > 1)
}

/** Início e término da suplência (do 1º ao último período de exercício do suplente). */
export const periodoDaSuplencia = (suplencia) => {
  const ex = ((suplencia && suplencia.ex) || []).slice().sort((a, b) => a[0].localeCompare(b[0]))
  if (!ex.length) return null
  const ultimo = ex[ex.length - 1]
  return { inicio: ex[0][0], fim: ultimo[1] || null, causa: ultimo[1] ? ultimo[2] || '' : '' }
}
