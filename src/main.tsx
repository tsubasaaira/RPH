import React, { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile } from "firebase/auth";
import { collection, doc, getDocs, setDoc, deleteDoc } from "firebase/firestore";
import { auth, db } from "./lib/firebase";
import { createRoot } from "react-dom/client";
import {
  BookOpen, CalendarDays, ClipboardList, FileText, GraduationCap, LayoutDashboard,
  LogOut, Menu, NotebookPen, Palette, Plus, Save, Settings, Sparkles, Trash2,
  Upload, Users, X, Download, Search, ChevronRight, CheckCircle2, Clock3
} from "lucide-react";
import "./style.css";

type User = { id: string; name: string; email: string };
type RecordItem = { id: string; type: string; title: string; payload: any; created_at: string; updated_at: string };
type ResourceItem = { id: string; category: string; subject: string; year: string; filename: string; extracted_text: string; created_at: string };

async function aiApi(task: string, data: any) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Sesi log masuk tamat. Sila log masuk semula.");
  const response = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ task, data }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Permintaan AI tidak berjaya.");
  return result;
}
function firebaseMessage(error: any) {
  const code = String(error?.code || "");
  const messages: Record<string,string> = {
    "auth/email-already-in-use": "E-mel ini sudah mempunyai akaun.",
    "auth/invalid-email": "Format alamat e-mel tidak sah.",
    "auth/weak-password": "Kata laluan terlalu lemah. Gunakan sekurang-kurangnya 10 aksara.",
    "auth/invalid-credential": "E-mel atau kata laluan tidak betul.",
    "auth/too-many-requests": "Terlalu banyak percubaan. Cuba lagi kemudian.",
    "permission-denied": "Akses Firestore ditolak. Semak Firestore Security Rules.",
  };
  return messages[code] || error?.message || "Operasi tidak berjaya. Cuba lagi.";
}
const uid = () => crypto.randomUUID();
const dateToday = () => new Date().toISOString().slice(0, 10);
const prettyDate = (date?: string) => date ? new Date(`${date}T12:00:00`).toLocaleDateString("ms-MY", { day: "numeric", month: "short", year: "numeric" }) : "—";

const nav = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["rph", "RPH Generator", FileText],
  ["calendar", "Kalendar Praktikum", CalendarDays],
  ["followup", "Tindakan Susulan", ClipboardList],
  ["cocurricular", "RPH Kokurikulum", Users],
  ["pbd", "PBD Murid", CheckCircle2],
  ["daily-reflection", "Refleksi Harian", NotebookPen],
  ["weekly-journal", "Jurnal Mingguan", BookOpen],
  ["resources", "RPT, DSKP & Template", Upload],
] as const;

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authForm, setAuth] = useState({ name: "", email: "", password: "" });
  const [page, setPage] = useState("dashboard");
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [search, setSearch] = useState("");

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 3500); };
  const loadRecords = async (uid: string) => {
    const snapshot = await getDocs(collection(db, "users", uid, "records"));
    const rows = snapshot.docs.map(item => ({ id: item.id, ...item.data() })) as RecordItem[];
    rows.sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")));
    setRecords(rows);
  };
  const loadResources = async (uid: string) => {
    const snapshot = await getDocs(collection(db, "users", uid, "resources"));
    const rows = snapshot.docs.map(item => ({ id: item.id, ...item.data() })) as ResourceItem[];
    rows.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
    setResources(rows);
  };
  useEffect(() => onAuthStateChanged(auth, firebaseUser => {
    if (firebaseUser) setUser({ id: firebaseUser.uid, name: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Guru", email: firebaseUser.email || "" });
    else { setUser(null); setRecords([]); setResources([]); }
  }), []);
  useEffect(() => { if (user) { loadRecords(user.id).catch(e => notify(e.message)); loadResources(user.id).catch(e => notify(e.message)); } }, [user?.id]);

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      if (authMode === "register") {
        if (authForm.password.length < 10) throw new Error("Kata laluan mestilah sekurang-kurangnya 10 aksara.");
        const credential = await createUserWithEmailAndPassword(auth, authForm.email.trim(), authForm.password);
        const displayName = authForm.name.trim() || "Guru";
        await updateProfile(credential.user, { displayName });
        setUser({ id: credential.user.uid, name: displayName, email: credential.user.email || authForm.email.trim() });
        notify("Akaun berjaya didaftarkan. Selamat datang ke RPH Smart!");
      } else {
        await signInWithEmailAndPassword(auth, authForm.email.trim(), authForm.password);
        notify("Log masuk berjaya. Selamat datang kembali!");
      }
    } catch (e: any) { notify(firebaseMessage(e)); }
    finally { setBusy(false); }
  }
  async function logout() { await signOut(auth); setPage("dashboard"); }
  async function saveRecord(type: string, title: string, payload: any, id?: string) {
    if (!user) throw new Error("Sila log masuk semula.");
    const ref = id ? doc(db, "users", user.id, "records", id) : doc(collection(db, "users", user.id, "records"));
    const now = new Date().toISOString();
    const existing = records.find(r => r.id === id);
    await setDoc(ref, { type, title, payload, created_at: existing?.created_at || now, updated_at: now });
    await loadRecords(user.id); setEditing(null); notify("Rekod berjaya disimpan."); return ref.id;
  }
  async function deleteRecord(id: string) {
    if (!user || !confirm("Padam rekod ini?")) return;
    await deleteDoc(doc(db, "users", user.id, "records", id));
    await loadRecords(user.id); notify("Rekod dipadam.");
  }
  async function askAI(task: string, data: any) {
    setBusy(true);
    try {
      const referenceDocuments = resources
        .filter(r => r.extracted_text && (!data.subject || r.subject === data.subject))
        .slice(0, 8)
        .map(r => ({ filename: r.filename, category: r.category, subject: r.subject, year: r.year, text: r.extracted_text.slice(0, 12000) }));
      const result = await aiApi(task, { ...data, referenceDocuments });
      return result.text as string;
    } finally { setBusy(false); }
  }
  async function saveResource(payload: any, file: File) {
    if (!user) throw new Error("Sila log masuk semula.");
    setBusy(true);
    try {
      if ((payload.extractedText || "").length > 100000) throw new Error("Teks rujukan terlalu panjang. Had maksimum ialah 100,000 aksara.");
      await saveFileLocally(file, payload.id);
      await setDoc(doc(db, "users", user.id, "resources", payload.id), { id: payload.id, category: payload.category, subject: payload.subject, year: payload.year, extracted_text: payload.extractedText || "", filename: file.name, created_at: new Date().toISOString() });
      await loadResources(user.id);
      notify("Dokumen dan teks rujukan berjaya disimpan.");
    } catch (e: any) {
      await deleteLocalFile(payload.id).catch(() => {});
      notify(firebaseMessage(e));
    } finally { setBusy(false); }
  }
  async function deleteResource(id: string) {
    if (!user || !confirm("Padam rekod dokumen ini? Fail asal dalam browser ini juga akan dipadam.")) return;
    await deleteDoc(doc(db, "users", user.id, "resources", id));
    await deleteLocalFile(id);
    await loadResources(user.id);
    notify("Dokumen dipadam.");
  }

  const title = nav.find(n => n[0] === page)?.[1] || "Dashboard";
  if (!user) return <AuthScreen mode={authMode} setMode={setAuthMode} value={authForm} setValue={setAuth} onSubmit={submitAuth} busy={busy} toast={toast} />;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><GraduationCap size={24}/></div><div><b>RPH SMART</b><small>PRAKTIKUM • SEKOLAH RENDAH</small></div></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav>{nav.map(([key, label, Icon]) => <button key={key} className={page === key ? "nav-item active" : "nav-item"} onClick={() => { setPage(key); setEditing(null); }}><Icon size={18}/><span>{label}</span>{page === key && <ChevronRight size={15} className="nav-arrow"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="user-mini"><div className="avatar">{user.name.slice(0,1).toUpperCase()}</div><div className="user-info"><b>{user.name}</b><small>{user.email}</small></div></div><button className="logout" onClick={logout}><LogOut size={16}/> Log keluar</button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><div className="eyebrow">RUANG KERJA GURU PELATIH</div><h1>{title}</h1><p>Rancang, rekod dan refleksi pengajaran anda.</p></div><div className="top-actions"><span className="status-pill"><span/> Praktikum 2027</span><div className="avatar top-avatar">{user.name.slice(0,1).toUpperCase()}</div></div></header>
      {page === "dashboard" && <Dashboard records={records} resources={resources} setPage={setPage}/>}
      {page === "rph" && <RPHPage records={records.filter(r=>r.type==="rph")} onSave={saveRecord} askAI={askAI} busy={busy} editing={editing} setEditing={setEditing} onDelete={deleteRecord}/>}
      {page === "calendar" && <CalendarPage records={records.filter(r=>r.type==="calendar" || r.type==="rph")} onSave={saveRecord} onDelete={deleteRecord}/>}
      {page === "followup" && <GenericPage type="followup" heading="Catatan tindakan susulan" description="Rekod intervensi pemulihan, pengukuhan dan pengayaan." records={records.filter(r=>r.type==="followup")} onSave={saveRecord} askAI={askAI} onDelete={deleteRecord}/>}
      {page === "cocurricular" && <GenericPage type="cocurricular" heading="RPH kokurikulum" description="Rancang aktiviti unit beruniform, kelab dan persatuan, serta sukan dan permainan." records={records.filter(r=>r.type==="cocurricular")} onSave={saveRecord} askAI={askAI} onDelete={deleteRecord}/>}
      {page === "pbd" && <PBDPage records={records.filter(r=>r.type==="pbd")} onSave={saveRecord} onDelete={deleteRecord}/>}
      {page === "daily-reflection" && <GenericPage type="daily-reflection" heading="Refleksi harian" description="Catat pengalaman PdP, cabaran dan tindakan penambahbaikan." records={records.filter(r=>r.type==="daily-reflection")} onSave={saveRecord} askAI={askAI} onDelete={deleteRecord}/>}
      {page === "weekly-journal" && <GenericPage type="weekly-journal" heading="Jurnal mingguan" description="Dokumentasikan perkembangan dan pengalaman praktikum setiap minggu." records={records.filter(r=>r.type==="weekly-journal")} onSave={saveRecord} askAI={askAI} onDelete={deleteRecord}/>}
      {page === "resources" && <ResourcesPage resources={resources} onSave={saveResource} onDelete={deleteResource} busy={busy}/>}
      <footer className="footer">RPH Smart • Data akaun disimpan secara berasingan untuk setiap pengguna.</footer>
    </main>
    {toast && <div className="toast">{toast}</div>}
  </div>;
}

function AuthScreen({mode,setMode,value,setValue,onSubmit,busy,toast}: any) {
  return <div className="auth-page"><div className="auth-art"><div className="auth-brand"><div className="brand-mark"><GraduationCap size={25}/></div> RPH SMART</div><div className="auth-message"><span className="eyebrow light">PRAKTIKUM • SEKOLAH RENDAH</span><h1>Lebih teratur.<br/><em>Lebih bermakna.</em></h1><p>Satu ruang kerja untuk merancang pengajaran, merekod pentaksiran dan membuat refleksi sepanjang praktikum.</p><div className="auth-feature"><span><FileText size={17}/> RPH & kokurikulum</span><span><ClipboardList size={17}/> PBD & susulan</span><span><Sparkles size={17}/> AI teaching assistant</span></div></div><div className="auth-foot">RPH SMART • TEACHING PRACTICUM WORKSPACE</div></div><div className="auth-form-side"><form className="auth-card" onSubmit={onSubmit}><div className="mobile-logo"><GraduationCap/> RPH SMART</div><span className="eyebrow">SELAMAT DATANG</span><h2>{mode==="login"?"Log masuk akaun":"Cipta akaun baharu"}</h2><p className="muted">{mode==="login"?"Teruskan mengurus perancangan praktikum anda.":"Daftar untuk mula menggunakan ruang kerja RPH Smart."}</p>{mode==="register"&&<Field label="Nama penuh" value={value.name} onChange={(v:string)=>setValue({...value,name:v})} placeholder="Nama anda" required/>}<Field label="Alamat e-mel" type="email" value={value.email} onChange={(v:string)=>setValue({...value,email:v})} placeholder="nama@email.com" required/><Field label="Kata laluan" type="password" value={value.password} onChange={(v:string)=>setValue({...value,password:v})} placeholder="Minimum 10 aksara" required/><button className="btn primary full" disabled={busy}>{busy?"Sedang diproses…":mode==="login"?"Log masuk":"Daftar akaun"}</button><p className="switch-auth">{mode==="login"?"Belum ada akaun?":"Sudah mempunyai akaun?"} <button type="button" onClick={()=>setMode(mode==="login"?"register":"login")}>{mode==="login"?"Daftar sekarang":"Log masuk"}</button></p><div className="privacy-note">Akaun anda mempunyai rekod peribadi. Jangan kongsi kata laluan dengan orang lain.</div></form></div>{toast&&<div className="toast">{toast}</div>}</div>;
}

function Field({label,value,onChange,placeholder="",type="text",required=false}:any){return <label className="field"><span>{label}</span><input type={type} value={value??""} onChange={e=>onChange(e.target.value)} placeholder={placeholder} required={required}/></label>}
function TextArea({label,value,onChange,placeholder="",rows=3}:any){return <label className="field"><span>{label}</span><textarea value={value??""} onChange={e=>onChange(e.target.value)} placeholder={placeholder} rows={rows}/></label>}
function SelectField({label,value,onChange,options}:any){return <label className="field"><span>{label}</span><select value={value} onChange={e=>onChange(e.target.value)}>{options.map((x:string)=><option key={x}>{x}</option>)}</select></label>}
function Card({children,className=""}:any){return <section className={`card ${className}`}>{children}</section>}
function PageHeading({title,sub,action}:any){return <div className="page-heading"><div><h2>{title}</h2><p>{sub}</p></div>{action}</div>}
function Dashboard({records,resources,setPage}:any){
 const rph=records.filter((r:RecordItem)=>r.type==="rph").length;
 const thisWeek=records.filter((r:RecordItem)=>r.type==="weekly-journal").length;
 const stats=[["RPH disimpan",rph,FileText],["Rekod PBD",records.filter((r:RecordItem)=>r.type==="pbd").length,CheckCircle2],["Refleksi harian",records.filter((r:RecordItem)=>r.type==="daily-reflection").length,NotebookPen],["Dokumen rujukan",resources.length,Upload]];
 return <><div className="welcome-banner"><div><span className="eyebrow light">MY PRACTICUM WORKSPACE</span><h2>Hai, selamat datang! 👋</h2><p>Semua perancangan dan rekod praktikum anda dalam satu tempat.</p><button className="btn light-btn" onClick={()=>setPage("rph")}><Plus size={16}/> Bina RPH baharu</button></div><div className="banner-icon"><GraduationCap size={92}/></div></div><div className="stats-grid">{stats.map(([label,value,Icon]:any)=><Card key={label} className="stat-card"><div className="stat-icon"><Icon size={20}/></div><span>{label}</span><b>{value}</b><small>Jumlah rekod akaun anda</small></Card>)}</div><div className="dashboard-grid"><Card><div className="card-title-row"><div><h3>Aktiviti terkini</h3><p>Rekod yang terakhir dikemas kini</p></div><Clock3 size={19}/></div>{records.slice(0,5).length?records.slice(0,5).map((r:RecordItem)=><div className="recent-row" key={r.id}><div className="recent-dot"/><div><b>{r.title||r.type}</b><small>{prettyDate(r.updated_at?.slice(0,10))} • {r.type}</small></div></div>):<Empty text="Belum ada rekod. Mulakan dengan membina RPH pertama anda."/>}</Card><Card><div className="card-title-row"><div><h3>Akses pantas</h3><p>Terus ke modul utama</p></div><Sparkles size={19}/></div><div className="quick-links">{[["RPH Generator","rph",FileText],["PBD Murid","pbd",CheckCircle2],["Refleksi Harian","daily-reflection",NotebookPen],["RPT & DSKP","resources",Upload]].map(([t,k,I]:any)=><button key={k} onClick={()=>setPage(k)}><I size={18}/>{t}<ChevronRight size={16}/></button>)}</div></Card></div></>;
}
function Empty({text}:any){return <div className="empty-state"><BookOpen size={25}/><p>{text}</p></div>}
function RPHPage({records,onSave,askAI,busy,editing,setEditing,onDelete}:any){
 const blank={subject:"Bahasa Melayu",year:"Tahun 1",date:dateToday(),time:"",duration:"60 minit",className:"",pupils:"",topic:"",focus:"",sk:"",sp:"",objective:"",success:"",prior:"",bbm:"",emk:"",pak:"",kbat:"",assessment:"",steps:[{phase:"Set induksi",time:"5 minit",activity:""},{phase:"Langkah 1",time:"15 minit",activity:""},{phase:"Langkah 2",time:"20 minit",activity:""},{phase:"Penutup",time:"5 minit",activity:""}],reflection:""};
 const [d,setD]=useState<any>(blank); const [search,setSearch]=useState(""); const [aiText,setAiText]=useState(""); const [showPreview,setShowPreview]=useState(false);
 useEffect(()=>{if(editing){setD({...blank,...editing.payload});setShowPreview(false)}else setD(blank)},[editing]);
 const set=(k:string,v:any)=>setD((x:any)=>({...x,[k]:v}));
 const setStep=(i:number,k:string,v:string)=>setD((x:any)=>({...x,steps:x.steps.map((s:any,n:number)=>n===i?{...s,[k]:v}:s)}));
 async function generate(){try{const text=await askAI("rph",d);setAiText(text);set("aiSuggestion",text)}catch(e:any){alert(e.message)}}
 function exportDoc(){const html=`<html><meta charset="utf-8"><body><h2>RANCANGAN PENGAJARAN HARIAN</h2><p>${d.subject} • ${d.year} • ${d.date}</p><pre style="font-family:Arial;white-space:pre-wrap">${JSON.stringify(d,null,2)}</pre></body></html>`;download(new Blob(["\ufeff",html],{type:"application/msword"}),`RPH-${d.date}.doc`)}
 return <><PageHeading title="RPH Generator" sub="Rancang pengajaran Bahasa Melayu dan Pendidikan Seni Visual." action={<button className="btn outline" onClick={()=>{setEditing(null);setD(blank)}}><Plus size={16}/> RPH baharu</button>}/><div className="editor-layout"><div className="editor-main"><Card><div className="section-title"><span>01</span><div><h3>Maklumat pengajaran</h3><p>Maklumat asas sesi PdP</p></div></div><div className="form-grid three"><SelectField label="Mata pelajaran" value={d.subject} onChange={(v:string)=>set("subject",v)} options={["Bahasa Melayu","Pendidikan Seni Visual"]}/><SelectField label="Tahun" value={d.year} onChange={(v:string)=>set("year",v)} options={["Tahun 1","Tahun 2","Tahun 3","Tahun 4","Tahun 5","Tahun 6"]}/><Field label="Tarikh" type="date" value={d.date} onChange={(v:string)=>set("date",v)}/><Field label="Kelas" value={d.className} onChange={(v:string)=>set("className",v)} placeholder="Contoh: 3 Bestari"/><Field label="Masa" value={d.time} onChange={(v:string)=>set("time",v)} placeholder="8:00–9:00 pagi"/><Field label="Tempoh" value={d.duration} onChange={(v:string)=>set("duration",v)}/><Field label="Bilangan murid" value={d.pupils} onChange={(v:string)=>set("pupils",v)} type="number"/><Field label="Tajuk / unit" value={d.topic} onChange={(v:string)=>set("topic",v)}/><Field label="Fokus / kemahiran" value={d.focus} onChange={(v:string)=>set("focus",v)}/></div></Card>
 <Card><div className="section-title"><span>02</span><div><h3>Standard dan objektif</h3><p>Masukkan standard berdasarkan DSKP rasmi</p></div></div><div className="form-grid"><TextArea label="Standard Kandungan (SK)" value={d.sk} onChange={(v:string)=>set("sk",v)}/><TextArea label="Standard Pembelajaran (SP)" value={d.sp} onChange={(v:string)=>set("sp",v)}/><TextArea label="Objektif pembelajaran" value={d.objective} onChange={(v:string)=>set("objective",v)}/><TextArea label="Kriteria kejayaan" value={d.success} onChange={(v:string)=>set("success",v)}/><TextArea label="Pengetahuan sedia ada" value={d.prior} onChange={(v:string)=>set("prior",v)}/><TextArea label="BBM" value={d.bbm} onChange={(v:string)=>set("bbm",v)}/><TextArea label="EMK" value={d.emk} onChange={(v:string)=>set("emk",v)}/><TextArea label="PAK21" value={d.pak} onChange={(v:string)=>set("pak",v)}/><TextArea label="KBAT" value={d.kbat} onChange={(v:string)=>set("kbat",v)}/><TextArea label="Pentaksiran" value={d.assessment} onChange={(v:string)=>set("assessment",v)}/></div></Card>
 <Card><div className="section-title"><span>03</span><div><h3>Langkah pengajaran dan pembelajaran</h3><p>Aktiviti guru dan murid mengikut fasa</p></div></div>{d.steps.map((s:any,i:number)=><div className="step-editor" key={i}><div className="step-head"><b>Langkah {i+1}</b><button className="icon-btn" onClick={()=>set("steps",d.steps.filter((_:any,n:number)=>n!==i))}><Trash2 size={15}/></button></div><div className="form-grid"><Field label="Fasa" value={s.phase} onChange={(v:string)=>setStep(i,"phase",v)}/><Field label="Masa" value={s.time} onChange={(v:string)=>setStep(i,"time",v)}/><div className="span-2"><TextArea label="Aktiviti guru dan murid" value={s.activity} onChange={(v:string)=>setStep(i,"activity",v)} rows={3}/></div></div></div>)}<button className="btn soft" onClick={()=>set("steps",[...d.steps,{phase:"Langkah baharu",time:"",activity:""}])}><Plus size={15}/> Tambah langkah</button><TextArea label="Refleksi guru selepas PdP" value={d.reflection} onChange={(v:string)=>set("reflection",v)}/></Card>
 <div className="action-bar"><button className="btn primary" onClick={()=>onSave("rph",`${d.subject} • ${d.year} • ${d.topic}`,d,editing?.id)} disabled={busy}><Save size={16}/> Simpan RPH</button><button className="btn outline" onClick={generate} disabled={busy}><Sparkles size={16}/> {busy?"AI sedang berfikir…":"Bantu dengan AI"}</button><button className="btn outline" onClick={()=>setShowPreview(!showPreview)}>Pratonton</button><button className="btn outline" onClick={exportDoc}><Download size={16}/> Word</button><button className="btn outline" onClick={()=>window.print()}>PDF / Cetak</button></div>
 {aiText&&<Card className="ai-result"><div className="card-title-row"><h3><Sparkles size={18}/> Cadangan AI</h3><button className="btn outline small-btn" onClick={()=>navigator.clipboard.writeText(aiText)}>Salin</button></div><pre>{aiText}</pre><small>Semak kandungan AI, terutama SK/SP, fakta dan kesesuaian aktiviti sebelum digunakan.</small></Card>}
 {showPreview&&<Card><h3>Pratonton RPH</h3><div className="preview"><h2>RANCANGAN PENGAJARAN HARIAN</h2><p>{d.subject} • {d.year} • {prettyDate(d.date)}</p>{Object.entries({Kelas:d.className,Tajuk:d.topic,SK:d.sk,SP:d.sp,Objektif:d.objective,"Kriteria kejayaan":d.success,BBM:d.bbm,EMK:d.emk,PAK21:d.pak,KBAT:d.kbat,Pentaksiran:d.assessment}).map(([k,v])=><p key={k}><b>{k}: </b>{String(v||"—")}</p>)}{d.steps.map((s:any,i:number)=><p key={i}><b>{s.phase} ({s.time}): </b>{s.activity}</p>)}</div></Card>}</div>
 <div className="editor-side"><Card><h3>RPH tersimpan</h3><div className="searchbox"><Search size={15}/><input placeholder="Cari tajuk RPH" value={search} onChange={e=>setSearch(e.target.value)}/></div>{records.filter((r:RecordItem)=>r.title.toLowerCase().includes(search.toLowerCase())).map((r:RecordItem)=><div className="saved-item" key={r.id}><div><b>{r.title}</b><small>{prettyDate(r.payload.date)}</small></div><div className="saved-actions"><button className="icon-btn" onClick={()=>setEditing(r)} title="Edit"><FileText size={15}/></button><button className="icon-btn" onClick={()=>onDelete(r.id)} title="Padam"><Trash2 size={15}/></button></div></div>)}</Card><Card className="tip-card"><Sparkles size={20}/><b>Tip perancangan</b><p>Masukkan SK dan SP tepat daripada DSKP. AI hanya membantu mencadangkan aktiviti dan bahasa penulisan, bukan menggantikan semakan guru.</p></Card></div></div></>;
}

const moduleFields: Record<string, {key:string;label:string;kind?:"select"|"date"|"textarea"|"number";options?:string[];placeholder?:string}[]> = {
 followup:[{key:"date",label:"Tarikh",kind:"date"},{key:"subject",label:"Mata pelajaran",kind:"select",options:["Bahasa Melayu","Pendidikan Seni Visual"]},{key:"className",label:"Tahun / kelas"},{key:"student",label:"Nama murid / kumpulan"},{key:"actionType",label:"Jenis tindakan",kind:"select",options:["Pemulihan","Pengukuhan","Pengayaan","Bimbingan individu"]},{key:"status",label:"Status",kind:"select",options:["Belum dilaksanakan","Sedang dilaksanakan","Selesai"]},{key:"issue",label:"Isu / keperluan murid",kind:"textarea"},{key:"action",label:"Tindakan susulan",kind:"textarea"},{key:"result",label:"Hasil / perkembangan",kind:"textarea"}],
 cocurricular:[{key:"date",label:"Tarikh",kind:"date"},{key:"activityType",label:"Jenis kokurikulum",kind:"select",options:["Unit Beruniform","Kelab dan Persatuan","Sukan dan Permainan"]},{key:"unit",label:"Nama unit"},{key:"className",label:"Tahun / kumpulan"},{key:"time",label:"Masa"},{key:"participants",label:"Bilangan peserta",kind:"number"},{key:"topic",label:"Tajuk / aktiviti"},{key:"objective",label:"Objektif",kind:"textarea"},{key:"materials",label:"Peralatan / BBM",kind:"textarea"},{key:"steps",label:"Langkah pelaksanaan",kind:"textarea"},{key:"values",label:"Nilai / kemahiran / keselamatan",kind:"textarea"},{key:"reflection",label:"Refleksi",kind:"textarea"}],
 "daily-reflection":[{key:"date",label:"Tarikh",kind:"date"},{key:"subject",label:"Mata pelajaran",kind:"select",options:["Bahasa Melayu","Pendidikan Seni Visual","Kokurikulum","Lain-lain"]},{key:"className",label:"Kelas / tahun"},{key:"good",label:"Perkara yang berjalan lancar",kind:"textarea"},{key:"challenge",label:"Cabaran / masalah",kind:"textarea"},{key:"pupils",label:"Respons dan penglibatan murid",kind:"textarea"},{key:"next",label:"Penambahbaikan / tindakan esok",kind:"textarea"}],
 "weekly-journal":[{key:"week",label:"Minggu praktikum",kind:"number"},{key:"start",label:"Tarikh mula",kind:"date"},{key:"end",label:"Tarikh akhir",kind:"date"},{key:"activities",label:"Aktiviti / pengalaman utama",kind:"textarea"},{key:"learning",label:"Pengajaran dan pembelajaran diperoleh",kind:"textarea"},{key:"challenge",label:"Isu / cabaran dan cara mengatasi",kind:"textarea"},{key:"feedback",label:"Maklum balas guru pembimbing / pensyarah",kind:"textarea"},{key:"improve",label:"Penambahbaikan minggu hadapan",kind:"textarea"}]
};
function GenericPage({type,heading,description,records,onSave,askAI,onDelete}:any){
 const initial=useMemo(()=>Object.fromEntries(moduleFields[type].map(f=>[f.key,f.kind==="date"?dateToday():""])),[type]);
 const [d,setD]=useState<any>(initial);const [aiText,setAiText]=useState("");
 useEffect(()=>setD(initial),[type]);
 const title=d.topic||d.unit||d.student||`${heading} ${d.week||""}`;
 async function ai(){try{setAiText(await askAI(type==="daily-reflection"?"daily":type==="weekly-journal"?"journal":type,d))}catch(e:any){alert(e.message)}}
 return <><PageHeading title={heading} sub={description}/><div className="two-col"><Card><div className="form-grid">{moduleFields[type].map(f=><div className={f.kind==="textarea"?"span-2":""} key={f.key}>{f.kind==="textarea"?<TextArea label={f.label} value={d[f.key]} onChange={(v:string)=>setD({...d,[f.key]:v})}/>:f.kind==="select"?<SelectField label={f.label} value={d[f.key]||f.options![0]} onChange={(v:string)=>setD({...d,[f.key]:v})} options={f.options}/>:<Field label={f.label} type={f.kind||"text"} value={d[f.key]} onChange={(v:string)=>setD({...d,[f.key]:v})} placeholder={f.placeholder}/>}</div>)}</div><div className="action-bar"><button className="btn primary" onClick={()=>onSave(type,title,d)}><Save size={16}/> Simpan rekod</button><button className="btn outline" onClick={ai}><Sparkles size={16}/> Bantu dengan AI</button></div>{aiText&&<div className="ai-result"><h3>Cadangan AI</h3><pre>{aiText}</pre><button className="btn soft" onClick={()=>navigator.clipboard.writeText(aiText)}>Salin cadangan</button><p className="muted">Pastikan kandungan mencerminkan pengalaman dan bukti sebenar.</p></div>}</Card><Card><h3>Rekod terdahulu</h3>{records.map((r:RecordItem)=><div className="saved-item" key={r.id}><div><b>{r.title}</b><small>{prettyDate(r.updated_at?.slice(0,10))}</small></div><button className="icon-btn" onClick={()=>onDelete(r.id)}><Trash2 size={15}/></button></div>)}{!records.length&&<Empty text="Belum ada rekod disimpan."/>}</Card></div></>;
}
function PBDPage({records,onSave,onDelete}:any){
 const [d,setD]=useState<any>({date:dateToday(),subject:"Bahasa Melayu",year:"Tahun 1",className:"",student:"",standard:"",tp:"",evidence:"",comment:""});
 const [bulk,setBulk]=useState("");
 const fields=[["date","Tarikh","date"],["subject","Mata pelajaran","select"],["year","Tahun","select"],["className","Kelas","text"],["student","Nama murid","text"],["standard","Standard / kemahiran","text"],["tp","Tahap penguasaan","select"],["evidence","Evidens / pemerhatian","textarea"],["comment","Ulasan / tindakan seterusnya","textarea"]];
 return <><PageHeading title="Pentaksiran Bilik Darjah" sub="Rekod evidens pembelajaran dan tahap penguasaan murid."/><div className="two-col"><Card><h3>Rekod individu</h3><div className="form-grid">{fields.map(([k,l,t])=><div className={t==="textarea"?"span-2":""} key={k}>{t==="textarea"?<TextArea label={l} value={d[k]} onChange={(v:string)=>setD({...d,[k]:v})}/>:t==="select"?<SelectField label={l} value={d[k]} onChange={(v:string)=>setD({...d,[k]:v})} options={k==="subject"?["Bahasa Melayu","Pendidikan Seni Visual"]:k==="year"?["Tahun 1","Tahun 2","Tahun 3","Tahun 4","Tahun 5","Tahun 6"]:["TP1","TP2","TP3","TP4","TP5","TP6"]}/>:<Field label={l} type={t} value={d[k]} onChange={(v:string)=>setD({...d,[k]:v})}/>}</div>)}</div><div className="action-bar"><button className="btn primary" onClick={()=>onSave("pbd",`${d.student} • ${d.tp}`,d)}><Save size={16}/> Simpan PBD</button><button className="btn outline" onClick={()=>{const csv=[["Tarikh","Subjek","Tahun","Kelas","Nama","Standard","TP","Evidens","Ulasan"],...records.map((r:RecordItem)=>{const x=r.payload;return [x.date,x.subject,x.year,x.className,x.student,x.standard,x.tp,x.evidence,x.comment]})].map(row=>row.map((v:any)=>`"${String(v||"").replace(/"/g,'""')}"`).join(",")).join("\r\n");download(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}),"rekod-pbd.csv")}}><Download size={16}/> Eksport CSV</button></div><hr/><h3>Tambah senarai murid (satu nama setiap baris)</h3><TextArea label="Senarai nama murid" value={bulk} onChange={setBulk} placeholder={"Aina\nAmir\nSiti"} rows={4}/><button className="btn soft" onClick={()=>{if(!bulk.trim())return;const names=bulk.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);Promise.all(names.map(name=>onSave("pbd",`${name} • Belum dinilai`,{...d,student:name,tp:"Belum dinilai",evidence:"",comment:""})));setBulk("")}}>Sediakan rekod murid</button></Card><Card><h3>Rekod PBD</h3>{records.map((r:RecordItem)=><div className="saved-item" key={r.id}><div><b>{r.payload.student} <span className="tp-badge">{r.payload.tp}</span></b><small>{r.payload.subject} • {r.payload.year} • {prettyDate(r.payload.date)}</small></div><button className="icon-btn" onClick={()=>onDelete(r.id)}><Trash2 size={15}/></button></div>)}{!records.length&&<Empty text="Belum ada rekod PBD."/>}<p className="note">TP perlu ditentukan oleh guru berdasarkan evidens dan pertimbangan profesional. Sistem tidak menetapkan TP secara automatik.</p></Card></div></>;
}
function CalendarPage({records,onSave,onDelete}:any){
 const [cursor,setCursor]=useState(new Date());const [event,setEvent]=useState({date:dateToday(),name:"",kind:"Catatan praktikum"});
 const y=cursor.getFullYear(),m=cursor.getMonth(),first=new Date(y,m,1),days=new Date(y,m+1,0).getDate(),offset=(first.getDay()+6)%7;
 const items=records.filter((r:RecordItem)=>r.type==="rph"||r.type==="calendar");
 return <><PageHeading title="Kalendar praktikum" sub="Paparan tarikh RPH dan catatan aktiviti praktikum."/><Card><div className="calendar-head"><button className="btn outline" onClick={()=>setCursor(new Date(y,m-1,1))}>← Bulan lepas</button><h3>{cursor.toLocaleDateString("ms-MY",{month:"long",year:"numeric"})}</h3><button className="btn outline" onClick={()=>setCursor(new Date(y,m+1,1))}>Bulan depan →</button></div><div className="calendar-grid">{["Isn","Sel","Rab","Kha","Jum","Sab","Ahd"].map(x=><b className="calendar-day-name" key={x}>{x}</b>)}{Array.from({length:offset},(_,i)=><div key={`blank${i}`}/>)}{Array.from({length:days},(_,i)=>{const date=`${y}-${String(m+1).padStart(2,"0")}-${String(i+1).padStart(2,"0")}`;const found=items.filter((r:RecordItem)=>r.payload.date===date);return <div className={`calendar-cell ${date===dateToday()?"today":""}`} key={date}><b>{i+1}</b>{found.map((r:RecordItem)=><span className="calendar-event" key={r.id}>{r.type==="rph"?"RPH: ":""}{r.title}</span>)}</div>})}</div></Card><Card><h3>Tambah catatan praktikum</h3><div className="form-grid three"><Field label="Tarikh" type="date" value={event.date} onChange={(v:string)=>setEvent({...event,date:v})}/><SelectField label="Kategori" value={event.kind} onChange={(v:string)=>setEvent({...event,kind:v})} options={["Catatan praktikum","Pemerhatian","Perjumpaan","Pentaksiran","Aktiviti sekolah"]}/><Field label="Catatan" value={event.name} onChange={(v:string)=>setEvent({...event,name:v})}/></div><button className="btn primary" onClick={()=>{if(event.name.trim())onSave("calendar",event.name,event)}}><Save size={16}/> Simpan catatan</button>{items.filter((r:RecordItem)=>r.type==="calendar").map((r:RecordItem)=><div className="saved-item" key={r.id}><div><b>{r.title}</b><small>{prettyDate(r.payload.date)} • {r.payload.kind}</small></div><button className="icon-btn" onClick={()=>onDelete(r.id)}><Trash2 size={15}/></button></div>)}</Card></>;
}
function ResourcesPage({resources,onSave,onDelete,busy}:any){
 const [category,setCategory]=useState("rpt"),[subject,setSubject]=useState("Bahasa Melayu"),[year,setYear]=useState("Tahun 1"),[selected,setSelected]=useState<File|null>(null),[text,setText]=useState("");
 async function submit(e:React.FormEvent){
   e.preventDefault(); if(!selected)return;
   if(selected.size>15*1024*1024){alert("Saiz fail maksimum ialah 15 MB.");return;}
   const id=uid();
   await onSave({id,category,subject,year,extractedText:text},selected);
   setSelected(null);setText("");
 }
 return <><PageHeading title="RPT, DSKP & template" sub="Fail asal disimpan dalam browser; teks rujukan disimpan dalam akaun Firebase Firestore."/>
 <div className="two-col">
 <Card><h3>Muat naik dokumen rujukan</h3><form onSubmit={submit}>
 <div className="form-grid">
 <SelectField label="Kategori dokumen" value={category} onChange={setCategory} options={["rpt","dskp","template"]}/>
 <SelectField label="Mata pelajaran" value={subject} onChange={setSubject} options={["Bahasa Melayu","Pendidikan Seni Visual"]}/>
 <SelectField label="Tahun" value={year} onChange={setYear} options={["Tahun 1","Tahun 2","Tahun 3","Tahun 4","Tahun 5","Tahun 6"]}/>
 <label className="field span-2"><span>Pilih fail asal (PDF, DOCX, XLSX, PPTX • maksimum 15 MB)</span><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={e=>setSelected(e.target.files?.[0]||null)}/></label>
 <div className="span-2"><TextArea label="Teks dokumen untuk rujukan AI (salin dan tampal kandungan DSKP/RPT di sini)" value={text} onChange={setText} placeholder="Tampal teks SK, SP, objektif, kandungan RPT atau contoh template di sini..." rows={8}/></div>
 </div>
 <button className="btn primary" disabled={!selected||busy}><Upload size={16}/> {busy?"Menyimpan…":"Simpan dokumen"}</button></form>
 <p className="note">Fail PDF/Word asal disimpan dalam IndexedDB browser/peranti ini sahaja. Teks yang ditampal disimpan dalam Firestore akaun anda dan boleh digunakan sebagai konteks AI. Untuk menggunakan AI dengan DSKP, tampal kandungan yang berkaitan dalam ruangan teks.</p>
 </Card>
 <Card><h3>Dokumen rujukan saya</h3>
 {resources.map((r:ResourceItem)=><div className="saved-item" key={r.id}><div><b>{r.filename}</b><small>{r.category.toUpperCase()} • {r.subject} • {r.year}</small><small>{r.extracted_text?"Teks rujukan AI tersedia":"Tiada teks rujukan disimpan"}</small><button className="btn soft small-btn" type="button" onClick={async()=>{const file=await getLocalFile(r.id);if(!file){alert("Fail asal tiada dalam browser/peranti ini. Muat naik semula fail jika diperlukan.");return;}download(file, r.filename);}}>Muat turun fail asal</button></div><button className="icon-btn" onClick={()=>onDelete(r.id)}><Trash2 size={15}/></button></div>)}
 {!resources.length&&<Empty text="Belum ada dokumen dimuat naik."/>}
 </Card></div></>;
}
const LOCAL_DB_NAME = "rph-smart-local-files";
function openLocalDB(): Promise<IDBDatabase> {
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(LOCAL_DB_NAME,1);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("files"))db.createObjectStore("files");};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
async function saveFileLocally(file:File,id:string):Promise<void>{
 const db=await openLocalDB();return new Promise((resolve,reject)=>{const tx=db.transaction("files","readwrite");tx.objectStore("files").put(file,id);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});
}
async function getLocalFile(id:string):Promise<File|null>{
 const db=await openLocalDB();return new Promise((resolve,reject)=>{const tx=db.transaction("files","readonly");const req=tx.objectStore("files").get(id);req.onsuccess=()=>{db.close();resolve(req.result||null);};req.onerror=()=>{db.close();reject(req.error);};});
}
async function deleteLocalFile(id:string):Promise<void>{
 const db=await openLocalDB();return new Promise((resolve,reject)=>{const tx=db.transaction("files","readwrite");tx.objectStore("files").delete(id);tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});
}
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
