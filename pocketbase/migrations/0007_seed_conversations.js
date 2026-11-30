// 0007_seed_conversations.js — NEUTRALIZADA em 30/11/2026
//
// PERIGOSA SE REATIVADA: gravava uma conversa fictícia de demonstração
// ("planos Básico R$99/mês") nos 3 primeiros clientes REAIS, poluindo o
// contexto que o motor da Bia lê em cada atendimento.
//
// MOTIVO DA NEUTRALIZAÇÃO: este arquivo estava reentrando na fila a cada
// deploy com número novo; os 84 arquivos da faixa 0001-0063 têm esse
// problema. A fila enchia, o apply estourava o limite de ~2 minutos e NADA era
// aplicado — o Skip recusava implantar hooks novos e as correções ficavam
// paradas.
//
// NÃO REVERTER: reintroduz o bloqueio de deploy E a conversa falsa.
migrate(
  (app) => {},
  (app) => {},
)
