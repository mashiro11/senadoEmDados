# Senado em Dados

Gastos da cota parlamentar (CEAPS), votações nominais e matérias dos senadores, a partir dos
[dados abertos do Senado Federal](https://www12.senado.leg.br/dados-abertos). Projeto irmão do
[posicionamento-parlamentares](https://github.com/mashiro11/posicionamento-parlamentares) (Câmara dos Deputados),
com a mesma infraestrutura: site estático no GitHub Pages e dados pré-gerados pelo GitHub Actions,
sem servidor nem banco de dados.

## O que o site mostra

- **O mandato no Senado** (topo da página): 8 anos, renovação alternada de 1/3 (27) e 2/3 (54) das 81 cadeiras,
  com o plenário em semicírculo e a linha do tempo dos grupos. Cada grupo tem uma cor, pela legislatura em que o
  mandato começou (`src/mandato.js`); a mesma cor aparece no selo e na faixa lateral do cartão de cada senador
  ("57ª · 2023–2031") e na tela do senador.
- **Mesa Diretora**: composição atual (titulares e suplentes) com o cargo de cada um, destacado também
  nos cartões, no ranking de gastos e na tela do senador.
- **Resumo do ano**: total da cota, divisão por categoria, maiores gastos, gasto da Mesa e a série desde 2008,
  além do valor da cota por senador (por mês e por ano: média, menor, maior e a tabela de cada estado).
  Na tela do senador aparece a cota do seu estado e quanto dela foi usado no ano ou mês filtrado
  (de 2024 em diante). Tabelas e fontes em `src/cota.js`: a vigente desde 1º/03/2025 (Ato do Presidente
  nº 8/2025) foi reconstruída a partir do Ato da Comissão Diretora nº 2/2023 e confere com os valores
  divulgados (média R$ 46.402,62, menor R$ 36.582,46, maior R$ 52.798,82); se o Senado mudar os valores,
  atualize `TABELA_2025` (ou acrescente uma nova tabela em `cotaMensal`).
- **Lista de senadores** (em exercício ou todos com gastos no ano), agrupada por estado ou partido,
  com pesquisa e ordenação por gasto total, por categoria, presença nas votações ou projetos apresentados.
- **Tela do senador** (link direto: `#senador/<código>`):
  - *Período* (gastos e votações): o mandato atual completo (8 anos = duas legislaturas, o padrão), mandatos
    anteriores, cada legislatura separadamente ou todo o período (`src/periodos.js`);
  - *Gastos* (no formato do posicionamento-parlamentares): botões de legislatura (e do mandato de 8 anos);
    visualização *Todo o período*, *Por ano* (gráfico por ano; clicar escolhe o ano) ou *Por mês* (os anos
    do período para escolher e o gráfico por mês; clicar escolhe o mês), com cada coluna dividida por
    categoria. Uma categoria fica sempre escolhida (por padrão, a de maior gasto); os gastos dela aparecem
    agrupados por fornecedor (CNPJ/CPF), e clicar num fornecedor lista cada gasto (há também a opção de
    ver item a item).
    Cada despesa leva à sua página no Portal da Transparência do Senado, com o comprovante digitalizado
    (nota fiscal, recibo, fatura) em PDF a partir de 2020; de 2015 a 2019 há só a página de detalhe;
    antes de 2015 o Senado não publica o detalhe individual. O link é montado a partir do código do
    senador, da categoria, do mês e do `COD_DOCUMENTO` do CSV (id da página = código − 2.000.000);
    ver `linkDespesa` em `src/formato.js`;
  - *Votações*: todos os votos nominais no Plenário desde 2007, por ano, com link para a matéria;
  - *Matérias*: projetos, PECs e requerimentos de autoria (primeiro autor ou coautoria), com situação;
  - *Assessores*: servidores lotados no gabinete e nos escritórios de apoio, com cargo, vínculo e os valores
    pagos a cada um (bruto, líquido, auxílios) no mês mais recente da folha publicada pelo Senado.
  - *Moradia em Brasília*: se o senador recebe auxílio-moradia ou usa apartamento funcional, ano a ano, com o
    número de meses, lido da página "Recursos utilizados" de cada senador no Portal da Transparência
    (`www6g.senado.leg.br/transparencia/sen/<código>/?ano=<ano>`), e a situação do mês pelo relatório
    `adm-dadosabertos/api/v1/senadores/auxilio-moradia-imoveis-funcionais` (ver `scripts/dados/lib/beneficios.mjs`).
    O gerador guarda só o resultado em `<brutos>/beneficios/` e, a cada execução, consulta de novo só o ano atual.
  - *Emendas*: emendas individuais do senador (empenhado, pago, quem recebeu, municípios, entidades e empresas,
    transferências especiais "Pix") e apoios a emendas de comissão e de relator, ano a ano, comparados à mediana
    do Senado. Fonte: Portal da Transparência (CGU), arquivos `emendas-parlamentares/UNICO` e
    `apoiamento-emendas-parlamentares-documentos/<ano>`. O gerador guarda o agregado em `<brutos>/emendas/portal.json.gz`
    e só baixa de novo a cada `--emendas-max-dias` (6); sem download nem cache, usa `scripts/dados/emendas-semente.json.gz`
    (arquivos do Portal de 17/12/2026). Com os zips já baixados: `--emendas-local <pasta>`. Regras em `src/emendas.js`
    (o mesmo arquivo do posicionamento-parlamentares).
    A aba também mostra "para que foi o dinheiro": os objetos registrados nos convênios, nos repasses e
    parcerias (inclui repasses fundo a fundo da saúde) e nos planos de trabalho das emendas Pix, todos dos arquivos
    do Portal que o gerador já baixa. Com uma chave da API do Portal da Transparência (cadastro gratuito em
    https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email), guardada no GitHub como segredo
    `PORTAL_TRANSPARENCIA_CHAVE` (Settings → Secrets and variables → Actions), o gerador lê aos poucos as notas de
    empenho das emendas pagas diretamente a empresas e mostra, para cada empresa, o município de destino do gasto
    e a descrição da compra. A leitura respeita o limite de requisições da API, dura até `--documentos-minutos`
    (20) por execução, começa pelos orçamentos mais recentes e fica guardada num cache
    (`<brutos>/emendas/documentos.json.gz`), então as emendas antigas são lidas uma vez só.
  - *Eleição*: votação do senador em cada eleição que o levou ao mandato (desde 1994), por município, com mapa
    (percentual do município, votos, ou onde foi o mais votado), posição no estado e concentração dos votos. Para
    o suplente, a votação do titular da chapa. Fonte: TSE, "Votação nominal por município e zona"; a votação passada
    não muda, então vem da semente `scripts/dados/eleicoes-semente.json.gz`, e os mapas (malha do IBGE) ficam em
    `public/mapas/<UF>.json`. Depois de uma eleição nova: `node scripts/dados/tse-semente.mjs --saida
    scripts/dados/eleicoes-semente.json.gz --nomes <indice.json dos sites>` (lê o TSE por partes, ou `--zips <pasta>`).
    Regras em `src/eleicoes.js` (o mesmo arquivo do posicionamento-parlamentares).
- **Assessores e verba de gabinete**: quantos assessores um senador pode ter (12 cargos básicos, desmembráveis
  em até 50 comissionados) e quanto o gabinete pode gastar com eles por mês e por ano, com a comparação com
  os gabinetes atuais. Valores e fontes em `src/gabinete.js` (Regulamento Administrativo do Senado, Anexo I,
  e tabela de remuneração dos cargos em comissão); atualize-os quando o Senado publicar uma nova tabela.
- **Suplentes**: o cartão indica de quem o senador é suplente; a tela de detalhes mostra o titular substituído
  (com link), por que ele deixou o exercício (licença, renúncia, falecimento...) e os períodos em que o suplente
  exerceu o mandato, com a data de início e de término da suplência, a partir do histórico de mandatos da API legislativa.
- **Veículos alugados e Combustível** (botões na categoria de locomoção dos gastos, acima da lista de notas; usam
  todos os anos). Uma exclamação vermelha no botão indica discrepância:
  - *Veículos alugados*: as notas de locação agrupadas por veículo (placa, Renavam, chassi ou modelo e ano), com o
    total pago comparado ao valor do veículo na Tabela FIPE do mês (API pública da Parallelum, consultada no
    navegador, com cache por mês). Discrepância: aluguel total acima do valor FIPE do veículo.
  - *Combustível*: as notas de combustível (sem aeronaves) comparadas com o levantamento de preços da ANP (média e
    máximo mensais por estado). Os litros vêm da nota quando ela informa; senão são estimados pelo preço médio do
    estado do senador ou do DF (o maior). Discrepâncias: preço por litro da nota acima do máximo da ANP (2% de
    tolerância) e mês com mais de 500 litros (`LIMITE_LITROS_MES` em `src/combustivel.js`).
  - O gerador baixa as planilhas mensais por estado da ANP e publica `dados/anp.json`; no modo ao vivo elas vêm pelo
    proxy `/anp` (Vite e nginx). Leitor de XLSX sem dependências em `scripts/dados/lib/xlsx.mjs`.
- **Cores das categorias**: as mesmas do posicionamento-parlamentares, pelo tipo de gasto equivalente da
  cota da Câmara (ex.: "Divulgação da atividade parlamentar" em azul, aluguel de escritório = "Manutenção de
  escritório" em rosa); a tabela de equivalências está em `src/formato.js` (`EQUIVALENCIAS_CAMARA`).
- **Histórico de valores**: gráficos do valor da cota (média, menor e maior valor estadual, desde a criação da CEAPS
  em 2011) e da verba de gabinete (desde dez/2015); cada ponto abre o ato ou a lei que fixou o valor (`src/historico.js`).
- **Cota por cadeira**: a CEAPS é da cadeira (o titular não a usa enquanto o suplente exerce o mandato), por isso o
  resumo explica quantas pessoas receberam reembolsos no ano e calcula a média sobre as 81 cadeiras.
- **Exercício do mandato**: senadores fora de exercício mostram quando e por que saíram; titulares que se afastaram e
  voltaram têm a linha do tempo do mandato, com os períodos em que exerceram e os suplentes que os substituíram.
- **Cartão do senador**: quantos mandatos para os quais foi eleito (histórico desde 1955) e quantos assessores tem.

## Fontes

| Dado | Origem | Atualização no Senado |
|---|---|---|
| Gastos da cota (CEAPS) | `https://www.senado.leg.br/transparencia/LAI/verba/despesa_ceaps_<ano>.csv` (2008 em diante) | diária |
| Senadores | API legislativa: `/senador/lista/atual` e `/senador/lista/legislatura/53/<atual>?exercicio=S` | diária |
| Mesa Diretora | API legislativa: `/composicao/mesaSF` | diária |
| Mandatos (histórico) | API legislativa: `/senador/lista/legislatura/40/<atual>` | diária |
| Assessores e remuneração | API administrativa: `/api/v1/servidores/servidores/ativos` e `/api/v1/servidores/remuneracoes/<ano>/<mês>` | mensal |
| Votações nominais e votos | API legislativa: `/votacao?dataInicio=&dataFim=` (2007 em diante) | diária |
| Matérias | API legislativa: `/processo?codigoParlamentarAutor=<código>` | diária |

API legislativa: <https://legis.senado.leg.br/dadosabertos> ([documentação](https://legis.senado.leg.br/dadosabertos/api-docs/swagger-ui/index.html)).

O CSV da cota identifica o senador só pelo nome parlamentar em maiúsculas (`EDUARDO GIRÃO`). O gerador
casa esse nome com o código da API (sem acentos, pelo nome parlamentar ou completo, e pela legislatura
quando há homônimos). Nomes que não forem encontrados aparecem no site com o aviso
"nome encontrado só nos gastos da cota" e são listados em `meta.json` → `problemas`.

## Desenvolvimento

Requer Node.js 22.12 ou mais recente.

```bash
npm install
npm run dev           # http://localhost:5173 — funciona sem gerar nada (consulta a API do Senado ao vivo)
npm test              # testes do gerador com amostras reais (scripts/dados/fixtures)
```

### De onde o site lê os dados

1. **Arquivos gerados** (`public/dados`, publicados no GitHub Pages): tudo pronto, carregamento instantâneo.
2. **API do Senado ao vivo**, quando esses arquivos não existem (como no `posicionamento-parlamentares`):
   o navegador baixa a lista de senadores, os gastos e as votações do ano atual; os outros anos são
   baixados ao escolher o ano ou pelos botões "Carregar gastos de todos os anos" / "Carregar votações
   desde 2007", e as matérias de cada senador ao abrir a aba. Um aviso no topo mostra o que já foi carregado.

   A API legislativa aceita chamadas de qualquer site. Os CSVs da cota (Transparência do Senado) e a
   API administrativa (assessores) não (CORS): o navegador os pede a `/senado-transparencia/...` e
   `/senado-adm/...`, e o servidor repassa ao Senado. Esse proxy
   existe no `npm run dev`, no `npm run preview` e no nginx do Docker (`docker/nginx.conf`); no GitHub
   Pages não há proxy, mas lá os dados gerados são publicados.

   Se o proxy não conseguir baixar do Senado, o aviso no topo mostra o código do erro e um botão
   "Tentar de novo"; o motivo exato fica no log do servidor, nas linhas `[senado-transparencia]`
   (`docker compose logs dev` ou o terminal do `npm run dev`). O proxy do Vite não verifica o
   certificado do Senado (o servidor nem sempre envia a cadeia completa, que o navegador completa
   sozinho e o Node não); são dados públicos, só leitura, e o proxy só existe no desenvolvimento.

   Para usar a API ao vivo mesmo com os arquivos gerados: `?fonte=api` na URL (há um link no rodapé)
   ou `VITE_FONTE=api npm run dev`.

O modo ao vivo usa as mesmas funções do gerador (`scripts/dados/lib/montar.mjs`), então os números
são os mesmos; só os totais históricos (série por ano, presença) dependem de quantos anos já foram baixados.

Gerar os arquivos (como o GitHub Actions faz):

```bash
npm run dados:teste                              # amostra: 10 senadores, gastos e votações de 2025–2026 (~1 min)
npm run dados                                    # tudo (primeira vez: ~200 MB de downloads, 10–20 min)
node scripts/dados/gerar.mjs --help              # todas as opções
node scripts/dados/gerar.mjs --saida public/dados --anos 2026 --max 5
```

Os arquivos baixados ficam em `.brutos/` (cache): numa segunda execução só o ano atual e o anterior
(gastos e votações) e as matérias de quem está em exercício são baixados de novo.
`--atualizar-tudo` baixa tudo de novo; `--offline` não baixa nada.

Para desenvolver com os dados do site publicado, sem gerar nada:

```bash
VITE_DADOS_URL=https://mashiro11.github.io/senadoEmDados/dados npm run dev
# Windows (PowerShell): $env:VITE_DADOS_URL="https://mashiro11.github.io/senadoEmDados/dados"; npm run dev
```

## Docker

Sem instalar Node na máquina (só Docker Desktop ou Docker Engine com o plugin compose):

```bash
docker compose up --build                                 # desenvolvimento: http://localhost:5173
docker compose --profile prod up --build web              # produção (nginx): http://localhost:8080
docker compose run --rm dados --max 10 --anos 2025,2026   # opcional: gerar uma amostra (~1 min)
docker compose run --rm dados                             # opcional: gerar tudo (primeira vez: 10–20 min)
```

Sem dados gerados, os dois servidores (dev e nginx) consultam a API do Senado ao vivo.

| Serviço | O que faz |
|---|---|
| `dados` | roda o gerador e grava em `./public/dados`, com o cache dos downloads em `./.brutos`. Aceita as mesmas opções de `gerar.mjs` (`--help`) |
| `dev` | servidor do Vite com hot reload; `src/`, `scripts/`, `public/`, `index.html` e `vite.config.js` são montados da sua máquina |
| `web` | build de produção servido pelo nginx; `./public/dados` é montada em `/dados` (somente leitura) |

Os dados não entram na imagem: para atualizá-los, rode `docker compose run --rm dados` de novo
(o nginx passa a servir os arquivos novos sem reiniciar). Para atualizar todo dia num servidor,
agende esse comando no cron, por exemplo `41 4 * * * cd /caminho/senadoEmDados && docker compose run --rm dados`.

## Publicação (GitHub Pages)

O workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) roda **todo dia às 04:41 (Brasília)**,
a cada push na `main`/`master` e pelo botão *Run workflow*: gera os dados, faz o build e publica.
Os dados não vão para o git; os arquivos brutos ficam no cache do GitHub Actions entre as execuções.

Configuração (uma vez):

1. Crie o repositório `senadoEmDados` no GitHub (**público**: no plano gratuito o Pages só funciona em repositório público) e envie o código.
2. **Settings → Pages → Build and deployment → Source: "GitHub Actions"**.
3. Na aba **Actions**, rode *Publicar no GitHub Pages* uma primeira vez (ou faça um push).
   O site fica em `https://<usuário>.github.io/senadoEmDados/`.

### Tamanho e limites

| | Estimativa |
|---|---|
| Dados brutos (cache do Actions) | ~200 MB (CEAPS 2008–2026: 103 MB; votações: ~35 MB; matérias: ~50 MB) |
| Site publicado (`dist/`) | ~80–110 MB; cresce ~5–8 MB por ano |
| Limite do GitHub Pages | 1 GB por site (o workflow falha acima de 950 MB) |

Cada repositório tem o próprio site e a própria cota, então este projeto não divide espaço com o
`posicionamento-parlamentares`. **Agendamentos são desativados após 60 dias sem atividade no repositório**:
o GitHub avisa por e-mail; basta reativar o workflow na aba Actions ou fazer um commit.

## Arquivos gerados (`dados/`)

```
meta.json                  quando e como foram gerados, tamanhos, downloads e problemas
indice.json                todos os senadores com totais por ano e categoria, resumo de votos e matérias
despesas/<id>/<ano>.json   despesas do senador no ano: { f: [[fornecedor, cnpj]], d: [linhas], m: [12 meses] }
votos/<id>.json            [[ano, idVotacao, voto], ...]
votacoes/<ano>.json        votações nominais do ano (matéria, ementa, descrição, resultado)
materias/<id>.json         matérias de autoria do senador
assessores/<id>.json       { mes, lista: [{ n: nome, c: cargo, v: vínculo, l: 'g'|'e', a: admissão, r: { bruto, liquido, auxilios, descontos } }] }
```

A remuneração vem de uma lista em que o código do servidor é diferente do da lista de lotação, então é
associada pelo nome; quando há mais de um servidor com o mesmo nome, o valor fica em branco (`h: 1`).

Linha de despesa: `[mês, categoria, fornecedor, valor, data, documento, detalhamento, códigoDocumento]`,
em que `categoria` é a posição em `indice.categorias` e `fornecedor` a posição em `f`.
No índice, cada senador traz `g: { <ano>: [total, [[categoria, valor], ...]] }` e, se for da Mesa Diretora,
`cg` (cargo) e `cgo` (ordem oficial); `indice.mesa` lista a composição na ordem oficial.

## Estrutura

```
scripts/dados/gerar.mjs        linha de comando do gerador
scripts/dados/lib/fontes.mjs   downloads com cache e novas tentativas (respeita o limite de requisições da API)
scripts/dados/lib/csv.mjs      leitor de CSV (Windows-1252, aspas, quebras de linha nos campos)
scripts/dados/lib/montar.mjs   transformação dos dados brutos nos arquivos do site (também usada pelo site no modo ao vivo)
scripts/dados/fixtures/        amostras reais usadas nos testes
src/                           site (React + Vite)
src/dados.js                   escolhe a fonte: arquivos gerados ou API ao vivo
src/fonteApi.js                modo ao vivo: consulta o Senado no navegador e monta os mesmos dados
```
