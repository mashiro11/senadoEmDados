#!/usr/bin/env node
/*
 * Gera a semente das eleições (eleicoes-semente.json.gz) e os mapas municipais (public/mapas/<UF>.json)
 * a partir dos arquivos do TSE e das malhas do IBGE. Rodar só quando houver eleição nova (a cada 4 anos).
 * O MESMO arquivo está no posicionamento-parlamentares (scripts/dados-estaticos/tse-semente.mjs) e no
 * senadoEmDados (scripts/dados/tse-semente.mjs).
 *
 *   node tse-semente.mjs --saida <arquivo.json.gz> [--zips <pasta>] [--anos 1994,...,2026]
 *                        [--nomes <indice.json>,...] [--mapas <pasta>]
 *
 * --zips: pasta com votacao_candidato_munzona_<ano>.zip já baixados; sem ela, lê cada zip direto do TSE
 *         por partes (HTTP Range: só os arquivos por estado, sem o BRASIL.csv, que tem 4 GB).
 * --nomes: índices dos sites (indice.json): candidatos com nome igual ao de um parlamentar ficam com o
 *          detalhe por município mesmo sem terem sido eleitos (suplentes que assumiram).
 * --mapas: grava os mapas municipais de cada estado (malha "intermediaria" do IBGE em caminhos SVG).
 */
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { Readable } from 'stream'

// Iguais aos de src/(analises/)eleicoes.js (o script não depende do app)
const TITULOS = /^(DR|DRA|DOUTOR|DOUTORA|PR|PASTOR|PASTORA|PROF|PROFESSOR|PROFESSORA|DELEGADO|DELEGADA|CAPITAO|CORONEL|GENERAL|SARGENTO|CABO|MISSIONARIO|SUBTENENTE|TENENTE|COMANDANTE|MAJOR|PADRE|IRMAO|IRMA|DEP|DEPUTADO|DEPUTADA|SEN|SENADOR|SENADORA)\s+/
const normNome = (s) => String(s || '').replace(/\s*\(.*$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase().replace(/[.,'`´-]/g, ' ').replace(/\s+/g, ' ').trim().replace(TITULOS, '')
const urlVotacaoTse = (ano) => `https://cdn.tse.jus.br/estatistica/sead/odsele/votacao_candidato_munzona/votacao_candidato_munzona_${ano}.zip`

const ANOS = [1994, 1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026]
const UFS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ')
const UA = { 'User-Agent': 'parlamentares (gerador de dados estaticos; github.com/mashiro11)' }

const u16 = (b, i) => b[i] | (b[i + 1] << 8)
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0

/** Leitor de zip por partes: ler(início, fim) -> Buffer. Devolve [{ nome, metodo, comp, local }]. */
async function diretorio(ler, tamanho) {
  const base = Math.max(0, tamanho - 70000)
  const b = await ler(base, tamanho - 1)
  let fim = -1
  for (let i = b.length - 22; i >= 0; i--) if (u32(b, i) === 0x06054b50) { fim = i; break }
  if (fim < 0) throw new Error('zip sem diretório central')
  const total = u16(b, fim + 10)
  let p = u32(b, fim + 16) - base
  const out = []
  for (let k = 0; k < total; k++) {
    const nLen = u16(b, p + 28), x = u16(b, p + 30), c = u16(b, p + 32)
    out.push({ nome: b.subarray(p + 46, p + 46 + nLen).toString('latin1'), metodo: u16(b, p + 10), comp: u32(b, p + 20), local: u32(b, p + 42) })
    p += 46 + nLen + x + c
  }
  return out
}

async function* linhasDaEntrada(ler, e) {
  const h = await ler(e.local, e.local + 29)
  const ini = e.local + 30 + u16(h, 26) + u16(h, 28)
  const dados = await ler(ini, ini + e.comp - 1)
  const fluxo = e.metodo === 8 ? Readable.from([dados]).pipe(zlib.createInflateRaw()) : Readable.from([dados])
  let resto = ''
  for await (const pedaco of fluxo) {
    const partes = (resto + pedaco.toString('latin1')).split('\n')
    resto = partes.pop()
    yield* partes
  }
  if (resto) yield resto
}

/** Agrega um ano: deputado federal e senador, por candidato e município. */
export async function agregarAno({ ler, tamanho, nomes = new Set(), suplentes = 3, log = console.log }) {
  const ents = (await diretorio(ler, tamanho)).filter((e) => /_[A-Z]{2}\.(csv|txt)$/i.test(e.nome) && !/_BR\./i.test(e.nome))
  const cands = {}
  const tot = { dep: {}, sen: {} }
  const munNomes = {}
  for (const e of ents) {
    let ix = null
    const campo = (c, k) => { const v = c[ix[k]]; return v == null ? '' : v.replace(/^"|"$/g, '') }
    for await (const bruta of linhasDaEntrada(ler, e)) {
      const linha = bruta.replace(/\r$/, '')
      if (!ix) { ix = {}; linha.split(';').forEach((n, i) => { ix[n.replace(/^"|"$/g, '')] = i }); continue }
      if (!/eputado Federal|EPUTADO FEDERAL|enador|ENADOR/.test(linha)) continue
      const c = linha.split(';')
      const ds = campo(c, 'DS_CARGO').toUpperCase()
      const cargo = ds === 'DEPUTADO FEDERAL' ? 'dep' : ds === 'SENADOR' ? 'sen' : null
      if (!cargo) continue
      const uf = campo(c, 'SG_UF')
      const sq = `${uf}|${cargo}|${campo(c, 'SQ_CANDIDATO')}` // nos anos antigos o sequencial só é único no estado
      const cd = campo(c, 'CD_MUNICIPIO')
      const v = Number(campo(c, 'QT_VOTOS_NOMINAIS')) || Number(campo(c, 'QT_VOTOS_NOMINAIS_VALIDOS')) || 0 // 1998 só preenche a coluna de válidos
      const vv = ix.QT_VOTOS_NOMINAIS_VALIDOS != null ? (Number(campo(c, 'QT_VOTOS_NOMINAIS_VALIDOS')) || 0) : v
      let k = cands[sq]
      if (!k) {
        k = cands[sq] = {
          cargo, uf, nr: campo(c, 'NR_CANDIDATO'), urna: campo(c, 'NM_URNA_CANDIDATO'), nome: campo(c, 'NM_CANDIDATO'), partido: campo(c, 'SG_PARTIDO'),
          colig: campo(c, 'SQ_COLIGACAO') || campo(c, 'SG_PARTIDO'), comp: campo(c, 'DS_COMPOSICAO_COLIGACAO') || campo(c, 'DS_COMPOSICAO_FEDERACAO'), sit: '', v: 0, mun: {},
        }
      }
      const sit = campo(c, 'DS_SIT_TOT_TURNO')
      if (sit && !/^#N/.test(sit)) k.sit = sit
      k.v += v
      if (v) k.mun[cd] = (k.mun[cd] || 0) + v
      const t = tot[cargo][uf] || (tot[cargo][uf] = { v: 0, mun: {} })
      t.v += vv
      t.mun[cd] = (t.mun[cd] || 0) + vv
      if (!munNomes[cd]) munNomes[cd] = [campo(c, 'NM_MUNICIPIO'), uf]
    }
    log(`  ${e.nome}`)
  }
  for (const k of Object.values(cands)) {
    const t = tot[k.cargo][k.uf]
    const top = t.top || (t.top = {})
    for (const [cd, v] of Object.entries(k.mun)) if (!top[cd] || v > top[cd][1]) top[cd] = [k.urna, v, k.partido]
  }
  const grupos = {}
  for (const [sq, k] of Object.entries(cands)) (grupos[k.cargo + k.uf] = grupos[k.cargo + k.uf] || []).push([sq, k])
  const manter = new Set()
  for (const lista of Object.values(grupos)) {
    lista.sort((a, b) => b[1].v - a[1].v)
    const t = tot[lista[0][1].cargo][lista[0][1].uf]
    t.n = lista.filter((x) => x[1].v > 0).length
    t.eleitos = 0
    const porColig = {}
    lista.forEach(([sq, k], i) => {
      k.pos = i + 1
      if (/^ELEITO|^M[ÉE]DIA$/i.test(k.sit)) { t.eleitos++; manter.add(sq) }
      if (k.cargo === 'dep' && /SUPLENTE/i.test(k.sit)) { porColig[k.colig] = (porColig[k.colig] || 0) + 1; if (porColig[k.colig] <= suplentes) manter.add(sq) }
      if (nomes.has(normNome(k.urna)) || nomes.has(normNome(k.nome))) manter.add(sq)
    })
  }
  const cand = [...manter].map((sq) => { const k = cands[sq]; return [sq, k.cargo, k.uf, k.nr, k.urna, k.nome, k.partido, k.sit, k.comp, k.v, k.pos, k.mun] })
  return { cand, tot, munNomes }
}

// ---------------------------------------------------------------------------------------------
// Municípios: código TSE -> IBGE pelo nome dentro do estado (sem acentos; aproximação para grafias diferentes)
// ---------------------------------------------------------------------------------------------
const chaveMun = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').replace(/\b(D|DE|DA|DO|DAS|DOS)\b/g, ' ').replace(/\s+/g, '').trim()
const distancia = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
/** Grafias que mudaram (nome no TSE -> nome no IBGE), por estado. */
export const RENOMEADOS = {
  'SP|EMBU': 'EMBU DAS ARTES', 'SP|MOJI MIRIM': 'MOGI MIRIM', 'RJ|PARATI': 'PARATY', 'RJ|TRAJANO DE MORAIS': 'TRAJANO DE MORAES',
  'PB|SAO DOMINGOS DE POMBAL': 'SAO DOMINGOS', 'PB|CAMPO DE SANTANA': 'TACIMA', 'PE|ITAMARACA': 'ILHA DE ITAMARACA', 'RN|AUGUSTO SEVERO': 'CAMPO GRANDE',
  'RN|BOA SAUDE': 'JANUARIO CICCO', 'TO|SAO VALERIO DA NATIVIDADE': 'SAO VALERIO', 'MG|SAO THOME DAS LETRAS': 'SAO TOME DAS LETRAS', 'MG|DONA EUSEBIA': 'DONA EUZEBIA',
  'MT|POXOREO': 'POXOREU', 'BA|SANTA TERESINHA': 'SANTA TEREZINHA', 'SE|AMPARO DE SAO FRANCISCO': 'AMPARO DO SAO FRANCISCO', 'PA|ELDORADO DOS CARAJAS': 'ELDORADO DO CARAJAS',
  'RR|SAO LUIZ': 'SAO LUIZ DO ANAUA', 'GO|BOM JESUS': 'BOM JESUS DE GOIAS', 'MA|GOVERNADOR EDISON LOBAO': 'RIBEIRAOZINHO DO MARANHAO',
}
export function ligarMunicipios(munTse, ibge) {
  const porUf = {}
  for (const m of ibge) (porUf[m.uf] = porUf[m.uf] || []).push({ ...m, k: chaveMun(m.nome) })
  const out = {}
  const falhas = []
  for (const [cd, [nome, uf]] of Object.entries(munTse)) {
    const lista = porUf[uf] || []
    const ren = RENOMEADOS[`${uf}|${String(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()}`]
    const k = chaveMun(ren || nome)
    let m = lista.find((x) => x.k === k)
    if (!m) {
      const cands = lista.map((x) => [x, distancia(x.k, k)]).sort((a, b) => a[1] - b[1])
      if (cands.length && cands[0][1] <= Math.max(1, Math.floor(k.length / 6)) && (cands.length < 2 || cands[1][1] > cands[0][1])) m = cands[0][0]
    }
    out[cd] = [m ? m.nome : titulo(nome), uf, m ? m.id : null]
    if (!m) falhas.push(`${uf} ${nome}`)
  }
  return { municipios: out, falhas }
}
const titulo = (s) => String(s || '').toLowerCase().replace(/(^|[\s(/-])([a-zà-ÿ])/g, (x, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (x) => x.toLowerCase())

// ---------------------------------------------------------------------------------------------
// Mapas: malha do IBGE (GeoJSON) -> caminhos SVG com coordenadas inteiras numa largura de 1000
// ---------------------------------------------------------------------------------------------
export function montarMapa(uf, geo, largura = 1000) {
  const aneis = (g) => (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat())
  let x0 = 180, x1 = -180, y0 = 90, y1 = -90
  for (const f of geo.features) for (const a of aneis(f.geometry)) for (const [x, y] of a) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180)
  const esc = largura / Math.max((x1 - x0) * k, y1 - y0)
  const P = ([x, y]) => [Math.round((x - x0) * k * esc), Math.round((y1 - y) * esc)]
  const m = {}
  for (const f of geo.features) {
    let d = ''
    let sx = 0, sy = 0, n = 0
    for (const a of aneis(f.geometry)) {
      let [px, py] = P(a[0])
      d += `M${px} ${py}`
      for (let i = 1; i < a.length; i++) {
        const [qx, qy] = P(a[i])
        if (qx === px && qy === py) continue
        d += `l${qx - px} ${qy - py}`.replace(/ -/g, '-')
        sx += qx; sy += qy; n++
        px = qx; py = qy
      }
      d += 'z'
    }
    m[f.properties.codarea] = [d, n ? Math.round(sx / n) : 0, n ? Math.round(sy / n) : 0]
  }
  return { uf, w: Math.ceil((x1 - x0) * k * esc), h: Math.ceil((y1 - y0) * esc), m }
}

// ---------------------------------------------------------------------------------------------
async function main() {
  const a = { anos: ANOS }
  const argv = process.argv.slice(2)
  for (let i = 0; i < argv.length; i++) {
    const v = () => argv[++i]
    if (argv[i] === '--saida') a.saida = v()
    else if (argv[i] === '--zips') a.zips = v()
    else if (argv[i] === '--anos') a.anos = v().split(',').map(Number)
    else if (argv[i] === '--nomes') a.nomes = v().split(',')
    else if (argv[i] === '--mapas') a.mapas = v()
    else throw new Error(`opção desconhecida: ${argv[i]}`)
  }
  if (!a.saida && !a.mapas) throw new Error('informe --saida e/ou --mapas')
  const nomes = new Set()
  for (const arq of a.nomes || []) {
    const ind = JSON.parse(fs.readFileSync(arq, 'utf8'))
    for (const d of ind.deputados || []) nomes.add(normNome(d.nome))
    for (const s of ind.senadores || []) { nomes.add(normNome(s.n)); if (s.nc) nomes.add(normNome(s.nc)) }
  }
  if (a.saida) {
    const anos = {}
    const munTse = {}
    for (const ano of a.anos) {
      let ler, tamanho
      const local = a.zips && path.join(a.zips, `votacao_candidato_munzona_${ano}.zip`)
      if (local && fs.existsSync(local)) {
        const fd = fs.openSync(local, 'r')
        tamanho = fs.fstatSync(fd).size
        ler = async (i, f) => { const b = Buffer.alloc(f - i + 1); fs.readSync(fd, b, 0, b.length, i); return b }
      } else {
        const url = urlVotacaoTse(ano)
        tamanho = Number((await fetch(url, { method: 'HEAD', headers: UA })).headers.get('content-length'))
        ler = async (i, f) => Buffer.from(await (await fetch(url, { headers: { ...UA, Range: `bytes=${i}-${f}` } })).arrayBuffer())
      }
      console.log(`Eleição de ${ano}`)
      const r = await agregarAno({ ler, tamanho, nomes, suplentes: ano === Math.max(...a.anos) ? 6 : 3 })
      Object.assign(munTse, r.munNomes)
      anos[ano] = { tot: r.tot, cand: r.cand }
    }
    const ibge = (await (await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado', { headers: UA })).json())
      .map((m) => ({ id: m['municipio-id'], nome: m['municipio-nome'], uf: m['UF-sigla'] }))
    const { municipios, falhas } = ligarMunicipios(munTse, ibge)
    if (falhas.length) console.log(`Municípios sem código IBGE (${falhas.length}): ${falhas.join('; ')}`)
    const semente = { geradoEm: new Date().toISOString(), fonte: 'TSE — Portal de Dados Abertos, votação nominal por município e zona', municipios, anos }
    fs.writeFileSync(a.saida, zlib.gzipSync(Buffer.from(JSON.stringify(semente)), { level: 9 }))
    console.log(`Semente: ${a.saida}`)
  }
  if (a.mapas) {
    fs.mkdirSync(a.mapas, { recursive: true })
    for (const uf of UFS) {
      const geo = await (await fetch(`https://servicodados.ibge.gov.br/api/v3/malhas/estados/${uf}?formato=application/vnd.geo+json&intrarregiao=municipio&qualidade=intermediaria`, { headers: UA })).json()
      fs.writeFileSync(path.join(a.mapas, `${uf}.json`), JSON.stringify(montarMapa(uf, geo)))
      console.log(`  mapa ${uf}`)
    }
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) main().catch((e) => { console.error(e); process.exit(1) })
