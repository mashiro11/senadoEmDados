// Locação de veículos com a cota: identifica as notas de aluguel de veículo, agrupa por veículo
// e escolhe o modelo correspondente na Tabela FIPE. Lógica pura (sem React e sem rede), usada
// pela aba "Veículos" dos detalhes e pelos testes.

/** Maiúsculas sem acentos e com espaços simples. */
export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

const RE_VEICULO = /\b(LOCACAO|ALUGUEL|LOCAR)\b.{0,25}\b(VEICULO|AUTOMOVEL|CARRO|CAMINHONETE|CAMIONETE|UTILITARIO)S?\b|\bVEICULO\b.{0,5}\bMODELO\b|^\s*MODELO\b/
const RE_LOCADORA = /\b(LOCADORA|LOCACOES|LOCACAO|LOCADORES|RENT A CAR|RENT-A-CAR|LOCALIZA|MOVIDA|UNIDAS|LOCAVEL|LOCAMERICA)\b/
const RE_OUTRO_GASTO = /COMBUST|ABASTEC|GASOLINA|ETANOL|OLEO DIESEL|LAVAGEM|PEDAGIO|ESTACIONAMENTO|HOSPEDAGEM|PASSAGE|MOTORISTA/

/**
 * Nota de locação de veículo? (categoria de locomoção; detalhamento que fala em locar um veículo,
 * ou nota de uma locadora sem detalhamento).
 */
export const ehLocacaoDeVeiculo = (linha, nomeCategoria) => {
  if (!/^Locomo/i.test(nomeCategoria || '')) return false
  const det = normalizar(linha.det)
  if (det) return RE_VEICULO.test(det) && !(RE_OUTRO_GASTO.test(det) && !/LOCACAO|ALUGUEL/.test(det))
  return RE_LOCADORA.test(normalizar(linha.forn && linha.forn[0]))
}

// Marcas: nome nas notas (e modelos que a identificam) -> nome da marca na FIPE
export const MARCAS = [
  { chave: 'TOYOTA', fipe: /^TOYOTA$/i, modelos: ['HILUX', 'SW4', 'COROLLA', 'ETIOS', 'YARIS', 'RAV4', 'PRADO', 'LAND CRUISER', 'BANDEIRANTE'] },
  { chave: 'MITSUBISHI', fipe: /^MITSUBISHI$/i, modelos: ['PAJERO', 'L200', 'TRITON', 'OUTLANDER', 'ASX', 'ECLIPSE CROSS', 'LANCER'] },
  { chave: 'CHEVROLET', fipe: /CHEVROLET/i, aliases: ['GM', 'CHEV'], modelos: ['S10', 'TRAILBLAZER', 'SPIN', 'ONIX', 'PRISMA', 'CRUZE', 'TRACKER', 'EQUINOX', 'MONTANA', 'COBALT', 'CAPTIVA', 'BLAZER', 'SILVERADO'] },
  { chave: 'VOLKSWAGEN', fipe: /VOLKSWAGEN/i, aliases: ['VW', 'VOLKS'], modelos: ['AMAROK', 'GOL', 'VOYAGE', 'POLO', 'VIRTUS', 'JETTA', 'TIGUAN', 'T-CROSS', 'TAOS', 'NIVUS', 'SAVEIRO', 'FOX', 'PASSAT'] },
  { chave: 'FIAT', fipe: /^FIAT$/i, modelos: ['TORO', 'STRADA', 'ARGO', 'CRONOS', 'MOBI', 'PALIO', 'SIENA', 'UNO', 'FIORINO', 'DOBLO', 'FREEMONT', 'PULSE', 'FASTBACK', 'TITANO'] },
  { chave: 'FORD', fipe: /^FORD$/i, modelos: ['RANGER', 'ECOSPORT', 'FUSION', 'FOCUS', 'FIESTA', 'KA', 'EDGE', 'TERRITORY', 'BRONCO', 'MAVERICK', 'F-250'] },
  { chave: 'JEEP', fipe: /^JEEP$/i, modelos: ['COMPASS', 'COMMANDER', 'RENEGADE', 'GRAND CHEROKEE', 'CHEROKEE', 'WRANGLER'] },
  { chave: 'NISSAN', fipe: /^NISSAN$/i, modelos: ['FRONTIER', 'KICKS', 'VERSA', 'SENTRA', 'MARCH', 'X-TRAIL', 'LIVINA'] },
  { chave: 'HYUNDAI', fipe: /^HYUNDAI$/i, modelos: ['HB20', 'CRETA', 'TUCSON', 'SANTA FE', 'IX35', 'AZERA', 'ELANTRA', 'HR'] },
  { chave: 'HONDA', fipe: /^HONDA$/i, modelos: ['CIVIC', 'CITY', 'FIT', 'HR-V', 'CR-V', 'WR-V', 'ACCORD'] },
  { chave: 'RENAULT', fipe: /^RENAULT$/i, modelos: ['DUSTER', 'OROCH', 'SANDERO', 'LOGAN', 'KWID', 'CAPTUR', 'MASTER', 'FLUENCE'] },
  { chave: 'KIA', fipe: /^KIA/i, modelos: ['SORENTO', 'SPORTAGE', 'CERATO', 'CARNIVAL', 'SOUL', 'STONIC'] },
  { chave: 'PEUGEOT', fipe: /^PEUGEOT$/i, modelos: ['208', '2008', '3008', '308', '408', '5008'] },
  { chave: 'CITROEN', fipe: /^CITRO/i, modelos: ['C3', 'C4', 'AIRCROSS', 'JUMPER'] },
  { chave: 'RAM', fipe: /^RAM$/i, modelos: ['RAMPAGE', '1500', '2500', '3500'] },
  { chave: 'BYD', fipe: /^BYD$/i, modelos: ['SONG', 'DOLPHIN', 'SEAL', 'YUAN', 'TAN', 'HAN', 'SHARK'] },
  { chave: 'CHERY', fipe: /CHERY/i, aliases: ['CAOA'], modelos: ['TIGGO', 'ARRIZO'] },
  { chave: 'MERCEDES-BENZ', fipe: /MERCEDES/i, aliases: ['MERCEDES', 'M.BENZ', 'MBENZ', 'MB'], modelos: ['SPRINTER'] },
  { chave: 'LAND ROVER', fipe: /LAND ROVER/i, modelos: ['DISCOVERY', 'DEFENDER', 'EVOQUE', 'RANGE ROVER'] },
  { chave: 'BMW', fipe: /^BMW$/i, modelos: ['X1', 'X3', 'X5', 'X6', '320I'] },
  { chave: 'AUDI', fipe: /^AUDI$/i, modelos: ['Q3', 'Q5', 'Q7', 'A4', 'A6'] },
  { chave: 'VOLVO', fipe: /^VOLVO$/i, modelos: ['XC40', 'XC60', 'XC90'] },
]

const temPalavra = (texto, palavra) => new RegExp(`(^|[^A-Z0-9])${palavra.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}([^A-Z0-9]|$)`).test(texto)

/** Marca do veículo pelo texto (nome da marca ou de um modelo típico). */
export const marcaDoTexto = (texto) => {
  const t = normalizar(texto)
  return MARCAS.find((m) => [m.chave, ...(m.aliases || [])].some((n) => temPalavra(t, n)))
    || MARCAS.find((m) => m.modelos.some((n) => temPalavra(t, n)))
    || null
}

const FIM_DO_MODELO = /,|;|\(|\bANO\b|\bANO\d|\bMODELO\s*:?\s*\d{4}|\bFABRICACAO\b|\bDE PLACA\b|\bPLACAS?\b|\bRENAVA[MN]\b|\bCHASSI\b|\bCOR\b|\bNA COR\b|\bNO PERIODO\b|\bPERIODO\b|\bREFERENTE\b|\bCONFORME\b|\bCONTRATO\b|\bMES DE\b|\bDE \d{2}\/\d{2}/

/** Dados do veículo escritos no detalhamento da nota. */
// erros de grafia comuns nas notas
const GRAFIAS = [[/\bHILL?UX\b/g, 'HILUX'], [/\bMITSUBISH\b/g, 'MITSUBISHI'], [/\bMITSUBICHI\b/g, 'MITSUBISHI'], [/\bTOYOTTA\b/g, 'TOYOTA'],
  [/\bCHEVROLLET\b/g, 'CHEVROLET'], [/\bVOLKSVAGEN\b/g, 'VOLKSWAGEN'], [/\bTRAILBLAZZER\b/g, 'TRAILBLAZER'], [/\bCOROLA\b/g, 'COROLLA']]
const corrigir = (t) => GRAFIAS.reduce((x, [re, c]) => x.replace(re, c), t)

export const extrairVeiculo = (detalhamento) => {
  const t = corrigir(normalizar(detalhamento))
  if (!t) return { modelo: '', ano: null, placa: '', renavam: '', chassi: '', marca: null }
  // texto do modelo: depois de "veículo" (e de "modelo"), até o primeiro dado que não é o modelo
  let resto = ''
  const iVeic = t.search(/\b(VEICULO|AUTOMOVEL|CARRO|CAMINHONETE|CAMIONETE)S?\b/)
  if (iVeic >= 0) resto = t.slice(iVeic).replace(/^\S+\s*/, '')
  else if (/^\s*MODELO\b/.test(t)) resto = t
  resto = resto.replace(/^(DE\s+)?(MARCA\s*\/?\s*)?(MODELO\s*)?[:;\-]?\s*/, '').replace(/^(MARCA\s*\/?\s*MODELO|MODELO)\s*[:;\-]?\s*/, '')
  const fim = resto.search(FIM_DO_MODELO)
  let modelo = (fim >= 0 ? resto.slice(0, fim) : resto).replace(/^I\s*\//, '').replace(/\s*\/\s*/g, '/').replace(/[\s.:;\-]+$/, '').trim()
  if (modelo.length > 60) modelo = modelo.slice(0, 60).trim()
  if (/^(NO|DE|PARA|A SERVICO|PARA USO)\b/.test(modelo)) modelo = ''

  const anos = []
  for (const re of [/\bANO\s*\/?\s*MODELO\s*:?\s*(\d{4})\s*\/\s*(\d{4})/, /\b(\d{4})\s*\/\s*(\d{4})\b/, /\bMODELO\s*:?\s*(\d{4})\b/, /\bANO\s*(?:DO MODELO|MODELO|DE FABRICACAO|FAB\.?)?\s*:?\s*(\d{4})\b/]) {
    const m = re.exec(t)
    if (m) anos.push(Number(m[2] || m[1]))
  }
  const ano = anos.find((a) => a >= 1990 && a <= 2035) || null

  const pl = /\bPLACAS?\s*(?:N[O°º.]?\s*)?[:;\-]?\s*([A-Z]{3})\s*-?\s*(\d[A-Z0-9]\d{2})\b/.exec(t)
  const rv = /\bRENAVA[MN]\s*(?:N[O°º.]?\s*)?:?\s*(\d{9,11})\b/.exec(t)
  // chassi (17 caracteres); às vezes vem partido por um espaço ("MMBGUKS10 PH004421")
  const ch = /\bCHASSI\s*(?:N[O°º.]?\s*)?:?\s*([A-Z0-9]{17})(?![A-Z0-9])/.exec(t)
    || /\bCHASSI\s*(?:N[O°º.]?\s*)?:?\s*([A-Z0-9]{5,12}\s[A-Z0-9]{5,12})(?![A-Z0-9])/.exec(t)
  const chassi = ch ? ch[1].replace(/\s/g, '') : ''
  return {
    modelo,
    ano,
    placa: pl ? pl[1] + pl[2] : '',
    renavam: rv ? rv[1].replace(/^0+/, '') : '',
    chassi: chassi.length === 17 ? chassi : '',
    marca: marcaDoTexto(modelo || t),
  }
}

/** Assinatura do modelo: marca + as duas primeiras palavras do modelo (sem a marca) + ano. */
const palavrasDoModelo = (modelo, marca) => normalizar(modelo).split(/[^A-Z0-9]+/)
  .filter((p) => p && p !== 'I' && !(marca && [marca.chave, ...(marca.aliases || [])].includes(p)))
const assinatura = (v) => {
  const p = palavrasDoModelo(v.modelo, v.marca).slice(0, 2).join(' ')
  return p ? `${v.marca ? v.marca.chave : '?'}|${p}|${v.ano || ''}` : ''
}

/**
 * Agrupa as notas de locação por veículo. Notas que compartilham placa, Renavam ou chassi são do
 * mesmo veículo; as demais se juntam pelo fornecedor + modelo + ano; notas sem descrição do
 * veículo ficam num grupo "não descrito" por fornecedor.
 * Cada linha: { ano, mes, valor, det, forn: [nome, doc], data, cod, cat }.
 */
export const agruparVeiculos = (linhas) => {
  const notas = linhas.map((l, i) => ({ i, l, v: extrairVeiculo(l.det), doc: String((l.forn && l.forn[1]) || (l.forn && l.forn[0]) || '').replace(/\D/g, '') || normalizar(l.forn && l.forn[0]) }))
  // união por identificadores
  const pai = notas.map((n) => n.i)
  const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])))
  const unir = (a, b) => { const ra = raiz(a), rb = raiz(b); if (ra !== rb) pai[rb] = ra }
  const porId = new Map()
  for (const n of notas) {
    for (const id of [n.v.placa && `P${n.v.placa}`, n.v.renavam && `R${n.v.renavam}`, n.v.chassi && `C${n.v.chassi}`].filter(Boolean)) {
      if (porId.has(id)) unir(porId.get(id), n.i)
      else porId.set(id, n.i)
    }
  }
  // união por fornecedor + modelo + ano (o ano pode faltar numa nota: junta se o resto bate)
  const porAssinatura = new Map()
  for (const n of notas) {
    const a = assinatura(n.v)
    if (!a) continue
    const k = `${n.doc}|${a}`
    if (porAssinatura.has(k)) unir(porAssinatura.get(k), n.i)
    else porAssinatura.set(k, n.i)
  }
  for (const n of notas) {
    const a = assinatura(n.v)
    if (!a || n.v.ano) continue
    // sem ano: junta a um grupo do mesmo fornecedor e modelo que tenha ano, se houver um só
    const prefixo = `${n.doc}|${a}`
    const candidatos = [...porAssinatura.keys()].filter((k) => k.startsWith(prefixo) && k !== prefixo)
    if (candidatos.length === 1) unir(porAssinatura.get(candidatos[0]), n.i)
  }
  const semDescricao = (n) => !n.v.modelo && !n.v.placa && !n.v.renavam && !n.v.chassi
  const grupos = new Map()
  for (const n of notas) {
    const k = semDescricao(n) ? `sem|${n.doc}` : `g${raiz(n.i)}`
    if (!grupos.has(k)) grupos.set(k, [])
    grupos.get(k).push(n)
  }

  const maisComum = (lista) => {
    const m = new Map()
    for (const x of lista.filter(Boolean)) m.set(x, (m.get(x) || 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1] || String(b[0]).length - String(a[0]).length)[0]?.[0] || ''
  }
  return [...grupos.entries()].map(([chave, ns]) => {
    const vs = ns.map((n) => n.v)
    const modelo = maisComum(vs.map((v) => v.modelo))
    const ano = Number(maisComum(vs.map((v) => v.ano))) || null
    const notasOrdenadas = ns.map((n) => n.l).sort((a, b) => a.ano - b.ano || a.mes - b.mes || String(a.data).localeCompare(String(b.data)))
    const meses = new Set(notasOrdenadas.map((l) => `${l.ano}-${String(l.mes).padStart(2, '0')}`))
    const total = notasOrdenadas.reduce((a, l) => a + l.valor, 0)
    return {
      chave,
      descrito: !chave.startsWith('sem|'),
      modelo,
      ano,
      marca: (vs.find((v) => v.marca) || {}).marca || marcaDoTexto(modelo),
      placa: maisComum(vs.map((v) => v.placa)),
      renavam: maisComum(vs.map((v) => v.renavam)),
      chassi: maisComum(vs.map((v) => v.chassi)),
      fornecedores: [...new Map(notasOrdenadas.map((l) => [l.forn[1] || l.forn[0], l.forn])).values()],
      notas: notasOrdenadas,
      meses: meses.size,
      inicio: [...meses].sort()[0],
      fim: [...meses].sort().at(-1),
      total,
      mediaMensal: meses.size ? total / meses.size : 0,
    }
  }).sort((a, b) => b.total - a.total)
}

// ---------------------------------------------------------------------------------------------
// Tabela FIPE: escolha do modelo
// ---------------------------------------------------------------------------------------------

const palavrasFipe = (nome) => normalizar(nome).split(/[\s/(),]+/).map((p) => p.replace(/\.$/, '')).filter(Boolean)
// nomes de versão que aparecem colados nas notas (ex.: "SWSRXA4RD" no documento do veículo)
const expandir = (texto) => normalizar(texto).replace(/\bSW(SRX|SRV|SR|GRS|DIAMOND)\w*/g, 'SW4 $1')

/**
 * Ordena os modelos da marca na FIPE pela semelhança com o modelo da nota. Só entram modelos
 * que tenham a palavra principal do modelo (ex.: PAJERO, HILUX). [{ codigo, nome, pontos }]
 */
export const candidatosFipe = (modelo, marca, modelosFipe) => {
  const palavras = palavrasDoModelo(expandir(modelo), marca).filter((p) => !/^(AUT|AT|MT|MEC|FLEX|CD|CS)$/.test(p))
  if (!palavras.length) return []
  const principal = palavras[0]
  const diesel = /DIESEL|TDI|\bTD\b|TURBO DIESEL|\bD-?4D\b/.test(normalizar(modelo))
  return modelosFipe
    .map((m) => {
      const pf = palavrasFipe(m.nome)
      if (!pf.includes(principal)) return null
      const pontos = palavras.reduce((a, p) => a + (pf.includes(p) ? 1 : 0), 0) + (diesel && /DIES|TDI|\bTB\b|D-4D/.test(normalizar(m.nome)) ? 0.5 : 0)
      return { codigo: m.codigo, nome: m.nome, pontos, tamanho: pf.length }
    })
    .filter(Boolean)
    .sort((a, b) => b.pontos - a.pontos || a.tamanho - b.tamanho)
}

/** Código do ano na FIPE ("2023-3" = diesel) para o ano do modelo, preferindo o combustível citado. */
export const anoFipe = (anosFipe, ano, modelo) => {
  const doAno = anosFipe.filter((a) => String(a.codigo).startsWith(`${ano}-`))
  if (!doAno.length) return null
  const t = normalizar(modelo)
  const pref = /DIESEL|TDI|\bTD\b|D-?4D/.test(t) ? '-3' : /FLEX/.test(t) ? '-5' : /GASOLINA/.test(t) ? '-1' : '-3'
  return (doAno.find((a) => a.codigo.endsWith(pref)) || doAno[0]).codigo
}

/** "R$ 234.753,00" -> 234753 */
export const valorFipe = (texto) => Number(String(texto || '').replace(/[^\d,]/g, '').replace(',', '.')) || 0
