import { useMemo, useState } from 'react'
import { carregarMaterias, useCarga, useFonte } from '../dados.js'
import { Carregando, Erro, Segmentado, useMaisItens } from './ui.jsx'
import { data, inteiro, linkMateria } from '../formato.js'

const tipoGrupo = (t) =>
  /Projeto|Proposta de Emenda|Medida Provis/i.test(t) ? 'projetos' : /Requerimento/i.test(t) ? 'requerimentos' : 'outros'

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function Materias({ senador: s }) {
  const { modo } = useFonte()
  // no modo ao vivo as matérias são baixadas da API ao abrir esta aba
  const { dados, erro, carregando } = useCarga(() => (s.mt || modo === 'api' ? carregarMaterias(s.id) : Promise.resolve([])), [s.id])
  const [tipo, setTipo] = useState('projetos')
  const [autoria, setAutoria] = useState('principal')
  const [situacao, setSituacao] = useState('todas')
  const [busca, setBusca] = useState('')

  const filtradas = useMemo(() => {
    if (!dados) return []
    const termo = normalizar(busca.trim())
    return dados.filter((m) =>
      (tipo === 'todos' || tipoGrupo(m.t) === tipo) &&
      (autoria === 'todas' || m.p) &&
      (situacao === 'todas' || (situacao === 'tramitando' ? m.tr : situacao === 'normas' ? m.n || /NORMA JUR/i.test(m.s) : false)) &&
      (!termo || normalizar(`${m.i} ${m.e} ${m.c || ''}`).includes(termo)))
  }, [dados, tipo, autoria, situacao, busca])

  if (carregando) return <Carregando texto={modo === 'api' ? 'Consultando as matérias na API do Senado…' : 'Carregando matérias…'} />
  if (erro) return <Erro erro={erro} />
  if (!s.mt) return <div className="nota">Nenhuma matéria de autoria deste senador encontrada na API do Senado.</div>

  const r = s.mt
  return (
    <div>
      <div className="detalhe-bloco">
        <div className="numeros">
          <div><strong>{inteiro.format(r.total)}</strong><span>matérias com a sua assinatura</span></div>
          <div><strong>{inteiro.format(r.principal)}</strong><span>como primeiro autor</span></div>
          <div><strong>{inteiro.format(r.projetosPrincipal)}</strong><span>projetos e PECs como primeiro autor</span></div>
          <div><strong>{inteiro.format(r.normas)}</strong><span>viraram norma jurídica</span></div>
          <div><strong>{inteiro.format(r.tramitando)}</strong><span>em tramitação</span></div>
        </div>
        <p className="nota">Inclui coautorias (por exemplo, PECs assinadas por vários senadores) e matérias de antes de 2007.</p>
      </div>

      <div className="detalhe-bloco">
        <div className="controles-linha esquerda">
          <Segmentado rotulo="Tipo" valor={tipo} onChange={setTipo}
            opcoes={[['projetos', 'Projetos e PECs'], ['requerimentos', 'Requerimentos'], ['outros', 'Outros'], ['todos', 'Todos']]} />
          <Segmentado rotulo="Autoria" valor={autoria} onChange={setAutoria}
            opcoes={[['principal', 'Primeiro autor'], ['todas', 'Também coautoria']]} />
          <label className="controle">
            <span>Situação</span>
            <select value={situacao} onChange={(e) => setSituacao(e.target.value)}>
              <option value="todas">Todas</option>
              <option value="tramitando">Em tramitação</option>
              <option value="normas">Viraram norma jurídica</option>
            </select>
          </label>
          <label className="controle busca">
            <span>Pesquisar</span>
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Número ou assunto" />
          </label>
        </div>
        <p className="nota">{filtradas.length} matérias</p>
        <ListaMaterias key={`${tipo}|${autoria}|${situacao}|${busca}`} lista={filtradas} />
      </div>
    </div>
  )
}

function ListaMaterias({ lista }) {
  const { visiveis, restantes, mais } = useMaisItens(lista, 30)
  if (!lista.length) return <div className="nota">Nenhuma matéria com esse filtro.</div>
  return (
    <>
      <ul className="lista-itens">
        {visiveis.map((m) => {
          const link = linkMateria(m.cm)
          return (
            <li key={m.id}>
              <div className="item-cab">
                <span className="fraco nowrap">{data(m.d)}</span>
                {link ? <a href={link} target="_blank" rel="noreferrer"><strong>{m.i}</strong></a> : <strong>{m.i}</strong>}
                <span className="fraco">{m.t}</span>
                {!m.p && <span className="etiqueta">coautor</span>}
                {m.tr && <span className="etiqueta etiqueta-azul">em tramitação</span>}
              </div>
              <div className="item-texto">{m.e}</div>
              {(m.s || m.n) && <div className="fraco item-texto">{m.n || m.s.charAt(0) + m.s.slice(1).toLowerCase()}</div>}
            </li>
          )
        })}
      </ul>
      {restantes > 0 && <button type="button" className="botao" onClick={mais}>Mostrar mais ({restantes} restantes)</button>}
    </>
  )
}
