// Aba "Gastos da cota" do senador — no mesmo formato do posicionamento-parlamentares:
//
//  1. escolha da legislatura (ou do mandato de 8 anos);
//  2. visualização: Todo o período · Por ano (gráfico por ano; clique escolhe o ano) ·
//     Por mês (anos do período para escolher; gráfico por mês; clique escolhe o mês);
//  3. divisão por categoria: uma categoria está sempre escolhida (por padrão, a de maior gasto);
//  4. gastos da categoria agrupados por fornecedor (CNPJ/CPF); clicar no fornecedor lista os gastos.
import { useMemo, useState } from 'react'
import { useFonte } from '../dados.js'
import { useDespesas } from './despesas.js'
import Veiculos, { useAnaliseVeiculos } from './Veiculos.jsx'
import Combustivel, { useAnaliseCombustivel } from './Combustivel.jsx'
import { Carregando, Colunas, Erro, LegendaCategorias, NotaAnosAoVivo, Segmentado } from './ui.jsx'
import ListaPorFornecedor from './ListaPorFornecedor.jsx'
import {
  MESES, PRIMEIRO_ANO_COMPROVANTE, PRIMEIRO_ANO_DETALHE, corCategoria, moeda, pct, rotuloCategoria,
} from '../formato.js'
import { anosDaLegislatura, legislaturaDoAno, opcoesDePeriodo } from '../periodos.js'
import { cotaAnual, cotaMensal } from '../cota.js'

// (A legislatura começa em fevereiro; os gastos de janeiro ficam com o ano em que ocorreram.)

/** Soma por categoria: [[categoria, valor], ...] */
const porCategoria = (linhas) => {
  const m = new Map()
  for (const l of linhas) m.set(l.cat, (m.get(l.cat) || 0) + l.valor)
  return [...m.entries()]
}

const somar = (lista) => lista.reduce((a, l) => a + l.valor, 0)
const ultimo = (lista) => lista[lista.length - 1]

/** Botões de legislatura (e de mandato), como no posicionamento-parlamentares. */
function EscolhaPeriodo({ senador: s, opcoes, valor, onChange }) {
  // todas as legislaturas em que o senador esteve (com ou sem gastos), da mais antiga para a mais nova
  const legs = [...new Set([...(s.leg || []), ...opcoes.legislaturas.map((l) => l.leg)])].filter((l) => l >= 53).sort((a, b) => a - b)
  return (
    <div className="escolha-periodo">
      <div className="escolha-titulo">Legislaturas</div>
      <div className="nota nota-esquerda">Em destaque, as legislaturas em que o senador teve gastos da cota. Clique para ver as despesas de cada uma.</div>
      <div className="botoes-periodo" role="group" aria-label="Legislatura">
        {legs.map((leg) => {
          const o = opcoes.porChave.get(`leg-${leg}`)
          const [inicio] = anosDaLegislatura(leg)
          const ativo = valor === `leg-${leg}`
          return (
            <button key={leg} type="button" className={`botao-periodo${ativo ? ' ativo' : ''}`} disabled={!o} aria-pressed={ativo}
              title={o ? `${leg}ª legislatura (fev/${inicio} a jan/${inicio + 4})` : 'Sem gastos da cota nesta legislatura'}
              onClick={() => onChange(`leg-${leg}`)}>
              <strong>{leg}ª{ativo ? ' ✓' : ''}</strong>
              <span>{inicio}–{inicio + 4}</span>
            </button>
          )
        })}
        {opcoes.mandatos.map((m) => {
          const ativo = valor === m.chave
          return (
            <button key={m.chave} type="button" className={`botao-periodo mandato${ativo ? ' ativo' : ''}`} aria-pressed={ativo}
              title={`${m.rotulo}: as duas legislaturas do mandato de 8 anos`} onClick={() => onChange(m.chave)}>
              <strong>{m.rotulo.startsWith('Mandato atual') ? 'Mandato atual' : 'Mandato'}{ativo ? ' ✓' : ''}</strong>
              <span>{m.inicio}–{m.fim}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Botões "Veículos alugados" e "Combustível" (só na categoria de locomoção): cada um abre a sua
 * comparação; uma exclamação vermelha no botão indica discrepância. As análises usam todos os anos.
 */
function PaineisLocomocao({ senador: s, indice, anos }) {
  const [aberto, setAberto] = useState(null) // 'veiculos' | 'combustivel' | null
  const { dados: linhas, erro, carregando } = useDespesas(s.id, anos)
  const veiculos = useAnaliseVeiculos(linhas, indice.categorias)
  const combustivel = useAnaliseCombustivel(linhas, indice.categorias, s.uf)
  const botoes = [
    ['veiculos', 'Veículos alugados', 'aluguel de cada veículo comparado ao valor na Tabela FIPE',
      veiculos.acimaDaFipe.length > 0, 'Há veículo com aluguel acima do valor na Tabela FIPE'],
    ['combustivel', 'Combustível', 'preço por litro e litros por mês comparados com a ANP',
      combustivel.alerta, 'Há meses com litros acima do limite ou preço por litro acima da ANP'],
  ]
  return (
    <div className="paineis-locomocao">
      <div className="botao-veiculos-linha">
        {botoes.map(([chave, rotulo, dica, alerta, porque]) => (
          <button key={chave} type="button" className={`botao-veiculos${aberto === chave ? ' ativo' : ''}`} aria-pressed={aberto === chave} aria-expanded={aberto === chave}
            title={alerta ? `${dica}. ${porque}.` : dica} onClick={() => setAberto(aberto === chave ? null : chave)}>
            {aberto === chave ? '▾' : '▸'} {rotulo}
            {alerta && <span className="exclamacao" aria-label={porque}>!</span>}
          </button>
        ))}
        <span className="fraco">comparações com a Tabela FIPE e com a ANP ({anos[0]}–{anos.at(-1)})</span>
      </div>
      {aberto && (
        <div className="painel-veiculos">
          {carregando && <Carregando texto="Carregando as despesas de todos os anos…" />}
          {erro && <Erro erro={erro} />}
          {linhas && aberto === 'veiculos' && <Veiculos analise={veiculos} anos={anos} senador={s} indice={indice} />}
          {linhas && aberto === 'combustivel' && <Combustivel {...combustivel} senador={s} indice={indice} anos={anos} />}
        </div>
      )}
    </div>
  )
}

export default function Gastos({ senador: s, indice, anoInicial }) {
  const { modo } = useFonte()
  const anos = Object.keys(s.g || {}).map(Number).sort((a, b) => a - b)
  const opcoes = opcoesDePeriodo(anos, s.md)

  const anoPadrao = anos.includes(anoInicial) ? anoInicial : ultimo(anos)
  const [periodo, setPeriodo] = useState(() => (anoPadrao != null ? `leg-${legislaturaDoAno(anoPadrao)}` : 'todas'))
  const [visao, setVisao] = useState('total') // total | ano | mes
  const [anoSel, setAno] = useState(anoPadrao ?? null)
  const [mesSel, setMes] = useState(null)
  const [cat, setCat] = useState(null) // categoria escolhida; null = a de maior gasto no período
  const [agrupar, setAgrupar] = useState(true)

  const escopo = opcoes.porChave.get(periodo) || opcoes.todas
  const anosDoEscopo = escopo.anos
  const { dados: linhas, erro, carregando } = useDespesas(s.id, anosDoEscopo)
  const todas = linhas || []

  // ano e mês efetivos: o escolhido, se houver dados; senão o mais recente
  const ano = anosDoEscopo.includes(anoSel) ? anoSel : ultimo(anosDoEscopo) ?? null
  const doAno = useMemo(() => todas.filter((l) => l.ano === ano), [todas, ano])
  const mesesComDados = [...new Set(doAno.filter((l) => l.valor !== 0).map((l) => l.mes))].sort((a, b) => a - b)
  const mes = mesesComDados.includes(mesSel) ? mesSel : ultimo(mesesComDados) ?? null

  // gastos do período visualizado
  const doPeriodo = useMemo(() => (visao === 'ano' ? doAno : visao === 'mes' ? doAno.filter((l) => l.mes === mes) : todas),
    [visao, todas, doAno, mes])
  const partesCategorias = useMemo(() => porCategoria(doPeriodo).sort((a, b) => b[1] - a[1]), [doPeriodo])
  const contagem = useMemo(() => {
    const m = new Map()
    for (const l of doPeriodo) m.set(l.cat, (m.get(l.cat) || 0) + 1)
    return m
  }, [doPeriodo])
  const catAtiva = cat != null && partesCategorias.some(([c]) => c === cat) ? cat : (partesCategorias[0] ? partesCategorias[0][0] : null)
  const daCategoria = useMemo(() => doPeriodo.filter((l) => l.cat === catAtiva)
    .sort((a, b) => (b.data || '').localeCompare(a.data || '') || b.ano - a.ano || b.mes - a.mes), [doPeriodo, catAtiva])

  if (!anos.length) {
    return (
      <div>
        <div className="nota">Sem gastos da cota parlamentar registrados{modo === 'api' ? ' nos anos carregados' : ''} (a série começa em 2008).</div>
        <NotaAnosAoVivo tipo="ceaps" />
      </div>
    )
  }

  const usadas = new Set(todas.map((l) => l.cat))
  const colunasAno = anosDoEscopo.map((a) => {
    const lista = todas.filter((l) => l.ano === a)
    return { chave: a, rotulo: String(a), valor: somar(lista), partes: porCategoria(lista) }
  })
  const colunasMes = MESES.map((nome, i) => {
    const lista = doAno.filter((l) => l.mes === i + 1)
    return { chave: i + 1, rotulo: nome.slice(0, 3), dica: `${nome}/${ano}`, valor: somar(lista), partes: porCategoria(lista) }
  })

  const total = somar(doPeriodo)
  const totalCategoria = somar(daCategoria)
  const rotuloPeriodo = visao === 'mes' && mes != null ? `${MESES[mes - 1]}/${ano}` : visao === 'ano' ? String(ano) : escopo.curto
  const limiteCota = visao === 'mes' && mes != null ? cotaMensal(s.uf, ano, mes) : visao === 'ano' ? cotaAnual(s.uf, ano) : null
  const comprovantes = anosDoEscopo.some((a) => a >= PRIMEIRO_ANO_COMPROVANTE)
  const detalhes = anosDoEscopo.some((a) => a >= PRIMEIRO_ANO_DETALHE)

  return (
    <div>
      <div className="detalhe-bloco">
        <EscolhaPeriodo senador={s} opcoes={opcoes} valor={escopo.chave} onChange={(v) => { setPeriodo(v); setAno(null); setMes(null) }} />
        <NotaAnosAoVivo tipo="ceaps" />
        <div className="abas-visao">
          <Segmentado rotulo="Visualização" valor={visao} onChange={setVisao}
            opcoes={[['total', 'Todo o período'], ['ano', 'Por ano'], ['mes', 'Por mês']]} />
        </div>
        {visao === 'mes' && anosDoEscopo.length > 0 && (
          <div className="anos-chips" role="group" aria-label="Ano">
            <span className="fraco">Ano:</span>
            {anosDoEscopo.map((a) => (
              <button key={a} type="button" className={`chip${a === ano ? ' ativo' : ''}`} aria-pressed={a === ano}
                onClick={() => { setAno(a); setMes(null) }}>{a}</button>
            ))}
          </div>
        )}
      </div>

      {carregando && <Carregando texto="Carregando as despesas…" />}
      {erro && <Erro erro={erro} />}
      {linhas && (
        <>
          {visao !== 'total' && (
            <div className="detalhe-bloco">
              <h3>
                {visao === 'ano' ? 'Total por ano' : `Total por mês em ${ano}`}
                <span className="fraco"> · clique {visao === 'ano' ? 'num ano' : 'num mês'} para detalhar</span>
              </h3>
              {visao === 'ano'
                ? <Colunas itens={colunasAno} selecionado={ano} onSelect={(a) => { setAno(a); setMes(null) }} categorias={indice.categorias} />
                : <Colunas itens={colunasMes} selecionado={mes} onSelect={setMes} categorias={indice.categorias} />}
              <LegendaCategorias categorias={indice.categorias} usadas={usadas} />
            </div>
          )}

          <div className="detalhe-bloco">
            <h3 className="total-filtro">
              {moeda.format(total)} <span className="fraco">· {doPeriodo.length} despesas · {rotuloPeriodo}</span>
            </h3>
            {limiteCota > 0 && (
              <div className="uso-cota" title="Gasto do período dividido pela cota do estado no mesmo período. Para quem exerceu só parte do período, a proporção é sobre o período inteiro.">
                <div className="barra" style={{ height: 8 }}>
                  <div className="barra-preenchida" style={{ width: `${Math.min(total / limiteCota, 1) * 100}%` }}><span style={{ width: '100%', background: total > limiteCota ? '#c2452d' : '#1d4f9e' }} /></div>
                </div>
                <span className="nota nota-esquerda">{pct(total / limiteCota)} da cota de {rotuloPeriodo} ({moeda.format(limiteCota)} para {s.uf})</span>
              </div>
            )}

            <h3>Por categoria <span className="fraco">· clique numa categoria para ver os gastos dela</span></h3>
            {partesCategorias.length === 0 ? <div className="nota nota-esquerda">Nenhum gasto neste período.</div> : (
              <div className="barras-categorias" role="list">
                {partesCategorias.map(([c, v]) => {
                  const ativa = catAtiva === c
                  const n = contagem.get(c) || 0
                  const maior = Math.max(partesCategorias[0][1], 1)
                  return (
                    <div key={c} role="listitem" className={`barra-cat${ativa ? ' ativa' : ''}`} tabIndex={0} aria-current={ativa || undefined}
                      title={`${indice.categorias[c]}: ${moeda.format(v)} (${pct(v / (total || 1))} do período, ${n} ${n === 1 ? 'gasto' : 'gastos'})`}
                      onClick={() => setCat(c)}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setCat(c))}>
                      <span className="barra-cat-rotulo">
                        <span className="amostra" style={{ background: corCategoria(c) }} />
                        {rotuloCategoria(indice.categorias[c])} <span className="fraco">({n})</span>
                      </span>
                      <span className="barra-cat-trilho">
                        <span className="barra-cat-valor" style={{ width: `${Math.max(v / maior, 0) * 100}%`, background: corCategoria(c) }} />
                      </span>
                      <span className="barra-cat-total num">{moeda.format(v)}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {catAtiva != null && (
            <div className="detalhe-bloco">
              <div className="controles-linha esquerda lista-cab">
                <h3>
                  <span className="amostra" style={{ background: corCategoria(catAtiva) }} />{rotuloCategoria(indice.categorias[catAtiva])}
                  <span className="fraco"> · {rotuloPeriodo}</span>
                </h3>
                <label className="agregar-opcao">
                  <input type="checkbox" checked={agrupar} onChange={(e) => setAgrupar(e.target.checked)} /> Agrupar por fornecedor
                </label>
              </div>
              <p className="nota nota-esquerda">
                {daCategoria.length} {daCategoria.length === 1 ? 'gasto' : 'gastos'}, total de {moeda.format(totalCategoria)}
                {total > 0 && ` (${pct(totalCategoria / total)} do período)`}.
              </p>
              <p className="nota nota-esquerda">
                {comprovantes
                  ? `"Comprovante" abre a despesa no Portal da Transparência do Senado, com a nota fiscal, o recibo ou a fatura digitalizados (a partir de ${PRIMEIRO_ANO_COMPROVANTE}, quando apresentados).`
                  : detalhes
                    ? `"Detalhes" abre a despesa no Portal da Transparência do Senado; os comprovantes digitalizados existem a partir de ${PRIMEIRO_ANO_COMPROVANTE}.`
                    : `O Senado só publica o detalhe de cada despesa a partir de ${PRIMEIRO_ANO_DETALHE}.`}
              </p>
              {/^Locomo/i.test(indice.categorias[catAtiva] || '') && <PaineisLocomocao senador={s} indice={indice} anos={anos} />}
              <ListaPorFornecedor key={`${escopo.chave}|${visao}|${ano}|${mes}|${catAtiva}`} lista={daCategoria} agrupar={agrupar}
                categorias={indice.categorias} senador={s.id} />
            </div>
          )}
        </>
      )}
    </div>
  )
}
