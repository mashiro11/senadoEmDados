/*
 * Glossário dos termos técnicos usados nas abas "Emendas" e "Eleição". O MESMO arquivo está no
 * posicionamento-parlamentares (src/analises/glossario.js) e no senadoEmDados (src/glossario.js).
 * Cada termo: [título, explicação]. Texto próprio, em linguagem simples; na dúvida vale a norma oficial.
 */
export const GLOSSARIO = {
  // Orçamento e emendas
  emenda: ['Emenda parlamentar', 'Mudança que deputados e senadores fazem no projeto de Orçamento da União para destinar dinheiro a obras, serviços ou entidades, em geral nos seus estados. É apresentada no ano anterior ao do orçamento.'],
  rp6: ['Emenda individual (RP 6)', 'Parte do orçamento que cada parlamentar indica sozinho, todo ano, em valor igual para todos da mesma Casa. A execução é obrigatória (impositiva) desde 2015, e metade deve ir para a saúde. "RP" é o identificador de resultado primário, um código que separa os tipos de despesa no orçamento.'],
  rp7: ['Emenda de bancada (RP 7)', 'Emenda apresentada em conjunto pelos parlamentares de um mesmo estado. Também é de execução obrigatória.'],
  rp8: ['Emenda de comissão (RP 8)', 'Emenda apresentada por uma comissão da Câmara, do Senado ou do Congresso. O autor formal é a comissão, mas o destino de cada pagamento é pedido por parlamentares, chamados apoiadores ou solicitantes. Não é de execução obrigatória.'],
  rp9: ['Emenda de relator (RP 9)', 'Emenda feita pelo relator-geral do orçamento, usada entre 2020 e 2022 para distribuir recursos a pedido de parlamentares, sem que o nome de quem pedia aparecesse no orçamento (o chamado "orçamento secreto"). O STF a declarou inconstitucional em dezembro de 2022; desde então os pedidos passaram a ser registrados.'],
  autorFormal: ['Autor formal', 'Quem aparece como autor da emenda no orçamento. Nas emendas de comissão é a comissão; nas de relator, o relator-geral. Quem de fato indicou o destino é o apoiador.'],
  apoiador: ['Apoiador (ou solicitante)', 'Parlamentar que pediu que recursos de uma emenda de comissão ou de relator fossem para um destino. O Portal da Transparência publica esses pedidos desde 2020, empenho a empenho. Um mesmo empenho pode ter vários apoiadores.'],
  apoioRetirado: ['Apoio retirado', 'Pedido que o próprio parlamentar desfez depois de registrado. Não entra nos valores.'],
  pix: ['Transferência especial ("emenda Pix")', 'Modalidade de emenda individual em que o dinheiro vai direto para o caixa do estado ou município, sem convênio e sem projeto definido antes. Quem recebe declara depois, num plano de trabalho, onde vai usar. Criada em 2019; desde 2024, decisões do STF exigem que o plano de trabalho seja apresentado e aprovado antes do pagamento.'],
  finalidade: ['Transferência com finalidade definida', 'Emenda individual em que o uso do dinheiro é fixado antes (uma obra, um equipamento, o custeio da saúde), em geral por convênio ou repasse fundo a fundo.'],
  empenhado: ['Empenhado', 'Valor que o governo reservou para pagar aquela despesa: é o compromisso de gastar. Nem todo valor empenhado chega a ser pago.'],
  pago: ['Pago', 'Valor que de fato saiu do caixa do governo para quem recebe. Aqui soma o pago no próprio ano do orçamento e os restos a pagar pagos depois.'],
  restos: ['Restos a pagar', 'Despesa empenhada num ano e paga em anos seguintes. É comum em emendas: a obra começa num ano e é paga ao longo de outros.'],
  favorecido: ['Favorecido', 'Quem recebeu o pagamento: prefeitura, fundo municipal de saúde, estado, entidade sem fins lucrativos ou empresa. O Portal identifica pelo CNPJ.'],
  entidade: ['Entidade privada sem fins lucrativos', 'Associação, fundação privada, organização social ou religiosa que recebe dinheiro da emenda para prestar um serviço (por exemplo, um hospital filantrópico ou uma APAE).'],
  empresa: ['Pagamento direto a empresa', 'Quando um órgão federal usa a emenda para comprar algo (máquinas, veículos, obras) e paga o fornecedor diretamente; o bem é depois entregue ao município.'],
  bancoBrasil: ['Banco do Brasil como favorecido', 'Até 2024, parte dos repasses aparece como paga ao Banco do Brasil, que opera a conta de repasse. Nesses casos o arquivo não mostra o destino final, e o valor fica fora das porcentagens.'],
  acao: ['Ação orçamentária (finalidade)', 'O que a despesa financia dentro do orçamento, como "custeio da atenção primária à saúde" ou "implantação e qualificação viária". É a finalidade mais detalhada que os arquivos do Portal trazem para cada empenho; a descrição da compra específica fica na nota de empenho (link "Empenho").'],
  funcao: ['Função do orçamento', 'Grande área a que a despesa pertence: saúde, educação, urbanismo, agricultura etc. As transferências especiais aparecem como "encargos especiais".'],
  convenio: ['Convênio', 'Acordo em que o governo federal repassa dinheiro a um estado, município ou entidade para um objeto definido (uma obra, a compra de equipamentos). O objeto e quem recebe (o convenente) ficam registrados; os documentos completos estão no Transferegov.'],
  parceria: ['Parceria ou repasse com objeto registrado', 'Instrumento registrado com a emenda que diz para que o dinheiro foi: repasses fundo a fundo da saúde (por exemplo, "incremento da média e alta complexidade") e parcerias com organizações da sociedade civil, com plano de trabalho.'],
  regionalizacao: ['Destino do gasto (regionalização)', 'Município ou estado onde a despesa é aplicada, registrado na nota de empenho. Numa compra feita por órgão federal, mostra para onde vai o bem, mesmo que a empresa fique em outro lugar.'],
  notaEmpenho: ['Nota de empenho', 'Documento que reserva o dinheiro para uma despesa. Traz o favorecido, o valor e a "observação", texto em que o órgão descreve o que está comprando ou contratando.'],
  mediana: ['Mediana', 'Valor do meio quando todos os parlamentares são postos em ordem: metade fica acima, metade abaixo. Diferente da média, não é puxada por casos extremos.'],
  // Eleição
  votosNominais: ['Votos nominais', 'Votos dados ao número de um candidato. Os percentuais desta aba usam só esses votos, sem os de legenda, brancos e nulos.'],
  legenda: ['Voto de legenda', 'Voto dado só ao número do partido, sem escolher candidato. Conta para o partido na divisão das vagas de deputado, mas não para nenhum candidato.'],
  quociente: ['Quociente partidário (QP)', 'Na eleição para deputado, as vagas são divididas entre partidos (ou federações) pelo total de votos de cada um. "Eleito pelo quociente partidário" é quem ficou com uma das vagas obtidas diretamente por essa conta, na ordem dos mais votados do partido.'],
  media: ['Eleito por média', 'Vagas que sobram depois da divisão pelo quociente são distribuídas pelas maiores médias de votos por vaga. Quem entra assim foi "eleito por média".'],
  suplente: ['Suplente', 'Na Câmara, é quem não se elegeu mas ficou na fila do partido (ou da coligação) e assume quando um titular sai. No Senado, cada senador é eleito com dois suplentes na mesma chapa, que não recebem votos próprios.'],
  coligacao: ['Coligação e federação', 'Coligação é a união de partidos só para a eleição; para deputado, foi proibida a partir de 2020. Federação é a união de partidos por pelo menos quatro anos, que funciona como um só partido na eleição e no mandato.'],
  maisVotado: ['Mais votado no município', 'Quando o parlamentar teve mais votos que qualquer outro candidato ao mesmo cargo naquele município.'],
  concentracao: ['Concentração dos votos', 'Mede se os votos vieram de poucos municípios (um reduto) ou espalhados pelo estado. "Metade dos votos veio de N municípios" é o menor número de municípios que soma metade da votação.'],
  antesEleicao: ['Emendas antes da eleição', 'Emendas individuais dos quatro orçamentos até o ano da eleição: o dinheiro que já chegava aos municípios quando o eleitor votou. Mostrar os dois dados juntos não prova que um causou o outro.'],
  noMandato: ['Emendas no mandato', 'Emendas individuais dos orçamentos emendados durante o mandato conquistado naquela eleição.'],
}
