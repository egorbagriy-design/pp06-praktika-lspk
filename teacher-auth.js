/* teacher-auth.js — вход в кабинет преподавателя по паролю.

   ВАЖНО О БЕЗОПАСНОСТИ. Страница работает целиком в браузере, без сервера,
   поэтому проверка пароля здесь — это барьер от случайного доступа, а не
   криптографическая защита: любой может открыть исходный код страницы.
   Настоящее ограничение доступа даёт только сервер или приватный репозиторий.

   Что сделано:
   - в коде хранится не сам пароль, а его SHA-256 от «соль:пароль»;
   - вход действует до закрытия вкладки (sessionStorage), а не навсегда;
   - преподаватель может сменить пароль — новый хэш кладётся в localStorage
     этого браузера и больше нигде не появляется;
   - попытка подобрать пароль замедляется после серии ошибок. */

const TA_SALT = '53222d7c0003a4cb958de6e861f45fbe';
const TA_HASH = '0e396f9ed59ae25093a938f269b1017f4ae328726fe5f216a8bc21f948f21884';
const TA_SESSION = 'pp06_teacher_session_v1';
const TA_CUSTOM = 'pp06_teacher_password_v1';
const TA_FAILS = 'pp06_teacher_fails_v1';
const TA_DELAY_MS = 30000;
/* Заголовок страницы до входа: возвращается после успешной проверки пароля. */
const TA_TITLE = document.title;
const TA_TITLE_GATE = 'Вход в кабинет преподавателя';

function taEscape(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function taDigest(text) {
  if (!window.crypto || !crypto.subtle) {
    /* file:// без HTTPS-контекста может не давать SubtleCrypto: тогда хэш
       не вычисляется и остаётся только локально сохранённый пароль. */
    return null;
  }
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function taStored() {
  try {
    const raw = localStorage.getItem(TA_CUSTOM);
    if (!raw) return null;
    const x = JSON.parse(raw);
    return x && x.salt && x.hash ? x : null;
  } catch (e) { return null; }
}

function taIsAuthed() {
  try { return sessionStorage.getItem(TA_SESSION) === '1'; } catch (e) { return false; }
}

function taMarkAuthed() {
  try { sessionStorage.setItem(TA_SESSION, '1'); } catch (e) { /* ignore */ }
}

function taLock() {
  try { sessionStorage.removeItem(TA_SESSION); } catch (e) { /* ignore */ }
  const gate = document.getElementById('taGate');
  const app = document.getElementById('taApp');
  if (gate) { gate.classList.remove('hidden'); document.title = TA_TITLE_GATE; }
  if (app) app.classList.add('hidden');
  const inp = document.getElementById('taPass');
  if (inp) inp.value = '';
  const box = document.getElementById('taMsg');
  if (box) box.textContent = 'Вход закрыт.';
}

function taWait() {
  try {
    const f = JSON.parse(localStorage.getItem(TA_FAILS) || '{"n":0,"until":0}');
    if (f.until && Date.now() < f.until) return Math.ceil((f.until - Date.now()) / 1000);
  } catch (e) { /* ignore */ }
  return 0;
}

function taNoteFail() {
  let f = { n: 0, until: 0 };
  try { f = JSON.parse(localStorage.getItem(TA_FAILS) || '{"n":0,"until":0}'); } catch (e) { }
  f.n = (f.n || 0) + 1;
  /* После пяти подряд неудач — пауза, чтобы пароль не перебирали вслепую. */
  if (f.n >= 5) { f.until = Date.now() + TA_DELAY_MS; f.n = 0; }
  try { localStorage.setItem(TA_FAILS, JSON.stringify(f)); } catch (e) { /* ignore */ }
  return f.until && Date.now() < f.until ? Math.ceil((f.until - Date.now()) / 1000) : 0;
}

function taClearFails() {
  try { localStorage.removeItem(TA_FAILS); } catch (e) { /* ignore */ }
}

async function taCheck(pass) {
  const custom = taStored();
  const salt = custom ? custom.salt : TA_SALT;
  const want = custom ? custom.hash : TA_HASH;
  const got = await taDigest(salt + ':' + pass);
  if (got === null) return false;
  return got === want;
}

async function taTryLogin() {
  const box = document.getElementById('taMsg');
  const inp = document.getElementById('taPass');
  const pass = String(inp ? inp.value : '');
  if (!pass) { if (box) box.textContent = 'Введите пароль.'; return; }
  const wait = taWait();
  if (wait) { if (box) box.textContent = 'Слишком много попыток. Подождите ' + wait + ' с.'; return; }
  let ok = false;
  try { ok = await taCheck(pass); } catch (e) { if (box) box.textContent = 'Браузер не даёт вычислить хэш. Откройте страницу по https://'; return; }
  if (ok) {
    taClearFails();
    taMarkAuthed();
    taShowApp();
    return;
  }
  const left = taNoteFail();
  if (box) box.innerHTML = left
    ? '<b>Пароль неверный.</b> Пауза перед следующей попыткой: ' + left + ' с.'
    : 'Пароль неверный.';
  if (inp) { inp.value = ''; inp.focus(); }
}

function taShowApp() {
  const gate = document.getElementById('taGate');
  const app = document.getElementById('taApp');
  if (gate) gate.classList.add('hidden');
  if (app) app.classList.remove('hidden');
  document.title = TA_TITLE || 'Кабинет преподавателя';
  taLoadLibs();
}

/* Чтение XLSX и PDF требует внешних библиотек. Раньше они подключались в <head>
   и блокировали отрисовку страницы: экран входа не появлялся, пока CDN не
   ответит. Теперь они подгружаются фоном только после успешного входа. */
const TA_LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'
];
const TA_PDF_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

function taLoadLibs() {
  TA_LIBS.forEach(src => {
    if (document.querySelector('script[data-ta-lib="' + src + '"]')) return;
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.setAttribute('data-ta-lib', src);
    /* Без интернета DOCX, CSV, TSV, TXT и JSON читаются как раньше — молча. */
    document.head.appendChild(s);
  });
}

/* Ожидание нужной библиотеки перед чтением XLSX/PDF: скрипт мог ещё
   докачиваться, когда преподаватель выбрал файл. */
function taWaitLibs(ext, timeoutMs) {
  const need = (ext === 'pdf') ? () => !!window.pdfjsLib : () => !!window.XLSX;
  if (need()) return Promise.resolve();
  const limit = timeoutMs || 20000;
  return new Promise(resolve => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (need() || Date.now() - started > limit) { clearInterval(timer); resolve(); }
    }, 100);
  });
}

async function taChangePassword() {
  const a = String((document.getElementById('taNew1') || {}).value || '');
  const b = String((document.getElementById('taNew2') || {}).value || '');
  const box = document.getElementById('taChangeMsg');
  if (a.length < 8) { if (box) box.textContent = 'Новый пароль короче 8 символов.'; return; }
  if (a !== b) { if (box) box.textContent = 'Пароли не совпадают.'; return; }
  try {
    const salt = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
    const hash = await taDigest(salt + ':' + a);
    if (!hash) { if (box) box.textContent = 'Браузер не даёт вычислить хэш.'; return; }
    localStorage.setItem(TA_CUSTOM, JSON.stringify({ salt, hash }));
    if (box) box.textContent = 'Пароль изменён в этом браузере. Сообщите новый коллегам — в общем файле он не сохраняется.';
    ['taNew1', 'taNew2'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  } catch (e) { if (box) box.textContent = 'Не удалось изменить пароль: ' + e.message; }
}

function taResetPassword() {
  if (!confirm('Вернуть пароль, заданный в файле страницы (общий для всех преподавателей)?')) return;
  localStorage.removeItem(TA_CUSTOM);
  const box = document.getElementById('taChangeMsg');
  if (box) box.textContent = 'Удалён локальный пароль. Действует общий пароль из файла.';
}

/* Ссылки на курс открываются только после входа. */
function taGuardLinks() {
  document.querySelectorAll('a[href="teacher.html"]').forEach(a => {
    a.addEventListener('click', e => { if (!taIsAuthed()) e.preventDefault(); });
  });
}

(function taBoot() {
  const gate = document.getElementById('taGate');
  const app = document.getElementById('taApp');
  if (!gate || !app) return;
  if (taIsAuthed()) { taShowApp(); return; }
  app.classList.add('hidden');
  gate.classList.remove('hidden');
  document.title = TA_TITLE_GATE;
  const inp = document.getElementById('taPass');
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') taTryLogin(); });
  taGuardLinks();
  setTimeout(() => { if (inp && !taIsAuthed()) inp.focus(); }, 120);
})();
