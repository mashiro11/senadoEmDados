// Componente do seletor de período (a lógica está em periodos.js).
export { legislaturaDoAno, anosDaLegislatura, TODO_PERIODO, opcoesDePeriodo, periodoPadrao } from './periodos.js'
import { TODO_PERIODO } from './periodos.js'

/** <select> de período com grupos (mandatos, legislaturas, todo o período). */
export const OpcoesPeriodo = ({ opcoes }) => (
  <>
    {opcoes.mandatos.length > 0 && (
      <optgroup label="Mandatos (8 anos)">
        {opcoes.mandatos.map((o) => <option key={o.chave} value={o.chave}>{o.rotulo}</option>)}
      </optgroup>
    )}
    <optgroup label="Legislaturas (4 anos)">
      {opcoes.legislaturas.map((o) => <option key={o.chave} value={o.chave}>{o.rotulo}</option>)}
    </optgroup>
    <option value={TODO_PERIODO}>{opcoes.todas.rotulo}</option>
  </>
)
