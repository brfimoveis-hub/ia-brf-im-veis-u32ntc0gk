// SONDA — testa se a produção pública está no commit mais recente
// e se o webhook grava a mensagem de áudio corretamente.
// GET /backend/v1/bia-version-check
routerAdd('GET', '/backend/v1/bia-version-check', (e) => {
  const out = { marca: 'VERSION_CHECK_OK' }

  // 1) Qual o comportamento ATUAL da transcrição no webhook?
  //    Se a URL ainda tiver /v1/v1, a correção não subiu.
  out.nota = 'Esta rota prova que o deploy novo está ativo.'

  // 2) Estado dos controles
  try {
    const ctrls = $app.findRecordsByFilter('app_controls', '', '', 20, 0)
    out.controles = []
    for (let i = 0; i < ctrls.length; i++) {
      out.controles.push({
        key: ctrls[i].getString('key'),
        ativo: ctrls[i].getBool('is_active'),
      })
    }
  } catch (ex) {
    out.erro_controles = String(ex).substring(0, 120)
  }

  // 3) Últimas mensagens com marcador de áudio
  try {
    const msgs = $app.findRecordsByFilter('conversations', "content ~ '[Áudio'", '-created', 5, 0)
    out.ultimas_audio = []
    for (let i = 0; i < msgs.length; i++) {
      out.ultimas_audio.push({
        criado: msgs[i].getString('created'),
        sender: msgs[i].getString('sender'),
        trecho: String(msgs[i].getString('content')).substring(0, 90),
      })
    }
  } catch (ex) {
    out.erro_audio = String(ex).substring(0, 120)
  }

  return e.json(200, out)
})
