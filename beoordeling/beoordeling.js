/* Het Proeven — beoordelingen (centraal voor alle recepten).
   Eén systeem voor de sterren onder de titel en het formulier onderaan.
   Opslaan via Supabase-functie plaats_beoordeling; gemiddelde/aantal via view recept_beoordelingen. */
(function(){
  'use strict';
  var SU='https://mgbqqbrsunwgspcizynp.supabase.co';
  var SK='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1nYnFxYnJzdW53Z3NwY2l6eW5wIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4Mzk2NjksImV4cCI6MjA5MzQxNTY2OX0.05YYDh6m79H8VoVMyCRfd0V2NbvOUd6Nz4IXpo4o30g';
  var MIN_GOOGLE=3; /* aggregateRating pas doorgeven vanaf dit aantal bezoekersstemmen */
  var el=document.currentScript||document.querySelector('script[data-slug]');
  var SL=el&&el.getAttribute('data-slug'); if(!SL)return;
  var H={'apikey':SK,'Authorization':'Bearer '+SK};

  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);}catch(e){}return null;}
  function nieuwToken(){
    try{if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();}catch(e){}
    var a='';for(var i=0;i<32;i++)a+=Math.floor(Math.random()*16).toString(16);return a;
  }
  var token=ls('hp_stem_token');
  if(!token||!/^[A-Za-z0-9-]{16,64}$/.test(token)){token=nieuwToken();ls('hp_stem_token',token);}
  var eigen=parseInt(ls('hp_stem_'+SL),10)||0;

  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function st(n){n=Math.round(n);return '★'.repeat(n)+'☆'.repeat(5-n);}
  function ds(iso){return new Date(iso).toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric'});}
  function nl(x){return Number(x).toFixed(1).replace('.',',');}
  function $(id){return document.getElementById(id);}

  var groepen=[].slice.call(document.querySelectorAll('.hp-sterren'));
  var hero=document.querySelector('[data-hp-hero] .hp-ster-tekst');
  var velden=$('review-velden'), mel=$('review-melding'), knop=$('review-knop');
  var samenvatting=null,net=false;

  function toon(n){
    groepen.forEach(function(g){
      [].forEach.call(g.querySelectorAll('.hp-ster'),function(b){
        var v=+b.getAttribute('data-v');
        b.classList.toggle('aan',v<=n);
        b.classList.toggle('gem',n===0&&samenvatting&&v<=Math.round(samenvatting.gem));
        b.setAttribute('aria-checked',v===n?'true':'false');
      });
    });
    if(velden&&n>0)velden.classList.add('zichtbaar');
  }
  groepen.forEach(function(g){
    g.addEventListener('mouseover',function(e){var b=e.target.closest&&e.target.closest('.hp-ster');if(!b)return;var v=+b.getAttribute('data-v');g.classList.add('hover');[].forEach.call(g.querySelectorAll('.hp-ster'),function(x){x.classList.toggle('voor',+x.getAttribute('data-v')<=v);});});
    g.addEventListener('mouseleave',function(){g.classList.remove('hover');});
    g.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.hp-ster');if(!b)return;kies(+b.getAttribute('data-v'));});
    g.addEventListener('keydown',function(e){
      var b=e.target.closest&&e.target.closest('.hp-ster');if(!b)return;var v=+b.getAttribute('data-v');
      if(e.key==='ArrowRight'||e.key==='ArrowUp'){e.preventDefault();var n=g.querySelector('[data-v="'+Math.min(5,v+1)+'"]');n&&n.focus();}
      if(e.key==='ArrowLeft'||e.key==='ArrowDown'){e.preventDefault();var p=g.querySelector('[data-v="'+Math.max(1,v-1)+'"]');p&&p.focus();}
    });
  });

  /* ---------- opslaan ---------- */
  var keten=Promise.resolve();
  function rpc(rating,naam,opm){
    return fetch(SU+'/rest/v1/rpc/plaats_beoordeling',{method:'POST',headers:Object.assign({'Content-Type':'application/json'},H),
      body:JSON.stringify({p_slug:SL,p_rating:rating,p_naam:naam||null,p_opmerking:opm||null,p_token:token})}).then(function(r){
        if(r.ok)return true;
        if(r.status===404){ /* functie nog niet aanwezig: oude route behouden zodat niets stukgaat */
          return fetch(SU+'/rest/v1/reviews',{method:'POST',headers:Object.assign({'Content-Type':'application/json','Prefer':'return=minimal'},H),
            body:JSON.stringify({slug:SL,rating:rating,naam:naam||null,opmerking:opm||null})}).then(function(r2){return r2.ok||r2.status===201;});
        }
        return false;
      });
  }
  function opslaan(rating,naam,opm){
    var p=keten.then(function(){return rpc(rating,naam,opm);}).catch(function(){return false;});
    keten=p.then(function(){},function(){});
    return p;
  }
  function kies(n){
    eigen=n;ls('hp_stem_'+SL,String(n));toon(n);
    zegHero('Bezig met opslaan…');
    opslaan(n,null,null).then(function(ok){
      if(ok){net=true;if(mel)mel.textContent='';laadSamenvatting();laadLijst();}
      else zegHero('Dat lukte even niet. Probeer het later nog eens.');
    });
  }
  function zegHero(html){if(hero)hero.innerHTML=html;}

  if(knop){knop.addEventListener('click',function(){
    if(!eigen){mel.textContent='Kies eerst een aantal sterren.';return;}
    var hp=$('hp-website');if(hp&&hp.value){mel.textContent='✓ Bedankt!';return;}
    var naam=$('review-naam').value.trim(),opm=$('review-opmerking').value.trim();
    if(/(https?:\/\/|www\.)/i.test(naam+' '+opm)){mel.textContent='Links zijn in een opmerking niet toegestaan.';return;}
    if(!naam&&!opm){mel.textContent='Je beoordeling is opgeslagen. Voeg een naam of opmerking toe als je wilt.';return;}
    knop.disabled=true;mel.textContent='Bezig met opslaan…';
    opslaan(eigen,naam,opm).then(function(ok){
      knop.disabled=false;
      if(ok){mel.textContent='✓ Bedankt voor je opmerking!';laadSamenvatting(true);laadLijst();}
      else mel.textContent='Er ging iets mis. Probeer het later nog eens.';
    });
  });}

  /* ---------- samenvatting (gemiddelde + aantal, alleen bezoekersstemmen) ---------- */
  function laadSamenvatting(){
    return fetch(SU+'/rest/v1/recept_beoordelingen?slug=eq.'+encodeURIComponent(SL)+'&select=aantal,gemiddelde',{headers:H}).then(function(r){
      if(!r.ok)return null;return r.json();}).then(function(rows){
      samenvatting=(rows&&rows[0]&&rows[0].aantal>0)?{aantal:+rows[0].aantal,gem:+rows[0].gemiddelde}:null;
      toonSamenvatting();structuredData();
    }).catch(function(){samenvatting=null;toonSamenvatting();});
  }
  function toonSamenvatting(){
    var s=samenvatting,w=$('review-score-wrap');toon(eigen);
    if(w)w.innerHTML=s?'<div class="review-score-blok"><div class="review-getal">'+nl(s.gem)+'</div><div><div class="review-sterren-groot">'+st(s.gem)+'</div><div class="review-aantal">'+s.aantal+' '+(s.aantal===1?'beoordeling':'beoordelingen')+'</div></div></div>':'';
    if(!hero)return;
    var sub=eigen?(net?'Bedankt! ':'')+'Je gaf '+eigen+(eigen===1?' ster':' sterren')+'. <a href="#beoordelingen">Opmerking toevoegen</a>':(s?'Beoordeel dit recept':'');
    var hoofd=s?'<strong>'+nl(s.gem)+'</strong> ('+s.aantal+' '+(s.aantal===1?'beoordeling':'beoordelingen')+')':(eigen?'':'Beoordeel dit recept');
    hero.innerHTML=hoofd+(sub?(hoofd?'<span class="hp-sub">'+sub+'</span>':sub):'');
  }
  function structuredData(){
    try{
      var tags=document.querySelectorAll('script[type="application/ld+json"]');
      for(var i=0;i<tags.length;i++){
        var d=JSON.parse(tags[i].textContent);
        if(d&&d['@type']==='Recipe'){
          if(samenvatting&&samenvatting.aantal>=MIN_GOOGLE){
            d.aggregateRating={'@type':'AggregateRating','ratingValue':samenvatting.gem.toFixed(1),'ratingCount':samenvatting.aantal,'bestRating':'5','worstRating':'1'};
          }else delete d.aggregateRating;
          tags[i].textContent=JSON.stringify(d);break;
        }
      }
    }catch(e){}
  }

  /* ---------- lijst van beoordelingen ----------
     Nieuwe route: view reviews_openbaar (zonder verborgen tekst en zonder verwijderde spam, mét antwoord van Edwin).
     Bestaat die view nog niet, dan de oude lijst, zodat de site nooit stukgaat. */
  function haalLijst(openbaar){
    var url=openbaar?SU+'/rest/v1/reviews_openbaar?slug=eq.'+encodeURIComponent(SL)+'&select=rating,naam,opmerking,aangemaakt_op,antwoord_tekst,antwoord_op&order=aangemaakt_op.desc'
                    :SU+'/rest/v1/reviews?slug=eq.'+encodeURIComponent(SL)+'&select=rating,naam,opmerking,aangemaakt_op&order=aangemaakt_op.desc';
    return fetch(url,{headers:H}).then(function(r){if(!r.ok)return null;return r.json();});
  }
  function antwoordHtml(r){
    if(!r.antwoord_tekst)return '';
    return '<div class="review-antwoord"><div class="review-antwoord-top"><span class="review-antwoord-naam">Edwin | Het Proeven</span><span class="review-datum">'+ds(r.antwoord_op||r.aangemaakt_op)+'</span></div><div class="review-antwoord-tekst">'+esc(r.antwoord_tekst).replace(/\n/g,'<br>')+'</div></div>';
  }
  function laadLijst(){
    var box=$('reviews-lijst');if(!box)return Promise.resolve();
    return haalLijst(true).then(function(rv){return rv||haalLijst(false);}).catch(function(){return haalLijst(false);}).then(function(rv){
      if(!rv)return;
      box.innerHTML=rv.length===0?'<p style="font-size:14px;color:#aaa;font-style:italic">Nog geen beoordelingen. Wees de eerste!</p>':
        rv.map(function(r){return '<div class="review-item"><div class="review-item-top"><span class="review-naam">'+esc(r.naam||'Anoniem')+'</span><span class="review-sterren">'+st(r.rating)+'</span></div>'+(r.opmerking?'<div class="review-opmerking">'+esc(r.opmerking)+'</div>':'')+'<div class="review-datum">'+ds(r.aangemaakt_op)+'</div>'+antwoordHtml(r)+'</div>';}).join('');
    }).catch(function(){});
  }

  toon(eigen);
  laadSamenvatting();
  laadLijst();
})();
