// Transforma os dados brutos do Senado nos arquivos compactos lidos pelo site.
// Funções puras (sem rede nem disco), para poderem ser testadas com as amostras em fixtures/.

import { lerTabela } from './csv.mjs'
import { chaveNome } from './beneficios.mjs'
import {
  arr, normalizar, slug, tituloCase, cortar, numeroBR, dataISO, centavos, legislaturaDaData,
} from './util.mjs'

export const PRIMEIRA_LEGISLATURA = 53 // 2007-2011: a cota (CEAPS) começa em 2008
export const fotoDoSenador = (id) => `https://www.senado.leg.br/senadores/img/fotos-oficiais/senador${id}.jpg`
export const paginaDoSenador = (id) => `https://www25.senado.leg.br/web/senadores/senador/-/perfil/${id}`

const https = (u) => (u ? String(u).replace(/^http:\/\//, 'https://') : u)

// -----------------------------------------------------------------------------------------
// Senadores
// -----------------------------------------------------------------------------------------

const legislaturasDoMandato = (m) =>
  [m.PrimeiraLegislaturaDoMandato, m.SegundaLegislaturaDoMandato]
    .map((l) => Number(l && l.NumeroLegislatura))
    .filter(Boolean)

/**
 * @param atualJson resposta de /senador/lista/atual.json
 * @param legJson   resposta de /senador/lista/legislatura/53/<atual>.json?exercicio=S
 * @returns Map codigo -> senador
 */
export const montarSenadores = (atualJson, legJson, legAtual) => {
  const senadores = new Map()
  const legs = arr(legJson && legJson.ListaParlamentarLegislatura && legJson.ListaParlamentarLegislatura.Parlamentares
    && legJson.ListaParlamentarLegislatura.Parlamentares.Parlamentar)
  const atuais = arr(atualJson && atualJson.ListaParlamentarEmExercicio && atualJson.ListaParlamentarEmExercicio.Parlamentares
    && atualJson.ListaParlamentarEmExercicio.Parlamentares.Parlamentar)

  const base = (ident) => {
    const id = String(ident.CodigoParlamentar)
    if (!senadores.has(id)) {
      senadores.set(id, {
        id,
        nome: ident.NomeParlamentar || '',
        nomeCompleto: ident.NomeCompletoParlamentar || '',
        sexo: (ident.SexoParlamentar || '').charAt(0),
        uf: '',
        partido: '',
        bloco: '',
        foto: fotoDoSenador(id),
        pagina: paginaDoSenador(id),
        email: '',
        telefone: '',
        emExercicio: false,
        legislaturas: new Set(),
        participacao: '',
      })
    }
    return senadores.get(id)
  }

  for (const p of legs) {
    const ident = p.IdentificacaoParlamentar || {}
    if (!ident.CodigoParlamentar) continue
    const s = base(ident)
    if (ident.SiglaPartidoParlamentar) s.partido = ident.SiglaPartidoParlamentar
    if (ident.UfParlamentar) s.uf = ident.UfParlamentar
    if (ident.EmailParlamentar) s.email = ident.EmailParlamentar
    const mandatos = arr(p.Mandatos && p.Mandatos.Mandato)
    for (const m of mandatos) {
      legislaturasDoMandato(m).forEach((l) => s.legislaturas.add(l))
      if (!s.uf && m.UfParlamentar) s.uf = m.UfParlamentar
      if (m.DescricaoParticipacao) s.participacao = m.DescricaoParticipacao
    }
    // a UF do mandato mais recente
    const ultimo = mandatos[mandatos.length - 1]
    if (ultimo && ultimo.UfParlamentar && !ident.UfParlamentar) s.uf = ultimo.UfParlamentar
  }

  for (const p of atuais) {
    const ident = p.IdentificacaoParlamentar || {}
    if (!ident.CodigoParlamentar) continue
    const s = base(ident)
    s.emExercicio = true
    s.partido = ident.SiglaPartidoParlamentar || s.partido
    s.uf = ident.UfParlamentar || s.uf
    s.bloco = (ident.Bloco && ident.Bloco.NomeBloco) || ''
    s.email = ident.EmailParlamentar || s.email
    s.foto = https(ident.UrlFotoParlamentar) || s.foto
    s.pagina = https(ident.UrlPaginaParlamentar) || s.pagina
    const tel = arr(ident.Telefones && ident.Telefones.Telefone).find((t) => t.IndicadorFax !== 'Sim')
    s.telefone = tel ? `(61) ${String(tel.NumeroTelefone).replace(/^(\d{4})(\d{4})$/, '$1-$2')}` : ''
    s.membroMesa = ident.MembroMesa === 'Sim'
    s.membroLideranca = ident.MembroLideranca === 'Sim'
    if (p.Mandato) {
      legislaturasDoMandato(p.Mandato).forEach((l) => s.legislaturas.add(l))
      s.participacao = p.Mandato.DescricaoParticipacao || s.participacao
      if (p.Mandato.UfParlamentar) s.uf = p.Mandato.UfParlamentar
    }
  }

  for (const s of senadores.values()) {
    s.legislaturas = [...s.legislaturas].filter((l) => l >= PRIMEIRA_LEGISLATURA && l <= legAtual).sort((a, b) => a - b)
  }
  return senadores
}

/** Índice nome normalizado -> códigos (nome parlamentar e nome completo). */
const indicePorNome = (senadores) => {
  const idx = new Map()
  const add = (nome, id) => {
    const k = normalizar(nome)
    if (!k) return
    if (!idx.has(k)) idx.set(k, new Set())
    idx.get(k).add(id)
  }
  for (const s of senadores.values()) {
    add(s.nome, s.id)
    add(s.nomeCompleto, s.id)
  }
  return idx
}

// -----------------------------------------------------------------------------------------
// Gastos da cota (CEAPS)
// -----------------------------------------------------------------------------------------

/**
 * @param csvPorAno { [ano]: texto do CSV, ou o resultado de lerTabela(texto, 'VALOR_REEMBOLSADO') }
 * @param senadores Map de montarSenadores (recebe senadores "sem cadastro" quando o nome
 *                  do CSV não for encontrado na API)
 * @returns { categorias, atualizacoes, despesas: Map id -> Map ano -> {f, d}, totais: Map id -> {ano: {...}} }
 */
export const montarCeaps = (csvPorAno, senadores, problemas = []) => {
  const nomes = indicePorNome(senadores)
  const categorias = []
  const idxCategoria = new Map()
  const atualizacoes = {}
  const despesas = new Map()
  const totais = new Map()
  const naoEncontrados = new Map()
  const cacheNome = new Map()

  const categoria = (nome) => {
    const k = String(nome || 'Não informada').trim()
    if (!idxCategoria.has(k)) {
      idxCategoria.set(k, categorias.length)
      categorias.push(k)
    }
    return idxCategoria.get(k)
  }

  const resolver = (nomeCSV, ano, mes) => {
    const chave = `${nomeCSV}|${ano}`
    if (cacheNome.has(chave)) return cacheNome.get(chave)
    const k = normalizar(nomeCSV)
    let ids = [...(nomes.get(k) || [])]
    if (ids.length > 1) {
      const leg = legislaturaDaData(new Date(Date.UTC(ano, (mes || 6) - 1, 15)))
      const naLeg = ids.filter((id) => senadores.get(id).legislaturas.includes(leg))
      if (naLeg.length) ids = naLeg
    }
    let id = ids[0]
    if (!id) {
      id = `x-${slug(nomeCSV)}`
      if (!senadores.has(id)) {
        senadores.set(id, {
          id, nome: tituloCase(nomeCSV), nomeCompleto: '', sexo: '', uf: '', partido: '', bloco: '',
          foto: '', pagina: '', email: '', telefone: '', emExercicio: false, legislaturas: [], participacao: '',
          semCadastro: true,
        })
      }
      naoEncontrados.set(nomeCSV, (naoEncontrados.get(nomeCSV) || 0) + 1)
    }
    cacheNome.set(chave, id)
    return id
  }

  const anos = Object.keys(csvPorAno).map(Number).sort((a, b) => a - b)
  for (const ano of anos) {
    const fonte = csvPorAno[ano]
    const { preambulo, registros } = typeof fonte === 'string' ? lerTabela(fonte, 'VALOR_REEMBOLSADO') : fonte
    const at = preambulo.find((l) => /ATUALIZA/i.test(l[0] || ''))
    if (at) atualizacoes[ano] = at[1]
    if (!registros.length) {
      problemas.push(`CEAPS ${ano}: nenhum registro`)
      continue
    }
    for (const r of registros) {
      const nomeCSV = (r.SENADOR || '').trim()
      if (!nomeCSV) continue
      const anoReg = Number(r.ANO) || ano
      const mes = Number(r.MES) || 0
      const id = resolver(nomeCSV, anoReg, mes)
      const valor = numeroBR(r.VALOR_REEMBOLSADO)
      const cat = categoria(r.TIPO_DESPESA)

      if (!despesas.has(id)) despesas.set(id, new Map())
      const porAno = despesas.get(id)
      if (!porAno.has(anoReg)) porAno.set(anoReg, { fornecedores: new Map(), f: [], d: [] })
      const arqAno = porAno.get(anoReg)
      const chaveForn = `${(r.FORNECEDOR || '').trim()}|${(r.CNPJ_CPF || '').trim()}`
      if (!arqAno.fornecedores.has(chaveForn)) {
        arqAno.fornecedores.set(chaveForn, arqAno.f.length)
        arqAno.f.push([(r.FORNECEDOR || '').trim(), (r.CNPJ_CPF || '').trim()])
      }
      arqAno.d.push([
        mes, cat, arqAno.fornecedores.get(chaveForn), valor, dataISO(r.DATA),
        cortar(r.DOCUMENTO, 40), cortar(r.DETALHAMENTO, 300), (r.COD_DOCUMENTO || '').trim(),
      ])

      if (!totais.has(id)) totais.set(id, {})
      const t = totais.get(id)
      if (!t[anoReg]) t[anoReg] = { total: 0, cat: {}, meses: new Array(12).fill(0), n: 0 }
      const ta = t[anoReg]
      ta.total += valor
      ta.cat[cat] = (ta.cat[cat] || 0) + valor
      if (mes >= 1 && mes <= 12) ta.meses[mes - 1] += valor
      ta.n++
    }
  }

  for (const [nome, n] of naoEncontrados) {
    problemas.push(`CEAPS: "${nome}" (${n} despesas) não encontrado na lista de senadores da API`)
  }

  // ordena as despesas por data e arredonda os totais
  for (const porAno of despesas.values()) {
    for (const a of porAno.values()) {
      a.d.sort((x, y) => (x[4] || '').localeCompare(y[4] || '') || x[0] - y[0])
      delete a.fornecedores
    }
  }
  for (const t of totais.values()) {
    for (const a of Object.values(t)) {
      a.total = centavos(a.total)
      a.meses = a.meses.map(centavos)
      for (const c of Object.keys(a.cat)) a.cat[c] = centavos(a.cat[c])
    }
  }
  return { categorias, atualizacoes, despesas, totais }
}

// -----------------------------------------------------------------------------------------
// Votações nominais do Plenário
// -----------------------------------------------------------------------------------------

/**
 * @param votacoesPorAno { [ano]: resposta de /votacao?dataInicio=..&dataFim=.. }
 * @returns { porAno: {ano: votacao[]}, votos: Map id -> [ano, idVotacao, sigla][], siglas: {sigla: n} }
 */
export const montarVotacoes = (votacoesPorAno, senadores) => {
  const porAno = {}
  const votos = new Map()
  const siglas = {}
  const ultimoPartido = new Map() // id -> {data, partido, uf}

  for (const ano of Object.keys(votacoesPorAno).map(Number).sort((a, b) => a - b)) {
    const lista = arr(votacoesPorAno[ano]).filter((v) => v && v.codigoSessaoVotacao != null)
    lista.sort((a, b) => (a.dataSessao || '').localeCompare(b.dataSessao || '') || (a.sequencialSessao || 0) - (b.sequencialSessao || 0))
    const vistos = new Set()
    porAno[ano] = []
    for (const v of lista) {
      const id = Number(v.codigoSessaoVotacao)
      if (vistos.has(id)) continue
      vistos.add(id)
      const t = [v.totalVotosSim, v.totalVotosNao, v.totalVotosAbstencao]
      porAno[ano].push({
        id,
        d: v.dataSessao || '',
        m: v.identificacao || [v.sigla, v.numero && `${v.numero}/${v.ano}`].filter(Boolean).join(' '),
        cm: v.codigoMateria || null,
        e: cortar(v.ementa, 400),
        ds: cortar(v.descricaoVotacao, 300),
        r: v.resultadoVotacao || '',
        s: v.votacaoSecreta === 'S',
        t: t.some((x) => x != null) ? t.map((x) => x || 0) : null,
      })
      for (const voto of arr(v.votos)) {
        const sid = String(voto.codigoParlamentar)
        if (!sid || sid === 'undefined') continue
        const sigla = voto.siglaVotoParlamentar || '?'
        siglas[sigla] = (siglas[sigla] || 0) + 1
        if (!votos.has(sid)) votos.set(sid, [])
        votos.get(sid).push([ano, id, sigla])
        const up = ultimoPartido.get(sid)
        if (!up || (v.dataSessao || '') >= up.data) {
          ultimoPartido.set(sid, { data: v.dataSessao || '', partido: voto.siglaPartidoParlamentar, uf: voto.siglaUFParlamentar, nome: voto.nomeParlamentar, sexo: voto.sexoParlamentar })
        }
      }
    }
  }

  // completa partido/UF de quem não está mais em exercício (e quem votou mas não está na lista)
  for (const [sid, up] of ultimoPartido) {
    let s = senadores.get(sid)
    if (!s) {
      s = {
        id: sid, nome: up.nome || sid, nomeCompleto: '', sexo: up.sexo || '', uf: '', partido: '', bloco: '',
        foto: fotoDoSenador(sid), pagina: paginaDoSenador(sid), email: '', telefone: '', emExercicio: false,
        legislaturas: [], participacao: '',
      }
      senadores.set(sid, s)
    }
    if (!s.emExercicio) {
      if (up.partido) s.partido = up.partido
      if (up.uf && !s.uf) s.uf = up.uf
    }
  }
  return { porAno, votos, siglas }
}

/** Agrupa as siglas de voto do Senado em categorias para o resumo. */
export const grupoDoVoto = (sigla) => {
  const s = String(sigla || '').trim()
  if (s === 'Sim') return 'sim'
  if (s === 'Não' || s === 'Nao') return 'nao'
  if (/^Absten/.test(s)) return 'abstencao'
  if (s === 'Votou') return 'votou' // votação secreta
  if (/^P-|^Presidente|^Obstru/.test(s) || s === 'P') return 'presente'
  return 'ausente' // NCom, AP, LS, LP, MIS, REP...: não votou (com ou sem justificativa)
}

export const resumirVotos = (lista) => {
  const r = { total: 0, sim: 0, nao: 0, abstencao: 0, votou: 0, presente: 0, ausente: 0 }
  for (const [, , sigla] of lista || []) {
    r.total++
    r[grupoDoVoto(sigla)]++
  }
  return r
}

// -----------------------------------------------------------------------------------------
// Matérias (processos legislativos de autoria do senador)
// -----------------------------------------------------------------------------------------

const ehProjeto = (tipo) => /Projeto|Proposta de Emenda|Medida Provis/i.test(tipo || '')
const ehRequerimento = (tipo) => /Requerimento/i.test(tipo || '')

/** true se o senador é o primeiro autor ("Senador Fulano (PL/RJ), Senadora ..."). */
export const autorPrincipal = (autoria, senador) => {
  const primeiro = String(autoria || '').split(/,| e /)[0]
  const k = normalizar(primeiro).replace(/^SENADORA? /, '').replace(/ [A-Z]+ [A-Z]{2}$/, '')
  const nome = normalizar(senador.nome)
  return !!nome && (k === nome || k.startsWith(nome + ' '))
}

export const montarMaterias = (processos, senador) => {
  const lista = arr(processos)
    .filter((p) => p && p.id != null)
    .map((p) => ({
      id: p.id,
      cm: p.codigoMateria || null,
      i: p.identificacao || '',
      t: p.tipoDocumento || '',
      c: cortar(p.tipoConteudo, 80) || undefined,
      e: cortar(p.ementa, 280),
      d: p.dataApresentacao || '',
      s: p.situacaoAtual || '',
      tr: p.tramitando === 'Sim' ? 1 : undefined,
      n: p.normaGerada || undefined,
      p: autorPrincipal(p.autoria, senador) ? 1 : undefined,
      // o link do documento é longo; o site monta o da página da matéria a partir de "cm"
    }))
    .sort((a, b) => b.d.localeCompare(a.d))
  const resumo = {
    total: lista.length,
    principal: lista.filter((m) => m.p).length,
    projetos: lista.filter((m) => ehProjeto(m.t)).length,
    projetosPrincipal: lista.filter((m) => m.p && ehProjeto(m.t)).length,
    requerimentos: lista.filter((m) => ehRequerimento(m.t)).length,
    normas: lista.filter((m) => m.n || /NORMA JUR/i.test(m.s)).length,
    tramitando: lista.filter((m) => m.tr).length,
  }
  return { lista, resumo }
}

// -----------------------------------------------------------------------------------------
// Mesa Diretora (composição atual)
// -----------------------------------------------------------------------------------------

/** "1ª SECRETÁRIA" -> "1ª Secretária"; "1º VICE-PRESIDENTE" -> "1º Vice-Presidente" */
export const rotuloCargoMesa = (cargo) =>
  String(cargo || '')
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())

/**
 * @param mesaJson resposta de /composicao/mesaSF.json
 * @returns [{ id, cargo, ordem, titular }] na ordem oficial (presidente primeiro)
 */
export const montarMesa = (mesaJson) => {
  const colegiados = arr(mesaJson && mesaJson.MesaSenado && mesaJson.MesaSenado.Colegiados && mesaJson.MesaSenado.Colegiados.Colegiado)
  const mesa = []
  for (const col of colegiados) {
    const titulares = Number(col.Titulares) || 7
    for (const c of arr(col.Cargos && col.Cargos.Cargo)) {
      const id = String(c.Http || c.CodigoParlamentar || '').trim()
      if (!/^\d+$/.test(id)) continue
      const ordem = Number(c.NumeroOrdemImpressao) || mesa.length + 1
      mesa.push({ id, cargo: rotuloCargoMesa(arr(c.Cargo)[0]), ordem, titular: ordem <= titulares })
    }
  }
  return mesa.sort((a, b) => a.ordem - b.ordem)
}

// -----------------------------------------------------------------------------------------
// Mandatos (histórico desde a 40ª legislatura, 1955)
// -----------------------------------------------------------------------------------------

const anoDeInicio = (leg) => 2023 + 4 * (Number(leg) - 57) // 57ª: 2023; cada uma dura 4 anos

const exerciciosDe = (m) =>
  arr(m && m.Exercicios && m.Exercicios.Exercicio)
    .map((e) => ({ inicio: e.DataInicio || '', fim: e.DataFim || '', causa: e.DescricaoCausaAfastamento || '' }))
    .sort((a, b) => a.inicio.localeCompare(b.inicio))

/**
 * @param historicoJson resposta de /senador/lista/legislatura/40/<atual>.json
 * @returns Map codigo -> [{ inicio, fim, uf, titular, participacao?, deTitular?, exercicios?, afastamentosDoTitular? }]
 *   Para mandatos de suplente: `deTitular` = { id, nome } do senador substituído, os períodos em que o
 *   suplente exerceu o mandato (com o motivo do fim de cada um) e os afastamentos do titular nesse mandato.
 */
export const montarMandatos = (historicoJson) => {
  const lista = arr(historicoJson && historicoJson.ListaParlamentarLegislatura && historicoJson.ListaParlamentarLegislatura.Parlamentares
    && historicoJson.ListaParlamentarLegislatura.Parlamentares.Parlamentar)

  // mandato do titular, pelo código do mandato (para achar os afastamentos dele)
  const mandatoDoTitular = new Map()
  for (const p of lista) {
    for (const m of arr(p.Mandatos && p.Mandatos.Mandato)) {
      if (/^Titular/i.test(m.DescricaoParticipacao || '') && m.CodigoMandato) mandatoDoTitular.set(String(m.CodigoMandato), m)
    }
  }

  // períodos em que suplentes exerceram cada mandato (para mostrar quem substituiu o titular)
  const suplentesDoMandato = new Map()
  for (const p of lista) {
    const ident = p.IdentificacaoParlamentar || {}
    for (const m of arr(p.Mandatos && p.Mandatos.Mandato)) {
      if (/^Titular/i.test(m.DescricaoParticipacao || '') || !m.CodigoMandato) continue
      const k = String(m.CodigoMandato)
      if (!suplentesDoMandato.has(k)) suplentesDoMandato.set(k, [])
      for (const e of exerciciosDe(m)) {
        suplentesDoMandato.get(k).push({ id: String(ident.CodigoParlamentar || ''), nome: ident.NomeParlamentar || '', participacao: m.DescricaoParticipacao || 'Suplente', ...e })
      }
    }
  }

  const porSenador = new Map()
  for (const p of lista) {
    const id = String((p.IdentificacaoParlamentar || {}).CodigoParlamentar || '')
    if (!id) continue
    const vistos = new Map()
    for (const m of arr(p.Mandatos && p.Mandatos.Mandato)) {
      const leg1 = m.PrimeiraLegislaturaDoMandato && m.PrimeiraLegislaturaDoMandato.NumeroLegislatura
      if (!leg1) continue
      const leg2 = (m.SegundaLegislaturaDoMandato && m.SegundaLegislaturaDoMandato.NumeroLegislatura) || leg1
      const inicio = anoDeInicio(leg1)
      const titular = /^Titular/i.test(m.DescricaoParticipacao || '')
      const mandato = { inicio, fim: anoDeInicio(leg2) + 4, uf: m.UfParlamentar || '', titular }
      mandato.exercicios = exerciciosDe(m)
      if (titular) {
        mandato.substitutos = (m.CodigoMandato && suplentesDoMandato.get(String(m.CodigoMandato)) || [])
          .slice().sort((a, b) => a.inicio.localeCompare(b.inicio))
      } else {
        mandato.participacao = m.DescricaoParticipacao || 'Suplente'
        if (m.Titular && m.Titular.CodigoParlamentar) {
          mandato.deTitular = { id: String(m.Titular.CodigoParlamentar), nome: m.Titular.NomeParlamentar || '' }
        }
        const mt = m.CodigoMandato && mandatoDoTitular.get(String(m.CodigoMandato))
        mandato.afastamentosDoTitular = exerciciosDe(mt).filter((e) => e.fim && e.causa)
      }
      vistos.set(m.CodigoMandato || `${leg1}-${m.UfParlamentar}`, mandato)
    }
    const mandatos = [...vistos.values()].sort((a, b) => a.inicio - b.inicio)
    if (mandatos.length) porSenador.set(id, mandatos)
  }
  return porSenador
}

// -----------------------------------------------------------------------------------------
// Assessores (servidores lotados no gabinete e nos escritórios de apoio de cada senador)
// -----------------------------------------------------------------------------------------

const PALAVRAS_IGNORADAS = new Set(['DO', 'DA', 'DE', 'DOS', 'DAS', 'E', 'SEN', 'SENADOR', 'SENADORA', 'PROF', 'PROFA', 'PROFESSOR', 'PROFESSORA', 'DR', 'DRA'])
const palavras = (s) => normalizar(s).split(' ').filter((p) => p.length > 1 && !PALAVRAS_IGNORADAS.has(p))

/** "Escritório de Ap. 1 da Sen. Profa. Dorinha Seabra" -> { local: 'escritorio', nome: 'Profa. Dorinha Seabra' } */
export const lerLotacao = (nomeLotacao) => {
  const t = String(nomeLotacao || '').replace(/\s+/g, ' ').trim()
  const m = /^(Gabinete|Escrit[oó]rio)\b.*?\b(?:Senador[a]?|Sen\.)\s+(.+)$/i.exec(t)
  if (!m) return null
  return { local: /^Gab/i.test(m[1]) ? 'gabinete' : 'escritorio', nome: m[2].trim() }
}

/** A API administrativa devolve listas puras ou { data: [...] }. */
export const comoLista = (x) => (Array.isArray(x) ? x : x && Array.isArray(x.data) ? x.data : x && Array.isArray(x.content) ? x.content : [])

const somaBR = (...vals) => centavos(vals.reduce((a, v) => a + numeroBR(v), 0))

/** Valores pagos a um servidor no mês (soma das folhas normal e suplementar). */
const valoresDoMes = (linhas) => {
  let bruto = 0, liquido = 0, auxilios = 0, descontos = 0
  for (const r of linhas) {
    bruto += somaBR(r.remuneracao_basica, r.vantagens_pessoais, r.funcao_comissionada, r.gratificacao_natalina,
      r.horas_extras, r.outras_eventuais, r.abono_permanencia, r.reversao_teto_constitucional)
    descontos += somaBR(r.previdencia, r.imposto_renda, r.faltas)
    auxilios += somaBR(r.auxilios, r.vantagens_indenizatorias, r.diarias)
    liquido += numeroBR(r.remuneracao_liquida)
  }
  return { bruto: centavos(bruto), descontos: centavos(descontos), auxilios: centavos(auxilios), liquido: centavos(liquido) }
}

/**
 * @param servidores     /api/v1/servidores/servidores/ativos (Transparência do Senado)
 * @param remuneracoes   /api/v1/servidores/remuneracoes/<ano>/<mes>
 * @param senadores      Map de montarSenadores (só os em exercício têm gabinete)
 * @returns Map codigo -> { mes: 'AAAA-MM', lista: [...], resumo }
 *
 * O código ("sequencial") de um servidor muda entre as duas listas, então a remuneração é
 * associada pelo nome; nomes repetidos (homônimos) ficam sem valor, para não atribuir o
 * salário de outra pessoa.
 */
export const montarAssessores = (servidores, remuneracoes, senadores, problemas = []) => {
  const candidatos = [...senadores.values()].filter((s) => s.emExercicio)
  const cacheLotacao = new Map()
  const senadorDaLotacao = (nome) => {
    if (cacheLotacao.has(nome)) return cacheLotacao.get(nome)
    const pal = new Set(palavras(nome))
    let melhor = null
    let pontos = 0
    for (const s of candidatos) {
      const ps = palavras(s.nome)
      const comuns = ps.filter((p) => pal.has(p)).length
      // todas as palavras do nome parlamentar, ou pelo menos duas em comum
      const ok = comuns === ps.length || comuns >= 2
      if (ok && comuns > pontos) {
        melhor = s
        pontos = comuns
      }
    }
    cacheLotacao.set(nome, melhor)
    return melhor
  }

  const porNome = new Map()
  let mes = ''
  for (const r of comoLista(remuneracoes)) {
    const k = normalizar(r.nome)
    if (!porNome.has(k)) porNome.set(k, [])
    porNome.get(k).push(r)
    if (r.ano && r.mes) mes = `${r.ano}-${String(r.mes).padStart(2, '0')}`
  }
  const quantosComNome = new Map()
  for (const x of comoLista(servidores)) quantosComNome.set(normalizar(x.nome), (quantosComNome.get(normalizar(x.nome)) || 0) + 1)

  const porSenador = new Map()
  const naoAssociadas = new Set()
  for (const x of comoLista(servidores)) {
    const lot = lerLotacao(x.lotacao && x.lotacao.nome)
    if (!lot) continue
    if (/^PARLAMENTAR/i.test(x.vinculo || '')) continue // o próprio senador, lotado no gabinete (não é assessor)
    const s = senadorDaLotacao(lot.nome)
    if (!s) {
      naoAssociadas.add(x.lotacao.nome.trim())
      continue
    }
    const k = normalizar(x.nome)
    const linhas = porNome.get(k) || []
    const homonimo = quantosComNome.get(k) > 1 || new Set(linhas.map((r) => r.sequencial)).size > 1
    if (!porSenador.has(s.id)) porSenador.set(s.id, [])
    porSenador.get(s.id).push({
      n: x.nome,
      c: (x.funcao && x.funcao.nome) || (x.cargo && x.cargo.nome) || '',
      v: x.vinculo || '',
      l: lot.local === 'gabinete' ? 'g' : 'e',
      a: x.ano_admissao || undefined,
      r: !homonimo && linhas.length ? valoresDoMes(linhas) : undefined,
      h: homonimo ? 1 : undefined,
    })
  }
  for (const l of naoAssociadas) problemas.push(`Assessores: lotação "${l}" não associada a um senador em exercício`)

  const resultado = new Map()
  for (const [id, lista] of porSenador) {
    lista.sort((a, b) => (b.r ? b.r.bruto : -1) - (a.r ? a.r.bruto : -1) || a.n.localeCompare(b.n, 'pt-BR'))
    const comValor = lista.filter((a) => a.r)
    resultado.set(id, {
      mes,
      lista,
      resumo: {
        total: lista.length,
        gabinete: lista.filter((a) => a.l === 'g').length,
        escritorio: lista.filter((a) => a.l === 'e').length,
        bruto: centavos(comValor.reduce((t, a) => t + a.r.bruto, 0)),
        liquido: centavos(comValor.reduce((t, a) => t + a.r.liquido, 0)),
        comValor: comValor.length,
        // comissionados (sem vínculo efetivo): contam para o limite de 50 e para a verba de gabinete
        comissionados: lista.filter((a) => /COMISSION/i.test(a.v)).length,
        brutoComissionados: centavos(comValor.filter((a) => /COMISSION/i.test(a.v)).reduce((t, a) => t + a.r.bruto, 0)),
        mes,
      },
    })
  }
  return resultado
}

// -----------------------------------------------------------------------------------------
// Índice (todos os senadores, com os totais) — o único arquivo lido ao abrir o site
// -----------------------------------------------------------------------------------------

const moradiaDoSenador = (s, beneficios, relatorio) => {
  const b = beneficios.get(s.id)
  const doMes = relatorio.get(chaveNome(s.nome, s.uf)) || (s.nomeCompleto ? relatorio.get(chaveNome(s.nomeCompleto, s.uf)) : undefined)
  const a = b && b.anos && Object.keys(b.anos).length ? b.anos : undefined
  if (!a && !doMes) return undefined
  return { a, m: doMes ? [doMes.auxilio ? 1 : 0, doMes.imovel ? 1 : 0] : undefined }
}

export const montarIndice = ({ senadores, ceaps, votacoes, materias, mesa = [], mandatos = new Map(), assessores = new Map(), beneficios = new Map(), relatorioMoradia = new Map(), legAtual, geradoEm }) => {
  const naMesa = new Map(mesa.map((m) => [m.id, m]))
  const anosCeaps = new Set()
  const lista = []
  for (const s of senadores.values()) {
    const t = ceaps.totais.get(s.id) || {}
    const vot = votacoes.votos.get(s.id) || []
    const mat = materias.get(s.id)
    const temAlgo = Object.keys(t).length || vot.length || (mat && mat.resumo.total) || s.emExercicio || naMesa.has(s.id)
    if (!temAlgo) continue
    const g = {}
    for (const [ano, a] of Object.entries(t)) {
      anosCeaps.add(Number(ano))
      g[ano] = [a.total, Object.entries(a.cat).map(([c, v]) => [Number(c), v]).sort((x, y) => y[1] - x[1])]
    }
    const anosVotos = [...new Set(vot.map((v) => v[0]))].sort((a, b) => a - b)
    lista.push({
      id: s.id,
      n: s.nome,
      nc: s.nomeCompleto || undefined,
      uf: s.uf || '',
      p: s.partido || '',
      b: s.bloco || undefined,
      sx: s.sexo || undefined,
      f: s.foto || undefined,
      pg: s.pagina || undefined,
      em: s.email || undefined,
      tel: s.telefone || undefined,
      ex: s.emExercicio ? 1 : 0,
      pa: s.participacao || undefined,
      // cargo na Mesa Diretora (composição atual) e posição na ordem oficial
      cg: naMesa.has(s.id) ? naMesa.get(s.id).cargo : undefined,
      cgo: naMesa.has(s.id) ? naMesa.get(s.id).ordem : undefined,
      lid: s.membroLideranca ? 1 : undefined,
      sc: s.semCadastro ? 1 : undefined,
      leg: s.legislaturas,
      g,
      vt: vot.length ? { ...resumirVotos(vot), anos: anosVotos } : undefined,
      // mandatos: [[ano de início, ano de fim, UF, 1 = titular / 0 = suplente], ...]
      // suplente: 5º item = { p: "1º Suplente", t: [código, nome do titular], ex: [[início, fim, motivo]], at: [[data, motivo]] }
      md: mandatos.has(s.id) ? mandatos.get(s.id).map((m) => (m.titular ? [m.inicio, m.fim, m.uf, 1, ...(m.exercicios.length || m.substitutos.length ? [{
        ex: m.exercicios.map((e) => [e.inicio, e.fim, e.causa]),
        sb: m.substitutos.length ? m.substitutos.map((e) => [e.id, e.nome, e.participacao, e.inicio, e.fim, e.causa]) : undefined,
      }] : [])] : [m.inicio, m.fim, m.uf, 0, {
        p: m.participacao,
        t: m.deTitular ? [m.deTitular.id, m.deTitular.nome] : undefined,
        ex: (m.exercicios || []).map((e) => [e.inicio, e.fim, e.causa]),
        at: (m.afastamentosDoTitular || []).map((e) => [e.fim, e.causa]),
      }])) : undefined,
      as: assessores.has(s.id) ? assessores.get(s.id).resumo : undefined,
      mt: mat && mat.resumo.total ? mat.resumo : undefined,
      // moradia em Brasília: a = { ano: [meses de auxílio-moradia, meses de imóvel funcional] }
      // (0 = não utilizou; null = utilizou, sem o número de meses); m = relatório do mês [auxílio, imóvel] (1/0)
      bn: moradiaDoSenador(s, beneficios, relatorioMoradia),
    })
  }
  lista.sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'))
  return {
    versao: 1,
    geradoEm,
    legislaturaAtual: legAtual,
    categorias: ceaps.categorias,
    anosCeaps: [...anosCeaps].sort((a, b) => a - b),
    anosVotacoes: Object.keys(votacoes.porAno).map(Number).filter((a) => votacoes.porAno[a].length).sort((a, b) => a - b),
    atualizacaoCeaps: ceaps.atualizacoes,
    mesa: mesa.filter((m) => lista.some((s) => s.id === m.id)),
    senadores: lista,
  }
}
