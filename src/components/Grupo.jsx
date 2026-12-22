import { useMemo } from 'react'
import { BarraCategorias, CargoMesa, Foto, SeloMandato, SeloSuplencia } from './ui.jsx'
import { corDaLegislatura, mandatoAtual, rotuloSuplencia } from '../mandato.js'
import { moeda, moedaCurta, pct, presenca, resumoMandatos, textoMandatos } from '../formato.js'
import { cotaAtual } from '../cota.js'

const somarPartes = (lista, ano) => {
  const m = new Map()
  for (const s of lista) for (const [c, v] of (s.g && s.g[ano] ? s.g[ano][1] : [])) m.set(c, (m.get(c) || 0) + v)
  return [...m.entries()].sort((a, b) => a[0] - b[0])
}

export const Cartao = ({ senador: s, ano, categorias, maxGasto, criterio, onAbrir }) => {
  const g = s.g && s.g[ano]
  const total = g ? g[0] : 0
  const pres = presenca(s.vt)
  const cat = criterio.startsWith('cat:') ? Number(criterio.slice(4)) : null
  const valorCat = cat != null && g ? (g[1].find(([i]) => i === cat) || [0, 0])[1] : null
  const md = resumoMandatos(s.md)
  return (
    <button type="button" className={`cartao${s.cg ? ' cartao-mesa' : ''}`} onClick={() => onAbrir(s.id)}
      style={{ '--cor-mandato': mandatoAtual(s.md) ? corDaLegislatura(mandatoAtual(s.md).leg) : 'transparent' }}>
      <Foto senador={s} tamanho={56} />
      <div className="cartao-corpo">
        <div className="cartao-selos"><SeloMandato senador={s} /><SeloSuplencia senador={s} /><CargoMesa senador={s} /></div>
        <div className="cartao-nome">{s.n}</div>
        <div className="cartao-partido">{[s.p, s.uf].filter(Boolean).join(' - ') || 'Partido não informado'}{!s.ex && ' · fora de exercício'}</div>
        {(() => {
          const m = mandatoAtual(s.md)
          const t = m && !m.titular && m.suplencia && m.suplencia.t
          return t ? <div className="cartao-suplente" title={`${rotuloSuplencia(m.suplencia.p, s.sx)} do mandato ${m.inicio}–${m.fim}`}>Suplente de {t[1]}</div> : null
        })()}
        <div className="cartao-gasto">
          <span>Cota em {ano}</span>
          <strong>{total ? moeda.format(total) : 'sem gastos'}</strong>
        </div>
        {g && <BarraCategorias partes={g[1]} categorias={categorias} escala={total / maxGasto} altura={8} />}
        {valorCat != null && <div className="cartao-sub">Na categoria: <strong>{moeda.format(valorCat)}</strong></div>}
        <div className="cartao-numeros">
          {md && (
            <span title={`Mandatos: ${textoMandatos(s.md)}`}>
              {md.titular ? <>Mandatos (eleito): <strong>{md.titular}</strong></> : <>Mandato: <strong>suplente</strong></>}
              {md.titular > 0 && md.suplente > 0 && <> + {md.suplente} supl.</>}
            </span>
          )}
          {s.as && (
            <span title={`${s.as.gabinete} no gabinete e ${s.as.escritorio} em escritórios de apoio`}>Assessores: <strong>{s.as.total}</strong></span>
          )}
          {pres != null && <span title={`${s.vt.total} votações nominais no Plenário`}>Presença: <strong>{pct(pres)}</strong></span>}
          {s.mt && <span title="Projetos de lei e PECs em que é o primeiro autor">Projetos (1º autor): <strong>{s.mt.projetosPrincipal}</strong></span>}
        </div>
      </div>
    </button>
  )
}

export default function Grupo({ grupo, par, ano, categorias, ordenarLista, maxGasto, criterio, onAbrir, porEstado = false }) {
  const cota = porEstado ? cotaAtual(grupo.chave) : null
  const partes = useMemo(() => somarPartes(grupo.lista, ano), [grupo.lista, ano])
  const total = partes.reduce((a, [, v]) => a + v, 0)
  const ordenados = useMemo(() => ordenarLista(grupo.lista), [grupo.lista, ordenarLista])
  return (
    <section className={`grupo${par ? ' grupo-par' : ''}`} id={`grupo-${grupo.chave}`}>
      <div className="grupo-cab">
        <h2>{grupo.titulo}</h2>
        <span className="grupo-info">{grupo.lista.length} {grupo.lista.length === 1 ? 'senador' : 'senadores'} · {moedaCurta.format(total)} em {ano}</span>
      </div>
      {cota && (
        <div className="grupo-cota" title="Cota para o Exercício da Atividade Parlamentar (CEAPS) de cada senador deste estado, valor vigente">
          Cota de cada senador: <strong>{moeda.format(cota.mensal)}</strong> por mês · <strong>{moeda.format(cota.anual)}</strong> por ano
        </div>
      )}
      {total > 0 && <BarraCategorias partes={partes} categorias={categorias} altura={10} />}
      <div className="cartoes-grade">
        {ordenados.map((s) => (
          <Cartao key={s.id} senador={s} ano={ano} categorias={categorias} maxGasto={maxGasto} criterio={criterio} onAbrir={onAbrir} />
        ))}
      </div>
    </section>
  )
}
