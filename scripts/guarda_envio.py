#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
GUARDA DE ENVIO — auditoria do anti-spam 12-A da régua (dono, 08/12/2026).

Lê, via API interna do PocketBase (token de superusuário em env):
  - system_logs (type = 'regua_anti_spam')  -> logs [12A] do sorteio/remessa
  - system_logs (type = 'whatsapp_ai_send') -> envios reais de hoje
  - app_controls regua_anti_spam_state      -> estado interno do agendador
  - app_controls regua_daily_cap            -> teto diário (obrigatório)
  - app_controls campaign_window            -> janela comercial 8h-18h seg-sáb

Verifica o 12-A:
  1. segundo sorteado 1-59 (e diferente entre remessas)
  2. tamanho sorteado 1-12, nunca igual ao da remessa anterior
  3. intervalo sorteado 15-50 minutos
  4. next_batch_at sempre dentro da janela comercial (8h-18h BRT, seg-sáb)
  5. teto diário presente (>= 1) e envios de hoje dentro dele

Saída: cada verificação imprime OK/FALHA com os valores crus; a última linha é
sempre "LIBERADO" (tudo verde) ou "BLOQUEADO" (algo falhou).

Uso:  PB_INSTANCE_URL=... PB_SUPERUSER_TOKEN=... python3 scripts/guarda_envio.py
"""
import json
import os
import sys
import urllib.parse
import urllib.request

BASE = os.environ.get("PB_INSTANCE_URL", "").rstrip("/")
TOKEN = os.environ.get("PB_SUPERUSER_TOKEN", "")

FALHAS = []


def _get(path, params=None):
    url = BASE + path
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url)
    if TOKEN:
        req.add_header("Authorization", TOKEN)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def logs_por_tipo(tipo, limite=15):
    flt = "type = '%s'" % tipo
    data = _get(
        "/api/collections/system_logs/records",
        {"filter": flt, "sort": "-created", "perPage": limite},
    )
    return data.get("items", [])


def app_control(key):
    flt = "key = '%s'" % key
    data = _get(
        "/api/collections/app_controls/records",
        {"filter": flt, "perPage": 1},
    )
    items = data.get("items", [])
    return items[0] if items else None


def metadata_of(rec):
    if not rec:
        return {}
    meta = rec.get("metadata")
    if isinstance(meta, dict):
        return meta
    if isinstance(meta, str) and meta:
        try:
            return json.loads(meta)
        except Exception:
            return {}
    return {}


def check(nome, condicao, detalhe):
    status = "OK    " if condicao else "FALHA "
    print("  [%s] %s — %s" % (status, nome, detalhe))
    if not condicao:
        FALHAS.append(nome)


def brt(iso):
    """Converte ISO UTC em hora de Brasília (UTC-3) 'YYYY-MM-DD HH:MM:SS'."""
    import datetime

    if not iso:
        return ""
    dt = datetime.datetime.strptime(iso[:19], "%Y-%m-%dT%H:%M:%S")
    dt -= datetime.timedelta(hours=3)
    return dt.strftime("%Y-%m-%d %H:%M:%S (%a)"[:24])


def main():
    print("=" * 78)
    print("GUARDA DE ENVIO — anti-spam 12-A da régua (logs crus do banco)")
    print("Base: %s" % (BASE or "<não configurada>"))
    print("=" * 78)

    # ------------------------------------------------------------------
    # 1. Logs [12A] crus (regua_anti_spam)
    # ------------------------------------------------------------------
    print("\n[1] LOGS CRUS [12A] (system_logs.type = 'regua_anti_spam', mais recentes)")
    anti = logs_por_tipo("regua_anti_spam")
    if not anti:
        print("  (nenhum log [12A] encontrado — régua ainda não sorteou remessa)")
    remessas = []
    for it in anti:
        payload_raw = it.get("payload") or ""
        try:
            payload = json.loads(payload_raw) if payload_raw else {}
        except Exception:
            payload = {"_payload_cru": payload_raw}
        tipo = payload.get("tipo", "?")
        print(
            "  - %s | tipo=%s | segundo=%s tamanho=%s intervalo=%smin next=%s"
            % (
                it.get("created"),
                tipo,
                payload.get("segundo_sorteado"),
                payload.get("tamanho_sorteado"),
                payload.get("intervalo_sorteado_min"),
                payload.get("next_batch_at"),
            )
        )
        if tipo == "remessa_sortada":
            remessas.append(payload)

    # ------------------------------------------------------------------
    # 2. Regras do sorteio 12-A sobre as remessas observadas
    # ------------------------------------------------------------------
    print("\n[2] VERIFICAÇÃO DO SORTEIO 12-A (regra do dono)")
    if not remessas:
        check("logs 12A presentes", False, "nenhuma remessa_sortada registrada ainda")
    else:
        check(
            "logs 12A presentes",
            True,
            "%d remessa(s) sortada(s) registrada(s)" % len(remessas),
        )
        segundos = [r.get("segundo_sorteado") for r in remessas]
        tamanhos = [r.get("tamanho_sorteado") for r in remessas]
        intervalos = [r.get("intervalo_sorteado_min") for r in remessas]

        check(
            "segundo 1-59",
            all(isinstance(s, int) and 1 <= s <= 59 for s in segundos if s is not None),
            "segundos crus: %s" % segundos,
        )
        if len(segundos) >= 2 and segundos[0] is not None and segundos[1] is not None:
            check(
                "segundo diferente entre remessas",
                segundos[0] != segundos[1],
                "remessa1=%s remessa2=%s" % (segundos[0], segundos[1]),
            )
        check(
            "tamanho 1-12 (<= 12)",
            all(isinstance(t, int) and 1 <= t <= 12 for t in tamanhos if t is not None),
            "tamanhos crus: %s" % tamanhos,
        )
        if len(tamanhos) >= 2 and tamanhos[0] is not None and tamanhos[1] is not None:
            check(
                "tamanho diferente entre remessas",
                tamanhos[0] != tamanhos[1],
                "remessa1=%s remessa2=%s" % (tamanhos[0], tamanhos[1]),
            )
        check(
            "intervalo 15-50 min",
            all(isinstance(i, int) and 15 <= i <= 50 for i in intervalos if i is not None),
            "intervalos crus: %s" % intervalos,
        )

    # ------------------------------------------------------------------
    # 3. Estado interno + teto + janela em app_controls
    # ------------------------------------------------------------------
    print("\n[3] ESTADO INTERNO / TETO / JANELA (app_controls)")
    state = app_control("regua_anti_spam_state")
    meta_state = metadata_of(state)
    print("  regua_anti_spam_state cru: %s" % json.dumps(meta_state, ensure_ascii=False))
    check(
        "estado interno existe",
        state is not None,
        "next_batch_at=%s ultimo_tamanho=%s ultimo_segundo=%s"
        % (
            meta_state.get("next_batch_at"),
            meta_state.get("ultimo_tamanho"),
            meta_state.get("ultimo_segundo"),
        ),
    )
    if meta_state.get("next_batch_at"):
        nb_brt = brt(meta_state["next_batch_at"])
        print("  next_batch_at em BRT: %s" % nb_brt)
        hora_ok = True
        try:
            import datetime

            dt = datetime.datetime.strptime(nb_brt[:19], "%Y-%m-%d %H:%M:%S")
            dow = dt.weekday()  # 0=seg .. 6=dom
            hora_ok = dow != 6 and 8 <= dt.hour < 18
        except Exception:
            hora_ok = False
        check("next_batch_at dentro da janela 8h-18h seg-sáb (BRT)", hora_ok, "cru: %s" % nb_brt)

    cap = app_control("regua_daily_cap")
    meta_cap = metadata_of(cap)
    cap_val = meta_cap.get("cap")
    cap_ativo = bool(cap and cap.get("is_active"))
    check(
        "teto diário obrigatório (cap>=1 e is_active)",
        cap_ativo and isinstance(cap_val, int) and cap_val >= 1,
        "cap=%s is_active=%s (cru: %s)" % (cap_val, cap_ativo, meta_cap),
    )

    janela = app_control("campaign_window")
    meta_j = metadata_of(janela)
    j_ativa = bool(janela and janela.get("is_active"))
    print("  campaign_window cru: %s" % json.dumps(meta_j, ensure_ascii=False))
    check(
        "janela comercial configurada 8-18h",
        j_ativa and meta_j.get("start_hour") == 8 and meta_j.get("end_hour") == 18,
        "start=%s end=%s is_active=%s" % (meta_j.get("start_hour"), meta_j.get("end_hour"), j_ativa),
    )

    # ------------------------------------------------------------------
    # 4. Envios de hoje dentro do teto
    # ------------------------------------------------------------------
    print("\n[4] ENVIOS REAIS DE HOJE (whatsapp_ai_send) x TETO")
    try:
        sends = logs_por_tipo("whatsapp_ai_send", limite=200)
        hoje = sends[0]["created"][:10] if sends else ""
        n_hoje = len([s for s in sends if s.get("created", "").startswith(hoje)]) if hoje else 0
        limite = cap_val if isinstance(cap_val, int) and cap_val >= 1 else 120
        check(
            "envios de hoje dentro do teto",
            n_hoje <= limite,
            "%d envio(s) hoje / teto %d" % (n_hoje, limite),
        )
    except Exception as exc:
        check("envios de hoje dentro do teto", False, "erro ao ler: %s" % exc)

    # ------------------------------------------------------------------
    # Resultado
    # ------------------------------------------------------------------
    print("\n" + "=" * 78)
    if FALHAS:
        print("RESULTADO: BLOQUEADO (%d verificação(ões) falharam: %s)" % (len(FALHAS), ", ".join(FALHAS)))
        sys.exit(1)
    print("RESULTADO: LIBERADO")
    sys.exit(0)


if __name__ == "__main__":
    main()
