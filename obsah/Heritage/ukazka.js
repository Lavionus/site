/* Ukázkový rodokmen: Lucemburkové na českém trůně a jejich nejbližší.
   Každý záznam (oddělené středníkem): id | jméno | příjmení | rodné příjmení | pohlaví | narození | místo | úmrtí | místo | povolání | otec | matka
   Nejistá data jsou schválně zapsaná neúplně. */
(function (g) {
  // celý seznam je jeden text, aby šel přeložit najednou (anglická verze má i anglická jména)
  const T = s => (g.I18N && g.I18N.t ? g.I18N.t(s) : s);
  const RADKY = `pot|Přemysl Otakar II.|Přemyslovec||m|asi 1233||26.8.1278|Suché Kruty|král český||;kun|Kunhuta|Uherská||z|asi 1245||9.9.1285|Praha|královna||;vii|Jindřich VII.|Lucemburský||m|asi 1275|Valenciennes|24.8.1313|Buonconvento|císař římský||;mab|Markéta|Brabantská||z|4.10.1276||14.12.1311|Janov|||;v2|Václav II.|Přemyslovec||m|27.9.1271||21.6.1305|Praha|král český a polský|pot|kun;gut|Guta|Habsburská||z|13.3.1271||18.6.1297|Praha|královna||;v3|Václav III.|Přemyslovec||m|6.10.1289|Praha|4.8.1306|Olomouc|král český|v2|gut;anp|Anna|Korutanská|Přemyslovna|z|15.10.1290||3.9.1313|||v2|gut;eli|Eliška|Lucemburská|Přemyslovna|z|20.1.1292|Praha|28.9.1330|Praha|královna|v2|gut;jan|Jan|Lucemburský||m|10.8.1296|Lucemburk|26.8.1346|Kresčak|král český|vii|mab;bea|Beatrix|Bourbonská||z|1320||1383||||;mar|Markéta|Lucemburská||z|8.7.1313||11.7.1341|Praha||jan|eli;jit|Jitka|Lucemburská||z|20.5.1315||11.9.1349|||jan|eli;k4|Karel IV.|Lucemburský||m|14.5.1316|Praha|29.11.1378|Praha|císař a král|jan|eli;jji|Jan Jindřich|Lucemburský||m|12.2.1322|Mělník|12.11.1375|Brno|markrabě moravský|jan|eli;vlu|Václav|Lucemburský||m|25.2.1337|Praha|1383|Lucemburk|vévoda|jan|bea;bla|Blanka|z Valois||z|asi 1316||1.8.1348|Praha|||;afa|Anna|Falcká||z|26.9.1329||2.2.1353|Praha|||;asv|Anna|Svídnická||z|1339||11.7.1362|Praha|||;alp|Alžběta|Pomořanská||z|asi 1347||1393|Hradec Králové|||;mak|Markéta|Lucemburská||z|1335||1349|||k4|bla;kat|Kateřina|Lucemburská||z|1342||1395|||k4|bla;v4|Václav IV.|Lucemburský||m|26.2.1361|Norimberk|16.8.1419|Kunratice|král český|k4|asv;zik|Zikmund|Lucemburský||m|15.2.1368|Norimberk|9.12.1437|Znojmo|císař a král|k4|alp;anl|Anna|Lucemburská||z|1366|Praha|7.6.1394||královna anglická|k4|alp;jzh|Jan|Zhořelecký||m|22.6.1370|Praha|1.3.1396|Neuzelle|vévoda|k4|alp;joh|Johana|Bavorská||z|asi 1362||31.12.1386||||;zof|Žofie|Bavorská||z|1376||1428|Prešpurk|||;bar|Barbora|Celská||z|asi 1392||11.7.1451|Mělník|||;all|Alžběta|Lucemburská||z|7.10.1409|Praha|19.12.1442|Ráb||zik|bar;alb|Albrecht II.|Habsburský||m|16.8.1397|Vídeň|27.10.1439|Neszmély|král český||;anh|Anna|Habsburská||z|1432||1462|||alb|all;alh|Alžběta|Habsburská||z|asi 1437||30.8.1505|||alb|all;lad|Ladislav|Pohrobek||m|22.2.1440|Komárno|23.11.1457|Praha|král český|alb|all`;
  const SVATBY = `v2,gut,1285,Cheb;jan,eli,1.9.1310,Špýr;jan,bea,1334,;k4,bla,1323,Paříž;k4,afa,3.1349,Bacharach;k4,asv,27.5.1353,Budín;k4,alp,21.5.1363,Krakov;v4,joh,1370,;v4,zof,1389,;zik,bar,1405,;alb,all,1422,Vídeň;pot,kun,1261,;vii,mab,1292,`;
  const POZN = { lad: 'Narodil se čtyři měsíce po otcově smrti, odtud přízvisko.', k4: 'Původně pokřtěný Václav, jméno Karel přijal při biřmování ve Francii.', jan: 'Padl v bitvě u Kresčaku, v té době už slepý.' };
  g.HERITAGE_UKAZKA = function (J) {
    const lide = T(RADKY).split(';').map(r => {
      const [id, firstName, lastName, birthSurname, pohl, n, mn, u, mu, occupation, o, m] = r.split('|');
      return J.prazdnaOsoba({ id: 'ukazka-' + id, firstName, lastName, birthSurname, gender: pohl === 'm' ? 'male' : 'female', birthDate: J.normalizujDatum(n) || '', birthPlace: mn,
        deathDate: J.normalizujDatum(u) || '', deathPlace: mu, occupation, parents: [o, m].filter(Boolean).map(x => 'ukazka-' + x), notes: T(POZN[id] || '') });
    }), podle = id => lide.find(p => p.id === 'ukazka-' + id);
    for (const s of T(SVATBY).split(';')) {
      const [a, b, date, place] = s.split(','), p = podle(a), q = podle(b), z = { date: J.normalizujDatum(date) || '', place: place || '' };
      p.partners.push(q.id); q.partners.push(p.id); p.marriages[q.id] = z; q.marriages[p.id] = { ...z };
    }
    return { lide, koren: 'ukazka-k4' };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
