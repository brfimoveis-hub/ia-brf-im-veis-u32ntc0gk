// PUBLICADOR DA CAMPANHA SKY — publica em @brfimoveis (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/publicar?k=brf-analista-2026[&n=7][&slot=3][&sim=SIM]
// GET /backend/v1/bia/sky/teste_cron?k=brf-analista-2026
// GET /backend/v1/bia/sky/status?k=brf-analista-2026
//
// POR QUE ESTE ARQUIVO: o conector do Maestro só alcança a conta pessoal
// (@maurobrfimoveis). O token de PÁGINA gravado no CRM aponta para a Página
// "www.brfimoveis.com.br", cujo Instagram vinculado é @brfimoveis
// (id 17841418593400936). É por aqui que a campanha publica.
//
// DEFEITO CORRIGIDO EM 10/12 (1) — a causa de nada sair sozinho:
// o cronAdd chamava a si mesmo por http://127.0.0.1:PORT/... e o loopback
// dentro do container devolvia "dial tcp 127.0.0.1:8090: i/o timeout".
// O cron disparava no horário certo (sky_pub_tick_erro prova), mas a
// publicação nunca acontecia. Agora o cron publica INLINE.
//
// DEFEITO CORRIGIDO EM 10/12 (2) — "os posts saem todos de uma vez":
// a chave de idempotência usava o NÚMERO DO POST, e chamadas repetidas
// publicavam vários seguidos. Agora a chave é o SLOT (dia#slot, slot 1..30):
// cada horário publica UMA vez.
//
// REGRA DO POCKETBASE (o QA recusa se violar): neste JSVM cada callback roda
// em outro pool e NÃO enxerga função nem variável declarada no topo do
// arquivo. Por isso a lógica se repete dentro de cada handler, só com "var"
// local. Não extrair para função de módulo.
//
// JANELA: 07:00-21:30 de Brasília (UTC-3) = cron 0,30 10-23 e 0 UTC.
// CTA: a legenda leva ao DIRECT (@brfimoveis) e traz o wa.me completo.

routerAdd('GET', '/backend/v1/bia/sky/publicar', (e) => {
  // out() existe porque função de módulo não é visível aqui dentro.
  function out(status, obj) {
    return e.json(status, obj)
  }
  var q = e.request.url.query()
  try {
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return out(403, { ok: false, erro: 'chave invalida' })
    }

    var CTA =
      'Fale agora com a Bia no direct (@brfimoveis) ou no WhatsApp 48 99209 8050 — wa.me/5548992098050'
    var SELO = 'Imagens ilustrativas · Projeto em aprovação.'

    var POSTS = [
      {
        n: 1,
        img: 'https://maestro.adapta.one/api/artifact-links/b0f6fe6a-623c-4a8c-b64e-10c7580059a2/file',
        cap: '106 metros acima da Baía Norte.\n\nNa Agronômica, a vista não é detalhe do apartamento. É o endereço inteiro.',
      },
      {
        n: 2,
        img: 'https://maestro.adapta.one/api/artifact-links/ddca597c-9ee3-4142-8a0a-38e2b84ef7b6/file',
        cap: '56 apartamentos. Um prédio inteiro.\n\nPoucos por andar, jardins em cada laje. Com o projeto em aprovação, agora a escolha de andar é maior.',
      },
      {
        n: 3,
        img: 'https://maestro.adapta.one/api/artifact-links/19e7948e-171d-4ed6-8b89-9cc7d7106bd9/file',
        cap: 'André Fornari assina o prédio.\n\nLinhas esbeltas e jardins em cada laje. Apartamentos de 180 a 360 m² na Agronômica.',
      },
      {
        n: 4,
        img: 'https://maestro.adapta.one/api/artifact-links/67f3e4b9-50e6-4b12-87fa-5c4d5594e95c/file',
        cap: 'O lazer fica no topo. A 106 metros.\n\nPiscina aquecida, spa, sauna seca, fitness de 58 m² e sala de massagem, com a baía no horizonte.',
      },
      {
        n: 5,
        img: 'https://maestro.adapta.one/api/artifact-links/730d850c-7d7f-4ab0-b3ad-0d33acd32ac8/file',
        cap: 'Sem a margem do incorporador.\n\nVocê entra como cotista de uma SPE e paga o custo real da obra: terreno, projeto, gestão e construção rateados.',
      },
      {
        n: 6,
        img: 'https://maestro.adapta.one/api/artifact-links/b3672d56-742a-4bb8-b646-8fc1339b0cb9/file',
        cap: 'Aqui você não paga metragem que não existe.\n\nCusto real, saldo acompanhando o CUB e contas da obra prestadas aos cotistas em assembleia.',
      },
      {
        n: 7,
        img: 'https://maestro.adapta.one/api/artifact-links/63967a13-210b-4cd0-9f2b-a623d7ca6897/file',
        cap: 'R$ 350 milhões na orla. A 600 m do Sky.\n\nMarina para até 600 barcos, parque urbano, ciclovia e gastronomia. Projeto público, sem vínculo com o Sky.',
      },
      {
        n: 8,
        img: 'https://maestro.adapta.one/api/artifact-links/798196b2-d96a-49a7-8d12-318343790898/file',
        cap: 'Rua Joaquim Costa, 51.\n\nEntre o Centro e a Trindade, com a Beira-Mar logo adiante. Acesso pelos dois lados.',
      },
      {
        n: 9,
        img: 'https://maestro.adapta.one/api/artifact-links/d811198a-9908-406e-9956-0d18e124c9e2/file',
        cap: '180 m² aqui é outra coisa.\n\nPlantas de 180, 227, 230, 278,5 e 360 m². Living de 60 m², suítes master e sacadas amplas.',
      },
      {
        n: 10,
        img: 'https://maestro.adapta.one/api/artifact-links/125dfa4d-b0dd-44f2-a492-4fd0a8a77854/file',
        cap: 'Um andar inteiro. Zero vizinho de porta.\n\n360 m², 5 suítes e living de 109 m², para quem cansou de dividir parede.',
      },
      {
        n: 11,
        img: 'https://maestro.adapta.one/api/artifact-links/1e81f4c5-ae37-4491-8f27-137d695db19b/file',
        cap: 'Pé-direito duplo. A baía de parede a parede.\n\n278,5 m² em dois pavimentos, 4 suítes e o horizonte inteiro dentro de casa.',
      },
      {
        n: 12,
        img: 'https://maestro.adapta.one/api/artifact-links/168a2526-c207-4c6c-a4fe-dbe868a8c160/file',
        cap: 'Só duas unidades têm spa no terraço.\n\n227 m² com spa a céu aberto e vista para a Baía Norte. Duas. Só duas.',
      },
      {
        n: 13,
        img: 'https://maestro.adapta.one/api/artifact-links/bae646b2-730a-491b-b0fe-1a8165ae8e72/file',
        cap: 'O luxo de não ouvir o vizinho.\n\nParedes duplas com manta acústica de alta densidade, vidros Sunlight 6+8 mm e esquadrias Schüco.',
      },
      {
        n: 14,
        img: 'https://maestro.adapta.one/api/artifact-links/d4aece67-8c87-438b-a2f2-98585cf8c2d8/file',
        cap: 'Rodapé negativo. Portas até o teto.\n\nPorcelanato Portobello 1,20 × 1,20 na área social, piso vinílico nos quartos, gesso em todo o apartamento e piso aquecido no banheiro.',
      },
      {
        n: 15,
        img: 'https://maestro.adapta.one/api/artifact-links/ab21f0ff-9682-4bfc-b1d8-6001a1f04f14/file',
        cap: 'Carregador elétrico já instalado.\n\nNão é infraestrutura para o futuro: é a sua vaga, funcionando.',
      },
      {
        n: 16,
        img: 'https://maestro.adapta.one/api/artifact-links/e8e9f974-be6b-4e5e-a037-c8c40872b0a4/file',
        cap: '60 m² só de living.\n\nApartamento de 230 m², 4 suítes, sendo 1 master, e sacada de 21 m² com a baía na janela do quarto.',
      },
      {
        n: 17,
        img: 'https://maestro.adapta.one/api/artifact-links/0782c9ad-7bf4-4e6f-bc92-e9ba152dc5d0/file',
        cap: 'Quanto mais alto, mais baía.\n\nNo 10º pavimento você vê o verde. No 20º, o horizonte. Na cobertura, a baía inteira.',
      },
      {
        n: 18,
        img: 'https://maestro.adapta.one/api/artifact-links/251c556f-bc71-4135-bc74-6be9a44db65d/file',
        cap: 'Antes do prédio, existe quem está por trás dele.\n\nGrupo Maier: 14 empreendimentos, 788 unidades, 101 mil m² construídos e R$ 700 milhões de VGV estruturado. Obra administrada pela Planner.',
      },
      {
        n: 19,
        img: 'https://maestro.adapta.one/api/artifact-links/e03dacaa-fc7d-4067-bb53-b531abe5764b/file',
        cap: 'As respostas estão no papel.\n\nTerreno comprado e sendo pago. Cronograma e decisões em assembleia. Contas da obra prestadas aos cotistas. SPE criada só para este prédio.',
      },
      {
        n: 20,
        img: 'https://maestro.adapta.one/api/artifact-links/fe61e94c-0007-4c45-9cb2-c2df8ad09734/file',
        cap: '"E se o custo da obra subir?"\n\nVocê paga o custo real, sem a margem do incorporador. E a consultoria técnica é da Talls Solutions, do Grupo FG, especialista em prédios altos.',
      },
      {
        n: 21,
        img: 'https://maestro.adapta.one/api/artifact-links/f1fc856b-3f9a-4738-af47-a12635ee44b1/file',
        cap: '"E se atrasar?"\n\nInício de obra previsto para o 2º semestre de 2027 e entrega em 2032. O andamento é acompanhado em assembleia.',
      },
      {
        n: 22,
        img: 'https://maestro.adapta.one/api/artifact-links/3e45c84f-6287-4b76-86bf-48cab3e2ae67/file',
        cap: 'Hoje projeto. 2027 obra. 2032 entrega.\n\nO melhor momento de entrada é agora: oferta ampla de andares e plantas, no custo real.',
      },
      {
        n: 23,
        img: 'https://maestro.adapta.one/api/artifact-links/e2dbb035-a5de-4732-96e0-35c5a1fd3c6b/file',
        cap: 'Tem gente que paga por metro. Tem gente que paga por horizonte.\n\n56 unidades e um prédio esbelto, para manter a vista de todos os apartamentos.',
      },
      {
        n: 24,
        img: 'https://maestro.adapta.one/api/artifact-links/797323e6-50fd-44e5-8253-3980954d7ff4/file',
        cap: 'O 3º pavimento inteiro é para receber.\n\nSalão de festas de 133,84 m², salão de jogos, espaço gourmet, espaço kids, piscina externa e jardins.',
      },
      {
        n: 25,
        img: 'https://maestro.adapta.one/api/artifact-links/ebf98541-5965-47de-93f8-7e508f9de257/file',
        cap: 'Frente para duas ruas.\n\nMadeira, pedra e jardim na chegada. Um hall que já diz que você chegou em casa.',
      },
      {
        n: 26,
        img: 'https://maestro.adapta.one/api/artifact-links/7c68a9dd-86a6-4f52-a59d-23d32f60c7bb/file',
        cap: '180, 230, 278,5 ou 360?\n\nTipo 2 de 180 m² nos andares altos. Tipo 1 de 230 m² com 4 suítes. Penthouse de 278,5 m². Andar unificado de 360 m².',
      },
      {
        n: 27,
        img: 'https://maestro.adapta.one/api/artifact-links/7629324b-e6d2-4105-b5f8-dd0ae3de34db/file',
        cap: 'Se você compra por metragem, esse post não é para você.\n\nSe compra por endereço, altura e custo real de obra, o Sky foi desenhado exatamente assim.',
      },
      {
        n: 28,
        img: 'https://maestro.adapta.one/api/artifact-links/528f7ad3-f5c5-4a9c-b6e0-28eed9c63c66/file',
        cap: '56 unidades não é estratégia de marketing. É a conta do prédio.\n\nPoucos apartamentos por andar, jardins em cada laje e lazer em dois níveis.',
      },
      {
        n: 29,
        img: 'https://maestro.adapta.one/api/artifact-links/73240a77-a130-41ff-841e-8cf2120199ce/file',
        cap: 'Prédio alto é outro nível de engenharia.\n\nTalls Solutions, do Grupo FG, na consultoria técnica. Planner na administração da obra. Octaedro nos interiores das áreas comuns.',
      },
      {
        n: 30,
        img: 'https://maestro.adapta.one/api/artifact-links/f8aa6fbd-6c0c-4fd6-b1fe-68c303d8f6ed/file',
        cap: 'Você não compra um apartamento. Compra 106 metros sobre a baía.\n\nO Grupo Maier estrutura o Sky a preço de custo. Projeto em aprovação: escolha de andar no melhor momento.',
      },
    ]

    function grava(tipo, msg, det) {
      try {
        var col = $app.findCollectionByNameOrId('system_logs')
        var rec = new Record(col)
        rec.set('type', tipo)
        rec.set('message', String(msg).substring(0, 250))
        rec.set('details', JSON.stringify(det || {}))
        $app.saveNoValidate(rec)
      } catch (_) {}
    }

    // ---------- credencial ----------
    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (!us || !us.length) us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return out(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = ''
    try {
      token = String(user.getString('meta_instagram_page_token') || '').trim()
      if (!token) token = String(user.getString('meta_page_access_token') || '').trim()
    } catch (_) {}
    var appSecret = ''
    try {
      appSecret = String(user.getString('meta_app_secret') || '').trim()
    } catch (_) {}
    var igId = ''
    try {
      igId = String(user.getString('meta_instagram_business_id') || '').trim()
    } catch (_) {}
    if (!token || !igId) {
      return out(200, { ok: false, erro: 'credencial ausente (token ou ig id)' })
    }

    function proof(tk) {
      try {
        if (!appSecret || !tk) return ''
        return '&appsecret_proof=' + $security.hs256(String(tk), appSecret)
      } catch (_) {
        return ''
      }
    }

    // ---------- relógio de Brasília (UTC-3) ----------
    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')
    var horaLocal =
      String(br.getUTCHours()).padStart(2, '0') + ':' + String(br.getUTCMinutes()).padStart(2, '0')
    var minutosDoDia = br.getUTCHours() * 60 + br.getUTCMinutes()

    // ---------- SLOT de horário: 07:00 -> 1 ... 21:30 -> 30 ----------
    var slot = Math.floor((minutosDoDia - 420) / 30) + 1
    if (slot < 1) slot = 1
    if (slot > 30) slot = 30

    var forcarSlot = parseInt(String(q.get('slot') || '0'), 10)
    if (forcarSlot > 0) slot = forcarSlot

    var chave = dia + '#' + slot

    // ---------- idempotência POR SLOT ----------
    try {
      var ja = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_ok' && message ~ {:c}",
        '',
        1,
        0,
        { c: 'chave ' + chave },
      )
      if (ja && ja.length) {
        return out(200, {
          ok: true,
          agir: false,
          motivo: 'slot ja publicado',
          chave: chave,
          slot: slot,
          hora_local: horaLocal,
        })
      }
    } catch (_) {}

    // ---------- qual criativo: ?n= escolhe; senão segue o slot ----------
    var forcarN = parseInt(String(q.get('n') || '0'), 10)
    var nCri = forcarN > 0 ? forcarN : slot
    var P = null
    for (var i = 0; i < POSTS.length; i++) {
      if (POSTS[i].n === nCri) {
        P = POSTS[i]
        break
      }
    }
    if (!P) return out(200, { ok: false, erro: 'criativo ' + nCri + ' nao existe' })

    var capFinal = String(P.cap) + '\n\n' + CTA + '\n\n' + SELO
    var G = 'https://graph.facebook.com/v22.0'

    // ---------- SIMULAÇÃO: exercita o caminho e para antes da Meta ----------
    if (String(q.get('sim') || '') === 'SIM') {
      return out(200, {
        ok: true,
        simulado: true,
        slot: slot,
        n: nCri,
        chave: chave,
        hora_local: horaLocal,
        cap_len: capFinal.length,
        img: P.img,
      })
    }

    // ---------- ETAPA 1: container ----------
    var cid = ''
    try {
      var r1 = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(igId) +
          '/media?image_url=' +
          encodeURIComponent(P.img) +
          '&caption=' +
          encodeURIComponent(capFinal) +
          '&access_token=' +
          encodeURIComponent(token) +
          proof(token),
        method: 'POST',
        timeout: 60,
      })
      if (r1.statusCode >= 200 && r1.statusCode < 300 && r1.json && r1.json.id) {
        cid = String(r1.json.id)
      } else {
        var em1 = ''
        try {
          em1 = String(r1.json.error.message || '')
        } catch (_) {}
        grava('sky_pub_falha', 'container falhou slot ' + slot + ' chave ' + chave, {
          n: nCri,
          slot: slot,
          chave: chave,
          erro: em1,
          http: r1.statusCode,
        })
        return out(200, {
          ok: false,
          etapa: 'container',
          n: nCri,
          slot: slot,
          chave: chave,
          erro: em1,
          http: r1.statusCode,
        })
      }
    } catch (err1) {
      grava('sky_pub_falha', 'container erro de rede slot ' + slot + ' chave ' + chave, {
        n: nCri,
        slot: slot,
        chave: chave,
        erro: String(err1).substring(0, 200),
      })
      return out(200, {
        ok: false,
        etapa: 'container',
        n: nCri,
        slot: slot,
        erro: String(err1).substring(0, 200),
      })
    }

    // ---------- espera o container processar ----------
    var estadoC = ''
    for (var t = 0; t < 8; t++) {
      try {
        var rc = $http.send({
          url:
            G +
            '/' +
            encodeURIComponent(cid) +
            '?fields=status_code&access_token=' +
            encodeURIComponent(token) +
            proof(token),
          method: 'GET',
          timeout: 20,
        })
        if (rc.statusCode === 200 && rc.json) {
          estadoC = String(rc.json.status_code || '')
          if (estadoC === 'FINISHED' || estadoC === 'ERROR' || estadoC === 'EXPIRED') break
        }
      } catch (_) {}
      var t0 = new Date().getTime()
      while (new Date().getTime() - t0 < 2500) {}
    }
    if (estadoC === 'ERROR' || estadoC === 'EXPIRED') {
      grava('sky_pub_falha', 'container ' + estadoC + ' slot ' + slot + ' chave ' + chave, {
        n: nCri,
        slot: slot,
        chave: chave,
        container: cid,
      })
      return out(200, {
        ok: false,
        etapa: 'container_' + estadoC.toLowerCase(),
        slot: slot,
        container: cid,
      })
    }

    // ---------- ETAPA 2: publicar ----------
    try {
      var r2 = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(igId) +
          '/media_publish?creation_id=' +
          encodeURIComponent(cid) +
          '&access_token=' +
          encodeURIComponent(token) +
          proof(token),
        method: 'POST',
        timeout: 40,
      })
      if (r2.statusCode >= 200 && r2.statusCode < 300 && r2.json && r2.json.id) {
        var mid = String(r2.json.id)
        var permalink = ''
        try {
          var r3 = $http.send({
            url:
              G +
              '/' +
              encodeURIComponent(mid) +
              '?fields=permalink&access_token=' +
              encodeURIComponent(token) +
              proof(token),
            method: 'GET',
            timeout: 20,
          })
          if (r3.statusCode === 200 && r3.json && r3.json.permalink) {
            permalink = String(r3.json.permalink)
          }
        } catch (_) {}
        grava('sky_pub_ok', 'publicado slot ' + slot + ' criativo ' + nCri + ' chave ' + chave, {
          n: nCri,
          slot: slot,
          chave: chave,
          media_id: mid,
          permalink: permalink,
          conta: 'brfimoveis',
          container: cid,
        })
        return out(200, {
          ok: true,
          agir: true,
          n: nCri,
          slot: slot,
          chave: chave,
          media_id: mid,
          permalink: permalink,
          conta: 'brfimoveis',
          hora_local: horaLocal,
          caption_usada: capFinal,
        })
      }
      var em2 = ''
      try {
        em2 = String(r2.json.error.message || '')
      } catch (_) {}
      grava('sky_pub_falha', 'publish falhou slot ' + slot + ' chave ' + chave, {
        n: nCri,
        slot: slot,
        chave: chave,
        erro: em2,
        http: r2.statusCode,
        container: cid,
      })
      return out(200, {
        ok: false,
        etapa: 'publish',
        n: nCri,
        slot: slot,
        chave: chave,
        erro: em2,
        http: r2.statusCode,
      })
    } catch (err2) {
      grava('sky_pub_falha', 'publish erro de rede slot ' + slot + ' chave ' + chave, {
        n: nCri,
        slot: slot,
        chave: chave,
        erro: String(err2).substring(0, 200),
      })
      return out(200, {
        ok: false,
        etapa: 'publish',
        n: nCri,
        slot: slot,
        erro: String(err2).substring(0, 200),
      })
    }
  } catch (fatal) {
    return out(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})

// ============================================================================
// PROVA DO CAMINHO DO CRON — mesma lógica, com sim=SIM, sem publicar.
// ============================================================================
routerAdd('GET', '/backend/v1/bia/sky/teste_cron', (e) => {
  function out(status, obj) {
    return e.json(status, obj)
  }
  var q = {
    get: function (nome) {
      if (String(nome) === 'k') return 'brf-analista-2026'
      if (String(nome) === 'sim') return 'SIM'
      return ''
    },
  }
  try {
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return out(403, { ok: false, erro: 'chave invalida' })
    }

    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')
    var minutosDoDia = br.getUTCHours() * 60 + br.getUTCMinutes()
    var slot = Math.floor((minutosDoDia - 420) / 30) + 1
    if (slot < 1) slot = 1
    if (slot > 30) slot = 30
    var chave = dia + '#' + slot

    // prova a idempotência e o relógio sem tocar na Meta
    var jaPublicado = false
    try {
      var ja = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_ok' && message ~ {:c}",
        '',
        1,
        0,
        { c: 'chave ' + chave },
      )
      jaPublicado = !!(ja && ja.length)
    } catch (_) {}

    return out(200, {
      ok: true,
      caminho_do_cron: {
        leu_chave: true,
        slot: slot,
        chave: chave,
        dia: dia,
        slot_ja_publicado: jaPublicado,
        credencial: (function () {
          try {
            var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
            if (!us || !us.length) return 'usuario nao encontrado'
            var tk = String(us[0].getString('meta_instagram_page_token') || '')
            var ig = String(us[0].getString('meta_instagram_business_id') || '')
            return 'token ' + tk.length + ' chars, ig ' + ig
          } catch (err) {
            return 'erro: ' + String(err).substring(0, 120)
          }
        })(),
      },
    })
  } catch (fatal) {
    return out(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})

// ============================================================================
// AGENDADOR — publica INLINE. 07:00-21:30 BRT = 10:00-23:30 UTC + 00:00 UTC.
// ============================================================================
cronAdd('sky_publicador', '0,30 0,10-23 * * *', () => {
  function out(status, obj) {
    try {
      var colT = $app.findCollectionByNameOrId('system_logs')
      var recT = new Record(colT)
      recT.set('type', obj && obj.ok ? 'sky_pub_tick' : 'sky_pub_tick_erro')
      recT.set('message', 'tick SKY: ' + JSON.stringify(obj || {}).substring(0, 235))
      $app.saveNoValidate(recT)
    } catch (_) {}
    return obj
  }
  var q = {
    get: function (nome) {
      if (String(nome) === 'k') return 'brf-analista-2026'
      return ''
    },
  }
  try {
    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (!us || !us.length) us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return out(200, { ok: false, erro: 'usuario nao encontrado' })

    var token = String(user.getString('meta_instagram_page_token') || '').trim()
    var igId = String(user.getString('meta_instagram_business_id') || '').trim()
    if (!token || !igId) return out(200, { ok: false, erro: 'sem credencial' })

    var appSecret = String(user.getString('meta_app_secret') || '').trim()
    var prova = ''
    try {
      if (appSecret) prova = '&appsecret_proof=' + $security.hs256(token, appSecret)
    } catch (_) {}

    var br = new Date(new Date().getTime() - 3 * 3600 * 1000)
    var dia =
      br.getUTCFullYear() +
      '-' +
      String(br.getUTCMonth() + 1).padStart(2, '0') +
      '-' +
      String(br.getUTCDate()).padStart(2, '0')
    var minutosDoDia = br.getUTCHours() * 60 + br.getUTCMinutes()
    if (minutosDoDia < 420 || minutosDoDia > 1290) {
      return out(200, { ok: true, agir: false, motivo: 'fora da janela' })
    }
    var slot = Math.floor((minutosDoDia - 420) / 30) + 1
    if (slot < 1) slot = 1
    if (slot > 30) slot = 30
    var chave = dia + '#' + slot

    try {
      var ja = $app.findRecordsByFilter(
        'system_logs',
        "type = 'sky_pub_ok' && message ~ {:c}",
        '',
        1,
        0,
        { c: 'chave ' + chave },
      )
      if (ja && ja.length)
        return out(200, { ok: true, agir: false, motivo: 'slot ja publicado', chave: chave })
    } catch (_) {}

    var IMGS = [
      'https://maestro.adapta.one/api/artifact-links/b0f6fe6a-623c-4a8c-b64e-10c7580059a2/file',
      'https://maestro.adapta.one/api/artifact-links/ddca597c-9ee3-4142-8a0a-38e2b84ef7b6/file',
      'https://maestro.adapta.one/api/artifact-links/19e7948e-171d-4ed6-8b89-9cc7d7106bd9/file',
      'https://maestro.adapta.one/api/artifact-links/67f3e4b9-50e6-4b12-87fa-5c4d5594e95c/file',
      'https://maestro.adapta.one/api/artifact-links/730d850c-7d7f-4ab0-b3ad-0d33acd32ac8/file',
      'https://maestro.adapta.one/api/artifact-links/b3672d56-742a-4bb8-b646-8fc1339b0cb9/file',
      'https://maestro.adapta.one/api/artifact-links/63967a13-210b-4cd0-9f2b-a623d7ca6897/file',
      'https://maestro.adapta.one/api/artifact-links/798196b2-d96a-49a7-8d12-318343790898/file',
      'https://maestro.adapta.one/api/artifact-links/d811198a-9908-406e-9956-0d18e124c9e2/file',
      'https://maestro.adapta.one/api/artifact-links/125dfa4d-b0dd-44f2-a492-4fd0a8a77854/file',
      'https://maestro.adapta.one/api/artifact-links/1e81f4c5-ae37-4491-8f27-137d695db19b/file',
      'https://maestro.adapta.one/api/artifact-links/168a2526-c207-4c6c-a4fe-dbe868a8c160/file',
      'https://maestro.adapta.one/api/artifact-links/bae646b2-730a-491b-b0fe-1a8165ae8e72/file',
      'https://maestro.adapta.one/api/artifact-links/d4aece67-8c87-438b-a2f2-98585cf8c2d8/file',
      'https://maestro.adapta.one/api/artifact-links/ab21f0ff-9682-4bfc-b1d8-6001a1f04f14/file',
      'https://maestro.adapta.one/api/artifact-links/e8e9f974-be6b-4e5e-a037-c8c40872b0a4/file',
      'https://maestro.adapta.one/api/artifact-links/0782c9ad-7bf4-4e6f-bc92-e9ba152dc5d0/file',
      'https://maestro.adapta.one/api/artifact-links/251c556f-bc71-4135-bc74-6be9a44db65d/file',
      'https://maestro.adapta.one/api/artifact-links/e03dacaa-fc7d-4067-bb53-b531abe5764b/file',
      'https://maestro.adapta.one/api/artifact-links/fe61e94c-0007-4c45-9cb2-c2df8ad09734/file',
      'https://maestro.adapta.one/api/artifact-links/f1fc856b-3f9a-4738-af47-a12635ee44b1/file',
      'https://maestro.adapta.one/api/artifact-links/3e45c84f-6287-4b76-86bf-48cab3e2ae67/file',
      'https://maestro.adapta.one/api/artifact-links/e2dbb035-a5de-4732-96e0-35c5a1fd3c6b/file',
      'https://maestro.adapta.one/api/artifact-links/797323e6-50fd-44e5-8253-3980954d7ff4/file',
      'https://maestro.adapta.one/api/artifact-links/ebf98541-5965-47de-93f8-7e508f9de257/file',
      'https://maestro.adapta.one/api/artifact-links/7c68a9dd-86a6-4f52-a59d-23d32f60c7bb/file',
      'https://maestro.adapta.one/api/artifact-links/7629324b-e6d2-4105-b5f8-dd0ae3de34db/file',
      'https://maestro.adapta.one/api/artifact-links/528f7ad3-f5c5-4a9c-b6e0-28eed9c63c66/file',
      'https://maestro.adapta.one/api/artifact-links/73240a77-a130-41ff-841e-8cf2120199ce/file',
      'https://maestro.adapta.one/api/artifact-links/f8aa6fbd-6c0c-4fd6-b1fe-68c303d8f6ed/file',
    ]
    var CAPS = [
      '106 metros acima da Baía Norte.\n\nNa Agronômica, a vista não é detalhe do apartamento. É o endereço inteiro.',
      '56 apartamentos. Um prédio inteiro.\n\nPoucos por andar, jardins em cada laje. Com o projeto em aprovação, agora a escolha de andar é maior.',
      'André Fornari assina o prédio.\n\nLinhas esbeltas e jardins em cada laje. Apartamentos de 180 a 360 m² na Agronômica.',
      'O lazer fica no topo. A 106 metros.\n\nPiscina aquecida, spa, sauna seca, fitness de 58 m² e sala de massagem, com a baía no horizonte.',
      'Sem a margem do incorporador.\n\nVocê entra como cotista de uma SPE e paga o custo real da obra: terreno, projeto, gestão e construção rateados.',
      'Aqui você não paga metragem que não existe.\n\nCusto real, saldo acompanhando o CUB e contas da obra prestadas aos cotistas em assembleia.',
      'R$ 350 milhões na orla. A 600 m do Sky.\n\nMarina para até 600 barcos, parque urbano, ciclovia e gastronomia. Projeto público, sem vínculo com o Sky.',
      'Rua Joaquim Costa, 51.\n\nEntre o Centro e a Trindade, com a Beira-Mar logo adiante. Acesso pelos dois lados.',
      '180 m² aqui é outra coisa.\n\nPlantas de 180, 227, 230, 278,5 e 360 m². Living de 60 m², suítes master e sacadas amplas.',
      'Um andar inteiro. Zero vizinho de porta.\n\n360 m², 5 suítes e living de 109 m², para quem cansou de dividir parede.',
      'Pé-direito duplo. A baía de parede a parede.\n\n278,5 m² em dois pavimentos, 4 suítes e o horizonte inteiro dentro de casa.',
      'Só duas unidades têm spa no terraço.\n\n227 m² com spa a céu aberto e vista para a Baía Norte. Duas. Só duas.',
      'O luxo de não ouvir o vizinho.\n\nParedes duplas com manta acústica de alta densidade, vidros Sunlight 6+8 mm e esquadrias Schüco.',
      'Rodapé negativo. Portas até o teto.\n\nPorcelanato Portobello 1,20 × 1,20 na área social, piso vinílico nos quartos e piso aquecido no banheiro.',
      'Carregador elétrico já instalado.\n\nNão é infraestrutura para o futuro: é a sua vaga, funcionando.',
      '60 m² só de living.\n\nApartamento de 230 m², 4 suítes, sendo 1 master, e sacada de 21 m² com a baía na janela do quarto.',
      'Quanto mais alto, mais baía.\n\nNo 10º pavimento você vê o verde. No 20º, o horizonte. Na cobertura, a baía inteira.',
      'Antes do prédio, existe quem está por trás dele.\n\nGrupo Maier: 14 empreendimentos, 788 unidades e R$ 700 milhões de VGV estruturado. Obra administrada pela Planner.',
      'As respostas estão no papel.\n\nTerreno comprado e sendo pago. Cronograma e decisões em assembleia. Contas da obra prestadas aos cotistas.',
      '"E se o custo da obra subir?"\n\nVocê paga o custo real, sem a margem do incorporador. Consultoria técnica da Talls Solutions, do Grupo FG.',
      '"E se atrasar?"\n\nInício de obra previsto para o 2º semestre de 2027 e entrega em 2032. O andamento é acompanhado em assembleia.',
      'Hoje projeto. 2027 obra. 2032 entrega.\n\nO melhor momento de entrada é agora: oferta ampla de andares e plantas, no custo real.',
      'Tem gente que paga por metro. Tem gente que paga por horizonte.\n\n56 unidades e um prédio esbelto, para manter a vista de todos os apartamentos.',
      'O 3º pavimento inteiro é para receber.\n\nSalão de festas de 133,84 m², salão de jogos, espaço gourmet, espaço kids, piscina externa e jardins.',
      'Frente para duas ruas.\n\nMadeira, pedra e jardim na chegada. Um hall que já diz que você chegou em casa.',
      '180, 230, 278,5 ou 360?\n\nTipo 2 de 180 m² nos andares altos. Tipo 1 de 230 m² com 4 suítes. Penthouse de 278,5 m². Andar unificado de 360 m².',
      'Se você compra por metragem, esse post não é para você.\n\nSe compra por endereço, altura e custo real de obra, o Sky foi desenhado exatamente assim.',
      '56 unidades não é estratégia de marketing. É a conta do prédio.\n\nPoucos apartamentos por andar, jardins em cada laje e lazer em dois níveis.',
      'Prédio alto é outro nível de engenharia.\n\nTalls Solutions, do Grupo FG, na consultoria técnica. Planner na administração da obra.',
      'Você não compra um apartamento. Compra 106 metros sobre a baía.\n\nO Grupo Maier estrutura o Sky a preço de custo. Projeto em aprovação: escolha de andar no melhor momento.',
    ]

    var idx = slot - 1
    if (idx < 0) idx = 0
    if (idx > 29) idx = 29
    var CTA =
      'Fale agora com a Bia no direct (@brfimoveis) ou no WhatsApp 48 99209 8050 — wa.me/5548992098050'
    var capFinal = CAPS[idx] + '\n\n' + CTA + '\n\nImagens ilustrativas · Projeto em aprovação.'
    var G = 'https://graph.facebook.com/v22.0'

    var r1 = $http.send({
      url:
        G +
        '/' +
        encodeURIComponent(igId) +
        '/media?image_url=' +
        encodeURIComponent(IMGS[idx]) +
        '&caption=' +
        encodeURIComponent(capFinal) +
        '&access_token=' +
        encodeURIComponent(token) +
        prova,
      method: 'POST',
      timeout: 60,
    })
    if (!(r1.statusCode >= 200 && r1.statusCode < 300 && r1.json && r1.json.id)) {
      var e1 = ''
      try {
        e1 = String(r1.json.error.message || '')
      } catch (_) {}
      return out(200, {
        ok: false,
        etapa: 'container',
        erro: e1,
        http: r1.statusCode,
        chave: chave,
      })
    }
    var cid = String(r1.json.id)
    var esperou = 0
    for (var t = 0; t < 8; t++) {
      var ini = new Date().getTime()
      while (new Date().getTime() - ini < 2500) {}
      try {
        var rc = $http.send({
          url:
            G +
            '/' +
            encodeURIComponent(cid) +
            '?fields=status_code&access_token=' +
            encodeURIComponent(token) +
            prova,
          method: 'GET',
          timeout: 20,
        })
        if (rc.statusCode === 200 && rc.json) {
          var st = String(rc.json.status_code || '')
          if (st === 'FINISHED' || st === 'ERROR' || st === 'EXPIRED') break
        }
      } catch (_) {}
      esperou++
    }

    var r2 = $http.send({
      url:
        G +
        '/' +
        encodeURIComponent(igId) +
        '/media_publish?creation_id=' +
        encodeURIComponent(cid) +
        '&access_token=' +
        encodeURIComponent(token) +
        prova,
      method: 'POST',
      timeout: 40,
    })
    if (!(r2.statusCode >= 200 && r2.statusCode < 300 && r2.json && r2.json.id)) {
      var e2 = ''
      try {
        e2 = String(r2.json.error.message || '')
      } catch (_) {}
      return out(200, { ok: false, etapa: 'publish', erro: e2, http: r2.statusCode, chave: chave })
    }
    var mid = String(r2.json.id)
    var permalink = ''
    try {
      var r3 = $http.send({
        url:
          G +
          '/' +
          encodeURIComponent(mid) +
          '?fields=permalink&access_token=' +
          encodeURIComponent(token) +
          prova,
        method: 'GET',
        timeout: 20,
      })
      if (r3.statusCode === 200 && r3.json && r3.json.permalink)
        permalink = String(r3.json.permalink)
    } catch (_) {}

    try {
      var col = $app.findCollectionByNameOrId('system_logs')
      var rec = new Record(col)
      rec.set('type', 'sky_pub_ok')
      rec.set('message', 'publicado slot ' + slot + ' chave ' + chave + ' @brfimoveis')
      rec.set(
        'details',
        JSON.stringify({
          n: idx + 1,
          slot: slot,
          chave: chave,
          media_id: mid,
          permalink: permalink,
        }),
      )
      $app.saveNoValidate(rec)
    } catch (_) {}

    return out(200, {
      ok: true,
      agir: true,
      slot: slot,
      n: idx + 1,
      chave: chave,
      media_id: mid,
      permalink: permalink,
    })
  } catch (fatal) {
    return out(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})

// ============================================================================
// STATUS — o que saiu por criativo, os ticks e as falhas
// ============================================================================
routerAdd('GET', '/backend/v1/bia/sky/status', (e) => {
  var q = e.request.url.query()
  if (String(q.get('k') || '') !== 'brf-analista-2026') {
    return e.json(403, { ok: false, erro: 'chave invalida' })
  }
  var okRecs = []
  var falhaRecs = []
  var tickRecs = []
  try {
    okRecs = $app.findRecordsByFilter('system_logs', "type = 'sky_pub_ok'", '-created', 500, 0)
  } catch (_) {}
  try {
    var mais = $app.findRecordsByFilter('system_logs', "type = 'sky_pub_ok'", '-created', 400, 500)
    for (var mi = 0; mi < (mais ? mais.length : 0); mi++) okRecs.push(mais[mi])
  } catch (_) {}
  try {
    falhaRecs = $app.findRecordsByFilter('system_logs', "type = 'sky_pub_falha'", '-created', 30, 0)
  } catch (_) {}
  try {
    tickRecs = $app.findRecordsByFilter('system_logs', "type = 'sky_pub_tick'", '-created', 10, 0)
  } catch (_) {}

  var porPost = {}
  var ultimo = null
  for (var i = 0; i < okRecs.length; i++) {
    var det = {}
    try {
      det = JSON.parse(String(okRecs[i].getString('details') || '{}'))
    } catch (_) {}
    var n = parseInt(String(det.n || 0), 10)
    if (!n) continue
    if (!porPost[n]) porPost[n] = { n: n, vezes: 0, permalink: '', quando: '' }
    porPost[n].vezes++
    if (!porPost[n].permalink && det.permalink) {
      porPost[n].permalink = String(det.permalink)
      porPost[n].quando = String(okRecs[i].getString('created') || '')
    }
  }
  var lista = []
  for (var k in porPost) {
    if (porPost.hasOwnProperty(k)) lista.push(porPost[k])
  }
  lista.sort(function (a, b) {
    return a.n - b.n
  })
  if (okRecs.length) {
    var d0 = {}
    try {
      d0 = JSON.parse(String(okRecs[0].getString('details') || '{}'))
    } catch (_) {}
    ultimo = {
      quando: String(okRecs[0].getString('created') || ''),
      n: d0.n || 0,
      slot: d0.slot || 0,
      permalink: d0.permalink || '',
    }
  }
  var falhas = []
  for (var f = 0; f < falhaRecs.length; f++) {
    var df = {}
    try {
      df = JSON.parse(String(falhaRecs[f].getString('details') || '{}'))
    } catch (_) {}
    falhas.push({
      quando: String(falhaRecs[f].getString('created') || ''),
      n: df.n || 0,
      erro: df.erro || String(falhaRecs[f].getString('message') || ''),
    })
  }
  var ticks = []
  for (var t2 = 0; t2 < tickRecs.length; t2++) {
    ticks.push({
      quando: String(tickRecs[t2].getString('created') || ''),
      msg: String(tickRecs[t2].getString('message') || ''),
    })
  }
  return e.json(200, {
    ok: true,
    conta: 'brfimoveis',
    publicados: okRecs.length,
    falhas: falhaRecs.length,
    total_alvo: 900,
    ultimo: ultimo,
    por_criativo: lista,
    ultimos_ticks: ticks,
    ultimas_falhas: falhas,
    agora: new Date().toISOString(),
  })
})
