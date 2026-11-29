/* github-publish.js — публикация практик в репозиторий GitHub Pages.

   Преподаватель один раз указывает токен, владельца и имя репозитория.
   После этого «Опубликовать на GitHub» обновляет published.js в репозитории,
   а студенты получают практики обычным обновлением страницы.

   ВНИМАНИЕ: токен хранится только в localStorage этого браузера и никуда,
   кроме api.github.com, не отправляется. Используйте fine-grained токен
   с правом Contents: Read and write только для этого репозитория. */

const GH_KEY = 'pp06_github_v1';
const GH_API = 'https://api.github.com';
const GH_FILE = 'published.js';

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
  return `${GH_API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${GH_FILE}${extra || ''}`;
}

/* Читает published.js из репозитория: возвращает {sha, list} или {sha:null, list:[]}. */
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
  if (start < 0 || end < 0) throw new Error('published.js в репозитории повреждён: не найден массив практик.');
  let list;
  try { list = JSON.parse(text.slice(start, end + 1)); }
  catch (e) { throw new Error('published.js в репозитории содержит некорректный JSON: ' + e.message); }
  return { sha: data.sha, list: Array.isArray(list) ? list.filter(x => x && x.type === 'PP06_CONFIG') : [] };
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

/* Главная операция: слить локальную библиотеку с репозиторием и записать результат. */
async function ghPush() {
  const c = ghCfg();
  if (!ghReady(c)) { ghStatus('Сначала сохраните настройки и нажмите «Проверить доступ».', false); return; }
  const local = pubList();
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
      message: `Практики: ${final.length} (${added.length} новых, ${replaced.length} обновлено) — ${new Date().toLocaleString('ru-RU')}`,
      content: btoa(unescape(encodeURIComponent(publishedJsContentFor(final)))),
      sha: remote.sha
    };
    if (!payload.sha) delete payload.sha;
    ghStatus(`Записываю ${final.length} практик…`);
    const res = await fetch(ghUrl(c), { method: 'PUT', headers: ghHeaders(c), body: JSON.stringify(payload) });
    const body = await res.json().catch(() => ({}));
    if (res.status === 409) {
      ghStatus('В репозитории появились изменения от другого преподавателя. Нажмите «Загрузить с GitHub», проверьте список и опубликуйте снова.', false);
      return;
    }
    if (!res.ok) throw new Error(`GitHub вернул ${res.status}: ${body.message || 'нет описания'}`);
    const c2 = ghCfg(); c2.updated = new Date().toLocaleString('ru-RU'); ghSave(c2);
    ghStatus(`Опубликовано. В репозитории ${final.length} практик (${before} было). Студенты увидят их после обновления страницы.`, true);
    ghUI();
  } catch (e) { ghStatus('Ошибка публикации: ' + e.message, false); }
}

/* Содержимое published.js для произвольного списка (общий формат с publishedJsContent). */
function publishedJsContentFor(arr) {
  return '/* published.js — опубликованные практики.\n   Создано ' + new Date().toLocaleString('ru-RU') + ' кабинетом преподавателя.\n   Положите этот файл в папку студенческой версии рядом со student.html и course.html. */\nwindow.PP06_PUBLISHED = ' + JSON.stringify(arr, null, 2) + ';\n';
}

/* Загружает практики из репозитория в локальную библиотеку преподавателя. */
async function ghPull() {
  const c = ghCfg();
  if (!ghReady(c)) { ghStatus('Сначала сохраните настройки и нажмите «Проверить доступ».', false); return; }
  ghStatus('Читаю published.js из репозитория…');
  try {
    const remote = await ghRead(c);
    if (!remote.list.length) { ghStatus('В репозитории пока нет опубликованных практик.', false); return; }
    const local = pubList();
    const add = remote.list.filter(r => !local.some(l => pubId(l) === pubId(r)));
    const next = local.concat(add);
    pubSave(next);
    publishUI();
    const c2 = ghCfg(); c2.updated = new Date().toLocaleString('ru-RU'); ghSave(c2);
    ghStatus(`Загружено из репозитория: ${remote.list.length} практик, новых для вас ${add.length}.`, true);
    ghUI();
  } catch (e) { ghStatus('Ошибка загрузки: ' + e.message, false); }
}

function ghLinks() {
  const c = ghCfg();
  if (!c.owner || !c.repo) return '';
  const base = `https://${c.owner}.github.io/${c.repo}`;
  return `<div class="gh-links"><p class="muted">Ссылки для рассылки:</p>
  <ul><li><b>Хаб:</b> <code>${ghEsc(base)}/</code></li>
  <li><b>Преподавателям:</b> <code>${ghEsc(base)}/teacher.html</code></li>
  <li><b>Студентам:</b> <code>${ghEsc(base)}/student.html</code></li></ul></div>`;
}

function ghUI() {
  const box = document.getElementById('ghPanel');
  if (!box) return;
  const c = ghCfg();
  if (!ghReady(c)) {
    box.innerHTML = `<p class="muted">Для публикации на GitHub укажите токен с правом записи в репозиторий, владельца и имя репозитория. Токен сохраняется только в этом браузере.</p>`;
    return;
  }
  const masked = c.token.length > 8 ? c.token.slice(0, 4) + '•'.repeat(Math.min(32, c.token.length - 8)) + c.token.slice(-4) : '••••';
  box.innerHTML = `<p class="muted">Репозиторий: <b>${ghEsc(c.owner)}/${ghEsc(c.repo)}</b> · токен <code>${ghEsc(masked)}</code>${c.updated ? ' · последняя синхронизация ' + ghEsc(c.updated) : ''}</p>
  <div class="toolbar"><button onclick="ghTest()">Проверить доступ</button>
  <button class="primary" onclick="ghPush()">Опубликовать на GitHub</button>
  <button class="alt" onclick="ghPull()">Загрузить с GitHub</button>
  <button class="alt" onclick="ghForget()">Забыть настройки</button></div>
  ${ghLinks()}`;
}

document.addEventListener('DOMContentLoaded', ghUI);
