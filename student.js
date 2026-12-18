
const D=PP06_DATA, KEY='pp06_student_v1', PKEY='pp06_plan_v1';
let st={fio:'',group:'И3А',practiceType:'production',practiceTypeManual:false,org:'',orgShortName:'',orgLegalAddress:'',orgActualAddress:'',orgActivity:'',orgHead:'',orgSupervisor:'',collegeSupervisor:'',orgSupervisorPosition:'',orgPhone:'',orgEmail:'',orgWebsite:'',orgDescription:'',project:'',reports:{},savedDays:{},final:'',day:0};let plan=null;
try{st={...st,...JSON.parse(localStorage.getItem(KEY))}}catch(e){}st.reports=st.reports||{};st.savedDays=st.savedDays||{};try{plan=JSON.parse(localStorage.getItem(PKEY))}catch(e){}
const $=id=>document.getElementById(id),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),date=s=>s.split('-').reverse().join('.');
/* Вид практики: 'production' (производственная) или 'stud' (учебная).
   От него зависят заголовки документов и их набор (см. student-v3.js).
   Выбранный график задаёт вид практики сам: если загружена учебная практика,
   комплект документов должен быть учебным независимо от прежнего переключателя. */
function schedulePracticeType(){const src=String(PP06_DATA.practiceKind||'')+' '+String(activeSchedule().title||'');if(/учебн|stud/i.test(src))return 'stud';if(/производствен|production/i.test(src))return 'production';return '';}
/* Ручной выбор студента главнее графика: график лишь задаёт значение по умолчанию.
   Так учебный график можно оформить комплектом производственной практики и наоборот. */
function practiceType(){if(st.practiceTypeManual)return st.practiceType==='stud'?'stud':'production';const fromSchedule=schedulePracticeType();if(PP06_DATA.customSchedule&&fromSchedule)return fromSchedule;return st.practiceType==='stud'?'stud':'production';}
function practiceKind(){return practiceType()==='stud'?'учебная':'производственная';}
function practiceKindDative(){return practiceType()==='stud'?'учебной':'производственной';}
function practiceKindAccusative(){return practiceType()==='stud'?'учебную':'производственную';}
function practiceSpecialty(){return String(PP06_DATA.specialty||'').trim()||'09.02.07 Информационные системы и программирование';}
function practiceYear(){const y=Number(activeSchedule()?.year)||new Date().getFullYear();return String(y);}
/* Приложения дня: скриншоты и таблицы. Хранятся в st.reports[day].blocks
   в порядке добавления: {type:'image',src,width} или {type:'table',caption,header,rows}. */
function dayBlocks(i){const b=(st.reports[i]||{}).blocks;return Array.isArray(b)?b:[];}
function blocksToHtml(blocks){
 if(!Array.isArray(blocks)||!blocks.length)return '';
 const body=blocks.map(b=>{
  if(b.type==='image'&&b.src)return `<p class="day-block-image"><img src="${b.src}" alt="" style="width:${Number(b.width)||100}%;max-width:100%"></p>`+(b.caption?`<p class="day-block-caption">${esc(b.caption)}</p>`:'');
  if(b.type==='table'&&Array.isArray(b.rows)&&b.rows.length){
   const head=b.header?`<tr>${(b.rows[0]||[]).map(c=>`<th>${esc(c||'')}</th>`).join('')}</tr>`:'';
   const bodyRows=(b.header?b.rows.slice(1):b.rows).map(r=>`<tr>${(r||[]).map(c=>`<td>${esc(c||'')}</td>`).join('')}</tr>`).join('');
   const cap=b.caption?`<p class="day-block-caption">${esc(b.caption)}</p>`:'';
   return cap+`<table><thead>${head}</thead><tbody>${bodyRows}</tbody></table>`;
  }
  return '';
 }).join('');
 return body?`<h3>ПРИЛОЖЕНИЯ К ОТЧЁТУ ЗА ДЕНЬ</h3>${body}`:'';
}
function saveStudent(){['fio','group','practiceType','specialty','org','orgShortName','orgLegalAddress','orgActualAddress','orgActivity','orgHead','orgSupervisor','collegeSupervisor','orgSupervisorPosition','orgPhone','orgEmail','orgWebsite','orgDescription','project'].forEach(k=>{const el=$(k);if(el)st[k]=el.value});localStorage.setItem(KEY,JSON.stringify(st));}
function profileFio(){return String(st.fio??'').trim()||'________________';}
function profileGroup(){return String(st.group??'').trim()||'И3А';}
function profileIdentity(){return {fio:profileFio(),group:profileGroup()};}
/* Вид практики из графика применяется, только пока студент не выбрал его вручную. */
function syncPracticeTypeFromSchedule(){const auto=schedulePracticeType();if(!PP06_DATA.customSchedule||!auto||st.practiceTypeManual||st.practiceType===auto)return '';st.practiceType=auto;localStorage.setItem(KEY,JSON.stringify(st));return auto;}
function planStatusHtml(){
 /* Вид практики может быть выбран вручную, тогда график на него уже не влияет. */
 const fromSchedule=PP06_DATA.customSchedule&&schedulePracticeType();
 const kind=' Вид практики: '+practiceKind()+(st.practiceTypeManual&&fromSchedule?' (выбран вручную)':'')+'.';
 if(!plan)return '<span class="muted">Используется встроенный график. Фамилии преподавателей ещё не утверждены. Учебная часть работает независимо от них.</span>'+kind;
 if(plan.approved)return '<span class="ok">Утверждённый график загружен. Ответственные преподаватели доступны в документах.</span>'+kind;
 return '<span class="muted">Загружен черновик графика: он принят без утверждения, часы и темы работают. Распределение преподавателей может измениться.</span>'+kind;
}
function init(){st.day=Math.max(0,Math.min(st.day,activeSchedule().days.length-1));['fio','group','org','orgShortName','orgLegalAddress','orgActualAddress','orgActivity','orgHead','orgSupervisor','collegeSupervisor','orgSupervisorPosition','orgPhone','orgEmail','orgWebsite','orgDescription','project'].forEach(k=>{const el=$(k);if(el)el.value=st[k]||''});syncPracticeTypeFromSchedule();$('planStatus').innerHTML=planStatusHtml();renderDays();}
function activeSchedule(){return plan&&Array.isArray(plan.days)&&plan.days.length&&Array.isArray(plan.topics)&&Array.isArray(plan.slots)&&plan.slots.length?plan:D;}
function slots(){return activeSchedule().slots}
function owners(){return Array.isArray(plan?.assignments)&&plan.assignments.length===slots().length&&plan.assignments.every(n=>String(n||'').trim())?plan.assignments:null}
const GUIDES=[
['Изучите назначение ИС, роли пользователей и ограничения рабочего места. Согласуйте план внедрения и критерии успешного запуска.','Схема внедрения: этапы, зависимости, ответственные, риски и критерии приёмки.'],
['Соберите требования от руководителя практики. Разделите их на функциональные и нефункциональные; укажите ограничения и критерии проверки.','ТЗ с требованиями, приоритетами и критериями приёмки.'],
['Подготовьте окружение, проверьте версии ПО, параметры доступа и журнал запуска. При реальной установке обязательно получите разрешение.','Протокол установки и проверки работоспособности, скриншоты без паролей.'],
['Составьте последовательность внедрения, включая тестирование, резервное копирование и план отката.','Календарный план внедрения с контрольными точками.'],
['Сравните не менее двух методологий по срокам, рискам, документации и применимости к конкретной ИС.','Сравнительная таблица и обоснование выбранного подхода.'],
['Опишите регламент обновления: согласование, резервная копия, тест, развёртывание, откат и журнал изменений.','Регламент и заполненный образец записи об обновлении.'],
['Определите входы, выходы, исполнителей и узкие места одного бизнес-процесса.','Схема процесса AS-IS и краткие предложения TO-BE.'],
['Соберите запросы пользователей и ранжируйте улучшения по полезности, сложности и рискам.','Реестр улучшений с приоритетами и критериями готовности.'],
['На основе предметной области опишите границы сопровождения, роли, сроки реакции, контроль качества и ограничения.','Проект ТЗ на сопровождение с проверяемыми условиями.'],
['Составьте перечень документов, необходимых пользователю, администратору и службе поддержки.','Реестр документации и черновик руководства оператора.'],
['Опишите сценарии пользователя и подготовьте эскизы основных экранов с ошибками ввода.','Макеты интерфейсов с пояснением сценариев.'],
['На тестовом стенде воспроизведите разрешённый дефект, запишите шаги, устраните его и выполните регрессионную проверку.','Запись об ошибке, исправление или патч и протокол тестирования.'],
['Изучите роли и права без раскрытия секретов. Подготовьте предложение по принципу минимальных привилегий.','Матрица прав и краткий отчёт по безопасной проверке доступа.'],
['Составьте тест-кейсы, ожидаемые результаты и статусы выполнения для выбранного модуля.','Набор тест-кейсов и журнал дефектов.'],
['Выберите тип копий, периодичность, сроки хранения и процедуру проверки восстановления.','План резервного копирования с RPO/RTO и контрольным списком.'],
['Восстанавливайте только в учебной или разрешённой среде. Проверьте целостность и доступность восстановленных данных.','Протокол восстановления и перечень проверок.'],
['Опишите типовые действия пользователя, ошибки, способы решения и контакты поддержки.','Иллюстрированная инструкция или база знаний.'],
['Соберите записи об инцидентах: время, симптомы, окружение, шаги воспроизведения, результат.','Журнал дефектов с приоритетами и статусами.'],
['Выполните разрешённые процедуры обслуживания по документации и зафиксируйте состояние до и после.','Чек-лист обслуживания и отчёт по результату.'],
['Согласуйте границы обслуживания, доступы, регламент, отчётность и предложения по улучшениям.','ТЗ на сопровождение и перечень улучшений.'],
['Проверьте исправность и режимы работы информационной панели или аналогичной пользовательской системы.','Технический чек-лист и инструкции для ответственного лица.'],
['Определите метрики отказов, восстановления, доступности; рассчитайте показатели на обезличенном учебном примере.','Таблица метрик с расчётами и выводами.'],
['Соберите дневник, приведите доказательства результатов, оформите итоги и подготовьте краткое выступление.','Итоговый отчёт, презентация, перечень приложений.'],
['Представьте результаты практики, объясните решения и ответьте на вопросы преподавателя.','Защита отчёта и оценка по ведомости.']
];
function topicGuide(i){return activeSchedule()===D&&GUIDES[i]?GUIDES[i]:['Выполните работу по теме согласно графику и указаниям руководителя практики.','Подготовленный материал, выполненная работа и подтверждение результата.'];}
function dayTasks(i){let topics=[];slots().forEach((s,j)=>{if(s.day!==i)return;let t=topics.find(x=>x.id===s.topic);if(t)t.hours++;else topics.push({id:s.topic,hours:1})});return topics}
function dayOwner(i){
 const assigned=owners();if(!assigned)return 'Не назначен';
 const counts=new Map();
 slots().forEach((slot,index)=>{if(slot.day!==i)return;const name=String(assigned[index]||'').trim();if(name)counts.set(name,(counts.get(name)||0)+1)});
 return counts.size?[...counts.entries()].map(([name,hours])=>`${name} — ${hours} ч`).join('; '):'Не назначен';
}
function renderDays(){let days=activeSchedule().days;$('daynav').innerHTML=days.map((d,i)=>`<span class="day-nav-item"><button class="daybtn ${i===st.day?'active':''}" onclick="openDay(${i})">${i+1}. ${date(d.date).slice(0,5)}${st.savedDays[i]?' ✓':''}</button>${st.savedDays[i]?`<button class="day-download-mini" type="button" onclick="downloadDayWord(${i})" title="Скачать день ${i+1} отдельным файлом Word">↓ Word</button>`:''}</span>`).join('');let d=days[st.day];let rec=st.reports[st.day]||{};let tasks=dayTasks(st.day);$('dayContent').innerHTML=`<h3>День ${st.day+1} · ${date(d.date)} · ${d.hours} учебных часов</h3><div class="note"><p><b>Проект:</b> ${esc(st.project||'Тема пока не выбрана')}</p><p><b>Цель дня:</b> ${esc(dayGoal(st.day))}</p><p><b>Задачи дня:</b></p><ol>${dayObjectives(st.day).map(x=>`<li>${esc(x)}</li>`).join('')}</ol></div><p><b>Темы и задания:</b></p><ol>${tasks.map(t=>`<li>${esc(activeSchedule().topics[t.id].title)} (${t.hours} ч). <span class="muted">${esc(topicGuide(t.id)[0])}<br><b>Сдаваемый результат:</b> ${esc(topicGuide(t.id)[1])}</span></li>`).join('')}</ol><p class="muted">Преподаватели по распределению: ${esc(dayOwner(st.day))}. Руководитель предприятия подтверждает фактическую работу.</p><label>Фактически выполненные действия</label><textarea id="actions" oninput="saveReport()" placeholder="Что выполняли? Какие команды, параметры, шаги?">${esc(rec.actions||'')}</textarea><label>Результат / созданные файлы / доказательства</label><textarea id="result" oninput="saveReport()" placeholder="Пути к файлам, названия, скриншоты, выводы">${esc(rec.result||'')}</textarea><label>Проблемы и способы решения</label><textarea id="issues" oninput="saveReport()">${esc(rec.issues||'')}</textarea><label>Вывод по дню</label><textarea id="conclusion" oninput="saveReport()">${esc(rec.conclusion||'')}</textarea><div id="dayMedia" class="day-media no-print"></div><div class="day-actions no-print"><button type="button" class="primary" onclick="saveReport(true)">Сохранить этот день</button><button type="button" onclick="printCurrentDay()">Печать / PDF этого дня</button><button type="button" onclick="downloadDayWord(st.day)" ${st.savedDays[st.day]?"":"disabled"}>Скачать сохранённый день (Word)</button><span id="daySaveStatus" class="muted">${st.savedDays[st.day]?'День сохранён':'Есть автосохранение; нажмите «Сохранить этот день» для отметки'}</span></div><p class="muted">Каждый день хранится отдельно. Автосохранение работает при вводе; для отдельной фиксации нажмите «Сохранить этот день».</p>`;if(window.renderDayMedia)renderDayMedia();}
function openDay(i){st.day=i;localStorage.setItem(KEY,JSON.stringify(st));renderDays()}
function saveReport(explicit=false){
 const prev=st.reports[st.day]||{};
 st.reports[st.day]={...prev,actions:$('actions').value,result:$('result').value,issues:$('issues').value,conclusion:$('conclusion').value};
 if(explicit)st.savedDays[st.day]=true;
 localStorage.setItem(KEY,JSON.stringify(st));
 if(explicit){renderDays();const status=$('daySaveStatus');if(status)status.textContent='День '+(st.day+1)+' сохранён отдельно';}
}
function downloadDayWord(dayIndex){
 const i=Number(dayIndex);
 if(!Number.isInteger(i)||i<0||i>=activeSchedule().days.length||!st.savedDays[i]){
  alert('Сначала сохраните выбранный день кнопкой «Сохранить этот день».');return;
 }
 // Capture the currently edited day before exporting it, without changing the selected day.
 if(i===st.day)saveReport(false);
 const d=activeSchedule().days[i],rec=st.reports[i]||{},tasks=dayTasks(i);
 const paragraph=(label,value)=>`<p><b>${label}</b><br>${esc(value||'Не заполнено').replaceAll('\n','<br>')}</p>`;
 const html=`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Дневник — день ${i+1}</title>
 <style>
 @page{size:A4;margin:20mm 18mm}
 body{font-family:"Times New Roman",serif;font-size:12pt;line-height:1.35;color:#000}
 h1{text-align:center;font-size:16pt;margin:0 0 18pt}
 h2{font-size:13pt;margin:16pt 0 8pt}
 p{margin:7pt 0;text-align:justify}
 table{width:100%;border-collapse:collapse;margin:10pt 0}
 td,th{border:1px solid #000;padding:6pt;vertical-align:top}
 .center{text-align:center}.signatures{margin-top:28pt}
 </style></head><body>
 <h1>ДНЕВНИК ${practiceKindDative().toUpperCase()} ПРАКТИКИ</h1>
 <p><b>Студент:</b> ${esc(st.fio||'________________')}</p>
 <p><b>Группа:</b> ${esc(st.group||'________________')}</p>
 <p><b>Специальность:</b> ${esc(st.specialty||practiceSpecialty())}</p>
 <p><b>Организация:</b> ${esc(st.org||'________________')}</p>
 <h2 class="center">ОТЧЁТ ЗА ДЕНЬ ${i+1}</h2>
 <p><b>Дата:</b> ${date(d.date)} &nbsp;&nbsp; <b>Продолжительность:</b> ${d.hours} ч.</p>
 <p><b>Проект:</b> ${esc(st.project||'Не указан')}</p>\n <p><b>Преподаватели по распределению:</b> ${esc(dayOwner(i))}</p>
 <p><b>Цель дня:</b> ${esc(dayGoal(i))}</p>
 <h2>Задачи дня</h2><ol>${dayObjectives(i).map(x=>`<li>${esc(x)}</li>`).join('')}</ol>
 <h2>Темы и задания</h2><ol>${tasks.map(t=>`<li>${esc(activeSchedule().topics[t.id].title)} — ${t.hours} ч.</li>`).join('')}</ol>
 ${paragraph('Фактически выполненные действия:',rec.actions)}
 ${paragraph('Результат / созданные файлы / доказательства:',rec.result)}
 ${paragraph('Проблемы и способы решения:',rec.issues)}
 ${paragraph('Вывод по дню:',rec.conclusion)}
 ${blocksToHtml(dayBlocks(i))}
 <div class="signatures">
 <p>Руководитель практики от организации: ${esc(st.orgSupervisor||'________________')} __________________</p>
 <p>Руководитель практики от колледжа: ${esc(st.collegeSupervisor||'________________')} __________________</p>
 <p>Подпись студента: __________________ &nbsp;&nbsp;&nbsp; Дата: «____» __________ 20___ г.</p>
 </div></body></html>`;
 const blob=new Blob(['\ufeff',html],{type:'application/msword;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 const safeDate=String(d.date).replaceAll('.','-');
 const safeName=(st.fio||'student').trim().replace(/[^\p{L}\p{N}-]+/gu,'_').replace(/^_+|_+$/g,'')||'student';
 a.href=url;a.download=`Дневник_${safeName}_день_${String(i+1).padStart(2,'0')}_${safeDate}.doc`;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function printCurrentDay(){
 saveReport(false);
 const d=activeSchedule().days[st.day],rec=st.reports[st.day]||{},tasks=dayTasks(st.day);
 const content=heading('ОТЧЁТ О ВЫПОЛНЕНИИ РАБОТ ЗА ДЕНЬ')+
 `<p><b>День:</b> ${st.day+1} · <b>Дата:</b> ${date(d.date)} · <b>Часы:</b> ${d.hours}</p>`+
 `<p><b>Цель дня:</b> ${esc(dayGoal(st.day))}</p><p><b>Преподаватели по распределению:</b> ${esc(dayOwner(st.day))}</p><h3>Темы и задания</h3><ol>${tasks.map(t=>`<li>${esc(activeSchedule().topics[t.id].title)} (${t.hours} ч)</li>`).join('')}</ol>`+
 `<h3>Фактически выполненные действия</h3><p>${esc(rec.actions||'Не заполнено').replaceAll('\n','<br>')}</p>`+
 `<h3>Результат / созданные файлы / доказательства</h3><p>${esc(rec.result||'Не заполнено').replaceAll('\n','<br>')}</p>`+
 `<h3>Проблемы и способы решения</h3><p>${esc(rec.issues||'Не заполнено').replaceAll('\n','<br>')}</p>`+
 `<h3>Вывод по дню</h3><p>${esc(rec.conclusion||'Не заполнено').replaceAll('\n','<br>')}</p>`+
 blocksToHtml(dayBlocks(st.day))+
 `<p>Руководитель практики от организации: ${esc(st.orgSupervisor||'________________')} __________________</p>`+
 `<p>Руководитель практики от колледжа: ${esc(st.collegeSupervisor||'________________')} __________________</p>`;
 $('printArea').innerHTML=paper(content);
 document.querySelectorAll('main>.box').forEach(el=>el.classList.add('hidden'));
 $('printArea').classList.remove('hidden');window.print();
 document.querySelectorAll('main>.box').forEach(el=>el.classList.remove('hidden'));
 $('printArea').classList.add('hidden');
}
/* importPlan реализован в practice-registry.js: загруженный файл становится
   выбранной практикой (PP06_DATA + pp06_plan_v1) и страница перезагружается. */
function download(name,x){const a=document.createElement('a'),b=new Blob([JSON.stringify(x,null,2)],{type:'application/json;charset=utf-8'});a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function exportStudent(){saveStudent();download('PP06_'+(st.fio.trim().replaceAll(' ','_')||'student')+'_backup.json',{type:'PP06_STUDENT',version:1,st,plan})}
async function importStudent(f){if(!f)return;try{
 let x=JSON.parse(await f.text());
 if(x.type!=='PP06_STUDENT'||x.version!==1||!x.st||typeof x.st!=='object')throw Error('Неподходящий файл');
 st={...x.st,fio:x.st.fio??'',group:x.st.group??'И3А',org:x.st.org??'',orgSupervisor:x.st.orgSupervisor??'',collegeSupervisor:x.st.collegeSupervisor??'',reports:x.st.reports&&typeof x.st.reports==='object'?x.st.reports:{},savedDays:x.st.savedDays&&typeof x.st.savedDays==='object'?x.st.savedDays:{},day:Number.isInteger(x.st.day)?x.st.day:0};
 plan=x.plan&&Array.isArray(x.plan.days)&&x.plan.days.length>0&&Array.isArray(x.plan.topics)&&x.plan.topics.length>0&&Array.isArray(x.plan.slots)&&x.plan.slots.length>0&&x.plan.slots.every(s=>x.plan.days[s.day]&&x.plan.topics[s.topic])?x.plan:null;
 localStorage.setItem(KEY,JSON.stringify(st));
 if(plan)localStorage.setItem(PKEY,JSON.stringify(plan));else localStorage.removeItem(PKEY);
 init();
 }catch(e){alert('Ошибка резервной копии: '+e.message)}}
function heading(name){
 const identity=profileIdentity(),S=activeSchedule(),total=slots().length,period=S.days.length?date(S.days[0].date)+' — '+date(S.days.at(-1).date):'________________';
 return `<h2>${name}</h2><p><b>${esc(S.title||practiceKind()+' практика')}</b> · ${esc(identity.group||S.group)} · ${period} · ${total} часов</p><p><b>Студент:</b> ${esc(identity.fio)} · <b>Группа:</b> ${esc(identity.group)}</p><p><b>Организация:</b> ${esc(st.org||'________________')} · <b>Проект / ИС:</b> ${esc(st.project||'________________')}</p><p><b>Руководитель от организации:</b> ${esc(st.orgSupervisor||'________________')} · <b>Руководитель от колледжа:</b> ${esc(st.collegeSupervisor||'________________')}</p>`;
}
function paper(s){return '<section class="box paper">'+s+'</section>'}
/* Итоговый отчёт собирается из данных профиля и дневников: разделы не должны оставаться пустыми.
   Если данных нет, возвращается пустая строка — тогда печатается линия для заполнения от руки. */
function pp06FinalOrgText(){
 const bits=[];
 if(st.org)bits.push(st.org);
 if(st.orgShortName&&st.orgShortName!==st.org)bits.push('('+st.orgShortName+')');
 if(st.orgLegalAddress)bits.push('Юридический адрес: '+st.orgLegalAddress+'.');
 if(st.orgActualAddress)bits.push('Фактический адрес / подразделение: '+st.orgActualAddress+'.');
 if(st.orgActivity)bits.push('Основной вид деятельности: '+st.orgActivity+'.');
 if(st.orgSupervisor)bits.push('Руководитель практики от организации: '+st.orgSupervisor+(st.orgSupervisorPosition?', '+st.orgSupervisorPosition:'')+'.');
 if(st.collegeSupervisor)bits.push('Руководитель практики от колледжа: '+st.collegeSupervisor+'.');
 if(st.orgDescription)bits.push(st.orgDescription);
 return bits.join(' ');
}
function pp06FinalGoalText(){
 const parts=[];
 const goal=typeof projectGoal==='function'?projectGoal():'';
 if(goal)parts.push(goal);
 if(st.project)parts.push('Тема проекта: «'+st.project+'».');
 const obj=typeof getProjectObject==='function'?getProjectObject():'';
 if(obj)parts.push('Объект сопровождения: '+obj+'.');
 return parts.join(' ');
}
function pp06FinalToolsText(){
 const sections=[...new Set(activeSchedule().topics.map(t=>String(t.section||'').trim()).filter(Boolean))];
 const parts=[];
 if(sections.length)parts.push('Разделы ПМ, отработанные в ходе практики: '+sections.join(', ')+'.');
 parts.push('Инструменты и материалы подобирались по темам и заданиям графика практики; созданные файлы, скриншоты и иные доказательства приложены к отчётам за дни практики.');
 return parts.join(' ');
}
function pp06FinalResultsText(){
 const days=activeSchedule().days;
 const done=days.filter((d,i)=>String((st.reports[i]||{}).actions||'').trim()).length;
 const parts=['Выполнено '+done+' из '+days.length+' дней графика; общий объём — '+slots().length+' часов.'];
 const list=days.map((d,i)=>{const a=String((st.reports[i]||{}).actions||'').trim();return a?date(d.date)+': '+a:''}).filter(Boolean);
 if(list.length)parts.push(list.join(' '));
 return parts.join(' ');
}
function pp06FinalIssuesText(){
 const list=activeSchedule().days.map((d,i)=>{const v=String((st.reports[i]||{}).issues||'').trim();return v?date(d.date)+': '+v:''}).filter(Boolean);
 return list.join(' ');
}
function pp06FinalConclusionText(){
 const list=activeSchedule().days.map((d,i)=>{const v=String((st.reports[i]||{}).conclusion||'').trim();return v?date(d.date)+': '+v:''}).filter(Boolean);
 return list.join(' ');
}
function printDoc(type){saveStudent();let output='';if(type==='diary'){output+=paper(heading('ДНЕВНИК ' + practiceKindDative().toUpperCase() + ' ПРАКТИКИ')+`<p>Руководитель практики от организации: ${esc(st.orgSupervisor||'________________')}</p><p>Руководитель практики от колледжа: ${esc(st.collegeSupervisor||'________________')}</p>`+'<table><tr><th>Дата</th><th>Выполненная работа</th><th>Часов</th><th>Преподаватели и часы</th><th>Подпись руководителя</th></tr>'+activeSchedule().days.map((d,i)=>`<tr><td>${date(d.date)}</td><td><b>Цель:</b> ${esc(dayGoal(i))}<br><b>Работа:</b> ${esc((st.reports[i]||{}).actions||dayTasks(i).map(x=>activeSchedule().topics[x.id].title).join('; '))}</td><td>${d.hours}</td><td>${esc(dayOwner(i))}</td><td></td></tr>`).join('')+'</table><p>Итого: '+slots().length+' часов. Подпись руководителя от организации _______________ &nbsp; Подпись руководителя от колледжа _______________</p>')}
if(type==='themes')output+=paper(heading('ТЕМАТИЧЕСКИЙ ПЛАН')+'<table><tr><th>№</th><th>Наименование работ</th><th>Часов</th><th>Даты выполнения</th><th>Преподаватель</th></tr>'+activeSchedule().topics.map((t,i)=>{let ss=slots().filter(s=>s.topic===i),dd=[...new Set(ss.map(s=>date(s.date)))],nn=[...new Set(slots().map((s,j)=>s.topic===i?(owners()?.[j]||'Не назначен'):null).filter(Boolean))];return `<tr><td>${i+1}</td><td>${esc(t.title)}</td><td>${t.hours}</td><td>${dd.join(', ')}</td><td>${esc(nn.join('; '))}</td></tr>`}).join('')+'</table>');
if(type==='timesheet')output+=paper(heading('ТАБЕЛЬ УЧЁТА ЧАСОВ')+'<table><tr><th>Дата</th><th>День</th><th>Часов по графику</th><th>Фактически отработано</th><th>Подпись</th></tr>'+activeSchedule().days.map((d,i)=>`<tr><td>${date(d.date)}</td><td>${i+1}</td><td>${d.hours}</td><td>____</td><td></td></tr>`).join('')+'</table><p>Итого по графику: '+slots().length+' часов. Фактические часы заполняет и подтверждает организация.</p>');
if(type==='daily')output+=activeSchedule().days.map((d,i)=>{let r=st.reports[i]||{};return paper(heading('ОТЧЁТ ЗА ДЕНЬ № '+(i+1))+'<p><b>Дата:</b> '+date(d.date)+' · '+d.hours+' ч</p><p><b>Задания:</b> '+dayTasks(i).map(t=>esc(activeSchedule().topics[t.id].title)+' ('+t.hours+' ч)').join('; ')+'</p><p><b>Выполнено:</b> '+esc(r.actions||'Не заполнено')+'</p><p><b>Результаты:</b> '+esc(r.result||'Не заполнено')+'</p><p><b>Проблемы:</b> '+esc(r.issues||'Не заполнено')+'</p><p><b>Вывод:</b> '+esc(r.conclusion||'Не заполнено')+'</p>'+blocksToHtml(dayBlocks(i))+'<p>Руководитель практики от организации: '+esc(st.orgSupervisor||'________________')+' __________________</p><p>Руководитель практики от колледжа: '+esc(st.collegeSupervisor||'________________')+' __________________</p>')}).join('');
if(type==='final')output+=paper(heading('ИТОГОВЫЙ ОТЧЁТ ПО ' + practiceKindDative().toUpperCase() + ' ПРАКТИКЕ')+'<p>Проект / информационная система: '+esc(st.project||'________________')+'</p><p>Срок: '+(activeSchedule().days.length?date(activeSchedule().days[0].date)+' — '+date(activeSchedule().days.at(-1).date):'не указан')+'; объём: '+slots().length+' часов.</p><h3>1. Характеристика предприятия и объекта сопровождения</h3><p>'+(esc(pp06FinalOrgText())||'________________________________________________________')+'</p><h3>2. Цели, задачи и инструменты</h3><p>'+(esc(pp06FinalGoalText())||'________________________________________________________')+'</p><p>'+(esc(pp06FinalToolsText())||'________________________________________________________')+'</p><h3>3. Основные выполненные работы</h3>'+activeSchedule().days.map((d,i)=>'<p>'+date(d.date)+': '+esc((st.reports[i]||{}).actions||'Не заполнено')+'</p>').join('')+'<h3>4. Результаты, выявленные проблемы и рекомендации</h3><p>'+(esc(pp06FinalResultsText())||'________________________________________________________')+'</p><p>'+(esc(pp06FinalIssuesText())||'________________________________________________________')+'</p><h3>5. Выводы</h3><p>'+(esc(pp06FinalConclusionText())||'________________________________________________________')+'</p>'+'<p>Подпись студента _____________  Руководитель практики от организации: '+esc(st.orgSupervisor||'________________')+' _____________  Руководитель практики от колледжа: '+esc(st.collegeSupervisor||'________________')+' _____________</p>');
$('printArea').innerHTML=output;document.querySelectorAll('main>.box').forEach(el=>el.classList.add('hidden'));$('printArea').classList.remove('hidden');window.print();document.querySelectorAll('main>.box').forEach(el=>el.classList.remove('hidden'));$('printArea').classList.add('hidden');}
// Initialisation is performed after student-v3.js has loaded.
