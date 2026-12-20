// Daily job: push each user a notification per task due today, plus one for overdue tasks.
// Runs from .github/workflows/notify.yml. The repo and its Action logs are public,
// so this script must never log task titles, lead names or subscription endpoints.
const admin=require('firebase-admin');
const webpush=require('web-push');

const VAPID_PUBLIC_KEY='BLBYGI3VXO-_kgb5UaNUjrR5eZdojuC55wMH4ZbUkfG6mv9OXGRvYned7WtrHIqSyl9wfxqprrMjvV46K9e6--w';
const SEND_HOUR=8; // Israel time
const MODE=process.env.MODE||'scheduled'; // scheduled | now | test

const il=(opts)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',...opts}).format(new Date());
const today=il({year:'numeric',month:'2-digit',day:'2-digit'}); // YYYY-MM-DD
const hour=parseInt(il({hour:'2-digit',hour12:false}),10)%24;
const weekday=il({weekday:'short'}).slice(0,3); // Sun, Mon, ... (some locales add a trailing dot)
const NURTURE_DAY='Sun';

// One notification per task due today, plus a single reminder for everything overdue
function buildPayloads(tasks){
  if(MODE==='test')return[{title:'בדיקת התראות ✓',body:'אם את רואה את זה — ההתראות מהדשבורד עובדות',tag:'test'}];
  const open=tasks.filter(t=>!t.done&&t.due&&t.due.slice(0,10)<=today);
  const due=open.filter(t=>t.due.slice(0,10)===today);
  const late=open.filter(t=>t.due.slice(0,10)<today);
  const out=due.map(t=>({title:t.title,body:t.notes||'',tag:'task-'+t.id}));
  // The weekly networking list is built in the app; this just calls her to it
  if(weekday===NURTURE_DAY)out.push({title:'🤝 נטוורקינג שבועי',body:'הרשימה של השבוע מוכנה — כמה דקות ואת אחרי זה',tag:'nurture-'+today,page:'nurture'});
  if(late.length){
    const lines=late.slice(0,4).map(t=>'• '+t.title);
    if(late.length>4)lines.push(`ועוד ${late.length-4}...`);
    out.push({title:`⚠️ ${late.length} משימות באיחור`,body:lines.join('\n'),tag:'late-'+today});
  }
  return out;
}

async function main(){
  // GitHub runs scheduled jobs late (sometimes by hours), so the job runs often and sends whatever
  // hasn't been sent yet. Task reminders wait for 08:00 Israel time; a client's signature or
  // approval goes out on the next run
  const taskTime=MODE!=='scheduled'||hour>=SEND_HOUR;

  admin.initializeApp({credential:admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))});
  webpush.setVapidDetails('https://linoyh1-star.github.io/dashboard/',VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
  const db=admin.firestore();

  let sent=0,failed=0,removed=0,devices=0,pending=0;
  const users=await db.collection('users').listDocuments();
  for(const u of users){
    const pushRef=u.collection('data').doc('push');
    const logRef=u.collection('data').doc('pushLog');
    const [pushSnap,tasksSnap,logSnap]=await Promise.all([pushRef.get(),u.collection('data').doc('tasks').get(),logRef.get()]);
    const subs=(pushSnap.exists&&pushSnap.data().value)||[];
    if(!subs.length)continue;
    devices+=subs.length;
    // Tags already delivered today — a notification goes out once, however many times the job runs
    const log=logSnap.exists&&logSnap.data().date===today?logSnap.data().tags||[]:[];
    const taskPayloads=taskTime?buildPayloads((tasksSnap.exists&&tasksSnap.data().value)||[]).filter(p=>MODE!=='scheduled'||!log.includes(p.tag)):[];
    // Contracts signed / quotes approved since the last run
    const docs=MODE==='test'?[]:(await db.collection('docs').where('owner','==',u.id).get()).docs
      .filter(d=>{const x=d.data();return(x.status==='signed'||x.status==='approved')&&x.notifiedStatus!==x.status});
    const docPayloads=docs.map(d=>{const x=d.data(),data=x.data||{};
      return x.type==='contract'
        ?{title:'✍️ הסכם נחתם!',body:`${data.client||'הלקוח'} חתמו על הסכם ההתקשרות`,tag:'doc-'+d.id,page:'contracts'}
        :{title:'✅ הצעת מחיר אושרה',body:`${data.to||'הלקוח'} אישרו את הצעת המחיר ${data.no||''}`,tag:'doc-'+d.id,page:'contracts'}});
    const payloads=[...docPayloads,...taskPayloads];
    if(!payloads.length)continue;
    pending+=payloads.length;

    const dead=new Set();
    const delivered=new Set();
    for(const sub of subs){
      for(const payload of payloads){
        if(dead.has(sub.endpoint))break;
        try{
          // High urgency so Android delivers right away instead of batching while the phone sleeps
          await webpush.sendNotification(sub,JSON.stringify(payload),{urgency:'high',TTL:43200});
          sent++;
          delivered.add(payload.tag);
        }catch(err){
          // 404/410 = the device unsubscribed; drop it so we stop trying
          if(err.statusCode===404||err.statusCode===410)dead.add(sub.endpoint);
          else{failed++;console.error('Push failed with status',err.statusCode||'unknown');}
        }
      }
    }
    const taskTags=[...delivered].filter(t=>!t.startsWith('doc-'));
    if(MODE!=='test'&&taskTags.length)await logRef.set({date:today,tags:[...new Set([...log,...taskTags])]});
    // A document is announced once, as soon as it reached at least one device
    for(const d of docs)if(delivered.has('doc-'+d.id))await d.ref.update({notifiedStatus:d.data().status});
    if(dead.size){
      removed+=dead.size;
      await pushRef.set({value:subs.filter(s=>!dead.has(s.endpoint)),updatedAt:admin.firestore.FieldValue.serverTimestamp()});
    }
  }
  // Shows up as a yellow warning on the run, so a phone that silently dropped off is easy to spot
  if(!devices)console.log('::warning::No device is registered for notifications — open the dashboard on the phone to re-register it');
  console.log(`Done (${MODE}, ${weekday} ${hour}:00): ${devices} devices, ${pending} notifications to send, sent ${sent}, failed ${failed}, removed ${removed} expired devices`);
  if(failed&&!sent)process.exit(1);
}

main().catch(err=>{console.error('Notify job failed:',err.message);process.exit(1)});
