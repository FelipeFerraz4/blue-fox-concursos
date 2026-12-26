---
name: blue-fox-concursos-importar-prova
description: Extrai as questões de uma prova de concurso em PDF (caderno + gabarito) para o formato JSON blue-fox-concursos/v1, pronto para enviar ao Blue Fox Concursos. Use quando pedirem para "importar", "extrair" ou "converter" uma prova de concurso, ou gerar o JSON de uma prova.
---

# Importar prova para o Blue Fox Concursos

Você recebe o PDF do caderno de questões e o PDF do gabarito e devolve um arquivo JSON no formato `blue-fox-concursos/v1`.

## Antes de começar
- O **número da prova** está na capa do caderno (um gabarito costuma trazer várias provas; use só a dela e a parte comum). Sem número, use `"1"`.
- **PRELIMINAR** ou **DEFINITIVO**: veja no próprio gabarito. Na dúvida, pergunte.
- A **árvore de temas** atual vem no prompt copiado da tela "Importar prova". Sem ela, crie caminhos novos.

## Como extrair
- Leia as páginas **como imagem**: provas usam duas colunas, tabelas, código e símbolos que a extração de texto perde ou embaralha. Se tiver ferramentas (ex.: Claude Code), extraia o texto coluna por coluna e confira as páginas com figura, tabela, código ou símbolo renderizando-as como imagem.
- Siga **todas** as regras de `PROMPT.md` (texto fiel, banca e órgão como "Nome (SIGLA)" com a `esfera`, negrito em `**...**`, parágrafos `[1]`, tabelas e código em Markdown, fórmulas complexas em LaTeX `$...$`, figuras descritas com `temImagem` e `paginaPdf`, 1 a 3 temas com o principal primeiro, `confianca` só quando não for alta).
- **Escreva só o essencial:** o sistema deduz `formato`, `tipo` (sem alternativas = certo/errado), `ano` (da `data`), `versoes`, `anulada: false` e o tema principal. Campos opcionais vazios ficam de fora.
- **Língua estrangeira à escolha** (ou outra parte que o candidato escolhe): extraia todas as versões e marque `"versao"` (ex.: `"Inglês"`, `"Espanhol"`) em cada questão que muda; a lista `prova.versoes` é opcional (o sistema deduz na ordem em que aparecem); as comuns ficam sem `versao`. O gabarito costuma trazer uma coluna ou duas letras por versão.
- O formato completo está em `modelo.json`, o exemplo preenchido em `exemplo.json` e as regras técnicas em `blue-fox-concursos-v1.schema.json`.

## Antes de entregar, confira
- Numeração completa, sem buracos nem repetições (com versões, o mesmo número uma vez por versão).
- Toda questão tem gabarito (ou `anulada: true`) e o gabarito existe nas alternativas.
- O gabarito confere com o PDF do gabarito, na seção da prova certa e na parte comum.
- Todo `textoBase` citado existe.
- Se puder executar código, rode `python3 validar.py <arquivo.json>`.

## Entrega
Salve como `prova-<número>.json` (ou entregue em um bloco de código) e diga ao usuário quais questões merecem revisão: as com `temImagem`, as com `confianca` diferente de `alta` e qualquer dúvida de leitura.
