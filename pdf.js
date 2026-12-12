import {dateLabel,amount} from './core.js';
let assets;
async function loadAssets() {
  if(!assets) assets=Promise.all(['template.png','ReceiptSans.ttf'].map(async name=>{
    const response=await fetch(new URL(`./${name}`,import.meta.url));
    if(!response.ok) throw Error('Le modèle PDF n’est pas disponible. Ouvrez l’application une première fois avec une connexion.');
    return new Uint8Array(await response.arrayBuffer());
  })).catch(error=>{assets=null;throw error;});
  return assets;
}
export async function generatePdf(data) {
  const {PDFDocument,StandardFonts,rgb}=globalThis.PDFLib;
  if(!PDFDocument||!globalThis.fontkit||!globalThis.qrcode) throw Error('Le générateur n’est pas chargé. Rechargez l’application avec une connexion.');
  const [background,fontBytes]=await loadAssets(), doc=await PDFDocument.create();
  doc.registerFontkit(globalThis.fontkit);
  const font=await doc.embedFont(fontBytes,{subset:true}),headingFont=await doc.embedFont(StandardFonts.HelveticaBold),image=await doc.embedPng(background),page=doc.addPage([595,842]);
  page.drawImage(image,{x:0,y:0,width:595,height:842});
  const black=rgb(0,0,0),slate=rgb(76/255,89/255,107/255);
  const metrics=globalThis.fontkit.create(fontBytes),numberCap=metrics.glyphForCodePoint(78).bbox;
  function receiptNumber(value,dy) {
    const label=`N° ${value}`,size=Math.min(8.715,8.715*162/font.widthOfTextAtSize(label,8.715));
    if(size<6.4) throw Error('Le numéro est trop long pour le modèle.');
    let x=316;
    const y=842-52-dy;
    for(const ch of label) {
      // Align actual digit outlines to N, including round-glyph overshoot.
      const box=metrics.glyphForCodePoint(ch.codePointAt(0)).bbox;
      const scale=/[0-9]/.test(ch)?(numberCap.maxY-numberCap.minY)/(box.maxY-box.minY):1;
      const offset=/[0-9]/.test(ch)?(numberCap.minY-box.minY*scale)*size/metrics.unitsPerEm:0;
      page.pushOperators(globalThis.PDFLib.pushGraphicsState(),globalThis.PDFLib.concatTransformationMatrix(1,0,0,scale,0,y*(1-scale)+offset));
      page.drawText(ch,{x,y,size,font,color:slate});
      page.pushOperators(globalThis.PDFLib.popGraphicsState());
      x+=font.widthOfTextAtSize(ch,size);
    }
  }
  function text(value,x,baseline,size=8.925,maxWidth=Infinity,color=black) {
    value=String(value);
    for(const ch of value) if(!font.getCharacterSet().includes(ch.codePointAt(0))) throw Error(`Le caractère « ${ch} » n’est pas pris en charge dans le reçu.`);
    const actualWidth=font.widthOfTextAtSize(value,size);
    const adjusted=actualWidth>maxWidth?size*maxWidth/actualWidth:size;
    if(adjusted<6.4) throw Error('Un texte est trop long pour le modèle. Abrégez le nom ou le numéro concerné.');
    page.drawText(value,{x,y:842-baseline,size:adjusted,font,color});
  }
  text(data.issued.short,24.5,21,8,140);
  const qr=globalThis.qrcode(0,'M');qr.addData(data.receipt,'Numeric');qr.make();
  function drawQr(top) {
    const count=qr.getModuleCount(),size=60,cell=size/(count+8),x=448.5;
    page.drawRectangle({x,y:842-top-size,width:size,height:size,color:rgb(1,1,1)});
    for(let row=0;row<count;row++) for(let col=0;col<count;col++) if(qr.isDark(row,col)) page.drawRectangle({x:x+(col+4)*cell,y:842-top-(row+5)*cell,width:cell+.005,height:cell+.005,color:black});
  }
  for(const [dy,info,table] of [[0,205.5,261.5],[317,530,586]]) {
    // Mask only the raster title: keep “Undefined” and the full cut line visible.
    page.drawRectangle({x:313,y:842-42-dy,width:71,height:dy?22:17,color:rgb(1,1,1)});
    page.drawText('REÇU',{x:316,y:842-39-dy,size:12.3,font:headingFont,color:black});
    // Move the complete number line down to clear the title's cedilla.
    page.drawRectangle({x:315,y:842-50-dy,width:12,height:9,color:rgb(1,1,1)});
    receiptNumber(data.receipt,dy);drawQr(24.4+dy);
    const lines=[`Mode de paiement : Espèces`,`Date de paiement : ${data.paid.date} , ${data.paid.time}`,`Date d’émission ${data.issued.date} , ${data.issued.time}`,`Montant total : ${amount(data.total)} FCFA`,`Montant reçu : ${amount(data.total)} FCFA`,`Monnaie : 0 FCFA`];
    lines.forEach((line,i)=>text(line,316,106+i*15+dy,8.925,235,slate));
    text(data.name,99.2,info+12,8.925,208);
    text(`${data.isn} / ${data.sex}`,78.8,info+26.3,8.925,228);
    text(`${data.age} ans/ 0 mois / 0 jour (s)`,145.7,info+40.6,8.925,163);
    text(data.registrar,392.4,info+26.3,8.925,185);
    text(data.cashier,387.9,info+40.6,8.925,190);
    text(`HOSPITALISATION GYNECOLOGIE CAT ${data.category}/ GOP. du ${dateLabel(data.start)} au`,92,table+39,7.995,260);
    text(dateLabel(data.end),92,table+51,7.995,260);
    text(`${amount(data.unit)} FCFA`,364,table+45,7.995,48);
    text(data.days,431,table+45,7.995,13);
    text(`${amount(data.total)} FCFA`,512,table+45,7.995,64);
  }
  doc.setTitle(`Reçu ${data.receipt}`);doc.setCreator('Reçus · Gynécologie');
  doc.setCreationDate(new Date());doc.setModificationDate(new Date());
  return doc.save();
}
