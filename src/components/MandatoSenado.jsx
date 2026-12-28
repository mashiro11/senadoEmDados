// Seção "O mandato no Senado": 8 anos, renovação alternada de 1/3 e 2/3 das cadeiras,
// com o plenário em semicírculo, a linha do tempo dos grupos e o código de cores usado nos cartões.
import { useMemo } from 'react'
import { CADEIRAS, corDaLegislatura, gruposDeMandato, mandatoAtual } from '../mandato.js'

const FRACAO = { 54: '2/3', 27: '1/3' }

/** Posições de N cadeiras num semicírculo (fileiras concêntricas), da esquerda para a direita. */
export const posicoesSemicirculo = (n, fileiras = 5, raioInterno = 52, raioExterno = 120) => {
  const raios = Array.from({ length: fileiras }, (_, i) => raioInterno + (i * (raioExterno - raioInterno)) / (fileiras - 1))
  const somaRaios = raios.reduce((a, r) => a + r, 0)
  let restantes = n
  const porFileira = raios.map((r, i) => {
    const q = i === fileiras - 1 ? restantes : Math.round((n * r) / somaRaios)
    restantes -= q
    return q
  })
  const pontos = []
  raios.forEach((r, i) => {
    const q = porFileira[i]
    for (let k = 0; k < q; k++) {
      const ang = Math.PI - (q === 1 ? Math.PI / 2 : (k * Math.PI) / (q - 1))
      pontos.push({ x: 130 + r * Math.cos(ang), y: 130 - r * Math.sin(ang), ang })
    }
  })
  return pontos.sort((a, b) => b.ang - a.ang) // da esquerda (ângulo π) para a direita (0)
}

export default function MandatoSenado({ indice }) {
  const hoje = new Date()
  const grupos = gruposDeMandato(hoje)
  const emExercicio = grupos.filter((g) => g.emExercicio)

  // Quantos senadores em exercício estão em cada grupo (pelo mandato atual)
  const contagem = useMemo(() => {
    const c = new Map()
    for (const s of indice.senadores) {
      if (!s.ex) continue
      const m = mandatoAtual(s.md, hoje)
      const leg = m ? m.leg : null
      c.set(leg, (c.get(leg) || 0) + 1)
    }
    return c
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice])
  const conhecidos = emExercicio.reduce((a, g) => a + (contagem.get(g.leg) || 0), 0)

  // Cadeiras coloridas: pela regra (2/3 e 1/3); a contagem real aparece na legenda
  const cadeiras = posicoesSemicirculo(CADEIRAS)
  const cores = emExercicio
    .slice()
    .sort((a, b) => b.cadeiras - a.cadeiras)
    .flatMap((g) => Array(g.cadeiras).fill(corDaLegislatura(g.leg)))

  const anoMin = grupos[0].inicio
  const anoMax = grupos[grupos.length - 1].fim
  const x = (ano) => ((ano - anoMin) / (anoMax - anoMin)) * 100
  const agora = hoje.getFullYear() + hoje.getMonth() / 12
  const proximo = grupos.find((g) => !g.emExercicio)
  const eleicaoJaOcorreu = hoje.getFullYear() > proximo.eleicao || (hoje.getFullYear() === proximo.eleicao && hoje.getMonth() >= 10)

  return (
    <section className="painel mandato-senado" aria-label="O mandato no Senado">
      <h2 className="secao-titulo">O mandato no Senado</h2>
      <p className="nota">
        Cada senador é eleito para <strong>8 anos</strong>, o equivalente a duas legislaturas de 4 anos. As eleições, a cada 4 anos,
        renovam alternadamente <strong>1/3</strong> e <strong>2/3</strong> das {CADEIRAS} cadeiras: cada estado elege 1 senador numa
        eleição e 2 na seguinte (Constituição, art. 46).
      </p>

      <div className="mandato-conteudo">
        <figure className="semicirculo">
          <svg viewBox="0 0 260 140" role="img" aria-label={`Plenário do Senado: ${emExercicio.map((g) => `${g.cadeiras} cadeiras com mandato de ${g.inicio} a ${g.fim}`).join('; ')}`}>
            {cadeiras.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="5.2" fill={cores[i] || '#ccc'} />)}
            <text x="130" y="118" textAnchor="middle" className="semicirculo-total">{CADEIRAS}</text>
            <text x="130" y="132" textAnchor="middle" className="semicirculo-rotulo">cadeiras</text>
          </svg>
        </figure>

        <div className="grupos-mandato">
          {emExercicio.slice().sort((a, b) => b.cadeiras - a.cadeiras).map((g) => (
            <div key={g.leg} className="grupo-mandato" style={{ borderColor: corDaLegislatura(g.leg) }}>
              <span className="fracao" style={{ color: corDaLegislatura(g.leg) }}>{FRACAO[g.cadeiras]}</span>
              <div>
                <strong>{g.cadeiras} cadeiras</strong> · mandato de {g.inicio} a {g.fim}
                <div className="fraco">
                  Eleitos em {g.eleicao}; iniciaram na {g.leg}ª legislatura.
                  {/* a contagem só aparece quando os mandatos de quase todos os senadores já são conhecidos */}
                  {conhecidos >= CADEIRAS * 0.9 && ` Em exercício hoje: ${contagem.get(g.leg) || 0}.`}
                </div>
              </div>
            </div>
          ))}
          <div className="grupo-mandato proximo" style={{ borderColor: corDaLegislatura(proximo.leg) }}>
            <span className="fracao" style={{ color: corDaLegislatura(proximo.leg) }}>{FRACAO[proximo.cadeiras]}</span>
            <div>
              <strong>{proximo.cadeiras} cadeiras</strong> · mandato de {proximo.inicio} a {proximo.fim}
              <div className="fraco">
                {eleicaoJaOcorreu ? `Eleitos em ${proximo.eleicao}; tomam posse` : `Serão eleitos em ${proximo.eleicao}; tomam posse`} em
                {' '}1º/02/{proximo.inicio}, início da {proximo.leg}ª legislatura, no lugar do grupo cujo mandato termina em {proximo.inicio}.
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="linha-tempo" aria-label="Linha do tempo dos mandatos">
        {grupos.map((g) => (
          <div key={g.leg} className="linha-tempo-faixa">
            <span className="linha-tempo-rotulo">{g.leg}ª</span>
            <div className="linha-tempo-trilho">
              <span className="hoje-linha" style={{ left: `${x(agora)}%` }} />
              <div className={`linha-tempo-barra${g.emExercicio ? '' : ' futura'}`}
                style={{ left: `${x(g.inicio)}%`, width: `${x(g.fim) - x(g.inicio)}%`, background: corDaLegislatura(g.leg) }}
                title={`${g.cadeiras} cadeiras (${FRACAO[g.cadeiras]}), mandato de ${g.inicio} a ${g.fim}`}>
                {g.inicio}–{g.fim} · {FRACAO[g.cadeiras]}
              </div>
            </div>
          </div>
        ))}
        <div className="linha-tempo-faixa eixo">
          <span className="linha-tempo-rotulo" />
          <div className="linha-tempo-trilho">
            {Array.from({ length: (anoMax - anoMin) / 4 + 1 }, (_, i) => anoMin + 4 * i).map((a) => (
              <span key={a} className="linha-tempo-ano" style={{ left: `${x(a)}%` }}>{a}</span>
            ))}
            <span className="linha-tempo-hoje" style={{ left: `${x(agora)}%` }} title="Hoje">hoje</span>
          </div>
        </div>
      </div>
      <p className="nota">As cores identificam a legislatura em que começou o mandato atual de cada senador; elas se repetem nos cartões e na tela de cada um.</p>
    </section>
  )
}
