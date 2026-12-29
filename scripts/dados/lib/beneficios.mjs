// Uso de auxílio-moradia e de imóvel funcional pelos senadores.
//
// Fontes:
// - página "Recursos utilizados" de cada senador no Portal da Transparência do Senado, por ano
//   (https://www6g.senado.leg.br/transparencia/sen/<código>/?ano=<ano>): quadro "Uso de Benefícios",
//   com "Não utilizou" ou "Utilizou (em N meses)" para cada benefício. É a única fonte com o
//   número de meses; o relatório em JSON da API administrativa diz só se usou ou não no ano.
// - relatório do mês corrente (API administrativa), com todos os parlamentares que podem optar:
//   https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/auxilio-moradia-imoveis-funcionais
//   (não traz o código do senador: a ligação é pelo nome e pelo estado).

export const URL_PAGINA_SENADOR = (codigo, ano) => `https://www6g.senado.leg.br/transparencia/sen/${codigo}/?ano=${ano}`
export const URL_RELATORIO_MES = 'https://adm.senado.gov.br/adm-dadosabertos/api/v1/senadores/auxilio-moradia-imoveis-funcionais'

const textoSemTags = (html) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/&aacute;/g, 'á').replace(/&iacute;/g, 'í').replace(/&oacute;/g, 'ó').replace(/&ecirc;/g, 'ê').replace(/&ccedil;/g, 'ç').replace(/&atilde;/g, 'ã')
  .replace(/\s+/g, ' ')

/**
 * Lê o quadro "Uso de Benefícios" da página do senador.
 * Devolve [meses de auxílio-moradia, meses de imóvel funcional] (0 = não utilizou; null = utilizou,
 * mas a página não disse em quantos meses) ou null se o quadro não estiver na página.
 */
export const lerUsoDeBeneficios = (html) => {
  const t = textoSemTags(String(html || ''))
  const i = t.indexOf('Uso de Benefícios')
  if (i < 0) return null
  const trecho = t.slice(i, i + 600)
  const uso = (rotulo) => {
    const m = trecho.match(new RegExp(`${rotulo}\\s+(Não utilizou|Utilizou(?:\\s*\\(em\\s+(\\d+)\\s+m[eê]s(?:es)?\\))?)`, 'i'))
    if (!m) return undefined
    if (/^Não/i.test(m[1])) return 0
    return m[2] ? Number(m[2]) : null
  }
  const aux = uso('Auxílio-Moradia')
  const imovel = uso('Imóvel Funcional')
  if (aux === undefined && imovel === undefined) return null
  return [aux === undefined ? 0 : aux, imovel === undefined ? 0 : imovel]
}

/** Nome para comparar (sem acento, maiúsculas, espaços simples). */
export const chaveNome = (nome, uf) => `${String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()}|${uf || ''}`

/**
 * Relatório do mês: Map chaveNome(nome, uf) -> { auxilio: bool, imovel: bool }.
 * Aceita a resposta da API ({ data: [...] }) ou a lista.
 */
export const lerRelatorioDoMes = (json) => {
  const lista = Array.isArray(json) ? json : json && Array.isArray(json.data) ? json.data : []
  const m = new Map()
  for (const x of lista) {
    if (!x || !x.nomeParlamentar) continue
    m.set(chaveNome(x.nomeParlamentar, x.estadoEleito), { auxilio: x.auxilioMoradia === 'S', imovel: x.imovelFuncional === 'S' })
  }
  return m
}

/** Ano da página (do título "Recursos Utilizados por <nome> em <ano>"); null se não achar. */
export const lerAnoDaPagina = (html) => {
  const m = String(html || '').match(/<title>[\s\S]*?\bem\s+(\d{4})[\s\S]*?<\/title>/i)
  return m ? Number(m[1]) : null
}

/** Anos que a página oferece para o senador (links "?ano=AAAA#conteudo_transparencia"). */
export const lerAnosDisponiveis = (html) => {
  const anos = new Set()
  for (const m of String(html || '').matchAll(/\?ano=(\d{4})#conteudo_transparencia/g)) anos.add(Number(m[1]))
  return [...anos].sort((a, b) => a - b)
}

/**
 * Uso de benefícios de um senador, ano a ano, com cache próprio (só o resultado, não a página).
 *   baixarTexto(url) -> HTML (lança erro em falha)
 *   anterior: { anos: { [ano]: [aux, imovel] }, disponiveis: [anos] } da execução anterior, ou null
 *   renovarDesde: anos >= este são consultados de novo (os anteriores vêm do cache)
 * Devolve { anos, disponiveis, falhas } (falhas: anos que não puderam ser lidos).
 */
export const coletarBeneficios = async ({ codigo, baixarTexto, anterior = null, renovarDesde, anoAtual }) => {
  const anos = { ...((anterior && anterior.anos) || {}) }
  let disponiveis = (anterior && anterior.disponiveis) || []
  const falhas = []
  const precisa = (a) => !(a in anos) || a >= renovarDesde
  const lidos = new Set()

  // A página sem ano abre o mais recente do senador e lista os anos disponíveis.
  if (!disponiveis.length || renovarDesde <= anoAtual) {
    try {
      const html = await baixarTexto(URL_PAGINA_SENADOR(codigo, anoAtual).replace(/\?ano=\d+$/, ''))
      const lista = lerAnosDisponiveis(html)
      if (lista.length) disponiveis = lista
      const ano = lerAnoDaPagina(html)
      const uso = lerUsoDeBeneficios(html)
      if (ano) {
        lidos.add(ano)
        if (uso) anos[ano] = uso
      }
    } catch (e) {
      falhas.push('lista de anos')
    }
  }
  for (const ano of disponiveis) {
    if (lidos.has(ano) || !precisa(ano)) continue
    try {
      const html = await baixarTexto(URL_PAGINA_SENADOR(codigo, ano))
      // ano que não vale para o senador: a página redireciona para outro ano
      if (lerAnoDaPagina(html) !== ano) continue
      const uso = lerUsoDeBeneficios(html)
      if (uso) anos[ano] = uso
      else falhas.push(String(ano))
    } catch (e) {
      falhas.push(String(ano))
    }
  }
  return { anos, disponiveis, falhas }
}
