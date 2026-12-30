import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LeitorCsv, normalizarNome, grupoFavorecido, anosDaLegislatura, anosDoExercicio, atribuir, resumirPessoa, medianasDaCasa, agregarPortal } from '../src/emendas.js'

const ler = (texto, pedacos) => {
  const linhas = []
  const l = new LeitorCsv((c) => linhas.push(c))
  let i = 0
  for (const n of pedacos) { l.push(texto.slice(i, i + n)); i += n }
  l.push(texto.slice(i))
  l.end()
  return linhas
}

test('lê CSV com ";", aspas dobradas e quebras de linha, em qualquer divisão de pedaços', () => {
  const t = '\uFEFF"a";"b"\r\n"x ""y""";"1\r\n2"\r\n"z";""\r\n'
  const esperado = [['x "y"', '1\n2'], ['z', '']]
  for (let k = 1; k < t.length; k++) assert.deepEqual(ler(t, [k, 1, 2]), esperado)
})

test('normaliza nomes e classifica favorecidos', () => {
  assert.equal(normalizarNome('Dr. Flávio (EX-PARLAMENTAR X)'), 'DR FLAVIO')
  assert.equal(normalizarNome('?TILA LIRA'), '?TILA LIRA')
  assert.equal(grupoFavorecido('Município', 'MUNICIPIO DE X'), 'm')
  assert.equal(grupoFavorecido('Fundo Público da Administração Direta Estadual ou do Distrito Federal', 'FES'), 'e')
  assert.equal(grupoFavorecido('Associação Privada', 'APAE'), 'p')
  assert.equal(grupoFavorecido('Sociedade Empresária Limitada', 'X LTDA'), 'c')
  assert.equal(grupoFavorecido('Sociedade de Economia Mista', 'BANCO DO BRASIL SA'), 'b')
})

test('anos de mandato: legislatura e períodos de exercício', () => {
  const l = anosDaLegislatura([57])
  assert.deepEqual([...l.emenda], [2024, 2025, 2026, 2027])
  assert.deepEqual([...l.apoio], [2023, 2024, 2025, 2026])
  const e = anosDoExercicio([['2016-05-17', '2019-01-31']])
  assert.deepEqual([...e.emenda], [2017, 2018, 2019, 2020])
})

test('separa homônimos pelo mandato e pelo estado; sucessor fica com a parte "ex-parlamentar"', async () => {
  const cab = '"Código da Emenda";"Ano da Emenda";"Tipo de Emenda";"Código do Autor da Emenda";"Nome do Autor da Emenda";"Nome Função";"Valor Empenhado";"Valor Pago";"Valor Restos A Pagar Pagos"\n'
  const linha = (ano, cod, nome, v) => `"${ano}${cod}0001";"${ano}";"Emenda Individual - Transferências com Finalidade Definida";"${cod}";"${nome}";"Saúde";"${v}";"${v}";"0,00"\n`
  const fcab = '"Código da Emenda";"Código do Autor da Emenda";"Nome do Autor da Emenda";"Tipo de Emenda";"Código do Favorecido";"Favorecido";"Natureza Jurídica";"UF Favorecido";"Município Favorecido";"Valor Recebido"\n'
  const fav = (ano, cod, nome, uf, v) => `"${ano}${cod}0001";"${cod}";"${nome}";"Emenda Individual - Transferências com Finalidade Definida";"1";"MUNICIPIO";"Município";"${uf}";"CIDADE";"${v}"\n`
  const emendas = cab + linha(2016, '3672', 'PEDRO CHAVES', '10,00') + linha(2018, '3843', 'PEDRO CHAVES', '20,00') +
    linha(2025, '4351', 'DELEGADO RAMAGEM', '5,00') + linha(2025, '4351', 'DR. FLAVIO (EX-PARLAMENTAR DELEGADO RAMAGEM)', '7,00')
  const favorecidos = fcab + fav(2016, '3672', 'PEDRO CHAVES', 'GO', '10,00') + fav(2018, '3843', 'PEDRO CHAVES', 'MS', '20,00')
  const ag = await agregarPortal({ emendas: [emendas], favorecidos: [favorecidos] })
  const pessoas = [
    { id: 'ms', nome: 'Pedro Chaves', uf: 'MS', ...anosDoExercicio([['2016-05-17', '2019-01-31']]) },
    { id: 'go', nome: 'Pedro Chaves', uf: 'GO', ...anosDoExercicio([['2025-07-01', '2025-10-29']]) },
    { id: 'fl', nome: 'Dr Flávio', uf: 'RJ', ...anosDaLegislatura([57]) },
  ]
  const r = atribuir(ag, pessoas)
  assert.deepEqual(r.porPessoa.get('ms').autores, ['3843'])
  assert.equal(r.porPessoa.get('go'), undefined)
  assert.deepEqual(r.porPessoa.get('fl').autores, ['4351~DR FLAVIO'])
  const res = resumirPessoa(ag, r.porPessoa.get('fl'))
  assert.equal(res.anos['2025'].e, 7)
  assert.equal(medianasDaCasa([{ uf: 'RJ', resumo: res }])['2025'].e, 7)
})
