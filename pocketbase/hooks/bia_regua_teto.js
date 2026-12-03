// TETO DIÁRIO DA RÉGUA — desativado em 03/12/2026.
//
// Esta rota foi criada para ajustar o teto de disparos da régua, mas o arquivo
// derrubava o backend de produção (Bad Gateway) ao ser carregado. Foi revertido.
// O teto continua no padrão de 120/dia, lido por cron_bia_persistence.js.
//
// Para parar a régua inteira existe a rota já testada:
//   POST /backend/v1/regua/toggle  {"action":"pause"}
//   POST /backend/v1/regua/toggle  {"action":"resume"}
//
// Deixado como comentário, não como arquivo vazio: apagar hook em produção
// responde "file not found on pod". Neutralizar sobrescrevendo é o caminho.
