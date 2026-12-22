import { useMemo, useState } from 'react'
import { carregarVotacoes, carregarVotos, useCarga, useFonte } from '../dados.js'
import { Carregando, Erro, NotaAnosAoVivo, Segmentado, useMaisItens } from './ui.jsx'
import { OpcoesPeriodo, opcoesDePeriodo, periodoPadrao } from '../periodos.jsx'
import { GRUPOS_VOTO, RESULTADOS, data, grupoDoVoto, inteiro, linkMateria, pct, rotuloVoto } from '../formato.js'

const BarraVotos = ({ contagem }) => {
  const total = GRUPOS_VOTO.reduce((a, [k]) => a + (contagem[k] || 0), 0)
  if (!total) return null
  return (
    <>
      <div className="barra" style={{ height: 14 }}>
        <div className="barra-preenchida" style={{ width: '100%' }}>
          {GRUPOS_VOTO.map(([k, rot, cor]) => contagem[k] ? (
            <span key={k} style={{ width: `${(contagem[k] / total) * 100}%`, background: cor }} title={`${rot}: ${contagem[k]}`} />
          ) : null)}
        </div>
      </div>
      <ul className="legenda">
        {GRUPOS_VOTO.map(([k, rot, cor]) => contagem[k] ? (
          <li key={k}><span className="amostra" style={{ background: cor }} />{rot}: <strong>{inteiro.format(contagem[k])}</strong> <span className="fraco">({pct(contagem[k] / total)})</span></li>
        ) : null)}
      </ul>
    </>
  )
}

const contar = (lista) => lista.reduce((acc, [, , sigla]) => {
  const g = grupoDoVoto(sigla)
  acc[g] = (acc[g] || 0) + 1
  return acc
}, {})

export default function Votacoes({ senador: s }) {
  const { modo } = useFonte()
  // no modo ao vivo, os votos mudam quando mais anos são baixados
  const { dados: votos, erro, carregando } = useCarga(() => (s.vt ? carregarVotos(s.id) : Promise.resolve([])), [s.id, s.vt && s.vt.total])
  const anosTodos = s.vt ? s.vt.anos : []
  // Período: mandato atual (padrão), outro mandato, uma legislatura ou tudo
  const opcoes = opcoesDePeriodo(anosTodos, s.md)
  const [periodo, setPeriodo] = useState(() => periodoPadrao(opcoes, null))
  const escopo = opcoes.porChave.get(periodo) || opcoes.todas
  const anos = escopo.anos
  const [escolhido, setAno] = useState(null)
  const ano = anos.includes(escolhido) ? escolhido : anos[anos.length - 1]

  if (!s.vt) {
    return (
      <div>
        <div className="nota">Nenhum voto nominal no Plenário registrado para este senador {modo === 'api' ? 'nos anos carregados' : 'desde 2007'}.</div>
        <NotaAnosAoVivo tipo="votacoes" />
      </div>
    )
  }
  if (carregando) return <Carregando texto="Carregando votos…" />
  if (erro) return <Erro erro={erro} />

  const doPeriodo = votos.filter((v) => anos.includes(v[0]))
  return (
    <div>
      <div className="detalhe-bloco">
        <div className="controles-linha esquerda">
          <label className="controle">
            <span>Período</span>
            <select value={escopo.chave} onChange={(e) => { setPeriodo(e.target.value); setAno(null) }}>
              <OpcoesPeriodo opcoes={opcoes} />
            </select>
          </label>
        </div>
        <h3>
          Votações nominais · {escopo.tipo === 'todas' ? 'todo o período' : escopo.curto}{' '}
          <span className="fraco">· {inteiro.format(doPeriodo.length)} votos{anos.length > 1 ? ` de ${anos[0]} a ${anos[anos.length - 1]}` : anos.length ? ` em ${anos[0]}` : ''}</span>
        </h3>
        <BarraVotos contagem={contar(doPeriodo)} />
        <NotaAnosAoVivo tipo="votacoes" />
        <p className="nota">
          Votações nominais do Plenário em que o senador constou na lista de votantes. "Presente sem voto" inclui quem
          presidiu a sessão; "Ausente" inclui licenças e missões oficiais (justificadas ou não).
        </p>
      </div>
      <div className="detalhe-bloco">
        <div className="controles-linha esquerda">
          <label className="controle">
            <span>Ano ({escopo.tipo === 'mandato' ? 'do mandato' : escopo.tipo === 'legislatura' ? 'da legislatura' : 'todos'})</span>
            <select value={ano} onChange={(e) => setAno(Number(e.target.value))}>
              {anos.slice().reverse().map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
        </div>
        <VotacoesDoAno key={ano} ano={ano} votos={votos.filter((v) => v[0] === ano)} />
      </div>
    </div>
  )
}

function VotacoesDoAno({ ano, votos }) {
  const { dados: votacoes, erro, carregando } = useCarga(() => carregarVotacoes(ano), [ano])
  const [filtro, setFiltro] = useState('todos')

  const linhas = useMemo(() => {
    if (!votacoes) return []
    const porId = new Map(votacoes.map((v) => [v.id, v]))
    return votos
      .map(([, id, sigla]) => ({ v: porId.get(id), sigla, grupo: grupoDoVoto(sigla) }))
      .filter((l) => l.v)
      .sort((a, b) => b.v.d.localeCompare(a.v.d))
  }, [votacoes, votos])

  if (carregando) return <Carregando texto={`Carregando as votações de ${ano}…`} />
  if (erro) return <Erro erro={erro} />

  const contagem = linhas.reduce((acc, l) => ((acc[l.grupo] = (acc[l.grupo] || 0) + 1), acc), {})
  const filtradas = filtro === 'todos' ? linhas : linhas.filter((l) => l.grupo === filtro)

  return (
    <>
      <h3>{ano} <span className="fraco">· {linhas.length} votações</span></h3>
      <BarraVotos contagem={contagem} />
      <Segmentado rotulo="Filtrar por voto" valor={filtro} onChange={setFiltro}
        opcoes={[['todos', 'Todos'], ...GRUPOS_VOTO.filter(([k]) => contagem[k]).map(([k, r]) => [k, r])]} />
      <ListaVotacoes key={filtro} linhas={filtradas} />
    </>
  )
}

function ListaVotacoes({ linhas }) {
  const { visiveis, restantes, mais } = useMaisItens(linhas, 30)
  if (!linhas.length) return <div className="nota">Nenhuma votação com esse filtro.</div>
  return (
    <>
      <ul className="lista-itens">
        {visiveis.map(({ v, sigla, grupo }) => {
          const link = linkMateria(v.cm)
          return (
            <li key={v.id} className="item-votacao">
              <div className="item-cab">
                <span className="fraco nowrap">{data(v.d)}</span>
                {link ? <a href={link} target="_blank" rel="noreferrer"><strong>{v.m}</strong></a> : <strong>{v.m}</strong>}
                {v.r && <span className="etiqueta">{RESULTADOS[v.r] || v.r}</span>}
                {v.s && <span className="etiqueta">secreta</span>}
                <span className={`voto voto-${grupo}`} title={sigla}>{rotuloVoto(sigla)}</span>
              </div>
              {v.e && <div className="item-texto">{v.e}</div>}
              {v.ds && <div className="fraco item-texto">{v.ds}</div>}
            </li>
          )
        })}
      </ul>
      {restantes > 0 && <button type="button" className="botao" onClick={mais}>Mostrar mais ({restantes} restantes)</button>}
    </>
  )
}
