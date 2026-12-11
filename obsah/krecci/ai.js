/* ============================================================
   Křečci v palbě – počítačový protivník.
   AI.ovladej(st, dt) se volá před každým K.krok a za křečka, jehož
   tým má ai > 0, nastavuje st.vstup. Míření = hrubá síla: simulace
   střel stejným kódem jako ve hře (K.krokStrely) přes mřížku
   úhlů × sil, hodnocení podle škody soupeřům mínus vlastním.
   Od střední obtížnosti počítá i s odhozením do vody / pádem
   a s řetězením láhví limonády.
   Obtížnost: 1 lehká (šum, volí z lepších), 2 střední, 3 těžká.
   ============================================================ */
(function (global) {
  'use strict';
  const K = global.KRECCI;

  // ohodnocení výbuchu pro tým; uroven ≥ 2 = i odhoz do vody a pád
  function skoreVybuchu(st, tym, x, y, r, dmg, uroven, hloubka) {
    let s = 0;
    const R = r + 14;
    for (const k of st.krecci) {
      if (!k.zivy || k.hp <= 0) continue;
      const c = K.stredKrecka(k);
      const d = K.vzdalenostTela(k, x, y);
      if (d >= R) continue;
      const o = K.odhoz(c, d, R, x, y, dmg);
      let z = o.z;
      let utone = false;
      if (uroven >= 2) {
        const let_ = K.simulujOdhoz(st, k.x, k.y - 1, o.vx, o.vy);
        if (let_.voda) utone = true;
        else if (let_.v > 380) z += Math.round((let_.v - 380) / 9);
      }
      const zabije = utone || z >= k.hp;
      z = Math.min(z, k.hp);
      if (k.tym === tym) s -= 1.6 * (utone ? k.hp : z) + (zabije ? 45 : 0);
      else s += (utone ? k.hp : z) + (zabije ? 30 : 0);
    }
    // řetězení láhví (jen jedna úroveň)
    if (!hloubka) {
      for (const o of st.predmety) {
        if (o.typ === 'lahev' && Math.hypot(o.x - x, o.y - 6 - y) < r + 10) s += skoreVybuchu(st, tym, o.x, o.y - 8, 48, 40, uroven, 1) * 0.9;
      }
    }
    return s;
  }

  function simuluj(st, k, zb, uhel, smer, sila, casovac, cil) {
    const dx = smer * Math.cos(uhel), dy = -Math.sin(uhel);
    const sp = K.STRELA_MAX * (0.12 + 0.88 * sila);
    let x0 = k.x + dx * 10, y0 = k.y - K.HLAVEN_Y + dy * 10;
    if (K.pevny(st, x0, y0)) { x0 = k.x; y0 = k.y - K.HLAVEN_Y; }
    const s = { x: x0, y: y0, vx: dx * sp, vy: dy * sp, t: 0, vitr: zb.vitr || 0,
      odraz: zb.odraz || 0, timer: zb.casovac ? casovac : 0, vlastnik: k.id, navadena: !!zb.navadena, cil,
      vrchol: zb.navadena && cil ? K.vrcholMezi(st, k.x, cil.x) : null,
      tize: zb.id === 'meloun' ? 1.15 : 1 };
    if (zb.navadena && cil) {   // stejně jako ve hře: cesta volným prostorem, start jejím směrem
      if (cil._cesta === undefined) cil._cesta = K.najdiCestu(st, s.x, s.y, cil.x, cil.y) || null;
      if (cil._cesta && cil._cesta.length > 1) {
        s.cesta = cil._cesta;
        const a0 = Math.atan2(s.cesta[1].y - s.y, s.cesta[1].x - s.x), sp0 = K.STRELA_MAX * 0.6;
        s.vx = Math.cos(a0) * sp0; s.vy = Math.sin(a0) * sp0;
      }
    }
    for (let i = 0; i < 60 * 9; i++) {
      const v = K.krokStrely(st, s, K.DT, true);
      if (v === 'pryc') return null;
      if (v) return v;
    }
    return null;
  }

  function nejblizsiNepritel(st, k) {
    let best = null, bd = 1e9;
    for (const o of st.krecci) {
      if (!o.zivy || o.hp <= 0 || o.tym === k.tym) continue;
      const d = Math.hypot(o.x - k.x, o.y - k.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best ? { o: best, d: bd } : null;
  }

  function primaCara(st, k, o) {
    const x0 = k.x, y0 = k.y - K.HLAVEN_Y, x1 = o.x, y1 = o.y - K.STRED_Y;
    const d = Math.hypot(x1 - x0, y1 - y0);
    for (let t = 12; t < d - 6; t += 3) {
      if (K.pevny(st, x0 + (x1 - x0) * t / d, y0 + (y1 - y0) * t / d)) return false;
    }
    for (const p of st.krecci) {
      if (!p.zivy || p.id === k.id || p.id === o.id || p.tym !== k.tym) continue;
      const t = ((p.x - x0) * (x1 - x0) + (p.y - K.STRED_Y - y0) * (y1 - y0)) / (d * d);
      if (t > 0 && t < 1 && Math.hypot(x0 + (x1 - x0) * t - p.x, y0 + (y1 - y0) * t - p.y + K.STRED_Y) < 14) return false;
    }
    return true;
  }

  // zkušební chůze kopií křečka: kam dojde za `cas` s, aniž by spadl
  function zkusChuzi(st, k, smer, cas) {
    const kk = { x: k.x, y: k.y, smer, akum: 0, naZemi: true, stav: 'stoji', vx: 0, vy: 0 };
    for (let t = 0; t < cas; t += K.DT) {
      const x0 = kk.x;
      K.chuze(st, kk, smer, K.DT);
      if (!kk.naZemi) return { x: x0, y: kk.y, spadl: true, dx: Math.abs(x0 - k.x) };
      if (kk.y > st.voda - 30) return { x: kk.x, y: kk.y, spadl: true, dx: Math.abs(kk.x - k.x) };
    }
    return { x: kk.x, y: kk.y, spadl: false, dx: Math.abs(kk.x - k.x) };
  }

  const SIM_NA_KROK = 45;   // kolik simulací střel na jeden herní krok (plynulost)

  function naplanuj(st, k, uroven) {
    const g = planuj(st, k, uroven);
    let r;
    do { r = g.next(); } while (!r.done);
    return r.value;
  }

  function* planuj(st, k, uroven) {
    let simulaci = 0;
    const tym = st.tymy[k.tym];
    const ma = id => tym.zbrane[id] !== 0;
    const kandidati = [];
    const krokU = uroven >= 3 ? 0.045 : uroven === 2 ? 0.06 : 0.09;
    const krokS = uroven >= 3 ? 0.06 : uroven === 2 ? 0.075 : 0.1;
    const hody = ['mrkev', 'orisek'];
    if (uroven >= 2 && ma('siska')) hody.push('siska');
    if (ma('meloun') && uroven >= 2) hody.push('meloun');
    const nep = nejblizsiNepritel(st, k);
    const pamet = new Map();
    const sk = (x, y, r, dmg) => {
      const klic = ((x / 3) | 0) + ',' + ((y / 3) | 0) + ',' + r;
      if (pamet.has(klic)) return pamet.get(klic);
      const v = skoreVybuchu(st, k.tym, x, y, r, dmg, uroven);
      pamet.set(klic, v);
      return v;
    };
    for (const id of hody) {
      const zb = K.ZBRAN[id];
      const casovace = zb.casovac ? [3] : [0];
      if (zb.casovac && uroven >= 3) casovace.push(2);
      for (const smer of [-1, 1]) for (let u = -1.1; u <= 1.5; u += krokU) for (let s = 0.2; s <= 1.001; s += krokS) for (const c of casovace) {
        const v = simuluj(st, k, zb, u, smer, s, c, null);
        if (++simulaci % SIM_NA_KROK === 0) yield null;
        if (!v) continue;
        // rychlé síto: nic poblíž → přeskočit drahé hodnocení
        let blizko = false;
        for (const o of st.krecci) if (o.zivy && Math.abs(o.x - v.x) < zb.r + 60 && Math.abs(o.y - v.y) < zb.r + 60) { blizko = true; break; }
        if (!blizko) for (const o of st.predmety) if (o.typ === 'lahev' && Math.abs(o.x - v.x) < zb.r + 20 && Math.abs(o.y - v.y) < zb.r + 20) { blizko = true; break; }
        if (!blizko) continue;
        let skore = sk(v.x, v.y, zb.r, zb.dmg);
        if (zb.fragmenty) skore += Math.max(0, skoreVybuchu(st, k.tym, v.x, v.y, zb.r + 30, zb.fragmenty.dmg, 1)) * 0.6;
        if (id !== 'mrkev' && id !== 'orisek') skore -= 8;   // vzácné zbraně šetřit
        if (skore > 0) kandidati.push({ zb: id, uhel: u, smer, sila: s, casovac: c, sk: skore, bod: v });
      }
    }
    // včela na nejbližšího
    if (ma('vcela') && nep && uroven >= 2) {
      const cil = { x: nep.o.x, y: nep.o.y - K.STRED_Y };
      for (const smer of [-1, 1]) for (let u = 0.6; u <= 1.5; u += 0.15) {
        const v = simuluj(st, k, K.ZBRAN.vcela, u, smer, 0.75, 0, cil);
        if (v) { const s = sk(v.x, v.y, 38, 46) - 10; if (s > 0) kandidati.push({ zb: 'vcela', uhel: u, smer, sila: 0.75, sk: s, cil, bod: v }); }
      }
    }
    // čapí nálet
    if (ma('cap') && nep && uroven >= 2) {
      for (const o of st.krecci) {
        if (!o.zivy || o.tym === k.tym) continue;
        let s = -12;
        for (let i = -2; i <= 2; i++) {
          const x = o.x + i * 30;
          let y = 0; while (y < st.voda && !K.pevny(st, x, y)) y++;
          s += skoreVybuchu(st, k.tym, x, y, 28, 26, 1) * 0.8;
        }
        if (s > 0) kandidati.push({ zb: 'cap', sk: s, cil: { x: o.x, y: o.y - K.STRED_Y } });
      }
    }
    // petarda k nohám, když je soupeř těsně vedle a je kam utéct
    if (ma('petarda') && uroven >= 2) {
      const bod = { x: k.x + k.smer * 6, y: k.y - 4 };
      let s = 0;
      for (const o of st.krecci) if (o.zivy && o.id !== k.id && K.vzdalenostTela(o, bod.x, bod.y) < 84) s += 1;
      if (s > 0) {
        for (const smer of [-1, 1]) {
          const z = zkusChuzi(st, k, smer, 2.8);
          if (!z.spadl && z.dx > 110) {
            const kopie = k.x; k.x = 1e6;   // sebe vynechat (uteče)
            const skore = skoreVybuchu(st, k.tym, bod.x, bod.y, 70, 72, uroven) - 15;
            k.x = kopie;
            if (skore > 0) kandidati.push({ zb: 'petarda', sk: skore, utek: -smer, bod });
            break;
          }
        }
      }
    }
    // hrachovka po přímce, pánev zblízka
    for (const o of st.krecci) {
      if (!o.zivy || o.hp <= 0 || o.tym === k.tym) continue;
      const d = Math.hypot(o.x - k.x, o.y - k.y);
      if (d < 20 && Math.abs(o.y - k.y) < 18) {
        const smer = o.x >= k.x ? 1 : -1;
        let s = Math.min(45, o.hp) + 12;
        if (uroven >= 2) {
          const let_ = K.simulujOdhoz(st, o.x, o.y - 1, smer * Math.cos(0.6) * 650, -Math.sin(0.6) * 650);
          if (let_.voda) s += o.hp + 30;
        } else if (o.y > st.voda - 120) s += 25;
        kandidati.push({ zb: 'panev', uhel: 0.6, smer, sk: s });
      }
      if (d < K.ZBRAN.hrach.dosah + 40 && primaCara(st, k, o)) {
        const smer = o.x >= k.x ? 1 : -1;
        const uhel = Math.atan2(-(o.y - K.STRED_Y - (k.y - K.HLAVEN_Y)), Math.abs(o.x - k.x));
        if (Math.abs(uhel) <= Math.PI / 2) {
          const f = Math.max(0.12, 1 - d / K.ZBRAN.hrach.dosah), dmg2 = 2 * (30 + 13) * f;   // dvě rány, slábnou s dálkou
          const s = Math.min(dmg2, o.hp) * 0.9 + (dmg2 >= o.hp ? 25 : 0);
          kandidati.push({ zb: 'hrach', uhel, smer, sk: s, bod: { x: o.x, y: o.y - K.STRED_Y } });
        }
      }
    }
    if (!kandidati.length) return null;
    kandidati.sort((a, b) => b.sk - a.sk);
    let volba = kandidati[0];
    if (uroven === 1) volba = kandidati[Math.floor(st.rng() * Math.min(6, kandidati.length))];
    volba = Object.assign({}, volba);
    const sum = uroven === 1 ? [0.12, 0.1] : uroven === 2 ? [0.035, 0.035] : [0, 0];
    if (volba.uhel != null && volba.zb !== 'panev') volba.uhel += (st.rng() * 2 - 1) * sum[0];
    if (volba.sila != null) volba.sila = Math.max(0.15, Math.min(1, volba.sila + (st.rng() * 2 - 1) * sum[1]));
    return volba;
  }

  // dosažitelná bedna na zhruba stejné úrovni
  // zkušební cesta kopií hada k bodu cilX: chůze, malé seskoky (do 90 px) a přeskok překážky;
  // vrací, jestli dojde (a kolik času to stojí)
  function zkusCestu(st, k, cilX, maxCas) {
    const smer = cilX > k.x ? 1 : -1;
    const kk = { x: k.x, y: k.y, smer, akum: 0, naZemi: true, stav: 'stoji', vx: 0, vy: 0 };
    let stoji = 0, skoku = 0;
    for (let t = 0; t < maxCas; t += K.DT) {
      if (Math.abs(kk.x - cilX) < 6) return { ok: true, cas: t };
      const x0 = kk.x;
      K.chuze(st, kk, smer, K.DT);
      if (!kk.naZemi) {
        // pád: dolů, dokud je volno
        let pad = 0;
        while (pad < 90 && K.volnoTelo(st, kk.x, kk.y + 1) && !K.podepren(st, kk.x, kk.y)) { kk.y++; pad++; }
        if (pad >= 90 || kk.y > st.voda - 30) return { ok: false };
        kk.naZemi = true; kk.stav = 'stoji';
      }
      if (Math.abs(kk.x - x0) < 0.01) {
        if ((stoji += K.DT) > 0.25) {
          // přeskok: zkusit, jestli je volno o 26 px výš a kousek dál
          if (skoku++ > 3) return { ok: false };
          let nahore = null;
          for (let d = 8; d <= 26; d += 2) if (K.volnoTelo(st, kk.x + smer * 6, kk.y - d)) { nahore = d; break; }
          if (nahore === null) return { ok: false };
          kk.x += smer * 6; kk.y -= nahore;
          while (K.volnoTelo(st, kk.x, kk.y + 1) && !K.podepren(st, kk.x, kk.y)) kk.y++;
          stoji = 0;
        }
      } else stoji = 0;
    }
    return { ok: false };
  }

  // dosažitelná bedna – nejbližší (lékárnička má přednost, když je had pochroumaný)
  function blizkaBedna(st, k) {
    let best = null, bs = 1e9;
    for (const o of st.predmety) {
      if (o.typ !== 'bedna' || !o.naZemi) continue;
      const dx = o.x - k.x, dy = o.y - k.y;
      if (Math.abs(dx) > 450 || dy < -60 || dy > 160) continue;
      const c = zkusCestu(st, k, o.x, Math.abs(dx) / 40 + 2);
      if (!c.ok) continue;
      const skore = c.cas - (o.druh === 'zdravi' && k.hp < 60 ? 6 : 0);
      if (skore < bs) { bs = skore; best = { o, cas: c.cas }; }
    }
    return best;
  }

  // bezpečné místo pro hůlku
  function mistoProTeleport(st, k) {
    const mista = K.mistaProStart(st, 17).filter(m => m.y < st.voda - 90);
    let best = null, bs = -1e9;
    for (const m of mista) {
      let nejNep = 1e9, nejVl = 1e9;
      for (const o of st.krecci) {
        if (!o.zivy || o.id === k.id) continue;
        const d = Math.hypot(o.x - m.x, o.y - m.y);
        if (o.tym === k.tym) nejVl = Math.min(nejVl, d); else nejNep = Math.min(nejNep, d);
      }
      if (nejVl < 40 || nejNep < 90) continue;
      const s = -Math.abs(nejNep - 280) - m.y * 0.15 + st.rng() * 40;
      if (s > bs) { bs = s; best = m; }
    }
    return best ? { x: best.x, y: best.y - 2 } : null;
  }

  // uvězněný = volný prostor kolem křečka je uzavřená dutina (vyplnění po 4 px)
  function jeUvezen(st, k) {
    const KROK = 4, LIMIT = 6000;
    const sx0 = Math.round(k.x / KROK), sy0 = Math.round((k.y - K.STRED_Y) / KROK);
    const videno = new Set([sx0 + ',' + sy0]);
    const fronta = [[sx0, sy0]];
    while (fronta.length) {
      const [cx, cy] = fronta.pop();
      const x = cx * KROK, y = cy * KROK;
      if (y < 40 || x < 0 || x > st.W || y > st.voda) return false;   // ven pod nebe / k okraji / k vodě
      if (videno.size > LIMIT) return false;                            // velký prostor = ne vězení
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, kl = nx + ',' + ny;
        if (videno.has(kl) || K.pevny(st, nx * KROK, ny * KROK)) continue;
        videno.add(kl); fronta.push([nx, ny]);
      }
    }
    return true;
  }

  // jak se dostat z dutiny: hůlka, jinak prostřelit stěnu směrem k nepříteli
  function planUniku(st, k, tym) {
    if (tym.zbrane.teleport !== 0) { const m = mistoProTeleport(st, k); if (m) return { zb: 'teleport', cil: m, sk: 1 }; }
    const n = nejblizsiNepritel(st, k);
    const kSmeru = n ? (n.o.x > k.x ? 1 : -1) : 1;
    const zb = K.ZBRAN.mrkev;
    let best = null;
    for (const smer of [kSmeru, -kSmeru]) for (let u = -0.4; u <= 1.21; u += 0.1) for (let sila = 0.15; sila <= 1.001; sila += 0.1) {
      const v = simuluj(st, k, zb, u, smer, sila, 0, null);
      if (!v) continue;
      const c = K.stredKrecka(k), d = Math.hypot(v.x - c.x, v.y - c.y);
      if (d < 46) continue;   // moc blízko – vlastní zranění
      const sk = skoreVybuchu(st, k.tym, v.x, v.y, zb.r, zb.dmg, 1) + (smer === kSmeru ? 12 : 0) + Math.min(d, 160) * 0.06 - (v.y > k.y + 20 ? 6 : 0);
      if (!best || sk > best.sk) best = { zb: 'mrkev', uhel: u, smer, sila, sk, bod: v, unik: true };
    }
    if (best && best.sk > -25) return best;
    return null;
  }

  function ovladej(st, dt) {
    const k = K.aktivniKrecek(st);
    const v = st.vstup;
    if (!k || st.faze === 'konec') return;
    const tym = st.tymy[k.tym];
    if (!tym.ai) return;
    if (!st._ai || st._ai.tah !== st.tahu) st._ai = { tah: st.tahu, stav: 'premysli', t: 0, chuzi: 0, bedna: 0 };
    const a = st._ai;
    a.t += dt;
    for (const key of ['vlevo', 'vpravo', 'nahoru', 'dolu', 'strilet']) v[key] = false;
    if (st.faze === 'ustup') {
      // utéct od místa dopadu / petardy, ale nespadnout z útesu
      const bod = a.bod;
      const smer = a.plan && a.plan.utek ? a.plan.utek : bod ? (bod.x > k.x ? -1 : 1) : 0;
      if (smer && bod && Math.abs(bod.x - k.x) < 150 && Math.abs(bod.y - k.y) < 120 && k.naZemi) {
        if (!a.utekOk || a.utekOk.t !== Math.floor(a.t * 4)) {
          const z = zkusChuzi(st, k, smer, 0.35);
          a.utekOk = { t: Math.floor(a.t * 4), ok: !z.spadl && z.dx > 2 };
        }
        if (a.utekOk.ok) { if (smer < 0) v.vlevo = true; else v.vpravo = true; }
      }
      return;
    }
    if (st.faze !== 'tah') return;
    if (a.stav === 'premysli') {
      if (a.t < 0.3 || !k.naZemi) return;
      // nejdřív sebrat bednu, je-li dosažitelná a zbude čas na výstřel
      if (a.bedna < 1) {
        a.bedna++;
        const b = blizkaBedna(st, k);
        if (b && b.cas < Math.min(7, st.tahCas - 12)) { a.stav = 'kBedne'; a.cilBedna = b.o; a.t = 0; a.x0 = k.x; a.tStoji = 0; return; }
      }
      if (!a.gen) a.gen = planuj(st, k, tym.ai);
      const r = a.gen.next();
      if (!r.done) return;
      a.gen = null;
      const plan = r.value;
      if (!(plan && plan.sk >= 14) && a.chuzi === 0 && a.uvezen == null) a.uvezen = jeUvezen(st, k);
      if (a.uvezen && !(plan && plan.sk >= 14)) {
        const u = planUniku(st, k, tym);
        if (u) { a.plan = u; a.stav = 'pripravit'; a.t = 0; }
        else { K.zvolZbran(st, 'preskok'); v.strilet = true; a.stav = 'hotovo'; }
        return;
      }
      if (plan && (plan.sk >= 14 || (a.chuzi >= 3 && plan.sk >= 8))) { a.plan = plan; a.stav = 'pripravit'; a.t = 0; }
      else if (a.chuzi < 3 && st.tahCas > 12) {
        const n = nejblizsiNepritel(st, k);
        a.smer = n ? (n.o.x > k.x ? 1 : -1) : (st.rng() < 0.5 ? -1 : 1);
        if (a.chuzi === 2) a.smer = -a.smer;   // zkusit i opačnou stranu
        a.stav = 'jdi'; a.t = 0; a.x0 = k.x; a.chuzi++;
      } else if (plan && plan.sk >= 8) { a.plan = plan; a.stav = 'pripravit'; a.t = 0; }
      else if (tym.zbrane.teleport !== 0 && tym.ai >= 2 && mistoProTeleport(st, k)) {
        a.plan = { zb: 'teleport', cil: mistoProTeleport(st, k), sk: 1 }; a.stav = 'pripravit'; a.t = 0;
      } else { K.zvolZbran(st, 'preskok'); v.strilet = true; a.stav = 'hotovo'; }
      return;
    }
    if (a.stav === 'kBedne') {
      const b = a.cilBedna;
      if (!st.predmety.includes(b) || a.t > 9 || st.tahCas < 10) { a.stav = 'premysli'; a.t = 0.3; return; }
      if (b.x > k.x + 1) v.vpravo = true; else if (b.x < k.x - 1) v.vlevo = true;
      // zaseknutý u překážky → skok
      if (k.naZemi && Math.abs(k.x - a.x0) < 0.3) { if ((a.tStoji += dt) > 0.3) { v.skok = true; a.tStoji = 0; } }
      else { a.tStoji = 0; a.x0 = k.x; }
      return;
    }
    if (a.stav === 'jdi') {
      if (a.t > 0.25 && (!a.dalOk || a.dalOk.t !== Math.floor(a.t * 3))) {
        const z = zkusChuzi(st, k, a.smer, 0.4);
        a.dalOk = { t: Math.floor(a.t * 3), ok: !(z.spadl && z.y > st.voda - 120) };
      }
      if (a.dalOk && !a.dalOk.ok) { a.stav = 'premysli'; a.t = 0.3; a.dalOk = null; return; }
      if (a.smer > 0) v.vpravo = true; else v.vlevo = true;
      if (a.t > 0.5 && Math.abs(k.x - a.x0) < 3 && k.naZemi) { v.skok = true; a.x0 = k.x - 10 * a.smer; }
      if (k.y > st.voda - 40) { a.smer = -a.smer; }
      if (a.t > 1.6) { a.stav = 'premysli'; a.t = 0.3; a.dalOk = null; }
      return;
    }
    const p = a.plan;
    if (a.stav === 'pripravit') {
      K.zvolZbran(st, p.zb);
      if (p.smer) v.otoc = p.smer;
      if (p.casovac) st.casovac = p.casovac;
      if (p.uhel != null) {
        const d = p.uhel - k.uhel;
        if (Math.abs(d) > 0.03) { if (d > 0) v.nahoru = true; else v.dolu = true; return; }
        k.uhel = p.uhel;
      }
      if (a.t < 0.35) return;
      a.bod = p.bod || (p.cil ? p.cil : null);
      if (p.cil) { v.cil = p.cil; v.klik = true; }
      a.stav = 'strilej'; a.t = 0;
      return;
    }
    if (a.stav === 'strilej') {
      const zb = K.ZBRAN[st.zbran];
      if (K.NABIJENA(zb)) {
        if (st.sila + dt / 1.1 < p.sila - 1e-6) { v.strilet = true; }
        else { st.sila = p.sila; st.nabiji = true; v.strilet = false; a.stav = 'hotovo'; }
      } else if (zb.druh === 'primo') {
        if (!a.pauza || a.t > a.pauza) { v.strilet = !a.drzel; a.drzel = !a.drzel; if (!v.strilet) a.pauza = a.t + 0.5; }
        if (st.strelZbyva === 0 && st.poStrele) a.stav = 'hotovo';
      } else if (zb.druh === 'cil') {
        if (!st.poStrele) { v.cil = p.cil; v.klik = true; }
        a.stav = 'hotovo';
      } else {
        v.strilet = true; a.stav = 'hotovo';
      }
    }
  }

  global.KRECCI_AI = { ovladej, naplanuj, simuluj, skoreVybuchu, zkusChuzi };
})(typeof window !== 'undefined' ? window : globalThis);
