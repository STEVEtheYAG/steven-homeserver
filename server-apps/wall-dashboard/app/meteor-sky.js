(() => {
  if (document.getElementById('meteor-backdrop')) return;

  const scenes = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mount(parent, ambient = false) {
    const canvas = document.createElement('canvas');
    canvas.className = 'astral-meteor-canvas';
    if (!ambient) canvas.id = 'meteor-backdrop';
    parent.prepend(canvas);

    const ctx = canvas.getContext('2d');
    const scene = {canvas, ctx, ambient, w:0, h:0};
    scenes.push(scene);

    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio, 1.5);

      scene.w = r.width;
      scene.h = r.height;
      canvas.width = r.width * dpr;
      canvas.height = r.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (reduced) paint(scene, 11);
    }

    new ResizeObserver(resize).observe(canvas);
    resize();
  }

  function trail(ctx,x,y,dx,dy,length,width,color,alpha) {
    const tx = x-dx*length;
    const ty = y-dy*length;
    const gradient = ctx.createLinearGradient(tx,ty,x,y);

    gradient.addColorStop(0,`rgba(${color},0)`);
    gradient.addColorStop(.35,`rgba(${color},.12)`);
    gradient.addColorStop(.8,`rgba(${color},.65)`);
    gradient.addColorStop(1,'rgba(240,249,255,.98)');

    ctx.save();
    ctx.lineCap='round';
    ctx.strokeStyle=gradient;

    for (const [factor,opacity] of [[12,.07],[5,.16],[2,.45],[1,1]]) {
      ctx.globalAlpha=alpha*opacity;
      ctx.lineWidth=width*factor;
      ctx.beginPath();
      ctx.moveTo(tx,ty);
      ctx.quadraticCurveTo(
        (tx+x)/2-dy*18,
        (ty+y)/2+dx*18,
        x,y
      );
      ctx.stroke();
    }

    ctx.globalAlpha=alpha;
    const glow=ctx.createRadialGradient(x,y,0,x,y,width*12);
    glow.addColorStop(0,'rgba(255,255,255,.95)');
    glow.addColorStop(.14,`rgba(${color},.65)`);
    glow.addColorStop(1,`rgba(${color},0)`);
    ctx.fillStyle=glow;
    ctx.beginPath();
    ctx.arc(x,y,width*12,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  }

  function paint(scene,time) {
    const {ctx,w,h,ambient}=scene;
    if (!w || !h) return;

    ctx.clearRect(0,0,w,h);

    // Softly twinkling stars
    for(let i=0;i<55;i++) {
      const x=(Math.sin(i*127.1)*43758.55)%1;
      const y=(Math.sin(i*311.7)*18273.23)%1;
      const px=Math.abs(x)*w;
      const py=Math.abs(y)*h;
      const a=.14+.22*(1+Math.sin(time*.5+i))/2;
      ctx.fillStyle=`rgba(209,230,255,${a})`;
      ctx.beginPath();
      ctx.arc(px,py,i%5===0?1.1:.55,0,Math.PI*2);
      ctx.fill();
    }

    // Slow cinematic meteor crossing
    const p=((time+10)%36)/25;
    if(p>=1) return;

    const fade=Math.min(1,p*8,(1-p)*8);
    const alpha=fade*(ambient?1:.72);

    const x=w*(.08+.90*p);
    const y=h*(.04+.55*p);

    const mag=Math.hypot(w*.9,h*.55);
    const dx=w*.9/mag;
    const dy=h*.55/mag;

    const size=Math.min(w,h)/720;

    trail(ctx,x,y,dx,dy,w*.42,2.8*size,'105,190,255',alpha);

    // Rose-coloured fragment
    trail(
      ctx,x-w*.048,y+h*(.028+p*.10),
      dx,dy,w*.26,1.7*size,
      '255,126,194',alpha*.85
    );

    // Smaller violet fragment
    trail(
      ctx,x-w*.11,y-h*.032,
      dx,dy,w*.17,1.2*size,
      '172,142,255',alpha*.65
    );
  }

  document.documentElement.classList.add('astral-ui');mount(document.querySelector('.bg') || document.body);

  const ambient=document.querySelector('#ambient,.ambient');
  if (ambient) mount(ambient,true);

  let last=0;

  function frame(ms) {
    if (!document.hidden && ms-last>=40) {
      last=ms;
      for(const scene of scenes) paint(scene,ms/1000);
    }
    requestAnimationFrame(frame);
  }

  if (!reduced) requestAnimationFrame(frame);
})();
