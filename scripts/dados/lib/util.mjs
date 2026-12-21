// Funções auxiliares do gerador de dados (sem dependências do Node: também usadas pelo site,
// que monta os mesmos dados no navegador quando consulta a API ao vivo).

/** A API do Senado converte XML em JSON: um item sozinho vem como objeto, vários como lista. */
export const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x])

/** Nome em maiúsculas, sem acentos e com espaços simples (para casar nomes entre fontes). */
export const normalizar = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export const slug = (s) => normalizar(s).toLowerCase().replace(/ /g, '-')

/** "SENADOR FULANO DE TAL" -> "Senador Fulano de Tal" */
export const tituloCase = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .replace(/\s(D[aeo]s?|E)\s/g, (m) => m.toLowerCase())

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Corta textos longos (ementas, detalhamentos) para manter os arquivos pequenos. */
export const cortar = (s, max) => {
  if (s == null) return ''
  const t = String(s).replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t
}

/** "1.234,56" | "399,44" | "4000" | "-12.5" -> número */
export const numeroBR = (s) => {
  if (s == null || s === '') return 0
  let t = String(s).trim()
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  const n = Number(t)
  return Number.isFinite(n) ? n : 0
}

/** "18/01/2025" -> "2025-01-18" ("" se inválida) */
export const dataISO = (s) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(s || '').trim())
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ''
}

export const centavos = (v) => Math.round(v * 100) / 100

/**
 * Legislaturas: a 57ª vai de 01/02/2023 a 31/01/2027 e cada uma dura 4 anos.
 */
export const legislaturaDaData = (d = new Date()) => {
  const data = d instanceof Date ? d : new Date(d)
  const ano = data.getUTCFullYear()
  const antesDeFevereiro = data.getUTCMonth() === 0
  const anoRef = antesDeFevereiro ? ano - 1 : ano
  return 57 + Math.floor((anoRef - 2023) / 4)
}

export const anosDaLegislatura = (leg) => {
  const inicio = 2023 + 4 * (leg - 57)
  return { inicio, fim: inicio + 4 } // fevereiro de "inicio" a janeiro de "fim"
}

/** Executa fn(item) com no máximo n chamadas ao mesmo tempo. */
export const emParalelo = async (itens, n, fn) => {
  const resultados = new Array(itens.length)
  let i = 0
  const trabalhador = async () => {
    while (i < itens.length) {
      const k = i++
      resultados[k] = await fn(itens[k], k)
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, trabalhador))
  return resultados
}

export const log = (...args) => console.log(new Date().toISOString().slice(11, 19), ...args)
