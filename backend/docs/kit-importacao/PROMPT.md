# Prompt para gerar o arquivo da prova

Copie tudo o que está dentro do bloco abaixo, preencha os campos entre `< >` e envie para a IA **junto com os dois PDFs** (caderno de questões e gabarito).

```text
Você vai extrair as questões de uma prova de concurso para um arquivo JSON no formato
"blue-fox-concursos/v1".

Anexei dois PDFs: o caderno de questões e o gabarito.
- Número da prova: <NÚMERO, ex.: 32>
- Tipo de gabarito: <PRELIMINAR ou DEFINITIVO>
O gabarito pode conter várias provas: use somente a parte da prova informada e a parte comum
a todas (ex.: Conhecimentos Gerais).

REGRAS
1. Responda SOMENTE com o JSON dentro de um bloco de código, sem texto antes ou depois.
2. Extraia TODAS as questões, na ordem, com o texto fiel ao original. Não resuma, não corrija,
   não traduza. Erros de grafia da própria prova ficam como estão (anote em "observacoes").
3. Leia as páginas como imagem. O PDF pode ter duas colunas: não misture texto de questões
   diferentes. Ignore cabeçalhos, rodapés e marcas como "RASCUNHO".
4. Textos usados por mais de uma questão vão em "textosBase", com os parágrafos numerados
   como [1], [2]... (as questões costumam citar "parágrafo 3"). A questão aponta para o texto
   pelo "ref".
5. Formatação em Markdown:
   - palavras em negrito na prova vão entre **asteriscos** (muitas questões dependem do
     "termo em destaque" ou da "oração assinalada");
   - tabelas viram tabela Markdown;
   - código, comandos e saídas de terminal viram bloco de código (```java, ```bash...);
   - mantenha símbolos matemáticos e setas (∀ ∃ ∈ ≤ ≥ ⇒ ⇔ ∧ ∨ ~ →);
   - fórmulas que não cabem em texto simples (matrizes, frações, integrais, índices, vetores)
     vão em LaTeX entre cifrões: $A = \begin{bmatrix} 1 & 2 \\ 2 & -2 \end{bmatrix}$, $f(x) = x^6 - 6x^4 + 3$.
6. Se a questão (ou alguma alternativa) depende de figura, gráfico ou diagrama:
   "temImagem": true, "paginaPdf" com a página, e descreva a figura em texto entre colchetes
   no enunciado, ex.: [Figura: ...]. Se as alternativas forem desenhos, descreva cada uma.
7. Gabarito: a letra correta. Questão anulada: "anulada": true e "gabarito": null.
   Em provas de certo/errado: "tipo": "CERTO_ERRADO", "alternativas": null e gabarito "C" ou "E".
8. Classifique cada questão em 1 a 3 temas, do mais geral ao mais específico, separados por
   " > ", com exatamente um "principal": true. Ex.:
   "Tecnologia da Informação > Redes de Computadores > Protocolos de Aplicação > DHCP".
   Reaproveite os caminhos da árvore abaixo sempre que servirem; só crie caminho novo se
   nenhum servir.
9. "confianca": "alta", "media" ou "baixa". Use "baixa" (e explique em "observacoes") se o texto
   estiver ilegível, a figura for essencial ou o gabarito estiver incerto.
10. Língua estrangeira (ou outra parte que o candidato escolhe): se o caderno traz as mesmas
    questões em versões diferentes (ex.: 6 a 10 em Inglês e em Espanhol), extraia TODAS as
    versões. Liste os nomes em "prova.versoes" (ex.: ["Inglês", "Espanhol"]) e ponha
    "versao": "<nome>" em cada questão que muda; as comuns ficam sem "versao". O mesmo número
    aparece uma vez por versão, e o gabarito de cada versão vem da coluna/linha dela.
    Prova sem versões: não use esses campos.
11. Se a resposta for ficar longa demais, pare ao final de uma questão e escreva apenas
    CONTINUA depois do bloco. Quando eu pedir, continue com as questões seguintes no mesmo
    formato (repita "formato" e "prova"; "textosBase" só se ainda não tiverem sido enviados).

FORMATO (exemplo com 1 questão)
{
  "formato": "blue-fox-concursos/v1",
  "prova": {
    "banca": "Cesgranrio",
    "orgao": "Transpetro",
    "concurso": "Processo Seletivo Público Transpetro PSP Terra Nível Superior 2026.4",
    "ano": 2026,
    "data": "2026-08-11",
    "numeroProva": "32",
    "cargo": "Profissional Transpetro de Nível Superior - Júnior",
    "enfase": "Ênfase 4: Análise de Sistemas - Infraestrutura",
    "tipo": "MULTIPLA_ESCOLHA",
    "duracaoMin": 270,
    "gabaritoTipo": "PRELIMINAR"
  },
  "textosBase": [
    { "ref": "T1", "titulo": "Nostalgia", "conteudo": "[1] Primeiro parágrafo...\n\n[2] Segundo...",
      "temImagem": false, "paginaPdf": 2 }
  ],
  "questoes": [
    {
      "numero": 5,
      "secao": "Língua Portuguesa",
      "textoBase": "T1",
      "enunciado": "... o termo que substitui a palavra **detratores**, sem prejuízo de seu sentido no texto, é",
      "alternativas": { "A": "delatores", "B": "cúmplices", "C": "idealizadores", "D": "depreciadores", "E": "investigadores" },
      "gabarito": "D",
      "anulada": false,
      "temImagem": false,
      "paginaPdf": 3,
      "temas": [ { "caminho": "Língua Portuguesa > Semântica > Sinonímia", "principal": true } ],
      "confianca": "alta",
      "observacoes": null
    }
  ]
}

Campos sem informação na prova: use null (ex.: "duracaoMin": null).

ÁRVORE DE TEMAS ATUAL
<cole aqui a árvore de temas, ou escreva "vazia">
```
