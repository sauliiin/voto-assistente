# Voto assistente

[![CI e GitHub Pages](https://github.com/sauliiin/voto-assistente/actions/workflows/ci.yml/badge.svg)](https://github.com/sauliiin/voto-assistente/actions/workflows/ci.yml)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)

Site que ajuda o relator das Juntas Integradas de Julgamento Fiscal de Belo Horizonte a montar o **voto de
1ª instância** e baixá-lo em .docx, no modelo usado pelas Juntas.

**[sauliiin.github.io/voto-assistente](https://sauliiin.github.io/voto-assistente/)**

Na primeira visita, uma janela pergunta se quem usa é **servidor da PBH** ou **usuário externo**. O servidor
informa o login do SIF, e um clique em "Buscar no SIF" preenche os autos do assunto, a data da ciência e as
considerações fiscais. O usuário externo envia o PDF do auto e cola as considerações. Os dois colam a defesa e
respondem a três perguntas sobre legitimidade. A IA lê, resume, sugere o que ocultar e escreve a fundamentação do mérito
seguindo a maioria dos precedentes com o mesmo pedido e a mesma infração; **quem decide é o relator**. A
tempestividade é calculada em código, com memória de cálculo, e nunca passa pelo modelo.

![Formulário do voto](docs/tela-inicio.png)

## O que o site faz

| Seção                    | O que acontece                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Dados do processo     | Junta nº (guardada no navegador) e, num só campo, relator, protocolo, solicitante e assunto colados de uma vez, como aparecem no sistema; o site separa cada campo, reconhece no assunto o pedido (cancelamento, prazo ou os dois) e escreve o assunto com vírgulas, "e" e ponto final. Número de auto fora do formato (13 caracteres: 11 dígitos e 2 letras) é apontado na hora. Servidor: "Buscar no SIF" busca todos os autos do assunto em paralelo, com indicador de carregamento, e preenche as seções 2, 3 e 5                                                                                                                |
| 2. Autos                 | O PDF de cada auto (SIF novo ou legado) é lido pela API: número, infração, dispositivo, lei, local, data da constatação, prazo de defesa impresso e, no auto de notificação (AN), o prazo para cumprimento das exigências ("Imediato" vale 0 dia). Tudo editável; dá para incluir auto sem PDF. Na busca no SIF, o PDF do auto migrado é o original do legado, que guarda o prazo para cumprimento perdido na reimpressão do SIF novo                                                                                                                                                                                                |
| 3. Considerações fiscais | Coladas pelo relator ou trazidas do SIF (da vistoria no SIF novo ou do Relatório de Vistoria do legado; vistorias diferentes vêm separadas por auto). O fiscal responsável vem do Relatório de Vistoria (só o nome) e é citado no voto; sem ele, o voto sai com `XXXXXX`. Ao colar, CPF, telefone e e-mail são mascarados no navegador e a IA sugere trechos de servidores e do denunciante; o relator aceita, corrige ou descarta cada um, e os aceitos viram `XXXXXX`                                                                                                                                                              |
| 4. Defesa                | Texto colado e/ou PDF lido no navegador, com OCR nas páginas digitalizadas. A IA lista os argumentos num só bloco ("1 - …"), editável no próprio campo                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 5. Admissibilidade       | Tempestividade calculada em código, com memória de cálculo por auto, e as perguntas encadeadas de legitimidade e representação                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 6. Precedentes           | Só votos de 1ª instância do [acervo público das Juntas](https://github.com/sauliiin/jurisprudencia-juntas) com o mesmo pedido e a mesma infração. Os totais de deferidas, indeferidas e não conhecidas são filtros clicáveis; para cada pedido, os argumentos mais comuns e quanto cada um foi acolhido. Só para consulta                                                                                                                                                                                                                                                                                                            |
| 7. Mérito                | Antes da IA, a API compara os argumentos e as considerações fiscais com os precedentes do mesmo pedido e da mesma infração. A IA recebe só os argumentos com precedente igual e os votos com considerações mais parecidas, e escreve a fundamentação num único texto, editável. Mostra a sugestão (pela maioria dos mais parecidos), os argumentos enfrentados e os precedentes usados                                                                                                                                                                                                                                               |
| 8. Dispositivo           | Vem da sugestão do mérito, e o relator pode mudar: cada auto é mantido, cancelado ou, se for auto de notificação (AN), tem o prazo prorrogado (com os dias mais concedidos nos precedentes). O período é calculado: o prazo do auto conta da ciência (o imediato vence na própria ciência), a prorrogação começa no dia seguinte ao fim dele, e nenhum dos dois termina em dia sem expediente. Ex.: ciência em 10/10/2026, 15 dias e 180 de prorrogação: o auto vence em 26/10/2026 (25/10 é domingo) e o prazo vai de 27/10/2026 a 26/04/2027. O período entra no dispositivo do voto. Só as opções coerentes com a admissibilidade |
| 9. Voto                  | Lista do que falta e o botão "Baixar voto (.docx)", gerado no navegador                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

<table>
  <tr>
    <td><img src="docs/tela-consideracoes.png" alt="Revisão dos trechos a ocultar nas considerações fiscais"></td>
    <td><img src="docs/tela-admissibilidade.png" alt="Tempestividade com memória de cálculo e perguntas de legitimidade"></td>
  </tr>
</table>

## Como funciona

```mermaid
flowchart LR
    subgraph nav["Navegador (Angular)"]
        form[Formulário<br/>signals]
        pdfjs[pdf.js + tesseract.js<br/>PDF da defesa e OCR]
        mask[Máscara<br/>CPF · CNPJ · telefone · e-mail]
        prazo[Tempestividade<br/>em código]
        docx[docxtemplater<br/>voto .docx]
    end

    subgraph aws["API (AWS Lambda)"]
        leitor[autos_pbh<br/>leitura de PDF em memória]
        llm[Modelo de linguagem<br/>resumo e trechos a ocultar]
        busca[Busca no acervo<br/>SQLite FTS5]
    end

    pdfjs --> mask --> llm
    form -- "PDF do auto e do relatório" --> leitor
    form -- "infração" --> busca
    leitor --> form
    llm --> form
    form --> prazo --> docx
```

- **Front-end:** Angular 22 (componentes standalone, signals, detecção de mudanças `OnPush`, sem zone.js),
  TypeScript estrito com `strictTemplates`, Vitest com jsdom. pdf.js, tesseract.js e docxtemplater são
  carregados só quando usados: o carregamento inicial tem cerca de 62 kB comprimidos.
- **API:** as rotas `POST /api/relator/*` do
  [jurisprudencia-juntas](https://github.com/sauliiin/jurisprudencia-juntas#relator-assistente-api), numa função
  Lambda própria, com a leitura dos PDFs feita pelo pacote
  [`autos_pbh`](https://github.com/sauliiin/jurisprudencia-extrator/tree/main/autos_pbh). Os precedentes vêm de
  `GET /api/relator/precedentes`, na função que tem o índice do acervo.
- **Publicação:** GitHub Actions roda formatação, testes e build e publica no GitHub Pages.

## Privacidade

- O PDF da defesa é lido no navegador e não sai dele. Para o resumo vai só o texto, com CPF, CNPJ, telefone e
  e-mail já trocados por marcadores; a API mascara de novo antes do modelo.
- O PDF do auto vai à API só para leitura: fica em memória, com limite de tamanho e de páginas, não é gravado
  e o conteúdo não vai para o log.
- O fiscal é citado no voto ("após ação realizada pelo(a) fiscal NOME"): vem do Relatório de Vistoria, só o
  nome, e o relator pode corrigir; sem ele, sai `XXXXXX`. A API não devolve o nome do autuado lido do auto.
- Dados do denunciante não somem em silêncio: cada trecho sugerido aparece para o relator, que decide.
- Login do SIF: fica só no `localStorage` deste navegador e vai à API, por HTTPS, apenas na busca dos autos. A
  API usa o usuário e a senha no login daquela requisição e os descarta, sem gravar nem registrar em log;
  "Trocar acesso", no topo, apaga o login guardado.
- Nada do formulário é guardado. No `localStorage` ficam só a junta, o tipo de acesso e o login do SIF.

## Tempestividade

Regra aplicada (Decreto 16.881/18, art. 4º, e prática das Juntas):

- prazo: o impresso no auto; sem ele, o da tabela por lei; sem lei na tabela, 15 dias;
- contagem em dias corridos, sem o dia da ciência e com o do vencimento;
- vencimento em sábado, domingo, feriado ou dia sem expediente passa para o próximo dia útil;
- conta-se da ciência ou da publicação no Diário Oficial do Município, o que ocorrer por último; sem aviso de
  recebimento (AR) nos autos, presume-se tempestiva.

Cada auto mostra a memória de cálculo (por exemplo, `prazo 15 dias → ciência 06/04/2026 → vence 21/04/2026,
prorrogado para 22/04/2026: Tiradentes → protocolo 15/04/2026 → tempestiva`). Se os autos vencerem em datas
diferentes ou o caso fugir da regra (falta de AR, publicação no DOM), o relator corrige o resultado e escreve a
justificativa, que entra no voto.

### Tabelas que o relator pode ajustar

Os dois arquivos ficam em [`public/assets/`](public/assets/) e são lidos quando a página abre:

- [`prazos_defesa.json`](public/assets/prazos_defesa.json): prazo por lei, usado quando o auto não traz o
  prazo impresso. A chave é a lei como aparece no auto (`"LEI 8616/03"`):

  ```json
  {
    "padrao": { "dias": 15, "base": "Decreto 16.881/18, art. 4º" },
    "leis": { "LEI 8616/03": { "dias": 45, "base": "Código de Posturas, Lei 8.616/03" } }
  }
  ```

- [`calendario_pbh.json`](public/assets/calendario_pbh.json): feriados nacionais, os municipais de Belo
  Horizonte e o Carnaval, de 2024 a 2027, no formato `{ "data": "2026-04-21", "descricao": "Tiradentes" }`.
  Pontos facultativos mudam a cada ano e não entram na conta: quando um deles mudar o vencimento, o relator
  corrige o resultado da tempestividade com justificativa.

## O modelo do voto

[`public/assets/modelo_voto_1a_instancia.docx`](public/assets/modelo_voto_1a_instancia.docx) é o modelo das
Juntas com marcadores do [docxtemplater](https://docxtemplater.com/). Para mudar o texto fixo, edite o .docx no
Word sem apagar os marcadores:

| Marcador                                                | Conteúdo                                                                                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `{processo}` `{interessado}` `{assunto}` `{relator}`    | Seção 1 (sem assunto colado, vira "Cancelamento do auto nº …")                                                            |
| `{junta}`                                               | Seção 1, guardada no navegador                                                                                            |
| `{local}` `{dataLavratura}`                             | Local e data da constatação dos autos                                                                                     |
| `{#autos}{romano} - {numero} - {infracao}{/autos}`      | Um parágrafo por auto: "I - 20260012345AI - …"                                                                            |
| `{#consideracoes}{texto}{/consideracoes}`               | Um parágrafo por parágrafo das considerações                                                                              |
| `{#argumentos}{n} – {texto}{/argumentos}`               | Argumentos numerados, com ";" e "." no último                                                                             |
| `{tempestividade}`                                      | Frase da tempestividade, com datas e prazo, ou a justificativa da correção                                                |
| `{#irregular}…{/irregular}` `{#ilegitima}…{/ilegitima}` | Parágrafos que só aparecem nesses casos                                                                                   |
| `{merito}` `{dispositivo}` `{dataExtenso}`              | Abertura do mérito, dispositivo e data por extenso                                                                        |
| `{#fundamentos}{texto}{/fundamentos}`                   | Cada parágrafo do texto do mérito; vazio, fica o marcador amarelo "FUNDAMENTAÇÃO DA 1ª INSTÂNCIA" para o relator escrever |

## Como rodar

Requer Node.js 26.

```bash
npm ci
npm start            # http://localhost:4200, usando a API em http://127.0.0.1:8001
npm test             # testes unitários (Vitest)
npm run build        # build de produção em dist/
npm run format:check
```

Para rodar a API localmente, veja o [jurisprudencia-juntas](https://github.com/sauliiin/jurisprudencia-juntas#como-rodar).
O endereço da API fica em [`src/environments/`](src/environments/).

## Testes e qualidade

105 testes unitários cobrem:

- a tempestividade: vencimento em fim de semana, feriado emendado, virada de ano,
  autos com prazos diferentes e prazo impresso diferente da tabela;
- a legitimidade: as três perguntas encadeadas, inclusive limpar as respostas seguintes quando uma muda;
- o texto do voto: singular e plural, deferimento parcial, não conhecimento por mais de um motivo;
- a máscara de dados pessoais, sem confundir número de auto, processo, índice cadastral, datas e valores;
- a busca no SIF: a janela de acesso (servidor ou externo, login guardado e apagado), o formato do número do
  auto, o loading, e o preenchimento com um auto do SIF novo e um do legado (campos do auto, prazo para
  cumprimento, ciência, considerações mascaradas, sugestões do Relatório de Vistoria), sem apagar o que o
  relator digitou;
- a prorrogação: o período começa depois do prazo do auto e nunca termina em dia sem expediente;
- o estado do formulário, o cliente da API (erros, 429, sem conexão) e os componentes de admissibilidade e de
  geração do voto.

Antes de publicar, o fluxo inteiro foi conferido num navegador com a API local: auto e Relatório de Vistoria
reais, OCR de um PDF digitalizado, sugestões de ocultação, resumo, precedentes e o .docx gerado.

A qualidade das respostas da IA (resumo da defesa e trechos a ocultar) é medida na API, com 24 casos
fictícios: [avaliação do relator assistente](https://github.com/sauliiin/jurisprudencia-juntas#relator-assistente-api).

## Limitações

- O leitor reconhece os PDFs do SIF (novo e legado). Outros
  formatos voltam com os campos vazios, para preencher à mão.
- O OCR roda no navegador e pode errar em digitalizações ruins: o texto extraído aparece para conferência.
- O calendário traz os feriados de 2024 a 2027; pontos facultativos dependem do decreto de cada ano.
- A IA pode deixar passar um argumento ou sugerir um trecho a mais. Por isso nada vai para o voto sem
  passar pela tela.
- Ferramenta de apoio, sem vínculo oficial com a Prefeitura de Belo Horizonte. O voto deve ser revisado antes
  de assinado.

## Licença

[MIT](LICENSE).
