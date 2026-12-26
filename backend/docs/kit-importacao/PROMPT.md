# Prompt para gerar o arquivo da prova

Copie tudo o que está dentro do bloco abaixo e envie para a IA **junto com os dois PDFs** (caderno de questões e gabarito). Não há nada para preencher.

```text
Você vai extrair as questões de uma prova de concurso para um arquivo JSON no formato
"blue-fox-concursos/v1".

Anexei dois PDFs: o caderno de questões e o gabarito.
- O número da prova está na capa do caderno (ex.: "PROVA 32"; se não houver, use "1").
- O gabarito pode trazer várias provas: use só a parte da prova do caderno e a parte comum a
  todas (ex.: Conhecimentos Gerais).
- "gabaritoTipo": "DEFINITIVO" se o gabarito diz definitivo (ou saiu depois dos recursos);
  senão "PRELIMINAR".

REGRAS
1. Responda SOMENTE com o JSON dentro de um bloco de código, sem texto antes ou depois.
2. Extraia TODAS as questões, na ordem, com o texto fiel ao original. Não resuma, não corrija,
   não traduza. Erros de grafia da própria prova ficam como estão (anote em "observacoes").
3. Leia as páginas como imagem. O PDF pode ter duas colunas: não misture texto de questões
   diferentes. Ignore cabeçalhos, rodapés e marcas como "RASCUNHO".
4. Banca e órgão como "Nome completo (SIGLA)", ex.: "Fundação Cesgranrio (Cesgranrio)",
   "Corpo de Bombeiros Militar de Pernambuco (CBMPE)". "esfera" do órgão: FEDERAL, ESTADUAL,
   MUNICIPAL ou ESTATAL (empresa pública ou de economia mista, ex.: Petrobras, Transpetro).
5. Textos usados por mais de uma questão vão em "textosBase", com os parágrafos numerados
   como [1], [2]... (as questões costumam citar "parágrafo 3"). A questão aponta para o texto
   pelo "ref".
6. Formatação em Markdown:
   - palavras em negrito na prova vão entre **asteriscos** (muitas questões dependem do
     "termo em destaque" ou da "oração assinalada");
   - tabelas viram tabela Markdown;
   - código, comandos e saídas de terminal viram bloco de código (```java, ```bash...);
   - mantenha símbolos matemáticos e setas (∀ ∃ ∈ ≤ ≥ ⇒ ⇔ ∧ ∨ ~ →);
   - fórmulas que não cabem em texto simples (matrizes, frações, integrais, índices, vetores)
     vão em LaTeX entre cifrões: $A = \begin{bmatrix} 1 & 2 \\ 2 & -2 \end{bmatrix}$, $f(x) = x^6 - 6x^4 + 3$.
7. Se a questão (ou alguma alternativa) depende de figura, gráfico ou diagrama:
   "temImagem": true, "paginaPdf" com a página, e descreva a figura em texto entre colchetes
   no enunciado, ex.: [Figura: ...]. Se as alternativas forem desenhos, descreva cada uma.
8. Gabarito: a letra correta. Questão anulada: "anulada": true e "gabarito": null.
   Provas de certo/errado: não ponha "alternativas"; o gabarito é "C" ou "E".
9. Classifique cada questão em 1 a 3 temas, do mais geral ao mais específico, separados por
   " > ". O primeiro tema da lista é o principal. Ex.:
   "temas": ["Tecnologia da Informação > Redes de Computadores > Protocolos de Aplicação > DHCP"].
   Reaproveite os caminhos da árvore abaixo sempre que servirem; só crie caminho novo se
   nenhum servir.
10. "confianca": só quando NÃO for alta: "media" ou "baixa", explicando em "observacoes" (texto
    ilegível, figura essencial, gabarito incerto).
11. Língua estrangeira (ou outra parte que o candidato escolhe): se o caderno traz as mesmas
    questões em versões diferentes (ex.: 6 a 10 em Inglês e em Espanhol), extraia TODAS as
    versões e ponha "versao": "<nome>" em cada questão que muda; as comuns ficam sem "versao".
    O mesmo número aparece uma vez por versão, e o gabarito de cada versão vem da coluna ou
    linha dela.
12. Campos opcionais: só escreva quando houver informação ("data", "duracaoMin", "enfase",
    "secao", "textoBase", "temImagem", "paginaPdf", "versao", "anulada", "observacoes").
13. Se a resposta for ficar longa demais, pare ao final de uma questão e escreva apenas
    CONTINUA depois do bloco. Quando eu pedir, continue com as questões seguintes no mesmo
    formato (repita "prova"; "textosBase" só se ainda não tiverem sido enviados).

FORMATO (exemplo com 2 questões)
{
  "prova": {
    "banca": "Fundação Cesgranrio (Cesgranrio)",
    "orgao": "Petrobras Transporte S.A. (Transpetro)",
    "esfera": "ESTATAL",
    "concurso": "Processo Seletivo Público Transpetro PSP Terra Nível Superior 2026.4",
    "data": "2026-08-11",
    "numeroProva": "32",
    "cargo": "Profissional Transpetro de Nível Superior - Júnior",
    "enfase": "Ênfase 4: Análise de Sistemas - Infraestrutura",
    "duracaoMin": 270,
    "gabaritoTipo": "PRELIMINAR"
  },
  "textosBase": [
    { "ref": "T1", "titulo": "Nostalgia", "conteudo": "[1] Primeiro parágrafo...\n\n[2] Segundo...", "paginaPdf": 2 }
  ],
  "questoes": [
    {
      "numero": 5,
      "secao": "Língua Portuguesa",
      "textoBase": "T1",
      "enunciado": "... o termo que substitui a palavra **detratores**, sem prejuízo de seu sentido no texto, é",
      "alternativas": { "A": "delatores", "B": "cúmplices", "C": "idealizadores", "D": "depreciadores", "E": "investigadores" },
      "gabarito": "D",
      "temas": ["Língua Portuguesa > Semântica > Sinonímia"]
    },
    {
      "numero": 28,
      "enunciado": "Considere a topologia da figura. [Figura: três switches em anel...] Qual protocolo evita o laço?",
      "alternativas": { "A": "STP", "B": "OSPF", "C": "RIP", "D": "BGP", "E": "VRRP" },
      "gabarito": null,
      "anulada": true,
      "temImagem": true,
      "paginaPdf": 11,
      "temas": ["Tecnologia da Informação > Redes de Computadores > Switching", "Tecnologia da Informação > Redes de Computadores > Topologias"],
      "confianca": "media",
      "observacoes": "Figura essencial para a resposta."
    }
  ]
}

ÁRVORE DE TEMAS ATUAL
<cole aqui a árvore de temas, ou escreva "vazia">
```
