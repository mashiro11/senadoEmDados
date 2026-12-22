// Estrutura de pessoal do gabinete de um senador e quanto ela pode custar por mês.
//
// Fontes:
// - Regulamento Administrativo do Senado Federal (Ato da Comissão Diretora nº 14/2022, consolidado
//   até 17/07/2026), https://www12.senado.leg.br/transparencia/leg/rasf
//   · Anexo I, item 1.5 (gabinetes parlamentares): 5 Assessores Parlamentares (SF-2),
//     6 Secretários Parlamentares (SF-1) e 1 Motorista (AP-04);
//   · Anexo I, item 3: funções comissionadas para servidores efetivos: Chefe de Gabinete (FC-3),
//     Subchefe (FC-2) e 4 Assistentes Técnicos (FC-1);
//   · art. 101 e art. 174: os cargos podem ser desmembrados nos cargos AP-01 a AP-12, sem pagamento
//     superior ao do cargo original; § 2º: o total de comissionados de um gabinete parlamentar,
//     contados os desmembramentos, não pode passar de 50.
// - Estrutura remuneratória dos cargos em comissão e funções comissionadas (Gestão de Pessoas),
//   referência 31/08/2026:
//   https://www12.senado.leg.br/transparencia/rh/segp/arquivos/estrutura-remuneratoria-de-cargos-em-comissao-e-funcoes-de-confianca/06-remuneracao-cargos-em-comissao_lista_anexo_iv_tab_1_31082026_gerado01092026.csv
//   Para comissionados (sem vínculo), a remuneração é vencimento básico + representação + GDAE.
//   Atualize os valores abaixo quando o Senado publicar uma nova tabela (reajustes).

export const REFERENCIA = '31/08/2026'
export const URL_REGULAMENTO = 'https://www12.senado.leg.br/transparencia/leg/rasf'
export const URL_TABELA = 'https://www12.senado.leg.br/transparencia/rh/segp/arquivos/estrutura-remuneratoria-de-cargos-em-comissao-e-funcoes-de-confianca/06-remuneracao-cargos-em-comissao_lista_anexo_iv_tab_1_31082026_gerado01092026.csv'
export const LIMITE_COMISSIONADOS = 50

const r2 = (v) => Math.round(v * 100) / 100

/** Remuneração mensal dos cargos em comissão: [básico, representação, GDAE] */
export const CARGOS = {
  'SF-02': { nome: 'Assessor Parlamentar', partes: [12552.57, 15927.25, 5021.02] },
  'SF-01': { nome: 'Secretário Parlamentar', partes: [10455.93, 11332.86, 4182.37] },
  'AP-12': { nome: 'Assistente Parlamentar Sênior', partes: [9414.42, 11945.44, 3765.77] },
  'AP-11': { nome: 'Assistente Parlamentar Pleno', partes: [7845.35, 9954.53, 3138.14] },
  'AP-10': { nome: 'Assistente Parlamentar Intermediário', partes: [7841.94, 8499.65, 3136.78] },
  'AP-09': { nome: 'Assistente Parlamentar Júnior', partes: [6276.28, 7963.63, 2510.51] },
  'AP-08': { nome: 'Auxiliar Parlamentar Sênior', partes: [6534.95, 7083.04, 2613.98] },
  'AP-07': { nome: 'Auxiliar Parlamentar Pleno', partes: [5227.97, 5666.43, 2091.18] },
  'AP-06': { nome: 'Auxiliar Parlamentar Intermediário', partes: [3920.98, 4249.82, 1568.38] },
  'AP-05': { nome: 'Auxiliar Parlamentar Júnior', partes: [3138.15, 3981.81, 1255.25] },
  'AP-04': { nome: 'Ajudante Parlamentar Sênior / Motorista', partes: [2613.98, 2833.22, 1045.59] },
  'AP-03': { nome: 'Ajudante Parlamentar Pleno', partes: [2083.72, 2643.92, 833.49] },
  'AP-02': { nome: 'Ajudante Parlamentar Intermediário', partes: [1569.07, 1990.91, 627.62] },
  'AP-01': { nome: 'Ajudante Parlamentar Júnior', partes: [1306.99, 1416.61, 522.79] },
}
export const valorCargo = (simbolo) => r2(CARGOS[simbolo].partes.reduce((a, b) => a + b, 0))

/** Funções comissionadas (gratificação paga a servidores efetivos, além do próprio salário) */
export const FUNCOES = { 'FC-3': 7151.89, 'FC-2': 5088.85, 'FC-1': 3163.34 }

/** Estrutura básica de um gabinete parlamentar (Anexo I do Regulamento). */
export const ESTRUTURA = {
  cargos: [
    { simbolo: 'SF-02', nome: 'Assessor Parlamentar', quantidade: 5 },
    { simbolo: 'SF-01', nome: 'Secretário Parlamentar', quantidade: 6 },
    { simbolo: 'AP-04', nome: 'Motorista', quantidade: 1 },
  ],
  funcoes: [
    { simbolo: 'FC-3', nome: 'Chefe de Gabinete', quantidade: 1 },
    { simbolo: 'FC-2', nome: 'Subchefe de Gabinete', quantidade: 1 },
    { simbolo: 'FC-1', nome: 'Assistente Técnico', quantidade: 4 },
  ],
}

/** Quanto o gabinete pode gastar por mês com os cargos em comissão (e com as funções). */
export const verbaGabinete = () => {
  const cargos = ESTRUTURA.cargos.map((c) => ({ ...c, valor: valorCargo(c.simbolo), total: r2(valorCargo(c.simbolo) * c.quantidade) }))
  const funcoes = ESTRUTURA.funcoes.map((f) => ({ ...f, valor: FUNCOES[f.simbolo], total: r2(FUNCOES[f.simbolo] * f.quantidade) }))
  const mensal = r2(cargos.reduce((a, c) => a + c.total, 0))
  const funcoesMensal = r2(funcoes.reduce((a, f) => a + f.total, 0))
  return {
    cargos, funcoes, mensal, anual: r2(mensal * 12), funcoesMensal,
    quantidadeBasica: cargos.reduce((a, c) => a + c.quantidade, 0),
  }
}
