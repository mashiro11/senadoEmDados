// De onde vêm os dados do site:
//
// 1. Arquivos gerados por scripts/dados/gerar.mjs (pasta ./dados): é o que o GitHub Pages publica.
// 2. Sem esses arquivos (ex.: `npm run dev` sem ter rodado `npm run dados`), o site consulta
//    a API do Senado ao vivo (src/fonteApi.js), carregando o ano atual e o resto sob demanda.
//
// Para forçar a API mesmo com os arquivos presentes: ?fonte=api na URL ou VITE_FONTE=api.
// Para usar os arquivos do site publicado durante o desenvolvimento:
//   VITE_DADOS_URL=https://<usuario>.github.io/senadoEmDados/dados npm run dev

import { createContext, useContext, useEffect, useState } from 'react'
import { FonteApi } from './fonteApi.js'

const BASE = (import.meta.env.VITE_DADOS_URL || `${import.meta.env.BASE_URL}dados`).replace(/\/$/, '')

const cache = new Map()
let modo = null // 'arquivos' | 'api'
let api = null

const carregarArquivo = (caminho) => {
  if (!cache.has(caminho)) {
    const p = fetch(`${BASE}/${caminho}`).then(async (r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${caminho}`)
      const texto = await r.text()
      try {
        return JSON.parse(texto)
      } catch {
        // o servidor de desenvolvimento devolve o index.html para arquivos que não existem
        throw new Error(`${caminho} não encontrado`)
      }
    })
    p.catch(() => cache.delete(caminho))
    cache.set(caminho, p)
  }
  return cache.get(caminho)
}

export const forcarApi = () =>
  import.meta.env.VITE_FONTE === 'api' || new URLSearchParams(window.location.search).get('fonte') === 'api'

/**
 * Lê o índice dos arquivos gerados; se não existirem, inicia a fonte ao vivo.
 * `aoMudar(indice, estado)` é chamado a cada atualização da fonte ao vivo.
 */
export const iniciarDados = async (aoMudar) => {
  if (!forcarApi()) {
    try {
      const indice = await carregarArquivo('indice.json')
      modo = 'arquivos'
      return { modo, indice }
    } catch {
      /* sem arquivos gerados: usa a API */
    }
  }
  modo = 'api'
  api = new FonteApi(aoMudar)
  const indice = await api.iniciar()
  if (!indice) throw new Error('A API do Senado não respondeu (lista de senadores).')
  return { modo, indice, api }
}

/** Mesmo caminho nas duas fontes (ver "Arquivos gerados" no README). */
export const carregar = (caminho) => (modo === 'api' ? api.arquivo(caminho) : carregarArquivo(caminho))

export const carregarMeta = () => (modo === 'api' ? Promise.resolve(null) : carregarArquivo('meta.json').catch(() => null))
export const carregarDespesas = (id, ano) => carregar(`despesas/${id}/${ano}.json`)
export const carregarVotos = (id) => carregar(`votos/${id}.json`)
export const carregarVotacoes = (ano) => carregar(`votacoes/${ano}.json`)
export const carregarMaterias = (id) => carregar(`materias/${id}.json`)
export const carregarAssessores = (id) => carregar(`assessores/${id}.json`)
// Emendas (Portal da Transparência): só nos arquivos gerados; sem eles, false (não há modo ao vivo)
// Eleições (TSE): só nos arquivos gerados; mapas municipais em public/mapas (parte do site)
export const carregarEleicoes = (id) => carregarArquivo(`eleicoes/${id}.json`).catch(() => false)
const mapas = new Map()
export const carregarMapa = (uf) => {
  if (!mapas.has(uf)) mapas.set(uf, fetch(`${import.meta.env.BASE_URL}mapas/${uf}.json`).then((r) => (r.ok ? r.json() : false)).catch(() => false))
  return mapas.get(uf)
}
export const carregarEmendas = (id) => Promise.all([
  carregarArquivo('emendas/indice.json').catch(() => false),
  carregarArquivo(`emendas/${id}.json`).catch(() => false),
])

/** { modo, api, estado } para os componentes que oferecem "carregar mais" no modo ao vivo. */
export const FonteContext = createContext({ modo: 'arquivos', api: null, estado: null })
export const useFonte = () => useContext(FonteContext)

/** Hook: { dados, erro, carregando } de uma promessa que depende de `deps`. */
export const useCarga = (fn, deps) => {
  const [estado, setEstado] = useState({ dados: null, erro: null, carregando: true })
  useEffect(() => {
    let vivo = true
    setEstado((e) => ({ ...e, carregando: true, erro: null }))
    Promise.resolve()
      .then(fn)
      .then((dados) => vivo && setEstado({ dados, erro: null, carregando: false }))
      .catch((erro) => vivo && setEstado({ dados: null, erro, carregando: false }))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return estado
}
