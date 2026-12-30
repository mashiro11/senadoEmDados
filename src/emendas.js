/*
 * Emendas parlamentares (Portal da Transparência, CGU): agregação por autor e por ano.
 * O MESMO arquivo é usado no posicionamento-parlamentares (src/analises/emendas.js) e no
 * senadoEmDados (src/emendas.js): altere os dois juntos.
 *
 * Fontes (download de dados do Portal da Transparência):
 *   emendas-parlamentares/UNICO (zip) com, entre outros:
 *     EmendasParlamentares.csv                        uma linha por emenda e ação (autor, tipo, função, valores)
 *     EmendasParlamentares_PorFavorecido.csv          pagamentos por favorecido (CNPJ, natureza jurídica, município)
 *     EmendasParlamentares_PlanodeTrabalhoTransferenciasEspeciais.csv
 *                                                     destinos declarados das transferências especiais ("emendas Pix")
 *   apoiamento-emendas-parlamentares-documentos/<ano> (zip, um CSV): quem apoiou cada empenho de
 *     emendas de comissão (RP8) e de relator (RP9).
 * Os CSVs são separados por ";", com aspas e em ISO-8859-1 (latin1).
 *
 * Etapa 1 (agregarPortal): por código de autor (emendas individuais) e por código de apoiador, ano a ano.
 * Etapa 2 (atribuir): liga autores e apoiadores aos parlamentares de uma Casa pelo nome e pelos anos
 * de mandato (a emenda do orçamento do ano Y é apresentada no fim de Y-1; o apoio vale no ano em que
 * foi registrado) e resume cada parlamentar.
 */

export const URL_PORTAL = 'https://portaldatransparencia.gov.br/download-de-dados'
export const URL_EMENDAS_ZIP = `${URL_PORTAL}/emendas-parlamentares/UNICO`
export const urlApoiamento = (ano) => `${URL_PORTAL}/apoiamento-emendas-parlamentares-documentos/${ano}`
export const PRIMEIRO_ANO_APOIAMENTO = 2020
// Todos os municípios de cada ano (para o cruzamento com a votação). Ao mudar o formato do agregado,
// aumente a versão: um agregado de outra versão é baixado de novo (ou, sem download, usado como está).
export const LIMITE_MUNICIPIOS = 1000
export const VERSAO_AGREGADO = 5
export const ARQ_EMENDAS = 'EmendasParlamentares.csv'
export const ARQ_FAVORECIDOS = 'EmendasParlamentares_PorFavorecido.csv'
export const ARQ_PIX = 'EmendasParlamentares_PlanodeTrabalhoTransferenciasEspeciais.csv'
export const ARQ_CONVENIOS = 'EmendasParlamentares_Convenios.csv'
export const ARQ_PARCERIAS = 'EmendasParlamentares_Parcerias.csv'
const LIMITE_OBJETOS = 15 // convênios e parcerias por autor e ano (os de maior valor)
const corta = (s, n = 200) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// ---------------------------------------------------------------------------------------------
// Leitura de CSV em fluxo (pedaços de texto): ";" como separador, aspas dobradas, quebras de linha
// dentro de campos entre aspas. Chama aoLer(campos, cabecalho) para cada linha de dados.
// ---------------------------------------------------------------------------------------------
export class LeitorCsv {
  constructor(aoLer) {
    this.aoLer = aoLer
    this.cabecalho = null
    this.campos = []
    this.campo = ''
    this.aspas = false
    this.inicio = true
  }

  _fimDaLinha() {
    this.campos.push(this.campo)
    this.campo = ''
    if (!this.cabecalho) this.cabecalho = this.campos.map((c) => c.trim())
    else if (this.campos.length > 1 || this.campos[0] !== '') this.aoLer(this.campos, this.cabecalho)
    this.campos = []
  }

  push(texto) {
    let i = 0
    if (this.inicio) {
      if (texto.charCodeAt(0) === 0xfeff) i = 1
      this.inicio = false
    }
    const n = texto.length
    let campo = this.campo
    for (; i < n; i++) {
      const c = texto[i]
      if (this.aspas) {
        if (c === '"') {
          if (i + 1 < n) {
            if (texto[i + 1] === '"') { campo += '"'; i++ } else this.aspas = false
          } else {
            // aspas no fim do pedaço: decide no próximo
            this.campo = campo
            this._aspasPendente = true
            return
          }
        } else if (c !== '\r') campo += c
      } else if (c === '"') {
        if (this._aspasPendente) { campo += '"'; this._aspasPendente = false; this.aspas = true } else this.aspas = true
      } else if (c === ';') { this.campos.push(campo); campo = '' }
      else if (c === '\n') { this.campo = campo; this._fimDaLinha(); campo = '' }
      else if (c !== '\r') campo += c
    }
    this.campo = campo
  }

  end() {
    if (this._aspasPendente) { this.aspas = false; this._aspasPendente = false }
    if (this.campo !== '' || this.campos.length) this._fimDaLinha()
    return this.cabecalho
  }
}

// O pedaço terminou logo depois de uma aspa dentro de campo: se o próximo começar com aspa, era "",
// senão a aspa fechou o campo. Implementado com um prefixo no próximo push.
const pushOriginal = LeitorCsv.prototype.push
LeitorCsv.prototype.push = function (texto) {
  if (this._aspasPendente) {
    this._aspasPendente = false
    if (texto[0] === '"') { this.campo += '"'; return pushOriginal.call(this, texto.slice(1)) }
    this.aspas = false
  }
  return pushOriginal.call(this, texto)
}

/** Lê uma fonte (iterável assíncrono ou síncrono de pedaços de texto) com o LeitorCsv. */
export const lerCsvFonte = async (fonte, aoLer) => {
  const l = new LeitorCsv(aoLer)
  for await (const pedaco of fonte) l.push(pedaco)
  return l.end()
}

const indices = (cab, nomes) => {
  const out = {}
  for (const [k, nome] of Object.entries(nomes)) {
    const i = cab.findIndex((c) => c === nome || c.replace(/\s+$/, '') === nome)
    if (i < 0) throw new Error(`coluna "${nome}" não encontrada (formato inesperado)`)
    out[k] = i
  }
  return out
}

/** "1.234,56" -> 1234.56 */
export const valorBR = (s) => {
  if (!s) return 0
  const n = Number(String(s).replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

/** Nome para comparar: sem observações entre parênteses, prefixos e acentos; "?" vira curinga. */
export const normalizarNome = (nome) => String(nome || '')
  .replace(/\s*\(.*$/, '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase()
  .replace(/\uFFFD/g, '?')
  .replace(/^(DEP|DEPUTADO|DEPUTADA|SEN|SENADOR|SENADORA)\.?\s+/, '')
  .replace(/[.,'`´-]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

/** Grupo de quem recebeu, pela natureza jurídica e pelo nome. */
export const grupoFavorecido = (natureza, nome) => {
  const n = String(natureza || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (/^BANCO DO BRASIL/i.test(nome || '')) return 'b' // banco que recebe o repasse: o destino final não aparece neste arquivo
  if (/Municip/i.test(n)) return 'm'
  if (/Estad|Distrito Federal/i.test(n)) return 'e'
  if (/Associa|Funda..o Privada|Organiza..o Religiosa|Organiza..o Social|Servi.o Social Aut|Sindica/i.test(n)) return 'p'
  if (/Empres|Sociedade|Cooperativa/i.test(n)) return 'c'
  return 'o'
}
export const GRUPOS = {
  m: 'Municípios (prefeituras e fundos municipais)',
  e: 'Estados e DF',
  p: 'Entidades privadas sem fins lucrativos',
  c: 'Empresas (fornecedores pagos diretamente)',
  b: 'Banco do Brasil (conta de repasse; o destino final não aparece no arquivo)',
  o: 'Órgãos federais, sem informação e outros',
}

const soma = (obj, k, v) => { obj[k] = (obj[k] || 0) + v }
const somaEnt = (obj, k, nome, uf, v) => {
  const e = obj[k] || (obj[k] = [nome, uf, 0])
  e[2] += v
}
const topObj = (obj, n) => Object.fromEntries(Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n))
// os de maior valor (valor na posição iv), com o valor arredondado
const topLista = (obj, iv, n = LIMITE_OBJETOS) => Object.fromEntries(Object.entries(obj || {}).sort((a, b) => b[1][iv] - a[1][iv]).slice(0, n).map(([k, x]) => { const y = x.slice(); y[iv] = Math.round(y[iv] * 100) / 100; return [k, y] }))
const topEnt = (obj, n) => Object.fromEntries(Object.entries(obj).sort((a, b) => b[1][2] - a[1][2]).slice(0, n))
const r2 = (v) => Math.round(v * 100) / 100

const novoAnoAutor = () => ({ e: 0, p: 0, rp: 0, n: 0, mod: {}, fun: {}, g: {}, uf: {}, mun: {}, ent: {}, rec: 0, pix: { v: 0, imp: 0, n: 0, ben: {}, obj: {} }, conv: {}, parc: {}, empEm: [], lind: {} })
const novoAnoApoio = () => ({ e: 0, c: 0, p: 0, n: 0, ret: 0, tipo: {}, com: {}, uf: {}, mun: {}, fav: {}, lin: {} })
/**
 * Cada empenho apoiado (linha do arquivo de apoiamento), para a aba agrupar como o usuário quiser:
 * [tipo (RP8/RP9), autor formal, ação orçamentária, unidade gestora, favorecido, CNPJ, município do favorecido,
 *  UF, empenho (código do documento), localidade de aplicação, empenhado, cancelado, pago]
 */
export const LINHA_APOIO = { tipo: 0, autor: 1, acao: 2, ug: 3, fav: 4, cnpj: 5, mun: 6, uf: 7, empenho: 8, local: 9, e: 10, c: 11, p: 12 }
const CAMPOS_TABELA = new Set([0, 1, 2, 3, 4, 5, 6, 7, 9])
/**
 * Cada pagamento de emenda individual por favorecido (uma linha por emenda e favorecido):
 * [emenda, modalidade (pix|fin), área (função), grupo do favorecido (ver GRUPOS), favorecido, CNPJ,
 *  município do favorecido, UF, localidade de aplicação da emenda, valor recebido]
 */
export const LINHA_DESTINO = { emenda: 0, mod: 1, fun: 2, g: 3, fav: 4, cnpj: 5, mun: 6, uf: 7, local: 8, v: 9 }
const CAMPOS_TABELA_DESTINO = new Set([1, 2, 3, 4, 5, 6, 7, 8])

/** Linhas dos apoios de um ano do arquivo do parlamentar, como objetos (com os textos da tabela). */
export const linhasApoio = (resumo, ano) => {
  const d = resumo && resumo.ap && resumo.ap[ano]
  if (!d || !Array.isArray(d.lin)) return []
  const t = (x) => (typeof x === 'number' && resumo.tab ? resumo.tab[x] : x)
  return d.lin.map((l) => ({
    tipo: t(l[0]), autor: t(l[1]), acao: t(l[2]), ug: t(l[3]), fav: t(l[4]), cnpj: t(l[5]), mun: t(l[6]), uf: t(l[7]),
    empenho: l[8], local: t(l[9]), e: l[10], c: l[11], p: l[12],
  }))
}
/** Linhas de destino das emendas individuais de um ano, como objetos. */
export const linhasDestino = (resumo, ano) => {
  const d = resumo && resumo.anos && resumo.anos[ano]
  if (!d || !Array.isArray(d.lind)) return []
  const t = (x) => (typeof x === 'number' && resumo.tab ? resumo.tab[x] : x)
  return d.lind.map((l) => ({ emenda: l[0], mod: t(l[1]), fun: t(l[2]), g: t(l[3]), fav: t(l[4]), cnpj: t(l[5]), mun: t(l[6]), uf: t(l[7]), local: t(l[8]), v: l[9] }))
}
export const urlEmenda = (codigo) => (codigo ? `https://portaldatransparencia.gov.br/emendas/detalhe?codigoEmenda=${encodeURIComponent(codigo)}` : null)
export const urlEmpenho = (codigo) => (codigo ? `https://portaldatransparencia.gov.br/despesas/documento/empenho/${encodeURIComponent(codigo)}` : null)

/**
 * Etapa 1. fontes: { emendas, favorecidos, pix } = iteráveis de texto (ou null) e
 * apoiamentos = [{ ano, fonte }] (iteráveis de texto). Devolve { geradoEm, autores, apoiadores, anos }.
 */
export const agregarPortal = async ({ emendas, favorecidos, pix, convenios = null, parcerias = null, apoiamentos = [], agora = new Date().toISOString(), log = () => {} }) => {
  const autores = {} // código -> { nomes: { nome: n }, anos: { ano: {...} } }
  const apoiadores = {}
  const ano = (codigo, a) => {
    const x = autores[codigo] || (autores[codigo] = { nomes: {}, anos: {} })
    return x.anos[a] || (x.anos[a] = novoAnoAutor())
  }
  const individual = (tipo) => /Individual/i.test(tipo || '')
  // Emendas de quem perdeu o mandato passam ao sucessor com o mesmo código e o nome
  // "SUCESSOR (EX-PARLAMENTAR ANTERIOR, ...)": separa essa parte do código original.
  const chaveAutor = (cod, nome) => (/\(EX-PARLAMENTAR/i.test(nome || '') ? `${cod}~${normalizarNome(nome)}` : cod)

  const infoEmenda = new Map()
  if (emendas) {
    let ix, linhas = 0
    await lerCsvFonte(emendas, (c, cab) => {
      if (!ix) {
        ix = indices(cab, { cod: 'Código do Autor da Emenda', nome: 'Nome do Autor da Emenda', tipo: 'Tipo de Emenda', ano: 'Ano da Emenda', fun: 'Nome Função', e: 'Valor Empenhado', p: 'Valor Pago', rp: 'Valor Restos A Pagar Pagos', emenda: 'Código da Emenda' })
        ix.local = cab.indexOf('Localidade de aplicação do recurso') // opcional
      }
      if (!individual(c[ix.tipo])) return
      if (!c[ix.cod] || c[ix.cod] === 'S/I') return
      const cod = chaveAutor(c[ix.cod], c[ix.nome])
      linhas += 1
      const a = ano(cod, c[ix.ano])
      soma(autores[cod].nomes, c[ix.nome], 1)
      const e = valorBR(c[ix.e])
      a.e += e
      a.p += valorBR(c[ix.p])
      a.rp += valorBR(c[ix.rp])
      soma(a.mod, /Especia/i.test(c[ix.tipo]) ? 'pix' : 'fin', e)
      soma(a.fun, c[ix.fun] || 'Sem informação', e)
      a._emendas = a._emendas || new Set()
      a._emendas.add(c[ix.emenda])
      // modalidade, área e local de cada emenda (para as linhas de destino, ver LINHA_DESTINO)
      const inf = infoEmenda.get(c[ix.emenda]) || { mod: /Especia/i.test(c[ix.tipo]) ? 'pix' : 'fin', fun: {}, local: '' }
      soma(inf.fun, c[ix.fun] || 'Sem informação', e || 1)
      if (ix.local >= 0 && (!inf.local || inf.local === 'MÚLTIPLO')) inf.local = c[ix.local] || inf.local
      infoEmenda.set(c[ix.emenda], inf)
    })
    log(`Emendas: ${linhas} linhas de emendas individuais.`)
  }

  if (favorecidos) {
    let ix, linhas = 0
    await lerCsvFonte(favorecidos, (c, cab) => {
      if (!ix) ix = indices(cab, { emenda: 'Código da Emenda', cod: 'Código do Autor da Emenda', nome: 'Nome do Autor da Emenda', tipo: 'Tipo de Emenda', codFav: 'Código do Favorecido', fav: 'Favorecido', nat: 'Natureza Jurídica', uf: 'UF Favorecido', mun: 'Município Favorecido', v: 'Valor Recebido' })
      if (!individual(c[ix.tipo])) return
      if (!c[ix.cod] || c[ix.cod] === 'S/I') return
      const cod = chaveAutor(c[ix.cod], c[ix.nome])
      linhas += 1
      const a = ano(cod, String(c[ix.emenda] || '').slice(0, 4))
      soma(autores[cod].nomes, c[ix.nome], 1)
      const v = valorBR(c[ix.v])
      const g = grupoFavorecido(c[ix.nat], c[ix.fav])
      a.rec += v
      soma(a.g, g, v)
      {
        const kl = `${c[ix.emenda]}|${c[ix.codFav]}`
        const l = a.lind[kl] || (a.lind[kl] = [c[ix.emenda] || '', '', '', g, corta(c[ix.fav], 120), c[ix.codFav] || '', c[ix.mun] || '', c[ix.uf] || '', '', 0])
        l[9] += v
      }
      if (g !== 'b') {
        const uf = c[ix.uf] || '?'
        soma(a.uf, uf, v)
        if (g === 'm' && c[ix.mun]) soma(a.mun, `${c[ix.mun]}|${uf}`, v)
        if (g === 'p' || g === 'c') somaEnt(a.ent, c[ix.codFav] || c[ix.fav], c[ix.fav], uf, v)
        // emendas com pagamento direto a empresas: os documentos delas dizem o destino (ver buscarDocumentosEmendas)
        if (g === 'c') { a._empEm = a._empEm || new Set(); a._empEm.add(c[ix.emenda]) }
      }
    })
    log(`Emendas: ${linhas} pagamentos de emendas individuais por favorecido.`)
  }

  if (pix) {
    let ix, linhas = 0
    await lerCsvFonte(pix, (c, cab) => {
      if (!ix) {
        ix = indices(cab, { emenda: 'Emenda Parlamentar', autor: 'Autor da Emenda', cnpj: 'CNPJ do Beneficiário', ben: 'Beneficiário', uf: 'UF do Beneficiário', sit: 'Situação do Plano de Ação', v: 'Valor' })
        const io = cab.indexOf('Detalhamento do Objeto')
        if (io >= 0) ix.obj = io
      }
      // o plano não traz o código do autor: ele está no código da emenda (AAAA + autor + número)
      const emenda = String(c[ix.emenda] || '')
      if (emenda.length < 9) return
      const cod = chaveAutor(String(Number(emenda.slice(4, -4))), c[ix.autor])
      linhas += 1
      const a = ano(cod, emenda.slice(0, 4))
      soma(autores[cod].nomes, c[ix.autor], 1)
      const v = valorBR(c[ix.v])
      a.pix.n += 1
      if (/IMPEDIDO/i.test(c[ix.sit] || '')) { a.pix.imp += 1; return }
      a.pix.v += v
      const k = c[ix.cnpj] || c[ix.ben]
      somaEnt(a.pix.ben, k, c[ix.ben], c[ix.uf], v)
      if (ix.obj != null && c[ix.obj]) {
        const l = a.pix.obj[k] || (a.pix.obj[k] = [])
        const o = corta(c[ix.obj], 220)
        if (l.length < 3 && !l.includes(o)) l.push(o)
      }
    })
    log(`Emendas: ${linhas} planos de ação de transferências especiais.`)
  }

  // Convênios das emendas individuais: objeto, convenente e local (o autor está no código da emenda)
  if (convenios) {
    let ix, linhas = 0
    await lerCsvFonte(convenios, (c, cab) => {
      if (!ix) ix = indices(cab, { emenda: 'Código da Emenda', local: 'Localidade do gasto', tipo: 'Tipo de Emenda', data: 'Data Publicação Convênio', conv: 'Convenente', obj: 'Objeto Convênio', num: 'Número Convênio', v: 'Valor Convênio' })
      const emenda = String(c[ix.emenda] || '')
      if (!/^\d{9,}$/.test(emenda) || !individual(c[ix.tipo])) return
      const cod = String(Number(emenda.slice(4, -4)))
      if (!autores[cod]) return // só autores de emendas individuais já vistos
      linhas += 1
      const a = ano(cod, emenda.slice(0, 4))
      const k = c[ix.num] || `${emenda}-${linhas}`
      const x = a.conv[k] || (a.conv[k] = [corta(c[ix.conv], 120), corta(c[ix.obj]), c[ix.local] || '', 0, c[ix.data] || '', emenda])
      x[3] += valorBR(c[ix.v])
    })
    log(`Emendas: ${linhas} convênios de emendas individuais.`)
  }

  // Parcerias e repasses com objeto registrado (inclui repasses fundo a fundo da saúde)
  if (parcerias) {
    let ix, linhas = 0
    await lerCsvFonte(parcerias, (c, cab) => {
      if (!ix) ix = indices(cab, { emenda: 'Emenda Parlamentar', cod: 'Código da Parceria', sit: 'Situação da Parceria', rep: 'Ente Repassador', ben: 'Beneficiário (Ente Recebedor)', cnpj: 'CNPJ Beneficiário (Ente Recebedor)', uf: 'UF', mun: 'Município', obj: 'Objeto', v: 'Valor (R$)' })
      const emenda = String(c[ix.emenda] || '')
      if (!/^\d{9,}$/.test(emenda)) return
      const cod = String(Number(emenda.slice(4, -4)))
      if (!autores[cod]) return
      linhas += 1
      const a = ano(cod, emenda.slice(0, 4))
      const k = c[ix.cod] || `${emenda}-${linhas}`
      const x = a.parc[k] || (a.parc[k] = [corta(c[ix.ben], 120), c[ix.mun] ? `${c[ix.mun]}|${c[ix.uf]}` : c[ix.uf] || '', corta(c[ix.obj]), 0, c[ix.sit] || '', corta(c[ix.rep], 80), emenda, String(c[ix.cnpj] || '').replace(/\D/g, '')])
      x[3] += valorBR(c[ix.v])
    })
    log(`Emendas: ${linhas} parcerias e repasses de emendas.`)
  }

  for (const { ano: anoArq, fonte } of apoiamentos) {
    let ix, linhas = 0
    await lerCsvFonte(fonte, (c, cab) => {
      if (!ix) ix = indices(cab, { cod: 'Código Apoiador', nome: 'Apoiador', data: 'Data do Apoio', ret: 'Data Retirada do Apoio', codFav: 'Código favorecido', fav: 'Favorecido', uf: 'UF Favorecido', mun: 'Município Favorecido', tipo: 'Tipo de Emenda', autor: 'Nome do Autor da Emenda', e: 'Valor Empenhado', cc: 'Valor Cancelado', p: 'Valor Pago', emp: 'Empenho', ug: 'UG', acao: 'Ação', local: 'Localidade de aplicação do recurso' })
      const cod = c[ix.cod]
      if (!cod) return
      linhas += 1
      const x = apoiadores[cod] || (apoiadores[cod] = { nomes: {}, anos: {} })
      soma(x.nomes, c[ix.nome], 1)
      const anoApoio = String(c[ix.data] || '').slice(0, 4) || String(anoArq)
      const a = x.anos[anoApoio] || (x.anos[anoApoio] = novoAnoApoio())
      if (c[ix.ret]) { a.ret += 1; return }
      const e = valorBR(c[ix.e])
      a.n += 1
      a.e += e
      a.c += valorBR(c[ix.cc])
      a.p += valorBR(c[ix.p])
      soma(a.tipo, c[ix.tipo] || '?', e)
      soma(a.com, c[ix.autor] || '?', e)
      const uf = c[ix.uf] || '?'
      soma(a.uf, uf, e)
      if (c[ix.mun]) soma(a.mun, `${c[ix.mun]}|${uf}`, e)
      somaEnt(a.fav, c[ix.codFav] || c[ix.fav], c[ix.fav], uf, e)
      const kl = `${c[ix.emp]}|${c[ix.codFav]}`
      const l = a.lin[kl] || (a.lin[kl] = [c[ix.tipo] || '', c[ix.autor] || '', corta(c[ix.acao], 160), corta(c[ix.ug], 80), corta(c[ix.fav], 120), c[ix.codFav] || '', c[ix.mun] || '', uf, c[ix.emp] || '', c[ix.local] || '', 0, 0, 0])
      l[10] += e; l[11] += valorBR(c[ix.cc]); l[12] += valorBR(c[ix.p])
    })
    log(`Apoiamentos ${anoArq}: ${linhas} linhas.`)
  }

  // arredonda e corta as listas longas (as maiores bastam para o resumo)
  for (const x of Object.values(autores)) {
    for (const a of Object.values(x.anos)) {
      a.n = a._emendas ? a._emendas.size : 0
      delete a._emendas
      for (const k of ['e', 'p', 'rp', 'rec']) a[k] = r2(a[k])
      a.pix.v = r2(a.pix.v)
      a.fun = topObj(a.fun, 8)
      a.mun = topObj(a.mun, LIMITE_MUNICIPIOS)
      a.ent = topEnt(a.ent, 20)
      a.pix.ben = topEnt(a.pix.ben, 20)
      a.pix.obj = Object.fromEntries(Object.entries(a.pix.obj).filter(([k]) => a.pix.ben[k]))
      a.conv = topLista(a.conv, 3)
      a.parc = topLista(a.parc, 3)
      a.empEm = a._empEm ? [...a._empEm].sort() : []
      a.lind = Object.values(a.lind).map((l) => {
        const inf = infoEmenda.get(l[0])
        if (inf) { l[1] = inf.mod; l[2] = Object.entries(inf.fun).sort((x, y) => y[1] - x[1])[0][0]; l[8] = inf.local }
        l[9] = r2(l[9])
        return l
      }).sort((x, y) => y[9] - x[9])
      delete a._empEm
    }
  }
  for (const x of Object.values(apoiadores)) {
    for (const a of Object.values(x.anos)) {
      for (const k of ['e', 'c', 'p']) a[k] = r2(a[k])
      a.com = topObj(a.com, 12)
      a.mun = topObj(a.mun, LIMITE_MUNICIPIOS)
      a.fav = topEnt(a.fav, 20)
      a.lin = Object.values(a.lin).map((l) => { l[10] = r2(l[10]); l[11] = r2(l[11]); l[12] = r2(l[12]); return l }).sort((x, y) => y[10] - x[10])
    }
  }
  const anos = new Set()
  Object.values(autores).forEach((x) => Object.keys(x.anos).forEach((a) => anos.add(a)))
  return { versao: VERSAO_AGREGADO, geradoEm: agora, autores, apoiadores, anos: [...anos].filter((a) => /^\d{4}$/.test(a)).sort() }
}

// ---------------------------------------------------------------------------------------------
// Etapa 2: ligar autores e apoiadores aos parlamentares de uma Casa
// ---------------------------------------------------------------------------------------------

/** Anos em que o deputado podia apresentar emendas (orçamento do ano Y é emendado em Y-1) e apoiar (ano Y). */
export const anosDaLegislatura = (legislaturas) => {
  const emenda = new Set()
  const apoio = new Set()
  for (const l of legislaturas || []) {
    const ini = 1795 + 4 * Number(l) // 57ª: 2023-2027
    for (let a = ini; a <= ini + 3; a++) { emenda.add(a + 1); apoio.add(a) }
  }
  return { emenda, apoio }
}

/** O mesmo a partir de períodos de exercício [[de, até|''], ...] (datas AAAA-MM-DD). */
export const anosDoExercicio = (periodos, hoje = new Date().toISOString().slice(0, 10)) => {
  const emenda = new Set()
  const apoio = new Set()
  for (const [de, ate] of periodos || []) {
    if (!de) continue
    const a0 = Number(de.slice(0, 4))
    const a1 = Number((ate || hoje).slice(0, 4))
    for (let a = a0; a <= a1; a++) { emenda.add(a + 1); apoio.add(a) }
  }
  return { emenda, apoio }
}

const nomeMaisComum = (nomes) => (Object.entries(nomes).sort((a, b) => b[1] - a[1])[0] || [''])[0]
const ufPrincipal = (anos) => {
  const uf = {}
  for (const a of Object.values(anos)) for (const [k, v] of Object.entries(a.uf || {})) if (k !== '?') soma(uf, k, v)
  const top = Object.entries(uf).sort((a, b) => b[1] - a[1])[0]
  return top ? top[0] : null
}
const comoRegex = (n) => new RegExp(`^${n.replace(/[.*+^${}()|[\]\\]/g, '\\$&').replace(/\?/g, '.')}$`)

/**
 * pessoas: [{ id, nome, outrosNomes?: [nome civil...], uf, emenda: Set(anos), apoio: Set(anos) }].
 * Um código vai para a pessoa de mesmo nome (o nome parlamentar ou outro conhecido) cujo mandato
 * cobre a maior parte dos anos do código, ou pelo menos dois deles, e cujo estado é o que mais
 * recebeu (as emendas individuais vão quase todas para o estado do autor). Isso separa homônimos.
 * Devolve { porPessoa: Map(id -> { autores: [cod], apoiadores: [cod] }), semPar, ambiguos }.
 */
export const atribuir = (agregado, pessoas) => {
  const TITULOS = /^(DR|DRA|DOUTOR|DOUTORA|PR|PASTOR|PASTORA|PROF|PROFESSOR|PROFESSORA|DELEGADO|DELEGADA|CAPITAO|CORONEL|GENERAL|SARGENTO|CABO|MISSIONARIO|SUBTENENTE|TENENTE|COMANDANTE|MAJOR|PADRE|IRMAO|IRMA)\s+/
  const semTitulo = (k) => k.replace(TITULOS, '')
  const porNome = new Map()
  const add = (k, p) => {
    if (!k) return
    if (!porNome.has(k)) porNome.set(k, new Set())
    porNome.get(k).add(p)
  }
  for (const p of pessoas) {
    for (const n of [p.nome, ...(p.outrosNomes || [])]) {
      const k = normalizarNome(n)
      add(k, p)
      add(semTitulo(k), p)
    }
  }
  const listaNomes = [...porNome.keys()]
  const candidatos = (nomes) => {
    const out = new Set()
    for (const n of Object.keys(nomes)) {
      const k = normalizarNome(n)
      let achou = porNome.get(k) || porNome.get(semTitulo(k))
      if (!achou && k.includes('?')) {
        const re = comoRegex(k)
        achou = new Set(listaNomes.filter((x) => re.test(x)).flatMap((x) => [...porNome.get(x)]))
      }
      for (const p of achou || []) out.add(p)
    }
    return [...out]
  }

  const resultado = new Map()
  const reg = (id) => resultado.get(id) || (resultado.set(id, { autores: [], apoiadores: [] }), resultado.get(id))
  const semPar = []
  const ambiguos = []

  const escolher = (cands, anos, campo, uf, nome) => {
    const ok = cands
      .map((p) => ({ p, n: anos.filter((a) => p[campo].has(Number(a))).length }))
      .filter(({ p, n }) => n > 0 && (n * 2 >= anos.length || n >= 2) && (!uf || !p.uf || p.uf === uf))
      .sort((a, b) => b.n - a.n)
    if (ok.length <= 1 || ok[0].n > ok[1].n) return ok.length ? ok[0].p : null
    ambiguos.push({ nome, ids: ok.map(({ p }) => p.id) })
    return null
  }

  const autorDe = new Map()
  for (const [cod, x] of Object.entries(agregado.autores)) {
    const anos = Object.keys(x.anos).filter((a) => /^\d{4}$/.test(a))
    const cands = candidatos(x.nomes)
    const nome = normalizarNome(nomeMaisComum(x.nomes))
    const p = cands.length ? escolher(cands, anos, 'emenda', ufPrincipal(x.anos), nome) : null
    if (p) { reg(p.id).autores.push(cod); autorDe.set(cod, p) } else semPar.push({ tipo: 'autor', cod, nome })
  }

  for (const [cod, x] of Object.entries(agregado.apoiadores)) {
    const anos = Object.keys(x.anos)
    const nome = normalizarNome(nomeMaisComum(x.nomes))
    // o código do apoiador costuma ser o mesmo do autor; confere nome e anos assim mesmo
    let p = autorDe.get(cod)
    if (p && !(candidatos(x.nomes).includes(p) && anos.some((a) => p.apoio.has(Number(a))))) p = null
    if (!p) {
      const cands = candidatos(x.nomes)
      // o estado de quem recebeu o apoio não indica o do apoiador (emendas de comissão vão a todo o país)
      p = cands.length ? escolher(cands, anos, 'apoio', null, nome) : null
    }
    if (p) reg(p.id).apoiadores.push(cod)
    else semPar.push({ tipo: 'apoiador', cod, nome })
  }
  return { porPessoa: resultado, semPar, ambiguos }
}

// ---------------------------------------------------------------------------------------------
// Resumo por parlamentar (arquivo emendas/<id>.json) e medianas da Casa
// ---------------------------------------------------------------------------------------------
const somaObjs = (alvo, fonte) => { for (const [k, v] of Object.entries(fonte || {})) soma(alvo, k, v) }
const somaEnts = (alvo, fonte) => { for (const [k, [n, uf, v]] of Object.entries(fonte || {})) somaEnt(alvo, k, n, uf, v) }
const arred = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, Array.isArray(v) ? [v[0], v[1], r2(v[2])] : r2(v)]))

export const resumirPessoa = (agregado, { autores = [], apoiadores = [] }) => {
  const anos = {}
  for (const cod of autores) {
    for (const [ano, a] of Object.entries(agregado.autores[cod].anos)) {
      if (!/^\d{4}$/.test(ano)) continue
      const d = anos[ano] || (anos[ano] = novoAnoAutor())
      for (const k of ['e', 'p', 'rp', 'n', 'rec']) d[k] += a[k]
      for (const k of ['mod', 'fun', 'g', 'uf', 'mun']) somaObjs(d[k], a[k])
      somaEnts(d.ent, a.ent)
      d.pix.v += a.pix.v; d.pix.imp += a.pix.imp; d.pix.n += a.pix.n
      somaEnts(d.pix.ben, a.pix.ben)
      Object.assign(d.pix.obj, (a.pix && a.pix.obj) || {})
      d.lind = [...(Array.isArray(d.lind) ? d.lind : []), ...(Array.isArray(a.lind) ? a.lind : [])]
      Object.assign(d.conv, a.conv || {})
      Object.assign(d.parc, a.parc || {})
    }
  }
  for (const d of Object.values(anos)) {
    for (const k of ['e', 'p', 'rp', 'rec']) d[k] = r2(d[k])
    d.pix.v = r2(d.pix.v)
    d.mod = arred(d.mod); d.fun = arred(topObj(d.fun, 8)); d.g = arred(d.g); d.uf = arred(d.uf)
    d.mun = arred(topObj(d.mun, LIMITE_MUNICIPIOS)); d.ent = arred(topEnt(d.ent, 20)); d.pix.ben = arred(topEnt(d.pix.ben, 20))
    d.pix.obj = Object.fromEntries(Object.entries(d.pix.obj).filter(([k]) => d.pix.ben[k]))
    d.conv = topLista(d.conv, 3); d.parc = topLista(d.parc, 3)
    delete d.empEm
    d.lind = (Array.isArray(d.lind) ? d.lind : []).sort((x, y) => y[9] - x[9])
    if (!d.lind.length) delete d.lind
    if (!Object.keys(d.conv).length) delete d.conv
    if (!Object.keys(d.parc).length) delete d.parc
    if (!d.pix.n) delete d.pix
  }
  const ap = {}
  for (const cod of apoiadores) {
    for (const [ano, a] of Object.entries(agregado.apoiadores[cod].anos)) {
      const d = ap[ano] || (ap[ano] = novoAnoApoio())
      for (const k of ['e', 'c', 'p', 'n', 'ret']) d[k] += a[k]
      for (const k of ['tipo', 'com', 'uf', 'mun']) somaObjs(d[k], a[k])
      somaEnts(d.fav, a.fav)
      d.lin = [...(Array.isArray(d.lin) ? d.lin : []), ...(a.lin || [])]
    }
  }
  for (const d of Object.values(ap)) {
    d.lin = (Array.isArray(d.lin) ? d.lin : []).sort((x, y) => y[10] - x[10])
    for (const k of ['e', 'c', 'p']) d[k] = r2(d[k])
    d.tipo = arred(d.tipo); d.com = arred(topObj(d.com, 12)); d.uf = arred(d.uf)
    d.mun = arred(topObj(d.mun, LIMITE_MUNICIPIOS)); d.fav = arred(topEnt(d.fav, 20))
  }
  // linhas dos apoios: textos repetidos (tipo, autor formal, ação, órgão, favorecido, CNPJ, município, local)
  // viram índices numa tabela única do parlamentar (`tab`); ver linhasApoio
  const tab = []
  const pos = new Map()
  const ref = (x) => { if (!pos.has(x)) { pos.set(x, tab.length); tab.push(x) } return pos.get(x) }
  for (const d of Object.values(ap)) d.lin = d.lin.map((l) => l.map((x, i) => (CAMPOS_TABELA.has(i) ? ref(x) : x)))
  for (const d of Object.values(anos)) if (d.lind) d.lind = d.lind.map((l) => l.map((x, i) => (CAMPOS_TABELA_DESTINO.has(i) ? ref(x) : x)))
  return { anos, ap, autores, apoiadores, ...(tab.length ? { tab } : {}) }
}

/** Indicadores de um ano (para comparar com a mediana da Casa). */
export const indicadoresDoAno = (d, uf) => {
  const g = d.g || {}
  const rec = Object.entries(g).filter(([k]) => k !== 'b').reduce((s, [, v]) => s + v, 0)
  const mun = Object.values(d.mun || {})
  return {
    e: d.e,
    pago: r2((d.p || 0) + (d.rp || 0)),
    priv: rec ? (g.p || 0) / rec : null, // parte paga a entidades privadas sem fins lucrativos
    emp: rec ? (g.c || 0) / rec : null,
    pix: d.e ? ((d.mod && d.mod.pix) || 0) / d.e : null,
    ufProp: rec && uf ? ((d.uf || {})[uf] || 0) / rec : null,
    nMun: mun.length,
    maiorMun: rec && mun.length ? Math.max(...mun) / rec : null,
  }
}

const mediana = (xs) => {
  const v = xs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return null
  const m = v.length >> 1
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

/** Medianas por ano entre os parlamentares com emendas naquele ano. resumos: [{ uf, resumo }] */
export const medianasDaCasa = (resumos) => {
  const porAno = {}
  for (const { uf, resumo } of resumos) {
    for (const [ano, d] of Object.entries(resumo.anos)) {
      if (!d.e) continue
      ;(porAno[ano] = porAno[ano] || []).push(indicadoresDoAno(d, uf))
    }
  }
  const out = {}
  for (const [ano, xs] of Object.entries(porAno)) {
    out[ano] = { n: xs.length }
    for (const k of ['e', 'pago', 'priv', 'emp', 'pix', 'ufProp', 'nMun', 'maiorMun']) {
      const m = mediana(xs.map((x) => x[k]))
      out[ano][k] = m == null ? null : (k === 'e' || k === 'pago' ? r2(m) : Math.round(m * 10000) / 10000)
    }
  }
  return out
}

// ---------------------------------------------------------------------------------------------
// Apresentação (usado pela aba "Emendas")
// ---------------------------------------------------------------------------------------------
export const URL_CONSULTA_PORTAL = 'https://portaldatransparencia.gov.br/emendas/consulta'
export const urlConsultaAutor = (codigos, de, ate) => `${URL_CONSULTA_PORTAL}?ordenarPor=autor&direcao=asc&de=${de}&ate=${ate}&${codigos.map((c) => `autorEmenda=${encodeURIComponent(String(c).split('~')[0])}`).join('&')}`
export const urlConsultaApoiador = (codigos, de, ate) => `${URL_CONSULTA_PORTAL}?ordenarPor=autor&direcao=asc&de=${de}&ate=${ate}&${codigos.map((c) => `apoiadorEmenda=${encodeURIComponent(c)}`).join('&')}`
/** Página do favorecido no Portal (CNPJ com 14 dígitos), ou null. */
export const urlFavorecido = (codigo) => (/^\d{14}$/.test(String(codigo)) ? `https://portaldatransparencia.gov.br/pessoa-juridica/${codigo}` : null)
export const formatarCnpj = (c) => (/^\d{14}$/.test(String(c)) ? String(c).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : c)
export const ORDEM_GRUPOS = ['m', 'e', 'p', 'c', 'o', 'b']
export const NOMES_TIPO_APOIO = { RP8: 'Emenda de comissão (RP 8)', RP9: 'Emenda de relator (RP 9)' }
/** "COARI|AM" -> ["COARI", "AM"] */
export const separarMunicipio = (k) => { const i = k.lastIndexOf('|'); return i < 0 ? [k, ''] : [k.slice(0, i), k.slice(i + 1)] }
