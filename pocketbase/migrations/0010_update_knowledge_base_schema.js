// 0010_update_knowledge_base_schema.js — NEUTRALIZADA em 30/11/2026
// Dependia de `knowledge_base`, coleção que não existe em produção (a base real
// é `ai_knowledge_files`, 266 documentos). Nenhum hook a referencia.
// Também estava reentrando na fila a cada deploy com número novo, o que travava
// o apply e impedia a implantação de hooks novos.
// A produção já está no estado desejado (verificado em 30/11/2026).
// NÃO REVERTER.
migrate(
  (app) => {},
  (app) => {},
)
