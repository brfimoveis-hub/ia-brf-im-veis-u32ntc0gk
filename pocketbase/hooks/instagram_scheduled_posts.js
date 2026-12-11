/// <reference path="../pb_data/types.d.ts" />

/**
 * Hook de Agendamento de Posts — Facebook Página + Instagram.
 *
 * ⚠️ O CRON DESTE ARQUIVO FOI DESATIVADO EM 11/12/2026.
 *
 * Por quê: ele publicava QUALQUER post de `scheduled_posts` com status
 * 'agendado' e horário vencido, a qualquer hora do dia. Com a agenda ligada,
 * isso significava duas coisas ruins:
 *   1. publicar fora da janela combinada (07:00–21:30);
 *   2. publicar EM DOBRO, em paralelo com o motor novo.
 *
 * A publicação agora é do `bia_sky_agenda_v2.js`, que:
 *   - lê a mesma coleção `scheduled_posts`;
 *   - só age entre 07:00 e 21:30 de Brasília;
 *   - roda 30 slots por dia, um a cada 30 minutos;
 *   - não repete slot (idempotência por `dia#slot`);
 *   - marca o criativo como 'publicado' na própria agenda, com o link.
 *
 * As rotas HTTP deste módulo vivem em `instagram_posts_rotas.js`
 * (`/publish_now`, `/suggest_caption`, `/instagram_status`) e continuam válidas.
 *
 * Para reativar o cron, o histórico está no git do projeto (versão 0.0.1943 e
 * anteriores) — mas NÃO reative junto com o v2.
 */
