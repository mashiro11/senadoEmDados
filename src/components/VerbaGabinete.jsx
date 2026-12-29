// Seção "Assessores e verba de gabinete": quantos assessores um senador pode ter e quanto o
// gabinete pode gastar com eles por mês, segundo o Regulamento Administrativo do Senado.
import { useMemo } from 'react'
import { moeda } from '../formato.js'
import { HistoricoComDocumento } from './Historico.jsx'
import { HISTORICO_GABINETE } from '../historico.js'
import { CARGOS, LIMITE_COMISSIONADOS, REFERENCIA, URL_REGULAMENTO, URL_TABELA, valorCargo, verbaGabinete } from '../gabinete.js'

// embutido: dentro dos detalhes do painel do topo (sem a moldura e o título próprios)
export default function VerbaGabinete({ indice, onAbrir, embutido = false }) {
  const v = verbaGabinete()
  const atual = useMemo(() => {
    const l = indice.senadores.filter((s) => s.ex && s.as)
    if (!l.length) return null
    const media = (f) => l.reduce((a, s) => a + f(s), 0) / l.length
    const maior = l.reduce((m, s) => (s.as.total > m.as.total ? s : m), l[0])
    const acima = l.filter((s) => (s.as.comissionados || 0) > LIMITE_COMISSIONADOS).length
    return { n: l.length, total: media((s) => s.as.total), comissionados: media((s) => s.as.comissionados || 0), maior, acima, mes: l[0].as.mes }
  }, [indice])

  return (
    <section className={embutido ? 'verba-gabinete' : 'painel verba-gabinete'} aria-label="Assessores e verba de gabinete">
      {!embutido && <h2 className="secao-titulo">Assessores e verba de gabinete</h2>}
      <p className="nota">Quantos assessores cada senador pode contratar e quanto o gabinete pode gastar com eles (salários pagos pelo Senado, fora da cota parlamentar).</p>

      <div className="numeros">
        <div>
          <strong>até {LIMITE_COMISSIONADOS}</strong>
          <span>assessores comissionados (sem concurso) por gabinete, desmembrando os {v.quantidadeBasica} cargos da estrutura básica</span>
        </div>
        <div>
          <strong>{moeda.format(v.mensal)}</strong>
          <span>por mês para os comissionados · <b>{moeda.format(v.anual)}</b> por ano (13º e férias à parte)</span>
        </div>
        <div>
          <strong>+ {moeda.format(v.funcoesMensal)}</strong>
          <span>por mês em funções comissionadas para servidores efetivos (chefe, subchefe e assistentes técnicos), além do salário deles</span>
        </div>
      </div>

      {atual && (
        <p className="nota">
          Hoje, os {atual.n} senadores em exercício têm em média <strong>{Math.round(atual.total)}</strong> assessores
          ({Math.round(atual.comissionados)} comissionados), somando gabinete e escritórios de apoio. O maior gabinete é o de{' '}
          <button type="button" className="link" onClick={() => onAbrir(atual.maior.id)}>{atual.maior.n}</button>, com {atual.maior.as.total}.
          {atual.acima > 0 && ` ${atual.acima} ${atual.acima === 1 ? 'senador aparece' : 'senadores aparecem'} com mais de ${LIMITE_COMISSIONADOS} comissionados nesta contagem, que soma gabinete e escritórios de apoio pela lotação informada pelo Senado (cargos na Mesa e em lideranças têm estrutura própria, à parte).`}
        </p>
      )}

      <HistoricoComDocumento
        titulo="Histórico da verba de gabinete (por mês)"
        rotuloValor="verba mensal de gabinete"
        pontos={HISTORICO_GABINETE.map((p) => ({ ...p, valor: p.mensal }))}
        detalhe={(p, ant) => (
          <div>
            <strong>{moeda.format(p.mensal)}</strong> por mês para os 12 cargos da estrutura básica
            {ant && <> ({p.mensal >= ant.mensal ? '+' : ''}{((p.mensal / ant.mensal - 1) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)</>}:
            Assessor Parlamentar {moeda.format(p.cargos['SF-02'])}, Secretário Parlamentar {moeda.format(p.cargos['SF-01'])},
            Motorista {moeda.format(p.cargos['AP-04'])}.
          </div>
        )}
        nota="Calculado com a estrutura básica atual (5 Assessores, 6 Secretários e 1 Motorista) e a remuneração de cada cargo em cada tabela do Senado; funções comissionadas de servidores efetivos à parte."
      />

      <details className="legenda-detalhes">
        <summary>Como o valor é calculado</summary>
        <div className="verba-detalhe">
          <table className="tabela tabela-cota">
            <thead><tr><th>Estrutura básica do gabinete</th><th className="num">Qtd.</th><th className="num">Por mês (cada)</th><th className="num">Total</th></tr></thead>
            <tbody>
              {v.cargos.map((c) => (
                <tr key={c.simbolo}><td>{c.nome} <span className="fraco">({c.simbolo})</span></td><td className="num">{c.quantidade}</td><td className="num">{moeda.format(c.valor)}</td><td className="num">{moeda.format(c.total)}</td></tr>
              ))}
              <tr className="total"><td>Cargos em comissão</td><td className="num">{v.quantidadeBasica}</td><td /><td className="num">{moeda.format(v.mensal)}</td></tr>
              {v.funcoes.map((f) => (
                <tr key={f.simbolo} className="fraco"><td>{f.nome} <span>({f.simbolo}, servidor efetivo)</span></td><td className="num">{f.quantidade}</td><td className="num">{moeda.format(f.valor)}</td><td className="num">{moeda.format(f.total)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="nota nota-esquerda">
            O senador pode trocar cada cargo da estrutura básica por cargos menores (Assistente, Auxiliar e Ajudante Parlamentar),
            desde que a soma não passe do valor do cargo original e o gabinete não ultrapasse {LIMITE_COMISSIONADOS} comissionados
            (Regulamento Administrativo, arts. 101 e 174). Remuneração de cada cargo (vencimento + representação + gratificação):
          </p>
          <ul className="lista-cargos">
            {Object.keys(CARGOS).map((k) => <li key={k}><span>{CARGOS[k].nome} <span className="fraco">({k})</span></span><span className="num">{moeda.format(valorCargo(k))}</span></li>)}
          </ul>
          <p className="nota nota-esquerda">
            Fontes: <a href={URL_REGULAMENTO} target="_blank" rel="noreferrer">Regulamento Administrativo do Senado</a> (Anexo I) e{' '}
            <a href={URL_TABELA} target="_blank" rel="noreferrer">tabela de remuneração dos cargos em comissão</a> (referência {REFERENCIA}).
            Além dos salários, o Senado paga auxílios (alimentação, saúde) aos assessores.
          </p>
        </div>
      </details>
    </section>
  )
}
