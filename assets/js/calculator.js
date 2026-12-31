/*!
 * Het Proeven – portiecalculator (één centraal systeem voor alle recepten)
 *
 * Uitgangspunt: kookkundig verantwoord afronden, niet alleen wiskundig.
 *
 *  - Groenten en fruit (ui, sjalot, paprika, courgette …): hele aantallen. Komt er één stuk uit,
 *    dan kiest de calculator zo nodig een passend formaat ("1 kleine ui" in plaats van ¼ ui).
 *  - Eetlepels en theelepels: praktische hoeveelheden (½, 1, 1½, 2 …). Geen ⅛, ⅓ of ⅔ lepel.
 *    Een kwart of halve lepel alleen als de berekende hoeveelheid werkelijk zo klein is.
 *  - Gewicht en volume worden intern altijd in gram en milliliter gerekend (kg → g, l → ml, dl → ml),
 *    daarna praktisch weergegeven (1125 ml → "1,1 l"). Gewicht wordt nooit in volume omgezet of andersom.
 *  - Precisie-ingrediënten (gelatine, agar, gist, xanthaan …) behouden hun nauwkeurigheid.
 *  - Hele eieren zijn hele aantallen. Eiwit, eidooier en ei als technisch onderdeel (losgeklopt,
 *    om te bestrijken …) worden in gram weergegeven als dat geen heel aantal oplevert.
 *  - Beide waarden van een bereik schalen mee.
 *  - Vast: data-fixed op .ing-amount of .ing-row; alles met "per …", "pp", "elk" of "naar smaak".
 *  - Hoeveelheden in tekst: <span class="q">8 el</span> schaalt mee (voor fase 2).
 *  - Portiemodel (data-mode op de schuif): "personen" (ook porties), "stuks" (aantal stuks) of
 *    "x" (een basisrecept, 0,5× … 4×). Op de basishoeveelheid staat altijd de oorspronkelijke tekst.
 */
(function (root) {
  'use strict';

  var FR = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅙': 1 / 6 };
  var FRCH = '½¼¾⅓⅔⅛⅜⅝⅞⅙';
  var NUM = '(?:\\d+(?:[,.]\\d+)?[' + FRCH + ']?|[' + FRCH + '])';
  var RX = new RegExp('^(\\s*(?:ca\\.?|circa|±|~)\\s*)?(' + NUM + ')(?:(\\s*[–-]\\s*)(' + NUM + '))?');

  function tokVal(t) {
    var m = t.match(new RegExp('^(\\d+(?:[,.]\\d+)?)?([' + FRCH + '])?$'));
    if (!m) return NaN;
    return (m[1] ? parseFloat(m[1].replace(',', '.')) : 0) + (m[2] ? FR[m[2]] : 0);
  }

  // ---- weergave ---------------------------------------------------------
  var GLYPH = [[0.125, '⅛'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];
  function fmtFrac(v) {
    var w = Math.floor(v + 1e-6), f = v - w;
    if (f < 1e-6) return String(w);
    for (var i = 0; i < GLYPH.length; i++) {
      if (Math.abs(f - GLYPH[i][0]) < 1e-3) return (w > 0 ? String(w) : '') + GLYPH[i][1];
    }
    return fmtDec(v);
  }
  function fmtDec(v) { return String(Math.round(v * 100) / 100).replace('.', ','); }

  // ---- afronden: algemeen -------------------------------------------------
  // dichtstbijzijnde kandidaat; bij gelijke afstand de grotere
  // bij gelijke afstand: onder de 1 de grotere (¾ → 1), daarboven de kleinere (1¼ → 1)
  function nearest(v, cands) {
    var up = v < 1, best = cands[0], d = Math.abs(v - cands[0]);
    for (var i = 1; i < cands.length; i++) {
      var e = Math.abs(v - cands[i]);
      if (e < d - 1e-9 || (up && e <= d + 1e-9)) { d = e; best = cands[i]; }
    }
    return best;
  }
  function grid(max, step, from) {
    var a = [];
    for (var x = from; x <= max + 1e-9; x += step) a.push(Math.round(x * 1000) / 1000);
    return a;
  }
  function roundHalfUp(v) { return Math.floor(v + 0.5 + 1e-9); }

  // lepels: praktisch (geen ⅛ ⅓ ⅔) …
  var G_TL = [0.25, 0.5].concat(grid(4, 0.5, 1), grid(40, 1, 5));
  var G_EL = [0.5].concat(grid(4, 0.5, 1), grid(40, 1, 5));
  // … precisie-ingrediënten houden de fijne verdeling
  var G_TL_FINE = [0.125, 0.25, 1 / 3, 0.5, 2 / 3, 0.75].concat(grid(2, 0.25, 1), grid(5.5, 0.5, 2.5), grid(60, 1, 6));
  var G_EL_FINE = [0.25, 1 / 3, 0.5, 2 / 3, 0.75].concat(grid(3, 0.25, 1), grid(8, 0.5, 3.5), grid(80, 1, 9));
  var G_CM = [0.5].concat(grid(6, 0.5, 1), grid(60, 1, 7));
  var G_COUNT = [0.5].concat(grid(2.5, 0.5, 1));

  function spoon(v, unit, fine, lock) {
    // geeft {v, unit}; v = 0 betekent "snufje". lock: eenheid mag niet wisselen (bereiken)
    var tl = unit === 'tl' ? v : v * 3;
    if (lock) {
      if (unit === 'tl') return v < 0.19 ? { v: 0, unit: 'tl' } : { v: nearest(v, fine ? G_TL_FINE : G_TL), unit: 'tl' };
      return { v: nearest(v, fine ? G_EL_FINE : G_EL), unit: 'el' };
    }
    if (fine) {
      if (unit === 'tl') return tl < 0.0625 ? { v: 0, unit: 'tl' } : { v: nearest(tl, G_TL_FINE), unit: 'tl' };
      return { v: nearest(v, G_EL_FINE), unit: 'el' };
    }
    if (unit === 'el' && v < 0.4) { unit = 'tl'; v = tl; } // te weinig voor een halve eetlepel → theelepels
    if (unit === 'tl') {
      if (v < 0.19) return { v: 0, unit: 'tl' };
      if (v >= 6) { // zes theelepels of meer: liever eetlepels als dat nauwkeurig genoeg gaat
        var e = nearest(v / 3, G_EL);
        if (Math.abs(e * 3 - v) / v <= 0.06) return { v: e, unit: 'el' };
      }
      return { v: nearest(v, G_TL), unit: 'tl' };
    }
    return { v: nearest(v, G_EL), unit: 'el' };
  }

  // gram/ml: praktisch, hoogstens 3 % afwijking waar het kan
  function roundMass(v, precise) {
    if (precise) {
      if (v < 10) return Math.max(0.05, Math.round(v * 20) / 20);
      if (v < 50) return Math.round(v * 2) / 2;
      return Math.round(v);
    }
    if (v < 10) return Math.max(1, Math.round(v));
    var steps = [500, 250, 100, 50, 25, 10, 5, 2, 1];
    for (var i = 0; i < steps.length; i++) {
      var r = Math.round(v / steps[i]) * steps[i];
      if (r > 0 && Math.abs(r - v) <= 0.03 * v) return r;
    }
    return Math.round(v);
  }

  // ---- classificatie ----------------------------------------------------
  var PRECISE = /gelatine|agar|xanthan|alginaat|calciumlactaat|gist\b|bakpoeder|natron|\bsoda\b|pekelzout|nitriet|pectine|lecithine|isomalt|glucose|fondant|zuurdesem|starter|transglutaminase|calciumchloride|sucrose/i;
  var EGG_PART = /(^|[^a-zé])(eiwit|eiwitten|eidooiers?|eigeel|eigelen)([^a-zé]|$)/i;
  var EGG_PLAIN = /(^|[^a-zé])(eieren|ei|eitje|eitjes)([^a-zé]|$)/i;
  var EGG_TECH = /geklopt|bestrijken|klop|beslag|deeg|paneer|panade|binden|bestuiven/i;
  var VEG = /(^|[^a-zé])(ui|uien|sjalot|sjalotten|sjalotjes|bosui|bosuien|zilverui|zilveruien|lenteui|lente-ui|lenteuitjes?|paprika'?s?|courgettes?|aubergines?|tomaten?|tomaat|trostomaten|wortels?|wortelen|winterwortel|peen|prei|venkel|venkelknol|aardappel|aardappelen|komkommers?|champignons?|avocado'?s?|mango'?s?|appels?|peren?|pepers?|chilipepers?|bleekselderij|knolselderij|radijs|radijsjes|pastinaak|pompoen|bieten?|bietjes|citroen|citroenen|limoen|limoenen|sinaasappel|sinaasappels|grapefruit|ananas|meloen|mais|maiskolf|maiskolven|bloemkool|broccoli|spitskool|savooiekool|paksoi|kropsla|little gem|gem|andijvie|artisjok|artisjokken)([^a-zé]|$)/i;
  var CITRUS = /citroen|limoen|sinaasappel|grapefruit|avocado|ananas|meloen/i;
  var WHOLE_NAME = /(^|[^a-zé])(kwarteleitjes?|kwartelei|garnalen|gamba'?s?|langoustines?|scampi'?s?|oesters?|coquilles|jakobsschelpen|tortilla'?s?|wraps?|pita'?s?|broodjes?|loempia'?s?|loempiavellen|filodeeg|vellen|wonton\w*|blini'?s?|taartjes?|tartelettes?|filets?|haasjes?|kipdijen?|kippendijen|kippenpoten|eendenborst\w*|kwartels?|teentjes?|teen)([^a-zé]|$)/i;
  var WHOLE_UNITS = /^(teen|tenen|teentje|teentjes|stengel|stengels|takje|takjes|blaadjes|blaadje|blad|bladeren|sneetjes|sneetje|sneden|plakjes|plakje|vellen|vel|stuks|stuk|stukken|stukje|stukjes|bollen|bol|druppel|druppels|korrels|kruidnagels|sterren|ster|snuf|snufje|mespuntje|mespunt|stokjes|stokje|reepjes|reepje|kommetjes|schijfjes|schijf|partjes|partje|bloemetjes)$/i;
  var SIZE_WORDS = /^(grote|middelgrote|kleine|groot|middelgroot|klein)$/i;
  var FIXED_REST = /(\bper\b|\bpp\b|\belk\b|\belke\b|\bp\.p\.|\bp\/p\b|\bvan elk\b|\bnaar smaak\b)/i;
  var EGG_G = { eiwit: 33, eidooier: 18, ei: 50 };

  function unitOf(rest) {
    var r = rest.replace(/^\s+/, '').replace(/^(ca\.?|circa)\s+/i, '');
    var m = r.match(/^([A-Za-zéëïöüÉ]+\.?)/);
    return m ? m[1].replace(/\.$/, '').toLowerCase() : '';
  }

  // enkelvoud/meervoud van de eenheid na het getal (1 teentje / 2 teentjes)
  var PL = { teentje: 'teentjes', teen: 'tenen', takje: 'takjes', stengel: 'stengels', sneetje: 'sneetjes', plakje: 'plakjes', blaadje: 'blaadjes', druppel: 'druppels', stukje: 'stukjes', schijfje: 'schijfjes', partje: 'partjes', reepje: 'reepjes' };
  var SG = {}; Object.keys(PL).forEach(function (k) { SG[PL[k]] = k; });
  function number(rest, v) {
    var m = rest.match(/^(\s*)([A-Za-zéëïöü]+)/);
    if (!m) return rest;
    var low = m[2].toLowerCase();
    if (v <= 1 && SG[low]) return m[1] + SG[low] + rest.slice(m[0].length);
    if (v > 1 && PL[low]) return m[1] + PL[low] + rest.slice(m[0].length);
    return rest;
  }

  // ---- formaat (klein / middelgroot / groot) voor 1 stuk groente -----------
  var SIZE_W = { klein: 0.5, middelgroot: 1, groot: 1.5 };
  function sizeKey(w) { w = w.toLowerCase(); if (/^klein/.test(w)) return 'klein'; if (/^middel/.test(w)) return 'middelgroot'; return 'groot'; }
  function sizeWord(key, plural) {
    return { klein: 'kleine', middelgroot: 'middelgrote', groot: 'grote' }[key].replace(/e$/, plural === false ? '' : 'e');
  }
  // bepaalt het formaat voor 1 stuk bij een berekende hoeveelheid v (<1,4)
  function pickSize(v, current) {
    var target = v * SIZE_W[current], best = current, d = Math.abs(SIZE_W[current] - target);
    ['klein', 'middelgroot', 'groot'].forEach(function (k) {
      var e = Math.abs(SIZE_W[k] - target);
      if (e < d - 1e-9 || (Math.abs(e - d) < 1e-9 && SIZE_W[k] > SIZE_W[best] && best !== current)) { d = e; best = k; }
    });
    return best;
  }
  var NAME_VEG_START = new RegExp('^(?:(grote|middelgrote|kleine|groot|middelgroot|klein)\\s+)?((?:rode|gele|groene|witte|oranje|paarse|zoete|vastkokende)\\s+)?(' + VEG.source.replace(/^\(\^\|\[\^a-zé\]\)\(/, '').replace(/\)\(\[\^a-zé\]\|\$\)$/, '') + ')(?![a-zé])', 'i');

  // ---- één segment ("1½ tl", "80–100 g", "2 (ca. 400 g)") ---------------
  function scaleSegment(seg, f, ctx) {
    var m = seg.match(RX);
    if (!m) return null;
    var rest = seg.slice(m[0].length);
    if (FIXED_REST.test(rest)) return seg;
    var name = ctx.name || '';
    var own = unitOf(rest);
    var unit = own || ctx.inherit || '';
    var lo = tokVal(m[2]) * f;
    var hi = m[4] ? tokVal(m[4]) * f : null;
    var pre = m[1] || '';
    var precise = PRECISE.test(name);
    var sep = m[3] || '';
    var A, B = null, restOut = rest;

    function join(a, b) { return pre + a + (b != null && b !== a ? sep + b : '') + restOut; }

    // ---- lepels
    if (unit === 'tl' || unit === 'el') {
      if (unit === 'el' && own && !precise && Math.max(lo, hi || 0) < 0.8) { // bereik van minder dan een eetlepel → theelepels
        lo *= 3; if (hi != null) hi *= 3; unit = 'tl';
        rest = rest.replace(/^(\s*)(?:ca\.?\s*|circa\s*)?el\b/i, '$1tl'); restOut = rest;
      }
      var s1 = spoon(lo, unit, precise);
      var s2 = hi != null ? spoon(hi, unit, precise) : null;
      var outUnit = s1.unit;
      if (s2 && s2.unit !== outUnit) { // bereik mag niet van eenheid wisselen
        s1 = spoon(lo, unit, precise, true); s2 = spoon(hi, unit, precise, true); outUnit = unit;
      }
      if (own && outUnit !== own) restOut = rest.replace(/^(\s*)(?:ca\.?\s*|circa\s*)?(tl|el)\b/i, '$1' + outUnit);
      if (s1.v === 0 && (!s2 || s2.v === 0)) return pre.trim() ? pre + 'snufje' : 'snufje';
      var a = s1.v || (precise ? G_TL_FINE[0] : G_TL[0]);
      var b = s2 ? s2.v : null;
      if (b != null && b < a) { var t = a; a = b; b = t; }
      A = fmtFrac(a); B = b != null ? fmtFrac(b) : null;
      return join(A, B);
    }

    // ---- gewicht en volume: intern altijd g en ml
    if (/^(g|ml|kg|l|liter|dl)$/.test(unit) && own) {
      var mult = { g: 1, ml: 1, kg: 1000, l: 1000, liter: 1000, dl: 100 }[unit];
      var kind = (unit === 'g' || unit === 'kg') ? 'g' : 'ml';
      var ga = roundMass(lo * mult, precise), gb = hi != null ? roundMass(hi * mult, precise) : null;
      if (gb != null && gb < ga) { var tt = ga; ga = gb; gb = tt; }
      var top = gb != null ? gb : ga;
      var u, fa, fb;
      if (unit === 'dl' && top < 1000 && (ga % 25 === 0) && (gb == null || gb % 25 === 0)) {
        u = 'dl'; fa = fmtFrac(ga / 100); fb = gb != null ? fmtFrac(gb / 100) : null;
      } else if (top >= 1000 && !precise) {
        u = kind === 'g' ? 'kg' : 'l'; fa = fmtDec(ga / 1000); fb = gb != null ? fmtDec(gb / 1000) : null;
      } else {
        u = kind; fa = precise ? fmtDec(ga) : String(ga); fb = gb != null ? (precise ? fmtDec(gb) : String(gb)) : null;
      }
      restOut = rest.replace(/^(\s*)(?:ca\.?\s*|circa\s*)?(kg|g|ml|dl|liter|l)\b/i, '$1' + u);
      return join(fa, fb && fb !== fa ? fb : null);
    }

    // ---- lengte
    if (unit === 'cm') {
      var ca = nearest(lo, G_CM), cb = hi != null ? nearest(hi, G_CM) : null;
      return join(fmtFrac(ca), cb != null ? fmtFrac(cb) : null);
    }

    // ---- ei-onderdelen als technisch bestanddeel: in gram als het geen heel aantal is
    var emptyUnit = (own === '' && !ctx.inherit) || SIZE_WORDS.test(own);
    var eggKey = null;
    if (emptyUnit && !/\(/.test(seg)) {
      if (EGG_PART.test(name) && !EGG_PLAIN.test(name)) eggKey = /eiwit/i.test(name) ? 'eiwit' : 'eidooier';
      else if (EGG_PLAIN.test(name) && EGG_TECH.test(name)) eggKey = 'ei';
    }
    if (eggKey) {
      var nearInt = function (v) { return v >= 1 && Math.abs(v - Math.round(v)) <= 0.2; };
      if (nearInt(lo) && (hi == null || nearInt(hi))) {
        var ia = Math.round(lo), ib = hi != null ? Math.round(hi) : null;
        return join(String(ia), ib != null && ib !== ia ? String(ib) : null);
      }
      var wa = roundMass(lo * EGG_G[eggKey], false), wb = hi != null ? roundMass(hi * EGG_G[eggKey], false) : null;
      var hasCa = /ca|circa|±|~/i.test(pre);
      return (hasCa ? pre : 'ca. ') + wa + (wb != null && wb !== wa ? sep + wb : '') + ' g' + rest.replace(/^\s*/, ' ').replace(/^\s+$/, '');
    }

    // ---- stuks: groente en fruit (hele aantallen), overige telbare dingen
    var isVeg = emptyUnit && (VEG.test(name) || VEG.test(rest));
    var wholeUnit = WHOLE_UNITS.test(unit) || /^(x)$/.test(unit);
    var rf;
    if (wholeUnit || WHOLE_NAME.test(name) && emptyUnit || (EGG_PLAIN.test(name) && emptyUnit)) {
      rf = function (v) { return Math.max(1, roundHalfUp(v)); };
    } else if (isVeg && CITRUS.test(name + ' ' + rest)) {
      rf = function (v) { return v < 3 ? nearest(v, [0.5].concat(grid(3, 0.5, 1))) : roundHalfUp(v); };
    } else if (isVeg) {
      rf = function (v) { return Math.max(1, roundHalfUp(v)); };
    } else {
      rf = function (v) { return v < 2.75 ? nearest(v, G_COUNT) : roundHalfUp(v); };
    }
    var na = rf(lo), nb = hi != null ? rf(hi) : null;
    if (nb != null && nb < na) { var t3 = na; na = nb; nb = t3; }

    // formaat aanpassen als er maar één stuk uitkomt en dat veel te groot/klein is
    if (isVeg && !CITRUS.test(name + ' ' + rest) && nb == null && na === 1 && lo <= 1.4 && Math.abs(lo - 1) > 0.2 && !wholeUnit) {
      var adjR = rest.match(/^(\s*)(grote|middelgrote|kleine|groot|middelgroot|klein)(\s|$)/i);
      var adjN = name.match(/^(grote|middelgrote|kleine|groot|middelgroot|klein)\s+/i);
      var cur = adjR ? sizeKey(adjR[2]) : adjN ? sizeKey(adjN[1]) : 'middelgroot';
      var want = pickSize(lo, cur);
      if (want !== cur) {
        if (adjR) {
          var plural = /e$/i.test(adjR[2]);
          restOut = adjR[1] + sizeWord(want, plural) + rest.slice(adjR[0].length - adjR[3].length);
          if (!plural) restOut = restOut.replace(/^(\s*)([a-z]+)e(?=\s|$)/i, '$1$2');
        } else if (NAME_VEG_START.test(name)) {
          var nm = name.match(NAME_VEG_START);
          var base = nm[1] ? name.slice(nm[1].length).replace(/^\s+/, '') : name;
          ctx.nameOut = sizeWord(want, true) + ' ' + base;
        }
      }
    }
    var lastv = nb != null ? nb : na;
    restOut = number(restOut, lastv);
    return join(fmtFrac(na), nb != null && nb !== na ? fmtFrac(nb) : null);
  }

  // ---- complete hoeveelheid ("1 + 1 tl", "2 liter + 12 g") --------------
  function scaleItem(orig, factor, name) {
    var res = { amount: orig, name: null };
    var o = String(orig == null ? '' : orig).trim();
    if (!o || factor === 1 || !isFinite(factor)) return res;
    if (!/^\s*(ca\.?|circa|±|~)?\s*[\d½¼¾⅓⅔⅛⅜⅝⅞⅙]/i.test(o)) return res; // tekst zonder getal
    var par = '', core = o;
    var pi = o.indexOf('(');
    if (pi > 0) { core = o.slice(0, pi).replace(/\s+$/, ''); par = ' ' + o.slice(pi); }
    var parts = core.split(/(\s+\+\s+|\s+en\s+|\s+\/\s+)/);
    var segs = [], seps = [];
    for (var i = 0; i < parts.length; i++) (i % 2 ? seps : segs).push(parts[i]);
    var inherit = '';
    for (var k = segs.length - 1; k >= 0; k--) {
      var mm = segs[k].match(RX);
      if (mm) { var u = unitOf(segs[k].slice(mm[0].length)); if (u) inherit = u; }
    }
    var ctx = { name: name || '', inherit: '', nameOut: null };
    var out = '';
    for (var j = 0; j < segs.length; j++) {
      ctx.inherit = segs.length > 1 ? inherit : '';
      var r = scaleSegment(segs[j], factor, ctx);
      if (r == null) return { amount: orig, name: null };
      out += r + (seps[j] || '');
    }
    return { amount: out + par, name: ctx.nameOut };
  }
  function scaleAmount(orig, factor, name) { return scaleItem(orig, factor, name).amount; }

  // ---- pagina-koppeling -------------------------------------------------
  function fmtX(v) { return fmtFrac(v) + '×'; }

  function init() {
    if (typeof document === 'undefined') return;
    var slider = document.getElementById('portie-slider');
    var valEl = document.getElementById('portie-val');
    if (!slider) return;
    var basis = parseFloat(slider.getAttribute('data-basis'));
    if (!(basis > 0)) basis = 4;
    var mode = slider.getAttribute('data-mode') || 'personen';

    var items = [];
    document.querySelectorAll('.ing-amount').forEach(function (el) {
      var row = el.closest('.ing-row');
      var fixed = el.hasAttribute('data-fixed') || (row && row.hasAttribute('data-fixed'));
      var nameEl = row && row.querySelector('.ing-naam');
      items.push({ el: el, orig: el.textContent.trim(), nameEl: nameEl, origName: nameEl ? nameEl.textContent : '', fixed: fixed });
    });
    document.querySelectorAll('.q').forEach(function (el) {
      items.push({ el: el, orig: el.textContent.trim(), nameEl: null, origName: el.getAttribute('data-name') || '', fixed: el.hasAttribute('data-fixed') });
    });

    function show(p) { if (valEl) valEl.textContent = mode === 'x' ? fmtX(p / basis) : p; }
    slider.value = basis;
    show(basis);
    slider.addEventListener('input', function () {
      var p = parseFloat(slider.value);
      show(p);
      var f = p / basis;
      items.forEach(function (it) {
        if (it.fixed) { it.el.textContent = it.orig; return; }
        var r = scaleItem(it.orig, f, it.origName.trim());
        it.el.textContent = r.amount;
        if (it.nameEl) it.nameEl.textContent = r.name != null ? r.name : it.origName;
      });
    });
  }

  var api = { scaleAmount: scaleAmount, scaleItem: scaleItem, init: init };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.HPCalc = api;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : this);

/* ===== Ingrediënten afvinken (los van de rekenlogica hierboven) =====
 * Tijdens het koken: ingrediëntregel aanklikken = doorstrepen en grijs; nogmaals = terug.
 * De stand leeft alleen in de pagina (geen opslag): pagina verlaten of verversen = alles leeg.
 * De calculator wijzigt alleen de tekst in .ing-naam/.ing-amount; de regel zelf (.ing-row) blijft staan,
 * dus afgevinkte regels blijven afgevinkt als het aantal personen verandert. */
(function () {
  if (typeof document === 'undefined') return;
  function setup() {
    var rows = document.querySelectorAll('.col-ingredients .ing-row');
    if (!rows.length) return;
    function toggle(row) {
      var on = !row.classList.contains('is-checked');
      row.classList.toggle('is-checked', on);
      row.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    rows.forEach(function (row) {
      row.setAttribute('role', 'checkbox');
      row.setAttribute('aria-checked', 'false');
      row.setAttribute('tabindex', '0');
    });
    var box = document.querySelector('.col-ingredients');
    box.addEventListener('click', function (e) {
      var row = e.target.closest && e.target.closest('.ing-row');
      if (!row || !box.contains(row) || e.target.closest('a')) return;
      var sel = window.getSelection && window.getSelection();
      if (sel && !sel.isCollapsed && String(sel).length > 0) return; // tekst selecteren is geen klik
      toggle(row);
    });
    box.addEventListener('keydown', function (e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      var row = e.target.closest && e.target.closest('.ing-row');
      if (!row || e.target !== row) return;
      e.preventDefault();
      toggle(row);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();
