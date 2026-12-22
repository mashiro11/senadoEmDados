// Histórico do valor da cota parlamentar (CEAPS) e da verba de gabinete, com o documento que
// estabeleceu cada mudança. Lógica pura (sem React), usada pelos gráficos e pelos testes.
import { TABELA_2023, TABELA_2025, URL_ATO_2023, URL_ATO_ATUAL } from './cota.js'
import { ESTRUTURA } from './gabinete.js'

const r2 = (v) => Math.round(v * 100) / 100
const multiplicar = (tabela, fator) => Object.fromEntries(Object.entries(tabela).map(([uf, v]) => [uf, r2(v * fator)]))

// --------------------------------------------------------------------------------------------
// CEAPS
// --------------------------------------------------------------------------------------------

/**
 * Tabela de 2011: verba indenizatória (R$ 15.000, a mesma para todos, fixada em 2005) + verba de
 * transporte aéreo (5 trechos de ida e volta entre a capital do estado e Brasília). Transcrita da
 * apresentação da Secretaria de Finanças do Senado; vigorou sem reajuste até fevereiro de 2023
 * (a tabela do ATC 2/2023 é exatamente esta tabela + 6%).
 */
export const TABELA_2011 = {
  AC: 38854.45, AL: 35056.20, AM: 44276.60, AP: 42855.20, BA: 35416.20, CE: 38186.60, DF: 21045.20,
  ES: 33176.60, GO: 21045.20, MA: 37396.60, MG: 28496.20, MS: 32905.20, MT: 34934.45, PA: 40426.20,
  PB: 35555.20, PE: 36266.60, PI: 38834.45, PR: 32586.60, RJ: 31816.20, RN: 35976.20, RO: 34615.20,
  RR: 40724.45, RS: 35886.60, SC: 32871.32, SE: 41844.45, SP: 30226.20, TO: 25215.20,
}
export const URL_TABELA_2011 = 'https://www12.senado.leg.br/institucional/documentos/seminarios/conhecendo-o-senado/pdfs/cotas-safin.pdf'

const TABELA_2024 = multiplicar(TABELA_2023, 1.06)

export const HISTORICO_COTA = [
  {
    data: '2011-06-06', documento: 'Ato da Comissão Diretora nº 9/2011',
    url: 'https://www12.senado.leg.br/transparencia/leg/pdf/normas/ATO%20DA%20COMISSAO%20DIRETORA%20No%209-%20de%202011.pdf',
    descricao: 'Cria a CEAPS, juntando a verba indenizatória (R$ 15.000 por mês, igual para todos, valor de 2005) e a verba de transporte aéreo (5 viagens de ida e volta até Brasília, por isso varia com o estado).',
    fonteValores: { rotulo: 'tabela por estado (Secretaria de Finanças do Senado)', url: URL_TABELA_2011 },
    tabela: TABELA_2011,
  },
  {
    data: '2023-03-01', documento: 'Ato da Comissão Diretora nº 2/2023', url: URL_ATO_2023,
    descricao: 'Primeiro reajuste desde 2011: 18,13% em três parcelas. A 1ª parcela (6%) entrou em vigor em 1º/03/2023.',
    tabela: TABELA_2023,
  },
  {
    data: '2024-02-01', documento: 'Ato da Comissão Diretora nº 2/2023 (2ª parcela)', url: URL_ATO_2023,
    descricao: 'Mais 6% sobre a tabela anterior.',
    tabela: TABELA_2024,
  },
  {
    data: '2025-02-01', documento: 'Ato da Comissão Diretora nº 2/2023 (3ª parcela)', url: URL_ATO_2023,
    descricao: 'Mais 6,13% sobre a tabela anterior.',
    tabela: multiplicar(TABELA_2024, 1.0613),
  },
  {
    data: '2025-03-01', documento: 'Ato do Presidente nº 8/2025', url: URL_ATO_ATUAL,
    descricao: 'Nova tabela, que leva em conta a cota dos deputados federais; maior aumento nos estados com cota mais baixa (DF e GO).',
    tabela: TABELA_2025,
  },
].map((p) => {
  const pares = Object.entries(p.tabela)
  const valores = pares.map(([, v]) => v)
  const menor = pares.reduce((m, x) => (x[1] < m[1] ? x : m))
  const maior = pares.reduce((m, x) => (x[1] > m[1] ? x : m))
  return { ...p, media: r2(valores.reduce((a, b) => a + b, 0) / valores.length), menor, maior }
})

// --------------------------------------------------------------------------------------------
// Verba de gabinete (5 SF-02 + 6 SF-01 + 1 AP-04, vencimento + representação + gratificação)
// --------------------------------------------------------------------------------------------

const PASTA_TABELAS = 'https://www12.senado.leg.br/transparencia/rh/segp/arquivos/estrutura-remuneratoria-de-cargos-em-comissao-e-funcoes-de-confianca/'
const URL_LEI_13302 = 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2016/lei/l13302.htm'
const URL_LEI_14526 = 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/L14526.htm'
const URL_LEI_15350 = 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/lei/L15350.htm'

/** Remuneração mensal de cada cargo (soma das três parcelas da tabela do Senado). */
export const HISTORICO_GABINETE = [
  {
    data: '2015-12-01', documento: 'Tabela de remuneração dos cargos em comissão (dez/2015)',
    url: `${PASTA_TABELAS}ldo_4_1_2015.pdf/view`,
    descricao: 'Tabela mais antiga publicada pelo Senado nessa série; ponto de partida do gráfico.',
    cargos: { 'SF-02': 18912.35, 'SF-01': 14831.14, 'AP-04': 3707.79 },
  },
  {
    data: '2016-08-12', documento: 'Lei nº 13.302/2016 (1ª parcela)', url: URL_LEI_13302,
    descricao: 'Reajuste de 21,3% em quatro parcelas; a 1ª (5,5%) valeu a partir da vigência da lei, porque o efeito retroativo a janeiro de 2016 foi vetado.',
    cargos: { 'SF-02': 19952.53, 'SF-01': 15646.85, 'AP-04': 3911.72 },
  },
  {
    data: '2017-01-01', documento: 'Lei nº 13.302/2016 (2ª parcela)', url: URL_LEI_13302,
    descricao: 'Mais 5%.', fonteValores: { rotulo: 'tabela de jan/2017', url: `${PASTA_TABELAS}ldo_4_1_2017.pdf/view` },
    cargos: { 'SF-02': 20950.15, 'SF-01': 16429.19, 'AP-04': 4107.31 },
  },
  {
    data: '2018-01-01', documento: 'Lei nº 13.302/2016 (3ª parcela)', url: URL_LEI_13302,
    descricao: 'Mais 4,8%.', fonteValores: { rotulo: 'tabela de dez/2018', url: `${PASTA_TABELAS}estrutura-remuneratoria-de-cargos-em-comissao-janeiro-2019/view` },
    cargos: { 'SF-02': 21955.76, 'SF-01': 17217.78, 'AP-04': 4304.46 },
  },
  {
    data: '2019-01-01', documento: 'Lei nº 13.302/2016 (4ª parcela)', url: URL_LEI_13302,
    descricao: 'Mais 4,5%. Os valores ficaram sem reajuste até janeiro de 2023.',
    fonteValores: { rotulo: 'tabela de dez/2022', url: `${PASTA_TABELAS}estrutura-remuneratoria-de-cargos-em-comissao-e-funcoes-de-confianca-dezembro-2022.csv/view` },
    cargos: { 'SF-02': 22943.73, 'SF-01': 17992.57, 'AP-04': 4498.14 },
  },
  {
    data: '2023-02-01', documento: 'Lei nº 14.526/2023 (1ª parcela)', url: URL_LEI_14526,
    descricao: 'Reajuste de 18,13% em três parcelas; a 1ª de 6%.',
    fonteValores: { rotulo: 'tabela de abr/2023', url: `${PASTA_TABELAS}06-remuneracao-cargos-em-comissao_anexo-iv-tabela-1_30042023-csv.csv/view` },
    cargos: { 'SF-02': 24320.41, 'SF-01': 19072.16, 'AP-04': 4768.03 },
  },
  {
    data: '2024-02-01', documento: 'Lei nº 14.526/2023 (2ª parcela)', url: URL_LEI_14526,
    descricao: 'Mais 6%.', fonteValores: { rotulo: 'tabela de abr/2024', url: `${PASTA_TABELAS}06-remuneracao-cargos-em-comissao_anexo-iv-tabela-1.csv/view` },
    cargos: { 'SF-02': 25779.63, 'SF-01': 20216.49, 'AP-04': 5054.11 },
  },
  {
    data: '2025-02-01', documento: 'Lei nº 14.526/2023 (3ª parcela)', url: URL_LEI_14526,
    descricao: 'Mais 6,13%.', fonteValores: { rotulo: 'tabela de abr/2025', url: `${PASTA_TABELAS}06-remuneracao-cargos-em-comissao_lista_anexo_iv_tab_1_30042025_v0.csv/view` },
    cargos: { 'SF-02': 27359.92, 'SF-01': 21455.75, 'AP-04': 5363.93 },
  },
  {
    data: '2026-04-05', documento: 'Lei nº 15.350/2026', url: URL_LEI_15350,
    descricao: 'Novo plano de carreira dos servidores do Senado (em vigor 45 dias após a publicação, em 18/02/2026); a remuneração do Assessor Parlamentar (SF-02) subiu 22,4%.',
    fonteValores: { rotulo: 'tabela de abr/2026', url: `${PASTA_TABELAS}06-remuneracao-cargos-em-comissao_lista_anexo_iv_tab_1_30042026_gerado16062026.csv/view` },
    cargos: { 'SF-02': 33500.84, 'SF-01': 25971.16, 'AP-04': 6492.79 },
  },
].map((p) => ({
  ...p,
  mensal: r2(ESTRUTURA.cargos.reduce((a, c) => a + p.cargos[c.simbolo] * c.quantidade, 0)),
}))

/** "2016-08-12" -> "12/08/2016" */
export const dataBR = (iso) => iso.split('-').reverse().join('/')
/** Posição de uma data ISO numa escala de anos (2016.6 etc.). */
export const anoDecimal = (iso) => {
  const [a, m, d] = iso.split('-').map(Number)
  return a + (m - 1) / 12 + ((d || 1) - 1) / 365
}
