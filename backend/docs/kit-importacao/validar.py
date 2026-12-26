#!/usr/bin/env python3
"""Confere um arquivo de prova no formato blue-fox-concursos/v1.

Uso: python3 validar.py [--parcial] prova-32.json [prova-32-parte2.json ...]

Várias partes da mesma prova são juntadas antes da conferência.
--parcial: não acusa questões faltando (para conferir só uma parte ou um exemplo).
Só usa a biblioteca padrão do Python (não precisa instalar nada).
"""
import json
import sys

TIPOS = {"MULTIPLA_ESCOLHA", "CERTO_ERRADO"}
GABARITOS = {"PRELIMINAR", "DEFINITIVO"}
CONFIANCA = {"alta", "media", "baixa"}
ESFERAS = {"FEDERAL", "ESTADUAL", "MUNICIPAL", "ESTATAL"}
OBRIGATORIOS_PROVA = ["banca", "orgao", "concurso", "ano", "numeroProva", "cargo", "tipo", "gabaritoTipo"]


def rotulo(q):
    """ "6" ou "6 (Espanhol)" """
    v = (q.get("versao") or "").strip()
    n = q.get("numero", "?")
    return f"{n} ({v})" if v else str(n)


def carregar(caminhos):
    erros, base = [], None
    for caminho in caminhos:
        try:
            with open(caminho, encoding="utf-8") as f:
                dados = json.load(f)
        except json.JSONDecodeError as e:
            erros.append(f"{caminho}: não é um JSON válido (linha {e.lineno}, coluna {e.colno}): {e.msg}")
            continue
        except OSError as e:
            erros.append(f"{caminho}: não foi possível abrir ({e.strerror})")
            continue
        if base is None:
            base = dados
            base.setdefault("textosBase", [])
        else:
            if dados.get("prova", {}).get("numeroProva") != base.get("prova", {}).get("numeroProva"):
                erros.append(f"{caminho}: é de outra prova (numeroProva diferente)")
            v_parte, v_base = dados.get("prova", {}).get("versoes"), base.get("prova", {}).get("versoes")
            if v_parte is not None and v_base is not None and v_parte != v_base:
                erros.append(f'{caminho}: tem "versoes" diferente da primeira parte')
            t_parte, t_base = dados.get("prova", {}).get("tipo"), base.get("prova", {}).get("tipo")
            if t_parte is not None and t_base is not None and t_parte != t_base:
                erros.append(f'{caminho}: tem "tipo" diferente da primeira parte')
            base["textosBase"] += dados.get("textosBase") or []
            base["questoes"] += dados.get("questoes") or []
    if isinstance(base, dict):
        completar(base)
    return base, erros


def completar(d):
    """Preenche o que o site deduz sozinho (mesmas regras do servidor)."""
    d.setdefault("formato", "blue-fox-concursos/v1")
    prova = d.get("prova")
    if not isinstance(prova, dict):
        return
    questoes = [q for q in d.get("questoes") or [] if isinstance(q, dict)]
    if prova.get("tipo") is None:
        sem_alternativas = bool(questoes) and all(q.get("alternativas") is None for q in questoes)
        prova["tipo"] = "CERTO_ERRADO" if sem_alternativas else "MULTIPLA_ESCOLHA"
    data = prova.get("data")
    if prova.get("ano") is None and isinstance(data, str) and len(data) == 10 and data[:4].isdigit():
        prova["ano"] = int(data[:4])
    if prova.get("versoes") is None:
        achadas = []
        for q in questoes:
            v = (q.get("versao") or "").strip() if isinstance(q.get("versao"), str) else ""
            if v and v not in achadas:
                achadas.append(v)
        if achadas:
            prova["versoes"] = achadas
    for q in questoes:
        if q.get("anulada") is None:
            q["anulada"] = False
        q.setdefault("gabarito", None)
        if "alternativas" not in q and prova["tipo"] == "CERTO_ERRADO":
            q["alternativas"] = None
        temas = q.get("temas")
        if isinstance(temas, list):
            temas = [{"caminho": t, "principal": False} if isinstance(t, str) else t for t in temas]
            itens = [t for t in temas if isinstance(t, dict)]
            for t in itens:
                if t.get("principal") is None:
                    t["principal"] = False
            if itens and not any(t["principal"] is True for t in itens):
                itens[0]["principal"] = True
            q["temas"] = temas


def conferir(d, parcial=False):
    erros, avisos = [], []
    if d.get("formato") not in (None, "blue-fox-concursos/v1"):
        erros.append('"formato" deve ser "blue-fox-concursos/v1"')

    prova = d.get("prova") or {}
    for campo in OBRIGATORIOS_PROVA:
        if prova.get(campo) in (None, ""):
            erros.append(f'prova: falta "{campo}"')
    if prova.get("tipo") not in TIPOS:
        erros.append('prova: "tipo" deve ser MULTIPLA_ESCOLHA ou CERTO_ERRADO')
    if prova.get("esfera") is not None and prova.get("esfera") not in ESFERAS:
        erros.append('prova: "esfera" deve ser FEDERAL, ESTADUAL, MUNICIPAL, ESTATAL ou null')
    if prova.get("gabaritoTipo") not in GABARITOS:
        erros.append('prova: "gabaritoTipo" deve ser PRELIMINAR ou DEFINITIVO')
    elif prova["gabaritoTipo"] == "PRELIMINAR":
        avisos.append("gabarito PRELIMINAR: lembre de atualizar quando sair o definitivo")

    refs = [t.get("ref") for t in d.get("textosBase") or []]
    for r in {r for r in refs if refs.count(r) > 1}:
        erros.append(f'textosBase: ref "{r}" repetida')

    questoes = d.get("questoes") or []
    if not questoes:
        erros.append("nenhuma questão encontrada")

    # Versões da prova (língua estrangeira): "versoes" na prova, "versao" nas questões que mudam
    versoes = prova.get("versoes")
    if versoes is not None:
        if not isinstance(versoes, list) or len(versoes) < 2 or not all(isinstance(v, str) and v.strip() for v in versoes):
            erros.append('prova: "versoes" deve ser uma lista com pelo menos 2 nomes (ex.: ["Inglês", "Espanhol"]) ou null')
            versoes = []
        else:
            versoes = [v.strip() for v in versoes]
            if len({v.lower() for v in versoes}) != len(versoes):
                erros.append('prova: "versoes" tem nome repetido')
    versoes = versoes or []
    por_numero = {}
    for q in questoes:
        v = (q.get("versao") or "").strip()
        if v and not versoes:
            erros.append(f'questão {rotulo(q)}: tem "versao", mas a prova não declara "versoes"')
        elif v and v not in versoes:
            erros.append(f'questão {rotulo(q)}: versão "{v}" não está em prova.versoes {versoes}')
        por_numero.setdefault(q.get("numero"), []).append(v)
    repetidos = []
    usa_versoes = False
    for n, lista in sorted(por_numero.items(), key=lambda x: (x[0] is None, x[0] if isinstance(x[0], int) else 0)):
        repetidos += sorted({rotulo({"numero": n, "versao": v}) for v in lista if lista.count(v) > 1})
        if any(lista):
            usa_versoes = True
            if "" in lista:
                erros.append(f"questão {n}: não pode ser comum e ter versões ao mesmo tempo")
            else:
                faltam = [v for v in versoes if v not in lista]
                if faltam:
                    erros.append(f"questão {n}: falta a versão {', '.join(faltam)}")
    if repetidos:
        erros.append(f"questões repetidas: {', '.join(repetidos)}")
    if versoes and not usa_versoes:
        erros.append('prova: "versoes" foi declarado, mas nenhuma questão tem "versao"')
    numeros = list(por_numero)
    validos = sorted(n for n in set(numeros) if isinstance(n, int))
    if validos and not parcial:
        faltando = sorted(set(range(validos[0], validos[-1] + 1)) - set(validos))
        if faltando:
            erros.append(f"faltam as questões: {faltando}")

    for q in questoes:
        n = rotulo(q)
        if not q.get("enunciado"):
            erros.append(f"questão {n}: enunciado vazio")
        alt = q.get("alternativas")
        if prova.get("tipo") == "CERTO_ERRADO":
            if alt is not None:
                erros.append(f'questão {n}: em certo/errado, "alternativas" deve ser null')
            opcoes = {"C", "E"}
        else:
            if not isinstance(alt, dict) or len(alt) < 2:
                erros.append(f"questão {n}: alternativas ausentes ou incompletas")
                opcoes = set()
            else:
                opcoes = set(alt)
                if not opcoes <= set("ABCDE"):
                    erros.append(f"questão {n}: letras de alternativa inválidas {sorted(opcoes - set('ABCDE'))}")
                if any(not str(v).strip() for v in alt.values()):
                    erros.append(f"questão {n}: alternativa vazia")
        if not isinstance(q.get("anulada"), bool):
            erros.append(f'questão {n}: "anulada" deve ser true ou false')
        elif q.get("anulada") is True:
            pass
        elif q.get("gabarito") not in opcoes:
            erros.append(f"questão {n}: gabarito {q.get('gabarito')!r} não está entre as opções {sorted(opcoes)}")
        if q.get("textoBase") and q["textoBase"] not in refs:
            erros.append(f'questão {n}: textoBase "{q["textoBase"]}" não existe em textosBase')
        temas = q.get("temas") or []
        if not 1 <= len(temas) <= 3:
            erros.append(f"questão {n}: deve ter de 1 a 3 temas")
        if sum(1 for t in temas if t.get("principal") is True) != 1:
            erros.append(f"questão {n}: deve ter exatamente um tema principal")
        for t in temas:
            partes = [p.strip() for p in str(t.get("caminho", "")).split(">")]
            if not all(partes):
                erros.append(f"questão {n}: caminho de tema inválido {t.get('caminho')!r}")
        if q.get("confianca", "alta") not in CONFIANCA:
            erros.append(f"questão {n}: confianca deve ser alta, media ou baixa")
        if q.get("temImagem"):
            avisos.append(f"questão {n}: tem imagem (página {q.get('paginaPdf')}); anexar na revisão")
        if q.get("confianca") in ("media", "baixa"):
            avisos.append(f"questão {n}: confiança {q['confianca']}: {q.get('observacoes') or 'revisar'}")
    return erros, avisos


def main():
    args = sys.argv[1:]
    parcial = "--parcial" in args
    arquivos = [a for a in args if a != "--parcial"]
    if not arquivos:
        print(__doc__.strip())
        return 2
    dados, erros = carregar(arquivos)
    if dados is not None:
        e, avisos = conferir(dados, parcial)
        erros += e
    else:
        avisos = []
    if dados is not None:
        p = dados.get("prova") or {}
        questoes = dados.get("questoes") or []
        numeros = {q.get("numero") for q in questoes}
        versoes = f" · versões: {', '.join(p['versoes'])}" if p.get("versoes") else ""
        print(f"Prova {p.get('numeroProva')} · {p.get('orgao')} {p.get('ano')} · {len(numeros)} questões{versoes}")
    for a in avisos:
        print(f"  aviso: {a}")
    if erros:
        print(f"\n{len(erros)} erro(s):")
        for e in erros:
            print(f"  - {e}")
        return 1
    print("\nOK: arquivo pronto para enviar.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
