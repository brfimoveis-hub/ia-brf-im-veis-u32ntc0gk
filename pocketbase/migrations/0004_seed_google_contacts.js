// 0004_seed_google_contacts.js — NEUTRALIZADA em 30/11/2026
//
// PERIGOSA SE REATIVADA: inseria contatos da agenda pessoal do dono como
// leads do CRM ("(Allure 625) Marcus", "(Malu) Maria"), sujando a base.
//
// MOTIVO DA NEUTRALIZAÇÃO: este arquivo estava reentrando na fila a cada
// deploy com número novo; os 84 arquivos da faixa 0001-0063 têm esse
// problema. A fila enchia, o apply estourava o limite de ~2 minutos e NADA era
// aplicado — o Skip recusava implantar hooks novos e as correções ficavam
// paradas.
//
// NÃO REVERTER: reintroduz o bloqueio de deploy E o dado falso.
migrate(
  (app) => {},
  (app) => {},
)
