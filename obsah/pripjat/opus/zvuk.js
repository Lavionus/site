// Pripjať (Opus 5.6) – zvuky počítané v prohlížeči: vítr, kapky s ozvěnou, kroky, ptáci, dozimetr.
export function vytvorZvuk(){
  let c,hlas,ozv,sum,vitr,listi,dalsiKapka=0,dalsiPtak=4,dalsiVrz=20,zap=false,hlasitost=.9,odtok=null;
  const U=(a,b)=>a+Math.random()*(b-a);
  function start(){
    c=new (window.AudioContext||window.webkitAudioContext)();hlas=c.createGain();hlas.gain.value=0;const k=c.createDynamicsCompressor();hlas.connect(k).connect(c.destination);
    const n=c.sampleRate*2;sum=c.createBuffer(1,n,c.sampleRate);const d=sum.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
    const ir=c.createBuffer(2,c.sampleRate*3.2,c.sampleRate);for(let ch=0;ch<2;ch++){const e=ir.getChannelData(ch);for(let i=0;i<e.length;i++)e[i]=(Math.random()*2-1)*Math.pow(1-i/e.length,3.4)*(i<900?i/900:1)}
    ozv=c.createConvolver();ozv.buffer=ir;const g=c.createGain();g.gain.value=.55;ozv.connect(g).connect(hlas);
    const pas=(f,q,h)=>{const s=c.createBufferSource();s.buffer=sum;s.loop=true;s.playbackRate.value=U(.8,1.1);const b=c.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=q;const v=c.createGain();v.gain.value=h;s.connect(b).connect(v).connect(hlas);s.start();return {b,v}};
    vitr=pas(210,.8,.05);listi=pas(3800,.5,.006);
  }
  function sumBurst(f,q,h,t,typ='bandpass',oz=.3,kdy=0){const s=c.createBufferSource();s.buffer=sum;const b=c.createBiquadFilter();b.type=typ;b.frequency.value=f;b.Q.value=q;const g=c.createGain(),t0=c.currentTime+kdy;
    g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(h,t0+.006);g.gain.exponentialRampToValueAtTime(.0001,t0+t);s.connect(b).connect(g);g.connect(hlas);if(oz){const o=c.createGain();o.gain.value=oz;g.connect(o).connect(ozv)}s.start(t0,Math.random()*1.5,t+.05)}
  function ton(f0,f1,h,t,oz,pan=0,typ='sine'){const o=c.createOscillator();o.type=typ;const g=c.createGain(),p=c.createStereoPanner(),t0=c.currentTime;o.frequency.setValueAtTime(f0,t0);o.frequency.exponentialRampToValueAtTime(f1,t0+t);g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(h,t0+.005);g.gain.exponentialRampToValueAtTime(.0001,t0+t);p.pan.value=pan;
    o.connect(g).connect(p);p.connect(hlas);const z=c.createGain();z.gain.value=oz;p.connect(z).connect(ozv);o.start(t0);o.stop(t0+t+.05)}
  return {
    get zapnuto(){return zap},
    prepni(v){zap=v;if(v&&!c)start();if(!c)return;c.resume?.();hlas.gain.setTargetAtTime(v?hlasitost:0,c.currentTime,.25)},
    set hlasitost(v){hlasitost=v;if(c&&zap)hlas.gain.setTargetAtTime(v,c.currentTime,.05)},
    kapka(pan=0,sila=1){if(zap)ton(U(900,1500),U(1900,2700),.055*sila,.07,1.4,pan)},
    krok(typ,rychle){if(!zap)return;const h=(rychle?1.35:1)*U(.8,1.1);
      if(typ==='voda'){sumBurst(U(500,800),.7,.22*h,.32,'bandpass',.5);sumBurst(U(1500,2400),.8,.10*h,.22,'bandpass',.5,.05)}
      else if(typ==='trava'){sumBurst(U(900,1500),.6,.13*h,.16,'bandpass',.02);sumBurst(U(3000,5200),.6,.10*h,.13,'bandpass',.02,.04);if(Math.random()<.2)sumBurst(U(1800,2600),3,.12*h,.03,'bandpass',.02,.05)}
      else if(typ==='drevo'){sumBurst(U(110,150),2.4,.65*h,.13);sumBurst(U(900,1500),.8,.05*h,.09);if(Math.random()<.10)ton(U(210,300),U(330,420),.012,.35,.3,0,'sawtooth')}
      else{sumBurst(U(170,230),1.4,.34*h,.09,'bandpass',.6);sumBurst(U(2300,3600),.7,.075*h,.12,'bandpass',.5,.02);if(Math.random()<.55)sumBurst(U(4200,6500),2,.05*h,.05,'bandpass',.4,U(.02,.09))}},
    klik(){if(zap){sumBurst(2600,3,.22,.018,'bandpass',.1);sumBurst(1500,3,.12,.02,'bandpass',.1,.03)}},
    dozimetr(){if(zap)sumBurst(3100,6,.35,.012,'bandpass',.04)},
    // ---------- zvuky hry ----------
    klavir(n){if(!zap)return;const f=[261.6,293.7,329.6,349.2,392,440,493.9,523.3][n-1]*(1+[0,.006,-.009,.004,.011,-.007,.013,-.004][n-1]);   // rozladěný, dvě struny na tón
      for(const [k,h] of [[1,.10],[1.006,.07],[2.003,.035],[3.01,.014],[4.03,.006]])ton(f*k,f*k*.999,h,1.9/k**.4,.5);sumBurst(320,1.2,.10,.05)},
    skrinka(noty,sila=.05){if(zap)noty.forEach((n,i)=>setTimeout(()=>{if(!zap)return;const f=[523.3,587.3,659.3,698.5,784,880,987.8,1046.5][n-1];ton(f,f,sila,1.5,1.1,.2);ton(f*3.01,f*3,sila*.18,.5,1,.2)},i*430+(i>2)*160+(i>5)*160))},
    zvon(sila=1){if(!zap)return;for(const [k,h,t] of [[.5,.05,5],[1,.13,4.2],[1.19,.07,3.2],[1.5,.05,2.6],[2,.07,2.2],[2.52,.04,1.5],[3.01,.03,1.1],[4.1,.018,.7]])ton(620*k,620*k*.9985,h*sila,t,.9);sumBurst(2600,1.5,.18*sila,.03,'bandpass',.5)},
    spoust(){if(zap){sumBurst(2400,3,.32,.022,'bandpass',.12);sumBurst(900,2,.28,.03,'bandpass',.12,.05);sumBurst(3300,3,.22,.02,'bandpass',.12,.085);for(let i=0;i<5;i++)sumBurst(1500,5,.10,.02,'bandpass',.05,.24+i*.05)}},
    sebrat(){if(zap){sumBurst(1800,1.4,.10,.07);sumBurst(900,1.2,.10,.09,'bandpass',.2,.06)}},
    papir(){if(zap)for(let i=0;i<4;i++)sumBurst(U(2600,5200),.8,U(.03,.07),U(.05,.12),'bandpass',.1,i*.055)},
    zamek(){if(zap){sumBurst(1900,4,.3,.03);sumBurst(1300,4,.32,.04,'bandpass',.5,.14);ton(190,150,.05,.18,.5)}},
    nejde(){if(zap){sumBurst(700,3,.28,.04);sumBurst(620,3,.24,.05,'bandpass',.4,.11)}},
    mriz(){if(zap){ton(210,330,.035,1.1,1.3,0,'sawtooth');setTimeout(()=>zap&&ton(330,240,.028,.9,1.3,0,'sawtooth'),900);setTimeout(()=>zap&&sumBurst(260,2,.5,.22,'bandpass',1),1900)}},
    ventil(){if(zap){ton(U(260,330),U(380,470),.022,.32,1.1,0,'sawtooth');sumBurst(U(700,1100),2,.10,.2,'bandpass',.8)}},
    mic(s){if(zap){ton(165,85,.22*s,.11,.6);sumBurst(420,1.5,.18*s,.05,'bandpass',.5)}},
    odtok(v){if(!c)return;if(v&&!odtok&&zap){const s=c.createBufferSource();s.buffer=sum;s.loop=true;const b=c.createBiquadFilter();b.type='bandpass';b.frequency.value=420;b.Q.value=.6;const l=c.createOscillator(),lg=c.createGain(),g=c.createGain(),z=c.createGain();l.frequency.value=3.1;lg.gain.value=170;l.connect(lg).connect(b.frequency);g.gain.value=0;z.gain.value=.6;s.connect(b).connect(g);g.connect(hlas);g.connect(z).connect(ozv);g.gain.setTargetAtTime(.22,c.currentTime,.7);s.start();l.start();odtok={s,l,g}}
      else if(!v&&odtok){const o=odtok;odtok=null;o.g.gain.setTargetAtTime(0,c.currentTime,.9);o.s.stop(c.currentTime+5);o.l.stop(c.currentTime+5)}},
    varovani(){if(zap)for(let i=0;i<3;i++)setTimeout(()=>zap&&ton(1760,1760,.035,.10,.1,0,'square'),i*190)},
    // Ozvěna minulosti ke vzpomínce
    ozvena(druh,noty){if(!zap)return;const po=(ms,f)=>setTimeout(()=>zap&&f(),ms);
      if(druh==='voda'){for(let i=0;i<9;i++)po(U(0,4200),()=>{sumBurst(U(500,1100),.6,U(.05,.16),U(.25,.6),'bandpass',1.4);sumBurst(U(1800,3000),.7,U(.02,.06),U(.2,.5),'bandpass',1.4,.05)});for(const t of [900,1250])po(t,()=>{ton(2350,2420,.03,.24,1.6,.4);ton(2440,2500,.02,.24,1.6,.4)})}
      else if(druh==='rozhlas'){for(let i=0;i<14;i++)po(i*260+U(0,90),()=>sumBurst(U(500,1500),5,U(.05,.13),U(.10,.22),'bandpass',.5));for(const [t,f] of [[0,784],[330,659],[660,523]])po(t+3900,()=>ton(f,f,.04,.6,.9))}
      else if(druh==='tikot'){for(let i=0;i<9;i++)po(i*500,()=>{sumBurst(i%2?2300:1800,8,.35,.03,'bandpass',.9)})}
      else if(druh==='vitr'){for(let i=0;i<5;i++)po(i*700,()=>sumBurst(U(240,420),1.6,U(.10,.2),1.1,'bandpass',1.4))}
      if(druh!=='tikot')this.skrinka(noty,.035)},
    snimek(dt,{hala,venku,den,cas}){
      if(!zap)return;const t=c.currentTime,p=.5+.5*Math.sin(cas*.21)*Math.sin(cas*.077+1);
      vitr.v.gain.setTargetAtTime((venku?.085:hala?.07:.04)*(.35+p),t,.8);vitr.b.frequency.setTargetAtTime(160+190*p,t,.8);listi.v.gain.setTargetAtTime((venku?.03:hala?.013:.005)*p*p,t,.6);
      if((dalsiPtak-=dt)<0){dalsiPtak=venku?U(3,10):U(5,16);if(den>.35){const f=U(2300,4200),pan=U(-.8,.8),n=2+Math.random()*4|0;for(let i=0;i<n;i++)setTimeout(()=>zap&&ton(f*U(.92,1.1),f*U(.8,1.25),.011,U(.06,.13),.7,pan),i*U(110,190))}
        else if(Math.random()<.5){for(let i=0;i<3;i++)setTimeout(()=>zap&&ton(U(400,430),360,.014,.42,1.2,.5),i*620)}}                      // v noci sýček
      if(!venku&&(dalsiVrz-=dt)<0){dalsiVrz=U(18,45);ton(U(90,140),U(150,210),.02,U(.6,1.2),1.6,U(-.9,.9),'triangle')}
    }
  };
}
