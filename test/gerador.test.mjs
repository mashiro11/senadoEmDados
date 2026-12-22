// Testes do gerador com amostras reais da API e da Transparência do Senado (scripts/dados/fixtures).
// Rodar: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { lerCSV, lerTabela, decodificar } from '../scripts/dados/lib/csv.mjs'
import { numeroBR, dataISO, normalizar, legislaturaDaData } from '../scripts/dados/lib/util.mjs'
import {
  montarSenadores, montarCeaps, montarVotacoes, montarMaterias, montarIndice, montarMesa, rotuloCargoMesa, autorPrincipal, grupoDoVoto,
} from '../scripts/dados/lib/montar.mjs'

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const fx = (nome) => path.join(raiz, 'scripts/dados/fixtures', nome)
const json = (nome) => JSON.parse(fs.readFileSync(fx(nome), 'utf8'))

test('CSV: aspas, aspas duplicadas e quebra de linha dentro do campo', () => {
  const linhas = lerCSV('"a";"b ""c""";"x\r\ny"\r\n"1";"";"3"\r\n')
  assert.deepEqual(linhas, [['a', 'b "c"', 'x\r\ny'], ['1', '', '3']])
})

test('CSV da cota: Windows-1252, preâmbulo e cabeçalho', () => {
  const texto = decodificar(fs.readFileSync(fx('despesa_ceaps_2025.csv')))
  assert.match(texto, /ESCRITÓRIO|escritório/)
  const { preambulo, registros } = lerTabela(texto, 'VALOR_REEMBOLSADO')
  assert.equal(preambulo[0][0], 'ULTIMA ATUALIZACAO')
  assert.ok(registros.length > 100)
  assert.ok(registros.every((r) => r.ANO === '2025'))
})

test('números e datas no formato brasileiro', () => {
  assert.equal(numeroBR('399,44'), 399.44)
  assert.equal(numeroBR('1.234,56'), 1234.56)
  assert.equal(numeroBR('4000'), 4000)
  assert.equal(dataISO('18/01/2025'), '2025-01-18')
  assert.equal(normalizar('Eduardo Girão'), 'EDUARDO GIRAO')
  assert.equal(legislaturaDaData(new Date('2026-12-21')), 57)
  assert.equal(legislaturaDaData(new Date('2027-01-15')), 57)
  assert.equal(legislaturaDaData(new Date('2027-02-01')), 58)
  assert.equal(legislaturaDaData(new Date('2008-05-01')), 53)
})

test('senadores, gastos, votações e matérias a partir das amostras', () => {
  const senadores = montarSenadores(json('atual.json'), json('leg.json'), 57)
  const alan = senadores.get('5672')
  assert.equal(alan.nome, 'Alan Rick')
  assert.equal(alan.uf, 'AC')
  assert.ok(alan.emExercicio)
  assert.deepEqual(alan.legislaturas, [57])

  const problemas = []
  const csv = {
    2025: decodificar(fs.readFileSync(fx('despesa_ceaps_2025.csv'))),
    2026: decodificar(fs.readFileSync(fx('despesa_ceaps_2026.csv'))),
  }
  const ceaps = montarCeaps(csv, senadores, problemas)
  // os nomes do CSV (maiúsculas, com acento) casam com os códigos da API
  assert.ok(ceaps.totais.get('5672')[2025].total > 100000)
  assert.ok(ceaps.totais.get('5976')) // EDUARDO GIRÃO
  assert.ok(ceaps.totais.get('5525')) // OMAR AZIZ
  const arq = ceaps.despesas.get('5672').get(2025)
  const soma = arq.d.reduce((a, d) => a + d[3], 0)
  assert.ok(Math.abs(soma - ceaps.totais.get('5672')[2025].total) < 0.01)
  assert.equal(ceaps.totais.get('5672')[2025].meses.length, 12)

  const votacoes = montarVotacoes({ 2025: json('votacoes.json') }, senadores)
  assert.ok(votacoes.porAno[2025].length >= 1)
  assert.ok(votacoes.votos.get('5672').length >= 1)

  const mat = montarMaterias(json('processos5672.json'), alan)
  assert.equal(mat.lista.length, 40)
  assert.ok(mat.resumo.principal > 0 && mat.resumo.principal < 40)

  const indice = montarIndice({ senadores, ceaps, votacoes, materias: new Map([['5672', mat]]), legAtual: 57, geradoEm: 'x' })
  const s = indice.senadores.find((x) => x.id === '5672')
  assert.ok(s.g[2025][0] > 0 && s.vt.total > 0 && s.mt.total === 40)
  assert.deepEqual(indice.anosCeaps, [2025, 2026])
})

test('Mesa Diretora: cargos, ordem e destaque no índice', () => {
  const mesa = montarMesa(json('mesaSF.json'))
  assert.equal(mesa.length, 11)
  assert.deepEqual(mesa[0], { id: '3830', cargo: 'Presidente', ordem: 1, titular: true })
  assert.equal(mesa[1].cargo, '1º Vice-Presidente')
  assert.equal(mesa[3].cargo, '1ª Secretária')
  assert.equal(mesa.filter((m) => m.titular).length, 7)
  assert.equal(rotuloCargoMesa('4ª SUPLENTE'), '4ª Suplente')
  assert.deepEqual(montarMesa(null), [])

  const senadores = montarSenadores(json('atual.json'), json('leg.json'), 57)
  const vazio = { categorias: [], atualizacoes: {}, despesas: new Map(), totais: new Map() }
  const indice = montarIndice({ senadores, ceaps: vazio, votacoes: { porAno: {}, votos: new Map() }, materias: new Map(), mesa, legAtual: 57, geradoEm: 'x' })
  const comCargo = indice.senadores.filter((s) => s.cg)
  assert.ok(comCargo.length > 0)
  assert.ok(indice.mesa.every((m) => indice.senadores.some((s) => s.id === m.id && s.cg === m.cargo)))
})

test('primeiro autor e grupos de voto', () => {
  const s = { nome: 'Alan Rick' }
  assert.ok(autorPrincipal('Senador Alan Rick (UNIÃO/AC), Senadora Damares Alves (REPUBLICANOS/DF)', s))
  assert.ok(!autorPrincipal('Senador Romário (PL/RJ), Senador Alan Rick (UNIÃO/AC)', s))
  assert.ok(!autorPrincipal('Comissão de Assuntos Econômicos', s))
  assert.equal(grupoDoVoto('Sim'), 'sim')
  assert.equal(grupoDoVoto('Não'), 'nao')
  assert.equal(grupoDoVoto('Votou'), 'votou')
  assert.equal(grupoDoVoto('P-NRV'), 'presente')
  assert.equal(grupoDoVoto('Presidente (art. 51 RISF)'), 'presente')
  assert.equal(grupoDoVoto('LS'), 'ausente')
})

test('gerar.mjs --offline monta todos os arquivos do site', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'senado-'))
  const brutos = path.join(tmp, 'brutos')
  const copiar = (de, para) => {
    fs.mkdirSync(path.dirname(path.join(brutos, para)), { recursive: true })
    fs.copyFileSync(fx(de), path.join(brutos, para))
  }
  copiar('atual.json', 'senadores/atual.json')
  copiar('leg.json', 'senadores/legislaturas.json')
  copiar('despesa_ceaps_2025.csv', 'ceaps/despesa_ceaps_2025.csv')
  copiar('despesa_ceaps_2026.csv', 'ceaps/despesa_ceaps_2026.csv')
  copiar('votacoes.json', 'votacoes/2025.json')
  copiar('processos5672.json', 'processos/5672.json')
  copiar('mesaSF.json', 'senadores/mesa.json')
  const saida = path.join(tmp, 'dados')
  execFileSync(process.execPath, [path.join(raiz, 'scripts/dados/gerar.mjs'), '--offline', '--brutos', brutos, '--saida', saida], { stdio: 'pipe' })
  const indice = JSON.parse(fs.readFileSync(path.join(saida, 'indice.json'), 'utf8'))
  const meta = JSON.parse(fs.readFileSync(path.join(saida, 'meta.json'), 'utf8'))
  assert.ok(indice.senadores.length > 0)
  assert.ok(fs.existsSync(path.join(saida, 'despesas/5672/2025.json')))
  assert.ok(fs.existsSync(path.join(saida, 'votacoes/2025.json')))
  assert.ok(fs.existsSync(path.join(saida, 'votos/5672.json')))
  assert.ok(fs.existsSync(path.join(saida, 'materias/5672.json')))
  assert.equal(meta.downloads.baixados, 0)
  assert.ok(Array.isArray(indice.mesa))
  fs.rmSync(tmp, { recursive: true, force: true })
})

test('link da despesa no Portal da Transparência do Senado', async () => {
  const { linkDespesa } = await import('../src/formato.js')
  const aluguel = 'Aluguel de imóveis para escritório político, compreendendo despesas concernentes a eles.'
  // exemplo real: ENERGISA, Alan Rick, competência 01/2025, COD_DOCUMENTO 2249003
  assert.deepEqual(linkDespesa({ senador: '5672', categoria: aluguel, codigo: '2249003', ano: 2025, mes: 1 }), {
    url: 'https://www6g.senado.leg.br/transparencia/sen/5672/ceaps/1/detalhe/249003?mesAno=01/2025',
    comprovante: true,
  })
  // 2015–2019: página de detalhe, sem comprovante
  const l2015 = linkDespesa({ senador: '825', categoria: 'Locomoção, hospedagem, alimentação, combustíveis e lubrificantes', codigo: '2002919', ano: 2015, mes: 3 })
  assert.equal(l2015.url, 'https://www6g.senado.leg.br/transparencia/sen/825/ceaps/3/detalhe/2919?mesAno=03/2015')
  assert.equal(l2015.comprovante, false)
  assert.match(linkDespesa({ senador: '1', categoria: 'Passagens aéreas, aquáticas e terrestres nacionais', codigo: '2300000', ano: 2026, mes: 12 }).url, /ceaps\/8\/detalhe\/300000\?mesAno=12\/2026$/)
  assert.match(linkDespesa({ senador: '1', categoria: 'Contratação de consultorias, assessorias, pesquisas', codigo: '2300000', ano: 2026, mes: 5 }).url, /ceaps\/4\//)
  // antes de 2015 (códigos de outro sistema), senador sem código ou categoria desconhecida: sem link
  assert.equal(linkDespesa({ senador: '4981', categoria: aluguel, codigo: '491142', ano: 2012, mes: 1 }), null)
  assert.equal(linkDespesa({ senador: 'x-fulano', categoria: aluguel, codigo: '2249003', ano: 2025, mes: 1 }), null)
  assert.equal(linkDespesa({ senador: '5672', categoria: 'Outra coisa', codigo: '2249003', ano: 2025, mes: 1 }), null)
})
