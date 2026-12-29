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
  montarMandatos, montarAssessores, lerLotacao,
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
  copiar('historico.json', 'senadores/historico.json')
  copiar('servidores.json', 'assessores/servidores.json')
  copiar('remuneracoes.json', 'assessores/remuneracoes-2026-10.json')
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

test('valor da cota (CEAPS) por estado', async () => {
  const { TABELA_2025, cotaMensal, cotaAnual, cotaAtual, resumoCotaAtual } = await import('../src/cota.js')
  assert.equal(Object.keys(TABELA_2025).length, 27)
  // números divulgados do Ato do Presidente nº 8/2025
  const r = resumoCotaAtual()
  assert.equal(r.media, 46402.62)
  assert.deepEqual(r.menor, ['DF', 36582.46])
  assert.deepEqual(r.maior, ['AM', 52798.82])
  assert.equal(TABELA_2025.AP, 51103.82)
  // vigências: tabela de 2023, +6% em fev/2024, +6,13% em fev/2025, nova tabela em mar/2025
  assert.equal(cotaMensal('AM', 2023, 2), null)
  assert.equal(cotaMensal('AM', 2023, 3), 46933.20)
  assert.equal(cotaMensal('AM', 2024, 1), 46933.20)
  assert.equal(cotaMensal('AM', 2024, 2), 49749.19)
  assert.equal(cotaMensal('AM', 2025, 2), 52798.82)
  assert.equal(cotaMensal('DF', 2025, 2), 25095.91)
  assert.equal(cotaMensal('DF', 2025, 3), 36582.46)
  assert.equal(cotaAnual('AC', 2026), 605115.12)
  assert.equal(cotaAnual('AC', 2023), null)
  assert.deepEqual(cotaAtual('SP'), { mensal: 42837.33, anual: 514047.96 })
  assert.equal(cotaAtual('XX'), null)
})

test('mandatos: titular e suplente, desde 1955', () => {
  const md = montarMandatos(json('historico.json'))
  const ini = (id) => md.get(id).map((m) => `${m.inicio}-${m.fim}${m.titular ? '' : 'S'}`)
  assert.deepEqual(ini('70'), ['1995-2003', '2003-2011', '2011-2019', '2019-2027']) // Renan Calheiros
  assert.deepEqual(ini('825'), ['2003-2011', '2011-2019', '2019-2027']) // Paulo Paim
  assert.deepEqual(ini('5672'), ['2023-2031']) // Alan Rick
  assert.equal(md.get('70')[0].uf, 'AL')
  assert.equal(montarMandatos(null).size, 0)
})

test('assessores: lotação, local e remuneração pelo nome', () => {
  assert.deepEqual(lerLotacao('Escritório de Ap. 1 da Sen. Profa. Dorinha Seabra'), { local: 'escritorio', nome: 'Profa. Dorinha Seabra' })
  assert.deepEqual(lerLotacao('Gabinete do Senador Alan Rick'), { local: 'gabinete', nome: 'Alan Rick' })
  assert.equal(lerLotacao('Serviço de Multimídia'), null)

  const senadores = montarSenadores(json('atual.json'), json('leg.json'), 57)
  for (const id of ['5976', '5525']) senadores.get(id).emExercicio = true
  const problemas = []
  const as = montarAssessores(json('servidores.json'), json('remuneracoes.json'), senadores, problemas)
  const alan = as.get('5672')
  assert.equal(alan.mes, '2026-10')
  assert.equal(alan.resumo.total, 39) // 40 lotados, menos o próprio senador (vínculo PARLAMENTAR)
  assert.equal(alan.resumo.gabinete, 19)
  assert.ok(!alan.lista.some((x) => x.v === 'PARLAMENTAR'))
  assert.equal(alan.resumo.escritorio, 20)
  assert.ok(as.get('5976') && as.get('5525'))
  // valores: bruto = soma das parcelas; ordenado do maior para o menor
  const a = alan.lista[0]
  assert.ok(a.r.bruto > 0 && a.r.liquido > 0 && a.r.liquido < a.r.bruto)
  assert.ok(alan.lista.every((x, i, l) => i === 0 || !x.r || (l[i - 1].r && l[i - 1].r.bruto >= x.r.bruto)))
  // lotações de senadores que não estão na amostra viram aviso, não erro
  assert.ok(problemas.every((p) => /não associada/.test(p)))
})

test('verba de gabinete: estrutura básica e valores', async () => {
  const { verbaGabinete, valorCargo } = await import('../src/gabinete.js')
  assert.equal(valorCargo('SF-02'), 33500.84)
  assert.equal(valorCargo('SF-01'), 25971.16) // confere com o bruto de um Secretário Parlamentar na folha
  assert.equal(valorCargo('AP-04'), 6492.79)
  const v = verbaGabinete()
  assert.equal(v.quantidadeBasica, 12)
  assert.equal(v.mensal, 329823.95)
  assert.equal(v.anual, 3957887.4)
  assert.equal(v.funcoesMensal, 24894.1)
})

test('mandato atual, legislatura de início e grupos de renovação', async () => {
  const { mandatoAtual, gruposDeMandato, cadeirasRenovadas, legislaturaQueComecaEm } = await import('../src/mandato.js')
  const hoje = new Date(2026, 11, 22)
  // Paulo Paim: 3 mandatos; o atual vai de 2019 a 2027 (56ª legislatura)
  assert.deepEqual(mandatoAtual([[2003, 2011, 'RS', 1], [2011, 2019, 'RS', 1], [2019, 2027, 'RS', 1]], hoje),
    { inicio: 2019, fim: 2027, uf: 'RS', titular: true, leg: 56, atual: true, suplencia: null })
  // Alan Rick: 2023–2031 (57ª)
  assert.equal(mandatoAtual([[2023, 2031, 'AC', 1]], hoje).leg, 57)
  // ex-senador: último mandato, encerrado
  assert.equal(mandatoAtual([[2003, 2011, 'PI', 0]], hoje).atual, false)
  // janeiro de 2027 ainda é a 57ª legislatura; fevereiro já é a 58ª
  assert.equal(mandatoAtual([[2019, 2027, 'RS', 1]], new Date(2027, 0, 15)).atual, true)
  assert.equal(mandatoAtual([[2019, 2027, 'RS', 1]], new Date(2027, 1, 15)).atual, false)
  assert.equal(legislaturaQueComecaEm(2019), 56)
  // renovação alternada: 2/3 em 2018 e 2026, 1/3 em 2022
  assert.equal(cadeirasRenovadas(56), 54)
  assert.equal(cadeirasRenovadas(57), 27)
  assert.equal(cadeirasRenovadas(58), 54)
  const g = gruposDeMandato(hoje)
  assert.deepEqual(g.map((x) => [x.leg, x.inicio, x.fim, x.cadeiras, x.emExercicio]),
    [[56, 2019, 2027, 54, true], [57, 2023, 2031, 27, true], [58, 2027, 2035, 54, false]])
})

test('períodos da tela de detalhes: mandatos, legislaturas e todo o período', async () => {
  const { opcoesDePeriodo, periodoPadrao } = await import('../src/periodos.js')
  const hoje = new Date(2026, 11, 22)
  // Paulo Paim: mandatos 2003–2011, 2011–2019, 2019–2027; gastos de 2008 a 2026
  const anos = Array.from({ length: 19 }, (_, i) => 2008 + i)
  const md = [[2003, 2011, 'RS', 1], [2011, 2019, 'RS', 1], [2019, 2027, 'RS', 1]]
  const o = opcoesDePeriodo(anos, md, hoje)
  assert.deepEqual(o.mandatos.map((m) => m.chave), ['mandato-2019', 'mandato-2011', 'mandato-2003'])
  assert.equal(o.atual.chave, 'mandato-2019')
  assert.deepEqual(o.atual.anos, [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]) // duas legislaturas
  assert.match(o.atual.rotulo, /^Mandato atual 2019–2027 · 56ª e 57ª leg\.$/)
  assert.deepEqual(o.mandatos[2].anos, [2008, 2009, 2010]) // só os anos com dados
  assert.deepEqual(o.legislaturas.map((l) => l.chave), ['leg-57', 'leg-56', 'leg-55', 'leg-54', 'leg-53'])
  assert.deepEqual(o.porChave.get('leg-57').anos, [2023, 2024, 2025, 2026])
  assert.equal(periodoPadrao(o, 2025), 'mandato-2019')
  assert.equal(periodoPadrao(o, 2012), 'leg-54')
  // ex-senador (sem mandato atual): padrão é a legislatura do ano
  const ex = opcoesDePeriodo([2009, 2010], [[2003, 2011, 'PI', 0]], hoje)
  assert.equal(ex.atual, null)
  assert.match(ex.mandatos[0].rotulo, /suplente/)
  assert.equal(periodoPadrao(ex, 2010), 'leg-53')
})

test('suplência: titular substituído, afastamentos do titular e exercícios do suplente', () => {
  const md = montarMandatos(json('historico.json'))
  // Ana Paula Lobato, 1ª suplente de Flávio Dino (que renunciou em 20/02/2024)
  const [ana] = md.get('6358')
  assert.equal(ana.titular, false)
  assert.equal(ana.participacao, '1º Suplente')
  assert.deepEqual(ana.deTitular, { id: '4605', nome: 'Flávio Dino' })
  assert.deepEqual(ana.afastamentosDoTitular.map((e) => [e.fim, e.causa]),
    [['2023-02-02', 'Afastamento do exercício'], ['2024-02-20', 'Renúncia']])
  assert.deepEqual(ana.exercicios.map((e) => e.inicio), ['2023-02-02', '2024-02-21', '2026-10-06'])
  assert.equal(ana.exercicios[2].fim, '')
  // Carlos Portinho, suplente de Arolde de Oliveira (falecido em 21/10/2020)
  const [port] = md.get('5936')
  assert.deepEqual(port.deTitular, { id: '751', nome: 'Arolde de Oliveira' })
  assert.deepEqual(port.afastamentosDoTitular.map((e) => [e.fim, e.causa]), [['2020-10-21', 'Falecimento']])
  // titular não tem dados de suplência, mas tem os exercícios e os suplentes que o substituíram
  const [dino] = md.get('4605')
  assert.equal(dino.deTitular, undefined)
  assert.deepEqual(dino.exercicios.map((e) => [e.inicio, e.fim, e.causa]),
    [['2023-02-01', '2023-02-02', 'Afastamento do exercício'], ['2024-02-01', '2024-02-20', 'Renúncia']])
  assert.deepEqual(dino.substitutos.map((e) => [e.nome, e.inicio]),
    [['Ana Paula Lobato', '2023-02-02'], ['Ana Paula Lobato', '2024-02-21'], ['Ana Paula Lobato', '2026-10-06']])
})

test('exercício: saída, linha do tempo do titular e período da suplência', async () => {
  const { saidaDoExercicio, linhaDoExercicio, teveAfastamento, periodoDaSuplencia, mandatoAtual } = await import('../src/mandato.js')
  const hoje = new Date(2026, 11, 22)
  const dino = [2023, 2031, 'MA', 1, {
    ex: [['2023-02-01', '2023-02-02', 'Afastamento do exercício'], ['2024-02-01', '2024-02-20', 'Renúncia']],
    sb: [['6358', 'Ana Paula Lobato', '1º Suplente', '2023-02-02', '2024-01-31', 'Retorno do titular'],
      ['6358', 'Ana Paula Lobato', '1º Suplente', '2024-02-21', '', '']],
  }]
  // saiu, voltou (01/02/2024) e renunciou
  assert.deepEqual(saidaDoExercicio([dino], hoje), { data: '2024-02-20', causa: 'Renúncia' })
  assert.equal(teveAfastamento(dino), true)
  assert.deepEqual(linhaDoExercicio(dino).map((e) => [e.titular, e.inicio]),
    [[true, '2023-02-01'], [false, '2023-02-02'], [true, '2024-02-01'], [false, '2024-02-21']])
  assert.equal(mandatoAtual([dino], hoje).suplencia, null)
  // sem períodos: mandato encerrado -> saída no fim do mandato; mandato vigente -> desconhecida
  assert.deepEqual(saidaDoExercicio([[2011, 2019, 'SP', 1]], hoje), { data: '2019-01-31', causa: 'Fim do mandato' })
  assert.equal(saidaDoExercicio([[2023, 2031, 'SP', 1]], hoje), null)
  assert.equal(teveAfastamento([2023, 2031, 'SP', 1, { ex: [['2023-02-01', '', '']] }]), false)
  // suplência: do primeiro ao último exercício
  assert.deepEqual(periodoDaSuplencia({ ex: [['2024-02-21', '2026-07-30', 'Licença'], ['2023-02-02', '2024-01-31', 'Retorno do titular']] }),
    { inicio: '2023-02-02', fim: '2026-07-30', causa: 'Licença' })
  assert.deepEqual(periodoDaSuplencia({ ex: [['2023-02-02', '2024-01-31', 'x'], ['2026-10-06', '', '']] }),
    { inicio: '2023-02-02', fim: null, causa: '' })
})

test('histórico da cota e da verba de gabinete', async () => {
  const { TABELA_2011, HISTORICO_COTA, HISTORICO_GABINETE, anoDecimal } = await import('../src/historico.js')
  const { TABELA_2023, TABELA_2025, cotaMensal } = await import('../src/cota.js')
  const { verbaGabinete } = await import('../src/gabinete.js')
  // a tabela do ATC 2/2023 é a de 2011 com +6%
  for (const uf of Object.keys(TABELA_2023)) assert.equal(Math.round(TABELA_2011[uf] * 106) / 100, TABELA_2023[uf], uf)
  // pontos em ordem e coerentes com a cota mês a mês
  const datas = HISTORICO_COTA.map((p) => p.data)
  assert.deepEqual(datas, [...datas].sort())
  assert.equal(HISTORICO_COTA.at(-1).tabela, TABELA_2025)
  assert.equal(HISTORICO_COTA.at(-1).media, 46402.62)
  assert.deepEqual(HISTORICO_COTA.at(-1).menor, ['DF', 36582.46])
  assert.deepEqual(HISTORICO_COTA.at(-1).maior, ['AM', 52798.82])
  assert.equal(HISTORICO_COTA[3].tabela.AC, cotaMensal('AC', 2025, 2))
  assert.equal(HISTORICO_COTA[2].tabela.AC, cotaMensal('AC', 2024, 6))
  // verba de gabinete: o último ponto é o valor atual
  assert.equal(HISTORICO_GABINETE.at(-1).mensal, verbaGabinete().mensal)
  assert.equal(HISTORICO_GABINETE[0].mensal, 187256.38)
  assert.equal(HISTORICO_GABINETE.find((p) => p.data === '2019-01-01').mensal, 227172.21)
  for (let i = 1; i < HISTORICO_GABINETE.length; i++) assert.ok(HISTORICO_GABINETE[i].mensal > HISTORICO_GABINETE[i - 1].mensal)
  assert.ok(Math.abs(anoDecimal('2016-07-01') - 2016.5) < 0.01)
})

test('gastos agrupados por fornecedor (CNPJ/CPF)', async () => {
  const { agruparPorFornecedor } = await import('../src/fornecedores.js')
  const d = (nome, doc, valor) => ({ forn: [nome, doc], valor })
  const grupos = agruparPorFornecedor([
    d('TAM LINHAS AEREAS', '02.012.862/0001-60', 1000), d('LATAM', '02012862000160', 500), d('TAM LINHAS AEREAS', '02.012.862/0001-60', 200),
    d('Posto X', '', 100), d('posto x ', '', 50), d('Fulano', '123.456.789-00', -30),
  ])
  assert.equal(grupos.length, 3)
  const tam = grupos.find((g) => g.chave === '02012862000160')
  assert.equal(tam.total, 1700)
  assert.equal(tam.itens.length, 3)
  assert.equal(tam.nome, 'TAM LINHAS AEREAS') // o nome mais frequente
  assert.equal(grupos.find((g) => g.chave === 'nome:POSTO X').total, 150)
  assert.equal(grupos.find((g) => g.chave === '12345678900').total, -30)
})

test('cores das categorias iguais às do tipo de gasto equivalente da Câmara', async () => {
  const { corDoNome, corCategoria, registrarCategorias } = await import('../src/formato.js')
  const casos = {
    'Divulgação da atividade parlamentar': '#2a78d6',
    'Aluguel de imóveis para escritório político, compreendendo despesas concernentes a eles.': '#e87ba4',
    'Contratação de consultorias, assessorias, pesquisas, trabalhos técnicos e outros serviços de apoio ao exercício do mandato parlamentar': '#6250d6',
    'Passagens aéreas, aquáticas e terrestres nacionais': '#eb6834',
    'Locomoção, hospedagem, alimentação, combustíveis e lubrificantes': '#814a8d',
    'Aquisição de material de consumo para uso no escritório político, inclusive aquisição ou locação de software, despesas postais, aquisição de publicações, locação de móveis e de equipamentos.': '#92ba66',
    'Serviços de Segurança Privada': '#a4932e',
  }
  for (const [nome, cor] of Object.entries(casos)) assert.equal(corDoNome(nome), cor, nome)
  // a cor segue o nome, não a posição no índice
  registrarCategorias(['Passagens aéreas, aquáticas e terrestres nacionais', 'Divulgação da atividade parlamentar'])
  assert.equal(corCategoria(0), '#eb6834')
  assert.equal(corCategoria(1), '#2a78d6')
  assert.ok(corDoNome('Categoria nova', 3).startsWith('#'))
})

test('CSV com aspa solta dentro de um campo (arquivo de 2025) não perde os registros seguintes', async () => {
  const { lerTabela } = await import('../scripts/dados/lib/csv.mjs')
  const texto = [
    '"ULTIMA ATUALIZACAO";"29/12/2026 02:03"',
    '"ANO";"MES";"SENADOR";"TIPO_DESPESA";"CNPJ_CPF";"FORNECEDOR";"DOCUMENTO";"DATA";"DETALHAMENTO";"VALOR_REEMBOLSADO";"COD_DOCUMENTO"',
    '"2025";"7";"JORGE SEIF";"Locomoção";"05.866.946/0001-59";"Raul"s Adm de Eventos e Turismo Ltda";"2025";"06/08/2025";"";"240";"2265058"',
    '"2025";"7";"RENAN CALHEIROS";"Locomoção";"36.037.008/0001-70";"NORDEST";"1";"28/07/2025";"Locação de veículo\nem duas linhas, com ""aspas""";"10000";"2262712"',
    '"2025";"8";"RENAN CALHEIROS";"Locomoção";"36.037.008/0001-70";"NORDEST";"2";"29/08/2025";"Locação";"10000";"2265572"',
  ].join('\r\n')
  const { registros } = lerTabela(texto, 'SENADOR')
  assert.equal(registros.length, 3)
  assert.equal(registros[0].FORNECEDOR, 'Raul"s Adm de Eventos e Turismo Ltda')
  assert.equal(registros[1].DETALHAMENTO, 'Locação de veículo\nem duas linhas, com "aspas"')
  assert.equal(registros[2].COD_DOCUMENTO, '2265572')
})

test('locação de veículos: notas agrupadas por veículo e modelo na FIPE (caso Renan Calheiros)', async () => {
  const { agruparVeiculos, ehLocacaoDeVeiculo, extrairVeiculo, candidatosFipe, anoFipe, valorFipe } = await import('../src/veiculos.js')
  const { LOCACOES_RENAN } = await import('./dados/renan-locacoes.mjs')
  const { MODELOS_MITSUBISHI, MODELOS_TOYOTA } = await import('./dados/fipe-modelos.mjs')
  assert.ok(LOCACOES_RENAN.every((l) => ehLocacaoDeVeiculo(l, 'Locomoção, hospedagem, alimentação, combustíveis e lubrificantes')))
  assert.equal(ehLocacaoDeVeiculo({ det: 'Abastecimento de combustível', forn: ['POSTO X', ''] }, 'Locomoção'), false)
  assert.equal(ehLocacaoDeVeiculo({ det: 'Locação de veículo', forn: ['X', ''] }, 'Divulgação da atividade parlamentar'), false)
  assert.deepEqual(extrairVeiculo('Modelo MITSUBISHI/PAJERO SPORT HPE, ANO2023, PLACA SAF-5J66, RENAVAM01351289443, COR BRANCA'),
    { ...extrairVeiculo('Modelo MITSUBISHI/PAJERO SPORT HPE, ANO2023, PLACA SAF-5J66, RENAVAM01351289443, COR BRANCA'), modelo: 'MITSUBISHI/PAJERO SPORT HPE', ano: 2023, placa: 'SAF5J66', renavam: '1351289443' })

  const g = agruparVeiculos(LOCACOES_RENAN)
  assert.equal(g.length, 4)
  const [pajero, hiluxAntiga, hilux2025, semDescricao] = g
  assert.equal(pajero.modelo, 'MITSUBISHI/PAJERO SPORT HPE')
  assert.equal(pajero.ano, 2023)
  assert.equal(pajero.notas.length, 7) // a nota de jul/2023 sem Renavam entra pelo modelo + ano + fornecedor
  assert.equal(pajero.renavam, '1351289443')
  assert.equal(hiluxAntiga.placa, 'QWH7H85')
  assert.equal(hiluxAntiga.modelo, 'HILUX SW4 SRX 4X4 2.8 TDI') // "Hillux" corrigido
  assert.equal(hiluxAntiga.total, 58000)
  assert.equal(hilux2025.ano, 2025)
  assert.equal(hilux2025.chassi, '8AJBA3FS4S0380137')
  assert.equal(hilux2025.total, 29000)
  assert.equal(semDescricao.descrito, false)
  assert.equal(semDescricao.total, 10000)

  // modelo na FIPE
  assert.equal(candidatosFipe(pajero.modelo, pajero.marca, MODELOS_MITSUBISHI).find((c) => c.codigo === 8674).pontos, 3)
  const ordemPajero = candidatosFipe(pajero.modelo, pajero.marca, MODELOS_MITSUBISHI).map((c) => c.codigo)
  assert.ok(ordemPajero.indexOf(8674) < ordemPajero.indexOf(9121)) // HPE, não HPE-S
  const ordemHilux = candidatosFipe(hilux2025.modelo, hilux2025.marca, MODELOS_TOYOTA).map((c) => c.codigo)
  assert.ok(ordemHilux.slice(0, 4).includes(10927)) // "SWSRXA4RD" = SW4 SRX (o ano 2025 decide entre as versões SRX)
  assert.ok(!ordemHilux.includes(6000))
  assert.equal(anoFipe([{ codigo: '2023-3' }, { codigo: '2024-3' }], 2023, 'PAJERO SPORT HPE'), '2023-3')
  assert.equal(anoFipe([{ codigo: '2022-3' }], 2023, 'X'), null)
  assert.equal(valorFipe('R$ 234.753,00'), 234753)
})

test('planilha da ANP (XLSX) -> preços mensais por estado', async () => {
  const { lerXlsx, dataDoExcel } = await import('../scripts/dados/lib/xlsx.mjs')
  const { montarPrecosAnp, precoAnp } = await import('../scripts/dados/lib/anp.mjs')
  const { planilhaAnp } = await import('./dados/xlsx-minimo.mjs')
  const nov2026 = 46327 // 01/11/2026 no Excel
  assert.equal(dataDoExcel(nov2026), '2026-11-01')
  const xlsx = planilhaAnp([
    [nov2026, 'GASOLINA COMUM', 'NORDESTE', 'ALAGOAS', 300, 'R$/l', 6.54, 0.2, 6.1, 7.67],
    [nov2026, 'OLEO DIESEL', 'NORDESTE', 'ALAGOAS', 200, 'R$/l', 6.9, 0.2, 6.5, 7.9],
    [nov2026, 'OLEO DIESEL S10', 'NORDESTE', 'ALAGOAS', 200, 'R$/l', 7.32, 0.2, 6.9, 8.09],
    [nov2026 - 30, 'GASOLINA COMUM', 'CENTRO OESTE', 'DISTRITO FEDERAL', 100, 'R$/l', 6.5, 0.1, 6.2, 6.89],
    [nov2026, 'GLP', 'NORDESTE', 'ALAGOAS', 100, 'R$/13kg', 110, 5, 100, 130],
  ])
  const planilhas = await lerXlsx(xlsx)
  assert.equal(planilhas[0].nome, 'ESTADOS - DESDE JANEIRO DE 2013')
  assert.equal(planilhas[0].linhas[2][6], 'PREÇO MÉDIO REVENDA')
  const p = montarPrecosAnp(planilhas, '2026-09')
  assert.equal(p.fim, '2026-11')
  assert.deepEqual(p.ufs.AL.gasolina, [null, null, [6.54, 7.67]])
  assert.deepEqual(p.ufs.AL.diesel.at(-1), [7.32, 8.09]) // S10 tem prioridade
  assert.deepEqual(p.ufs.DF.gasolina, [null, [6.5, 6.89], null])
  // mês sem pesquisa: o mais próximo; depois do fim: o último
  assert.deepEqual(precoAnp(p, 'DF', 'gasolina', 2026, 12), { media: 6.5, maximo: 6.89, mes: '2026-10' })
  assert.deepEqual(precoAnp(p, 'AL', 'gasolina', 2027, 3), { media: 6.54, maximo: 7.67, mes: '2026-11' })
  assert.equal(precoAnp(p, 'AL', 'etanol', 2026, 11), null)
})

test('combustível: notas, litros, preço por litro e alertas', async () => {
  const { ehCombustivel, produtoDaNota, litrosEPreco, analisarCombustivel, temDiscrepanciaCombustivel, LIMITE_LITROS_MES } = await import('../src/combustivel.js')
  const precos = JSON.parse((await import('node:fs')).readFileSync(new URL('./dados/anp-al-df.json', import.meta.url)))
  const LOC = 'Locomoção, hospedagem, alimentação, combustíveis e lubrificantes'
  const l = (ano, mes, valor, det, forn = 'AUTO POSTO X') => ({ ano, mes, valor, det, forn: [forn, '00.000.000/0001-00'], cat: 0, cod: `${ano}${mes}${valor}` })
  // quais notas entram
  assert.equal(ehCombustivel(l(2026, 1, 300, 'Combustível para Veículos'), LOC), true)
  assert.equal(ehCombustivel(l(2026, 1, 300, '', 'Posto Sao Benedito Petroleo'), LOC), true)
  assert.equal(ehCombustivel(l(2026, 1, 9000, 'Despesa com combustível para abastecimento de aeronave', 'VIBRA ENERGIA S.A.'), LOC), false)
  assert.equal(ehCombustivel(l(2026, 1, 10000, 'Locação de veículo modelo Pajero, ano 2023', 'NORDEST LOCACOES'), LOC), false)
  assert.equal(ehCombustivel(l(2026, 1, 300, 'Hospedagem'), LOC), false)
  assert.equal(ehCombustivel(l(2026, 1, 300, 'Combustível'), 'Divulgação da atividade parlamentar'), false)
  // combustível e litros escritos na nota (casos reais)
  assert.deepEqual(produtoDaNota('46,63 litros de oleo diesel s10'), { produto: 'diesel', presumido: false })
  assert.deepEqual(produtoDaNota('Combustível'), { produto: 'gasolina', presumido: true })
  assert.deepEqual(litrosEPreco('Referente a despesa com 22,733 litros de gasolina comum, valor do litro R$ 4,399, para o Senador', 100), { litros: 22.733, preco: 4.399 })
  assert.deepEqual(litrosEPreco('25 L DE GASOLINA COMUM', 139.01), { litros: 25, preco: 5.56 })
  assert.deepEqual(litrosEPreco('Combustível para Veículos', 300), { litros: null, preco: null })

  const notas = [
    l(2026, 11, 3000, 'Combustível para veículos mensal no Estado.'), // 3000 / máx(6,54 AL; 6,53 DF) ≈ 459 L
    l(2026, 10, 2000, 'Combustível'), l(2026, 10, 1500, 'Combustível'), // 3500 / 6,66 ≈ 526 L -> mês alto
    l(2026, 9, 99, '10L DE GASOLINA'), // R$ 9,90/l, acima do máximo da ANP (7,67 em AL)
    l(2026, 9, 64, '10 litros de gasolina comum'), // R$ 6,40/l, normal
  ]
  const a = analisarCombustivel(notas, precos, 'AL')
  assert.equal(a.notas.length, 5)
  assert.equal(a.meses.length, 3)
  const nov = a.meses.find((m) => m.mes === '2026-11')
  assert.ok(Math.abs(nov.litros - 3000 / 6.54) < 0.01)
  assert.equal(nov.alto, false)
  assert.deepEqual(a.mesesAltos.map((m) => m.mes), ['2026-10'])
  assert.equal(a.precoAcima.length, 1)
  assert.equal(a.precoAcima[0].precoLitro, 9.9)
  assert.equal(a.comLitros, 2)
  assert.equal(temDiscrepanciaCombustivel(a), true)
  assert.equal(temDiscrepanciaCombustivel(analisarCombustivel([notas[0]], precos, 'AL')), false)
  assert.equal(LIMITE_LITROS_MES, 500)
})

test('moradia: leitura da página do senador, anos disponíveis, redirecionamento e relatório do mês', async () => {
  const { lerUsoDeBeneficios, lerAnoDaPagina, lerAnosDisponiveis, coletarBeneficios, lerRelatorioDoMes, chaveNome } = await import('../scripts/dados/lib/beneficios.mjs')
  // trecho no formato da página "Recursos utilizados" (www6g.senado.leg.br/transparencia/sen/<código>/?ano=<ano>)
  const pagina = (nome, ano, aux, imovel, anos) => `<html><head><title>Recursos Utilizados por\r\n\t${nome} em\r\n\t${ano} - Transparência e Prestação de Contas</title></head><body>
    ${anos.map((a) => `<a href="https://www6g.senado.leg.br/transparencia/sen/1/?ano=${a}#conteudo_transparencia">${a}</a>`).join('')}
    <table class="table table-striped"><caption class="sr-only">Uso de Benefícios</caption><thead><tr><th>Benefício</th><th>Utilização</th></tr></thead>
    <tbody><tr><td>Auxílio-Moradia</td><td>\n\t\t${aux}\n\t</td></tr>
    <tr><td>Imóvel Funcional</td><td>\n\t\t${imovel}</td></tr></tbody></table><h2>Pessoal</h2></body></html>`
  const link = (n) => `<a href="beneficios/?numeroFuncional=1&amp;ano=2026" data-toggle="modal">Utilizou (em ${n} ${n === 1 ? 'mês' : 'meses'})</a>`

  assert.deepEqual(lerUsoDeBeneficios(pagina('Alan Rick', 2026, 'Não utilizou', link(11), [])), [0, 11])
  assert.deepEqual(lerUsoDeBeneficios(pagina('X', 2026, link(1), 'Não utilizou', [])), [1, 0])
  assert.deepEqual(lerUsoDeBeneficios(pagina('X', 2026, 'Utilizou', 'Não utilizou', [])), [null, 0])
  assert.equal(lerUsoDeBeneficios('<html>sem quadro</html>'), null)
  assert.equal(lerAnoDaPagina(pagina('Alan Rick', 2023, '', '', [])), 2023)
  assert.deepEqual(lerAnosDisponiveis(pagina('X', 2026, '', '', [2026, 2023, 2024, 2025, 2024])), [2023, 2024, 2025, 2026])

  // senador com mandato desde 2024; a página de um ano inválido redireciona para o ano mais recente
  const paginas = {
    2024: pagina('Y', 2024, link(10), 'Não utilizou', [2024, 2025, 2026]),
    2025: pagina('Y', 2025, 'Não utilizou', link(12), [2024, 2025, 2026]),
    2026: pagina('Y', 2026, 'Não utilizou', link(11), [2024, 2025, 2026]),
  }
  const pedidos = []
  const baixarTexto = async (url) => {
    pedidos.push(url)
    const m = url.match(/\?ano=(\d{4})$/)
    const ano = m ? Number(m[1]) : 2026
    return paginas[ano] || paginas[2026]
  }
  const r = await coletarBeneficios({ codigo: 9, baixarTexto, renovarDesde: 2026, anoAtual: 2026 })
  assert.deepEqual(r.anos, { 2024: [10, 0], 2025: [0, 12], 2026: [0, 11] })
  assert.deepEqual(r.disponiveis, [2024, 2025, 2026])
  assert.equal(pedidos.length, 3) // página sem ano (2026) + 2024 + 2025, sem pedir 2026 de novo

  // segunda execução: só o ano atual é consultado de novo (os anteriores vêm do cache)
  pedidos.length = 0
  const r2 = await coletarBeneficios({ codigo: 9, baixarTexto, anterior: r, renovarDesde: 2026, anoAtual: 2026 })
  assert.deepEqual(r2.anos, r.anos)
  assert.equal(pedidos.length, 1)
  // ex-senador já em cache: nada é consultado
  pedidos.length = 0
  await coletarBeneficios({ codigo: 9, baixarTexto, anterior: r, renovarDesde: Infinity, anoAtual: 2026 })
  assert.equal(pedidos.length, 0)
  // ano pedido que redireciona para outro não é aceito
  const r3 = await coletarBeneficios({ codigo: 9, baixarTexto, anterior: { anos: {}, disponiveis: [2019, 2026] }, renovarDesde: 2026, anoAtual: 2026 })
  assert.equal(r3.anos[2019], undefined)

  const mes = lerRelatorioDoMes({ statusCode: 200, data: [
    { nomeParlamentar: 'ESPERIDIÃO AMIN', estadoEleito: 'SC', partidoEleito: 'PP', auxilioMoradia: 'S', imovelFuncional: 'N' },
    { nomeParlamentar: 'RENZO BRAZ ', estadoEleito: 'MG', partidoEleito: 'PP', auxilioMoradia: 'S', imovelFuncional: 'N' },
  ] })
  assert.deepEqual(mes.get(chaveNome('Esperidião Amin', 'SC')), { auxilio: true, imovel: false })
  assert.ok(mes.get(chaveNome('Renzo Braz', 'MG')))
})
