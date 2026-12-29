// O que um senador tem à disposição: salário, benefícios, cota parlamentar, verba de gabinete e
// emendas individuais ao Orçamento, com a parte do Orçamento da União a que cada valor pertence.
//
// A classificação segue a do Resultado do Tesouro Nacional, a mesma usada na visualização
// "Orçamento da União" (despesas obrigatórias × discricionárias). As chaves em `ligacao` apontam
// para os blocos daquela visualização, para ligar as duas no futuro.

/** Partes do Orçamento da União usadas aqui. */
export const PARTES_ORCAMENTO = {
  pessoal: {
    grupo: 'Despesa obrigatória',
    tipo: 'Salário de pessoal',
    item: 'Pessoal e encargos',
    explica: 'Entra na folha de pagamento da União, em "Pessoal e encargos": salários de quem trabalha para os três Poderes, inclusive o subsídio de deputados e senadores e a remuneração dos assessores. É obrigatória: só muda com uma nova lei ou decreto legislativo.',
    ligacao: { modo: 'orcamento', bloco: 'obrigatorias', item: 'Pessoal e encargos' },
  },
  beneficio: {
    grupo: 'Despesa obrigatória',
    tipo: 'Benefício',
    item: 'Benefícios e indenizações',
    explica: 'Valores pagos além do salário para cobrir despesas específicas (moradia, saúde). São verbas indenizatórias: não contam como salário. O Tesouro registra a assistência à saúde em "Benefícios a servidores"; o auxílio-moradia é pago como indenização no orçamento do próprio Senado.',
    ligacao: { modo: 'orcamento', bloco: 'obrigatorias', item: 'Benefícios a servidores' },
  },
  funcionamento: {
    grupo: 'Despesa obrigatória',
    tipo: 'Despesa de funcionamento operacional',
    item: 'Custeio do Legislativo',
    explica: 'Custeio para o funcionamento do mandato (passagens, escritório, combustível, divulgação). Está em "Legislativo, Judiciário, MPU e DPU — custeio e investimento", que o Tesouro conta entre as obrigatórias porque o Executivo não pode bloquear o orçamento dos outros Poderes.',
    ligacao: { modo: 'orcamento', bloco: 'obrigatorias', item: 'Legislativo, Judiciário, MPU e DPU' },
  },
  emenda: {
    grupo: 'Despesa discricionária de execução obrigatória',
    tipo: 'Emenda individual (RP 6)',
    item: 'Orçamento dos ministérios',
    explica: 'Não é dinheiro do Senado nem do senador: é uma parte do orçamento dos ministérios que o senador indica para obras, serviços e repasses a estados, municípios e entidades. Pela classificação do Tesouro, fica entre as despesas discricionárias, mas a Constituição obriga o governo a executá-la (orçamento impositivo, identificador RP 6).',
    ligacao: { modo: 'orcamento', bloco: 'discricionarias', item: 'Emendas parlamentares' },
  },
}

// Data da última conferência destas informações. Atualize ao revisar os dados.
export const CONFERIDO_EM = '2026-12-29'

// ---------------------------------------------------------------------------------------
// Salário (subsídio): o mesmo dos deputados federais, fixado pelo Decreto Legislativo nº 172/2022.
// ---------------------------------------------------------------------------------------
export const SUBSIDIO_ATUAL = 46366.19
const VALOR_ANTERIOR_A_2011 = 16512.09
const DL_805_2010 = {
  norma: 'Decreto Legislativo nº 805, de 20 de dezembro de 2010',
  url: 'https://www2.camara.leg.br/legin/fed/decleg/2010/decretolegislativo-805-20-dezembro-2010-609780-publicacaooriginal-131088-pl.html',
}
const DL_276_2014 = {
  norma: 'Decreto Legislativo nº 276, de 18 de dezembro de 2014',
  url: 'https://www2.camara.leg.br/legin/fed/decleg/2014/decretolegislativo-276-18-dezembro-2014-779806-publicacaooriginal-145682-pl.html',
}
const DL_172_2022 = {
  norma: 'Decreto Legislativo nº 172, de 21 de dezembro de 2022',
  url: 'https://www2.camara.leg.br/legin/fed/decleg/2022/decretolegislativo-172-21-dezembro-2022-793529-publicacaooriginal-166604-pl.html',
}
export const HISTORICO_SUBSIDIO = [
  { desde: '2011-02-01', valor: 26723.13, ...DL_805_2010 },
  { desde: '2015-02-01', valor: 33763.0, ...DL_276_2014 },
  { desde: '2023-01-01', valor: 39293.32, ...DL_172_2022 },
  { desde: '2023-04-01', valor: 41650.92, ...DL_172_2022 },
  { desde: '2024-02-01', valor: 44008.52, ...DL_172_2022 },
  { desde: '2025-02-01', valor: 46366.19, ...DL_172_2022 },
].map((h, i, l) => {
  const anterior = i === 0 ? VALOR_ANTERIOR_A_2011 : l[i - 1].valor
  return { ...h, anterior, variacao: h.valor / anterior - 1 }
})

// Tabela progressiva mensal do IRPF (Receita Federal, desde maio de 2025) e previdência
const TABELA_IR = [
  { ate: 2428.8, aliquota: 0, deduzir: 0 },
  { ate: 2826.65, aliquota: 0.075, deduzir: 182.16 },
  { ate: 3751.05, aliquota: 0.15, deduzir: 394.16 },
  { ate: 4664.68, aliquota: 0.225, deduzir: 675.49 },
  { ate: Infinity, aliquota: 0.275, deduzir: 908.73 },
]
const ALIQUOTA_PSSC = 0.11 // Plano de Seguridade Social dos Congressistas (Lei nº 9.506/1997)
const r2 = (v) => Math.round(v * 100) / 100

/** Estimativa do mês com contribuição ao PSSC, sem dependentes nem outras deduções. */
export const estimarLiquido = (bruto = SUBSIDIO_ATUAL) => {
  const previdencia = r2(bruto * ALIQUOTA_PSSC)
  const base = r2(bruto - previdencia)
  const f = TABELA_IR.find((x) => base <= x.ate)
  const ir = Math.max(0, r2(base * f.aliquota - f.deduzir))
  return { bruto, previdencia, ir, liquido: r2(bruto - previdencia - ir) }
}

export const FONTES_SUBSIDIO = [
  { rotulo: 'Portal da Transparência do Senado Federal', url: 'https://www12.senado.leg.br/transparencia' },
  { rotulo: DL_172_2022.norma, url: DL_172_2022.url },
]

// ---------------------------------------------------------------------------------------
// Benefícios
// ---------------------------------------------------------------------------------------
export const AUXILIO_MORADIA = 5500
export const URL_AUXILIO_MORADIA = 'https://www12.senado.leg.br/transparencia/sen/coapat/auxilio-moradia-e-imoveis-funcionais'

// ---------------------------------------------------------------------------------------
// Emendas individuais ao Orçamento (impositivas)
// ---------------------------------------------------------------------------------------
export const EMENDAS = {
  ano: 2026,
  porSenador: 72.8e6,
  porDeputado: 39.9e6,
  totalSenado: 5.9e9,
  lei: 'Lei nº 15.346/2026 (Lei Orçamentária Anual de 2026)',
  urlLei: 'https://www25.senado.leg.br/web/orcamento/acompanhe/orcamento-anual/-/loa/2026',
  desde: '2026-01-14', // sanção da LOA 2026
  fonteValor: { rotulo: 'Congresso em Foco — Congresso aprova Orçamento de 2026', url: 'https://www.congressoemfoco.com.br/noticia/115071/congresso-aprova-orcamento-de-2026-com-superavit-de-r-34-5-bilhoes' },
  proximo: { ano: 2027, porSenador: 79.4e6, porDeputado: 43.2e6, etapa: 'primeira versão do relatório do projeto de lei orçamentária, divulgada em 26/11/2026; o valor final depende da votação' },
  urlConsulta: 'https://portaldatransparencia.gov.br/emendas',
}

// ---------------------------------------------------------------------------------------
// Reajustes já oficializados que valem a partir de 1º/02/2027 (atos do Presidente do Senado,
// ad referendum da Comissão Diretora, publicados no Boletim Administrativo nº 10550, de 22/12/2026).
// Os atos fixam o índice, não o valor: o valor final depende do IPCA de dezembro de 2026 (divulgado
// pelo IBGE em janeiro de 2027). As estimativas usam o IPCA oficial até novembro de 2026 (IBGE,
// tabela 1737, número-índice: dez/2014 = 4.059,86; fev/2025 = 7.205,03; nov/2026 = 7.734,33).
// ---------------------------------------------------------------------------------------
const NORMA = (id) => `https://adm.senado.leg.br/normas/ui/pub/normaConsultada?idNorma=${id}`
export const REAJUSTES_2027 = {
  desde: '2027-02-01',
  ipcaAte: 'novembro de 2026',
  auxilioMoradia: {
    ato: 'Ato do Presidente nº 23/2026', url: NORMA(14386062), assinatura: '2026-12-17',
    regra: 'IPCA acumulado de janeiro de 2015 a dezembro de 2026 (o valor de R$ 5.500 não era corrigido desde 2015)',
    fator: 7734.33 / 4059.86,
  },
  cota: {
    ato: 'Ato do Presidente nº 24/2026', url: NORMA(14386064), assinatura: '2026-12-17',
    regra: 'IPCA acumulado de março de 2025 a dezembro de 2026',
    fator: 7734.33 / 7205.03,
  },
  usoDaCota: {
    ato: 'Ato do Presidente nº 25/2026', url: NORMA(14386069), assinatura: '2026-12-21',
    regra: 'permite usar a cota para contratar serviços de inteligência artificial e de computação em nuvem, até 25% da menor cota estadual por mês',
  },
}
export const estimativa2027 = (valor, item) => Math.round(valor * REAJUSTES_2027[item].fator * 100) / 100
