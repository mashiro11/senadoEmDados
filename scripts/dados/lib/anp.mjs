// Preços de combustíveis da ANP (Levantamento de Preços, médias mensais por estado): leitura das
// planilhas e consulta do preço de um mês. Sem dependências do Node: usado pelo gerador de dados
// (que publica dados/anp.json) e pelo site (modo ao vivo e painel de combustível).

/** Maiúsculas sem acentos e com espaços simples. */
const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

/** Planilhas mensais por estado da ANP (série histórica do levantamento de preços). */
export const URL_ANP = 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/shlp/'
export const ARQUIVOS_ANP = ['2001-2012/mensal-estados-2001-a-2012.xlsx', 'mensal/mensal-estados-desde-jan2013.xlsx']
export const PAGINA_ANP = 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/serie-historica-do-levantamento-de-precos'
export const PRIMEIRO_MES_ANP = '2008-01' // a série da CEAPS começa em 2008

export const PRODUTOS = {
  gasolina: { rotulo: 'gasolina comum', nomes: ['GASOLINA COMUM'] },
  etanol: { rotulo: 'etanol hidratado', nomes: ['ETANOL HIDRATADO'] },
  diesel: { rotulo: 'óleo diesel', nomes: ['OLEO DIESEL S10', 'OLEO DIESEL'] }, // S10 quando houver (desde 2013)
}

const UF_DO_ESTADO = {
  ACRE: 'AC', ALAGOAS: 'AL', AMAPA: 'AP', AMAZONAS: 'AM', BAHIA: 'BA', CEARA: 'CE', 'DISTRITO FEDERAL': 'DF',
  'ESPIRITO SANTO': 'ES', GOIAS: 'GO', MARANHAO: 'MA', 'MATO GROSSO': 'MT', 'MATO GROSSO DO SUL': 'MS',
  'MINAS GERAIS': 'MG', PARA: 'PA', PARAIBA: 'PB', PARANA: 'PR', PERNAMBUCO: 'PE', PIAUI: 'PI',
  'RIO DE JANEIRO': 'RJ', 'RIO GRANDE DO NORTE': 'RN', 'RIO GRANDE DO SUL': 'RS', RONDONIA: 'RO', RORAIMA: 'RR',
  'SANTA CATARINA': 'SC', 'SAO PAULO': 'SP', SERGIPE: 'SE', TOCANTINS: 'TO',
}

const mesDoExcel = (n) => new Date(Math.round((Number(n) - 25569) * 86400000)).toISOString().slice(0, 7)
const proximoMes = (m) => {
  const [a, mm] = m.split('-').map(Number)
  return mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, '0')}`
}
const r3 = (v) => Math.round(v * 1000) / 1000

/**
 * Planilhas da ANP (lerXlsx) -> { inicio, fim, ufs: { AL: { gasolina: [[média, máximo] | null, ...] } } },
 * um item por mês de `inicio` a `fim`.
 */
export const montarPrecosAnp = (planilhas, inicio = PRIMEIRO_MES_ANP) => {
  const porChave = new Map() // "UF|produto|AAAA-MM" -> [média, máx] (o primeiro nome da lista tem prioridade)
  let fim = inicio
  for (const { linhas } of planilhas) {
    const iCab = linhas.findIndex((l) => l && normalizar(l[0]) === 'MES')
    if (iCab < 0) continue
    const cab = linhas[iCab].map(normalizar)
    const col = (re) => cab.findIndex((c) => re.test(c))
    const cMes = 0, cProd = col(/^PRODUTO$/), cEst = col(/^ESTADO$/), cMedia = col(/^PRECO MEDIO REVENDA$/), cMax = col(/^PRECO MAXIMO REVENDA$/)
    for (const l of linhas.slice(iCab + 1)) {
      if (!l || typeof l[cMes] !== 'number') continue
      const mes = mesDoExcel(l[cMes])
      if (mes < inicio) continue
      const uf = UF_DO_ESTADO[normalizar(l[cEst])]
      const nomeProd = normalizar(l[cProd])
      const media = Number(l[cMedia])
      if (!uf || !(media > 0)) continue
      for (const [chave, p] of Object.entries(PRODUTOS)) {
        const prioridade = p.nomes.indexOf(nomeProd)
        if (prioridade < 0) continue
        const k = `${uf}|${chave}|${mes}`
        const atual = porChave.get(k)
        if (!atual || prioridade < atual.prioridade) porChave.set(k, { prioridade, v: [r3(media), r3(Number(l[cMax]) || media)] })
      }
      if (mes > fim) fim = mes
    }
  }
  const meses = []
  for (let m = inicio; m <= fim; m = proximoMes(m)) meses.push(m)
  const ufs = {}
  for (const uf of Object.values(UF_DO_ESTADO)) {
    ufs[uf] = {}
    for (const chave of Object.keys(PRODUTOS)) ufs[uf][chave] = meses.map((m) => (porChave.get(`${uf}|${chave}|${m}`) || {}).v || null)
  }
  return { inicio, fim, ufs }
}

/**
 * Preço da ANP num mês (o mais próximo com pesquisa, se o mês não tiver; depois do último mês
 * publicado, o último). -> { media, maximo, mes } ou null
 */
export const precoAnp = (precos, uf, produto, ano, mes) => {
  const serie = precos && precos.ufs[uf] && precos.ufs[uf][produto]
  if (!serie) return null
  const [a0, m0] = precos.inicio.split('-').map(Number)
  let i = Math.min(Math.max((ano - a0) * 12 + (mes - m0), 0), serie.length - 1)
  for (let d = 0; d < serie.length; d++) {
    for (const j of [i - d, i + d]) {
      if (j >= 0 && j < serie.length && serie[j]) {
        const ref = new Date(Date.UTC(a0, m0 - 1 + j, 1)).toISOString().slice(0, 7)
        return { media: serie[j][0], maximo: serie[j][1], mes: ref }
      }
    }
  }
  return null
}

