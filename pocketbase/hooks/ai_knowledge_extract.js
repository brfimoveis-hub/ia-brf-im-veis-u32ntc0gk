/// <reference path="../pb_data/types.d.ts" />

/**
 * Hook para extração automática de texto em arquivos de conhecimento da IA,
 * auto-classificação de empreendimento e desativação automática de tabelas antigas.
 * Nota: Toda lógica fica inline dentro do callback para evitar problemas de escopo no Goja/PocketBase.
 */

onRecordAfterCreateSuccess((e) => {
  try {
    const record = e.record
    if (!record) return e.next()
    const fileName = record.getString('file')
    if (!fileName) return e.next()

    let extractedMarkdown = ''
    const originalName = record.getString('name') || fileName
    const lowerName = originalName.toLowerCase()

    const fileSize = record.getInt('file_size') || 0
    const isTrashFile = fileSize === 0
    const MAX_PDF_EXTRACT_BYTES = 25 * 1024 * 1024 // 25 MB: PDFs maiores ou books de renders pesados pulam extração para evitar OOM

    // 1. Tentar extração via $documents.toMarkdown para documentos estruturados
    const isDocument =
      lowerName.endsWith('.pdf') ||
      lowerName.endsWith('.docx') ||
      lowerName.endsWith('.doc') ||
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.pptx')

    if (isDocument) {
      // Regra de segurança: se for PDF > 25 MB, pula a extração pesada direto para não estourar memória do servidor
      const isHeavyPdf = lowerName.endsWith('.pdf') && fileSize > MAX_PDF_EXTRACT_BYTES

      if (isHeavyPdf) {
        console.log(
          '[AI_KNOWLEDGE_FILES] Arquivo PDF pesado detectado (' +
            (fileSize / (1024 * 1024)).toFixed(1) +
            ' MB). Pulando $documents.toMarkdown para preservar memória e integridade do upload: ' +
            originalName,
        )
        extractedMarkdown =
          '[Book PDF de apresentação visual — arquivo pesado com alta resolução de renders: ' +
          originalName +
          ']'
      } else {
        try {
          const docResult = $documents.toMarkdown({
            record: record,
            field: 'file',
          })
          if (docResult && docResult.markdown && docResult.markdown.trim()) {
            extractedMarkdown = docResult.markdown.trim()
          }
        } catch (docErr) {
          console.warn(
            '[AI_KNOWLEDGE_FILES] $documents.toMarkdown failed (não-bloqueante): ' + String(docErr),
          )
        }

        // Se for PDF e a extração retornou vazia ou falhou (ex: PDF escaneado ou composto apenas por imagens/renders)
        if (!extractedMarkdown && lowerName.endsWith('.pdf')) {
          extractedMarkdown =
            '[PDF visual, sem texto extraível] — Material/Book visual de apresentação: ' +
            originalName
        }
      }
    }

    // 2. Se for arquivo de texto puro (.txt, .md, .csv, .json)
    const isPlainText =
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.json')

    if (!extractedMarkdown && isPlainText) {
      try {
        const pbUrl = $os.getenv('PB_INSTANCE_URL') || 'http://127.0.0.1:8090'
        const fileUrl =
          pbUrl + '/api/files/' + record.collectionId + '/' + record.id + '/' + fileName
        const fileRes = $http.send({ url: fileUrl, method: 'GET', timeout: 10 })
        if (fileRes && fileRes.statusCode === 200 && fileRes.body) {
          extractedMarkdown = String.fromCharCode.apply(null, fileRes.body)
        }
      } catch (txtErr) {
        console.warn('[AI_KNOWLEDGE_FILES] Text fetch error: ' + String(txtErr))
      }
    }

    // 2b. HTML (.html/.htm): lê o arquivo e extrai o texto real da página.
    // Sem este ramo, landings/artifacts HTML ficam com extracted_text vazio e
    // qualquer busca RAG sobre eles volta vazia (fallback "consultando TOC").
    // ATENÇÃO (scoping JSVM): as funções vêm DEFINIDAS AQUI DENTRO do callback —
    // declarações top-level não são visíveis dentro de callbacks no Goja.
    /**
     * bytes -> string UTF-8. String.fromCharCode por byte embola acentos
     * ("Agronômica" viraria "AgronÃ´mica") e estragaria o casamento no RAG.
     */
    function kbUtf8Decode(bytes) {
      let out = ''
      let i = 0
      while (i < bytes.length) {
        const b = bytes[i]
        if (b < 0x80) {
          out += String.fromCharCode(b)
          i += 1
        } else if (b >> 5 === 0x6) {
          out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f))
          i += 2
        } else if (b >> 4 === 0xe) {
          out += String.fromCharCode(
            ((b & 0xf) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f),
          )
          i += 3
        } else {
          out += String.fromCharCode(
            ((b & 0x7) << 18) |
              ((bytes[i + 1] & 0x3f) << 12) |
              ((bytes[i + 2] & 0x3f) << 6) |
              (bytes[i + 3] & 0x3f),
          )
          i += 4
        }
      }
      return out
    }

    /**
     * HTML -> texto puro do corpo. Landings salvas como artifact trazem milhares
     * de linhas de CSS/JS do shell (<head>/<style>/<script>) ANTES do conteúdo;
     * sem o strip, o RAG indexa CSS/JS e a busca volta vazia. Mantém o texto real
     * do body, uma linha por bloco, pronto para chunking/RAG.
     */
    function kbHtmlToText(raw) {
      let html = String(raw || '')
      html = html.replace(/<head[\s\S]*?<\/head\s*>/gi, ' ')
      html = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1\s*>/gi, ' ')
      html = html.replace(/<!--[\s\S]*?-->/g, ' ')
      html = html.replace(
        /<\/(p|div|section|article|header|footer|main|nav|h[1-6]|li|tr|table|ul|ol|blockquote|figcaption|button|label|select|option|form)\s*>/gi,
        '\n',
      )
      html = html.replace(/<br\s*\/?>/gi, '\n')
      html = html.replace(/<[^>]+>/g, ' ')
      html = html
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
      html = html
        .split('\n')
        .map(function (l) {
          return l.replace(/\s+/g, ' ').trim()
        })
        .filter(Boolean)
        .join('\n')
      return html.trim()
    }

    const isHtml = lowerName.endsWith('.html') || lowerName.endsWith('.htm')
    if (!extractedMarkdown && isHtml) {
      try {
        const pbUrlH = $os.getenv('PB_INSTANCE_URL') || 'http://127.0.0.1:8090'
        const fileUrlH =
          pbUrlH + '/api/files/' + record.collectionId + '/' + record.id + '/' + fileName
        const fileResH = $http.send({ url: fileUrlH, method: 'GET', timeout: 15 })
        if (fileResH && fileResH.statusCode === 200 && fileResH.body) {
          const textH = kbHtmlToText(kbUtf8Decode(fileResH.body))
          if (textH) {
            extractedMarkdown = textH
            console.log(
              '[AI_KNOWLEDGE_FILES] HTML extraído: ' + originalName + ' len=' + textH.length,
            )
          }
        }
      } catch (htmlErr) {
        console.warn('[AI_KNOWLEDGE_FILES] HTML extract error (não-bloqueante): ' + String(htmlErr))
      }
    }

    // 3. Se for imagem (.png, .jpg, .jpeg, .webp)
    const isImage =
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.webp')

    if (!extractedMarkdown && isImage) {
      extractedMarkdown =
        '[Material visual/imagem anexado à base de conhecimento: ' + originalName + ']'
    }

    // 4. Identificar Imóvel (property_id) e Empreendimento (Auto-classificação compatível com Goja)
    let detectedPropertyId = (record.getString('property_id') || '').trim()
    let detectedEnterprise = (record.getString('enterprise') || '').trim()
    const nameInspection = (originalName || '').toLowerCase()
    const textInspection = (extractedMarkdown || '').substring(0, 5000).toLowerCase()
    const combinedInspection = (nameInspection + ' ' + textInspection).toLowerCase()

    // Se property_id ainda não foi atribuído, buscar entre os imóveis ativos do catálogo
    if (!detectedPropertyId) {
      try {
        const activeProperties = $app.findRecordsByFilter(
          'properties',
          'is_active = true',
          'code',
          200,
          0,
        )
        if (activeProperties && activeProperties.length > 0) {
          // Passo 1: busca por correspondência EXATA de código no NOME DO ARQUIVO ou no TÍTULO/HEADER do documento.
          // NUNCA buscar códigos genéricos em texto corrido (para evitar vincular Vistage a LM342 por mera citação).
          let codeMatches = []
          for (var pi = 0; pi < activeProperties.length; pi++) {
            const propRec = activeProperties[pi]
            const rawCode = (propRec.getString('code') || '').toLowerCase().trim()
            if (!rawCode || rawCode.length < 3) continue

            // Regex com limite de fronteira de palavra / delimitador para evitar correspondências parciais
            const escapedCode = rawCode.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&')
            const codePattern = new RegExp('(?:^|[^a-z0-9])' + escapedCode + '(?:[^a-z0-9]|$)', 'i')

            // Dá peso máximo se o código estiver no NOME DO ARQUIVO
            if (codePattern.test(nameInspection)) {
              codeMatches.push({ prop: propRec, priority: 1, code: rawCode })
            } else if (codePattern.test(textInspection.substring(0, 600))) {
              // Ou se o código estiver nos primeiros 600 caracteres (cabeçalho/título do documento)
              codeMatches.push({ prop: propRec, priority: 2, code: rawCode })
            }
          }

          if (codeMatches.length === 1) {
            detectedPropertyId = codeMatches[0].prop.id
            if (!detectedEnterprise) {
              detectedEnterprise =
                codeMatches[0].prop.getString('title') || codeMatches[0].prop.getString('code')
            }
            console.log(
              '[AI_KNOWLEDGE_FILES] vínculo: doc "' +
                originalName +
                '" → property ' +
                codeMatches[0].prop.getString('code') +
                ' (' +
                codeMatches[0].prop.id +
                ') por código exato.',
            )
          } else if (codeMatches.length > 1) {
            console.warn(
              '[AI_KNOWLEDGE_FILES] sem vínculo por ambiguidade: múltiplos códigos corresponderam no doc "' +
                originalName +
                '".',
            )
          }

          // Passo 2: se ainda não achou por código exato, buscar por correspondência CLARA de nome do empreendimento
          if (!detectedPropertyId) {
            const enterpriseDictionary = [
              { term: 'vistage', code: 'VISTAGE', defaultName: 'Vistage Residence' },
              { term: 'viva balneário', code: 'LM342', defaultName: 'Viva Balneário Estreito' },
              { term: 'viva balneario', code: 'LM342', defaultName: 'Viva Balneário Estreito' },
              { term: 'villa dos açores', code: 'LM280', defaultName: 'Villa dos Açores' },
              { term: 'villa dos acores', code: 'LM280', defaultName: 'Villa dos Açores' },
              { term: 'viva trindade', code: 'LM328', defaultName: 'Viva Trindade' },
              { term: 'oceanic', code: 'LM265', defaultName: 'Oceanic Residence' },
              { term: 'allure', code: '', defaultName: 'Allure Home' },
              { term: 'areias', code: 'LM295', defaultName: 'Residencial Areias' },
              { term: 'neo continente', code: '', defaultName: 'Neo Continente' },
              { term: 'colinas de são pedro', code: '', defaultName: 'Colinas de São Pedro' },
              { term: 'colinas de sao pedro', code: '', defaultName: 'Colinas de São Pedro' },
              { term: 'solar di plaza', code: '', defaultName: 'Solar Plaza' },
              { term: 'solar plaza', code: '', defaultName: 'Solar Plaza' },
              { term: 'opus agronômica', code: '', defaultName: 'Opus Agronômica' },
              { term: 'opus agronomica', code: '', defaultName: 'Opus Agronômica' },
              { term: 'essenzia canasvieiras', code: '', defaultName: 'Essenzia Canasvieiras' },
              { term: 'condomínio fly ville', code: '', defaultName: 'Condomínio Fly Ville' },
              { term: 'fly ville', code: '', defaultName: 'Condomínio Fly Ville' },
              { term: 'luminare residence', code: '', defaultName: 'Luminare Residence' },
              { term: 'luminare', code: '', defaultName: 'Luminare Residence' },
            ]

            let termMatches = []
            for (var ed = 0; ed < enterpriseDictionary.length; ed++) {
              const entry = enterpriseDictionary[ed]
              const kw = entry.term
              // Termo deve aparecer no nome do arquivo ou nos primeiros 800 caracteres do documento
              if (
                nameInspection.indexOf(kw) !== -1 ||
                textInspection.substring(0, 800).indexOf(kw) !== -1
              ) {
                // Localizar o imóvel ativo correspondente ao termo
                for (var pii = 0; pii < activeProperties.length; pii++) {
                  const propRec2 = activeProperties[pii]
                  const pTitle = (propRec2.getString('title') || '').toLowerCase()
                  const pCode = (propRec2.getString('code') || '').toLowerCase()
                  if (
                    (entry.code && pCode === entry.code.toLowerCase()) ||
                    (pTitle.indexOf(kw) !== -1 && !pTitle.includes('vistage')) ||
                    (kw === 'vistage' && pTitle.includes('vistage'))
                  ) {
                    if (
                      !termMatches.some(function (tm) {
                        return tm.prop.id === propRec2.id
                      })
                    ) {
                      termMatches.push({ prop: propRec2, entry: entry })
                    }
                    break
                  }
                }
              }
            }

            if (termMatches.length === 1) {
              detectedPropertyId = termMatches[0].prop.id
              if (!detectedEnterprise) {
                detectedEnterprise =
                  termMatches[0].entry.defaultName || termMatches[0].prop.getString('title')
              }
              console.log(
                '[AI_KNOWLEDGE_FILES] vínculo: doc "' +
                  originalName +
                  '" → property ' +
                  termMatches[0].prop.getString('code') +
                  ' (' +
                  termMatches[0].prop.id +
                  ') por nome claro do empreendimento ("' +
                  termMatches[0].entry.term +
                  '").',
              )
            } else if (termMatches.length > 1) {
              console.warn(
                '[AI_KNOWLEDGE_FILES] sem vínculo por ambiguidade: múltiplos empreendimentos detectados no doc "' +
                  originalName +
                  '". Mantido sem vínculo (Geral / Institucional).',
              )
            } else {
              console.log(
                '[AI_KNOWLEDGE_FILES] sem vínculo por ambiguidade / documento institucional ou sem imóvel correspondente: "' +
                  originalName +
                  '".',
              )
            }
          }
        }
      } catch (detectErr) {
        console.warn(
          '[AI_KNOWLEDGE_FILES] Erro na detecção automática de imóvel: ' + String(detectErr),
        )
      }
    }

    if (!detectedEnterprise) {
      if (combinedInspection.indexOf('vistage') !== -1) {
        detectedEnterprise = 'Vistage Residence'
      } else if (
        combinedInspection.indexOf('viva trindade') !== -1 ||
        combinedInspection.indexOf('viva_trindade') !== -1
      ) {
        detectedEnterprise = 'Viva Trindade'
      } else if (
        combinedInspection.indexOf('neo continente') !== -1 ||
        combinedInspection.indexOf('neo_continente') !== -1
      ) {
        detectedEnterprise = 'Neo Continente'
      } else if (
        combinedInspection.indexOf('viva balne') !== -1 ||
        combinedInspection.indexOf('viva_balne') !== -1
      ) {
        detectedEnterprise = 'Viva Balneário Estreito'
      } else if (combinedInspection.indexOf('essenzia') !== -1) {
        detectedEnterprise = 'Essenzia Canasvieiras'
      } else if (combinedInspection.indexOf('sky') !== -1) {
        detectedEnterprise = 'SKY Agronômica'
      } else if (
        combinedInspection.indexOf('terr') !== -1 ||
        combinedInspection.indexOf('jurere') !== -1
      ) {
        detectedEnterprise = 'Terrá Jurerê'
      } else if (combinedInspection.indexOf('opus') !== -1) {
        detectedEnterprise = 'Opus Agronômica'
      } else if (combinedInspection.indexOf('sophia') !== -1) {
        detectedEnterprise = 'Residencial Sophia'
      } else if (
        combinedInspection.indexOf('colina') !== -1 ||
        combinedInspection.indexOf('são pedro') !== -1 ||
        combinedInspection.indexOf('sao pedro') !== -1
      ) {
        detectedEnterprise = 'Colinas de São Pedro'
      } else if (
        combinedInspection.indexOf('fly ville') !== -1 ||
        combinedInspection.indexOf('fly_ville') !== -1
      ) {
        detectedEnterprise = 'Condomínio Fly Ville'
      } else if (
        combinedInspection.indexOf('solar plaza') !== -1 ||
        combinedInspection.indexOf('solar di plaza') !== -1 ||
        combinedInspection.indexOf('solar_plaza') !== -1
      ) {
        detectedEnterprise = 'Solar Plaza'
      } else if (combinedInspection.indexOf('nova governador') !== -1) {
        detectedEnterprise = 'Nova Governador Celso Ramos'
      } else if (combinedInspection.indexOf('luminare') !== -1) {
        detectedEnterprise = 'Luminare Residence'
      } else if (
        combinedInspection.indexOf('polo empresarial') !== -1 ||
        combinedInspection.indexOf('pegf') !== -1
      ) {
        detectedEnterprise = 'Polo Empresarial Grande Florianópolis'
      }
    }

    // Validação de arquivo corrompido (fileSize já calculado acima)

    // Resumo amigável caso seja PDF visual/apresentação
    let fileSummary = record.getString('summary') || ''
    if (!fileSummary && extractedMarkdown.startsWith('[PDF visual, sem texto extraível]')) {
      fileSummary =
        'Material visual e renders do empreendimento (' +
        (detectedEnterprise || originalName) +
        '). Contém imagens, plantas e material gráfico.'
    }

    // 5. Salva dados extraídos e atualizados
    try {
      const recToUpdate = $app.findRecordById('ai_knowledge_files', record.id)
      if (extractedMarkdown && extractedMarkdown.trim()) {
        recToUpdate.set('extracted_text', extractedMarkdown.trim())
      }

      if (detectedPropertyId) {
        recToUpdate.set('property_id', detectedPropertyId)
      }

      if (detectedEnterprise) {
        recToUpdate.set('enterprise', detectedEnterprise)
      }

      if (fileSummary) {
        recToUpdate.set('summary', fileSummary)
      }

      if (isTrashFile) {
        recToUpdate.set('is_active', false)
      } else {
        recToUpdate.set('is_active', true)
      }

      $app.saveNoValidate(recToUpdate)
      console.log(
        '[AI_KNOWLEDGE_FILES] Processed record=' +
          record.id +
          ' property_id=' +
          (detectedPropertyId || 'none') +
          ' enterprise=' +
          (detectedEnterprise || 'none') +
          ' len=' +
          extractedMarkdown.length,
      )

      // 6. Se o arquivo for uma TABELA de preços e estiver ativo, desativar tabelas anteriores do mesmo empreendimento
      const isTableFile =
        lowerName.includes('tabela') ||
        combinedInspection.includes('tabela de vendas') ||
        combinedInspection.includes('tabela de cotas') ||
        combinedInspection.includes('tabela de custo')

      if (!isTrashFile && isTableFile && detectedEnterprise) {
        try {
          const userId = record.getString('user_id')
          let filterStr =
            "enterprise = '" +
            detectedEnterprise +
            "' && id != '" +
            record.id +
            "' && is_active != false"
          if (userId) {
            filterStr += " && user_id = '" + userId + "'"
          }
          const previousTables = $app.findRecordsByFilter(
            'ai_knowledge_files',
            filterStr,
            '-created',
            50,
            0,
          )
          for (let j = 0; j < previousTables.length; j++) {
            const prev = previousTables[j]
            const prevName = (prev.getString('name') || '').toLowerCase()
            if (prevName.includes('tabela')) {
              prev.set('is_active', false)
              $app.saveNoValidate(prev)
              console.log(
                '[AI_KNOWLEDGE_FILES] Deactivated older table id=' +
                  prev.id +
                  ' (' +
                  prev.getString('name') +
                  ') for enterprise=' +
                  detectedEnterprise,
              )
            }
          }
        } catch (deactErr) {
          console.warn(
            '[AI_KNOWLEDGE_FILES] Error deactivating previous tables: ' + String(deactErr),
          )
        }
      }
    } catch (saveErr) {
      console.error('[AI_KNOWLEDGE_FILES] Error updating record: ' + String(saveErr))
    }
  } catch (outerErr) {
    console.error(
      '[AI_KNOWLEDGE_FILES] Uncaught error in onRecordAfterCreateSuccess (non-blocking): ' +
        String(outerErr),
    )
  }
  return e.next()
}, 'ai_knowledge_files')

onRecordAfterUpdateSuccess((e) => {
  try {
    const record = e.record
    if (!record) return e.next()
    const currentExtracted = (record.getString('extracted_text') || '').trim()
    const fileName = record.getString('file')
    if (!fileName) {
      return e.next()
    }

    const originalName = record.getString('name') || fileName
    const lowerName = originalName.toLowerCase()
    let extractedMarkdown = currentExtracted

    const fileSize = record.getInt('file_size') || 0
    const isTrashFile = fileSize === 0
    const MAX_PDF_EXTRACT_BYTES = 25 * 1024 * 1024

    if (!extractedMarkdown) {
      const isDocument =
        lowerName.endsWith('.pdf') ||
        lowerName.endsWith('.docx') ||
        lowerName.endsWith('.doc') ||
        lowerName.endsWith('.xlsx') ||
        lowerName.endsWith('.xls') ||
        lowerName.endsWith('.pptx')

      if (isDocument) {
        const isHeavyPdf = lowerName.endsWith('.pdf') && fileSize > MAX_PDF_EXTRACT_BYTES

        if (isHeavyPdf) {
          console.log(
            '[AI_KNOWLEDGE_FILES] Arquivo PDF pesado em update (' +
              (fileSize / (1024 * 1024)).toFixed(1) +
              ' MB). Pulando $documents.toMarkdown: ' +
              originalName,
          )
          extractedMarkdown =
            '[Book PDF de apresentação visual — arquivo pesado com alta resolução de renders: ' +
            originalName +
            ']'
        } else {
          try {
            const docResult = $documents.toMarkdown({
              record: record,
              field: 'file',
            })
            if (docResult && docResult.markdown && docResult.markdown.trim()) {
              extractedMarkdown = docResult.markdown.trim()
            }
          } catch (docErr) {
            console.warn(
              '[AI_KNOWLEDGE_FILES] $documents.toMarkdown failed (não-bloqueante): ' +
                String(docErr),
            )
          }

          if (!extractedMarkdown && lowerName.endsWith('.pdf')) {
            extractedMarkdown =
              '[PDF visual, sem texto extraível] — Material/Book visual de apresentação: ' +
              originalName
          }
        }
      }

      const isPlainText =
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.csv') ||
        lowerName.endsWith('.json')

      if (!extractedMarkdown && isPlainText) {
        try {
          const pbUrl = $os.getenv('PB_INSTANCE_URL') || 'http://127.0.0.1:8090'
          const fileUrl =
            pbUrl + '/api/files/' + record.collectionId + '/' + record.id + '/' + fileName
          const fileRes = $http.send({ url: fileUrl, method: 'GET', timeout: 10 })
          if (fileRes && fileRes.statusCode === 200 && fileRes.body) {
            extractedMarkdown = String.fromCharCode.apply(null, fileRes.body)
          }
        } catch (txtErr) {
          console.warn('[AI_KNOWLEDGE_FILES] Text fetch error: ' + String(txtErr))
        }
      }
    }

    // 2b-update. HTML (.html/.htm): mesma extração do create, para reprocessar
    // registros antigos (basta salvar/reimportar o arquivo no painel).
    // ATENÇÃO (scoping JSVM): funções duplicadas AQUI DENTRO do callback de
    // update — declarações top-level não são visíveis em callbacks no Goja,
    // e require de módulo local lança 'Invalid module' neste projeto.
    /**
     * bytes -> string UTF-8 (duplicada inline por causa do scoping da JSVM).
     */
    function kbUtf8DecodeU(bytes) {
      let out = ''
      let i = 0
      while (i < bytes.length) {
        const b = bytes[i]
        if (b < 0x80) {
          out += String.fromCharCode(b)
          i += 1
        } else if (b >> 5 === 0x6) {
          out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f))
          i += 2
        } else if (b >> 4 === 0xe) {
          out += String.fromCharCode(
            ((b & 0xf) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f),
          )
          i += 3
        } else {
          out += String.fromCharCode(
            ((b & 0x7) << 18) |
              ((bytes[i + 1] & 0x3f) << 12) |
              ((bytes[i + 2] & 0x3f) << 6) |
              (bytes[i + 3] & 0x3f),
          )
          i += 4
        }
      }
      return out
    }

    /**
     * HTML -> texto puro do corpo (duplicada inline por causa do scoping da JSVM).
     */
    function kbHtmlToTextU(raw) {
      let html = String(raw || '')
      html = html.replace(/<head[\s\S]*?<\/head\s*>/gi, ' ')
      html = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1\s*>/gi, ' ')
      html = html.replace(/<!--[\s\S]*?-->/g, ' ')
      html = html.replace(
        /<\/(p|div|section|article|header|footer|main|nav|h[1-6]|li|tr|table|ul|ol|blockquote|figcaption|button|label|select|option|form)\s*>/gi,
        '\n',
      )
      html = html.replace(/<br\s*\/?>/gi, '\n')
      html = html.replace(/<[^>]+>/g, ' ')
      html = html
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
      html = html
        .split('\n')
        .map(function (l) {
          return l.replace(/\s+/g, ' ').trim()
        })
        .filter(Boolean)
        .join('\n')
      return html.trim()
    }

    const isHtmlU = lowerName.endsWith('.html') || lowerName.endsWith('.htm')
    if (!extractedMarkdown && isHtmlU) {
      try {
        const pbUrlHU = $os.getenv('PB_INSTANCE_URL') || 'http://127.0.0.1:8090'
        const fileUrlHU =
          pbUrlHU + '/api/files/' + record.collectionId + '/' + record.id + '/' + fileName
        const fileResHU = $http.send({ url: fileUrlHU, method: 'GET', timeout: 15 })
        if (fileResHU && fileResHU.statusCode === 200 && fileResHU.body) {
          const textHU = kbHtmlToTextU(kbUtf8DecodeU(fileResHU.body))
          if (textHU) {
            extractedMarkdown = textHU
            console.log(
              '[AI_KNOWLEDGE_FILES] HTML extraído em update: ' +
                originalName +
                ' len=' +
                textHU.length,
            )
          }
        }
      } catch (htmlErrU) {
        console.warn(
          '[AI_KNOWLEDGE_FILES] HTML extract error em update (não-bloqueante): ' + String(htmlErrU),
        )
      }
    }

    // Auto-classificação caso property_id ou enterprise estejam em branco
    let detectedPropertyId = (record.getString('property_id') || '').trim()
    let detectedEnterprise = (record.getString('enterprise') || '').trim()
    const nameInspectionU = (originalName || '').toLowerCase()
    const textInspectionU = (extractedMarkdown || '').substring(0, 5000).toLowerCase()
    const combinedInspection = (nameInspectionU + ' ' + textInspectionU).toLowerCase()

    if (!detectedPropertyId) {
      try {
        const activeProperties = $app.findRecordsByFilter(
          'properties',
          'is_active = true',
          'code',
          200,
          0,
        )
        if (activeProperties && activeProperties.length > 0) {
          // Passo 1: correspondência exata de código no nome do arquivo ou cabeçalho
          let codeMatchesU = []
          for (var piU = 0; piU < activeProperties.length; piU++) {
            const propRec = activeProperties[piU]
            const rawCode = (propRec.getString('code') || '').toLowerCase().trim()
            if (!rawCode || rawCode.length < 3) continue

            const escapedCode = rawCode.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&')
            const codePattern = new RegExp('(?:^|[^a-z0-9])' + escapedCode + '(?:[^a-z0-9]|$)', 'i')

            if (codePattern.test(nameInspectionU)) {
              codeMatchesU.push({ prop: propRec, priority: 1 })
            } else if (codePattern.test(textInspectionU.substring(0, 600))) {
              codeMatchesU.push({ prop: propRec, priority: 2 })
            }
          }

          if (codeMatchesU.length === 1) {
            detectedPropertyId = codeMatchesU[0].prop.id
            if (!detectedEnterprise) {
              detectedEnterprise =
                codeMatchesU[0].prop.getString('title') || codeMatchesU[0].prop.getString('code')
            }
            console.log(
              '[AI_KNOWLEDGE_FILES] vínculo em update: doc "' +
                originalName +
                '" → property ' +
                codeMatchesU[0].prop.getString('code') +
                ' (' +
                codeMatchesU[0].prop.id +
                ') por código exato.',
            )
          } else if (codeMatchesU.length > 1) {
            console.warn(
              '[AI_KNOWLEDGE_FILES] sem vínculo em update por ambiguidade: múltiplos códigos no doc "' +
                originalName +
                '".',
            )
          }

          // Passo 2: correspondência clara de nome de empreendimento
          if (!detectedPropertyId) {
            const enterpriseDictionaryU = [
              { term: 'vistage', code: 'VISTAGE', defaultName: 'Vistage Residence' },
              { term: 'viva balneário', code: 'LM342', defaultName: 'Viva Balneário Estreito' },
              { term: 'viva balneario', code: 'LM342', defaultName: 'Viva Balneário Estreito' },
              { term: 'villa dos açores', code: 'LM280', defaultName: 'Villa dos Açores' },
              { term: 'villa dos acores', code: 'LM280', defaultName: 'Villa dos Açores' },
              { term: 'viva trindade', code: 'LM328', defaultName: 'Viva Trindade' },
              { term: 'sky', code: 'LM347', defaultName: 'SKY Agronômica' },
              { term: 'neo continente', code: '', defaultName: 'Neo Continente' },
              { term: 'colinas de são pedro', code: '', defaultName: 'Colinas de São Pedro' },
              { term: 'colinas de sao pedro', code: '', defaultName: 'Colinas de São Pedro' },
              { term: 'solar di plaza', code: '', defaultName: 'Solar Plaza' },
              { term: 'solar plaza', code: '', defaultName: 'Solar Plaza' },
              { term: 'opus agronômica', code: '', defaultName: 'Opus Agronômica' },
              { term: 'opus agronomica', code: '', defaultName: 'Opus Agronômica' },
              { term: 'essenzia canasvieiras', code: '', defaultName: 'Essenzia Canasvieiras' },
              { term: 'condomínio fly ville', code: '', defaultName: 'Condomínio Fly Ville' },
              { term: 'fly ville', code: '', defaultName: 'Condomínio Fly Ville' },
              { term: 'luminare residence', code: '', defaultName: 'Luminare Residence' },
              { term: 'luminare', code: '', defaultName: 'Luminare Residence' },
            ]

            let termMatchesU = []
            for (var edU = 0; edU < enterpriseDictionaryU.length; edU++) {
              const entryU = enterpriseDictionaryU[edU]
              const kwU = entryU.term
              if (
                nameInspectionU.indexOf(kwU) !== -1 ||
                textInspectionU.substring(0, 800).indexOf(kwU) !== -1
              ) {
                for (var piiU = 0; piiU < activeProperties.length; piiU++) {
                  const propRec2 = activeProperties[piiU]
                  const pTitle = (propRec2.getString('title') || '').toLowerCase()
                  const pCode = (propRec2.getString('code') || '').toLowerCase()
                  if (
                    (entryU.code && pCode === entryU.code.toLowerCase()) ||
                    (pTitle.indexOf(kwU) !== -1 && !pTitle.includes('vistage')) ||
                    (kwU === 'vistage' && pTitle.includes('vistage'))
                  ) {
                    if (
                      !termMatchesU.some(function (tm) {
                        return tm.prop.id === propRec2.id
                      })
                    ) {
                      termMatchesU.push({ prop: propRec2, entry: entryU })
                    }
                    break
                  }
                }
              }
            }

            if (termMatchesU.length === 1) {
              detectedPropertyId = termMatchesU[0].prop.id
              if (!detectedEnterprise) {
                detectedEnterprise =
                  termMatchesU[0].entry.defaultName || termMatchesU[0].prop.getString('title')
              }
              console.log(
                '[AI_KNOWLEDGE_FILES] vínculo em update: doc "' +
                  originalName +
                  '" → property ' +
                  termMatchesU[0].prop.getString('code') +
                  ' (' +
                  termMatchesU[0].prop.id +
                  ') por nome claro do empreendimento ("' +
                  termMatchesU[0].entry.term +
                  '").',
              )
            } else if (termMatchesU.length > 1) {
              console.warn(
                '[AI_KNOWLEDGE_FILES] sem vínculo em update por ambiguidade: múltiplos empreendimentos no doc "' +
                  originalName +
                  '". Mantido sem vínculo.',
              )
            } else {
              console.log(
                '[AI_KNOWLEDGE_FILES] sem vínculo por ambiguidade em update: "' +
                  originalName +
                  '".',
              )
            }
          }
        }
      } catch (detectErr2) {
        console.warn('[AI_KNOWLEDGE_FILES] Erro na detecção em update: ' + String(detectErr2))
      }
    }

    if (!detectedEnterprise) {
      if (combinedInspection.indexOf('vistage') !== -1) {
        detectedEnterprise = 'Vistage Residence'
      } else if (
        combinedInspection.indexOf('viva trindade') !== -1 ||
        combinedInspection.indexOf('viva_trindade') !== -1
      ) {
        detectedEnterprise = 'Viva Trindade'
      } else if (
        combinedInspection.indexOf('neo continente') !== -1 ||
        combinedInspection.indexOf('neo_continente') !== -1
      ) {
        detectedEnterprise = 'Neo Continente'
      } else if (
        combinedInspection.indexOf('viva balne') !== -1 ||
        combinedInspection.indexOf('viva_balne') !== -1
      ) {
        detectedEnterprise = 'Viva Balneário Estreito'
      } else if (combinedInspection.indexOf('essenzia') !== -1) {
        detectedEnterprise = 'Essenzia Canasvieiras'
      } else if (
        combinedInspection.indexOf('terr') !== -1 ||
        combinedInspection.indexOf('jurere') !== -1
      ) {
        detectedEnterprise = 'Terrá Jurerê'
      } else if (combinedInspection.indexOf('opus') !== -1) {
        detectedEnterprise = 'Opus Agronômica'
      } else if (combinedInspection.indexOf('sophia') !== -1) {
        detectedEnterprise = 'Residencial Sophia'
      } else if (
        combinedInspection.indexOf('colina') !== -1 ||
        combinedInspection.indexOf('são pedro') !== -1 ||
        combinedInspection.indexOf('sao pedro') !== -1
      ) {
        detectedEnterprise = 'Colinas de São Pedro'
      } else if (
        combinedInspection.indexOf('fly ville') !== -1 ||
        combinedInspection.indexOf('fly_ville') !== -1
      ) {
        detectedEnterprise = 'Condomínio Fly Ville'
      } else if (
        combinedInspection.indexOf('solar plaza') !== -1 ||
        combinedInspection.indexOf('solar di plaza') !== -1 ||
        combinedInspection.indexOf('solar_plaza') !== -1
      ) {
        detectedEnterprise = 'Solar Plaza'
      } else if (combinedInspection.indexOf('nova governador') !== -1) {
        detectedEnterprise = 'Nova Governador Celso Ramos'
      } else if (combinedInspection.indexOf('luminare') !== -1) {
        detectedEnterprise = 'Luminare Residence'
      }
    }

    let fileSummary = record.getString('summary') || ''
    if (!fileSummary && extractedMarkdown.startsWith('[PDF visual, sem texto extraível]')) {
      fileSummary =
        'Material visual e renders do empreendimento (' +
        (detectedEnterprise || originalName) +
        '). Contém imagens, plantas e material gráfico.'
    }

    if (
      (extractedMarkdown && extractedMarkdown !== currentExtracted) ||
      (detectedPropertyId && !record.getString('property_id')) ||
      (detectedEnterprise && !record.getString('enterprise')) ||
      isTrashFile ||
      fileSummary
    ) {
      try {
        const recToUpdate = $app.findRecordById('ai_knowledge_files', record.id)
        if (extractedMarkdown && extractedMarkdown !== currentExtracted) {
          recToUpdate.set('extracted_text', extractedMarkdown.trim())
        }
        if (detectedPropertyId && !record.getString('property_id')) {
          recToUpdate.set('property_id', detectedPropertyId)
        }
        if (detectedEnterprise && !record.getString('enterprise')) {
          recToUpdate.set('enterprise', detectedEnterprise)
        }
        if (fileSummary && !record.getString('summary')) {
          recToUpdate.set('summary', fileSummary)
        }
        if (isTrashFile) {
          recToUpdate.set('is_active', false)
        }
        $app.saveNoValidate(recToUpdate)
      } catch (saveErr) {
        console.error('[AI_KNOWLEDGE_FILES] Update save error: ' + String(saveErr))
      }
    }
  } catch (outerUpdateErr) {
    console.error(
      '[AI_KNOWLEDGE_FILES] Uncaught error in onRecordAfterUpdateSuccess (non-blocking): ' +
        String(outerUpdateErr),
    )
  }

  return e.next()
}, 'ai_knowledge_files')

/**
 * Endpoint para reprocessar e auto-organizar todos os arquivos de conhecimento da IA
 * (útil para organizar em massa arquivos antigos ou recém-migrados no respectivo dossiê)
 * POST /backend/v1/ai-knowledge/auto-organize
 */
routerAdd('POST', '/backend/v1/ai-knowledge/auto-organize', (c) => {
  try {
    const authRecord = c.requestInfo().auth
    if (!authRecord) {
      return c.json(401, { error: 'Não autorizado.' })
    }

    const files = $app.findRecordsByFilter('ai_knowledge_files', '', '-created', 500, 0)
    const activeProperties = $app.findRecordsByFilter(
      'properties',
      'is_active = true',
      'code',
      200,
      0,
    )

    let updatedCount = 0

    for (let i = 0; i < files.length; i++) {
      const rec = files[i]
      let dirty = false
      let currentPropId = (rec.getString('property_id') || '').trim()
      let currentEnterprise = (rec.getString('enterprise') || '').trim()
      const originalName = rec.getString('name') || rec.getString('file') || ''
      const extractedText = rec.getString('extracted_text') || ''
      const combined = (originalName + ' ' + extractedText).toLowerCase()
      const alphanum = combined.replace(/[^a-z0-9]/g, '')

      if (!currentPropId && activeProperties && activeProperties.length > 0) {
        for (let j = 0; j < activeProperties.length; j++) {
          const prop = activeProperties[j]
          const rawCode = (prop.getString('code') || '').toLowerCase().trim()
          if (!rawCode || rawCode.length < 2) continue
          const codeClean = rawCode.replace(/[^a-z0-9]/g, '')
          if (
            codeClean.length >= 2 &&
            (alphanum.indexOf(codeClean) !== -1 || combined.indexOf(rawCode) !== -1)
          ) {
            currentPropId = prop.id
            if (!currentEnterprise) {
              currentEnterprise = prop.getString('title') || prop.getString('code')
            }
            break
          }
        }

        if (!currentPropId) {
          const keyTerms = [
            'sky',
            'vistage',
            'viva balneário',
            'viva balneario',
            'neo continente',
            'colinas de são pedro',
            'colinas de sao pedro',
            'solar di plaza',
            'solar plaza',
            'villa dos açores',
            'villa dos acores',
            'viva trindade',
            'opus agronômica',
            'opus agronomica',
            'essenzia canasvieiras',
            'luminare residence',
            'luminare',
            'oceanic residence',
            'oceanic',
            'residencial areias',
            'allure home',
            'allure',
          ]

          for (let k = 0; k < activeProperties.length; k++) {
            const prop2 = activeProperties[k]
            const pTitle = (prop2.getString('title') || '').toLowerCase()
            let matched = false
            for (let t = 0; t < keyTerms.length; t++) {
              if (pTitle.indexOf(keyTerms[t]) !== -1 && combined.indexOf(keyTerms[t]) !== -1) {
                matched = true
                break
              }
            }
            if (matched) {
              currentPropId = prop2.id
              if (!currentEnterprise) {
                currentEnterprise = prop2.getString('title') || prop2.getString('code')
              }
              break
            }
          }
        }
      }

      if (!currentEnterprise) {
        if (combined.indexOf('vistage') !== -1) currentEnterprise = 'Vistage Residence'
        else if (combined.indexOf('sky') !== -1) currentEnterprise = 'SKY Agronômica'
        else if (combined.indexOf('viva trindade') !== -1) currentEnterprise = 'Viva Trindade'
        else if (
          combined.indexOf('solar plaza') !== -1 ||
          combined.indexOf('solar di plaza') !== -1
        )
          currentEnterprise = 'Solar Plaza'
        else if (combined.indexOf('nova governador') !== -1)
          currentEnterprise = 'Nova Governador Celso Ramos'
        else if (combined.indexOf('luminare') !== -1) currentEnterprise = 'Luminare Residence'
        else if (combined.indexOf('oceanic') !== -1) currentEnterprise = 'Oceanic Residence'
        else if (combined.indexOf('areias') !== -1) currentEnterprise = 'Residencial Areias'
        else if (combined.indexOf('allure') !== -1) currentEnterprise = 'Allure Home'
        else currentEnterprise = 'Geral / Institucional'
      }

      if (currentPropId && currentPropId !== rec.getString('property_id')) {
        rec.set('property_id', currentPropId)
        dirty = true
      }
      if (currentEnterprise && currentEnterprise !== rec.getString('enterprise')) {
        rec.set('enterprise', currentEnterprise)
        dirty = true
      }

      if (dirty) {
        $app.saveNoValidate(rec)
        updatedCount++
      }
    }

    return c.json(200, {
      success: true,
      message:
        'Auto-organização concluída: ' +
        updatedCount +
        ' arquivo(s) organizados nos dossiês de imóveis.',
      updated_count: updatedCount,
    })
  } catch (err) {
    return c.json(500, { error: 'Falha na auto-organização: ' + String(err) })
  }
})
