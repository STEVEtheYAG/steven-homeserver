(() => {
  // In-app touchscreen keyboard
  const keyboard=document.createElement('div');
  keyboard.id='wall-keyboard';
  keyboard.hidden=true;
  document.body.append(keyboard);

  let active=null,shift=false,symbols=false;

  function editable(el){
    return el &&
      !el.disabled && !el.readOnly &&
      (
        el.tagName==='TEXTAREA' ||
        (el.tagName==='INPUT' &&
         ['text','search','email','url','tel','password','number'].includes(el.type))
      );
  }

  function hide(){
    keyboard.hidden=true;
    document.documentElement.classList.remove('wall-keyboard-open');
    active=null;
  }

  function editText(text,backspace=false){
    if(!active?.isConnected)return;

    const field=active,value=field.value;
    let start=field.selectionStart??value.length;
    let end=field.selectionEnd??value.length;

    if(backspace&&start===end)start=Math.max(0,start-1);

    const result=value.slice(0,start)+text+value.slice(end);

    if(field.maxLength>0&&result.length>field.maxLength)return;

    try{
      field.setRangeText(text,start,end,'end');
    }catch{
      field.value=result;
    }

    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.focus({preventScroll:true});
  }

  function press(key) {
    if(!active)return;

    if(key==='shift'){shift=!shift;render();return;}
    if(key==='symbols'){symbols=!symbols;render();return;}
    if(key==='back'){editText('',true);return;}

    if(key==='done'){
      active.dispatchEvent(new Event('change',{bubbles:true}));
      active.blur();
      hide();
      return;
    }

    editText(key==='space'?' ':key==='enter'?'\n':key);

    if(shift){shift=false;render();}
  }

  function render(){
    keyboard.replaceChildren();

    const numeric=active?.type==='number'||active?.inputMode==='numeric';
    let rows;

    if(numeric){
      rows=[
        ['1','2','3'],['4','5','6'],['7','8','9'],
        ['-','0','.'],['back','done']
      ];
    }else if(symbols){
      rows=[
        [...'1234567890','back'],
        [...'!@#$%^&*()'],
        ['-','_','=','+','[',']','{','}','/','?'],
        ['symbols','space',',','.','done']
      ];
    }else{
      rows=[
        [...'1234567890','back'],
        [...'qwertyuiop'],
        [...'asdfghjkl'],
        ['shift',...'zxcvbnm',',','.'],
        ['symbols','@','space','-','done']
      ];
    }

    const labels={
      back:'⌫',done:'Done',space:'Space',
      shift:'⇧',symbols:symbols?'ABC':'?123',enter:'↵'
    };

    for(const row of rows){
      const div=document.createElement('div');
      div.className='wall-key-row';

      for(let key of row){
        if(shift&&key.length===1)key=key.toUpperCase();

        const b=document.createElement('button');
        b.type='button';
        b.textContent=labels[key]||key;

        if(labels[key])b.classList.add('special');
        if(key==='space')b.classList.add('space');

        b.addEventListener('pointerdown',e=>{
          e.preventDefault();press(key);
        });

        b.addEventListener('click',e=>{
          if(e.detail===0)press(key);
        });

        div.append(b);
      }

      keyboard.append(div);
    }

    if(active?.tagName==='TEXTAREA'){
      const b=document.createElement('button');
      b.type='button';
      b.textContent='New line ↵';
      b.onpointerdown=e=>{e.preventDefault();press('enter');};
      keyboard.append(b);
    }
  }

  function show(field){
    if(!editable(field))return;
    if(active===field&&!keyboard.hidden)return;

    active=field;
    shift=false;
    symbols=false;

    const dialog=field.closest('dialog[open]');
    (dialog||document.body).append(keyboard);

    keyboard.hidden=false;
    document.documentElement.classList.add('wall-keyboard-open');
    render();

    requestAnimationFrame(()=>{
      const h=keyboard.getBoundingClientRect().height+16;
      document.documentElement.style.setProperty(
        '--wall-keyboard-height',h+'px'
      );

      if(field.getBoundingClientRect().bottom>
         keyboard.getBoundingClientRect().top-10){
        field.scrollIntoView({block:'center',behavior:'smooth'});
      }
    });
  }

  document.addEventListener('focusin',e=>{
    if(editable(e.target))show(e.target);
    else if(!keyboard.contains(e.target))hide();
  });

  document.addEventListener('pointerdown',e=>{
    if(editable(e.target))setTimeout(()=>show(e.target),0);
  });

  // Physical touchscreen accuracy test
  function openTest(){
    if(document.getElementById('touch-diagnostics'))return;
    hide();

    const d=document.createElement('dialog');
    d.id='touch-diagnostics';
    d.innerHTML=`
      <header>
        <strong>Touch accuracy test</strong>
        <button>Close ×</button>
      </header>
      <div class="touch-report">Tap the centre of each target.</div>
      <div class="touch-target"></div>
      <div class="touch-dot" hidden></div>
    `;

    document.body.append(d);
    d.showModal();

    const points=[[12,22],[88,22],[50,50],[12,80],[88,80]];
    const target=d.querySelector('.touch-target');
    const dot=d.querySelector('.touch-dot');
    const report=d.querySelector('.touch-report');

    let i=0,busy=false,results=[];

    function next(){
      if(i>=points.length){
        target.hidden=true;
        report.textContent='Test complete. '+results.join(' | ');
        return;
      }

      target.style.left=points[i][0]+'%';
      target.style.top=points[i][1]+'%';
      target.hidden=false;
      dot.hidden=true;

      report.textContent='Touch target '+(i+1)+' of '+points.length+
        (results.length?' · '+results.at(-1):'');
    }

    d.addEventListener('pointerdown',e=>{
      if(e.target.closest('button')||busy||i>=points.length)return;

      const r=target.getBoundingClientRect();
      const dx=Math.round(e.clientX-(r.left+r.width/2));
      const dy=Math.round(e.clientY-(r.top+r.height/2));

      dot.style.left=e.clientX+'px';
      dot.style.top=e.clientY+'px';
      dot.hidden=false;

      results.push('Δx '+dx+'px, Δy '+dy+'px');
      report.textContent=results.at(-1)+' · '+e.pointerType;

      busy=true;
      setTimeout(()=>{i++;busy=false;next();},1200);
    });

    d.querySelector('button').onclick=()=>d.close();
    d.addEventListener('close',()=>d.remove());
    next();
  }

  window.TouchCheck={open:openTest};

  document.addEventListener('keydown',e=>{
    if(e.key==='F8'){
      e.preventDefault();
      openTest();
    }
    if(e.key==='Escape')hide();
  });
})();
