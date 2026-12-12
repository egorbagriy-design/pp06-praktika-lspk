
const D=PP06_DATA, STORAGE='uppm05_teacher_v1';
let model={teachers:[{name:'',hours:0},{name:'',hours:0},{name:'',hours:0}],assignments:[],method:'balanced',examOwner:'auto',approved:false};
try{let saved=JSON.parse(localStorage.getItem(STORAGE));if(saved&&saved.version===1)model={...model,...saved};}catch(e){}
const $=id=>document.getElementById(id),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function persist(){localStorage.setItem(STORAGE,JSON.stringify({...model,version:1}));}
function validTeachers(){return model.teachers.filter(t=>t.name.trim()&&Number.isInteger(+t.hours)&&+t.hours>0)}
function check(){let errors=[];let named=model.teachers.filter(t=>t.name.trim());if(model.teachers.some(t=>!t.name.trim()&&+t.hours>0))errors.push('Указаны часы без фамилии.');if(named.some(t=>!Number.isInteger(+t.hours)||+t.hours<=0))errors.push('У каждого указанного преподавателя должны быть положительные целые часы.');if(new Set(named.map(t=>t.name.trim().toLowerCase())).size!==named.length)errors.push('Фамилии преподавателей повторяются.');let sum=named.reduce((s,t)=>s+(+t.hours||0),0);if(sum!==72)errors.push('Назначено '+sum+' из 72 часа.');let owners=model.assignments;if(owners.length&&owners.length!==D.slots.length)errors.push('Неполный массив назначений.');if(owners.length===D.slots.length){let counts={};owners.forEach(n=>counts[n]=(counts[n]||0)+1);named.forEach(t=>{if((counts[t.name]||0)!==+t.hours)errors.push('Нагрузка '+t.name+' не совпадает: '+(counts[t.name]||0)+' вместо '+t.hours+'.')});if(owners.some(x=>!named.some(t=>t.name===x)))errors.push('Есть часы без действующего преподавателя.');}return {sum,errors,complete:errors.length===0&&owners.length===72};}
function teachersUI(){
 $('teachers').innerHTML=model.teachers.map((t,i)=>`<div class="row" style="margin:8px 0"><div class="field"><label>Преподаватель ${i+1}</label><input aria-label="ФИО" value="${esc(t.name)}" oninput="teacherEdit(${i},'name',this.value)"></div><div class="field" style="max-width:160px"><label>Часов</label><input type="number" min="0" max="72" step="1" value="${esc(t.hours)}" oninput="teacherEdit(${i},'hours',this.value)"></div><button class="alt" onclick="removeTeacher(${i})">Удалить</button></div>`).join('');
 let opts='<option value="auto">По алгоритму</option>'+model.teachers.filter(t=>t.name.trim()).map(t=>`<option value="${esc(t.name)}">${esc(t.name)}</option>`).join('');$('examOwner').innerHTML=opts;$('examOwner').value=model.examOwner;$('method').value=model.method;
}
function teacherEdit(i,k,v){model.teachers[i][k]=k==='hours'?Number(v):v;model.approved=false;model.assignments=[];persist();stats();calendarUI();detailUI();}
function addTeacher(){model.teachers.push({name:'',hours:0});persist();teachersUI();stats()}
function removeTeacher(i){model.teachers.splice(i,1);model.assignments=[];model.approved=false;persist();teachersUI();stats();calendarUI();detailUI()}
function save(){model.method=$('method').value;model.examOwner=$('examOwner').value;model.approved=false;persist();stats();$('notice').textContent='Черновик сохранён на этом компьютере.'}
function stats(){let c=check();$('assigned').textContent=c.sum+' ч';$('unknown').textContent=(72-c.sum)+' ч';$('state').textContent=model.approved?'Утвержден':'Черновик';$('status').innerHTML='<p class="'+(c.errors.length?'danger':'ok')+'">'+(c.errors.length?c.errors.map(esc).join(' · '):'Все 72 часа назначены. Можно рассчитать или скорректировать расписание.')+'</p>';$('publishBtn').disabled=!c.complete;}
function distribute(){model.method=$('method').value;model.examOwner=$('examOwner').value;const c=check(),people=validTeachers();const basicErr=c.errors.filter(x=>!x.startsWith('Нагрузка ')&&!x.startsWith('Есть часы ')&&!x.startsWith('Неполный массив'));if(basicErr.length){$('notice').textContent=basicErr.join(' ');return;}
 let remaining=Object.fromEntries(people.map(t=>[t.name,+t.hours]));let owners=Array(72).fill('');
 let locked='auto'===model.examOwner?'':model.examOwner;if(locked){if(!remaining[locked]){$('notice').textContent='Выбранный преподаватель последнего занятия отсутствует в нагрузке.';return;}owners[D.slots.length-1]=locked;remaining[locked]--;}
 const units=Array.from({length:D.slots.length-(locked?1:0)},(_,i)=>i);
 if(model.method==='sequential'){
  let n=0;for(const t of people){for(let j=0;j<remaining[t.name];j++)owners[units[n++]]=t.name;}
 }else{
  // Fair distribution by day, favor contiguous hourly blocks and avoid starvation.
  let prior='';for(const [di,day] of D.days.entries()){
   const ids=units.filter(i=>D.slots[i].day===di);let pos=0;
   while(pos<ids.length){let candidates=people.filter(t=>remaining[t.name]>0).sort((a,b)=>{let v=(remaining[b.name]/b.hours)-(remaining[a.name]/a.hours);return v!==0?v:(a.name===prior?1:b.name===prior?-1:0)});if(!candidates.length)break;let t=candidates[0];let block=Math.min(remaining[t.name],ids.length-pos);if(block>2&&candidates.length>1){let target=Math.max(1,Math.ceil((ids.length-pos)/Math.min(candidates.length,2)));block=Math.min(block,target);}for(let k=0;k<block;k++)owners[ids[pos++]]=t.name;remaining[t.name]-=block;prior=t.name;
   }
  }
 }
 model.assignments=owners;model.approved=false;persist();stats();calendarUI();detailUI();$('notice').innerHTML='<span class="ok">Расписание рассчитано. Проверьте его и при необходимости исправьте назначения вручную.</span>';
}
function getRows(){return D.days.map((d,di)=>{const items=D.slots.filter(s=>s.day===di);let topics=[];for(const s of items){let a=topics.find(t=>t.id===s.topic);if(!a){a={id:s.topic,hours:0};topics.push(a)}a.hours++}let owners=items.map(s=>model.assignments[D.slots.indexOf(s)]||'—');return {...d,di,topics,last:owners[owners.length-1],owners};});}
function calendarUI(){const rows=getRows();$('calendar').innerHTML='<table><thead><tr><th>Дата</th><th>Часов</th><th>Темы дня</th><th>Преподаватели (часы)</th><th>Ответственный за отметку</th></tr></thead><tbody>'+rows.map(r=>{let teacherHours={};r.owners.forEach(n=>teacherHours[n]=(teacherHours[n]||0)+1);return `<tr><td>${r.date.split('-').reverse().join('.')}</td><td>${r.hours}</td><td>${r.topics.map(t=>esc(D.topics[t.id].title)+' ('+t.hours+' ч)').join('<hr>')}</td><td>${Object.entries(teacherHours).map(([n,h])=>esc(n)+': '+h).join('; ')}</td><td><b>${esc(r.last)}</b></td></tr>`}).join('')+'</tbody></table>'}
function detailUI(){if(model.assignments.length!==72){$('detail').innerHTML='<p class="muted">Распределение преподавателей ещё не выполнено. Сначала внесите все 72 часа и нажмите «Рассчитать распределение».</p>';return;}$('detail').innerHTML='<table><thead><tr><th>№ часа</th><th>Дата</th><th>Работа</th><th>Преподаватель</th></tr></thead><tbody>'+D.slots.map((s,i)=>`<tr><td>${i+1}</td><td>${s.date.slice(8)}.12.2026</td><td>${esc(D.topics[s.topic].title)}</td><td><select onchange="manual(${i},this.value)">${model.teachers.filter(t=>t.name.trim()).map(t=>`<option value="${esc(t.name)}" ${model.assignments[i]===t.name?'selected':''}>${esc(t.name)}</option>`).join('')}</select></td></tr>`).join('')+'</tbody></table>'}
function manual(i,name){model.assignments[i]=name;model.approved=false;persist();stats();calendarUI();$('notice').innerHTML='Проверьте нагрузку после ручного изменения.'}
function buildConfig(approved){return {type:'UPPM05_CONFIG',version:1,approved,issuedAt:new Date().toISOString(),title:D.title,practiceKind:(D.practiceKind==='production')?'production':'stud',group:'И2Б',days:D.days,topics:D.topics,slots:D.slots,teachers:model.teachers,assignments:model.assignments,lastDayOwner:model.assignments[D.slots.length-1]||null,grading:'2–5',note:'УП.ПМ.05 15–28 декабря 2026, 72 часа'}}
function download(name,contents,mime){const blob=new Blob([contents],{type:mime||'application/json;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
/* Выгрузка JSON не меняет статус утверждения: если график уже собран и утверждён,
   повторное утверждение для простого экспорта файла не требуется. */
function exportConfig(approved){if(approved){let c=check();if(!c.complete){$('notice').textContent='Нельзя утвердить: '+c.errors.join(' ');return}model.approved=true;persist();stats()}download(model.approved?'UPPM05_UTVERZHDENNYI_PLAN_2026.json':'UPPM05_CHERNOVIK_2026.json',JSON.stringify(buildConfig(model.approved),null,2));$('notice').textContent=model.approved?'Утверждённый файл скачан. Передайте его студентам для импорта в кабинет.':'Файл скачан как черновик. Студентам он тоже подходит: кабинет принимает график без утверждения.'}
async function importConfig(file){if(!file)return;try{const obj=JSON.parse(await file.text());if(obj.type!=='UPPM05_CONFIG'||obj.version!==1||obj.slots?.length!==72)throw Error('Неверный формат конфигурации');model={...model,teachers:obj.teachers,assignments:obj.assignments,approved:!!obj.approved};persist();teachersUI();stats();calendarUI();detailUI();publishUI();$('notice').textContent='Конфигурация загружена.'}catch(e){alert('Ошибка импорта: '+e.message)}}

/* ---------- Публикация практик для студенческой версии ---------- */
/* Учебная практика публикуется в свой файл up-pm05/published.js рядом со
   student.html этого раздела. Библиотека публикации общая для портала, но
   кабинет показывает и выгружает только практики учебного вида — производственная
   практика живёт в published.js корня сайта и сюда не попадает. */
const PUB_KEY='pp06_publish_library_v1';
const PUB_NL=String.fromCharCode(10);
function pubKindOf(c){
 const k=c&&c.practiceKind;
 if(k==='stud'||k==='production')return k;
 return (c&&(c.type==='UPPM05_CONFIG'||c.type==='UPPM05_SCHEDULE'))||/учебн/i.test(String((c||{}).title||''))?'stud':'production';
}
function practiceKindLabel(c){return pubKindOf(c)==='stud'?'учебная':'производственная'}
function pubList(){try{const a=JSON.parse(localStorage.getItem(PUB_KEY));return Array.isArray(a)?a:[]}catch(e){return[]}}
function pubListScope(){return pubList().filter(c=>pubKindOf(c)==='stud')}
function pubSave(a){try{localStorage.setItem(PUB_KEY,JSON.stringify(a))}catch(e){$('notice').textContent='Не удалось сохранить библиотеку публикации: хранилище браузера переполнено.'}}
function pubId(c){return [c.title||'',c.group||'',c.year||''].join('|')}
/* Текущий график учебной практики в формате конфигурации ПМ.05. */
function buildPublishConfig(){
 const cfg=buildConfig(true);
 cfg.practiceKind='stud';
 cfg.totalHours=D.slots.length;
 return cfg;
}
function publishCurrentPractice(showMessage){
 const c=check();
 if(!c.complete){if(showMessage!==false)$('notice').textContent='Нельзя опубликовать: '+c.errors.join(' ');return false}
 const cfg=buildPublishConfig();
 const arr=pubList().filter(x=>pubId(x)!==pubId(cfg));
 arr.push(cfg);pubSave(arr);publishUI();
 if(showMessage!==false)$('notice').innerHTML='<span class="ok">Практика «'+esc(cfg.title)+'» добавлена в список публикации раздела «Учебная практика». Скачайте published.js и положите его в up-pm05 рядом с student.html.</span>';
 return true;
}
function publishedJsContent(){
 const arr=pubListScope();
 const head='/* published.js - опубликованные практики раздела "Учебная практика".';
 return [head,
  '   Создано '+new Date().toLocaleString('ru-RU')+' кабинетом преподавателя УП.ПМ.05.',
  '   Положите этот файл в up-pm05 рядом с student.html. */',
  'window.PP06_PUBLISHED_STUD = '+JSON.stringify(arr,null,2)+';'
 ].join(PUB_NL)+PUB_NL;
}
function downloadPublishedJs(){
 const arr=pubListScope();
 if(!arr.length){$('notice').textContent='Список публикации пуст. Нажмите «Опубликовать текущий график».';return}
 download('published.js',publishedJsContent(),'application/javascript;charset=utf-8');
 $('notice').innerHTML='<span class="ok">published.js скачан ('+arr.length+' практик раздела «Учебная практика»). Положите его в up-pm05 рядом с student.html.</span>';
}
function publishRemove(i){const c=pubListScope()[i];if(!c)return;pubSave(pubList().filter(x=>pubId(x)!==pubId(c)));publishUI()}
function publishDownloadOne(i){const c=pubListScope()[i];if(c)download((c.title||'praktika').replace(/[^\p{L}\p{N}]+/gu,'_')+'_'+(c.group||'').replace(/[^\p{L}\p{N}]+/gu,'_')+'.json',JSON.stringify(c,null,2))}
function publishUI(){
 const box=$('publishedList');if(!box)return;
 const arr=pubListScope(),other=pubList().length-arr.length;
 const note=other?'<p class="muted">Ещё '+other+' практик(и) производственного вида — они публикуются из кабинета преподавателя раздела «Производственная практика».</p>':'';
 if(!arr.length){box.innerHTML='<p class="muted">В разделе «Учебная практика» опубликованных практик пока нет. Рассчитайте распределение и нажмите «Опубликовать текущий график».</p>'+note;return}
 box.innerHTML='<table><thead><tr><th>Название практики</th><th>Вид</th><th>Группа</th><th>Год</th><th>Часов</th><th>Статус</th><th>Действия</th></tr></thead><tbody>'+arr.map((c,i)=>`<tr><td>${esc(c.title||'')}</td><td>${practiceKindLabel(c)}</td><td>${esc(c.group||'')}</td><td>${esc(c.year||'')}</td><td>${c.totalHours||D.slots.length}</td><td>${c.approved?'<span class="ok">утверждена</span>':'<span class="danger">черновик</span>'}</td><td><button class="alt" onclick="publishDownloadOne(${i})">Скачать JSON</button><button class="alt" onclick="publishRemove(${i})">Убрать</button></td></tr>`).join('')+'</tbody></table>'+note;
}

function datestr(s){return s.split('-').reverse().join('.')}
function printSection(which){let out='';if(which==='calendar')out='<h2>КАЛЕНДАРНЫЙ ГРАФИК УЧЕБНОЙ ПРАКТИКИ</h2><p>ПМ.05 · И2Б · 15–28.12.2026 · 72 часа</p>'+ $('calendar').innerHTML;
if(which==='timesheet'){
 const weeks=[['14.12','15.12','16.12','17.12','18.12',null,null],['21.12','22.12','23.12','24.12','25.12',null,null],['28.12',null,null,null,null,null,null]];
 const hh=Object.fromEntries(D.days.map(d=>[d.date.slice(8)+'.12',d.hours]));
 out='<h2>ТАБЕЛЬ УЧЁТА ЧАСОВ УЧЕБНОЙ ПРАКТИКИ</h2><p>Группа И2Б · период 15–28.12.2026 · 72 часа</p><table><tr><th>Неделя</th><th>Пн</th><th>Вт</th><th>Ср</th><th>Чт</th><th>Пт</th><th>Сб</th><th>Вс</th><th>Всего</th></tr>'+weeks.map((week,i)=>'<tr><td>'+(i+1)+'</td>'+week.map(x=>'<td>'+(x&&hh[x]?x+'<p>'+hh[x]+' ч</p>':'—')+'</td>').join('')+'<td>'+week.reduce((sum,x)=>sum+(hh[x]||0),0)+'</td></tr>').join('')+'</table><p><b>Итого: 72 часа</b>. Преподаватель __________________ Подпись ______________</p>';
}
if(which==='themes'){let rs=D.topics.map((t,i)=>{let ss=D.slots.filter(s=>s.topic===i);let segments=[];for(let s of ss){let last=segments.at(-1);if(last&&last.date===s.date)last.hours++;else segments.push({date:s.date,hours:1})}let names=[...new Set(ss.map(s=>model.assignments[D.slots.indexOf(s)]||'не назначен'))];return `<tr><td>${i+1}</td><td>${esc(t.title)}</td><td>${t.hours}</td><td>${segments.map(s=>datestr(s.date)+' ('+s.hours+')').join('<br>')}</td><td>${names.map(esc).join(', ')}</td></tr>`});out='<h2>ТЕМАТИЧЕСКИЙ ПЛАН УП.ПМ.05</h2><p>Группа И2Б · декабрь 2026 · всего 72 часа</p><table><tr><th>№</th><th>Вид работ</th><th>Часы</th><th>Даты</th><th>Преподаватели</th></tr>'+rs.join('')+'</table>'}
$('printArea').innerHTML='<section class="box paper uppm05-onepage uppm05-'+which+'">'+out+'</section>';$('printArea').classList.remove('hidden');document.querySelectorAll('main>.box').forEach(e=>e.classList.add('hidden'));$('printArea').classList.remove('hidden');window.print();document.querySelectorAll('main>.box').forEach(e=>e.classList.remove('hidden'));$('printArea').classList.add('hidden');}
teachersUI();stats();calendarUI();detailUI();publishUI();
