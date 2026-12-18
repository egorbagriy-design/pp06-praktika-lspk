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
let ownTopicTimer=null;
/* ---------- вид практики: производственная / учебная ---------- */
const PRACTICE_CONFIG = {
  production: {
    kind: 'производственная',
    kindDative: 'производственной',
    titleDiary: 'ДНЕВНИК ПРОИЗВОДСТВЕННОЙ ПРАКТИКИ',
    titleFinal: 'ИТОГОВЫЙ ОТЧЁТ ПО ПРОИЗВОДСТВЕННОЙ ПРАКТИКЕ',
    titleAttest: 'АТТЕСТАЦИОННЫЙ ЛИСТ ПО ПРОИЗВОДСТВЕННОЙ ПРАКТИКЕ',
    docs: [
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
    ],
    titlePages: {diary:'diary.png', reports:'reports.png', final:'final.png'},
    printLabels: ['Дневник','Справка','Табель','Тематический план','Аттестационный лист','Оценочная ведомость','Информационная карта','Отчёты','Отчёты за все дни','Итоговый отчёт','Итоговый отчёт','Информация об организации']
  },
  stud: {
    kind: 'учебная',
    kindDative: 'учебной',
    titleDiary: 'ДНЕВНИК ПО УЧЕБНОЙ ПРАКТИКЕ',
    titleFinal: 'ИТОГОВЫЙ ОТЧЁТ ПО УЧЕБНОЙ ПРАКТИКЕ',
    titleAttest: 'АТТЕСТАЦИОННЫЙ ЛИСТ ПО УЧЕБНОЙ ПРАКТИКЕ',
    docs: [
      ['diaryTitle','Титульный лист дневника'],
      ['attendance','Учёт прохождения учебной практики'],
      ['themes','Тематический план'],
      ['gradebook','Ведомость учёта выполнения практики'],
      ['reportsTitle','Титульный лист отчётов'],
      ['daily','Отчёты за все дни практики'],
      ['finalTitle','Титульный лист итогового отчёта'],
      ['final','Итоговый отчёт']
    ],
    titlePages: {diary:'diary.png', reports:'reports.png', final:'final.png'},
    printLabels: ['Дневник','Учёт прохождения','Тематический план','Ведомость','Отчёты','Отчёты за все дни','Итоговый отчёт','Итоговый отчёт']
  }
};
function getPracticeConfig(){
  /* Набор документов берётся из practiceType(): загруженный график задаёт вид
     практики сам, ручное значение st.practiceType тогда игнорируется. */
  return PRACTICE_CONFIG[practiceType()];
}
function getProjectObject(){let p=PROJECTS.find(x=>x.name===st.project);return p?.obj||(st.project?'проект «'+st.project+'»':'выбранную информационную систему')}
function projectGoal(){return 'Получить практический опыт внедрения, сопровождения, проверки надёжности и документирования ' + getProjectObject() + ' в условиях ' + practiceKindDative() + ' практики.'}
function dayGoal(i){const tasks=dayTasks(i);let titles=tasks.map(t=>activeSchedule().topics[t.id].title);return (titles.length===1?titles[0]:'Выполнить этапы: '+titles.join('; '))+' применительно к проекту «'+(st.project||'тема не выбрана')+'».'}
function dayObjectives(i){const tasks=dayTasks(i);let a=[];for(const t of tasks){const guide=topicGuide(t.id);a.push(guide[0]);a.push('Оформить результат: '+guide[1]);}a.push('Зафиксировать выполненные действия, созданные материалы и подтверждения в дневнике практики.');return [...new Set(a)]}
/* Поле #project — источник истины для темы. Список #projectSelect — быстрый выбор.
   Wrap всегда виден, поэтому свою тему можно вписать сразу, не трогая select. */
function fillProjectSelector(){const sel=$('projectSelect');if(!sel)return;let chosen=PROJECTS.find(p=>p.name===st.project);let own=st.projectMode==='own'||(st.project&&!chosen);sel.innerHTML='<option value="">— Выберите тему проекта из списка —</option>'+PROJECTS.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('')+`<option value="${PROJECT_OTHER}">Другая тема — введу свою</option>`;sel.value=own?PROJECT_OTHER:(chosen?String(PROJECTS.indexOf(chosen)):'');const inp=$('project');if(inp&&document.activeElement!==inp)inp.value=st.project||'';const hint=$('projectHint');if(hint)hint.textContent=own?(st.project?'Своя тема сохранена: она попадёт в цели, задания и документы.':'Впишите свою тему — она попадёт в цели, задания и документы.'):chosen?'Проект выбран. Цели и задачи по каждому дню сформированы автоматически.':'Сначала выберите тему из списка или впишите свою — цели и задачи сформируются автоматически.'}
function setOwnTopic(){const inp=$('project');if(!inp)return;st.project=inp.value;st.projectMode=inp.value.trim()?'own':'';const sel=$('projectSelect');if(sel)sel.value=inp.value.trim()?PROJECT_OTHER:'';saveStudent();fillProjectHintOnly();clearTimeout(ownTopicTimer);ownTopicTimer=setTimeout(renderDays,350)}
/* Обновляет только подпись, не трогая значение поля (чтобы не сбивать курсор). */
function fillProjectHintOnly(){const hint=$('projectHint'),inp=$('project'),sel=$('projectSelect');if(!hint||!inp||!sel)return;let chosen=PROJECTS.find(p=>p.name===st.project);hint.textContent=sel.value===PROJECT_OTHER?(st.project?'Своя тема сохранена: она попадёт в цели, задания и документы.':'Впишите свою тему — она попадёт в цели, задания и документы.'):chosen?'Проект выбран. Цели и задачи по каждому дню сформированы автоматически.':'Сначала выберите тему из списка или впишите свою — цели и задачи сформируются автоматически.'}
function changeProjectSelection(){const sel=$('projectSelect'),inp=$('project');if(!sel)return;let v=sel.value;if(v===PROJECT_OTHER){st.projectMode='own';if(inp)inp.focus();}else if(v===''){st.projectMode='';st.project='';if(inp)inp.value='';}else{st.projectMode='';st.project=PROJECTS[Number(v)].name;if(inp)inp.value=st.project;}saveStudent();fillProjectSelector();renderDays();}
window.init=function(){PP06_oldInit();fillProjectSelector();renderDocButtons()};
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
 const fitText=(text,maxWidth,base=14)=>{
  const min=3.5;
  try{
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
   ctx.font=`${base*96/72}px "Times New Roman", Times, serif`;
   const width=ctx.measureText(text).width*72/96;
   const target=maxWidth*0.98;
   const size=width>target?Math.max(min,base*target/width):base;
   return {size,force:(width*size/base)>maxWidth};
  }catch(e){return {size:base,force:false}}
 };
 const svgText=(x,y,text,anchor='start',maxWidth=240,opts={})=>{
  if(!text)return '';
  const base=opts.size||14,weight=opts.weight||'normal';
  const fit=fitText(text,maxWidth,base);
  const squeeze=fit.force?` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"`:'';
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Times New Roman, Times, serif" font-size="${fit.size}" font-weight="${weight}" fill="#000"${squeeze}>${text}</text>`;
 };
 /* Сканы титульных листов содержат напечатанный текст «ПМ.06 …», вид практики,
    специальность и год. Белые плашки закрывают эти строки, а поверх них
    печатается динамический текст из активной практики и её вида. */
 const white=(x,y,w,h)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>`;
 const CX=318.6; // оптическая центровка строк исходных макетов
 /* В заголовках нужен родительный падеж («по производственной практике»),
    practiceKind() даёт именительный — «производственная» звучало бы ошибочно. */
 const kindUp=practiceKindDative().toUpperCase();
 const mod=esc(pp06ModuleLabel());
 const spec=esc(practiceSpecialty());
 const yr=esc(practiceYear());
 let file='', overlays='';
 if(type==='diary'){
  file='title-pages/diary.png?v=20261214m';
  /* Белые плашки с запасом: строки «по … практике», «ПМ.06 …» и «специальность …»
     закрываются полностью, чтобы при любом кэше/шрифте не оставалось видимых
     обрывков старой надписи (в т.ч. «ГРАФИК ПРОИЗВОДСТВЕННОЙ ПРАКТИКИ»). */
  overlays=white(150,307,396,19)+svgText(CX,322,`по ${practiceKindDative()} практике`,'middle',186,{size:12})
   +white(150,326,396,17)+svgText(CX,338.5,mod.toUpperCase(),'middle',348,{size:11})
   +white(88,343,462,17)+svgText(CX,355,`специальность ${spec}`,'middle',436,{size:12});
  /* Блок «Студента группы … / ФИО / руководители» — правая колонка макета.
     ФИО и руководителей печатаем на новых строках, чтобы не налезать на фоновый текст. */
  overlays+=svgText(311.9,538.0,`Студента группы ${safeGroup} с/о`,'start',241)+svgText(311.9,552.0,safeFio,'start',241);
  /* Год в макете — второй строкой под словом «Ленинградская»; закрываем только его. */
  if(yr!=='2026')overlays+=white(296,761,44,12)+svgText(CX,770,yr,'middle',32,{size:11});
 }else if(type==='reports'){
  file='title-pages/reports.png?v=20261214m';
  overlays=white(147,263,343,18)+svgText(CX,277.5,`ОТЧЕТЫ ПО ${kindUp} ПРАКТИКЕ`,'middle',335,{size:13,weight:'bold'})
   +white(161,289.5,315,16)+svgText(CX,301.5,mod,'middle',307,{size:12})
   +white(97,437.5,443,16)+svgText(CX,449.5,`специальности ${spec}`,'middle',435,{size:12});
  /* «студента(ки)» на фоне заканчивается на x≈279 — ФИО печатаем сразу за ним, без двоеточия. */
  overlays+=svgText(285.0,392.2,safeFio,'start',295)+svgText(319.0,420.7,`${safeGroup} группа`,'middle',137);
  if(yr!=='2026')overlays+=white(301,762,36,14)+svgText(CX,773.5,yr,'middle',32,{size:11});
 }else{
  file='title-pages/final.png?v=20261214m';
  overlays=white(110,238.5,417,19)+svgText(CX,253.5,`ИТОГОВЫЙ ОТЧЕТ ПО ${kindUp} ПРАКТИКЕ`,'middle',409,{size:13,weight:'bold'})
   +white(128,265,387,15.5)+svgText(CX,276.5,mod.toUpperCase(),'middle',379,{size:11.5})
   +white(97,416.5,443,16)+svgText(CX,428.5,`специальности ${spec}`,'middle',435,{size:12});
  /* «студента(ки)» на фоне до x≈275 — ФИО печатаем сразу за ним, без двоеточия. */
  overlays+=svgText(281.0,342.9,safeFio,'start',299)+svgText(319.0,399.9,`${safeGroup} группа`,'middle',130.0);
  if(yr!=='2026')overlays+=white(301,760,36,14)+svgText(CX,772,yr,'middle',32,{size:11});
 }
 const orgName=esc(String(st.orgSupervisor||'').trim());
 const collegeName=esc(String(st.collegeSupervisor||'').trim());
 const baseName=String(st.org||'').trim();
 const projectName=String(st.project||'').trim();
 /* ФИО руководителей — над линией подписи (поле для подписи на скане):
    diary: линии y=586.8 и y=635.3, x=311.4..458.8;
    reports: y=561.1 (365.2..442.2) и y=588.7 (347.0..438.1);
    final:   y=512.6 и y=540.2 — те же поля. Текст подгоняется по ширине поля. */
 if(type==='diary'){
  if(baseName)overlays+=svgText(297.6,500.0,`База практики: ${esc(baseName)}`,'middle',450,{size:9});
  if(projectName)overlays+=svgText(297.6,516.0,`Проект: ${esc(projectName)}`,'middle',450,{size:10});
  if(orgName)overlays+=svgText(311.4,584.5,orgName,'start',146,{size:10});
  if(collegeName)overlays+=svgText(311.4,633.0,collegeName,'start',146,{size:10});
 }else if(type==='reports'){
  if(baseName)overlays+=svgText(297.6,470.0,`База практики: ${esc(baseName)}`,'middle',450,{size:9});
  if(projectName)overlays+=svgText(297.6,486.0,`Проект: ${esc(projectName)}`,'middle',450,{size:10});
  if(orgName)overlays+=svgText(403.7,558.8,orgName,'middle',76,{size:7.5});
  if(collegeName)overlays+=svgText(392.5,586.4,collegeName,'middle',90,{size:7.5});
 }else{
  if(baseName)overlays+=svgText(297.6,470.0,`База практики: ${esc(baseName)}`,'middle',450,{size:9});
  if(projectName)overlays+=svgText(297.6,486.0,`Проект: ${esc(projectName)}`,'middle',450,{size:10});
  if(orgName)overlays+=svgText(403.7,510.3,orgName,'middle',76,{size:7.5});
  if(collegeName)overlays+=svgText(392.5,537.9,collegeName,'middle',90,{size:7.5});
 }
 return `<section class="pp06-title-sheet pp06-title-image"><img class="pp06-title-image-bg" src="${file}" alt=""><svg class="pp06-title-overlay" viewBox="0 0 595.3 841.9" preserveAspectRatio="none" aria-hidden="true">${overlays}</svg></section>`;
}
function replacePrintWithCapture(type){
 saveStudent();
 if(type==='diaryTitle')return pp06TitlePage('diary');
 if(type==='reportsTitle')return pp06TitlePage('reports');
 if(type==='finalTitle')return pp06TitlePage('final');
 if(type==='workSchedule'){
  return [1,2].map(i=>`<section class="box paper pp06-schedule-page"><img src="schedule-pages/page-${i}.png?v=20261214m" alt="График практики, страница ${i}"></section>`).join('');
 }
 if(type==='attendance'){
  return pp06AttendancePage();
 }
 if(type==='gradebook'){
  return pp06GradebookPage();
 }
 const current=window.print,area=$('printArea');
 try{window.print=()=>{};PP06_printExisting(type);return pp06CompactPrintHTML(area.innerHTML,type)}
 finally{window.print=current;area.classList.add('hidden');document.querySelectorAll('main>.box').forEach(x=>{if(x.id!=='previewPanel')x.classList.remove('hidden')})}
}
function pp06AttendancePage(){
 const S=activeSchedule(),d=S.days||[],e=esc;
 let rows=d.map((dd,i)=>{
  const hrs=S.slots.filter(s=>s.day===i).length;
  return `<tr><td>${i+1}</td><td>${date(dd.date)}</td><td>${hrs} ч.</td><td>___________</td></tr>`;
 });
 return `<section class="box paper"><h2>УЧЁТ ПРОХОЖДЕНИЯ ${practiceKindDative().toUpperCase()} ПРАКТИКИ</h2>
 <p>Студент: <b>${esc(profileFio())}</b> · Группа: <b>${esc(profileGroup())}</b></p>
 <table><thead><tr><th>№</th><th>Дата</th><th>Акад. часы</th><th>Отметка и подпись</th></tr></thead><tbody>${rows.join('')}</tbody></table>
 <p>Итого: ${slots().length} часов. Период: ${d.length?date(d[0].date)+' — '+date(d.at(-1).date):'не указан'}</p></section>`;
}
function pp06GradebookPage(){
 const S=activeSchedule(),e=esc;
 let rows=(S.topics||[]).map((t,i)=>{
  const hrs=t.hours||S.slots.filter(s=>s.topic===i).length;
  return `<tr><td>${i+1}</td><td>${esc(t.title)}</td><td>${hrs} ч.</td><td>______</td></tr>`;
 });
 return `<section class="box paper"><h2>ВЕДОМОСТЬ УЧЁТА ВЫПОЛНЕНИЯ ${practiceKindDative().toUpperCase()} ПРАКТИКИ</h2>
 <p>Студент: <b>${esc(profileFio())}</b> · Группа: <b>${esc(profileGroup())}</b></p>
 <table><thead><tr><th>№</th><th>Виды работ и темы</th><th>Часы</th><th>Оценка</th></tr></thead><tbody>${rows.join('')}</tbody></table>
 <p>Итого: ${slots().length} часов</p></section>`;
}
/* Набор документов зависит от вида практики (производственная / учебная). */
function getDocList(){return getPracticeConfig().docs;}
/* Смена вида практики перестраивает статус плана, день (цель формулируется по виду
   практики) и открытый предпросмотр. Введённый текст уже сохранён в st.reports. */
function refreshPracticeTypeUi(){
 renderDocButtons();
 const ps=$('planStatus');
 if(ps&&typeof planStatusHtml==='function')ps.innerHTML=planStatusHtml();
 if(typeof renderDays==='function')renderDays();
 const cap=$('previewCaption');
 if(cap&&!$('previewPanel').classList.contains('hidden'))previewAll();
}
function setPracticeType(t,manual){
 t=(t==='stud')?'stud':'production';
 st.practiceType=t;
 st.practiceTypeManual=manual!==false;
 localStorage.setItem(KEY,JSON.stringify(st));
 refreshPracticeTypeUi();
}
/* Вернуть вид практики, который задаёт загруженный график. */
function setPracticeTypeAuto(){
 st.practiceTypeManual=false;
 const auto=schedulePracticeType();
 if(auto)st.practiceType=auto;
 localStorage.setItem(KEY,JSON.stringify(st));
 refreshPracticeTypeUi();
}
/* Кнопки вида практики есть в двух местах: в разделе «Мой профиль» (сразу под
   загрузкой графика) и в разделе документов. Обе наборы обслуживает один код. */
const PRACTICE_TYPE_PROD=['btnTypeProduction','btnTypeProductionTop'];
const PRACTICE_TYPE_STUD=['btnTypeStud','btnTypeStudTop'];
const PRACTICE_TYPE_AUTO=['btnTypeAuto','btnTypeAutoTop'];
const PRACTICE_TYPE_NOTE_IDS=['practiceTypeNote','practiceTypeNoteTop'];
function renderDocButtons(){
 const isStud=practiceType()==='stud';
 /* Обе кнопки всегда нажимаемы: график даёт лишь значение по умолчанию, а студент
    вправе оформить комплект любого вида. Выбранный вид подсвечен. */
 for(const [ids,active] of [[PRACTICE_TYPE_PROD,!isStud],[PRACTICE_TYPE_STUD,isStud]]){
  for(const id of ids){
   const el=$(id);if(!el)continue;
   el.className=active?'':'alt';
   el.disabled=false;
   el.setAttribute('aria-pressed',active?'true':'false');
  }
 }
 const fromSchedule=PP06_DATA.customSchedule&&schedulePracticeType();
 const autoLabel='Как в графике ('+(fromSchedule==='stud'?'учебная':'производственная')+')';
 for(const id of PRACTICE_TYPE_AUTO){
  const el=$(id);if(!el)continue;
  el.hidden=!fromSchedule;
  el.disabled=!fromSchedule||!st.practiceTypeManual;
  el.textContent=autoLabel;
 }
 const noteText=st.practiceTypeManual&&fromSchedule
  ?'Вид практики выбран вручную: '+practiceKind()+' практика. График задавал «'+(fromSchedule==='stud'?'учебную':'производственную')+'» — нажмите «Как в графике», чтобы вернуться.'
  :'Вид практики: '+practiceKind()+' практика'+(fromSchedule?' (определён графиком, можно изменить)':'')+'. Комплект документов и заголовки соответствуют выбранному виду.';
 for(const id of PRACTICE_TYPE_NOTE_IDS){
  const el=$(id);if(!el)continue;
  el.hidden=false;
  el.textContent=noteText;
 }
 const box=$('docButtons');if(!box)return;
 const docs=getDocList();
 box.innerHTML=docs.map(([type,label])=>`<button onclick="printDoc('${type}')">${esc(label)}</button>`).join('')
  +'<button class="alt" onclick="printDoc(\'workSchedule\')">Отдельно: график практики</button>';
}
function previewDocument(type){showPreview([type]);}
function previewAll(){showPreview(getDocList().map(p=>p[0]));}
function showPreview(types){activePreview=types.slice();const titles=Object.fromEntries(getDocList());let h=types.map((type,i)=>`<div class="doc-preview-header"><b>${i+1}. ${esc(titles[type]||type)}</b></div>`+replacePrintWithCapture(type)).join('');$('previewContent').innerHTML=h;$('previewCaption').textContent=types.length===1?(titles[types[0]]||types[0]):`Комплект из ${types.length} документов (${practiceKind()} практика); график практики в комплект не включён, отчёты — по одной форме на каждый день практики.`;$('previewPanel').classList.remove('hidden');$('previewPanel').scrollIntoView({behavior:'smooth',block:'start'});}
function closePreview(){$('previewPanel').classList.add('hidden');}
function printPreview(){if(!activePreview.length)return;$('printArea').innerHTML=$('previewContent').innerHTML;$('printArea').classList.remove('hidden');document.body.classList.add('printing-pp06');try{window.print()}finally{document.body.classList.remove('printing-pp06');$('printArea').classList.add('hidden')}}
/* Все прежние кнопки «Печать» теперь показывают предварительный просмотр. */
window.printDoc=previewDocument;
init();
