import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {configFrom} from './config.js';
import {geminiClassifier,AIError} from './gemini.js';
import {pgStore} from './database.js';

const assets=new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/style.css',['style.css','text/css; charset=utf-8']],
  ['/app.js',['app.js','text/javascript; charset=utf-8']]
]);
function send(res,status,data,type='application/json; charset=utf-8'){
  res.writeHead(status,{
    'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  });
  res.end(type.startsWith('application/json')?JSON.stringify(data):data);
}
async function body(req){
  if(!req.headers['content-type']?.toLowerCase().startsWith('application/json'))throw Error('JSON requis');
  let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4096)throw Error('Requête trop longue.')}
  return JSON.parse(raw);
}
function input(value,allowed){
  if(!value||typeof value.recipient!=='string'||!allowed.has(value.recipient)||typeof value.gift!=='string')return null;
  let gift=value.gift.trim();
  if(gift.length<2||gift.length>200||!/[\p{L}\p{N}]/u.test(gift))return null;
  return {recipient:value.recipient,gift,confirmSimilar:value.confirmSimilar===true};
}
// Autoriser seulement les champs prévus ; ne jamais renvoyer un tableau de cadeaux.
function publicResult(result){
  if(result.status==='similar'&&typeof result.matchedGift==='string')return {status:'similar',matchedGift:result.matchedGift};
  return {status:result.status};
}
export function createServer({store,classify,recipients,dailyLimit=100}){
  const allowed=new Set(recipients.map(r=>r.id));
  let active=0;
  return http.createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    try{
      if(req.method==='GET'&&assets.has(path)){
        const [file,type]=assets.get(path);return send(res,200,await readFile(new URL('./public/'+file,import.meta.url)),type);
      }
      if(req.method==='GET'&&path==='/health')return send(res,200,{status:'ok'});
      if(req.method==='GET'&&path==='/robots.txt')return send(res,200,'User-agent: *\nDisallow: /\n','text/plain; charset=utf-8');
      if(req.method==='GET'&&path==='/api/recipients')return send(res,200,{recipients});
      if(req.method!=='POST'||!['/api/check','/api/add'].includes(path))return send(res,404,{error:'Page introuvable.'});
      let data;try{data=input(await body(req),allowed)}catch{return send(res,400,{error:'Requête invalide.'})}
      if(!data)return send(res,400,{error:'Choisis un destinataire et décris le cadeau (2 à 200 caractères).'});
      if(active>=3)return send(res,429,{error:'Plusieurs vérifications sont en cours. Réessaie dans quelques instants.'});
      active++;
      try{
        if(!await store.reserveQuota(dailyLimit))return send(res,429,{error:'La limite quotidienne de vérifications est atteinte. Réessaie demain.'});
        if(path==='/api/check'){
          const result=await classify(data.gift,await store.read(data.recipient));
          return send(res,200,publicResult(result)); // aucune écriture de cadeau dans cette route
        }
        const result=await store.add(data,classify);
        if(result.status==='capacity')return send(res,409,{error:'La limite de cadeaux pour cette personne est atteinte.'});
        return send(res,result.status==='saved'?201:200,publicResult(result));
      }finally{active--}
    }catch(error){
      if(error instanceof AIError){
        return send(res,503,{error:error.code==='gemini_quota'
          ?'Le quota Gemini est momentanément épuisé. Aucun cadeau n’a été enregistré.'
          :'La vérification Gemini est indisponible. Aucun cadeau n’a été enregistré.'});
      }
      console.error('Erreur serveur:',error.code||error.name);
      return send(res,500,{error:'Le service est momentanément indisponible. Réessaie plus tard.'});
    }
  });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  try{
    const config=configFrom(process.env);
    const store=await pgStore(config.databaseURL);
    const classify=geminiClassifier(config);
    const server=createServer({store,classify,recipients:config.recipients,dailyLimit:config.dailyLimit});
    server.listen(config.port,'0.0.0.0',()=>console.log('Cadeau Mystère prêt.'));
    const stop=()=>server.close(()=>store.close().finally(()=>process.exit(0)));
    process.on('SIGTERM',stop);process.on('SIGINT',stop);
  }catch(error){
    console.error('Démarrage impossible :',error.code||error.message);
    process.exit(1);
  }
}
