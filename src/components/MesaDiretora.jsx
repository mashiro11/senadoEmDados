// Composição atual da Mesa Diretora do Senado (Comissão Diretora): titulares e suplentes,
// com o cargo de cada um em destaque. Clicar num membro abre a tela do senador.
import { Foto } from './ui.jsx'
import { moedaCurta } from '../formato.js'

const Membro = ({ membro, senador: s, ano, onAbrir }) => {
  const g = s.g && s.g[ano]
  return (
    <li>
      <button type="button" className={`mesa-membro${membro.titular ? '' : ' mesa-membro-suplente'}`} onClick={() => onAbrir(s.id)}>
        <span className="mesa-cargo">{membro.cargo}</span>
        <Foto senador={s} tamanho={membro.titular ? 56 : 44} />
        <span className="mesa-nome">{s.n}</span>
        <span className="mesa-partido">{[s.p, s.uf].filter(Boolean).join(' - ')}</span>
        <span className="mesa-gasto" title={`Cota parlamentar em ${ano}`}>{g ? `${moedaCurta.format(g[0])} em ${ano}` : `sem gastos em ${ano}`}</span>
      </button>
    </li>
  )
}

export default function MesaDiretora({ indice, ano, onAbrir }) {
  const porId = new Map(indice.senadores.map((s) => [s.id, s]))
  const membros = (indice.mesa || []).filter((m) => porId.has(m.id))
  if (!membros.length) return null
  const titulares = membros.filter((m) => m.titular)
  const suplentes = membros.filter((m) => !m.titular)
  return (
    <section className="painel mesa" aria-label="Mesa Diretora do Senado">
      <h2 className="secao-titulo">Mesa Diretora do Senado</h2>
      <p className="nota">
        Composição atual da Comissão Diretora, que dirige os trabalhos e a administração do Senado.
        O cargo também aparece no cartão e na tela de cada senador.
      </p>
      <ul className="mesa-lista">
        {titulares.map((m) => <Membro key={m.id} membro={m} senador={porId.get(m.id)} ano={ano} onAbrir={onAbrir} />)}
      </ul>
      {suplentes.length > 0 && (
        <>
          <h3 className="mesa-subtitulo">Suplentes da Mesa</h3>
          <ul className="mesa-lista">
            {suplentes.map((m) => <Membro key={m.id} membro={m} senador={porId.get(m.id)} ano={ano} onAbrir={onAbrir} />)}
          </ul>
        </>
      )}
    </section>
  )
}
