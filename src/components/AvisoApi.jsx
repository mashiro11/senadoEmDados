// Aviso do modo ao vivo: o que já foi baixado da API do Senado e botões para baixar o resto.
import { useState } from 'react'

const listaAnos = (anos) => {
  if (!anos.length) return 'nenhum'
  // 2008, 2009, 2010, 2015 -> "2008–2010, 2015"
  const partes = []
  let ini = anos[0]
  let ant = anos[0]
  for (const a of [...anos.slice(1), null]) {
    if (a === ant + 1) {
      ant = a
      continue
    }
    partes.push(ini === ant ? String(ini) : `${ini}–${ant}`)
    ini = ant = a
  }
  return partes.join(', ')
}

export default function AvisoApi({ fonte, ano }) {
  const { api, estado } = fonte
  const [pedido, setPedido] = useState({})
  if (!estado) return null

  const todosCeaps = estado.anosCeaps.length >= estado.anosCeapsDisponiveis.length
  const todasVotacoes = estado.anosVotacoes.length >= estado.anosVotacoesDisponiveis.length
  const carregar = (tipo) => {
    setPedido((p) => ({ ...p, [tipo]: true }))
    api.carregarAnos(tipo)
  }

  return (
    <section className="aviso aviso-api" aria-live="polite">
      <strong>Dados ao vivo da API do Senado.</strong>{' '}
      Não há dados gerados (<code>npm run dados</code>), então o site consulta o Senado direto e baixa só o necessário.
      Gastos carregados: <strong>{listaAnos(estado.anosCeaps)}</strong>. Votações carregadas: <strong>{listaAnos(estado.anosVotacoes)}</strong>.
      {' '}Presença e totais consideram apenas os anos carregados; as matérias de cada senador são baixadas ao abrir a aba.

      {estado.ceapsErro && estado.ceapsErro.tipo === 'semProxy' && (
        <div className="aviso-api-erro">
          Os gastos da cota não puderam ser baixados: o servidor da Transparência do Senado não aceita consultas vindas
          de outros sites, e este servidor não tem o proxy <code>/senado-transparencia</code>.
          Use <code>npm run dev</code>, <code>npm run preview</code> ou o Docker (que têm o proxy), ou gere os dados.
        </div>
      )}
      {estado.ceapsErro && estado.ceapsErro.tipo !== 'semProxy' && !estado.carregando.some((c) => c.startsWith('gastos')) && (
        <div className="aviso-api-erro">
          {estado.ceapsErro.tipo === 'proxy'
            ? <>O proxy <code>/senado-transparencia</code> não conseguiu baixar os gastos da cota do Senado ({estado.ceapsErro.mensagem}).
                {' '}O motivo aparece no log do servidor: <code>docker compose logs dev</code> (ou no terminal do <code>npm run dev</code>), nas linhas <code>[senado-transparencia]</code>.</>
            : <>Não foi possível baixar os gastos da cota ({estado.ceapsErro.mensagem}).</>}
          {' '}<button type="button" className="link" onClick={() => api.tentarCeapsDeNovo()}>Tentar de novo</button>
        </div>
      )}

      <div className="aviso-api-acoes">
        {!estado.ceapsIndisponivel && !todosCeaps && (
          <button type="button" className="botao" disabled={pedido.ceaps} onClick={() => carregar('ceaps')}>
            {pedido.ceaps ? 'Baixando gastos…' : `Carregar gastos de todos os anos (${estado.anosCeapsDisponiveis[0]}–${estado.anosCeapsDisponiveis.at(-1)}, ~100 MB)`}
          </button>
        )}
        {!todasVotacoes && (
          <button type="button" className="botao" disabled={pedido.votacoes} onClick={() => carregar('votacoes')}>
            {pedido.votacoes ? 'Baixando votações…' : `Carregar votações desde ${estado.anosVotacoesDisponiveis[0]} (~40 MB)`}
          </button>
        )}
      </div>

      {estado.carregando.length > 0 && <div className="aviso-api-linha">Baixando: {estado.carregando.join(', ')}…</div>}
      {!estado.carregando.length && ano && !estado.anosCeaps.includes(ano) && !estado.ceapsIndisponivel && (
        <div className="aviso-api-linha">Os gastos de {ano} ainda não foram baixados.</div>
      )}
      {estado.erros.length > 0 && (
        <details className="aviso-api-linha">
          <summary>{estado.erros.length} falha(s) na consulta</summary>
          <ul>{estado.erros.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </details>
      )}
    </section>
  )
}
