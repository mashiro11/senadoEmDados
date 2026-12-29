// Monta um XLSX mínimo (ZIP sem compressão) para testar o leitor de planilhas.
const enc = new TextEncoder()
const u16 = (n) => [n & 255, (n >> 8) & 255]
const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]

export const zipSemCompressao = (arquivos) => {
  const partes = []
  const central = []
  let pos = 0
  for (const [nome, texto] of Object.entries(arquivos)) {
    const n = enc.encode(nome)
    const d = enc.encode(texto)
    const local = [...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0)]
    central.push([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos), ...n])
    partes.push(...local, ...n, ...d)
    pos += local.length + n.length + d.length
  }
  const cd = central.flat()
  const fim = [...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length), ...u32(cd.length), ...u32(pos), ...u16(0)]
  return new Uint8Array([...partes, ...cd, ...fim])
}

/** Planilha no formato da série mensal por estado da ANP (cabeçalho na linha 3). */
export const planilhaAnp = (linhas) => {
  const textos = []
  const idx = (t) => { let i = textos.indexOf(t); if (i < 0) { textos.push(t); i = textos.length - 1 } return i }
  const col = (i) => String.fromCharCode(65 + i)
  const celula = (v, r, c) => (typeof v === 'number' ? `<c r="${col(c)}${r}"><v>${v}</v></c>` : `<c r="${col(c)}${r}" t="s"><v>${idx(v)}</v></c>`)
  const todas = [['AGÊNCIA NACIONAL DO PETRÓLEO'], [], ['MÊS', 'PRODUTO', 'REGIÃO', 'ESTADO', 'NÚMERO DE POSTOS PESQUISADOS', 'UNIDADE DE MEDIDA', 'PREÇO MÉDIO REVENDA', 'DESVIO PADRÃO REVENDA', 'PREÇO MÍNIMO REVENDA', 'PREÇO MÁXIMO REVENDA'], ...linhas]
  const rows = todas.map((l, i) => `<row r="${i + 1}">${l.map((v, c) => celula(v, i + 1, c)).join('')}</row>`).join('')
  return zipSemCompressao({
    'xl/workbook.xml': '<workbook><sheets><sheet name="ESTADOS - DESDE JANEIRO DE 2013" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
    'xl/sharedStrings.xml': `<sst>${textos.map((t) => `<si><t>${t.replace(/&/g, '&amp;')}</t></si>`).join('')}</sst>`,
  })
}
