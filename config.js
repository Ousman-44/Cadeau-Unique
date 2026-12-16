export const clean = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
export function recipientsFrom(raw=''){
  const names=raw.split(',').map(s=>s.trim()).filter(Boolean);
  if(!names.length||names.length>60||names.some(s=>s.length>80)) throw Error('FAMILY_NAMES doit contenir 1 à 60 noms valides séparés par des virgules.');
  const result=names.map(name=>({id:clean(name),name}));
  if(new Set(result.map(x=>x.id)).size!==result.length)throw Error('FAMILY_NAMES contient des noms identiques. Utilise des libellés différents.');
  return result;
}
export function configFrom(env){
  if(!env.DATABASE_URL)throw Error('DATABASE_URL manquante.');
  if(!env.GEMINI_API_KEY?.trim())throw Error('GEMINI_API_KEY manquante.');
  const model=env.GEMINI_MODEL||'gemini-3.1-flash-lite';
  if(!/^gemini-[a-z0-9.-]+$/.test(model))throw Error('GEMINI_MODEL invalide.');
  const dailyLimit=Number(env.DAILY_AI_LIMIT||100);
  if(!Number.isInteger(dailyLimit)||dailyLimit<1||dailyLimit>10000)throw Error('DAILY_AI_LIMIT doit être compris entre 1 et 10000.');
  return {databaseURL:env.DATABASE_URL,key:env.GEMINI_API_KEY.trim(),model,dailyLimit,recipients:recipientsFrom(env.FAMILY_NAMES),port:Number(env.PORT)||3000};
}
