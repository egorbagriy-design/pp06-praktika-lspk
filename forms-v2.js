/* Дополнительные формы ПМ.06. Данные организации берутся из профиля студента. */
"use strict";
const PP06_originalPrint=window.printDoc;
const PP06_PRACTICE_FALLBACK='Производственная практика по ПМ.06 «Сопровождение информационных систем»';
/* Название практики и код модуля берутся из активного графика, чтобы формы
   оставались корректными и для практик, опубликованных преподавателем. */
function pp06PracticeName(){return String(activeSchedule()?.title||'').trim()||PP06_PRACTICE_FALLBACK;}
function pp06ModuleLabel(){
 const title=pp06PracticeName(),code=(title.match(/ПМ\.\s*\d+/i)||[])[0];
 if(!code)return 'ПМ.06 «Сопровождение информационных систем»';
 const quoted=title.match(/«[^»]+»/);
 return code.replace(/\s+/g,'').toUpperCase()+(quoted?' '+quoted[0]:'');
}
function pp06OrgValue(key){return esc(String(st[key]??'').trim()||'________________________________________');}
function pp06PracticeMeta(){
 const S=activeSchedule(),days=S.days||[],total=slots().length;
 return {start:days.length?date(days[0].date):'________________',end:days.length?date(days.at(-1).date):'________________',total,period:days.length?`${date(days[0].date)} — ${date(days.at(-1).date)}`:'________________'};
}
function pp06StudentTable(){
 const identity=profileIdentity(),meta=pp06PracticeMeta();
 const rows=[
  ['Ф.И.О. студента',identity.fio],
  ['Учебная группа',identity.group],
  ['Специальность','09.02.07 Информационные системы и программирование'],
  ['Профессиональный модуль',pp06ModuleLabel()],
  ['Наименование практики',pp06PracticeName()],
  ['Период практики',meta.period],
  ['Объём практики',`${meta.total} часов`],
  ['Проект / информационная система',String(st.project||'').trim()||'________________']
 ];
 return '<table class="pp06-org-data"><tbody>'+rows.map(([label,value])=>`<tr><th>${label}</th><td>${esc(value)}</td></tr>`).join('')+'</tbody></table>';
}
function pp06OrgTable(){
 const rows=[
  ['Полное наименование организации','org'],
  ['Сокращённое наименование','orgShortName'],
  ['Юридический адрес','orgLegalAddress'],
  ['Фактический адрес / подразделение','orgActualAddress'],
  ['Основной вид деятельности','orgActivity'],
  ['Ф.И.О. руководителя организации','orgHead'],
  ['Руководитель практики от организации (Ф.И.О.)','orgSupervisor'],
  ['Руководитель практики от колледжа (Ф.И.О.)','collegeSupervisor'],
  ['Должность руководителя практики','orgSupervisorPosition'],
  ['Телефон организации','orgPhone'],
  ['Электронная почта','orgEmail'],
  ['Сайт организации','orgWebsite']
 ];
 return '<table class="pp06-org-data"><tbody>'+rows.map(([label,key])=>`<tr><th>${label}</th><td>${pp06OrgValue(key)}</td></tr>`).join('')+`<tr><th>Краткая характеристика организации и подразделения</th><td>${pp06OrgValue('orgDescription')}</td></tr></tbody></table>`;
}
window.printDoc=function(type){
 const extra=['assessment','attestation','info','certificate','orgInfo'];
 if(!extra.includes(type)){PP06_originalPrint(type);return}
 saveStudent();
 const h=heading,e=esc,meta=pp06PracticeMeta(),S=activeSchedule();
 let out='',start=meta.start,end=meta.end;
 if(type==='assessment'){
  const rows=S.topics.map((t,i)=>`<tr><td>${i+1}</td><td>${e(t.section||'—')}</td><td>${e(t.title)}</td><td>${Number(t.hours)||slots().filter(s=>s.topic===i).length}</td><td>________</td><td>________________</td></tr>`);
  const table=(items)=>`<table class="pp06-assessment-table"><thead><tr><th>№</th><th>Раздел</th><th>Тема / вид работ</th><th>Часы</th><th>Оценка (2–5)</th><th>Замечания / подтверждение</th></tr></thead><tbody>${items.join('')}</tbody></table>`;
  out=paper(h('ОЦЕНОЧНАЯ ВЕДОМОСТЬ')+`<p>Студент: <b>${e(profileFio())}</b> · Группа: <b>${e(profileGroup())}</b></p><p>Организация: <b>${pp06OrgValue('org')}</b> · Сроки: <b>${start} — ${end}</b> · Объём: <b>${meta.total} ч</b></p>${table(rows.slice(0,18))}<div class="pp06-assessment-page2"><p class="pp06-assessment-cont">ОЦЕНОЧНАЯ ВЕДОМОСТЬ (ПРОДОЛЖЕНИЕ)</p>${table(rows.slice(18))}</div><div class="pp06-assessment-sign"><p><b>Итоговая оценка:</b> ____________ &nbsp; Руководитель практики от организации: ${pp06OrgValue('orgSupervisor')}<br>Руководитель практики от колледжа: ${pp06OrgValue('collegeSupervisor')}</p><p>Подпись ____________________ &nbsp; Дата «____» ____________ 2026 г.</p></div>`).replace('class="box paper"','class="box paper pp06-assessment"');
 }
 if(type==='attestation'){
  out=paper(h('АТТЕСТАЦИОННЫЙ ЛИСТ ПО ПРОИЗВОДСТВЕННОЙ ПРАКТИКЕ')+`<p>Студент(ка) ${e(profileFio())} группы ${e(profileGroup())} прошёл(ла) производственную практику по ${e(pp06ModuleLabel())} в объёме <b>${meta.total} часов</b> с ${start} по ${end} в ${pp06OrgValue('org')}.</p><table><thead><tr><th>Код</th><th>Результат обучения</th><th>Степень освоения / оценка</th></tr></thead><tbody><tr><td>ПК 6.1</td><td>Разрабатывать техническое задание на сопровождение информационной системы</td><td>________</td></tr><tr><td>ПК 6.2</td><td>Исправлять ошибки программного кода информационной системы</td><td>________</td></tr><tr><td>ПК 6.3</td><td>Разрабатывать обучающую документацию</td><td>________</td></tr><tr><td>ПК 6.4</td><td>Оценивать качество и надёжность функционирования информационной системы</td><td>________</td></tr><tr><td>ПК 6.5</td><td>Осуществлять сопровождение, обновление и восстановление данных</td><td>________</td></tr></tbody></table><p>Итоговая оценка: __________</p><p>Руководитель организации: __________ / __________ &nbsp; М.П.</p><p>Руководитель практики от организации: __________ / ${pp06OrgValue('orgSupervisor')}</p><p>Руководитель практики от колледжа: __________ / ${pp06OrgValue('collegeSupervisor')}</p>`);
 }
 if(type==='info'){
  out=paper(h('ИНФОРМАЦИОННАЯ КАРТА')+`<h3>Сведения о студенте и практике</h3>${pp06StudentTable()}<h3>Сведения о базе практики</h3>${pp06OrgTable()}<p>Подтверждаю достоверность сведений: __________________ / __________________</p><p>М.П.</p>`);
 }
 if(type==='certificate'){
  out=paper(h('СПРАВКА')+`<p>Дана студенту(ке) ${e(profileFio())} группы ${e(profileGroup())} специальности 09.02.07 «Информационные системы и программирование» в том, что в период с <b>${start}</b> по <b>${end}</b> он(а) проходил(а) производственную практику по ${e(pp06ModuleLabel())} в организации ${pp06OrgValue('org')} в объёме ${meta.total} часов.</p><p>Период практики: ${start} — ${end}.</p><p>Руководитель организации: ${pp06OrgValue('orgHead')} __________________</p><p>Руководитель практики от колледжа: ${pp06OrgValue('collegeSupervisor')}</p><p>М.П.</p>`);
 }
 if(type==='orgInfo'){
  out=paper(h('ИНФОРМАЦИЯ ОБ ОРГАНИЗАЦИИ')+`${pp06OrgTable()}<p>Подтверждаю достоверность сведений: __________________ / __________________</p><p>М.П.</p>`);
 }
 $('printArea').innerHTML=out;
 document.querySelectorAll('main>.box').forEach(x=>x.classList.add('hidden'));
 $('printArea').classList.remove('hidden');
 window.print();
 document.querySelectorAll('main>.box').forEach(x=>x.classList.remove('hidden'));
 $('printArea').classList.add('hidden');
}
