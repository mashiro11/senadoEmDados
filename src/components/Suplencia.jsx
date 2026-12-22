// Quadro de exercício do mandato, nos detalhes do senador:
//  - fora de exercício: quando e por que saiu;
//  - suplente: titular substituído, afastamentos do titular, início e término da suplência e os períodos;
//  - titular que se afastou: períodos em que exerceu e quem o substituiu (e em qual ordem de suplência).
import { data } from '../formato.js'
import { linhaDoExercicio, mandatoAtual, periodoDaSuplencia, rotuloSuplencia, saidaDoExercicio, teveAfastamento } from '../mandato.js'

const minuscula = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s)
const maiuscula = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

/** Link para o senador no site (se estiver nos dados) ou para o perfil no Senado. */
function LinkSenador({ id, nome, indice }) {
  if (!id) return <strong>{nome || 'não informado'}</strong>
  const noSite = indice.senadores.find((x) => x.id === id)
  return noSite
    ? <a href={`#senador/${id}`} title="Abrir os dados deste senador">{nome || noSite.n}</a>
    : <a href={`https://www25.senado.leg.br/web/senadores/senador/-/perfil/${id}`} target="_blank" rel="noreferrer">{nome}</a>
}

const periodo = (ini, fim) => (fim ? `${data(ini)} a ${data(fim)}` : `desde ${data(ini)}`)

function QuadroSuplente({ s, m, indice }) {
  const { p, t, ex = [], at = [] } = m.suplencia
  const [idTitular, nomeTitular] = t || []
  const ps = periodoDaSuplencia(m.suplencia)
  const artigo = s.sx === 'F' ? 'a suplente' : 'o suplente'
  return (
    <>
      <div>
        <strong>{maiuscula(rotuloSuplencia(p, s.sx))}</strong> de <LinkSenador id={idTitular} nome={nomeTitular} indice={indice} />, titular
        do mandato {m.inicio}–{m.fim}{m.uf ? ` (${m.uf})` : ''}{m.atual ? '' : ', já encerrado'}.
      </div>
      {ps && (
        <div>
          Início da suplência: <strong>{data(ps.inicio)}</strong> · Término:{' '}
          {ps.fim
            ? <><strong>{data(ps.fim)}</strong>{ps.causa ? ` (${minuscula(ps.causa)})` : ''}</>
            : m.atual ? <strong>em curso</strong> : <strong>{`fim do mandato (31/01/${m.fim})`}</strong>}
        </div>
      )}
      {at.length > 0 && (
        <div>
          Afastamentos do titular nesse mandato:{' '}
          {at.map(([quando, causa], i) => (
            <span key={i}>{i > 0 && '; '}<strong>{minuscula(causa)}</strong>{quando ? ` em ${data(quando)}` : ''}</span>
          ))}.
        </div>
      )}
      {ex.length > 1 && (
        <div className="fraco">
          Períodos em que {artigo} exerceu o mandato:{' '}
          {ex.map(([ini, fim, causa], i) => (
            <span key={i}>{i > 0 && '; '}{periodo(ini, fim)}{fim && causa ? ` (${minuscula(causa)})` : ''}</span>
          ))}.
        </div>
      )}
    </>
  )
}

/** Linha do tempo de um mandato de titular com afastamentos. */
function LinhaTitular({ s, mandato, indice }) {
  const linha = linhaDoExercicio(mandato)
  return (
    <div>
      Exercício do mandato {mandato[0]}–{mandato[1]}{mandato[2] ? ` (${mandato[2]})` : ''}:
      <ol className="linha-exercicio">
        {linha.map((e, i) => (
          <li key={i} className={e.titular ? 'titular' : 'substituto'}>
            <span className="quando">{periodo(e.inicio, e.fim)}</span>{' '}
            {e.titular
              ? <>em exercício como titular{e.fim && e.causa ? <> · saída: <strong>{minuscula(e.causa)}</strong></> : ''}</>
              : <>substituíd{s.sx === 'F' ? 'a' : 'o'} por <LinkSenador id={e.id} nome={e.nome} indice={indice} /> ({rotuloSuplencia(e.participacao)})
                {e.fim && e.causa ? <> · fim: {minuscula(e.causa)}</> : ''}</>}
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function Suplencia({ senador: s, indice }) {
  const m = mandatoAtual(s.md)
  const saida = !s.ex ? saidaDoExercicio(s.md) : null
  const suplente = m && !m.titular && m.suplencia
  // mandatos de titular com afastamento (o mais recente primeiro)
  const comAfastamento = (s.md || []).filter(teveAfastamento).sort((a, b) => b[0] - a[0])
  if (!s.ex && !suplente && !comAfastamento.length) {
    return !s.md ? null : (
      <div className="suplencia" role="note">
        <div>
          <strong>Fora de exercício</strong>{saida ? <>: saiu em {data(saida.data)}{saida.causa ? ` (${minuscula(saida.causa)})` : ''}</> : ' (data de saída não informada)'}.
        </div>
      </div>
    )
  }
  if (!suplente && !comAfastamento.length) return null

  return (
    <div className="suplencia" role="note">
      {!s.ex && (
        <div>
          <strong>Fora de exercício</strong>{saida ? <>: saiu em {data(saida.data)}{saida.causa ? ` (${minuscula(saida.causa)})` : ''}</> : ' (data de saída não informada)'}.
        </div>
      )}
      {suplente && <QuadroSuplente s={s} m={m} indice={indice} />}
      {comAfastamento.map((md) => <LinhaTitular key={md[0]} s={s} mandato={md} indice={indice} />)}
    </div>
  )
}
