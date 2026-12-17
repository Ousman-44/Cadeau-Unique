const by=id=>document.getElementById(id);
const form=by('form'),result=by('result'),check=by('check'),add=by('add'),recipient=by('recipient'),gift=by('gift');
let busy=false,loaded=false;
function setBusy(on){busy=on;check.disabled=add.disabled=on||!loaded;recipient.disabled=on||!loaded;gift.disabled=on;}
function show(title,message,cls=''){
  result.className='result '+cls;
  const h=document.createElement('h2'),p=document.createElement('p');
  h.textContent=title;p.textContent=message;
  result.replaceChildren(h,p);result.hidden=false;
}
function actionButton(label,fn,style='primary'){
  const b=document.createElement('button');b.type='button';b.className=style;b.textContent=label;b.onclick=fn;result.append(b);
}
function showMatchedGift(matchedGift){
  if(typeof matchedGift!=='string'||!matchedGift.trim())return;
  const wrapper=document.createElement('div'), label=document.createElement('p'), value=document.createElement('p');
  wrapper.className='matched-gift';
  label.className='matched-label';label.textContent='Cadeau déjà renseigné :';
  value.className='matched-value';value.textContent=matchedGift;
  wrapper.append(label,value);result.append(wrapper);
}
async function loadRecipients(){
  loaded=false;setBusy(true);
  try{
    const response=await fetch('/api/recipients');if(!response.ok)throw Error();
    const data=await response.json();if(!Array.isArray(data.recipients)||!data.recipients.length)throw Error();
    const first=new Option('Sélectionner un destinataire','',true,true);first.disabled=true;
    recipient.replaceChildren(first,...data.recipients.map(r=>new Option(r.name,r.id)));
    loaded=true;result.hidden=true;
  }catch{
    show('Liste indisponible','Impossible de charger les destinataires.','bad');
    actionButton('Réessayer',loadRecipients);
  }finally{setBusy(false)}
}
async function submit(action,confirmSimilar=false){
  if(busy||!loaded||!form.reportValidity())return;
  const data={recipient:recipient.value,gift:gift.value.trim(),confirmSimilar};
  setBusy(true);show('Analyse en cours…','Gemini vérifie les idées déjà enregistrées.','pending');
  try{
    const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const answer=await response.json();if(!response.ok)throw Error(answer.error||'Réessaie dans un instant.');
    switch(answer.status){
      case 'available':
        show('✓ Idée disponible','Aucun doublon détecté. Ce test n’a rien enregistré.');
        actionButton('Ajouter ce cadeau',()=>submit('add'));break;
      case 'duplicate':
        show('Cette idée est déjà prévue','Un cadeau très similaire est déjà comptabilisé. Aucun nouveau cadeau enregistré.','bad');break;
      case 'similar':
        if(action==='check'){
          show('Attention, une idée similaire existe !','Ce test n’a rien enregistré.','warn');
          showMatchedGift(answer.matchedGift);
          actionButton('Vérifier pour ajouter',()=>submit('add'),'secondary');
        }else{
          show('Attention, une idée similaire existe !','Si tu es certain que ton cadeau est différent, confirme l’ajout.','warn');
          showMatchedGift(answer.matchedGift);
          actionButton('Ajouter quand même',()=>submit('add',true));
        }
        break;
      case 'saved':
        show('✓ Cadeau ajouté !','Ton cadeau est comptabilisé et sera pris en compte lors des prochaines vérifications.');
        form.reset();break;
      default:throw Error('Réponse inattendue.');
    }
  }catch(e){show('Impossible de terminer',e.message||'Réessaie dans un instant.','bad')}
  finally{setBusy(false)}
}
form.addEventListener('submit',e=>{e.preventDefault();submit(e.submitter?.value==='add'?'add':'check')});
form.addEventListener('input',()=>{result.hidden=true});
loadRecipients();
