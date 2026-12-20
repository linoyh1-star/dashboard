// Quote + contract documents: one renderer for the client's page (doc.html) and the dashboard's PDF copies.
// Plain JS on purpose, so doc.html loads fast without React/Babel. Every value from the lead is escaped.
(function(){
  const BIZ={name:'לינוי ניסים',tagline:'המופע הקומי לאירוע שלך!',id:'316369578',address:'גורודיסקי 36, רחובות',
    phone:'050-941-9988',email:'linoyh1@gmail.com',site:'www.linoynissim.co.il',brand:'לינוי ניסים ונפלאות'};
  const DEFAULT_SUMMARY='מופע קומי הכולל סטנדאפ מאולתר בשילוב משחקים תחרותיים, אינטראקטיביים ופרסים למנצחים. 60 דקות של צחוק!';

  const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=v=>{const n=Number(v);return isFinite(n)?n:0};
  const money=(v,dec=true)=>'₪'+num(v).toLocaleString('he-IL',dec?{minimumFractionDigits:2,maximumFractionDigits:2}:{maximumFractionDigits:2});
  // Firestore Timestamp, ISO string or Date → Date
  const toDate=v=>!v?null:v.toDate?v.toDate():new Date(v.seconds?v.seconds*1000:v);
  const dmy=v=>{if(!v)return '';const d=typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?new Date(v+'T12:00:00'):toDate(v);
    return isNaN(d)?esc(v):d.toLocaleDateString('he-IL',{day:'2-digit',month:'2-digit',year:'numeric'})};
  const dmyhm=v=>{const d=toDate(v);return d&&!isNaN(d)?d.toLocaleString('he-IL',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):''};
  const blank='<span style="color:#b0b0b0">—</span>';
  const val=v=>v===''||v==null?blank:esc(v);

  function quoteTotals(q){
    const items=(q.items||[]).map(i=>({...i,total:num(i.qty)*num(i.price)}));
    const travel=num(q.travel);
    const before=items.reduce((s,i)=>s+i.total,0)+travel;
    const discount=q.discountType==='pct'?Math.round(before*num(q.discount))/100:num(q.discount);
    const total=Math.max(0,before-discount);
    return{items,travel,discount,total};
  }

  const head=()=>`<div class="d-top"></div><div class="d-head"><img src="assets/logo.png" alt="${esc(BIZ.brand)}" crossorigin="anonymous">
    <div class="d-contact">${BIZ.phone}<br>${BIZ.email}<br>${BIZ.site}</div></div>`;
  const foot=right=>`<div class="d-foot"><span>${esc(BIZ.brand)}</span><span>${esc(right)}</span></div>`;
  const mySig=doc=>doc.mySig?`<img class="d-mysig" src="${esc(doc.mySig)}" alt="חתימת ${esc(BIZ.name)}">`:'<span class="d-mysig" style="display:inline-block;width:140px"></span>';

  // ── QUOTE ───────────────────────────────────────────────────────
  // opts.action: html for the bottom (approve button / approved note); none in PDFs
  function quote(doc,opts={}){
    const q=doc.data||{};
    const t=quoteTotals(q);
    const rows=t.items.map(i=>`<tr><td class="q">${esc(i.qty)}</td><td>${esc(i.desc)}</td><td class="n">${money(i.price)}</td><td class="n">${money(i.total)}</td></tr>`).join('')
      +`<tr><td class="q">1</td><td>נסיעות</td><td class="n">${t.travel?money(t.travel):'כלול'}</td><td class="n">${t.travel?money(t.travel):''}</td></tr>`
      +(t.discount?`<tr class="disc"><td class="q"></td><td>הנחה${q.discountType==='pct'?` (${esc(q.discount)}%)`:''}</td><td class="n"></td><td class="n">-${money(t.discount)}</td></tr>`:'');
    const facts=[['תאריך האירוע',q.eventDate?dmy(q.eventDate):''],['מקום',esc(q.location||'')],['כמות משתתפים',q.people?'כ-'+esc(q.people):'']].filter(f=>f[1]);
    return `<div class="ldoc${opts.flat?' flat':''}">${head()}<div class="d-body">
      <h1>הצעת מחיר ${esc(q.no||'')}</h1>
      <div class="d-meta">הופקה ${dmy(q.issued)}${q.validUntil?` · בתוקף עד ${dmy(q.validUntil)}`:''}</div>
      <div class="d-parties">
        <div class="d-box"><div class="d-lbl">לכבוד</div><b>${val(q.to)}</b>${q.contact?`<div>איש קשר: ${esc(q.contact)}</div>`:''}</div>
        <div class="d-box"><div class="d-lbl">מאת</div><b>${BIZ.name}</b><div>${BIZ.tagline}</div><div style="font-size:13px;color:var(--t2)">עוסק פטור ${BIZ.id} · ${BIZ.address}</div></div>
      </div>
      ${q.title?`<div class="d-sub">${esc(q.title)}</div>`:''}
      ${q.summary?`<div class="d-summary">${esc(q.summary)}</div>`:''}
      ${facts.length?`<div class="d-facts" style="grid-template-columns:repeat(${facts.length},1fr)">${facts.map(f=>`<div class="d-fact"><div class="d-lbl">${f[0]}</div><b>${f[1]}</b></div>`).join('')}</div>`:''}
      <div class="d-sub">פירוט</div>
      <table><tr><th class="q">כמות</th><th>פירוט</th><th class="n">מחיר</th><th class="n">סה"כ</th></tr>${rows}</table>
      <div class="d-totals">
        <div><span>סה"כ</span><span>${money(t.total)}</span></div>
        <div><span>מע"מ 0% (עוסק פטור)</span><span>${money(0)}</span></div>
        <div class="grand"><span>סה"כ לתשלום</span><span>${money(t.total)}</span></div>
      </div>
      <div class="d-note">ההצעה כוללת ציוד טכני (הגברה ומיקרופון).</div>
      <div class="d-sigline">חתימה: ${mySig(doc)}</div>
      ${opts.action||''}
    </div>${opts.flat?'':foot('הצעת מחיר '+(q.no||''))}</div>`;
  }

  // ── CONTRACT ────────────────────────────────────────────────────
  // mode 'sign': checkboxes, name field and signature pad for the client
  // mode 'view': the signed copy (ticks, client's signature, audit line) — what goes into the PDF
  function contract(doc,opts={}){
    const c=doc.data||{};
    const sign=opts.mode==='sign';
    const signed=doc.status==='signed';
    let ackN=0;
    const ack=(text='קראתי והבנתי')=>{const i=ackN++;
      return sign?`<label class="d-check"><input type="checkbox" class="d-ack" data-i="${i}">${text}</label>`
        :`<div class="d-check done"><span class="tick">✓</span>${text}</div>`};
    const signedDate=signed?dmy(doc.signedAt):'<span style="color:var(--t3)">יירשם אוטומטית בעת החתימה</span>';
    return `<div class="ldoc${opts.flat?' flat':''}">${head()}<div class="d-body">
    <h1>הסכם התקשרות</h1>
    <p class="d-hello">איזה כיף שבחרתם בי להצחיק אתכם באירוע שלכם!<br>אני כאן כדי להפוך את האירוע שלכם למיוחד, מגבש וקורע מצחוק!</p>
    <p style="color:var(--t2);margin-top:6px">כדי להבטיח חוויה מוצלחת ומהנה, חשוב שנערוך תיאום ציפיות מראש.</p>

    <div class="d-sec"><h2><span class="d-num">1</span>פרטי ההתקשרות</h2>
      <div class="d-grid2">
        <div><div class="d-lbl">הספק</div>${BIZ.name}, עוסק פטור ${BIZ.id}</div>
        <div><div class="d-lbl">הלקוח</div><b>${val(c.client)}</b></div>
        <div><div class="d-lbl">איש הקשר מטעם הלקוח</div>${val(c.contact)}</div>
        <div><div class="d-lbl">תאריך האירוע</div>${c.eventDate?dmy(c.eventDate):blank}</div>
        <div><div class="d-lbl">שעת תחילת המופע</div>${val(c.startTime)}</div>
        <div><div class="d-lbl">כתובת האירוע</div>${val(c.address)}</div>
        <div><div class="d-lbl">תאריך חתימת ההסכם</div>${signedDate}</div>
      </div>
      <p style="margin-top:12px">באחריות הספק לספק את השירות כפי שהוצע ללקוח: מופע קומי המשלב סטנדאפ מאולתר ומשחקים אינטראקטיביים נושאי פרסים.</p>
      <p><b>משך המופע:</b> כ-${val(c.duration||60)} דקות, בהתאם לסיכום בין הצדדים.</p>
    </div>

    <div class="d-sec"><h2><span class="d-num">2</span>ציוד טכני ודרישות המקום</h2>
      <p>הציוד הטכני הבא יסופק על ידי הספק:</p>
      <ul><li>מערכת הגברה.</li><li>מיקרופון.</li></ul>
      <p>באחריות הלקוח לוודא כי מקום האירוע עומד בדרישות הבאות, <b>כתנאי לקיום המופע</b>:</p>
      <ul>
        <li>חלל מרווח המאפשר את קיום המופע ואת השתתפות הקהל, ללא ישיבה מאחורי שולחנות.</li>
        <li>מקום מוצל ומוגן מפני תנאי מזג אוויר העלולים לפגוע בקיום המופע.</li>
        <li>נקודת חשמל תקינה ונגישה.</li>
        <li>אפשרות להפעלת מערכת הגברה בעוצמת שמע המאפשרת את קיום המופע באופן תקין.</li>
      </ul>
      <p>באחריות הלקוח לוודא מראש כי אין מגבלות מצד מקום האירוע או כל גורם אחר המונעות את השימוש במערכת ההגברה. <b>יובהר כי לא ניתן לקיים את המופע ללא הגברה.</b></p>
      ${ack()}
    </div>

    <div class="d-sec"><h2><span class="d-num">3</span>מחיר ותנאי תשלום</h2>
      <ul>
        <li><b>מחיר השירות הכולל: ${money(c.amount,false)}.</b></li>
        <li>עם חתימת הסכם זה, על הלקוח להעביר לספק <b>מקדמה בסך ${money(c.advance,false)}</b>, אשר תקוזז ממחיר השירות הכולל.</li>
        <li>שריון מועד המופע מותנה בחתימת ההסכם ובקבלת המקדמה, אלא אם סוכם אחרת בכתב.</li>
        <li>באחריות הלקוח לשלם את יתרת הסכום <b>עד תום האירוע</b>, במזומן, באפליקציית תשלום או בהעברה בנקאית, אלא אם תואם מראש מועד תשלום אחר.</li>
        <li>בגין כל יום איחור מעבר למועד התשלום שסוכם, ייגבה תשלום נוסף בסך ₪50.</li>
      </ul>
      ${ack()}
    </div>

    <div class="d-sec"><h2><span class="d-num">4</span>עמידה בלוחות זמנים</h2>
      <ul>
        <li>במקרה של עיכוב העולה על 15 דקות ממועד תחילת המופע שנקבע מראש, מסיבות המצויות באחריות הלקוח, רשאי הספק לקצר את משך המופע בהתאם לזמן העיכוב, ללא הפחתה ממחיר השירות.</li>
        <li>ככל שהספק יבחר לאפשר הארכה של מסגרת הזמן, בכפוף לזמינותו ובהסכמת הלקוח, ייגבה תשלום נוסף בסך ₪300 עבור כל חצי שעה נוספת או חלק ממנה.</li>
        <li>במקרה של עיכוב העולה על 45 דקות בנסיבות האמורות, ככל שלא מתאפשר לקיים את המופע במסגרת הזמן שנותרה או להאריך אותה, רשאי הספק לבטל את המופע. במקרה זה, הלקוח יחויב במלוא מחיר השירות הנקוב בהסכם, בניכוי הסכומים ששולמו מראש.</li>
      </ul>
      ${ack()}
    </div>

    <div class="d-sec"><h2><span class="d-num">5</span>שאלון התאמה ועמידה בדרישות המקום</h2>
      <p>עם חתימת הסכם זה, יעביר הספק ללקוח שאלון התאמת אירוע. באחריות הלקוח למלא את השאלון <b>עד שבוע לפני מועד האירוע</b>, או במועד אחר שיתואם עם הספק.</p>
      <p>ככל שקיימת מגבלה הנוגעת לדרישות המקום המפורטות בסעיף 2, על הלקוח לעדכן את הספק בהקדם האפשרי <b>ולא יאוחר מ-48 שעות לפני מועד המופע</b>. אם המגבלה התגלתה לאחר מכן, יש לעדכן את הספק באופן מיידי.</p>
      <p>ככל שהספק הגיע למקום האירוע כשהוא ערוך לקיום המופע, והתברר כי אחד או יותר מהתנאים הנדרשים אינם מתקיימים באופן המונע את קיום המופע בצורה תקינה או בטיחותית, ולא נמצא פתרון סביר במקום, רשאי הספק שלא לקיים את המופע.</p>
      <p>במקרה שבו אי קיום המופע נובע מאי עמידת הלקוח בהתחייבויותיו, הלקוח יחויב במלוא מחיר השירות הנקוב בהסכם, בניכוי הסכומים ששולמו מראש.</p>
      ${ack()}
    </div>

    <div class="d-sec"><h2><span class="d-num">6</span>ביטולים וכוח עליון</h2>
      <h3>ביטול מצד הספק</h3>
      <p>במקרה של ביטול המופע ביוזמת הספק, שלא עקב אי עמידת הלקוח בהתחייבויותיו, יוחזרו ללקוח מלוא הכספים ששולמו בגין המופע.</p>
      <p>הספק יעשה מאמץ סביר לסייע באיתור ספק חלופי בעל אופי שירות דומה, אך אינו מתחייב לזמינותו, למחירו או להתאמתו לדרישות הלקוח.</p>
      <h3>כוח עליון</h3>
      <p>במקרה שבו לא ניתן לקיים את המופע עקב נסיבות שאינן בשליטת הצדדים, כגון הנחיות מחייבות של פיקוד העורף, מגבלות רשמיות של הרשויות או אירוע כוח עליון אחר המונע את קיום המופע, ייעשה מאמץ לתאם מועד חלופי בהסכמת הצדדים.</p>
      <p>ככל שלא יתאפשר לתאם מועד חלופי, יוחזרו ללקוח מלוא הכספים ששולמו בגין המופע.</p>
      ${ack()}
    </div>

    <div class="d-sec"><h2><span class="d-num">7</span>אישור וחתימה</h2>
      <p>בחתימתו על הסכם זה, מאשר הלקוח כי קרא את תנאי ההתקשרות במלואם, הבין אותם ומסכים להם.</p>
      <div class="d-signrow" style="margin-top:12px">
        ${sign?`<div class="d-field"><label class="d-lbl">שם מלא של החותם/ת *</label><input id="d-signer" autocomplete="name" placeholder="שם פרטי ומשפחה"></div>`
          :`<div><div class="d-lbl">שם מלא של החותם/ת</div><b>${val(doc.signerName)}</b></div>`}
        <div><div class="d-lbl">תאריך החתימה</div>${signed?dmy(doc.signedAt):'<span style="color:var(--t3)">יירשם אוטומטית</span>'}</div>
      </div>
      ${ack('קראתי את ההסכם במלואו ואני מאשר/ת את תנאיו')}
      <div class="d-signrow" style="margin-top:14px">
        <div><div class="d-lbl">חתימת הלקוח${sign?' * (באצבע או בעכבר)':''}</div>
          ${sign?`<div class="d-pad"><canvas id="d-pad"></canvas><div class="ph" id="d-ph">חתמו כאן</div></div><button type="button" class="d-clear" id="d-clear">ניקוי חתימה</button>`
            :`<div class="d-sigbox">${doc.signature?`<img src="${esc(doc.signature)}" alt="חתימת הלקוח">`:blank}</div>`}
        </div>
        <div><div class="d-lbl">חתימת הספק</div><div class="d-sigbox">${doc.mySig?`<img src="${esc(doc.mySig)}" alt="חתימת ${esc(BIZ.name)}">`:''}</div></div>
      </div>
      ${sign?`<button type="button" class="d-cta" id="d-go" disabled>חתימה ושליחה</button><div class="d-meta" style="text-align:center;margin-top:8px" id="d-hint">יש לסמן את כל הסעיפים, למלא שם ולחתום</div>`:''}
      ${signed?`<div class="d-audit">נחתם דיגיטלית ב-${dmyhm(doc.signedAt)} · מזהה מסמך ${esc(doc.id||'')}</div>`:''}
    </div>

    ${opts.after||''}
    <div class="d-outro">
      <p>זהו, נגמר החלק הטכני המפחיד. מכאן, הולך להיות רק מצחיק!</p>
      <p style="margin-top:6px">נתראה באירוע,<br><b>${esc(BIZ.brand)}</b></p>
    </div>
    </div>${opts.flat?'':foot('הסכם התקשרות')}</div>`;
  }

  // Render a document off-screen and turn it into a PDF Blob.
  // Uses html-to-image (the browser lays the Hebrew text out itself — html2canvas garbles RTL)
  // and jsPDF; both are loaded by the page. Long documents are cut between paragraphs, never mid-line.
  const PAGE_W=760,PAGE_H=1075,TOP_GAP=32;
  async function libs(){
    for(let i=0;i<100&&!(window.htmlToImage&&window.jspdf);i++)await new Promise(r=>setTimeout(r,100));
    if(!(window.htmlToImage&&window.jspdf))throw new Error('PDF tools did not load');
  }
  // The page's web fonts, inlined, so the PDF image uses Heebo/Rubik and not a fallback font
  const FONTS_URL='https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700;800&family=Rubik:wght@500;700;800&display=swap';
  let fontCssPromise=null;
  function fontCss(){
    if(!fontCssPromise)fontCssPromise=(async()=>{
      const css=await fetch(FONTS_URL).then(r=>r.text());
      // Keep only the Hebrew and basic Latin subsets
      const blocks=css.split('@font-face').slice(1).map(b=>'@font-face'+b.replace(/\/\*[^*]*\*\//g,'').trim())
        .filter(b=>/U\+0590|U\+0000-00FF/i.test(b));
      const out=await Promise.all(blocks.map(async b=>{
        const m=b.match(/url\((https:[^)]+)\)/);if(!m)return b;
        const blob=await fetch(m[1]).then(r=>r.blob());
        const data=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob)});
        return b.replace(m[1],data);
      }));
      return out.join('\n');
    })().catch(err=>{console.warn('Fonts not embedded:',err);fontCssPromise=null;return ''});
    return fontCssPromise;
  }
  async function pdfBlob(doc){
    await libs();
    const fonts=await fontCss();
    const host=document.createElement('div');
    host.style.cssText=`position:absolute;left:-10000px;top:0;width:${PAGE_W}px;background:#fff`;
    host.innerHTML=doc.type==='quote'?quote(doc,{flat:true}):contract(doc,{flat:true,mode:'view'});
    document.body.appendChild(host);
    try{
      const el=host.firstElementChild;
      await Promise.all([...el.querySelectorAll('img')].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r})));
      if(document.fonts&&document.fonts.ready)await document.fonts.ready;
      const total=Math.ceil(el.offsetHeight);
      // Places where a page may end: the top of any paragraph, list item, heading or section
      const base=el.getBoundingClientRect().top;
      const tops=sel=>[...new Set([...el.querySelectorAll(sel)].map(n=>Math.floor(n.getBoundingClientRect().top-base)-4))].sort((a,b)=>a-b);
      const secCuts=tops('.d-sec,.d-outro'); // best: between whole sections
      const cuts=tops('.d-sec,.d-sec>*,.d-sec li,.d-grid2>div,.d-signrow,.d-outro,h1,.d-hello');
      const scale=2;
      const canvas=await htmlToImage.toCanvas(el,{pixelRatio:scale,backgroundColor:'#ffffff',width:PAGE_W,height:total,cacheBust:false,...(fonts?{fontEmbedCSS:fonts}:{})});
      const single=doc.type==='quote';
      const pageH=single?Math.max(PAGE_H,total):PAGE_H;
      const {jsPDF}=window.jspdf;
      const pdf=new jsPDF({unit:'px',format:[PAGE_W,pageH],orientation:'portrait',hotfixes:['px_scaling'],compress:true});
      let y=0,first=true;
      while(y<total-2){
        const room=pageH-(first?0:TOP_GAP);
        let end=y+room;
        if(end<total){const c=secCuts.filter(v=>v>y+room*0.6&&v<=end).pop()||cuts.filter(v=>v>y+room*0.4&&v<=end).pop();if(c)end=c}else end=total;
        const slice=document.createElement('canvas');
        slice.width=PAGE_W*scale;slice.height=pageH*scale;
        const g=slice.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,slice.width,slice.height);
        const top=first?0:TOP_GAP;
        g.drawImage(canvas,0,y*scale,PAGE_W*scale,(end-y)*scale,0,top*scale,PAGE_W*scale,(end-y)*scale);
        if(!first)pdf.addPage([PAGE_W,pageH],'portrait');
        pdf.addImage(slice.toDataURL('image/jpeg',0.92),'JPEG',0,0,PAGE_W,pageH);
        y=end;first=false;
      }
      return pdf.output('blob');
    }finally{host.remove()}
  }
  function fileName(doc){
    const d=doc.data||{};
    const safe=s=>String(s||'').replace(/[\\/:*?"<>|]+/g,' ').trim();
    return doc.type==='quote'?`הצעת מחיר ${safe(d.no)} - ${safe(d.to)}.pdf`
      :`הסכם התקשרות - ${safe(d.client)}${d.eventDate?' - '+d.eventDate:''}.pdf`;
  }

  window.LDocs={BIZ,DEFAULT_SUMMARY,quote,contract,quoteTotals,pdfBlob,fileName,toDate,dmy,dmyhm,esc};
})();
