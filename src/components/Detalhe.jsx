import { useEffect, useRef, useState } from 'react'
import Emendas from './Emendas.jsx'
import Eleicao from './Eleicao.jsx'
import { CargoMesa, Foto, Segmentado, SeloMandato } from './ui.jsx'
import Gastos from './Gastos.jsx'
import Votacoes from './Votacoes.jsx'
import Materias from './Materias.jsx'
import Assessores from './Assessores.jsx'
import Moradia from './Moradia.jsx'
import Suplencia from './Suplencia.jsx'
import { ESTADOS, moeda, pct, presenca, resumoMandatos, textoMandatos } from '../formato.js'
import { cotaAtual } from '../cota.js'

export default function Detalhe({ senador: s, indice, anoInicial, onFechar }) {
  const [aba, setAba] = useState('gastos')
  const [rolou, setRolou] = useState(false) // sombra sob o resumo fixo depois de rolar
  const caixa = useRef(null)

  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onFechar()
    document.addEventListener('keydown', tecla)
    document.body.classList.add('modal-aberto')
    caixa.current && caixa.current.focus()
    return () => {
      document.removeEventListener('keydown', tecla)
      document.body.classList.remove('modal-aberto')
    }
  }, [onFechar])

  const pres = presenca(s.vt)
  const legs = s.leg && s.leg.length ? s.leg.map((l) => `${l}ª`).join(', ') : null

  return (
    <div className={`modal-fundo${rolou ? ' rolou' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={s.n} tabIndex={-1} ref={caixa}>
        {/* Resumo do senador: fica fora da área de rolagem, sempre visível no topo da janela */}
        <header className="detalhe-cab detalhe-fixo">
          <Foto senador={s} tamanho={88} />
          <div>
            <h2>{s.n}</h2>
            <div className="cartao-selos"><SeloMandato senador={s} longo /><CargoMesa senador={s} prefixo /></div>
            {s.nc && s.nc !== s.n && <div className="fraco">{s.nc}</div>}
            <div className="detalhe-partido">
              {[s.p, s.uf && `${ESTADOS[s.uf] || s.uf}`].filter(Boolean).join(' · ')}
              {s.ex ? ' · em exercício' : ' · fora de exercício'}
              {/* a suplência é detalhada no quadro abaixo; sem histórico de mandatos, mostra a participação */}
              {!s.md && s.pa && s.pa !== 'Titular' ? ` · ${s.pa}` : ''}
            </div>
            {s.b && <div className="fraco">{s.b}</div>}
          </div>
          <button type="button" className="modal-fechar" onClick={onFechar} aria-label="Fechar">×</button>
        </header>
        <div className="modal-rolagem" onScroll={(e) => setRolou(e.currentTarget.scrollTop > 10)}>
        <div className="detalhe-cab-resto">
          <div>
            {legs && <div className="fraco">Legislaturas: {legs}</div>}
            {resumoMandatos(s.md) && (
              <div className="fraco">
                {resumoMandatos(s.md).titular
                  ? <>Eleito para <strong>{resumoMandatos(s.md).titular}</strong> {resumoMandatos(s.md).titular === 1 ? 'mandato' : 'mandatos'}</>
                  : <>Exerceu mandato como suplente</>}
                : {textoMandatos(s.md, { marcarSuplente: resumoMandatos(s.md).titular > 0 })}
              </div>
            )}
            {cotaAtual(s.uf) && (
              <div className="fraco" title="Cota para o Exercício da Atividade Parlamentar (CEAPS), valor vigente para o estado do senador">
                Cota ({s.uf}): <strong>{moeda.format(cotaAtual(s.uf).mensal)}</strong> por mês · <strong>{moeda.format(cotaAtual(s.uf).anual)}</strong> por ano
              </div>
            )}
            <div className="detalhe-links">
              {s.pg && <a href={s.pg} target="_blank" rel="noreferrer">Página no Senado</a>}
              {s.em && <a href={`mailto:${s.em}`}>{s.em}</a>}
              {s.tel && <a href={`tel:+55${s.tel.replace(/\D/g, '')}`}>{s.tel}</a>}
            </div>
            <Suplencia senador={s} indice={indice} />
            <Moradia key={s.id} senador={s} geradoEm={indice.geradoEm} />
            {s.sc && <div className="aviso-linha">Nome encontrado só nos gastos da cota: não foi identificado na lista de senadores da API.</div>}
          </div>
        </div>

        <Segmentado rotulo="Seção" valor={aba} onChange={setAba} opcoes={[
          ['gastos', 'Gastos da cota'],
          ['votacoes', `Votações${pres != null ? ` (${pct(pres)} de presença)` : ''}`],
          ['materias', `Matérias${s.mt ? ` (${s.mt.total})` : ''}`],
          ['assessores', `Assessores${s.as ? ` (${s.as.total})` : ''}`],
          ['emendas', 'Emendas'],
          ['eleicao', 'Eleição'],
        ]} />

        <div className="detalhe-corpo">
          {aba === 'gastos' && <Gastos senador={s} indice={indice} anoInicial={anoInicial} />}
          {aba === 'votacoes' && <Votacoes senador={s} />}
          {aba === 'materias' && <Materias senador={s} />}
          {aba === 'assessores' && <Assessores senador={s} />}
          {aba === 'emendas' && <Emendas parlamentar={s} uf={s.uf} />}
          {aba === 'eleicao' && <Eleicao parlamentar={s} />}
        </div>
        </div>
      </div>
    </div>
  )
}
