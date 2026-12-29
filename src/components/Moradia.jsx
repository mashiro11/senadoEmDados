// Detalhes do senador: moradia em Brasília (auxílio-moradia ou apartamento funcional), ano a ano,
// pela página "Recursos utilizados" do Portal da Transparência do Senado e pelo relatório do mês.
import { moeda } from '../formato.js'
import { AUXILIO_MORADIA, REAJUSTES_2027, estimativa2027 } from '../custoMandato.js'

const URL_PAGINA = (id, ano) => `https://www6g.senado.leg.br/transparencia/sen/${id}/?ano=${ano}`
const URL_RELATORIO = 'https://www12.senado.leg.br/transparencia/sen/coapat/auxilio-moradia-e-imoveis-funcionais'
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "não utilizou" | "11 meses" | "utilizou" (sem o número de meses) */
const uso = (meses) => (meses === 0 ? 'não utilizou' : meses == null ? 'utilizou' : `${meses} ${meses === 1 ? 'mês' : 'meses'}`)

/** Resumo de uma linha: o que o senador usa (ou usou por último). */
export const resumoMoradia = (bn) => {
  if (!bn) return null
  if (bn.m) {
    if (bn.m[0]) return 'recebe auxílio-moradia'
    if (bn.m[1]) return 'usa apartamento funcional'
    return 'não usa auxílio-moradia nem apartamento funcional'
  }
  const anos = Object.keys(bn.a || {}).map(Number).sort((a, b) => b - a)
  if (!anos.length) return null
  const [aux, im] = bn.a[anos[0]]
  if (aux !== 0) return `recebeu auxílio-moradia em ${anos[0]}`
  if (im !== 0) return `usou apartamento funcional em ${anos[0]}`
  return `não usou auxílio-moradia nem apartamento funcional em ${anos[0]}`
}

export default function Moradia({ senador: s, geradoEm }) {
  const bn = s.bn
  if (!bn) return null
  const anos = Object.keys(bn.a || {}).map(Number).sort((a, b) => b - a)
  const ref = geradoEm ? new Date(geradoEm) : null
  const mesRef = ref ? `${MESES[ref.getMonth()]}/${ref.getFullYear()}` : 'mês atual'
  const mesesAuxilio = anos.reduce((t, a) => t + (bn.a[a][0] || 0), 0)
  const semContagem = anos.some((a) => bn.a[a][0] === null)

  return (
    <details className="moradia">
      <summary>
        <strong>Moradia em Brasília:</strong> {resumoMoradia(bn)}
        {bn.m && <span className="fraco"> ({mesRef})</span>}
      </summary>
      <div className="moradia-corpo">
        {anos.length > 0 && (
          <table className="tabela tabela-moradia">
            <thead><tr><th>Ano</th><th>Auxílio-moradia</th><th>Apartamento funcional</th></tr></thead>
            <tbody>
              {anos.map((a) => (
                <tr key={a}>
                  <td><a href={URL_PAGINA(s.id, a)} target="_blank" rel="noreferrer">{a}</a></td>
                  <td className={bn.a[a][0] !== 0 ? 'moradia-usou' : 'fraco'}>{uso(bn.a[a][0])}</td>
                  <td className={bn.a[a][1] !== 0 ? 'moradia-usou' : 'fraco'}>{uso(bn.a[a][1])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {mesesAuxilio > 0 && (
          <p className="nota nota-esquerda">
            Auxílio-moradia em {mesesAuxilio} {mesesAuxilio === 1 ? 'mês' : 'meses'}{semContagem ? ' (mais os anos sem contagem de meses)' : ''}:
            até {moeda.format(mesesAuxilio * AUXILIO_MORADIA)} pelo valor atual de {moeda.format(AUXILIO_MORADIA)} por mês (o auxílio é pago
            mediante recibo de aluguel ou nota de hotel, até esse limite; valores de anos anteriores podiam ser diferentes).
          </p>
        )}
        <p className="nota nota-esquerda">
          Quem não ocupa apartamento funcional pode receber o auxílio-moradia. A partir de 01/02/2027, o limite passa a cerca de{' '}
          {moeda.format(estimativa2027(AUXILIO_MORADIA, 'auxilioMoradia'))} (<a href={REAJUSTES_2027.auxilioMoradia.url} target="_blank" rel="noreferrer">{REAJUSTES_2027.auxilioMoradia.ato}</a>,
          IPCA desde 2015; estimativa até {REAJUSTES_2027.ipcaAte}). Contagem de meses de cada ano conforme a página do
          senador no Portal da Transparência do Senado (clique no ano para ver o mês a mês){bn.m && <>; situação de {mesRef} pelo{' '}
          <a href={URL_RELATORIO} target="_blank" rel="noreferrer">relatório mensal do Senado</a></>}.
        </p>
      </div>
    </details>
  )
}
