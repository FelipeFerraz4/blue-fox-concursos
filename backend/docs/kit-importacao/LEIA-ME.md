# Kit de importação de provas — Blue Fox Concursos

Com este kit você transforma o PDF de uma prova de concurso em um arquivo que o Blue Fox Concursos entende. Você pode usar a IA que preferir: ChatGPT, Gemini, Claude ou outra que leia PDF.

## O que tem aqui

| Arquivo | Para que serve |
| :--- | :--- |
| `LEIA-ME.md` | Este passo a passo |
| `PROMPT.md` | O texto que você cola na IA |
| `modelo.json` | Um modelo vazio do arquivo, para consulta |
| `exemplo.json` | Um exemplo real e preenchido (5 questões da Transpetro 2026) |
| `SKILL.md` | Instruções prontas para quem usa Claude (Projeto ou Claude Code) |
| `blue-fox-concursos-v1.schema.json` | Regras técnicas do formato (para validadores) |
| `validar.py` | Opcional: confere o arquivo no seu computador antes de enviar |

## Passo a passo

1. **Separe os PDFs:** o caderno de questões e o gabarito. Prefira o gabarito **definitivo** (sai depois dos recursos e pode mudar respostas ou anular questões); se só houver o preliminar, tudo bem, depois dá para atualizar.
2. **Abra a IA** e comece uma conversa nova.
3. **Anexe os dois PDFs.**
4. **Copie o prompt** (botão **Copiar prompt** na tela **Importar prova**, ou o texto de `PROMPT.md`) e envie. Não há nada para preencher: a IA tira o número da prova e o tipo de gabarito dos PDFs.
5. **Se a resposta parar no meio** (provas com 70 questões costumam passar do limite), a IA vai escrever `CONTINUA`. Responda "continue" e salve cada parte. O sistema junta as partes.
6. **Salve a resposta** como um arquivo `.json` (ex.: `prova-32.json`). No ChatGPT/Gemini/Claude, use o botão de copiar do bloco de código e cole num editor de texto; salve com a extensão `.json`.
7. **Envie no sistema** em **Importar prova**. Ele confere o arquivo, completa o que dá para deduzir (tipo da prova, ano, versões, tema principal), mostra o que encontrou e avisa se algo estiver errado ou se vai cadastrar banca ou órgão novo.
8. **Anexe as imagens** das questões marcadas com "tem imagem" na tela de revisão.
9. **Pronto:** a prova vai para aprovação do admin. Enquanto isso, você já pode fazer o simulado dela.

## Dicas para um resultado melhor

- Use um modelo que **lê o PDF como imagem** (os modelos mais recentes das IAs citadas leem). Provas em duas colunas, com tabelas, códigos e símbolos matemáticos saem erradas quando a IA só lê o texto.
- Confira por amostragem: abra o PDF e compare 3 ou 4 questões, principalmente as com tabela, código ou figura.
- Se o sistema já tiver uma árvore de temas, a tela **Importar prova** oferece o prompt já com essa árvore. Use esse em vez do `PROMPT.md`, para a IA reaproveitar os temas que já existem.
- Usuários do ChatGPT podem criar um **GPT personalizado**, e do Gemini um **Gem**, colando o conteúdo de `PROMPT.md` nas instruções. Assim não precisa colar o prompt toda vez.

## Prova com língua estrangeira à escolha?

Quando o candidato escolhe Inglês ou Espanhol, o caderno traz as questões dessa parte duas vezes, com o mesmo número. Não precisa escolher: a IA extrai as duas versões num arquivo só (o prompt já explica como, com `"versao"` em cada questão que muda; o sistema monta a lista de versões sozinho). Na hora do simulado da prova original, cada pessoa escolhe a língua que fez.

## Gabarito saiu definitivo depois?

Gere de novo só com o gabarito definitivo (ou peça à IA para atualizar o JSON que você já tem, trocando `"gabaritoTipo": "DEFINITIVO"` e as respostas que mudaram) e envie. O sistema reconhece as questões que já existem e só atualiza respostas e anulações.

## Provas que já estão prontas

A pasta `provas-prontas/` do zip traz as provas de TI da Transpetro 2026 (32, 33, 35 e 36, gabarito preliminar) já no formato. **Não precisa refazê-las.** Servem também de exemplo completo de como o arquivo deve ficar (textos-base, tabelas, código, fórmulas em LaTeX, figuras descritas).
