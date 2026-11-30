// 0012_add_files_to_knowledge_base.js — NEUTRALIZADA em 30/11/2026
// Dependia de `knowledge_base`, coleção que não existe em produção (a base real
// é `ai_knowledge_files`, 266 documentos). Nenhum hook a referencia.
// Também reentrava na fila a cada deploy com número novo, travando o apply.
// A produção já está no estado desejado (verificado em 30/11/2026).
// NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
