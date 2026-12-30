import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clienteApiPortal, buscarDocumentosEmendas, documentosDaPessoa, lerCacheDocumentos } from '../scripts/dados/lib/emendasPortal.mjs'

// API simulada no formato de /emendas/documentos/{código} e /despesas/documentos/{código}
const respostas = {
  '/emendas/documentos/202638050009?pagina=1': [
    { fase: 'Empenho', codigoDocumento: '154045152622026NE000574', localizadorGasto: 'BARRA DO GARÇAS/MT' },
    { fase: 'Pagamento', codigoDocumento: '154045152622026OB004440' },
  ],
  '/emendas/documentos/202638050009?pagina=2': [],
  '/despesas/documentos/154045152622026NE000574': {
    data: '25/08/2026', codigoFavorecido: '36.170.359/0001-54', nomeFavorecido: 'ARADO COMERCIO DE MAQUINAS LTDA',
    localizadorGasto: 'BARRA DO GARÇAS/MT', valor: '253.800,00', observacao: 'AQUISICAO DE TRATORES   E IMPLEMENTOS AGRICOLAS',
  },
}
const chamadas = []
const http = async (url, headers) => {
  const k = url.replace('https://api.portaldatransparencia.gov.br/api-de-dados', '')
  chamadas.push([k, headers['chave-api-dados']])
  return k in respostas ? { status: 200, json: async () => respostas[k] } : { status: 404, json: async () => null }
}

test('lê os documentos das emendas com empresa e monta destino e descrição por CNPJ', async () => {
  const api = clienteApiPortal({ chave: 'abc', intervaloMs: 0, http })
  const cache = lerCacheDocumentos(Buffer.alloc(0))
  const r = await buscarDocumentosEmendas({ api, cache, codigos: ['202638050009'], prazo: Date.now() + 60000, agora: '2026-12-30T00:00:00Z', log: () => {} })
  assert.equal(r.buscadas, 1)
  assert.equal(r.pendentes, 0)
  assert.ok(chamadas.every(([, k]) => k === 'abc'))
  assert.equal(chamadas.filter(([k]) => k.startsWith('/despesas')).length, 1) // só a nota de empenho
  const agregado = { autores: { 3805: { anos: { 2026: { empEm: ['202638050009'] } } } } }
  const resumo = { anos: { 2026: { ent: { 36170359000154: ['ARADO', 'MT', 1] } } } }
  const d = documentosDaPessoa(cache, agregado, ['3805'], resumo)
  assert.deepEqual(d['2026']['36170359000154'], { d: { 'BARRA DO GARÇAS/MT': 253800 }, o: ['AQUISICAO DE TRATORES E IMPLEMENTOS AGRICOLAS'] })
  // segunda execução: nada a buscar (já está no cache e não venceu)
  const r2 = await buscarDocumentosEmendas({ api, cache, codigos: ['202638050009'], prazo: Date.now() + 60000, agora: '2026-12-31T00:00:00Z', log: () => {} })
  assert.equal(r2.buscadas, 0)
})

test('chave recusada interrompe a busca', async () => {
  const api = clienteApiPortal({ chave: 'x', intervaloMs: 0, http: async () => ({ status: 401, json: async () => ({}) }) })
  const r = await buscarDocumentosEmendas({ api, cache: lerCacheDocumentos(Buffer.alloc(0)), codigos: ['202638050009', '202638050010'], prazo: Date.now() + 60000, log: () => {} })
  assert.match(r.erro, /chave da API recusada/)
  assert.equal(r.buscadas, 0)
})

test('linhas dos apoios: textos em tabela única, decodificados por linhasApoio', async () => {
  const { agregarPortal, resumirPessoa, linhasApoio } = await import('../src/emendas.js')
  const cab = '"Código Apoiador";"Apoiador";"Data do Apoio";"Data Retirada do Apoio";"Empenho";"Código favorecido";"Favorecido";"UF Favorecido";"Município Favorecido";"Tipo de Emenda";"Nome do Autor da Emenda";"Localidade de aplicação do recurso";"UG";"Ação";"Valor Empenhado";"Valor Cancelado";"Valor Pago"\n'
  const l = (emp, fav, v) => `"9";"FULANO";"2025-03-10 09:00:00";"";"${emp}";"${fav}";"FUNDO ${fav}";"AL";"MACEIO";"RP8";"COM. DA SAUDE";"MACEIÓ - AL";"FNS";"CUSTEIO DA ATENCAO PRIMARIA";"${v}";"0,00";"${v}"\n`
  const ag = await agregarPortal({ apoiamentos: [{ ano: 2025, fonte: [cab + l('X1', '1', '10,00') + l('X2', '2', '5,00') + l('X1', '1', '1,00')] }] })
  const r = resumirPessoa(ag, { apoiadores: ['9'] })
  const ls = linhasApoio(r, '2025')
  assert.equal(ls.length, 2) // X1 repetido é somado
  assert.deepEqual([ls[0].empenho, ls[0].e, ls[0].autor, ls[0].acao, ls[0].local], ['X1', 11, 'COM. DA SAUDE', 'CUSTEIO DA ATENCAO PRIMARIA', 'MACEIÓ - AL'])
  assert.ok(r.tab.includes('COM. DA SAUDE'))
})
