/* ============================================================
   sochar/jadro/historie.js – Zpět/Znovu po krocích (tah štětce, operace).
   Krok = seznam záznamů:
     {druh:'poz'|'maska'|'barva', idx:Uint32Array, hod:Float32Array|Uint8Array}  – jen dotčené vrcholy
     {druh:'sit', sit:SCH.Sit}                                                   – celá síť (změna topologie)
     {druh:'doplnek', stav}  – drobný stav mimo síť (rámec zrcadla, odkaz na projekt), prohazuje vymenDoplnek()
   Zpět i Znovu hodnoty prohazují, takže stejný záznam slouží oběma směry.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};
  const SLOZEK = { poz: 3, maska: 1, barva: 3 };

  class Historie {
    constructor(limitMB = 300) {
      this.kroky = []; this.pozice = 0;     // kroky[0..pozice) jdou vrátit
      this.limit = limitMB * 1048576; this.bajtu = 0;
      this.akt = null; this.znacky = null; this.cisloTahu = 0;
      this.priZmene = null;
      this.kontext = null;          // např. id aktivního tělesa – uloží se do každého kroku
      this.vymenScenu = null;       // (stav) → předchozí stav; pro záznamy {druh:'scena'} (víc těles)
      this.vymenDoplnek = null;     // (stav) → předchozí stav; pro záznamy {druh:'doplnek'}
    }

    /** Začátek kroku (tah, operace). */
    zacni(sit, popis) {
      if (this.akt) this.konec(sit);
      this.akt = { popis, data: {}, sit: null, cas: Date.now() };
      if (!this.znacky || this.znacky.poz.length < sit.kapV) {
        this.znacky = { poz: new Uint32Array(sit.kapV), maska: new Uint32Array(sit.kapV), barva: new Uint32Array(sit.kapV) };
        this.cisloTahu = 0;
      }
      if (++this.cisloTahu >= 0xffffffff) { for (const k in this.znacky) this.znacky[k].fill(0); this.cisloTahu = 1; }
    }

    /** Před změnou vrcholů: uloží jejich původní hodnoty (jen poprvé v kroku). */
    zaznamenej(sit, druh, idx, n) {
      const a = this.akt; if (!a || a.sit) return;
      if (this.znacky.poz.length < sit.kapV) this._rozsirZnacky(sit.kapV);
      const Z = this.znacky[druh], c = this.cisloTahu, k = SLOZEK[druh];
      const pole = druh === 'poz' ? sit.poz : druh === 'maska' ? sit.maska : sit.barva;
      let d = a.data[druh];
      if (!d) d = a.data[druh] = { idx: [], hod: [] };
      for (let j = 0; j < n; j++) {
        const i = idx[j]; if (Z[i] === c) continue; Z[i] = c;
        d.idx.push(i);
        for (let q = 0; q < k; q++) d.hod.push(pole[i * k + q]);
      }
    }
    _rozsirZnacky(kap) {
      for (const k in this.znacky) { const x = new Uint32Array(kap); x.set(this.znacky[k]); this.znacky[k] = x; }
    }

    /** Před změnou topologie: uloží celou síť (jednou za krok). */
    zaznamenejSit(sit) {
      const a = this.akt; if (!a || a.sit) return;
      a.sit = sit.kopie(true); a.data = {};
    }

    /** Drobný stav mimo síť (rámec zrcadla…) – uloží se jednou za krok, před jeho změnou. */
    zaznamenejDoplnek(stav) {
      const a = this.akt; if (!a || a.doplnek) return;
      a.doplnek = stav;
    }

    /** Krok s celou scénou (víc těles): stav je cokoli, co umí vymenScenu() vrátit a obnovit. */
    zaznamenejScenu(popis, stav) {
      if (this.akt) this.konec();
      this.akt = { popis, data: {}, sit: null, scena: stav, cas: Date.now() };
      this.konec();
    }

    /** Konec kroku – prázdný krok se zahodí. Vrátí true, když se krok uložil. */
    konec() {
      const a = this.akt; this.akt = null;
      if (!a) return false;
      const zaznamy = [];
      if (a.scena) zaznamy.push({ druh: 'scena', stav: a.scena });
      if (a.sit) zaznamy.push({ druh: 'sit', sit: a.sit });
      if (a.doplnek) zaznamy.push({ druh: 'doplnek', stav: a.doplnek });
      for (const druh in a.data) {
        const d = a.data[druh]; if (!d.idx.length) continue;
        zaznamy.push({ druh, idx: Uint32Array.from(d.idx), hod: druh === 'barva' ? Uint8Array.from(d.hod) : Float32Array.from(d.hod) });
      }
      if (!zaznamy.length) return false;
      const krok = { popis: a.popis, cas: a.cas, zaznamy, kontext: this.kontext, bajtu: zaznamy.reduce((s, z) => s + velikost(z), 0) };
      // zahodit větev „Znovu“
      for (const k of this.kroky.splice(this.pozice)) this.bajtu -= k.bajtu;
      this.kroky.push(krok); this.pozice++; this.bajtu += krok.bajtu;
      while (this.bajtu > this.limit && this.kroky.length > 1) { const k = this.kroky.shift(); this.pozice--; this.bajtu -= k.bajtu; }
      if (this.priZmene) this.priZmene();
      return true;
    }

    lzeZpet() { return this.pozice > 0; }
    lzeZnovu() { return this.pozice < this.kroky.length; }

    /** Zpět – vrátí {sit?: nová síť, vrcholy: Uint32Array dotčených} nebo null. */
    zpet(sit) { if (this.akt) this.konec(); if (!this.lzeZpet()) return null; return this._prohod(sit, this.kroky[--this.pozice]); }
    znovu(sit) { if (this.akt) this.konec(); if (!this.lzeZnovu()) return null; return this._prohod(sit, this.kroky[this.pozice++]); }

    _prohod(sit, krok) {
      const vysl = { popis: krok.popis, sit: null, vrcholy: null, scena: false, kontext: krok.kontext };
      const dotcene = new Set();
      for (const z of krok.zaznamy) {
        if (z.druh === 'scena') { z.stav = this.vymenScenu(z.stav); vysl.scena = true; continue; }
        if (z.druh === 'doplnek') { if (this.vymenDoplnek) z.stav = this.vymenDoplnek(z.stav); continue; }
        if (z.druh === 'sit') { const stara = z.sit; z.sit = sit.kopie(true); if (!stara.vt) stara.sousednosti(); vysl.sit = stara; sit = stara; continue; }
        const k = SLOZEK[z.druh], pole = z.druh === 'poz' ? sit.poz : z.druh === 'maska' ? sit.maska : sit.barva;
        for (let j = 0; j < z.idx.length; j++) {
          const i = z.idx[j];
          if (i >= sit.nV) continue;
          for (let q = 0; q < k; q++) { const x = pole[i * k + q]; pole[i * k + q] = z.hod[j * k + q]; z.hod[j * k + q] = x; }
          dotcene.add(i);
        }
      }
      vysl.vrcholy = Uint32Array.from(dotcene);
      if (this.priZmene) this.priZmene();
      return vysl;
    }

    vycisti() { this.kroky = []; this.pozice = 0; this.bajtu = 0; this.akt = null; if (this.priZmene) this.priZmene(); }
  }
  function velikost(z) {
    if (z.druh === 'scena') return (z.stav && z.stav.bajtu) || 0;
    if (z.druh === 'doplnek') return 200;
    return z.druh === 'sit' ? z.sit.nV * 28 + z.sit.nT * 12 : z.idx.byteLength + z.hod.byteLength;
  }
  SCH.Historie = Historie;
})();
