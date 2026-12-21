// Mock de sync HubSpot no update de lead. O DONO pediu que a enchente de logs
// "HubSpot CRM (Mock)" pare: eram dezenas de registros por dia em system_logs,
// sem integração real por trás, e ajudavam a inflar a tabela que satura a JSVM.
// Ligue HUBSPOT_MOCK_LOGS=1 para voltar a gravar os logs de mock.
onRecordAfterUpdateSuccess((e) => {
  if ($os.getenv('HUBSPOT_MOCK_LOGS') !== '1') {
    return e.next()
  }

  const record = e.record

  try {
    const logsCol = $app.findCollectionByNameOrId('system_logs')
    const logRecord = new Record(logsCol)
    logRecord.set('type', 'hubspot_crm_sync')
    logRecord.set('message', `Lead update synced to HubSpot CRM (Mock)`)
    logRecord.set('details', {
      action: 'update',
      hubspot_endpoint: 'https://api.hubapi.com/crm/v3/objects/contacts',
      source: 'IA_Mae',
      deal_info: 'Villa dos Açores',
    })
    logRecord.set('payload', {
      email: record.getString('email'),
      phone: record.getString('phone'),
      name: record.getString('name'),
      lead_source: 'IA_Mae',
      status: record.getString('status'),
    })

    $app.saveNoValidate(logRecord)
  } catch (err) {
    $app.logger().error('HubSpot Sync Update Error', err)
  }

  return e.next()
}, 'customers')
