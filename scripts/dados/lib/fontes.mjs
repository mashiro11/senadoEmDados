// Download dos dados brutos do Senado, com cache em disco (pasta --brutos).
//
// O cache guarda os arquivos exatamente como vieram da fonte. No GitHub Actions ele é
// preservado entre as execuções, então só o que pode ter mudado é baixado de novo:
//
//   ceaps/despesa_ceaps_<ano>.csv   gastos da cota de um ano (ano atual e anterior: sempre)
//   senadores/atual.json            senadores em exercício (sempre)
//   senadores/legislaturas.json     senadores que exerceram mandato desde a 53ª legislatura (sempre)
//   senadores/mesa.json             composição atual da Mesa Diretora (sempre)
//   senadores/historico.json        mandatos de todos os senadores desde a 40ª legislatura (sempre)
//   assessores/servidores.json      servidores ativos e lotação (gabinetes e escritórios de apoio) (sempre)
//   assessores/remuneracoes-AAAA-MM.json  remuneração de cada servidor no mês mais recente publicado
//   votacoes/<ano>.json             votações nominais do Plenário e votos (ano atual e anterior: sempre)
//   processos/<codigo>.json         matérias de autoria do senador (em exercício: sempre)
//
// Se um download falhar, o arquivo do cache (se houver) continua valendo. Com --offline,
// nada é baixado: só o cache é usado (testes e desenvolvimento).

import fs from 'node:fs'
import path from 'node:path'
import { sleep, log } from './util.mjs'
import { garantirPasta } from './arquivos.mjs'
import { ARQUIVOS_ANP, URL_ANP } from './anp.mjs'

export const URL_CEAPS = (ano) => `https://www.senado.leg.br/transparencia/LAI/verba/despesa_ceaps_${ano}.csv`
export const URL_LEGIS = 'https://legis.senado.leg.br/dadosabertos'
export const URL_ADM = 'https://adm.senado.gov.br/adm-dadosabertos'

export class Fontes {
  constructor({ brutos, offline = false, atualizarTudo = false, timeoutSegundos = 90, problemas = [] }) {
    this.brutos = brutos
    this.offline = offline
    this.atualizarTudo = atualizarTudo
    this.timeout = timeoutSegundos * 1000
    this.problemas = problemas
    this.estatisticas = { baixados: 0, doCache: 0, falhas: 0, bytes: 0 }
    garantirPasta(brutos)
  }

  caminho(rel) {
    return path.join(this.brutos, rel)
  }

  /** GET com novas tentativas; respeita o 429 (limite de requisições) da API do Senado. */
  async baixar(url, { json = false, tentativas = 5 } = {}) {
    let ultimoErro
    for (let t = 1; t <= tentativas; t++) {
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), this.timeout)
      try {
        const r = await fetch(url, {
          signal: ctl.signal,
          headers: {
            Accept: json ? 'application/json' : '*/*',
            'User-Agent': 'senadoEmDados (gerador de dados estaticos; github.com)',
          },
        })
        if (r.status === 429 || r.status >= 500) {
          const espera = Number(r.headers.get('retry-after')) * 1000 || 2000 * 2 ** (t - 1)
          ultimoErro = new Error(`HTTP ${r.status}`)
          await sleep(Math.min(espera, 60000))
          continue
        }
        if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { definitivo: r.status === 404 })
        const buf = Buffer.from(await r.arrayBuffer())
        if (json) JSON.parse(buf.toString('utf8')) // valida antes de aceitar
        return buf
      } catch (e) {
        ultimoErro = e.name === 'AbortError' ? new Error('tempo esgotado') : e
        if (e.definitivo) break
        await sleep(1500 * t)
      } finally {
        clearTimeout(timer)
      }
    }
    throw ultimoErro
  }

  /**
   * Devolve os bytes do arquivo `rel`: baixa de `url` quando `renovar` (ou quando não há
   * cache) e grava no cache; em caso de falha, usa o cache. null se não houver nenhum dos dois.
   */
  async obter(rel, url, { renovar = false, json = false, opcional = false } = {}) {
    const arq = this.caminho(rel)
    const existe = fs.existsSync(arq)
    if (!this.offline && (renovar || this.atualizarTudo || !existe)) {
      try {
        const buf = await this.baixar(url, { json })
        garantirPasta(path.dirname(arq))
        fs.writeFileSync(arq, buf)
        this.estatisticas.baixados++
        this.estatisticas.bytes += buf.length
        return buf
      } catch (e) {
        this.estatisticas.falhas++
        if (!opcional || existe) {
          this.problemas.push(`${rel}: ${e.message}${existe ? ' (usando a cópia anterior)' : ''}`)
        }
        if (!existe) return null
      }
    }
    if (!existe) return null
    this.estatisticas.doCache++
    return fs.readFileSync(arq)
  }

  async obterJSON(rel, url, opcoes) {
    const buf = await this.obter(rel, url, { ...opcoes, json: true })
    if (!buf) return null
    try {
      return JSON.parse(buf.toString('utf8'))
    } catch (e) {
      this.problemas.push(`${rel}: JSON inválido`)
      return null
    }
  }

  // ---------------------------------------------------------------------------------------

  ceaps(ano, anoAtual) {
    return this.obter(`ceaps/despesa_ceaps_${ano}.csv`, URL_CEAPS(ano), {
      renovar: ano >= anoAtual - 1,
      opcional: ano === anoAtual, // em janeiro o arquivo do ano novo pode ainda não existir
    })
  }

  senadoresAtuais() {
    return this.obterJSON('senadores/atual.json', `${URL_LEGIS}/senador/lista/atual.json`, { renovar: true })
  }

  senadoresLegislaturas(de, ate) {
    return this.obterJSON(
      'senadores/legislaturas.json',
      `${URL_LEGIS}/senador/lista/legislatura/${de}/${ate}.json?exercicio=S`,
      { renovar: true }
    )
  }

  historico(legAtual) {
    return this.obterJSON('senadores/historico.json', `${URL_LEGIS}/senador/lista/legislatura/40/${legAtual}.json`, { renovar: true, opcional: true })
  }

  servidores() {
    return this.obterJSON('assessores/servidores.json', `${URL_ADM}/api/v1/servidores/servidores/ativos`, { renovar: true, opcional: true })
  }

  /**
   * Planilhas mensais de preços de combustíveis da ANP (por estado). A série até 2012 não muda;
   * a série desde 2013 é renovada a cada execução. [Buffer, ...] (só as que houver).
   */
  async anp() {
    const lista = []
    for (const arq of ARQUIVOS_ANP) {
      const buf = await this.obter(`anp/${arq.split('/').pop()}`, URL_ANP + arq, { renovar: !/2001/.test(arq), opcional: true })
      if (buf) lista.push(buf)
    }
    return lista
  }

  /** Remuneração do mês mais recente já publicado (o mês corrente costuma sair só no mês seguinte). */
  async remuneracoes(agora = new Date()) {
    for (let k = 0; k < 4; k++) {
      const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() - k, 1))
      const ano = d.getUTCFullYear()
      const mes = d.getUTCMonth() + 1
      const j = await this.obterJSON(`assessores/remuneracoes-${ano}-${String(mes).padStart(2, '0')}.json`,
        `${URL_ADM}/api/v1/servidores/remuneracoes/${ano}/${mes}`, { renovar: k <= 1, opcional: true })
      const lista = Array.isArray(j) ? j : j && Array.isArray(j.data) ? j.data : []
      if (lista.length) return lista
    }
    this.problemas.push('Assessores: remuneração dos últimos 4 meses não encontrada')
    return null
  }

  mesa() {
    return this.obterJSON('senadores/mesa.json', `${URL_LEGIS}/composicao/mesaSF.json`, { renovar: true, opcional: true })
  }

  votacoes(ano, anoAtual) {
    return this.obterJSON(
      `votacoes/${ano}.json`,
      `${URL_LEGIS}/votacao?dataInicio=${ano}-01-01&dataFim=${ano}-12-31`,
      { renovar: ano >= anoAtual - 1, opcional: ano === anoAtual }
    )
  }

  processos(codigo, emExercicio) {
    return this.obterJSON(`processos/${codigo}.json`, `${URL_LEGIS}/processo?codigoParlamentarAutor=${codigo}`, {
      renovar: emExercicio,
    })
  }
}

export const resumirEstatisticas = (f) =>
  `${f.estatisticas.baixados} baixados (${(f.estatisticas.bytes / 1e6).toFixed(1)} MB), ` +
  `${f.estatisticas.doCache} do cache, ${f.estatisticas.falhas} falhas`

export { log }
