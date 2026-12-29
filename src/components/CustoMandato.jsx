// Topo da página: o que cada senador tem à disposição (salário, benefícios, cota parlamentar,
// verba de gabinete e emendas individuais), com valor mensal e anual, a data do valor e a parte do
// Orçamento da União a que pertence. "Detalhes" abre a explicação completa de cada item.
import { useState } from 'react'
import { moeda } from '../formato.js'
import { HISTORICO_COTA, HISTORICO_GABINETE, dataBR } from '../historico.js'
import { resumoCotaAtual } from '../cota.js'
import { verbaGabinete } from '../gabinete.js'
import {
  AUXILIO_MORADIA, CONFERIDO_EM, REAJUSTES_2027, estimativa2027, EMENDAS, FONTES_SUBSIDIO, HISTORICO_SUBSIDIO, PARTES_ORCAMENTO,
  SUBSIDIO_ATUAL, URL_AUXILIO_MORADIA, estimarLiquido,
} from '../custoMandato.js'
import { ValorDaCota } from './ResumoGeral.jsx'
import VerbaGabinete from './VerbaGabinete.jsx'

const milhoes = (v) => `R$ ${(v / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} milhões`
const pctBR = (f) => `+${((f - 1) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`

/** Aviso de reajuste oficializado que vale a partir de 2027 (valor estimado até o IPCA de dezembro sair). */
function Reajuste2027({ item, atual, rotulo }) {
  const r = REAJUSTES_2027[item]
  return (
    <div className="reajuste-2027">
      <strong>A partir de {dataBR(REAJUSTES_2027.desde)}:</strong> {rotulo || 'valor'} de cerca de{' '}
      <strong>{moeda.format(estimativa2027(atual, item))}</strong> ({pctBR(r.fator)}), pelo{' '}
      <a href={r.url} target="_blank" rel="noreferrer">{r.ato}</a>: {r.regra}. Estimativa com o IPCA até {REAJUSTES_2027.ipcaAte};
      o valor final depende do IPCA de dezembro, que o IBGE divulga em janeiro.
    </div>
  )
}

const variacao = (x) => `+${(x * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`

function ParteOrcamento({ parte, longa = false }) {
  const p = PARTES_ORCAMENTO[parte]
  if (!longa) {
    return (
      <span className={`orcamento-selo orcamento-${parte}`} title={p.explica}>
        {p.grupo} · {p.tipo}
      </span>
    )
  }
  return (
    <div className={`orcamento-explica orcamento-${parte}`}>
      <strong>No Orçamento da União:</strong> {p.grupo} · {p.tipo} ({p.item}). {p.explica}
    </div>
  )
}

function DetalhesSalario() {
  const e = estimarLiquido()
  return (
    <div>
      <table className="tabela tabela-curta">
        <tbody>
          <tr><td>Subsídio bruto</td><td className="num">{moeda.format(e.bruto)}</td></tr>
          <tr><td>(−) Previdência <span className="fraco">(PSSC, 11%)</span></td><td className="num">{moeda.format(e.previdencia)}</td></tr>
          <tr><td>(−) Imposto de renda</td><td className="num">{moeda.format(e.ir)}</td></tr>
          <tr className="total"><td>= Líquido estimado</td><td className="num">{moeda.format(e.liquido)}</td></tr>
        </tbody>
      </table>
      <p className="nota nota-esquerda">
        Estimativa de um mês para quem contribui ao Plano de Seguridade Social dos Congressistas, sem dependentes nem outras
        deduções (imposto: base × 27,5% − R$ 908,73). O subsídio é o mesmo dos deputados federais e é fixado por decreto
        legislativo, aprovado pela Câmara e pelo Senado e promulgado sem sanção presidencial. No início e no fim do mandato há
        uma ajuda de custo equivalente a um subsídio.
      </p>
      <div className="tabela-rolagem">
        <table className="tabela tabela-cota">
          <thead><tr><th>Desde</th><th className="num">Valor</th><th className="num">Reajuste</th><th>Norma</th></tr></thead>
          <tbody>
            {HISTORICO_SUBSIDIO.slice().reverse().map((h) => (
              <tr key={h.desde}>
                <td>{dataBR(h.desde)}</td>
                <td className="num"><strong>{moeda.format(h.valor)}</strong></td>
                <td className="num" title={`de ${moeda.format(h.anterior)}`}>{variacao(h.variacao)}</td>
                <td><a href={h.url} target="_blank" rel="noreferrer">{h.norma}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="nota nota-esquerda">
        Fontes: {FONTES_SUBSIDIO.map((f, i) => <span key={f.url}>{i > 0 && '; '}<a href={f.url} target="_blank" rel="noreferrer">{f.rotulo}</a></span>)}.
      </p>
    </div>
  )
}

function DetalhesBeneficios() {
  return (
    <div>
      <ul className="lista-explica">
        <li>
          <strong>Auxílio-moradia: até {moeda.format(AUXILIO_MORADIA)} por mês</strong>, só para quem não ocupa um dos apartamentos
          funcionais do Senado em Brasília. É pago mediante a nota fiscal do hotel ou o recibo do aluguel.
        </li>
        <li><strong>Apartamento funcional</strong>: a alternativa ao auxílio-moradia, sem pagamento em dinheiro.</li>
        <li><strong>Assistência à saúde</strong>: plano de saúde do Senado (SIS), estendido aos dependentes. O valor por pessoa não é divulgado por senador.</li>
        <li><strong>Ajuda de custo</strong>: um subsídio ({moeda.format(SUBSIDIO_ATUAL)}) no início e outro no fim do mandato.</li>
      </ul>
      <p className="nota nota-esquerda">
        Os valores do resumo consideram só o auxílio-moradia, o único com valor mensal fixo. Fonte:{' '}
        <a href={URL_AUXILIO_MORADIA} target="_blank" rel="noreferrer">Senado Federal — imóveis funcionais e auxílio-moradia</a>.
      </p>
    </div>
  )
}

function DetalhesEmendas() {
  const p = EMENDAS.proximo
  return (
    <div>
      <ul className="lista-explica">
        <li>
          Em {EMENDAS.ano}, cada senador pôde indicar <strong>{milhoes(EMENDAS.porSenador)}</strong> em emendas individuais
          (cada deputado, {milhoes(EMENDAS.porDeputado)}); no total, cerca de R$ {(EMENDAS.totalSenado / 1e9).toLocaleString('pt-BR')} bilhões para os 81 senadores.
        </li>
        <li>
          A Constituição reserva às emendas individuais 2% da receita corrente líquida do ano anterior: 1,55% para os deputados e
          0,45% para os senadores. Metade precisa ir para a saúde.
        </li>
        <li>
          O senador escolhe o destino (obra, serviço, repasse a estado, município ou entidade); quem executa é o ministério.
          Uma parte pode ser enviada direto ao caixa de estados e municípios (transferências especiais, as "emendas Pix").
        </li>
        <li>
          Para {p.ano}: {milhoes(p.porSenador)} por senador e {milhoes(p.porDeputado)} por deputado na {p.etapa}.
        </li>
      </ul>
      <p className="nota nota-esquerda">
        Valores aprovados na <a href={EMENDAS.urlLei} target="_blank" rel="noreferrer">{EMENDAS.lei}</a> (fonte do valor por senador:{' '}
        <a href={EMENDAS.fonteValor.url} target="_blank" rel="noreferrer">{EMENDAS.fonteValor.rotulo}</a>). A execução de cada
        emenda, por autor e por quem recebeu, está no <a href={EMENDAS.urlConsulta} target="_blank" rel="noreferrer">Portal da Transparência</a>.
      </p>
    </div>
  )
}

function Item({ titulo, parte, mensal, anual, desde, rotuloData = 'valor em vigor desde', notaValor, aberto, onAlternar, children }) {
  return (
    <div className={`custo-item${aberto ? ' aberto' : ''}`}>
      <div className="custo-linha">
        <div className="custo-titulo">
          <strong>{titulo}</strong>
          <ParteOrcamento parte={parte} />
        </div>
        <div className="custo-valor"><span className="fraco">por mês</span><strong>{mensal}</strong></div>
        <div className="custo-valor"><span className="fraco">por ano</span><strong>{anual}</strong></div>
        <div className="custo-data"><span className="fraco">{rotuloData}</span>{desde}</div>
        <button type="button" className={`botao-detalhes${aberto ? ' ativo' : ''}`} aria-expanded={aberto} onClick={onAlternar}>
          {aberto ? 'Ocultar' : 'Detalhes'}
        </button>
      </div>
      {notaValor && <div className="custo-nota">{notaValor}</div>}
      {aberto && (
        <div className="custo-detalhes">
          <ParteOrcamento parte={parte} longa />
          {children}
        </div>
      )}
    </div>
  )
}

export default function CustoMandato({ indice, onAbrir }) {
  const [aberto, setAberto] = useState(null)
  const alternar = (k) => () => setAberto((a) => (a === k ? null : k))
  const cota = resumoCotaAtual()
  const ultimaCota = HISTORICO_COTA[HISTORICO_COTA.length - 1]
  const verba = verbaGabinete()
  const ultimaVerba = HISTORICO_GABINETE[HISTORICO_GABINETE.length - 1]
  const ultimoSubsidio = HISTORICO_SUBSIDIO[HISTORICO_SUBSIDIO.length - 1]

  return (
    <section className="painel custo-mandato" aria-label="O que cada senador tem à disposição">
      <h2 className="secao-titulo">O que cada senador tem à disposição</h2>
      <p className="nota nota-esquerda">
        Valores de um senador, por mês e por ano (12 meses), e a parte do Orçamento da União a que cada um pertence.
        Informações conferidas em {dataBR(CONFERIDO_EM)}.
      </p>

      <Item titulo="Salário (subsídio)" parte="pessoal" aberto={aberto === 'salario'} onAlternar={alternar('salario')}
        mensal={moeda.format(SUBSIDIO_ATUAL)} anual={moeda.format(SUBSIDIO_ATUAL * 12)} desde={dataBR(ultimoSubsidio.desde)}>
        <DetalhesSalario />
      </Item>

      <Item titulo="Benefícios" parte="beneficio" aberto={aberto === 'beneficios'} onAlternar={alternar('beneficios')}
        mensal={`até ${moeda.format(AUXILIO_MORADIA)}`} anual={`até ${moeda.format(AUXILIO_MORADIA * 12)}`} desde={dataBR(CONFERIDO_EM)} rotuloData="valor conferido em"
        notaValor={<>Auxílio-moradia, para quem não usa apartamento funcional; plano de saúde e ajuda de custo à parte.
          {' '}<Reajuste2027 item="auxilioMoradia" atual={AUXILIO_MORADIA} rotulo="auxílio-moradia" /></>}>
        <DetalhesBeneficios />
      </Item>

      <Item titulo="Cota parlamentar (CEAPS)" parte="funcionamento" aberto={aberto === 'cota'} onAlternar={alternar('cota')}
        mensal={moeda.format(cota.media)} anual={moeda.format(cota.mediaAnual)} desde={dataBR(ultimaCota.data)}
        notaValor={<>Média dos estados; de {moeda.format(cota.menor[1])} a {moeda.format(cota.maior[1])} por mês, conforme o estado. Reembolso de despesas comprovadas, não é salário.
          {' '}<Reajuste2027 item="cota" atual={cota.media} rotulo="média" /></>}>
        <ValorDaCota />
        <p className="nota nota-esquerda">
          Reajuste de {dataBR(REAJUSTES_2027.desde)} por estado (estimativa): de {moeda.format(estimativa2027(cota.menor[1], 'cota'))} a{' '}
          {moeda.format(estimativa2027(cota.maior[1], 'cota'))} por mês. O <a href={REAJUSTES_2027.usoDaCota.url} target="_blank" rel="noreferrer">{REAJUSTES_2027.usoDaCota.ato}</a>{' '}
          {REAJUSTES_2027.usoDaCota.regra}, sem aumentar o valor total da cota.
        </p>
      </Item>

      <Item titulo="Verba de gabinete" parte="pessoal" aberto={aberto === 'verba'} onAlternar={alternar('verba')}
        mensal={moeda.format(verba.mensal)} anual={moeda.format(verba.anual)} desde={dataBR(ultimaVerba.data)}
        notaValor="Salários dos assessores comissionados do gabinete, pagos pelo Senado (o dinheiro não passa pelo senador).">
        <VerbaGabinete indice={indice} onAbrir={onAbrir} embutido />
      </Item>

      <Item titulo="Emendas individuais ao Orçamento" parte="emenda" aberto={aberto === 'emendas'} onAlternar={alternar('emendas')}
        mensal={`≈ ${milhoes(EMENDAS.porSenador / 12)}`} anual={milhoes(EMENDAS.porSenador)} desde={dataBR(EMENDAS.desde)} rotuloData="lei orçamentária de"
        notaValor={`Valor anual da Lei Orçamentária de ${EMENDAS.ano} (o mensal é 1/12, só para comparar). Execução obrigatória; o dinheiro vai para quem o senador indicar, não para ele.`}>
        <DetalhesEmendas />
      </Item>
    </section>
  )
}
