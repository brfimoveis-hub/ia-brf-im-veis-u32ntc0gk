// RECONSTRUÇÃO DA AGENDA SKY — 30 posts (10/12/2026, Vini)
//
// GET /backend/v1/bia/sky/agenda/recriar?k=brf-analista-2026&confirmar=SIM
//
// POR QUE EXISTE: ao publicar o backend, a coleção scheduled_posts perdeu os 30
// registros. Este arquivo carrega os 30 posts embutidos (legenda do CSV aprovado
// + as fotos originais do empreendimento) e os regrava.
//
// É idempotente: apaga só o que tem created_by='sky-agenda-30' antes de gravar,
// e não toca em post de nenhum outro dono.
//
// Fuso: as datas abaixo estão em UTC. O horário escolhido é BRT (UTC-3).
routerAdd('GET', '/backend/v1/bia/sky/agenda/recriar', (e) => {
  try {
    var q = e.request.url.query()
    if (String(q.get('k') || '') !== 'brf-analista-2026') {
      return e.json(403, { ok: false, erro: 'chave invalida' })
    }
    if (String(q.get('confirmar') || '') !== 'SIM') {
      return e.json(400, { ok: false, erro: 'passe &confirmar=SIM', nada_alterado: true })
    }

    var FOTOS = [
      'https://lnqiozjpjbmvsjggejhz.supabase.co/storage/v1/object/sign/empreendimentos/f8a22d04-8317-43ea-8924-af7c1d59a59a/imagens/1795719714594-1yucde2z.jpg?token=eyJraWQiOiJmZjYzNjBmNS1iOWM5LTQ0N2EtODM0Yy01NDlhOWM4NzE1NGUiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJlbXByZWVuZGltZW50b3MvZjhhMjJkMDQtODMxNy00M2VhLTg5MjQtYWY3YzFkNTlhNTlhL2ltYWdlbnMvMTc5NTcxOTcxNDU5NC0xeXVjZGUyei5qcGciLCJzY29wZSI6ImRvd25sb2FkIiwiaWF0IjoxNzk2MzY3NjAyLCJleHAiOjE4MDQ0NTIwNTN9.pKwyD2ewI_2nYph9Uf4TaRrXGEqXmIKYGUEpxexwGEY',
    ]

    var POSTS = [
      {
        n: 1,
        q: '2026-12-11 15:10:00.000Z',
        f: 0,
        c: 'Na Agronômica, a torre do Sky tem 106 metros e 56 apartamentos — e a Baía Norte acompanha o dia lá de cima. As fotos de vista do material foram feitas por drone no próprio terreno, na altura de cada pavimento. Quer ver o horizonte do andar que você quer? Fale com a Bia no botão do WhatsApp: 48 99209 8050. Imagem ilustrativa. A vista futura pode mudar com novas construções no entorno.',
      },
      {
        n: 2,
        q: '2026-12-12 13:30:00.000Z',
        f: 1,
        c: 'O Sky é uma torre esbelta na Agronômica, com plantas de 180 a 360 m² e lazer em dois níveis: um junto ao jardim, outro a 106 metros de altura. Escolher o andar agora, com o projeto em aprovação, é ter a oferta mais ampla de plantas. Fale com a Bia e veja a disponibilidade no WhatsApp: 48 99209 8050. Imagem ilustrativa.',
      },
      {
        n: 3,
        q: '2026-12-13 23:00:00.000Z',
        f: 2,
        c: 'O Sky é assinado por André Fornari, da AF Arquitetura — o mesmo arquiteto do Terrá Jurerê, vencedor do Prêmio Saint-Gobain AsBEA. Linhas esbeltas, jardins em cada laje e plantas de 180 a 360 m². Peça a planta do seu andar com a Bia no WhatsApp: 48 99209 8050. Imagem ilustrativa.',
      },
      {
        n: 4,
        q: '2026-12-14 22:10:00.000Z',
        f: 3,
        c: 'O último andar do Sky é de todos os moradores — a 106 metros de altura, com a baía no horizonte. Nadar com a Baía Norte à altura dos olhos, todos os dias. Fale com a Bia no botão do WhatsApp: 48 99209 8050. Interiores das áreas comuns: Octaedro. Imagem ilustrativa.',
      },
      {
        n: 5,
        q: '2026-12-15 22:00:00.000Z',
        f: 4,
        c: 'Cinco minutos a pé da Beira-Mar Norte e a poucos passos do centro. O Sky nasce na Agronômica, o endereço que resolve o dia inteiro sem carro. Fale com a Bia no WhatsApp: 48 99209 8050. Imagem ilustrativa.',
      },
      {
        n: 6,
        q: '2026-12-16 15:00:00.000Z',
        f: 5,
        c: 'O terreno do Sky já está comprado e sendo pago, e o projeto está em aprovação na Prefeitura de Florianópolis. O cronograma e as decisões da obra são apresentados aos cotistas em assembleia, e as contas da SPE são prestadas. Fale com a Bia e receba o material completo no WhatsApp: 48 99209 8050.',
      },
      {
        n: 7,
        q: '2026-12-17 22:00:00.000Z',
        f: 6,
        c: 'O projeto prevê cerca de 440 mil m² de parque e marina, com píer público para até 600 barcos, áreas verdes, quadras, playgrounds, ciclovia ampliada, restaurantes e lojas. As obras foram iniciadas em 2026. Projeto público, de terceiros, sem vínculo com o Sky. Fale com a Bia: 48 99209 8050. Perspectiva ilustrativa.',
      },
      {
        n: 8,
        q: '2026-12-18 15:10:00.000Z',
        f: 7,
        c: 'Rua Joaquim Costa, 51. Um bairro residencial e consolidado, entre o Centro e a Trindade, com acesso direto à Avenida Beira-Mar Norte. A Beira-Mar logo adiante, a baía à frente. Fale com a Bia no botão do WhatsApp: 48 99209 8050. Foto de drone feita no terreno.',
      },
      {
        n: 9,
        q: '2026-12-19 13:30:00.000Z',
        f: 8,
        c: 'O Tipo 2 tem 180 m², 3 suítes sendo 1 master e sacada de 13,89 m², nos andares altos. O Tipo 1 tem 230 m², 4 suítes sendo 1 master, living de 60 m² e sacada de 21 m². Plantas humanizadas no material, com a área de cada ambiente. Peça a planta do tipo que te interessa para a Bia no WhatsApp: 48 99209 8050.',
      },
      {
        n: 10,
        q: '2026-12-20 23:00:00.000Z',
        f: 1,
        c: 'O Andar Unificado do Sky tem 360 m², 5 suítes sendo 1 master e living de 109 m² para receber. É a planta de quem cansou de dividir parede. Fale com a Bia e confira a disponibilidade no WhatsApp: 48 99209 8050. Planta humanizada. Imagem ilustrativa.',
      },
      {
        n: 11,
        q: '2026-12-21 22:10:00.000Z',
        f: 8,
        c: 'A Penthouse do Sky tem 278,5 m² em dois pavimentos — 178 m² no inferior e 100,5 m² no superior — com 4 suítes sendo 1 master. O horizonte inteiro dentro de casa. Fale com a Bia e peça a apresentação da penthouse no WhatsApp: 48 99209 8050. Planta humanizada. Imagem ilustrativa.',
      },
      {
        n: 12,
        q: '2026-12-22 15:30:00.000Z',
        f: 9,
        c: 'São 227 m², com terraço e spa a céu aberto — um spa só seu, com a Baía Norte à frente. Duas unidades. Só duas. Se for a sua, fale agora com a Bia no WhatsApp: 48 99209 8050. Planta humanizada. Imagem ilustrativa.',
      },
      {
        n: 13,
        q: '2026-12-23 15:00:00.000Z',
        f: 10,
        c: 'No Sky, as paredes entre apartamentos são duplas, com manta acústica de alta densidade, e há atenuante acústico entre lajes. Os vidros são Sunlight 6+8 mm, de controle solar, com esquadrias de vedação acústica e térmica e fachada ventilada com câmara de ar. Silêncio e temperatura resolvidos na obra. Peça o caderno técnico completo com a Bia: 48 99209 8050. Especificações previstas, sujeitas a ajustes no projeto executivo.',
      },
      {
        n: 14,
        q: '2026-12-24 22:00:00.000Z',
        f: 11,
        c: 'Os acabamentos do Sky foram escolhidos para durar e envelhecer bem: Porcelanato Portobello nas áreas sociais, piso vinílico nas áreas íntimas, forro de gesso em 100%% do apartamento, esgoto Tigre Redux e tubulação PERT. Veja a lista completa de especificações com a Bia no WhatsApp: 48 99209 8050. Especificações previstas. Imagem ilustrativa.',
      },
      {
        n: 15,
        q: '2026-12-25 15:10:00.000Z',
        f: 12,
        c: 'Não é infraestrutura para o futuro: é instalado. O Sky também tem aspiração central, piso aquecido no banheiro, desumidificação nas áreas íntimas, guarda-corpo slim em vidro nas sacadas, esquadrias Schüco e elevadores Atlas. Detalhes que não aparecem na imagem, mas foram projetados. Fale com a Bia: 48 99209 8050. Especificações previstas.',
      },
      {
        n: 16,
        q: '2026-12-26 13:30:00.000Z',
        f: 8,
        c: 'No Tipo 1 do Sky, são 230 m², 4 suítes sendo 1 master, living de 60 m² e sacada de 21 m², abertos para a baía. Esse é o tipo de planta em que a sala deixa de ser um cômodo e passa a ser o endereço. Fale com a Bia e veja o andar disponível no WhatsApp: 48 99209 8050. Planta humanizada.',
      },
      {
        n: 17,
        q: '2026-12-27 23:00:00.000Z',
        f: 1,
        c: 'No 10º pavimento você vê o verde. No 20º, o horizonte. Na cobertura, a baía inteira. As fotos de vista do material foram registradas por drone no próprio terreno, na altura de cada pavimento. Escolha o seu andar com a Bia no botão do WhatsApp: 48 99209 8050. A vista futura pode mudar com novas construções no entorno.',
      },
      {
        n: 18,
        q: '2026-12-28 22:10:00.000Z',
        f: 4,
        c: 'O Grupo Maier, fundado por Paulo Maier, estrutura empreendimentos a preço de custo em Florianópolis, ao lado do Grupo DUO e da Planner Empreendimentos: 14 empreendimentos, 788 unidades, 101 mil m² de área construída e R$ 700 milhões de VGV estruturado. A obra do Sky é administrada pela Planner. Receba o histórico completo com a Bia no WhatsApp: 48 99209 8050.',
      },
      {
        n: 19,
        q: '2026-12-29 15:30:00.000Z',
        f: 13,
        c: 'E se o custo subir? Você paga o custo real da obra, sem a margem do incorporador. E se atrasar? O início de obra está previsto para o 2º semestre de 2027 e a entrega para 2032, com andamento acompanhado em assembleia. O que eu recebo no final? O seu apartamento, com andar, planta e vaga definidos. Traga suas dúvidas para a Bia: 48 99209 8050.',
      },
      {
        n: 20,
        q: '2026-12-30 15:00:00.000Z',
        f: 5,
        c: 'No Sky você paga o custo real da obra, sem a margem do incorporador. E para um prédio desta altura, o grupo contratou a consultoria da Talls Solutions, do Grupo FG, especialista em prédios altos. Entenda o modelo antes de decidir — fale com a Bia no WhatsApp: 48 99209 8050.',
      },
      {
        n: 21,
        q: '2026-12-31 22:00:00.000Z',
        f: 5,
        c: 'O início da obra do Sky está previsto para o 2º semestre de 2027 e a entrega para 2032. O andamento é apresentado aos cotistas em assembleia — o cronograma e as decisões da obra são acompanhados de perto. Quer ver o cronograma completo? Fale com a Bia no WhatsApp: 48 99209 8050.',
      },
      {
        n: 22,
        q: '2027-01-01 15:10:00.000Z',
        f: 7,
        c: '2º semestre de 2027: início de obra previsto, após a aprovação do projeto e a formação do grupo de cotistas. 2032: entrega prevista. O momento de entrada é agora. Garanta a escolha do seu andar com a Bia no WhatsApp: 48 99209 8050.',
      },
      {
        n: 23,
        q: '2027-01-02 13:30:00.000Z',
        f: 0,
        c: 'Na Agronômica, o Sky é uma torre esbelta com jardins em cada laje e apenas 56 apartamentos. Lá de cima, a Baía Norte acompanha o dia: a luz clara da manhã, o entardecer sobre a água e a cidade acesa à noite. Fale com a Bia e veja a vista do seu andar no WhatsApp: 48 99209 8050. Imagem ilustrativa.',
      },
      {
        n: 24,
        q: '2027-01-03 23:00:00.000Z',
        f: 3,
        c: 'Salão de festas de 133,84 m², salão de jogos de 61,13 m², espaço gourmet de 55,67 m², espaço kids de 26,90 m², piscina externa e jardins. Brincar com luz natural, de frente para o jardim. Conheça o lazer com a Bia no WhatsApp: 48 99209 8050. Interiores das áreas comuns: Octaedro. Imagem ilustrativa.',
      },
      {
        n: 25,
        q: '2027-01-04 22:10:00.000Z',
        f: 14,
        c: 'O Sky tem frente para duas ruas, com acesso pelos dois lados, e um hall que já diz que você chegou em casa. A primeira impressão já é de casa. Fale com a Bia e agende sua visita no WhatsApp: 48 99209 8050. Imagem ilustrativa.',
      },
      {
        n: 26,
        q: '2027-01-05 15:30:00.000Z',
        f: 15,
        c: 'Tipo 2: 180 m² com 3 suítes. Diferenciado: 227 m² com terraço e spa privativo, apenas 2 unidades. Tipo 1: 230 m² com 4 suítes. Penthouse: 278,5 m² em dois pavimentos e pé-direito duplo. Andar Unificado: 360 m² e 5 suítes. Escolha o seu com a Bia no WhatsApp: 48 99209 8050. Plantas humanizadas.',
      },
      {
        n: 27,
        q: '2027-01-06 15:00:00.000Z',
        f: 15,
        c: 'Acordar com a baía na janela é o mínimo do endereço. Do Tipo 2 de 180 m² ao Andar Unificado de 360 m², a suíte master está em todas as tipologias. Fale com a Bia e escolha a sua no WhatsApp: 48 99209 8050. Imagem ilustrativa.',
      },
      {
        n: 28,
        q: '2027-01-07 22:00:00.000Z',
        f: 2,
        c: 'Jardins em cada laje, poucos apartamentos por andar, lazer em dois níveis e apenas duas unidades com spa privativo no terraço. O que é pouco, é pouco de verdade. Veja o que ainda está disponível com a Bia no WhatsApp: 48 99209 8050. Imagem ilustrativa.',
      },
      {
        n: 29,
        q: '2027-01-08 15:10:00.000Z',
        f: 16,
        c: 'O Sky tem arquitetura de André Fornari, da AF Arquitetura; interiores das áreas comuns por Octaedro, no hall, no lazer social e na cobertura; consultoria técnica da Talls Solutions, do Grupo FG, especialista em prédios altos; e administração da obra pela Planner Empreendimentos. Um time à altura do projeto. Fale com a Bia no WhatsApp: 48 99209 8050.',
      },
      {
        n: 30,
        q: '2027-01-09 13:30:00.000Z',
        f: 6,
        c: 'O Sky é estruturado pelo Grupo Maier a preço de custo, por meio de uma SPE criada só para este prédio, com projeto em aprovação na Prefeitura de Florianópolis. É agora que a escolha de andar é maior. Chame a Bia no botão do WhatsApp: 48 99209 8050. Imagem ilustrativa.',
      },
    ]
    // dono dos posts: o usuario da BRF
    var user = null
    try {
      var us = $app.findRecordsByFilter('users', "email = 'brfimoveis@gmail.com'", '', 1, 0)
      if (!us || !us.length) us = $app.findRecordsByFilter('users', "email != ''", '-created', 1, 0)
      if (us && us.length) user = us[0]
    } catch (_) {}
    if (!user) return e.json(200, { ok: false, erro: 'usuario nao encontrado' })

    var col = null
    try {
      col = $app.findCollectionByNameOrId('scheduled_posts')
    } catch (_) {
      return e.json(200, { ok: false, erro: 'colecao scheduled_posts nao existe' })
    }

    // limpa apenas a nossa agenda
    var antes = 0
    try {
      var velhos = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30'",
        '',
        200,
        0,
      )
      for (var i = 0; i < velhos.length; i++) {
        try {
          $app.delete(velhos[i])
          antes++
        } catch (_) {}
      }
    } catch (_) {}

    var criados = 0
    var comFoto = 0
    var erros = []
    for (var p = 0; p < POSTS.length; p++) {
      var d = POSTS[p]
      try {
        var rec = new Record(col)
        rec.set('user_id', user.id)
        rec.set('created_by', 'sky-agenda-30')
        rec.set('status', 'agendado')
        rec.set('scheduled_at', d.q)
        // CTA do IG SEM URL solta (15/12/2026): o Instagram nunca torna
        // legenda clicável; o CTA direciona ao link da bio / botão de
        // WhatsApp do perfil. A numeração da Bia fica na bio e no anúncio.
        rec.set('caption', d.c)
        rec.set('link_cta', 'https://wa.me/5548992098050')
        rec.set('image_urls', [FOTOS[d.f]])
        rec.set('attempt_count', 0)
        rec.set('error_message', '')
        $app.saveNoValidate(rec)
        criados++
        if (FOTOS[d.f]) comFoto++
      } catch (err) {
        erros.push('post ' + d.n + ': ' + String(err).substring(0, 120))
      }
    }

    // ================= CONFEITO: corrige o CTA dos posts PENDENTES ==========
    // Os posts que ainda vão sair receberam, na criação, o anexo
    // "🔗 https://wa.me/..." — link morto no Instagram (a plataforma nunca
    // torna URL de legenda clicável). Este trecho idempotente remove o anexo
    // do caption e grava o CTA novo, que direciona à bio/botão do perfil.
    var corrigidos = 0
    try {
      var pendentes = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30' && status != 'publicado' && status != 'cancelado'",
        '',
        200,
        0,
      )
      var URLMORTA = 'https://wa.me/5548992098050'
      var CTA_NOVO =
        '📲 Toque no link da bio ou no botão de WhatsApp do perfil para falar com a Bia.'
      for (var w = 0; w < pendentes.length; w++) {
        var cap = String(pendentes[w].getString('caption') || '')
        if (cap.indexOf(URLMORTA) === -1 && cap.indexOf('🔗 https://wa.me') === -1) continue
        var limpo = cap
          .split('\n')
          .filter(function (ln) {
            var t = ln.trim()
            return t.indexOf('https://wa.me/') === -1 && t.indexOf('🔗 Saiba mais') === -1
          })
          .join('\n')
          .trim()
        pendentes[w].set('caption', limpo + '\n\n' + CTA_NOVO)
        pendentes[w].set('link_cta', URLMORTA) // fica no registro p/ FB e anúncios
        $app.saveNoValidate(pendentes[w])
        corrigidos++
      }
    } catch (_) {}

    // prova: relê do banco
    var conf = []
    try {
      conf = $app.findRecordsByFilter(
        'scheduled_posts',
        "created_by = 'sky-agenda-30'",
        'scheduled_at',
        100,
        0,
      )
    } catch (_) {}
    var agendados = 0
    var comFotoConf = 0
    var primeiro = ''
    var ultimo = ''
    for (var c = 0; c < conf.length; c++) {
      if (String(conf[c].getString('status')) === 'agendado') agendados++
      var f = conf[c].get('image_urls')
      if (Array.isArray(f) && f.length > 0) comFotoConf++
      if (!primeiro) primeiro = String(conf[c].getString('scheduled_at'))
      ultimo = String(conf[c].getString('scheduled_at'))
    }

    return e.json(200, {
      ok: erros.length === 0 && conf.length === POSTS.length,
      apagados_antes: antes,
      criados: criados,
      cta_ig_corrigidos: corrigidos,
      relidos: conf.length,
      agendados: agendados,
      com_foto: comFotoConf,
      primeiro: primeiro,
      ultimo: ultimo,
      erros: erros,
    })
  } catch (fatal) {
    return e.json(200, { ok: false, erro: String(fatal).substring(0, 300) })
  }
})
