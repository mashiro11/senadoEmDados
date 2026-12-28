// Animação de carregamento da tela principal: o plenário do Senado (81 cadeiras em semicírculo)
// acendendo em onda, da esquerda para a direita, nas cores dos dois grupos de renovação
// (2/3 e 1/3 das cadeiras). Desenho original, sem o logotipo da instituição.
import { posicoesSemicirculo } from './MandatoSenado.jsx'

const CADEIRAS = 81
const DURACAO = 2.4 // segundos por ciclo
const CORES = ['#0f766e', '#7c3aed'] // 2/3 das cadeiras · 1/3 das cadeiras
const pontos = posicoesSemicirculo(CADEIRAS)

export default function CarregandoPlenario({ texto = 'Carregando dados do Senado…' }) {
  return (
    <div className="carregando-plenario" role="status" aria-live="polite">
      <svg viewBox="0 0 260 140" width="260" height="140" aria-hidden="true" focusable="false">
        {/* mesa diretora */}
        <rect x="104" y="118" width="52" height="10" rx="3" className="plenario-mesa" />
        {pontos.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="6.2" className="plenario-cadeira"
            style={{ '--cor': CORES[i < 54 ? 0 : 1], animationDelay: `${((i / CADEIRAS) * DURACAO * 0.7).toFixed(3)}s`, animationDuration: `${DURACAO}s` }} />
        ))}
      </svg>
      <div className="carregando-plenario-texto">{texto}</div>
    </div>
  )
}
