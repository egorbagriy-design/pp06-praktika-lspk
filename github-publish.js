/* github-publish.js — публикация практик в репозиторий GitHub Pages.

   Преподаватель один раз указывает токен, владельца и имя репозитория.
   После этого «Опубликовать на GitHub» обновляет published.js в репозитории,
   а студенты получают практики обычным обновлением страницы.

   У каждого раздела портала свой файл публикации: производственная практика
   пишет published.js в корень сайта, учебная — up-pm05/published.js. Поэтому
   практики расходятся по разделам и не перезаписывают друг друга.

   Кабинет преподавателя один (teacher.html) и универсален: файл публикации
   выбирается по виду практики, выбранным в кабинете, а не по странице.
   window.PP06_GH_SCOPE остался для старых ссылок вида up-pm05/teacher.html —
   если он задан, он только задаёт начальный вид кабинета.

   ВНИМАНИЕ: токен хранится только в localStorage этого браузера и никуда,
   кроме api.github.com, не отправляется. Используйте fine-grained токен
   с правом Contents: Read and write только для этого репозитория. */

const GH_KEY = 'pp06_github_v1';
const GH_API = 'https://api.github.com';

/* Область публикации берётся из вида практики, выбранного в кабинете:
   production — корень сайта, stud — папка up-pm05. Универсальный кабинет
   переключает вид на лету, поэтому файл публикации меняется вместе с ним.
   Практики другого вида в этот файл не попадают. */
function ghScope() {
  if (typeof practiceKindCode === 'function') return practiceKindCode() === 'stud' ? 'stud' : 'production';
  return window.PP06_GH_SCOPE === 'stud' ? 'stud' : 'production';
}
function ghFile() { return ghScope() === 'stud' ? 'up-pm05/published.js' : 'published.js'; }
function ghVarName() { return ghScope() === 'stud' ? 'PP06_PUBLISHED_STUD' : 'PP06_PUBLISHED'; }
function ghTypes() { return ghScope() === 'stud' ? ['UPPM05_CONFIG', 'UPPM05_SCHEDULE'] : ['PP06_CONFIG', 'PP06_SCHEDULE']; }

function ghCfg() {
  try {
    const c = JSON.parse(localStorage.getItem(GH_KEY) || '{}');
    return { token: c.token || '', owner: c.owner || '', repo: c.repo || '', updated: c.updated || '' };
  } catch (e) { return { token: '', owner: '', repo: '', updated: '' }; }
}

function ghSave(c) {
  try { localStorage.setItem(GH_KEY, JSON.stringify(c)); }
  catch (e) { ghStatus('Не удалось сохранить настройки: хранилище браузера недоступно.', false); }
}

function ghStatus(msg, ok) {
  const box = document.getElementById('ghStatus');
  if (box) box.innerHTML = `<span class="${ok === false ? 'danger' : ok === true ? 'ok' : 'muted'}">${esc(msg)}</span>`;
}

function ghEsc(v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function ghReady(c) {
  c = c || ghCfg();
  return !!(c.token && c.owner && c.repo);
}

function ghHeaders(c) {
  return { 'Authorization': 'Bearer ' + c.token, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' };
}

function ghUrl(c, extra) {
  return `${GH_API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${ghFile()}${extra || ''}`;
}

/* Читает published.js своего раздела: возвращает {sha, list} или {sha:null, list:[]}. */
async function ghRead(c) {
  const res = await fetch(ghUrl(c), { headers: ghHeaders(c) });
  if (res.status === 404) return { sha: null, list: [] };
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`GitHub вернул ${res.status}: ${body.message || 'нет описания'}`);
  }
  const data = await res.json();
  if (!data.content) return { sha: data.sha || null, list: [] };
  const text = decodeURIComponent(escape(atob(data.content.replace(/\n/g, ''))));
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end < 0) throw new Error(ghFile() + ' в репозитории повреждён: не найден массив практик.');
  let list;
  try { list = JSON.parse(text.slice(start, end + 1)); }
  catch (e) { throw new Error(ghFile() + ' в репозитории содержит некорректный JSON: ' + e.message); }
  const types = ghTypes();
  return { sha: data.sha, list: Array.isArray(list) ? list.filter(x => x && types.includes(x.type)) : [] };
}

/* Проверяет токен и доступ к репозиторию. */
async function ghTest() {
  const c = ghCfg();
  if (!ghReady(c)) { ghStatus('Заполните токен, владельца и имя репозитория.', false); return false; }
  ghStatus('Проверяю доступ…');
  try {
    const me = await fetch(GH_API + '/user', { headers: ghHeaders(c) });
    if (!me.ok) throw new Error(me.status === 401 ? 'Токен недействителен или истёк.' : `GitHub вернул ${me.status}.`);
    const who = await me.json();
    const scopes = (me.headers.get('x-oauth-scopes') || '').split(',').map(x => x.trim());
    if (scopes.length && !scopes.includes('repo') && !scopes.includes('contents')) {
      throw new Error('У токена нет права на содержимое репозитория (нужно repo или Contents: read/write).');
    }
    const repo = await fetch(`${GH_API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`, { headers: ghHeaders(c) });
    if (!repo.ok) throw new Error(repo.status === 404 ? `Репозиторий ${c.owner}/${c.repo} не найден (или токен к нему не имеет доступа).` : `Репозиторий: GitHub вернул ${repo.status}.`);
    const rd = await repo.json();
    if (!rd.permissions || (!rd.permissions.push && !rd.permissions.maintain && !rd.permissions.admin)) {
      throw new Error('У токена нет права на запись в этот репозиторий.');
    }
    ghStatus(`Доступ подтверждён: ${who.login}, репозиторий ${rd.full_name}. Можно публиковать.`, true);
    return true;
  } catch (e) { ghStatus('Ошибка доступа: ' + e.message, false); return false; }
}

/* Сохраняет введённые настройки. */
function ghSaveSettings() {
  const c = {
    token: (document.getElementById('ghToken')?.value || '').trim(),
    owner: (document.getElementById('ghOwner')?.value || '').trim(),
    repo: (document.getElementById('ghRepo')?.value || '').trim(),
    updated: ghCfg().updated
  };
  if (!c.token || !c.owner || !c.repo) { ghStatus('Заполните все три поля.', false); return; }
  ghSave(c);
  ghStatus('Настройки сохранены в этом браузере. Нажмите «Проверить доступ».', true);
  ghUI();
}

function ghForget() {
  if (!confirm('Удалить токен и настройки GitHub из этого браузера?')) return;
  localStorage.removeItem(GH_KEY);
  ghStatus('Настройки удалены.', true);
  ghUI();
}

/* Главная операция: слить локальную библиотеку с репозиторием и записать результат.
   Работаем только с практиками своего вида: файл другого раздела не трогаем. */
async function ghPush() {
  const c = ghCfg();
  if (!ghReady(c)) { ghStatus('Сначала сохраните настройки и нажмите «Проверить доступ».', false); return; }
  const local = pubListScope();
  if (!local.length) { ghStatus('Библиотека публикации пуста. Сначала опубликуйте график.', false); return; }
  ghStatus('Читаю состояние репозитория…');
  try {
    const remote = await ghRead(c);
    // Union по идентификатору: локальные практики обновляют/дополняют репозиторий,
    // чужие практики из репозитория сохраняются.
    const merged = remote.list.filter(r => !local.some(l => pubId(l) === pubId(r)));
    const before = remote.list.length;
    const added = local.filter(l => !remote.list.some(r => pubId(r) === pubId(l)));
    const replaced = local.filter(l => remote.list.some(r => pubId(r) === pubId(l)));
    const final = merged.concat(local);
    const payload = {
      message: `Практики (${ghScope() === 'stud' ? 'учебные' : 'производственные'}): ${final.length} (${added.length} новых, ${replaced.length} обновлено) — ${new Date().toLocaleString('ru-RU')}`,
      content: btoa(unescape(encodeURIComponent(publishedJsContentFor(final)))),
      sha: remote.sha
    };
    if (!payload.sha) delete payload.sha;
    ghStatus(`Записываю ${final.length} практик в ${ghFile()}…`);
    const res = await fetch(ghUrl(c), { method: 'PUT', headers: ghHeaders(c), body: JSON.stringify(payload) });
    const body = await res.json().catch(() => ({}));
    if (res.status === 409) {
      ghStatus('В репозитории появились изменения от другого преподавателя. Нажмите «Загрузить с GitHub», проверьте список и опубликуйте снова.', false);
      return;
    }
    if (!res.ok) throw new Error(`GitHub вернул ${res.status}: ${body.message || 'нет описания'}`);
    const c2 = ghCfg(); c2.updated = new Date().toLocaleString('ru-RU'); ghSave(c2);
    ghStatus(`Опубликовано в ${ghFile()}. В разделе ${final.length} практик (${before} было). Студенты увидят их после обновления страницы.`, true);
    ghUI();
  } catch (e) { ghStatus('Ошибка публикации: ' + e.message, false); }
}

/* Содержимое published.js раздела для произвольного списка. */
function publishedJsContentFor(arr) {
  const stud = ghScope() === 'stud';
  return '/* published.js — опубликованные практики раздела «' + (stud ? 'Учебная практика' : 'Производственная практика') + '».\n   Создано ' + new Date().toLocaleString('ru-RU') + ' кабинетом преподавателя.\n   Файл раздела: ' + ghFile() + '. */\nwindow.' + ghVarName() + ' = ' + JSON.stringify(arr, null, 2) + ';\n';
}

/* Загружает практики из репозитория в локальную библиотеку преподавателя. */
async function ghPull() {
  const c = ghCfg();
  if (!ghReady(c)) { ghStatus('Сначала сохраните настройки и нажмите «Проверить доступ».', false); return; }
  ghStatus('Читаю ' + ghFile() + ' из репозитория…');
  try {
    const remote = await ghRead(c);
    if (!remote.list.length) { ghStatus('В репозитории пока нет опубликованных практик этого раздела.', false); return; }
    const local = pubListScope();
    const add = remote.list.filter(r => !local.some(l => pubId(l) === pubId(r)));
    const next = local.concat(add);
    pubSave(next);
    publishUI();
    const c2 = ghCfg(); c2.updated = new Date().toLocaleString('ru-RU'); ghSave(c2);
    ghStatus(`Загружено из ${ghFile()}: ${remote.list.length} практик, новых для вас ${add.length}.`, true);
    ghUI();
  } catch (e) { ghStatus('Ошибка загрузки: ' + e.message, false); }
}

function ghLinks() {
  const c = ghCfg();
  if (!c.owner || !c.repo) return '';
  const base = `https://${c.owner}.github.io/${c.repo}`;
  const stud = ghScope() === 'stud';
  return `<div class="gh-links"><p class="muted">Ссылки для рассылки:</p>
  <ul><li><b>Хаб:</b> <code>${ghEsc(base)}/</code></li>
  <li><b>Преподавателям:</b> <code>${ghEsc(base)}/teacher.html?kind=${stud ? 'stud' : 'production'}</code></li>
  <li><b>Студентам:</b> <code>${ghEsc(base)}/${stud ? 'up-pm05/student.html' : 'student.html'}</code></li></ul></div>`;
}

function ghUI() {
  const box = document.getElementById('ghPanel');
  if (!box) return;
  const c = ghCfg();
  const stud = ghScope() === 'stud';
  const fileNote = `<p class="muted">Раздел: <b>${stud ? 'Учебная практика' : 'Производственная практика'}</b> · файл публикации <code>${ghEsc(ghFile())}</code>.</p>`;
  if (!ghReady(c)) {
    box.innerHTML = fileNote + `<p class="muted">Для публикации на GitHub укажите токен с правом записи в репозиторий, владельца и имя репозитория. Токен сохраняется только в этом браузере.</p>`;
    return;
  }
  const masked = c.token.length > 8 ? c.token.slice(0, 4) + '•'.repeat(Math.min(32, c.token.length - 8)) + c.token.slice(-4) : '••••';
  box.innerHTML = fileNote + `<p class="muted">Репозиторий: <b>${ghEsc(c.owner)}/${ghEsc(c.repo)}</b> · токен <code>${ghEsc(masked)}</code>${c.updated ? ' · последняя синхронизация ' + ghEsc(c.updated) : ''}</p>
  <div class="toolbar"><button onclick="ghTest()">Проверить доступ</button>
  <button class="primary" onclick="ghPush()">Опубликовать на GitHub</button>
  <button class="alt" onclick="ghPull()">Загрузить с GitHub</button>
  <button class="alt" onclick="ghForget()">Забыть настройки</button></div>
  ${ghLinks()}`;
}

document.addEventListener('DOMContentLoaded', ghUI);
/* Кабинет универсальный: при смене вида практики панель публикации перерисовывается,
   потому что файл публикации и типы практик зависят от выбранного вида.
   Подписываемся тем способом, который объявлен раньше — teacher.js грузится до
   github-publish.js и объявляет ppOnKindChange, но порядок подключения страниц
   менять нельзя. */
if (typeof ppOnKindChange === 'function') ppOnKindChange(ghUI);
else (window.ppKindChangeHooks = window.ppKindChangeHooks || []).push(ghUI);
