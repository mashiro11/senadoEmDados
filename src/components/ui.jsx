// Peças visuais pequenas reaproveitadas em várias telas.
import { useState } from 'react'
import { useFonte } from '../dados.js'
import { corCategoria, data, moeda, rotuloCategoria, pct } from '../formato.js'
import { corDaLegislatura, mandatoAtual, periodoDaSuplencia } from '../mandato.js'

/** Botões de escolha única (quebram linha em telas estreitas). */
export const Segmentado = ({ rotulo, opcoes, valor, onChange }) => (
  <div className="segmentado" role="group" aria-label={rotulo}>
    {opcoes.map(([v, texto]) => (
      <button type="button" key={v} className={v === valor ? 'ativo' : ''} aria-pressed={v === valor} onClick={() => onChange(v)}>
        {texto}
      </button>
    ))}
  </div>
)

/**
 * Barra horizontal dividida por categoria.
 * @param partes [[indiceCategoria, valor], ...]
 * @param escala largura total relativa (0–1), para comparar barras entre si
 */
export const BarraCategorias = ({ partes, categorias, escala = 1, altura = 12 }) => {
  const total = partes.reduce((a, [, v]) => a + Math.max(v, 0), 0)
  if (!total) return <div className="barra vazia" style={{ height: altura }} />
  return (
    <div className="barra" style={{ height: altura }}>
      <div className="barra-preenchida" style={{ width: `${Math.max(escala, 0.01) * 100}%` }}>
        {partes.filter(([, v]) => v > 0).sort((a, b) => a[0] - b[0]).map(([c, v]) => (
          <span key={c} style={{ width: `${(v / total) * 100}%`, background: corCategoria(c) }}
            title={`${rotuloCategoria(categorias[c])}: ${moeda.format(v)} (${pct(v / total)})`} />
        ))}
      </div>
    </div>
  )
}

export const LegendaCategorias = ({ categorias, usadas }) => (
  <ul className="legenda">
    {categorias.map((nome, i) => (usadas && !usadas.has(i) ? null : (
      <li key={i} title={nome}><span className="amostra" style={{ background: corCategoria(i) }} />{rotuloCategoria(nome)}</li>
    )))}
  </ul>
)

/**
 * Colunas verticais (gastos por ano ou por mês). Com `partes` em cada item
 * ([[indiceCategoria, valor], ...]) e `categorias`, cada coluna é dividida por categoria,
 * nas mesmas cores das barras horizontais; o detalhe aparece ao passar o mouse.
 */
export const Colunas = ({ itens, selecionado, onSelect, categorias, denso = false, formatar = (v) => moeda.format(v), cor = '#1d4f9e' }) => {
  const max = Math.max(...itens.map((i) => i.valor), 1)
  const dica = (i) => {
    const linhas = [`${i.dica || i.rotulo}: ${formatar(i.valor)}`]
    if (i.partes && categorias) {
      for (const [c, v] of i.partes.slice().sort((a, b) => b[1] - a[1])) {
        if (v) linhas.push(`${rotuloCategoria(categorias[c])}: ${formatar(v)} (${pct(v / (i.valor || 1))})`)
      }
    }
    return linhas.join('\n')
  }
  return (
    <div className={`colunas${selecionado != null && itens.some((i) => i.chave === selecionado) ? ' com-selecao' : ''}${denso ? ' densas' : ''}`}
      role={onSelect ? 'listbox' : undefined}>
      {itens.map((i) => {
        const altura = `${(Math.max(i.valor, 0) / max) * 100}%`
        const positivas = (i.partes || []).filter(([, v]) => v > 0).sort((a, b) => a[0] - b[0])
        const somaPositivas = positivas.reduce((a, [, v]) => a + v, 0)
        return (
          <button type="button" key={i.chave} className={`coluna${i.chave === selecionado ? ' ativa' : ''}`}
            onClick={onSelect ? () => onSelect(i.chave) : undefined} disabled={!onSelect}
            title={dica(i)} aria-selected={i.chave === selecionado}>
            <span className="coluna-area">
              {positivas.length && categorias ? (
                <span className="coluna-barra coluna-empilhada" style={{ height: altura }}>
                  {positivas.map(([c, v]) => (
                    <span key={c} style={{ height: `${(v / somaPositivas) * 100}%`, background: corCategoria(c) }} />
                  ))}
                </span>
              ) : (
                <span className="coluna-barra" style={{ height: altura, background: cor }} />
              )}
            </span>
            <span className="coluna-rotulo">{i.rotulo}</span>
          </button>
        )
      })}
    </div>
  )
}

export const Foto = ({ senador, tamanho = 64 }) => {
  const [erro, setErro] = useState(false)
  const iniciais = senador.n.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('')
  if (!senador.f || erro) return <div className="foto foto-iniciais" style={{ width: tamanho, height: tamanho * 1.25 }}>{iniciais}</div>
  return <img className="foto" src={senador.f} alt="" loading="lazy" width={tamanho} height={tamanho * 1.25} onError={() => setErro(true)} />
}

export const Carregando = ({ texto = 'Carregando…' }) => <div className="nota carregando">{texto}</div>
export const Erro = ({ erro }) => <div className="aviso">Não foi possível carregar os dados ({String(erro && erro.message || erro)}).</div>

/** Lista longa mostrada aos poucos. */
export const useMaisItens = (lista, passo = 50) => {
  const [n, setN] = useState(passo)
  return {
    visiveis: lista.slice(0, n),
    restantes: Math.max(lista.length - n, 0),
    mais: () => setN((x) => x + passo),
    reiniciar: () => setN(passo),
  }
}

/** No modo ao vivo: nota com os anos já baixados e botão para baixar os outros. */
export const NotaAnosAoVivo = ({ tipo }) => {
  const { modo, api, estado } = useFonte()
  const [pedido, setPedido] = useState(false)
  if (modo !== 'api' || !estado) return null
  const carregados = tipo === 'ceaps' ? estado.anosCeaps : estado.anosVotacoes
  const disponiveis = tipo === 'ceaps' ? estado.anosCeapsDisponiveis : estado.anosVotacoesDisponiveis
  const baixando = estado.carregando.some((c) => c.startsWith(tipo === 'ceaps' ? 'gastos' : 'votações'))
  if (tipo === 'ceaps' && estado.ceapsIndisponivel) return <div className="aviso-linha">Gastos indisponíveis neste servidor (sem o proxy da Transparência do Senado).</div>
  if (tipo === 'ceaps' && estado.ceapsErro) return <div className="aviso-linha">Os gastos não puderam ser baixados agora (veja o aviso no topo da página).</div>
  if (carregados.length >= disponiveis.length) return null
  return (
    <div className="aviso-linha aviso-modo">
      Dados ao vivo: {tipo === 'ceaps' ? 'gastos' : 'votações'} de {carregados.length} de {disponiveis.length} anos carregados.{' '}
      <button type="button" className="link" disabled={pedido || baixando} onClick={() => { setPedido(true); api.carregarAnos(tipo) }}>
        {pedido || baixando ? 'Baixando…' : `Carregar desde ${disponiveis[0]}`}
      </button>
    </div>
  )
}

/** Selo com o cargo atual na Mesa Diretora (titulares em azul, suplentes em contorno). */
export const CargoMesa = ({ senador, prefixo = false }) => {
  if (!senador || !senador.cg) return null
  const suplente = /suplente/i.test(senador.cg)
  return (
    <span className={`cargo-mesa${suplente ? ' cargo-mesa-suplente' : ''}`} title="Cargo atual na Mesa Diretora do Senado Federal">
      {prefixo ? `Mesa Diretora · ${senador.cg}` : senador.cg}
    </span>
  )
}

/**
 * Selo do mandato atual (ou do último), na cor da legislatura em que começou.
 * Compacto (cartão): "57ª · 2023–2031"; longo (tela do senador): "Mandato 2023–2031 · iniciado na 57ª legislatura".
 */
export const SeloMandato = ({ senador, longo = false }) => {
  const m = mandatoAtual(senador.md)
  if (!m) return null
  const cor = corDaLegislatura(m.leg)
  const quando = `${m.inicio}–${m.fim}`
  const titulo = `${m.atual ? 'Mandato atual' : 'Último mandato'}: ${m.inicio} a ${m.fim}, iniciado na ${m.leg}ª legislatura (eleição de ${m.inicio - 1})${m.titular ? '' : ', como suplente'}`
  return (
    <span className={`selo-mandato${m.atual ? '' : ' encerrado'}`} style={{ '--cor': cor }} title={titulo}>
      {longo
        ? <>{m.atual ? 'Mandato' : 'Último mandato'} {quando} · iniciado na {m.leg}ª legislatura{m.titular ? '' : ' · suplente'}</>
        : m.titular ? <>{m.leg}ª · {quando}</> : <>{m.leg}ª</>}
    </span>
  )
}

/** Cartão de suplente: selo à parte com o período da suplência ("supl. início | fim", fim só se já terminou). */
export const SeloSuplencia = ({ senador }) => {
  const m = mandatoAtual(senador.md)
  if (!m || m.titular) return null
  const ps = periodoDaSuplencia(m.suplencia)
  const titulo = ps
    ? `Suplente desde ${data(ps.inicio)}${ps.fim ? ` até ${data(ps.fim)}` : ''}`
    : 'Suplente (período de exercício não informado)'
  return (
    <span className="selo-mandato selo-suplencia" style={{ '--cor': corDaLegislatura(m.leg) }} title={titulo}>
      supl.{ps ? ` ${data(ps.inicio)}${ps.fim ? ` | ${data(ps.fim)}` : ''}` : ''}
    </span>
  )
}
