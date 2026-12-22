import { useEffect, useMemo, useState } from 'react'
import { FonteContext, carregarMeta, iniciarDados } from './dados.js'
import { ESTADOS, dataHora, moeda, presenca } from './formato.js'
import { Carregando, Segmentado } from './components/ui.jsx'
import ResumoGeral from './components/ResumoGeral.jsx'
import Grupo from './components/Grupo.jsx'
import Detalhe from './components/Detalhe.jsx'
import AvisoApi from './components/AvisoApi.jsx'
import MesaDiretora from './components/MesaDiretora.jsx'
import VerbaGabinete from './components/VerbaGabinete.jsx'
import MandatoSenado from './components/MandatoSenado.jsx'

const gastoNoAno = (s, ano) => (s.g && s.g[ano] ? s.g[ano][0] : 0)
const gastoNaCategoria = (s, ano, c) => {
  const a = s.g && s.g[ano]
  const p = a && a[1].find(([i]) => i === c)
  return p ? p[1] : 0
}

const valorDeOrdenacao = (s, criterio, ano) => {
  if (criterio === 'gasto') return gastoNoAno(s, ano)
  if (criterio === 'presenca') return presenca(s.vt) ?? -1
  if (criterio === 'materias') return s.mt ? s.mt.projetosPrincipal : 0
  if (criterio.startsWith('cat:')) return gastoNaCategoria(s, ano, Number(criterio.slice(4)))
  return null
}

export const ordenar = (lista, criterio, direcao, ano) => {
  const sinal = direcao === 'asc' ? 1 : -1
  return lista.slice().sort((a, b) => {
    if (criterio === 'nome') return sinal * a.n.localeCompare(b.n, 'pt-BR')
    const d = valorDeOrdenacao(a, criterio, ano) - valorDeOrdenacao(b, criterio, ano)
    return d ? sinal * d : a.n.localeCompare(b.n, 'pt-BR')
  })
}

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const forcarApiAtivo = () => new URLSearchParams(window.location.search).get('fonte') === 'api'

const idDoHash = () => {
  const m = /^#senador\/([\w-]+)/.exec(window.location.hash)
  return m ? m[1] : null
}

export default function App() {
  const [indice, setIndice] = useState(null)
  const [fonte, setFonte] = useState({ modo: null, api: null, estado: null })
  const [erro, setErro] = useState(null)
  const [meta, setMeta] = useState(null)
  const carregando = !indice && !erro

  useEffect(() => {
    // Arquivos gerados (public/dados) ou, sem eles, a API do Senado ao vivo
    iniciarDados((novo, estado) => {
      if (novo) setIndice(novo)
      setFonte((f) => ({ ...f, modo: 'api', estado }))
    })
      .then(({ modo, indice: ind, api }) => {
        setIndice(ind)
        setFonte((f) => ({ ...f, modo, api: api || null, estado: api ? api.estado() : null }))
        if (modo === 'arquivos') carregarMeta().then(setMeta)
      })
      .catch(setErro)
  }, [])

  const [ano, setAno] = useState(null)
  const [escopo, setEscopo] = useState('exercicio') // exercicio | ano
  const [agrupar, setAgrupar] = useState('uf') // uf | p | todos
  const [criterio, setCriterio] = useState('nome')
  const [direcao, setDirecao] = useState('asc')
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(idDoHash)

  useEffect(() => {
    const f = () => setAberto(idDoHash())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])

  // Ano padrão: o mais recente com gastos. No modo ao vivo, todos os anos podem ser escolhidos
  // (o ano é baixado quando escolhido).
  const aoVivo = fonte.modo === 'api'
  const anosCarregados = indice ? indice.anosCeaps : []
  const anos = aoVivo && fonte.estado ? fonte.estado.anosCeapsDisponiveis : anosCarregados
  const anoSel = ano ?? (anosCarregados[anosCarregados.length - 1] || anos[anos.length - 1])
  const escolherAno = (a) => {
    setAno(a)
    if (aoVivo && fonte.api) fonte.api.carregarAnoCeaps(a).catch(() => null)
  }

  const lista = useMemo(() => {
    if (!indice) return []
    const termo = normalizar(busca.trim())
    return indice.senadores.filter((s) =>
      (escopo === 'exercicio' ? s.ex : gastoNoAno(s, anoSel) > 0) &&
      (!termo || normalizar(`${s.n} ${s.nc || ''}`).includes(termo)))
  }, [indice, escopo, anoSel, busca])

  const grupos = useMemo(() => {
    if (agrupar === 'todos') return [{ chave: 'todos', titulo: 'Todos os senadores', lista }]
    const m = new Map()
    for (const s of lista) {
      const k = s[agrupar] || '—'
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(s)
    }
    return [...m.entries()]
      .map(([k, l]) => ({ chave: k, titulo: agrupar === 'uf' ? `${ESTADOS[k] || k} (${k})` : k, lista: l }))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'))
  }, [lista, agrupar])

  const maxGasto = useMemo(() => Math.max(1, ...lista.map((s) => gastoNoAno(s, anoSel))), [lista, anoSel])

  const abrir = (id) => {
    window.location.hash = `senador/${id}`
  }
  const fechar = () => {
    history.replaceState(null, '', window.location.pathname + window.location.search)
    setAberto(null)
  }
  const senadorAberto = indice && aberto ? indice.senadores.find((s) => s.id === aberto) : null

  if (carregando) return <div className="pagina"><Carregando texto="Carregando dados do Senado…" /></div>
  if (erro || !indice) {
    return (
      <div className="pagina">
        <header className="pagina-cab"><h1>Senado em Dados</h1></header>
        <div className="aviso">
          Não há dados gerados e a API do Senado não respondeu ({String(erro && erro.message)}).
          Tente recarregar a página ou gere os dados com <code>npm run dados</code>. Detalhes no README.
        </div>
      </div>
    )
  }

  const ordenarLista = (l) => ordenar(l, criterio, direcao, anoSel)
  const escopoTexto = escopo === 'exercicio' ? 'senadores em exercício' : `senadores com gastos em ${anoSel}`

  return (
    <FonteContext.Provider value={fonte}>
    <div className="pagina">
      <header className="pagina-cab">
        <h1>Senado em Dados</h1>
        <p className="subtitulo">
          Gastos da cota parlamentar (CEAPS), votações nominais e matérias dos senadores, a partir dos{' '}
          <a href="https://www12.senado.leg.br/dados-abertos" target="_blank" rel="noreferrer">dados abertos do Senado Federal</a>.
        </p>
        <p className="nota">
          {aoVivo ? 'Dados consultados ao vivo na API do Senado' : `Dados gerados em ${dataHora(indice.geradoEm)}`}
          {indice.atualizacaoCeaps && indice.atualizacaoCeaps[anoSel] ? ` · gastos de ${anoSel} atualizados pelo Senado em ${indice.atualizacaoCeaps[anoSel]}` : ''}
          {meta && meta.parcial ? ' · amostra parcial (gerada com --max/--anos)' : ''}
        </p>
      </header>

      <MandatoSenado indice={indice} />

      <section className="painel controles" aria-label="Opções">
        <div className="controles-linha">
          <label className="controle">
            <span>Ano dos gastos</span>
            <select value={anoSel || ''} onChange={(e) => escolherAno(Number(e.target.value))}>
              {anos.slice().reverse().map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <Segmentado rotulo="Quais senadores" valor={escopo} onChange={setEscopo}
            opcoes={[['exercicio', 'Em exercício'], ['ano', `Todos com gastos em ${anoSel}`]]} />
        </div>
      </section>

      {aoVivo && <AvisoApi fonte={fonte} ano={anoSel} />}

      <MesaDiretora indice={indice} ano={anoSel} onAbrir={abrir} />

      <ResumoGeral indice={indice} lista={lista} ano={anoSel} escopoTexto={escopoTexto} onAbrir={abrir} />

      <VerbaGabinete indice={indice} onAbrir={abrir} />

      <section className="painel controles" aria-label="Lista de senadores">
        <div className="controles-linha">
          <span className="controles-rotulo">Agrupar por</span>
          <Segmentado rotulo="Agrupar por" valor={agrupar} onChange={setAgrupar}
            opcoes={[['uf', 'Estado'], ['p', 'Partido'], ['todos', 'Todos']]} />
          <label className="controle busca">
            <span>Pesquisar</span>
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome do senador" />
          </label>
        </div>
        <div className="controles-linha">
          <label className="controle">
            <span>Ordenar por</span>
            <select value={criterio} onChange={(e) => {
              const c = e.target.value
              setCriterio(c)
              setDirecao(c === 'nome' ? 'asc' : 'desc')
            }}>
              <option value="nome">Nome</option>
              <option value="gasto">Gasto total em {anoSel}</option>
              {indice.categorias.map((c, i) => <option key={i} value={`cat:${i}`}>Gasto: {c.length > 60 ? c.slice(0, 58) + '…' : c}</option>)}
              <option value="presenca">Presença nas votações</option>
              <option value="materias">Projetos como primeiro autor</option>
            </select>
          </label>
          <Segmentado rotulo="Direção" valor={direcao} onChange={setDirecao}
            opcoes={[['desc', criterio === 'nome' ? 'Z-A' : 'Maior primeiro'], ['asc', criterio === 'nome' ? 'A-Z' : 'Menor primeiro']]} />
        </div>
        <div className="nota">{lista.length} {escopoTexto}{busca ? ' encontrados' : ''} · soma dos gastos em {anoSel}: {moeda.format(lista.reduce((a, s) => a + gastoNoAno(s, anoSel), 0))}</div>
      </section>

      <section aria-label="Senadores">
        {grupos.length === 0 && <div className="nota">Nenhum senador encontrado.</div>}
        {grupos.map((g, i) => (
          <Grupo key={g.chave} grupo={g} par={i % 2 === 1} ano={anoSel} categorias={indice.categorias} porEstado={agrupar === 'uf'}
            ordenarLista={ordenarLista} maxGasto={maxGasto} criterio={criterio} onAbrir={abrir} />
        ))}
      </section>

      <footer className="rodape nota">
        Fontes: <a href="https://www12.senado.leg.br/transparencia/sen/sis/csv" target="_blank" rel="noreferrer">Transparência do Senado (CEAPS)</a> e{' '}
        <a href="https://legis.senado.leg.br/dadosabertos/api-docs/swagger-ui/index.html" target="_blank" rel="noreferrer">API de Dados Abertos Legislativos</a>.
        {' '}Os valores são os reembolsos informados pelo Senado; o site não altera nem audita os dados.
        {' '}{aoVivo
          ? (forcarApiAtivo() && <a href={window.location.pathname}>Usar os dados gerados</a>)
          : <a href="?fonte=api">Consultar a API do Senado ao vivo</a>}
      </footer>

      {senadorAberto && <Detalhe senador={senadorAberto} indice={indice} anoInicial={anoSel} onFechar={fechar} />}
    </div>
    </FonteContext.Provider>
  )
}
