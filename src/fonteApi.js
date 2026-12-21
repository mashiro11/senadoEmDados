// Fonte "ao vivo": quando não há arquivos gerados (public/dados), o site consulta o Senado
// direto do navegador e monta os mesmos dados com as funções do gerador (scripts/dados/lib).
//
// - API legislativa (senadores, votações, matérias): aceita chamadas de qualquer site.
// - CSVs da cota (CEAPS): o servidor do Senado não permite chamadas de outros sites (CORS),
//   então passam pelo proxy /senado-transparencia do servidor do Vite (npm run dev / preview)
//   ou do nginx (Docker). No GitHub Pages não há proxy: lá o site usa os arquivos gerados.
//
// Para não baixar tudo de uma vez, só o ano atual é carregado no início; os outros anos
// (gastos e votações) e as matérias de cada senador são carregados quando pedidos.

import { decodificar, lerTabela } from '../scripts/dados/lib/csv.mjs'
import { legislaturaDaData, sleep } from '../scripts/dados/lib/util.mjs'
import {
  montarSenadores, montarCeaps, montarVotacoes, montarMaterias, montarIndice, montarMesa, PRIMEIRA_LEGISLATURA,
} from '../scripts/dados/lib/montar.mjs'

const LEGIS = (import.meta.env.VITE_LEGIS_URL || 'https://legis.senado.leg.br/dadosabertos').replace(/\/$/, '')
const TRANSPARENCIA = (import.meta.env.VITE_CEAPS_URL || `${import.meta.env.BASE_URL}senado-transparencia`).replace(/\/$/, '')
const urlCeaps = (ano) => `${TRANSPARENCIA}/LAI/verba/despesa_ceaps_${ano}.csv`

export const PRIMEIRO_ANO_CEAPS = 2008
export const PRIMEIRO_ANO_VOTACOES = 2007

const obter = async (url, { json = true, tentativas = 4 } = {}) => {
  let erro
  for (let t = 1; t <= tentativas; t++) {
    try {
      const r = await fetch(url, json ? { headers: { Accept: 'application/json' } } : undefined)
      if (r.status === 429 || r.status >= 500) {
        erro = Object.assign(new Error(`HTTP ${r.status}`), { status: r.status, temporario: true })
        await sleep((Number(r.headers.get('retry-after')) || 2 ** t) * 1000)
        continue
      }
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status })
      if (!json) return r.arrayBuffer()
      const texto = await r.text()
      try {
        return JSON.parse(texto)
      } catch {
        throw new Error('resposta não é JSON (proxy ausente?)')
      }
    } catch (e) {
      erro = e
      if (e.status && !e.temporario) break
      await sleep(1000 * t)
    }
  }
  throw erro
}

export class FonteApi {
  constructor(aoMudar) {
    this.aoMudar = aoMudar
    this.agora = new Date()
    this.anoAtual = this.agora.getFullYear()
    this.legAtual = legislaturaDaData(this.agora)
    this.brutos = { atual: null, leg: null, mesa: null }
    this.ceaps = {} // ano -> tabela lida do CSV
    this.votacoes = {} // ano -> resposta da API
    this.processos = new Map() // id -> resposta da API
    this.pendentes = new Map() // chave -> promessa (evita baixar o mesmo item duas vezes)
    this.carregando = new Set() // descrições do que está sendo baixado agora
    this.erros = [] // mensagens para o aviso no topo
    this.ceapsIndisponivel = false // não há proxy neste servidor (definitivo)
    this.ceapsErro = null // { tipo: 'semProxy' | 'proxy' | 'rede', mensagem }
    this.indice = null
    this.montado = null
  }

  // ------------------------------------------------------------------------------------
  estado() {
    return {
      carregando: [...this.carregando],
      erros: this.erros.slice(-5),
      ceapsIndisponivel: this.ceapsIndisponivel,
      ceapsErro: this.ceapsErro,
      anosCeaps: Object.keys(this.ceaps).map(Number).sort((a, b) => a - b),
      anosVotacoes: Object.keys(this.votacoes).map(Number).sort((a, b) => a - b),
      anosCeapsDisponiveis: this.intervalo(PRIMEIRO_ANO_CEAPS),
      anosVotacoesDisponiveis: this.intervalo(PRIMEIRO_ANO_VOTACOES),
      materiasCarregadas: this.processos.size,
    }
  }

  intervalo(de) {
    return Array.from({ length: this.anoAtual - de + 1 }, (_, i) => de + i)
  }

  avisar() {
    this.aoMudar && this.aoMudar(this.indice, this.estado())
  }

  /** Executa uma vez por chave, mostrando "descricao" no aviso enquanto baixa. */
  umaVez(chave, descricao, fn) {
    if (!this.pendentes.has(chave)) {
      this.carregando.add(descricao)
      this.avisar()
      const p = fn()
        .catch((e) => {
          this.erros.push(`${descricao}: ${e.message}`)
          this.pendentes.delete(chave) // permite tentar de novo
          throw e
        })
        .finally(() => {
          this.carregando.delete(descricao)
          this.remontar()
        })
      this.pendentes.set(chave, p)
    }
    return this.pendentes.get(chave)
  }

  // ------------------------------------------------------------------------------------
  /** Monta o índice com tudo o que já foi baixado (mesmas funções do gerador). */
  remontar() {
    if (!this.brutos.atual && !this.brutos.leg) return
    const senadores = montarSenadores(this.brutos.atual, this.brutos.leg, this.legAtual)
    const ceaps = montarCeaps(this.ceaps, senadores, [])
    const votacoes = montarVotacoes(this.votacoes, senadores)
    const materias = new Map()
    for (const [id, p] of this.processos) {
      const s = senadores.get(id)
      if (s) materias.set(id, montarMaterias(p, s))
    }
    const mesa = montarMesa(this.brutos.mesa)
    const indice = montarIndice({ senadores, ceaps, votacoes, materias, mesa, legAtual: this.legAtual, geradoEm: new Date().toISOString() })
    indice.fonte = 'api'
    this.montado = { ceaps, votacoes, materias }
    this.indice = indice
    this.avisar()
  }

  async iniciar() {
    await this.umaVez('senadores', 'lista de senadores', async () => {
      const [atual, leg, mesa] = await Promise.all([
        obter(`${LEGIS}/senador/lista/atual.json`),
        obter(`${LEGIS}/senador/lista/legislatura/${PRIMEIRA_LEGISLATURA}/${this.legAtual}.json?exercicio=S`).catch(() => null),
        obter(`${LEGIS}/composicao/mesaSF.json`).catch(() => null),
      ])
      this.brutos = { atual, leg, mesa }
    })
    // Ano atual (em janeiro o arquivo do ano novo pode ainda não existir: usa o anterior)
    await Promise.all([
      this.carregarAnoCeaps(this.anoAtual).catch(() => (this.ceapsErro ? null : this.carregarAnoCeaps(this.anoAtual - 1).catch(() => null))),
      this.carregarAnoVotacoes(this.anoAtual).catch(() => null),
    ])
    return this.indice
  }

  carregarAnoCeaps(ano) {
    if (this.ceaps[ano]) return Promise.resolve()
    return this.umaVez(`ceaps:${ano}`, `gastos de ${ano}`, async () => {
      let buf
      try {
        buf = await obter(urlCeaps(ano), { json: false, tentativas: 2 })
      } catch (e) {
        if (e.status === 404 && ano < this.anoAtual) {
          // um ano que já deveria existir: este servidor não tem o proxy (ex.: GitHub Pages)
          this.ceapsIndisponivel = true
          this.ceapsErro = { tipo: 'semProxy', mensagem: 'HTTP 404' }
        } else if (e.status >= 500 || (e.status >= 400 && ano < this.anoAtual)) {
          // o proxy existe, mas não conseguiu baixar do Senado (certificado, rede, bloqueio...)
          this.ceapsErro = { tipo: 'proxy', mensagem: e.message }
        } else if (!e.status) {
          this.ceapsErro = { tipo: 'rede', mensagem: e.message }
        }
        throw e
      }
      const texto = decodificar(buf)
      const tabela = lerTabela(texto, 'VALOR_REEMBOLSADO')
      if (!tabela.registros.length) {
        if (/<html/i.test(texto.slice(0, 500))) {
          // sem proxy, o servidor devolve uma página HTML no lugar do CSV
          this.ceapsIndisponivel = true
          this.ceapsErro = { tipo: 'semProxy', mensagem: 'o servidor devolveu uma página HTML' }
          throw new Error('o arquivo não veio (proxy /senado-transparencia ausente)')
        }
        throw new Error('o CSV veio sem registros')
      }
      this.ceapsErro = null
      this.ceaps[ano] = tabela
    })
  }

  /** Depois de um erro do proxy: tenta de novo o ano atual (e o anterior, se for janeiro). */
  tentarCeapsDeNovo() {
    this.ceapsErro = null
    this.avisar()
    return this.carregarAnoCeaps(this.anoAtual).catch(() => this.carregarAnoCeaps(this.anoAtual - 1)).catch(() => null)
  }

  carregarAnoVotacoes(ano) {
    if (this.votacoes[ano]) return Promise.resolve()
    return this.umaVez(`votacoes:${ano}`, `votações de ${ano}`, async () => {
      this.votacoes[ano] = await obter(`${LEGIS}/votacao?dataInicio=${ano}-01-01&dataFim=${ano}-12-31`)
    })
  }

  carregarMaterias(id) {
    if (this.processos.has(id) || !/^\d+$/.test(id)) return Promise.resolve()
    return this.umaVez(`materias:${id}`, 'matérias do senador', async () => {
      this.processos.set(id, await obter(`${LEGIS}/processo?codigoParlamentarAutor=${id}`))
    })
  }

  /** Carrega vários anos, dois por vez (os mais recentes primeiro). */
  async carregarAnos(tipo) {
    const anos = (tipo === 'ceaps' ? this.estado().anosCeapsDisponiveis : this.estado().anosVotacoesDisponiveis).slice().reverse()
    const fn = tipo === 'ceaps' ? (a) => this.carregarAnoCeaps(a) : (a) => this.carregarAnoVotacoes(a)
    let i = 0
    const trabalhador = async () => {
      while (i < anos.length) await fn(anos[i++]).catch(() => null)
    }
    await Promise.all([trabalhador(), trabalhador()])
  }

  // ------------------------------------------------------------------------------------
  /** Mesmos caminhos dos arquivos gerados (ver src/dados.js). */
  async arquivo(caminho) {
    let m
    if ((m = /^despesas\/([^/]+)\/(\d+)\.json$/.exec(caminho))) {
      const [, id, ano] = m
      await this.carregarAnoCeaps(Number(ano))
      const a = this.montado.ceaps.despesas.get(id)
      const arq = a && a.get(Number(ano))
      if (!arq) return { f: [], d: [], m: new Array(12).fill(0) }
      return { f: arq.f, d: arq.d, m: this.montado.ceaps.totais.get(id)[ano].meses }
    }
    if ((m = /^votos\/([^/]+)\.json$/.exec(caminho))) return this.montado.votacoes.votos.get(m[1]) || []
    if ((m = /^votacoes\/(\d+)\.json$/.exec(caminho))) {
      await this.carregarAnoVotacoes(Number(m[1]))
      return this.montado.votacoes.porAno[m[1]] || []
    }
    if ((m = /^materias\/([^/]+)\.json$/.exec(caminho))) {
      await this.carregarMaterias(m[1])
      const mt = this.montado.materias.get(m[1])
      return mt ? mt.lista : []
    }
    if (caminho === 'indice.json') return this.indice
    if (caminho === 'meta.json') return null
    throw new Error(`caminho desconhecido: ${caminho}`)
  }
}
