import { useMemo } from 'react'
import { BarraCategorias, CargoMesa, Colunas, LegendaCategorias } from './ui.jsx'
import { corCategoria, moeda, moedaCurta, pct, rotuloCategoria } from '../formato.js'

export default function ResumoGeral({ indice, lista, ano, escopoTexto, onAbrir }) {
  const { partes, total, comGasto, top } = useMemo(() => {
    const m = new Map()
    let total = 0
    let comGasto = 0
    for (const s of lista) {
      const g = s.g && s.g[ano]
      if (!g) continue
      comGasto++
      total += g[0]
      for (const [c, v] of g[1]) m.set(c, (m.get(c) || 0) + v)
    }
    const top = lista.filter((s) => s.g && s.g[ano]).sort((a, b) => b.g[ano][0] - a.g[ano][0]).slice(0, 10)
    return { partes: [...m.entries()].sort((a, b) => b[1] - a[1]), total, comGasto, top }
  }, [lista, ano])

  // Total por ano de todos os senadores (contexto histórico)
  const porAno = useMemo(() => indice.anosCeaps.map((a) => ({
    chave: a, rotulo: String(a).slice(2),
    valor: indice.senadores.reduce((acc, s) => acc + (s.g && s.g[a] ? s.g[a][0] : 0), 0),
  })), [indice])

  const maxTop = top.length ? top[0].g[ano][0] : 1

  // Membros da Mesa Diretora entre os senadores listados
  const mesa = lista.filter((s) => s.cg)
  const gastoMesa = mesa.reduce((acc, s) => acc + (s.g && s.g[ano] ? s.g[ano][0] : 0), 0)

  return (
    <section className="painel resumo" aria-label="Resumo geral">
      <h2 className="secao-titulo">Cota parlamentar em {ano}: {moeda.format(total)}</h2>
      <p className="nota">
        Soma dos reembolsos de {comGasto} {comGasto === 1 ? escopoTexto.replace('senadores', 'senador') : escopoTexto}
        {comGasto ? ` · média de ${moeda.format(total / comGasto)} por senador` : ''}.
      </p>
      {mesa.length > 0 && (
        <p className="nota">
          Mesa Diretora: <strong>{moeda.format(gastoMesa)}</strong> dos {mesa.length} membros listados
          {total ? ` (${pct(gastoMesa / total)} do total)` : ''}.
        </p>
      )}

      <div className="resumo-colunas">
        <div>
          <h3>Por categoria</h3>
          <BarraCategorias partes={partes} categorias={indice.categorias} altura={14} />
          <table className="tabela-categorias">
            <tbody>
              {partes.map(([c, v]) => (
                <tr key={c} title={indice.categorias[c]}>
                  <td><span className="amostra" style={{ background: corCategoria(c) }} />{rotuloCategoria(indice.categorias[c])}</td>
                  <td className="num">{moeda.format(v)}</td>
                  <td className="num fraco">{pct(v / (total || 1))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <h3>Maiores gastos em {ano}</h3>
          <ol className="ranking">
            {top.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onAbrir(s.id)}>
                  <span className="ranking-nome">{s.n} <span className="fraco">{[s.p, s.uf].filter(Boolean).join('-')}</span><CargoMesa senador={s} /></span>
                  <span className="ranking-valor">{moedaCurta.format(s.g[ano][0])}</span>
                  <span className="ranking-barra"><span style={{ width: `${(s.g[ano][0] / maxTop) * 100}%` }} /></span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div>
          <h3>Total da cota por ano</h3>
          <Colunas itens={porAno} selecionado={ano} formatar={(v) => moeda.format(v)} />
          <p className="nota">Todos os senadores que receberam reembolsos em cada ano (inclusive suplentes em exercício).</p>
        </div>
      </div>
      <details className="legenda-detalhes">
        <summary>Legenda das cores</summary>
        <LegendaCategorias categorias={indice.categorias} />
      </details>
    </section>
  )
}
