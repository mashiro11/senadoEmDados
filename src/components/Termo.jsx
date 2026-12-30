import React from 'react'
import { GLOSSARIO } from '../glossario.js'

/*
 * Termo técnico com explicação: clique (ou toque) no termo para abrir/fechar a explicação logo abaixo.
 * O MESMO componente está no posicionamento-parlamentares (src/Components/Termo.js).
 */
export const Termo = ({ t, children }) => {
  const [aberto, setAberto] = React.useState(false)
  const def = GLOSSARIO[t]
  if (!def) return <>{children}</>
  return (
    <>
      <button type="button" className={`termo${aberto ? ' aberto' : ''}`} aria-expanded={aberto} title="O que é isto?"
        onClick={(e) => { e.stopPropagation(); setAberto(!aberto) }}>
        {children || def[0]}<span className="termo-i" aria-hidden="true">?</span>
      </button>
      {aberto && <span className="termo-def" role="note"><strong>{def[0]}:</strong> {def[1]}</span>}
    </>
  )
}

/** Lista completa dos termos (de uma seleção de chaves), num bloco recolhível. */
export const Glossario = ({ termos, titulo = 'Glossário' }) => (
  <details className="glossario">
    <summary>{titulo}</summary>
    <dl>
      {termos.filter((k) => GLOSSARIO[k]).map((k) => (
        <React.Fragment key={k}><dt>{GLOSSARIO[k][0]}</dt><dd>{GLOSSARIO[k][1]}</dd></React.Fragment>
      ))}
    </dl>
  </details>
)
