"use strict";
/* v3: сквозной проект, цели и задачи, универсальный предпросмотр документов.
   Данные хранятся в прежнем ключе pp06_student_v1 для совместимости с v2. */
const PROJECTS = [
  {name:'Система учёта заявок технической поддержки',obj:'систему обработки заявок сотрудников, статусов и сроков реакции'},
  {name:'Информационная система учёта оборудования',obj:'систему инвентаризации оборудования и учёта его обслуживания'},
  {name:'Веб-приложение учёта сотрудников и доступа',obj:'веб-приложение с ролями пользователей и разграничением доступа'},
  {name:'Система учёта товаров и складских остатков',obj:'систему складского учёта и контроля движения товаров'},
  {name:'Электронная библиотека учебных материалов',obj:'каталог учебных материалов с поиском и карточками документов'},
  {name:'Система бронирования кабинетов и ресурсов',obj:'систему бронирования помещений, расписания и доступных ресурсов'},
  {name:'CRM для небольшой организации',obj:'систему учёта клиентов, обращений и сделок'},
  {name:'Система мониторинга состояния ИТ-оборудования',obj:'панель мониторинга состояния оборудования и регистрации инцидентов'},
  {name:'Информационная система кадрового учёта',obj:'систему кадровых записей и согласованных пользовательских ролей'},
  {name:'Система регистрации и анализа ошибок ПО',obj:'систему регистрации, диагностики и контроля устранения дефектов'},
  {name:'Сайт организации с панелью администратора',obj:'сайт с административными функциями, управлением контентом и журналом изменений'},
  {name:'Система учёта заказов и услуг',obj:'систему регистрации заказов, статусов исполнения и отчётности'}
];
const PROJECT_OTHER='__own__';
const PP06_printExisting=window.printDoc;
const PP06_oldInit=window.init;
const PP06_oldSaveStudent=window.saveStudent;
const PP06_oldImportStudent=window.importStudent;
let activePreview=[];
function getProjectObject(){let p=PROJECTS.find(x=>x.name===st.project);return p?.obj||(st.project?'проект «'+st.project+'»':'выбранную информационную систему')}
function projectGoal(){return 'Получить практический опыт внедрения, сопровождения, проверки надёжности и документирования ' + getProjectObject() + ' в условиях производственной практики.'}
function dayGoal(i){const tasks=dayTasks(i);let titles=tasks.map(t=>activeSchedule().topics[t.id].title);return (titles.length===1?titles[0]:'Выполнить этапы: '+titles.join('; '))+' применительно к проекту «'+(st.project||'тема не выбрана')+'».'}
function dayObjectives(i){const tasks=dayTasks(i);let a=[];for(const t of tasks){const guide=topicGuide(t.id);a.push(guide[0]);a.push('Оформить результат: '+guide[1]);}a.push('Зафиксировать выполненные действия, созданные материалы и подтверждения в дневнике практики.');return [...new Set(a)]}
function fillProjectSelector(){const sel=$('projectSelect');if(!sel)return;let chosen=PROJECTS.find(p=>p.name===st.project);sel.innerHTML='<option value="">— Выберите тему проекта —</option>'+PROJECTS.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('')+`<option value="${PROJECT_OTHER}">Другая тема — введу свою</option>`;sel.value=chosen?String(PROJECTS.indexOf(chosen)):(st.project?PROJECT_OTHER:'');$('ownProjectWrap').classList.toggle('hidden',sel.value!==PROJECT_OTHER);$('project').value=st.project||'';$('projectHint').textContent=sel.value===PROJECT_OTHER?'Введите и сохраните свою тему. Она попадёт в цели, задания и документы.':sel.value===''?'Сначала выберите тему: цели и задачи затем сформируются автоматически.':'Проект выбран. Цели и задачи по каждому дню сформированы автоматически.'}
function changeProjectSelection(){let v=$('projectSelect').value;st.project=v===PROJECT_OTHER?'':v===''?'':PROJECTS[Number(v)].name;$('project').value=st.project;saveStudent();fillProjectSelector();renderDays();}
window.init=function(){PP06_oldInit();fillProjectSelector()};
window.importStudent=async function(f){if(!f)return;await PP06_oldImportStudent(f);fillProjectSelector()};
function pp06CompactPrintHTML(html,type){
 if(!['timesheet','themes'].includes(type))return html;
 let cls='pp06-onepage '+(type==='themes'?'pp06-themes':type==='timesheet'?'pp06-timesheet':'pp06-diary');
 return html.replace(/class="box paper"/g,'class="box paper '+cls+'"');
}
function pp06TitlePage(type){
 const identity=profileIdentity();
 const fio=identity.fio;
 const group=identity.group;
 const safeFio=esc(fio), safeGroup=esc(group);
 const fitText=(text,maxWidth)=>{
  const base=14,min=3.5;
  try{
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
   ctx.font=`${base*96/72}px "Times New Roman", Times, serif`;
   const width=ctx.measureText(text).width*72/96;
   const target=maxWidth*0.98;
   const size=width>target?Math.max(min,base*target/width):base;
   return {size,force:(width*size/base)>maxWidth};
  }catch(e){return {size:base,force:false}}
 };
 const svgText=(x,y,text,anchor='start',maxWidth=240)=>{
  if(!text)return '';
  const fit=fitText(text,maxWidth);
  const squeeze=fit.force?` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"`:'';
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Times New Roman, Times, serif" font-size="${fit.size}" font-weight="normal" fill="#000"${squeeze}>${text}</text>`;
 };
 let file='', overlays='';
 if(type==='diary'){
  file='title-pages/diary.png';
  overlays=svgText(311.9,538.0,`Студента группы ${safeGroup} с/о`,'start',241)+svgText(311.9,554.1,safeFio,'start',241);
 }else if(type==='reports'){
  file='title-pages/reports.png';
  overlays=svgText(285.0,392.2,`: ${safeFio}`,'start',295)+svgText(319.0,420.7,`${safeGroup} группа`,'middle',137);
 }else{
  file='title-pages/final.png';
  overlays=svgText(285.0,342.9,`: ${safeFio}`,'start',295)+svgText(319.0,399.9,`${safeGroup} группа`,'middle',130.0);
 }
 const orgName=esc(String(st.orgSupervisor||'').trim());
 const collegeName=esc(String(st.collegeSupervisor||'').trim());
 const baseName=String(st.org||'').trim();
 const projectName=String(st.project||'').trim();
 if(type==='diary'){
  if(baseName)overlays+=svgText(297.6,500.0,`База практики: ${esc(baseName)}`,'middle',450);
  if(projectName)overlays+=svgText(297.6,516.0,`Проект: ${esc(projectName)}`,'middle',450);
  if(orgName)overlays+=`<rect x="310" y="573" width="205" height="16" fill="white"/>`+svgText(311.9,585.0,orgName,'start',200);
  if(collegeName)overlays+=`<rect x="310" y="623" width="205" height="16" fill="white"/>`+svgText(311.9,635.0,collegeName,'start',200);
 }else if(type==='reports'){
  if(baseName)overlays+=svgText(297.6,470.0,`База практики: ${esc(baseName)}`,'middle',450);
  if(projectName)overlays+=svgText(297.6,486.0,`Проект: ${esc(projectName)}`,'middle',450);
  if(orgName)overlays+=`<rect x="257" y="550" width="145" height="16" fill="white"/>`+svgText(258,562.0,orgName,'start',140);
  if(collegeName)overlays+=`<rect x="347" y="577" width="115" height="16" fill="white"/>`+svgText(348,589.0,collegeName,'start',110);
 }else{
  if(baseName)overlays+=svgText(297.6,470.0,`База практики: ${esc(baseName)}`,'middle',450);
  if(projectName)overlays+=svgText(297.6,486.0,`Проект: ${esc(projectName)}`,'middle',450);
  if(orgName)overlays+=`<rect x="257" y="501" width="145" height="16" fill="white"/>`+svgText(258,513.0,orgName,'start',140);
  if(collegeName)overlays+=`<rect x="347" y="528" width="115" height="16" fill="white"/>`+svgText(348,540.0,collegeName,'start',110);
 }
 return `<section class="pp06-title-sheet pp06-title-image"><img class="pp06-title-image-bg" src="${file}" alt=""><svg class="pp06-title-overlay" viewBox="0 0 595.3 841.9" preserveAspectRatio="none" aria-hidden="true">${overlays}</svg></section>`;
}
function replacePrintWithCapture(type){
 saveStudent();
 if(type==='diaryTitle')return pp06TitlePage('diary');
 if(type==='reportsTitle')return pp06TitlePage('reports');
 if(type==='finalTitle')return pp06TitlePage('final');
 if(type==='workSchedule'){
  /* В графике оставляем только две страницы самого графика.
     Страницы с «представлением в приказ» и приказными распоряжениями исключены. */
  return [1,2].map(i=>`<section class="box paper pp06-schedule-page"><img src="schedule-pages/page-${i}.png" alt="График производственной практики, страница ${i}"></section>`).join('');
 }
 const current=window.print,area=$('printArea');
 try{window.print=()=>{};PP06_printExisting(type);return pp06CompactPrintHTML(area.innerHTML,type)}
 finally{window.print=current;area.classList.add('hidden');document.querySelectorAll('main>.box').forEach(x=>{if(x.id!=='previewPanel')x.classList.remove('hidden')})}
}
const PRINT_TYPES=[
 ['diaryTitle','Титульный лист дневника'],
 ['certificate','Справка'],
 ['timesheet','Табель учёта'],
 ['themes','Тематический план'],
 ['attestation','Аттестационный лист'],
 ['assessment','Оценочная ведомость'],
 ['info','Информационная карта'],
 ['reportsTitle','Титульный лист отчётов'],
 ['daily','Отчёты за все дни практики'],
 ['finalTitle','Титульный лист итогового отчёта'],
 ['final','Итоговый отчёт'],
 ['orgInfo','Информация об организации']
];
function previewDocument(type){showPreview([type]);}
function previewAll(){showPreview(PRINT_TYPES.map(p=>p[0]));}
function showPreview(types){activePreview=types.slice();const titles=Object.fromEntries(PRINT_TYPES);let h=types.map((type,i)=>`<div class="doc-preview-header"><b>${i+1}. ${esc(titles[type])}</b></div>`+replacePrintWithCapture(type)).join('');$('previewContent').innerHTML=h;$('previewCaption').textContent=types.length===1?titles[types[0]]:'Комплект из 12 разделов в заданном порядке; график практики в комплект не включён, отчёты — по одной форме на каждый день практики.';$('previewPanel').classList.remove('hidden');$('previewPanel').scrollIntoView({behavior:'smooth',block:'start'});}
function closePreview(){$('previewPanel').classList.add('hidden');}
function printPreview(){if(!activePreview.length)return;$('printArea').innerHTML=$('previewContent').innerHTML;$('printArea').classList.remove('hidden');document.body.classList.add('printing-pp06');try{window.print()}finally{document.body.classList.remove('printing-pp06');$('printArea').classList.add('hidden')}}
/* Все прежние кнопки «Печать» теперь показывают предварительный просмотр. */
window.printDoc=previewDocument;
init();
