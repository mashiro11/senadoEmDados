// Leitor mínimo de planilhas XLSX (sem dependências), para a série de preços da ANP.
// Funciona no Node (>= 18) e no navegador: usa DecompressionStream('deflate-raw') para abrir o ZIP
// e lê o XML das planilhas com expressões regulares (só valores; sem fórmulas nem estilos).

const u16 = (b, i) => b[i] | (b[i + 1] << 8)
const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0

async function inflar(bytes) {
  const ds = new DecompressionStream('deflate-raw')
  const resposta = new Response(new Blob([bytes]).stream().pipeThrough(ds))
  return new Uint8Array(await resposta.arrayBuffer())
}

/** Arquivos de um ZIP: Map(nome -> função assíncrona que devolve o texto). */
export function abrirZip(buffer) {
  const b = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  // fim do diretório central
  let fim = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { fim = i; break }
  if (fim < 0) throw new Error('arquivo XLSX inválido (ZIP sem diretório central)')
  const total = u16(b, fim + 10)
  let p = u32(b, fim + 16)
  const arquivos = new Map()
  const dec = new TextDecoder('utf-8')
  for (let k = 0; k < total; k++) {
    if (u32(b, p) !== 0x02014b50) break
    const metodo = u16(b, p + 10)
    const tamComp = u32(b, p + 20)
    const nLen = u16(b, p + 28), xLen = u16(b, p + 30), cLen = u16(b, p + 32)
    const local = u32(b, p + 42)
    const nome = dec.decode(b.subarray(p + 46, p + 46 + nLen))
    arquivos.set(nome, async () => {
      const ini = local + 30 + u16(b, local + 26) + u16(b, local + 28)
      const dados = b.subarray(ini, ini + tamComp)
      return dec.decode(metodo === 0 ? dados : await inflar(dados))
    })
    p += 46 + nLen + xLen + cLen
  }
  return arquivos
}

const entidades = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&')

/** "AB12" -> 27 (índice da coluna, a partir de 0) */
const coluna = (ref) => {
  let n = 0
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

/**
 * Lê as planilhas de um XLSX: [{ nome, linhas: [[valor, ...], ...] }]. Números viram Number;
 * datas ficam como número de série do Excel (ver dataDoExcel).
 */
export async function lerXlsx(buffer) {
  const zip = abrirZip(buffer)
  const ler = async (nome) => (zip.has(nome) ? zip.get(nome)() : '')
  const compartilhadas = []
  for (const si of (await ler('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    compartilhadas.push(entidades([...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')))
  }
  const livro = await ler('xl/workbook.xml')
  const rels = await ler('xl/_rels/workbook.xml.rels')
  const alvo = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [
    (/Id="([^"]+)"/.exec(m[0]) || [])[1], (/Target="([^"]+)"/.exec(m[0]) || [])[1],
  ]))
  const planilhas = []
  for (const m of livro.matchAll(/<sheet\b[^>]*>/g)) {
    const nome = entidades((/name="([^"]*)"/.exec(m[0]) || [])[1] || '')
    const rid = (/r:id="([^"]+)"/.exec(m[0]) || [])[1]
    const caminho = 'xl/' + String(alvo.get(rid) || '').replace(/^\/?xl\//, '').replace(/^\//, '')
    const xml = await ler(caminho)
    const linhas = []
    for (const lin of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const linha = []
      for (const c of lin[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = (/r="([A-Z]+\d+)"/.exec(c[1]) || [])[1]
        const tipo = (/t="([^"]+)"/.exec(c[1]) || [])[1]
        const corpo = c[2] || ''
        const v = (/<v>([\s\S]*?)<\/v>/.exec(corpo) || [])[1]
        let valor = null
        if (tipo === 's') valor = compartilhadas[Number(v)] ?? ''
        else if (tipo === 'inlineStr') valor = entidades([...corpo.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''))
        else if (tipo === 'str' || tipo === 'e') valor = v != null ? entidades(v) : null
        else if (tipo === 'b') valor = v === '1'
        else if (v != null && v !== '') valor = Number(v)
        linha[ref ? coluna(ref) : linha.length] = valor
      }
      linhas.push(linha)
    }
    planilhas.push({ nome, linhas })
  }
  return planilhas
}

/** Número de série de data do Excel -> "AAAA-MM-DD" */
export const dataDoExcel = (n) => new Date(Math.round((Number(n) - 25569) * 86400000)).toISOString().slice(0, 10)
