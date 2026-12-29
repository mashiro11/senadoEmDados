// Carga das despesas da cota de um senador (vários anos), como objetos — usada pelas abas de gastos.
import { carregarDespesas, useCarga } from '../dados.js'

/** Despesas de vários anos, como objetos (ano incluído). */
export const useDespesas = (id, anos) =>
  useCarga(
    () =>
      Promise.all(anos.map((ano) => carregarDespesas(id, ano).then((arq) => ({ ano, arq })))).then((arquivos) =>
        arquivos.flatMap(({ ano, arq }) =>
          arq.d.map((d) => ({
            ano, mes: d[0], cat: d[1], forn: arq.f[d[2]] || ['', ''], valor: d[3], data: d[4], doc: d[5], det: d[6], cod: d[7],
          })))),
    [id, anos.join(',')]
  )
