// ===========================================================================
// IMPORTAÇÃO DA TABELA DE VENDAS DO SKY na base de conhecimento da Bia
// (ai_knowledge_files) — "Tabela de Vendas - 01.12.26-06826.pdf".
// ---------------------------------------------------------------------------
// O QUE FAZ (idempotente, no-op em banco vazio):
//   1. Procura o registro do SKY (enterprise='SKY' && name contém 'Tabela' e
//      '01.12.26'). Se já existe, NADA a fazer (idempotência).
//   2. Busca o imóvel SKY na coleção properties (code/title contendo 'SKY',
//      prioridade LM347) e usa o property_id dele. Se não existir, cria o
//      registro com property_id vazio e registra isso no log.
//   3. Cria o registro com extracted_text = TEXTO EXTRAÍDO DO PDF (aportes
//      R$ 850 mil a R$ 1,38 mi, parcelas em CUB, status RESERVADA/EM CONTRATO),
//      name/enterprise próprios do SKY, is_active=true, mime_type text/plain,
//      user_id g5jto8bhulw01bz (dono).
//   4. Grava o arquivo físico (.txt com o mesmo texto) no filesystem, como
//      obrigatório no schema — mesmo padrão do hook bia_bairros_dossie.js.
//   5. Log de auditoria em system_logs type='bia_sky_tabela_import'.
// NÃO TOCA em nenhum outro registro: os do Vistage (property_id 4ccqbm5dmc2d21f)
// permanecem intactos, byte a byte. SKY e Vistage são lançamentos diferentes.
// ===========================================================================
migrate(
  (app) => {
    var TABLE_TEXT = [
      'TABELA DE CUSTO/RESERVA SKY',
      'Documento: Tabela de Vendas - 01.12.26-06826.pdf (vigência 01/12/2026)',
      'Empreendimento: SKY — Agronômica, Florianópolis - SC (vista Baía Norte, 56 apartamentos em 33 andares, 2 por andar). Realização: Planner.',
      'Aportes iniciais (em até 8x) de R$ 850.000,00 a R$ 1.380.000,00 nas unidades padrão (tipo 04 e 03 suítes); loja a partir de R$ 150.000,00 e cobertura dupla (3101/3102) R$ 2.200.000,00.',
      'Condicionante de pagamento: APORTE INICIAL em até 8X + PARCELA EM CUB (mensal 57x) + REFORÇO EM CUB (semestral 9x). Parcelas e reforços reajustados mensalmente pelo CUB/SC (CUB Outubro/2026 = R$ 3.171,96).',
      '',
      'Legenda de STATUS: (vazio) = disponível; RESERVADA = reservada; EM CONTRATO = em contrato (proposta em andamento). REGRA: nunca oferecer nem cotar como disponível unidade RESERVADA ou EM CONTRATO.',
      '',
      'CUSTO TOTAL contempla aquisição do terreno, estruturação do projeto e empreendimento, desenvolvimento imobiliário, gestão do grupo e administração de obra (rateado entre cotistas). Custos e áreas são estimados (estudo de viabilidade) e podem sofrer ajustes após o projeto arquitetônico.',
      '',
      'TABELA DE CUSTO/RESERVA SKY (unidades):',
      'COTA | ÁREA PRIV. TOTAL (m2) | TIPO | Vaga | R$/m2 | CUSTO TOTAL | APORTE INICIAL em até 8X | PARCELA EM CUB | PARCELA MENSAL (57x) | REFORÇO EM CUB | REFORÇO SEMESTRAL (9x) | STATUS',
      'LOJA 01 | 148,00 | LOJA | -- | R$ 5.000,00 | R$ 740.000,00 | R$ 150.000,00 | 2,00005 | R$ 6.344,09 | 8,00021 | R$ 25.376,34 | DISPONÍVEL',
      '401 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.174,33 | R$ 3.260.096,64 | R$ 850.000,00 | 8,17003 | R$ 25.915,02 | 32,68013 | R$ 103.660,07 | DISPONÍVEL',
      '402 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.174,33 | R$ 3.260.096,64 | R$ 850.000,00 | 8,17003 | R$ 25.915,02 | 32,68013 | R$ 103.660,07 | DISPONÍVEL',
      '501 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.376,42 | R$ 3.306.576,44 | R$ 880.000,00 | 8,22590 | R$ 26.092,22 | 32,90359 | R$ 104.368,88 | DISPONÍVEL',
      '502 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.376,42 | R$ 3.306.576,44 | R$ 880.000,00 | 8,22590 | R$ 26.092,22 | 32,90359 | R$ 104.368,88 | DISPONÍVEL',
      '601 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.578,51 | R$ 3.353.056,23 | R$ 910.000,00 | 8,28176 | R$ 26.269,42 | 33,12705 | R$ 105.077,69 | DISPONÍVEL',
      '602 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.578,51 | R$ 3.353.056,23 | R$ 910.000,00 | 8,28176 | R$ 26.269,42 | 33,12705 | R$ 105.077,69 | DISPONÍVEL',
      '701 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.780,59 | R$ 3.399.536,03 | R$ 940.000,00 | 8,33763 | R$ 26.446,62 | 33,35051 | R$ 105.786,50 | DISPONÍVEL',
      '702 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.780,59 | R$ 3.399.536,03 | R$ 940.000,00 | 8,33763 | R$ 26.446,62 | 33,35051 | R$ 105.786,50 | DISPONÍVEL',
      '801 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.982,68 | R$ 3.446.015,83 | R$ 970.000,00 | 8,39349 | R$ 26.623,83 | 33,57397 | R$ 106.495,30 | DISPONÍVEL',
      '802 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 14.982,68 | R$ 3.446.015,83 | R$ 970.000,00 | 8,39349 | R$ 26.623,83 | 33,57397 | R$ 106.495,30 | DISPONÍVEL',
      '901 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.184,76 | R$ 3.492.495,62 | R$ 1.000.000,00 | 8,44936 | R$ 26.801,03 | 33,79744 | R$ 107.204,11 | DISPONÍVEL',
      '902 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.184,76 | R$ 3.492.495,62 | R$ 1.000.000,00 | 8,44936 | R$ 26.801,03 | 33,79744 | R$ 107.204,11 | DISPONÍVEL',
      '1001 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.386,85 | R$ 3.538.975,42 | R$ 1.030.000,00 | 8,50522 | R$ 26.978,23 | 34,02090 | R$ 107.912,92 | DISPONÍVEL',
      '1002 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.386,85 | R$ 3.538.975,42 | R$ 1.030.000,00 | 8,50522 | R$ 26.978,23 | 34,02090 | R$ 107.912,92 | DISPONÍVEL',
      '1101 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.588,94 | R$ 3.585.455,21 | R$ 1.060.000,00 | 8,56109 | R$ 27.155,43 | 34,24436 | R$ 108.621,73 | DISPONÍVEL',
      '1102 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.588,94 | R$ 3.585.455,21 | R$ 1.060.000,00 | 8,56109 | R$ 27.155,43 | 34,24436 | R$ 108.621,73 | DISPONÍVEL',
      '1201 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.791,02 | R$ 3.631.935,01 | R$ 1.090.000,00 | 8,61695 | R$ 27.332,63 | 34,46782 | R$ 109.330,54 | DISPONÍVEL',
      '1202 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.791,02 | R$ 3.631.935,01 | R$ 1.090.000,00 | 8,61695 | R$ 27.332,63 | 34,46782 | R$ 109.330,54 | DISPONÍVEL',
      '1301 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.993,11 | R$ 3.678.414,80 | R$ 1.120.000,00 | 8,67282 | R$ 27.509,84 | 34,69128 | R$ 110.039,35 | DISPONÍVEL',
      '1302 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 15.993,11 | R$ 3.678.414,80 | R$ 1.120.000,00 | 8,67282 | R$ 27.509,84 | 34,69128 | R$ 110.039,35 | DISPONÍVEL',
      '1401 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 16.195,19 | R$ 3.724.894,60 | R$ 1.150.000,00 | 8,72868 | R$ 27.687,04 | 34,91474 | R$ 110.748,15 | DISPONÍVEL',
      '1402 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 16.195,19 | R$ 3.724.894,60 | R$ 1.150.000,00 | 8,72868 | R$ 27.687,04 | 34,91474 | R$ 110.748,15 | DISPONÍVEL',
      '1501 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 16.397,28 | R$ 3.771.374,40 | R$ 1.180.000,00 | 8,78455 | R$ 27.864,24 | 35,13820 | R$ 111.456,96 | RESERVADA',
      '1502 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 16.397,28 | R$ 3.771.374,40 | R$ 1.180.000,00 | 8,78455 | R$ 27.864,24 | 35,13820 | R$ 111.456,96 | DISPONÍVEL',
      '1601 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 16.599,37 | R$ 3.817.854,19 | R$ 1.210.000,00 | 8,84042 | R$ 28.041,44 | 35,36166 | R$ 112.165,77 | DISPONÍVEL',
      '1602 | 230,00 | 04 SUÍTES | 01 Dupla | R$ 16.599,37 | R$ 3.817.854,19 | R$ 1.210.000,00 | 8,84042 | R$ 28.041,44 | 35,36166 | R$ 112.165,77 | DISPONÍVEL',
      '1701 | 200,05 | 03 SUÍTES | 01 Dupla | R$ 17.033,96 | R$ 3.407.643,65 | R$ 1.240.000,00 | 7,34814 | R$ 23.308,00 | 29,39255 | R$ 93.231,98 | DISPONÍVEL',
      '1702 | 200,05 | 03 SUÍTES | 01 Dupla | R$ 17.033,96 | R$ 3.407.643,65 | R$ 1.240.000,00 | 7,34814 | R$ 23.308,00 | 29,39255 | R$ 93.231,98 | DISPONÍVEL',
      '1801 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 17.236,05 | R$ 3.102.488,25 | R$ 1.020.000,00 | 7,05947 | R$ 22.392,35 | 28,23787 | R$ 89.569,39 | DISPONÍVEL',
      '1802 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 17.236,05 | R$ 3.102.488,25 | R$ 1.020.000,00 | 7,05947 | R$ 22.392,35 | 28,23787 | R$ 89.569,39 | DISPONÍVEL',
      '1901 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 17.438,13 | R$ 3.138.863,74 | R$ 1.050.000,00 | 7,08108 | R$ 22.460,90 | 28,32432 | R$ 89.843,60 | DISPONÍVEL',
      '1902 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 17.438,13 | R$ 3.138.863,74 | R$ 1.050.000,00 | 7,08108 | R$ 22.460,90 | 28,32432 | R$ 89.843,60 | DISPONÍVEL',
      '2001 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 17.640,22 | R$ 3.175.239,23 | R$ 1.080.000,00 | 7,10269 | R$ 22.529,45 | 28,41077 | R$ 90.117,82 | DISPONÍVEL',
      '2002 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 17.640,22 | R$ 3.175.239,23 | R$ 1.080.000,00 | 7,10269 | R$ 22.529,45 | 28,41077 | R$ 90.117,82 | EM CONTRATO',
      '2101 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 17.842,30 | R$ 3.211.614,72 | R$ 1.110.000,00 | 7,12430 | R$ 22.598,01 | 28,49722 | R$ 90.392,03 | DISPONÍVEL',
      '2102 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 17.842,30 | R$ 3.211.614,72 | R$ 1.110.000,00 | 7,12430 | R$ 22.598,01 | 28,49722 | R$ 90.392,03 | DISPONÍVEL',
      '2201 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.044,39 | R$ 3.247.990,22 | R$ 1.140.000,00 | 7,14592 | R$ 22.666,56 | 28,58367 | R$ 90.666,25 | DISPONÍVEL',
      '2202 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.044,39 | R$ 3.247.990,22 | R$ 1.140.000,00 | 7,14592 | R$ 22.666,56 | 28,58367 | R$ 90.666,25 | DISPONÍVEL',
      '2301 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.246,48 | R$ 3.284.365,71 | R$ 1.170.000,00 | 7,16753 | R$ 22.735,12 | 28,67012 | R$ 90.940,46 | DISPONÍVEL',
      '2302 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.246,48 | R$ 3.284.365,71 | R$ 1.170.000,00 | 7,16753 | R$ 22.735,12 | 28,67012 | R$ 90.940,46 | DISPONÍVEL',
      '2401 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.448,56 | R$ 3.320.741,20 | R$ 1.200.000,00 | 7,18914 | R$ 22.803,67 | 28,75657 | R$ 91.214,68 | DISPONÍVEL',
      '2402 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.448,56 | R$ 3.320.741,20 | R$ 1.200.000,00 | 7,18914 | R$ 22.803,67 | 28,75657 | R$ 91.214,68 | DISPONÍVEL',
      '2501 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.650,65 | R$ 3.357.116,69 | R$ 1.230.000,00 | 7,21075 | R$ 22.872,22 | 28,84302 | R$ 91.488,89 | DISPONÍVEL',
      '2502 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.650,65 | R$ 3.357.116,69 | R$ 1.230.000,00 | 7,21075 | R$ 22.872,22 | 28,84302 | R$ 91.488,89 | DISPONÍVEL',
      '2601 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.852,73 | R$ 3.393.492,18 | R$ 1.260.000,00 | 7,23237 | R$ 22.940,78 | 28,92946 | R$ 91.763,10 | DISPONÍVEL',
      '2602 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 18.852,73 | R$ 3.393.492,18 | R$ 1.260.000,00 | 7,23237 | R$ 22.940,78 | 28,92946 | R$ 91.763,10 | DISPONÍVEL',
      '2701 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 19.054,82 | R$ 3.429.867,68 | R$ 1.290.000,00 | 7,25398 | R$ 23.009,33 | 29,01591 | R$ 92.037,32 | DISPONÍVEL',
      '2702 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 19.054,82 | R$ 3.429.867,68 | R$ 1.290.000,00 | 7,25398 | R$ 23.009,33 | 29,01591 | R$ 92.037,32 | DISPONÍVEL',
      '2801 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 19.256,91 | R$ 3.466.243,17 | R$ 1.320.000,00 | 7,27559 | R$ 23.077,88 | 29,10236 | R$ 92.311,53 | RESERVADA',
      '2802 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 19.256,91 | R$ 3.466.243,17 | R$ 1.320.000,00 | 7,27559 | R$ 23.077,88 | 29,10236 | R$ 92.311,53 | DISPONÍVEL',
      '2901 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 19.458,99 | R$ 3.502.618,66 | R$ 1.350.000,00 | 7,29720 | R$ 23.146,44 | 29,18881 | R$ 92.585,75 | DISPONÍVEL',
      '2902 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 19.458,99 | R$ 3.502.618,66 | R$ 1.350.000,00 | 7,29720 | R$ 23.146,44 | 29,18881 | R$ 92.585,75 | DISPONÍVEL',
      '3001 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 19.661,08 | R$ 3.538.994,15 | R$ 1.380.000,00 | 7,31882 | R$ 23.214,99 | 29,27526 | R$ 92.859,96 | DISPONÍVEL',
      '3002 | 180,00 | 03 SUÍTES | 01 Dupla | R$ 19.661,08 | R$ 3.538.994,15 | R$ 1.380.000,00 | 7,31882 | R$ 23.214,99 | 29,27526 | R$ 92.859,96 | DISPONÍVEL',
      '3101 | 278,50 | 04 SUÍTES (cobertura) | 02 Duplas | R$ 19.863,16 | R$ 5.531.891,37 | R$ 2.200.000,00 | 11,29484 | R$ 35.826,79 | 45,17937 | R$ 143.307,16 | DISPONÍVEL',
      '3102 | 278,50 | 04 SUÍTES (cobertura) | 02 Duplas | R$ 19.863,16 | R$ 5.531.891,37 | R$ 2.200.000,00 | 11,29484 | R$ 35.826,79 | 45,17937 | R$ 143.307,16 | EM CONTRATO',
      '* Custos e áreas das unidades são estimados de acordo com estudo de viabilidade e poderão sofrer ajustes após confecção do projeto arquitetônico.',
      '* O valor das mensalidades e reforços sofrerão reajustes mensais pelo índice do CUB/SC; o valor da tabela refere-se ao CUB médio residencial (CUB OUTUBRO/2026 = R$ 3.171,96).',
      '* O Custo Total contempla aquisição do terreno, estruturação do projeto e empreendimento, desenvolvimento imobiliário, gestão do grupo e administração de obra, rateado entre os cotistas proporcionalmente à sua participação societária.',
    ].join('\n')

    var NAME = 'Tabela de Vendas SKY - 01.12.26 (06826)'
    var ENTERPRISE = 'SKY'
    var SKY_PROP_ID = 'jzf6ahtwcfr2we7' // properties LM347 — SKY Agronômica (confirmado no banco)
    var OWNER_ID = 'g5jto8bhulw01bz'

    // ------------------------------------------------------------------
    // IDEMPOTÊNCIA: registro do SKY já existe? nada a fazer.
    // ------------------------------------------------------------------
    var existente = null
    try {
      var achados = app.findRecordsByFilter(
        'ai_knowledge_files',
        "enterprise = 'SKY' && name ~ 'Tabela'",
        '-created',
        1,
        0,
      )
      if (achados && achados.length > 0) existente = achados[0]
    } catch (_) {
      existente = null
    }
    if (existente) {
      console.log(
        '[MIGRATION_SKY] Registro SKY já existe (' + existente.id + ') — idempotente, nada a fazer',
      )
      return
    }

    // ------------------------------------------------------------------
    // 1. LOCALIZAR O IMÓVEL SKY (nunca o da Vistage)
    // ------------------------------------------------------------------
    var propId = ''
    try {
      var sky = app.findRecordsByFilter(
        'properties',
        "code = 'LM347' || title ~ 'SKY'",
        '-created',
        10,
        0,
      )
      for (var i = 0; i < sky.length; i++) {
        var code = ''
        try {
          code = String(sky[i].getString('code') || '')
        } catch (_) {
          code = ''
        }
        if (code === 'LM347') {
          propId = sky[i].id
          break
        }
      }
      if (!propId && sky.length > 0) propId = sky[0].id
    } catch (eProp) {
      console.warn('[MIGRATION_SKY] falha ao buscar imóvel SKY: ' + eProp.message)
    }
    if (propId === SKY_PROP_ID) {
      console.log('[MIGRATION_SKY] imóvel SKY confirmado: ' + propId + ' (LM347)')
    } else if (propId) {
      console.log('[MIGRATION_SKY] imóvel SKY encontrado (fallback): ' + propId)
    } else {
      console.log('[MIGRATION_SKY] NENHUM imóvel SKY — registro será criado com property_id vazio')
    }

    // ------------------------------------------------------------------
    // 2. CRIAR O REGISTRO + GRAVAR O ARQUIVO FÍSICO
    // ------------------------------------------------------------------
    var col = app.findCollectionByNameOrId('ai_knowledge_files')
    var rec = new Record(col)
    rec.set('user_id', OWNER_ID)
    rec.set('name', NAME)
    rec.set('enterprise', ENTERPRISE)
    rec.set('extracted_text', TABLE_TEXT)
    rec.set(
      'summary',
      'Tabela de custo/reserva do SKY (01/12/2026): aportes de R$ 850 mil a R$ 1,38 mi (loja R$ 150 mil, cobertura R$ 2,2 mi), parcelas e reforços em CUB/SC (Out/2026 = R$ 3.171,96), status por unidade (RESERVADA 1501/2801, EM CONTRATO 2002/3102).',
    )
    rec.set('mime_type', 'text/plain')
    rec.set('is_active', true)
    if (propId) rec.set('property_id', propId)

    var fname = 'tabela_sky_01_12_26_' + $security.randomString(8) + '.txt'
    var fsOk = false
    try {
      var fsys = app.newFilesystem()
      try {
        fsys.upload(new TextEncoder().encode(TABLE_TEXT), 'pbc_2708644826/' + rec.id + '/' + fname)
      } finally {
        fsys.close()
      }
      rec.set('file', fname)
      rec.set('file_size', TABLE_TEXT.length)
      fsOk = true
    } catch (fsErr) {
      console.warn('[MIGRATION_SKY] falha ao gravar arquivo físico: ' + fsErr.message)
    }

    app.saveNoValidate(rec)
    console.log(
      '[MIGRATION_SKY] registro criado: ' +
        rec.id +
        ' | property_id=' +
        propId +
        ' | arquivo=' +
        (fsOk ? fname : 'NAO'),
    )

    // ------------------------------------------------------------------
    // 3. AUDITORIA
    // ------------------------------------------------------------------
    try {
      var logsCol = app.findCollectionByNameOrId('system_logs')
      var lg = new Record(logsCol)
      lg.set('type', 'bia_sky_tabela_import')
      lg.set(
        'message',
        'Tabela de Vendas SKY 01.12.26 importada na base de conhecimento: registro ' +
          rec.id +
          ', property_id ' +
          propId +
          ', ' +
          TABLE_TEXT.length +
          ' chars, arquivo ' +
          (fsOk ? 'gravado' : 'não gravado') +
          '. Vistage intocado.',
      )
      app.saveNoValidate(lg)
    } catch (_) {}
  },
  (app) => {},
)
