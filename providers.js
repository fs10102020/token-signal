const KEY='ts-providers';
export function sanitizeProviders(list){
  if(!Array.isArray(list))return [];
  return list.filter(p=>p&&typeof p.name==='string'&&p.name.trim()).map(p=>({
    id:String(p.id||(crypto.randomUUID?crypto.randomUUID():'id-'+Math.random().toString(36).slice(2)+Date.now().toString(36))),
    name:p.name.trim().slice(0,80),
    models:(Array.isArray(p.models)?p.models:[]).filter(m=>m&&typeof m.name==='string'&&m.name.trim())
      .map(m=>({name:m.name.trim().slice(0,80),input:Number(m.input)||0,output:Number(m.output)||0,cache:Number(m.cache)||0})),
  }));
}
export function loadProviders(){try{return sanitizeProviders(JSON.parse(localStorage.getItem(KEY)))}catch{return[]}}
export function saveProviders(list){localStorage.setItem(KEY,JSON.stringify(sanitizeProviders(list)))}
export function exportProviders(list){return JSON.stringify({version:1,providers:sanitizeProviders(list)},null,2)}
export function importProviders(text){try{return sanitizeProviders((JSON.parse(text)||{}).providers)}catch{return[]}}
export function providerPoints(list,meta){
  return sanitizeProviders(list).flatMap(p=>p.models.map(m=>({
    id:`custom::${p.id}::${m.name}`, model:m.name, model_display:m.name, plan:p.name,
    plan_en:p.name, vendor:'Custom', billing:'metered', unmetered:false,
    price_usd:null, real_usd_per_mtok:null, custom:{input:m.input,output:m.output,cache:m.cache},
    source:'local relay provider',
  })));
}
