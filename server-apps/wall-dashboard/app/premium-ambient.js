
(()=>{
 const ambient=document.querySelector('#ambient,.ambient');
 if(!ambient||ambient.querySelector('.premium-ambient-face'))return;

 ambient.classList.add('premium-ambient');

 const face=document.createElement('div');
 face.className='premium-ambient-face';

 const clock=document.createElement('div');
 clock.className='premium-ambient-clock';

 const date=document.createElement('div');
 date.className='premium-ambient-date';

 const weather=document.createElement('div');
 weather.className='premium-ambient-weather';

 const hint=document.createElement('div');
 hint.className='premium-ambient-hint';
 hint.textContent='Tap to wake';

 face.append(clock,date,weather,hint);
 ambient.append(face);

 const tz='Australia/Melbourne';

 const timeFormat=new Intl.DateTimeFormat('en-AU',{
  timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 });

 const dateFormat=new Intl.DateTimeFormat('en-AU',{
  timeZone:tz,weekday:'long',day:'numeric',month:'long'
 });

 const hourFormat=new Intl.DateTimeFormat('en-AU',{
  timeZone:tz,hour:'numeric',hourCycle:'h23'
 });

 function update(){
  const now=new Date();
  const hour=Number(hourFormat.format(now));

  ambient.classList.toggle('premium-night',hour>=20||hour<6);

  clock.textContent=timeFormat.format(now);
  date.textContent=dateFormat.format(now);

  const temp=document.getElementById('wx-temp')?.textContent?.trim();

  weather.hidden=!temp||!/[0-9]/.test(temp);
  if(!weather.hidden)weather.textContent=temp+' outside';
 }

 update();
 setInterval(update,10000);
})();
