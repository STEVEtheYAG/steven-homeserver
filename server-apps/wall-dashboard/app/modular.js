/* Modular page and widget state, independent from household Store. */
const Hub=(()=>{
const KEY='wallcal.hub.v2',C=12,R=8; const multi=t=>['countdown','whiteboard','photo'].includes(t); const nodeKey=w=>multi(w.type)?w.id:w.type;
const base={bgHue:220,bgSat:32,bgLight:9,widgetHue:215,widgetSat:25,widgetLight:17,opacity:88,accent:195,radius:18,gap:12,blur:14,highlight:28,shadow:30,motion:65};
const catalog={
weatherForecast:['Weather forecast','sun','Interactive local weather','Information',12,8],
premiumHero:['At a glance','calendar-days','Upcoming household plans','Household',8,4.5],
premiumDinner:['Dinner tonight','chef-hat','Tonight’s meal plan','Kitchen',4,3.5],

agenda:['Today’s agenda','calendar-days','Daily timeline','Household',5,6],
chores:['Chores today','list-todo','Daily checklist','Household',4,3],
reminders:['Reminders','bell','Upcoming reminders','Household',4,3],
todo:['To-do','check','Shared tasks','Household',4,3],
countdown:['Countdown','clock','One configurable countdown','Information',3,2],
whiteboard:['Whiteboard','pencil','Draw or handwrite a note','Household',5,4],
photo:['Photo','sun','Place your own photograph','Information',4,3],
controls:['Quick controls','house','Household shortcuts','Smart home',4,3],
lights:['Lights','lightbulb','Home Assistant controls','Smart home',4,3,'Lights'],
cameras:['Cameras','cctv','Camera connection','Smart home',4,3,'Cameras'],
vacuum:['Robot vacuum','bot','Vacuum connection','Smart home',4,3,'Robo vac'],
climate:['Climate','sun','Climate connection','Smart home',4,3,'Climate'],
energy:['Energy','zap','Energy monitoring','Smart home',4,3,'Energy'],
network:['Internet','wifi','Network connection','Smart home',4,3,'Internet'],
server:['Server overview','briefcase','Uptime, host and Docker health','Server',3,2.6],
serverCpu:['CPU','activity','Live CPU load and temperature','Server',3,2.6],
serverRam:['Memory','activity','RAM and swap usage','Server',3,2.6],
serverDisk:['Storage','hard-drive','System drive and Plex media volume','Server',4,2.6],
serverNet:['Network traffic','wifi','Live host download and upload','Server',3,2.6],
dockerStack:['Docker containers','layout-grid','Container health and resource usage','Server',8,5.4],
serverLinks:['Server applications','globe','Shortcuts to your local services','Server',4,2.8],
appliances:['Appliances','house','Appliance connection','Smart home',4,3,'Appliances'],
groceries:['Groceries','shopping-cart','Shared shopping checklist','Kitchen',4,3],
timer:['Cooking timer','clock','Countdown timer','Kitchen',4,3],
meals:['Weekly meal plan','chef-hat','Plan and track meals by person','Kitchen',12,7],
pantry:['Pantry','shopping-cart','Pantry notes','Kitchen',4,3],
millie:['Millie’s routine','paw-print','Shared puppy checklist','Household',4,3],
petEvents:['Millie’s dates','calendar-days','Upcoming pet dates','Household',4,3],
bills:['Bills','receipt','Upcoming bill dates','Household',4,3],
notes:['Notes','pencil','Household notes','Household',4,3],
youtube:['YouTube','play','Open YouTube','Media & web',4,3],
plex:['Plex','play','Configure a Plex link','Media & web',4,3],
web:['Web link','globe','Website shortcut','Media & web',4,3]
};
const templates=[
['Blank page','layout-grid',[]],['Smart Home','lightbulb',['lights','cameras','vacuum','energy','climate','appliances']],
['Kitchen','chef-hat',['meals','groceries','timer','pantry']],['Millie','paw-print',['millie','petEvents','reminders']],
['Entertainment','play',['plex','youtube','web']],['Household','house',['chores','todo','reminders','bills','notes']],
['Server & Infrastructure','briefcase',['server','serverCpu','serverRam','serverNet','serverDisk','dockerStack','serverLinks']],['Internet & Server','wifi',['serverNet','server','plex','web']],['Appliances','bot',['vacuum','appliances','energy']]
];
const extra={
'activity':'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
'hard-drive':'<rect x="3" y="7" width="18" height="13" rx="3"/><path d="m3 10 3-6h12l3 6M7 16h.01M11 16h.01"/>',
'layout-grid':'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
'play':'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 8 6 4-6 4z"/>',
'globe':'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>',
'pin':'<path d="m16 3 5 5-4 1-2 5-5 2-4-4 2-5 5-2zM10 14l-7 7"/>',
'move':'<path d="m8 5 4-4 4 4M12 1v22m-4-4 4 4 4-4M5 8l-4 4 4 4M1 12h22m-4-4 4 4-4 4"/>',
'resize':'<path d="M7 21h14V7M21 21 9 9M12 21h9v-9"/>',
'external':'<path d="M13 5h6v6M19 5l-9 9M19 14v5H5V5h5"/>',
'palette':'<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4c-1-1 0-2 1-2h2a4 4 0 0 0 4-4c0-4-4-8-9-8Z"/><circle cx="7.5" cy="10" r="1"/><circle cx="11" cy="7" r="1"/><circle cx="16" cy="8" r="1"/>'
};
const icons=['layout-grid','house','lightbulb','chef-hat','paw-print','play','wifi','bot','calendar-days','shopping-cart','zap','cctv','globe','briefcase','receipt','heart-pulse','list-todo','sun'];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const item=(type,x,y,w,h)=>({id:uid(),type,x,y,w,h,pinned:false});
const countdownDefault=(name,month,day)=>{const n=new Date(),d=new Date(n.getFullYear(),month-1,day);if(d<n)d.setFullYear(d.getFullYear()+1);return {name,target:dateKey(d)+'T00:00',format:'days'};};
const countdownItem=(x,y,w,h,name,month,day)=>({...item('countdown',x,y,w,h),config:countdownDefault(name,month,day)});
const starter=()=>[item('agenda',0,0,4.3,8),item('chores',4.3,0,3.7,3.5),item('reminders',8,0,4,3.5),item('todo',4.3,3.5,3.7,4.5),countdownItem(8,3.5,2,1.7,'Christmas',12,25),countdownItem(10,3.5,2,1.7,'New Year',1,1),item('controls',8,5.2,4,2.8)];
const serverLayout=()=>[item('server',0,0,3,2.5),item('serverCpu',3,0,3,2.5),item('serverRam',6,0,3,2.5),item('serverNet',9,0,3,2.5),item('serverDisk',0,2.5,4,2.5),item('dockerStack',4,2.5,8,5.5),item('serverLinks',0,5,4,3)];

function applyPremiumDefaults(){
 if(data.premiumPrefillV1)return;

 data.premiumBefore={
   theme:Object.fromEntries(
     Object.keys(base).map(k=>[k,data.theme[k]])
   ),
   created:[],
   filled:[]
 };

 Object.assign(data.theme,base);

 const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
 const make=rows=>rows.map(r=>item(...r));

 const plans=[
  ['Tasks','list-todo',['To do','To-do'],[
   ['todo',0,0,5,4],
   ['chores',5,0,4,4],
   ['reminders',9,0,3,4],
   ['whiteboard',0,4,7,4],
   ['notes',7,4,5,4]
  ]],
  ['Cooking','chef-hat',['Kitchen','Meals'],[
   ['meals',0,0,12,7],
   ['groceries',0,7,5,4],
   ['pantry',5,7,4,4],
   ['timer',9,7,3,4]
  ]],
  ['Smart Home','lightbulb',[],[
   ['lights',0,0,4,3.5],
   ['climate',4,0,4,3.5],
   ['vacuum',8,0,4,3.5],
   ['cameras',0,3.5,4,4.5],
   ['energy',4,3.5,4,4.5],
   ['appliances',8,3.5,4,4.5]
  ]],
  ['Household','house',[],[
   ['bills',0,0,4,4],
   ['network',4,0,4,4],
   ['appliances',8,0,4,4],
   ['energy',0,4,4,4],
   ['notes',4,4,4,4],
   ['reminders',8,4,4,4]
  ]],
  ['Millie','paw-print',[],[
   ['millie',0,0,6,5],
   ['petEvents',6,0,6,5],
   ['reminders',0,5,6,3],
   ['notes',6,5,6,3]
  ]],
  ['Entertainment','play',['Media'],[
   ['plex',0,0,6,4],
   ['youtube',6,0,6,4],
   ['web',0,4,12,4]
  ]]
 ];

 for(const [name,ico,aliases,layout] of plans){
   const names=[name,...aliases].map(norm);
   const matches=data.pages.filter(
     p=>names.includes(norm(p.name))
   );

   if(!matches.length){
     const p={id:uid(),name,ico,widgets:make(layout)};
     data.pages.push(p);
     data.premiumBefore.created.push(p.id);
   }else{
     for(const p of matches){
       if(!p.widgets.length){
         p.widgets=make(layout);
         data.premiumBefore.filled.push(p.id);
       }
     }
   }
 }

 const individual={
   lights:'lights',
   cameras:'cameras',
   robovac:'vacuum',
   vacuum:'vacuum',
   internet:'network',
   grocerylist:'groceries',
   groceries:'groceries',
   appliances:'appliances',
   energy:'energy',
   climate:'climate'
 };

 for(const p of data.pages){
   const type=individual[norm(p.name)];
   if(!p.widgets.length && type){
     p.widgets=[item(type,0,0,12,8)];
     data.premiumBefore.filled.push(p.id);
   }
 }

 const home=data.pages.find(p=>p.id==='home');
 if(home && !home.widgets.length){
   home.widgets=starter();
   data.premiumBefore.filled.push(home.id);
 }

 data.premiumPrefillV1=true;
}



function premiumHomeLayout(previous=[]){
 const rest=previous.slice();
 const take=(type,x,y,w,h)=>{
  const i=rest.findIndex(z=>z.type===type);
  const old=i<0?item(type,x,y,w,h):rest.splice(i,1)[0];
  return {...old,x,y,w,h};
 };
 const result=[
  take('premiumHero',0,0,7.7,4.5),
  take('agenda',7.7,0,4.3,4.5),
  take('premiumDinner',0,4.5,4.1,3.5),
  take('controls',4.1,4.5,4.4,3.5),
  take('todo',8.5,4.5,3.5,3.5)
 ];
 let x=0,y=8,row=0;
 for(const old of rest){
  const w=Math.min(12,Math.max(2.5,old.w||4));
  const h=Math.max(2,old.h||3);
  if(x+w>12+.001){x=0;y+=row;row=0;}
  result.push({...old,x,y,w,h});
  x+=w;row=Math.max(row,h);
 }
 return result;
}

function applyPremiumVisual(){
 document.body.classList.add('premium-dark-ui');
 setInterval(premiumRefresh,60000);setInterval(premiumTrackRefresh,1500);
 if(data.premiumVisualV1)return;
 const home=data.pages.find(p=>p.id==='home');
 if(home){
  data.premiumHomeBackup=JSON.parse(JSON.stringify(home.widgets));
  home.widgets=premiumHomeLayout(home.widgets);
 }
 data.premiumVisualV1=true;
}

function premiumGreeting(){
 const h=now().getHours();
 return h<12?'Good morning':h<17?'Good afternoon':'Good evening';
}

function premiumCard(type){
 const hero=type==='premiumHero';
 const n=el('article','card hub-widget modular-widget premium-photo-card '+(hero?'premium-hero':'premium-dinner'));
 const b=el('div','premium-visual-body');
 const label=el('div','premium-kicker');
 const headline=el('h2','premium-headline');
 const sub=el('p','premium-subline');
 const action=el('button','premium-card-action');

 action.type='button';
 action.append(icon('chevron-right',22));
 action.setAttribute('aria-label',hero?'Open day calendar':'Open meal planner');
 b.append(label,headline,sub,action);
 n.append(b);

 b.updater=()=>{
  const today=now();

  if(hero){
   const day=today.getHours()>=17?addDays(today,1):today;
   const tomorrow=dateKey(day)!==dateKey(today);

   const events=eventsOn(day)
    .filter(e=>!e.private&&e.cat!=='baby'&&
      (tomorrow||e.allDay||e.end>today))
    .sort((a,b)=>(Number(b.allDay)-Number(a.allDay))||a.start-b.start);

   label.textContent=tomorrow?'Tomorrow at a glance':'Today at a glance';

   const next=events[0];
   n.dataset.scene=next?.cat||'planner';
   premiumDayTimeline(b,day);
   headline.textContent=next?next.title:'Nothing else scheduled';

   sub.textContent=day.toLocaleDateString('en-AU',{
    weekday:'long',day:'numeric',month:'long'
   })+(next?' · '+(next.allDay?'All day':fmtTime(next.start))+
    (events.length>1?' · +'+(events.length-1)+' more':''):'');

   action.onclick=()=>openDay(startOf(day));
  }else{
   const week=addDays(startOf(today),-(today.getDay()+6)%7);
   const meal=data.shared.mealWeeks?.[dateKey(week)]?.[dateKey(today)]?.Dinner;

   label.textContent='Dinner tonight';
   headline.textContent=meal?.skipped?'Skipped':
    meal?.planned||meal?.eaten||'Not planned yet';

   sub.textContent=meal?.planned||meal?.eaten?
    'Open meal planner':'Plan something for dinner';

   action.onclick=()=>{
    const p=data.pages.find(p=>p.id!=='home'&&
      p.widgets.some(w=>w.type==='meals'));
    if(p)setPage(p.id);
    else toast('Add a meal planner widget first.',null);
   };
  }
 };

 b.updater();
 return n;
}


function premiumTrackerSpec(type){
 const d=D(),today=now();
 const count=(label,list,done,empty='No items yet')=>{
  list=Array.isArray(list)?list:[];
  return {label,done:list.filter(done).length,total:list.length,empty};
 };

 if(type==='todo')
  return count('Task completion',d.todos,x=>x.done);
 if(type==='chores')
  return count('Chores due today',d.chores.filter(choreForToday),x=>choreDone(x));
 if(type==='reminders')
  return count('Reminders cleared',d.reminders,x=>x.done);
 if(type==='groceries')
  return count('Shopping list',data.shared.groceries,x=>x.done);
 if(type==='millie')
  return count('Routine checklist',data.shared.millie,x=>x.done);

 if(type==='agenda'){
  const timed=eventsOn(today).filter(
   e=>!e.private&&e.cat!=='baby'&&!e.allDay
  );
  return count('Timed events elapsed',timed,e=>+e.end<=+today,
   'No timed events today');
 }

 if(type==='meals'||type==='premiumDinner'){
  const week=addDays(startOf(today),-(today.getDay()+6)%7);
  const days=data.shared.mealWeeks?.[dateKey(week)]||{};
  let done=0;
  for(let i=0;i<7;i++){
   const meal=days[dateKey(addDays(week,i))]?.Dinner;
   if(meal?.planned&&!meal.skipped)done++;
  }
  return {label:'Dinners planned this week',done,total:7};
 }

 return null;
}

function premiumAttachTracker(n,type){
 n.dataset.premiumWidget=type;

 const art={
  todo:'planner',agenda:'planner',reminders:'planner',
  chores:'home',controls:'home',lights:'home',
  groceries:'food',pantry:'food',meals:'food',
  millie:'pet',petEvents:'pet',bills:'planner'
 };

 if(art[type])n.dataset.premiumArt=art[type];

 if(!premiumTrackerSpec(type))return;

 let box=n.querySelector('.premium-tracker');

 if(!box){
  box=el('div','premium-tracker');
  const head=el('div','premium-tracker-head');
  const label=el('span');
  const value=el('b');
  const track=el('div','premium-track-bar');
  const fill=el('div','premium-track-fill');

  track.setAttribute('role','progressbar');
  head.append(label,value);
  track.append(fill);
  box.append(head,track);

  const header=n.querySelector(':scope > .widget-head, :scope > .today-head');
  const photo=n.querySelector('.premium-visual-body');

  if(photo)photo.append(box);
  else if(header)header.after(box);
  else n.prepend(box);

  box.update=()=>{
   const t=premiumTrackerSpec(type);
   if(!t)return;

   const key=[t.label,t.done,t.total,t.empty].join('|');
   if(box.dataset.value===key)return;
   box.dataset.value=key;

   label.textContent=t.label;
   value.textContent=t.total?t.done+' / '+t.total:t.empty;
   track.hidden=!t.total;

   track.setAttribute('aria-label',t.label);
   track.setAttribute('aria-valuemin','0');
   track.setAttribute('aria-valuemax',String(t.total||1));
   track.setAttribute('aria-valuenow',String(t.done));

   fill.style.width=(t.total?t.done/t.total*100:0)+'%';

   box.classList.toggle('complete',
    t.total>0&&t.done===t.total);
  };
 }

 box.update?.();
}

function premiumTrackRefresh(){
 if(!grid)return;
 for(const b of grid.querySelectorAll('.premium-tracker'))
  b.update?.();
}

function premiumDayTimeline(b,day){
 let wrap=b.querySelector('.premium-day-timeline');
 if(!wrap){
  wrap=el('div','premium-day-timeline');
  b.append(wrap);
 }

 const events=eventsOn(day).filter(
  e=>!e.private&&e.cat!=='baby'
 );

 const axis=el('div','premium-time-axis');
 const track=el('div','premium-time-track');

 for(const t of ['12am','6am','12pm','6pm','12am'])
  axis.append(el('span',null,t));

 const a=+startOf(day);
 const z=+addDays(startOf(day),1);

 const colors={
  work:'#8cb9ff',home:'#62dcc5',
  millie:'#e6b675',health:'#95d9a0',
  bills:'#e4b6ff',bday:'#f3a4c9'
 };

 for(const e of events){
  if(e.allDay)continue;

  const left=Math.max(0,Math.min(100,(+e.start-a)/(z-a)*100));
  const right=Math.max(0,Math.min(100,(+e.end-a)/(z-a)*100));

  if(!Number.isFinite(left)||!Number.isFinite(right)||right<=left)
   continue;

  const seg=el('div','premium-time-segment');
  seg.style.left=left+'%';
  seg.style.width=(right-left)+'%';
  seg.style.background=colors[e.cat]||'#87b9d9';
  seg.title=e.title+' · '+fmtTime(e.start);
  track.append(seg);
 }

 if(dateKey(day)===dateKey(now())){
  const marker=el('div','premium-time-now');
  marker.style.left=Math.max(0,Math.min(100,(+now()-a)/(z-a)*100))+'%';
  track.append(marker);
 }

 const all=events.filter(e=>e.allDay).length;
 const caption=el('div','premium-time-caption',
  (events.length-all)+' timed · '+all+' all-day');

 wrap.replaceChildren(caption,track,axis);
}

function premiumRefresh(){
 if(!grid)return;
 for(const b of grid.querySelectorAll('.premium-visual-body'))
  b.updater?.();
 const t=$('mod-page-title');
 if(t&&pageId==='home')t.textContent=premiumGreeting();
}


function applyWeatherPage(){
 if(data.weatherPageAdded)return;
 let p=data.pages.find(p=>p.name.toLowerCase()==='weather');
 if(!p){
  p={id:uid(),name:'Weather',ico:'sun',widgets:[]};
  data.pages.push(p);
 }
 if(!p.widgets.length)
  p.widgets.push(item('weatherForecast',0,0,12,8));
 data.weatherPageAdded=true;
}
const defaults=()=>({version:2,theme:{...base},pages:[{id:'home',name:'Home',ico:'house',widgets:starter()}],shared:{groceries:[],millie:[],notes:{},links:{youtube:'https://www.youtube.com/'},mealWeeks:{},instance:{},ink:{} },timer:{seconds:300,end:0}});
let data,pageId='home',editing=false,modal,body,grid,park,toolbar,scroll,nodes={},drag=false,storageOk=true;
const current=()=>data.pages.find(p=>p.id===pageId);

function save(){
 try{
  const p=data.profiles?.[data.activeProfile];
  if(p){p.pages=data.pages;p.theme=data.theme;}
  localStorage.setItem(KEY,JSON.stringify(data));
  storageOk=true;
  return true;
 }catch{
  storageOk=false;
  return false;
 }
}

function cloneProfilePages(pages){
 const copy=JSON.parse(JSON.stringify(pages));
 for(const p of copy){
  if(p.id!=='home')p.id=uid();
  for(const w of p.widgets){
   w.id=uid();
   w.pinned=false;
  }
 }
 return copy;
}

function ensureProfiles(){
 const definitions=[
  ['steven','Steven','#91ddff'],
  ['tamara','Tamara','#b9a6ff'],
  ['ivy','Ivy','#f3b0d4']
 ];

 if(!data.profiles||typeof data.profiles!=='object')data.profiles={};

 const active=definitions.some(([id])=>id===data.activeProfile)?
  data.activeProfile:'steven';

 for(const [id,name,color] of definitions){
  if(!data.profiles[id]||!Array.isArray(data.profiles[id].pages)){
   data.profiles[id]={
    name,color,avatar:'',symbol:'',
    pages:id===active?data.pages:cloneProfilePages(data.pages),
    theme:{...data.theme}
   };
  }
 }

 data.activeProfile=active;
 data.profiles[active].pages=data.pages;
 data.profiles[active].theme=data.theme;
}

function profileInfo(){
 if(!data?.profiles)return [];
 return ['steven','tamara','ivy'].map(id=>{
  const p=data.profiles[id];
  return{id,name:p.name,color:p.color,avatar:p.avatar||'',symbol:p.symbol||''};
 });
}

function chooseProfile(id){
 if(!data?.profiles?.[id])return false;

 save();
 const profile=data.profiles[id];

 data.activeProfile=id;
 data.pages=profile.pages;
 data.theme={...base,...profile.theme};

 save();

 if(pageId==='home')showPage('home');
 else{
  setPage('home');
  if(pageId!=='home')showPage('home');
 }

 return true;
}

function updateProfile(id,patch){
 const p=data?.profiles?.[id];
 if(!p)return false;

 const avatar=typeof patch.avatar==='string'?patch.avatar:p.avatar||'';

 if(avatar&&(!/^data:image\/(jpeg|png|webp);base64,/.test(avatar)||
 avatar.length>200000))return false;

 p.name=String(patch.name||p.name).trim().slice(0,30)||p.name;
 p.symbol=String(patch.symbol||'').slice(0,12);
 p.avatar=avatar;
 return save();
}

function load(){try{const raw=localStorage.getItem(KEY)||localStorage.getItem('wallcal.hub.v1');const d=JSON.parse(raw||'null');if(d&&[1,2].includes(d.version)&&d.pages?.some(p=>p.id==='home')){const old=d.version===1,s=defaults();d.version=2;d.theme={...base,...d.theme};d.shared={...s.shared,...d.shared};d.timer={...s.timer,...d.timer};d.pages=d.pages.filter(p=>p.id!=='calendar'&&Array.isArray(p.widgets));for(const p of d.pages){if(old){const oldDefault=p.id==='home'&&p.widgets.length===7&&p.widgets.some(w=>w.type==='agenda'&&w.x===0&&w.w===5)&&p.widgets.some(w=>w.type==='weather'&&w.x===5&&w.y===0);if(oldDefault)p.widgets=starter();else {p.widgets=p.widgets.filter(w=>w.type!=='weather');for(const w of p.widgets)if(w.type==='countdown'&&!w.config)w.config=countdownDefault('Christmas',12,25);}}p.widgets=p.widgets.filter(w=>catalog[w.type]&&[w.x,w.y,w.w,w.h].every(Number.isFinite)&&w.x>=0&&w.y>=0&&w.w>=.8&&w.h>=.65&&w.x+w.w<=C+.01); }return d;}}catch(e){console.warn('Layout migration fallback',e);}return defaults();}
function button(label,ico,fn,cls='mod-button'){const b=el('button',cls);b.type='button';b.title=label;b.setAttribute('aria-label',label);if(ico)b.append(icon(ico,20));b.append(el('span',null,label));b.addEventListener('click',fn);return b;}
function ib(label,ico,fn,cls='mod-icon'){const b=button(label,ico,fn,cls);b.querySelector('span').remove();return b;}

const overlap=(a,b)=>a.x<b.x+b.w-1e-6&&a.x+a.w>b.x+1e-6&&a.y<b.y+b.h-1e-6&&a.y+a.h>b.y+1e-6;
const fits=(a,rest)=>!rest.some(b=>overlap(a,b));

function free(w,h,rest,prefer){
 const maxX=C-w,bottom=Math.max(0,...rest.map(o=>o.y+o.h));
 const xs=new Set([0,maxX]),ys=new Set([0,bottom]);
 for(const o of rest){
  xs.add(o.x+o.w);xs.add(o.x-w);
  ys.add(o.y+o.h);ys.add(o.y-h);
 }
 if(prefer){
  const q={x:prefer.x,y:prefer.y,w,h};
  if(q.x>=0&&q.y>=0&&q.x+w<=C+1e-6&&fits(q,rest))return q;
 }
 for(const y of [...ys].filter(x=>x>=0).sort((a,b)=>a-b))
 for(const x of [...xs].filter(x=>x>=0&&x<=maxX+1e-6).sort((a,b)=>a-b)){
  const q={x,y,w,h};
  if(fits(q,rest))return q;
 }
 return{x:0,y:bottom,w,h};
}

function fluidSlot(w,rest,old){
 const maxX=C-w.w,bottom=Math.max(0,...rest.map(o=>o.y+o.h));
 const xs=new Set([0,maxX,w.x,old.x]);
 const ys=new Set([0,w.y,old.y,bottom]);
 for(const o of rest){
  xs.add(o.x+o.w);xs.add(o.x-w.w);
  ys.add(o.y+o.h);ys.add(o.y-w.h);
 }
 let best=null,score=Infinity;
 for(const y of ys)for(const x of xs){
  if(x<0||x>maxX+1e-6||y<0)continue;
  const q={...w,x:Math.min(maxX,x),y};
  if(!fits(q,rest))continue;
  const cost=Math.abs(q.x-w.x)+1.8*Math.abs(q.y-w.y)+.09*q.y+
   2*Math.max(0,q.y+q.h-bottom);
  if(cost<score-1e-6){best=q;score=cost;}
 }
 return best||{...w,x:0,y:bottom};
}

function fluidCompact(plan,keep){
 const order=[...plan.values()].sort((a,b)=>a.y-b.y||a.x-b.x);
 for(const o of order){
  if(o.id===keep||o.pinned)continue;
  const rest=[...plan.values()].filter(x=>x.id!==o.id);
  const ys=[0,...rest.map(x=>x.y+x.h)]
   .filter(y=>y<o.y-1e-6).sort((a,b)=>a-b);
  for(const y of ys){
   const q={...o,y};
   if(fits(q,rest)){plan.set(o.id,q);break;}
  }
 }
 return plan;
}

function fluidPlan(p,id,pos){
 const old=p.widgets.find(w=>w.id===id);
 if(!old||old.pinned)return null;
 const target={...old,...pos};
 if(![target.x,target.y,target.w,target.h].every(Number.isFinite)||
 target.x<0||target.y<0||target.w<=0||target.h<=0||
 target.x+target.w>C+1e-6)return null;

 const pins=p.widgets.filter(w=>w.id!==id&&w.pinned);
 if(pins.some(w=>overlap(w,target)))return null;

 const plan=new Map(pins.map(w=>[w.id,{...w}]));
 plan.set(id,target);
 const waiting=[];

 for(const w of p.widgets.filter(w=>w.id!==id&&!w.pinned)
 .sort((a,b)=>a.y-b.y||a.x-b.x)){
  if(fits(w,[...plan.values()]))plan.set(w.id,{...w});
  else waiting.push(w);
 }

 for(const w of waiting)
  plan.set(w.id,fluidSlot(w,[...plan.values()],old));

 return fluidCompact(plan,id);
}

function fluidCommit(p,plan){
 for(const w of p.widgets){
  const q=plan.get(w.id);
  if(q)Object.assign(w,{x:q.x,y:q.y,w:q.w,h:q.h});
 }
}

function place(p,id,pos){
 const plan=fluidPlan(p,id,pos);
 if(!plan)return false;
 fluidCommit(p,plan);save();return true;
}

function addType(p,type){if(!multi(type)&&p.widgets.some(w=>w.type===type))return;const d=catalog[type],pos=free(d[4],d[5],p.widgets);const w=item(type,pos.x,pos.y,pos.w,pos.h);if(type==='countdown')w.config={name:'New countdown',target:'',format:'days'};p.widgets.push(w);save();return w;}
function sizeRows(){if(drag||!scroll||!grid)return;const p=current(),unit=Math.max(58,scroll.clientHeight/R);grid.style.setProperty('--mod-row',unit+'px');grid.style.height=Math.max(R,...(p?.widgets||[]).map(w=>w.y+w.h))*unit+'px';for(const n of grid.children){if(n.dataset.widget){const w=p?.widgets.find(w=>w.id===n.dataset.widget);if(w)rect(n,w);}}}
function applyTheme(){const t={...base,...data.theme,...current()?.theme};const values={'--mod-bg-h':t.bgHue,'--mod-bg-s':t.bgSat+'%','--mod-bg-l':t.bgLight+'%','--mod-widget-h':t.widgetHue,'--mod-widget-s':t.widgetSat+'%','--mod-widget-l':t.widgetLight+'%','--mod-alpha':t.opacity/100,'--accent':'hsl('+t.accent+' 83% 62%)','--mod-radius':t.radius+'px','--mod-gap':t.gap+'px','--blur':t.blur+'px'};for(const [k,v] of Object.entries(values))document.documentElement.style.setProperty(k,v);for(const w of current()?.widgets||[])if(nodes[nodeKey(w)])setWidgetTheme(nodes[nodeKey(w)],w);Liquid.theme(t);sizeRows();}
function setWidgetTheme(n,w){const t=w.theme||{};for(const [k,v] of [['--widget-h',t.hue],['--widget-s',t.sat===undefined?undefined:t.sat+'%'],['--widget-l',t.light===undefined?undefined:t.light+'%'],['--widget-a',t.opacity===undefined?undefined:t.opacity/100]])v===undefined?n.style.removeProperty(k):n.style.setProperty(k,v);}
function standard(type,b){const d=catalog[type],n=el('article','card hub-widget modular-widget'),head=el('header','widget-head'),t=el('div','widget-title');t.append(icon(d[1],24),el('h2',null,d[0]));head.append(t);n.append(head);if(b)n.append(b);return n;}
function sharedList(type){const b=el('div','mod-shared-body'),list=el('div','widget-list'),form=el('form','mod-entry'),input=el('input');input.placeholder=type==='groceries'?'Add grocery item':'Add routine task';input.setAttribute('aria-label',input.placeholder);input.maxLength=100;const add=ib('Add item','plus',()=>{});add.type='submit';form.append(input,add);b.append(list,form);
const render=()=>{list.replaceChildren();for(const i of data.shared[type]){const row=el('div','mod-check-row');row.append(widgetCheck(i,i.done,()=>{i.done=!i.done;save();render();}),ib('Remove '+i.t,'x',()=>{data.shared[type]=data.shared[type].filter(j=>j.id!==i.id);save();render();}));list.append(row);}if(!data.shared[type].length)list.append(el('p','widget-empty','Nothing added yet.'));};
form.addEventListener('submit',e=>{e.preventDefault();const t=input.value.trim();if(t){data.shared[type].push({id:uid(),t,done:false});input.value='';save();render();}});if(type==='groceries')document.addEventListener('liquid-groceries-changed',render);render();return b;}
function note(type){const a=el('textarea','mod-notes');a.value=data.shared.notes[type]||'';a.placeholder=type==='meals'?'Plan meals for the week…':type==='pantry'?'What’s in the pantry?':'Write a note…';a.setAttribute('aria-label',catalog[type][0]);a.addEventListener('input',()=>{data.shared.notes[type]=a.value;save();});return a;}
function safeURL(v){try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;}}
function linkWidget(type){const b=el('div','mod-center'),label=el('p','muted'),go=button('Open '+catalog[type][0],'external',()=>{const u=safeURL(data.shared.links[type]);if(u)window.open(u,'_blank','noopener,noreferrer');},'pill-btn primary');
b.updater=()=>{const u=safeURL(data.shared.links[type]);go.disabled=!u;label.textContent=u?new URL(u).hostname:'No website configured';};
b.append(icon(catalog[type][1],42),label,go,button('Configure link','settings',()=>{dialog(catalog[type][0]+' link');const f=field('Website URL','url',data.shared.links[type]||'','https://…');body.append(f.wrap,el('p','muted','Opens in a new browser tab.'),button('Save link','check',()=>{const u=safeURL(f.input.value.trim());if(!u){f.input.setCustomValidity('Enter a valid http or https URL.');f.input.reportValidity();return;}data.shared.links[type]=u;save();b.updater();closeDialog();},'pill-btn primary'));f.input.addEventListener('input',()=>f.input.setCustomValidity(''));}));b.updater();return b;}
function timer(){const b=el('div','mod-center mod-timer'),v=el('div','mod-timer-value'),input=el('input');input.type='number';input.min=1;input.max=180;input.value=Math.round(data.timer.seconds/60)||5;input.setAttribute('aria-label','Timer minutes');const f=el('form','mod-entry'),start=button('Start','play',()=>{},'pill-btn primary');start.type='submit';f.append(input,el('span','muted','min'),start);
b.updater=()=>{const s=data.timer.end?Math.max(0,Math.ceil((data.timer.end-Date.now())/1000)):data.timer.seconds;v.textContent=data.timer.end&&s===0?'Timer done':String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');};
f.addEventListener('submit',e=>{e.preventDefault();const m=clamp(Number(input.value)||5,1,180);data.timer={seconds:m*60,end:Date.now()+m*60000};save();b.updater();});b.append(v,f,button('Reset','clock',()=>{data.timer.end=0;save();b.updater();}));b.updater();return b;}
function dateWidget(type){const b=el('div','widget-list');b.updater=()=>{b.replaceChildren();const events=D().events.filter(e=>!e.private&&e.cat===(type==='bills'?'bills':'millie')&&e.end>now()).sort((a,b)=>a.start-b.start);for(const e of events.slice(0,8)){const line=el('button','widget-reminder'),t=el('span','rem-content');t.append(el('b',null,e.title),el('small',null,fmtLong(e.start)+(e.allDay?'':' · '+fmtTime(e.start))));line.append(icon(catalog[type][1],19),t,icon('chevron-right',18));line.addEventListener('click',()=>openDay(startOf(e.start)));b.append(line);}if(!events.length)b.append(el('p','widget-empty','No upcoming dates.'));};b.updater();return b;}
function createNode(type,w){const key=w?nodeKey(w):type;
if(nodes[key])return nodes[key];
if(boardTypes.has(type)){const n=boardNode(type);nodes[key]=n;park.append(n);return n;}

if(type==='weatherForecast'){
 const n=el('article','card modular-widget weather-forecast-widget');
 n.append(window.WallWeather.view(false));nodes[key]=n;park.append(n);return n;
}

 if(type==='premiumHero'||type==='premiumDinner'){
  const n=premiumCard(type);
  nodes[key]=n;
  park.append(n);
  return n;
 }
 const d=catalog[type];let b;if(ServerMonitor.has(type)){const n=standard(type,ServerMonitor.create(type));nodes[key]=n;park.append(n);return n;}if(['countdown','whiteboard','photo','meals'].includes(type)){const n=standard(type,Liquid.special(type,w));nodes[key]=n;park.append(n);return n;}if(d[6]){b=el('div','mod-center');const label=el('p','muted');b.append(icon(d[1],42),label,button('Open controls','chevron-right',()=>quickDestination(d[6])));b.updater=()=>label.textContent=type==='lights'&&Store.demo?demoLights.filter(l=>l.on).length+' lights on · Demo':'Not connected to Home Assistant';b.updater();}else if(['groceries','millie'].includes(type))b=sharedList(type);else if(['notes','pantry'].includes(type))b=note(type);else if(['youtube','plex','web'].includes(type))b=linkWidget(type);else if(type==='timer')b=timer();else if(['petEvents','bills'].includes(type))b=dateWidget(type);const n=standard(type,b);nodes[key]=n;park.append(n);return n;}

function init(){
 extra['user-round']='<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-8 8-8s8 3 8 8"/>';Object.assign(ICONS,extra);data=load();applyPremiumDefaults();applyPremiumVisual();if(!data.serverPageAdded){if(!data.pages.some(p=>p.widgets.some(w=>w.type==='dockerStack')))data.pages.push({id:uid(),name:'Server & Infrastructure',ico:'briefcase',widgets:serverLayout()});data.serverPageAdded=true;}applyWeatherPage();ensureProfiles();boardMigrate();Liquid.initData(data,save);save();
 const hub=$('hub-page'),old=hub.querySelector('.hub-content'),header=hub.querySelector('.hub-header');
 park=el('div');park.hidden=true;document.body.append(park);
 const [chores,reminders,todo,controls]=old.querySelectorAll('.hub-widgets > article');
 nodes={agenda:old.querySelector('.hub-agenda'),chores,reminders,todo,controls};
 const countdownPark=$('countdowns');park.append(countdownPark);Liquid.setupHeader(header);
 const mark=$('demo-mark');header.querySelector('.hub-countdown-line').remove();header.querySelector('.liquid-page-heading').append(mark);
 Object.values(nodes).forEach(n=>{n.classList.add('modular-widget');park.append(n);});
 const heading=el('h1','mod-page-title');heading.id='mod-page-title';heading.hidden=false;header.querySelector('.liquid-page-heading').prepend(heading);
 toolbar=el('div','mod-toolbar');scroll=el('div','mod-scroll');grid=el('div','mod-grid');grid.id='mod-grid';scroll.append(grid);old.replaceWith(scroll,toolbar); Liquid.setupInline(nodes);
 modal=el('div','mod-modal');modal.hidden=true;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');
 const sheet=el('section','mod-sheet card'),head=el('header','mod-modal-head'),title=el('h2');title.id='mod-dialog-title';modal.setAttribute('aria-labelledby',title.id);head.append(title,ib('Close','x',closeDialog));body=el('div','mod-modal-body');sheet.append(head,body);modal.append(sheet);document.body.append(modal);
 modal.addEventListener('click',e=>{if(e.target===modal)closeDialog();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)closeDialog();});
 new ResizeObserver(sizeRows).observe(scroll);setInterval(()=>{nodes.timer?.querySelector('.mod-timer')?.updater?.();Liquid.tick();},1000);showPage('home');
}


function dockArt(name,ico,image=''){
 const colors={
  house:['#43d29a','#197970'],
  'calendar-days':['#ff9e7c','#c9485f'],
  lightbulb:['#ffd879','#b86c12'],
  'chef-hat':['#ffb563','#c5553d'],
  'paw-print':['#f5c58d','#a65578'],
  play:['#b69aff','#5643ba'],
  wifi:['#79caff','#2865ac'],
  briefcase:['#8d9dff','#4b4ca9'],
  sun:['#ffe38c','#dc952d'],
  'shopping-cart':['#54e1b8','#228975'],
  cctv:['#86b1f6','#315c94'],
  bot:['#84d9ea','#266d9b'],
  'user-round':['#f2bbec','#a250b4'],
  settings:['#b0c0d4','#536a85'],
  'layout-grid':['#86bcfa','#3a63bb'],
  plus:['#6be4c0','#198972'],
  pencil:['#f5bb7f','#ba7544'],
  receipt:['#93dfae','#428a72']
 };

 const options=Object.values(colors);
 const hash=[...name].reduce((a,b)=>a+b.charCodeAt(0),0);
 const pair=colors[ico]||options[hash%options.length];

 const a=el('span','dock-art');
 a.style.setProperty('--dock-a',pair[0]);
 a.style.setProperty('--dock-b',pair[1]);

 if(/^data:image\/(jpeg|png|webp);base64,/.test(image)){
  const img=el('img');
  img.src=image;
  img.alt='';
  a.append(img);
 }else a.append(icon(ico,24));

 return a;
}

function pageIconImagePicker(p){
 const row=el('div','mod-action-row');
 const label=el('label','mod-button');
 const input=el('input');

 input.type='file';
 input.accept='image/*';
 input.hidden=true;

 label.append(icon('sun',20),el('span',null,'Upload icon image'),input);

 input.onchange=()=>{
  const file=input.files[0];if(!file)return;
  const img=new Image(),url=URL.createObjectURL(file);

  img.onload=()=>{
   const canvas=document.createElement('canvas');
   canvas.width=144;canvas.height=144;
   const n=Math.min(img.naturalWidth,img.naturalHeight);

   canvas.getContext('2d').drawImage(
     img,(img.naturalWidth-n)/2,(img.naturalHeight-n)/2,n,n,0,0,144,144
   );

   p.iconImage=canvas.toDataURL('image/jpeg',.84);
   URL.revokeObjectURL(url);
   save();renderNav();toast('Page icon updated.',null);
  };

  img.onerror=()=>{
   URL.revokeObjectURL(url);
   toast('Cannot open image.',null);
  };

  img.src=url;
 };

 row.append(label,button('Use default icon','x',()=>{
  delete p.iconImage;save();renderNav();
 }));

 return row;
}

function renderNav(){
 if(!data)return;
 const rail=$('rail'),group=el('div','mod-rail-pages'),
 foot=el('div','mod-rail-footer');

 function nav(name,ico,fn,on=false,image=""){
  const b=el('button','rail-btn'+(on?' active':''));
  b.type='button';b.title=name;
  b.setAttribute('aria-label',name);
  if(on)b.setAttribute('aria-current','page');
  b.append(dockArt(name,ico,image),el("span","rail-label",name));
  b.addEventListener('click',fn);
  return b;
 }

 group.append(
  nav('Home','house',()=>setPage('home'),pageId==='home'),
  nav('Calendar','calendar-days',()=>setPage('calendar'),pageId==='calendar')
 );

 for(const p of data.pages.filter(p=>p.id!=='home'))
  group.append(nav(p.name,p.ico,()=>setPage(p.id),pageId===p.id,p.iconImage||''));

 foot.append(nav('Add page','layout-grid',newPage));
 if(current())foot.append(nav('Add widget','plus',widgetPicker));
 if(current()&&pageId!=='home')
  foot.append(nav('Page settings','pencil',pageSettings));

 foot.append(nav('Switch profile','user-round',()=>window.ProfileLanding?.show(),false,data.profiles?.[data.activeProfile]?.avatar||''));foot.append(nav('Settings','settings',settings));
 rail.replaceChildren(group,foot);boardNav();
}

function showPage(id){if(!data)return;pageId=id;editing=false;document.body.classList.remove('mod-editing');closeDialog();
 if(id==='calendar'){for(const n of Object.values(nodes))park.append(n);applyTheme();renderNav();return;}
 if(!current())pageId='home';$('greeting').hidden=true;$('mod-page-title').hidden=false;$('mod-page-title').textContent=current().name;scroll.scrollTop=0;applyTheme();renderNav();renderToolbar();renderGrid();refresh();
}

function renderToolbar(){
 toolbar.replaceChildren();
 toolbar.hidden=true;
 toolbar.style.display='none';
}

function rect(n,w){const row=parseFloat(getComputedStyle(grid).getPropertyValue('--mod-row'))||70;const gap=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mod-gap'))||12;n.style.gridColumn='';n.style.gridRow='';n.style.left='calc('+100*w.x/C+'% + '+gap/2+'px)';n.style.top=(w.y*row+gap/2)+'px';n.style.width='calc('+100*w.w/C+'% - '+gap+'px)';n.style.height=Math.max(65,w.h*row-gap)+'px';}

function renderGrid(){
 if(drag)return;
 const p=current();if(!p)return;
 const wanted=new Set(p.widgets.map(w=>nodeKey(w)));

 for(const [key,n] of Object.entries(nodes)){
  n.querySelector('.mod-edit-tools')?.remove();
  n.querySelector('.mod-fluid-top')?.remove();
  if(!wanted.has(key)&&n.parentElement!==park)park.append(n);
 }

 grid.querySelector('.mod-empty')?.remove();

 for(const w of p.widgets){
  const n=createNode(w.type,w);
  n.dataset.widget=w.id;
  setWidgetTheme(n,w);
  premiumAttachTracker(n,w.type);
  n.classList.toggle('mod-pinned',!!w.pinned);
  n.append(editTools(w,n));

  if(n.parentElement!==grid){
   grid.append(n);
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    n.animate(
     [{opacity:0,transform:'scale(.98)'},{opacity:1,transform:'scale(1)'}],
     {duration:220,easing:'ease-out'}
    );
  }
 }

 if(!p.widgets.length){
  const empty=el('div','mod-empty');
  empty.append(icon('layout-grid',50),el('h2',null,'Make this page yours'),
   button('Add your first widget','plus',widgetPicker,'pill-btn primary'));
  grid.append(empty);
 }

 sizeRows();
 Liquid.refreshSpecial();
 requestAnimationFrame(()=>ServerMonitor.poll());
}

function editTools(w,n){
 const layer=el('div','mod-edit-tools mod-fluid-layer');
 const top=el('div','mod-fluid-top');

 const handle=ib(
  w.pinned?'Widget pinned':'Move '+catalog[w.type][0],
  w.pinned?'pin':'move',()=>{},'mod-icon mod-move'
 );

 handle.disabled=!!w.pinned;

 if(!w.pinned)
  handle.addEventListener('pointerdown',e=>startDrag(e,w,n,'move'));

 top.append(handle,ib('Settings for '+catalog[w.type][0],
 'settings',()=>widgetSettings(w.id)));

 const header=n.querySelector(':scope > .widget-head, :scope > .today-head');

 if(header)header.append(top);
 else{top.classList.add('mod-fluid-floating');layer.append(top);}

 const size=ib('Resize '+catalog[w.type][0],'resize',()=>{},'mod-resize');
 size.disabled=!!w.pinned;

 if(!w.pinned)
  size.addEventListener('pointerdown',e=>startDrag(e,w,n,'resize'));

 layer.append(size);
 return layer;
}

function startDrag(e,w,n,mode){
 if(drag||w.pinned||(e.button!==0&&e.pointerType==='mouse'))return;
 e.preventDefault();e.stopPropagation();

 const target=e.currentTarget,p=current();
 const cell=grid.getBoundingClientRect().width/C;
 const row=parseFloat(getComputedStyle(grid).getPropertyValue('--mod-row'))||70;

 if(!cell)return;
 try{target.setPointerCapture(e.pointerId);}catch{}

 const init={x:w.x,y:w.y,w:w.w,h:w.h};
 const startScroll=scroll.scrollTop;
 const ghost=el('div','mod-ghost');

 rect(ghost,init);grid.append(ghost);
 n.classList.add('mod-dragging');drag=true;

 let plan=null,pos=init,moved=false,lastKey='';
 const snap=v=>Math.round(v*4)/4;

 function move(ev){
  if(ev.pointerId!==e.pointerId||current()!==p)return;

  const bounds=scroll.getBoundingClientRect();
  if(ev.clientY>bounds.bottom-35)scroll.scrollTop+=16;
  else if(ev.clientY<bounds.top+35)scroll.scrollTop-=16;

  const dx=(ev.clientX-e.clientX)/cell;
  const dy=(ev.clientY-e.clientY+scroll.scrollTop-startScroll)/row;

  if(!moved&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<5)return;

  moved=true;

  pos=mode==='move'?
   {...init,x:clamp(snap(init.x+dx),0,C-init.w),
    y:clamp(snap(init.y+dy),0,80)}:
   {...init,w:clamp(snap(init.w+dx),1.15,C-init.x),
    h:clamp(snap(init.h+dy),1,32)};

  const key=[pos.x,pos.y,pos.w,pos.h].join(',');
  if(key===lastKey)return;
  lastKey=key;

  plan=fluidPlan(p,w.id,pos);

  for(const box of grid.children){
   if(!box.dataset.widget)continue;
   const q=plan?.get(box.dataset.widget)||
    p.widgets.find(z=>z.id===box.dataset.widget);
   if(q)rect(box,q);
  }

  rect(ghost,pos);rect(n,pos);
  ghost.classList.toggle('invalid',!plan);
  n.classList.toggle('mod-invalid',!plan);

  grid.style.height=Math.max(
   R,...(plan?[...plan.values()]:p.widgets).map(q=>q.y+q.h),
   pos.y+pos.h
  )*row+'px';
 }

 function end(ev){
  if(ev.pointerId!==e.pointerId)return;

  target.removeEventListener('pointermove',move);
  target.removeEventListener('pointerup',end);
  target.removeEventListener('pointercancel',end);
  target.removeEventListener('lostpointercapture',end);

  ghost.remove();
  n.classList.remove('mod-dragging','mod-invalid');
  drag=false;

  if(ev.type==='pointerup'&&moved&&current()===p){
   if(plan){fluidCommit(p,plan);save();}
   else toast('Pinned widget blocks this space.',null);
  }

  renderGrid();
 }

 target.addEventListener('pointermove',move);
 target.addEventListener('pointerup',end);
 target.addEventListener('pointercancel',end);
 target.addEventListener('lostpointercapture',end);
}

let returnFocus;
function dialog(title,wide=false){modal.querySelector('.mod-sheet').classList.remove('board-full');closeAll();returnFocus=document.activeElement;modal.querySelector('#mod-dialog-title').textContent=title;modal.querySelector('.mod-sheet').classList.toggle('wide',wide);modal.classList.toggle('bottom-sheet',title==='Settings'||title.includes('appearance')||title.endsWith(' settings'));modal.classList.toggle('live-preview',title.includes('appearance')||title.endsWith(' settings')&&title!=='Page settings');body.replaceChildren();modal.hidden=false;requestAnimationFrame(()=>modal.querySelector('.mod-modal-head button')?.focus());}
function closeDialog(){if(!modal||modal.hidden)return;modal.hidden=true;modal.classList.remove('picker-sheet','bottom-sheet');body.replaceChildren();if(returnFocus?.isConnected)returnFocus.focus();returnFocus=null;}
function field(label,type,value='',placeholder=''){const wrap=el('label','mod-field'),input=el('input');input.type=type;input.value=value;input.placeholder=placeholder;wrap.append(el('span',null,label),input);return{wrap,input};}
function iconPicker(initial,change){const box=el('div','mod-icon-picker');for(const id of icons){const b=ib(id.replaceAll('-',' '),id,()=>{box.querySelectorAll('button').forEach(n=>n.classList.remove('selected'));b.classList.add('selected');change(id);});b.classList.toggle('selected',id===initial);box.append(b);}return box;}
function newPage(){dialog('Create a page',true);let chosen=templates[0],selected=chosen[1];const name=field('Page name','text','','e.g. Smart Home');name.input.maxLength=35;const list=el('div','mod-template-grid'),host=el('div');const updateIcons=()=>host.replaceChildren(iconPicker(selected,i=>selected=i));updateIcons();
 for(const t of templates){const b=el('button','mod-template'+(t===chosen?' selected':''));b.append(icon(t[1],27),el('b',null,t[0]),el('small',null,t[2].length?t[2].length+' starting widgets':'Start empty'));b.addEventListener('click',()=>{if(!name.input.value.trim()||name.input.value===chosen[0])name.input.value=t===templates[0]?'':t[0];chosen=t;selected=t[1];list.querySelectorAll('button').forEach(n=>n.classList.remove('selected'));b.classList.add('selected');updateIcons();});list.append(b);}
 const create=button('Create page','plus',()=>{const title=name.input.value.trim();if(!title){name.input.setCustomValidity('Name your page.');name.input.reportValidity();return;}const p={id:uid(),name:title,ico:selected,widgets:[]};data.pages.push(p);if(chosen[0]==='Server & Infrastructure')p.widgets=serverLayout();else chosen[2].forEach(t=>addType(p,t));save();closeDialog();setPage(p.id);},'pill-btn primary');
 name.input.addEventListener('input',()=>name.input.setCustomValidity(''));name.input.addEventListener('keydown',e=>{if(e.key==='Enter')create.click();});body.append(name.wrap,el('h3',null,'Start from a template'),list,el('h3',null,'Page icon'),host,create);
}
function pageSettings(){const p=current();if(!p||p.id==='home')return;dialog('Page settings');const name=field('Page name','text',p.name);name.input.maxLength=35;name.input.addEventListener('input',()=>{if(name.input.value.trim()){p.name=name.input.value.trim();$('mod-page-title').textContent=p.name;save();renderNav();}});body.append(name.wrap,el('h3',null,'Page icon'),iconPicker(p.ico,i=>{p.ico=i;delete p.iconImage;save();renderNav();}),pageIconImagePicker(p));
 const actions=el('div','mod-action-row');function reorder(d){const i=data.pages.indexOf(p),j=i+d;if(j<1||j>=data.pages.length)return;[data.pages[i],data.pages[j]]=[data.pages[j],data.pages[i]];save();renderNav();pageSettings();}
 actions.append(button('Move up','arrow-up',()=>reorder(-1)),button('Move down','arrow-down',()=>reorder(1)),button('Duplicate','layout-grid',()=>{const cp=JSON.parse(JSON.stringify(p));cp.id=uid();cp.name=p.name+' copy';cp.widgets.forEach(w=>{const old=w.id;w.id=uid();if(data.shared.instance[old])data.shared.instance[w.id]=JSON.parse(JSON.stringify(data.shared.instance[old]));});data.pages.push(cp);save();closeDialog();setPage(cp.id);}));body.append(actions,button('Page appearance','palette',()=>appearance('page')),button('Delete page','trash-2',()=>{dialog('Delete '+p.name+'?');body.append(el('p','muted','Removes this layout, not your widget data.'),button('Delete page','trash-2',()=>{data.pages=data.pages.filter(x=>x!==p);save();closeDialog();setPage('home');},'pill-btn danger'),button('Cancel','x',pageSettings));},'mod-button danger'));}
function widgetPicker(){if(!current())return;dialog('Add widget',true);modal.classList.add('picker-sheet');const input=field('Search widgets','search','','Search widgets'),results=el('div','mod-preview-grid'),tabs=el('div','mod-category-tabs');let selected='Household';const groups=[...new Set(Object.values(catalog).map(d=>d[3]))];
 const update=()=>{results.replaceChildren();const p=current(),q=input.input.value.toLowerCase();const entries=Object.entries(catalog).filter(([k,d])=>(q||d[3]===selected)&&(d[0]+' '+d[2]).toLowerCase().includes(q));for(const [key,d] of entries){const on=!multi(key)&&p.widgets.some(w=>w.type===key),b=el('button','mod-preview-tile');b.disabled=on;b.append(ServerMonitor.has(key)?ServerMonitor.preview(key,d):Liquid.preview(key,d),el('strong',null,d[0]),el('small',null,on?'Already on this page':d[2]),el('span','mod-preview-add',on?'Added':'+ Add widget'));b.setAttribute('aria-label',(on?'Already added: ':'Add ')+d[0]);b.addEventListener('click',()=>{const w=addType(p,key);renderGrid();scroll.scrollTop=Math.max(0,(w.y+w.h)*parseFloat(getComputedStyle(grid).getPropertyValue('--mod-row'))-scroll.clientHeight);if(key==='countdown'){closeDialog();editing=false;document.body.classList.remove('mod-editing');renderToolbar();renderGrid();Liquid.editCountdown(w,nodes[nodeKey(w)]);return;}update();});results.append(b);}if(!entries.length)results.append(el('p','muted','No matching widgets.'));};
 for(const g of groups){const b=button(g,null,()=>{selected=g;input.input.value='';tabs.querySelectorAll('button').forEach(x=>x.classList.toggle('selected',x===b));update();});b.classList.toggle('selected',g===selected);tabs.append(b);}input.input.addEventListener('input',update);body.append(input.wrap,tabs,results);update();}
function slider(name,k,min,max,obj,change){const label=el('label','mod-slider'),head=el('span','mod-slider-head'),v=el('b',null,String(obj[k])),r=el('input');r.type='range';r.min=min;r.max=max;r.step=1;r.value=obj[k];r.setAttribute('aria-label',name);if(/Hue|Accent/.test(name))r.classList.add('hue-slider');head.append(el('span',null,name),v);label.append(head,r);r.addEventListener('input',()=>{obj[k]=Number(r.value);v.textContent=r.value;change();});return label;}
const groups=[['Background',[['Hue','bgHue',0,360],['Saturation','bgSat',0,80],['Brightness','bgLight',7,32]]],['Widgets',[['Widget Hue','widgetHue',0,360],['Widget saturation','widgetSat',0,80],['Widget brightness','widgetLight',8,38],['Opacity','opacity',35,100]]],['Style',[['Accent colour','accent',0,360],['Corner radius','radius',4,35],['Widget spacing','gap',5,28],['Glass blur','blur',0,28],['Edge highlight','highlight',0,100],['Shadow','shadow',0,100],['Animation','motion',0,100]]]];
function toggle(name,value,fn){const label=el('label','mod-toggle'),cb=el('input');cb.type='checkbox';cb.checked=value;label.append(el('span',null,name),cb);cb.addEventListener('change',()=>fn(cb.checked));return label;}
function settings(){dialog('Settings',true);const p=current();const actions=el('div','mod-action-row');actions.append(button('Edit profile','user-round',()=>window.ProfileLanding?.edit()));actions.append(button('Touch test','move',()=>window.TouchCheck?.open()));actions.append(button('Global appearance','palette',()=>appearance('global')));if(p)actions.append(button('This page appearance','palette',()=>appearance('page')));body.append(actions);const t=data.theme;body.append(themeControls(t,()=>{save();applyTheme();}),Liquid.backgroundPicker(t,()=>{save();applyTheme();}),toggle('Reduced motion',t.motion===0,on=>{t.motion=on?0:100;save();applyTheme();}),toggle('Demo data',Store.demo,on=>{Store.setDemo(on);renderAll();toast(on?'Demo data on':'Demo data off',null);}),button('Restore default Home layout','layout-grid',()=>{dialog('Restore Home layout?');body.append(el('p','muted','Replaces Home widget positions and colours. Other pages and household data remain unchanged.'),button('Restore layout','check',()=>{data.pages.find(p=>p.id==='home').widgets=boardLayout();save();closeDialog();if(pageId==='home')renderGrid();},'pill-btn primary'),button('Cancel','x',settings));}));}
function themeControls(t,update){const all=el('div','mod-theme-groups');for(const [title,sliders] of groups){const section=el('section','mod-theme-group');section.append(el('h3',null,title));for(const [name,k,min,max] of sliders)section.append(slider(name,k,min,max,t,update));all.append(section);}return all;}
function appearance(scope){const p=current();if(scope==='page'&&!p)return;dialog(scope==='global'?'Global appearance':p.name+' appearance',true);
 if(scope==='page'){body.append(toggle('Inherit global theme',!p.theme,on=>{if(on)delete p.theme;else p.theme={...data.theme};save();applyTheme();appearance('page');}));if(!p.theme){body.append(el('p','muted','This page uses the global colours.'),button('Done','check',closeDialog,'pill-btn primary'));return;}}
 else if(p?.theme)body.append(el('p','muted','This page has a custom theme. Global changes affect pages that inherit it.'));
 const t=scope==='global'?data.theme:p.theme,update=()=>{save();applyTheme();};
 const presets=el('div','mod-presets');for(const [name,bg,wh,ac] of [['Premium Dark',220,215,195],['Forest',150,153,32],['Midnight',220,218,195],['Plum',278,280,39],['Slate',195,206,174],['Warm dusk',22,26,35]]){const b=el('button','mod-preset');b.style.setProperty('--preset','hsl('+bg+' 35% 30%)');b.append(el('span'),el('b',null,name));b.addEventListener('click',()=>{Object.assign(t,{...base,bgHue:bg,widgetHue:wh,accent:ac});update();appearance(scope);});presets.append(b);}
 const all=el('div','mod-theme-groups');for(const [title,sliders] of groups){const section=el('section','mod-theme-group');section.append(el('h3',null,title));for(const [name,k,min,max] of sliders)section.append(slider(name,k,min,max,t,update));all.append(section);}
 body.append(presets,all,Liquid.backgroundPicker(t,update),button('Reset appearance','arrow-left-right',()=>{Object.assign(t,scope==='page'?data.theme:base);update();appearance(scope);}),button('Done','check',closeDialog,'pill-btn primary'));
}
function widgetSettings(id){const p=current(),w=p.widgets.find(z=>z.id===id);if(!w)return;dialog(catalog[w.type][0]+' settings');const theme={...data.theme,...p.theme};
 body.append(toggle('Inherit page widget colour',!w.theme,on=>{if(on)delete w.theme;else w.theme={hue:theme.widgetHue,sat:theme.widgetSat,light:theme.widgetLight,opacity:theme.opacity};save();setWidgetTheme(nodes[nodeKey(w)],w);widgetSettings(id);}));
 if(w.theme){const update=()=>{save();setWidgetTheme(nodes[nodeKey(w)],w);};for(const [name,k,min,max] of [['Hue','hue',0,360],['Saturation','sat',0,80],['Brightness','light',8,38],['Opacity','opacity',35,100]])body.append(slider(name,k,min,max,w.theme,update));}
 body.append(toggle('Pin position and size',w.pinned,on=>{w.pinned=on;save();renderGrid();widgetSettings(id);}));
 if(!w.pinned){const shapes=el('div','mod-action-row');for(const [name,width,height] of [['Compact',3,2],['Wide',6,2],['Tall',3,5],['Large',6,5],['Full width',12,4]])shapes.append(button(name,null,()=>{if(!place(p,id,{x:Math.min(w.x,C-width),w:width,h:height}))toast('Pinned widget blocks this space.',null);renderGrid();widgetSettings(id);}));
 body.append(el('h3',null,'Shape'),shapes);const dims=el('div','mod-dimensions'),fields=[['Left / %','x',Math.round(w.x/C*1000)/10,0,100],['Top / %','y',Math.round(w.y/R*1000)/10,0,1000],['Width / %','w',Math.round(w.w/C*1000)/10,10,100],['Height / %','h',Math.round(w.h/R*1000)/10,10,400]].map(([label,k,v,min,max])=>{const f=field(label,'number',v);f.input.min=min;f.input.max=max;f.input.step='0.1';dims.append(f.wrap);return[k,f.input];});
 body.append(el('h3',null,'Position and size'),dims,button('Apply dimensions','check',()=>{const v=Object.fromEntries(fields.map(([k,i])=>[k,Number(i.value)||0]));v.w=clamp(v.w*C/100,1.15,12);v.h=clamp(v.h*R/100,1,32);v.x=clamp(v.x*C/100,0,12-v.w);v.y=clamp(v.y*R/100,0,80);if(!place(p,id,v))toast('Pinned widget blocks this space.',null);renderGrid();widgetSettings(id);}));}
 body.append(button('Remove widget','trash-2',()=>{p.widgets=p.widgets.filter(z=>z.id!==id);fluidCommit(p,fluidCompact(new Map(p.widgets.map(z=>[z.id,{...z}])),null));save();closeDialog();renderGrid();toast('Widget removed. Its data is kept.',null);},'mod-button danger'),button('Done','check',closeDialog,'pill-btn primary'));
}
function refresh(){if(!data)return;boardRefresh();premiumRefresh();for(const n of Object.values(nodes))if(n.parentElement===grid){n.querySelector('.mod-center')?.updater?.();n.querySelector('.widget-list')?.updater?.();}}

// Household board v1 — existing Store chores with optional weekly scheduling.
Object.assign(catalog,{
 boardToday:['Today','house','Chores due today','Household',6,5.5],
 boardWeek:['This week','calendar-days','Weekly chores','Household',6,5.5],
 boardTasks:['To-do','list-todo','Open the shared task list','Household',4,2.5],
 boardMeals:['Meals','chef-hat','Open the weekly dinner planner','Kitchen',4,2.5],
 boardCalendar:['Calendar','calendar-days','Open the family calendar','Household',4,2.5]
});
const boardTypes=new Set(['boardToday','boardWeek','boardTasks','boardMeals','boardCalendar']);
function boardLayout(){
 return [item('boardToday',0,0,6,5.5),item('boardWeek',6,0,6,5.5),item('boardTasks',0,5.5,4,2.5),item('boardMeals',4,5.5,4,2.5),item('boardCalendar',8,5.5,4,2.5)];
}
function boardMigrate(){
 for(const p of Object.values(data.profiles)){
  if(p.householdBoardV1)continue;
  const h=p.pages.find(x=>x.id==='home');
  if(!h)continue;
  if(h.widgets.length&&!h.widgets.some(w=>boardTypes.has(w.type))){
   p.pages.push({id:uid(),name:'Previous Home',ico:'layout-grid',widgets:h.widgets,theme:h.theme?{...h.theme}:undefined});
  }
  if(!h.widgets.some(w=>boardTypes.has(w.type)))h.widgets=boardLayout();
  p.householdBoardV1=true;
 }
}
const boardDayNames=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const boardTypesName={house:'Home',pet:'Pet care',personal:'Personal'};
const boardCategory=c=>boardTypesName[c.category]?c.category:'house';
const boardEmoji=c=>({house:'🧹',pet:'🐶',personal:'🌱'}[boardCategory(c)]);
function boardWeekStart(d=now()){return addDays(startOf(d),-((d.getDay()+6)%7));}
function boardDue(c){return Number.isInteger(c.weekday)?boardDayNames[c.weekday]:'Daily';}
function boardTaskRow(c,weekly){
 const done=choreDone(c),r=el('button','board-task'+(done?' done':''));
 r.type='button';r.setAttribute('aria-pressed',String(done));
 const text=el('span','board-task-text',c.t),meta=el('small','board-task-meta');
 if(weekly)meta.textContent=boardDue(c);
 else if(Number.isInteger(c.weekday))meta.textContent=boardDue(c);
 r.append(el('span','board-check',done?'✓':''),el('span','board-task-icon',boardEmoji(c)+(done&&boardCategory(c)!=='house'?' ✨':'')),text,meta);
 r.onclick=()=>{c.doneOn=done?null:dateKey(now());Store.changed();renderDock();};
 return r;
}
function boardChoreNode(type){
 const isWeek=type==='boardWeek',n=standard(type),b=el('div','board-chore-body');
 n.classList.add('board-chore-card');n.dataset.boardType=type;
 const title=n.querySelector('.widget-head');
 title.append(button('Manage','settings',()=>boardManage(),'board-manage'));
 const top=el('div','board-status'),mascot=el('div','board-mascot'),copy=el('div','board-status-copy');
 const house=el('div','board-house');house.append(el('i','board-roof'),el('i','board-wall'),el('i','board-eye left'),el('i','board-eye right'),el('i','board-mouth'),el('i','board-cheek left'),el('i','board-cheek right'));
 mascot.append(house);
 const label=el('strong'),sub=el('small'),progress=el('div','board-progress'),fill=el('span');progress.append(fill);copy.append(label,sub,progress);top.append(mascot,copy);
 const list=el('div','board-task-list');b.append(top,list);n.append(b);
 let last='';
 n.boardUpdate=()=>{
  const all=D().chores||[],items=all.filter(c=>isWeek?Number.isInteger(c.weekday):choreForToday(c));
  items.sort((a,b)=>Number(choreDone(a))-Number(choreDone(b))||(isWeek?(a.weekday-b.weekday):0));
  const completed=items.filter(choreDone).length,total=items.length;
  const key=JSON.stringify([dateKey(now()),items.map(c=>[c.id,c.t,c.weekday,c.category,c.doneOn]),completed,total]);
  if(key===last)return;last=key;
  const ratio=total?completed/total:1;
  mascot.dataset.mood=ratio===1?'happy':ratio>0?'hopeful':'waiting';
  label.textContent=!total?'All clear':ratio===1?'Happy home!':ratio>0?'Looking brighter!':isWeek?'A little care this week':'A little help, please';
  sub.textContent=total?completed+' of '+total+' done':isWeek?'No weekly chores scheduled':'No chores due today';
  fill.style.width=ratio*100+'%';
  list.replaceChildren();
  for(const c of items)list.append(boardTaskRow(c,isWeek));
  if(!total)list.append(el('div','board-empty',isWeek?'Add a weekly routine when you’re ready.':'Enjoy your time!'));
 };
 n.boardUpdate();return n;
}
function boardSelect(label,values,initial){
 const wrap=el('label','mod-field'),select=el('select');
 wrap.append(el('span',null,label),select);
 for(const [key,name] of values){const option=el('option',null,name);option.value=key;select.append(option);}
 select.value=String(initial);return {wrap,select};
}
function boardManage(edit=null){
 dialog('Chore routines',true);
 const name=field('Chore','text',edit?.t||'','e.g. Kitchen clean');
 name.input.maxLength=100;
 const schedule=boardSelect('Repeat',[['daily','Every day'],...boardDayNames.map((day,i)=>[String(i),'Every '+day])],Number.isInteger(edit?.weekday)?edit.weekday:'daily');
 const category=boardSelect('Type',Object.entries(boardTypesName),edit?boardCategory(edit):'house');
 const form=el('form','board-form');const submit=button(edit?'Save changes':'Add chore','check',()=>{},'pill-btn primary');submit.type='submit';
 form.append(name.wrap,schedule.wrap,category.wrap,submit);
 if(edit)form.append(button('Cancel','x',()=>boardManage()));
 form.onsubmit=e=>{
  e.preventDefault();const t=name.input.value.trim();if(!t)return name.input.focus();
  const patch={t,category:category.select.value};
  if(schedule.select.value!=='daily')patch.weekday=Number(schedule.select.value);
  if(edit){
   if(edit.weekday!==patch.weekday)edit.doneOn=null;
   Object.assign(edit,patch);if(patch.weekday===undefined)delete edit.weekday;Store.changed();
  }else Store.add('chores',patch);
  renderDock();boardManage();
 };
 body.append(form,el('h3',null,'Your routines'));
 const list=el('div','board-manager-list');body.append(list);
 for(const c of D().chores){
  const r=el('div','board-manager-row');r.append(el('span',null,boardEmoji(c)+' '+c.t),el('small',null,boardDue(c)),
   button('Edit','pencil',()=>boardManage(c)),
   button('Remove','trash-2',()=>{const removed=Store.remove('chores',c.id);renderDock();boardManage();toast('Chore removed',()=>{if(removed)Store.restore('chores',removed);renderDock();boardManage();});}));
  list.append(r);
 }
 if(!D().chores.length)list.append(el('p','muted','Add your first recurring chore above.'));
}
function boardDialog(title){dialog(title,true);modal.querySelector('.mod-sheet').classList.add('board-full');}
function boardTodo(){
 boardDialog('To-do');const form=el('form','board-form'),name=field('New task','text','','What needs doing?');
 name.input.maxLength=100;const add=button('Add','plus',()=>{},'pill-btn primary');add.type='submit';form.append(name.wrap,add);
 form.onsubmit=e=>{e.preventDefault();const t=name.input.value.trim();if(!t)return;Store.add('todos',{t,done:false});renderDock();boardTodo();};
 body.append(form);
 const list=el('div','board-manager-list');body.append(list);
 for(const t of [...D().todos].sort((a,b)=>Number(a.done)-Number(b.done))){
  const row=el('div','board-manager-row'),tick=el('button','board-task'+(t.done?' done':''));
  tick.type='button';tick.setAttribute('aria-pressed',String(!!t.done));tick.append(el('span','board-check',t.done?'✓':''),el('span','board-task-text',t.t));
  tick.onclick=()=>{t.done=!t.done;Store.changed();renderDock();boardTodo();};
  row.append(tick,button('Remove','trash-2',()=>{const removed=Store.remove('todos',t.id);renderDock();boardTodo();toast('Task removed',()=>{if(removed)Store.restore('todos',removed);renderDock();boardTodo();});}));list.append(row);
 }
 if(!D().todos.length)list.append(el('p','muted','Nothing on your to-do list.'));
}
function boardMeals(week=boardWeekStart()){
 boardDialog('Meals');const dates=el('div','board-week-nav');
 dates.append(button('Previous','chevron-left',()=>boardMeals(addDays(week,-7))),el('strong',null,week.toLocaleDateString('en-AU',{day:'numeric',month:'short'})+' – '+addDays(week,6).toLocaleDateString('en-AU',{day:'numeric',month:'short'})),button('Next','chevron-right',()=>boardMeals(addDays(week,7))),button('This week','calendar-days',()=>boardMeals()));
 body.append(dates);
 const list=el('div','board-meal-list');body.append(list);
 const weeks=data.shared.mealWeeks??={};
 for(let i=0;i<7;i++){
  const date=addDays(week,i),key=dateKey(date),row=el('label','board-meal-row');
  const title=el('span');title.append(el('strong',null,date.toLocaleDateString('en-AU',{weekday:'long'})),el('small',null,date.toLocaleDateString('en-AU',{day:'numeric',month:'short'})));
  const input=el('input');input.type='text';input.maxLength=120;input.placeholder='Dinner idea…';input.value=weeks[dateKey(week)]?.[key]?.Dinner?.planned||'';
  input.oninput=()=>{const day=((weeks[dateKey(week)]??={})[key]??={}),meal=day.Dinner??={planned:'',eaten:'',profiles:['All'],ingredients:[],skipped:false};meal.planned=input.value;if(input.value.trim())meal.skipped=false;save();};
  row.classList.toggle('is-today',key===dateKey(now()));row.append(title,input);list.append(row);
 }
}
function boardNode(type){
 if(type==='boardToday'||type==='boardWeek')return boardChoreNode(type);
 const n=el('article','card hub-widget modular-widget board-launch');n.dataset.boardType=type;
 const [label,ico,open]=({boardTasks:['To-do','list-todo',boardTodo],boardMeals:['Meals','chef-hat',()=>boardMeals()],boardCalendar:['Calendar','calendar-days',()=>setPage('calendar')]})[type];
 const tap=el('button','board-launch-button');tap.type='button';tap.append(el('span','board-launch-icon',({boardTasks:'✓',boardMeals:'🍜',boardCalendar:'📅'})[type]),el('strong',null,label));const hint=el('small');tap.append(hint);tap.onclick=open;n.append(tap);
 n.boardUpdate=()=>{const date=now();if(type==='boardTasks'){const count=D().todos.filter(t=>!t.done).length;hint.textContent=count?count+' open':'All clear';}else if(type==='boardMeals'){hint.textContent=data.shared.mealWeeks?.[dateKey(boardWeekStart(date))]?.[dateKey(date)]?.Dinner?.planned||'Plan dinner';}else {const count=eventsOn(date).filter(e=>!e.private&&e.cat!=='baby').length;hint.textContent=count?count+' today':'Nothing today';}};
 n.boardUpdate();return n;
}
function boardRefresh(){for(const n of Object.values(nodes))if(n.parentElement===grid)n.boardUpdate?.();}
function boardMenu(){
 dialog('Pages',true);
 const list=el('div','board-page-list');body.append(list);
 list.append(button('Household','house',()=>{closeDialog();setPage('home');}),button('Calendar','calendar-days',()=>{closeDialog();setPage('calendar');}));
 for(const p of data.pages.filter(p=>p.id!=='home'))list.append(button(p.name,p.ico,()=>{closeDialog();setPage(p.id);}));
 const actions=el('div','mod-action-row');actions.append(button('Add page','plus',newPage));
 if(current())actions.append(button('Add widget','plus',widgetPicker));
 if(current()&&pageId!=='home')actions.append(button('Page settings','pencil',pageSettings));
 actions.append(button('Chore routines','check',()=>boardManage()));body.append(actions);
}
function boardNav(){
 const rail=$('rail');rail.hidden=true;
 const group=(header,calendar)=>{
  if(!header)return;
  let bar=header.querySelector('.board-navigation');if(!bar){bar=el('div','board-navigation');header.append(bar);}
  bar.replaceChildren();
  if(calendar||pageId!=='home')bar.append(button('Home','house',()=>setPage('home')));
  bar.append(button('Pages','layout-grid',boardMenu),button(data.profiles[data.activeProfile].name,'user-round',()=>window.ProfileLanding?.show()),ib('Settings','settings',settings,'board-settings'));
 };
 group(document.querySelector('.liquid-page-heading'),false);group(document.querySelector('.calendar-header'),true);
}

return{init,showPage,renderNav,refresh,layout:renderGrid,profiles:profileInfo,chooseProfile,updateProfile,activeProfile:()=>data?.activeProfile,busy:()=>editing||drag||!!modal&&!modal.hidden};
})();
