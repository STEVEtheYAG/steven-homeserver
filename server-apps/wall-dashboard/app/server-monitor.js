/* Read-only server monitoring. The browser only fetches a sanitized JSON file. */
const ServerMonitor=(()=>{
const types=new Set(['server','serverCpu','serverRam','serverDisk','serverNet','dockerStack','serverLinks']);
let snapshot=null,error=false,loading=false,started=false,history=[],lastAt=null;
const hosts=new Set();
const sampleMode=new URLSearchParams(location.search).has('serverdemo');
const GiB=1024**3,TiB=1024**4;
const num=x=>typeof x==='number'&&Number.isFinite(x);
const bytes=n=>num(n)?n>=TiB?(n/TiB).toFixed(1)+' TiB':n>=GiB?(n/GiB).toFixed(1)+' GiB':n>=1024**2?(n/1024**2).toFixed(0)+' MiB':n>=1024?(n/1024).toFixed(0)+' KiB':n+' B':'—';
const rate=n=>num(n)?n>=125000?(n*8/1000000).toFixed(2)+' Mbps':(n*8/1000).toFixed(0)+' kbps':'—';
const percent=n=>num(n)?Math.round(n)+'%':'—';
const duration=n=>{if(!num(n))return '—';let d=Math.floor(n/86400),h=Math.floor(n%86400/3600),m=Math.floor(n%3600/60);return d?d+'d '+h+'h':h?h+'h '+m+'m':m+'m';};
const clamp=n=>Math.max(0,Math.min(100,Number(n)||0));
const status=(s)=>s?.health==='unhealthy'?'unhealthy':s?.health==='starting'?'starting':s?.state==='running'?'running':s?.state||'unknown';
const demoNames=['wall-touchscreen-dashboard','plex','duplicati','bazarr','radarr','sonarr','homarr','prowlarr','uptime-kuma','tautulli','portainer','flaresolverr','qbittorrent','seerr'];
function demo(){return {schema:1,sample:true,collected_at:new Date().toISOString(),hostname:'homeserver',uptime:600,cpu:{model:'Intel Core i5-8500',cores:6,percent:15,temperature:48,load:[2.13,2.16,1.62]},memory:{total:7.036*GiB,used:3.5*GiB,available:3.5*GiB,swap_total:4*GiB,swap_used:24576},disks:[{label:'System',path:'/',mounted:true,total:98*GiB,used:23*GiB,available:71*GiB,percent:25},{label:'Plex media',path:'/mnt/plex',mounted:true,total:11*TiB,used:9.1*TiB,available:1.9*TiB,percent:84}],network:{interface:'enp0s31f6',rx_rate:240000,tx_rate:130000,rx_total:1.4*GiB,tx_total:.7*GiB},docker:{available:true,containers:demoNames.map((name,i)=>({name,state:'running',health:['homarr','uptime-kuma'].includes(name)?'healthy':'not configured',status:'Up 10 minutes',project:i?'arrstack':'wall-dashboard',cpu:([0,.63,.01,.19,.16,.13,.37,.08,.77,.04,0,.02,.10,0][i])+'%',memory:([6.8,220.5,116.7,225.9,167.7,276.3,320.9,135.8,169.4,99.4,23.0,72.9,85.4,270.2][i])+'MiB / 7.036GiB',memory_percent:([.1,3.1,1.6,3.1,2.3,3.8,4.5,1.9,2.4,1.4,.3,1,1.2,3.8][i])+'%'}))}};}
function timestamp(){if(!snapshot)return 'Waiting for collector';if(snapshot.sample)return 'Preview data · not live';const seconds=Math.max(0,Math.floor((Date.now()-Date.parse(snapshot.collected_at))/1000));return seconds>60?'Stale · '+Math.round(seconds/60)+'m ago':error?'Connection interrupted · '+seconds+'s ago':'Live · '+seconds+'s ago';}
function fresh(){return snapshot&&!snapshot.sample&&!error&&Date.now()-Date.parse(snapshot.collected_at)<60000;}
function addMetricHistory(s){if(s.collected_at===lastAt)return;lastAt=s.collected_at;history.push({cpu:s.cpu?.percent,ram:s.memory?.total?100*s.memory.used/s.memory.total:null,rx:s.network?.rx_rate,tx:s.network?.tx_rate});if(history.length>50)history.shift();}
async function poll(){
 if(loading||!Array.from(hosts).some(h=>h.isConnected&&!h.closest('[hidden]')))return;
 loading=true;
 try{
  if(sampleMode){snapshot=demo();error=false;}
  else{const res=await fetch('monitoring/metrics.json',{cache:'no-store'});if(!res.ok)throw Error('No metrics');const next=await res.json();if(next.schema!==1||!Number.isFinite(Date.parse(next.collected_at)))throw Error('Bad metrics');snapshot=next;error=false;}
  addMetricHistory(snapshot);
 }catch{error=true;}finally{loading=false;renderAll();}
}
function start(){if(started)return;started=true;setInterval(poll,5000);setInterval(()=>{for(const h of hosts){const mark=h.querySelector('.server-fresh');if(mark&&h._type!=='serverLinks'){mark.textContent=timestamp();mark.dataset.fresh=fresh()?'yes':'no';}}},1000);}
function bar(n,warn=80){const track=el('div','server-meter'),fill=el('div');fill.style.width=clamp(n)+'%';fill.dataset.level=n>=90?'critical':n>=warn?'warning':'normal';track.append(fill);return track;}
function line(label,value,cls=''){const r=el('div','server-line '+cls);r.append(el('span',null,label),el('b',null,value));return r;}
function number(label,v){const r=el('div','server-big');r.append(el('strong',null,v),el('span',null,label));return r;}
function spark(key){const c=el('canvas','server-spark');c.width=300;c.height=54;c.setAttribute('aria-label','Recent '+key+' trend');const ctx=c.getContext('2d'),vals=history.map(h=>h[key]);const good=vals.filter(num);if(good.length<2)return c;let max=key==='cpu'||key==='ram'?100:Math.max(...good,1);ctx.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--accent')||'#72d3ed';ctx.lineWidth=2;ctx.lineJoin='round';ctx.beginPath();let began=false;vals.forEach((v,i)=>{if(!num(v)){began=false;return;}const x=3+i/Math.max(1,vals.length-1)*(c.width-6),y=c.height-3-(v/max)*(c.height-6);if(began)ctx.lineTo(x,y);else ctx.moveTo(x,y);began=true;});ctx.stroke();return c;}
function empty(){const x=el('div','server-empty');x.append(icon('activity',30),el('b',null,'No live server data'),el('p','muted','Start the metrics collector on Ubuntu.'));return x;}
const links=[['Homarr','http',7575,'layout-grid'],['Plex activity','http',8181,'play'],['Uptime Kuma','http',3001,'heart-pulse'],['Portainer','https',9443,'briefcase'],['Duplicati','http',8200,'clock'],['Seerr','http',5055,'play'],['Radarr','http',7878,'play'],['Sonarr','http',8989,'play'],['Bazarr','http',6767,'list-todo'],['Prowlarr','http',9696,'globe'],['qBittorrent','http',8080,'arrow-down']];
function serviceLinks(b){const g=el('div','server-links-grid');const host=location.hostname||'192.168.0.215';for(const [label,protocol,port,ico] of links){const a=el('a','server-link');a.href=protocol+'://'+host+':'+port;a.target='_blank';a.rel='noopener noreferrer';a.title=label+' · '+port;a.append(icon(ico,19),el('span',null,label),icon('external',13));g.append(a);}b.append(g,el('small','muted','Opens each service in a new tab.'));}
function dockerTable(b,s,h){
 const d=s.docker;if(!d?.available){b.append(el('p','server-empty','Docker metrics unavailable. Check collector permissions.'));return;}
 const list=d.containers||[],running=list.filter(c=>c.state==='running').length,bad=list.filter(c=>c.state!=='running'||c.health==='unhealthy').length,checks=list.filter(c=>c.health==='healthy').length;
 const summary=el('div','server-docker-summary');summary.append(el('span','server-pill good',running+' running'),el('span','server-pill '+(bad?'bad':'neutral'),bad+' issues'),el('span','server-pill neutral',checks+' health checks OK'),el('span','server-pill neutral',new Set(list.map(c=>c.project)).size+' projects'));
 const controls=el('div','server-table-controls');const search=el('input');search.type='search';search.placeholder='Find container';search.setAttribute('aria-label','Find container');search.value=h._query||'';const sel=el('select');sel.setAttribute('aria-label','Sort containers');['Name','CPU','Memory','Status'].forEach(v=>{const o=el('option',null,v);o.value=v;sel.append(o)});sel.value=h._sort||'Name';controls.append(search,sel);
 const table=el('div','server-table'),head=el('div','server-table-row server-table-head');for(const x of ['Container','Status','CPU','RAM'])head.append(el('span',null,x));table.append(head);
 const rows=el('div','server-table-rows');table.append(rows);
 const render=()=>{h._query=search.value;h._sort=sel.value;const q=search.value.toLowerCase();let items=list.filter(c=>(c.name+' '+c.project+' '+c.status).toLowerCase().includes(q));items.sort((a,b)=>sel.value==='CPU'?(parseFloat(b.cpu)||0)-(parseFloat(a.cpu)||0):sel.value==='Memory'?(parseFloat(b.memory_percent)||0)-(parseFloat(a.memory_percent)||0):sel.value==='Status'?status(a).localeCompare(status(b)):a.name.localeCompare(b.name));rows.replaceChildren();for(const c of items){const r=el('div','server-table-row'),name=el('div','server-container-name');name.append(el('b',null,c.name),el('small',null,c.project));const st=el('span','server-state',status(c));st.dataset.state=status(c);st.title=c.status+' · health: '+c.health;const ram=c.memory?c.memory.split(' / ')[0].trim():'—';r.append(name,st,el('span',null,c.cpu||'—'),el('span',null,ram));rows.append(r);}if(!items.length)rows.append(el('p','muted','No matching containers.'));};
 search.oninput=render;sel.onchange=render;render();b.append(summary,controls,table);if(d.stats_error)b.append(el('small','muted','Resource statistics unavailable; container states are still shown.'));
}
function render(h){
 if(h._type==='dockerStack'&&h.contains(document.activeElement)&&document.activeElement?.matches('input,select'))return;
 const b=h.querySelector('.server-content'),mark=h.querySelector('.server-fresh'),s=snapshot,oldScroll=b.querySelector('.server-table-rows')?.scrollTop||0,bodyScroll=b.scrollTop;
 mark.textContent=timestamp();mark.dataset.fresh=fresh()?'yes':'no';b.replaceChildren();
 if(h._type==='serverLinks'){serviceLinks(b);mark.textContent='Local services';return;}
 if(!s){b.append(empty());return;}
 const cpu=s.cpu||{},mem=s.memory||{},nic=s.network;
 if(h._type==='server'){
  const count=s.docker?.containers?.length||0,run=(s.docker?.containers||[]).filter(c=>c.state==='running').length;
  b.append(number('Uptime',duration(s.uptime)),line('Host',s.hostname||'—'),line('Containers',s.docker?.available?run+' / '+count+' running':'Docker unavailable'),line('Load average',(cpu.load||[]).map(x=>Number(x).toFixed(2)).join(' · ')||'—'));
 }else if(h._type==='serverCpu'){
  b.append(number('CPU utilisation',percent(cpu.percent)),bar(cpu.percent,85),line('Cores',num(cpu.cores)?String(cpu.cores):'—'),line('Temperature',num(cpu.temperature)?cpu.temperature.toFixed(0)+'°C':'Not available'),el('small','muted server-cpu-model',cpu.model||'—'),spark('cpu'));
 }else if(h._type==='serverRam'){
  const pct=mem.total?100*mem.used/mem.total:null;b.append(number('RAM in use',percent(pct)),bar(pct,85),line('Used / total',bytes(mem.used)+' / '+bytes(mem.total)),line('Available',bytes(mem.available)),line('Swap used',bytes(mem.swap_used)),spark('ram'));
 }else if(h._type==='serverDisk'){
  for(const disk of s.disks||[]){const box=el('div','server-disk');box.append(line(disk.label, disk.mounted?percent(disk.percent):'Not mounted'));if(disk.mounted)box.append(bar(disk.percent),line(bytes(disk.used)+' used',bytes(disk.available)+' free'),el('small','muted',disk.path));else box.append(el('small','muted',disk.path));b.append(box);}
 }else if(h._type==='serverNet'){
  if(!nic)b.append(el('p','muted','No default network interface detected.'));
  else b.append(number('Download',rate(nic.rx_rate)),line('Upload',rate(nic.tx_rate)),line('Interface',nic.interface),line('Received / sent',bytes(nic.rx_total)+' / '+bytes(nic.tx_total)),spark('rx'));
 }else if(h._type==='dockerStack'){dockerTable(b,s,h);const r=b.querySelector('.server-table-rows');if(r)r.scrollTop=oldScroll;}b.scrollTop=bodyScroll;
}
function renderAll(){for(const h of hosts)render(h);}
function create(type){const h=el('div','server-widget'),b=el('div','server-content'),mark=el('small','server-fresh');h._type=type;h.append(b,mark);hosts.add(h);render(h);start();requestAnimationFrame(poll);return h;}
function preview(type,d){const box=el('div','widget-preview server-preview'),head=el('div','preview-title');head.append(icon(d[1],17),el('b',null,d[0]));box.append(head);const sample={server:['2h 14m','Uptime'],serverCpu:['24%','CPU usage'],serverRam:['49%','Memory used'],serverDisk:['84%','Media volume'],serverNet:['12 Mbps','Download'],dockerStack:['14 running','Docker containers'],serverLinks:['Homarr · Plex','Service shortcuts']}[type];box.append(el('strong','preview-number',sample[0]),el('small',null,sample[1]));if(['serverCpu','serverRam','serverDisk'].includes(type))box.append(bar(type==='serverDisk'?84:type==='serverRam'?49:24));return box;}
return {has:type=>types.has(type),create,preview,poll};
})();
