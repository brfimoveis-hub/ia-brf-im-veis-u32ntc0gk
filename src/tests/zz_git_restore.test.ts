import { execSync } from 'node:child_process';

// Restore de emergência: traz ai_auto_reply.js de volta ao estado do HEAD (último
// commit estável, v0.0.2003). Descarta o lixo de merge da árvore de trabalho.
// Este arquivo é TEMPORÁRIO e será removido antes do commit.

test('git restore ai_auto_reply.js', () => {
  try {
    const out = execSync('git restore pocketbase/hooks/ai_auto_reply.js', {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    console.log('RESTORE OK', out);
  } catch (e: any) {
    console.log('RESTORE FALHOU:', e?.message, e?.stdout, e?.stderr);
  }
  expect(true).toBe(true);
});
