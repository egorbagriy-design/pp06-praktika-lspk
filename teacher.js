const BASE=PP06_DATA, STORAGE='pp06_teacher_global_v2';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const clone=x=>JSON.parse(JSON.stringify(x));
let schedule={title:BASE.title,group:BASE.group,year:BASE.year,practiceKind:BASE.practiceKind||'',days:clone(BASE.days),topics:clone(BASE.topics),slots:clone(BASE.slots),source:BASE.source||'Встроенный график ПМ.06'};
let model={teachers:[{name:'Багрий Е.Н.',hours:32,maxPerDay:6},{name:'',hours:0,maxPerDay:6},{name:'',hours:0,maxPerDay:6}],assignments:[],method:'balanced',examOwner:'auto',approved:false,dailyMin:6,dailyMax:8,workDays:'5',strictDayHours:true,students:[],attendance:{},grades:{},orgSupervisor:'',collegeSupervisor:'',semesterSplit:false,semesterFrom:'',semesterTo:'',semesterBackup:null};
let importedTables=[],importedFileName='',importedRows=[],assignmentRepairNotice='';
try{
 const saved=JSON.parse(localStorage.getItem(STORAGE));
 if(saved&&saved.version===2){model={...model,...saved.model};if(saved.schedule?.slots?.length)schedule=saved.schedule;}
 else{
  const legacy=JSON.parse(localStorage.getItem('pp06_teacher_v1'));
  if(legacy&&legacy.version===1)model={...model,...legacy,teachers:(legacy.teachers||[]).map(t=>({...t,maxPerDay:Number(t.maxPerDay)||6}))};
 }
 model.teachers=(model.teachers||[]).map(t=>({...t,maxPerDay:Number(t.maxPerDay)||6}));
 model.students=Array.isArray(model.students)?model.students.filter(x=>String(x||'').trim()):[];
 model.attendance=model.attendance&&typeof model.attendance==='object'?model.attendance:{};
 model.grades=model.grades&&typeof model.grades==='object'?model.grades:{};
}catch(e){}

/* Дневные лимиты и рабочие дни недели (глобальные настройки производственного процесса). */
function dailyMin(){const n=Number(model.dailyMin);return Number.isFinite(n)&&n>0?n:0}
function dailyMax(){const n=Number(model.dailyMax);return Number.isFinite(n)&&n>0?n:8}
function workDaysMode(){return model.workDays==='6'?'6':'5'}
function isWorkDay(dateStr){
 const d=new Date(String(dateStr)+'T00:00:00');
 if(Number.isNaN(d.getTime()))return true;
 const dow=d.getDay(); // 0 — воскресенье, 6 — суббота
 if(dow===0)return false;
 if(dow===6)return workDaysMode()==='6';
 return true;
}
function workDayName(dateStr){return ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'][new Date(String(dateStr)+'T00:00:00').getDay()]||''}
function weekendDays(){return schedule.days.map((d,i)=>({d,i})).filter(x=>!isWorkDay(x.d.date))}
function rosterList(){return model.students.map((s,i)=>({name:String(s||'').trim(),i})).filter(s=>s.name)}

function totalHours(){return schedule.slots.length}
function fmtDate(s){const p=String(s).split('-');return p.length===3?`${p[2]}.${p[1]}.${p[0]}`:s}
function sanitizeYear(raw){
 const ys=String(raw),y=+ys;
 if(ys.length<=2)return y+2000;
 if(y>=1990&&y<=2100)return y;
 // «2630» из склеенных «26»+«30» или «202630» — пробуем обрезать до реалистичного года
 const four=+ys.slice(0,4);if(four>=1990&&four<=2100)return four;
 const two=+ys.slice(0,2)+2000;return two>=1990&&two<=2100?two:0;
}
function dateISO(v){
 const s=String(v||'').trim();
 let m=s.match(/^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*/);if(m)return `${m[1]}-${String(+m[2]).padStart(2,'0')}-${String(+m[3]).padStart(2,'0')}`;
 m=s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,6})/);
 if(m){const y=sanitizeYear(m[3]),mo=+m[2],d=+m[1];if(y&&mo>=1&&mo<=12&&d>=1&&d<=31)return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`}
 m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return `${m[1]}-${String(+m[2]).padStart(2,'0')}-${String(+m[3]).padStart(2,'0')}`;
 m=s.match(/(\d{1,2})\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+(\d{4})/i);
 if(m){const months=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];return `${m[3]}-${String(months.indexOf(m[2].toLowerCase())+1).padStart(2,'0')}-${String(+m[1]).padStart(2,'0')}`}
 if(/^\d{5}(?:\.0+)?$/.test(s)){const d=new Date(Date.UTC(1899,11,30)+Math.floor(+s)*86400000);return d.toISOString().slice(0,10)}
 return '';
}
function scheduleDays(){return schedule.days}
function teacherList(){return model.teachers.filter(t=>String(t.name||'').trim())}
/* Фактический дневный потолок: личный лимит преподавателя, ограниченный общим максимумом. */
function effectiveCap(t){return Math.max(0,Math.min(Number(t?.maxPerDay)||0,dailyMax()))}
function persist(){localStorage.setItem(STORAGE,JSON.stringify({version:2,model,schedule}));}
function invalidate(){model.approved=false;model.assignments=[];persist();stats();calendarUI();themeUI();detailUI();studentsUI();refreshPortalDocsPreview()}
/* Предпросмотр документов портала обновляется только если он уже открыт. */
function refreshPortalDocsPreview(){const host=$('portalDocsPreview');if(host&&host.innerHTML)previewPortalDocs()}
function check(){
 const errors=[],warnings=[],people=teacherList(),total=totalHours(),sum=people.reduce((a,t)=>a+(Number(t.hours)||0),0);
 /* Назначенные часы считаем только по реально заполненным слотам: пустые
    остаются для дозаполнения, и их количество не делает график ошибочным. */
 const assignedCount=(model.assignments||[]).filter(n=>String(n||'').trim()).length;
 if(!schedule.slots.length)errors.push('В графике нет часовых слотов.');
 if(schedule.slots.some(s=>!schedule.days[s.day]||!schedule.topics[s.topic]))errors.push('В графике есть часы без корректной даты или темы.');
 if(model.teachers.some(t=>!String(t.name||'').trim()&&(Number(t.hours)||0)>0))errors.push('Указаны часы без ФИО преподавателя.');
 if(people.some(t=>!Number.isInteger(+t.hours)||+t.hours<0))errors.push('Общая нагрузка преподавателя должна быть целым неотрицательным числом.');
 if(people.some(t=>!Number.isInteger(+t.maxPerDay)||+t.maxPerDay<1))errors.push('Максимальная дневная нагрузка должна быть не менее 1 часа.');
 if(new Set(people.map(t=>t.name.trim().toLowerCase())).size!==people.length)errors.push('ФИО преподавателей повторяются.');
 if(sum!==total)errors.push(`Сумма нагрузки преподавателей ${sum} ч, а объём графика ${total} ч.`);
 const workDayCount=schedule.days.filter(d=>isWorkDay(d.date)).length||schedule.days.length;
 const totalCapacity=people.reduce((a,t)=>a+Math.min(+t.hours||0,effectiveCap(t)*workDayCount),0);
 if(totalCapacity<total)errors.push(`Суммарная вместимость по дневным лимитам (макс ${dailyMax()} ч/день, ${workDayCount} раб. дней) — ${totalCapacity} ч, требуется ${total} ч.`);
 if(dailyMin()>dailyMax())errors.push(`Минимум часов в день (${dailyMin()}) больше максимума (${dailyMax()}).`);
 const weekendWithHours=weekendDays().filter(x=>x.d.hours>0);
 if(weekendWithHours.length)errors.push(`Часы стоят в ${workDaysMode()==='5'?'субботу/воскресенье':'воскресенье'}: ${weekendWithHours.map(x=>fmtDate(x.d.date)+' ('+x.d.hours+' ч)').join(', ')}. Перенесите часы или измените режим рабочей недели.`);
 const overDays=schedule.days.map((d,i)=>({d,i,h:schedule.slots.filter(s=>s.day===i).length})).filter(x=>x.h>dailyMax());
 if(overDays.length)errors.push(`В эти дни запланировано больше ${dailyMax()} ч — физически распределить нечем: ${overDays.map(x=>fmtDate(x.d.date)+' ('+x.h+' ч)').join(', ')}. Система может пересобрать дни автоматически — нажмите «Пересобрать часы по лимитам».`);
 const badDays=invalidDayHoursList();
 if(badDays.length)errors.push(`В дне может быть только ${allowedDayHours().join(' или ')} ч. Сейчас в эти дни другое количество: ${badDays.map(x=>fmtDate(x.d.date)+' ('+x.h+' ч)').join(', ')}. Нажмите «Пересобрать часы по лимитам» — система сама разложит часы строго по ${allowedDayHours().join('/')}.`);
 /* Если назначения заданы полностью — проверяем согласованность.
    Частичные назначения (например, первые 72 ч заполнены, остальное пусто)
    считаются корректными: они будут дозаполнены distribute(). */
 if(model.assignments.length===total){
  const counts={},daily={};model.assignments.forEach((n,i)=>{counts[n]=(counts[n]||0)+1;const di=schedule.slots[i].day;daily[n]??={};daily[n][di]=(daily[n][di]||0)+1});
  people.forEach(t=>{if((counts[t.name]||0)!==+t.hours)errors.push(`Нагрузка ${t.name}: назначено ${counts[t.name]||0} из ${t.hours} ч.`);for(const [di,h] of Object.entries(daily[t.name]||{}))if(h>effectiveCap(t))errors.push(`${t.name}: ${h} ч ${fmtDate(schedule.days[+di].date)}, лимит ${effectiveCap(t)} ч/день.`)});
  if(model.assignments.some(n=>!people.some(t=>t.name===n)))errors.push('Есть часы без действующего преподавателя.');
 }
 return {errors,total,sum,complete:!errors.length&&model.assignments.length===total,assignedCount};
}
function teachersUI(){
 $('teachers').innerHTML=model.teachers.map((t,i)=>`<div class="row pp06-teacher-row">
 <div class="field"><label>Преподаватель ${i+1}</label><input aria-label="ФИО преподавателя" value="${esc(t.name)}" oninput="teacherEdit(${i},'name',this.value)"></div>
 <div class="field"><label>Общая нагрузка, часов</label><input type="number" min="0" step="1" value="${esc(t.hours)}" oninput="teacherEdit(${i},'hours',this.value)"></div>
 <div class="field"><label>Максимум часов в день</label><input type="number" min="1" step="1" value="${esc(t.maxPerDay??6)}" oninput="teacherEdit(${i},'maxPerDay',this.value)"></div>
 <button class="alt" onclick="removeTeacher(${i})">Удалить</button></div>`).join('');
 const opts='<option value="auto">По алгоритму</option>'+teacherList().map(t=>`<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('');
 $('examOwner').innerHTML=opts;$('examOwner').value=model.examOwner||'auto';$('method').value=model.method||'balanced';
 if($('orgSupervisor'))$('orgSupervisor').value=model.orgSupervisor||'';
}
/* Руководитель практики от организации — берётся из профиля студента
   (поле «Руководитель практики от организации» в студенческом портале) и
   подставляется в ведомость учёта выполнения вместо преподавателя колледжа. */
function saveOrgSupervisor(){
 model.orgSupervisor=String($('orgSupervisor')?.value||'').trim();
 persist();
 if($('portalDocsPreview')&&$('portalDocsPreview').innerHTML)previewPortalDocs();
}
async function importStudentProfile(file){
 if(!file)return;
 try{
  const obj=JSON.parse(await file.text());
  const s=obj&&obj.type==='PP06_STUDENT'?obj.st:null;
  if(!s)throw Error('Это не резервная копия профиля студента (ожидается файл PP06_..._backup.json)');
  const org=String(s.orgSupervisor||'').trim();
  const college=String(s.collegeSupervisor||'').trim();
  const fio=String(s.fio||'').trim();
  if(!org&&!fio)throw Error('В профиле студента не заполнены ФИО и руководитель от организации');
  if(org)model.orgSupervisor=org;
  if(college)model.collegeSupervisor=college;
  if(fio&&!model.students.some(x=>String(x||'').trim().toLowerCase()===fio.toLowerCase())){
   model.students=[...model.students,fio];
   if($('studentsList'))$('studentsList').value=model.students.join('\n');
  }
  persist();
  if($('orgSupervisor'))$('orgSupervisor').value=model.orgSupervisor||'';
  studentsUI();attendanceUI();gradeUI();summaryUI();previewPortalDocs();
  $('notice').innerHTML='<span class="ok">Профиль студента загружен: '+esc(fio||'—')+' · руководитель от организации '+esc(org||'не указан')+(college?' · руководитель от колледжа '+esc(college):'')+'</span>';
 }catch(e){alert('Ошибка импорта профиля студента: '+e.message)}
}
function teacherEdit(i,k,v){model.teachers[i][k]=k==='name'?v:Number(v);invalidate();}
function loadLimitsEdit(){
 model.dailyMin=Math.max(1,Math.min(12,Number($('dailyMin').value)||1));
 model.dailyMax=Math.max(1,Math.min(12,Number($('dailyMax').value)||8));
 if(model.dailyMin>model.dailyMax)model.dailyMin=model.dailyMax;
 model.workDays=$('workDays').value==='6'?'6':'5';
 model.strictDayHours=$('strictDayHours')?$('strictDayHours').checked:true;
 $('dailyMin').value=model.dailyMin;$('dailyMax').value=model.dailyMax;$('workDays').value=model.workDays;
 if($('strictDayHours'))$('strictDayHours').checked=model.strictDayHours;
 invalidate();
}
function syncLoadLimits(){
 if($('dailyMin'))$('dailyMin').value=dailyMin()||6;
 if($('dailyMax'))$('dailyMax').value=dailyMax();
 if($('workDays'))$('workDays').value=workDaysMode();
 if($('strictDayHours'))$('strictDayHours').checked=strictDayHours();
}
function addTeacher(){model.teachers.push({name:'',hours:0,maxPerDay:6});persist();teachersUI();stats();}
function removeTeacher(i){model.teachers.splice(i,1);invalidate();teachersUI();}
/* Закрепляет расчасовку, пришедшую из файла графика: Ф.И.О. из колонки
   «Руководитель» уже лежат в слотах, здесь они переносятся в назначения, а
   преподаватели добавляются в список. Незакреплённые часы делятся между ними
   пропорционально уже расписанным — так сумма нагрузки сразу совпадает с
   объёмом графика, и distribute() дозаполняет только пустую половину. */
function adoptImportedTeachers(){
 const names=new Set();
 schedule.slots.forEach(s=>{const n=String(s.teacher||'').trim();if(n)names.add(n)});
 if(!names.size)return null;
 const counts={},maxDay={};
 schedule.slots.forEach(s=>{
  const n=String(s.teacher||'').trim();if(!n)return;
  counts[n]=(counts[n]||0)+1;
  const d=s.day;(maxDay[n]??={})[d]=((maxDay[n]||{})[d]||0)+1;
 });
 /* Дневной лимит не может быть меньше того, что уже стоит в файле: если у
    человека 8 ч в день, лимит 6 сделал бы готовую расчасовку ошибочной. */
 const peak=n=>Math.max(0,...Object.values(maxDay[n]||{}));
 names.forEach(n=>{
  const cap=Math.max(dailyMax(),peak(n));
  const found=model.teachers.find(t=>String(t.name||'').trim()===n);
  if(!found)model.teachers.push({name:n,hours:counts[n],maxPerDay:cap});
  else found.maxPerDay=Math.max(Number(found.maxPerDay)||0,cap);
 });
 model.teachers.forEach(t=>{const n=String(t.name||'').trim();if(counts[n])t.hours=counts[n]});
 /* Догоняем общий объём: остаток делим по долям закреплённых часов
    (наибольшие остатки — первым), иначе сумма нагрузки не совпадёт с графиком. */
 const total=totalHours();
 let sum=model.teachers.reduce((a,t)=>a+(Number(t.hours)||0),0);
 if(sum<total){
  const extra=total-sum,list=[...names].map(n=>({n,p:counts[n]})).sort((a,b)=>b.p-a.p);
  const base=list.reduce((a,x)=>a+x.p,0)||1;
  const raw=list.map(x=>({n:x.n,v:extra*x.p/base}));
  let given=0;raw.forEach(x=>{x.g=Math.floor(x.v);given+=x.g});
  raw.sort((a,b)=>(b.v-b.g)-(a.v-a.g)).forEach(x=>{if(given<extra){x.g++;given++}});
  raw.forEach(x=>{const t=model.teachers.find(t=>String(t.name||'').trim()===x.n);if(t)t.hours=(Number(t.hours)||0)+x.g});
  sum=model.teachers.reduce((a,t)=>a+(Number(t.hours)||0),0);
 }
 model.assignments=schedule.slots.map(s=>String(s.teacher||'').trim());
 model.approved=false;
 return {hours:schedule.slots.filter(s=>String(s.teacher||'').trim()).length,people:names.size,sum};
}
function save(){model.method=$('method').value;model.examOwner=$('examOwner').value;model.approved=false;persist();stats();$('notice').textContent='Черновик сохранён на этом компьютере.';}
function stats(){
 const c=check(),total=c.total,assigned=c.sum,filled=c.assignedCount||0;
 if($('studentsSection')&&typeof studentsUI==='function')studentsUI();
 $('metricTotal').textContent=total+' ч';$('assigned').textContent=assigned+' ч';$('unknown').textContent=(total-filled)+' ч';$('state').textContent=model.approved?'Утверждён':'Черновик';
 const errorList=c.errors.map(error=>`<li><b>${esc(error)}</b><br><span class="validation-advice">${esc(adviceForError(error))}</span>${quickFixButtons(error)}</li>`).join('');
 const statusBody=c.errors.length?`<div class="validation-errors"><b>Нужно проверить настройки:</b><ul>${errorList}</ul></div>`:c.complete?`<p class="ok">Распределение сформировано: ${total} ч. Можно проверить календарь и утвердить график.</p>`:filled?`<p class="ok">Часть часов уже закреплена за преподавателями: ${filled} из ${total} ч — обычно так бывает, когда в файл графика Ф.И.О. вписаны только для первой половины практики.</p><div class="validation-next"><b>Следующий шаг:</b> нажмите «Рассчитать график преподавателей» — закреплённые из файла ${filled} ч останутся нетронутыми, система подставит преподавателей только в пустые ${total-filled} ч.</div>`:`<p class="ok">Суммарная нагрузка соответствует графику (${total} ч).</p><div class="validation-next"><b>Следующий шаг:</b> нажмите «Рассчитать график преподавателей». Система распределит часы по дням с учётом общей нагрузки и дневного лимита каждого преподавателя.</div>`;
 $('status').innerHTML=statusBody+(assignmentRepairNotice?`<div class="validation-repair">${esc(assignmentRepairNotice)}</div>`:'');
 $('publishBtn').disabled=!c.complete;
 $('capacitySummary').innerHTML=(semesterNoticeHtml()||'')+'<table><thead><tr><th>Преподаватель</th><th>Всего назначено</th><th>Максимум в день</th><th>Использовано по дням</th></tr></thead><tbody>'+teacherList().map(t=>{
  let per={};model.assignments.forEach((n,i)=>{if(n===t.name){let d=schedule.slots[i].day;per[d]=(per[d]||0)+1}});
  return `<tr><td>${esc(t.name)}</td><td>${t.hours} ч</td><td>${effectiveCap(t)} ч${effectiveCap(t)<+t.maxPerDay?` <small>(лимит ${t.maxPerDay} ограничен общим ${dailyMax()} ч)</small>`:''}</td><td>${Object.entries(per).map(([d,h])=>`${fmtDate(schedule.days[+d].date)} — ${h}/${effectiveCap(t)} ч`).join('; ')||'—'}</td></tr>`
 }).join('')+'</tbody></table>';
}
/* opts.required — сколько часов нужно разложить (по умолчанию весь график);
   opts.need(ti) — сколько часов дать преподавателю (по умолчанию его нагрузка);
   opts.capFor(ti,di) — сколько часов преподавателю можно в этот день
   (по умолчанию дневный лимит). Через них работает дозаполнение графика,
   где часть часов уже закреплена и лимит дня частично выбран. */
function maxFlow(dayCaps,people,lockedInfo,opts={}){
 const needOf=(ti)=>opts.need?opts.need(ti):+people[ti].hours;
 const capOf=(ti,di)=>opts.capFor?Math.max(0,opts.capFor(ti,di)):effectiveCap(people[ti]);
 const nT=people.length,nD=schedule.days.length,source=0,tBase=1,dBase=tBase+nT,sink=dBase+nD,N=sink+1,g=Array.from({length:N},()=>[]);
 const add=(u,v,c)=>{const a={to:v,cap:c,rev:g[v].length},b={to:u,cap:0,rev:g[u].length};g[u].push(a);g[v].push(b)};
 people.forEach((t,i)=>add(source,tBase+i,Math.max(0,needOf(i)-(lockedInfo?.teacher===i?1:0))));
 people.forEach((t,i)=>schedule.days.forEach((d,j)=>add(tBase+i,dBase+j,Math.max(0,capOf(i,j)-(lockedInfo?.day===j&&lockedInfo?.teacher===i?1:0)))));
 schedule.days.forEach((d,j)=>add(dBase+j,sink,dayCaps[j]-(lockedInfo?.day===j?1:0)));
 let flow=0;
 while(true){
  const level=Array(N).fill(-1),q=[source];level[source]=0;
  for(let qi=0;qi<q.length;qi++){let u=q[qi];for(const e of g[u])if(e.cap>0&&level[e.to]<0){level[e.to]=level[u]+1;q.push(e.to)}}
  if(level[sink]<0)break;
  const it=Array(N).fill(0);
  function dfs(u,f){if(u===sink)return f;for(;it[u]<g[u].length;it[u]++){const e=g[u][it[u]];if(e.cap>0&&level[e.to]===level[u]+1){let z=dfs(e.to,Math.min(f,e.cap));if(z){e.cap-=z;g[e.to][e.rev].cap+=z;return z}}}return 0}
  let f;while((f=dfs(source,1e9))>0)flow+=f;
 }
 const allocation=people.map((t,i)=>schedule.days.map((d,j)=>{const e=g[tBase+i].find(e=>e.to===dBase+j);return e?g[e.to][e.rev].cap:0}));
 return {flow,allocation,required:(opts.required!==undefined?opts.required:totalHours())-(lockedInfo?1:0)};
}
function distribute(){
 model.method=$('method').value;model.examOwner=$('examOwner').value;
 /* Если в поле «Общий объём (часы)» введено другое число — сначала приводим
    график к нему: расчёт идёт по тому объёму, который видит пользователь. */
 if(applyLoadTarget(true))fillMetadata();
 /* Сначала система сама приводит дни к разрешённым часам (6/8), если режим строгих часов включён. */
 const rebuilt=autoFixDayHours();
 if(rebuilt){fillMetadata();calendarUI();themeUI();detailUI();assignmentRepairNotice='Дни с недопустимым количеством часов пересобраны автоматически: теперь в каждом дне только '+allowedDayHours().join(' или ')+' ч.';}
 const people=teacherList(),baseCheck=check();
 const errors=baseCheck.errors.filter(x=>!x.startsWith('Количество назначений')&&!x.startsWith('Нагрузка ')&&!x.startsWith('Есть часы'));
 if(errors.length){$('notice').innerHTML='<div class="validation-errors"><b>Не удалось рассчитать график.</b><ul>'+errors.map(e=>'<li>'+esc(e)+'<br><span class="validation-advice">'+esc(adviceForError(e))+'</span>'+quickFixButtons(e)+'</li>').join('')+'</ul></div>';return}
 if(!people.length){$('notice').textContent='Добавьте хотя бы одного преподавателя.';return}
 const total=totalHours();
 /* Закреплённые часы — те, что пришли с Ф.И.О. прямо из файла графика
    (они лежат в slot.teacher). Ранее рассчитанный вариант закреплением не
    считается: иначе пересчёт после правки нагрузки ничего не менял бы. */
 const owners=schedule.slots.map(s=>String(s.teacher||'').trim());
 const pinnedCount={},pinnedPerDay={};let pinnedTotal=0;
 owners.forEach((n,i)=>{
  if(!n)return;
  pinnedTotal++;pinnedCount[n]=(pinnedCount[n]||0)+1;
  const d=schedule.slots[i].day;
  (pinnedPerDay[d]??={})[n]=(pinnedPerDay[d][n]||0)+1;
 });
 const dayCaps=schedule.days.map((d,i)=>schedule.slots.filter(s=>s.day===i).length-(Object.values(pinnedPerDay[i]||{}).reduce((a,b)=>a+b,0)));
 let locked=null;
 /* Зачёт всегда закрепляется за ответственным: выбранный в форме либо
    основной руководитель (наибольшая нагрузка) — при режиме «По алгоритму».
    Если этот час уже закреплён за кем-то, второй раз его не занимаем. */
 const creditIdx=creditSlotIndex();
 const wantedOwner=String(model.examOwner||'').trim();
 const ownerName=wantedOwner&&wantedOwner!=='auto'?wantedOwner:autoCreditOwner();
 if(creditIdx>=0&&ownerName&&!owners[creditIdx]){
  const ti=people.findIndex(t=>t.name===ownerName),day=schedule.slots[creditIdx].day;
  if(ti>=0&&+people[ti].hours>=1&&effectiveCap(people[ti])>=1)locked={teacher:ti,day,slot:creditIdx};
 } else if(model.examOwner!=='auto'&&!owners[total-1]){
  const ti=people.findIndex(t=>t.name===model.examOwner),last=total-1,day=schedule.slots[last].day;
  if(ti<0){$('notice').textContent='Выбранный преподаватель не найден.';return}
  if(+people[ti].hours<1||effectiveCap(people[ti])<1){$('notice').textContent='Для ответственного за зачёт не хватает общей или дневной нагрузки (проверьте «Максимум часов в день» преподавателя и общий максимум).';return}
  locked={teacher:ti,day,slot:last};
 }
 const needOf=(ti)=>Math.max(0,(+people[ti].hours||0)-(pinnedCount[people[ti].name]||0));
 const capFor=(ti,di)=>Math.max(0,effectiveCap(people[ti])-((pinnedPerDay[di]||{})[people[ti].name]||0));
 const result=maxFlow(dayCaps,people,locked,{need:needOf,capFor,required:total-pinnedTotal});
 if(result.flow!==result.required){
  const lack=result.required-result.flow;
  $('notice').innerHTML='<div class="validation-errors"><b>Не удалось распределить все часы.</b><p>Сейчас можно назначить '+result.flow+' из '+result.required+' ч'+(pinnedTotal?` (ещё ${pinnedTotal} ч уже закреплено за преподавателями)`:'')+', не хватает '+lack+' ч.</p><ol><li>Проверьте, что сумма общей нагрузки преподавателей равна объёму графика '+total+' ч.</li><li>Увеличьте «Максимум часов в день» у преподавателей, которым не хватает дневной ёмкости.</li><li>Если лимиты уже максимальны, добавьте преподавателя или распределите часы по большему числу дней.</li><li>После изменений снова нажмите «Рассчитать график преподавателей».</li></ol></div>';return}
 if(locked)owners[locked.slot!==undefined?locked.slot:total-1]=people[locked.teacher].name;
 schedule.days.forEach((d,di)=>{
  const ids=schedule.slots.map((s,i)=>s.day===di?i:-1).filter(i=>i>=0&&!owners[i]);
  let chunks=[];
  people.forEach((t,ti)=>{const count=result.allocation[ti][di];if(count>0)chunks.push({name:t.name,count})});
  if(model.method==='balanced'&&chunks.length>1)chunks.sort((a,b)=>a.count-b.count);
  let pos=0;for(const ch of chunks)for(let k=0;k<ch.count;k++)owners[ids[pos++]]=ch.name;
 });
 /* Если examOwner='auto' — записываем фактического принимающего,
    чтобы ручной импорт/редактирование не «забывали» его. Берём именно того,
    кто реально стоит на слоте зачёта, иначе строка «принимающий зачёт» в
    документах расходилась бы с колонкой часов в календарном графике. */
 model.assignments=owners;
 if(model.examOwner==='auto'){
  const ci=creditSlotIndex();
  const auto=String(ci>=0?(owners[ci]||''):'').trim()||creditOwnerName();
  if(auto){model.examOwner=auto;const sel=$('examOwner');if(sel)sel.value=auto}
 }
 model.approved=false;assignmentRepairNotice='';persist();teachersUI();stats();calendarUI();themeUI();detailUI();
 const after=check();
 const stillEmpty=total-after.assignedCount;
 const kept=pinnedTotal?` Закреплённые ${pinnedTotal} ч не изменялись.`:'';
 $('notice').innerHTML=after.errors.length?'<span class="danger">'+after.errors.map(esc).join(' · ')+'</span>':'<span class="ok">График рассчитан. Ни один преподаватель не превышает свой дневной лимит.'+kept+(stillEmpty?` Осталось незаполненных часов: ${stillEmpty}.`:'')+'</span>';
}
function dayTopics(di){const acc=new Map();schedule.slots.forEach((s,i)=>{if(s.day!==di)return;let key=s.topic,old=acc.get(key)||0;acc.set(key,old+1)});return [...acc.entries()].map(([id,hours])=>({id,hours}));}
function isDifferentiatedCredit(slot){
 const title=String(schedule.topics[slot.topic]?.title||'').toLowerCase();
 return /зач[её]т/i.test(title);
}
/* Индекс последнего часа дифференцированного зачёта (−1, если темы зачёта нет). */
function creditSlotIndex(){
 const found=schedule.slots.map((s,i)=>isDifferentiatedCredit(s)?i:-1).filter(i=>i>=0);
 return found.length?found[found.length-1]:-1;
}
/* Основной руководитель практики. Пока расчасовка есть — им считается тот, за
   кем фактически закреплено больше всего часов: именно его часы видны в
   документах, и «принимающий зачёт» обязан совпадать с колонкой часов.
   До расчёта (или при неполной расчасовке) берётся наибольший по заданной
   нагрузке, при равенстве — первый в списке. */
function autoCreditOwner(){
 const people=teacherList();if(!people.length)return '';
 const actual={};
 schedule.slots.forEach((s,i)=>{const n=String(model.assignments[i]||'').trim();if(n)actual[n]=(actual[n]||0)+1});
 const named=people.filter(t=>actual[String(t.name||'').trim()]);
 if(named.length===people.length&&Object.keys(actual).every(n=>people.some(t=>String(t.name||'').trim()===n))){
  return named.reduce((best,t)=>(actual[String(t.name).trim()]||0)>(actual[String(best.name).trim()]||0)?t:best,named[0]).name;
 }
 return people.reduce((best,t)=>(Number(t.hours)||0)>(Number(best.hours)||0)?t:best,people[0]).name;
}
function creditTeacherForDay(di){
 const idx=schedule.slots.findIndex(slot=>slot.day===di&&isDifferentiatedCredit(slot));
 if(idx<0)return null;
 const name=creditOwnerName()||String(model.assignments[idx]||'').trim();
 return {idx,name};
}
function teacherHoursByDay(di){ const acc={};
 schedule.slots.forEach((slot,i)=>{
  if(slot.day!==di||isDifferentiatedCredit(slot))return;
  const name=model.assignments[i]||'Не назначен';
  acc[name]=(acc[name]||0)+1;
 });
 return Object.entries(acc).sort((a,b)=>a[0].localeCompare(b[0],'ru'));
}
function calendarUI(){
 $('calendar').innerHTML='<table><thead><tr><th>Дата</th><th>Всего часов</th><th>Темы / работы</th><th>Преподаватели и распределение часов</th></tr></thead><tbody>'+schedule.days.map((d,di)=>{
  const daySlots=schedule.slots.map((slot,i)=>({slot,i})).filter(x=>x.slot.day===di);
  const hours=daySlots.length,topics=dayTopics(di),owners=teacherHoursByDay(di),credit=creditTeacherForDay(di);
  const allowed=allowedDayHours();
  const over=hours>dailyMax();
  const strictBad=strictDayHours()&&hours>0&&!allowed.includes(hours);
  const under=!strictBad&&dailyMin()>0&&hours<dailyMin();
  const hoursCell=over||strictBad?`<span class="danger"><b>${hours} ч</b> ⚠ в дне должно быть ${allowed.join(' или ')} ч</span>`:under?`<span style="color:#8a6d1a"><b>${hours} ч</b> ⚠ меньше минимума ${dailyMin()} ч</span>`:`${hours} ч`;
  const teacherLine=owners.map(([name,h])=>`<span class="day-teacher-inline"><b>${esc(name)}</b> — ${h} ч</span>`).join('; ');
  const creditLine=credit?`<div class="day-credit-line"><b>Дифференцированный зачёт принимает:</b> ${credit.name?`<b>${esc(credit.name)}</b>`:'<span class="day-credit-missing">не назначен — выберите ответственного за итоговый зачёт</span>'} <span class="day-credit-hours">(1 ч)</span></div>`:'';
  return `<tr><td>${fmtDate(d.date)}</td><td>${hoursCell}</td><td>${topics.map(t=>`${esc(schedule.topics[t.id]?.title||'Тема')} (${t.hours} ч)`).join('<hr>')}</td><td><div class="day-teacher-compact">${teacherLine||'—'}</div>${creditLine}</td></tr>`;
 }).join('')+'</tbody></table>';
}
/* ============ СТРОГИЕ ДНЕВНЫЕ ЧАСЫ (только 6 или 8) ============ */
/* Включённый режим означает: в рабочий день может стоять ровно «минимум»
   или ровно «максимум» часов (по умолчанию 6 или 8). Третьих вариантов система
   не допускает — дни с 7/9/11 ч автопересобираются, а не только подсвечиваются. */
function strictDayHours(){return model.strictDayHours!==false}
function allowedDayHours(){
 const min=dailyMin(),max=dailyMax();
 return min>0&&min!==max?[min,max]:[max];
}
function invalidDayHoursList(){
 if(!strictDayHours())return[];
 const allowed=allowedDayHours();
 return schedule.days.map((d,i)=>({d,i,h:schedule.slots.filter(s=>s.day===i).length})).filter(x=>x.h>0&&!allowed.includes(x.h));
}
/* Точное решение a*max + b*min = total при a+b=k. 2a*? — перебор безопасен (k мал). */
function findStrictCombo(total,min,max,k){
 if(min===max)return total===max*k?{a:k,b:0}:null;
 for(let a=0;a<=k;a++){
  const b=k-a,hours=a*max+b*min;
  if(hours===total)return{a,b};
  if(hours>total)break;
 }
 return null;
}
/* Календарные/рабочие даты для раскладки: период из формы, иначе текущие даты графика. */
function candidateDates(){
 const start=$('scheduleStart')?.value,end=$('scheduleEnd')?.value;
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 if(start&&end&&start<=end){
  const from=[];
  for(let d=new Date(start+'T00:00:00');d<=new Date(end+'T00:00:00');d.setDate(d.getDate()+1)){const s=iso(d);if(isWorkDay(s)||!strictDayHours())from.push(s)}
  if(from.length)return from;
 }
 return schedule.days.map(d=>d.date);
}
/* Дополняет список дат рабочими днями по порядку — когда для строгой раскладки
   не хватает дней в выбранном периоде. */
function extendDates(dates,need,anyDay){
 const out=dates.slice();
 if(out.length>=need)return out;
 let cur=out.length?new Date(out[out.length-1]+'T00:00:00'):new Date();
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 let guard=0;
 while(out.length<need&&guard++<400){
  cur.setDate(cur.getDate()+1);
  const s=iso(cur);
  if(out.includes(s))continue;
  if(!anyDay&&!isWorkDay(s))continue;
  out.push(s);
 }
 return out;
}
/* Галочка «суббота — учебный день»: включает шестидневную неделю и сразу
   пересобирает дни, если график уже есть. */
function toggleSaturday(checked){
 model.workDays=checked?'6':'5';
 if($('workDays'))$('workDays').value=model.workDays;
 persist();
 if(schedule.slots.length&&strictDayHours())assignDatesFromPeriod();
}
/* Даты выбранного периода (дата начала обязательна, окончания — нет): только
   рабочие дни выбранной недели, а с «переносить по всем календарным дням» —
   все подряд. Нужно для расстановки календаря, когда дат в файле нет. */
function isWorkDayFor(dateStr,week){
 const d=new Date(String(dateStr)+'T00:00:00');
 if(Number.isNaN(d.getTime()))return true;
 const dow=d.getDay(); // 0 — воскресенье, 6 — суббота
 if(dow===0)return false;
 if(dow===6)return week==='6';
 return true;
}
/* Часы по дням для строгой раскладки: каждый день ровно минимум или ровно
   максимум, «максимумы» распределены равномерно по всему периоду. */
function strictPerDay(combo,k,min,max,total){
 if(combo.soft){
  /* Ровное распределение: сумма дней обязана совпасть с объёмом, иначе
     relayoutSlots терял бы слоты и расстановка дат падала. */
  const base=Math.floor((total||0)/k),rest=(total||0)-base*k;
  return Array.from({length:k},(_,i)=>base+(i<rest?1:0));
 }
 const perDay=Array(k).fill(min);
 if(combo.a>1){const step=(k-1)/(combo.a-1);for(let i=0;i<combo.a;i++)perDay[Math.round(i*step)]=max}
 else if(combo.a===1)perDay[Math.floor(k/2)]=max;
 return perDay;
}
/* План расстановки дат по параметрам: сколько дней нужно, какие это даты и
   сколько часов в каждом дне. Ничего не меняет — только считает, чтобы можно
   было показать пользователю предложение до применения.
   Объём можно передать явно: при импорте это поле «Общий объём (часы)»,
   потому что в файле обычно весь курс, а нужен объём текущего периода. */
function datePlan(explicitTotal){
 const total=explicitTotal||totalHours();
 if(!total)return {ok:false,reason:'В графике нет часов — расставлять нечего.'};
 const min=Math.max(1,dailyMin()||1),max=Math.max(min,dailyMax());
 const kMin=Math.ceil(total/max),kMax=Math.max(kMin,Math.floor(total/min));
 const start=$('scheduleStart')?.value||'',end=$('scheduleEnd')?.value||'';
 const anyDay=!!$('datesAllowWeekends')?.checked,week=workDaysMode();
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const period=[];
 if(start){
  const cur=new Date(start+'T00:00:00'),stop=end&&end>=start?new Date(end+'T00:00:00'):null;
  let guard=0;
  while(guard++<900){
   if(stop&&cur>stop)break;
   const s=iso(cur);
   if(anyDay||isWorkDayFor(s,week))period.push(s);
   cur.setDate(cur.getDate()+1);
  }
 }
 let k=-1,combo=null;
 for(let kk=Math.min(period.length,kMax);kk>=kMin;kk--){
  const c=findStrictCombo(total,min,max,kk);
  if(c){k=kk;combo=c;break}
 }
 let extended=false;
 if(!combo){
  /* В периоде не хватает дней — добираем рабочие дни сразу после него. */
  const tail=period.length?period[period.length-1]:start;
  if(!tail)return {ok:false,reason:'Укажите дату начала периода — без неё не из чего выбирать дни.'};
  const extra=[];let cur=new Date(tail+'T00:00:00'),guard=0;
  while(extra.length<kMax-period.length&&guard++<900){
   cur.setDate(cur.getDate()+1);
   const s=iso(cur);
   if(anyDay||isWorkDayFor(s,week))extra.push(s);
  }
  const all=period.concat(extra);
  for(let kk=Math.min(all.length,kMax);kk>=kMin;kk--){
   const c=findStrictCombo(total,min,max,kk);
   if(c){k=kk;combo=c;extended=kk>period.length;break}
  }
 }
 if(!combo&&!strictDayHours()){
  /* Строгий режим выключен — ровно 6 или 8 ч не обязательны: берём максимум
     на каждый день и остаток в последний. */
  k=kMin;combo={a:kMin,b:0,soft:true};
 }
 if(!combo){
  /* Строгий режим включён, но объём не делится на 6/8 (например, 21 ч).
     Даты всё равно расставляем: пользователь нажал кнопку ради календаря,
     а не ради сообщения об ошибке. Часы делятся поровну, и об этом
     сообщается в статусе — «Пересобрать часы по лимитам» потом приведёт
     дни к 6/8, если это возможно. */
  const days=Math.max(1,Math.min(kMax||1,period.length||kMin));
  k=days;combo={a:0,b:0,soft:true};
 }
 if(!combo)return {ok:false,reason:`Объём ${total} ч нельзя разложить по ${min}–${max} ч в день ни при каком числе дней. Измените общий объём или лимиты часов в день.`};
 if(!start)return {ok:false,reason:'Укажите дату начала периода — без неё не из чего выбирать дни.'};
 let dates=period.slice(0,k);
 if(dates.length<k){
  let cur=new Date((dates[dates.length-1]||start)+'T00:00:00'),guard=0;
  while(dates.length<k&&guard++<900){
   cur.setDate(cur.getDate()+1);
   const s=iso(cur);
   if(anyDay||isWorkDayFor(s,week))dates.push(s);
  }
  extended=true;
 }
 if(dates.length<k)return {ok:false,reason:`Не удалось подобрать ${k} дней после ${fmtDate(start)}. Расширьте период или измените лимиты часов в день.`};
 return {ok:true,total,min,max,k,combo,dates,perDay:strictPerDay(combo,k,min,max,total),extended,periodDays:period.length,week,anyDay};
}
/* Пересобирает дни и слоты под готовый план: часы идут по датам в прежнем
   порядке тем, закреплённое за преподавателем Ф.И.О. переезжает вместе
   со слотом. */
function relayoutSlots(dates,perDay){
 const oldAssign=model.assignments||[];
 const ordered=schedule.slots.map((s,i)=>({s,i,assign:String(oldAssign[i]||'').trim()}))
  .sort((a,b)=>a.s.day-b.s.day||(a.s.order||0)-(b.s.order||0));
 const newDays=[],newSlots=[],newAssign=[];let pos=0;
 for(let i=0;i<dates.length;i++){
  newDays.push({date:dates[i],hours:perDay[i]});
  for(let h=0;h<perDay[i];h++){
   const item=ordered[pos++];
   const moved={day:i,date:dates[i],order:h+1,topic:item.s.topic};
   const teacher=String(item.s.teacher||'').trim();
   if(teacher)moved.teacher=teacher;
   newSlots.push(moved);
   /* Назначения переносятся вместе со слотами: расстановка дат не должна
      стирать уже расставленные фамилии. */
   newAssign.push(item.assign||teacher||'');
  }
 }
 schedule.days=newDays;schedule.slots=newSlots;
 schedule.year=+(dates[0]||'').slice(0,4)||schedule.year;
 model.assignments=newAssign;model.approved=false;
 syncBackupAfterScheduleEdit();persist();
}
/* Дни без даты — те, что остались пустыми после импорта темплана или после
   переноса части графика. Даты им расставляются отдельно, не трогая уже
   датированные дни и стоящие в них фамилии. */
function undatedDayIndexes(){
 return schedule.days.map((d,i)=>String(d.date||'').trim()?-1:i).filter(i=>i>=0);
}
/* План дат для дней без даты: свободные даты периода (занятые пропускаем),
   по 6–8 ч в день. Возвращает null, если пустых дней нет. */
function datePlanGaps(){
 const empty=undatedDayIndexes();
 if(!empty.length)return null;
 const total=empty.reduce((n,di)=>n+schedule.slots.filter(s=>s.day===di).length,0);
 if(!total)return null;
 const min=Math.max(1,dailyMin()||1),max=Math.max(min,dailyMax());
 const start=$('scheduleStart')?.value||'',end=$('scheduleEnd')?.value||'';
 if(!start)return {ok:false,reason:'Укажите дату начала периода — без неё не из чего выбирать дни.'};
 const anyDay=!!$('datesAllowWeekends')?.checked,week=workDaysMode();
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const busy=new Set(schedule.days.map(d=>String(d.date||'').trim()).filter(Boolean));
 const free=[];
 const cur=new Date(start+'T00:00:00'),stop=end&&end>=start?new Date(end+'T00:00:00'):null;
 let guard=0;
 while(guard++<1200){
  if(stop&&cur>stop)break;
  const s=iso(cur);
  if(!busy.has(s)&&(anyDay||isWorkDayFor(s,week)))free.push(s);
  cur.setDate(cur.getDate()+1);
 }
 if(!free.length)return {ok:false,reason:'В выбранном периоде не осталось свободных дней — все даты уже заняты графиком. Расширьте период.'};
 /* Часы пустых дней раскладываем по свободным датам: сначала пробуем ровно
    минимум/максимум, иначе — максимум с остатком в последний день.
    Идём от меньшего числа дней: вторая половина практики должна идти плотно
    сразу за уже датированной, а не растягиваться на лишние недели. */
 const kMin=Math.ceil(total/max),kMax=Math.floor(total/min);
 let k=-1,combo=null;
 for(let kk=kMin;kk<=Math.min(free.length,kMax);kk++){
  const c=findStrictCombo(total,min,max,kk);
  if(c){k=kk;combo=c;break}
 }
 if(!combo&&!strictDayHours()){
  k=Math.max(1,Math.min(free.length,kMin));
  combo={a:k,b:0,soft:true};
 }
 if(!combo)return {ok:false,reason:`Часы пустых дней (${total} ч) нельзя разложить по ${min}–${max} ч в день в оставшихся ${free.length} свободных днях. Расширьте период или измените лимиты.`};
 const dates=free.slice(0,k);
 const perDay=strictPerDay(combo,k,min,max,total);
 return {ok:true,gaps:true,total,min,max,k,combo,dates,perDay,empty,free:free.length,week,anyDay};
}
/* Применяет план к пустым дням: датированные дни остаются как есть, пустые
   получают даты, после чего дни сортируются по дате. */
function applyGapDates(plan){
 const oldAssign=model.assignments||[];
 const items=schedule.slots.map((s,i)=>({s,i,assign:String(oldAssign[i]||'').trim()}));
 const emptySet=new Set(plan.empty);
 const groups=new Map();
 items.forEach(it=>{
  const date=emptySet.has(it.s.day)?null:String((schedule.days[it.s.day]||{}).date||'').trim();
  if(!date)return;
  if(!groups.has(date))groups.set(date,[]);
  groups.get(date).push(it);
 });
 const queue=items.filter(it=>emptySet.has(it.s.day))
  .sort((a,b)=>a.s.day-b.s.day||(a.s.order||0)-(b.s.order||0));
 let pos=0;
 plan.dates.forEach((date,i)=>{
  const take=plan.perDay[i];
  const part=queue.slice(pos,pos+take);pos+=take;
  if(!groups.has(date))groups.set(date,[]);
  groups.get(date).push(...part);
 });
 /* Слоты дней, которых не было в плане и которые не были датированы (остаток
    из-за нехватки свободных дат), сохраняем в последний день — терять часы нельзя. */
 if(pos<queue.length){
  const last=plan.dates[plan.dates.length-1];
  if(last&&groups.has(last))groups.get(last).push(...queue.slice(pos));
 }
 const dates=[...groups.keys()].sort((a,b)=>a.localeCompare(b));
 const newDays=[],newSlots=[],newAssign=[];
 dates.forEach((date,di)=>{
  const list=groups.get(date);
  newDays.push({date,hours:list.length});
  list.forEach((it,h)=>{
   const moved={day:di,date,order:h+1,topic:it.s.topic};
   const teacher=String(it.s.teacher||'').trim();
   if(teacher)moved.teacher=teacher;
   newSlots.push(moved);
   newAssign.push(it.assign||teacher||'');
  });
 });
 schedule.days=newDays;schedule.slots=newSlots;
 schedule.year=+(dates[0]||'').slice(0,4)||schedule.year;
 model.assignments=newAssign;model.approved=false;
 syncBackupAfterScheduleEdit();persist();
}
function datePlanText(plan){
 const a=plan.combo.a,b=plan.combo.b;
 if(plan.combo.soft){
  const per=Math.floor(plan.total/plan.k),rest=plan.total-per*plan.k;
  const desc=rest?`${plan.k-rest}×${per} ч + ${rest}×${per+1} ч`:`${plan.k}×${per} ч`;
  return `${plan.total} ч по ${plan.k} ${plan.week==='6'?'дням (пн–сб)':'рабочим дням (пн–пт)'}: ${desc}`;
 }
 const desc=b===0?`${a}×${plan.max} ч`:a===0?`${b}×${plan.min} ч`:`${a}×${plan.max} ч + ${b}×${plan.min} ч`;
 return `${plan.total} ч по ${plan.k} ${plan.week==='6'?'дням (пн–сб)':'рабочим дням (пн–пт)'}: ${desc}`;
}
/* Приводит сумму нагрузки преподавателей к объёму графика: при обрезке
   графика (108 → 72 ч) часы нельзя оставлять прежними, иначе проверка
   ругалась бы на несовпадение сумм. Снимаем лишнее с тех, у кого меньше
   закреплённых из файла часов, — закреплённая расчасовка не страдает. */
function fitTeacherLoad(){
 const total=totalHours(),people=teacherList();
 if(!people.length||!total)return false;
 const pinned={};
 schedule.slots.forEach(s=>{const n=String(s.teacher||'').trim();if(n)pinned[n]=(pinned[n]||0)+1});
 const sum=people.reduce((a,t)=>a+(+t.hours||0),0);
 if(sum===total)return false;
 if(sum<total){
  const extra=total-sum,list=people.map(t=>({t,p:pinned[String(t.name).trim()]||0}));
  const base=list.reduce((a,x)=>a+x.p,0);
  if(base>0){
   const raw=list.map(x=>({t:x.t,v:extra*x.p/base}));
   let given=0;raw.forEach(x=>{x.g=Math.floor(x.v);given+=x.g});
   raw.sort((a,b)=>(b.v-b.g)-(a.v-a.g)).forEach(x=>{if(given<extra){x.g++;given++}});
   raw.forEach(x=>{x.t.hours=(+x.t.hours||0)+x.g});
  }else{
   people.forEach((t,i)=>{t.hours=(+t.hours||0)+Math.floor(extra/people.length)+(i<extra%people.length?1:0)});
  }
 }else{
  let excess=sum-total;
  const order=[...people].sort((a,b)=>(+a.hours||0)-(+b.hours||0));
  for(const t of order){
   if(excess<=0)break;
   const keep=Math.min(+t.hours||0,pinned[String(t.name).trim()]||0);
   const take=Math.min(Math.max(0,(+t.hours||0)-keep),excess);
   t.hours=(+t.hours||0)-take;excess-=take;
  }
  for(const t of order){
   if(excess<=0)break;
   const take=Math.min(+t.hours||0,excess);
   t.hours=(+t.hours||0)-take;excess-=take;
  }
 }
 persist();
 return true;
}
/* Открыт ли предпросмотр импорта: загруженный файл ещё не применён к графику. */
function importPreviewPending(){
 return !!(importedTables[0]&&importedTables[0].length&&$('importMapping')&&!$('importMapping').classList.contains('hidden'));
}
/* Пока предпросмотр открыт, график ещё старый: кнопка «Расставить даты»
   действовала на него, а пустые клетки дат в таблице оставались пустыми —
   выглядело как «даты не расставляются». Заполняем колонку даты прямо в
   загруженных строках: тема с её часами попадает в день, где укладывается
   в лимит, а даты идут по выбранному периоду. */
function assignDatesInPreview(){
 const rows=importedTables[0],di=+$('mapDate').value,hi=+$('mapHours').value;
 if(!rows||di<0)return false;
 /* Объём берём из поля «Общий объём (часы)»: в файле часто весь курс (108 ч),
    а в текущем периоде нужна только часть. Без этого план считался по всей
    таблице и не помещался в период. */
 const total=loadTargetHours()||(()=>{
  const start=rows.some(r=>/дат|тема|час|работ|раздел/i.test(String(r[0]??'')))?1:0;
  return rows.slice(start).reduce((a,r)=>{const n=Number(String(r[hi]??'').replace(',','.'));return a+(Number.isFinite(n)&&n>0?n:0)},0);
 })();
 const plan=datePlan(total);
 if(!plan.ok){$('importStatus').innerHTML='<span class="danger">'+esc(plan.reason)+'</span>';return true}
 const short=d=>{const p=String(d).split('-');return `${p[2]}.${p[1]}.${String(p[0]).slice(2)}`};
 const hoursOf=r=>{const n=Number(String(r[hi]??'').replace(',','.'));return Number.isFinite(n)&&n>0?n:1};
 const isHeader=r=>r.some(x=>/дат|тема|час|работ|раздел/i.test(String(x??'')));
 let row=isHeader(rows[0])?1:0,day=0,moved=0,used=0;
 while(row<rows.length&&day<plan.dates.length){
  const cap=plan.perDay[day];let sum=0;
  while(row<rows.length){
   const h=hoursOf(rows[row]);
   /* Введённый объём — граница: строки сверх него в период не ставим, иначе
      график вылезал за дату окончания. */
      if(used+h>total)break;
   if(sum>0&&sum+h>cap)break;
   rows[row][di]=short(plan.dates[day]);
   sum+=h;used+=h;row++;moved++;
  }
  day++;
 }
 /* Строки, которым не хватило дней, ставим в последнюю дату периода: терять
    темы нельзя, а объём пользователь увидит в таблице и поправит. */
 if(row<rows.length&&plan.dates.length){
  const last=short(plan.dates[plan.dates.length-1]);
  for(;row<rows.length;row++){rows[row][di]=last;moved++}
 }
 const cols=[+$('mapDate').value,+$('mapTopic').value,+$('mapHours').value,+$('mapSection').value,+$('mapTeacher').value].filter(x=>Number.isInteger(x)&&x>=0);
 editImportedRows(rows,cols);
 $('importStatus').innerHTML=`<span class="ok">Даты вписаны в таблицу: ${moved} строк на ${plan.dates.length} дней, период ${fmtDate(plan.dates[0])} — ${fmtDate(plan.dates[plan.dates.length-1])}.</span> Нажмите «Использовать этот график», чтобы применить его.`;
 return true;
}
/* Расставляет даты по параметрам: период из формы, 6–8 ч в день, суббота —
   по галочке. Вызывается кнопкой и автоматически при импорте файла без дат. */
function assignDatesFromPeriod(){
 if(importPreviewPending()&&assignDatesInPreview())return true;
 if(!schedule.slots.length){$('importStatus').innerHTML='<span class="danger">Сначала загрузите график — расставлять даты пока не к чему.</span>';return false}
 syncMetaFields();
 const sat=$('datesAllowSaturday');
 if(sat){model.workDays=sat.checked?'6':'5';if($('workDays'))$('workDays').value=model.workDays;persist()}
 /* Поле «Общий объём (часы)» главнее объёма из файла: введённые 72 ч не должны
    снова превращаться в 108. Приводим часы к введённому значению до расчёта
    плана, а поля периода не трогаем — applyLoadTarget(true) их не переписывает. */
 const trimmed=applyLoadTarget(true);
 if(trimmed)fitTeacherLoad();
 /* Даты за пределами введённого периода — это календарь из файла или прошлой
    сессии. Оставлять их нельзя: пользователь ждёт свой период, а видел бы
    старые (сентябрьские) даты и думал, что кнопка не сработала. */
 const start=$('scheduleStart')?.value||'',end=$('scheduleEnd')?.value||'';
 const outside=schedule.days.some(d=>{
  const v=String(d.date||'').trim();
  return v&&((start&&v<start)||(end&&v>end));
 });
 /* Пустые дни дозаполняем, только если весь остальной календарь уже в
    выбранном периоде: иначе график остался бы наполовину старым. Полная
    пересборка ниже переносит темы, часы и закреплённые Ф.И.О. вместе со
    слотами, поэтому фамилии не теряются. */
 const gaps=outside?null:datePlanGaps();
 if(gaps&&gaps.ok){
  applyGapDates(gaps);
  fillMetadata();teachersUI();stats();calendarUI();themeUI();detailUI();studentsUI();
  const span=`${fmtDate(gaps.dates[0])} — ${fmtDate(gaps.dates[gaps.dates.length-1])}`;
  $('importStatus').innerHTML=`<span class="ok">Даты расставлены в пустые дни: ${esc(datePlanText(gaps))}, период ${span}. Уже датированные дни и фамилии не изменились.</span>`+
   (trimmed?` <b>Объём приведён к введённым ${totalHours()} ч.</b>`:'');
  return true;
 }
 const plan=datePlan();
 if(!plan.ok){$('importStatus').innerHTML='<span class="danger">'+esc(plan.reason)+'</span>';return false}
 relayoutSlots(plan.dates,plan.perDay);
 fillMetadata();teachersUI();stats();calendarUI();themeUI();detailUI();studentsUI();
 const span=`${fmtDate(plan.dates[0])} — ${fmtDate(plan.dates[plan.dates.length-1])}`;
 $('importStatus').innerHTML=`<span class="ok">Даты расставлены по параметрам: ${esc(datePlanText(plan))}, период ${span}.</span>`+
  (trimmed?` <b>Объём приведён к введённым ${plan.total} ч.</b>`:'')+
  (plan.extended?` <b class="danger">В выбранном периоде ${plan.periodDays} дней — этого не хватило, последние дни вышли за дату окончания. Расширьте период или измените лимиты.</b>`:'')+
  ' <span class="muted">Порядок тем и фамилии сохранены.</span>';
 return true;
}
/* Предложение расставить даты: показывается, когда в файле дат нет или они
   не попадают в выбранный период. */
function datePlanNotice(reason){
 const plan=datePlan();
 if(!plan.ok)return `<div class="validation-errors"><b>${esc(reason)}</b><p>${esc(plan.reason)}</p><p>Укажите «Дату начала», при необходимости «Дату окончания» и нажмите «Расставить даты по параметрам».</p></div>`;
 const span=`${fmtDate(plan.dates[0])} — ${fmtDate(plan.dates[plan.dates.length-1])}`;
 const warn=plan.extended?`<p class="danger">В выбранном периоде ${plan.periodDays} дней — для ${plan.total} ч этого мало, последние дни выйдут за дату окончания.</p>`:'';
 return `<div class="validation-next"><b>${esc(reason)}</b><p>Можно расставить даты автоматически: ${esc(datePlanText(plan))}, период ${span}. Суббота ${plan.week==='6'?'учебная':'выходной'}${plan.anyDay?' (все календарные дни)':''}.</p>${warn}<div class="toolbar"><button class="primary" onclick="assignDatesFromPeriod()">Расставить даты по параметрам</button></div><p class="muted">Часы в дне: минимум ${plan.min}, максимум ${plan.max}. Поменять можно в разделе «Нагрузка преподавателей», субботу — галочкой «суббота — учебный день».</p></div>`;
}
/* Поле «Общий объём (часы)» — источник истины для объёма графика. Файл может
   содержать 80 ч (весь курс), а в этом семестре нужно 72 ч: пользователь
   вводит 72 в поле, и объём приводится к нему до пересборки дней и расчёта.
   Без этого кнопки «Применить даты вручную», «Пересобрать часы по лимитам» и
   «Рассчитать график преподавателей» молча работали с объёмом из файла, и
   введённые 72 ч превращались обратно в 80. */
function loadTargetHours(){
 const raw=String($('scheduleTotal')?.value||'').trim();
 if(!raw)return null;
 const want=Number(raw);
 return Number.isInteger(want)&&want>0?want:null;
}
/* Приводит часы графика к введённому объёму: лишние часы снимаются с конца,
   недостающие добавляются в последнюю тему. Темы без часов удаляются, дни
   перенумеровываются, назначения обрезаются/дополняются вместе с часами. */
function applyLoadTarget(quiet){
 syncMetaFields();
 const want=loadTargetHours(),cur=schedule.slots.length;
 if(want===null||!cur||want===cur)return false;
 const ordered=schedule.slots.map((s,i)=>({s,i}))
  .sort((a,b)=>a.s.day-b.s.day||(a.s.order||0)-(b.s.order||0)).map(x=>x.s);
 const kept=want<cur?ordered.slice(0,want):ordered.slice();
 if(want>cur){
  const last=kept[kept.length-1];
  for(let k=cur;k<want;k++)kept.push({day:last.day,date:last.date,order:(last.order||0)+(k-cur)+1,topic:last.topic});
 }
 const dayKey=new Map(),days=[];
 kept.forEach(s=>{
  const d=s.date||(schedule.days[s.day]||{}).date;
  if(!dayKey.has(d)){dayKey.set(d,days.length);days.push({date:d,hours:0})}
  s.day=dayKey.get(d);
  days[s.day].hours++;
 });
 const order=[...days.keys()].sort((a,b)=>days[a].date.localeCompare(days[b].date));
 const dayRemap=new Map(order.map((old,n)=>[old,n]));
 const sortedDays=order.map(old=>days[old]);
 kept.forEach(s=>{s.day=dayRemap.get(s.day)});
 const usedTopics=[...new Set(kept.map(s=>s.topic))].sort((a,b)=>a-b);
 const topicRemap=new Map(usedTopics.map((old,n)=>[old,n]));
 const topics=usedTopics.map(t=>({...clone(schedule.topics[t]||{}),hours:0}));
 kept.forEach(s=>{s.topic=topicRemap.get(s.topic);topics[s.topic].hours++});
 kept.sort((a,b)=>a.day-b.day||(a.order||0)-(b.order||0));
 kept.forEach((s,i)=>{s.order=i+1});
 const oldAssign=model.assignments||[];
 model.assignments=kept.map((s,i)=>String(oldAssign[ordered.indexOf(s)]||''));
 schedule={...schedule,days:sortedDays,topics,slots:kept};
 model.approved=false;
 if(!quiet){persist();teachersUI();stats();calendarUI();themeUI();detailUI();studentsUI();fillMetadata()}
 return true;
}
/* Ядро автокоррекции: перекладывает общий объём по рабочим дням строго
   на разрешённые значения (6/8), сохраняя порядок и состав тем. */
function rebuildToStrictHours(dates,opts={}){
 /* Введённый «Общий объём (часы)» главнее объёма из файла: приводим часы
    к нему, иначе 72 ч из формы снова превращались бы в 80 ч из графика. */
 if(applyLoadTarget(true))fillMetadata();
 const total=schedule.slots.length,min=dailyMin(),max=dailyMax(),allowed=allowedDayHours();
 const quiet=!!opts.quiet;
 const say=(html)=>{if(!quiet&&$('importStatus'))$('importStatus').innerHTML=html};
 if(!total){say('<span class="danger">В графике нет часов — пересобирать нечего.</span>');return false}
 if(!dates.length){say('<span class="danger">Нет ни одной подходящей даты для пересборки. Укажите период (дата начала и окончания).</span>');return false}
 let combo=null,k=0;
 /* Ищем число дней k: сначала не больше имеющихся (чтобы не выйти за период),
    двигаясь от наибольшего — так график остаётся максимально близким к исходному. */
 const kMin=Math.max(1,Math.ceil(total/max)),kMax=Math.floor(total/min);
 const pick=(from,to)=>{
  for(let kk=from;kk>=to;kk--){
   const c=findStrictCombo(total,min,max,kk);
   if(c){combo=c;k=kk;return true}
  }
  return false;
 };
 const avail=Math.min(dates.length,kMax);
 if(!pick(avail,kMin)){
  /* Не хватает дней в выбранном периоде — подбираем больше дней, выходя за его конец. */
  const extra=Math.min(kMax,dates.length+10);
  for(let kk=Math.max(kMin,avail+1);kk<=extra;kk++){
   const c=findStrictCombo(total,min,max,kk);
   if(c){combo=c;k=kk;break}
  }
 }
 if(!combo){
  say(`<span class="danger">Общий объём ${total} ч нельзя разложить строго по ${allowed.join(' или ')} ч ни при каком числе дней. Измените «Минимум/Максимум часов в день» или общий объём графика: подходящие объёмы — ${allowed.map(h=>h*2).slice(0,3).join(', ')} и т.д.</span>`);
  return false;
 }
 const datesUsed=extendDates(dates,k);
 if(datesUsed.length<k){
  say(`<span class="danger">Для раскладки ${total} ч по ${allowed.join('/')} ч нужно ${k} ${workDaysMode()==='5'?'рабочих ':''}дней, а после ${fmtDate(datesUsed.at(-1))} не удаётся их подобрать. Расширьте период или измените лимиты.</span>`);
  return false;
 }
 const perDay=Array(k).fill(min);
 if(combo.a>1){const step=(k-1)/(combo.a-1);for(let i=0;i<combo.a;i++)perDay[Math.round(i*step)]=max}
 else if(combo.a===1)perDay[Math.floor(k/2)]=max;
 const ordered=schedule.slots.slice().sort((a,b)=>a.day-b.day||(a.order||0)-(b.order||0));
 const newDays=[],newSlots=[];let pos=0;
 for(let i=0;i<k;i++){
  const date=datesUsed[i];
  newDays.push({date,hours:perDay[i]});
  for(let h=0;h<perDay[i];h++){
   const slot=ordered[pos++];
   /* Закреплённое за преподавателем Ф.И.О. переезжает вместе со слотом:
    раньше пересборка теряла уже сделанную расчасовку. */
   const moved={day:i,date,order:h+1,topic:slot.topic};
   if(String(slot.teacher||'').trim())moved.teacher=String(slot.teacher).trim();
   newSlots.push(moved);
  }
 }
 schedule.days=newDays;schedule.slots=newSlots;
 schedule.year=+newDays[0].date.slice(0,4);
 model.assignments=[];model.approved=false;
 syncBackupAfterScheduleEdit();persist();
 if(!quiet){
  const desc=combo.a===0?`${combo.b}×${min} ч`:combo.b===0?`${combo.a}×${max} ч`:`${combo.a}×${max} ч + ${combo.b}×${min} ч`;
  fillMetadata();teachersUI();stats();calendarUI();themeUI();detailUI();studentsUI();
  say(`<span class="ok">График пересобран автоматически: ${total} ч по ${k} ${workDaysMode()==='5'?'рабочим ':''}дням — ${desc}. Других вариантов часов в дне нет. Последовательность тем сохранена. Рассчитайте распределение преподавателей заново.</span>`);
 }
 return true;
}
function rebuildDaysByLimits(){
 if(!schedule.slots.length){$('importStatus').innerHTML='<span class="danger">Сначала загрузите график.</span>';return}
 rebuildToStrictHours(candidateDates());
}
/* Тихая автокоррекция — вызывается из импорта и расчёта, чтобы пользователь
   не получал ошибку «распределить нечем» вместо готового графика. */
function autoFixDayHours(){
 if(!strictDayHours()||!schedule.slots.length)return false;
 if(!invalidDayHoursList().length)return false;
 return rebuildToStrictHours(candidateDates(),{quiet:true});
}
function themeUI(){
 const people=teacherList();
 $('themePlan').innerHTML='<div class="topic-edit-toolbar"><p class="muted">Измените количество часов преподавателя по каждой теме. В строке каждой темы сумма часов по преподавателям должна совпадать с общим количеством часов темы.</p><button class="primary" onclick="applyTopicDistribution()">Применить распределение по темам</button></div><div class="table-scroll"><table><thead><tr><th>№</th><th>Раздел</th><th>Тема / вид работ</th><th>Всего часов</th>'+people.map(t=>`<th>${esc(t.name)}</th>`).join('')+'</tr></thead><tbody>'+schedule.topics.map((t,ti)=>{
  let counts=people.map(person=>schedule.slots.reduce((n,slot,i)=>n+(slot.topic===ti&&model.assignments[i]===person.name?1:0),0));
  let total=schedule.slots.filter(slot=>slot.topic===ti).length;
  return `<tr><td>${ti+1}</td><td>${esc(t.section||'')}</td><td>${esc(t.title)}</td><td>${total}</td>${counts.map((x,pi)=>`<td><input class="topic-hours-input" type="number" min="0" max="${total}" step="1" id="topic_hours_${ti}_${pi}" value="${x}" aria-label="${esc(people[pi].name)} часов по теме ${ti+1}"></td>`).join('')}</tr>`;
 }).join('')+'</tbody></table></div>';
}
function collectTopicQuotas(){
 const people=teacherList();
 return schedule.topics.map((topic,ti)=>people.map((person,pi)=>Number($('topic_hours_'+ti+'_'+pi)?.value||0)));
}
/* Кнопка «Исправить» при несовпадении: вариант 1 — взять часы из таблицы тем
   и под них скорректировать общую нагрузку преподавателей в настройках. */
function fixMismatchFromTopics(){
 const people=teacherList();if(!people.length)return;
 const q=collectTopicQuotas();
 const totals=people.map((person,pi)=>q.reduce((sum,row)=>sum+(row[pi]||0),0));
 people.forEach((person,pi)=>{person.hours=totals[pi]});
 persist();teachersUI();stats();
 $('notice').innerHTML='<span class="ok">Нагрузка преподавателей обновлена по таблице тем: '+people.map((t,i)=>esc(t.name)+' — '+totals[i]+' ч').join('; ')+'. Применяем распределение…</span>';
 applyTopicDistribution();
}
/* Вариант 2 — оставить нагрузку из настроек и перераспределить часы
   внутри таблицы тем так, чтобы суммы колонок совпали с ней. */
function fixMismatchToTopics(){
 const people=teacherList();if(!people.length)return;
 const total=totalHours(),sumH=people.reduce((a,t)=>a+(Number(t.hours)||0),0);
 if(sumH!==total){
  $('notice').innerHTML='<div class="validation-errors"><b>Перераспределить темы нельзя.</b><p>Сумма нагрузок в настройках '+sumH+' ч, а объём графика '+total+' ч. Сначала приведите суммы настроек к '+total+' ч или нажмите «Настроить нагрузку по темам» — часы возьмутся из таблицы тем.</p></div>';return;
 }
 const rowNeed=schedule.topics.map((t,ti)=>schedule.slots.filter(s=>s.topic===ti).length);
 const remaining=rowNeed.slice();
 const quotas=schedule.topics.map(()=>people.map(()=>0));
 /* Жадная раздача: каждый преподаватель забирает часы, начиная с самых больших остатков тем. */
 people.map((person,pi)=>({pi,hours:Number(person.hours)||0})).sort((a,b)=>b.hours-a.hours).forEach(({pi,hours})=>{
  let left=hours;
  while(left>0){
   const order=remaining.map((r,ti)=>({ti,r})).filter(x=>x.r>0).sort((a,b)=>b.r-a.r);
   if(!order.length)break;
   const ti=order[0].ti,x=Math.min(order[0].r,left);
   quotas[ti][pi]+=x;remaining[ti]-=x;left-=x;
  }
 });
 if(remaining.some(r=>r>0)){
  $('notice').innerHTML='<div class="validation-errors"><b>Не удалось перераспределить темы под настройки.</b><p>Часть часов тем осталась неразделённой — проверьте нагрузки преподавателей и нажмите «Настроить нагрузку по темам».</p></div>';return;
 }
 schedule.topics.forEach((t,ti)=>people.forEach((person,pi)=>{const inp=$('topic_hours_'+ti+'_'+pi);if(inp)inp.value=quotas[ti][pi]}));
 $('notice').innerHTML='<span class="ok">Часы в таблице тем перераспределены под настройки нагрузки. Применяем распределение…</span>';
 applyTopicDistribution();
}
/* Кнопка «Исправить строку темы»: разложить часы темы по преподавателям
   пропорционально их общей нагрузке. */
function fixTopicRow(ti){
 const people=teacherList();if(!people.length)return;
 const need=schedule.slots.filter(s=>s.topic===ti).length;
 const weights=people.map(t=>Math.max(0,Number(t.hours)||0));
 const wsum=weights.reduce((a,b)=>a+b,0)||people.length;
 const eff=wsum?weights:people.map(()=>1);
 const es=eff.reduce((a,b)=>a+b,0);
 let used=0;const give=eff.map(w=>Math.floor(need*w/es));
 used=give.reduce((a,b)=>a+b,0);
 /* Остаток — преподавателям с наибольшей нагрузкой. */
 const order=people.map((p,pi)=>pi).sort((a,b)=>eff[b]-eff[a]);
 for(let i=0;used<need;i=(i+1)%order.length){give[order[i]]++;used++}
 give.forEach((g,pi)=>{const inp=$('topic_hours_'+ti+'_'+pi);if(inp)inp.value=g});
 $('notice').innerHTML='<span class="ok">Строка темы разложена по нагрузке преподавателей. Нажмите «Применить распределение по темам».</span>';
}
function applyTopicDistribution(){
 /* Дни с недопустимым числом часов (7/9/11) система чинит сама — иначе тема физически не влезет в лимит. */
 const rebuiltDays=autoFixDayHours();
 if(rebuiltDays){fillMetadata();calendarUI();detailUI();assignmentRepairNotice='Дни пересобраны автоматически: в каждом дне только '+allowedDayHours().join(' или ')+' ч. Распределение по темам применено к обновлённому календарю.'}
 const people=teacherList(),desired=schedule.topics.map((topic,ti)=>people.map((person,pi)=>Number($('topic_hours_'+ti+'_'+pi)?.value||0)));
 const topicSlots=schedule.topics.map((topic,ti)=>schedule.slots.map((slot,i)=>slot.topic===ti?i:-1).filter(i=>i>=0));
 for(let ti=0;ti<desired.length;ti++){
  const sum=desired[ti].reduce((a,b)=>a+b,0),need=topicSlots[ti].length;
  if(desired[ti].some(v=>!Number.isInteger(v)||v<0)||sum!==need){
   $('notice').innerHTML=`<div class="validation-errors"><b>Не удалось применить тему «${esc(schedule.topics[ti].title)}».</b><p>По теме должно быть распределено ровно ${need} ч, сейчас указано ${sum} ч.</p><div class="toolbar" style="margin-top:12px"><button class="primary" onclick="fixTopicRow(${ti})">Исправить строку темы</button></div></div>`;return;
  }
 }
 const teacherTotals=people.map((person,pi)=>desired.reduce((sum,row)=>sum+row[pi],0));
 const mismatches=people.map((person,pi)=>({pi,name:person.name,desired:teacherTotals[pi],setting:Number(person.hours)})).filter(x=>x.desired!==x.setting);
 if(mismatches.length){
  const rows=mismatches.map(m=>`<p><b>${esc(m.name)}</b>: по темам ${m.desired} ч, в настройках ${m.setting} ч (разница ${m.desired-m.setting>0?'+':''}${m.desired-m.setting} ч)</p>`).join('');
  $('notice').innerHTML=`<div class="validation-errors"><b>Общая нагрузка не совпадает.</b>${rows}<div class="toolbar" style="margin-top:12px"><button class="primary" onclick="fixMismatchFromTopics()">Настроить нагрузку по темам</button> <button class="alt" onclick="fixMismatchToTopics()">Перераспределить темы под нагрузку</button></div></div>`;return;
 }
 const creditIndex=creditSlotIndex();
 let creditTeacher='';
 if(creditIndex>=0){
  const ti=schedule.slots[creditIndex].topic;
  const chosen=creditOwnerName();
  const chosenHasQuota=chosen&&people.some(p=>p.name===chosen)&&(desired[ti][people.findIndex(p=>p.name===chosen)]||0)>=1;
  creditTeacher=chosenHasQuota?chosen:(model.examOwner&&model.examOwner!=='auto'?model.examOwner:String(model.assignments[creditIndex]||'').trim());
  if(!creditTeacher||!people.some(p=>p.name===creditTeacher)||desired[ti][people.findIndex(p=>p.name===creditTeacher)]<1){
   /* Назначений ещё нет — берём преподавателя с наибольшей квотой по теме зачёта. */
   let best=-1;
   people.forEach((person,pi)=>{if(desired[ti][pi]>best)best=desired[ti][pi],creditTeacher=person.name});
  }
  if(creditTeacher){model.examOwner=creditTeacher;const sel=$('examOwner');if(sel)sel.value=creditTeacher}
  const pi=people.findIndex(person=>person.name===creditTeacher);
  if(pi<0||desired[ti][pi]<1){
   $('notice').innerHTML='<div class="validation-errors"><b>Не назначен принимающий дифференцированный зачёт.</b><p>Выберите преподавателя в поле «Ответственный за итоговый зачёт» и укажите ему 1 час в строке темы «Дифференцированный зачёт».</p></div>';return;
  }
 }
 /* Единая сеть: квоты по темам → (преподаватель, день) → день. Такой подход
    позволяет перенести часы темы в другой день, если в одном дне дневной лимит
    преподавателя физически не даёт разместить все часы темы. */
 const next=Array(totalHours()).fill('');
 const nP=people.length,nD=schedule.days.length,nT=schedule.topics.length;
 const creditPi=creditIndex>=0?people.findIndex(person=>person.name===creditTeacher):-1;
 const creditDay=creditIndex>=0?schedule.slots[creditIndex].day:-1;
 const creditTopic=creditIndex>=0?schedule.slots[creditIndex].topic:-1;
 const dayFree=Array(nD).fill(0),topicDayHours=Array.from({length:nT},()=>Array(nD).fill(0));
 schedule.slots.forEach((s,i)=>{if(i!==creditIndex){dayFree[s.day]++;topicDayHours[s.topic][s.day]++}});
 const source=0,ttBase=1,tdBase=ttBase+nT*nP,dBase=tdBase+nP*nD,sink=dBase+nD,N=sink+1;
 const g=Array.from({length:N},()=>[]);
 const add=(u,v,c)=>{const a={to:v,cap:c,rev:g[v].length},b={to:u,cap:0,rev:g[u].length};g[u].push(a);g[v].push(b);return g[u].length-1};
 const ttEdge=[],tdEdge=Array.from({length:nP},()=>Array.from({length:nD},()=>({})));
 for(let pi=0;pi<nP;pi++){
  ttEdge[pi]=[];
  for(let ti=0;ti<nT;ti++){
   const cap=desired[ti][pi]-(creditIndex>=0&&ti===creditTopic&&pi===creditPi?1:0);
   ttEdge[pi][ti]=add(source,ttBase+ti*nP+pi,Math.max(0,cap));
   for(let di=0;di<nD;di++){
    const cnt=topicDayHours[ti][di];
    if(cnt>0)tdEdge[pi][di][ti]=add(ttBase+ti*nP+pi,tdBase+pi*nD+di,cnt);
   }
  }
 }
 for(let pi=0;pi<nP;pi++)for(let di=0;di<nD;di++){
  const cap=Math.max(0,effectiveCap(people[pi])-(creditIndex>=0&&pi===creditPi&&di===creditDay?1:0));
  if(cap>0)add(tdBase+pi*nD+di,dBase+di,Math.min(cap,dayFree[di]));
 }
 for(let di=0;di<nD;di++)if(dayFree[di]>0)add(dBase+di,sink,dayFree[di]);
 let flow=0;
 while(true){
  const level=Array(N).fill(-1),queue=[source];level[source]=0;
  for(let qi=0;qi<queue.length;qi++){const u=queue[qi];for(const e of g[u])if(e.cap>0&&level[e.to]<0){level[e.to]=level[u]+1;queue.push(e.to)}}
  if(level[sink]<0)break;
  const it=Array(N).fill(0);
  function dfs(u,f){if(u===sink)return f;for(;it[u]<g[u].length;it[u]++){const e=g[u][it[u]];if(e.cap>0&&level[e.to]===level[u]+1){const sent=dfs(e.to,Math.min(f,e.cap));if(sent){e.cap-=sent;g[e.to][e.rev].cap+=sent;return sent}}}return 0}
  let sent;while((sent=dfs(source,1e9))>0)flow+=sent;
 }
 const required=totalHours()-(creditIndex>=0?1:0);
 if(flow!==required){
  /* Находим темы, чьи квоты не удалось разместить, и объясняем причину. */
  const stuck=[];
  for(let ti=0;ti<nT;ti++){
   let placed=0;
   for(let pi=0;pi<nP;pi++){const e=g[source][ttEdge[pi][ti]];if(e)placed+=g[e.to][e.rev].cap}
   const want=desired[ti].reduce((a,b)=>a+b,0)-(creditIndex>=0&&ti===creditTopic?1:0);
   if(placed<want)stuck.push(`«${schedule.topics[ti].title}»: размещено ${placed} из ${want} ч`);
  }
  $('notice').innerHTML=`<div class="validation-errors"><b>Квоты по темам не умещаются в календарь.</b>${stuck.length?'<ul>'+stuck.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}<p>Причина — дневные лимиты: ${allowedDayHours().join('/')} ч в день и максимум часов в день у преподавателя.</p><div class="toolbar" style="margin-top:12px"><button class="primary" onclick="rebuildDaysByLimits();applyTopicDistribution()">Исправить: пересобрать дни и применить снова</button> <button class="alt" onclick="distribute()">Исправить: рассчитать график заново</button></div></div>`;return;
 }
 if(creditIndex>=0)next[creditIndex]=creditTeacher;
 for(let di=0;di<nD;di++){
  const byTopic=new Map();
  schedule.slots.forEach((s,i)=>{
   if(s.day!==di||i===creditIndex)return;
   if(!byTopic.has(s.topic))byTopic.set(s.topic,[]);
   byTopic.get(s.topic).push(i);
  });
  for(const [ti,ids] of byTopic){
   let pos=0;
   for(let pi=0;pi<nP&&pos<ids.length;pi++){
    const eIdx=tdEdge[pi][di][ti];
    if(eIdx===undefined)continue;
    const e=g[ttBase+ti*nP+pi][eIdx],sentCount=g[e.to][e.rev].cap;
    for(let k=0;k<sentCount&&pos<ids.length;k++)next[ids[pos++]]=people[pi].name;
   }
  }
 }
 if(next.some(name=>!name)){
  $('notice').innerHTML='<div class="validation-errors"><b>Не все часы удалось назначить.</b><p>Проверьте дневные лимиты и повторите распределение.</p></div>';return;
 }
 model.assignments=next;model.approved=false;persist();stats();calendarUI();themeUI();detailUI();refreshPortalDocsPreview();
 const result=check();
 $('notice').innerHTML=result.errors.length?`<div class="validation-errors">${result.errors.map(esc).join('<br>')}</div>`:'<span class="ok">Распределение по темам применено. Общая нагрузка и дневные лимиты проверены.</span>';
}
function detailUI(){ if(model.assignments.length!==totalHours()){$('detail').innerHTML='<p class="muted">Сначала заполните нагрузку и рассчитайте распределение.</p>';return}
 $('detail').innerHTML='<table><thead><tr><th>№ часа</th><th>Дата</th><th>Тема / работа</th><th>Преподаватель</th></tr></thead><tbody>'+schedule.slots.map((s,i)=>`<tr><td>${i+1}</td><td>${fmtDate(s.date||schedule.days[s.day].date)}</td><td>${esc(schedule.topics[s.topic]?.title||'')}</td><td><select onchange="manual(${i},this.value)">${teacherList().map(t=>`<option value="${esc(t.name)}" ${model.assignments[i]===t.name?'selected':''}>${esc(t.name)}</option>`).join('')}</select></td></tr>`).join('')+'</tbody></table>';
}
function manual(i,name){
 const person=teacherList().find(t=>t.name===name);if(!person)return;
 const day=schedule.slots[i].day;
 const totalWithout=model.assignments.reduce((n,x,j)=>n+(j!==i&&x===name?1:0),0);
 const dayWithout=model.assignments.reduce((n,x,j)=>n+(j!==i&&x===name&&schedule.slots[j].day===day?1:0),0);
 if(totalWithout>=+person.hours){$('notice').innerHTML='<span class="danger">Нельзя назначить: будет превышена общая нагрузка преподавателя '+esc(name)+'.</span>';detailUI();return}
 if(dayWithout>=effectiveCap(person)){$('notice').innerHTML='<span class="danger">Нельзя назначить: '+esc(name)+' уже достиг(ла) дневного лимита '+effectiveCap(person)+' ч на '+fmtDate(schedule.days[day].date)+'.</span>';detailUI();return}
 model.assignments[i]=name;model.approved=false;persist();stats();calendarUI();themeUI();detailUI();$('notice').textContent='Назначение изменено. Общий и дневной лимиты проверены.';
}
/* Тип конфигурации зависит от вида практики: студенческий кабинет учебного
   раздела принимает UPPM05_CONFIG, кабинет производственной практики — PP06_CONFIG. */
function configType(){return practiceKindCode()==='stud'?'UPPM05_CONFIG':'PP06_CONFIG'}
function buildConfig(approved){return {type:configType(),version:1,approved,issuedAt:new Date().toISOString(),group:schedule.group,year:schedule.year,title:schedule.title,practiceKind:practiceKindCode(),source:schedule.source,days:schedule.days,topics:schedule.topics,slots:schedule.slots,teachers:model.teachers,assignments:model.assignments,examOwner:model.assignments.at(-1)||null,totalHours:totalHours(),grading:'2–5',note:schedule.title}}
function download(name,contents,mime='application/json;charset=utf-8'){const blob=new Blob([contents],{type:mime}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
/* Выгрузка JSON не сбрасывает утверждение и не требует повторного утверждения:
   если график уже утверждён, файл уходит утверждённым, а проверка полноты нужна
   только при самом утверждении. */
function exportConfig(approved){if(approved){const c=check();if(!c.complete){$('notice').textContent='Нельзя утвердить: '+c.errors.join(' ');return}model.approved=true;persist();stats();studentsUI()}download(model.approved?'UTVERZHDENNYI_GRAFIK_PRAKTIKI.json':'CHERNOVIK_GRAFIKA_PRAKTIKI.json',JSON.stringify(buildConfig(model.approved),null,2));$('notice').textContent=model.approved?'Утверждённый график скачан. Студент импортирует его в свой кабинет.':'Файл скачан как черновик. Студент может загрузить его без утверждения: часы и темы в нём корректные.';if(approved){publishCurrentPractice(false)}}

/* ---------- Публикация практик для студенческой версии ---------- */
/* Разделы портала публикуют практики независимо: кабинет производственной
   практики пишет published.js в корень сайта, кабинет учебной — свой файл
   up-pm05/published.js. Поэтому библиотека делится по виду практики: список
   публикации показывает только практики своего раздела, а опубликованная
   практика всегда уходит в тот раздел, которому принадлежит кабинет. */
const PUB_KEY='pp06_publish_library_v1';
const PUB_NL=String.fromCharCode(10);
function pubKindOf(c){
 const code=c&&c.practiceKind==='stud'?'stud':c&&c.practiceKind==='production'?'production':(/учебн/i.test(String((c||{}).title||''))?'stud':'production');
 return code;
}
function practiceKindLabel(c){return pubKindOf(c)==='stud'?'учебная':'производственная'}
function pubScope(){return practiceKindCode()==='stud'?'stud':'production'}
function pubList(){try{const a=JSON.parse(localStorage.getItem(PUB_KEY));return Array.isArray(a)?a:[]}catch(e){return[]}}
function pubListScope(){return pubList().filter(c=>pubKindOf(c)===pubScope())}
function pubSave(a){try{localStorage.setItem(PUB_KEY,JSON.stringify(a))}catch(e){$('notice').innerHTML='<span class="danger">Не удалось сохранить библиотеку публикации: хранилище браузера переполнено. Скачайте published.js и распространяйте его как файл.</span>'}}
function pubId(c){return [c.title||'',c.group||'',c.year||''].join('|')}
/* Куда положить файл раздела — подсказка преподавателю. */
function pubFileNote(){return pubScope()==='stud'?'up-pm05/published.js рядом с up-pm05/student.html':'published.js в корне сайта рядом со student.html'}
/* Добавляет текущий утверждённый график в библиотеку опубликованных практик. */
function publishCurrentPractice(showMessage=true){
 const c=check();
 if(!c.complete){if(showMessage)$('notice').innerHTML='<span class="danger">Нельзя опубликовать: сначала рассчитайте график — '+c.errors.map(esc).join(' ')+'</span>';return false}
 const cfg=buildConfig(true);
 /* Вид берём из переключателя кабинета, чтобы практика не попала в чужой раздел. */
 cfg.practiceKind=pubScope();
 const arr=pubList().filter(x=>pubId(x)!==pubId(cfg));
 arr.push(cfg);pubSave(arr);publishUI();
 if(showMessage)$('notice').innerHTML='<span class="ok">Практика «'+esc(cfg.title)+'» добавлена в список публикации раздела «'+practiceKindWord()+'». Скачайте published.js и положите его в '+pubFileNote()+'.</span>';
 return true;
}
/* Формирует содержимое published.js только для практик своего раздела. */
function publishedJsContent(){
 const arr=pubListScope(),stud=pubScope()==='stud';
 const head='/* published.js - опубликованные практики раздела "'+(stud?'Учебная практика':'Производственная практика')+'".';
 return [head,
  '   Создано '+new Date().toLocaleString('ru-RU')+' кабинетом преподавателя.',
  '   Положите этот файл в '+pubFileNote()+'. */',
  'window.'+(stud?'PP06_PUBLISHED_STUD':'PP06_PUBLISHED')+' = '+JSON.stringify(arr,null,2)+';'
 ].join(PUB_NL)+PUB_NL;
}
function downloadPublishedJs(){
 const arr=pubListScope();
 if(!arr.length){$('notice').textContent='Список публикации пуст. Нажмите «Опубликовать практику».';return}
 download('published.js',publishedJsContent(),'application/javascript;charset=utf-8');
 $('notice').innerHTML='<span class="ok">published.js скачан ('+arr.length+' практик раздела «'+practiceKindWord()+'»). Положите его в '+pubFileNote()+' — практики появятся у студентов этого раздела.</span>';
}
/* Индексы кнопок относятся к списку своего раздела, а удаляем по идентификатору. */
function publishRemove(i){const c=pubListScope()[i];if(!c)return;pubSave(pubList().filter(x=>pubId(x)!==pubId(c)));publishUI()}
function publishDownloadOne(i){const c=pubListScope()[i];if(c)download((c.title||'praktika').replace(/[^\p{L}\p{N}]+/gu,'_')+'_'+(c.group||'').replace(/[^\p{L}\p{N}]+/gu,'_')+'.json',JSON.stringify(c,null,2))}
function publishUI(){
 const box=$('publishedList');if(!box)return;
 const arr=pubListScope(),other=pubList().length-arr.length;
 const note=other?'<p class="muted">Ещё '+other+' практик(и) другого вида — они публикуются из кабинета преподавателя своего раздела.</p>':'';
 if(!arr.length){box.innerHTML='<p class="muted">В разделе «'+practiceKindWord()+'» опубликованных практик пока нет. Настройте график и нажмите «Опубликовать текущий график».</p>'+note;return}
 box.innerHTML='<table><thead><tr><th>Название практики</th><th>Вид</th><th>Группа</th><th>Год</th><th>Часов</th><th>Статус</th><th>Действия</th></tr></thead><tbody>'+arr.map((c,i)=>`<tr><td>${esc(c.title||'')}</td><td>${practiceKindLabel(c)}</td><td>${esc(c.group||'')}</td><td>${esc(c.year||'')}</td><td>${c.totalHours||0}</td><td>${c.approved?'<span class="ok">утверждена</span>':'<span class="danger">черновик</span>'}</td><td><button class="alt" onclick="publishDownloadOne(${i})">Скачать JSON</button><button class="alt" onclick="publishRemove(${i})">Убрать</button></td></tr>`).join('')+'</tbody></table>'+note;
}

async function importConfig(file){if(!file)return;try{if(!releaseSplitForNewSchedule())return;const obj=JSON.parse(await file.text());if(!SCHEDULE_TYPES.includes(obj.type)||obj.version!==1||!Array.isArray(obj.slots)||!Array.isArray(obj.days)||!Array.isArray(obj.topics))throw Error('Неверный формат конфигурации: ожидался тип '+SCHEDULE_TYPES.join(', '));schedule={title:obj.title||BASE.title,group:obj.group||BASE.group,year:obj.year||BASE.year,practiceKind:obj.practiceKind==='stud'?'stud':obj.practiceKind==='production'?'production':(String(obj.type||'').indexOf('UPPM05')===0?'stud':/учебн/i.test(String(obj.title||''))?'stud':'production'),days:obj.days,topics:obj.topics,slots:obj.slots,source:obj.source||'Импортированный JSON'};model={...model,teachers:(obj.teachers||model.teachers).map(t=>({...t,maxPerDay:Number(t.maxPerDay)||6})),assignments:obj.assignments||[],approved:!!obj.approved};assignmentRepairNotice='';persist();initUI();$('notice').textContent='Конфигурация загружена.'}catch(e){alert('Ошибка импорта: '+e.message)}}

/* ---------- Импорт исходных графиков ---------- */
function csvRows(text,delimiter){
 const rows=[];let row=[],cell='',q=false;
 for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'&&q&&text[i+1]==='"'){cell+='"';i++}else if(c==='"')q=!q;else if(c===delimiter&&!q){row.push(cell.trim());cell=''}else if((c==='\n'||c==='\r')&&!q){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell.trim());if(row.some(x=>x!==''))rows.push(row);row=[];cell=''}else cell+=c}
 row.push(cell.trim());if(row.some(x=>x!==''))rows.push(row);return rows;
}
function detectDelimiter(text){const first=text.split(/\r?\n/).find(x=>x.trim())||'';return [',',';','\t'].map(d=>[d,first.split(d).length]).sort((a,b)=>b[1]-a[1])[0][0]}
function unzipEntries(buffer){
 const bytes=new Uint8Array(buffer),view=new DataView(buffer);let eocd=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--)if(view.getUint32(i,true)===0x06054b50){eocd=i;break}
 if(eocd<0)throw Error('Не удалось прочитать DOCX/XLSX как ZIP-контейнер.');
 const count=view.getUint16(eocd+10,true),cdOffset=view.getUint32(eocd+16,true),files={};let p=cdOffset;
 for(let n=0;n<count;n++){if(view.getUint32(p,true)!==0x02014b50)break;const method=view.getUint16(p+10,true),csize=view.getUint32(p+20,true),usize=view.getUint32(p+24,true),nl=view.getUint16(p+28,true),el=view.getUint16(p+30,true),cl=view.getUint16(p+32,true),lo=view.getUint32(p+42,true),name=new TextDecoder().decode(bytes.slice(p+46,p+46+nl));const lp=lo+30+view.getUint16(lo+26,true)+view.getUint16(lo+28,true);files[name]={method,csize,usize,data:bytes.slice(lp,lp+csize)};p+=46+nl+el+cl}
 return files;
}
async function unzipText(buffer,path){
 const f=unzipEntries(buffer)[path];if(!f)throw Error('В файле не найден '+path);
 let data=f.data;
 if(f.method===8){const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));data=new Uint8Array(await new Response(stream).arrayBuffer())}
 return new TextDecoder().decode(data);
}
async function docxTables(file){
 const xml=await unzipText(await file.arrayBuffer(),'word/document.xml'),doc=new DOMParser().parseFromString(xml,'application/xml');
 const tables=[...doc.getElementsByTagName('w:tbl')].map(tbl=>[...tbl.getElementsByTagName('w:tr')].map(tr=>[...tr.getElementsByTagName('w:tc')].map(tc=>[...tc.getElementsByTagName('w:t')].map(t=>t.textContent).join('').trim())));
 if(tables.length)return tables;
 const paragraphs=[...doc.getElementsByTagName('w:p')].map(p=>[...p.getElementsByTagName('w:t')].map(t=>t.textContent).join(' ').trim()).filter(Boolean);
 return [pdfTextRows(paragraphs.join('\n'))];
}
function pdfTextRows(text){
 const out=[['Дата','Тема / вид работ','Часы','Раздел']];
 for(const raw of text.split(/\n+/)){
  const line=raw.trim();if(!line)continue;
  const dm=line.match(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+\d{4}/i);
  const hm=line.match(/\((\d+)\s*(?:ч|час(?:а|ов)?)?\)|\b(\d+)\s*(?:ч|час(?:а|ов)?)\b/i);
  if(!dm||!hm)continue;
  const hours=+(hm[1]||hm[2]),date=dm[0];
  let topic=line.replace(dm[0],' ').replace(hm[0],' ').replace(/^\s*\d+[.)-]?\s*/,'').replace(/\s{2,}/g,' ').trim();
  if(topic&&hours>0)out.push([date,topic,String(hours),'']);
 }
 return out;
}
async function readPdf(file){
 if(!window.pdfjsLib)throw Error('Модуль чтения PDF не загрузился. Проверьте подключение к интернету или сохраните PDF как DOCX/CSV.');
 pdfjsLib.GlobalWorkerOptions.workerSrc=(typeof TA_PDF_WORKER==='string'&&TA_PDF_WORKER)?TA_PDF_WORKER:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
 const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise,lines=[];
 for(let p=1;p<=pdf.numPages;p++){const page=await pdf.getPage(p),content=await page.getTextContent();let rows=[];for(const item of content.items){if(!item.str.trim())continue;const y=Math.round(item.transform[5]);let row=rows.find(x=>Math.abs(x.y-y)<=2);if(!row){row={y,items:[]};rows.push(row)}row.items.push({x:item.transform[4],text:item.str})}rows.sort((a,b)=>b.y-a.y).forEach(r=>lines.push(r.items.sort((a,b)=>a.x-b.x).map(x=>x.text).join('  ')))}
 return pdfTextRows(lines.join('\n'));
}
/* Служебные строки таблицы графика: шапка, итоги, названия модулей и разделов.
   Они не являются темами — иначе «МДК.06.01 …» или «Раздел 1» попадали в план
   отдельной темой. */
function isServiceRow(title){
 return /^(итого|всего|примечание|пояснени|мдк|умд|пм[\s.]|модул|тема\s*\d|раздел\s*\d)/i.test(String(title).trim());
}
/* Индексы строк-заголовков разделов. Кроме явного названия модуля заголовок
   узнаётся по часам: если у строки без даты часы равны сумме часов нескольких
   следующих строк с датой (до следующего такого же заголовка) и это не мелкий
   шаг расписания, а объём раздела, — это итог раздела, а не тема.
   Часы раздела нужны только как контрольная сумма — слоты по ним не строятся. */
function sectionHeaderRows(rows,cols){
 const {di,ti,hi,noDates}=cols,out=new Set();
 const hoursOf=r=>{const v=Number(String(hi>=0?r[hi]||'':'').replace(',','.'));return Number.isInteger(v)&&v>0?v:0};
 const dated=r=>!noDates&&di>=0&&!!String(r[di]||'').trim();
 rows.forEach((r,ri)=>{const t=String(r[ti]||'').trim();if(t&&isServiceRow(t))out.add(ri)});
 if(noDates)return out;
 const undated=[];
 rows.forEach((r,ri)=>{if(!out.has(ri)&&hoursOf(r)&&!dated(r))undated.push(ri)});
 undated.forEach((ri,gi)=>{
  const next=undated[gi+1]??rows.length;let sum=0,lines=0;
  for(let k=ri+1;k<next;k++)if(hoursOf(rows[k])&&dated(rows[k])){sum+=hoursOf(rows[k]);lines++}
  if(lines>1&&sum===hoursOf(rows[ri]))out.add(ri);
 });
 return out;
}
function setImportTable(tables,name){
 const score=t=>{const flat=t.flat().join(' ');return Math.min(t.length,100)+Math.max(...t.map(r=>r.length),1)*3+(/дата|число/i.test(flat)?20:0)+(/час|об[ъе]м/i.test(flat)?20:0)+(/тема|вид работ|содержание/i.test(flat)?20:0)+(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(flat)?30:0)};
 const selected=[...tables].sort((a,b)=>score(b)-score(a))[0];
 importedTables=[selected];importedFileName=name;
 const maxCols=Math.max(...selected.map(r=>r.length),1),headers=Array.from({length:maxCols},(_,i)=>`Столбец ${i+1}`);
 const header=selected[0]||[],options=headers.map((x,i)=>`<option value="${i}">${esc(header[i]||x)}</option>`).join('');
 const find=re=>header.findIndex(x=>re.test(x));
 const date=find(/дат|числ|день/i),hours=find(/час|об[ъе]м|продолж/i),section=find(/раздел|код|пк/i);
 /* Колонка преподавателя («Руководитель», «Преподаватель», «Ф.И.О.»): если она
    есть, уже расписанные в ней часы становятся закреплёнными назначениями. */
 const teacher=find(/руковод|преподават|ф\.?\s*и\.?\s*о|ведущ|закреп/i);
 /* Колонка тем: заголовок подходит И в ячейках есть длинные тексты.
    «Номер темы» с значениями «1-4», «5-8.» под правило не попадает — берутся
    «Виды работ, темы» (самая длинная текстовая колонка). */
 const isMostlyNumeric=(c)=>{const v=selected.slice(1,20).map(r=>String(r[c]||'').trim()).filter(Boolean);return v.length&&v.filter(x=>/^[\d.,\-–—()]+$/.test(x)).length>=v.length*.6};
 const avgLen=(c)=>selected.slice(0,20).reduce((a,r)=>a+String(r[c]||'').length,0);
 const topicCandidates=[...header.keys()].filter(c=>/вид|тем|содержание|наимен|работ|задани/i.test(String(header[c]||''))&&!isMostlyNumeric(c));
 let topic=topicCandidates.length?topicCandidates.reduce((a,b)=>avgLen(b)>avgLen(a)?b:a):-1;
 if(topic<0)topic=guessLongestColumn(selected);
 if(topic<0||isMostlyNumeric(topic)||topic===date)topic=bestTextColumn(selected,date,hours,section,teacher);
 ['mapDate','mapTopic','mapHours','mapSection','mapTeacher'].forEach(id=>$(id).innerHTML='<option value="-1">— не использовать —</option>'+options);
 $('mapDate').value=date>=0?date:guessColumn(selected,/^\s*(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+\d{4})/i);
 $('mapTopic').value=topic>=0?topic:guessLongestColumn(selected);
 $('mapHours').value=hours>=0?hours:guessNumericColumn(selected);
 $('mapSection').value=section;
 $('mapTeacher').value=teacher;
 editImportedRows(selected,[date,topic,hours,section,teacher].filter(x=>x>=0));
 $('importStatus').textContent=`Файл «${name}»: выбрана таблица с ${selected.length} строками. Проверьте соответствие столбцов, при необходимости исправьте значения прямо в таблице и примените график.`+(teacher>=0?' Найден столбец преподавателя — уже расписанные в нём часы будут закреплены, а остальные система заполнит сама.':'');
}
function guessColumn(rows,re){for(let c=0;c<Math.max(...rows.map(r=>r.length));c++)if(rows.slice(0,12).some(r=>re.test(String(r[c]||''))))return c;return -1}
/* Лучшая текстовая колонка (темы): самая длинная среди нечисловых,
   исключая уже занятые столбцы даты/часов/раздела. */
function bestTextColumn(rows,...taken){
 const cols=Math.max(...rows.map(r=>r.length));
 let best=-1,score=-1;
 for(let c=0;c<cols;c++){
  if(taken.includes(c)||isMostlyNumericCol(rows,c))continue;
  const s=rows.slice(0,20).reduce((a,r)=>{const t=String(r[c]||'').trim();return a+(/[а-яёa-z]{4,}/i.test(t)?t.length:0)},0);
  if(s>score){score=s;best=c}
 }
 return best;
}
function isMostlyNumericCol(rows,c){const v=rows.slice(1,25).map(r=>String(r[c]||'').trim()).filter(Boolean);return v.length&&v.filter(x=>/^[\d.,\-–—()]+$/.test(x)).length>=v.length*.6}
function guessLongestColumn(rows){let max=Math.max(...rows.map(r=>r.length)),best=-1,score=-1;for(let c=0;c<max;c++){let s=rows.slice(0,15).reduce((a,r)=>a+String(r[c]||'').length,0);if(s>score){score=s;best=c}}return best}
function guessNumericColumn(rows){let max=Math.max(...rows.map(r=>r.length));for(let c=0;c<max;c++){let vals=rows.slice(1,20).map(r=>String(r[c]||'').trim()).filter(Boolean);if(vals.length&&vals.filter(x=>/^\d+(?:[.,]\d+)?$/.test(x)).length>=Math.max(2,vals.length*.5))return c}return -1}
async function handleScheduleFile(file){
 if(!file)return;try{
  const ext=file.name.split('.').pop().toLowerCase();let tables=[];$('scheduleTotal').value='';$('scheduleTitle').value=file.name.replace(/\.[^.]+$/,'');$('scheduleGroup').value='';$('scheduleStart').value='';$('scheduleEnd').value='';
  /* XLSX и PDF читаются внешними библиотеками, которые подгружаются с CDN после
     входа. Если сеть медленная, ждём их появления вместо отказа. */
  if(ext==='xlsx'||ext==='xls'||ext==='pdf')await taWaitLibs(ext);  if(ext==='csv'||ext==='tsv'||ext==='txt'){const text=await file.text();tables=[csvRows(text,ext==='tsv'?'\t':detectDelimiter(text))]}
  else if(ext==='docx'){tables=await docxTables(file)}
  else if(ext==='xlsx'||ext==='xls'){if(!window.XLSX)throw Error('Модуль XLSX не загрузился. Проверьте подключение к интернету или сохраните таблицу как CSV.');const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});tables=wb.SheetNames.map(n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:''}))}
  else if(ext==='pdf'){tables=[await readPdf(file)]}
  else if(ext==='json'){await importScheduleJson(file);return}
  else throw Error('Формат не поддерживается. Используйте DOCX, PDF, XLSX, CSV, TSV, TXT или JSON.');
  tables=tables.filter(t=>t&&t.length&&t.some(r=>r.some(c=>String(c??'').trim())));
  if(!tables.length)throw Error('В файле не найдены таблицы или строки с данными.');
  setImportTable(tables,file.name);
 }catch(e){$('importStatus').innerHTML='<span class="danger">'+esc(e.message)+'</span>'}
}
/* Переносит введённые пользователем название и группу в график. Нужен перед
   сохранением и выгрузкой документов: сами поля пишут в schedule по вводу,
   но кнопки вызывают функцию и до того, как поле потеряет фокус. */
function syncMetaFields(){
 const title=$('scheduleTitle').value.trim(),group=$('scheduleGroup').value.trim();
 if(title)schedule.title=title;
 if(group)schedule.group=group;
}
/* Ставит в поля название и группу из графика. Нужен только там, где график
   подменяется программно (загрузка JSON, восстановление встроенного): в
   остальных случаях поля — источник истины и перерисовкой не затрагиваются. */
function fillMetaInputs(){
 $('scheduleTitle').value=schedule.title||'';
 $('scheduleGroup').value=schedule.group||'';
}
/* Период показываем по датированным дням и только в пустые поля. В графике
   из файла первые дни часто без даты (объединённые ячейки), а последний день
   может быть далеко от остальных: брать даты по краям массива нельзя — поле
   «Дата начала» становилось пустым и расстановка требовала ввести период
   заново. Введённый пользователем период не перезаписываем. */
function fillMetadata(){
 const dated=schedule.days.map(d=>String(d.date||'').trim()).filter(Boolean).sort();
 if(dated.length){
  if(!$('scheduleStart').value)$('scheduleStart').value=dated[0];
  if(!$('scheduleEnd').value)$('scheduleEnd').value=dated[dated.length-1];
 }
 $('scheduleTotal').value=totalHours();
}
/* Ручной перенос графика на другие даты: дни сохраняют свою длительность,
   даты берутся из указанного периода (по умолчанию — только рабочие дни). */
function applyManualDates(){
 if(!schedule.days.length){$('importStatus').innerHTML='<span class="danger">Сначала загрузите график — пока нет дней, которые можно перенести.</span>';return}
 applyLoadTarget(true);
 schedule.title=$('scheduleTitle').value.trim()||schedule.title;
 schedule.group=$('scheduleGroup').value.trim()||schedule.group;
 const start=$('scheduleStart').value,end=$('scheduleEnd').value,weekends=$('datesAllowWeekends')?.checked;
 if(!start||!end){$('importStatus').innerHTML='<span class="danger">Укажите дату начала и дату окончания.</span>';return}
 if(start>end){$('importStatus').innerHTML='<span class="danger">Дата окончания раньше даты начала.</span>';return}
 const dates=[];const cur=new Date(start+'T00:00:00'),last=new Date(end+'T00:00:00');
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 for(let d=new Date(cur);d<=last;d.setDate(d.getDate()+1)){
  if(!weekends&&!isWorkDay(iso(d)))continue;
  dates.push(iso(d));
  if(dates.length>=schedule.days.length)break;
 }
 if(dates.length!==schedule.days.length){
  $('importStatus').innerHTML=`<span class="danger">В выбранном периоде ${dates.length} ${weekends?'календарных':'рабочих'} ${dates.length===1?'день':(dates.length<5?'дня':'дней')}, а в графике ${schedule.days.length}. Подберите период так, чтобы количество ${weekends?'дней':'рабочих дней'} совпадало, или включите перенос по всем календарным дням.</span>`;
  return;
 }
 schedule.days.forEach((day,i)=>{day.date=dates[i]});
 schedule.slots.forEach(slot=>{slot.date=schedule.days[slot.day]?.date||slot.date});
 schedule.year=+start.slice(0,4);
 model.assignments=[];model.approved=false;
 syncBackupAfterScheduleEdit();persist();
 teachersUI();stats();calendarUI();themeUI();detailUI();
 $('importStatus').innerHTML=`<span class="ok">Даты графика обновлены: ${fmtDate(dates[0])} — ${fmtDate(schedule.days.at(-1).date)} (${schedule.days.length} ${weekends?'календарных':'рабочих'} дней). Распределение преподавателей сброшено — рассчитайте его заново.</span>`;
}
function applyScheduleTotal(){
 const want=+$('scheduleTotal').value;
 if(!Number.isInteger(want)||want<1){$('importStatus').innerHTML='<span class="danger">Укажите общий объём целым числом часов (не меньше 1).</span>';return}
 const rows=importedTables[0];
 if(!rows||!rows.length){$('importStatus').innerHTML='<span class="danger">Сначала загрузите файл графика — затем можно будет скорректировать часы по строкам, чтобы сумма стала равна '+want+' ч.</span>';return}
 const di=+$('mapDate').value,ti=+$('mapTopic').value,hi=+$('mapHours').value,si=+$('mapSection').value;
 $('importStatus').innerHTML=`<span class="ok">Цель: ${want} ч. Исправьте числа в редактируемых ячейках часов так, чтобы их сумма стала ${want} ч, и нажмите «Использовать этот график».</span>`;
 editImportedRows(rows,[di,ti,hi,si].filter(x=>Number.isInteger(x)&&x>=0));
}
/* Инлайн-редактор извлечённых строк: правка часов/тем прямо в предпросмотре. */
function editImportedRows(rows,editCols){
 const host=$('importPreview');
 host.innerHTML='<table><tbody>'+rows.map((r,ri)=>'<tr>'+r.map((c,ci)=>editCols.includes(ci)
  ?`<td><input class="import-cell" data-row="${ri}" data-col="${ci}" value="${esc(String(c??''))}"></td>`
  :`<td>${esc(String(c??''))}</td>`).join('')+'</tr>').join('')+'</tbody></table>';
 host.querySelectorAll('.import-cell').forEach(inp=>inp.addEventListener('change',()=>{
  const table=importedTables[0];const row=+inp.dataset.row,col=+inp.dataset.col;
  if(table&&table[row])table[row][col]=inp.value;
 }));
 $('importMapping').classList.remove('hidden');
}
function applyImportedSchedule(){
 if(!releaseSplitForNewSchedule())return;
 const enteredBefore=+$('scheduleTotal').value;const rows=importedTables[0]||[],di=+$('mapDate').value,ti=+$('mapTopic').value,hi=+$('mapHours').value,si=+$('mapSection').value,mi=+$('mapTeacher').value;
 if(ti<0){$('importStatus').textContent='Нужно указать столбец с темой (видом работ). Часы можно взять из отдельного столбца или из пометок вида (4) в ячейке даты.';return}
 /* Дату можно не указывать вовсе: тогда график импортируется без календаря,
    и даты расставляются по параметрам из выбранного периода. */
 const noDates=di<0;
 const daysMap=new Map(),topicMap=new Map(),slots=[],newTopics=[];let currentDate='';
 /* Ф.И.О. из колонки «Руководитель» пишутся прямо в слот: при пересборке дней
    по лимитам слоты переносятся как объекты, поэтому закрепление уцелевает. */
 const addEntry=(date,h,topic,section)=>{
  if(!Number.isInteger(h)||h<1)return;
  const key=noDates?'':date;
  let dayIndex;if(!daysMap.has(key)){dayIndex=daysMap.size;daysMap.set(key,{date:key,hours:0})}else dayIndex=[...daysMap.keys()].indexOf(key);
  daysMap.get(key).hours+=h;
  const tkey=section+'|'+topic;let topicIndex;
  if(!topicMap.has(tkey)){topicIndex=newTopics.length;topicMap.set(tkey,topicIndex);newTopics.push({section,title:topic,hours:0})}else topicIndex=topicMap.get(tkey);
  newTopics[topicIndex].hours+=h;
  for(let k=0;k<h;k++)slots.push({day:dayIndex,date:key,order:slots.filter(x=>x.day===dayIndex).length+1,topic:topicIndex,
   teacher:String(rowTeacherQueue.length?rowTeacherQueue.shift():(rowTeacherRest||'')).trim()});
};
 let rowTeacherQueue=[],rowTeacherRest='';
 const headerRows=sectionHeaderRows(rows,{di,ti,hi,noDates});let sectionHoursSum=0;
 rows.forEach((r,ri)=>{
  if(ri===0&&r.some(x=>/дат|тема|работ|час|раздел/i.test(String(x))))return;
  const dateCell=noDates?'':String(r[di]||'').trim();if(dateCell)currentDate=dateCell;
  const title=String(r[ti]||'').trim();if(!title||/^[\d.,\-–—()]+$/.test(title))return;
  /* Строка-заголовок раздела («МДК.06.01 …», «УМД.05.01 …», «Раздел 1») часто
     несёт суммарные часы всего раздела. Темой она не становится: иначе
     раздел на 42 ч попадал в план отдельной темой и объём удваивался.
     Часы раздела нужны только как контрольная сумма. */
  if(headerRows.has(ri)||isServiceRow(title)){
   const sh=Number(String(hi>=0?r[hi]||'':'').replace(',','.'));
   if(Number.isInteger(sh)&&sh>0&&!/^(итого|всего)/i.test(title))sectionHoursSum+=sh;
   return;
  }
  const htxt=hi>=0?String(r[hi]||'').trim():'';
  let rowHours=Number(htxt.replace(',','.'));
  if(!Number.isInteger(rowHours)||rowHours<1){const hm=(dateCell+' '+htxt).match(/\((\d+)\s*(?:ч|час)?\)|(\d+)\s*(?:ч|час(?:а|ов)?)\b/i);rowHours=hm?+(hm[1]||hm[2]):0}
  const section=si>=0?String(r[si]||'').trim():'';
  /* В колонке «Руководитель» часы расписаны по Ф.И.О.: «Иванов И.И. — 2 ч Петров П.П. — 1 ч».
     Разбираем пары и раздаём имена по слотам; если часов нет вовсе — считаем всю ячейку одним Ф.И.О. */
  const rowTeacher=mi>=0?String(r[mi]||'').trim():'';
  rowTeacherQueue=[];rowTeacherRest='';
  if(rowTeacher){
   const pairs=[...rowTeacher.matchAll(/([^—–\-\d]+?)\s*[—–\-]\s*(\d+)\s*ч/ig)];
   if(pairs.length)pairs.forEach(m=>{const name=String(m[1]||'').trim();for(let k=0;k<(+m[2]||0);k++)rowTeacherQueue.push(name)});
   else rowTeacherRest=rowTeacher;
  }
  if(noDates){addEntry('',rowHours,title,section);return}
  const dateTokens=[...String(dateCell||currentDate).matchAll(/(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\s+\d{4})(?:\s*\((\d+)\s*(?:ч|час(?:а|ов)?)?\))?/gi)];
  if(dateTokens.length>1&&dateTokens.every(m=>m[2])){
   dateTokens.forEach(m=>addEntry(dateISO(m[1]),+m[2],title,section));
  }else{
   const date=dateISO(currentDate||dateCell);
   if(!date){addEntry('',rowHours,title,section);return}
   let h=rowHours;
   if(!h){const m=String(dateCell).match(/\((\d+)\s*(?:ч|час)?\)/i);h=m?+m[1]:0}
   addEntry(date,h,title,section);
  }
 });
 if(!slots.length){$('importStatus').innerHTML='<span class="danger">Не удалось определить строки с темой и целым количеством часов. Проверьте столбцы или сохраните график в CSV по шаблону.</span>';return}
 const newDays=[...daysMap.values()].sort((a,b)=>String(a.date).localeCompare(String(b.date))),index=new Map(newDays.map((d,i)=>[d.date,i]));
 slots.forEach(s=>s.day=index.get(s.date));
 schedule={title:$('scheduleTitle').value.trim()||`График практики — ${importedFileName}`,group:$('scheduleGroup').value.trim()||'Группа не указана',year:+(($('scheduleStart').value||newDays[0].date||'2026').slice(0,4))||new Date().getFullYear(),days:newDays,topics:newTopics,slots,source:importedFileName};
 model.assignments=[];model.approved=false;
 /* Дат в файле нет — не оставляем график без календаря, а сразу раскладываем
    часы по выбранному периоду: 6–8 ч в день, суббота — по галочке. */
 const datesMissing=!newDays.some(d=>d.date);
 let placed=null,fixedAfterImport=false;
 if(datesMissing){
  placed=datePlan();
  if(placed.ok){relayoutSlots(placed.dates,placed.perDay);fillMetadata()}
  else fillMetadata();
 }else{
  fillMetadata();
  /* Файлы учебных графиков часто содержат 4/7/9/11 ч в день — система сразу приводит раскладку к 6/8. */
  fixedAfterImport=autoFixDayHours();
 }
 /* Часы, расписанные в файле по Ф.И.О., закрепляем и добавляем преподавателей
    в список: если в графике заполнена первая половина практики, вторая
    останется пустой — её дозаполнит «Рассчитать график преподавателей». */
 const pinned=adoptImportedTeachers();
 persist();$('importMapping').classList.add('hidden');
 const dateNote=datesMissing
  ?(placed&&placed.ok
    ?`<b>Дат в файле не было — расставлены по параметрам:</b> ${esc(datePlanText(placed))}, ${fmtDate(placed.dates[0])} — ${fmtDate(placed.dates[placed.dates.length-1])}.${placed.extended?' <span class="danger">В выбранном периоде '+placed.periodDays+' дней — последние дни вышли за дату окончания.</span>':''}`
    :`<div class="validation-errors"><b>Дат в файле нет, и расставить их не удалось.</b><p>${esc(placed?placed.reason:'Не указана дата начала периода.')}</p><p>Укажите «Дату начала» (и при необходимости «Дату окончания») и нажмите «Расставить даты по параметрам».</p><div class="toolbar"><button class="primary" onclick="assignDatesFromPeriod()">Расставить даты по параметрам</button></div></div>`)
  :'';
 /* Часы разделов — только контроль: если сумма строк не совпала с объявленным
    объёмом раздела, это сигнал, что часть строк не распознана. */
 const sectionNote=sectionHoursSum&&sectionHoursSum!==slots.length
  ?` <span class="danger">Сумма часов по разделам в файле — ${sectionHoursSum} ч, а по строкам распознано ${slots.length} ч. Проверьте таблицу: возможно, часть строк не распознана.</span>`
  :'';
 $('importStatus').innerHTML=`<span class="ok">График импортирован: ${schedule.days.length} дней, ${schedule.topics.length} тем, ${slots.length} часов.</span>${dateNote}${sectionNote}${fixedAfterImport?` <b>Дни автоматически пересобраны строго по ${allowedDayHours().join(' или ')} ч.</b>`:''} ${pinned?`<b>Из файла перенесена расчасовка: ${pinned.hours} ч закреплено за ${pinned.people} преподават.</b> Остальные ${totalHours()-pinned.hours} ч дозаполнит кнопка «Рассчитать график преподавателей».`:(datesMissing&&placed&&placed.ok?'Теперь задайте общую нагрузку и дневной максимум каждого преподавателя.':'Теперь задайте общую нагрузку и дневной максимум каждого преподавателя.')}`;
 teachersUI();stats();calendarUI();themeUI();detailUI();
 const entered=enteredBefore;if(entered&&entered!==slots.length)$('importStatus').innerHTML+=`<p class="danger">Внимание: введённый общий объём ${entered} ч не совпадает с извлечёнными ${slots.length} ч. Используется сумма строк графика.</p>`;
}
function restoreDefaultSchedule(){if(!releaseSplitForNewSchedule())return;schedule={title:BASE.title,group:BASE.group,year:BASE.year,practiceKind:BASE.practiceKind||practiceKindCode(),days:clone(BASE.days),topics:clone(BASE.topics),slots:clone(BASE.slots),source:BASE.source||'Встроенный график ПМ.06'};model.assignments=[];model.approved=false;persist();fillMetaInputs();fillMetadata();teachersUI();stats();calendarUI();themeUI();detailUI();studentsUI();renderPracticeKindUi();syncSemesterUI();$('importStatus').textContent='Восстановлен встроенный график ПМ.06.'}
/* ===== Готовый график в JSON: выгрузить → сохранить → подгрузить обратно =====
   Это не конфигурация для студента, а рабочая копия графика: дни, темы, слоты,
   список преподавателей и назначения. При загрузке ничего не пересчитывается —
   темы и часы берутся из файла как есть, поэтому повторный импорт не может
   «поплыть» из-за парсинга DOCX. */
function scheduleJsonPayload(){
 /* Тип выгружаемого файла соответствует виду практики: учебный кабинет студента
    принимает UPPM05_*, студенческий кабинет производственной практики — PP06_*. */
 const stud=practiceKindCode()==='stud';
 return {type:stud?'UPPM05_SCHEDULE':'PP06_SCHEDULE',version:1,exportedAt:new Date().toISOString(),title:schedule.title,group:schedule.group,year:schedule.year,source:schedule.source,practiceKind:practiceKindCode(),
  days:schedule.days,topics:schedule.topics,slots:schedule.slots,teachers:model.teachers,assignments:model.assignments,approved:!!model.approved,totalHours:totalHours()};
}
function exportScheduleJson(){
 if(!schedule.slots.length){$('importStatus').innerHTML='<span class="danger">График пуст — выгружать нечего. Загрузите файл графика или восстановите встроенный.</span>';return}
 syncMetaFields();
 const safe=s=>String(s||'').replace(/[^\p{L}\p{N}]+/gu,'_').replace(/^_+|_+$/g,'');
 download('GRAFIK_'+(safe(schedule.group)||'gruppa')+'_'+totalHours()+'ch.json',JSON.stringify(scheduleJsonPayload(),null,2));
 $('importStatus').innerHTML=`<span class="ok">Готовый график выгружен: ${schedule.days.length} дней, ${schedule.topics.length} тем, ${totalHours()} ч.</span> Этот же файл можно подгрузить обратно кнопкой «Загрузить готовый график (JSON)».`;
}
/* Принимает любую готовую копию графика — рабочую (PP06_SCHEDULE, UPPM05_SCHEDULE)
   и утверждённую (PP06_CONFIG, UPPM05_CONFIG) — в обоих случаях темы и часы
   берутся из файла без пересчёта. Кабинет универсальный, поэтому типы учебного
   и производственного раздела равноправны: вид практики берётся из файла. */
const SCHEDULE_TYPES=['PP06_SCHEDULE','PP06_CONFIG','UPPM05_SCHEDULE','UPPM05_CONFIG'];
function normalizeScheduleJson(obj){
 if(!obj||typeof obj!=='object')throw Error('Файл не содержит JSON-объекта.');
 if(!SCHEDULE_TYPES.includes(obj.type))throw Error('Это не график практики: ожидался тип '+SCHEDULE_TYPES.join(', ')+'.');
 if(!Array.isArray(obj.days)||!obj.days.length)throw Error('В файле нет дней графика.');
 if(!Array.isArray(obj.topics)||!obj.topics.length)throw Error('В файле нет тем графика.');
 if(!Array.isArray(obj.slots)||!obj.slots.length)throw Error('В файле нет часов (слотов).');
 const slots=obj.slots.map(s=>({day:+s.day,date:String(s.date||''),order:+s.order||1,topic:+s.topic,...(s.teacher?{teacher:String(s.teacher)}:{})}));
 if(slots.some(s=>!Number.isInteger(s.day)||s.day<0||s.day>=obj.days.length))throw Error('Часы ссылаются на несуществующий день.');
 if(slots.some(s=>!Number.isInteger(s.topic)||s.topic<0||s.topic>=obj.topics.length))throw Error('Часы ссылаются на несуществующую тему.');
 const days=obj.days.map(d=>({date:String(d.date||''),hours:+d.hours||0}));
 const topics=obj.topics.map((t,i)=>({id:i,section:String(t.section??''),title:String(t.title??''),hours:+t.hours||0}));
 const teachers=(Array.isArray(obj.teachers)&&obj.teachers.length?obj.teachers:model.teachers).map(t=>({...t,maxPerDay:Number(t.maxPerDay)||6}));
 const assignments=Array.isArray(obj.assignments)?obj.assignments.slice(0,slots.length).map(n=>String(n??'')):[];
 while(assignments.length<slots.length)assignments.push('');
 /* Вид практики: сначала явное поле файла, затем его тип (UPPM05_* — учебный
    раздел, PP06_* — производственный), затем название. Порядок важен: файл,
    выгруженный из кабинета, всегда содержит practiceKind, поэтому переименование
    практики позже не меняет раздел, куда она попадёт. */
 const byType=String(obj.type||'').indexOf('UPPM05')===0?'stud':String(obj.type||'').indexOf('PP06')===0?'production':'';
 const kind=obj.practiceKind==='stud'?'stud':obj.practiceKind==='production'?'production':byType||(/учебн/i.test(String(obj.title||''))?'stud':'production');
 return {schedule:{title:String(obj.title||'График практики'),group:String(obj.group||'Группа не указана'),year:+obj.year||new Date().getFullYear(),practiceKind:kind,days,topics,slots,source:String(obj.source||'Загруженный JSON-график')},teachers,assignments,approved:!!obj.approved};
}
async function importScheduleJson(file){
 if(!file)return;
 try{
  if(!releaseSplitForNewSchedule())return;
  const data=normalizeScheduleJson(JSON.parse(await file.text()));
  schedule=data.schedule;model.teachers=data.teachers;model.assignments=data.assignments;model.approved=data.approved;
  assignmentRepairNotice='';
  persist();$('importMapping').classList.add('hidden');
  fillMetaInputs();fillMetadata();teachersUI();stats();calendarUI();themeUI();detailUI();studentsUI();syncSemesterUI();renderPracticeKindUi();
  $('importStatus').innerHTML=`<span class="ok">Готовый график загружен из JSON: ${schedule.days.length} дней, ${schedule.topics.length} тем, ${totalHours()} ч.</span> Темы и часы взяты из файла как есть — ничего не пересчитывалось.`;
 }catch(e){$('importStatus').innerHTML='<span class="danger">Не удалось загрузить график: '+esc(e.message)+'</span>'}
 finally{const inp=$('scheduleJsonFile');if(inp)inp.value=''}
}
function exportScheduleTemplate(){
 const rows=[['Дата','Раздел','Тема / вид работ','Часы'],['01.12.2026','6.1.1','Пример темы 1',4],['01.12.2026','6.1.2','Пример темы 2',4],['02.12.2026','6.1.3','Пример темы 3',6]];
 download('Шаблон_графика_практики.csv','\ufeff'+rows.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
/* ===== Word-шаблон графика: скачать → заполнить в Word → загрузить обратно =====
   Колонки названы ровно так, как их распознаёт автоопределение в setImportTable
   (дата / раздел / тема / часы), поэтому при загрузке выбранного файла
   перетыкивать выпадающие списки не нужно. */
const TEMPLATE_HEADERS=['Дата','Раздел','Тема / вид работ','Часы'];
function scheduleTemplateSheet(rows,count){
 const data=rows&&rows.length?rows:Array.from({length:count||25},()=>['','','','']);
 return '<h2>ШАБЛОН ГРАФИКА ПРАКТИКИ</h2>'+
  '<p><b>Как пользоваться:</b> заполните таблицу ниже прямо в Word, сохраните файл и загрузите его в кабинет преподавателя — раздел «1. Исходный график практики», поле «Файл графика». Нажмите «Использовать этот график» — система сама построит дни и темы, затем задайте нагрузку преподавателей и нажмите «Рассчитать график преподавателей».</p>'+
  '<p><b>Правила заполнения:</b> одна строка = одна тема и её часы в конкретный день. Дату можно писать только на первой строке дня — пустая ячейка даты означает «тот же день, что выше». Часы — целое число. В один день старайтесь уложить 6 или 8 часов (иные значения система пересоберёт автоматически). «Раздел» — код раздела УМД (например, 6.1.1), его можно оставить пустым.</p>'+
  portalTable(TEMPLATE_HEADERS,data,[16,12,58,14]);
}
function downloadScheduleTemplateDocx(){
 downloadDocxBlob(docxSheetsToPackage([scheduleTemplateSheet(null,25)],['portrait']),'Шаблон_график_практики.docx');
}
/* Тот же шаблон, но уже заполненный текущим графиком: удобно, чтобы точечно
   поправить даты/темы/часы утверждённого плана и загрузить его обратно. */
function downloadScheduleTemplateFromCurrent(){
 if(!schedule.slots.length){$('importStatus').innerHTML='<span class="danger">Сначала загрузите график — тогда шаблон заполнится текущими темами и часами.</span>';return}
 const rows=[];
 schedule.days.forEach((d,di)=>{
  const acc=new Map();
  schedule.slots.filter(s=>s.day===di).forEach(s=>acc.set(s.topic,(acc.get(s.topic)||0)+1));
  [...acc.entries()].forEach(([ti,h])=>{
   const t=schedule.topics[ti]||{};
   rows.push([fmtDate(d.date),String(t.section||'').trim(),topicLabel(ti),h]);
  });
 });
 downloadDocxBlob(docxSheetsToPackage([scheduleTemplateSheet(rows)],['portrait']),'Шаблон_график_'+(schedule.group||'группа')+'_'+fmtDate(schedule.days[0].date).replace(/\./g,'-')+'.docx');
 $('importStatus').innerHTML='<span class="ok">Шаблон по текущему графику скачан: '+rows.length+' строк, '+totalHours()+' часов. Можно править в Word и загрузить обратно.</span>';
}
function datesLabel(){return schedule.days.length?`${fmtDate(schedule.days[0].date)} — ${fmtDate(schedule.days.at(-1).date)}`:''}
/* ================= ПРАКТИКА, РАЗДЕЛЁННАЯ НА НЕСКОЛЬКО СЕМЕСТРОВ =================
   Утверждённый график часто рассчитан на весь объём практики (например, 144 ч
   на два семестра), а по факту в текущем семестре проходит только часть дней
   (72 ч). Режим «разделена на семестры» оставляет в работе выбранный период:
   расчёт, календарь, тематический план и ведомость строятся только по его
   часам, а полный график целиком сохраняется в model.semesterBackup и
   возвращается одной кнопкой. Готовая расчасовка не теряется: назначения
   обрезаются вместе с часами, а нагрузка преподавателей пересчитывается
   по оставшимся дням. */
function semesterSplitOn(){return !!model.semesterSplit}
function semesterBackup(){
 const b=model.semesterBackup;
 return b&&b.schedule&&Array.isArray(b.schedule.slots)&&b.schedule.slots.length?b.schedule:null;
}
/* Склейка частей графика (часы текущего семестра + отложенные на следующий)
   в один корректный график: дни сортируются по дате, темы объединяются по
   разделу и названию, назначения идут в том же порядке, что новые слоты. */
function mergeSchedules(parts){
 const dayIdx=new Map(),days=[];
 parts.forEach(p=>(p.days||[]).forEach(d=>{if(d&&d.date&&!dayIdx.has(d.date)){dayIdx.set(d.date,days.length);days.push(d.date)}}));
 days.sort((a,b)=>a.localeCompare(b));
 const dayNumber=new Map(days.map((d,i)=>[d,i]));
 const topicIdx=new Map(),topics=[];
 parts.forEach(p=>(p.topics||[]).forEach(t=>{
  const key=String(t?.section||'')+'|'+String(t?.title||'');
  if(topicIdx.has(key))return;
  topicIdx.set(key,topics.length);
  topics.push({...clone(t||{}),hours:0});
 }));
 const rows=[];
 parts.forEach(p=>{
  const list=p.slots||[],assign=p.assignments||[];
  list.forEach((s,i)=>{
   const date=(p.days&&p.days[s.day]&&p.days[s.day].date)||s.date;
   const topicList=p.topics||[],t=topicList[s.topic]||{};
   const key=String(t.section||'')+'|'+String(t.title||'');
   if(!date||!topicIdx.has(key))return;
   rows.push({date,topic:topicIdx.get(key),order:s.order||0,assign:String(assign[i]||'')});
  });
 });
 rows.sort((a,b)=>dayNumber.get(a.date)-dayNumber.get(b.date)||a.order-b.order);
 const slots=[],assignments=[];
 rows.forEach(r=>{
  const di=dayNumber.get(r.date);
  const order=slots.filter(x=>x.day===di).length+1;
  slots.push({day:di,date:r.date,order,topic:r.topic});
  topics[r.topic].hours++;
  assignments.push(r.assign);
 });
 const mergedDays=days.map(d=>({date:d,hours:0}));
 slots.forEach(s=>{mergedDays[s.day].hours++});
 return {days:mergedDays,topics,slots,assignments};
}
/* Перенос назначений текущего среза в полный график: ключ — дата и название
   темы, поэтому смена периода не обнуляет уже сделанную расчасовку. */
function carryAssignments(full,fullAssign,curSchedule,curAssign){
 const key=(sch,slot)=>String((sch.days[slot.day]||{}).date||slot.date)+'|'+String((sch.topics[slot.topic]||{}).section||'')+'|'+String((sch.topics[slot.topic]||{}).title||'');
 const bucket=new Map();
 (curSchedule.slots||[]).forEach((s,i)=>{
  const v=String((curAssign||[])[i]||'').trim();if(!v)return;
  const k=key(curSchedule,s);
  if(!bucket.has(k))bucket.set(k,[]);
  bucket.get(k).push(v);
 });
 if(!bucket.size)return fullAssign.slice();
 return (full.slots||[]).map((s,i)=>{
  const list=bucket.get(key(full,s));
  const carried=list&&list.length?list.shift():'';
  return carried||String((fullAssign||[])[i]||'');
 });
}

/* Часы и дни, которые остались за пределами выбранного периода. */
function semesterRestOf(full,assign,from,to){
 const keepDate=d=>(!from||d.date>=from)&&(!to||d.date<=to);
 const keep=new Set((full.days||[]).filter(keepDate).map(d=>d.date));
 const days=[],dayMap=new Map();
 (full.days||[]).forEach((d,di)=>{
  if(keep.has(d.date))return;
  dayMap.set(di,days.length);
  days.push({...d,hours:0});
 });
 const slots=[],assignments=[];
 (full.slots||[]).forEach((s,i)=>{
  const date=(full.days[s.day]||{}).date||s.date;
  if(keep.has(date)||!dayMap.has(s.day))return;
  slots.push({...s,day:dayMap.get(s.day),date});
  assignments.push(String((assign||[])[i]||''));
 });
 const used=[...new Set(slots.map(s=>s.topic))];
 const topics=(full.topics||[]).filter((t,ti)=>used.includes(ti)).map(t=>({...t,hours:0}));
 const remap=new Map(used.map((old,n)=>[old,n]));
 slots.forEach(s=>{s.topic=remap.get(s.topic);topics[s.topic].hours++;days[s.day].hours++});
 return {days,topics,slots,assignments};
}
/* После переноса дат или пересборки часов текущего среза пересобираем
   сохранённую полную копию: отложенная часть остаётся прежней. */
/* Отметки посещаемости и оценки ведомости привязаны к номерам дней и тем.
   При смене периода нумерация меняется, поэтому ключи переносятся по дате
   и названию темы, а не по индексу — иначе отметка «уезжала» бы на другой
   день. Отметки отложенного семестра сохраняются в semesterBackup.tracking
   (в нумерации полного графика) и возвращаются вместе с ним. */
function currentTracking(){return {attendance:model.attendance||{},grades:model.grades||{}}}
function mergeTracking(base,over){
 return {attendance:{...(base&&base.attendance||{}),...(over&&over.attendance||{})},
  grades:{...(base&&base.grades||{}),...(over&&over.grades||{})}};
}
function shiftTracking(tr,fromSch,toSch){
 const out={attendance:{},grades:{}};
 const dayTo=new Map((toSch.days||[]).map((d,i)=>[d.date,i]));
 const topicTo=new Map((toSch.topics||[]).map((t,i)=>[String(t.section||'')+'|'+String(t.title||''),i]));
 const topicKey=t=>String(t?.section||'')+'|'+String(t?.title||'');
 Object.entries((tr||{}).attendance||{}).forEach(([k,v])=>{
  const pos=k.indexOf('|');if(pos<0)return;
  const date=(fromSch.days||[])[+k.slice(pos+1)]?.date;
  const ni=date===undefined?undefined:dayTo.get(date);
  if(ni!==undefined)out.attendance[k.slice(0,pos)+'|'+ni]=v;
 });
 Object.entries((tr||{}).grades||{}).forEach(([k,v])=>{
  const pos=k.indexOf('|');if(pos<0)return;
  const ni=topicTo.get(topicKey((fromSch.topics||[])[+k.slice(pos+1)]));
  if(ni!==undefined)out.grades[k.slice(0,pos)+'|'+ni]=v;
 });
 return out;
}
/* Что уже «на экране», в сохранённой полной копии не дублируем: иначе снятая
   в текущем семестре отметка воскресала бы после возврата полного графика. */
function dropCurrentTracking(tr,full,cur){
 const dates=new Set((cur.days||[]).map(d=>d.date));
 const topicKey=t=>String(t?.section||'')+'|'+String(t?.title||'');
 const topics=new Set((cur.slots||[]).map(s=>topicKey((cur.topics||[])[s.topic])));
 const out={attendance:{},grades:{}};
 Object.entries((tr||{}).attendance||{}).forEach(([k,v])=>{
  const pos=k.indexOf('|');if(pos<0)return;
  if(!dates.has((full.days||[])[+k.slice(pos+1)]?.date))out.attendance[k]=v;
 });
 Object.entries((tr||{}).grades||{}).forEach(([k,v])=>{
  const pos=k.indexOf('|');if(pos<0)return;
  if(!topics.has(topicKey((full.topics||[])[+k.slice(pos+1)])))out.grades[k]=v;
 });
 return out;
}
function syncBackupAfterScheduleEdit(){
 const b=model.semesterBackup;
 if(!semesterSplitOn()||!b||!b.rest)return false;
 const merged=mergeSchedules([{...schedule,assignments:model.assignments},b.rest]);
 const full={title:schedule.title,group:schedule.group,year:+(merged.days[0]?.date||'2026').slice(0,4),days:merged.days,topics:merged.topics,slots:merged.slots,source:schedule.source};
 b.schedule=full;b.assignments=merged.assignments.slice();
 b.from=model.semesterFrom=schedule.days[0]?.date||b.from||'';
 b.to=model.semesterTo=schedule.days.at(-1)?.date||b.to||'';
 return true;
}
/* Дни, из которых выбирают период: пока срез не применён — текущий график,
   после применения — сохранённая полная копия. */
function semesterFullDays(){const full=semesterBackup();return (full||schedule).days||[]}
function semesterFullHours(){const full=semesterBackup();return (full||schedule).slots?.length||0}
function semesterDaysInRange(from,to){return semesterFullDays().filter(d=>(!from||d.date>=from)&&(!to||d.date<=to))}
function semesterHoursInRange(from,to){
 const keep=new Set(semesterDaysInRange(from,to).map(d=>d.date));
 const src=semesterBackup()||schedule;
 return (src.slots||[]).filter(s=>keep.has(s.date||(src.days[s.day]||{}).date)).length;
}
/* Предсказание результата ещё до применения: сколько часов и дней останется. */
function semesterPreview(){
 const host=$('semesterStatus');if(!host)return;
 const from=$('semesterFrom')?.value||'',to=$('semesterTo')?.value||'';
 const fullDays=semesterFullDays(),full=semesterFullHours();
 if(!fullDays.length){host.innerHTML='<span class="danger">Сначала загрузите график практики.</span>';return}
 if(!from||!to){host.innerHTML='Укажите дату начала и окончания текущего семестра.';return}
 if(from>to){host.innerHTML='<span class="danger">Дата окончания раньше даты начала.</span>';return}
 const days=semesterDaysInRange(from,to);
 if(!days.length){
  host.innerHTML=`<span class="danger">В периоде ${fmtDate(from)} — ${fmtDate(to)} нет ни одного дня графика. Даты практики: ${fmtDate(fullDays[0].date)} — ${fmtDate(fullDays.at(-1).date)}.</span>`;
  return;
 }
 const hours=semesterHoursInRange(from,to);
 const left=full-hours;
 host.innerHTML=`<b>Останется:</b> ${hours} ч · ${days.length} ${days.length===1?'день':(days.length<5?'дня':'дней')} (${fmtDate(days[0].date)} — ${fmtDate(days.at(-1).date)}). `+
  (left>0?`<b>Отложится на следующий семестр:</b> ${left} ч · ${fullDays.length-days.length} дн. Полный график сохранится.`:'Весь график попадает в выбранный период.');
}
function applySemesterSplit(){
 const host=$('semesterStatus'),from=$('semesterFrom')?.value||'',to=$('semesterTo')?.value||'';
 const say=html=>{if(host)host.innerHTML=html};
 if(!schedule.slots.length&&!semesterBackup()){say('<span class="danger">Сначала загрузите график практики.</span>');return}
 if(!from||!to){say('<span class="danger">Укажите дату начала и окончания текущего семестра.</span>');return}
 if(from>to){say('<span class="danger">Дата окончания раньше даты начала.</span>');return}
 const full=semesterBackup()?clone(semesterBackup()):clone(schedule);
 /* Назначения полного графика: пока срез не применялся — текущие,
    после применения — сохранённые вместе с полной копией графика. Если
    расчасовку периода пересчитывали, её часы переносятся в полную копию
    по дате и названию темы, поэтому повторный выбор периода ничего не сбрасывает. */
 let fullAssign=semesterBackup()?(model.semesterBackup.assignments||[]):(model.assignments||[]);
 if(semesterBackup()&&model.assignments&&model.assignments.length)fullAssign=carryAssignments(full,fullAssign,schedule,model.assignments);
 const newDays=[],dateToNew=new Map();
 full.days.forEach(d=>{
  if((from&&d.date<from)||(to&&d.date>to))return;
  if(dateToNew.has(d.date))return;
  dateToNew.set(d.date,newDays.length);
  newDays.push({date:d.date,hours:0});
 });
 if(!newDays.length){
  say(`<span class="danger">В периоде ${fmtDate(from)} — ${fmtDate(to)} нет ни одного дня графика. Даты практики: ${fmtDate(full.days[0].date)} — ${fmtDate(full.days.at(-1).date)}.</span>`);
  return;
 }
 const newSlots=[],newAssign=[];
 full.slots.forEach((s,i)=>{
  const oldDate=(full.days[s.day]||{}).date||s.date;
  const nd=dateToNew.get(oldDate);
  if(nd===undefined)return;
  newSlots.push({day:nd,date:oldDate,order:s.order,topic:s.topic});
  newAssign.push(String(fullAssign[i]||''));
 });
 /* Темы, целиком оставшиеся в другом семестре, в документы попадать не должны. */
 const usedTopics=[...new Set(newSlots.map(s=>s.topic))].sort((a,b)=>a-b);
 const topicMap=new Map(usedTopics.map((old,n)=>[old,n]));
 newSlots.forEach(s=>{s.topic=topicMap.get(s.topic)});
 const newTopics=usedTopics.map(ti=>({...clone(full.topics[ti]||{}),hours:0}));
 newSlots.forEach(s=>{newTopics[s.topic].hours++;newDays[s.day].hours++});
 if(!semesterBackup())model.semesterBackup={schedule:clone(schedule),assignments:(model.assignments||[]).slice(),teachers:clone(model.teachers||[]),savedAt:new Date().toISOString()};
 /* Нагрузку в полной копии держим актуальной, только если в форме она задана
    на весь объём: пересчитанную под период нагрузку записывать нельзя. */
 if((model.teachers||[]).reduce((a,t)=>a+(Number(t.hours)||0),0)===semesterFullHours())model.semesterBackup.teachers=clone(model.teachers||[]);
 /* Отложенная на другой семестр часть хранится отдельно: после переноса дат
    или пересборки часов текущего среза полная копия пересобирается из неё. */
 model.semesterBackup.schedule=full;
 model.semesterBackup.assignments=fullAssign.slice();
 model.semesterBackup.rest=semesterRestOf(full,fullAssign,from,to);
 model.semesterBackup.from=from;model.semesterBackup.to=to;
 /* Отметки и оценки: снятые с текущего среза не удаляются, а переезжают в
    полную копию (нумерация полного графика) и соединяются с ранее отложенными. */
 const curTrack=currentTracking();
 model.semesterBackup.tracking=mergeTracking(
  dropCurrentTracking(model.semesterBackup.tracking,full,schedule),
  shiftTracking(curTrack,schedule,full));
 const movedTrack=shiftTracking(curTrack,schedule,{days:newDays,topics:newTopics});
 model.attendance=movedTrack.attendance;model.grades=movedTrack.grades;
 schedule={title:schedule.title,group:schedule.group,year:+newDays[0].date.slice(0,4),days:newDays,topics:newTopics,slots:newSlots,source:schedule.source};
 /* Если в периоде не было ни одного распределённого часа — показываем пустое
    распределение (иначе проверка ругалась бы на «часы без преподавателя»). */
 model.assignments=newAssign.some(x=>String(x||'').trim())?newAssign:[];
 model.semesterSplit=true;model.semesterFrom=from;model.semesterTo=to;model.approved=false;
 /* Расчасовка «как была заполнена» сохраняется: если все оставшиеся часы
    уже закреплены за преподавателями, их нагрузка просто пересчитывается
    по фактическим часам текущего семестра. */
 const filled=newAssign.filter(x=>String(x||'').trim()).length;
 let hoursRecalculated=false;
 if(filled&&filled===newAssign.length){
  const acc={};newAssign.forEach(n=>{acc[String(n).trim()]=(acc[String(n).trim()]||0)+1});
  model.teachers.forEach(t=>{const name=String(t.name||'').trim();if(name)t.hours=acc[name]||0});
  hoursRecalculated=true;
 }
 if(creditSlotIndex()<0&&model.examOwner&&model.examOwner!=='auto')model.examOwner='auto';
 persist();
 teachersUI();stats();calendarUI();themeUI();detailUI();studentsUI();syncSemesterUI();refreshPortalDocsPreview();
 /* Поле объёма показывает часы текущего среза, иначе следующая же правка
    дат или пересборка вернула бы график к полному объёму. */
 fillMetadata();
 $('importStatus').innerHTML=`<span class="ok">Оставлен период текущего семестра: ${totalHours()} ч · ${schedule.days.length} дн. (${datesLabel()}). Полный график (${semesterFullHours()} ч · ${(semesterBackup()||schedule).days.length} дн.) сохранён — вернётся кнопкой «Вернуть полный график».</span>`;
 const note=hoursRecalculated?'Готовая расчасовка сохранена, нагрузка преподавателей пересчитана по оставшимся часам.':(filled?'Внимание: часть часов текущего периода не была распределена — проверьте нагрузку преподавателей и нажмите «Рассчитать график преподавателей».':'Распределения не было — задайте нагрузку преподавателей и рассчитайте график.');
 say(`<span class="ok"><b>Практика разделена.</b> В работе ${totalHours()} ч из ${semesterFullHours()} ч. ${note}</span>`);
}
function restoreFullSchedule(){
 const full=semesterBackup(),host=$('semesterStatus');
 if(!full){
  model.semesterSplit=false;model.semesterBackup=null;persist();syncSemesterUI();
  if(host)host.innerHTML='Полный график уже в работе — ничего не отложено.';
  return;
 }
 const fullAssign=(model.semesterBackup&&model.semesterBackup.assignments)||[];
 /* Отметки текущего среза переносим в нумерацию полного графика и
    соединяем с отметками, отложенными ранее (они уже лежат в backup.tracking). */
 const restored=mergeTracking(model.semesterBackup&&model.semesterBackup.tracking,shiftTracking(currentTracking(),schedule,full));
 model.attendance=restored.attendance;model.grades=restored.grades;
 /* Нагрузку преподавателей возвращаем ту, что была до разделения: при срезе
    она пересчитывалась по часам периода, а впереди снова весь объём графика. */
 if(model.semesterBackup&&Array.isArray(model.semesterBackup.teachers))model.teachers=clone(model.semesterBackup.teachers);
 schedule=clone(full);
 model.assignments=fullAssign.slice();
 const filled=model.assignments.filter(x=>String(x||'').trim()).length;
 if(filled&&filled===model.assignments.length){
  const acc={};model.assignments.forEach(n=>{acc[String(n).trim()]=(acc[String(n).trim()]||0)+1});
  model.teachers.forEach(t=>{const name=String(t.name||'').trim();if(name)t.hours=acc[name]||0});
 }
 model.semesterSplit=false;model.semesterBackup=null;model.semesterFrom='';model.semesterTo='';model.approved=false;
 persist();
 fillMetadata();teachersUI();stats();calendarUI();themeUI();detailUI();studentsUI();syncSemesterUI();refreshPortalDocsPreview();
 $('importStatus').innerHTML=`<span class="ok">Вернули весь график практики: ${totalHours()} ч · ${schedule.days.length} дн. (${datesLabel()}).</span>`;
 if(host)host.innerHTML='<span class="ok">Разделение снято — снова виден весь график целиком.</span>';
}
function toggleSemesterSplit(checked){
 if(checked)applySemesterSplit();else restoreFullSchedule();
 if($('semesterSplit'))$('semesterSplit').checked=semesterSplitOn();
}
/* Любая замена графика (импорт файла, возврат исходного, чужой JSON) при
   активном разделении означает новый график: спрашиваем и снимаем режим,
   иначе сохранённая полная копия разошлась бы с рабочим графиком. */
function releaseSplitForNewSchedule(){
 if(!semesterSplitOn()&&!model.semesterBackup)return true;
 const ok=confirm('Практика разделена на семестры: сейчас в работе только часть графика ('+totalHours()+' ч), полный график сохранён.\n\nЗагрузить вместо этого новый график? Разделение будет снято.');
 if(!ok)return false;
 model.semesterSplit=false;model.semesterBackup=null;model.semesterFrom='';model.semesterTo='';
 syncSemesterUI();
 return true;
}
function syncSemesterUI(){
 const fullDays=semesterFullDays(),on=semesterSplitOn();
 if($('semesterSplit'))$('semesterSplit').checked=on;
 if($('semesterFrom')&&!$('semesterFrom').value)$('semesterFrom').value=model.semesterFrom||(fullDays[0]||{}).date||'';
 if($('semesterTo')&&!$('semesterTo').value)$('semesterTo').value=model.semesterTo||(fullDays.at(-1)||{}).date||'';
 semesterPreview();
}
/* Короткая строка для блока контроля нагрузки: сколько часов текущего семестра
   видно и сколько отложено. */
function semesterNoticeHtml(){
 if(!semesterSplitOn())return '';
 return `<div class="validation-repair"><b>Практика разделена на несколько семестров.</b> В расчёте и документах — только текущий семестр: ${totalHours()} ч (${datesLabel()}). Отложено на следующий период: ${semesterFullHours()-totalHours()} ч. Полный график сохранён, кнопка «Вернуть полный график» — в разделе 1.</div>`;
}
function printSection(which){
 let out='',title=schedule.title,group=schedule.group,total=totalHours();
 if(which==='calendar'){
  out=`<h2>КАЛЕНДАРНЫЙ ГРАФИК ПРАКТИКИ</h2><p>${esc(title)} · ${esc(group)} · ${datesLabel()} · ${total} часов</p>${$('calendar').innerHTML}`;
 }else if(which==='themes'){
  out=`<h2>ТЕМАТИЧЕСКИЙ ПЛАН</h2><p>${esc(title)} · ${esc(group)} · ${total} часов</p>${$('themePlan').innerHTML}`;
 }else if(which==='teacherLoad'){
  out=`<h2>РАСПРЕДЕЛЕНИЕ ПЕДАГОГИЧЕСКОЙ НАГРУЗКИ</h2><p>${esc(title)} · ${esc(group)}</p>${$('capacitySummary').innerHTML}`;
 }else if(which==='attendance'){
  out=attendanceSheetHtml();
 }else if(which==='gradebook'){
  out=gradeSheetHtml();
 }else if(which==='trackingAll'){
  out=attendanceSheetHtml()+'</section><section class="box paper">'+gradeSheetHtml();
 }
 $('printArea').innerHTML='<section class="box paper pp06-global-print">'+out+'</section>';$('printArea').classList.remove('hidden');document.querySelectorAll('main>.box').forEach(e=>e.classList.add('hidden'));window.print();document.querySelectorAll('main>.box').forEach(e=>e.classList.remove('hidden'));$('printArea').classList.add('hidden');
}
/* ================= УЧЁТ ПРОХОЖДЕНИЯ ПРАКТИКИ (шаг 9) ================= */
const ATT_MARKS=['П','Н','ОТ','']; /* клик по ячейке пролистывает: присутствовал → не пришёл → отпуск/болезнь → пусто */
const GRADE_MARKS=['5','4','3','2','зачёт','незачёт',''];
const attCls=m=>({'П':'p','Н':'n','ОТ':'o'}[m]||'');
const grCls=g=>({'зачёт':'z','незачёт':'nz'}[g]||(g?String(g).slice(0,1).toLowerCase():''));
function attKey(si,di){return si+'|'+di}
function grKey(si,ti){return si+'|'+ti}
function studentsEdit(v){model.students=v.split(/\r?\n/).map(x=>x.trim());persist();attendanceUI();gradeUI();studentTeachersUI()}
function studentsSort(){
 const area=$('studentsList');if(!area)return;
 model.students=area.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).sort((a,b)=>a.localeCompare(b,'ru'));
 area.value=model.students.join('\n');persist();attendanceUI();gradeUI();studentTeachersUI();
}
function clearAttendance(){if(!confirm('Сбросить все отметки посещаемости?'))return;model.attendance={};persist();attendanceUI()}
function clearGrades(){if(!confirm('Сбросить все оценки ведомости?'))return;model.grades={};persist();gradeUI()}
function cycleMark(obj,key,cycle){
 const cur=obj[key]===undefined?-1:cycle.indexOf(obj[key]);
 const next=cycle[(cur+1)%cycle.length];
 if(next==='')delete obj[key];else obj[key]=next;
 persist();
}
function toggleAttendance(si,di,el){cycleMark(model.attendance,attKey(si,di),ATT_MARKS);const m=model.attendance[attKey(si,di)]||'';el.textContent=m;el.className='att-cell'+(m?' att-'+attCls(m):'');summaryUI()}
function toggleGrade(si,ti,el){cycleMark(model.grades,grKey(si,ti),GRADE_MARKS);const g=model.grades[grKey(si,ti)]||'';el.textContent=g;el.className='grade-cell'+(g?' grade-'+grCls(g):'');summaryUI()}
function studentsUI(){
 const lock=$('studentsLockNote'),body=$('studentsBody');
 if(!lock||!body)return;
 if(!model.approved){lock.classList.remove('hidden');body.classList.add('hidden');return}
 lock.classList.add('hidden');body.classList.remove('hidden');
 if($('studentsList')&&$('studentsList').value!==model.students.join('\n'))$('studentsList').value=model.students.join('\n');
 attendanceUI();gradeUI();studentTeachersUI();summaryUI();
 if($('portalDocsPreview')&&!$('portalDocsPreview').innerHTML)previewPortalDocs();
}
function attendanceUI(){
 const host=$('attendancePlan');if(!host)return;
 const roster=rosterList();
 if(!roster.length){host.innerHTML='<p class="muted">Введите фамилии студентов в поле выше — таблица посещаемости появится автоматически.</p>';return}
 const days=schedule.days.map((d,i)=>({d,i}));
 const totals=roster.map(r=>{let p=0,n=0,o=0;days.forEach(({i})=>{const m=model.attendance[attKey(r.i,i)];if(m==='П')p++;else if(m==='Н')n++;else if(m==='ОТ')o++});return{p,n,o}});
 host.innerHTML='<table><thead><tr><th>№</th><th>Студент</th>'+days.map(({d})=>`<th class="att-day" title="${workDayName(d.date)}">${fmtDate(d.date).slice(0,5)}<br><small>${['вс','пн','вт','ср','чт','пт','сб'][new Date(d.date+'T00:00:00').getDay()]}</small></th>`).join('')+'<th>Явка</th></tr></thead><tbody>'+
  roster.map((r,ri)=>`<tr><td>${ri+1}</td><td class="att-name">${esc(r.name)}</td>`+days.map(({i})=>{
   const m=model.attendance[attKey(r.i,i)]||'';
   return `<td class="att-cell${m?' att-'+attCls(m):''}" onclick="toggleAttendance(${r.i},${i},this)" title="Клик — сменить отметку">${esc(m)}</td>`;  }).join('')+`<td><b>${totals[ri].p}/${days.length}</b>${totals[ri].n?` <span class="danger">прогулов ${totals[ri].n}</span>`:''}${totals[ri].o?` <small>отпуск ${totals[ri].o}</small>`:''}</td></tr>`).join('')+'</tbody></table>'+
  '<p class="muted">Обозначения: <b>П</b> — присутствовал, <b>Н</b> — не пришёл, <b>ОТ</b> — отпуск/болезнь. Пустая ячейка ещё не проверена.</p>';
}
function gradeUI(){
 const host=$('gradePlan');if(!host)return;
 const roster=rosterList();
 if(!roster.length){host.innerHTML='<p class="muted">Фамилии не внесены.</p>';return}
 const topics=schedule.topics.map((t,i)=>({t,i}));
 host.innerHTML='<div class="table-scroll"><table><thead><tr><th>№</th><th>Студент</th>'+topics.map(({t,i})=>`<th title="${esc(t.title)}">${i+1}. ${esc(t.title.length>42?t.title.slice(0,40)+'…':t.title)}<br><small>${schedule.slots.filter(s=>s.topic===i).length} ч</small></th>`).join('')+'<th>Итог</th></tr></thead><tbody>'+
  roster.map((r,ri)=>{
   let graded=0,fives=0,fours=0,threes=0,twos=0;
   topics.forEach(({i})=>{const g=model.grades[grKey(r.i,i)];if(!g)return;graded++;if(g==='5')fives++;else if(g==='4')fours++;else if(g==='3')threes++;else if(g==='2')twos++});
   const verdict=graded===topics.length?(twos?'есть «2»':'все темы оценены'):`оценено ${graded} из ${topics.length}`;
   return `<tr><td>${ri+1}</td><td class="att-name">${esc(r.name)}</td>`+topics.map(({i})=>{
    const g=model.grades[grKey(r.i,i)]||'';
    return `<td class="grade-cell${g?' grade-'+grCls(g):''}" onclick="toggleGrade(${r.i},${i},this)" title="Клик — сменить оценку">${esc(g)}</td>`;

   }).join('')+`<td><small>${esc(verdict)}</small></td></tr>`;
  }).join('')+'</tbody></table></div>';
}
function studentTeachersUI(){
 const host=$('studentTeachers');if(!host)return;
 const people=teacherList();
 if(!people.length){host.innerHTML='';return}
 const per=people.map(t=>{
  const days={};model.assignments.forEach((n,i)=>{if(n!==t.name)return;const d=schedule.slots[i].day;days[d]=(days[d]||0)+1});
  return Object.entries(days).map(([d,h])=>`${fmtDate(schedule.days[+d].date)} — ${h}/${effectiveCap(t)} ч`).join('; ')||'—';
 });
 host.innerHTML='<table><thead><tr><th>Преподаватель</th><th>Всего</th><th>Макс. в день</th><th>По дням</th></tr></thead><tbody>'+
  people.map((t,i)=>`<tr><td>${esc(t.name)}</td><td>${t.hours} ч</td><td>${effectiveCap(t)} ч</td><td>${per[i]}</td></tr>`).join('')+'</tbody></table>';
}
function summaryUI(){
 const host=$('trackingSummary');if(!host)return;
 const roster=rosterList(),days=schedule.days.length,topics=schedule.topics.length;
 if(!roster.length||!days){host.textContent='';return}
 let filled=0;roster.forEach(r=>{for(let di=0;di<days;di++)if(model.attendance[attKey(r.i,di)])filled++});
 let gFilled=0;roster.forEach(r=>{for(let ti=0;ti<topics;ti++)if(model.grades[grKey(r.i,ti)])gFilled++});
 host.textContent=`Студентов: ${roster.length} · Дней: ${days} · Тем: ${topics}. Посещаемость заполнена на ${filled} из ${roster.length*days}, ведомость — на ${gFilled} из ${roster.length*topics}.`;
}
function sheetHeader(){return `<h2>УЧЁТ ПРОХОЖДЕНИЯ ${practiceKindWord().toUpperCase()} ПРАКТИКИ</h2><p>${esc(schedule.title)} · ${esc(schedule.group)} · ${datesLabel()} · ${totalHours()} часов</p>`}
function practiceKindWord(){return practiceKindCode()==='stud'?'учебной':'производственной'}
/* Явный выбор вида практики в кабинете: название — источник истины для документов
   и для раздела портала, где практика покажется студенту. Название практики не
   переписываем: преподаватель мог назвать её произвольно (например, «ПМ.06 …»). */
const PRACTICE_KIND_BTN={production:'btnKindProduction',stud:'btnKindStud'};
function setPracticeKind(kind){
 syncMetaFields();
 const next=kind==='stud'?'stud':'production';
 if(schedule.practiceKind===next)return;
 schedule.practiceKind=next;
 invalidate();persist();fillMetaInputs();renderPracticeKindUi();
 $('notice').innerHTML='<span class="ok">Вид практики: '+esc(practiceKindWord())+'. Заголовки документов обновлены, практика попадёт в раздел «'+(next==='stud'?'Учебная практика':'Производственная практика')+'».</span>';
}
function renderPracticeKindUi(){
 const code=practiceKindCode();
 for(const [k,id] of Object.entries(PRACTICE_KIND_BTN)){
  const el=$(id);if(!el)continue;
  const active=k===code;
  el.className=active?'':'alt';
  el.disabled=false;
  el.setAttribute('aria-pressed',active?'true':'false');
 }
 const note=$('practiceKindNote');
 if(note)note.textContent='Сейчас выбрана '+(code==='stud'?'учебная':'производственная')+' практика. Вид уходит в опубликованный график (practiceKind) и в заголовки всех документов.';
 /* Кабинет один: от вида зависят заголовок вкладки, раздел портала в ссылке
    «Все практики», файл публикации и типы выгружаемых файлов. */
 const stud=code==='stud';
 const title=$('pageTitle');
 if(title)title.textContent='Конфигуратор практики — '+(stud?'учебная':'производственная');
 const portalLink=$('portalLink');
 if(portalLink)portalLink.href=(stud?'up-pm05/':'')+'index.html';
 publishUI();
 /* Панель GitHub перерисовывает себя сама, если подписана на смену вида. */
 for(const fn of (window.ppKindChangeHooks||[])){try{fn(code)}catch(e){}}
}
/* Подписка github-publish.js на смену вида практики. */
function ppOnKindChange(fn){(window.ppKindChangeHooks=window.ppKindChangeHooks||[]).push(fn)}
/* Вид практики можно задать ссылкой: teacher.html?kind=stud открывает кабинет
   сразу в учебном разделе. Сохранённый график при этом не перезаписываем:
   вид применяется, только если преподаватель ещё не работал в этом браузере. */
function applyKindFromUrl(){
 let kind='';
 try{kind=String(new URLSearchParams(location.search).get('kind')||'').toLowerCase()}catch(e){return}
 if(kind!=='stud'&&kind!=='production')return;
 let saved=null;
 try{saved=JSON.parse(localStorage.getItem(STORAGE))}catch(e){}
 if(saved&&saved.version===2&&saved.schedule?.slots?.length&&saved.schedule.practiceKind===kind)return;
 schedule.practiceKind=kind;persist();
}
/* Код вида практики для файлов: студентский кабинет по нему подбирает комплект
   документов, поэтому поле надёжнее, чем разбор названия. */
function practiceKindCode(){if(schedule.practiceKind==='stud'||schedule.practiceKind==='production')return schedule.practiceKind;return /учебн/i.test(schedule.title||'')?'stud':'production'}
function signatureLine(){
 /* Каждый преподаватель — отдельной строкой: запятые в перечне подписей недопустимы. */
 const names=teacherList().map(t=>'<p>Подпись преподавателя: ___________________ / '+esc(t.name)+' /</p>').join('');
 return names||'<p>Подпись преподавателя: ___________________ / _______________ /</p>';
}
function attendanceSheetHtml(){
 const roster=rosterList();
 if(!roster.length)return '<h2>ЛИСТ ПОСЕЩАЕМОСТИ</h2><p class="muted">Фамилии студентов не внесены.</p>';
 const head=schedule.days.map(d=>'<th>'+fmtDate(d.date).slice(0,5)+'</th>').join('');
 const body=roster.map((r,ri)=>{
  const cells=schedule.days.map((_,di)=>'<td>'+esc(model.attendance[attKey(r.i,di)]||'')+'</td>').join('');
  return '<tr><td>'+(ri+1)+'</td><td>'+esc(r.name)+'</td>'+cells+'</tr>';
 }).join('');
 return '<h2>ЛИСТ ПОСЕЩАЕМОСТИ</h2><p>'+esc(schedule.title)+' · '+esc(schedule.group)+' · '+datesLabel()+'</p><div class="table-scroll"><table><thead><tr><th>№</th><th>Студент</th>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>'+signatureLine();
}
function gradeSheetHtml(){
 const roster=rosterList();
 if(!roster.length)return '<h2>ВЕДОМОСТЬ УЧЁТА ВЫПОЛНЕНИЯ ТЕМ</h2><p class="muted">Фамилии студентов не внесены.</p>';
 const head=schedule.topics.map((t,i)=>'<th>'+(i+1)+'. '+esc(t.title)+' ('+schedule.slots.filter(s=>s.topic===i).length+' ч)</th>').join('');
 const body=roster.map((r,ri)=>{
  const cells=schedule.topics.map((_,ti)=>'<td>'+esc(model.grades[grKey(r.i,ti)]||'')+'</td>').join('');
  return '<tr><td>'+(ri+1)+'</td><td>'+esc(r.name)+'</td>'+cells+'</tr>';
 }).join('');
 return '<h2>ВЕДОМОСТЬ УЧЁТА ВЫПОЛНЕНИЯ ТЕМ ПРАКТИКИ</h2><p>'+esc(schedule.title)+' · '+esc(schedule.group)+' · '+totalHours()+' ч</p><div class="table-scroll"><table><thead><tr><th>№</th><th>Студент</th>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>'+signatureLine();
}
function csvEscape(v){return '"'+String(v??'').replaceAll('"','""')+'"'}
function downloadAttendanceCSV(){
 const roster=rosterList();
 if(!roster.length){$('notice').textContent='Сначала внесите фамилии студентов.';return}
 const rows=[['№','Студент',...schedule.days.map(d=>fmtDate(d.date)),'Явка (П)']];
 roster.forEach((r,ri)=>{
  let p=0;schedule.days.forEach((_,di)=>{if(model.attendance[attKey(r.i,di)]==='П')p++});
  rows.push([ri+1,r.name,...schedule.days.map((_,di)=>model.attendance[attKey(r.i,di)]||''),p+'/'+schedule.days.length]);
 });
 download('Посещаемость_практики.csv','\ufeff'+rows.map(r=>r.map(csvEscape).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
function downloadGradesCSV(){
 const roster=rosterList();
 if(!roster.length){$('notice').textContent='Сначала внесите фамилии студентов.';return}
 const rows=[['№','Студент',...schedule.topics.map((t,i)=>`${i+1}. ${t.title} (${schedule.slots.filter(s=>s.topic===i).length}ч)`),'Итог']];
 roster.forEach((r,ri)=>{
  const gs=schedule.topics.map((_,ti)=>model.grades[grKey(r.i,ti)]||'');
  const num=gs.map(g=>+g).filter(n=>n>=2&&n<=5);
  const avg=num.length?(num.reduce((a,b)=>a+b,0)/num.length).toFixed(2):'';
  rows.push([ri+1,r.name,...gs,avg||'-']);
 });
 download('Ведомость_выполнения_тем.csv','\ufeff'+rows.map(r=>r.map(csvEscape).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
function downloadStudentsDoc(){
 const roster=rosterList();
 if(!roster.length){$('notice').textContent='Сначала внесите фамилии студентов.';return}
 /* Оба листа альбомные: секции Word дают корректный A4 landscape,
    чего HTML-экспорт гарантированно не делает. */
 const sheets=[sheetHeader()+attendanceSheetHtml(),gradeSheetHtml()];
 downloadDocxBlob(docxSheetsToPackage(sheets,['landscape','landscape']),'Учёт_прохождения_практики.docx');
}
function downloadTrackingJson(){
 download('UCHET_PROHOZHDENIYA_PRAKTIKI.json',JSON.stringify({
  type:'PP06_TRACKING',version:1,group:schedule.group,title:schedule.title,dates:datesLabel(),
  students:rosterList().map(r=>r.name),
  days:schedule.days.map(d=>d.date),
  topics:schedule.topics.map((t,i)=>({n:i+1,title:t.title,hours:schedule.slots.filter(s=>s.topic===i).length})),
  attendance:model.attendance,grades:model.grades,
  teachers:teacherList().map(t=>({name:t.name,hours:t.hours,maxPerDay:effectiveCap(t)})),
  exportedAt:new Date().toISOString()
 },null,2));
}
/* ================= ДОКУМЕНТЫ В ФОРМАТЕ СТУДЕНЧЕСКОГО ПОРТАЛА =================
   Три листа как в УП.ПМ.06 (index.html): «УЧЁТ ПРОХОЖДЕНИЯ…», «ТЕМАТИЧЕСКИЙ ПЛАН
   И СОДЕРЖАНИЕ ПРАКТИКИ», «ВЕДОМОСТЬ УЧЁТА ВЫПОЛНЕНИЯ ПРАКТИКИ». Данные берутся
   из графика и назначений: ответственный за день — преподаватель с наибольшим
   числом часов в этот день, ответственный за тему — аналогично по теме. */
function dayResponsible(di){
 /* День с дифференцированным зачётом подписывает принимающий зачёт,
    а не преподаватель с наибольшим числом часов в этом дне. */
 if(schedule.slots.some((s,i)=>s.day===di&&isDifferentiatedCredit(s))){
  const owner=creditOwnerName()||String(model.assignments[creditSlotIndex()]||'').trim();
  if(owner)return owner;
 }
 const acc={};
 schedule.slots.forEach((s,i)=>{if(s.day!==di)return;const n=model.assignments[i]||'';if(n)acc[n]=(acc[n]||0)+1});
 const best=Object.entries(acc).sort((a,b)=>b[1]-a[1])[0];
 return best?best[0]:'';
}
/* Часы преподавателей внутри одной темы — для колонки «Руководитель практики».
   Строки идут по датам в том же порядке, что и колонка «Дата проведения»,
   поэтому против каждой даты видно, кто и сколько часов вёл именно в этот день:
   «16.12 — Королюк И.В. — 3 ч, Харченко М.В. — 1 ч». Сумма часов без дат
   вводила в заблуждение: «Королюк — 7 ч» выглядело как нарушение лимита 3 ч/день,
   хотя это 2+3+2 часа в трёх разных днях. */
function topicTeacherLines(ti){
 const byDate=new Map();
 schedule.slots.forEach((s,i)=>{
  if(s.topic!==ti)return;
  const d=s.date||(schedule.days[s.day]||{}).date;if(!d)return;
  if(!byDate.has(d))byDate.set(d,new Map());
  const per=byDate.get(d),n=String(model.assignments[i]||'').trim()||'не назначено';
  per.set(n,(per.get(n)||0)+1);
 });
 if(!byDate.size)return '';
 return [...byDate.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0])))
  .map(([d,per])=>{
   const who=[...per.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ru'))
    .map(([n,h])=>'<span class="responsible-name">'+esc(n)+'</span> — '+h+' ч').join(', ');
   return '<b>'+esc(fmtDate(d).slice(0,5))+'</b> — '+who;
  }).join('<br>');
}
/* Даты темы в виде «01.12.2026 (4 ч)» — по одной строке на дату. */
function topicDateCell(ti){
 const acc=new Map();
 schedule.slots.forEach(s=>{if(s.topic!==ti)return;acc.set(s.date,(acc.get(s.date)||0)+1)});
 return [...acc.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0])))
  .map(([d,h])=>esc(fmtDate(d))+' ('+h+' ч)').join('<br>');
}
/* Часы преподавателей в дне с их дневным лимитом: «Имя: 3 / 4 ч». */
function dayTeacherLimitLines(di){
 const acc={};
 schedule.slots.forEach((s,i)=>{if(s.day!==di)return;const n=model.assignments[i]||'';if(!n||isDifferentiatedCredit(s))return;acc[n]=(acc[n]||0)+1});
 const rows=Object.entries(acc).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ru')).map(([n,h])=>{
  const t=teacherList().find(p=>p.name===n);
  const cap=t?effectiveCap(t):dailyMax();
  return '<span class="responsible-name">'+esc(n)+'</span>: '+h+' / '+cap+' ч';
 });
 const credit=creditTeacherForDay(di);
 if(credit&&credit.name)rows.push('<span class="responsible-name">'+esc(credit.name)+'</span>: 1 / '+ (function(){const t=teacherList().find(p=>p.name===credit.name);return t?effectiveCap(t):dailyMax()})() +' ч <i>(зачёт)</i>');
 return rows.join('<br>')||'_______________';
}
/* Суммарная фактическая нагрузка по преподавателям (по назначениям). */
function actualTeacherTotals(){
 const acc={};
 model.assignments.forEach((n,i)=>{if(n&&schedule.slots[i])acc[n]=(acc[n]||0)+1});
 return teacherList().map(t=>[t.name,acc[t.name]||0]);
}
function topicResponsible(ti){
 const acc={};
 schedule.slots.forEach((s,i)=>{if(s.topic!==ti)return;const n=model.assignments[i]||'';if(n)acc[n]=(acc[n]||0)+1});
 const best=Object.entries(acc).sort((a,b)=>b[1]-a[1])[0];
 return best?best[0]:'';
}
function topicDayLabels(ti){
 const acc=new Map();
 schedule.slots.forEach(s=>{if(s.topic!==ti)return;acc.set(s.date,(acc.get(s.date)||0)+1)});
 return [...acc.entries()].sort((a,b)=>a[0].localeCompare(b[0]))
  .map(([d,h])=>fmtDate(d).replace(/\.(\d{4})$/,'.$1')+' — '+h+' ч').join('; ');
}
/* Название темы для документов: числа вместо текста недопустимы — подставляется
   резервное имя с разделом, если в импорте сохранился только номер. */
function topicLabel(ti){
 const t=schedule.topics[ti]||{},raw=String(t.title||'').trim();
 if(!raw||/^[\d.,\-–—()]+$/i.test(raw)){
  const sec=String(t.section||'').trim();
  return sec?`Тема задания ${sec} (№${ti+1})`:`Тема задания №${ti+1}`;
 }
 return raw;
}
/* Таблица с явными ширинами колонок: фиксированная раскладка не даёт
   длинным названиям тем «съедать» столбцы с часами и датами. */
function portalTable(headers,rows,widths){
 const cols=(widths&&widths.length===headers.length?widths:headers.map(()=>Math.round(100/headers.length)));
 /* Ширины дублируются и в <col>, и в <th>: Word игнорирует colgroup,
    но применяет ширину из заголовка таблицы. */
 return '<table><colgroup>'+cols.map(w=>`<col style="width:${w}%">`).join('')+'</colgroup><thead><tr>'+headers.map((h,i)=>`<th style="width:${cols[i]}%">`+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function portalDocSheets(){
 const total=totalHours(),roster=rosterList();
 const studentLine=roster.length===1?esc(roster[0].name):'________________________';
 /* Каждый руководитель подписывает отдельно — строка с фамилией и местом для подписи. */
 const leadersLines=teacherList().length?teacherList().map(t=>esc(t.name)+'&nbsp; _______________________________').join('<br>'):'_________________________&nbsp; _______________________________';
 /* Лист 1 — учёт прохождения: строки по дням графика. */
 const attRows=schedule.days.map((d,di)=>{
  const hours=schedule.slots.filter(s=>s.day===di).length;
  const resp=dayResponsible(di);
  let mark='';
  if(roster.length===1)mark=model.attendance[attKey(0,di)]||'';
  return [di+1,esc(fmtDate(d.date)),hours,`<span class="responsible-name">${resp?esc(resp):'_______________'}</span> &nbsp; ${mark?esc(mark)+' ':'____________'}`];
 });
 const sheet1=`<h2>УЧЁТ ПРОХОЖДЕНИЯ ${practiceKindWord().toUpperCase()} ПРАКТИКИ</h2><p>Студент: ${studentLine} · Группа: ${esc(schedule.group||'________')}</p>`+
  portalTable(['№','Дата','Акад. часы','Ответственный преподаватель / отметка и подпись'],attRows,[4,11,9,76])+
  `<p><b>Итого: ${total} академических часов.</b> Период практики: ${datesLabel()}.</p><p>Руководители практики:<br>${leadersLines}</p>`;
 /* Лист 2 — тематический план и содержание: строки по темам. */
 const themeRows=schedule.topics.map((t,ti)=>{
  const hours=schedule.slots.filter(s=>s.topic===ti).length;
  return [ti+1,esc(topicLabel(ti)),hours,esc(topicDayLabels(ti))];
 });
 const credit=schedule.topics.some(t=>/дифференцированн[а-яё]*\s+зач[её]т/i.test(t.title||''));
 const sheet2=`<h2>ТЕМАТИЧЕСКИЙ ПЛАН И СОДЕРЖАНИЕ ${practiceKindWord().toUpperCase()} ПРАКТИКИ</h2><p>ФИО: ${studentLine} · Группа: ${esc(schedule.group||'________')}</p>`+
  portalTable(['№','Тема задания','Часы','Дата'],themeRows,[4,56,8,32])+
  `<p><b>Всего: ${total} часов${credit?', включая дифференцированный зачёт — 1 час':''}.</b></p>`;
 /* Лист 3 — ведомость учёта выполнения: по всем темам расписывается руководитель
    практики от организации (его студент вписывает в своём профиле), и только
    тема дифференцированного зачёта остаётся за принимающим зачёт преподавателем. */
 const creditOwner=creditOwnerName();
 const orgLeader=String(model.orgSupervisor||'').trim();
 const gradeRows=schedule.topics.map((t,ti)=>{
  const hours=schedule.slots.filter(s=>s.topic===ti).length;
  const isCredit=schedule.slots.some(s=>s.topic===ti&&isDifferentiatedCredit(s));
  const resp=isCredit?(creditOwner||orgLeader):orgLeader;
  const mark=roster.length===1?(model.grades[grKey(0,ti)]||'______'):'______';
  const note=isCredit&&orgLeader&&creditOwner&&creditOwner!==orgLeader?' <i>(зачёт)</i>':'';
  return [ti+1,esc(topicLabel(ti)),hours,esc(mark),`<span class="responsible-name">${resp?esc(resp):'_______________'}</span>${note} &nbsp; __________`];
 });
 /* Дата ведомости — последний день практики (дата дифференцированного зачёта),
    а не день формирования документа: ведомость подписывается по итогам практики. */
 const gradeDate=schedule.days.length?fmtDate(schedule.days[schedule.days.length-1].date):new Date().toLocaleDateString('ru-RU');
 const sheet3=`<h2>ВЕДОМОСТЬ УЧЁТА ВЫПОЛНЕНИЯ ${practiceKindWord().toUpperCase()} ПРАКТИКИ</h2><p>Студент: ${studentLine} · Группа: ${esc(schedule.group||'________')}</p>`+
  portalTable(['№','Виды работ и темы','Часы','Оценка','Ответственный / подпись'],gradeRows,[4,48,7,8,33])+
  `<p>Дата: ${esc(gradeDate)} · Итоговая оценка: __________</p>`+
  `<p>Руководитель практики от организации: ${orgLeader?`<span class="responsible-name">${esc(orgLeader)}</span>`:'_________________________'}&nbsp; _______________________________</p>`+
  `<p>Преподаватель, принимающий дифференцированный зачёт: ${creditOwner?esc(creditOwner):'_________________________'}&nbsp; _______________________________</p>`;
 /* Лист 4 — график производственной практики по темам (как в образце DOCX):
    шапка «Согласовано / Утверждено», руководитель практики построчно с часами,
    строка ИТОГО и распределение часов по преподавателям. */
 const graphRows=schedule.topics.map((t,ti)=>{
  const hours=schedule.slots.filter(s=>s.topic===ti).length;
  return [ti+1,esc(topicLabel(ti)),hours,topicDateCell(ti),topicTeacherLines(ti)||'_______________'];
 });
 graphRows.push(['','<b>ИТОГО</b>','<b>'+total+'</b>','','']);
 const totals=actualTeacherTotals();
 const totalLine=totals.reduce((a,[,h])=>a+h,0);
 const sheet4=`<p class="approve-row"><b>«Согласовано»</b>&nbsp;&nbsp;&nbsp;&nbsp;<b>«Утверждено»</b></p>`+
  `<p>Заместитель директора по УР ____________________ / ________________ / &nbsp;&nbsp;&nbsp;&nbsp; Директор ____________________ / ________________ /</p>`+
  `<h2>ГРАФИК ${practiceKindWord().toUpperCase()} ПРАКТИКИ</h2><p>${esc(schedule.title)}</p>`+
  `<p>Группа ${esc(schedule.group||'________')} &nbsp;&nbsp; Период ${datesLabel()} &nbsp;&nbsp; Всего ${total} часов</p>`+
  portalTable(['№ темы','Виды работы, темы','Объём, часов','Дата проведения','Руководитель практики (часы по теме)'],graphRows,[5,40,8,19,28])+
  `<p>Ответственный за организацию, проведение и контроль практики: ________________________________</p>`+
  `<p><b>Распределение часов по преподавателям:</b></p>`+
  (totals.length?totals.map(([n,h])=>`<p><span class="responsible-name">${esc(n)}</span> — ${h} ч</p>`).join(''):'<p>_____________________ — ____ ч</p>')+
  `<p>Проверено: ${totalLine} ч из ${total} ч назначено.</p>`;
 /* Лист 5 — календарный график по дням: темы дня, часы преподавателей
    с дневным лимитом и ответственный за отметку. */
 const calRows=schedule.days.map((d,di)=>{
  const hours=schedule.slots.filter(s=>s.day===di).length;
  const topics=dayTopics(di).map(t=>esc(topicLabel(t.id))+' ('+t.hours+' ч)').join('<br>')||'—';
  const resp=dayResponsible(di);
  return [esc(fmtDate(d.date)),hours,topics,dayTeacherLimitLines(di),`<span class="responsible-name">${resp?esc(resp):'_______________'}</span>`];
 });
 const sheet5=`<h2>КАЛЕНДАРНЫЙ ГРАФИК ${practiceKindWord().toUpperCase()} ПРАКТИКИ</h2>`+
  `<p>${esc(schedule.title)} · Группа ${esc(schedule.group||'________')} · ${total} часов</p>`+
  portalTable(['Дата','Часов','Темы дня','Преподаватели (часы / лимит)','Ответственный за отметку'],calRows,[11,6,36,29,18])+
  `<p><b>Итого: ${total} часов.</b> Период: ${datesLabel()}.</p>`+
  (creditOwner?`<p>Преподаватель, принимающий дифференцированный зачёт: <span class="responsible-name">${esc(creditOwner)}</span> &nbsp; _______________________________</p>`:'');
 return [sheet1,sheet2,sheet3,sheet4,sheet5];
}
/* ФИО преподавателя, принимающего дифференцированный зачёт: явный выбор из формы,
   иначе — основной руководитель (наибольшая нагрузка). Назначения часов здесь
   учитываются только если они совпадают с этим правилом. */
function creditOwnerName(){
 const selected=String(model.examOwner||'').trim();
 if(selected&&selected!=='auto')return selected;
 return autoCreditOwner();
}
function portalDocsHtml(){
 return portalDocSheets().map((s,i)=>`<div class="doc-preview-header">${PORTAL_DOC_TITLES[i]} · ${docOrientation(i)==='landscape'?'альбомная (landscape)':'книжная (portrait)'} ориентация
  <span style="float:right"><button class="alt" onclick="printSingleDoc(${i})">Печать / PDF этого листа</button> <button class="alt" onclick="downloadSingleDocDoc(${i})">Word этого листа</button></span></div><section class="box paper pp06-portal-doc">${s}</section>`).join('');
}
function previewPortalDocs(){
 const host=$('portalDocsPreview');if(!host)return;
 if(!schedule.slots.length){host.innerHTML='<p class="muted">Сначала загрузите график.</p>';return}
 host.innerHTML=portalDocsHtml();
}
/* Печать/PDF в отдельном окне: Chrome надёжно применяет ориентацию @page
   (портрет/альбом по листам) именно в отдельном window, а не в скрытом iframe.
   В диалоге печати можно выбрать принтер или «Сохранить как PDF». */
function openPrintFrame(html){
 const win=window.open('','_blank','width=1100,height=800');
 if(!win){
  /* Всплывающее окно заблокировано — пробуем iframe, затем объясняем. */
  const old=document.getElementById('portalPrintFrame');if(old)old.remove();
  const fr=document.createElement('iframe');fr.id='portalPrintFrame';
  fr.setAttribute('aria-hidden','true');
  fr.style.cssText='position:fixed;right:0;bottom:0;width:210mm;height:297mm;border:0;left:-9999px';
  document.body.appendChild(fr);
  const d=fr.contentDocument;d.open();d.write(html);d.close();
  setTimeout(()=>{try{fr.contentWindow.focus();fr.contentWindow.print()}catch(e){}},600);
  $('notice').innerHTML='<span class="danger">Браузер заблокировал окно печати. Разрешите всплывающие окна для этого сайта (иконка в адресной строке) и повторите — тогда ориентация листов будет точной.</span>';
  return;
 }
 win.document.open();win.document.write(html);win.document.close();
 win.document.title='Документы практики';
 setTimeout(()=>{try{win.focus();win.print()}catch(e){}},600);
}
/* Лист 1 (учёт прохождения) — портрет A4, листы 2-3 (тематический план,
   ведомость) — альбомные: длинные названия тем вмещаются на один лист.
   Каждый лист — отдельная страница через page-break. */
function printFrameCss(){return `@page{size:A4 portrait;margin:14mm 15mm}
 @page portrait-sheet{size:A4 portrait;margin:14mm 15mm}
 @page landscape-sheet{size:A4 landscape;margin:8mm 10mm}
 html,body{height:auto}
 body{font:10pt/1.2 'Times New Roman',Times,serif;color:#000;margin:0}
 .sheet{page-break-after:always;break-after:page}
 .sheet:last-child{page-break-after:auto;break-after:auto}
 .portrait{page:portrait-sheet}
 .landscape{page:landscape-sheet}
 h2{font-size:12.5pt;text-align:center;margin:0 0 6pt}
 h3{font-size:11pt;margin:5pt 0 3pt}
 p{margin:4pt 0;text-align:justify}
 table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:8.5pt;page-break-inside:auto}
 thead{display:table-header-group}
 tbody{display:table-row-group}
 th,td{border:1px solid #000;padding:1.5pt 3pt;vertical-align:top;word-wrap:break-word;overflow-wrap:break-word}
 th{background:#f0f0f0;text-align:center}
 tr{break-inside:auto}
 .approve-row{text-align:left;margin-bottom:0}
 .responsible-name{font-weight:700}`}
function portalDocsFullHtml(){
 return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Документы практики</title><style>${printFrameCss()}</style></head><body>`+
  portalDocSheets().map((s,i)=>`<section class="sheet ${i===0?'portrait':'landscape'}">${s}</section>`).join('')+
  '</body></html>';
}
/* Имена и ориентация листов: лист 1 — портрет, листы 2-5 — альбом. */
const PORTAL_DOC_TITLES=['Учёт прохождения','Тематический план','Ведомость','График по темам','Календарный график'];
function docOrientation(i){return i===0?'portrait':'landscape'}
/* Ключевое отличие от «всех трёх листов»: в файле/окне ровно один документ,
   поэтому и Chrome, и Word безусловно применяют его ориентацию. */
function singleDocCss(orient){
 const portrait=orient!=='landscape';
 const size=portrait?'A4 portrait':'A4 landscape';
 const margin=portrait?'14mm 15mm':'8mm 10mm';
 return printFrameCss().replace(/@page\{[^}]*\}/,`@page{size:${size};margin:${margin}}`)
  +' .sheet{page-break-after:auto;break-after:auto}';
}
function printSingleDoc(i){
 const sheet=portalDocSheets()[i];if(!sheet)return;
 const orient=docOrientation(i);
 openPrintFrame(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${PORTAL_DOC_TITLES[i]}</title><style>${singleDocCss(orient)}</style></head><body><section class="sheet">${sheet}</section></body></html>`);
 pdfHint(PORTAL_DOC_TITLES[i]+' ('+(orient==='landscape'?'альбомная':'книжная')+' ориентация)');
}
function downloadSingleDocDoc(i){
 const sheet=portalDocSheets()[i];if(!sheet)return;
 downloadDocxBlob(docxSheetsToPackage([sheet],[docOrientation(i)]),(schedule.group||'группа')+'_'+PORTAL_DOC_TITLES[i]+'.docx');
}
function trackingDocsFullHtml(){
 return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Учёт прохождения практики</title><style>${printFrameCss()}</style></head><body>`+
  `<section class="sheet landscape">${sheetHeader()}${attendanceSheetHtml()}</section>`+
  `<section class="sheet landscape">${gradeSheetHtml()}</section></body></html>`;
}
function printPortalDocs(){openPrintFrame(portalDocsFullHtml());pdfHint()}
function printPortalDocsPdf(){openPrintFrame(portalDocsFullHtml());pdfHint('Документы практики')}
function printTrackingPdf(){openPrintFrame(trackingDocsFullHtml());pdfHint('Лист посещаемости и ведомость')}
function pdfHint(what){
 $('notice').innerHTML='<span class="ok">'+(what?esc(what):'Документы')+' — откроется окно печати. Чтобы получить PDF: в поле «Принтер» выберите <b>«Сохранить как PDF»</b> (или «Microsoft Print to PDF») и нажмите «Сохранить». Для обычной печати — выберите свой принтер.</span>';
}
/* ================= DOCX (OOXML) =================
   Word не создаёт смешанную ориентацию из HTML-документа (проверено: любой
   синтаксис разрыва секции даёт одну секцию). Поэтому для Word собирается
   настоящий .docx — ZIP с document.xml, где у каждого листа своя w:sectPr.
   ZIP пишется без сжатия (STORE), CRC32 считается на лету. */
const CRC_TABLE=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(bytes){let c=0xFFFFFFFF;for(let i=0;i<bytes.length;i++)c=CRC_TABLE[(c^bytes[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function zipStore(files){
 const enc=new TextEncoder(),chunks=[],central=[];let offset=0;
 const u16=n=>[n&255,(n>>8)&255],u32=n=>[n&255,(n>>8)&255,(n>>16)&255,(n>>>24)&255];
 files.forEach(f=>{
  const name=enc.encode(f.name),data=enc.encode(f.data),crc=crc32(data);
  const head=[...u32(0x04034b50),...u16(20),...u16(0),...u16(0),...u16(0x5421),...u16(0x2521),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0)];
  chunks.push(new Uint8Array(head),name,data);
  central.push(new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0),...u16(0),...u16(0x5421),...u16(0x2521),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset),...name]));
  offset+=head.length+name.length+data.length;
 });
 const centralBytes=central.reduce((a,b)=>{const o=new Uint8Array(a.length+b.length);o.set(a);o.set(b,a.length);return o},new Uint8Array(0));
 const end=[...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(centralBytes.length),...u32(offset),...u16(0)];
 return new Blob([...chunks,centralBytes,new Uint8Array(end)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function xmlEsc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function htmlUnesc(s){return String(s).replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')}
/* Инлайн-разметка -> w:r: <b> даёт полужирный, <i> — курсив, <br> — перенос строки.
   Любые прочие теги вырезаются: Word не умеет их разбирать и показывает как текст. */
function docxRuns(html,baseBold){
 /* Жирность ответственного преподавателя переносим в w:b, курсив — в w:i, остальное — текст. */
 const src=htmlUnesc(html)
  .replace(/<span class="responsible-name">/g,'<b>').replace(/<\/span>/g,'</b>')
  .replace(/<i\b[^>]*>/gi,'<em>').replace(/<\/i>/gi,'</em>')
  .replace(/<(?!\/?(?:b|em|br)\b)[a-z][^>]*>/gi,'');
 const out=[];
 const parts=src.split(/(<b>|<\/b>|<em>|<\/em>|<br\s*\/?>)/i);
 let bold=!!baseBold;
 let italic=false;
 parts.forEach(p=>{
  if(!p)return;
  const low=p.toLowerCase();
  if(low==='<b>'){bold=true;return}
  if(low==='</b>'){bold=!!baseBold;return}
  if(low==='<em>'){italic=true;return}
  if(low==='</em>'){italic=false;return}
  if(/^<br/i.test(low)){out.push('<w:r><w:br/></w:r>');return}
  out.push(`<w:r><w:rPr>${bold?'<w:b/>':''}${italic?'<w:i/>':''}</w:rPr><w:t xml:space="preserve">${xmlEsc(p)}</w:t></w:r>`);
 });
 return out.join('')||'<w:r><w:t/></w:r>';
}
function docxPara(html,opt){
 const o=opt||{};
 const pPr=`<w:pPr>${o.center?'<w:jc w:val="center"/>':''}${o.spaceAfter?`<w:spacing w:after="${o.spaceAfter}"/>`:''}</w:pPr>`;
 return `<w:p>${pPr}${docxRuns(html,o.bold)}</w:p>`;
}
/* Таблица из уже свёрстанного HTML: берутся ширины колонок из <col>, заголовки
   из <thead>, ячейки — как текст с переносами. */
function docxTable(html,totalTwips){
 const colPcts=[...html.matchAll(/<col[^>]*style="width:([\d.]+)%"/g)].map(m=>parseFloat(m[1]));
 /* Матчим только <th> (не <thead>), не захватывая сам тег */
 const headCells=[...html.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(m=>m[1]);
 const bodyRows=[...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(m=>m[1]).filter(r=>/<td\b/i.test(r));
 const rows=bodyRows.map(r=>[...r.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(m=>m[1]));
 const nCol=(colPcts.length||headCells.length||rows[0]?.length||1);
 const widths=(colPcts.length===nCol?colPcts:Array(nCol).fill(100/nCol)).map(p=>Math.round(totalTwips*p/100));
 const grid=`<w:tblGrid>${widths.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
 const border='<w:tcBorders><w:top w:val="single" w:sz="4" w:color="000000"/><w:left w:val="single" w:sz="4" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:color="000000"/><w:right w:val="single" w:sz="4" w:color="000000"/></w:tcBorders>';
 const mkRow=(cells,head)=>`<w:tr>${cells.map((c,i)=>`<w:tc><w:tcPr><w:tcW w:w="${widths[i]||0}" w:type="dxa"/>${border}${head?'<w:shd w:val="clear" w:fill="F0F0F0"/>':''}</w:tcPr>${docxPara(c,{center:head,bold:head})}</w:tc>`).join('')}</w:tr>`;
 return `<w:tbl><w:tblPr><w:tblW w:w="${totalTwips}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="000000"/><w:left w:val="single" w:sz="4" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:color="000000"/><w:right w:val="single" w:sz="4" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:color="000000"/></w:tblBorders></w:tblPr>${grid}`+
  (headCells.length?mkRow(headCells,true):'')+rows.map(r=>mkRow(r,false)).join('')+'</w:tbl>';
}
/* Один лист HTML -> блоки OOXML (h2/p/table). */
/* w:sectPr: A4 в твипах 11906x16838; для альбома меняются местами + orient. */
function docxSectPr(orient){
 const portrait=orient!=='landscape';
 const w=portrait?11906:16838,h=portrait?16838:11906;
 const mar=portrait?'w:top="794" w:right="851" w:bottom="794" w:left="851"':'w:top="454" w:right="567" w:bottom="454" w:left="567"';
 return `<w:sectPr><w:pgSz w:w="${w}" w:h="${h}"${portrait?'':' w:orient="landscape"'}/><w:pgMar ${mar} w:header="510" w:footer="510" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>`;
}
function docxSheetsToPackage(sheets,orients){
 /* Ширину таблицы считаем по полям соответствующей ориентации. */
 const twips=orients.map(o=>o==='landscape'?16838-567-567:11906-851-851);
 let body='';
 sheets.forEach((s,i)=>{
  const html=s;
  let out='';
  const re=/<(h2|p|table)\b[^>]*>([\s\S]*?)<\/\1>/gi;let m;
  while((m=re.exec(html))){
   const tag=m[1].toLowerCase(),inner=m[2];
   if(tag==='h2')out+=docxPara(inner,{center:true,bold:true,spaceAfter:160});
   else if(tag==='p')out+=docxPara(inner,{spaceAfter:80});
   else out+=docxTable(m[0],twips[i]);
  }
  /* sectPr в конце абзаца = конец секции; для последнего листа — в body. */
  if(i<sheets.length-1)out+=`<w:p><w:pPr>${docxSectPr(orients[i])}</w:pPr></w:p>`;
  else out+=docxSectPr(orients[i]);
  body+=out;
 });
 const document=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="20"/></w:rPr></w:pPr></w:p>${body}</w:body></w:document>`;
 return zipStore([
  {name:'[Content_Types].xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`},
  {name:'_rels/.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`},
  {name:'word/_rels/document.xml.rels',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`},
  {name:'word/document.xml',data:document}
 ]);
}
function downloadDocxBlob(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
function downloadPortalDocsDoc(){
 const sheets=portalDocSheets();
 downloadDocxBlob(docxSheetsToPackage(sheets,sheets.map((_,i)=>docOrientation(i))),'Документы_практики_'+(schedule.group||'группа')+'.docx');
}

function repairStaleAssignments(){
 if(!Array.isArray(model.assignments)||!model.assignments.length)return false;
 const valid=new Set(teacherList().map(t=>t.name.trim()));
 /* Пустое значение — это «час ещё не распределён», а не устаревшая запись:
    такие часы остаются, проверка отдельно сообщит о нераспределённых часах. */
 const stale=model.assignments.some(name=>String(name||'').trim()&&!valid.has(String(name).trim()));
 if(stale){
  model.assignments=[];model.approved=false;
  assignmentRepairNotice='Обнаружены старые назначения на преподавателя, которого сейчас нет в списке. Старое распределение очищено. Проверьте список преподавателей и нажмите «Рассчитать график преподавателей» — система назначит все часы заново.';
  persist();return true;
 }
 return false;
}
function adviceForError(error){
 if(error.includes('Нагрузка ')&&error.includes('назначено')){
  return 'Проверьте общую нагрузку этого преподавателя. Если состав преподавателей или часы менялись, нажмите «Рассчитать график преподавателей», чтобы пересоздать распределение.';
 }
 if(error.includes('Есть часы без действующего преподавателя')){
  return 'Откройте список преподавателей: проверьте ФИО, не удалён ли преподаватель, которому ранее назначили часы. Затем нажмите «Рассчитать график преподавателей».';
 }
 if(error.includes('Сумма нагрузки преподавателей')){
  return 'Измените общую нагрузку преподавателей так, чтобы сумма часов точно совпадала с объёмом загруженного графика.';
 }
 if(error.includes('вместимость по дневным лимитам')){
  return 'Увеличьте дневной максимум у одного или нескольких преподавателей, добавьте преподавателя либо скорректируйте распределение часов по дням.';
 }
 if(error.includes('Указаны часы без ФИО')){
  return 'Заполните ФИО у каждой строки, где указана нагрузка, или удалите пустую строку преподавателя.';
 }
 if(error.includes('ФИО преподавателей повторяются')){
  return 'Проверьте список преподавателей и оставьте каждое ФИО только один раз.';
 }
 if(error.includes('дневная нагрузка')){
  return 'Укажите целое число не меньше 1 в поле «Максимум часов в день» для каждого преподавателя.';
 }
 if(error.includes('Количество назначений')){
  return 'Нажмите «Рассчитать график преподавателей», чтобы сформировать назначение для каждого часа.';
 }
 return 'Исправьте указанные параметры и повторно нажмите «Рассчитать график преподавателей».';
}
/* Кнопка быстрого исправления под каждой ошибкой: система сама предлагает
   конкретное действие (пересобрать дни, пересчитать, подогнать нагрузку). */
function quickFixButtons(error){
 const btn=(label,action,primary)=>`<button class="${primary?'primary':'alt'}" style="margin-top:6px" onclick="${action}">${label}</button>`;
 if(/В дне может быть только|физически распределить нечем|Часы стоят в/.test(error))
  return '<div>'+btn('Исправить: пересобрать дни по 6/8 ч и рассчитать','rebuildDaysByLimitsQuiet();distribute()',true)+'</div>';
 if(/Сумма нагрузки преподавателей|вместимость по дневным лимитам/.test(error))
  return '<div>'+btn('Исправить: подогнать нагрузку под объём графика и рассчитать','fixTeacherSum()',true)+'</div>';
 if(/Нагрузка .* назначено|Есть часы без действующего|Количество назначений/.test(error))
  return '<div>'+btn('Исправить: рассчитать график заново','distribute()',true)+'</div>';
 if(/Минимум часов в день/.test(error))
  return '<div>'+btn('Исправить: сделать минимум равным максимуму','fixMinMaxOrder()',true)+'</div>';
 return '';
}
function rebuildDaysByLimitsQuiet(){autoFixDayHours()}
function fixMinMaxOrder(){
 if(Number(model.dailyMin)>Number(model.dailyMax))model.dailyMin=Number(model.dailyMax);
 persist();syncLoadLimits();stats();calendarUI();
 $('notice').innerHTML='<span class="ok">Минимум часов в день приравнен к максимуму. Нажмите «Рассчитать график преподавателей».</span>';
}
/* Автоподгонка суммарной нагрузки преподавателей под объём графика
   пропорционально текущим значениям (пустые получают равные доли). */
function fixTeacherSum(){
 const people=teacherList(),total=totalHours();
 if(!people.length||!total){$('notice').textContent='Нет преподавателей или часов графика — подгонять нечего.';return}
 const weights=people.map(t=>Math.max(0,Number(t.hours)||0));
 let wsum=weights.reduce((a,b)=>a+b,0);
 if(!wsum){weights.fill(1);wsum=people.length}
 const base=weights.map(w=>Math.floor(total*w/wsum));
 let rest=total-base.reduce((a,b)=>a+b,0);
 const order=weights.map((w,i)=>i).sort((a,b)=>weights[b]-weights[a]);
 for(let i=0;rest>0;i=(i+1)%order.length){base[order[i]]++;rest--}
 people.forEach((t,i)=>{t.hours=base[i]});
 persist();teachersUI();
 $('notice').innerHTML='<span class="ok">Нагрузка подогнана под объём '+total+' ч: '+people.map((t,i)=>esc(t.name)+' — '+base[i]+' ч').join('; ')+'. Пересчитываем…</span>';
 distribute();
}
function initUI(){
 repairStaleAssignments();
 applyKindFromUrl();
 fillMetaInputs();fillMetadata();
 syncLoadLimits();syncSemesterUI();
 $('method').value=model.method||'balanced';teachersUI();stats();calendarUI();themeUI();detailUI();publishUI();studentsUI();renderPracticeKindUi();
 $('importStatus').textContent='Текущий источник: '+(schedule.source||'встроенный график')+'.';
}
initUI();
