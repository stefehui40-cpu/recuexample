import {REGISTRARS,CASHIERS,RATES,parseIdentity,parsePeriod,dateLabel,amount,receiptData} from './core.js';
import {generatePdf} from './pdf.js';
const $=id=>document.getElementById(id),form=$('receipt-form');
let file=null,receipts=[],selectedId=null,editingId=null,nextId=1;
for(let age=12;age<=70;age++) $('age').add(new Option(`${age} ans`,age));
for(const [id,names] of [['registrar',REGISTRARS],['cashier',CASHIERS]]) {
  for(const name of [...names,'Autre nom…']) {
    const button=document.createElement('button');button.type='button';button.className='secondary wide';button.textContent=name;
    button.addEventListener('click',()=>{$(id).value=name==='Autre nom…'?'':name;$(`${id}-picker`).open=false;$(id).focus();});
    $(`${id}-choice`).append(button);
  }
}
let autoPeriod='';
function syncInlinePeriod(){
  let data;try{data=identity();}catch{}
  if(data?.period){
    $('start').value=data.period.start;$('end').value=data.period.end;
    autoPeriod=`${dateLabel(data.period.start)} au ${dateLabel(data.period.end)}`;$('period').value=autoPeriod;
  }else if(autoPeriod){
    autoPeriod='';
  }
}
function fail(error) {$('error').textContent=error.message||String(error);$('error').hidden=false;}
function identity(){const data=parseIdentity($('quick').value);if($('age').value)data.age=Number($('age').value);return data;}
function updateSummary(){
  let data=null,period=null;try{data=identity();}catch{}try{period=parsePeriod($('period').value);}catch{}
  const unit=data?RATES[data.category]:0;
  const days=period?(Date.parse(period.end)-Date.parse(period.start))/86400000:0;
  $('summary-name').textContent=data?.name||'Patient à renseigner';$('summary-receipt').textContent=`N° de reçu ${data?.receipt||'—'}`;
  $('summary-category').textContent=data?`CAT${data.category}`:'—';$('summary-unit').textContent=unit?`${amount(unit)} FCFA`:'—';$('summary-days').textContent=days?`${days} jour${days>1?'s':''}`:'—';
  const total=days&&unit?`${amount(days*unit)} FCFA`:'— FCFA';$('summary-total').textContent=total;$('mobile-total').textContent=total;
}
for(const id of ['start','end']) $(id).addEventListener('input',()=>{
  if($('start').value&&$('end').value)$('period').value=`${dateLabel($('start').value)} au ${dateLabel($('end').value)}`;
  updateSummary();
});
$('period').addEventListener('input',()=>{try{const p=parsePeriod($('period').value);$('start').value=p.start;$('end').value=p.end;}catch{}});
$('quick').addEventListener('input',()=>{$('age').value='';syncInlinePeriod();});
form.addEventListener('input',updateSummary);form.addEventListener('change',updateSummary);
function renderRecent(){
  $('recent').hidden=!receipts.length;
  $('recent-buttons').replaceChildren(...receipts.map((entry,index)=>{
    const button=document.createElement('button');button.type='button';button.className='recent-button';
    button.setAttribute('aria-label',`Modifier le reçu ${entry.data.receipt} de ${entry.data.name}`);
    button.setAttribute('aria-current',entry.id===editingId?'true':'false');
    const title=document.createElement('strong');title.textContent=`${index+1}. Reçu ${entry.data.receipt}`;
    const patient=document.createElement('span');patient.textContent=entry.data.name;
    button.append(title,patient);button.addEventListener('click',()=>editReceipt(entry.id));return button;
  }));
}
function showReceipt(id){
  selectedId=id;const entry=receipts.find(item=>item.id===id);file=entry?.file||null;
  $('result').hidden=!entry;
  if(entry){$('download').href=entry.url;$('download').download=entry.file.name;$('open-pdf').href=entry.url;$('result-label').textContent=`Reçu ${entry.data.receipt} · ${amount(entry.data.total)} FCFA · 2 exemplaires`;}
  else{$('download').removeAttribute('href');$('open-pdf').removeAttribute('href');$('result-label').textContent='';}
  $('share-status').textContent='';renderRecent();
}
function setEditing(id){
  editingId=id;const entry=receipts.find(item=>item.id===id);
  $('editing-banner').hidden=!entry;
  $('editing-label').textContent=entry?`Modification du reçu ${entry.data.receipt} · ${entry.data.name}`:'';
  renderRecent();
}
function editReceipt(id){
  const entry=receipts.find(item=>item.id===id);if(!entry)return;
  const data=entry.data;setEditing(id);showReceipt(id);
  $('quick').value=`${data.name} ${data.isn} CAT${data.category} ${data.age}ans ${data.receipt}`;
  $('period').value=`${dateLabel(data.start)} au ${dateLabel(data.end)}`;
  $('start').value=data.start;$('end').value=data.end;
  $('sex').value=data.sex;$('age').value='';$('registrar').value=data.registrar;$('cashier').value=data.cashier;
  autoPeriod='';$('error').hidden=true;updateSummary();
  form.scrollIntoView({behavior:'smooth',block:'start'});$('quick').focus({preventScroll:true});
}
$('cancel-edit').addEventListener('click',()=>{setEditing(null);form.reset();autoPeriod='';updateSummary();});
form.addEventListener('submit',async event=>{
  event.preventDefault();$('error').hidden=true;
  try {
    const input={...identity(),...parsePeriod($('period').value),sex:$('sex').value,registrar:$('registrar').value,cashier:$('cashier').value};
    const data=receiptData(input);$('generate').disabled=true;$('generate').textContent='Création du PDF…';
    const bytes=await generatePdf(data);
    const newFile=new File([bytes],`Recu_${data.receipt}.pdf`,{type:'application/pdf'});
    const newUrl=URL.createObjectURL(newFile);
    const replacement=receipts.find(entry=>entry.id===editingId);
    if(replacement){URL.revokeObjectURL(replacement.url);receipts=receipts.filter(entry=>entry!==replacement);}
    const entry={id:replacement?.id||nextId++,data,file:newFile,url:newUrl};
    receipts.unshift(entry);
    while(receipts.length>3){const removed=receipts.pop();URL.revokeObjectURL(removed.url);}
    setEditing(null);showReceipt(entry.id);
    form.reset();autoPeriod='';for(const details of form.querySelectorAll('details'))details.open=false;updateSummary();
    $('result').scrollIntoView({behavior:'smooth',block:'center'});$('result').focus({preventScroll:true});
  }catch(error){fail(error);$('error').scrollIntoView({behavior:'smooth',block:'center'});}
  finally{$('generate').disabled=false;$('generate').innerHTML='Générer le reçu PDF <span aria-hidden="true">↗</span>';}
});
$('share').addEventListener('click',async()=>{
  if(!file)return;
  try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Reçu PDF'});$('share-status').textContent='';}
    else{$('share-status').textContent='Téléchargez ou ouvrez le PDF, puis utilisez le partage de votre appareil.';}}
  catch(error){if(error.name!=='AbortError')$('share-status').textContent='Le partage n’a pas abouti. Vous pouvez télécharger le PDF.';}
});
$('discard').addEventListener('click',()=>{
  const entry=receipts.find(item=>item.id===selectedId);if(!entry)return;
  URL.revokeObjectURL(entry.url);receipts=receipts.filter(item=>item!==entry);
  if(editingId===entry.id){setEditing(null);form.reset();autoPeriod='';updateSummary();}
  showReceipt(receipts[0]?.id||null);
});
window.addEventListener('pagehide',()=>{for(const entry of receipts)URL.revokeObjectURL(entry.url);receipts=[];selectedId=null;editingId=null;file=null;});
window.addEventListener('pageshow',()=>updateSummary());
if('serviceWorker' in navigator){
  let reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    const hasInput=['quick','period','registrar'].some(id=>$(id).value.trim())||$('cashier').value!==$('cashier').defaultValue||file;
    if(hasInput){$('offline').textContent='Mise à jour prête : actualisez après votre reçu';return;}
    if(!reloading){reloading=true;location.reload();}
  });
  navigator.serviceWorker.register(new URL('./sw.js',import.meta.url),{updateViaCache:'none'}).then(registration=>{
    registration.update().catch(()=>{});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)registration.update().catch(()=>{});});
    return navigator.serviceWorker.ready;
  }).then(()=>{$('offline').textContent='Disponible hors connexion · v14';}).catch(()=>{$('offline').textContent='Connexion requise · v14';});
}
updateSummary();
