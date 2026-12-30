#!/usr/bin/env node
// Gera os arquivos JSON estáticos do site a partir dos dados abertos do Senado Federal.
// Uso: node scripts/dados/gerar.mjs --help

import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { Fontes, resumirEstatisticas } from './lib/fontes.mjs'
import { decodificar } from './lib/csv.mjs'
import {
  montarSenadores, montarCeaps, montarVotacoes, montarMaterias, montarIndice, montarMesa, montarMandatos, montarAssessores, PRIMEIRA_LEGISLATURA,
} from './lib/montar.mjs'
import { emParalelo, legislaturaDaData, anosDaLegislatura, log } from './lib/util.mjs'
import { escreverJSON } from './lib/arquivos.mjs'
import { lerXlsx } from './lib/xlsx.mjs'
import { montarPrecosAnp } from './lib/anp.mjs'
import { coletarBeneficios, lerRelatorioDoMes, URL_RELATORIO_MES } from './lib/beneficios.mjs'
import * as regrasEmendas from '../../src/emendas.js'
import { obterAgregado, gravarEmendas, gravarGz, clienteApiPortal, lerCacheDocumentos, buscarDocumentosEmendas, emendasComEmpresa } from './lib/emendasPortal.mjs'
import * as regrasEleicoes from '../../src/eleicoes.js'
import { lerSemente, gravarEleicoes } from './lib/eleicoesTse.mjs'

const AJUDA = `
Gera os dados estáticos do site (pasta --saida) a partir dos dados abertos do Senado.

  --saida <pasta>          onde gravar os JSON do site (padrão: public/dados)
  --brutos <pasta>         cache dos arquivos baixados (padrão: .brutos)
  --offline                não baixa nada: usa só o cache (testes)
  --atualizar-tudo         baixa de novo também os anos antigos e as matérias de ex-senadores
  --anos <a,b,...>         só estes anos (gastos e votações); ex.: --anos 2025,2026
  --max <n>                só os n primeiros senadores em exercício (teste rápido)
  --concorrencia <n>       consultas simultâneas à API legislativa (padrão: 3)
  --timeout-segundos <n>   tempo máximo de cada download (padrão: 90)
  --emendas-local <pasta>  lê as emendas dos zips já baixados do Portal da Transparência
                           (EmendasParlamentares.zip e AAAA_ApoiamentoEmendasParlamentares.zip)
  --emendas-max-dias <n>   idade máxima do agregado de emendas antes de baixar de novo (padrão: 6)
  --documentos-minutos <n> tempo máximo lendo documentos de emendas na API do Portal (padrão: 20); só com a
                           chave da API na variável de ambiente PORTAL_TRANSPARENCIA_CHAVE
  --help
`

const { values: op } = parseArgs({
  options: {
    saida: { type: 'string', default: 'public/dados' },
    brutos: { type: 'string', default: '.brutos' },
    offline: { type: 'boolean', default: false },
    'atualizar-tudo': { type: 'boolean', default: false },
    anos: { type: 'string' },
    max: { type: 'string' },
    concorrencia: { type: 'string', default: '3' },
    'timeout-segundos': { type: 'string', default: '90' },
    'emendas-local': { type: 'string' },
    'emendas-max-dias': { type: 'string', default: '6' },
    'documentos-minutos': { type: 'string', default: '20' },
    help: { type: 'boolean', default: false },
  },
})

if (op.help) {
  console.log(AJUDA)
  process.exit(0)
}

const inicio = Date.now()
const agora = new Date()
const anoAtual = agora.getUTCFullYear()
const legAtual = legislaturaDaData(agora)
const problemas = []
const fontes = new Fontes({
  brutos: op.brutos,
  offline: op.offline,
  atualizarTudo: op['atualizar-tudo'],
  timeoutSegundos: Number(op['timeout-segundos']) || 90,
  problemas,
})
const concorrencia = Math.max(1, Number(op.concorrencia) || 3)
const filtroAnos = op.anos ? new Set(op.anos.split(',').map((x) => Number(x.trim())).filter(Boolean)) : null
const max = op.max ? Number(op.max) : null

const anosEntre = (de, ate) => Array.from({ length: ate - de + 1 }, (_, i) => de + i).filter((a) => !filtroAnos || filtroAnos.has(a))

const main = async () => {
  log(`Legislatura atual: ${legAtual}ª. Cache: ${path.resolve(op.brutos)}${op.offline ? ' (offline)' : ''}`)

  // 1. Senadores ---------------------------------------------------------------------------
  const [atualJson, legJson] = [await fontes.senadoresAtuais(), await fontes.senadoresLegislaturas(PRIMEIRA_LEGISLATURA, legAtual)]
  if (!atualJson && !legJson) throw new Error('Não foi possível obter a lista de senadores (nem do cache).')
  const senadores = montarSenadores(atualJson, legJson, legAtual)
  const mesa = montarMesa(await fontes.mesa())
  if (!mesa.length) problemas.push('Mesa Diretora: composição não obtida')
  const mandatos = montarMandatos(await fontes.historico(legAtual))
  if (!mandatos.size) problemas.push('Mandatos: histórico não obtido')
  const assessores = montarAssessores(await fontes.servidores(), await fontes.remuneracoes(agora), senadores, problemas)
  log(`Mandatos: ${mandatos.size} senadores · assessores: ${[...assessores.values()].reduce((a, x) => a + x.lista.length, 0)} em ${assessores.size} gabinetes`)
  log(`Senadores: ${senadores.size} (${[...senadores.values()].filter((s) => s.emExercicio).length} em exercício)`)

  // Teste rápido: só alguns senadores em exercício
  const escolhidos = max
    ? new Set([...senadores.values()].filter((s) => s.emExercicio).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, max).map((s) => s.id))
    : null

  // 2. Gastos da cota (CEAPS): um CSV por ano --------------------------------------------
  const csvPorAno = {}
  const primeiroAnoCeaps = anosDaLegislatura(PRIMEIRA_LEGISLATURA).inicio + 1 // 2008
  for (const ano of anosEntre(primeiroAnoCeaps, anoAtual)) {
    const buf = await fontes.ceaps(ano, anoAtual)
    if (buf) csvPorAno[ano] = decodificar(buf)
  }
  log(`CEAPS: ${Object.keys(csvPorAno).length} anos`)
  const ceaps = montarCeaps(csvPorAno, senadores, problemas)

  // 3. Votações nominais do Plenário -----------------------------------------------------
  const votacoesPorAno = {}
  const anosVot = anosEntre(anosDaLegislatura(PRIMEIRA_LEGISLATURA).inicio, anoAtual)
  await emParalelo(anosVot, 2, async (ano) => {
    const j = await fontes.votacoes(ano, anoAtual)
    if (j) votacoesPorAno[ano] = j
  })
  const votacoes = montarVotacoes(votacoesPorAno, senadores)
  log(`Votações: ${Object.values(votacoes.porAno).reduce((a, l) => a + l.length, 0)} em ${Object.keys(votacoes.porAno).length} anos`)

  // 4. Matérias de autoria de cada senador ----------------------------------------------
  const materias = new Map()
  const comCodigo = [...senadores.values()].filter((s) => /^\d+$/.test(s.id) && (!escolhidos || escolhidos.has(s.id)))
  let feitos = 0
  await emParalelo(comCodigo, concorrencia, async (s) => {
    const j = await fontes.processos(s.id, s.emExercicio)
    if (j) materias.set(s.id, montarMaterias(j, s))
    if (++feitos % 50 === 0) log(`  matérias: ${feitos}/${comCodigo.length}`)
  })
  log(`Matérias: ${materias.size} senadores`)

  // 4c. Moradia em Brasília: uso de auxílio-moradia e de imóvel funcional, ano a ano (página de
  //     cada senador no Portal da Transparência), e o relatório do mês corrente. Cache próprio em
  //     <brutos>/beneficios/<código>.json: só os anos recentes são consultados de novo.
  const beneficios = new Map()
  const pastaBen = path.join(op.brutos, 'beneficios')
  fs.mkdirSync(pastaBen, { recursive: true })
  const renovarBenDesde = op['atualizar-tudo'] ? 0 : anoAtual - (agora.getUTCMonth() === 0 ? 1 : 0)
  const baixarTexto = async (url) => {
    const buf = await fontes.baixar(url)
    const utf8 = buf.toString('utf8')
    return /Benef[ií]cios/.test(utf8) || !/Benef.cios/.test(buf.toString('latin1')) ? utf8 : buf.toString('latin1')
  }
  let falhasBen = 0
  feitos = 0
  await emParalelo(comCodigo, concorrencia, async (s) => {
    const arq = path.join(pastaBen, `${s.id}.json`)
    let ant = null
    try { ant = JSON.parse(fs.readFileSync(arq, 'utf8')) } catch (e) { /* sem cache */ }
    if (op.offline) {
      if (ant) beneficios.set(s.id, ant)
      return
    }
    const ultimo = ant && ant.disponiveis && ant.disponiveis.length ? ant.disponiveis[ant.disponiveis.length - 1] : null
    const recente = s.emExercicio || !ant || (ultimo && ultimo >= renovarBenDesde)
    const r = await coletarBeneficios({ codigo: s.id, baixarTexto, anterior: ant, renovarDesde: recente ? renovarBenDesde : Infinity, anoAtual })
    if (r.falhas.length) falhasBen++
    if (Object.keys(r.anos).length || r.disponiveis.length) {
      fs.writeFileSync(arq, JSON.stringify({ anos: r.anos, disponiveis: r.disponiveis }))
      beneficios.set(s.id, r)
    }
    if (++feitos % 50 === 0) log(`  moradia: ${feitos}/${comCodigo.length}`)
  })
  if (falhasBen) problemas.push(`Moradia (auxílio-moradia e imóvel funcional): ${falhasBen} senadores com páginas que não puderam ser lidas`)
  const relatorioMoradia = lerRelatorioDoMes(await fontes.obterJSON('beneficios/relatorio-do-mes.json', `${URL_RELATORIO_MES}?formato=json`, { renovar: true, opcional: true }))
  log(`Moradia: ${beneficios.size} senadores; relatório do mês: ${relatorioMoradia.size} parlamentares`)

  // 4b. Preços de combustíveis da ANP (para o painel de combustível) -----------------------
  let anp = null
  try {
    const planilhas = []
    for (const buf of await fontes.anp()) planilhas.push(...(await lerXlsx(buf)))
    if (planilhas.length) {
      anp = montarPrecosAnp(planilhas)
      log(`Preços da ANP: ${anp.inicio} a ${anp.fim}`)
    } else log('Preços da ANP: indisponíveis (sem download nem cache)')
  } catch (e) {
    problemas.push(`preços da ANP: ${e.message}`)
  }

  // 4d. Emendas parlamentares (Portal da Transparência, CGU): agregado por autor guardado em
  //     <brutos>/emendas/portal.json.gz; os zips do Portal só são baixados de novo a cada
  //     --emendas-max-dias. Sem download nem cache, usa a semente do repositório.
  let emendas = null
  const arqAgregado = path.join(op.brutos, 'emendas', 'portal.json.gz')
  try {
    const r = await obterAgregado({
      e: regrasEmendas,
      baixar: (url) => fontes.baixar(url, { tentativas: 3 }),
      anterior: fs.existsSync(arqAgregado) ? fs.readFileSync(arqAgregado) : null,
      pastaLocal: op['emendas-local'] || null,
      semente: fileURLToPath(new URL('./emendas-semente.json.gz', import.meta.url)),
      semDownload: op.offline,
      maxDias: Number(op['emendas-max-dias']) || 6,
      agora: agora.toISOString(),
      log,
    })
    problemas.push(...r.problemas.map((x) => `emendas: ${x}`))
    if (r.agregado) {
      fs.mkdirSync(path.dirname(arqAgregado), { recursive: true })
      fs.writeFileSync(arqAgregado, gravarGz(r.agregado))
      emendas = r
      log(`Emendas: ${r.origem}; dados de ${r.agregado.geradoEm}`)
    } else problemas.push('emendas: sem download, cache ou semente')
  } catch (e) {
    problemas.push(`emendas: ${e.message}`)
  }

  // 5. Arquivos do site ------------------------------------------------------------------
  const geradoEm = new Date().toISOString()
  if (escolhidos) for (const id of [...senadores.keys()]) if (!escolhidos.has(id)) senadores.delete(id)
  const indice = montarIndice({ senadores, ceaps, votacoes, materias, mesa, mandatos, assessores, beneficios, relatorioMoradia, legAtual, geradoEm })
  if (!indice.senadores.length) throw new Error('Nenhum senador com dados: nada foi gerado.')

  const saida = op.saida
  // apaga o conteúdo da pasta, mas não a pasta: ela pode estar montada no nginx (Docker)
  fs.mkdirSync(saida, { recursive: true })
  for (const item of fs.readdirSync(saida)) fs.rmSync(path.join(saida, item), { recursive: true, force: true })
  const ids = new Set(indice.senadores.map((s) => s.id))
  const tam = { despesas: 0, votos: 0, votacoes: 0, materias: 0, assessores: 0, indice: 0 }
  const conta = { despesas: 0, votos: 0, votacoes: 0, materias: 0, assessores: 0 }

  for (const [id, porAno] of ceaps.despesas) {
    if (!ids.has(id)) continue
    for (const [ano, a] of porAno) {
      const meses = ceaps.totais.get(id)[ano].meses
      tam.despesas += escreverJSON(path.join(saida, 'despesas', id, `${ano}.json`), { f: a.f, d: a.d, m: meses })
      conta.despesas++
    }
  }
  for (const [id, lista] of votacoes.votos) {
    if (!ids.has(id)) continue
    tam.votos += escreverJSON(path.join(saida, 'votos', `${id}.json`), lista)
    conta.votos++
  }
  for (const [ano, lista] of Object.entries(votacoes.porAno)) {
    if (!lista.length) continue
    tam.votacoes += escreverJSON(path.join(saida, 'votacoes', `${ano}.json`), lista)
    conta.votacoes++
  }
  for (const [id, m] of materias) {
    if (!ids.has(id) || !m.lista.length) continue
    tam.materias += escreverJSON(path.join(saida, 'materias', `${id}.json`), m.lista)
    conta.materias++
  }
  for (const [id, a] of assessores) {
    if (!ids.has(id)) continue
    tam.assessores += escreverJSON(path.join(saida, 'assessores', `${id}.json`), { mes: a.mes, lista: a.lista })
    conta.assessores++
  }
  if (emendas) {
    // períodos de exercício de cada mandato (titular sem afastamentos: o mandato inteiro)
    const pessoas = indice.senadores.filter((x) => x.md).map((x) => ({
      id: x.id, nome: x.n, outrosNomes: x.nc ? [x.nc] : [], uf: x.uf,
      ...regrasEmendas.anosDoExercicio(x.md.flatMap((m) => (m[4] && m[4].ex) || [[`${m[0]}-02-01`, `${m[1]}-01-31`]]), agora.toISOString().slice(0, 10)),
    }))
    let bytesEm = 0
    const gravar = (rel, c) => {
      const destino = path.join(saida, rel)
      if (Buffer.isBuffer(c)) {
        fs.mkdirSync(path.dirname(destino), { recursive: true })
        fs.writeFileSync(destino, c)
        bytesEm += c.length
      } else bytesEm += escreverJSON(destino, c)
    }
    // documentos das emendas pagas a empresas (destino e descrição da compra): API do Portal, com chave
    const arqDocs = path.join(op.brutos, 'emendas', 'documentos.json.gz')
    const docs = lerCacheDocumentos(fs.existsSync(arqDocs) ? fs.readFileSync(arqDocs) : Buffer.alloc(0))
    const chave = process.env.PORTAL_TRANSPARENCIA_CHAVE
    let infoDocs = { noCache: Object.keys(docs.emendas).length, motivo: chave ? 'offline' : 'sem chave da API (PORTAL_TRANSPARENCIA_CHAVE)' }
    if (chave && !op.offline) {
      try {
        const { porPessoa } = regrasEmendas.atribuir(emendas.agregado, pessoas)
        const codigos = emendasComEmpresa(emendas.agregado, [...porPessoa.values()].flatMap((x) => x.autores))
        const rd = await buscarDocumentosEmendas({ api: clienteApiPortal({ chave }), cache: docs, codigos, prazo: Date.now() + (Number(op['documentos-minutos']) || 20) * 60000, agora: agora.toISOString(), log })
        infoDocs = { buscadas: rd.buscadas, pendentes: rd.pendentes, noCache: Object.keys(docs.emendas).length }
        if (rd.erro) problemas.push(`documentos das emendas: ${rd.erro}`)
        fs.mkdirSync(path.dirname(arqDocs), { recursive: true })
        fs.writeFileSync(arqDocs, gravarGz(docs))
      } catch (e) {
        problemas.push(`documentos das emendas: ${e.message}`)
      }
    }
    try {
      const res = gravarEmendas({
        e: regrasEmendas, agregado: emendas.agregado, pessoas, gravar, agora: geradoEm, log, documentos: Object.keys(docs.emendas).length ? docs : null,
        fonte: 'Portal da Transparência (CGU) — emendas parlamentares e apoiamento de emendas (https://portaldatransparencia.gov.br/download-de-dados)',
      })
      tam.emendas = bytesEm
      conta.emendas = res.comEmendas + res.comApoios
      emendas.resumo = { origem: emendas.origem, dadosDe: emendas.agregado.geradoEm, ...res, documentos: infoDocs }
    } catch (e) {
      problemas.push(`emendas: ${e.message}`)
    }
  }
  // Eleições (TSE): votação de cada senador (ou do titular da chapa, para o suplente), por município
  let eleicoes = null
  try {
    const semente = lerSemente(fileURLToPath(new URL('./eleicoes-semente.json.gz', import.meta.url)))
    if (!semente) throw new Error('semente das eleições ausente')
    const pessoas = indice.senadores.filter((x) => x.md).map((x) => ({ id: x.id, nome: x.n, outrosNomes: x.nc ? [x.nc] : [], uf: x.uf, mandatos: x.md }))
    let bytesEl = 0
    eleicoes = gravarEleicoes({
      e: regrasEleicoes, semente, pessoas, casa: 'sen', agora: geradoEm, log,
      gravar: (rel, c) => { bytesEl += escreverJSON(path.join(saida, rel), c) },
    })
    tam.eleicoes = bytesEl
    conta.eleicoes = eleicoes.comEleicao
  } catch (e) {
    problemas.push(`eleições: ${e.message}`)
  }
  tam.indice = escreverJSON(path.join(saida, 'indice.json'), indice)
  if (anp) tam.anp = escreverJSON(path.join(saida, 'anp.json'), anp)

  const bytes = Object.values(tam).reduce((a, b) => a + b, 0)
  const meta = {
    versao: 1,
    geradoEm,
    duracaoMinutos: Math.round((Date.now() - inicio) / 600) / 100,
    legislaturaAtual: legAtual,
    senadores: indice.senadores.length,
    emExercicio: indice.senadores.filter((s) => s.ex).length,
    arquivos: { ...conta, total: conta.despesas + conta.votos + conta.votacoes + conta.materias + conta.assessores + (conta.emendas || 0) + (conta.eleicoes || 0) + 2 },
    bytes: { ...tam, total: bytes },
    siglasVoto: votacoes.siglas,
    downloads: { ...fontes.estatisticas },
    fontes: {
      ceaps: 'https://www.senado.leg.br/transparencia/LAI/verba/despesa_ceaps_<ano>.csv',
      legislativo: 'https://legis.senado.leg.br/dadosabertos',
      emendas: 'https://portaldatransparencia.gov.br/download-de-dados/emendas-parlamentares',
      anp: 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/serie-historica-do-levantamento-de-precos',
    },
    emendas: emendas && emendas.resumo ? emendas.resumo : null,
    eleicoes,
    parcial: !!(max || filtroAnos),
    problemas,
  }
  escreverJSON(path.join(saida, 'meta.json'), meta)

  log(`Downloads: ${resumirEstatisticas(fontes)}`)
  log(`Gerado em ${saida}: ${meta.arquivos.total} arquivos, ${(bytes / 1e6).toFixed(1)} MB, ${meta.duracaoMinutos} min`)
  if (problemas.length) {
    log(`${problemas.length} problema(s):`)
    problemas.slice(0, 30).forEach((p) => console.log('  - ' + p))
  }
}

main().catch((e) => {
  console.error('ERRO:', e.message)
  process.exit(1)
})
