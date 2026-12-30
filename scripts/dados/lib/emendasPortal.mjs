/*
 * Emendas parlamentares no gerador de dados (Node). O MESMO arquivo está no posicionamento-parlamentares
 * (scripts/dados-estaticos/emendas.mjs) e no senadoEmDados (scripts/dados/lib/emendasPortal.mjs).
 * As regras ficam no módulo comum `e` (src/analises/emendas.js / src/emendas.js).
 *
 * Os dados vêm do Portal da Transparência (CGU), não da Câmara nem do Senado. O agregado por autor
 * (portal.json.gz) é guardado no site e reaproveitado: os arquivos do Portal só são baixados de novo
 * depois de `maxDias`. Se o download falhar, fica o agregado anterior; sem ele, a semente que vem
 * no repositório (emendas-semente.json.gz, gerada dos arquivos do Portal da data indicada nela).
 *
 *   emendas/portal.json.gz  agregado por código de autor e de apoiador (ver agregarPortal)
 *   emendas/indice.json     { geradoEm, dadosDe, fonte, anos, medianas, totais: { id: [empenhado, pago] } }
 *   emendas/<id>.json       resumo do parlamentar (ver resumirPessoa) e, com a chave da API, `docs`
 *                           (destino e descrição das compras pagas a empresas, ver documentosDaPessoa)
 *   emendas/documentos.json.gz  cache dos documentos lidos na API do Portal
 */
import fs from 'fs'
import zlib from 'zlib'
import { Readable } from 'stream'

const u16 = (b, i) => b[i] | (b[i + 1] << 8)
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0

/** Arquivos de um ZIP: Map(nome -> () => iterável assíncrono de texto latin1), lendo em fluxo. */
export function entradasZip(buf) {
  let fim = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (u32(buf, i) === 0x06054b50) { fim = i; break }
  if (fim < 0) throw new Error('ZIP inválido (sem diretório central)')
  const total = u16(buf, fim + 10)
  let p = u32(buf, fim + 16)
  const out = new Map()
  out.datas = new Map() // data de cada arquivo dentro do ZIP (a do Portal, não a do download)
  for (let k = 0; k < total; k++) {
    if (u32(buf, p) !== 0x02014b50) break
    const metodo = u16(buf, p + 10)
    const tam = u32(buf, p + 20)
    const nLen = u16(buf, p + 28), xLen = u16(buf, p + 30), cLen = u16(buf, p + 32)
    const local = u32(buf, p + 42)
    const nome = buf.subarray(p + 46, p + 46 + nLen).toString('latin1').split('/').pop()
    const t = u16(buf, p + 12), d = u16(buf, p + 14)
    out.datas.set(nome, `${1980 + (d >> 9)}-${String((d >> 5) & 15).padStart(2, '0')}-${String(d & 31).padStart(2, '0')}T${String(t >> 11).padStart(2, '0')}:${String((t >> 5) & 63).padStart(2, '0')}:00-03:00`)
    out.set(nome, () => {
      const ini = local + 30 + u16(buf, local + 26) + u16(buf, local + 28)
      const dados = buf.subarray(ini, ini + tam)
      const fluxo = metodo === 0 ? Readable.from([dados]) : Readable.from([dados]).pipe(zlib.createInflateRaw())
      return (async function* () { for await (const c of fluxo) yield c.toString('latin1') })()
    })
    p += 46 + nLen + xLen + cLen
  }
  return out
}

const procurar = (zip, nome) => {
  for (const [k, abrir] of zip) if (k.toLowerCase().endsWith(nome.toLowerCase())) return abrir
  return null
}

/** Agrega a partir dos zips do Portal (Buffers). zipsApoio: [{ ano, buf }] */
export async function agregarDeZips({ e, zipEmendas, zipsApoio = [], agora, log = console.log }) {
  const z = entradasZip(zipEmendas)
  const dataDoPortal = [...z.datas.values()].sort().pop()
  const abrir = (nome) => { const f = procurar(z, nome); return f ? f() : null }
  if (!procurar(z, e.ARQ_EMENDAS)) throw new Error(`${e.ARQ_EMENDAS} não está no arquivo de emendas`)
  const apoiamentos = []
  for (const { ano, buf } of zipsApoio) {
    const za = entradasZip(buf)
    const [primeiro] = [...za.values()]
    if (primeiro) apoiamentos.push({ ano, fonte: primeiro() })
  }
  return e.agregarPortal({
    emendas: abrir(e.ARQ_EMENDAS),
    favorecidos: abrir(e.ARQ_FAVORECIDOS),
    pix: abrir(e.ARQ_PIX),
    convenios: abrir(e.ARQ_CONVENIOS),
    parcerias: abrir(e.ARQ_PARCERIAS),
    apoiamentos,
    agora: dataDoPortal ? new Date(dataDoPortal).toISOString() : agora,
    log,
  })
}

const lerGz = (buf) => JSON.parse(zlib.gunzipSync(buf).toString('utf8'))
export const gravarGz = (obj) => zlib.gzipSync(Buffer.from(JSON.stringify(obj)), { level: 9 })

/**
 * O agregado mais novo possível. baixar(url) -> Buffer. anterior: Buffer do portal.json.gz anterior
 * (ou null). pastaLocal: pasta com os zips já baixados (EmendasParlamentares.zip e
 * AAAA_ApoiamentoEmendasParlamentares.zip). semente: caminho do .json.gz do repositório.
 * Devolve { agregado, origem, problemas }.
 */
export async function obterAgregado({ e, baixar, anterior = null, pastaLocal = null, semente = null, semDownload = false, maxDias = 6, agora = new Date().toISOString(), log = console.log }) {
  const problemas = []
  let ant = null
  if (anterior) { try { ant = lerGz(anterior) } catch (err) { problemas.push(`agregado anterior ilegível: ${err.message}`) } }
  const anoAtual = Number(agora.slice(0, 4))
  const anos = []
  for (let a = e.PRIMEIRO_ANO_APOIAMENTO; a <= anoAtual; a++) anos.push(a)

  if (pastaLocal) {
    const arq = (n) => [n, ...fs.readdirSync(pastaLocal)].map((x) => `${pastaLocal}/${x}`).find((p) => fs.existsSync(p) && p.toLowerCase().endsWith(n.toLowerCase()))
    const zipEmendas = arq('EmendasParlamentares.zip')
    if (!zipEmendas) throw new Error(`EmendasParlamentares.zip não encontrado em ${pastaLocal}`)
    const zipsApoio = anos.map((ano) => ({ ano, p: arq(`${ano}_ApoiamentoEmendasParlamentares.zip`) })).filter((x) => x.p)
      .map(({ ano, p }) => ({ ano, buf: fs.readFileSync(p) }))
    const agregado = await agregarDeZips({ e, zipEmendas: fs.readFileSync(zipEmendas), zipsApoio, agora, log })
    return { agregado, origem: `arquivos locais (${pastaLocal})`, problemas }
  }

  const idadeDias = ant && ant.versao === e.VERSAO_AGREGADO ? (Date.parse(agora) - Date.parse(ant.geradoEm)) / 864e5 : Infinity
  if (!semDownload && idadeDias >= maxDias) {
    try {
      const zipEmendas = await baixar(e.URL_EMENDAS_ZIP)
      const zipsApoio = []
      for (const ano of anos) {
        try { zipsApoio.push({ ano, buf: await baixar(e.urlApoiamento(ano)) }) } catch (err) {
          // sem o apoiamento de um ano, usa o anterior para aquele ano não ficar vazio
          problemas.push(`apoiamento ${ano}: ${err.message}`)
        }
      }
      const agregado = await agregarDeZips({ e, zipEmendas, zipsApoio, agora, log })
      if (ant && zipsApoio.length < anos.length) {
        const baixados = new Set(zipsApoio.map((x) => String(x.ano)))
        for (const [cod, x] of Object.entries(ant.apoiadores || {})) {
          for (const [a, d] of Object.entries(x.anos)) {
            if (baixados.has(a)) continue
            const alvo = agregado.apoiadores[cod] || (agregado.apoiadores[cod] = { nomes: x.nomes, anos: {} })
            if (!alvo.anos[a]) alvo.anos[a] = d
          }
        }
      }
      return { agregado, origem: 'Portal da Transparência (download)', problemas }
    } catch (err) {
      problemas.push(`download das emendas: ${err.message}`)
    }
  }
  // sem download: o agregado anterior, se estiver no formato atual; senão a semente do repositório (que
  // acompanha o código e está sempre no formato atual); só em último caso o anterior em formato antigo
  const sem = semente && fs.existsSync(semente) ? lerGz(fs.readFileSync(semente)) : null
  if (ant && ant.versao === e.VERSAO_AGREGADO) return { agregado: ant, origem: `agregado anterior (${ant.geradoEm})`, problemas }
  if (sem && sem.versao === e.VERSAO_AGREGADO) return { agregado: sem, origem: `semente do repositório (${sem.geradoEm})${ant ? '; o agregado anterior estava em formato antigo' : ''}`, problemas }
  if (ant) { problemas.push('agregado anterior em formato antigo'); return { agregado: ant, origem: `agregado anterior (${ant.geradoEm}, formato antigo)`, problemas } }
  if (sem) return { agregado: sem, origem: `semente do repositório (${sem.geradoEm})`, problemas }
  return { agregado: null, origem: null, problemas }
}

/**
 * Gera emendas/indice.json e emendas/<id>.json. pessoas: [{ id, nome, outrosNomes, uf, emenda, apoio }]
 * gravar(rel, conteudo Buffer|objeto). Devolve { pessoas, comEmendas, comApoios, semPar, ambiguos }.
 */
export function gravarEmendas({ e, agregado, pessoas, gravar, agora, fonte, documentos = null, log = console.log }) {
  gravar('emendas/portal.json.gz', gravarGz(agregado))
  const { porPessoa, semPar, ambiguos } = e.atribuir(agregado, pessoas)
  const resumos = []
  const totais = {}
  let comEmendas = 0
  let comApoios = 0
  for (const p of pessoas) {
    const v = porPessoa.get(p.id)
    if (!v) continue
    const r = e.resumirPessoa(agregado, v)
    if (!Object.keys(r.anos).length && !Object.keys(r.ap).length) continue
    if (Object.keys(r.anos).length) comEmendas += 1
    if (Object.keys(r.ap).length) comApoios += 1
    resumos.push({ uf: p.uf, resumo: r })
    const t = Object.values(r.anos).reduce((s, a) => [s[0] + a.e, s[1] + a.p + a.rp], [0, 0])
    totais[p.id] = t.map((x) => Math.round(x))
    const docs = documentos ? documentosDaPessoa(documentos, agregado, v.autores, r) : null
    gravar(`emendas/${p.id}.json`, { geradoEm: agora, dadosDe: agregado.geradoEm, ...r, ...(docs && Object.keys(docs).length ? { docs } : {}) })
  }
  const medianas = e.medianasDaCasa(resumos)
  gravar('emendas/indice.json', {
    geradoEm: agora,
    dadosDe: agregado.geradoEm,
    fonte,
    anos: agregado.anos,
    medianas,
    totais,
  })
  if (ambiguos.length) log(`Emendas: nomes ambíguos sem atribuição: ${ambiguos.map((a) => a.nome).join(', ')}`)
  log(`Emendas: ${comEmendas} parlamentares com emendas individuais, ${comApoios} com apoios a emendas de comissão/relator.`)
  return { pessoas: pessoas.length, comEmendas, comApoios, semPar: semPar.length, ambiguos: ambiguos.length }
}

// ---------------------------------------------------------------------------------------------
// Documentos das emendas com pagamento direto a empresas (API do Portal da Transparência, com chave)
//
// Para cada emenda (das pessoas desta Casa) com pagamento a empresa: lista os documentos da emenda
// (/emendas/documentos/{código}) e lê cada nota de empenho (/despesas/documentos/{código}), que traz o
// favorecido, a "regionalização do gasto" (município de destino) e a "observação" (descrição da compra).
// Guarda tudo num cache (emendas/documentos.json.gz) e, a cada execução, busca só o que falta, dentro de
// um prazo: as emendas dos orçamentos mais recentes primeiro; as do ano atual e do anterior são relidas a
// cada `renovarDias`. Sem chave, não faz nada (o site mostra só o que já estiver no cache).
// ---------------------------------------------------------------------------------------------
export const URL_API_PORTAL = 'https://api.portaldatransparencia.gov.br/api-de-dados'
const VERSAO_DOCUMENTOS = 1
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const digitos = (s) => String(s || '').replace(/\D/g, '')
const numero = (v) => (typeof v === 'number' ? v : Number(String(v || '0').replace(/\./g, '').replace(',', '.')) || 0)

/** Cliente da API com pausa entre chamadas (limite de requisições por minuto) e nova tentativa em 429. */
// http(url, cabeçalhos, timeoutMs) -> { status, json() }; padrão: fetch (Node 18+)
const httpFetch = async (url, headers, timeoutMs) => {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try { const r = await fetch(url, { signal: ctl.signal, headers }); return { status: r.status, json: () => r.json() } } finally { clearTimeout(timer) }
}
export const clienteApiPortal = ({ chave, intervaloMs = 750, timeoutMs = 60000, http = httpFetch }) => {
  let ultimo = 0
  return async (caminho) => {
    for (let t = 0; t < 4; t++) {
      const espera = ultimo + intervaloMs - Date.now()
      if (espera > 0) await dormir(espera)
      ultimo = Date.now()
      try {
        const r = await http(`${URL_API_PORTAL}${caminho}`, { 'chave-api-dados': chave, Accept: 'application/json', 'User-Agent': 'parlamentares (gerador de dados estaticos; github.com/mashiro11)' }, timeoutMs)
        if (r.status === 401 || r.status === 403) throw Object.assign(new Error(`chave da API recusada (HTTP ${r.status})`), { fatal: true })
        if (r.status === 429 || r.status >= 500) { await dormir(429 === r.status ? 60000 : 5000 * (t + 1)); continue }
        if (r.status === 404) return null
        if (r.status < 200 || r.status >= 300) throw new Error(`HTTP ${r.status} em ${caminho}`)
        return await r.json()
      } catch (e) {
        if (e.fatal || t === 3) throw e
        await dormir(3000 * (t + 1))
      }
    }
    return null
  }
}

/** Lê um cache anterior (Buffer .json.gz) ou começa um novo. */
export const lerCacheDocumentos = (buf) => {
  try {
    const c = JSON.parse(zlib.gunzipSync(buf).toString('utf8'))
    if (c && c.versao === VERSAO_DOCUMENTOS && c.emendas) return c
  } catch (e) { /* sem cache */ }
  return { versao: VERSAO_DOCUMENTOS, emendas: {} }
}

/**
 * Busca documentos das emendas `codigos` (códigos de emenda) que faltam no cache, até `prazo` (Date.now()).
 * Devolve { cache, buscadas, pendentes, erro }.
 */
export async function buscarDocumentosEmendas({ api, cache, codigos, prazo, agora = new Date().toISOString(), renovarDias = 30, log = console.log }) {
  const anoAtual = Number(agora.slice(0, 4))
  const precisa = (cod) => {
    const x = cache.emendas[cod]
    if (!x) return true
    const ano = Number(cod.slice(0, 4))
    return ano >= anoAtual - 1 && (Date.parse(agora) - Date.parse(x.em)) / 864e5 >= renovarDias
  }
  const fila = [...new Set(codigos)].filter(precisa).sort((a, b) => b.slice(0, 4) - a.slice(0, 4) || (cache.emendas[a] ? 1 : 0) - (cache.emendas[b] ? 1 : 0))
  let buscadas = 0
  let erro = null
  for (const cod of fila) {
    if (Date.now() > prazo) break
    try {
      const docs = []
      for (let pagina = 1; pagina <= 20; pagina++) {
        const lista = await api(`/emendas/documentos/${cod}?pagina=${pagina}`)
        if (!Array.isArray(lista) || !lista.length) break
        for (const d of lista) {
          if (!/empenho/i.test(d.fase || '') || !d.codigoDocumento) continue
          const det = await api(`/despesas/documentos/${encodeURIComponent(d.codigoDocumento)}`)
          if (!det) continue
          docs.push([
            d.codigoDocumento,
            det.data || d.data || '',
            digitos(det.codigoFavorecido),
            det.nomeFavorecido || '',
            det.localizadorGasto || d.localizadorGasto || '',
            numero(det.valor),
            String(det.observacao || '').replace(/\s+/g, ' ').trim().slice(0, 600),
          ])
        }
        if (lista.length < 15) break
      }
      cache.emendas[cod] = { em: agora, docs }
      buscadas += 1
      if (buscadas % 50 === 0) log(`  documentos: ${buscadas} emendas`)
    } catch (e) {
      erro = e.message
      if (e.fatal) break
    }
  }
  const pendentes = fila.filter(precisa).length
  log(`Documentos das emendas: ${buscadas} emendas lidas na API; ${pendentes} ainda pendentes; ${Object.keys(cache.emendas).length} no cache.`)
  return { cache, buscadas, pendentes, erro }
}

/** Códigos de emenda com pagamento a empresas, dos autores dados (e os anos). */
export const emendasComEmpresa = (agregado, autores) => autores.flatMap((cod) => Object.values((agregado.autores[cod] || {}).anos || {}).flatMap((a) => a.empEm || []))

/**
 * Documentos de uma pessoa, por ano e por CNPJ de empresa: { <ano>: { <cnpj>: { d: { <destino>: valor }, o: [descrições] } } }.
 * Só as empresas que aparecem na lista da pessoa (ent) naquele ano.
 */
export const documentosDaPessoa = (cache, agregado, autores, resumo) => {
  const out = {}
  for (const cod of autores) {
    for (const [ano, a] of Object.entries((agregado.autores[cod] || {}).anos || {})) {
      const empresas = new Set(Object.keys(((resumo.anos[ano] || {}).ent) || {}).map(digitos))
      for (const em of a.empEm || []) {
        const x = cache.emendas[em]
        if (!x) continue
        for (const [, , cnpj, , local, valor, obs] of x.docs) {
          if (!empresas.has(cnpj)) continue
          const y = ((out[ano] = out[ano] || {})[cnpj] = out[ano][cnpj] || { d: {}, o: [] })
          const dest = local || 'sem localização'
          y.d[dest] = Math.round(((y.d[dest] || 0) + valor) * 100) / 100
          if (obs && y.o.length < 3 && !y.o.includes(obs)) y.o.push(obs)
        }
      }
    }
  }
  return out
}
