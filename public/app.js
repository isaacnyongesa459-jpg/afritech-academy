"use strict";
/* AfriTech Academy — vanilla SPA, hash routing, same-origin API. No external assets. */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const app=$("#app");
let currentUser=null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>Number(n)===0?"Free":"KES "+Number(n||0).toLocaleString("en-KE");
const pct=n=>Math.max(0,Math.min(100,Math.round(Number(n&&typeof n==="object"?n.percent:n)||0)));
const fmtDate=v=>v?new Date(v).toLocaleDateString("en-KE",{year:"numeric",month:"short",day:"numeric"}):"—";
/* ---------- DEMO MODE (GitHub Pages / static hosting) ----------
   The full platform runs on the Express server (Render). GitHub Pages is
   static-only and cannot run that backend, so when /api/* is unreachable
   (network failure, 404/405, non-JSON — and no real API call has ever
   succeeded) the SPA transparently falls back to a local demo:
   catalogue from demo-data.json (exported from db/seed.js), accounts,
   enrolments, progress, quiz scores, wishlist, sandbox checkout and
   certificates in localStorage. Nothing leaves the browser, no real
   money or accounts are involved, and a banner says so. On the server
   deployment the real API answers first and demo mode never activates. */
let demoMode=false, apiAlive=false, demoDataPromise=null;
const DEMO_KEY="afritech-demo-v1";
const DEMO_ACCOUNTS=[
  {id:1,name:"Demo Admin",email:"admin@afritech.academy",password:"Admin123!",role:"admin"},
  {id:2,name:"Demo Instructor",email:"instructor@afritech.academy",password:"Instructor123!",role:"instructor"},
  {id:3,name:"Demo Student",email:"student@afritech.academy",password:"Student123!",role:"student"}];
function demoState(){
  try{const s=JSON.parse(localStorage.getItem(DEMO_KEY));if(s&&typeof s==="object")return Object.assign(demoBlank(),s);}catch(e){}
  return demoBlank();
}
function demoBlank(){return{users:[],session:null,roleOverrides:{},nameOverrides:{},passOverrides:{},
  enrollments:{},progress:{},wishlist:{},transactions:[],submissions:[],quizAttempts:[],
  certificates:[],notifications:{},announcements:[],contact:[],resets:{},
  coursePatch:{},addedCourses:[],deletedCourseIds:[],addedModules:[],addedLessons:[],
  lessonPatch:{},deletedLessonIds:[]};}
function demoSave(s){try{localStorage.setItem(DEMO_KEY,JSON.stringify(s));}catch(e){}}
function activateDemo(){
  if(demoMode)return;demoMode=true;
  const b=document.createElement("div");b.className="demo-banner";b.setAttribute("role","note");
  b.innerHTML="🎓 <strong>Demo mode on GitHub Pages</strong> — explore the full catalogue and learning flow in your browser (data stays on this device, checkout is a sandbox). The full platform with real accounts and payments runs on the server deployment.";
  const header=document.querySelector(".site-header");
  if(header)header.after(b);else document.body.prepend(b);
}
function demoBase(){
  const tag=document.querySelector('script[src$="app.js"]');
  const src=tag?tag.getAttribute("src"):"app.js";
  return src.slice(0,src.length-"app.js".length);
}
function loadDemoData(){
  if(!demoDataPromise)demoDataPromise=fetch(demoBase()+"demo-data.json")
    .then(r=>{if(!r.ok)throw new Error("demo-data.json "+r.status);return r.json();});
  return demoDataPromise;
}
const demoErr=(msg,status=400)=>{const e=new Error(msg);e.status=status;return e;};
async function demoHash(pw){
  try{const buf=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("afritech-demo:"+pw));
    return [...new Uint8Array(buf)].map(x=>x.toString(16).padStart(2,"0")).join("");}
  catch(e){let h=0;for(const c of String(pw))h=(h*31+c.charCodeAt(0))|0;return "h"+h;}
}
function demoUserRecord(state,email){
  email=String(email||"").toLowerCase();
  const seed=DEMO_ACCOUNTS.find(u=>u.email===email);
  const reg=state.users.find(u=>u.email===email);
  const base=reg||seed;if(!base)return null;
  return{id:base.id,name:state.nameOverrides[email]||base.name,email,
    role:state.roleOverrides[email]||base.role||"student",seeded:!!seed&&!reg};
}
const demoPublic=u=>u?{id:u.id,name:u.name,email:u.email,role:u.role}:null;
function demoCourses(state,data){
  const deleted=new Set(state.deletedCourseIds.map(String));
  const deletedLessons=new Set(state.deletedLessonIds.map(String));
  const build=c=>{
    const patch=state.coursePatch[c.id]||{};
    const modules=(c.modules||[]).map(m=>({id:m.id,title:m.title,
      lessons:(m.lessons||[]).filter(l=>!deletedLessons.has(String(l.id)))
        .map(l=>({...l,...(state.lessonPatch[l.id]||{})}))
        .concat(state.addedLessons.filter(l=>String(l.moduleId)===String(m.id))
          .filter(l=>!deletedLessons.has(String(l.id))))}))
      .concat(state.addedModules.filter(m=>String(m.courseId)===String(c.id))
        .map(m=>({id:m.id,title:m.title,lessons:state.addedLessons.filter(l=>String(l.moduleId)===String(m.id))})));
    return{...c,...patch,modules};
  };
  return data.courses.filter(c=>!deleted.has(String(c.id))).map(build)
    .concat(state.addedCourses.filter(c=>!deleted.has(String(c.id))).map(build));
}
const demoSummary=c=>({id:c.id,slug:c.slug,title:c.title,category:c.category,level:c.level,
  description:c.description,priceKes:c.priceKes,durationHours:c.durationHours,
  thumbnailHue:c.thumbnailHue,sample:!!c.sample,
  lessonCount:(c.modules||[]).reduce((n,m)=>n+(m.lessons||[]).length,0),
  moduleCount:(c.modules||[]).length});
const demoLessons=c=>(c.modules||[]).flatMap(m=>(m.lessons||[]).map(l=>({...l,moduleTitle:m.title,courseId:c.id,courseSlug:c.slug,courseTitle:c.title})));
const demoEnrolled=(state,email,courseId)=>(state.enrollments[email]||[]).map(String).includes(String(courseId));
function demoProgress(state,email,course){
  const lessons=demoLessons(course);const done=state.progress[email]||{};
  const completed=lessons.filter(l=>done[l.id]).length;
  return{completedLessons:completed,totalLessons:lessons.length,
    percent:lessons.length?Math.round(completed/lessons.length*100):0};
}
function demoNotify(state,email,title,body){
  (state.notifications[email]=state.notifications[email]||[]).unshift(
    {id:Date.now()+Math.random(),title,body:body||"",createdAt:new Date().toISOString()});
}
async function demoApi(path,opts={}){
  activateDemo();
  const data=await loadDemoData();
  const state=demoState();
  const method=(opts.method||"GET").toUpperCase();
  const body=typeof opts.body==="string"?JSON.parse(opts.body||"{}"):(opts.body||{});
  const [rawPath,qs]=String(path).split("?");const query=new URLSearchParams(qs||"");
  const seg=rawPath.split("/").filter(Boolean).map(decodeURIComponent); // ["api",...]
  const me=state.session?demoUserRecord(state,state.session):null;
  const courses=demoCourses(state,data);
  const bySlug=s=>courses.find(c=>c.slug===s);
  const byId=id=>courses.find(c=>String(c.id)===String(id));
  const needAuth=()=>{if(!me)throw demoErr("Login required",401);return me;};
  const needRole=(...roles)=>{const u=needAuth();if(!roles.includes(u.role))throw demoErr("Forbidden — demo "+roles.join("/")+" only",403);return u;};
  const canAccess=(course,lesson)=>!!lesson.free||(me&&(me.role==="admin"||demoEnrolled(state,me.email,course.id)));
  const courseAccess=slug=>{const u=needAuth();const c=bySlug(slug);
    if(!c)throw demoErr("Course not found",404);
    if(u.role!=="admin"&&u.role!=="instructor"&&!demoEnrolled(state,u.email,c.id))
      throw demoErr("Enrol in this course to access this.",403);
    return c;};
  const save=()=>demoSave(state);
  const route=seg.slice(1).join("/");

  /* auth */
  if(route==="auth/me")return{user:demoPublic(me)};
  if(route==="auth/register"&&method==="POST"){
    const name=String(body.name||"").trim(),email=String(body.email||"").trim().toLowerCase(),pw=String(body.password||"");
    if(name.length<2)throw demoErr("Name is required");
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw demoErr("Valid email is required");
    if(pw.length<8)throw demoErr("Password must be at least 8 characters");
    if(demoUserRecord(state,email))throw demoErr("Email already registered",409);
    const user={id:1000+state.users.length+1,name,email,role:"student",passHash:await demoHash(pw)};
    state.users.push(user);state.session=email;
    demoNotify(state,email,"Welcome to AfriTech Academy (demo)","Start with a free preview lesson in any course.");
    save();return{user:demoPublic(demoUserRecord(state,email))};
  }
  if(route==="auth/login"&&method==="POST"){
    const email=String(body.email||"").trim().toLowerCase(),pw=String(body.password||"");
    const rec=demoUserRecord(state,email);let ok=false;
    if(rec){
      const override=state.passOverrides[email];
      const reg=state.users.find(u=>u.email===email);
      const seed=DEMO_ACCOUNTS.find(u=>u.email===email);
      if(override)ok=(await demoHash(pw))===override;
      else if(reg)ok=(await demoHash(pw))===reg.passHash;
      else if(seed)ok=pw===seed.password;
    }
    if(!ok)throw demoErr("Invalid email or password",401);
    state.session=email;save();return{user:demoPublic(rec)};
  }
  if(route==="auth/logout"){state.session=null;save();return{ok:true};}
  if(route==="auth/forgot"&&method==="POST"){
    const email=String(body.email||"").trim().toLowerCase();
    const out={message:"If that email is registered, a password reset link has been sent. (Demo: the link is shown here.)"};
    if(demoUserRecord(state,email)){const token="demo-"+Math.random().toString(36).slice(2,12);
      state.resets[token]=email;out.resetToken=token;save();}
    return out;
  }
  if(route==="auth/reset"&&method==="POST"){
    const email=state.resets[body.token];
    if(!email)throw demoErr("Invalid or expired reset token");
    if(String(body.password||"").length<8)throw demoErr("Password must be at least 8 characters");
    state.passOverrides[email]=await demoHash(String(body.password));
    delete state.resets[body.token];save();
    return{ok:true,message:"Password updated. Please log in."};
  }
  if(route==="auth/profile"&&method==="PUT"){
    const u=needAuth();const name=String(body.name||"").trim();
    if(name.length<2)throw demoErr("Name is required");
    state.nameOverrides[u.email]=name;save();
    return{user:demoPublic(demoUserRecord(state,u.email))};
  }
  if(route==="auth/password"&&method==="PUT"){
    const u=needAuth();
    // verify current via login rules
    const email=u.email,pw=String(body.currentPassword||"");
    const override=state.passOverrides[email],reg=state.users.find(x=>x.email===email),
      seed=DEMO_ACCOUNTS.find(x=>x.email===email);
    const ok=override?(await demoHash(pw))===override:reg?(await demoHash(pw))===reg.passHash:seed&&pw===seed.password;
    if(!ok)throw demoErr("Current password is incorrect",401);
    if(String(body.newPassword||"").length<8)throw demoErr("New password must be at least 8 characters");
    state.passOverrides[email]=await demoHash(String(body.newPassword));save();return{ok:true};
  }

  /* public catalogue */
  if(route==="courses"&&method==="GET"){
    let list=courses.filter(c=>c.published!==false);
    const search=(query.get("search")||"").toLowerCase(),cat=query.get("category")||"",lvl=query.get("level")||"";
    if(search)list=list.filter(c=>(c.title+" "+c.description+" "+c.category).toLowerCase().includes(search));
    if(cat)list=list.filter(c=>c.category.toLowerCase()===cat.toLowerCase());
    if(lvl)list=list.filter(c=>c.level.toLowerCase()===lvl.toLowerCase());
    return{courses:list.map(demoSummary)};
  }
  if(route==="categories"){
    const counts={};courses.forEach(c=>counts[c.category]=(counts[c.category]||0)+1);
    return{categories:Object.keys(counts).sort().map(name=>({name,count:counts[name]}))};
  }
  if(route==="announcements")return{announcements:[...state.announcements,...(data.announcements||[])]};
  if(route==="contact"&&method==="POST"){
    if(!body.name||!body.email||!body.message)throw demoErr("Name, valid email and message are required");
    state.contact.push({name:body.name,email:body.email,message:body.message,createdAt:new Date().toISOString()});
    save();return{ok:true,message:"Thanks — message saved in demo mode. On the live platform this reaches the academy team."};
  }
  if(seg[1]==="certificates"&&seg[2]==="verify"){
    const cert=state.certificates.find(c=>c.certId===seg[3]);
    if(!cert)return{valid:false};
    return{valid:true,certificate:{certId:cert.certId,studentName:cert.studentName,
      courseTitle:cert.courseTitle,completedAt:cert.completedAt}};
  }
  if(seg[1]==="courses"&&seg[2]&&seg.length===3){
    const c=bySlug(seg[2]);if(!c)throw demoErr("Course not found",404);
    const enrolled=me?demoEnrolled(state,me.email,c.id):false;
    return{course:{...demoSummary(c),objectives:c.objectives||[],prerequisites:c.prerequisites||[],
      modules:(c.modules||[]).map(m=>({id:m.id,title:m.title,lessons:(m.lessons||[]).map(l=>({
        id:l.id,title:l.title,durationMin:l.durationMin,free:!!l.free,
        locked:!canAccess(c,l),hasVideo:!!l.videoUrl}))}))},
      enrolled,progress:me?demoProgress(state,me.email,c).percent:0};
  }
  if(seg[1]==="lessons"&&seg[2]&&seg.length===3){
    for(const c of courses){const l=demoLessons(c).find(x=>String(x.id)===String(seg[2]));
      if(l){if(!canAccess(c,l))throw demoErr("This lesson is locked. Purchase the course to continue.",403);
        return{lesson:{id:l.id,title:l.title,content:l.content,videoUrl:l.videoUrl||null,resources:[],
          moduleTitle:l.moduleTitle,courseSlug:c.slug,durationMin:l.durationMin,free:!!l.free}};}}
    throw demoErr("Lesson not found",404);
  }

  /* learning */
  if(route==="progress"&&method==="POST"){
    const u=needAuth();
    for(const c of courses){const l=demoLessons(c).find(x=>String(x.id)===String(body.lessonId));
      if(l){if(!canAccess(c,l))throw demoErr("Locked",403);
        (state.progress[u.email]=state.progress[u.email]||{})[l.id]=!!body.completed;
        if(!body.completed)delete state.progress[u.email][l.id];
        save();return{progress:demoProgress(state,u.email,c)};}}
    throw demoErr("Lesson not found",404);
  }
  if(route==="dashboard"){
    const u=needAuth();
    const enrolled=(state.enrollments[u.email]||[]).map(id=>byId(id)).filter(Boolean).map(c=>{
      const lessons=demoLessons(c),done=state.progress[u.email]||{};
      const next=lessons.find(l=>!done[l.id])||lessons[lessons.length-1];
      return{course:demoSummary(c),progress:demoProgress(state,u.email,c).percent,
        lastLessonId:next?next.id:null};});
    const certs=state.certificates.filter(c=>c.userEmail===u.email);
    return{enrolled,
      wishlist:(state.wishlist[u.email]||[]).map(id=>byId(id)).filter(Boolean).map(demoSummary),
      certificates:certs,notifications:state.notifications[u.email]||[],
      stats:{enrolledCount:enrolled.length,
        completedCount:enrolled.filter(e=>e.progress>=100).length,
        certificatesCount:certs.length,
        lessonsCompleted:Object.keys(state.progress[u.email]||{}).length}};
  }
  if(route==="wishlist"&&method==="POST"){
    const u=needAuth();const c=byId(body.courseId);if(!c)throw demoErr("Course not found",404);
    const list=state.wishlist[u.email]=state.wishlist[u.email]||[];
    const i=list.map(String).indexOf(String(c.id));
    if(i>=0)list.splice(i,1);else list.push(c.id);
    save();return{wishlisted:i<0,message:i<0?"Added to your wishlist.":"Removed from your wishlist."};
  }
  if(seg[1]==="courses"&&seg[3]==="quiz"&&method==="GET"){
    const c=courseAccess(seg[2]);
    if(!c.quiz)throw demoErr("No quiz for this course",404);
    return{quiz:{title:c.quiz.title,questions:c.quiz.questions.map(q=>({id:q.id,question:q.question,options:q.options}))}};
  }
  if(seg[1]==="courses"&&seg[3]==="quiz"&&seg[4]==="submit"){
    const u=needAuth();const c=courseAccess(seg[2]);
    if(!c.quiz)throw demoErr("No quiz for this course",404);
    const answers=body.answers||{};let score=0;
    c.quiz.questions.forEach((q,i)=>{
      const a=Array.isArray(answers)?answers[i]:answers[q.id];
      if(Number(a)===q.answerIndex)score++;});
    const total=c.quiz.questions.length;
    const passed=total>0&&(score/total*100)>=(c.quiz.passPercent||60);
    state.quizAttempts.push({email:u.email,courseId:c.id,score,total,passed,createdAt:new Date().toISOString()});
    save();return{score,total,passed,message:passed?"Quiz passed — hongera!":"Not yet — review the lessons and try again."};
  }
  if(seg[1]==="courses"&&seg[3]==="project"){
    const c=courseAccess(seg[2]);
    if(!c.project)throw demoErr("No project for this course",404);
    return{project:c.project};
  }
  if(route==="submissions"&&method==="POST"){
    const u=needAuth();const c=byId(body.courseId);if(!c)throw demoErr("Course not found",404);
    if(u.role==="student"&&!demoEnrolled(state,u.email,c.id))throw demoErr("Enrol in this course to submit a project.",403);
    if(!String(body.link||"").trim()&&!String(body.text||"").trim())throw demoErr("Provide a project link and/or description");
    const sub={id:Date.now(),email:u.email,studentName:u.name,courseId:c.id,courseSlug:c.slug,
      courseTitle:c.title,link:String(body.link||""),text:String(body.text||""),
      feedback:"",grade:"",createdAt:new Date().toISOString()};
    state.submissions.unshift(sub);save();return{submission:sub};
  }
  if(route==="submissions/mine"){
    const u=needAuth();
    return{submissions:state.submissions.filter(s=>s.email===u.email)};
  }
  if(seg[1]==="courses"&&seg[3]==="complete-check"){
    const u=needAuth();const c=courseAccess(seg[2]);
    const progress=demoProgress(state,u.email,c);
    const quizPassed=!c.quiz||state.quizAttempts.some(a=>a.email===u.email&&String(a.courseId)===String(c.id)&&a.passed);
    if(!(progress.totalLessons>0&&progress.percent===100&&quizPassed))
      return{completed:false,progress,quizPassed,
        message:progress.percent<100?"Finish all lessons first ("+progress.percent+"% done).":"Pass the quiz to complete this course."};
    let cert=state.certificates.find(x=>x.userEmail===u.email&&String(x.courseId)===String(c.id));
    if(!cert){
      const certId="AFR-DEMO-"+Math.random().toString(16).slice(2,8).toUpperCase();
      cert={id:certId,certId,courseId:c.id,courseTitle:c.title,studentName:u.name,
        userEmail:u.email,completedAt:new Date().toISOString(),issuedAt:new Date().toISOString()};
      state.certificates.unshift(cert);
      demoNotify(state,u.email,"Certificate earned (demo)","You completed "+c.title+". Certificate "+certId+".");
      save();
    }
    return{completed:true,progress,quizPassed,certificate:cert};
  }
  if(route==="certificates/mine"){
    const u=needAuth();
    return{certificates:state.certificates.filter(c=>c.userEmail===u.email)};
  }

  /* payments (sandbox demo only) */
  if(route==="payments/checkout"&&method==="POST"){
    const u=needAuth();const c=byId(body.courseId);if(!c)throw demoErr("Course not found",404);
    if(demoEnrolled(state,u.email,c.id))throw demoErr("Already enrolled in this course",409);
    const reference="DEMO-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(16).slice(2,6).toUpperCase();
    if(Number(c.priceKes)===0){
      (state.enrollments[u.email]=state.enrollments[u.email]||[]).push(c.id);
      demoNotify(state,u.email,"Course unlocked (demo)",c.title+" is now in your dashboard.");
      save();return{mode:"free",reference,enrolled:true,message:"Free course — enrolled (demo)."};
    }
    state.transactions.unshift({id:Date.now(),reference,email:u.email,userName:u.name,
      courseId:c.id,courseTitle:c.title,amount:c.priceKes,amountKes:c.priceKes,currency:"KES",
      status:"pending",mode:"sandbox",createdAt:new Date().toISOString()});
    save();
    return{mode:"sandbox",reference,
      message:"Demo checkout on GitHub Pages — no real payment. Confirm to simulate a verified payment."};
  }
  if(route==="payments/sandbox/confirm"&&method==="POST"){
    const u=needAuth();
    const txn=state.transactions.find(t=>t.reference===body.reference&&t.email===u.email);
    if(!txn)throw demoErr("Transaction not found",404);
    if(txn.status==="pending"){
      txn.status=body.outcome==="success"?"completed":"failed";
      if(txn.status==="completed"){
        const list=state.enrollments[u.email]=state.enrollments[u.email]||[];
        if(!list.map(String).includes(String(txn.courseId)))list.push(txn.courseId);
        demoNotify(state,u.email,"Course unlocked (demo)",txn.courseTitle+" is now in your dashboard.");
      }
      save();
    }
    return{reference:txn.reference,status:txn.status,
      enrolled:txn.status==="completed",
      message:txn.status==="completed"?"Demo payment confirmed — course unlocked.":"Demo payment failed."};
  }
  if(route==="payments/mine"){
    const u=needAuth();
    const mine=state.transactions.filter(t=>t.email===u.email);
    return{transactions:mine,payments:mine};
  }

  /* admin / instructor (local demo) */
  if(route==="admin/stats"){needRole("admin");
    return{stats:{users:DEMO_ACCOUNTS.length+state.users.length,courses:courses.length,
      enrollments:Object.values(state.enrollments).reduce((n,l)=>n+l.length,0),
      revenueKes:state.transactions.filter(t=>t.status==="completed").reduce((n,t)=>n+Number(t.amount||0),0),
      certificates:state.certificates.length,transactions:state.transactions.length}};}
  if(route==="admin/courses"&&method==="GET"){needRole("admin");
    return{courses:courses.map(c=>({...demoSummary(c),objectives:c.objectives||[],prerequisites:c.prerequisites||[],published:c.published!==false}))};}
  if(route==="admin/courses"&&method==="POST"){needRole("admin");
    const title=String(body.title||"").trim();if(title.length<3)throw demoErr("Course title is required");
    const slugBase=title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"course";
    let slug=slugBase,n=2;while(bySlug(slug))slug=slugBase+"-"+(n++);
    const course={id:Date.now(),slug,title,category:body.category||"General",level:body.level||"Beginner",
      description:body.description||"",objectives:body.objectives||[],prerequisites:[body.prerequisites||""].filter(Boolean),
      priceKes:Math.max(0,Number(body.priceKes)||0),durationHours:Number(body.durationHours)||0,
      thumbnailHue:Number(body.thumbnailHue)||160,sample:false,published:true,modules:[],quiz:null,project:null};
    state.addedCourses.push(course);save();return{course:demoSummary(course)};}
  if(seg[1]==="admin"&&seg[2]==="courses"&&seg[3]&&seg.length===4&&(method==="PUT"||method==="DELETE")){
    needRole("admin");const c=byId(seg[3]);if(!c)throw demoErr("Course not found",404);
    if(method==="DELETE"){state.deletedCourseIds.push(c.id);save();return{ok:true,message:"Course deleted (demo)."};}
    const patch={...(state.coursePatch[c.id]||{})};
    ["title","category","level","description"].forEach(k=>{if(body[k]!==undefined)patch[k]=String(body[k]);});
    if(body.priceKes!==undefined)patch.priceKes=Math.max(0,Number(body.priceKes)||0);
    if(body.durationHours!==undefined)patch.durationHours=Number(body.durationHours)||0;
    if(body.thumbnailHue!==undefined)patch.thumbnailHue=Number(body.thumbnailHue)||160;
    if(body.objectives!==undefined)patch.objectives=body.objectives;
    if(body.prerequisites!==undefined)patch.prerequisites=[body.prerequisites].flat().filter(Boolean);
    state.coursePatch[c.id]=patch;save();return{course:demoSummary(byId(c.id))};
  }
  if(seg[1]==="admin"&&seg[2]==="courses"&&seg[4]==="modules"&&method==="POST"){
    needRole("admin");const c=byId(seg[3]);if(!c)throw demoErr("Course not found",404);
    const mod={id:Date.now(),courseId:c.id,title:String(body.title||"Module")};
    state.addedModules.push(mod);save();return{module:mod};
  }
  if(seg[1]==="admin"&&seg[2]==="modules"&&seg[4]==="lessons"&&method==="POST"){
    needRole("admin");
    const lesson={id:Date.now(),moduleId:isNaN(Number(seg[3]))?seg[3]:Number(seg[3]),
      title:String(body.title||"Lesson"),content:String(body.content||""),
      videoUrl:body.videoUrl||null,durationMin:Number(body.durationMin)||10,free:false};
    state.addedLessons.push(lesson);save();return{lesson};
  }
  if(seg[1]==="admin"&&seg[2]==="lessons"&&seg[3]&&(method==="PUT"||method==="DELETE")){
    needRole("admin");
    if(method==="DELETE"){state.deletedLessonIds.push(isNaN(Number(seg[3]))?seg[3]:Number(seg[3]));save();return{ok:true};}
    const patch={...(state.lessonPatch[seg[3]]||{})};
    if(body.title)patch.title=String(body.title);
    if(body.content!==undefined)patch.content=String(body.content);
    if(body.videoUrl!==undefined)patch.videoUrl=body.videoUrl||null;
    if(body.durationMin!==undefined)patch.durationMin=Number(body.durationMin)||10;
    state.lessonPatch[seg[3]]=patch;save();return{ok:true,message:"Lesson updated (demo)."};
  }
  if(route==="admin/users"){needRole("admin");
    const emails=[...DEMO_ACCOUNTS.map(u=>u.email),...state.users.map(u=>u.email)];
    return{users:emails.map(e=>demoPublic(demoUserRecord(state,e)))};}
  if(seg[1]==="admin"&&seg[2]==="users"&&method==="PUT"){needRole("admin");
    const emails=[...DEMO_ACCOUNTS.map(u=>u.email),...state.users.map(u=>u.email)];
    const target=emails.map(e=>demoUserRecord(state,e)).find(u=>String(u.id)===String(seg[3]));
    if(!target)throw demoErr("User not found",404);
    if(!["student","instructor","admin"].includes(body.role))throw demoErr("Invalid role");
    state.roleOverrides[target.email]=body.role;save();
    return{user:demoPublic(demoUserRecord(state,target.email))};}
  if(route==="admin/transactions"){needRole("admin");return{transactions:state.transactions};}
  if(route==="admin/certificates"){needRole("admin");
    return{certificates:state.certificates.map(c=>({...c,name:c.studentName}))};}
  if(route==="admin/announcements"&&method==="POST"){needRole("admin");
    const ann={id:Date.now(),title:String(body.title||""),body:String(body.body||""),createdAt:new Date().toISOString()};
    state.announcements.unshift(ann);save();return{announcement:ann};}
  if(route==="instructor/courses"){needRole("instructor","admin");
    return{courses:courses.slice(0,8).map(demoSummary)};}
  if(route==="instructor/submissions"){needRole("instructor","admin");
    return{submissions:state.submissions};}
  if(seg[1]==="instructor"&&seg[2]==="submissions"&&seg[4]==="feedback"){
    needRole("instructor","admin");
    const sub=state.submissions.find(s=>String(s.id)===String(seg[3]));
    if(!sub)throw demoErr("Submission not found",404);
    sub.feedback=String(body.feedback||"");sub.grade=String(body.grade||"");
    demoNotify(state,sub.email,"Instructor feedback (demo)","Feedback on your "+sub.courseTitle+" project.");
    save();return{submission:sub,message:"Feedback sent (demo)."};
  }
  throw demoErr("This action is not available in demo mode — it works on the full server deployment.",501);
}
window.downloadDemoNotes=async lessonId=>{
  const data=await loadDemoData();const state=demoState();
  for(const c of demoCourses(state,data)){const l=demoLessons(c).find(x=>String(x.id)===String(lessonId));
    if(l){const blob=new Blob(["AfriTech Academy (demo notes)\n"+c.title+"\n"+l.moduleTitle+" — "+l.title+"\n\n"+(l.content||"")],{type:"text/plain"});
      const a=document.createElement("a");a.href=URL.createObjectURL(blob);
      a.download=l.title.replace(/[^a-z0-9]+/gi,"-")+"-notes.txt";a.click();URL.revokeObjectURL(a.href);return;}}
  toast("Notes not found in demo data.",true);
};
window.downloadDemoCert=certId=>{
  const state=demoState();const cert=state.certificates.find(c=>c.certId===certId);
  if(!cert)return toast("Certificate not found in this browser's demo data.",true);
  const blob=new Blob(["AfriTech Academy — Certificate of Completion (DEMO)\n\n"+
    "This certifies that "+cert.studentName+" has successfully completed "+cert.courseTitle+".\n"+
    "Certificate ID: "+cert.certId+"\nIssued: "+String(cert.issuedAt).slice(0,10)+"\n"+
    "Verify (in this browser's demo): #/verify/"+cert.certId+"\n"+
    "Demo certificate issued locally on GitHub Pages; official certificates are issued by the server deployment."],
    {type:"text/plain"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);
  a.download=cert.certId+"-demo-certificate.txt";a.click();URL.revokeObjectURL(a.href);
};
async function api(path,opts={}){
  if(demoMode)return demoApi(path,opts);
  let res;
  try{
    res=await fetch(path,{headers:{"Content-Type":"application/json",...(opts.headers||{})},credentials:"same-origin",...opts,
      body:opts.body&&typeof opts.body!=="string"?JSON.stringify(opts.body):opts.body});
  }catch(networkError){
    if(apiAlive)throw new Error("Network error — check your connection and try again.");
    return demoApi(path,opts);
  }
  const text=await res.text();
  let data=null;try{data=JSON.parse(text);}catch(e){/* non-JSON (e.g. GitHub Pages 404 page) */}
  if(res.ok&&data!==null){apiAlive=true;return data;}
  if(!apiAlive&&(data===null||res.status===404||res.status===405||res.status===501))
    return demoApi(path,opts);
  const err=new Error((data&&(data.message||data.error))||("Request failed ("+res.status+")"));
  err.status=res.status;err.data=data||{};throw err;
}
function toast(msg,err){const t=document.createElement("div");t.className="toast"+(err?" err":"");t.textContent=msg;$("#toastRoot").append(t);setTimeout(()=>t.remove(),4500);}
function loading(){app.innerHTML=`<section class="section"><div class="wrap"><div class="grid" aria-label="Loading"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div></div></section>`;}
function errorView(e,retry){app.innerHTML=`<section class="section"><div class="wrap"><div class="error-box" role="alert"><h2>Something went wrong</h2><p class="muted">${esc(e.message||e)}</p><div class="row" style="justify-content:center"><button class="btn" onclick="location.reload()">Try again</button><a class="btn ghost" href="#/">Go home</a></div></div></div></section>`;}
const empty=(title,msg,cta="")=>`<div class="empty"><h3>${esc(title)}</h3><p class="muted">${esc(msg)}</p>${cta}</div>`;
const ICONS={"Web Development":"🌐","Programming":"💻","Data":"📊","Design":"🎨","Business":"💼","Marketing":"📣","Mobile":"📱","AI":"🤖","Cybersecurity":"🛡","Cloud":"☁"};
function iconFor(cat){for(const k in ICONS)if(String(cat||"").toLowerCase().includes(k.toLowerCase().split(" ")[0]))return ICONS[k];return "🎓";}
function thumb(c){const h=Number(c.thumbnailHue??160);return `<div class="thumb" style="background:linear-gradient(135deg,hsl(${h} 70% 26%),hsl(${(h+45)%360} 75% 42%) 60%,hsl(38 92% 50%))"><span class="initial" aria-hidden="true">${esc(String(c.title||"A").trim()[0]||"A")}</span><span class="cat-ico" aria-hidden="true">${iconFor(c.category)}</span></div>`;}
function courseCard(c){return `<article class="card course-card">${thumb(c)}<div class="body">
  <div class="meta"><span class="badge">${esc(c.category||"General")}</span><span class="badge">${esc(c.level||"All levels")}</span>${c.sample?'<span class="badge sample">Sample course</span>':""}</div>
  <h3><a href="#/course/${encodeURIComponent(c.slug)}" style="color:inherit;text-decoration:none">${esc(c.title)}</a></h3>
  <p class="muted">${esc(String(c.description||"").slice(0,130))}${String(c.description||"").length>130?"…":""}</p>
  <div class="meta"><span>📚 ${esc(c.lessonCount??"—")} lessons</span><span>⏱ ${esc(c.durationHours??"—")} hrs</span></div>
  <div class="card-foot"><span class="price">${money(c.priceKes)}</span><a class="btn small" href="#/course/${encodeURIComponent(c.slug)}">View course</a></div></div></article>`;}
function progressBar(p){return `<div class="progress" role="progressbar" aria-valuenow="${pct(p)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct(p)}%"></i></div><p class="field-note">${pct(p)}% complete</p>`;}
/* ---------- auth shell ---------- */
async function refreshMe(){try{const d=await api("/api/auth/me");currentUser=d.user||null;}catch(e){currentUser=null;}renderAuth();}
function renderAuth(){const el=$("#authActions");
  if(!currentUser){el.innerHTML=`<a class="btn ghost small" href="#/login">Log in</a><a class="btn gold small" href="#/register">Get started</a>`;return;}
  const extra=currentUser.role==="admin"?`<a class="btn ghost small" href="#/admin">Admin</a>`:currentUser.role==="instructor"?`<a class="btn ghost small" href="#/instructor">Instructor</a>`:"";
  el.innerHTML=`${extra}<a class="btn small" href="#/dashboard">${esc(String(currentUser.name||"Dashboard").split(" ")[0])} · Dashboard</a>`;}
async function logout(){try{await api("/api/auth/logout",{method:"POST"});}catch(e){}currentUser=null;renderAuth();toast("Logged out. Karibu tena!");location.hash="#/";}
function requireAuth(){if(currentUser)return true;toast("Please log in to continue.",true);sessionStorage.setItem("returnTo",location.hash);location.hash="#/login";return false;}
function afterAuth(){const r=sessionStorage.getItem("returnTo");sessionStorage.removeItem("returnTo");location.hash=r&&r!=="#/login"&&r!=="#/register"?r:"#/dashboard";}
/* theme + nav */
(function(){const saved=localStorage.getItem("afritech-theme");if(saved)document.documentElement.dataset.theme=saved;
  else if(matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.dataset.theme="dark";
  $("#themeToggle").onclick=()=>{const t=document.documentElement.dataset.theme==="dark"?"light":"dark";document.documentElement.dataset.theme=t;localStorage.setItem("afritech-theme",t);};
  const nav=$("#mainNav"),tog=$("#navToggle");
  tog.onclick=()=>{const open=nav.classList.toggle("open");tog.setAttribute("aria-expanded",open);};
  nav.addEventListener("click",()=>nav.classList.remove("open"));
  $("#year").textContent=new Date().getFullYear();})();
/* ---------- checkout ---------- */
function closeModal(){$("#modalRoot").innerHTML="";}
function openModal(html){$("#modalRoot").innerHTML=`<div class="modal-back" role="dialog" aria-modal="true"><div class="modal">${html}</div></div>`;
  $(".modal-back").addEventListener("click",e=>{if(e.target.classList.contains("modal-back"))closeModal();});
  const f=$(".modal button,.modal a");if(f)f.focus();}
async function checkout(course){
  if(!requireAuth())return;
  openModal(`<h2>Enrol in ${esc(course.title)}</h2><p class="price">${money(course.priceKes)}</p><p class="muted">Preparing secure checkout…</p>`);
  try{
    const d=await api("/api/payments/checkout",{method:"POST",body:{courseId:course.id}});
    if(d.mode==="pesapal"&&d.redirectUrl){openModal(`<h2>Redirecting to payment</h2><p class="muted">${esc(d.message||"You will be taken to our payment provider to complete payment.")}</p><p><a class="btn gold" href="${esc(d.redirectUrl)}">Continue to payment</a> <button class="btn ghost" onclick="closeModal()">Cancel</button></p>`);return;}
    if(d.mode==="sandbox"||d.reference){
      openModal(`<h2>Checkout</h2><div class="notice sandbox"><strong>⚠ SANDBOX DEMO — no real money.</strong><br>This is a test checkout. No payment will be taken and no real money moves. Use the buttons below to simulate an outcome.</div>
      <p><strong>${esc(course.title)}</strong> · <span class="price">${money(course.priceKes)}</span></p>
      <p class="field-note">Reference: ${esc(d.reference||"—")}${d.message?" · "+esc(d.message):""}</p>
      <div class="row"><button class="btn gold" id="sbOk">Simulate successful payment (SANDBOX DEMO)</button>
      <button class="btn danger" id="sbFail">Simulate failed payment</button>
      <button class="btn ghost" onclick="closeModal()">Cancel</button></div>`);
      const confirm=async outcome=>{try{const r=await api("/api/payments/sandbox/confirm",{method:"POST",body:{reference:d.reference,outcome}});
        closeModal();toast(r.message||(outcome==="success"?"Sandbox enrolment complete — welcome aboard!":"Sandbox payment marked failed."));
        if(outcome==="success")location.hash="#/course/"+encodeURIComponent(course.slug);router();
      }catch(e){toast(e.message,true);}};
      $("#sbOk").onclick=()=>confirm("success");$("#sbFail").onclick=()=>confirm("failed");return;
    }
    closeModal();toast(d.message||"Enrolled successfully!");router();
  }catch(e){closeModal();toast(e.message,true);}
}
window.closeModal=closeModal;window.checkoutById=async(id,slug)=>{try{const d=await api("/api/courses/"+encodeURIComponent(slug));checkout(d.course);}catch(e){toast(e.message,true);}};
/* ---------- public views ---------- */
async function viewHome(){
  loading();
  let courses=[],cats=[],ann=[];
  try{const [c,k,a]=await Promise.allSettled([api("/api/courses"),api("/api/categories"),api("/api/announcements")]);
    if(c.status==="fulfilled")courses=c.value.courses||[];if(k.status==="fulfilled")cats=k.value.categories||[];if(a.status==="fulfilled")ann=a.value.announcements||[];
  }catch(e){}
  const featured=courses.slice(0,6);
  app.innerHTML=`
  <section class="hero"><div class="wrap hero-grid"><div>
    <span class="pill">Built for African learners · Mobile-first · Low-bandwidth friendly</span>
    <h1>Learn Technology.<br>Build Skills.<br><span style="color:var(--gold)">Shape Africa.</span></h1>
    <p class="lead">Practical technology courses you can start for free, follow on your phone, and finish with a verifiable certificate — wherever you are on the continent.</p>
    <form class="hero-search" id="heroSearch" role="search"><label class="skip" for="hq">Search courses</label><input id="hq" placeholder="Search courses — e.g. web, data, design…" autocomplete="off"><button class="btn gold" type="submit">Search</button></form>
    <p class="mt"><a class="btn gold" href="#/courses">Explore courses</a> <a class="btn ghost" style="border-color:#fff;color:#fff!important" href="#/register">Create free account</a></p>
  </div><aside class="hero-card"><h3>How learning works here</h3><ul>
    <li><strong>First 25% of every course is free</strong> — try before you pay.</li>
    <li>Short lessons with video, notes you can download, quizzes and a project.</li>
    <li>Pay in KES when you're ready to unlock the full course.</li>
    <li>Finish to earn a certificate anyone can verify online.</li></ul>
    <p class="field-note" style="color:#cfe8da">The catalogue below is a labelled sample catalogue while the academy grows.</p></aside></div></section>
  ${ann.length?`<section class="section" style="padding-bottom:0"><div class="wrap">${ann.map(a=>`<div class="notice"><strong>${esc(a.title)}</strong><br>${esc(a.body)}</div>`).join("")}</div></section>`:""}
  <section class="section"><div class="wrap"><p class="eyebrow">Categories</p><h2>Start with what excites you</h2>
    ${cats.length?`<div class="grid">${cats.map(c=>`<a class="card" style="text-decoration:none;color:inherit" href="#/courses?category=${encodeURIComponent(c.name)}"><div style="font-size:2rem">${iconFor(c.name)}</div><h3>${esc(c.name)}</h3><p class="muted">${esc(c.count)} course${Number(c.count)===1?"":"s"}</p></a>`).join("")}</div>`
    :empty("Categories coming soon","Course categories will appear here as the catalogue grows.",'<a class="btn" href="#/courses">Browse courses</a>')}</div></section>
  <section class="section alt"><div class="wrap"><p class="eyebrow">Featured · Sample catalogue</p><h2>Featured courses</h2>
    <p class="muted">These are sample catalogue courses, clearly labelled — real enrolment, progress and certificates work end-to-end.</p>
    ${featured.length?`<div class="grid">${featured.map(courseCard).join("")}</div>`:empty("No courses yet","Courses will appear here soon. Check back shortly.")}
    <p class="mt"><a class="btn" href="#/courses">See all courses →</a></p></div></section>
  <section class="section"><div class="wrap"><p class="eyebrow">Why AfriTech Academy</p><h2>Learning that fits your life</h2><div class="steps">
    ${[["📱","Phone-first, low bandwidth","Pages are light and fast on modest connections and affordable phones — no heavy downloads to get started."],
       ["🆓","25% free, always","The first quarter of every course is open. Learn something real before spending a shilling."],
       ["🛠","Build, don't just watch","Quizzes and a hands-on project in every course, with instructor feedback on your submission."],
       ["🏅","Verifiable certificates","Every certificate has a unique ID and QR code employers can check instantly on our verify page."]]
      .map(b=>`<div class="card"><div style="font-size:2rem">${b[0]}</div><h3>${b[1]}</h3><p class="muted">${b[2]}</p></div>`).join("")}
  </div></div></section>
  <section class="section alt"><div class="wrap"><p class="eyebrow">How it works</p><h2>From sign-up to certificate</h2><div class="steps">
    ${[["Create your free account","Register in under a minute with your name and email."],
       ["Start free — first 25%","Open any course and learn the first quarter of lessons at no cost."],
       ["Unlock the full course","Pay once in KES to unlock every lesson, the quiz and the project."],
       ["Earn your certificate","Complete the lessons, pass the quiz, submit your project — then download your verifiable certificate."]]
      .map((s,i)=>`<div class="card"><div class="step-num">${i+1}</div><h3>${s[0]}</h3><p class="muted">${s[1]}</p></div>`).join("")}
  </div>
  <div class="notice mt"><strong>About certificates:</strong> certificates are issued when you complete a course and can be verified by anyone at <a href="#/verify">our verification page</a> using the certificate ID or QR code — no account needed.</div>
  <p class="mt" style="text-align:center"><a class="btn gold" href="#/register">Start learning free today</a></p></div></section>`;
  $("#heroSearch").onsubmit=e=>{e.preventDefault();location.hash="#/courses?search="+encodeURIComponent($("#hq").value.trim());};
}
async function viewCourses(params){
  loading();
  let cats=[];try{cats=(await api("/api/categories")).categories||[];}catch(e){}
  app.innerHTML=`<section class="section"><div class="wrap"><p class="eyebrow">Explore · Sample catalogue</p><h1 style="font-size:2.4rem">Courses</h1>
  <p class="muted">Search and filter the catalogue. The first 25% of every course is free.</p>
  <form class="toolbar" id="filters" role="search">
    <input id="fSearch" placeholder="Search courses…" value="${esc(params.get("search")||"")}" aria-label="Search courses">
    <select id="fCat" aria-label="Category"><option value="">All categories</option>${cats.map(c=>`<option ${params.get("category")===c.name?"selected":""}>${esc(c.name)}</option>`).join("")}</select>
    <select id="fLevel" aria-label="Level"><option value="">All levels</option>${["Beginner","Intermediate","Advanced"].map(l=>`<option ${params.get("level")===l?"selected":""}>${l}</option>`).join("")}</select>
    <select id="fSort" aria-label="Sort"><option value="">Sort: featured</option><option value="price-asc">Price: low → high</option><option value="price-desc">Price: high → low</option><option value="duration">Duration</option><option value="title">Title A–Z</option></select>
  </form><div id="results"><div class="grid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div></div></div></section>`;
  async function load(){
    const q=new URLSearchParams();const s=$("#fSearch").value.trim(),c=$("#fCat").value,l=$("#fLevel").value;
    if(s)q.set("search",s);if(c)q.set("category",c);if(l)q.set("level",l);
    try{let list=(await api("/api/courses?"+q)).courses||[];
      const sort=$("#fSort").value;
      if(sort==="price-asc")list.sort((a,b)=>a.priceKes-b.priceKes);if(sort==="price-desc")list.sort((a,b)=>b.priceKes-a.priceKes);
      if(sort==="duration")list.sort((a,b)=>(a.durationHours||0)-(b.durationHours||0));if(sort==="title")list.sort((a,b)=>String(a.title).localeCompare(b.title));
      $("#results").innerHTML=list.length?`<p class="muted">${list.length} course${list.length===1?"":"s"} found</p><div class="grid">${list.map(courseCard).join("")}</div>`
        :empty("No courses match","Try a different search or clear the filters.",'<button class="btn" id="clearF">Clear filters</button>');
      const cf=$("#clearF");if(cf)cf.onclick=()=>{$("#fSearch").value="";$("#fCat").value="";$("#fLevel").value="";load();};
    }catch(e){$("#results").innerHTML=empty("Could not load courses",e.message);}
  }
  let deb;$("#fSearch").addEventListener("input",()=>{clearTimeout(deb);deb=setTimeout(load,300);});
  ["fCat","fLevel","fSort"].forEach(id=>$("#"+id).addEventListener("change",load));
  $("#filters").onsubmit=e=>e.preventDefault();load();
}
async function viewCategories(){loading();
  try{const cats=(await api("/api/categories")).categories||[];
    app.innerHTML=`<section class="section"><div class="wrap"><p class="eyebrow">Browse</p><h1 style="font-size:2.4rem">Categories</h1>
    ${cats.length?`<div class="grid">${cats.map(c=>`<a class="card" style="text-decoration:none;color:inherit" href="#/courses?category=${encodeURIComponent(c.name)}"><div style="font-size:2.4rem">${iconFor(c.name)}</div><h3>${esc(c.name)}</h3><p class="muted">${esc(c.count)} course${Number(c.count)===1?"":"s"} · first 25% free</p><span class="btn small">Explore →</span></a>`).join("")}</div>`
    :empty("No categories yet","Categories will appear as courses are published.")}</div></section>`;
  }catch(e){errorView(e);}
}
function curriculumHTML(course,slug,enrolled,activeId){
  if(!course.modules||!course.modules.length)return empty("Curriculum coming soon","Lessons for this course are being prepared.");
  return course.modules.map((m,i)=>`<div class="module"><h3>Module ${i+1}: ${esc(m.title)}</h3>
    ${(m.lessons||[]).map(l=>{const locked=l.locked&&!enrolled;
      const inner=`<span aria-hidden="true">${locked?"🔒":l.free?"🆓":"▶️"}</span><span class="grow"><strong>${esc(l.title)}</strong><br><span class="field-note">${esc(l.durationMin??"—")} min${l.hasVideo?" · video":""}</span></span>
      ${l.free?'<span class="badge free">Free</span>':locked?'<span class="badge locked">Locked</span>':'<span class="badge free">Unlocked</span>'}`;
      return locked?`<div class="lesson-row" aria-disabled="true">${inner}</div>`
        :`<a class="lesson-row ${String(l.id)===String(activeId)?"active":""}" href="#/learn/${encodeURIComponent(slug)}/${encodeURIComponent(l.id)}">${inner}</a>`;}).join("")||'<p class="muted" style="padding:1rem">No lessons yet.</p>'}
  </div>`).join("");
}
async function viewCourse(slug){loading();
  try{const d=await api("/api/courses/"+encodeURIComponent(slug));const c=d.course;
    const firstOpen=(c.modules||[]).flatMap(m=>m.lessons||[]).find(l=>!l.locked||d.enrolled);
    app.innerHTML=`<section class="section"><div class="wrap"><div class="split"><div>
      <div class="meta"><span class="badge">${esc(c.category)}</span><span class="badge">${esc(c.level)}</span>${c.sample?'<span class="badge sample">Sample course</span>':""}${d.enrolled?'<span class="badge free">Enrolled</span>':""}</div>
      <h1 style="font-size:2.4rem">${esc(c.title)}</h1><p class="lead">${esc(c.description)}</p>
      ${d.enrolled?progressBar(d.progress):""}
      ${c.objectives?`<h2>What you will learn</h2><ul>${(Array.isArray(c.objectives)?c.objectives:String(c.objectives).split("\n")).filter(Boolean).map(o=>`<li>${esc(o)}</li>`).join("")}</ul>`:""}
      ${c.prerequisites?`<h2>Prerequisites</h2><p class="muted">${esc(Array.isArray(c.prerequisites)?c.prerequisites.join(", "):c.prerequisites)}</p>`:""}
      <h2>Curriculum</h2><p class="muted">The first 25% of lessons are free — look for the <span class="badge free">Free</span> badge. Locked lessons unlock after enrolment.</p>
      ${curriculumHTML(c,slug,d.enrolled)}
    </div><aside class="card sticky">${thumb(c)}
      <p class="price mt">${money(c.priceKes)}</p>
      <p class="muted">⏱ ${esc(c.durationHours??"—")} hours · 📚 ${(c.modules||[]).reduce((n,m)=>n+(m.lessons||[]).length,0)} lessons · ${esc(c.level)}</p>
      ${d.enrolled?`<a class="btn gold" style="width:100%" href="#/learn/${encodeURIComponent(slug)}/${encodeURIComponent(firstOpen?firstOpen.id:"")}">Continue learning</a>`
        :`<button class="btn gold" style="width:100%" id="buyBtn">${Number(c.priceKes)===0?"Enrol free":"Buy & enrol"}</button>
          ${firstOpen?`<a class="btn ghost mt" style="width:100%" href="#/learn/${encodeURIComponent(slug)}/${encodeURIComponent(firstOpen.id)}">Start free lessons</a>`:""}`}
      <button class="btn ghost mt" style="width:100%" id="wishBtn">♡ Add to wishlist</button>
      <p class="field-note mt">Includes downloadable notes, a quiz, a hands-on project and a verifiable certificate on completion.</p>
    </aside></div></div></section>`;
    const buy=$("#buyBtn");if(buy)buy.onclick=()=>checkout(c);
    $("#wishBtn").onclick=async()=>{if(!requireAuth())return;try{const r=await api("/api/wishlist",{method:"POST",body:{courseId:c.id}});toast(r.message||"Added to your wishlist.");}catch(e){toast(e.message,true);}};
  }catch(e){errorView(e);}
}
/* ---------- learning ---------- */
function ytEmbed(url){if(!url)return null;const m=String(url).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);return m?"https://www.youtube.com/embed/"+m[1]:null;}
async function viewLearn(slug,lessonId){
  if(!currentUser){/* free lessons may still load; API decides */}
  loading();
  let course,enrolled=false;
  try{const d=await api("/api/courses/"+encodeURIComponent(slug));course=d.course;enrolled=d.enrolled;}catch(e){return errorView(e);}
  const all=(course.modules||[]).flatMap(m=>m.lessons||[]);
  if(!lessonId){const f=all.find(l=>!l.locked||enrolled);if(f){location.hash="#/learn/"+encodeURIComponent(slug)+"/"+f.id;return;}
    app.innerHTML=`<section class="section"><div class="wrap">${empty("No open lessons","Enrol to unlock this course.",`<a class="btn" href="#/course/${encodeURIComponent(slug)}">View course</a>`)}</div></section>`;return;}
  let lesson=null,locked=false;
  try{lesson=(await api("/api/lessons/"+encodeURIComponent(lessonId))).lesson;}
  catch(e){if(e.status===403||e.status===401)locked=true;else return errorView(e);}
  const idx=all.findIndex(l=>String(l.id)===String(lessonId));
  const prev=all[idx-1],next=all[idx+1];
  const embed=lesson?ytEmbed(lesson.videoUrl):null;
  app.innerHTML=`<section class="section"><div class="wrap">
    <p><a href="#/course/${encodeURIComponent(slug)}">← ${esc(course.title)}</a></p>
    <div class="learn-grid">
    <aside><h3>Curriculum</h3>${curriculumHTML(course,slug,enrolled,lessonId)}
      ${enrolled?`<div class="card mt"><h3>Finish this course</h3><p class="muted">Completed all lessons, the quiz and the project?</p><button class="btn gold" id="completeBtn">Check completion & get certificate</button><div id="completeOut"></div></div>`:""}
    </aside>
    <div>${locked?`<div class="empty"><div style="font-size:3rem">🔒</div><h2>This lesson is locked</h2><p class="muted">The first 25% of this course is free. Enrol to unlock every lesson, the quiz, the project and your certificate.</p>
        <button class="btn gold" id="unlockBtn">Unlock full course — ${money(course.priceKes)}</button></div>`
      :`<h1 style="font-size:2rem">${esc(lesson.title)}</h1>
        ${embed?`<div class="video-wrap"><iframe src="${esc(embed)}" title="Lesson video: ${esc(lesson.title)}" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
          :lesson.videoUrl?`<div class="video-empty"><div><div style="font-size:2.6rem">▶️</div><p><a href="${esc(lesson.videoUrl)}" target="_blank" rel="noopener" style="color:var(--gold)">Watch the lesson video</a></p></div></div>`
          :`<div class="video-empty"><div><div style="font-size:2.6rem">🎬</div><h3>Video to be added</h3><p>The video for this lesson hasn't been published yet. The written lesson below is complete — keep learning.</p></div></div>`}
        <div class="row mt">
          <button class="btn" id="doneBtn">✓ Mark lesson complete</button>
          ${demoMode?`<button class="btn ghost" onclick="downloadDemoNotes('${esc(lessonId)}')">⬇ Download notes (demo .txt)</button>`:`<a class="btn ghost" href="/api/lessons/${encodeURIComponent(lessonId)}/notes.pdf" target="_blank" rel="noopener">⬇ Download notes (PDF)</a>`}
          ${prev?`<a class="btn ghost" href="#/learn/${encodeURIComponent(slug)}/${prev.id}">← Previous</a>`:""}
          ${next?`<a class="btn ghost" href="#/learn/${encodeURIComponent(slug)}/${next.id}">Next lesson →</a>`:""}
        </div>
        <article class="lesson-content">${esc(lesson.content||"Lesson notes will appear here.")}</article>
        <div class="tabs mt" role="tablist"><button class="tab" data-tab="quiz" aria-selected="true">Quiz</button><button class="tab" data-tab="project" aria-selected="false">Project</button></div>
        <div id="tabBody"></div>`}
    </div></div></div></section>`;
  const ub=$("#unlockBtn");if(ub)ub.onclick=()=>checkout(course);
  const db=$("#doneBtn");if(db)db.onclick=async()=>{if(!requireAuth())return;
    try{await api("/api/progress",{method:"POST",body:{lessonId:Number(lessonId)||lessonId,completed:true}});toast("Lesson marked complete. Hongera! 🎉");
      if(next&&(!next.locked||enrolled))location.hash="#/learn/"+encodeURIComponent(slug)+"/"+next.id;else router();
    }catch(e){toast(e.message,true);}};
  const cb=$("#completeBtn");if(cb)cb.onclick=async()=>{try{const r=await api("/api/courses/"+encodeURIComponent(slug)+"/complete-check",{method:"POST",body:{}});
      $("#completeOut").innerHTML=r.completed?`<div class="notice mt"><strong>🏅 Course complete!</strong>${r.certificate?`<br>Certificate ID: <strong>${esc(r.certificate.id||r.certificate.certId||"")}</strong><br><a href="#/dashboard">View & download it in your dashboard</a>`:""}</div>`
        :`<div class="notice mt">${esc(r.message||"Not quite yet — finish all lessons, pass the quiz and submit the project, then check again.")}</div>`;
    }catch(e){toast(e.message,true);}};
  if(!locked){const tabs=$$(".tab");const show=t=>{tabs.forEach(x=>x.setAttribute("aria-selected",x.dataset.tab===t));t==="quiz"?renderQuiz(slug):renderProject(slug,course);};
    tabs.forEach(t=>t.onclick=()=>show(t.dataset.tab));show("quiz");}
}
async function renderQuiz(slug){const el=$("#tabBody");if(!el)return;el.innerHTML='<div class="skeleton" style="height:140px"></div>';
  try{const d=await api("/api/courses/"+encodeURIComponent(slug)+"/quiz");
    const qs=d.questions||d.quiz?.questions||[];
    if(!qs.length){el.innerHTML=empty("No quiz yet","A quiz for this course hasn't been published yet.");return;}
    el.innerHTML=`<form class="card" id="quizForm"><h3>Course quiz</h3><p class="muted">Answer every question, then submit.</p>
    ${qs.map((q,i)=>`<fieldset style="border:0;padding:0;margin:1.2rem 0"><legend><strong>${i+1}. ${esc(q.question||q.text)}</strong></legend>
      ${(q.options||q.choices||[]).map((o,j)=>`<label style="font-weight:500"><input type="radio" name="q${i}" value="${j}" required style="width:auto"> ${esc(typeof o==="object"?o.text:o)}</label>`).join("")}</fieldset>`).join("")}
    <button class="btn gold" type="submit">Submit quiz</button><div id="quizOut"></div></form>`;
    $("#quizForm").onsubmit=async e=>{e.preventDefault();if(!requireAuth())return;
      const fd=new FormData(e.target);const answers={};qs.forEach((q,i)=>{answers[q.id??i]=Number(fd.get("q"+i));});
      try{const r=await api("/api/courses/"+encodeURIComponent(slug)+"/quiz/submit",{method:"POST",body:{answers}});
        $("#quizOut").innerHTML=`<div class="notice mt"><strong>${r.passed?"✅ Passed":"Keep going"}</strong> — score: ${esc(r.score??"—")}${r.total?"/"+esc(r.total):""}${r.message?"<br>"+esc(r.message):""}</div>`;
        toast(r.passed?"Quiz passed!":"Quiz submitted.");
      }catch(err){toast(err.message,true);}};
  }catch(e){el.innerHTML=e.status===403||e.status===401?empty("Quiz locked","Enrol in the full course to take the quiz."):empty("Quiz unavailable",e.message);}
}
async function renderProject(slug,course){const el=$("#tabBody");if(!el)return;el.innerHTML='<div class="skeleton" style="height:140px"></div>';
  try{const [p,mine]=await Promise.allSettled([api("/api/courses/"+encodeURIComponent(slug)+"/project"),api("/api/submissions/mine")]);
    const project=p.status==="fulfilled"?p.value.project:null;
    const subs=mine.status==="fulfilled"?(mine.value.submissions||[]).filter(s=>String(s.courseId)===String(course.id)||s.courseSlug===slug):[];
    el.innerHTML=`<div class="card"><h3>${esc(project?.title||"Course project")}</h3>
      <p class="muted">${esc(project?.description||project?.brief||"Build something with what you've learned and submit a link or a short write-up for instructor feedback.")}</p>
      <form id="projForm"><label for="pLink">Project link (GitHub, live site, document…)</label><input id="pLink" type="url" placeholder="https://…">
      <label for="pText">Notes for your instructor</label><textarea id="pText" rows="4" placeholder="What did you build? What did you learn?"></textarea>
      <p class="mt"><button class="btn gold" type="submit">Submit project</button></p></form>
      ${subs.length?`<h3 class="mt">Your submissions</h3>${subs.map(s=>`<div class="notice"><strong>${fmtDate(s.createdAt)}</strong> ${s.link?`· <a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.link)}</a>`:""}<br>${esc(s.text||"")}${s.grade?`<br><strong>Grade:</strong> ${esc(s.grade)}`:""}${s.feedback?`<br><strong>Instructor feedback:</strong> ${esc(s.feedback)}`:"<br><span class='muted'>Awaiting feedback</span>"}</div>`).join("")}`:""}
    </div>`;
    $("#projForm").onsubmit=async e=>{e.preventDefault();if(!requireAuth())return;
      const link=$("#pLink").value.trim(),text=$("#pText").value.trim();
      if(!link&&!text)return toast("Add a link or some notes first.",true);
      try{await api("/api/submissions",{method:"POST",body:{courseId:course.id,link,text}});toast("Project submitted — asante!");renderProject(slug,course);}
      catch(err){toast(err.message,true);}};
  }catch(e){el.innerHTML=empty("Project unavailable",e.message);}
}
/* ---------- static / info views ---------- */
const page=(title,body)=>{app.innerHTML=`<section class="section"><div class="wrap" style="max-width:820px"><h1 style="font-size:2.4rem">${title}</h1>${body}</div></section>`;};
function viewPricing(){page("Pricing",`<p class="lead">Simple, honest pricing in Kenyan shillings. No subscription, no hidden fees.</p><div class="grid mt">
  <div class="card"><h3>Free start</h3><p class="price">KES 0</p><ul><li>First 25% of every course</li><li>Written lessons & downloadable notes</li><li>Free account, forever</li></ul><a class="btn ghost" href="#/register">Create free account</a></div>
  <div class="card" style="border:2px solid var(--gold)"><span class="pill">Most popular</span><h3>Full course</h3><p class="price">Per course</p><ul><li>Every lesson unlocked</li><li>Quiz + hands-on project with feedback</li><li>Verifiable certificate (PDF + QR)</li><li>Pay once, learn at your pace</li></ul><a class="btn gold" href="#/courses">Browse course prices</a></div></div>
  <div class="notice mt"><strong>Payments:</strong> checkout is handled by our payment provider. Where a sandbox demo checkout is shown, it is clearly labelled <strong>SANDBOX DEMO</strong> and no real money moves.</div>`);}
function viewAbout(){page("About AfriTech Academy",`<p class="eyebrow">Learn Technology. Build Skills. Shape Africa.</p>
  <p class="lead">AfriTech Academy is a mobile-first learning platform built for African learners who want practical technology skills — without needing an expensive laptop or fast internet.</p>
  <p>Every course starts free: the first 25% of lessons are open to anyone with an account, so you can be sure a course fits you before paying. Courses combine short video lessons, downloadable notes, quizzes and a hands-on project reviewed with instructor feedback.</p>
  <p>When you finish, you receive a certificate with a unique ID and QR code that anyone — an employer, a client, a school — can verify instantly on this site.</p>
  <p class="muted">Our current catalogue is a labelled sample catalogue while we grow the library with instructors across the continent.</p>
  <p><a class="btn gold" href="#/courses">Explore courses</a> <a class="btn ghost" href="#/contact">Talk to us</a></p>`);}
function viewContact(){page("Contact us",`<p class="lead">Questions about a course, payment or certificate? Send us a message.</p>
  <form class="card" id="contactForm"><label for="cName">Your name</label><input id="cName" required autocomplete="name">
  <label for="cEmail">Email</label><input id="cEmail" type="email" required autocomplete="email">
  <label for="cMsg">Message</label><textarea id="cMsg" rows="5" required></textarea>
  <p class="mt"><button class="btn gold" type="submit">Send message</button></p></form>`);
  $("#contactForm").onsubmit=async e=>{e.preventDefault();
    try{const r=await api("/api/contact",{method:"POST",body:{name:$("#cName").value.trim(),email:$("#cEmail").value.trim(),message:$("#cMsg").value.trim()}});
      toast(r.message||"Message sent — we'll get back to you.");e.target.reset();}catch(err){toast(err.message,true);}};}
function viewFaq(){const faqs=[
  ["Is the first part of every course really free?","Yes. The first 25% of lessons in every course are free with a free account. You only pay if you want to unlock the rest, take the quiz, submit the project and earn the certificate."],
  ["How do I pay?","Checkout shows the price in KES and hands you to our payment provider. If you ever see a checkout labelled SANDBOX DEMO, that is a test mode — no real money is taken."],
  ["Do I need a laptop?","No. AfriTech Academy is mobile-first and light on data. Lessons, notes, quizzes and certificates all work on a phone."],
  ["How do certificates work?","Complete all lessons, pass the quiz and submit the project. Your certificate is issued with a unique ID and QR code, downloadable as a PDF from your dashboard. Anyone can verify it on the Verify page."],
  ["Can I download lesson notes?","Yes — every lesson has a notes PDF you can download and read offline."],
  ["What if a lesson has no video yet?","Some lessons are published with complete written content first and video added later. The lesson page says so honestly, and the written lesson is fully usable."],
  ["I forgot my password. What now?","Use the Forgot password link on the login page to reset it securely."]];
  page("Frequently asked questions",`<div class="faq">${faqs.map(f=>`<details><summary>${f[0]}</summary><p class="muted">${f[1]}</p></details>`).join("")}</div>
  <p class="mt">Still stuck? <a href="#/contact">Contact us</a>.</p>`);}
function viewTerms(){page("Terms of use",`<p class="muted">Last updated: ${new Date().getFullYear()}</p>
  <h2>Using AfriTech Academy</h2><p>By creating an account you agree to use the platform for your own learning, keep your login details private, and not share paid course content publicly.</p>
  <h2>Courses & certificates</h2><p>The first 25% of each course is free. Paying unlocks the full course. Certificates are issued on genuine completion of lessons, quiz and project, and may be revoked if obtained dishonestly.</p>
  <h2>Payments</h2><p>Prices are shown in KES. Sandbox demo checkouts are clearly labelled and never take real money.</p>
  <h2>Content</h2><p>Sample catalogue courses are labelled as such. Course content remains the property of AfriTech Academy and its instructors.</p>`);}
function viewPrivacy(){page("Privacy",`<p class="muted">Last updated: ${new Date().getFullYear()}</p>
  <h2>What we collect</h2><p>Your name, email, learning progress, submissions, wishlist and payment references — only what's needed to run your account and issue certificates.</p>
  <h2>What we never do</h2><p>We don't sell your personal data. Certificate verification shows only the certificate details needed to confirm authenticity.</p>
  <h2>Your choices</h2><p>You can update your name and password in dashboard settings, or contact us to ask about your data.</p>`);}
/* ---------- auth views ---------- */
function authCard(title,inner,foot){app.innerHTML=`<section class="section"><div class="form-card"><p class="eyebrow">AfriTech Academy</p><h1 style="font-size:2rem">${title}</h1>${inner}<p class="muted mt">${foot}</p></div></section>`;}
function viewLogin(){if(currentUser){location.hash="#/dashboard";return;}
  authCard("Welcome back",`${demoMode?`<div class="notice sandbox"><strong>Demo mode:</strong> log in with <strong>student@afritech.academy / Student123!</strong> (or instructor@ / Instructor123!, admin@ / Admin123!), or register a local demo account.</div>`:""}<form id="loginForm"><label for="email">Email</label><input id="email" type="email" required autocomplete="email">
  <label for="password">Password</label><input id="password" type="password" required autocomplete="current-password">
  <p class="mt"><button class="btn gold" style="width:100%" type="submit">Log in</button></p>
  <p><a href="#/forgot">Forgot your password?</a></p></form>`,`New here? <a href="#/register">Create a free account</a>`);
  $("#loginForm").onsubmit=async e=>{e.preventDefault();
    try{const r=await api("/api/auth/login",{method:"POST",body:{email:$("#email").value.trim(),password:$("#password").value}});
      currentUser=r.user||null;if(!currentUser)await refreshMe();renderAuth();toast("Karibu tena, "+(currentUser?.name||"")+"!");afterAuth();
    }catch(err){toast(err.message,true);}};}
function viewRegister(){if(currentUser){location.hash="#/dashboard";return;}
  authCard("Create your free account",`<form id="regForm"><label for="name">Full name</label><input id="name" required autocomplete="name">
  <label for="email">Email</label><input id="email" type="email" required autocomplete="email">
  <label for="password">Password</label><input id="password" type="password" required minlength="6" autocomplete="new-password">
  <p class="field-note">At least 6 characters. The first 25% of every course is free.</p>
  <p class="mt"><button class="btn gold" style="width:100%" type="submit">Create account</button></p></form>`,
  `Already have an account? <a href="#/login">Log in</a> · By registering you agree to our <a href="#/terms">Terms</a> and <a href="#/privacy">Privacy</a> policy.`);
  $("#regForm").onsubmit=async e=>{e.preventDefault();
    try{const r=await api("/api/auth/register",{method:"POST",body:{name:$("#name").value.trim(),email:$("#email").value.trim(),password:$("#password").value}});
      currentUser=r.user||null;if(!currentUser)await refreshMe();renderAuth();toast("Account created — karibu AfriTech Academy! 🎉");afterAuth();
    }catch(err){toast(err.message,true);}};}
function viewForgot(){authCard("Forgot password",`<form id="forgotForm"><label for="email">Email</label><input id="email" type="email" required autocomplete="email">
  <p class="mt"><button class="btn gold" style="width:100%" type="submit">Send reset link</button></p><div id="forgotOut"></div></form>`,`Remembered it? <a href="#/login">Log in</a>`);
  $("#forgotForm").onsubmit=async e=>{e.preventDefault();
    try{const r=await api("/api/auth/forgot",{method:"POST",body:{email:$("#email").value.trim()}});
      $("#forgotOut").innerHTML=`<div class="notice mt">${esc(r.message||"If that email has an account, a reset link is on its way.")}${r.resetToken?`<br><br><strong>Demo reset link:</strong> <a href="#/reset/${encodeURIComponent(r.resetToken)}">Reset your password now</a>`:""}</div>`;
    }catch(err){toast(err.message,true);}};}
function viewReset(token){authCard("Set a new password",`<form id="resetForm"><label for="password">New password</label><input id="password" type="password" required minlength="6" autocomplete="new-password">
  <p class="mt"><button class="btn gold" style="width:100%" type="submit">Reset password</button></p></form>`,`<a href="#/login">Back to log in</a>`);
  $("#resetForm").onsubmit=async e=>{e.preventDefault();
    try{const r=await api("/api/auth/reset",{method:"POST",body:{token,password:$("#password").value}});
      toast(r.message||"Password reset — log in with your new password.");location.hash="#/login";
    }catch(err){toast(err.message,true);}};}
/* ---------- verify ---------- */
async function viewVerify(id){
  app.innerHTML=`<section class="section"><div class="wrap" style="max-width:720px"><p class="eyebrow">Certificate verification</p>
  <h1 style="font-size:2.4rem">Verify a certificate</h1><p class="muted">Enter a certificate ID to confirm it was issued by AfriTech Academy. No account needed.</p>
  <form class="card" id="verifyForm"><label for="certId">Certificate ID</label><div class="row"><input id="certId" style="flex:1" value="${esc(id||"")}" placeholder="e.g. ATA-2026-0001" required><button class="btn gold" type="submit">Verify</button></div></form>
  <div id="verifyOut" class="mt"></div></div></section>`;
  async function check(cid){const out=$("#verifyOut");out.innerHTML='<div class="skeleton" style="height:120px"></div>';
    try{const r=await api("/api/certificates/verify/"+encodeURIComponent(cid));const c=r.certificate||{};
      out.innerHTML=r.valid?`<div class="card cert-card"><div style="font-size:3rem">🏅</div><div><h3 style="color:var(--ok)">✓ Valid certificate</h3>
        <p><strong>${esc(c.name||c.studentName||c.userName||"")}</strong>${c.courseTitle||c.course?` completed <strong>${esc(c.courseTitle||c.course)}</strong>`:""}</p>
        <p class="muted">Certificate ID: ${esc(c.id||c.certId||cid)} · Issued: ${fmtDate(c.issuedAt||c.createdAt)}</p></div></div>`
        :`<div class="error-box" role="alert"><h3>✗ Not valid</h3><p class="muted">No certificate with ID “${esc(cid)}” was found. Check the ID and try again.</p></div>`;
    }catch(e){out.innerHTML=`<div class="error-box" role="alert"><h3>✗ Not valid</h3><p class="muted">${esc(e.message)}</p></div>`;}}
  $("#verifyForm").onsubmit=e=>{e.preventDefault();const v=$("#certId").value.trim();history.replaceState(null,"","#/verify/"+encodeURIComponent(v));check(v);};
  if(id)check(id);
}
/* ---------- dashboard ---------- */
async function viewDashboard(){if(!requireAuth())return;loading();
  try{const [d,tx,certs]=await Promise.allSettled([api("/api/dashboard"),api("/api/payments/mine"),api("/api/certificates/mine")]);
    if(d.status==="rejected")throw d.reason;
    const dash=d.value,enrolled=dash.enrolled||[],wish=dash.wishlist||[],notes=dash.notifications||[],stats=dash.stats||{};
    const myCerts=(certs.status==="fulfilled"?(certs.value.certificates||certs.value):null)||dash.certificates||[];
    const transactions=tx.status==="fulfilled"?(tx.value.transactions||tx.value.payments||[]):[];
    app.innerHTML=`<section class="section"><div class="wrap">
    <p class="eyebrow">My learning</p><h1 style="font-size:2.4rem">Karibu, ${esc(currentUser.name||"learner")} 👋</h1>
    <div class="stat-grid mb">
      <div class="card"><div class="stat">${esc(stats.enrolledCount??enrolled.length)}</div><p class="muted">Courses enrolled</p></div>
      <div class="card"><div class="stat">${esc(stats.completedCount??stats.completedCourses??enrolled.filter(e=>pct(e.progress)>=100).length)}</div><p class="muted">Courses completed</p></div>
      <div class="card"><div class="stat">${esc(stats.certificatesCount??myCerts.length)}</div><p class="muted">Certificates</p></div>
      <div class="card"><div class="stat">${esc(stats.lessonsCompleted??"—")}</div><p class="muted">Lessons completed</p></div></div>
    ${notes.length?`<h2>Notifications</h2>${notes.map(n=>`<div class="notice"><strong>${esc(n.title||"Update")}</strong><br>${esc(n.body||n.message||"")} <span class="field-note">${fmtDate(n.createdAt)}</span></div>`).join("")}`:""}
    <h2 class="mt">Continue learning</h2>
    ${enrolled.length?`<div class="grid">${enrolled.map(e=>{const c=e.course||e;return `<article class="card course-card">${thumb(c)}<div class="body"><h3>${esc(c.title)}</h3>${progressBar(e.progress)}
      <div class="card-foot"><a class="btn small gold" href="#/learn/${encodeURIComponent(c.slug)}/${encodeURIComponent(e.lastLessonId||"")}">${pct(e.progress)>0?"Resume":"Start"}</a><a class="btn small ghost" href="#/course/${encodeURIComponent(c.slug)}">Course page</a></div></div></article>`;}).join("")}</div>`
      :empty("No courses yet","Start with the free 25% of any course — no payment needed.",'<a class="btn gold" href="#/courses">Browse courses</a>')}
    <h2 class="mt">Wishlist</h2>
    ${wish.length?`<div class="grid">${wish.map(w=>courseCard(w.course||w)).join("")}</div>`:empty("Wishlist is empty","Tap “Add to wishlist” on any course to save it here.")}
    <h2 class="mt">My certificates</h2>
    ${myCerts.length?myCerts.map(c=>{const cid=c.id||c.certId;return `<div class="card cert-card mb">${demoMode?`<div style="font-size:3rem" aria-hidden="true">🏅</div>`:`<img src="/api/certificates/${encodeURIComponent(cid)}/qr.png" alt="QR code for certificate ${esc(cid)}" loading="lazy">`}
      <div><h3>🏅 ${esc(c.courseTitle||c.course||"Course certificate")}</h3><p class="muted">ID: ${esc(cid)} · Issued ${fmtDate(c.issuedAt||c.createdAt)}</p>
      <div class="row">${demoMode?`<button class="btn small gold" onclick="downloadDemoCert('${esc(cid)}')">⬇ Download certificate (demo)</button>`:`<a class="btn small gold" href="/api/certificates/${encodeURIComponent(cid)}/pdf" target="_blank" rel="noopener">⬇ Download PDF</a>`}
      <a class="btn small ghost" href="#/verify/${encodeURIComponent(cid)}">Verify</a></div></div></div>`;}).join("")
      :empty("No certificates yet","Complete a course — lessons, quiz and project — to earn your first certificate.")}
    <h2 class="mt">Transactions</h2>
    ${transactions.length?`<div class="table-wrap"><table><thead><tr><th>Date</th><th>Course</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead><tbody>
      ${transactions.map(t=>`<tr><td>${fmtDate(t.createdAt)}</td><td>${esc(t.courseTitle||t.course||"—")}</td><td>${money(t.amountKes??t.amount)}</td><td><span class="badge">${esc(t.status||"—")}</span>${t.mode==="sandbox"?' <span class="badge locked">SANDBOX DEMO</span>':""}</td><td>${esc(t.reference||"—")}</td></tr>`).join("")}</tbody></table></div>`
      :empty("No transactions","Purchases you make will appear here.")}
    <h2 class="mt">Settings</h2><div class="split">
      <form class="card" id="profileForm"><h3>Profile</h3><label for="pName">Name</label><input id="pName" value="${esc(currentUser.name||"")}" required>
      <label>Email</label><input value="${esc(currentUser.email||"")}" disabled><p class="mt"><button class="btn" type="submit">Save profile</button></p></form>
      <form class="card" id="pwForm"><h3>Change password</h3><label for="curPw">Current password</label><input id="curPw" type="password" required autocomplete="current-password">
      <label for="newPw">New password</label><input id="newPw" type="password" required minlength="6" autocomplete="new-password">
      <p class="mt"><button class="btn" type="submit">Change password</button></p></form></div>
    <p class="mt"><button class="btn danger" id="logoutBtn">Log out</button></p>
    </div></section>`;
    $("#logoutBtn").onclick=logout;
    $("#profileForm").onsubmit=async e=>{e.preventDefault();try{const r=await api("/api/auth/profile",{method:"PUT",body:{name:$("#pName").value.trim()}});
      currentUser=r.user||{...currentUser,name:$("#pName").value.trim()};renderAuth();toast("Profile updated.");}catch(err){toast(err.message,true);}};
    $("#pwForm").onsubmit=async e=>{e.preventDefault();try{await api("/api/auth/password",{method:"PUT",body:{currentPassword:$("#curPw").value,newPassword:$("#newPw").value}});
      toast("Password changed.");e.target.reset();}catch(err){toast(err.message,true);}};
  }catch(e){if(e.status===401){currentUser=null;requireAuth();}else errorView(e);}
}
/* ---------- admin ---------- */
async function viewAdmin(){
  if(!requireAuth())return;
  if(currentUser.role!=="admin"){app.innerHTML=`<section class="section"><div class="wrap">${empty("Admins only","Your account doesn't have admin access.",'<a class="btn" href="#/dashboard">Go to dashboard</a>')}</div></section>`;return;}
  loading();
  const [stats,courses,users,tx,certs]=await Promise.allSettled([api("/api/admin/stats"),api("/api/admin/courses"),api("/api/admin/users"),api("/api/admin/transactions"),api("/api/admin/certificates")]);
  const S=stats.status==="fulfilled"?(stats.value.stats||stats.value):{};
  const courseList=courses.status==="fulfilled"?(courses.value.courses||[]):[];
  const userList=users.status==="fulfilled"?(users.value.users||[]):[];
  const txList=tx.status==="fulfilled"?(tx.value.transactions||[]):[];
  const certList=certs.status==="fulfilled"?(certs.value.certificates||[]):[];
  app.innerHTML=`<section class="section"><div class="wrap"><p class="eyebrow">Administration</p><h1 style="font-size:2.4rem">Admin dashboard</h1>
  <div class="stat-grid mb">${[["Users",S.users??S.userCount??userList.length],["Courses",S.courses??S.courseCount??courseList.length],
    ["Enrolments",S.enrolments??S.enrollments??"—"],["Revenue (KES)",S.revenueKes!=null?Number(S.revenueKes).toLocaleString():"—"],
    ["Certificates",S.certificates??certList.length],["Transactions",S.transactions??txList.length]]
    .map(s=>`<div class="card"><div class="stat">${esc(s[1])}</div><p class="muted">${s[0]}</p></div>`).join("")}</div>

  <h2 id="courseFormTitle">Add a course</h2>
  <form class="card" id="courseForm"><input type="hidden" id="cfId">
    <div class="split"><div><label>Title</label><input id="cfTitle" required><label>Category</label><input id="cfCategory" required placeholder="e.g. Web Development">
    <label>Level</label><select id="cfLevel"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></div>
    <div><label>Price (KES)</label><input id="cfPrice" type="number" min="0" value="0" required><label>Duration (hours)</label><input id="cfDuration" type="number" min="0" step="0.5" value="5">
    <label>Thumbnail hue (0–360)</label><input id="cfHue" type="number" min="0" max="360" value="160"></div></div>
    <label>Description</label><textarea id="cfDesc" rows="3"></textarea>
    <label>Objectives (one per line)</label><textarea id="cfObj" rows="3"></textarea>
    <label>Prerequisites</label><input id="cfPre">
    <p class="mt row"><button class="btn gold" type="submit">Save course</button><button class="btn ghost" type="button" id="cfReset">Clear / new</button></p></form>

  <h2 class="mt">Courses</h2>
  ${courseList.length?`<div class="table-wrap"><table><thead><tr><th>Title</th><th>Category</th><th>Level</th><th>Price</th><th>Actions</th></tr></thead><tbody>
    ${courseList.map(c=>`<tr><td><strong>${esc(c.title)}</strong><br><span class="field-note">${esc(c.slug||"")}</span></td><td>${esc(c.category)}</td><td>${esc(c.level)}</td><td>${money(c.priceKes)}</td>
    <td><div class="row"><button class="btn small ghost" data-edit="${esc(c.id)}">Edit</button><button class="btn small" data-content="${esc(c.id)}" data-slug="${esc(c.slug||"")}">Modules & lessons</button><button class="btn small danger" data-del="${esc(c.id)}">Delete</button></div></td></tr>`).join("")}
    </tbody></table></div>`:empty("No courses yet","Add your first course with the form above.")}
  <div id="contentEditor"></div>

  <h2 class="mt">Users & roles</h2>
  ${userList.length?`<div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Change role</th></tr></thead><tbody>
    ${userList.map(u=>`<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td><span class="badge">${esc(u.role)}</span></td>
    <td><select data-role="${esc(u.id)}" aria-label="Role for ${esc(u.name)}">${["student","instructor","admin"].map(r=>`<option ${u.role===r?"selected":""}>${r}</option>`).join("")}</select></td></tr>`).join("")}
    </tbody></table></div>`:empty("No users","Registered users will appear here.")}

  <h2 class="mt">Transactions</h2>
  ${txList.length?`<div class="table-wrap"><table><thead><tr><th>Date</th><th>User</th><th>Course</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead><tbody>
    ${txList.map(t=>`<tr><td>${fmtDate(t.createdAt)}</td><td>${esc(t.userName||t.email||t.userId||"—")}</td><td>${esc(t.courseTitle||t.courseId||"—")}</td><td>${money(t.amountKes??t.amount)}</td><td>${esc(t.status||"—")}${t.mode==="sandbox"?' <span class="badge locked">SANDBOX</span>':""}</td><td>${esc(t.reference||"—")}</td></tr>`).join("")}
    </tbody></table></div>`:empty("No transactions yet","Payments will appear here.")}

  <h2 class="mt">Certificates issued</h2>
  ${certList.length?`<div class="table-wrap"><table><thead><tr><th>ID</th><th>Student</th><th>Course</th><th>Issued</th><th></th></tr></thead><tbody>
    ${certList.map(c=>{const cid=c.id||c.certId;return `<tr><td>${esc(cid)}</td><td>${esc(c.name||c.studentName||c.userName||"—")}</td><td>${esc(c.courseTitle||c.course||"—")}</td><td>${fmtDate(c.issuedAt||c.createdAt)}</td><td><a href="#/verify/${encodeURIComponent(cid)}">Verify</a></td></tr>`;}).join("")}
    </tbody></table></div>`:empty("No certificates yet","Issued certificates will appear here.")}

  <h2 class="mt">Post an announcement</h2>
  <form class="card" id="annForm"><label>Title</label><input id="annTitle" required><label>Message</label><textarea id="annBody" rows="3" required></textarea>
  <p class="mt"><button class="btn gold" type="submit">Publish announcement</button></p></form>
  </div></section>`;
  const byId=id=>courseList.find(c=>String(c.id)===String(id));
  $("#cfReset").onclick=()=>{$("#courseForm").reset();$("#cfId").value="";$("#courseFormTitle").textContent="Add a course";};
  $$("[data-edit]").forEach(b=>b.onclick=()=>{const c=byId(b.dataset.edit);if(!c)return;
    $("#cfId").value=c.id;$("#cfTitle").value=c.title||"";$("#cfCategory").value=c.category||"";$("#cfLevel").value=c.level||"Beginner";
    $("#cfPrice").value=c.priceKes??0;$("#cfDuration").value=c.durationHours??"";$("#cfHue").value=c.thumbnailHue??160;
    $("#cfDesc").value=c.description||"";$("#cfObj").value=Array.isArray(c.objectives)?c.objectives.join("\n"):(c.objectives||"");
    $("#cfPre").value=Array.isArray(c.prerequisites)?c.prerequisites.join(", "):(c.prerequisites||"");
    $("#courseFormTitle").textContent="Edit course: "+c.title;scrollTo({top:0,behavior:"smooth"});});
  $$("[data-del]").forEach(b=>b.onclick=async()=>{const c=byId(b.dataset.del);
    if(!confirm("Delete course “"+(c?c.title:b.dataset.del)+"”? This cannot be undone."))return;
    try{await api("/api/admin/courses/"+encodeURIComponent(b.dataset.del),{method:"DELETE"});toast("Course deleted.");router();}catch(e){toast(e.message,true);}});
  $("#courseForm").onsubmit=async e=>{e.preventDefault();
    const body={title:$("#cfTitle").value.trim(),category:$("#cfCategory").value.trim(),level:$("#cfLevel").value,
      priceKes:Number($("#cfPrice").value),durationHours:Number($("#cfDuration").value),thumbnailHue:Number($("#cfHue").value),
      description:$("#cfDesc").value.trim(),objectives:$("#cfObj").value.split("\n").map(s=>s.trim()).filter(Boolean),prerequisites:$("#cfPre").value.trim()};
    try{if($("#cfId").value)await api("/api/admin/courses/"+encodeURIComponent($("#cfId").value),{method:"PUT",body});
      else await api("/api/admin/courses",{method:"POST",body});
      toast("Course saved.");router();}catch(err){toast(err.message,true);}};
  $$("[data-role]").forEach(sel=>sel.onchange=async()=>{try{await api("/api/admin/users/"+encodeURIComponent(sel.dataset.role),{method:"PUT",body:{role:sel.value}});toast("Role updated to "+sel.value+".");}catch(e){toast(e.message,true);router();}});
  $("#annForm").onsubmit=async e=>{e.preventDefault();try{await api("/api/admin/announcements",{method:"POST",body:{title:$("#annTitle").value.trim(),body:$("#annBody").value.trim()}});
    toast("Announcement published.");e.target.reset();}catch(err){toast(err.message,true);}};
  $$("[data-content]").forEach(b=>b.onclick=()=>renderContentEditor(b.dataset.content,b.dataset.slug));
}
async function renderContentEditor(courseId,slug){
  const el=$("#contentEditor");el.innerHTML='<div class="skeleton mt" style="height:140px"></div>';
  let course=null;
  if(slug){try{course=(await api("/api/courses/"+encodeURIComponent(slug))).course;}catch(e){}}
  const modules=course?.modules||[];
  el.innerHTML=`<div class="card mt"><h3>Modules & lessons ${course?"— "+esc(course.title):""}</h3>
  ${modules.length?modules.map(m=>`<div class="module"><h3>${esc(m.title)}</h3>
    ${(m.lessons||[]).map(l=>`<div class="lesson-row"><span class="grow"><strong>${esc(l.title)}</strong> <span class="field-note">${esc(l.durationMin??"—")} min ${l.free?"· free":""}</span></span>
      <button class="btn small ghost" data-edit-lesson="${esc(l.id)}" data-title="${esc(l.title)}">Rename</button>
      <button class="btn small danger" data-del-lesson="${esc(l.id)}">Delete</button></div>`).join("")}
    <form class="lesson-add" data-module="${esc(m.id)}" style="padding:1rem"><strong>Add lesson to “${esc(m.title)}”</strong>
      <label>Lesson title</label><input name="title" required>
      <label>YouTube URL (optional)</label><input name="videoUrl" type="url" placeholder="https://www.youtube.com/watch?v=…">
      <label>Duration (minutes)</label><input name="durationMin" type="number" min="0" value="10">
      <label>Lesson content / notes</label><textarea name="content" rows="4"></textarea>
      <p class="mt"><button class="btn small gold" type="submit">Add lesson</button></p></form></div>`).join("")
    :'<p class="muted">No modules yet — add the first one below.</p>'}
  <form id="moduleForm"><label>New module title</label><div class="row"><input id="moduleTitle" style="flex:1" required placeholder="e.g. Getting started"><button class="btn" type="submit">Add module</button></div></form></div>`;
  el.scrollIntoView({behavior:"smooth"});
  $("#moduleForm").onsubmit=async e=>{e.preventDefault();try{await api("/api/admin/courses/"+encodeURIComponent(courseId)+"/modules",{method:"POST",body:{title:$("#moduleTitle").value.trim()}});
    toast("Module added.");renderContentEditor(courseId,slug);}catch(err){toast(err.message,true);}};
  $$(".lesson-add",el).forEach(f=>f.onsubmit=async e=>{e.preventDefault();const fd=new FormData(f);
    try{await api("/api/admin/modules/"+encodeURIComponent(f.dataset.module)+"/lessons",{method:"POST",
      body:{title:fd.get("title"),content:fd.get("content"),videoUrl:fd.get("videoUrl")||null,durationMin:Number(fd.get("durationMin"))}});
      toast("Lesson added.");renderContentEditor(courseId,slug);}catch(err){toast(err.message,true);}});
  $$("[data-del-lesson]",el).forEach(b=>b.onclick=async()=>{if(!confirm("Delete this lesson?"))return;
    try{await api("/api/admin/lessons/"+encodeURIComponent(b.dataset.delLesson),{method:"DELETE"});toast("Lesson deleted.");renderContentEditor(courseId,slug);}catch(e){toast(e.message,true);}});
  $$("[data-edit-lesson]",el).forEach(b=>b.onclick=async()=>{const t=prompt("Lesson title:",b.dataset.title);if(!t)return;
    try{await api("/api/admin/lessons/"+encodeURIComponent(b.dataset.editLesson),{method:"PUT",body:{title:t}});toast("Lesson updated.");renderContentEditor(courseId,slug);}catch(e){toast(e.message,true);}});
}
/* ---------- instructor ---------- */
async function viewInstructor(){
  if(!requireAuth())return;
  if(!["instructor","admin"].includes(currentUser.role)){app.innerHTML=`<section class="section"><div class="wrap">${empty("Instructors only","Your account doesn't have instructor access.",'<a class="btn" href="#/dashboard">Go to dashboard</a>')}</div></section>`;return;}
  loading();
  const [courses,subs]=await Promise.allSettled([api("/api/instructor/courses"),api("/api/instructor/submissions")]);
  const courseList=courses.status==="fulfilled"?(courses.value.courses||[]):[];
  const subList=subs.status==="fulfilled"?(subs.value.submissions||[]):[];
  app.innerHTML=`<section class="section"><div class="wrap"><p class="eyebrow">Teaching</p><h1 style="font-size:2.4rem">Instructor dashboard</h1>
  <h2>My courses</h2>${courseList.length?`<div class="grid">${courseList.map(c=>courseCard(c)).join("")}</div>`:empty("No courses assigned","Courses you teach will appear here.")}
  <h2 class="mt">Project submissions to review</h2>
  ${subList.length?subList.map(s=>`<div class="card mb"><h3>${esc(s.courseTitle||s.course||"Project submission")}</h3>
    <p class="muted">By ${esc(s.studentName||s.userName||s.email||"student")} · ${fmtDate(s.createdAt)}</p>
    ${s.link?`<p>🔗 <a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.link)}</a></p>`:""}<p>${esc(s.text||"")}</p>
    ${s.feedback?`<div class="notice"><strong>Your feedback:</strong> ${esc(s.feedback)}${s.grade?` · Grade: ${esc(s.grade)}`:""}</div>`:""}
    <form class="feedback-form" data-id="${esc(s.id)}"><label>Feedback</label><textarea name="feedback" rows="3" required placeholder="Encouraging, specific feedback…">${esc(s.feedback||"")}</textarea>
    <label>Grade</label><input name="grade" value="${esc(s.grade||"")}" placeholder="e.g. Pass / 85% / A">
    <p class="mt"><button class="btn gold" type="submit">Send feedback</button></p></form></div>`).join("")
    :empty("No submissions yet","Student project submissions will appear here for review.")}
  </div></section>`;
  $$(".feedback-form").forEach(f=>f.onsubmit=async e=>{e.preventDefault();const fd=new FormData(f);
    try{await api("/api/instructor/submissions/"+encodeURIComponent(f.dataset.id)+"/feedback",{method:"POST",body:{feedback:fd.get("feedback"),grade:fd.get("grade")}});
      toast("Feedback sent.");router();}catch(err){toast(err.message,true);}});
}
/* ---------- router ---------- */
function router(){
  const raw=(location.hash||"#/").slice(1);const [path,qs]=raw.split("?");const params=new URLSearchParams(qs||"");
  const seg=path.split("/").filter(Boolean).map(decodeURIComponent);
  window.scrollTo(0,0);
  if(seg.length===0)return viewHome();
  const [head,a,b]=seg;
  switch(head){
    case "courses":return viewCourses(params);
    case "categories":return viewCategories();
    case "course":return a?viewCourse(a):viewCourses(params);
    case "learn":return a?viewLearn(a,b):viewCourses(params);
    case "pricing":return viewPricing();
    case "about":return viewAbout();
    case "contact":return viewContact();
    case "faq":return viewFaq();
    case "login":return viewLogin();
    case "register":return viewRegister();
    case "forgot":return viewForgot();
    case "reset":return viewReset(a||"");
    case "verify":return viewVerify(a||"");
    case "terms":return viewTerms();
    case "privacy":return viewPrivacy();
    case "dashboard":return viewDashboard();
    case "admin":return viewAdmin();
    case "instructor":return viewInstructor();
    default:app.innerHTML=`<section class="section"><div class="wrap">${empty("Page not found","That page doesn't exist — let's get you back to learning.",'<a class="btn gold" href="#/">Go home</a> <a class="btn ghost" href="#/courses">Browse courses</a>')}</div></section>`;
  }
}
window.addEventListener("hashchange",router);
refreshMe().then(router);
