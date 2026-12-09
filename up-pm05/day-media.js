// day-media.js — приложения к дневнику УП.ПМ.05: скриншоты и редактируемые таблицы.
// Хранятся в st.reports[day].blocks в порядке добавления:
//   {type:'image',src,width,caption} или {type:'table',caption,header,rows}
// Подключается ПОСЛЕ student.js и forms-v2.js: использует $, esc, st, KEY, renderDays.

function dayBlocks(i){const b=(st.reports[i]||{}).blocks;return Array.isArray(b)?b:[]}

/* Сохранение блоков без потери текстовых полей отчёта. */
function dmPersist(blocks){
 st.reports[st.day]={...(st.reports[st.day]||{}),blocks};
 localStorage.setItem(KEY,JSON.stringify(st));
}

/* ========== Рендер в дневнике ========== */
function renderDayMedia(){
 const box=$('dayMedia');if(!box)return;
 const blocks=dayBlocks(st.day);
 let html='<h3>Приложения к дню: скриншоты и таблицы</h3>';
 if(!blocks.length){
  html+='<p class="muted">Приложения не добавлены. Скриншоты попадут в ежедневный отчёт, таблицы можно заполнять прямо здесь.</p>';
 }else{
  html+='<div class="dm-blocks">';
  blocks.forEach((b,i)=>{
   if(b.type==='image'&&b.src){
    html+='<div class="dm-block dm-block-image">'+
     '<button class="dm-del" onclick="dmDelete('+i+')" title="Удалить">✕</button>'+
     '<img src="'+b.src+'" alt="" style="width:'+(Number(b.width)||100)+'%">'+
     (b.caption?'<div class="dm-figcap">'+esc(b.caption)+'</div>':'')+
     '<div class="dm-range"><label>Ширина: <input type="range" min="30" max="100" value="'+(Number(b.width)||100)+'" oninput="dmImageWidth('+i+',this.value)"></label> <span>'+(Number(b.width)||100)+'%</span></div>'+
     '<label class="dm-cap-label">Подпись к рисунку: <input class="dm-cap-input" value="'+esc(b.caption||'')+'" placeholder="Рис. 1. Название скриншота" onchange="dmImageCaption('+i+',this.value)"></label>'+
     '</div>';
   }else if(b.type==='table'&&Array.isArray(b.rows)){
    const head=b.header?'<tr>'+(b.rows[0]||[]).map(c=>'<th>'+esc(c||'')+'</th>').join('')+'</tr>':'';
    const bodyRows=(b.header?b.rows.slice(1):b.rows).map(r=>'<tr>'+(r||[]).map(c=>'<td>'+esc(c||'')+'</td>').join('')+'</tr>').join('');
    html+='<div class="dm-block dm-block-table">'+
     '<button class="dm-del" onclick="dmDelete('+i+')" title="Удалить">✕</button>'+
     (b.caption?'<div class="dm-caption">'+esc(b.caption)+'</div>':'')+
     '<div class="dm-table-edit"><table><thead>'+head+'</thead><tbody>'+bodyRows+'</tbody></table></div>'+
     '<div class="toolbar">'+
     '<button class="alt" onclick="dmEditTable('+i+')">✏️ Редактировать таблицу</button>'+
     '<button class="alt" onclick="dmAddRow('+i+')">+ Строка</button>'+
     '<button class="alt" onclick="dmAddCol('+i+')">+ Столбец</button>'+
     '</div>'+
     '</div>';
   }
  });
  html+='</div>';
 }
 html+='<div class="toolbar">'+
  '<button onclick="dmOpenImage()">📷 Добавить скриншот</button>'+
  '<button onclick="dmOpenTable()">📊 Добавить таблицу</button>'+
  '</div>'+
  '<p class="muted" style="font-size:12px">Скриншот можно и вставить из буфера обмена сочетанием Ctrl+V, когда открыт нужный день.</p>';
 box.innerHTML=html;
}

/* ========== Правка и удаление ========== */
function dmDelete(i){
 const blocks=dayBlocks(st.day);if(!blocks[i])return;
 blocks.splice(i,1);dmPersist(blocks);renderDayMedia();
}
function dmImageWidth(i,w){
 const blocks=dayBlocks(st.day);if(!blocks[i])return;
 blocks[i].width=Number(w);dmPersist(blocks);renderDayMedia();
}
/* onchange, а не oninput: поле не перерисовывается на каждый символ. */
function dmImageCaption(i,v){
 const blocks=dayBlocks(st.day);if(!blocks[i])return;
 blocks[i].caption=String(v||'').trim();dmPersist(blocks);renderDayMedia();
}
function dmAddRow(i){
 const blocks=dayBlocks(st.day),b=blocks[i];if(!b||!Array.isArray(b.rows))return;
 b.rows.push(new Array(b.rows[0]?b.rows[0].length:1).fill(''));dmPersist(blocks);renderDayMedia();
}
function dmAddCol(i){
 const blocks=dayBlocks(st.day),b=blocks[i];if(!b||!Array.isArray(b.rows))return;
 if((b.rows[0]||[]).length>=10){alert('Максимум 10 столбцов.');return}
 b.rows.forEach(r=>r.push(''));dmPersist(blocks);renderDayMedia();
}

/* ========== Скриншот ========== */
function dmOpenImage(){
 const inp=document.createElement('input');
 inp.type='file';inp.accept='image/*';
 inp.onchange=function(){
  const f=inp.files[0];if(!f)return;
  const reader=new FileReader();
  reader.onload=function(e){
   let src=e.target.result;
   if(src.length>200000){
    const img=new Image();
    img.onload=function(){dmSaveBlock({type:'image',src:dmCompressSync(img,0.7),width:100})};
    img.onerror=function(){dmSaveBlock({type:'image',src:src,width:100})};
    img.src=src;
   }else{
    dmSaveBlock({type:'image',src:src,width:100});
   }
  };
  reader.readAsDataURL(f);
 };
 inp.click();
}

/* Сжатие через canvas: уменьшаем до 1200 px по большей стороне и сохраняем JPEG. */
function dmCompressSync(img,quality){
 const c=document.createElement('canvas'),ctx=c.getContext('2d'),MAX=1200;
 let w=img.width,h=img.height;
 if(w>MAX||h>MAX){
  if(w>h){h=Math.round(h*MAX/w);w=MAX}else{w=Math.round(w*MAX/h);h=MAX}
 }
 c.width=w;c.height=h;ctx.drawImage(img,0,0,w,h);
 return c.toDataURL('image/jpeg',quality);
}

/* Сохранение блока с проверкой квоты localStorage (~5 МБ). */
function dmSaveBlock(block){
 try{
  const blocks=dayBlocks(st.day);
  blocks.push(block);dmPersist(blocks);renderDayMedia();
 }catch(e){
  alert(e.name==='QuotaExceededError'
   ?'Хранилище браузера заполнено. Удалите лишние скриншоты (кнопка ✕) или сохраните резервную копию и очистите старые приложения.'
   :'Ошибка сохранения: '+e.message);
 }
}

/* ========== Таблица: создание и редактирование ========== */
let dmEditIndex=-1;
function dmOpenTable(){
 dmEditIndex=-1;
 dmDialog('Добавить таблицу',{caption:'',header:true,rows:dmEmptyGrid(3,3)});
}
function dmEditTable(i){
 const b=dayBlocks(st.day)[i];
 if(!b||!Array.isArray(b.rows))return;
 dmEditIndex=i;
 dmDialog('Редактировать таблицу',{caption:b.caption||'',header:b.header!==false,rows:b.rows.map(r=>r.slice())});
}
function dmEmptyGrid(rows,cols){
 const m=[];
 for(let r=0;r<rows;r++){m[r]=[];for(let c=0;c<cols;c++)m[r][c]=''}
 return m;
}
function dmDialog(title,data){
 const d=document.createElement('div');
 d.className='dm-dialog-overlay';
 d.innerHTML='<div class="dm-dialog">'+
  '<h3>'+esc(title)+'</h3>'+
  '<label>Название таблицы <input id="dmTcap" placeholder="Таблица 1. Название" value="'+esc(data.caption)+'"></label>'+
  '<label class="dm-inline"><input type="checkbox" id="dmThdr"'+(data.header?' checked':'')+'> Первая строка — заголовок</label>'+
  '<div class="toolbar">'+
  '<button onclick="dmTableAddRow()">+ Строка</button>'+
  '<button onclick="dmTableDelRow()">− Строка</button>'+
  '<button onclick="dmTableAddCol()">+ Столбец</button>'+
  '<button onclick="dmTableDelCol()">− Столбец</button>'+
  '</div>'+
  '<div id="dmTgrid"></div>'+
  '<div class="toolbar">'+
  '<button onclick="dmTableApply()">Сохранить таблицу</button>'+
  '<button class="alt" onclick="dmDialogClose()">Отмена</button>'+
  '</div>'+
  '</div>';
 document.body.appendChild(d);
 d.onclick=function(e){if(e.target===d)dmDialogClose()};
 dmRenderGrid(data.rows);
}

/* Сетка перерисовывается целиком по размеру матрицы, затем значения возвращаются
   в ячейки: иначе после добавления столбца data-c разъезжается между строками. */
function dmRenderGrid(rows){
 const host=$('dmTgrid');if(!host)return;
 const cols=Math.max(1,(rows[0]||[]).length);
 let html='<table class="dm-grid"><thead><tr>';
 for(let c=0;c<cols;c++)html+='<th>Кол. '+(c+1)+'</th>';
 html+='</tr></thead><tbody>';
 rows.forEach((row,r)=>{
  html+='<tr>';
  for(let c=0;c<cols;c++)html+='<td><input class="dm-cell" data-r="'+r+'" data-c="'+c+'" value="'+esc(row[c]||'')+'"></td>';
  html+='</tr>';
 });
 html+='</tbody></table>';
 host.innerHTML=html;
}
function dmGridData(){
 const grid=$('dmTgrid');if(!grid)return[];
 const cells=[...grid.querySelectorAll('.dm-cell')];
 if(!cells.length)return[];
 let maxR=-1,maxC=-1;
 cells.forEach(inp=>{maxR=Math.max(maxR,Number(inp.dataset.r));maxC=Math.max(maxC,Number(inp.dataset.c))});
 const m=dmEmptyGrid(maxR+1,maxC+1);
 cells.forEach(inp=>{m[Number(inp.dataset.r)][Number(inp.dataset.c)]=inp.value});
 return m;
}
function dmRestoreGrid(data){
 const host=$('dmTgrid');if(!host)return;
 const scroll=host.scrollLeft||0;
 dmRenderGrid(data);
 host.scrollLeft=scroll;
}
function dmTableAddRow(){const d=dmGridData();d.push(new Array(d[0]?d[0].length:1).fill(''));dmRestoreGrid(d)}
function dmTableDelRow(){const d=dmGridData();if(d.length<=1)return;d.pop();dmRestoreGrid(d)}
function dmTableAddCol(){
 const d=dmGridData();
 if(!d.length){dmRestoreGrid([['','']]);return}
 if(d[0].length>=10){alert('Максимум 10 столбцов.');return}
 d.forEach(r=>r.push(''));dmRestoreGrid(d);
}
function dmTableDelCol(){
 const d=dmGridData();
 if(!d.length||d[0].length<=1)return;
 d.forEach(r=>r.pop());dmRestoreGrid(d);
}
function dmTableApply(){
 const cap=($('dmTcap')?.value||'').trim();
 const header=$('dmThdr')?$('dmThdr').checked:true;
 const rows=dmGridData();
 if(!rows.length)return;
 const blocks=dayBlocks(st.day);
 if(dmEditIndex>=0&&blocks[dmEditIndex])blocks[dmEditIndex]={type:'table',caption:cap,header,rows};
 else blocks.push({type:'table',caption:cap,header,rows});
 dmPersist(blocks);
 dmDialogClose();dmEditIndex=-1;renderDayMedia();
}
function dmDialogClose(){
 const o=document.querySelector('.dm-dialog-overlay');
 if(o)o.remove();
}

/* ========== Вывод в печатные формы ========== */
function blocksToHtml(blocks){
 if(!Array.isArray(blocks)||!blocks.length)return '';
 const body=blocks.map(b=>{
  if(b.type==='image'&&b.src)return '<p class="day-block-image"><img src="'+b.src+'" alt="" style="width:'+(Number(b.width)||100)+'%;max-width:100%"></p>'+(b.caption?'<p class="day-block-caption">'+esc(b.caption)+'</p>':'');
  if(b.type==='table'&&Array.isArray(b.rows)&&b.rows.length){
   const head=b.header?'<tr>'+(b.rows[0]||[]).map(c=>'<th>'+esc(c||'')+'</th>').join('')+'</tr>':'';
   const bodyRows=(b.header?b.rows.slice(1):b.rows).map(r=>'<tr>'+(r||[]).map(c=>'<td>'+esc(c||'')+'</td>').join('')+'</tr>').join('');
   return (b.caption?'<p class="day-block-caption">'+esc(b.caption)+'</p>':'')+'<table><thead>'+head+'</thead><tbody>'+bodyRows+'</tbody></table>';
  }
  return '';
 }).join('');
 return body?'<h3>Приложения к отчёту за день</h3>'+body:'';
}

/* Вставка скриншота из буфера обмена (Ctrl+V): удобно для снимков экрана,
   скопированных в редакторе или инструментом «Ножницы». */
document.addEventListener('paste',function(e){
 if(!document.getElementById('dayMedia'))return;
 const items=Array.from((e.clipboardData||{}).items||[]);
 const img=items.find(it=>it.type&&it.type.indexOf('image/')===0);
 if(!img)return;
 const file=img.getAsFile();if(!file)return;
 e.preventDefault();
 const reader=new FileReader();
 reader.onload=function(ev){
  let src=ev.target.result;
  if(src.length>200000){
   const pic=new Image();
   pic.onload=function(){dmSaveBlock({type:'image',src:dmCompressSync(pic,0.7),width:100})};
   pic.onerror=function(){dmSaveBlock({type:'image',src:src,width:100})};
   pic.src=src;
  }else{
   dmSaveBlock({type:'image',src:src,width:100});
  }
 };
 reader.readAsDataURL(file);
});

/* Авто-рендер после загрузки всех скриптов. */
(function(){
 if(document.getElementById('dayMedia'))renderDayMedia();
})();
