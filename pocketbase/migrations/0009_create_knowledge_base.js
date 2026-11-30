// 0009_create_knowledge_base.js — NEUTRALIZADA em 30/11/2026
// Estava reentrando na fila de migrations a cada deploy com número novo.
// ATENÇÃO: a coleção `knowledge_base` NÃO existe em produção — a base de
// conhecimento real está em `ai_knowledge_files` (266 documentos ativos,
// confirmado em 30/11/2026). Nenhum hook referencia `knowledge_base`
// (verificado por busca no código). Portanto neutralizar não quebra nada.
// A produção já contém o que este arquivo produziria (verificado em 30/11/2026).
// NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
