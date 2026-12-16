// Aba Live Mesa Executiva: lê o HubSpot direto (somente leitura) e a CDN da Vercel guarda por 1 hora.
// Precisa da variável de ambiente HUBSPOT_TOKEN (app privado com crm.objects.deals.read; owners.read opcional).
const SUFIXO = "LIVE - MESA EXECUTIVA";
const ORDER = ['1089131932','1386314639','1089131933','1089131934','1089131935','1089131936','1089186215','1320560225','1089186216','1089186217','1089186218','1089131958','1089131959','1089131960','1089131961','1089132032','1089132033','1121488310','1089132034','1089131937'];
const DATES = {'1089131932':'MQL','1089131933':'C1','1089131936':'C4','1089186215':'QUAL','1320560225':'AGD','1089186216':'DAG','1089131958':'DRE','1089132033':'SIN','1121488310':'DEC','1089131937':'GAN','1089131938':'PER'};
const PMAP = {'1111643924':0,'1111643925':2,'1111643926':3,'1111643927':4,'1111643928':5,'1111643929':6,'1111643930':8,'1111643938':9,'1111643939':10,'1111643940':11,'1111643941':12,'1111643942':13,'1111643943':14,'1111643944':15,'1111643945':16,'1166508330':17,'1111643946':18,'1111643947':19};
const PDATES = {'1111643924':'MQL','1111643925':'C1','1111643929':'QUAL','1111643930':'DAG','1111643940':'DRE','1111643945':'SIN','1111643948':'PER'};
const PROPS = ['dealname','dealstage','pipeline','createdate','hubspot_owner_id','faturamento_mensal_oficial','numero_de_funcionarios_oficial','amount','closed_lost_reason',...Object.keys(DATES).map(s=>'hs_v2_date_entered_'+s),...Object.keys(PDATES).map(s=>'hs_v2_date_entered_'+s)];
const brt = t => new Date(new Date(t).getTime()-3*3600e3).toISOString();
module.exports = async (req, res) => {
  const token = process.env.HUBSPOT_TOKEN;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  if (!token) { res.statusCode = 503; res.setHeader('Cache-Control','no-store'); return res.end(JSON.stringify({error:'HUBSPOT_TOKEN_missing'})); }
  const api = async (path, body) => {
    for (let t=0; t<4; t++) {
      const r = await fetch('https://api.hubapi.com'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
      if (r.status===429 || r.status>=500) { await new Promise(z=>setTimeout(z,1000*(t+1))); continue; }
      if (!r.ok) throw new Error(path.split('?')[0]+'_'+r.status);
      return r.json();
    }
    throw new Error('hubspot_retry_exhausted');
  };
  try {
    const stageName = {}, pipeName = {};
    const pipes = await api('/crm/v3/pipelines/deals');
    for (const p of pipes.results) { pipeName[p.id] = p.label; for (const s of p.stages) stageName[s.id] = s.label; }
    const owner = {};
    try { let after=''; do { const o = await api('/crm/v3/owners?limit=500'+(after?'&after='+after:'')); for (const x of o.results) owner[x.id]=[x.firstName,x.lastName].filter(Boolean).join(' ')||x.email||x.id; after=o.paging?.next?.after||''; } while(after); } catch { /* sem escopo de owners: mostra o ID */ }
    const rows = []; let after;
    do {
      const page = await api('/crm/v3/objects/deals/search',{filterGroups:[{filters:[{propertyName:'dealname',operator:'CONTAINS_TOKEN',value:'MESA'},{propertyName:'dealname',operator:'CONTAINS_TOKEN',value:'EXECUTIVA'}]}],sorts:[{propertyName:'hs_object_id',direction:'ASCENDING'}],properties:PROPS,limit:100,...(after?{after}:{})});
      for (const d of page.results) {
        const p = d.properties; const nome = (p.dealname||'').trim();
        if (!nome.toUpperCase().endsWith(SUFIXO)) continue;
        const dt = {};
        for (const [sid,key] of [...Object.entries(DATES),...Object.entries(PDATES)]) { const v = p['hs_v2_date_entered_'+sid]; if (v) { const x = brt(v).slice(0,10); if (!dt[key] || x < dt[key]) dt[key] = x; } }
        const st = p.dealstage||'';
        const pipe = pipeName[p.pipeline]||p.pipeline;
        rows.push({id:d.id,nome,pipe,etapa:p.pipeline==='749390743'?(stageName[st]||st):pipe+' · '+(stageName[st]||st),etapa_id:st,idx:ORDER.includes(st)?ORDER.indexOf(st):(PMAP[st]??-1),lost:st==='1089131938'||st==='1111643948',criado:brt(p.createdate).slice(0,10),
          dono:p.hubspot_owner_id?(owner[p.hubspot_owner_id]||'ID '+p.hubspot_owner_id):'Sem proprietário',
          fat:p.faturamento_mensal_oficial||'Não informado',func:p.numero_de_funcionarios_oficial||'Não informado',
          valor:p.amount,perda:p.closed_lost_reason,pipeline:p.pipeline,dt});
      }
      after = page.paging?.next?.after;
    } while (after);
    const a = brt(Date.now());
    res.setHeader('Cache-Control','public, s-maxage=3600, stale-while-revalidate=600');
    res.end(JSON.stringify({gerado:a.slice(8,10)+'/'+a.slice(5,7)+'/'+a.slice(0,4)+' '+a.slice(11,16),fonte:'HubSpot · negócios com nome terminando em "'+SUFIXO+'" (atualiza sozinho de hora em hora)',order:ORDER,rows}));
  } catch (e) {
    res.statusCode = 502; res.setHeader('Cache-Control','no-store');
    res.end(JSON.stringify({error:String(e.message||e)}));
  }
};
