import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from '../server.js';
import {geminiClassifier,AIError} from '../gemini.js';
import {recipientsFrom} from '../config.js';

test('liste configurable, libellés distincts et identifiants stables',()=>{
 assert.deepEqual(recipientsFrom('Maman, Émilie'),[{id:'maman',name:'Maman'},{id:'emilie',name:'Émilie'}]);
 assert.throws(()=>recipientsFrom('Émilie, Emilie'));
});

test('Gemini REST : données minimales, schéma, refus des réponses invalides',async()=>{
 let payload;
 const classify=geminiClassifier({key:'fake-test-key',model:'gemini-3.1-flash-lite',fetchImpl:async(url,options)=>{
  assert.match(url,/v1beta\/models\/gemini-3\.1-flash-lite:generateContent$/);
  assert.equal(options.headers['x-goog-api-key'],'fake-test-key');
  payload=JSON.parse(options.body);
  return new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"status":"similar","matchIndex":0}'}]}}]}));
 }});
 assert.deepEqual(await classify('parfum Chanel',['parfum']),{status:'similar',matchedGift:'parfum'});
 assert.deepEqual(JSON.parse(payload.contents[0].parts[0].text),{proposed:'parfum Chanel',existing:['parfum']});
 assert.equal(payload.generationConfig.responseMimeType,'application/json');
 assert.deepEqual(await classify('parfum Chanel',['PARFUM ORIGINAL','Autre cadeau']),{status:'similar',matchedGift:'PARFUM ORIGINAL'});
 assert.deepEqual(await classify(' PARFUM ',['parfum']),{status:'duplicate'});
 assert.deepEqual(await classify('livre',[]),{status:'available'});
 const bad=geminiClassifier({key:'fake',model:'gemini-3.1-flash-lite',fetchImpl:async()=>new Response('invalid',{status:200})});
 await assert.rejects(bad('livre',[]),AIError);
 const invalidIndex=geminiClassifier({key:'fake',model:'gemini-3.1-flash-lite',fetchImpl:async()=>new Response(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"status":"similar","matchIndex":99}'}]}}]}))});
 await assert.rejects(invalidIndex('livre',['bouquin']),{code:'gemini_invalid'});
 const quota=geminiClassifier({key:'fake',model:'gemini-3.1-flash-lite',fetchImpl:async()=>new Response('{}',{status:429})});
 await assert.rejects(quota('livre',[]),{code:'gemini_quota'});
});

test('API HTTP complète : test en lecture seule, ajout, avertissement, confidentialité, limite, panne',async()=>{
 const rows=[];let calls=0,quota=0,fail=false;
 const classify=async(gift,existing)=>{
   calls++;if(fail)throw new AIError('gemini_unavailable');
   if(existing.includes(gift)||gift==='parufm'&&existing.includes('parfum'))return {status:'duplicate'};
   if(gift==='parfum Chanel'&&existing.includes('parfum'))return {status:'similar',matchedGift:'parfum'};
   return {status:'available'};
 };
 const store={
  read:async(id)=>rows.filter(r=>r.recipient===id).map(r=>r.gift),
  reserveQuota:async(limit)=>quota<limit?(quota++,true):false,
  add:async(data,judge)=>{
    const result=await judge(data.gift,await store.read(data.recipient));
    if(result.status==='available'||result.status==='similar'&&data.confirmSimilar){rows.push(data);return {status:'saved'}}return result;
  }
 };
 const server=createServer({store,classify,recipients:recipientsFrom('Maman,Papa'),dailyLimit:10});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const post=async(path,gift='parfum',recipient='maman',confirmSimilar=false)=>{
    const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({recipient,gift,confirmSimilar})});
    return [r.status,await r.json()];
  };
  assert.deepEqual(await post('check'),[200,{status:'available'}]);assert.equal(rows.length,0);
  assert.deepEqual(await post('add'),[201,{status:'saved'}]);assert.equal(rows.length,1);
  assert.deepEqual(await post('check','parufm'),[200,{status:'duplicate'}]);
  assert.deepEqual(await post('add','parufm'),[200,{status:'duplicate'}]);assert.equal(rows.length,1);
  assert.deepEqual(await post('check','parfum','papa'),[200,{status:'available'}]);
  assert.deepEqual(await post('check','parfum Chanel'),[200,{status:'similar',matchedGift:'parfum'}]);assert.equal(rows.length,1);
  assert.deepEqual(await post('add','parfum Chanel'),[200,{status:'similar',matchedGift:'parfum'}]);assert.equal(rows.length,1);
  assert.deepEqual(await post('add','parfum Chanel','maman',true),[201,{status:'saved'}]);assert.equal(rows.length,2);
  assert.equal((await post('add','x','inconnu'))[0],400);
  fail=true;assert.equal((await post('add','livre'))[0],503);assert.equal(rows.length,2);fail=false;
  assert.equal((await post('check','livre'))[0],200);
  assert.equal((await post('check','livre'))[0],429);assert.equal(calls,10);
  assert.deepEqual(await (await fetch(base+'/api/recipients')).json(),{recipients:recipientsFrom('Maman,Papa')});
  assert.equal((await fetch(base+'/api/gifts')).status,404);
  assert.equal((await fetch(base+'/.env')).status,404);
  assert.match(await (await fetch(base)).text(),/Tester une idée/);
 }finally{await new Promise(r=>server.close(r))}
});
