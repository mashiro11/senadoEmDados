// Valor da Cota para o Exercício da Atividade Parlamentar dos Senadores (CEAPS) por estado.
//
// O valor é mensal, varia com o estado de representação (custo das passagens até Brasília) e
// não é acumulável entre exercícios. Fontes (Normas Administrativas do Senado, NADM):
//
// - Ato da Comissão Diretora nº 2, de 2023 (vigente a partir de 1º/03/2023): tabela por estado
//   (TABELA_2023 abaixo, transcrita do anexo) e reajustes de 6% a partir de 1º/02/2024 e de
//   6,13% a partir de 1º/02/2025.
//   https://adm.senado.leg.br/normas/ui/pub/normaConsultada?idNorma=14380751
// - Ato do Presidente nº 8, de 2025 (vigente a partir de 1º/03/2025): nova tabela, "considerando"
//   a cota dos deputados federais (Ato da Mesa da Câmara nº 43/2009).
//   https://adm.senado.leg.br/normas/ui/pub/normaConsultada?idNorma=14383699
//   O anexo desse ato não está em texto no NADM. TABELA_2025 foi reconstruída como o maior valor
//   entre (a) a tabela de 2023 com os reajustes de 2024 e 2025 e (b) a cota do deputado do mesmo
//   estado; o resultado confere com os números divulgados do ato: média de R$ 46.402,62,
//   mínimo de R$ 36.582,46 (DF), máximo de R$ 52.798,82 (AM) e R$ 51.103,82 (AP).
//   Sem alterações posteriores registradas no NADM até dezembro de 2026.

export const TABELA_2023 = {
  AC: 41185.72, AL: 37159.57, AM: 46933.20, AP: 45426.51, BA: 37541.17, CE: 40477.80, DF: 22307.91,
  ES: 35167.20, GO: 22307.91, MA: 39640.40, MG: 30205.97, MS: 34879.51, MT: 37030.52, PA: 42851.77,
  PB: 37688.51, PE: 38442.60, PI: 41164.52, PR: 34541.80, RJ: 33725.17, RN: 38134.77, RO: 36692.11,
  RR: 43167.92, RS: 38039.80, SC: 34843.60, SE: 44355.12, SP: 32039.77, TO: 26728.11,
}

export const TABELA_2025 = {
  AC: 50426.26, AL: 46737.90, AM: 52798.82, AP: 51103.82, BA: 44804.65, CE: 48245.57, DF: 36582.46,
  ES: 43217.71, GO: 41300.86, MA: 47945.49, MG: 41886.51, MS: 46336.64, MT: 45221.83, PA: 48207.30,
  PB: 47826.36, PE: 47470.60, PI: 46765.57, PR: 44665.66, RJ: 41553.77, RN: 48525.79, RO: 49466.29,
  RR: 51406.33, RS: 46669.70, SC: 45671.58, SE: 49898.53, SP: 42837.33, TO: 45297.41,
}

export const VIGENCIA_ATUAL = '1º/03/2025'
export const ATO_ATUAL = 'Ato do Presidente nº 8/2025'
export const URL_ATO_ATUAL = 'https://adm.senado.leg.br/normas/ui/pub/normaConsultada?idNorma=14383699'
export const URL_ATO_2023 = 'https://adm.senado.leg.br/normas/ui/pub/normaConsultada?idNorma=14380751'

const r2 = (v) => Math.round(v * 100) / 100

/** Valor mensal da cota de um estado em um mês (null antes de março de 2023: tabela não incluída). */
export const cotaMensal = (uf, ano, mes) => {
  if (!TABELA_2023[uf]) return null
  const m = ano * 12 + (mes - 1)
  const desde = (a, me) => m >= a * 12 + (me - 1)
  if (desde(2025, 3)) return TABELA_2025[uf]
  if (desde(2025, 2)) return r2(TABELA_2023[uf] * 1.06 * 1.0613)
  if (desde(2024, 2)) return r2(TABELA_2023[uf] * 1.06)
  if (desde(2023, 3)) return TABELA_2023[uf]
  return null
}

/** Cota de um ano inteiro (soma dos 12 meses); null se algum mês não tiver tabela. */
export const cotaAnual = (uf, ano) => {
  let soma = 0
  for (let mes = 1; mes <= 12; mes++) {
    const v = cotaMensal(uf, ano, mes)
    if (v == null) return null
    soma += v
  }
  return r2(soma)
}

/** Cota vigente (mensal e anual = 12 meses) de um estado. */
export const cotaAtual = (uf) => (TABELA_2025[uf] ? { mensal: TABELA_2025[uf], anual: r2(TABELA_2025[uf] * 12) } : null)

/** Resumo da tabela vigente: menor, maior e média (cada estado tem 3 senadores). */
export const resumoCotaAtual = () => {
  const lista = Object.entries(TABELA_2025).sort((a, b) => a[1] - b[1])
  const media = r2(lista.reduce((a, [, v]) => a + v, 0) / lista.length)
  return { menor: lista[0], maior: lista[lista.length - 1], media, mediaAnual: r2(media * 12), lista }
}
