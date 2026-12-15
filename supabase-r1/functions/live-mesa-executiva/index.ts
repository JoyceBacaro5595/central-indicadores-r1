// Live Mesa Executiva: negócios do HubSpot cujo nome termina em "LIVE - MESA EXECUTIVA".
// Somente leitura. Chamado pela aba /live.html do painel na Vercel (api/live.js), com cache de 1 h na CDN.
// Autenticação: header x-live-key = Vault 'live_mesa_key'.
import postgres from "npm:postgres@3.4.4";
const SUFIXO = "LIVE - MESA EXECUTIVA";
const ORDER = ['1089131932','1386314639','1089131933','1089131934','1089131935','1089131936','1089186215','1320560225','1089186216','1089186217','1089186218','1089131958','1089131959','1089131960','1089131961','1089132032','1089132033','1121488310','1089132034','1089131937'];
const DATES: Record<string,string> = {'1089131932':'MQL','1089131933':'C1','1089131936':'C4','1089186215':'QUAL','1320560225':'AGD','1089186216':'DAG','1089131958':'DRE','1089132033':'SIN','1121488310':'DEC','1089131937':'GAN','1089131938':'PER'};
const PROPS = ['dealname','dealstage','pipeline','createdate','hubspot_owner_id','faturamento_mensal_oficial','numero_de_funcionarios_oficial','amount','closed_lost_reason',...Object.keys(DATES).map(s=>'hs_v2_date_entered_'+s)];
const out=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"Content-Type":"application/json; charset=utf-8"}});
Deno.serve(async req=>{
  const sql=postgres(Deno.env.get("SUPABASE_DB_URL")!,{prepare:false,max:1,idle_timeout:5,connect_timeout:10});
  try{
    const [k]=await sql`select decrypted_secret as s from vault.decrypted_secrets where name='live_mesa_key'`;
    const a=req.headers.get("x-live-key")||"";
    if(!k?.s||a.length!==k.s.length||a!==k.s)return out({error:"unauthorized"},403);
  }finally{await sql.end({timeout:3})}
  const token=Deno.env.get("HUBSPOT_TOKEN");if(!token)return out({error:"HUBSPOT_TOKEN_missing"},500);
  const api=async(path:string,body?:unknown)=>{
    for(let t=0;t<4;t++){
      const r=await fetch("https://api.hubapi.com"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
      if(r.status===429||r.status>=500){await new Promise(z=>setTimeout(z,1000*(t+1)));continue}
      if(!r.ok)throw new Error(path.split("?")[0]+"_"+r.status);
      return await r.json();
    }
    throw new Error("hubspot_retry_exhausted");
  };
  try{
    // nomes das etapas e dos proprietários
    const stageName:Record<string,string>={};
    const pipes=await api("/crm/v3/pipelines/deals");
    for(const p of pipes.results)for(const s of p.stages)stageName[s.id]=s.label;
    const owner:Record<string,string>={};
    try{let after="";do{const o=await api("/crm/v3/owners?limit=500"+(after?"&after="+after:""));for(const x of o.results)owner[x.id]=[x.firstName,x.lastName].filter(Boolean).join(" ")||x.email||x.id;after=o.paging?.next?.after||""}while(after)}catch{/* sem escopo de owners: mostra o ID */}
    // negócios
    const rows:any[]=[];let after:string|undefined;
    do{
      const page=await api("/crm/v3/objects/deals/search",{filterGroups:[{filters:[{propertyName:"dealname",operator:"CONTAINS_TOKEN",value:"MESA"},{propertyName:"dealname",operator:"CONTAINS_TOKEN",value:"EXECUTIVA"}]}],sorts:[{propertyName:"hs_object_id",direction:"ASCENDING"}],properties:PROPS,limit:100,...(after?{after}:{})});
      for(const d of page.results){
        const p=d.properties;const nome=(p.dealname||"").trim();
        if(!nome.toUpperCase().endsWith(SUFIXO))continue;
        const dt:Record<string,string>={};
        for(const [sid,key] of Object.entries(DATES)){const v=p["hs_v2_date_entered_"+sid];if(v)dt[key]=v.slice(0,10)}
        const st=p.dealstage||"";
        rows.push({id:d.id,nome,etapa:stageName[st]||st,etapa_id:st,idx:ORDER.indexOf(st),
          criado:new Date(new Date(p.createdate).getTime()-3*3600e3).toISOString().slice(0,10),
          dono:p.hubspot_owner_id?(owner[p.hubspot_owner_id]||"ID "+p.hubspot_owner_id):"Sem proprietário",
          fat:p.faturamento_mensal_oficial||"Não informado",func:p.numero_de_funcionarios_oficial||"Não informado",
          valor:p.amount,perda:p.closed_lost_reason,pipeline:p.pipeline,dt});
      }
      after=page.paging?.next?.after;
    }while(after);
    const agora=new Date(Date.now()-3*3600e3).toISOString();
    const gerado=agora.slice(8,10)+"/"+agora.slice(5,7)+"/"+agora.slice(0,4)+" "+agora.slice(11,16);
    return out({gerado,fonte:'HubSpot · negócios com nome terminando em "'+SUFIXO+'"',order:ORDER,rows});
  }catch(e){return out({error:String((e as Error).message||e)},502)}
});
