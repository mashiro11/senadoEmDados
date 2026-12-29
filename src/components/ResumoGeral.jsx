import { useMemo, useState } from 'react'
import { BarraCategorias, CargoMesa, Colunas } from './ui.jsx'
import { HistoricoComDocumento } from './Historico.jsx'
import { HISTORICO_COTA } from '../historico.js'
import { ESTADOS, corCategoria, dataHora, moeda, moedaCurta, pct, rotuloCategoria } from '../formato.js'
import { ATO_ATUAL, URL_ATO_ATUAL, URL_ATO_2023, VIGENCIA_ATUAL, cotaAtual, resumoCotaAtual } from '../cota.js'

export default function ResumoGeral({ indice, lista, ano, anosDisponiveis, onAno, escopoTexto, onAbrir }) {
  const [aberto, setAberto] = useState(false)
  const { partes, total, comGasto, emExercicio, top } = useMemo(() => {
    const m = new Map()
    let total = 0
    let comGasto = 0
    let emExercicio = 0
    for (const s of lista) {
      const g = s.g && s.g[ano]
      if (!g) continue
      comGasto++
      if (s.ex) emExercicio++
      total += g[0]
      for (const [c, v] of g[1]) m.set(c, (m.get(c) || 0) + v)
    }
    const top = lista.filter((s) => s.g && s.g[ano]).sort((a, b) => b.g[ano][0] - a.g[ano][0]).slice(0, 10)
    return { partes: [...m.entries()].sort((a, b) => b[1] - a[1]), total, comGasto, emExercicio, top }
  }, [lista, ano])

  // Total por ano de todos os senadores: o gráfico principal, que também escolhe o ano dos blocos abaixo.
  // No modo ao vivo, os anos ainda não baixados aparecem vazios e são baixados ao clicar.
  const porAno = useMemo(() => (anosDisponiveis || indice.anosCeaps).map((a) => {
    const m = new Map()
    let valor = 0
    for (const s of indice.senadores) {
      if (!s.g || !s.g[a]) continue
      valor += s.g[a][0]
      for (const [c, v] of s.g[a][1]) m.set(c, (m.get(c) || 0) + v)
    }
    const carregado = indice.anosCeaps.includes(a)
    return { chave: a, rotulo: String(a), valor, partes: [...m.entries()], dica: carregado ? String(a) : `${a} (clique para baixar)` }
  }), [indice, anosDisponiveis])

  const maxTop = top.length ? top[0].g[ano][0] : 1

  // Membros da Mesa Diretora entre os senadores listados
  const mesa = lista.filter((s) => s.cg)
  const gastoMesa = mesa.reduce((acc, s) => acc + (s.g && s.g[ano] ? s.g[ano][0] : 0), 0)

  return (
    <section className="painel resumo" aria-label="Resumo geral">
      <h2 className="secao-titulo">Cota parlamentar (CEAPS)</h2>

      {/* Resumo: total do ano escolhido (por padrão, o último) e a data da atualização; o restante em "Detalhes" */}
      <div className="resumo-cota-linha">
        <div>
          <div className="resumo-cota-total">Total da cota no ano {ano}: <strong>{moeda.format(total)}</strong></div>
          <div className="nota nota-esquerda">
            {indice.atualizacaoCeaps && indice.atualizacaoCeaps[ano]
              ? <>Última atualização: {indice.atualizacaoCeaps[ano]} (dados do Senado)</>
              : <>Última atualização: {dataHora(indice.geradoEm)}</>}
          </div>
        </div>
        <button type="button" className={`botao-detalhes${aberto ? ' ativo' : ''}`} aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
          {aberto ? 'Ocultar' : 'Detalhes'}
        </button>
      </div>

      {aberto && <>
      <div className="grafico-principal">
        <h3>Total da cota por ano <span className="fraco">· clique num ano para ver as categorias e os maiores gastos daquele ano</span></h3>
        <Colunas itens={porAno} selecionado={ano} onSelect={onAno} categorias={indice.categorias} formatar={(v) => moeda.format(v)} />
        <p className="nota">Soma de todos os senadores que receberam reembolsos em cada ano (inclusive suplentes em exercício); cada coluna é dividida por categoria.</p>
      </div>

      <h3 className="ano-escolhido">{ano}: {moeda.format(total)}</h3>
      <p className="nota">
        {comGasto === 0 ? 'Nenhum reembolso registrado.' : (
          <>
            Reembolsos a <strong>{comGasto}</strong> {comGasto === 1 ? 'pessoa' : 'pessoas'} que exerceram o mandato em {ano}:{' '}
            {emExercicio} {emExercicio === 1 ? 'está' : 'estão'} em exercício hoje
            {comGasto - emExercicio > 0 && <> e {comGasto - emExercicio} {comGasto - emExercicio === 1 ? 'deixou' : 'deixaram'} o exercício
              (titulares licenciados, afastados ou que saíram, e suplentes que já devolveram a cadeira)</>}.
            {comGasto > CADEIRAS && <> Por isso o número passa das {CADEIRAS} cadeiras.</>}
          </>
        )}
      </p>
      <p className="nota">
        A cota é <strong>da cadeira, não da pessoa</strong>: o titular não usa a cota enquanto o suplente exerce o mandato,
        e o suplente usa o saldo do mês proporcional aos dias em exercício (Ato da Comissão Diretora nº 3/2003, art. 2º).
        Por isso a média é calculada por cadeira: <strong>{moeda.format(total / CADEIRAS)}</strong> por cadeira em {ano}{' '}
        ({moeda.format(total / CADEIRAS / mesesDoAno(ano))} por mês).
      </p>
      {mesa.length > 0 && (
        <p className="nota">
          Mesa Diretora: <strong>{moeda.format(gastoMesa)}</strong> dos {mesa.length} membros listados
          {total ? ` (${pct(gastoMesa / total)} do total)` : ''}.
        </p>
      )}

      <div className="resumo-colunas resumo-duas">
        <div>
          <h3>Por categoria em {ano}</h3>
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

      </div>
      </>}

    </section>
  )
}

/** Quanto cada senador pode gastar por mês (e por ano) com a cota, conforme o estado. */
const CADEIRAS = 81

/** Meses do ano já transcorridos (12 para anos passados). */
const mesesDoAno = (ano) => {
  const hoje = new Date()
  return ano === hoje.getFullYear() ? hoje.getMonth() + 1 : 12
}

const variacao = (x) => `${x >= 0 ? '+' : ''}${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

const UF_NOME = (uf) => ESTADOS[uf] || uf

/** Valor da cota de cada senador: resumo, histórico e tabela por estado (aberto em "Detalhes" no topo). */
export function ValorDaCota() {
  const r = resumoCotaAtual()
  const nome = (uf) => `${ESTADOS[uf] || uf}`
  return (
    <div className="cota-valor">
      <div className="numeros">
        <div>
          <strong>{moeda.format(r.media)}</strong>
          <span>por mês, em média · <b>{moeda.format(r.mediaAnual)}</b> por ano</span>
        </div>
        <div>
          <strong>{moeda.format(r.menor[1])}</strong>
          <span>menor valor mensal ({nome(r.menor[0])}) · <b>{moeda.format(r.menor[1] * 12)}</b> por ano</span>
        </div>
        <div>
          <strong>{moeda.format(r.maior[1])}</strong>
          <span>maior valor mensal ({nome(r.maior[0])}) · <b>{moeda.format(r.maior[1] * 12)}</b> por ano</span>
        </div>
      </div>
      <HistoricoComDocumento
        titulo="Histórico do valor da cota"
        rotuloValor="valor médio da cota"
        pontos={HISTORICO_COTA.map((p) => ({ ...p, valor: p.media, faixa: [p.menor[1], p.maior[1]] }))}
        detalhe={(p, ant) => (
          <div>
            Média de <strong>{moeda.format(p.media)}</strong> por mês
            {ant && <> ({variacao(p.media / ant.media - 1)} em relação ao valor anterior)</>};
            de {moeda.format(p.menor[1])} ({UF_NOME(p.menor[0])}) a {moeda.format(p.maior[1])} ({UF_NOME(p.maior[0])}).
          </div>
        )}
        nota="A linha é a média dos 27 estados; a faixa sombreada vai do menor ao maior valor estadual. Antes de 2011 a verba indenizatória e a de passagens aéreas eram separadas."
      />
      <p className="nota">
        O valor mensal varia com o estado do senador (custo das passagens até Brasília) e não se acumula de um ano para o outro.
        Valores vigentes desde {VIGENCIA_ATUAL} (<a href={URL_ATO_ATUAL} target="_blank" rel="noreferrer">{ATO_ATUAL}</a>);
        por ano = 12 meses.
      </p>
      <details className="legenda-detalhes">
        <summary>Valor da cota em cada estado</summary>
        <div className="tabela-rolagem">
          <table className="tabela tabela-cota">
            <thead><tr><th>Estado</th><th className="num">Por mês</th><th className="num">Por ano</th></tr></thead>
            <tbody>
              {Object.keys(ESTADOS).sort((a, b) => ESTADOS[a].localeCompare(ESTADOS[b], 'pt-BR')).map((uf) => {
                const c = cotaAtual(uf)
                return c && (
                  <tr key={uf}>
                    <td>{ESTADOS[uf]} <span className="fraco">({uf})</span></td>
                    <td className="num">{moeda.format(c.mensal)}</td>
                    <td className="num">{moeda.format(c.anual)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="nota nota-esquerda">
          O anexo do {ATO_ATUAL} não está publicado em texto no sistema de normas do Senado. Esta tabela aplica à tabela do{' '}
          <a href={URL_ATO_2023} target="_blank" rel="noreferrer">Ato da Comissão Diretora nº 2/2023</a> os reajustes nele previstos
          (6% em 2024 e 6,13% em 2025) e, quando maior, adota a cota do deputado federal do mesmo estado, a que o ato de 2025 se refere.
          O resultado confere com a média, o menor e o maior valor divulgados do ato.
        </p>
      </details>
    </div>
  )
}
