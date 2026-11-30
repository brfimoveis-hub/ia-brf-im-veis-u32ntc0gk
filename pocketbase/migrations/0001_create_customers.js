// ============================================================================
// 0001_create_customers — NEUTRALIZADA em 30/11/2026 (era idempotente)
//
// POR QUE NEUTRALIZAR:
// Este arquivo estava reentrando na fila de migrations a cada deploy com um
// número novo (1763000015, 1763000028, ...), enquanto o registro já aplicado
// (3558621335 "0001_create_customers") nunca é reconhecido como o mesmo.
// O mesmo vale para os 83 arquivos da faixa 0001-0063. Resultado: a fila enchia,
// o apply tentava rodar 92 migrations dentro de uma transação com limite de
// ~2 minutos, estourava o tempo, NADA era aplicado e o Skip recusava implantar
// hooks novos ("Hooks not deployed: the instance is still applying migrations").
// Foi assim que a correção da transcrição de áudio ficou 4 dias sem chegar em
// produção.
//
// Segurança: a base de produção já tem tudo o que estas migrations produziriam
// (verificado coleção por coleção em 30/11/2026). Elas não criam nada novo.
//
// NÃO REVERTER: reintroduz o bloqueio de deploy.
// ============================================================================
migrate(
  (app) => {
    // neutralizada — a coleção `customers` já existe e está completa em produção.
  },
  (app) => {
    // rollback: nada a reverter.
  },
)
