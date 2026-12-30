/* Compact live weather; uses the dashboard's existing Open-Meteo request. */
(()=>{
 let nowWeather=null,days=null,stale=false;
 const views=new Set();
 const glyph={sun:'☀️',moon:'🌙','cloud-sun':'🌤️',cloud:'☁️','cloud-fog':'🌫️','cloud-rain':'🌧️',snowflake:'❄️','cloud-lightning':'⛈️'};
 const names={sun:'Sunny',moon:'Clear night','cloud-sun':'Partly cloudy',cloud:'Cloudy','cloud-fog':'Fog','cloud-rain':'Rain',snowflake:'Snow','cloud-lightning':'Thunderstorms'};
 const temp=v=>Number.isFinite(v)?Math.round(v)+'°':'—';
 function refresh(view){
  view.replaceChildren();const w=nowWeather;view.dataset.sky=w?.ico==='moon'?'night':w?.ico.includes('rain')||w?.ico.includes('lightning')?'rain':w?.ico.includes('cloud')?'cloud':'clear';
  const top=el('div','wall-wx-top'),info=el('div','wall-wx-info');
  info.append(el('strong','wall-wx-place','Carrum Downs'),el('span','wall-wx-temperature',w?temp(w.t):'—'),el('span','wall-wx-condition',w?(names[w.ico]||'Weather'):(stale?'Weather unavailable':'Getting weather…')));
  if(stale&&w)info.append(el('small',null,'Last updated forecast'));
  const side=el('div','wall-wx-side');side.append(el('span','wall-wx-icon',w?glyph[w.ico]||'☁️':'☁️'),el('span','wall-wx-range',w?'H '+temp(w.hi)+'  L '+temp(w.lo):''));
  top.append(info,side);view.append(top);
  if(view.dataset.compact==='1')return;
  if(w)view.append(el('p','wall-wx-wind','Wind '+w.wind+' km/h '+w.dir));
  if(!days?.time?.length)return;
  const forecast=el('div','wall-wx-forecast');
  const min=Math.min(...days.temperature_2m_min),max=Math.max(...days.temperature_2m_max),span=Math.max(1,max-min);
  for(let i=0;i<days.time.length;i++){
   const day=el('div','wall-wx-day'),date=new Date(days.time[i]+'T12:00:00'),lo=days.temperature_2m_min[i],hi=days.temperature_2m_max[i];
   const track=el('div','wall-wx-track'),fill=el('span');
   if(Number.isFinite(lo)&&Number.isFinite(hi)){fill.style.left=(lo-min)/span*100+'%';fill.style.width=Math.max(3,(hi-lo)/span*100)+'%';}track.append(fill);
   day.append(el('strong',null,i===0?'Today':date.toLocaleDateString('en-AU',{weekday:'short'})),el('span','wall-wx-day-icon',glyph[wxIcon(days.weather_code[i])]||'☁️'),el('span',null,temp(lo)),track,el('strong',null,temp(hi)));forecast.append(day);
  }
  view.append(forecast);
 }
 function update(){for(const view of views){if(view.isConnected)refresh(view);else views.delete(view);}}
 function detail(){
  let dialog=document.getElementById('wall-wx-detail');if(dialog?.open)return;
  if(!dialog){dialog=el('dialog','wall-wx-dialog');dialog.id='wall-wx-detail';document.body.append(dialog);}
  const close=el('button','wall-wx-close','Close ×');close.type='button';close.onclick=()=>dialog.close();
  dialog.replaceChildren(close,view(false));dialog.showModal();
 }
 function view(compact){
  const node=el(compact?'button':'div','wall-weather'+(compact?' compact':' full'));node.dataset.compact=compact?'1':'0';
  if(compact){node.type='button';node.setAttribute('aria-label','Open local weather forecast');node.onclick=detail;}
  views.add(node);refresh(node);return node;
 }
 const setup=Liquid.setupHeader;
 Liquid.setupHeader=header=>{setup(header);header.querySelector('.liquid-header-status').append(view(true));};
 const originalUpdate=Liquid.updateWeather;
 Liquid.updateWeather=(w,d)=>{originalUpdate(w,d);nowWeather=w;days=d;stale=false;update();};
 const originalOffline=Liquid.offlineWeather;
 Liquid.offlineWeather=()=>{originalOffline();stale=true;update();};
 window.WallWeather={view,detail};
})();
