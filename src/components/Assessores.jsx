// Aba "Assessores": servidores lotados no gabinete (Brasília) e nos escritórios de apoio (no
// estado) do senador, com os valores pagos a cada um no mês mais recente publicado pelo Senado.
import { useMemo, useState } from 'react'
import { carregarAssessores, useCarga, useFonte } from '../dados.js'
import { Carregando, Erro, Segmentado, useMaisItens } from './ui.jsx'
import { MESES, inteiro, moeda, pct } from '../formato.js'
import { LIMITE_COMISSIONADOS, verbaGabinete } from '../gabinete.js'

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const rotuloMes = (aaaamm) => {
  const [a, m] = String(aaaamm || '').split('-').map(Number)
  return a && m ? `${MESES[m - 1]}/${a}` : ''
}
const titulo = (s) => String(s || '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (x, a, b) => a + b.toUpperCase())

export default function Assessores({ senador: s }) {
  const { modo } = useFonte()
  const { dados, erro, carregando } = useCarga(() => (s.as || modo === 'api' ? carregarAssessores(s.id) : Promise.resolve(null)), [s.id])
  const [local, setLocal] = useState('todos')
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState('bruto')

  const filtrados = useMemo(() => {
    if (!dados) return []
    const termo = normalizar(busca.trim())
    const l = dados.lista.filter((a) => (local === 'todos' || a.l === local) && (!termo || normalizar(`${a.n} ${a.c}`).includes(termo)))
    if (ordem === 'nome') l.sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'))
    else l.sort((a, b) => (b.r ? b.r[ordem] : -Infinity) - (a.r ? a.r[ordem] : -Infinity))
    return l
  }, [dados, local, busca, ordem])

  if (carregando) return <Carregando texto={modo === 'api' ? 'Consultando os assessores e a remuneração no Senado…' : 'Carregando assessores…'} />
  if (erro) return <Erro erro={erro} />
  if (!dados || !dados.lista.length) {
    return <div className="nota">{s.ex ? 'Nenhum assessor encontrado para este senador na lista de servidores ativos do Senado.' : 'O Senado só publica os assessores dos senadores em exercício.'}</div>
  }

  const soma = (campo) => filtrados.reduce((t, a) => t + (a.r ? a.r[campo] : 0), 0)
  const semValor = filtrados.filter((a) => !a.r).length
  const nGab = dados.lista.filter((a) => a.l === 'g').length
  const nEsc = dados.lista.length - nGab

  return (
    <div>
      <div className="detalhe-bloco">
        <div className="numeros">
          <div><strong>{inteiro.format(dados.lista.length)}</strong><span>assessores ({nGab} no gabinete, {nEsc} em escritórios de apoio)</span></div>
          <div><strong>{moeda.format(soma('bruto'))}</strong><span>remuneração bruta em {rotuloMes(dados.mes)}{local !== 'todos' || busca ? ' (com o filtro)' : ''}</span></div>
          <div><strong>{moeda.format(soma('liquido'))}</strong><span>líquido pago em {rotuloMes(dados.mes)}</span></div>
          <div><strong>{moeda.format(soma('auxilios'))}</strong><span>auxílios e indenizações em {rotuloMes(dados.mes)}</span></div>
        </div>
        {(() => {
          const comissionados = dados.lista.filter((a) => /COMISSION/i.test(a.v))
          const bruto = comissionados.reduce((t, a) => t + (a.r ? a.r.bruto : 0), 0)
          const verba = verbaGabinete().mensal
          return (
            <div className="uso-cota" title="Comissionados contam para o limite de 50 por gabinete e para a verba de gabinete. Membros da Mesa e líderes têm estrutura adicional.">
              <div className="barra" style={{ height: 8 }}>
                <div className="barra-preenchida" style={{ width: `${Math.min(bruto / verba, 1) * 100}%` }}><span style={{ width: '100%', background: bruto > verba ? '#c2452d' : '#1d4f9e' }} /></div>
              </div>
              <span className="nota nota-esquerda">
                <strong>{comissionados.length}</strong> comissionados de até {LIMITE_COMISSIONADOS} · remuneração bruta dos comissionados em {rotuloMes(dados.mes)}:{' '}
                {moeda.format(bruto)} de {moeda.format(verba)} da verba de gabinete ({pct(bruto / verba)})
              </span>
            </div>
          )
        })()}
        <p className="nota nota-esquerda">
          Servidores lotados no gabinete do senador (Brasília) e nos escritórios de apoio (no estado), segundo a lista de servidores
          ativos do Senado, e os valores da folha de pagamento de {rotuloMes(dados.mes) || 'mês mais recente'} (folha normal e suplementar).
          Bruto: remuneração básica, vantagens, função e gratificações; líquido: depois de impostos e previdência; auxílios: alimentação,
          saúde, diárias e outras indenizações.
          {semValor > 0 && ` ${semValor} sem valor no mês: admitidos depois da folha publicada ou com nome repetido entre os servidores (para não atribuir o salário de outra pessoa).`}
        </p>
      </div>

      <div className="detalhe-bloco">
        <div className="controles-linha esquerda">
          <Segmentado rotulo="Local" valor={local} onChange={setLocal}
            opcoes={[['todos', 'Todos'], ['g', `Gabinete (${nGab})`], ['e', `Escritórios de apoio (${nEsc})`]]} />
          <label className="controle busca">
            <span>Pesquisar</span>
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou cargo" />
          </label>
          <label className="controle">
            <span>Ordem</span>
            <select value={ordem} onChange={(e) => setOrdem(e.target.value)}>
              <option value="bruto">Maior remuneração bruta</option>
              <option value="liquido">Maior valor líquido</option>
              <option value="nome">Nome</option>
            </select>
          </label>
        </div>
        <ListaAssessores key={`${local}|${busca}|${ordem}`} lista={filtrados} />
      </div>
    </div>
  )
}

function ListaAssessores({ lista }) {
  const { visiveis, restantes, mais } = useMaisItens(lista, 50)
  if (!lista.length) return <div className="nota">Nenhum assessor com esse filtro.</div>
  return (
    <>
      <div className="tabela-rolagem">
        <table className="tabela">
          <thead>
            <tr><th>Nome</th><th>Cargo ou função</th><th>Local</th><th className="num">Bruto</th><th className="num">Líquido</th><th className="num">Auxílios</th></tr>
          </thead>
          <tbody>
            {visiveis.map((a, i) => (
              <tr key={`${a.n}-${i}`}>
                <td>{titulo(a.n)}<div className="fraco detalhamento">{a.v === 'EFETIVO' ? 'Servidor efetivo' : a.v === 'COMISSIONADO' ? 'Comissionado' : titulo(a.v)}{a.a ? ` · desde ${a.a}` : ''}</div></td>
                <td>{titulo(a.c)}</td>
                <td className="nowrap">{a.l === 'g' ? 'Gabinete' : 'Escritório'}</td>
                {a.r
                  ? <><td className="num nowrap">{moeda.format(a.r.bruto)}</td><td className="num nowrap">{moeda.format(a.r.liquido)}</td><td className="num nowrap">{moeda.format(a.r.auxilios)}</td></>
                  : <td colSpan={3} className="fraco" title={a.h ? 'Há mais de um servidor com este nome' : 'Sem lançamento na folha do mês'}>{a.h ? 'nome repetido: valor não identificado' : 'sem valor no mês'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {restantes > 0 && <button type="button" className="botao" onClick={mais}>Mostrar mais ({restantes} restantes)</button>}
    </>
  )
}
