(()=>{'use strict';
const $=i=>document.getElementById(i),pad=[...document.querySelectorAll('#pad button')];let pin='',busy=false,t;
const say=m=>$('say').textContent=m,dots=()=>$('dots').textContent='•'.repeat(pin.length),lock=v=>{busy=v;pad.forEach(b=>b.disabled=v)};
function wait(s){clearTimeout(t);if(s<=0){lock(false);return say('Enter the PIN')}lock(true);say(`Too many tries. Wait ${s>=60?`${Math.ceil(s/60)} min`:`${s} seconds`}.`);t=setTimeout(()=>wait(s-1),1000)}
async function go(){if(busy||!pin)return;lock(true);say('Checking…');const p=pin;pin='';dots();
 try{const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json','X-Wall':'1'},body:JSON.stringify({pin:p}),signal:AbortSignal.timeout(10000)}),d=await r.json();
  if(r.ok)return location.reload();if(d.wait)return wait(d.wait);lock(false);say(d.error||'That didn’t work. Try again.')}
 catch{lock(false);say('Can’t reach the server. Try again.')}}
function press(k){if(busy)return;if(k==='go')return go();if(k==='del')pin=pin.slice(0,-1);else if(pin.length<12)pin+=k;dots()}
$('pad').addEventListener('click',e=>{const b=e.target.closest('button');if(b)press(b.dataset.k||b.textContent)});
addEventListener('keydown',e=>{if(/^\d$/.test(e.key))press(e.key);else if(e.key==='Backspace')press('del');else if(e.key==='Enter'&&e.target.tagName!=='BUTTON')go()});
fetch('/api/login').then(r=>r.json()).then(d=>{if(!d.ready){lock(true);say('No PIN yet. On the server, run: bash ~/family-wall/scripts/pin.sh')}}).catch(()=>{});
})();
