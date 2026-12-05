const $ = (s) => document.querySelector(s);
const modal = $('#toolModal'), toolBody = $('#toolBody'), statusBox = $('#modalStatus');
let activeTool = '', chosenFiles = [];
const toolInfo = {
 merge:['Merge PDF','Combine multiple PDF files into one document.'],
 image:['JPG to PDF','Turn JPG and PNG images into a single PDF.'],
 split:['Split PDF','Extract a page range into a new PDF.'],
 rotate:['Rotate PDF','Rotate all pages by 90, 180 or 270 degrees.'],
 text:['Text to PDF','Create a simple PDF from your text.']
};
function status(msg,type=''){statusBox.textContent=msg;statusBox.className='modal-status '+type;}
function openTool(name){
 activeTool=name;chosenFiles=[];status('');
 $('#modalTitle').textContent=toolInfo[name][0];$('#modalDesc').textContent=toolInfo[name][1];
 let accept=name==='image'?'.jpg,.jpeg,.png,image/jpeg,image/png':'.pdf,application/pdf';
 let multiple=['merge','image'].includes(name);
 let extra='';
 if(name==='split') extra='<label class="field-label">Pages to extract <input class="tool-input" id="pageRange" placeholder="Example: 1-3,5"></label><small class="field-help">Page numbers start at 1. Example extracts pages 1, 2, 3 and 5.</small>';
 if(name==='rotate') extra='<label class="field-label">Rotation <select class="tool-input" id="rotation"><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">270° clockwise</option></select></label>';
 if(name==='text') {toolBody.innerHTML='<label class="field-label">Your text <textarea class="tool-textarea" id="plainText" placeholder="Type or paste your text here..."></textarea></label><button class="tool-run" id="runTool">Create PDF</button>';$('#runTool').onclick=createTextPdf;modal.classList.add('show');modal.setAttribute('aria-hidden','false');return;}
 toolBody.innerHTML=`<div class="drop-zone"><strong>Drop your file${multiple?'s':''} here</strong><small>${multiple?'You can select multiple files.':'Select one PDF file.'}</small><label class="file-picker">Choose ${multiple?'files':'file'}<input id="fileInput" type="file" accept="${accept}" ${multiple?'multiple':''}></label><div class="selected-files" id="selectedFiles">No files selected</div></div>${extra}<button class="tool-run" id="runTool" disabled>Continue</button>`;
 $('#fileInput').addEventListener('change',e=>{chosenFiles=[...e.target.files];$('#selectedFiles').textContent=chosenFiles.length?chosenFiles.map(f=>f.name).join('\n'):'No files selected';$('#runTool').disabled=!chosenFiles.length;status('');});
 $('#runTool').onclick=runPdfTool;
 modal.classList.add('show');modal.setAttribute('aria-hidden','false');
}
function closeModal(){modal.classList.remove('show');modal.setAttribute('aria-hidden','true');}
document.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>openTool(b.dataset.open)));
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',closeModal));
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();});
function downloadBlob(bytes,name,type='application/pdf'){const blob=bytes instanceof Blob?bytes:new Blob([bytes],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
async function runPdfTool(){
 if(!window.PDFLib){status('PDF library did not load. Check your internet connection and refresh.','error');return;}
 const {PDFDocument,degrees}=PDFLib;const btn=$('#runTool');btn.disabled=true;btn.textContent='Working...';status('Processing in your browser. Please wait...');
 try{
  if(activeTool==='merge'){
   if(chosenFiles.length<2) throw Error('Please choose at least two PDF files.');
   const out=await PDFDocument.create();
   for(const f of chosenFiles){const src=await PDFDocument.load(await f.arrayBuffer());const pages=await out.copyPages(src,src.getPageIndices());pages.forEach(p=>out.addPage(p));}
   downloadBlob(await out.save(),'zeeconverter-merged.pdf');status('Your merged PDF is ready. Check your downloads.','success');
  } else if(activeTool==='image'){
   const out=await PDFDocument.create();
   for(const f of chosenFiles){if(!/^image\/(jpeg|png)$/.test(f.type))throw Error('Please select JPG or PNG images only.');const bytes=await f.arrayBuffer();const img=f.type==='image/png'?await out.embedPng(bytes):await out.embedJpg(bytes);const page=out.addPage([595.28,841.89]);const scale=Math.min(555/img.width,801/img.height);const w=img.width*scale,h=img.height*scale;page.drawImage(img,{x:(595.28-w)/2,y:(841.89-h)/2,width:w,height:h});}
   downloadBlob(await out.save(),'zeeconverter-images.pdf');status('Your PDF is ready. Check your downloads.','success');
  } else if(activeTool==='split'){
   const src=await PDFDocument.load(await chosenFiles[0].arrayBuffer());const raw=$('#pageRange').value.trim();if(!raw)throw Error('Enter the page numbers or range first.');
   const indices=new Set();raw.split(',').forEach(part=>{const p=part.trim();if(/^\d+$/.test(p))indices.add(Number(p)-1);else if(/^\d+-\d+$/.test(p)){let [a,b]=p.split('-').map(Number);if(a>b)[a,b]=[b,a];for(let i=a;i<=b;i++)indices.add(i-1);}else throw Error('Use a format like 1-3,5.');});
   const list=[...indices].sort((a,b)=>a-b);if(!list.length||list.some(i=>i<0||i>=src.getPageCount()))throw Error(`This PDF has ${src.getPageCount()} pages. Check your page numbers.`);
   const out=await PDFDocument.create();const pages=await out.copyPages(src,list);pages.forEach(p=>out.addPage(p));downloadBlob(await out.save(),'zeeconverter-pages.pdf');status('Selected pages exported to a new PDF.','success');
  } else if(activeTool==='rotate'){
   const doc=await PDFDocument.load(await chosenFiles[0].arrayBuffer());const turn=Number($('#rotation').value);doc.getPages().forEach(p=>p.setRotation(degrees((p.getRotation().angle+turn)%360)));downloadBlob(await doc.save(),'zeeconverter-rotated.pdf');status('Your rotated PDF is ready.','success');
  }
 }catch(e){status(e.message||'Something went wrong. Try another file.','error');}
 finally{btn.disabled=false;btn.textContent='Try again / process another';}
}
function createTextPdf(){
 const text=$('#plainText').value;if(!text.trim()){status('Please enter some text first.','error');return;}
 const w=window.open('','_blank');if(!w){status('Allow pop-ups to create your PDF, then try again.','error');return;}
 const safe=text.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 w.document.write(`<!doctype html><html><head><title>ZeeConverter document</title><style>body{font:14px Arial;line-height:1.7;padding:40px;white-space:pre-wrap;overflow-wrap:anywhere}@media print{body{padding:0}}</style></head><body>${safe}<script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();status('Print window opened. Choose “Save as PDF” in the print destination.','success');
}
$('#percentBtn').addEventListener('click',()=>{const a=Number($('#obtained').value),b=Number($('#total').value);if($('#obtained').value===''||$('#total').value===''||b<=0||a<0){$('#percentResult').textContent='Enter valid marks and total marks.';return;}$('#percentResult').textContent=`Percentage: ${(a/b*100).toFixed(2)}%`;});
$('#addRow').addEventListener('click',()=>{const row=document.createElement('div');row.className='gpa-row';row.innerHTML='<input type="number" min="0" step="0.1" placeholder="Grade point"><input type="number" min="1" step="1" placeholder="Credit hours">';$('#gpaRows').appendChild(row);});
$('#gpaBtn').addEventListener('click',()=>{const rows=[...document.querySelectorAll('.gpa-row')];let points=0,credits=0;for(const r of rows){const inputs=r.querySelectorAll('input'),g=Number(inputs[0].value),c=Number(inputs[1].value);if(inputs[0].value===''||inputs[1].value===''||g<0||c<=0){$('#gpaResult').textContent='Fill in a valid grade point and credit hours for every course.';return;}points+=g*c;credits+=c;}$('#gpaResult').textContent=`Estimated GPA: ${(points/credits).toFixed(2)} / 4.00`;});
$('#year').textContent=new Date().getFullYear();
$('#menuBtn').addEventListener('click',()=>document.querySelector('.nav').classList.toggle('open'));
document.querySelectorAll('.nav a').forEach(a=>a.addEventListener('click',()=>document.querySelector('.nav').classList.remove('open')));
