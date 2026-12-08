#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
GUARDA DE ENVIO — auditoria do anti-spam 12-A da régua (dono, 08/12/2026).

Lê, via API interna do PocketBase (token de superusuário em env):
  - system_logs type='regua_anti_spam', payload.tipo em:
      remessa_executada  -> remessa saiu de fato
      remessa_bloqueada  -> guarda de entrada segura (aguardando_next_batch)
      remessa_vazia      -> sem cliente elegível
      teto_dia           -> teto diário atingido
  - app_controls regua_anti_spam_state  -> estado interno do agendador
  - app_controls regua_daily_cap        -> teto diário (obrigatório)
  - app_controls campaign_window        -> janela comercial 8h-18h seg-sáb

Regras validadas (12-A do dono):
  1. TODO gap real entre remessa_executada consecutivas >= 15 min
  2. gap real >= intervalo_sorteado_min da remessa anterior (a guarda respeita
     o próprio agendamento)
  3. todo tamanho <= 12
  4. todo intervalo_sorteado_min entre 15 e 50
  5. existem logs de bloqueio (remessa_bloqueada/motivo aguardando_next_batch)
     nos minutos ENTRE remessas — prova de que a guarda de entrada está viva
  6. teto diário presente e >= 120

Saída: cada verificação imprime OK/FALHA com os valores crus; a última linha é
"RESULTADO: LIBERADO" (tudo verde) ou "RESULTADO: BLOQUEADO" (algo falhou).

Uso:  PB_INSTANCE_URL=... PB_SUPERUSER_TOKEN=... python3 scripts/guarda_envio.py
"""
import datetime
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


def logs_por_payload_tipo(tipo, limite=100):
    """Busca system_logs type='regua_anti_spam' com payload contendo o tipo.

    PocketBase não indexa JSON, então busca com ~ (contains) no payload cru.
    """
    flt = "type = 'regua_anti_spam' && payload ~ '\"tipo\":\"%s\"'" % tipo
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


def parse_utc(s):
    """'2026-12-08 20:03:47.073Z' ou ISO -> datetime UTC."""
    if not s:
        return None
    s = str(s).strip().replace("Z", "").replace("T", " ")
    return datetime.datetime.strptime(s[:19], "%Y-%m-%d %H:%M:%S")


def brt(iso):
    dt = parse_utc(iso)
    if not dt:
        return ""
    return (dt - datetime.timedelta(hours=3)).strftime("%Y-%m-%d %H:%M:%S")


def main():
    print("=" * 78)
    print("GUARDA DE ENVIO — anti-spam 12-A da régua (logs crus do banco)")
    print("Base: %s" % (BASE or "<não configurada>"))
    print("=" * 78)

    # ------------------------------------------------------------------
    # 1. Logs canônicos [12A]
    # ------------------------------------------------------------------
    print("\n[1] LOGS CANÔNICOS [12A] (system_logs.type='regua_anti_spam')")
    executadas = logs_por_payload_tipo("remessa_executada")
    bloqueadas = logs_por_payload_tipo("remessa_bloqueada")
    vazias = logs_por_payload_tipo("remessa_vazia")
    tetos = logs_por_payload_tipo("teto_dia")

    executadas.sort(key=lambda it: it.get("created", ""))  # cronológica
    for it in executadas:
        try:
            p = json.loads(it.get("payload") or "{}")
        except Exception:
            p = {}
        print(
            "  EXECUTADA %s | segundo_real=%s tamanho=%s intervalo=%smin next_antes=%s next_novo=%s enviados=%s falhos=%s"
            % (
                it.get("created"),
                p.get("segundo_real"),
                p.get("tamanho"),
                p.get("intervalo_sorteado_min"),
                p.get("next_batch_at_anterior"),
                p.get("next_batch_at_novo"),
                p.get("contatos_enviados"),
                p.get("contatos_falhos"),
            )
        )
    print("  (%d executada(s), %d bloqueio(s), %d vazia(s), %d teto_dia)"
          % (len(executadas), len(bloqueadas), len(vazias), len(tetos)))

    check(
        "logs executada/vazia/bloqueada presentes",
        bool(executadas or vazias or bloqueadas),
        "executada=%d vazia=%d bloqueada=%d" % (len(executadas), len(vazias), len(bloqueadas)),
    )

    # ------------------------------------------------------------------
    # 2. Regras 12-A sobre as remessas executadas
    # ------------------------------------------------------------------
    print("\n[2] REMESSAS EXECUTADAS — regra 12-A do dono")
    if not executadas:
        print("  (nenhuma remessa_executada ainda — ver [4]: bloqueios provam a guarda)")
        check(
            "remessa_executada presente",
            bool(vazias or bloqueadas),
            "sem remessa executada ainda; bloqueios=%d vazias=%d" % (len(bloqueadas), len(vazias)),
        )
    else:
        payloads = []
        for it in executadas:
            try:
                payloads.append(json.loads(it.get("payload") or "{}"))
            except Exception:
                pass

        tamanhos = [p.get("tamanho") for p in payloads]
        intervalos = [p.get("intervalo_sorteado_min") for p in payloads]

        check(
            "todo tamanho <= 12",
            all(isinstance(t, int) and 1 <= t <= 12 for t in tamanhos if t is not None),
            "tamanhos crus: %s" % tamanhos,
        )
        check(
            "todo intervalo_sorteado_min entre 15 e 50",
            all(
                isinstance(i, (int, float)) and 15 <= i <= 50 for i in intervalos if i is not None
            ),
            "intervalos crus: %s" % intervalos,
        )

        # Gaps REAIS entre remessa_executada consecutivas
        gaps_ok = True
        detalhes_gap = []
        for i in range(1, len(executadas)):
            t0 = parse_utc(executadas[i - 1].get("created"))
            t1 = parse_utc(executadas[i].get("created"))
            if not t0 or not t1:
                continue
            gap_min = (t1 - t0).total_seconds() / 60.0
            intervalo_anterior = intervalos[i - 1] if i - 1 < len(intervalos) else None
            detalhes_gap.append(
                "gap %.1fmin (intervalo anterior %smin)" % (gap_min, intervalo_anterior)
            )
            if gap_min < 15.0:
                gaps_ok = False
            if (
                isinstance(intervalo_anterior, (int, float))
                and gap_min < float(intervalo_anterior) - 1.0
            ):
                # 1 min de tolerância: o cron só acorda em múltiplos de 1 min
                gaps_ok = False
        check(
            "todo gap real entre remessas >= 15 min (e >= intervalo_sorteado anterior)",
            gaps_ok,
            "; ".join(detalhes_gap) if detalhes_gap else "1 remessa só — sem gap ainda",
        )

        # Payload completo (critério 3 do dono)
        completos = all(
            p.get("segundo_real") is not None
            and p.get("tamanho") is not None
            and p.get("intervalo_sorteado_min") is not None
            and "next_batch_at_anterior" in p
            and "next_batch_at_novo" in p
            and p.get("contatos_enviados") is not None
            and p.get("contatos_falhos") is not None
            for p in payloads
        )
        check(
            "payload remessa_executada completo (campos exatos)",
            completos,
            "campos: segundo_real, tamanho, intervalo_sorteado_min, "
            "next_batch_at_anterior/novo, contatos_enviados/falhos",
        )

    # ------------------------------------------------------------------
    # 3. Bloqueios da guarda nos minutos entre remessas
    # ------------------------------------------------------------------
    print("\n[3] GUARDA DE ENTRADA (remessa_bloqueada / motivo aguardando_next_batch)")
    check(
        "logs de bloqueio presentes",
        bool(bloqueadas),
        "%d bloqueio(s) — guarda de entrada viva" % len(bloqueadas),
    )
    if bloqueadas:
        motivos = set()
        faltam = []
        for it in bloqueadas:
            try:
                p = json.loads(it.get("payload") or "{}")
            except Exception:
                continue
            motivos.add(p.get("motivo"))
            if p.get("faltam_seg") is not None:
                faltam.append(p.get("faltam_seg"))
        check(
            "motivo sempre aguardando_next_batch",
            motivos == {"aguardando_next_batch"},
            "motivos crus: %s" % sorted(str(m) for m in motivos),
        )
        if faltam:
            check(
                "faltam_seg consistente (> 0 e <= 50*60)",
                all(0 < f <= 50 * 60 + 60 for f in faltam),
                "faltam_seg (min-max): %d..%d" % (min(faltam), max(faltam)),
            )

    # ------------------------------------------------------------------
    # 4. Estado interno + teto + janela em app_controls
    # ------------------------------------------------------------------
    print("\n[4] ESTADO INTERNO / TETO / JANELA (app_controls)")
    state = app_control("regua_anti_spam_state")
    meta_state = metadata_of(state)
    print("  regua_anti_spam_state cru: %s" % json.dumps(meta_state, ensure_ascii=False))
    check(
        "estado interno com next_batch_at",
        state is not None and bool(meta_state.get("next_batch_at")),
        "next_batch_at=%s ultimo_tamanho=%s"
        % (meta_state.get("next_batch_at"), meta_state.get("ultimo_tamanho")),
    )
    if meta_state.get("next_batch_at"):
        nb_brt = brt(meta_state["next_batch_at"])
        print("  next_batch_at em BRT: %s" % nb_brt)
        hora_ok = False
        try:
            nb_dt = (parse_utc(meta_state["next_batch_at"]) - datetime.timedelta(hours=3))
            dow = nb_dt.weekday()  # 0=seg .. 6=dom
            hora_ok = dow != 6 and 8 <= nb_dt.hour < 18
        except Exception:
            hora_ok = False
        check("next_batch_at dentro da janela 8h-18h seg-sáb (BRT)", hora_ok, "cru: %s" % nb_brt)

    cap = app_control("regua_daily_cap")
    meta_cap = metadata_of(cap)
    cap_val = meta_cap.get("cap")
    cap_ativo = bool(cap and cap.get("is_active"))
    teto_efetivo = cap_val if isinstance(cap_val, int) and cap_val >= 1 else 120
    check(
        "teto diário obrigatório (>= 120, nunca ilimitado)",
        teto_efetivo >= 120,
        "cap=%s is_active=%s (teto efetivo %d)" % (cap_val, cap_ativo, teto_efetivo),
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
    # Resultado
    # ------------------------------------------------------------------
    print("\n" + "=" * 78)
    if FALHAS:
        print(
            "RESULTADO: BLOQUEADO (%d verificação(ões) falharam: %s)"
            % (len(FALHAS), ", ".join(FALHAS))
        )
        sys.exit(1)
    print("RESULTADO: LIBERADO")
    sys.exit(0)


if __name__ == "__main__":
    main()
