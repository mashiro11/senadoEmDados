// Períodos para filtrar os dados de um senador na tela de detalhes: cada mandato (8 anos =
// duas legislaturas), cada legislatura (4 anos) e todo o período. Usado nas abas de gastos e votações.
import { mandatoAtual } from './mandato.js'

export const legislaturaDoAno = (ano) => 57 + Math.floor((ano - 2023) / 4) // 57ª: 2023–2026
export const anosDaLegislatura = (leg) => {
  const inicio = 2023 + 4 * (leg - 57)
  return [inicio, inicio + 1, inicio + 2, inicio + 3]
}
export const TODO_PERIODO = 'todas'

/**
 * Opções de período para um senador, só as que têm dados.
 * @param anosComDados anos em que há dados (gastos ou votações)
 * @param md mandatos do senador [[início, fim, UF, titular], ...]
 * @returns { mandatos: [...], legislaturas: [...], todas } — cada opção: { chave, rotulo, anos, tipo }
 */
export const opcoesDePeriodo = (anosComDados, md, hoje = new Date()) => {
  const comDados = new Set(anosComDados)
  const atual = mandatoAtual(md, hoje)
  // o mandato vai de fevereiro do ano de início a janeiro do ano de fim: anos início .. fim-1
  const mandatos = (md || [])
    .map(([inicio, fim, , titular]) => {
      const anos = Array.from({ length: fim - inicio }, (_, i) => inicio + i).filter((a) => comDados.has(a))
      const eAtual = atual && atual.atual && atual.inicio === inicio
      return {
        chave: `mandato-${inicio}`,
        tipo: 'mandato',
        inicio, fim, anos,
        rotulo: `${eAtual ? 'Mandato atual' : 'Mandato'} ${inicio}–${fim}${titular ? '' : ' (suplente)'} · ${legislaturaDoAno(inicio)}ª e ${legislaturaDoAno(inicio) + 1}ª leg.`,
        curto: `mandato ${inicio}–${fim}`,
      }
    })
    .filter((m) => m.anos.length)
    .sort((a, b) => b.inicio - a.inicio)
  const legislaturas = [...new Set(anosComDados.map(legislaturaDoAno))]
    .sort((a, b) => b - a)
    .map((leg) => {
      const [i, , , f] = anosDaLegislatura(leg)
      return {
        chave: `leg-${leg}`, tipo: 'legislatura', leg,
        anos: anosDaLegislatura(leg).filter((a) => comDados.has(a)),
        rotulo: `${leg}ª legislatura (${i}–${f})`,
        curto: `${leg}ª legislatura`,
      }
    })
  const ordenados = anosComDados.slice().sort((a, b) => a - b)
  const faixa = ordenados.length > 1 && ordenados[0] !== ordenados[ordenados.length - 1]
    ? `${ordenados[0]}–${ordenados[ordenados.length - 1]}` : String(ordenados[0] ?? '')
  const todas = { chave: TODO_PERIODO, tipo: 'todas', anos: ordenados, rotulo: `Todo o período (${faixa})`, curto: faixa }
  const lista = [...mandatos, ...legislaturas, todas]
  return { mandatos, legislaturas, todas, porChave: new Map(lista.map((o) => [o.chave, o])), atual: mandatos.find((m) => m.rotulo.startsWith('Mandato atual')) || null }
}

/** Período inicial: o mandato atual (se contiver o ano), senão a legislatura do ano, senão tudo. */
export const periodoPadrao = (opcoes, ano) => {
  if (opcoes.atual && (ano == null || opcoes.atual.anos.includes(ano))) return opcoes.atual.chave
  if (ano != null) {
    const leg = opcoes.legislaturas.find((l) => l.anos.includes(ano))
    if (leg) return leg.chave
  }
  return opcoes.legislaturas.length === 1 ? opcoes.legislaturas[0].chave : TODO_PERIODO
}

