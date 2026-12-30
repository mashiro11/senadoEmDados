import { test } from 'node:test'
import assert from 'node:assert/strict'
import { semelhanca, anoDaEleicao, indexarSemente, atribuirEleicoes, pedidosDoDeputado, pedidosDoSenador, indicadoresEleicao, limitesPorQuantis, faixa } from '../src/eleicoes.js'

// semente mínima: AL 2022 (deputado) e 2018 (senado); dois homônimos parciais na Bahia
const semente = {
  fonte: 'teste',
  municipios: { 1: ['Maceió', 'AL', 2704302], 2: ['Arapiraca', 'AL', 2700300], 3: ['Salvador', 'BA', 2927408] },
  anos: {
    2022: {
      tot: { dep: { AL: { v: 1000, n: 10, eleitos: 9, mun: { 1: 600, 2: 400 } }, BA: { v: 500, n: 5, eleitos: 2, mun: { 3: 500 } } }, sen: {} },
      cand: [
        ['1', 'dep', 'AL', '1111', 'ARTHUR LIRA', 'ARTHUR CESAR PEREIRA DE LIRA', 'PP', 'ELEITO POR QP', 'PP', 300, 1, { 1: 100, 2: 200 }, [2]],
        ['2', 'dep', 'BA', '1919', 'BACELAR', 'JOÃO CARLOS BACELAR BATISTA', 'PV', 'ELEITO POR QP', 'PV', 200, 1, { 3: 200 }, [3]],
        ['3', 'dep', 'BA', '2222', 'JOÃO BACELAR', 'JOAO CARLOS PAOLILO BACELAR FILHO', 'PL', 'ELEITO POR MÉDIA', 'PL', 100, 2, { 3: 100 }, []],
        ['4', 'dep', 'AL', '4444', 'DUARTE', 'FULANO DUARTE JUNIOR', 'XX', 'SUPLENTE', 'XX', 50, 5, { 1: 50 }, []],
      ],
    },
    2018: {
      tot: { dep: {}, sen: { AL: { v: 2000, n: 4, eleitos: 2, mun: { 1: 1200, 2: 800 } } } },
      cand: [['9', 'sen', 'AL', '151', 'RENAN', 'JOSÉ RENAN VASCONCELOS CALHEIROS', 'MDB', 'ELEITO', 'MDB', 900, 1, { 1: 500, 2: 400 }, [1, 2]]],
    },
  },
}

test('semelhança de nomes', () => {
  assert.equal(semelhanca('Arthur Lira', 'ARTHUR LIRA'), 1)
  assert.equal(semelhanca('Pr. Marco Feliciano', 'PASTOR MARCO FELICIANO'), 1)
  assert.ok(semelhanca('Duarte Jr.', 'DUARTE') >= 0.8)
  assert.ok(semelhanca('Paulo Folletto', 'PAULO FOLETTO') >= 0.8)
  assert.ok(semelhanca('Maria Silva', 'JOSE SANTOS') < 0.5)
  assert.equal(anoDaEleicao(57), 2022)
})

test('liga deputados sem repetir candidatura; nome civil desfaz a dúvida', () => {
  const idx = indexarSemente(semente)
  const pessoas = [
    { id: 'lira', nome: 'Arthur Lira', uf: 'AL', legislaturas: [57] },
    { id: 'b1', nome: 'Bacelar', outrosNomes: ['JOAO CARLOS BACELAR BATISTA'], uf: 'BA', legislaturas: [57] },
    { id: 'b2', nome: 'João Carlos Bacelar', outrosNomes: ['JOÃO CARLOS PAOLILO BACELAR FILHO'], uf: 'BA', legislaturas: [57] },
    { id: 'dj', nome: 'Duarte Jr.', uf: 'AL', legislaturas: [57] },
  ]
  const r = atribuirEleicoes(semente, idx, pessoas, pedidosDoDeputado)
  assert.equal(r.get('lira')[0].votos, 300)
  assert.equal(r.get('b1')[0].numero, '1919')
  assert.equal(r.get('b2')[0].numero, '2222')
  assert.equal(r.get('dj')[0].situacao, 'SUPLENTE')
  const x = indicadoresEleicao(r.get('lira')[0])
  assert.equal(x.municipios, 2)
  assert.equal(x.primeiroEm, 1)
  assert.ok(Math.abs(x.pctEstado - 0.3) < 1e-9)
  assert.deepEqual(r.get('lira')[0].mun[0], [2700300, 'Arapiraca', 200, 400, 1])
})

test('suplente de senador mostra a votação do titular', () => {
  const idx = indexarSemente(semente)
  const pessoas = [
    { id: 'renan', nome: 'Renan Calheiros', outrosNomes: ['José Renan Vasconcelos Calheiros'], uf: 'AL', mandatos: [[2019, 2027, 'AL', 1]] },
    { id: 'sup', nome: 'Fulano', uf: 'AL', mandatos: [[2019, 2027, 'AL', 0, { p: '1º Suplente', t: ['70', 'Renan Calheiros'] }]] },
  ]
  const r = atribuirEleicoes(semente, idx, pessoas, pedidosDoSenador)
  assert.equal(r.get('renan')[0].votos, 900)
  assert.equal(r.get('sup')[0].votos, 900)
  assert.equal(r.get('sup')[0].suplenteDe, 'Renan Calheiros')
})

test('faixas de cor', () => {
  const lim = limitesPorQuantis([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.equal(lim.length, 4)
  assert.equal(faixa(0, lim), 0)
  assert.equal(faixa(10, lim), 5)
})
