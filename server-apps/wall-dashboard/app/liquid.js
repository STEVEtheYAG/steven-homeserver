/* Liquid glass dashboard components. Shared data stays local to this browser. */
const Liquid=(()=>{
let data,persist,weatherDaily=[],lastPhase='',editors={},quickName='Lights',vacuumState='Docked',inkSerial=0;
const btn=(name,ico,fn,cls='mod-button')=>{const b=el('button',cls);b.type='button';b.title=name;b.setAttribute('aria-label',name);if(ico)b.append(icon(ico,19));if(!cls.split(' ').includes('mod-icon'))b.append(el('span',null,name));b.onclick=fn;return b;};
const input=(type,label,value='')=>{const x=el('input');x.type=type;x.value=value;x.setAttribute('aria-label',label);return x;};
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function initData(d,save){data=d;persist=save;data.shared.mealWeeks??={};data.shared.instance??={};data.shared.ink??={};}
function setupHeader(header){
 const identity=header.querySelector('.hub-identity'),date=$('today-day');date.className='liquid-date';date.replaceChildren(el('span','date-weekday'),el('strong','date-num'),el('span','date-month'));
 const clock=header.querySelector('.hub-time'),dateTime=el('div','liquid-identity');dateTime.append(identity,clock);
 const w=$('wx');w.classList.add('liquid-weather-current');const orb=el('div','sky-orb');orb.id='sky-orb';orb.append(el('div','orb-glow'),el('div','orb-body'),el('div','orb-cloud'),el('div','orb-rain'));w.prepend(orb);
 const weather=el('div','liquid-weather');weather.append(w,el('div','liquid-forecast'));const pageHeading=el('div','liquid-page-heading'),status=el('div','liquid-header-status');status.append(dateTime,weather);header.replaceChildren(pageHeading,status);
 const df=header.querySelector('.liquid-forecast');df.id='liquid-forecast';
 // The legacy header countdown element remains until the modular initializer parks it.
}
function clock(n){
 const date=$('today-day');if(!date?.querySelector('.date-num'))return;
 date.querySelector('.date-weekday').textContent=n.toLocaleDateString('en-AU',{weekday:'short'}).toUpperCase();
 date.querySelector('.date-num').textContent=n.getDate();date.querySelector('.date-month').textContent=n.toLocaleDateString('en-AU',{month:'short'}).toUpperCase();
 const orb=$('sky-orb');if(!orb)return;
 const d=weatherDaily[0],t=n.getTime(),rise=d?.sunrise?new Date(d.sunrise).getTime():+atTime(n,'06:00'),set=d?.sunset?new Date(d.sunset).getTime():+atTime(n,'20:00');
 const phase=t<rise-35*60000||t>set+35*60000?'night':t<rise+40*60000?'sunrise':t>set?'dusk':t>set-50*60000?'sunset':n.getHours()<12?'morning':'afternoon';
 if(phase!==lastPhase){orb.dataset.phase=phase;document.body.dataset.skyPhase=phase;lastPhase=phase;}
}
function updateWeather(w,d){
 const f=$('liquid-forecast');if(!f)return;
 weatherDaily=(d.time||[]).map((day,i)=>({day,hi:d.temperature_2m_max[i],lo:d.temperature_2m_min[i],ico:wxIcon(d.weather_code?.[i]??0),sunrise:d.sunrise?.[i],sunset:d.sunset?.[i]}));
 f.replaceChildren();for(const day of weatherDaily.slice(0,7)){const c=el('div','forecast-day');const name=new Date(day.day+'T12:00:00').toLocaleDateString('en-AU',{weekday:'short'});const hi=el('b',null,Math.round(day.hi)+'°'),lo=el('span',null,Math.round(day.lo)+'°');c.append(el('span','forecast-label',name),icon(day.ico,23),hi,lo);f.append(c);}
 const orb=$('sky-orb');orb.dataset.weather=w.ico.includes('rain')||w.ico==='cloud-lightning'?'rain':w.ico.includes('cloud')?'cloud':'clear';clock(now());
}
function offlineWeather(){const f=$('liquid-forecast');if(f&&!f.children.length)f.append(el('span','muted','7-day forecast unavailable'));}
function theme(t){
 const root=document.documentElement.style;root.setProperty('--liquid-highlight',(t.highlight??50)/100);root.setProperty('--liquid-shadow',(t.shadow??35)/100);root.setProperty('--liquid-motion',(t.motion??100)/100);
 document.body.classList.toggle('reduce-motion',(t.motion??100)===0);
 const photo=typeof t.photo==='string'&&/^data:image\/(jpeg|png|webp);base64,/.test(t.photo)?t.photo:'';
 root.setProperty('--wall-photo',photo?'url("'+photo+'")':'none');document.body.classList.toggle('has-wall-photo',!!photo);
}
function renderAgenda(){
 const n=now(),list=$('today-hours');if(!list)return;list.className='liquid-agenda-list';list.replaceChildren();$('today-allday').hidden=true;$('next-banner').hidden=true;
 const events=eventsOn(n).filter(e=>!e.private&&e.cat!=='baby').sort((a,b)=>(b.allDay||0)-(a.allDay||0)||a.start-b.start);
 const next=events.find(e=>!e.allDay&&e.start>n),active=events.filter(e=>!e.allDay&&e.start<=n&&e.end>n);
 for(const e of events){const past=!e.allDay&&e.end<=n,isNow=active.includes(e),row=el('button','liquid-agenda-row'+(past?' past':'')+(isNow?' now':e===next?' next':''));row.type='button';const time=el('span','agenda-time',e.allDay?'All day':fmtTime(e.start)),content=el('span','agenda-event');content.append(el('b',null,e.title));if(!e.allDay)content.append(el('small',null,(isNow?'Now · ':e===next?'Next · ':'')+'Until '+fmtTime(e.end)));const marker=catIcon(e.cat,18);row.append(time,marker,content);row.addEventListener('click',()=>openForm({event:e}));list.append(row);}
 if(!events.length)list.append(el('p','widget-empty','Nothing scheduled today.'));
}
function inkPad(initial,onChange,opts={}){
 const wrap=el('div','ink-pad'),canvas=el('canvas','ink-canvas');canvas.setAttribute('aria-label',opts.label||'Draw or write using a finger or stylus');canvas.setAttribute('role','img');
 const strokes=initial;let current=null,pen=opts.colour||'#f7f3e9',eraser=false;
 const draw=()=>{const box=canvas.getBoundingClientRect();if(box.width<1||box.height<1)return;const scale=Math.min(devicePixelRatio||1,2),w=Math.round(box.width*scale),h=Math.round(box.height*scale);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);ctx.lineCap='round';ctx.lineJoin='round';for(const st of strokes){if(!st.points?.length)continue;ctx.globalCompositeOperation=st.erase?'destination-out':'source-over';ctx.strokeStyle=st.color;ctx.fillStyle=st.color;ctx.lineWidth=(st.erase?18:3)*scale;ctx.beginPath();const [x,y]=st.points[0];ctx.moveTo(x*w,y*h);for(const [a,b] of st.points.slice(1))ctx.lineTo(a*w,b*h);if(st.points.length===1){ctx.arc(x*w,y*h,1.8*scale,0,Math.PI*2);ctx.fill();}else ctx.stroke();}ctx.globalCompositeOperation='source-over';};
 const point=e=>{const r=canvas.getBoundingClientRect();return[Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];};
 canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);current={color:pen,erase:eraser,points:[point(e)]};strokes.push(current);draw();});
 canvas.addEventListener('pointermove',e=>{if(!current)return;current.points.push(point(e));draw();});
 const end=()=>{if(current){current=null;onChange(strokes);}};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
 const tools=el('div','ink-tools');const color=input('color','Ink colour',pen);color.oninput=()=>{pen=color.value;eraser=false;};tools.append(color,btn('Pen','pencil',()=>{eraser=false;}),btn('Eraser','x',()=>{eraser=true;}),btn('Undo','arrow-left-right',()=>{strokes.pop();draw();onChange(strokes);}));
 let confirm=false;const clear=btn('Clear','trash-2',()=>{if(!confirm){confirm=true;clear.querySelector('span').textContent='Confirm clear';setTimeout(()=>{confirm=false;clear.querySelector('span').textContent='Clear';},3500);return;}strokes.splice(0);confirm=false;clear.querySelector('span').textContent='Clear';draw();onChange(strokes);});tools.append(clear);
 wrap.append(canvas,tools);new ResizeObserver(draw).observe(canvas);requestAnimationFrame(draw);wrap.draw=draw;return wrap;
}
function inkThumb(strokes){const c=el('canvas','ink-thumb');c.width=210;c.height=64;const ctx=c.getContext('2d');ctx.lineCap='round';ctx.lineJoin='round';for(const st of strokes||[]){if(!st.points?.length)continue;ctx.globalCompositeOperation=st.erase?'destination-out':'source-over';ctx.strokeStyle=st.color;ctx.lineWidth=st.erase?11:2;ctx.beginPath();st.points.forEach(([x,y],i)=>i?ctx.lineTo(x*210,y*64):ctx.moveTo(x*210,y*64));ctx.stroke();}return c;}
function setupInline(nodes){
 const types={chores:['open-chores','hub-chores','Add chore'],todos:['open-todo','hub-todos','Add task'],reminders:['open-rem','hub-reminders','Add reminder']};
 for(const [kind,[bid,lid,label]] of Object.entries(types)){
  const old=$(bid),b=btn(label,'plus',()=>editItem(kind,null),'mod-icon widget-add');old.replaceWith(b);const host=el('div','inline-editor');host.hidden=true;$(lid).after(host);editors[kind]={host,list:$(lid),label};
 }
}
function editItem(kind,item){
 const e=editors[kind],host=e.host;host.hidden=false;host.replaceChildren();const form=el('form','inline-form'),text=input('text',e.label,item?.t||'');text.placeholder=kind==='chores'?'New chore…':kind==='todos'?'New task…':'Reminder…';text.maxLength=100;
 const ink=JSON.parse(JSON.stringify(item?.ink||[]));const row=el('div','inline-row');const write=btn('Handwrite','pencil',()=>{if(pad.hidden){pad.hidden=false;requestAnimationFrame(()=>pad.draw());}else pad.hidden=true;},'mod-icon');const submit=btn('Save','check',()=>{},'mod-icon');submit.type='submit';row.append(text,write,submit,btn('Cancel','x',()=>{host.hidden=true;host.replaceChildren();},'mod-icon'));form.append(row);
 let date,time;if(kind==='reminders'){const when=item?.when||now();date=input('date','Reminder date',dateKey(when));time=input('time','Reminder time',hhmm(when));date.required=true;time.required=true;const times=el('div','inline-time');times.append(date,time);form.append(times);}
 const pad=inkPad(ink,()=>{},{label:'Handwrite '+e.label.toLowerCase()});pad.hidden=!ink.length;form.append(pad);
 const help=el('small','ink-help','Ink is saved with the item. Automatic handwriting recognition is not connected yet; type or use your device handwriting keyboard for recognised text.');pad.append(help);
 form.onsubmit=ev=>{ev.preventDefault();const t=text.value.trim()||(ink.length?'Handwritten '+(kind==='reminders'?'reminder':kind==='chores'?'chore':'task'):'');if(!t){text.focus();return;}const obj={t,ink:ink.length?ink:undefined};if(kind==='reminders')obj.when=new Date(date.value+'T'+time.value);if(kind==='reminders'&&!Number.isFinite(obj.when.getTime()))return;if(item){Object.assign(item,obj);Store.changed();}else Store.add(kind,obj);host.hidden=true;host.replaceChildren();renderDock();};
 host.append(form);text.focus();
}
function renderLists(){
 if(!editors.chores)return;const d=D(),dueChores=d.chores.filter(choreForToday),finished=dueChores.filter(choreDone).length;const pct=dueChores.length?Math.round(finished/dueChores.length*100):0;
 $('chore-progress-label').textContent=finished+' of '+dueChores.length+' done';$('chore-progress').setAttribute('aria-valuenow',String(pct));$('chore-progress-fill').style.width=pct+'%';
 $('todo-count').textContent=d.todos.filter(t=>!t.done).length;$('todo-count').hidden=!d.todos.some(t=>!t.done);
 const due=d.reminders.filter(r=>!r.done&&r.when<=now()).length;$('rem-badge').hidden=!due;$('rem-badge').textContent=due;
 for(const kind of ['chores','todos','reminders']){
 const list=editors[kind].list;list.replaceChildren();const rows=[...(kind==='chores'?dueChores:d[kind])].sort(kind==='reminders'?(a,b)=>a.when-b.when:(a,b)=>Number(kind==='chores'?choreDone(a):!!a.done)-Number(kind==='chores'?choreDone(b):!!b.done));
 for(const item of rows){const done=kind==='chores'?choreDone(item):!!item.done;const row=el('div','inline-item'+(done?' done':''));
 const tick=btn(done?'Mark incomplete':'Complete','check',()=>{if(kind==='chores')item.doneOn=done?null:dateKey(now());else item.done=!done;Store.changed();renderDock();},'mod-icon inline-check');tick.classList.toggle('checked',done);tick.setAttribute('aria-pressed',String(done));const name=el('button','inline-item-name');name.type='button';const content=el('b',null,item.t);name.append(content);if(kind==='reminders')name.append(el('small',item.when<now()&&!done?'overdue':'',fmtLong(item.when)+' · '+fmtTime(item.when)));if(item.ink?.length)name.append(inkThumb(item.ink));name.onclick=()=>editItem(kind,item);
 const del=btn('Delete '+item.t,'x',()=>{const removed=Store.remove(kind,item.id);renderDock();toast('Item removed',()=>{if(removed)Store.restore(kind,removed);renderDock();});},'mod-icon inline-delete');row.append(tick,name,del);list.append(row);}
 if(!rows.length)list.append(el('p','widget-empty',kind==='reminders'?'No reminders yet.':kind==='chores'?'No chores yet.':'No tasks yet.'));
 }
 updateLightStatus();
}

function countdown(w){
 w.config??={name:'New countdown',target:'',format:'days'};const b=el('div','countdown-face'),name=el('b','countdown-name'),v=el('strong','countdown-number'),unit=el('small','countdown-unit'),edit=btn('Edit countdown','pencil',()=>editCountdown(w,b.closest('.modular-widget')),'mod-icon countdown-edit');
 b.append(name,v,unit,edit);b.update=()=>{name.textContent=w.config.name||'Countdown';if(!w.config.target){v.textContent='—';unit.textContent='Set a date';return;}const target=new Date(w.config.target);if(!Number.isFinite(+target)){v.textContent='—';unit.textContent='Set a date';return;}const diff=+target-Date.now();if(diff<=0){v.textContent='0';unit.textContent='Reached';return;}if(w.config.format==='hours'){v.textContent=Math.ceil(diff/3600000);unit.textContent='hours';}else if(w.config.format==='minutes'){v.textContent=Math.ceil(diff/60000);unit.textContent='minutes';}else{v.textContent=Math.ceil(diff/86400000);unit.textContent=v.textContent==='1'?'day':'days';}};b.update();return b;
}
function editCountdown(w,n){const b=n?.querySelector('.countdown-face');if(!b)return;if(n.querySelector('.countdown-form'))return;const f=el('form','countdown-form'),name=input('text','Countdown name',w.config.name),date=input('datetime-local','Countdown date and time',w.config.target),sel=el('select');name.placeholder='Countdown name';name.required=true;date.required=true;sel.setAttribute('aria-label','Countdown format');['days','hours','minutes'].forEach(x=>{const o=el('option',null,x);o.value=x;sel.append(o);});sel.value=w.config.format;const row=el('div','inline-row'),save=btn('Save','check',()=>{},'mod-icon');save.type='submit';row.append(sel,save,btn('Cancel','x',()=>{f.remove();b.hidden=false;},'mod-icon'));f.append(name,date,row);b.hidden=true;n.append(f);f.onsubmit=e=>{e.preventDefault();w.config={name:name.value.trim(),target:date.value,format:sel.value};persist();f.remove();b.hidden=false;b.update();};name.focus();}
function board(w){const info=data.shared.instance[w.id]??={strokes:[]};info.strokes??=[];return inkPad(info.strokes,()=>persist(),{label:'Whiteboard drawing surface'});}
function photoFile(file,onDone){if(!file||!file.type.startsWith('image/'))return;const reader=new FileReader();reader.onload=()=>{const im=new Image();im.onload=()=>{const max=1100,scale=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));c.getContext('2d').drawImage(im,0,0,c.width,c.height);onDone(c.toDataURL('image/jpeg',.77));};im.onerror=()=>toast('This image could not be opened.',null);im.src=reader.result;};reader.readAsDataURL(file);}
function photo(w){const info=data.shared.instance[w.id]??={},b=el('div','photo-widget'),img=el('img'),choose=el('label','mod-button photo-upload'),file=input('file','Choose photo');file.accept='image/*';choose.append(icon('plus',19),el('span',null,'Choose photo'),file);img.alt='Your photo';const update=()=>{img.hidden=!info.photo;if(info.photo)img.src=info.photo;choose.classList.toggle('has-photo',!!info.photo);};file.onchange=()=>photoFile(file.files[0],src=>{info.photo=src;persist();update();});b.append(img,choose);update();return b;}
function backgroundPicker(t,change){const b=el('div','background-picker'),label=el('label','mod-button photo-upload'),f=input('file','Choose background photo');f.accept='image/*';label.append(icon('plus',19),el('span',null,'Background picture'),f);f.onchange=()=>photoFile(f.files[0],src=>{t.photo=src;change();});b.append(label,btn('Remove picture','x',()=>{delete t.photo;change();}));return b;}
const meals=['Breakfast','Morning tea','Lunch','Afternoon tea','Dinner','Dessert'],people=[['S','Steven','#86b7fa'],['T','Tamara','#87d7ad'],['I','Ivy','#cea5f4']];
function weekStart(date){const d=startOf(date);return addDays(d,-(d.getDay()+6)%7);}
function mealPlanner(){
 const wrap=el('div','meal-planner'),bar=el('div','mealbar'),grid=el('div','meal-grid'),editor=el('div','meal-editor'),status=el('span','meal-week-label');let week=weekStart(now()),filter='All',mode='plan',selected=null;editor.hidden=true;
 const weekData=()=>data.shared.mealWeeks[dateKey(week)]??={};
 const go=d=>{week=addDays(week,d*7);selected=null;editor.hidden=true;render();};
 const selectors=el('div','meal-selectors');
 for(const [key,text,color] of [['All','All',null],...people]){const b=btn(text,null,()=>{filter=key;render();});b.dataset.profile=key;if(color)b.style.setProperty('--person-color',color);selectors.append(b);}
 const modes=el('div','meal-selectors meal-mode');for(const [key,text] of [['plan','Plan'],['eaten','Track']]){const b=btn(text,null,()=>{mode=key;render();});b.dataset.mode=key;modes.append(b);}
 const makeGrocery=()=>{const ingredients=[];for(const entry of Object.values(weekData()))for(const meal of Object.values(entry||{})){if(!meal?.planned||meal.skipped)continue;for(const x of meal.ingredients||[])if(x.trim())ingredients.push(x.trim());}
 const known=new Set(data.shared.groceries.map(x=>x.t.trim().toLowerCase()));const pantry=new Set((data.shared.notes.pantry||'').split(/[\n,]/).map(x=>x.trim().toLowerCase()).filter(Boolean));let n=0;for(const t of ingredients){const k=t.toLowerCase();if(known.has(k)||pantry.has(k))continue;data.shared.groceries.push({id:id(),t,done:false});known.add(k);n++;}persist();document.dispatchEvent(new CustomEvent('liquid-groceries-changed'));toast(n?n+' ingredient'+(n===1?'':'s')+' added to groceries':'No new ingredients to add.',null);};
 bar.append(btn('Previous week','chevron-left',()=>go(-1),'mod-icon'),status,btn('Next week','chevron-right',()=>go(1),'mod-icon'),selectors,modes,btn('Add ingredients to groceries','shopping-cart',makeGrocery));wrap.append(bar,grid,editor);
 function openCell(day,meal){selected={day,meal};editor.hidden=false;editor.replaceChildren();const d=weekData(),slot=d[day]??={},m=slot[meal]??={planned:'',eaten:'',profiles:['All'],ingredients:[],skipped:false};const f=el('form','meal-form');
 const head=el('b',null,new Date(day+'T12:00').toLocaleDateString('en-AU',{weekday:'long'})+' · '+meal),plan=input('text','Planned meal',m.planned||''),actual=input('text','Eaten meal',m.eaten||''),ingredients=input('text','Ingredients, comma separated',(m.ingredients||[]).join(', '));plan.placeholder='Planned meal';actual.placeholder='What was eaten';ingredients.placeholder='Ingredients (comma-separated)';
 const profiles=el('div','meal-selectors');let chosen=new Set(m.profiles?.length?m.profiles:['All']);for(const [key,text,color] of [['All','All',null],...people]){const b=btn(text,null,()=>{if(key==='All'){chosen=new Set(['All']);}else{chosen.delete('All');if(chosen.has(key))chosen.delete(key);else chosen.add(key);if(!chosen.size)chosen.add('All');}profileState();});b.dataset.profile=key;if(color)b.style.setProperty('--person-color',color);profiles.append(b);}function profileState(){for(const b of profiles.children){b.classList.toggle('selected',chosen.has(b.dataset.profile));b.setAttribute('aria-pressed',String(chosen.has(b.dataset.profile)));}}profileState();
 const skip=el('label','meal-skip'),cb=input('checkbox','Skipped');cb.checked=!!m.skipped;skip.append(cb,el('span',null,'Skipped'));const save=btn('Save meal','check',()=>{},'pill-btn primary');save.type='submit';const actions=el('div','meal-edit-actions');actions.append(profiles,skip,save,btn('Cancel','x',()=>{selected=null;editor.hidden=true;}),btn('Clear meal','trash-2',()=>{delete slot[meal];persist();editor.hidden=true;selected=null;render();}));
 f.append(head,plan,actual,ingredients,actions);editor.append(f);f.onsubmit=e=>{e.preventDefault();slot[meal]={planned:plan.value.trim(),eaten:actual.value.trim(),ingredients:ingredients.value.split(',').map(x=>x.trim()).filter(Boolean),profiles:[...chosen],skipped:cb.checked};persist();editor.hidden=true;selected=null;render();};(mode==='plan'?plan:actual).focus();
 }
 function render(){status.textContent=week.toLocaleDateString('en-AU',{day:'numeric',month:'short'})+' – '+addDays(week,6).toLocaleDateString('en-AU',{day:'numeric',month:'short'});for(const b of selectors.children)b.classList.toggle('selected',filter===b.dataset.profile);for(const b of modes.children)b.classList.toggle('selected',mode===b.dataset.mode);grid.replaceChildren();const d=weekData();for(let i=0;i<7;i++){const date=addDays(week,i),key=dateKey(date),col=el('div','meal-col');const h=el('div','meal-col-head');h.append(el('b',null,date.toLocaleDateString('en-AU',{weekday:'long'})),el('small',null,date.toLocaleDateString('en-AU',{day:'numeric',month:'short'})));col.append(h);for(const label of meals){const m=d[key]?.[label],visible=m&&(filter==='All'||m.profiles?.includes('All')||m.profiles?.includes(filter));const cell=el('button','meal-cell');cell.type='button';cell.setAttribute('aria-label',date.toLocaleDateString('en-AU',{weekday:'long'})+' '+label);cell.append(el('small','meal-slot-name',label));const value=visible?(mode==='eaten'?m.eaten||m.planned:m.planned||m.eaten):'';cell.append(el('span','meal-value',visible&&m.skipped?'Skipped':value||'+'));if(visible&&m.profiles?.length){const badges=el('div','meal-badges');for(const profile of m.profiles){const badge=el('span',null,profile);badge.style.setProperty('--person-color',people.find(p=>p[0]===profile)?.[2]||'#e7c789');badges.append(badge);}if(m.eaten)badges.append(el('span','meal-eaten','✓'));cell.append(badges);}cell.onclick=()=>openCell(key,label);col.append(cell);}grid.append(col);}}
 render();return wrap;
}
function special(type,w){if(type==='countdown')return countdown(w);if(type==='whiteboard')return board(w);if(type==='photo')return photo(w);if(type==='meals')return mealPlanner();}
function refreshSpecial(){requestAnimationFrame(()=>{document.querySelectorAll('.ink-pad').forEach(x=>x.draw?.());tick();});}
function tick(){document.querySelectorAll('.countdown-face').forEach(x=>x.update?.());}
function preview(type,d){
 const box=el('div','widget-preview preview-'+type);const top=el('div','preview-title');top.append(icon(d[1],17),el('b',null,d[0]));box.append(top);
 const rows=(texts,check=false)=>{for(const t of texts){const r=el('div','preview-row');if(check)r.append(el('i','preview-check'));r.append(el('span',null,t));box.append(r);}};
 if(type==='agenda')rows(['9:00 am   Coffee','12:30 pm   Lunch','5:30 pm   Dinner']);
 else if(type==='chores')rows(['Vacuum downstairs','Walk Millie','Wipe benches'],true);
 else if(type==='todo'||type==='millie')rows(['Plan the week','Pick up supplies','Book appointment'],true);
 else if(type==='reminders'||type==='petEvents'||type==='bills')rows(['Today · 4:00 pm','Tomorrow · 9:30 am','Friday · All day']);
 else if(type==='groceries')rows(['Eggs','Apples','Pasta'],true);
 else if(type==='countdown'){box.append(el('strong','preview-number','12'),el('small',null,'days until your date'));}
 else if(type==='whiteboard'){const label=el('span','preview-handwriting','Remember to water the plants!');box.append(label);}
 else if(type==='photo'){box.append(el('div','preview-photo'));}
 else if(type==='meals'){const g=el('div','preview-meals');for(const day of ['M','T','W','T','F','S','S']){const col=el('div');col.append(el('b',null,day));for(let j=0;j<3;j++)col.append(el('i'));g.append(col);}box.append(g);}
 else if(type==='controls'){const g=el('div','preview-controls');for(const i of ['lightbulb','bot','cctv','zap'])g.append(icon(i,21));box.append(g);}
 else if(type==='timer')box.append(el('strong','preview-number','05:00'),el('small',null,'Start timer'));
 else if(['notes','pantry'].includes(type))rows(['Write a note…','________________','________________']);
 else {box.append(icon(d[1],35),el('small',null,d[6]?'Connect to Home Assistant':'Open website'));}
 return box;
}
function quick(name){
 closeAll();quickName=name||'Lights';homeOpen='Quick controls';$('home-title').textContent='Quick controls';const pop=$('home');pop.classList.add('liquid-quick');pop.style.left='';pop.style.top='';pop.hidden=false;$('scrim').hidden=false;renderQuick();
}
function renderQuick(){
 const body=$('home-body'),tabs=el('div','quick-drawer-tabs'),pane=el('section','quick-drawer-content');
 for(const [name,label,ico] of [['Lights','Lights','lightbulb'],['Robo vac','Vacuum','bot'],['Climate','Climate','sun'],['Appliances','Appliances','house'],['Cameras','Cameras','cctv'],['Energy','Energy','zap'],['Internet','Internet','wifi'],['Server','Server','briefcase']]){
 const b=btn(label,ico,()=>{quickName=name;renderQuick();});b.classList.toggle('selected',quickName===name);tabs.append(b);}
 const title=el('h3',null,quickName==='Robo vac'?'Robot vacuum':quickName);pane.append(title);
 if(quickName==='Lights'&&Store.demo){const lights=el('div');pane.append(lights);renderDemoLights(lights);}
 else if(quickName==='Robo vac'&&Store.demo){pane.append(el('p','ha-notice','Simulation · Home Assistant not connected'),el('strong','vacuum-state',vacuumState));const row=el('div','mod-action-row');for(const [label,state,ico] of [['Start','Cleaning','play'],['Pause','Paused','clock'],['Return to dock','Docked','house']])row.append(btn(label,ico,()=>{vacuumState=state;renderQuick();}));pane.append(row);}
 else {pane.append(el('p','muted','Not connected to Home Assistant.'),el('p','muted','Connect this device before sending commands.'));}
 body.replaceChildren(tabs,pane);
}
return{initData,setupHeader,clock,updateWeather,offlineWeather,theme,renderAgenda,setupInline,renderLists,special,refreshSpecial,tick,preview,editCountdown,backgroundPicker,quick};
})();
