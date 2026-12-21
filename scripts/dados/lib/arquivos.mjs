// Leitura e gravação de arquivos (só no gerador, em Node).
import fs from 'node:fs'
import path from 'node:path'

export const garantirPasta = (p) => fs.mkdirSync(p, { recursive: true })

export const escreverJSON = (arquivo, dados) => {
  garantirPasta(path.dirname(arquivo))
  const texto = JSON.stringify(dados)
  fs.writeFileSync(arquivo, texto)
  return Buffer.byteLength(texto)
}

export const lerJSON = (arquivo, padrao = null) => {
  try {
    return JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  } catch {
    return padrao
  }
}

