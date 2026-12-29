// Leitor de CSV dos arquivos da Transparência do Senado.
//
// Os arquivos da cota (CEAPS) vêm em Windows-1252, separados por ";", com todos os campos
// entre aspas e, às vezes, quebras de linha dentro do campo DETALHAMENTO. A primeira linha
// é a data da última atualização ("ULTIMA ATUALIZACAO";"21/12/2026 02:03").

/** Decodifica os bytes: UTF-8 quando válido, senão Windows-1252. */
export const decodificar = (buffer) => {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/**
 * Divide o texto em linhas de campos, respeitando aspas ("" = aspas literal).
 * Tolera aspas soltas dentro de um campo (o CSV de 2025 tem "Raul"s Adm de Eventos"): uma aspa
 * só fecha o campo quando vem antes do separador, de uma quebra de linha ou do fim do texto;
 * caso contrário é mantida como caractere. Sem isso, o resto do arquivo se perde.
 */
export const lerCSV = (texto, sep = ';') => {
  const linhas = []
  let campo = ''
  let linha = []
  let aspas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (aspas) {
      if (c === '"') {
        const prox = texto[i + 1]
        if (prox === '"') {
          campo += '"'
          i++
        } else if (prox === undefined || prox === sep || prox === '\n' || prox === '\r') aspas = false
        else campo += '"' // aspa solta no meio do campo
      } else campo += c
    } else if (c === '"') {
      aspas = true
    } else if (c === sep) {
      linha.push(campo)
      campo = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      linha.push(campo)
      linhas.push(linha)
      linha = []
      campo = ''
    } else campo += c
  }
  if (campo !== '' || linha.length) {
    linha.push(campo)
    linhas.push(linha)
  }
  return linhas.filter((l) => !(l.length === 1 && l[0] === ''))
}

/**
 * CSV com cabeçalho -> lista de objetos. Pula linhas antes do cabeçalho (procura a linha
 * que contém `colunaObrigatoria`) e devolve também essas linhas iniciais.
 */
export const lerTabela = (texto, colunaObrigatoria, sep = ';') => {
  const linhas = lerCSV(texto, sep)
  const iCab = linhas.findIndex((l) => l.includes(colunaObrigatoria))
  if (iCab < 0) return { preambulo: linhas.slice(0, 3), registros: [] }
  const cab = linhas[iCab].map((c) => c.trim())
  const registros = linhas.slice(iCab + 1).map((l) => Object.fromEntries(cab.map((c, i) => [c, l[i] ?? ''])))
  return { preambulo: linhas.slice(0, iCab), registros }
}
