// Pripjať (Opus 5.6) – zvuky počítané v prohlížeči: vítr, kapky s ozvěnou, kroky, ptáci, dozimetr.
export function vytvorZvuk(){
  let c,hlas,ozv,sum,vitr,listi,dalsiKapka=0,dalsiPtak=4,dalsiVrz=20,prsi=null,pas,zap=false,hlasitost=.9,odtok=null;
  const U=(a,b)=>a+Math.random()*(b-a);
  function start(){
    c=new (window.AudioContext||window.webkitAudioContext)();hlas=c.createGain();hlas.gain.value=0;const k=c.createDynamicsCompressor();hlas.connect(k).connect(c.destination);
    const n=c.sampleRate*2;sum=c.createBuffer(1,n,c.sampleRate);const d=sum.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
    const ir=c.createBuffer(2,c.sampleRate*3.2,c.sampleRate);for(let ch=0;ch<2;ch++){const e=ir.getChannelData(ch);for(let i=0;i<e.length;i++)e[i]=(Math.random()*2-1)*Math.pow(1-i/e.length,3.4)*(i<900?i/900:1)}
    ozv=c.createConvolver();ozv.buffer=ir;const g=c.createGain();g.gain.value=.55;ozv.connect(g).connect(hlas);
    pas=(f,q,h)=>{const s=c.createBufferSource();s.buffer=sum;s.loop=true;s.playbackRate.value=U(.8,1.1);const b=c.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=q;const v=c.createGain();v.gain.value=h;s.connect(b).connect(v).connect(hlas);s.start();return {b,v}};
    vitr=pas(210,.8,.05);listi=pas(3800,.5,.006);
  }
  function sumBurst(f,q,h,t,typ='bandpass',oz=.3,kdy=0,pan=0){const s=c.createBufferSource();s.buffer=sum;const b=c.createBiquadFilter();b.type=typ;b.frequency.value=f;b.Q.value=q;const g=c.createGain(),t0=c.currentTime+kdy;
    g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(h,t0+.006);g.gain.exponentialRampToValueAtTime(.0001,t0+t);let v=g;if(pan){v=c.createStereoPanner();v.pan.value=pan;g.connect(v)}s.connect(b).connect(g);v.connect(hlas);if(oz){const o=c.createGain();o.gain.value=oz;v.connect(o).connect(ozv)}s.start(t0,Math.random()*1.5,t+.05)}
  function ton(f0,f1,h,t,oz,pan=0,typ='sine'){const o=c.createOscillator();o.type=typ;const g=c.createGain(),p=c.createStereoPanner(),t0=c.currentTime;o.frequency.setValueAtTime(f0,t0);o.frequency.exponentialRampToValueAtTime(f1,t0+t);g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(h,t0+.005);g.gain.exponentialRampToValueAtTime(.0001,t0+t);p.pan.value=pan;
    o.connect(g).connect(p);p.connect(hlas);const z=c.createGain();z.gain.value=oz;p.connect(z).connect(ozv);o.start(t0);o.stop(t0+t+.05)}
  return {
    get zapnuto(){return zap},
    prepni(v){zap=v;if(v&&!c)start();if(!c)return;c.resume?.();hlas.gain.setTargetAtTime(v?hlasitost:0,c.currentTime,.25)},
    set hlasitost(v){hlasitost=v;if(c&&zap)hlas.gain.setTargetAtTime(v,c.currentTime,.05)},
    kapka(pan=0,sila=1){if(zap)ton(U(900,1500),U(1900,2700),.055*sila,.07,1.4,pan)},
    krok(typ,rychle,sila=1){if(!zap)return;const h=(rychle?1.35:1)*U(.8,1.1)*sila;
      if(typ==='voda'){sumBurst(U(500,800),.7,.22*h,.32,'bandpass',.5);sumBurst(U(1500,2400),.8,.10*h,.22,'bandpass',.5,.05)}
      else if(typ==='trava'){sumBurst(U(900,1500),.6,.13*h,.16,'bandpass',.02);sumBurst(U(3000,5200),.6,.10*h,.13,'bandpass',.02,.04);if(Math.random()<.2)sumBurst(U(1800,2600),3,.12*h,.03,'bandpass',.02,.05)}
      else if(typ==='drevo'){sumBurst(U(110,150),2.4,.65*h,.13);sumBurst(U(900,1500),.8,.05*h,.09);if(Math.random()<.10)ton(U(210,300),U(330,420),.012,.35,.3,0,'sawtooth')}
      else{sumBurst(U(170,230),1.4,.34*h,.09,'bandpass',.6);sumBurst(U(2300,3600),.7,.075*h,.12,'bandpass',.5,.02);if(Math.random()<.55)sumBurst(U(4200,6500),2,.05*h,.05,'bandpass',.4,U(.02,.09))}},
    odraz(typ,leze){if(!zap)return;if(leze){for(let i=0;i<3;i++)sumBurst(U(700,1500),.8,.13,.16,'bandpass',.3,i*.17);sumBurst(150,1.5,.3,.1,'bandpass',.3,.5)}else{this.krok(typ,true);sumBurst(U(500,900),.7,.08,.18,'bandpass',.1,.03)}},
    dopad(typ,s){if(!zap)return;const h=.35+.65*s;                                   // s = 0–1 podle rychlosti
      if(typ==='voda'){sumBurst(U(260,340),.6,.55*h,.5,'bandpass',.8);sumBurst(U(900,1300),.6,.42*h,.65,'bandpass',.8,.02);sumBurst(U(2600,3800),.5,.22*h,.9,'bandpass',.7,.05);for(let i=0;i<7;i++)ton(U(700,1300),U(1500,2500),.022*h,.07,1,U(-.6,.6));if(s>.5)sumBurst(95,1.6,.7*s,.2)}
      else if(typ==='drevo'){sumBurst(U(85,110),2,.95*h,.2);sumBurst(U(700,1200),.8,.14*h,.12);ton(U(190,240),U(150,180),.02*h,.3,.4,0,'sawtooth')}
      else if(typ==='trava'){sumBurst(U(110,150),1.4,.4*h,.12,'bandpass',.05);sumBurst(U(1200,2200),.6,.22*h,.22,'bandpass',.04,.01)}
      else{sumBurst(U(90,130),1.5,.8*h,.16,'bandpass',.7);sumBurst(U(300,420),1.2,.42*h,.11,'bandpass',.7);sumBurst(U(2300,3600),.7,.13*h,.2,'bandpass',.6,.03)}},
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
    dvere(){if(zap){sumBurst(1500,3,.2,.03,'bandpass',.4);ton(U(150,190),U(240,300),.022,U(.5,.8),.9,0,'sawtooth');setTimeout(()=>zap&&sumBurst(150,1.8,.4,.14,'bandpass',.8),520)}},
    mriz(){if(zap){ton(210,330,.035,1.1,1.3,0,'sawtooth');setTimeout(()=>zap&&ton(330,240,.028,.9,1.3,0,'sawtooth'),900);setTimeout(()=>zap&&sumBurst(260,2,.5,.22,'bandpass',1),1900)}},
    ventil(){if(zap){ton(U(260,330),U(380,470),.022,.32,1.1,0,'sawtooth');sumBurst(U(700,1100),2,.10,.2,'bandpass',.8)}},
    mic(s){if(zap){ton(165,85,.22*s,.11,.6);sumBurst(420,1.5,.18*s,.05,'bandpass',.5)}},
    odtok(v){if(!c)return;if(v&&!odtok&&zap){const s=c.createBufferSource();s.buffer=sum;s.loop=true;const b=c.createBiquadFilter();b.type='bandpass';b.frequency.value=420;b.Q.value=.6;const l=c.createOscillator(),lg=c.createGain(),g=c.createGain(),z=c.createGain();l.frequency.value=3.1;lg.gain.value=170;l.connect(lg).connect(b.frequency);g.gain.value=0;z.gain.value=.6;s.connect(b).connect(g);g.connect(hlas);g.connect(z).connect(ozv);g.gain.setTargetAtTime(.22,c.currentTime,.7);s.start();l.start();odtok={s,l,g}}
      else if(!v&&odtok){const o=odtok;odtok=null;o.g.gain.setTargetAtTime(0,c.currentTime,.9);o.s.stop(c.currentTime+5);o.l.stop(c.currentTime+5)}},
    // ---------- výprava: zbraně, protivníci, věci ----------
    vystrel(z,s=1,pan=0){if(!zap)return;const v=z==='brokovnice';sumBurst(v?520:900,.4,1.5*s,v?.20:.12,'lowpass',.9,0,pan);sumBurst(v?110:160,1.1,1.9*s,v?.26:.15,'bandpass',.8,0,pan);sumBurst(3600,.5,.55*s,.05,'highpass',.7);ton(v?120:190,38,.5*s,v?.22:.14,.5,pan);sumBurst(700,.5,.16*s,1.5,'bandpass',1.2,.05)},
    tlumeny(){if(zap){sumBurst(700,.7,.55,.07,'lowpass',.15);sumBurst(2400,1.2,.22,.05,'bandpass',.1);sumBurst(2900,5,.2,.02,'bandpass',.05,.05)}},
    prazdno(){if(zap){sumBurst(2900,5,.3,.016);sumBurst(1700,4,.16,.02,'bandpass',.05,.03)}},
    dobij(z){if(!zap)return;const l=z==='brokovnice'?[[.05,900],[.55,1500],[1.0,1500],[1.7,800]]:[[.1,1300],[.7,1000],[1.35,1900],[1.45,1200]];for(const [t,f] of l){sumBurst(f,4,.34,.035,'bandpass',.12,t);sumBurst(f*2.1,5,.16,.02,'bandpass',.08,t+.02)}},
    svih(tezky){if(zap){sumBurst(tezky?420:900,1.1,tezky?.20:.13,tezky?.26:.15,'bandpass',.03,tezky?.18:.05)}},
    zasahTela(s=1){if(zap){sumBurst(210,1.3,.62*s,.09,'bandpass',.1);sumBurst(900,.8,.12*s,.07,'bandpass',.1)}},
    // vrána: chraplavé krá, n = kolikrát
    krakani(s=1,strana=0,n=2+Math.random()*3|0){if(!zap)return;const f=U(430,540);for(let i=0;i<n;i++)setTimeout(()=>{if(!zap)return;const t=U(.20,.30);ton(f*1.05,f*.80,.050*s,t,.5,strana,'sawtooth');ton(f*2.07,f*1.55,.026*s,t*.9,.5,strana,'square');sumBurst(U(1250,1600),2.6,.30*s,t*.9,'bandpass',.45,0,strana)},i*U(330,430))},
    kridla(s=1,strana=0){if(zap)for(let i=0;i<16;i++)sumBurst(U(500,1300),.9,U(.10,.24)*s*(1-i/20),.07,'bandpass',.15,i*.055+U(0,.03),strana)},
    kamen(s=1,strana=0){if(zap){sumBurst(3100,2.2,.34*s,.035,'bandpass',.35,0,strana);sumBurst(900,1.6,.30*s,.06,'bandpass',.4,.012,strana)}},
    narazDo(){if(zap){sumBurst(420,1.4,.5,.07,'bandpass',.5);sumBurst(2600,1.2,.18,.05,'bandpass',.4)}},
    sekani(){if(zap){sumBurst(240,2,.85,.10,'bandpass',.5);sumBurst(1300,1.4,.34,.07,'bandpass',.4);for(let i=0;i<3;i++)sumBurst(U(1800,3200),2,.09,.04,'bandpass',.3,U(.03,.14))}},
    // těžba: krumpáč do kamene, úder do plechu, lopata do hlíny, padlý strom
    kamenRana(){if(zap){sumBurst(U(2100,2700),5,.5,.05,'bandpass',.5);sumBurst(U(500,700),1.6,.6,.07,'bandpass',.5);ton(U(1900,2300),1700,.025,.10,.4);for(let i=0;i<3;i++)sumBurst(U(1600,3600),2,.08,.03,'bandpass',.3,U(.05,.2))}},
    plechRana(){if(zap){sumBurst(U(300,420),2.4,.8,.12,'bandpass',.7);sumBurst(U(1500,2300),3,.35,.07,'bandpass',.6);ton(U(410,520),U(360,400),.05,.32,.6,0,'triangle');ton(U(1020,1180),980,.02,.26,.6)}},
    kopani(){if(zap){sumBurst(U(380,520),1,.5,.10,'bandpass',.12);sumBurst(U(1500,2300),.9,.28,.16,'bandpass',.12,.05);sumBurst(130,1.4,.5,.10,'bandpass',.2)}},
    dopadStromu(){if(zap){sumBurst(84,1.2,1.5,.4,'bandpass',.8);sumBurst(300,.8,.7,.5,'bandpass',.6,.03);for(let i=0;i<9;i++)sumBurst(U(900,4200),1.2,U(.08,.24),U(.05,.16),'bandpass',.4,U(0,.6))}},
    urovenVys(){if(zap)[523,659,784,1047].forEach((f,i)=>setTimeout(()=>zap&&ton(f,f,.05,.32,.6,0,'triangle'),i*95))},
    mince(){if(zap)for(let i=0;i<4;i++)ton(U(2300,3300),U(2200,3100),.03,.10,.3,0,'triangle')},
    trisk(){if(zap){for(let i=0;i<7;i++)sumBurst(U(500,2400),1.6,U(.15,.4),U(.04,.1),'bandpass',.5,i*U(.02,.05));sumBurst(120,1.6,.7,.2,'bandpass',.6,.25)}},
    hvizd(pan){if(zap){ton(U(2600,3400),U(900,1300),.05,.16,.5,pan,'triangle');sumBurst(U(1800,2800),1.4,.3,.05,'bandpass',.5,.05,pan)}},
    bolest(){if(zap){sumBurst(170,1.2,.8,.12,'bandpass',.1);ton(190,120,.09,.2,.2,0,'sawtooth')}},
    hrabani(){if(zap)for(let i=0;i<3;i++)sumBurst(U(500,2600),1.2,U(.05,.13),U(.05,.12),'bandpass',.2,i*.11)},
    leceni(j){if(!zap)return;if(j==='konzerva'){sumBurst(2400,5,.2,.05);for(let i=0;i<4;i++)sumBurst(U(700,1200),2,.07,.06,'bandpass',.05,.3+i*.24)}else if(j==='voda'||j==='kalna'||j==='kompot'){for(let i=0;i<4;i++)ton(U(210,260),U(380,460),.05,.12,.1),0;for(let i=0;i<4;i++)sumBurst(U(420,620),3,.12,.09,'bandpass',.05,.15+i*.22)}else for(let i=0;i<6;i++)sumBurst(U(2200,4600),.9,U(.05,.1),U(.07,.16),'bandpass',.05,i*.24)},
    krokCizi(s,pan){if(zap){sumBurst(U(180,240),1.4,.30*s,.09,'bandpass',.5,0,pan);sumBurst(U(2000,3200),.8,.06*s,.1,'bandpass',.4,.02,pan)}},
    tvor(j,s,pan){if(!zap)return;const hl=(f0,f1,h,t,kdy=0)=>setTimeout(()=>{if(!zap)return;ton(f0,f1,h*s,t,.4,pan,'sawtooth');sumBurst((f0+f1)*1.6,2.2,h*3.2*s,t*.9,'bandpass',.35,0,pan)},kdy);
      if(j==='stekot'){for(let i=0;i<3;i++)hl(U(420,480),U(210,250),.12,.13,i*U(190,260))}else if(j==='vrceni'){for(let i=0;i<12;i++)hl(U(88,104),U(70,84),.075,.09,i*72)}else if(j==='knuceni'){hl(760,980,.05,.12);hl(980,600,.06,.26,120)}
      else if(j==='krik'){hl(190,250,.10,.14);hl(230,140,.12,.26,150)}else if(j==='bolest'){hl(210,120,.12,.2)}else if(j==='pad'){hl(170,80,.09,.3);setTimeout(()=>zap&&sumBurst(110,1.4,.7*s,.2,'bandpass',.5,0,pan),430)}else if(j==='svih')sumBurst(800,1.1,.12*s,.16,'bandpass',.1,.2,pan)},
    // ---------- Přežití: nemrtví, dveře, oheň ----------
    mrtvy(j,s,pan){if(!zap)return;const f=U(68,104),hl=(f0,f1,h,t,kdy,q=2.4)=>setTimeout(()=>{if(!zap)return;ton(f0,f1,h*s,t,.55,pan,'sawtooth');ton(f0*1.012,f1*.985,h*.7*s,t*1.05,.4,pan,'sawtooth');sumBurst((f0+f1)*3.1,q,h*4.2*s,t*.95,'bandpass',.45,0,pan)},kdy);
      if(j==='sten'){const t=U(.7,1.5);hl(f,f*U(.72,1.25),.055,t,0);if(Math.random()<.5)hl(f*U(1.05,1.3),f*.7,.045,U(.5,.9),t*620);sumBurst(U(420,700),1.2,.10*s,t*1.1,'bandpass',.4,0,pan)}
      else{hl(f*1.7,f*2.6,.10,.22,0,1.6);hl(f*2.6,f*1.1,.13,.55,170,1.6);sumBurst(U(1300,2100),.9,.32*s,.55,'bandpass',.5,.12,pan)}},
    bouchani(s,pan,drevo){if(!zap)return;sumBurst(U(78,104),1.7,1.5*s,.20,'bandpass',.9,0,pan);sumBurst(U(260,380),1.6,.6*s,.09,'bandpass',.7,.01,pan);if(drevo)sumBurst(U(1100,2100),1.8,.22*s,.07,'bandpass',.5,.03,pan);if(Math.random()<.4)ton(U(170,230),U(240,320),.018*s,.3,.6,pan,'sawtooth')},
    // kolo, centrála, elektrický drát
    zvonekKola(){if(zap)for(const t of [0,.13,.26])setTimeout(()=>{if(zap){ton(2090,2080,.055,.55,.7);ton(3320,3300,.03,.35,.6);ton(5150,5100,.012,.16,.5)}},t*1000)},
    koloJede(s,trava){if(!zap)return;sumBurst(U(2600,3400),5,.05*(.5+s),.014,'bandpass',.1);sumBurst(trava?U(600,1100):U(240,420),.8,(trava?.13:.07)*s,.14,'bandpass',.1)},
    centrala(s,pan){if(!zap)return;sumBurst(U(66,76),3,.55*s,.09,'bandpass',.15,0,pan);sumBurst(U(150,190),2,.30*s,.07,'bandpass',.2,.02,pan);sumBurst(U(900,1400),1,.035*s,.06,'bandpass',.2,.01,pan)},
    jiskra(s,pan){if(!zap)return;for(let i=0;i<5;i++)sumBurst(U(3200,8200),1.5,U(.12,.4)*s,U(.01,.035),'highpass',.3,i*U(.012,.03),pan);ton(118,92,.10*s,.16,.3,pan,'sawtooth')},
    kladivo(){if(zap){sumBurst(U(300,360),2,.7,.06,'bandpass',.6);sumBurst(U(2700,3400),4,.3,.035,'bandpass',.5);ton(U(1500,1800),1450,.03,.09,.4)}},
    sklo(s=1){if(zap)for(let i=0;i<9;i++)sumBurst(U(2600,7200),6,U(.12,.35)*s,U(.03,.12),'bandpass',.5,i*U(.006,.03))},
    ohen(s){if(zap){sumBurst(U(260,520),.6,.16*s,.4,'lowpass',.2);if(Math.random()<.6)sumBurst(U(1500,4200),3,.14*s,.03,'bandpass',.2,U(0,.2))}},
    vzplanuti(){if(zap){sumBurst(180,.5,1.1,.9,'lowpass',.5);sumBurst(900,.5,.4,.6,'bandpass',.4,.04)}},
    vrtulnik(s,pan){if(zap){sumBurst(U(58,66),1.6,.95*s,.10,'bandpass',.3,0,pan);sumBurst(U(300,420),1,.11*s,.08,'bandpass',.3,.02,pan)}},
    budik(){if(zap)for(let i=0;i<3;i++)setTimeout(()=>zap&&ton(660,650,.03,.35,.9),i*420)},
    vysilacka(hlas_){if(!zap)return;for(let i=0;i<6;i++)sumBurst(U(1400,2600),1.4,U(.05,.12),U(.05,.13),'bandpass',.05,i*.08);if(hlas_)for(let i=0;i<15;i++)sumBurst(U(700,1700),6,U(.14,.3),U(.07,.16),'bandpass',.08,.5+i*.17);else ton(1250,1250,.02,.07,.05)},
    motor(s,vpred){if(zap){sumBurst(vpred?U(84,96):62,2.2,.62*s,.15,'bandpass',.1);sumBurst(vpred?320:210,1.6,.12*s,.12,'bandpass',.1,.03)}},
    klakson(){if(zap)for(const t of [0,520])setTimeout(()=>{if(zap){ton(311,309,.10,.4,.9,0,'sawtooth');ton(392,390,.08,.4,.9,0,'sawtooth')}},t)},
    // počasí a útočiště
    hrom(s=1,pan=0){if(!zap)return;sumBurst(U(70,110),.5,1.5*s,U(2.2,3.4),'lowpass',.9,0,pan);sumBurst(U(180,320),.6,.8*s,U(.8,1.4),'bandpass',.9,.05,pan);if(s>.6)sumBurst(U(1400,2400),.5,.9*s,.18,'bandpass',.8,0,pan);for(let i=0;i<4;i++)sumBurst(U(50,90),.7,U(.5,1)*s,U(.6,1.3),'lowpass',.7,U(.5,2.6),pan)},
    sirena(s=1){if(!zap)return;for(let i=0;i<3;i++){const t0=c.currentTime+i*3.1;for(const [f,h] of [[1,.055],[1.335,.040]]){const o=c.createOscillator(),g=c.createGain(),b=c.createBiquadFilter();o.type='sawtooth';b.type='lowpass';b.frequency.value=900;o.frequency.setValueAtTime(150*f,t0);o.frequency.exponentialRampToValueAtTime(410*f,t0+1.3);o.frequency.setValueAtTime(410*f,t0+1.8);o.frequency.exponentialRampToValueAtTime(150*f,t0+3.1);g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(h*s,t0+.6);g.gain.setValueAtTime(h*s,t0+2.2);g.gain.exponentialRampToValueAtTime(.0001,t0+3.2);o.connect(b).connect(g);g.connect(hlas);const z=c.createGain();z.gain.value=1.1;g.connect(z).connect(ozv);o.start(t0);o.stop(t0+3.3)}}},
    zvoneni(s=1,pan=0){if(zap)for(let i=0;i<9;i++){const t=i*.052;sumBurst(U(3300,3600),14,.55*s,.05,'bandpass',.3,t,pan);sumBurst(U(4700,5100),16,.35*s,.05,'bandpass',.3,t+.02,pan)}},
    plechovky(s=1,pan=0){if(zap)for(let i=0;i<8;i++)sumBurst(U(1700,4200),9,U(.25,.6)*s,U(.04,.12),'bandpass',.4,U(0,.55),pan)},
    jekot(s,pan){if(!zap)return;for(const [f0,f1,t,k] of [[420,1150,.35,0],[1150,980,.9,320],[980,520,.5,1180]])setTimeout(()=>{if(!zap)return;ton(f0,f1,.13*s,t,.9,pan,'sawtooth');ton(f0*1.03,f1*.97,.09*s,t,.7,pan,'square');sumBurst((f0+f1)*1.4,1.6,.55*s,t,'bandpass',.8,0,pan)},k)},
    nadech(s,pan){if(zap){sumBurst(U(900,1300),.8,.35*s,1.1,'bandpass',.4,0,pan);ton(90,210,.05*s,1.1,.4,pan,'sawtooth')}},
    bublani(){if(zap)for(let i=0;i<14;i++)ton(U(160,300),U(320,520),U(.015,.035),U(.05,.1),.15,U(-.2,.2)),sumBurst(U(300,600),2,.05,.08,'bandpass',.05,i*.09)},
    nabrat(){if(zap)for(let i=0;i<8;i++)ton(U(260,420)+i*45,U(480,700)+i*50,.03,.09,.25,U(-.2,.2)),sumBurst(U(500,1100),1.4,.12,.12,'bandpass',.15,i*.1)},
    varovani(){if(zap)for(let i=0;i<3;i++)setTimeout(()=>zap&&ton(1760,1760,.035,.10,.1,0,'square'),i*190)},
    // Ozvěna minulosti ke vzpomínce
    ozvena(druh,noty){if(!zap)return;const po=(ms,f)=>setTimeout(()=>zap&&f(),ms);
      if(druh==='voda'){for(let i=0;i<9;i++)po(U(0,4200),()=>{sumBurst(U(500,1100),.6,U(.05,.16),U(.25,.6),'bandpass',1.4);sumBurst(U(1800,3000),.7,U(.02,.06),U(.2,.5),'bandpass',1.4,.05)});for(const t of [900,1250])po(t,()=>{ton(2350,2420,.03,.24,1.6,.4);ton(2440,2500,.02,.24,1.6,.4)})}
      else if(druh==='rozhlas'){for(let i=0;i<14;i++)po(i*260+U(0,90),()=>sumBurst(U(500,1500),5,U(.05,.13),U(.10,.22),'bandpass',.5));for(const [t,f] of [[0,784],[330,659],[660,523]])po(t+3900,()=>ton(f,f,.04,.6,.9))}
      else if(druh==='tikot'){for(let i=0;i<9;i++)po(i*500,()=>{sumBurst(i%2?2300:1800,8,.35,.03,'bandpass',.9)})}
      else if(druh==='vitr'){for(let i=0;i<5;i++)po(i*700,()=>sumBurst(U(240,420),1.6,U(.10,.2),1.1,'bandpass',1.4))}
      if(druh!=='tikot')this.skrinka(noty,.035)},
    snimek(dt,{hala,venku,den,cas,dest=0}){
      if(!zap)return;if(dest>.01&&!prsi)prsi=[pas(1500,.45,0),pas(5200,.4,0),pas(420,.6,0)];if(prsi){const d=dest,k=c.currentTime;prsi[0].v.gain.setTargetAtTime(d*(venku?.10:.030),k,.6);prsi[1].v.gain.setTargetAtTime(d*(venku?.060:.006),k,.6);prsi[2].v.gain.setTargetAtTime(d*(venku?.06:.10),k,.6);if(dest>.05)den=.3}const t=c.currentTime,p=.5+.5*Math.sin(cas*.21)*Math.sin(cas*.077+1);
      vitr.v.gain.setTargetAtTime((venku?.085:hala?.07:.04)*(.35+p),t,.8);vitr.b.frequency.setTargetAtTime(160+190*p,t,.8);listi.v.gain.setTargetAtTime((venku?.03:hala?.013:.005)*p*p,t,.6);
      if((dalsiPtak-=dt)<0){dalsiPtak=venku?U(3,10):U(5,16);if(den>.35){const f=U(2300,4200),pan=U(-.8,.8),n=2+Math.random()*4|0;for(let i=0;i<n;i++)setTimeout(()=>zap&&ton(f*U(.92,1.1),f*U(.8,1.25),.011,U(.06,.13),.7,pan),i*U(110,190))}
        else if(Math.random()<.5){for(let i=0;i<3;i++)setTimeout(()=>zap&&ton(U(400,430),360,.014,.42,1.2,.5),i*620)}}                      // v noci sýček
      if(!venku&&(dalsiVrz-=dt)<0){dalsiVrz=U(18,45);ton(U(90,140),U(150,210),.02,U(.6,1.2),1.6,U(-.9,.9),'triangle')}
    }
  };
}
