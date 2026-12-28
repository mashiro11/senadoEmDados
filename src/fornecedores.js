// Agrupamento dos gastos por fornecedor (lógica pura, usada pela lista e pelos testes).

const soDigitos = (s) => String(s || '').replace(/\D/g, '')

/** Agrupa as despesas pelo CNPJ/CPF do fornecedor (ou pelo nome, quando não há documento). */
export const agruparPorFornecedor = (lista) => {
  const m = new Map()
  for (const d of lista) {
    const doc = soDigitos(d.forn[1])
    const chave = doc || `nome:${String(d.forn[0] || '').trim().toUpperCase()}`
    const f = m.get(chave) || { chave, doc: doc ? d.forn[1] : '', nomes: new Map(), itens: [], total: 0 }
    f.itens.push(d)
    f.total += d.valor
    const nome = String(d.forn[0] || '').trim()
    if (nome) f.nomes.set(nome, (f.nomes.get(nome) || 0) + 1)
    m.set(chave, f)
  }
  // nome exibido: o que mais aparece nas notas daquele CNPJ/CPF
  return [...m.values()].map((f) => ({ ...f, nome: ([...f.nomes.entries()].sort((a, b) => b[1] - a[1])[0] || [''])[0] }))
}
