// day-media.js — редактор приложений к дневнику: скриншоты и таблицы
// Хранится в st.reports[day].blocks:
//   {type:'image',src,width} или {type:'table',caption,header,rows}
// Подключается ПОСЛЕ student.js, поэтому $, esc, KEY, activeSchedule, KEY уже доступны.

function dmBox(){return $('dayMedia')}

/* ========== Рендер ========== */
function renderDayMedia(){
 const box=dmBox();if(!box)return;
 const blocks=dayBlocks(st.day);
 if(!blocks.length){
  box.innerHTML='<p class="muted" style="margin:8pt 0">Приложения не добавлены. Используйте кнопки ниже.</p>' +
   '<div class="toolbar">' +
   '<button onclick="dmOpenImage()">📷 Скриншот</button>' +
   '<button onclick="dmOpenTable()">📊 Таблица</button>' +
   '</div>';
  return;
 }
 let html='<div class="dm-blocks">';
 blocks.forEach((b,i)=>{
  if(b.type==='image'&&b.src){
   html+='<div class="dm-block dm-block-image">' +
    '<button class="dm-del" onclick="dmDelete('+i+')" title="Удалить">✕</button>' +
    '<img src="'+b.src+'" alt="" style="width:'+Number(b.width||100)+'%">' +
    (b.caption?'<div class="dm-figcap">'+esc(b.caption)+'</div>':'') +
    '<div class="dm-range"><label>Ширина: <input type="range" min="30" max="100" value="'+(b.width||100)+'" oninput="dmImageWidth('+i+',this.value)"></label> <span>'+(b.width||100)+'%</span></div>' +
    '<label class="dm-cap-label">Подпись к рисунку: <input class="dm-cap-input" value="'+esc(b.caption||'')+'" placeholder="Рис. 1. Название скриншота" onchange="dmImageCaption('+i+',this.value)"></label>' +
    '</div>';
  }else if(b.type==='table'&&b.rows){
   const cap=b.caption?'<div class="dm-caption">'+esc(b.caption)+'</div>':'';
   const head=b.header?'<tr>'+(b.rows[0]||[]).map(c=>'<th>'+esc(c||'')+'</th>').join('')+'</tr>':'';
   const bodyRows=(b.header?b.rows.slice(1):b.rows).map(r=>'<tr>'+(r||[]).map(c=>'<td>'+esc(c||'')+'</td>').join('')+'</tr>').join('');
   html+='<div class="dm-block dm-block-table">' +
    '<button class="dm-del" onclick="dmDelete('+i+')" title="Удалить">✕</button>' +
    '<h4>Таблица</h4>'+cap+'<table><thead>'+head+'</thead><tbody>'+bodyRows+'</tbody></table>' +
    '</div>';
  }
 });
 html+='</div>' +
  '<div class="toolbar">' +
  '<button onclick="dmOpenImage()">📷 Скриншот</button>' +
  '<button onclick="dmOpenTable()">📊 Таблица</button>' +
  '</div>';
 box.innerHTML=html;
}

/* ========== Удаление ========== */
function dmDelete(i){
 const blocks=dayBlocks(st.day);
 if(!blocks||!blocks[i])return;
 blocks.splice(i,1);
 st.reports[st.day]={...st.reports[st.day],blocks};
 localStorage.setItem(KEY,JSON.stringify(st));
 renderDayMedia();
}

/* ========== Ширина изображения ========== */
function dmImageWidth(i,w){
 const blocks=dayBlocks(st.day);
 if(!blocks||!blocks[i])return;
 blocks[i].width=Number(w);
 st.reports[st.day]={...st.reports[st.day],blocks};
 localStorage.setItem(KEY,JSON.stringify(st));
 renderDayMedia();
}

/* ========== Подпись (название рисунка) ========== */
/* onchange, а не oninput: поле не перерисовывается на каждый символ,
   поэтому курсор не сбрасывается при наборе. */
function dmImageCaption(i,v){
 const blocks=dayBlocks(st.day);
 if(!blocks||!blocks[i])return;
 blocks[i].caption=String(v||'').trim();
 st.reports[st.day]={...st.reports[st.day],blocks};
 localStorage.setItem(KEY,JSON.stringify(st));
 renderDayMedia();
}

/* ========== Загрузка скриншота ========== */
function dmOpenImage(){
 var inp=document.createElement('input');
 inp.type='file';inp.accept='image/*';
 inp.onchange=function(){
  var f=inp.files[0];if(!f)return;
  var reader=new FileReader();
  reader.onload=function(e){
   var src=e.target.result;
   // Если файл > 200 КБ — сжимаем через canvas
   if(src.length>200000){
    var img=new Image();
    img.onload=function(){
     src=dmCompressSync(img,0.7);
     dmSaveBlock({type:'image',src:src,width:100});
    };
    img.onerror=function(){
     // Сжатие не удалось — сохраняем как есть
     dmSaveBlock({type:'image',src:src,width:100});
    };
    img.src=src;
   }else{
    dmSaveBlock({type:'image',src:src,width:100});
   }
  };
  reader.readAsDataURL(f);
 };
 inp.click();
}

/* Сжатие изображения через canvas (синхронно, принимает загруженный Image). */
function dmCompressSync(img,quality){
 var c=document.createElement('canvas');
 var ctx=c.getContext('2d');
 var MAX=1200;
 var w=img.width,h=img.height;
 if(w>MAX||h>MAX){
  if(w>h){h=Math.round(h*MAX/w);w=MAX}else{w=Math.round(w*MAX/h);h=MAX}
 }
 c.width=w;c.height=h;
 ctx.drawImage(img,0,0,w,h);
 return c.toDataURL('image/jpeg',quality);
}

/* Сохранение блока с проверкой квоты localStorage (~5 МБ). */
function dmSaveBlock(block){
 try{
  var blocks=dayBlocks(st.day)||[];
  blocks.push(block);
  st.reports[st.day]={...st.reports[st.day],blocks};
  localStorage.setItem(KEY,JSON.stringify(st));
  renderDayMedia();
 }catch(e){
  if(e.name==='QuotaExceededError'){
   alert('Хранилище заполнено. Удалите лишние скриншоты (кнопка ✕) и попробуйте снова.');
  }else{
   alert('Ошибка сохранения: '+e.message);
  }
 }
}

/* ========== Создание таблицы ========== */
function dmOpenTable(){
 var dialog=document.createElement('div');
 dialog.className='dm-dialog-overlay';
 dialog.innerHTML=
  '<div class="dm-dialog">' +
  '<h3>Добавить таблицу</h3>' +
  '<label>Надпись: <input id="dmTcap" placeholder="Название таблицы" style="width:100%"/></label>' +
  '<label><input type="checkbox" id="dmThdr" checked> Строка заголовка</label>' +
  '<label>Колонки: <input type="number" id="dmTcols" min="1" max="10" value="3" style="width:60px"/></label>' +
  '<label>Строки: <input type="number" id="dmTrows" min="1" max="50" value="3" style="width:60px"/></label>' +
  '<div id="dmTgrid" style="margin:10pt 0;overflow-x:auto"></div>' +
  '<div class="toolbar">' +
  '<button onclick="dmTableAdd()" id="dmTadd">+ Строка</button>' +
  '<button onclick="dmTableDel()" id="dmTdel">− Строка</button>' +
  '<button onclick="dmTableAddCol()">+ Столбец</button>' +
  '<button onclick="dmTableDelCol()">− Столбец</button>' +
  '<button onclick="dmTableApply()">Применить</button>' +
  '<button class="alt" onclick="dmDialogClose()">Отмена</button>' +
  '</div>' +
  '</div>';
 document.body.appendChild(dialog);
 dialog.onclick=function(e){if(e.target===dialog)dmDialogClose()};
 dmRenderGrid(3,3);
}

function dmRenderGrid(rows,cols){
 var grid=$('dmTgrid');if(!grid)return;
 var html='<table class="dm-grid"><thead><tr>';
 for(var c=0;c<cols;c++)html+='<th>Кол '+(c+1)+'</th>';
 html+='</tr></thead><tbody>';
 for(var r=0;r<rows;r++){
  html+='<tr>';
  for(var c=0;c<cols;c++)html+='<td><input class="dm-cell" data-r="'+r+'" data-c="'+c+'" value=""/></td>';
  html+='</tr>';
 }
 html+='</tbody></table>';
 grid.innerHTML=html;
}

/* Прямоугольная матрица введённых значений: берём максимумы по data-r/data-c,
   чтобы при добавлении/удалении столбцов не возникало «дырок» в строках. */
function dmGridData(){
 var grid=$('dmTgrid');if(!grid)return[];
 var cells=grid.querySelectorAll('.dm-cell');
 var maxR=-1,maxC=-1,vals=[];
 cells.forEach(function(inp){
  var r=Number(inp.dataset.r),c=Number(inp.dataset.c);
  if(r>maxR)maxR=r;if(c>maxC)maxC=c;
 });
 for(var r=0;r<=maxR;r++){vals[r]=[];for(var c=0;c<=maxC;c++)vals[r][c]=''}
 cells.forEach(function(inp){vals[Number(inp.dataset.r)][Number(inp.dataset.c)]=inp.value});
 return maxR<0||maxC<0?[]:vals;
}

/* Единый путь перерисовки сетки: сначала пересобираем <table> по размеру
   матрицы, затем возвращаем введённые значения в ячейки. Раньше добавление
   столбца дописывало <td> только в tbody, и data-c разъезжался между
   строками — из-за этого столбцы «не добавлялись». */
function dmRestore(data){
 var host=$('dmTgrid');if(!host)return;
 var scroll=host.scrollLeft||0;
 var rows=data.length||1,cols=(data[0]&&data[0].length)||1;
 dmRenderGrid(rows,cols);
 data.forEach(function(row,r){
  row.forEach(function(v,c){
   var inp=host.querySelector('.dm-cell[data-r="'+r+'"][data-c="'+c+'"]');
   if(inp)inp.value=v;
  });
 });
 host.scrollLeft=scroll;
}

function dmTableAdd(){
 var data=dmGridData();
 data.push(new Array(data.length?data[0].length:1).fill(''));
 dmRestore(data);
}

function dmTableDel(){
 var grid=$('dmTgrid');
 var tbody=grid?grid.querySelector('tbody'):null;
 if(!tbody||tbody.children.length<=1)return;
 tbody.removeChild(tbody.lastChild);
}

function dmTableAddCol(){
 var data=dmGridData();
 if(!data.length){dmRestore([['','']]);return}
 if(data[0].length>=10){alert('Максимум 10 столбцов.');return}
 data.forEach(function(row){row.push('')});
 dmRestore(data);
}

function dmTableDelCol(){
 var data=dmGridData();
 if(!data.length||data[0].length<=1)return;
 data.forEach(function(row){row.pop()});
 dmRestore(data);
}

function dmTableApply(){
 var cap=$('dmTcap')?$('dmTcap').value:'';
 var hdr=$('dmThdr')?$('dmThdr').checked:true;
 var data=dmGridData();if(!data.length)return;
 var blocks=dayBlocks(st.day)||[];
 blocks.push({type:'table',caption:cap,header:hdr,rows:data});
 st.reports[st.day]={...st.reports[st.day],blocks};
 localStorage.setItem(KEY,JSON.stringify(st));
 dmDialogClose();
 renderDayMedia();
}

function dmDialogClose(){
 var o=document.querySelector('.dm-dialog-overlay');
 if(o)o.remove();
}

/* Авто-рендер: вызывается после полной загрузки страницы и всех скриптов. */
(function(){
 var el=document.getElementById('dayMedia');
 if(el)renderDayMedia();
})();
