(() => {
  const landing=document.createElement('section');
  landing.id='profile-landing';
  landing.hidden=true;
  document.body.append(landing);

  function avatar(profile) {
    const circle=document.createElement('span');
    circle.className='profile-avatar';
    circle.style.setProperty('--profile-accent',profile.color);

    if(profile.avatar){
      const img=document.createElement('img');
      img.src=profile.avatar;
      img.alt='';
      circle.append(img);
    }else{
      circle.textContent=profile.symbol||profile.name.charAt(0).toUpperCase();
    }

    return circle;
  }

  function dateText(){
    return new Intl.DateTimeFormat('en-AU',{
      timeZone:'Australia/Melbourne',
      weekday:'long',
      day:'numeric',
      month:'long'
    }).format(new Date());
  }

  function show(){
    landing.replaceChildren();

    const info=document.createElement('div');
    info.className='profile-basic-info';

    const date=document.createElement('div');
    date.id='profile-date';
    date.textContent=dateText();

    const weather=window.WallWeather.view(true);

    info.append(date,weather);

    const group=document.createElement('div');
    group.className='profile-choices';

    Hub.profiles().forEach(profile=>{
      const btn=document.createElement('button');
      btn.className='profile-choice';
      btn.setAttribute('aria-label','Open '+profile.name+"'s dashboard");

      const name=document.createElement('span');
      name.className='profile-name';
      name.textContent=profile.name;

      btn.append(avatar(profile),name);

      btn.onclick=()=>{
        if(!Hub.chooseProfile(profile.id))return;
        landing.hidden=true;
        landing.replaceChildren();
        document.documentElement.classList.remove('profile-choosing');
      };

      group.append(btn);
    });

    landing.append(info,group);
    document.documentElement.classList.add('profile-choosing');
    landing.hidden=false;
  }

  function edit(){
    const profile=Hub.profiles().find(p=>p.id===Hub.activeProfile());
    if(!profile)return;

    const dialog=document.createElement('dialog');
    dialog.id='profile-editor';

    dialog.innerHTML=`
      <h2>Edit your profile</h2>
      <div class="profile-preview"></div>
      <label>Profile name<input class="profile-name-input" maxlength="30"></label>
      <div class="profile-symbols"></div>
      <label class="profile-upload">
        Upload avatar
        <input type="file" accept="image/*">
      </label>
      <div class="profile-editor-status"></div>
      <div class="profile-editor-actions">
        <button class="profile-cancel">Cancel</button>
        <button class="profile-save">Save profile</button>
      </div>
    `;

    document.body.append(dialog);

    const name=dialog.querySelector('.profile-name-input');
    const preview=dialog.querySelector('.profile-preview');
    const symbols=dialog.querySelector('.profile-symbols');
    const status=dialog.querySelector('.profile-editor-status');

    let image=profile.avatar;
    let symbol=profile.symbol;
    name.value=profile.name;

    function updatePreview(){
      preview.replaceChildren(avatar({
        ...profile,name:name.value||profile.name,
        avatar:image,symbol
      }));
    }

    for(const item of ['','✦','☾','★','♡','☀','✿','🐾']){
      const b=document.createElement('button');
      b.textContent=item||'Aa';
      b.title=item?'Use '+item:'Use initials';
      b.onclick=()=>{
        image='';symbol=item;updatePreview();
      };
      symbols.append(b);
    }

    name.oninput=updatePreview;

    dialog.querySelector('input[type=file]').onchange=event=>{
      const file=event.target.files[0];
      if(!file)return;

      const img=new Image();
      const url=URL.createObjectURL(file);

      img.onload=()=>{
        const canvas=document.createElement('canvas');
        canvas.width=224;canvas.height=224;

        const size=Math.min(img.naturalWidth,img.naturalHeight);

        canvas.getContext('2d').drawImage(
          img,(img.naturalWidth-size)/2,
          (img.naturalHeight-size)/2,size,size,
          0,0,224,224
        );

        image=canvas.toDataURL('image/jpeg',.85);
        symbol='';
        URL.revokeObjectURL(url);
        updatePreview();
      };

      img.onerror=()=>{
        URL.revokeObjectURL(url);
        status.textContent='Could not open that image.';
      };

      img.src=url;
    };

    dialog.querySelector('.profile-cancel').onclick=()=>dialog.close();

    dialog.querySelector('.profile-save').onclick=()=>{
      if(Hub.updateProfile(profile.id,{
        name:name.value,avatar:image,symbol
      }))dialog.close();
      else status.textContent='Could not save profile. Try a smaller image.';
    };

    dialog.addEventListener('close',()=>dialog.remove());
    updatePreview();
    dialog.showModal();
  }

  window.ProfileLanding={show,edit};

  let retries=0;

  function ready(){
    if(typeof Hub!=='undefined'&&Hub.profiles?.().length){
      return;
    }else if(retries++<100){
      setTimeout(ready,100);
    }
  }

  setInterval(()=>{
    const date=document.getElementById('profile-date');
    if(date)date.textContent=dateText();
  },60000);

  ready();
})();
