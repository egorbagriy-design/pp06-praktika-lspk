/* practice-registry.js — реестр практик для студенческой версии.
   Источники:
   1) window.PP06_PUBLISHED из published.js — практики, опубликованные преподавателем;
   2) localStorage — практики, импортированные студентом вручную (JSON-файл).
   Выбранная практика подменяет PP06_DATA до запуска student.js / course.js,
   поэтому подключать этот файл нужно сразу после pp-data.js. */

const REG_KEY = 'pp06_registry_v1';
const REG_CURRENT = 'pp06_current_practice_id';
const REG_PLAN = 'pp06_plan_v1';

function regEsc(s) {
  return String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

/* ---------- чтение/запись локального списка ---------- */
function regLocal() {
  try {
    const arr = JSON.parse(localStorage.getItem(REG_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}
function regSaveLocal(arr) {
  try { localStorage.setItem(REG_KEY, JSON.stringify(arr)); } catch (e) { /* ignore */ }
}

/* published.js может содержать как массив, так и одиночный объект. */
function regPublished() {
  const src = window.PP06_PUBLISHED;
  if (!src) return [];
  const arr = Array.isArray(src) ? src : [src];
  return arr.filter(x => x && x.type === 'PP06_CONFIG');
}

function regId(c) { return [c.title || '', c.group || '', c.year || ''].join('|'); }

/* Единый список: опубликованные практики + добавленные вручную. */
function regAll() {
  const wrap = (c, origin) => ({
    config: c,
    id: regId(c),
    title: c.title || 'Практика',
    group: c.group || 'Группа не указана',
    year: c.year || '',
    totalHours: c.totalHours || (c.slots ? c.slots.length : 0),
    approved: !!c.approved,
    origin
  });
  const published = regPublished().map(c => wrap(c, 'published'));
  const seen = new Set(published.map(x => x.id));
  const local = regLocal().map(c => wrap(c, 'local')).filter(x => !seen.has(x.id));
  return published.concat(local);
}

/* ---------- активная практика ---------- */
function regCurrentId() {
  try { return localStorage.getItem(REG_CURRENT) || ''; } catch (e) { return ''; }
}

function regFind(id) {
  return regAll().find(x => x.id === id) || null;
}

/* Переносит данные конфига в PP06_DATA (тот же объект, который захватили student.js/course.js). */
function regApplyToData(c) {
  if (typeof PP06_DATA === 'undefined' || !PP06_DATA) return;
  if (c.title) PP06_DATA.title = c.title;
  if (c.group) PP06_DATA.group = c.group;
  if (c.year) PP06_DATA.year = c.year;
  if (c.specialty) PP06_DATA.specialty = c.specialty;
  if (Array.isArray(c.competencies)) PP06_DATA.competencies = c.competencies;
  if (c.practiceKind) PP06_DATA.practiceKind = c.practiceKind;
  if (Array.isArray(c.days)) PP06_DATA.days = c.days;
  if (Array.isArray(c.topics)) PP06_DATA.topics = c.topics;
  if (Array.isArray(c.slots)) PP06_DATA.slots = c.slots;
  PP06_DATA.source = c.source || 'Опубликованная практика';
  /* Учебные материалы курса (theory.js/practice-bank.js) заготовлены только для
     встроенного ПМ.06 — по чужому графику их подставлять нельзя. */
  PP06_DATA.customSchedule = true;
}

function regActivate(id) {
  const item = regFind(id);
  if (!item) return null;
  regApplyToData(item.config);
  try {
    localStorage.setItem(REG_CURRENT, id);
    localStorage.setItem(REG_PLAN, JSON.stringify(item.config));
    regPrefillGroup(item.config.group);
  } catch (e) { /* ignore */ }
  return item.config;
}

/* Если студент ещё не менял группу (или она пустая), подставляем группу практики:
   иначе документы уйдут с чужой группой из встроенного шаблона. */
function regPrefillGroup(group) {
  if (!group) return;
  try {
    const raw = localStorage.getItem('pp06_student_v1');
    const st = raw ? JSON.parse(raw) : {};
    const current = String(st.group || '').trim();
    if (current && current !== 'И3А') return;
    st.group = group;
    localStorage.setItem('pp06_student_v1', JSON.stringify(st));
  } catch (e) { /* ignore */ }
}

function regDeactivate() {
  try {
    localStorage.removeItem(REG_CURRENT);
    localStorage.removeItem(REG_PLAN);
  } catch (e) { /* ignore */ }
}

/* ---------- импорт JSON вручную ---------- */
/* Принимаем и утверждённую конфигурацию (PP06_CONFIG), и рабочий график
   (PP06_SCHEDULE), выгруженный преподавателем без утверждения: темы, часы и даты
   в них одинаковые, поэтому студенту не нужно ждать «утверждённый» вариант. */
function regValidate(obj) {
  if (!obj || !['PP06_CONFIG', 'PP06_SCHEDULE'].includes(obj.type))
    throw new Error('Это не график практики (ожидается PP06_CONFIG или PP06_SCHEDULE).');
  if (!Array.isArray(obj.days) || !obj.days.length) throw new Error('В конфигурации отсутствуют дни практики.');
  if (!Array.isArray(obj.topics) || !obj.topics.length) throw new Error('В конфигурации отсутствуют темы.');
  if (!Array.isArray(obj.slots) || !obj.slots.length) throw new Error('В конфигурации отсутствуют часовые слоты.');
  if (obj.slots.some(s => !obj.days[s.day] || !obj.topics[s.topic])) throw new Error('Конфигурация содержит часы с некорректной датой или темой.');
  return obj;
}

function regImportFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error('Файл не выбран.')); return; }
    file.text().then(text => {
      let obj;
      try { obj = JSON.parse(text); } catch (e) { reject(new Error('Файл не является корректным JSON.')); return; }
      try { regValidate(obj); } catch (e) { reject(e); return; }
      const arr = regLocal().filter(x => regId(x) !== regId(obj));
      arr.push(obj);
      regSaveLocal(arr);
      resolve(obj);
    }).catch(e => reject(new Error('Не удалось прочитать файл: ' + e.message)));
  });
}

function regRemoveLocal(id) {
  regSaveLocal(regLocal().filter(x => regId(x) !== id));
  if (regCurrentId() === id) regDeactivate();
}

/* ---------- отрисовка блока выбора ---------- */
function regRender(containerId) {
  const box = document.getElementById(containerId);
  if (!box) return;
  const items = regAll();
  const current = regCurrentId();

  if (!items.length) {
    box.innerHTML = '<p class="muted">Практики ещё не опубликованы. Загрузите файл практики (JSON), который выдал преподаватель.</p>';
    return;
  }

  box.innerHTML = '<div class="pr-list">' + items.map((item, i) => {
    const active = item.id === current;
    const badge = item.approved
      ? '<span class="pr-badge pr-approved">утверждена</span>'
      : '<span class="pr-badge pr-draft">черновик</span>';
    const origin = item.origin === 'published' ? 'из комплекта' : 'загружена вручную';
    return `<div class="pr-item${active ? ' pr-active' : ''}">
      <div class="pr-main">
        <div class="pr-title">${regEsc(item.title)} ${badge}</div>
        <div class="pr-sub">Группа: ${regEsc(item.group)} · ${regEsc(item.year)} · ${item.totalHours} ч · ${origin}</div>
      </div>
      <div class="pr-actions">
        ${active
          ? '<button class="pr-btn pr-btn-on" disabled>Выбрана</button>'
          : `<button class="pr-btn" onclick="regChoose(${i})">Выбрать</button>`}
        ${item.origin === 'local'
          ? `<button class="pr-btn pr-btn-del" onclick="regDelete(${i})">Удалить</button>`
          : ''}
      </div>
    </div>`;
  }).join('') + '</div>';
}

function regChoose(i) {
  const item = regAll()[i];
  if (!item) { alert('Практика не найдена. Обновите страницу.'); return; }
  regActivate(item.id);
  location.reload();
}

function regDelete(i) {
  const item = regAll()[i];
  if (!item || item.origin !== 'local') return;
  if (!confirm('Удалить практику «' + item.title + '» из списка?')) return;
  const wasCurrent = regCurrentId() === item.id;
  regRemoveLocal(item.id);
  if (wasCurrent) { location.reload(); return; }
  regRender('practiceChooser');
}

/* Загрузка файла: добавляет практику в список и сразу делает её активной. */
async function regUpload(input) {
  const file = input && input.files ? input.files[0] : null;
  if (!file) return;
  const status = document.getElementById('practiceUploadStatus');
  try {
    const obj = await regImportFile(file);
    regActivate(regId(obj));
    if (status) status.innerHTML = `<span class="ok">Практика «${regEsc(obj.title || '')}» загружена. Применяю…</span>`;
    location.reload();
  } catch (e) {
    if (status) status.innerHTML = `<span class="danger">${regEsc(e.message)}</span>`;
    if (input) input.value = '';
  }
}

/* Совместимость с прежней кнопкой «Загрузить утверждённый план преподавателя (JSON)». */
window.importPlan = async function (file) {
  if (!file) return;
  try {
    const obj = await regImportFile(file);
    regActivate(regId(obj));
    location.reload();
  } catch (e) {
    alert('Ошибка плана: ' + e.message);
  }
};

function regCancelChoice() {
  if (!regCurrentId()) { alert('Сейчас используется встроенный график.'); return; }
  if (!confirm('Сбросить выбор практики? Кабинет вернётся к встроенному графику.')) return;
  regDeactivate();
  location.reload();
}

/* Шапка отражает выбранную практику. */
function regUpdateHeader() {
  const item = regFind(regCurrentId());
  if (!item) return;
  const c = item.config, d = c.days || [];
  const fmt = s => String(s).split('-').reverse().join('.');
  const period = d.length ? ' · ' + fmt(d[0].date) + ' — ' + fmt(d.at(-1).date) : '';
  const hours = (c.totalHours || (c.slots || []).length) + ' ч';
  const info = document.getElementById('practiceHeaderInfo');
  if (info) info.textContent = (c.title || 'Практика') + period + ' · ' + hours;
  const title = document.getElementById('practiceHeaderTitle');
  if (title) title.textContent = (c.title || 'Практика') + (item.group ? ' · ' + item.group : '');
}

/* ---------- инициализация ---------- */
regInit();
regUpdateHeader();
document.addEventListener('DOMContentLoaded', () => { regRender('practiceChooser'); regUpdateHeader(); });

function regInit() {
  const id = regCurrentId();
  if (id) regActivate(id);
}
