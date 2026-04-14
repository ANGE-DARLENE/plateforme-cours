import { useState, useEffect, useContext, createContext, useCallback, useRef } from "react";

// ============================================================
// ███╗   ███╗ ██████╗ ██████╗ ███████╗██╗     ███████╗
// ████╗ ████║██╔═══██╗██╔══██╗██╔════╝██║     ██╔════╝
// ██╔████╔██║██║   ██║██║  ██║█████╗  ██║     ███████╗
// ██║╚██╔╝██║██║   ██║██║  ██║██╔══╝  ██║     ╚════██║
// ██║ ╚═╝ ██║╚██████╔╝██████╔╝███████╗███████╗███████║
//  ─────────── M O D E L   L A Y E R ───────────────────
// ============================================================

class User {
  constructor({ id, nom, email, password, telephone, etablissement, filiere, niveau, annee, dateInscription, bio, role }) {
    this.id = id;
    this.nom = nom;
    this.email = email;
    this.password = password;
    this.telephone = telephone || "";
    this.etablissement = etablissement || "";
    this.filiere = filiere || "";
    this.niveau = niveau || "";
    this.annee = annee || new Date().getFullYear().toString();
    this.dateInscription = dateInscription || new Date().toISOString();
    this.bio = bio || "";
    this.role = role || "student"; // "student" | "admin"
  }
  isAdmin() { return this.role === "admin"; }
  getInitials() { return this.nom.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2); }
  getNiveauNum() {
    const map = { "Bachelor 1": 1, "Bachelor 2": 2, "Bachelor 3": 3, "Master 1": 4, "Master 2": 5 };
    return map[this.niveau] || 0;
  }
  toJSON() { return { ...this }; }
}

class Document {
  constructor({ id, titre, auteurId, auteurNom, etablissement, filiere, niveau, matiere, categorie, typeSession, anneeAcademique, description, fichierNom, fichierData, fichierSize, hasCorrection, correctionNom, correctionData, date, votes, commentaires, tags }) {
    this.id = id;
    this.titre = titre;
    this.auteurId = auteurId;
    this.auteurNom = auteurNom;
    this.etablissement = etablissement || "";
    this.filiere = filiere;
    this.niveau = niveau;
    this.matiere = matiere;
    this.categorie = categorie;
    this.typeSession = typeSession || "";
    this.anneeAcademique = anneeAcademique || "";
    this.description = description || "";
    this.fichierNom = fichierNom || "";
    this.fichierData = fichierData || null;
    this.fichierSize = fichierSize || 0;
    this.hasCorrection = hasCorrection || false;
    this.correctionNom = correctionNom || "";
    this.correctionData = correctionData || null;
    this.date = date || new Date().toISOString();
    this.votes = votes || { up: 0, down: 0, voters: {} };
    this.commentaires = commentaires || [];
    this.tags = tags || [];
  }
  getScore() { return this.votes.up - this.votes.down; }
  voterUp(userId) {
    const prev = this.votes.voters[userId];
    if (prev === "up") { this.votes.up--; delete this.votes.voters[userId]; }
    else { if (prev === "down") this.votes.down--; this.votes.up++; this.votes.voters[userId] = "up"; }
  }
  voterDown(userId) {
    const prev = this.votes.voters[userId];
    if (prev === "down") { this.votes.down--; delete this.votes.voters[userId]; }
    else { if (prev === "up") this.votes.up--; this.votes.down++; this.votes.voters[userId] = "down"; }
  }
  ajouterCommentaire(userId, auteurNom, texte) {
    this.commentaires.push({ id: Date.now(), userId, auteurNom, texte, date: new Date().toISOString() });
  }
  toJSON() { return { ...this }; }
}

class Message {
  constructor({ id, fromId, fromNom, toId, toNom, texte, date, lu }) {
    this.id = id; this.fromId = fromId; this.fromNom = fromNom;
    this.toId = toId; this.toNom = toNom; this.texte = texte;
    this.date = date || new Date().toISOString(); this.lu = lu || false;
  }
  toJSON() { return { ...this }; }
}

// ============================================================
// ─────────── R E P O S I T O R Y   L A Y E R ─────────────
// ============================================================

class StorageService {
  static get(key, fallback = null) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }
  static set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
  static remove(key) { localStorage.removeItem(key); }
}

class UserRepository {
  static KEY = "ecv2_users"; static SESSION = "ecv2_session";
  static hydrate(d) { return d ? new User(d) : null; }
  static getAll() { return (StorageService.get(UserRepository.KEY, []) || []).map(UserRepository.hydrate); }
  static save(users) { StorageService.set(UserRepository.KEY, users.map(u => u.toJSON())); }
  static findByEmail(email) { return UserRepository.getAll().find(u => u.email === email) || null; }
  static findById(id) { return UserRepository.getAll().find(u => u.id === id) || null; }
  static create(data) {
    if (UserRepository.findByEmail(data.email)) throw new Error("Cet email est déjà utilisé.");
    const user = new User({ ...data, id: "u" + Date.now() });
    const all = UserRepository.getAll(); all.push(user); UserRepository.save(all); return user;
  }
  static update(updated) {
    const all = UserRepository.getAll();
    const idx = all.findIndex(u => u.id === updated.id);
    if (idx !== -1) { all[idx] = updated; UserRepository.save(all); }
    return updated;
  }
  static delete(id) { UserRepository.save(UserRepository.getAll().filter(u => u.id !== id)); }
  static getSession() { return UserRepository.hydrate(StorageService.get(UserRepository.SESSION)); }
  static setSession(u) { StorageService.set(UserRepository.SESSION, u ? u.toJSON() : null); }
  static clearSession() { StorageService.remove(UserRepository.SESSION); }
  static initAdmin() {
    const existing = UserRepository.findByEmail("admin@ecampus.cm");
    if (!existing) {
      const admin = new User({ id: "admin_root", nom: "Administrateur", email: "admin@ecampus.cm", password: "Admin@2025!", telephone: "", etablissement: "KEYCE Informatique & IA", filiere: "Tous", niveau: "Tous", annee: "2024-2025", bio: "Administrateur de la plateforme", role: "admin" });
      const all = UserRepository.getAll(); all.push(admin); UserRepository.save(all);
    }
  }
}

class DocumentRepository {
  static KEY = "ecv2_docs";
  static hydrate(d) { return d ? new Document(d) : null; }
  static getAll() { return (StorageService.get(DocumentRepository.KEY, []) || []).map(DocumentRepository.hydrate); }
  static save(docs) { StorageService.set(DocumentRepository.KEY, docs.map(d => d.toJSON())); }
  static findById(id) { return DocumentRepository.getAll().find(d => d.id === id) || null; }
  static create(data) {
    const doc = new Document({ ...data, id: "d" + Date.now() });
    const all = DocumentRepository.getAll(); all.push(doc); DocumentRepository.save(all); return doc;
  }
  static update(doc) {
    const all = DocumentRepository.getAll();
    const idx = all.findIndex(d => d.id === doc.id);
    if (idx !== -1) { all[idx] = doc; DocumentRepository.save(all); }
    return doc;
  }
  static delete(id) { DocumentRepository.save(DocumentRepository.getAll().filter(d => d.id !== id)); }
  static filter({ filiere, niveau, categorie, etablissement, search }) {
    return DocumentRepository.getAll().filter(doc => {
      if (filiere && doc.filiere !== filiere) return false;
      if (niveau && doc.niveau !== niveau) return false;
      if (categorie && doc.categorie !== categorie) return false;
      if (etablissement && doc.etablissement !== etablissement) return false;
      if (search) { const q = search.toLowerCase(); return doc.titre.toLowerCase().includes(q) || (doc.description || "").toLowerCase().includes(q) || doc.auteurNom.toLowerCase().includes(q); }
      return true;
    });
  }
}

class MessageRepository {
  static KEY = "ecv2_msgs";
  static hydrate(d) { return d ? new Message(d) : null; }
  static getAll() { return (StorageService.get(MessageRepository.KEY, []) || []).map(MessageRepository.hydrate); }
  static save(msgs) { StorageService.set(MessageRepository.KEY, msgs.map(m => m.toJSON())); }
  static send(data) {
    const msg = new Message({ ...data, id: "m" + Date.now() });
    const all = MessageRepository.getAll(); all.push(msg); MessageRepository.save(all); return msg;
  }
  static getConversation(userId, otherId) {
    return MessageRepository.getAll().filter(m => (m.fromId === userId && m.toId === otherId) || (m.fromId === otherId && m.toId === userId)).sort((a, b) => new Date(a.date) - new Date(b.date));
  }
  static getInbox(userId) { return MessageRepository.getAll().filter(m => m.toId === userId).sort((a, b) => new Date(b.date) - new Date(a.date)); }
  static markRead(userId, otherId) {
    const all = MessageRepository.getAll();
    all.forEach(m => { if (m.toId === userId && m.fromId === otherId) m.lu = true; });
    MessageRepository.save(all);
  }
  static unreadCount(userId) { return MessageRepository.getAll().filter(m => m.toId === userId && !m.lu).length; }
}

// ============================================================
// ─────────── C O N S T A N T S ────────────────────────────
// ============================================================

const ETABLISSEMENTS = ["KEYCE Informatique & IA", "Digital College"];
const FILIERES_MAP = {
  "KEYCE Informatique & IA": {
    "Bachelor 1": ["Informatique & IA"],
    "Bachelor 2": ["Informatique & IA"],
    "Bachelor 3": ["Réseaux & Télécommunications", "Intelligence Artificielle"],
  },
  "Digital College": {
    "Bachelor 1": ["Marketing Digital"],
    "Bachelor 2": ["Marketing Digital"],
    "Bachelor 3": ["Marketing Digital"],
  }
};
const NIVEAUX = ["Bachelor 1", "Bachelor 2", "Bachelor 3", "Master 1", "Master 2"];
const CATEGORIES = ["Cours", "Épreuve", "TD"];
const TYPE_SESSIONS = ["Session Normale", "CC (Contrôle Continu)"];
const ANNEES_ACAD = ["2021-2022", "2022-2023", "2023-2024", "2024-2025", "2025-2026"];

function getFilieres(etab, niveau) {
  if (!etab || !niveau) return [];
  return (FILIERES_MAP[etab] || {})[niveau] || [];
}

// ============================================================
// ─────────── C O N T E X T S ──────────────────────────────
// ============================================================

const AuthContext = createContext(null);
const ThemeContext = createContext(null);
function useAuth() { return useContext(AuthContext); }
function useTheme() { return useContext(ThemeContext); }

// ============================================================
// ─────────── S T Y L E S ──────────────────────────────────
// ============================================================

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;500;600;700;800&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&display=swap');

*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}

:root{
  --bg:#f5f4f0;
  --bg2:#eeece6;
  --bg3:#e5e2d9;
  --surface:#ffffff;
  --surface2:#f9f8f5;
  --border:#dddad0;
  --border2:#c9c6bc;
  --accent:#1a1a2e;
  --accent2:#e63946;
  --accent3:#f4a261;
  --accent-light:#f0eeff;
  --green:#2a9d8f;
  --green-light:#e8f8f7;
  --orange:#e76f51;
  --orange-light:#fff0eb;
  --red:#e63946;
  --red-light:#ffeaeb;
  --purple:#6c63ff;
  --purple-light:#f0eeff;
  --text:#1a1a2e;
  --text2:#5a5672;
  --text3:#9895a8;
  --shadow:0 1px 3px rgba(26,26,46,0.06),0 4px 16px rgba(26,26,46,0.05);
  --shadow-lg:0 8px 40px rgba(26,26,46,0.12);
  --shadow-xl:0 20px 60px rgba(26,26,46,0.16);
  --radius:10px;--radius-lg:16px;--radius-xl:24px;
  --font-head:'Syne',sans-serif;
  --font-body:'DM Sans',sans-serif;
  --transition:all 0.2s cubic-bezier(0.4,0,0.2,1);
}

.dark{
  --bg:#0a0a0f;
  --bg2:#0f0f17;
  --bg3:#14141e;
  --surface:#111118;
  --surface2:#16161f;
  --border:#1e1e2e;
  --border2:#252535;
  --accent:#a78bfa;
  --accent2:#f87171;
  --accent3:#fb923c;
  --accent-light:#1e1b4b;
  --green:#34d399;
  --green-light:#022c22;
  --orange:#fb923c;
  --orange-light:#1c0a00;
  --red:#f87171;
  --red-light:#1c0505;
  --purple:#a78bfa;
  --purple-light:#1e1b4b;
  --text:#f8f7ff;
  --text2:#a09fc0;
  --text3:#4e4d6e;
  --shadow:0 1px 3px rgba(0,0,0,0.4),0 4px 16px rgba(0,0,0,0.3);
  --shadow-lg:0 8px 40px rgba(0,0,0,0.5);
  --shadow-xl:0 20px 60px rgba(0,0,0,0.6);
}

html,body{background:var(--bg);color:var(--text);font-family:var(--font-body);font-size:14px;line-height:1.6;min-height:100vh;transition:background 0.3s,color 0.3s}
#root{background:var(--bg);min-height:100vh}

/* ── LAYOUT ── */
.shell{display:flex;min-height:100vh;background:var(--bg)}
.sidebar{width:256px;background:var(--bg2);border-right:1px solid var(--border);display:flex;flex-direction:column;position:fixed;top:0;left:0;bottom:0;z-index:50;overflow-y:auto;transition:var(--transition)}
.content{margin-left:256px;flex:1;min-height:100vh;background:var(--bg)}
.page{padding:40px 44px;max-width:1100px;margin:0 auto}

/* ── SIDEBAR ── */
.sb-brand{padding:28px 22px 22px;border-bottom:1px solid var(--border)}
.sb-logo{display:flex;align-items:center;gap:10px;margin-bottom:4px}
.sb-logo-mark{width:32px;height:32px;background:linear-gradient(135deg,var(--purple),var(--accent2));border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0}
.sb-brand-name{font-family:var(--font-head);font-size:16px;font-weight:800;color:var(--text);letter-spacing:-0.5px}
.sb-brand-sub{font-size:10.5px;color:var(--text3);font-weight:500;letter-spacing:0.8px;text-transform:uppercase;margin-top:2px;padding-left:42px}
.sb-nav{padding:16px 12px;flex:1}
.sb-section{font-size:9.5px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:1.5px;padding:18px 10px 7px}
.nav-btn{display:flex;align-items:center;gap:11px;width:100%;padding:10px 12px;border-radius:10px;border:none;background:none;color:var(--text2);font-size:13.5px;font-weight:500;cursor:pointer;transition:var(--transition);text-align:left;position:relative;font-family:var(--font-body)}
.nav-btn:hover{background:var(--bg3);color:var(--text)}
.nav-btn.active{background:var(--accent-light);color:var(--purple);font-weight:600}
.dark .nav-btn.active{background:rgba(167,139,250,0.12);color:var(--purple)}
.nav-btn .icon{font-size:16px;width:22px;text-align:center;flex-shrink:0;opacity:0.85}
.nav-badge{margin-left:auto;background:var(--accent2);color:#fff;font-size:9.5px;font-weight:700;padding:2px 7px;border-radius:20px;letter-spacing:0.3px}
.sb-footer{padding:16px;border-top:1px solid var(--border)}
.user-chip{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:10px;background:var(--bg3);margin-bottom:10px;cursor:pointer;transition:var(--transition)}
.user-chip:hover{background:var(--border)}
.user-chip-name{font-size:13px;font-weight:600;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.user-chip-detail{font-size:10.5px;color:var(--text3)}
.theme-toggle{display:flex;align-items:center;justify-content:space-between;width:100%;background:transparent;border:1px solid var(--border);border-radius:10px;padding:9px 13px;cursor:pointer;font-size:12.5px;color:var(--text2);font-family:var(--font-body);transition:var(--transition)}
.theme-toggle:hover{background:var(--bg3);color:var(--text)}

/* ── AVATAR ── */
.av{border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-family:var(--font-head);flex-shrink:0;background:linear-gradient(135deg,var(--purple),var(--accent2));color:#fff;letter-spacing:-0.5px}
.av-sm{width:32px;height:32px;font-size:11px}
.av-md{width:40px;height:40px;font-size:14px}
.av-lg{width:60px;height:60px;font-size:20px}
.av-xl{width:80px;height:80px;font-size:26px}

/* ── PAGE HEADER ── */
.ph{margin-bottom:32px}
.ph-title{font-family:var(--font-head);font-size:28px;font-weight:800;color:var(--text);letter-spacing:-0.8px;line-height:1.15}
.ph-sub{font-size:14px;color:var(--text2);margin-top:5px}
.ph-row{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}

/* ── BUTTONS ── */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:9px 20px;border-radius:10px;font-size:13.5px;font-weight:600;cursor:pointer;border:1.5px solid transparent;transition:var(--transition);font-family:var(--font-body);white-space:nowrap;letter-spacing:-0.1px}
.btn:disabled{opacity:0.45;cursor:not-allowed}
.btn-primary{background:var(--purple);color:#fff;border-color:var(--purple)}
.btn-primary:hover:not(:disabled){background:#5b52e8;border-color:#5b52e8;transform:translateY(-1px);box-shadow:0 4px 16px rgba(108,99,255,0.3)}
.btn-outline{background:transparent;color:var(--text2);border-color:var(--border2)}
.btn-outline:hover{background:var(--bg3);color:var(--text);border-color:var(--border2)}
.btn-ghost{background:transparent;color:var(--text2);border-color:transparent}
.btn-ghost:hover{background:var(--bg3)}
.btn-danger{background:var(--red-light);color:var(--red);border-color:transparent}
.btn-danger:hover{border-color:var(--red)}
.btn-admin{background:linear-gradient(135deg,#e63946,#c1121f);color:#fff;border-color:transparent}
.btn-admin:hover{opacity:0.9;transform:translateY(-1px)}
.btn-sm{padding:6px 14px;font-size:12.5px}
.btn-xs{padding:4px 9px;font-size:11.5px;border-radius:7px}
.btn-icon{padding:7px;width:34px;height:34px;border-radius:8px}

/* ── FORMS ── */
.fg{margin-bottom:14px}
.fl{display:block;font-size:11px;font-weight:700;color:var(--text3);margin-bottom:5px;text-transform:uppercase;letter-spacing:0.8px}
.fi{width:100%;background:var(--bg2);border:1.5px solid var(--border);border-radius:10px;padding:10px 14px;color:var(--text);font-size:14px;font-family:var(--font-body);transition:var(--transition);outline:none}
.fi:focus{border-color:var(--purple);background:var(--surface);box-shadow:0 0 0 3px rgba(108,99,255,0.1)}
.fi::placeholder{color:var(--text3)}
select.fi option{background:var(--bg2)}
.form-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.form-row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px}
.fi-area{resize:vertical;min-height:85px}

/* ── CARDS ── */
.card{background:var(--surface);border:1.5px solid var(--border);border-radius:var(--radius-lg);padding:22px;box-shadow:var(--shadow)}
.card-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}

/* ── DOC CARD (minimal) ── */
.doc-card{background:var(--surface);border:1.5px solid var(--border);border-radius:var(--radius-lg);padding:18px 20px;cursor:pointer;transition:var(--transition);position:relative;overflow:hidden}
.doc-card::before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,var(--purple),var(--accent2));opacity:0;transition:var(--transition)}
.doc-card:hover{border-color:var(--purple);box-shadow:0 6px 24px rgba(108,99,255,0.1);transform:translateY(-2px)}
.doc-card:hover::before{opacity:1}
.doc-card-title{font-family:var(--font-head);font-weight:700;font-size:14.5px;color:var(--text);line-height:1.35;margin:10px 0 8px;letter-spacing:-0.2px}
.doc-card-sub{font-size:12px;color:var(--text3);font-weight:500}
.doc-card-foot{margin-top:12px;padding-top:10px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between}

/* ── BADGES ── */
.badge{display:inline-flex;align-items:center;gap:3px;padding:3px 9px;border-radius:20px;font-size:10.5px;font-weight:700;letter-spacing:0.3px}
.badge-cours{background:rgba(108,99,255,0.1);color:var(--purple)}
.badge-epreuve{background:var(--orange-light);color:var(--orange)}
.badge-td{background:var(--green-light);color:var(--green)}
.badge-cc{background:var(--red-light);color:var(--red)}
.badge-sn{background:var(--green-light);color:var(--green)}
.badge-corr{background:var(--green-light);color:var(--green)}
.badge-gray{background:var(--bg3);color:var(--text2)}
.badge-admin{background:linear-gradient(135deg,rgba(230,57,70,0.15),rgba(193,18,31,0.1));color:var(--red);border:1px solid rgba(230,57,70,0.2)}

/* ── VOTES ── */
.vote-row{display:flex;align-items:center;gap:5px}
.vbtn{display:flex;align-items:center;gap:4px;background:var(--bg2);border:1.5px solid var(--border);border-radius:7px;padding:4px 9px;cursor:pointer;font-size:12px;color:var(--text2);transition:var(--transition);font-family:var(--font-body);font-weight:600}
.vbtn.up.on{background:var(--green-light);border-color:var(--green);color:var(--green)}
.vbtn.dn.on{background:var(--red-light);border-color:var(--red);color:var(--red)}
.vbtn:hover{opacity:0.75}
.vscore{font-size:13px;font-weight:700;min-width:24px;text-align:center;color:var(--text2)}
.vscore.pos{color:var(--green)}.vscore.neg{color:var(--red)}

/* ── TAGS ── */
.tags{display:flex;flex-wrap:wrap;gap:5px}
.tag{font-size:10.5px;background:var(--bg3);color:var(--text3);padding:2px 8px;border-radius:5px;border:1px solid var(--border);font-weight:500}

/* ── ALERTS ── */
.alert{padding:11px 15px;border-radius:10px;font-size:13px;margin-bottom:14px;font-weight:500}
.alert-error{background:var(--red-light);color:var(--red);border:1.5px solid rgba(230,57,70,0.3)}
.alert-success{background:var(--green-light);color:var(--green);border:1.5px solid rgba(42,157,143,0.3)}
.alert-info{background:rgba(108,99,255,0.08);color:var(--purple);border:1.5px solid rgba(108,99,255,0.2)}

/* ── MODAL ── */
.overlay{position:fixed;inset:0;background:rgba(10,10,20,0.7);backdrop-filter:blur(4px);z-index:200;display:flex;align-items:center;justify-content:center;padding:20px;animation:fadeIn 0.15s}
.modal{background:var(--bg);border:1.5px solid var(--border);border-radius:var(--radius-xl);padding:30px;width:100%;max-width:580px;max-height:90vh;overflow-y:auto;animation:slideUp 0.22s cubic-bezier(0.34,1.56,0.64,1);box-shadow:var(--shadow-xl)}
.modal-wide{max-width:700px}
.modal-title{font-family:var(--font-head);font-size:21px;font-weight:800;color:var(--text);margin-bottom:4px;letter-spacing:-0.5px}
.modal-sub{font-size:13px;color:var(--text2);margin-bottom:22px}
.modal-foot{display:flex;gap:10px;justify-content:flex-end;margin-top:22px;padding-top:18px;border-top:1.5px solid var(--border)}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes slideUp{from{transform:translateY(20px) scale(0.98);opacity:0}to{transform:translateY(0) scale(1);opacity:1}}

/* ── AUTH ── */
.auth-wrap{min-height:100vh;display:flex;background:var(--bg)}
.auth-left{flex:1;display:flex;align-items:center;justify-content:center;padding:40px}
.auth-right{width:400px;background:var(--bg2);border-left:1.5px solid var(--border);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 36px;gap:20px}
.auth-card{width:100%;max-width:440px}
.auth-logo{font-family:var(--font-head);font-size:30px;font-weight:800;color:var(--text);margin-bottom:6px;letter-spacing:-1px}
.auth-logo span{color:var(--purple)}
.auth-tagline{font-size:14.5px;color:var(--text2);margin-bottom:32px;line-height:1.6}
.auth-tabs{display:flex;background:var(--bg3);border-radius:10px;padding:3px;margin-bottom:22px;border:1.5px solid var(--border)}
.auth-tab{flex:1;text-align:center;padding:9px;border-radius:8px;cursor:pointer;font-size:13.5px;font-weight:600;color:var(--text2);transition:var(--transition);border:none;background:none;font-family:var(--font-body)}
.auth-tab.active{background:var(--surface);color:var(--text);box-shadow:0 1px 6px rgba(0,0,0,0.08)}
.auth-feature{display:flex;align-items:flex-start;gap:13px;padding:15px;background:var(--bg3);border-radius:12px;border:1.5px solid var(--border)}
.auth-feature-icon{font-size:22px;flex-shrink:0;margin-top:1px}
.auth-feature-title{font-weight:700;font-size:13.5px;color:var(--text);margin-bottom:2px;font-family:var(--font-head)}
.auth-feature-desc{font-size:12px;color:var(--text2);line-height:1.45}

/* ── STATS ── */
.stats-row{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:28px}
.stat-box{background:var(--surface);border:1.5px solid var(--border);border-radius:var(--radius-lg);padding:20px;position:relative;overflow:hidden}
.stat-box::after{content:'';position:absolute;bottom:0;left:0;right:0;height:3px;background:linear-gradient(90deg,var(--purple),var(--accent2))}
.stat-n{font-family:var(--font-head);font-size:34px;font-weight:800;color:var(--text);letter-spacing:-1px;line-height:1}
.stat-l{font-size:11.5px;color:var(--text3);margin-top:5px;font-weight:600;text-transform:uppercase;letter-spacing:0.6px}

/* ── HERO ── */
.hero{background:linear-gradient(135deg,#1a1a2e 0%,#16213e 40%,#0f3460 100%);border-radius:var(--radius-xl);padding:56px 52px;margin-bottom:28px;color:#fff;position:relative;overflow:hidden;min-height:340px;display:flex;flex-direction:column;justify-content:center}
.dark .hero{background:linear-gradient(135deg,#0a0a1a 0%,#0d1125 40%,#0a1f3d 100%)}
.hero-orb1{position:absolute;top:-80px;right:-80px;width:320px;height:320px;border-radius:50%;background:radial-gradient(circle,rgba(108,99,255,0.25),transparent 70%);pointer-events:none}
.hero-orb2{position:absolute;bottom:-60px;left:30%;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,rgba(230,57,70,0.18),transparent 70%);pointer-events:none}
.hero-orb3{position:absolute;top:20%;right:20%;width:140px;height:140px;border-radius:50%;background:radial-gradient(circle,rgba(244,162,97,0.15),transparent 70%);pointer-events:none}
.hero-eyebrow{font-size:11.5px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(167,139,250,0.9);margin-bottom:16px}
.hero-title{font-family:var(--font-head);font-size:42px;font-weight:800;margin-bottom:14px;line-height:1.12;letter-spacing:-1.5px;max-width:560px}
.hero-title em{font-style:normal;background:linear-gradient(135deg,#a78bfa,#f87171);-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text}
.hero-sub{font-size:15.5px;opacity:0.78;max-width:520px;line-height:1.65;margin-bottom:28px;font-weight:300}
.hero-actions{display:flex;gap:12px;flex-wrap:wrap}
.hero-btn{padding:12px 24px;border-radius:10px;font-size:14px;font-weight:700;cursor:pointer;border:none;font-family:var(--font-head);transition:var(--transition);letter-spacing:-0.2px}
.hero-btn-white{background:#fff;color:#1a1a2e}
.hero-btn-white:hover{background:#f0eeff;transform:translateY(-2px);box-shadow:0 6px 20px rgba(255,255,255,0.2)}
.hero-btn-ghost{background:rgba(255,255,255,0.1);color:#fff;border:1.5px solid rgba(255,255,255,0.2)}
.hero-btn-ghost:hover{background:rgba(255,255,255,0.18);transform:translateY(-2px)}
.hero-stats{display:flex;gap:28px;margin-top:32px;padding-top:28px;border-top:1px solid rgba(255,255,255,0.1)}
.hero-stat-n{font-family:var(--font-head);font-size:24px;font-weight:800;color:#fff}
.hero-stat-l{font-size:11px;color:rgba(255,255,255,0.5);text-transform:uppercase;letter-spacing:0.8px;margin-top:2px}

/* ── FILE UPLOAD ── */
.file-drop{border:2px dashed var(--border2);border-radius:12px;padding:28px;text-align:center;cursor:pointer;transition:var(--transition);background:var(--bg2)}
.file-drop:hover,.file-drop.drag{border-color:var(--purple);background:rgba(108,99,255,0.05)}
.file-drop-icon{font-size:30px;margin-bottom:8px}
.file-drop-text{font-size:13.5px;color:var(--text2);margin-bottom:3px;font-weight:500}
.file-drop-sub{font-size:11.5px;color:var(--text3)}
.file-chosen{display:flex;align-items:center;gap:10px;background:var(--green-light);border:1.5px solid var(--green);border-radius:9px;padding:10px 14px;margin-top:8px}
.file-chosen-name{font-size:12.5px;font-weight:600;color:var(--green);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

/* ── ANNUAIRE ── */
.student-card{display:flex;align-items:center;gap:14px;background:var(--surface);border:1.5px solid var(--border);border-radius:var(--radius-lg);padding:16px 18px;transition:var(--transition)}
.student-card:hover{border-color:var(--purple);box-shadow:0 4px 16px rgba(108,99,255,0.08)}
.student-info{flex:1}
.student-name{font-weight:700;font-size:14px;color:var(--text);font-family:var(--font-head)}
.student-detail{font-size:12px;color:var(--text2);margin-top:2px}
.student-actions{display:flex;gap:7px;flex-shrink:0}

/* ── MESSAGES ── */
.msg-list{display:flex;flex-direction:column;gap:2px}
.msg-item{display:flex;align-items:center;gap:12px;padding:12px;border-radius:10px;cursor:pointer;transition:var(--transition);border:1px solid transparent}
.msg-item:hover,.msg-item.active{background:var(--bg3)}
.msg-item.unread .msg-item-name{font-weight:700}
.msg-item-name{font-size:13.5px;color:var(--text);font-weight:500}
.msg-item-preview{font-size:11.5px;color:var(--text3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.msg-item-dot{width:8px;height:8px;border-radius:50%;background:var(--purple);flex-shrink:0}
.chat-wrap{display:flex;flex-direction:column;height:500px}
.chat-msgs{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px}
.bubble{max-width:70%;padding:11px 15px;border-radius:14px;font-size:13.5px;line-height:1.5}
.bubble.me{background:linear-gradient(135deg,var(--purple),#5b52e8);color:#fff;align-self:flex-end;border-bottom-right-radius:4px}
.bubble.them{background:var(--bg3);color:var(--text);align-self:flex-start;border-bottom-left-radius:4px}
.bubble-time{font-size:10px;opacity:0.6;margin-top:4px}
.chat-input{display:flex;gap:8px;padding:14px;border-top:1.5px solid var(--border)}

/* ── DETAIL META ── */
.detail-meta-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-bottom:20px}
.meta-box{background:var(--bg2);border-radius:10px;padding:13px;border:1px solid var(--border)}
.meta-key{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:var(--text3);margin-bottom:3px;font-weight:700}
.meta-val{font-size:13.5px;font-weight:600;color:var(--text)}
.correction-toggle{display:flex;align-items:center;gap:11px;padding:14px;background:var(--green-light);border:1.5px solid rgba(42,157,143,0.3);border-radius:11px;margin-bottom:16px;cursor:pointer;transition:var(--transition)}
.correction-toggle:hover{opacity:0.85}
.pdf-viewer{width:100%;height:500px;border:1.5px solid var(--border);border-radius:10px;background:var(--bg3)}

/* ── PROFILE ── */
.prof-header{display:flex;align-items:center;gap:22px;padding-bottom:26px;border-bottom:1.5px solid var(--border);margin-bottom:26px}
.prof-name{font-family:var(--font-head);font-size:24px;font-weight:800;letter-spacing:-0.5px}
.prof-detail{font-size:13px;color:var(--text2);margin-top:3px}

/* ── ADMIN ── */
.admin-table{width:100%;border-collapse:separate;border-spacing:0;border:1.5px solid var(--border);border-radius:12px;overflow:hidden}
.admin-table th{background:var(--bg3);padding:11px 14px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:0.8px;color:var(--text3);font-weight:700;border-bottom:1.5px solid var(--border)}
.admin-table td{padding:12px 14px;border-bottom:1px solid var(--border);font-size:13.5px;color:var(--text2);vertical-align:middle}
.admin-table tr:last-child td{border-bottom:none}
.admin-table tr:hover td{background:var(--bg2)}
.admin-panel-tabs{display:flex;gap:8px;margin-bottom:20px;padding:4px;background:var(--bg2);border-radius:11px;border:1.5px solid var(--border);width:fit-content}
.ap-tab{padding:8px 20px;border-radius:8px;border:none;background:none;font-family:var(--font-body);font-size:13px;font-weight:600;color:var(--text2);cursor:pointer;transition:var(--transition)}
.ap-tab.active{background:var(--surface);color:var(--purple);box-shadow:0 1px 6px rgba(0,0,0,0.08)}
.admin-cred-box{background:var(--bg2);border:1.5px solid var(--border);border-radius:14px;padding:24px;max-width:440px}

/* ── MISC ── */
.div{height:1px;background:var(--border);margin:22px 0}
.empty{text-align:center;padding:60px 20px;color:var(--text3)}
.empty-icon{font-size:42px;margin-bottom:14px;opacity:0.6}
.empty-text{font-size:14px;font-weight:500}
.search-wrap{position:relative}
.search-wrap .fi{padding-left:40px}
.search-icon{position:absolute;left:13px;top:50%;transform:translateY(-50%);font-size:15px;color:var(--text3);pointer-events:none}
.filter-bar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px}
.filter-bar .fi{width:auto;flex:1;min-width:130px}
.section-title{font-family:var(--font-head);font-size:17px;font-weight:700;color:var(--text);margin-bottom:16px;letter-spacing:-0.3px;display:flex;align-items:center;gap:8px}
::-webkit-scrollbar{width:5px}
::-webkit-scrollbar-track{background:transparent}
::-webkit-scrollbar-thumb{background:var(--border2);border-radius:3px}

@media(max-width:820px){
  .sidebar{transform:translateX(-100%)}.content{margin-left:0}
  .stats-row{grid-template-columns:1fr 1fr}.form-row,.form-row3{grid-template-columns:1fr}
  .auth-right{display:none}.hero-title{font-size:28px}.page{padding:24px 20px}
  .hero{padding:36px 28px;min-height:auto}
}
`;

// ============================================================
// ─────────── V I E W   U T I L S ──────────────────────────
// ============================================================

function Av({ user, size = "md" }) {
  const cls = { sm: "av av-sm", md: "av av-md", lg: "av av-lg", xl: "av av-xl" }[size] || "av av-md";
  const init = user instanceof User ? user.getInitials() : (user?.nom?.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2) || "??");
  return <div className={cls}>{init}</div>;
}

function Bdg({ type }) {
  if (type === "Cours") return <span className="badge badge-cours">📖 Cours</span>;
  if (type === "Épreuve") return <span className="badge badge-epreuve">📝 Épreuve</span>;
  if (type === "TD") return <span className="badge badge-td">✏️ TD</span>;
  return <span className="badge badge-gray">{type}</span>;
}

function fmt(iso) { try { return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }); } catch { return iso; } }
function fmtShort(iso) { try { return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + " · " + new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); } catch { return iso; } }
function bytesToKB(b) { return b > 1024 * 1024 ? (b / 1024 / 1024).toFixed(1) + " MB" : (b / 1024).toFixed(0) + " KB"; }

// ============================================================
// ─────────── V I E W   C O M P O N E N T S ────────────────
// ============================================================

function FileUpload({ label, value, onChange, accept = ".pdf", required }) {
  const ref = useRef();
  const [drag, setDrag] = useState(false);
  function handleFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) { alert("Seuls les fichiers PDF sont acceptés."); return; }
    const reader = new FileReader();
    reader.onload = e => onChange({ nom: file.name, data: e.target.result, size: file.size });
    reader.readAsDataURL(file);
  }
  return (
    <div>
      <label className="fl">{label}{required && " *"}</label>
      <div className={`file-drop ${drag ? "drag" : ""}`}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]); }}
        onClick={() => ref.current.click()}>
        <div className="file-drop-icon">{value ? "✅" : "📂"}</div>
        <div className="file-drop-text">{value ? "Fichier sélectionné" : "Glissez votre PDF ici ou cliquez"}</div>
        <div className="file-drop-sub">Format PDF uniquement · Max 10 MB</div>
        <input ref={ref} type="file" accept={accept} style={{ display: "none" }} onChange={e => handleFile(e.target.files[0])} />
      </div>
      {value && (
        <div className="file-chosen">
          <span style={{ fontSize: 18 }}>📄</span>
          <span className="file-chosen-name">{value.nom}</span>
          <span style={{ fontSize: 11, color: "var(--green)" }}>{bytesToKB(value.size)}</span>
          <button className="btn btn-xs btn-ghost" onClick={e => { e.stopPropagation(); onChange(null); }}>✕</button>
        </div>
      )}
    </div>
  );
}

function VoteRow({ doc, onVote }) {
  const { user } = useAuth();
  const uv = user ? doc.votes.voters[user.id] : null;
  const sc = doc.getScore();
  return (
    <div className="vote-row">
      <button className={`vbtn up ${uv === "up" ? "on" : ""}`} onClick={e => { e.stopPropagation(); onVote("up"); }}>▲ {doc.votes.up}</button>
      <span className={`vscore ${sc > 0 ? "pos" : sc < 0 ? "neg" : ""}`}>{sc > 0 ? "+" : ""}{sc}</span>
      <button className={`vbtn dn ${uv === "down" ? "on" : ""}`} onClick={e => { e.stopPropagation(); onVote("down"); }}>▼ {doc.votes.down}</button>
    </div>
  );
}

// ── DOC CARD (épuré) ──
function DocCard({ doc, onOpen, onVote, onDelete, canDelete }) {
  return (
    <div className="doc-card" onClick={() => onOpen(doc)}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <Bdg type={doc.categorie} />
          {doc.categorie === "Épreuve" && doc.typeSession && (
            <span className={`badge ${doc.typeSession.startsWith("CC") ? "badge-cc" : "badge-sn"}`}>
              {doc.typeSession.startsWith("CC") ? "CC" : "Session Normale"}
            </span>
          )}
          {doc.hasCorrection && <span className="badge badge-corr">✅ Corrigé</span>}
        </div>
        {canDelete && (
          <button className="btn btn-xs btn-danger" onClick={e => { e.stopPropagation(); onDelete(doc.id); }}>🗑</button>
        )}
      </div>
      <div className="doc-card-title">{doc.titre}</div>
      <div className="doc-card-sub">{doc.matiere} · {doc.niveau}</div>
      <div className="doc-card-foot">
        <span style={{ fontSize: 11, color: "var(--text3)" }}>{doc.auteurNom} · {doc.anneeAcademique}</span>
        <VoteRow doc={doc} onVote={dir => onVote(doc.id, dir)} />
      </div>
    </div>
  );
}

// ── DOC DETAIL MODAL ──
function DocDetailModal({ docId, onClose, onVote }) {
  const { user } = useAuth();
  const [doc, setDoc] = useState(() => DocumentRepository.findById(docId));
  const [showCorrection, setShowCorrection] = useState(false);
  const [comment, setComment] = useState("");

  function refresh() { setDoc(DocumentRepository.findById(docId)); }

  function vote(dir) {
    if (!user) return;
    const d = DocumentRepository.findById(docId); if (!d) return;
    dir === "up" ? d.voterUp(user.id) : d.voterDown(user.id);
    DocumentRepository.update(d); refresh();
  }

  function submitComment() {
    if (!comment.trim() || !user) return;
    const d = DocumentRepository.findById(docId); if (!d) return;
    d.ajouterCommentaire(user.id, user.nom, comment.trim());
    DocumentRepository.update(d); setComment(""); refresh();
  }

  if (!doc) return null;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal modal-wide" onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
          <div style={{ flex: 1, paddingRight: 16 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 9 }}>
              <Bdg type={doc.categorie} />
              {doc.categorie === "Épreuve" && doc.typeSession && (
                <span className={`badge ${doc.typeSession.startsWith("CC") ? "badge-cc" : "badge-sn"}`}>
                  {doc.typeSession.startsWith("CC") ? "⚡ CC" : "📅 Session Normale"}
                </span>
              )}
              {doc.hasCorrection && <span className="badge badge-corr">✅ Corrigé</span>}
            </div>
            <div className="modal-title">{doc.titre}</div>
            <div style={{ fontSize: 13, color: "var(--text3)", marginTop: 2 }}>Partagé par {doc.auteurNom} · {fmt(doc.date)}</div>
          </div>
          <button className="btn btn-outline btn-icon btn-sm" onClick={onClose}>✕</button>
        </div>

        <div className="detail-meta-grid">
          <div className="meta-box"><div className="meta-key">Établissement</div><div className="meta-val">{doc.etablissement || "—"}</div></div>
          <div className="meta-box"><div className="meta-key">Filière</div><div className="meta-val">{doc.filiere}</div></div>
          <div className="meta-box"><div className="meta-key">Niveau</div><div className="meta-val">{doc.niveau}</div></div>
          <div className="meta-box"><div className="meta-key">Matière</div><div className="meta-val">{doc.matiere}</div></div>
          <div className="meta-box"><div className="meta-key">Année</div><div className="meta-val">{doc.anneeAcademique}</div></div>
          <div className="meta-box"><div className="meta-key">Score</div><div className="meta-val" style={{ color: doc.getScore() >= 0 ? "var(--green)" : "var(--red)" }}>+{doc.votes.up} / -{doc.votes.down}</div></div>
        </div>

        {doc.description && (
          <div style={{ background: "var(--bg2)", borderRadius: 10, padding: "14px 16px", marginBottom: 16, border: "1px solid var(--border)" }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 6 }}>Description</div>
            <p style={{ fontSize: 14, color: "var(--text2)", lineHeight: 1.6 }}>{doc.description}</p>
          </div>
        )}

        {doc.tags.length > 0 && <div className="tags" style={{ marginBottom: 16 }}>{doc.tags.map(t => <span key={t} className="tag">{t}</span>)}</div>}

        {doc.fichierData ? (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 8 }}>📄 Document principal</div>
            <iframe src={doc.fichierData} className="pdf-viewer" title="Document PDF" />
            <a href={doc.fichierData} download={doc.fichierNom} className="btn btn-outline btn-sm" style={{ marginTop: 8 }}>⬇ Télécharger {doc.fichierNom}</a>
          </div>
        ) : (
          <div className="alert alert-info" style={{ marginBottom: 16 }}>📄 {doc.fichierNom || "document.pdf"} (fichier de démonstration)</div>
        )}

        {doc.hasCorrection && (
          <div style={{ marginBottom: 16 }}>
            <div className="correction-toggle" onClick={() => setShowCorrection(s => !s)}>
              <span style={{ fontSize: 22 }}>{showCorrection ? "🔼" : "🔽"}</span>
              <div>
                <div style={{ fontWeight: 700, color: "var(--green)", fontSize: 14, fontFamily: "var(--font-head)" }}>{showCorrection ? "Masquer la correction" : "Voir la correction"}</div>
                <div style={{ fontSize: 12, color: "var(--text2)" }}>Correction disponible pour ce document</div>
              </div>
            </div>
            {showCorrection && (doc.correctionData
              ? <><iframe src={doc.correctionData} className="pdf-viewer" title="Correction" /><a href={doc.correctionData} download={doc.correctionNom} className="btn btn-outline btn-sm" style={{ marginTop: 8 }}>⬇ Télécharger la correction</a></>
              : <div className="alert alert-info">📄 {doc.correctionNom || "correction.pdf"} (fichier de démonstration)</div>
            )}
          </div>
        )}

        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 9 }}>Évaluation</div>
          <VoteRow doc={doc} onVote={vote} />
          {!user && <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 6 }}>Connectez-vous pour voter.</div>}
        </div>

        <div>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 12 }}>💬 Commentaires ({doc.commentaires.length})</div>
          {doc.commentaires.length === 0 && <div style={{ fontSize: 13, color: "var(--text3)", marginBottom: 12 }}>Aucun commentaire — soyez le premier !</div>}
          {doc.commentaires.map(c => (
            <div key={c.id} style={{ display: "flex", gap: 11, paddingBottom: 13, marginBottom: 13, borderBottom: "1px solid var(--border)" }}>
              <div className="av av-sm">{c.auteurNom.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)}</div>
              <div>
                <span style={{ fontWeight: 700, fontSize: 13, fontFamily: "var(--font-head)" }}>{c.auteurNom}</span>
                <span style={{ fontSize: 11, color: "var(--text3)", marginLeft: 8 }}>{fmt(c.date)}</span>
                <div style={{ fontSize: 13.5, color: "var(--text2)", marginTop: 3, lineHeight: 1.5 }}>{c.texte}</div>
              </div>
            </div>
          ))}
          {user && (
            <div style={{ display: "flex", gap: 8 }}>
              <input className="fi" placeholder="Votre commentaire..." value={comment} onChange={e => setComment(e.target.value)} onKeyDown={e => e.key === "Enter" && submitComment()} />
              <button className="btn btn-primary" onClick={submitComment}>Envoyer</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── ADD DOC MODAL ──
function AddDocModal({ onClose, onDone }) {
  const { user } = useAuth();
  const [form, setForm] = useState({
    titre: "", etablissement: user?.etablissement || "", filiere: user?.filiere || "",
    niveau: user?.niveau || "", matiere: "", categorie: "Cours",
    typeSession: "", anneeAcademique: "2024-2025", hasCorrection: false, description: "", tags: ""
  });
  const [fichier, setFichier] = useState(null);
  const [correction, setCorrection] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const filieres = getFilieres(form.etablissement, form.niveau);
  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  function submit() {
    if (!form.titre || !form.etablissement || !form.filiere || !form.niveau || !form.matiere || !form.categorie) {
      setError("Veuillez remplir tous les champs obligatoires."); return;
    }
    if (!fichier) { setError("Veuillez sélectionner un fichier PDF."); return; }
    setSubmitting(true);
    const tags = form.tags.split(",").map(t => t.trim()).filter(Boolean);
    DocumentRepository.create({ ...form, tags, auteurId: user.id, auteurNom: user.nom, fichierNom: fichier.nom, fichierData: fichier.data, fichierSize: fichier.size, correctionNom: correction?.nom || "", correctionData: correction?.data || null });
    setSubmitting(false); onDone(); onClose();
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal modal-wide" onClick={e => e.stopPropagation()}>
        <div className="modal-title">📤 Partager un document</div>
        <div className="modal-sub">Votre ressource sera accessible à tous les étudiants inscrits.</div>
        {error && <div className="alert alert-error">{error}</div>}

        <div className="fg"><label className="fl">Titre *</label><input className="fi" placeholder="Ex: Épreuve Algorithmique — CC Semestre 1 2024" value={form.titre} onChange={e => set("titre", e.target.value)} /></div>

        <div className="form-row3">
          <div className="fg">
            <label className="fl">Catégorie *</label>
            <select className="fi" value={form.categorie} onChange={e => set("categorie", e.target.value)}>
              {CATEGORIES.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          {form.categorie === "Épreuve" && (
            <div className="fg">
              <label className="fl">Type de session</label>
              <select className="fi" value={form.typeSession} onChange={e => set("typeSession", e.target.value)}>
                <option value="">-- Choisir --</option>
                {TYPE_SESSIONS.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
          )}
          <div className="fg">
            <label className="fl">Année académique *</label>
            <select className="fi" value={form.anneeAcademique} onChange={e => set("anneeAcademique", e.target.value)}>
              {ANNEES_ACAD.map(a => <option key={a}>{a}</option>)}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="fg">
            <label className="fl">Établissement *</label>
            <select className="fi" value={form.etablissement} onChange={e => { set("etablissement", e.target.value); set("filiere", ""); }}>
              <option value="">-- Choisir --</option>
              {ETABLISSEMENTS.map(e => <option key={e}>{e}</option>)}
            </select>
          </div>
          <div className="fg">
            <label className="fl">Niveau *</label>
            <select className="fi" value={form.niveau} onChange={e => { set("niveau", e.target.value); set("filiere", ""); }}>
              <option value="">-- Choisir --</option>
              {NIVEAUX.map(n => <option key={n}>{n}</option>)}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="fg">
            <label className="fl">Filière *</label>
            <select className="fi" value={form.filiere} onChange={e => set("filiere", e.target.value)}>
              <option value="">-- Choisir --</option>
              {filieres.map(f => <option key={f}>{f}</option>)}
              <option value="__autre">Autre</option>
            </select>
          </div>
          <div className="fg">
            <label className="fl">Matière *</label>
            <input className="fi" placeholder="Ex: Algorithmique, Réseaux..." value={form.matiere} onChange={e => set("matiere", e.target.value)} />
          </div>
        </div>

        <div className="fg"><label className="fl">Description</label><textarea className="fi fi-area" placeholder="Décrivez brièvement le contenu..." value={form.description} onChange={e => set("description", e.target.value)} /></div>
        <div className="fg"><label className="fl">Tags (séparés par virgule)</label><input className="fi" placeholder="Ex: Algo, B2, Python, 2024" value={form.tags} onChange={e => set("tags", e.target.value)} /></div>
        <div className="fg"><FileUpload label="Fichier principal (PDF)" value={fichier} onChange={setFichier} required /></div>

        {(form.categorie === "Épreuve" || form.categorie === "TD") && (
          <div className="fg">
            <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", marginBottom: 10 }}>
              <input type="checkbox" checked={form.hasCorrection} onChange={e => set("hasCorrection", e.target.checked)} style={{ accentColor: "var(--purple)", width: 16, height: 16 }} />
              <span className="fl" style={{ margin: 0 }}>J'ai une correction à joindre</span>
            </label>
            {form.hasCorrection && <FileUpload label="Fichier de correction (PDF)" value={correction} onChange={setCorrection} />}
          </div>
        )}

        <div className="modal-foot">
          <button className="btn btn-outline" onClick={onClose}>Annuler</button>
          <button className="btn btn-primary" onClick={submit} disabled={submitting}>📤 Publier</button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// ─────────── P A G E S ────────────────────────────────────
// ============================================================

// ── HOME ──
function HomePage({ setPage }) {
  const { user } = useAuth();
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [tick, setTick] = useState(0);
  const allDocs = DocumentRepository.getAll();
  const topDocs = [...allDocs].sort((a, b) => b.getScore() - a.getScore()).slice(0, 3);
  const totalStudents = UserRepository.getAll().filter(u => !u.isAdmin()).length;

  function vote(id, dir) {
    if (!user) return;
    const d = DocumentRepository.findById(id); if (!d) return;
    dir === "up" ? d.voterUp(user.id) : d.voterDown(user.id);
    DocumentRepository.update(d); setTick(t => t + 1);
  }

  return (
    <div className="page">
      {/* Hero */}
      <div className="hero">
        <div className="hero-orb1" /><div className="hero-orb2" /><div className="hero-orb3" />
        <div style={{ position: "relative", zIndex: 1 }}>
          <div className="hero-eyebrow">🎓 Plateforme académique</div>
          <div className="hero-title">
            Partagez & réussissez,<br /><em>ensemble</em>
          </div>
          <div className="hero-sub">
            Cours, épreuves et TD mis en commun par vos camarades et aînés. Accédez aux meilleures ressources et contribuez à la réussite collective.
          </div>
          <div className="hero-actions">
            <button className="hero-btn hero-btn-white" onClick={() => setPage("explorer")}>Explorer les documents</button>
            {!user && <button className="hero-btn hero-btn-ghost" onClick={() => setPage("login")}>Rejoindre →</button>}
          </div>
          <div className="hero-stats">
            <div><div className="hero-stat-n">{allDocs.length}</div><div className="hero-stat-l">Documents</div></div>
            <div><div className="hero-stat-n">{allDocs.filter(d => d.hasCorrection).length}</div><div className="hero-stat-l">Avec corrigé</div></div>
            <div><div className="hero-stat-n">{totalStudents}</div><div className="hero-stat-l">Étudiants</div></div>
            <div><div className="hero-stat-n">{allDocs.filter(d => d.categorie === "Épreuve").length}</div><div className="hero-stat-l">Épreuves</div></div>
          </div>
        </div>
      </div>

      {topDocs.length > 0 && (
        <>
          <div className="section-title">🔥 Mieux notés cette semaine</div>
          <div className="card-grid">
            {topDocs.map(d => <DocCard key={d.id + tick} doc={d} onOpen={setSelectedDoc} onVote={vote} canDelete={false} />)}
          </div>
          {allDocs.length === 0 && (
            <div className="empty"><div className="empty-icon">📭</div><div className="empty-text">Aucun document pour l'instant — soyez le premier à partager !</div></div>
          )}
        </>
      )}

      {allDocs.length === 0 && (
        <div className="empty" style={{ padding: "40px 20px" }}>
          <div className="empty-icon">📚</div>
          <div className="empty-text">La bibliothèque est vide pour l'instant.</div>
          {user && <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setPage("explorer")}>+ Partager le premier document</button>}
        </div>
      )}

      {selectedDoc && <DocDetailModal docId={selectedDoc.id} onClose={() => setSelectedDoc(null)} onVote={vote} />}
    </div>
  );
}

// ── EXPLORER ──
function ExplorerPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [filEtab, setFilEtab] = useState("");
  const [filNiv, setFilNiv] = useState("");
  const [filCat, setFilCat] = useState("");
  const [selected, setSelected] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [tick, setTick] = useState(0);

  const docs = DocumentRepository.filter({ filiere: null, niveau: filNiv || null, categorie: filCat || null, etablissement: filEtab || null, search: search || null });

  function vote(id, dir) {
    if (!user) return;
    const d = DocumentRepository.findById(id); if (!d) return;
    dir === "up" ? d.voterUp(user.id) : d.voterDown(user.id);
    DocumentRepository.update(d); setTick(t => t + 1);
  }

  return (
    <div className="page">
      <div className="ph-row ph">
        <div>
          <div className="ph-title">📚 Documents</div>
          <div className="ph-sub">{DocumentRepository.getAll().length} ressources disponibles</div>
        </div>
        {user && !user.isAdmin() && <button className="btn btn-primary" onClick={() => setShowAdd(true)}>+ Partager</button>}
      </div>

      <div className="filter-bar">
        <div className="search-wrap" style={{ flex: 3, minWidth: 180 }}>
          <span className="search-icon">🔍</span>
          <input className="fi" placeholder="Titre, matière, auteur..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="fi" value={filEtab} onChange={e => setFilEtab(e.target.value)} style={{ width: "auto" }}>
          <option value="">Tous les établissements</option>
          {ETABLISSEMENTS.map(e => <option key={e}>{e}</option>)}
        </select>
        <select className="fi" value={filNiv} onChange={e => setFilNiv(e.target.value)} style={{ width: "auto" }}>
          <option value="">Tous les niveaux</option>
          {NIVEAUX.map(n => <option key={n}>{n}</option>)}
        </select>
        <select className="fi" value={filCat} onChange={e => setFilCat(e.target.value)} style={{ width: "auto" }}>
          <option value="">Toutes catégories</option>
          {CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>
      </div>

      {docs.length === 0
        ? <div className="empty"><div className="empty-icon">📭</div><div className="empty-text">Aucun document trouvé.</div></div>
        : <div className="card-grid">{docs.map(d => <DocCard key={d.id + tick} doc={d} onOpen={setSelected} onVote={vote} canDelete={user?.isAdmin()} onDelete={id => { DocumentRepository.delete(id); setTick(t => t + 1); }} />)}</div>
      }

      {selected && <DocDetailModal docId={selected.id} onClose={() => { setSelected(null); setTick(t => t + 1); }} onVote={vote} />}
      {showAdd && <AddDocModal onClose={() => setShowAdd(false)} onDone={() => setTick(t => t + 1)} />}
    </div>
  );
}

// ── MESSAGERIE ──
function MessagesPage() {
  const { user } = useAuth();
  const [contacts, setContacts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [conv, setConv] = useState([]);
  const [draft, setDraft] = useState("");
  const [tick, setTick] = useState(0);
  const bottomRef = useRef();

  useEffect(() => {
    if (!user) return;
    const inbox = MessageRepository.getInbox(user.id);
    const sent = MessageRepository.getAll().filter(m => m.fromId === user.id);
    const ids = new Set([...inbox.map(m => m.fromId), ...sent.map(m => m.toId)].filter(id => id !== user.id));
    setContacts([...ids].map(id => UserRepository.findById(id)).filter(Boolean));
  }, [user, tick]);

  useEffect(() => {
    if (!user || !selected) return;
    MessageRepository.markRead(user.id, selected.id);
    setConv(MessageRepository.getConversation(user.id, selected.id));
    setTimeout(() => bottomRef.current?.scrollIntoView(), 50);
  }, [selected, tick]);

  function send() {
    if (!draft.trim() || !selected || !user) return;
    MessageRepository.send({ fromId: user.id, fromNom: user.nom, toId: selected.id, toNom: selected.nom, texte: draft.trim() });
    setDraft(""); setTick(t => t + 1);
  }

  if (!user) return <div className="page"><div className="empty"><div className="empty-icon">🔒</div><div className="empty-text">Connectez-vous pour accéder à la messagerie.</div></div></div>;

  return (
    <div className="page">
      <div className="ph"><div className="ph-title">💬 Messagerie</div><div className="ph-sub">Échangez avec vos camarades</div></div>
      <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", gap: 16, height: 560 }}>
        <div className="card" style={{ overflow: "hidden", display: "flex", flexDirection: "column", padding: "16px" }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: 12 }}>Conversations</div>
          {contacts.length === 0 && <div style={{ fontSize: 12.5, color: "var(--text3)", lineHeight: 1.6 }}>Aucune conversation. Allez dans l'Annuaire pour contacter quelqu'un.</div>}
          <div className="msg-list" style={{ flex: 1, overflowY: "auto" }}>
            {contacts.map(c => {
              const unread = MessageRepository.getInbox(user.id).filter(m => m.fromId === c.id && !m.lu).length;
              const last = MessageRepository.getConversation(user.id, c.id).slice(-1)[0];
              return (
                <div key={c.id} className={`msg-item ${selected?.id === c.id ? "active" : ""} ${unread > 0 ? "unread" : ""}`} onClick={() => setSelected(c)}>
                  <Av user={c} size="sm" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="msg-item-name">{c.nom}</div>
                    <div className="msg-item-preview">{last?.texte || "—"}</div>
                  </div>
                  {unread > 0 && <div className="msg-item-dot" />}
                </div>
              );
            })}
          </div>
        </div>
        <div className="card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          {!selected ? (
            <div className="empty" style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <div className="empty-icon">💬</div><div className="empty-text">Sélectionnez une conversation</div>
            </div>
          ) : (
            <>
              <div style={{ padding: "14px 18px", borderBottom: "1.5px solid var(--border)", display: "flex", alignItems: "center", gap: 11 }}>
                <Av user={selected} size="sm" />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, fontFamily: "var(--font-head)" }}>{selected.nom}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text3)" }}>{selected.filiere} · {selected.niveau}</div>
                </div>
                {selected.telephone && (
                  <div style={{ marginLeft: "auto", fontSize: 13, color: "var(--text2)", fontWeight: 500 }}>
                    📞 {selected.telephone}
                  </div>
                )}
              </div>
              <div className="chat-msgs">
                {conv.map(m => (
                  <div key={m.id} style={{ display: "flex", flexDirection: "column", alignItems: m.fromId === user.id ? "flex-end" : "flex-start" }}>
                    <div className={`bubble ${m.fromId === user.id ? "me" : "them"}`}>
                      {m.texte}
                      <div className="bubble-time">{fmtShort(m.date)}</div>
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
              <div className="chat-input">
                <input className="fi" placeholder="Votre message..." value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} />
                <button className="btn btn-primary" onClick={send}>Envoyer</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── ANNUAIRE ──
function AnnuairePage() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [filterEtab, setFilterEtab] = useState("");
  const [filterNiv, setFilterNiv] = useState("");
  const [msgTarget, setMsgTarget] = useState(null);
  const [msgText, setMsgText] = useState("");
  const [sent, setSent] = useState(false);

  const allUsers = UserRepository.getAll().filter(u => u.id !== user?.id && !u.isAdmin());
  const filtered = allUsers.filter(u => {
    if (filterEtab && u.etablissement !== filterEtab) return false;
    if (filterNiv && u.niveau !== filterNiv) return false;
    if (search) { const q = search.toLowerCase(); return u.nom.toLowerCase().includes(q) || u.filiere.toLowerCase().includes(q); }
    return true;
  });

  function sendMsg() {
    if (!msgText.trim() || !user || !msgTarget) return;
    MessageRepository.send({ fromId: user.id, fromNom: user.nom, toId: msgTarget.id, toNom: msgTarget.nom, texte: msgText.trim() });
    setSent(true);
    setTimeout(() => { setMsgTarget(null); setMsgText(""); setSent(false); }, 1500);
  }

  return (
    <div className="page">
      <div className="ph">
        <div className="ph-title">👥 Annuaire Étudiant</div>
        <div className="ph-sub">Retrouvez vos camarades — contactez-les par message</div>
      </div>
      <div className="filter-bar">
        <div className="search-wrap" style={{ flex: 2 }}>
          <span className="search-icon">🔍</span>
          <input className="fi" placeholder="Rechercher un étudiant..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="fi" value={filterEtab} onChange={e => setFilterEtab(e.target.value)} style={{ width: "auto" }}>
          <option value="">Tous les établissements</option>
          {ETABLISSEMENTS.map(e => <option key={e}>{e}</option>)}
        </select>
        <select className="fi" value={filterNiv} onChange={e => setFilterNiv(e.target.value)} style={{ width: "auto" }}>
          <option value="">Tous les niveaux</option>
          {NIVEAUX.map(n => <option key={n}>{n}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="empty"><div className="empty-icon">🔍</div><div className="empty-text">Aucun étudiant trouvé.</div></div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {filtered.map(u => {
            const nNum = u.getNiveauNum();
            const isAine = user && nNum > (user instanceof User ? user.getNiveauNum() : 0);
            const nCls = nNum <= 1 ? "badge badge-sn" : nNum === 2 ? "badge badge-cours" : nNum === 3 ? "badge badge-epreuve" : "badge badge-td";
            return (
              <div key={u.id} className="student-card">
                <Av user={u} size="md" />
                <div className="student-info">
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className="student-name">{u.nom}</span>
                    {isAine && <span className="badge badge-gray" style={{ fontSize: 10 }}>⭐ Aîné·e</span>}
                    <span className={nCls} style={{ fontSize: 10 }}>{u.niveau}</span>
                  </div>
                  <div className="student-detail">{u.etablissement} · {u.filiere}</div>
                  {u.telephone && <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 3 }}>📞 {u.telephone}</div>}
                  {u.bio && <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2, fontStyle: "italic" }}>{u.bio}</div>}
                </div>
                <div className="student-actions">
                  {user && <button className="btn btn-primary btn-sm" onClick={() => setMsgTarget(u)}>✉ Message</button>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {msgTarget && (
        <div className="overlay" onClick={() => setMsgTarget(null)}>
          <div className="modal" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
            <div className="modal-title">✉ Message à {msgTarget.nom}</div>
            <div className="modal-sub">{msgTarget.filiere} · {msgTarget.niveau}</div>
            {sent ? (
              <div className="alert alert-success">✅ Message envoyé avec succès !</div>
            ) : (
              <>
                <div className="fg"><label className="fl">Votre message</label><textarea className="fi fi-area" placeholder="Bonjour, j'aurais besoin d'aide sur..." value={msgText} onChange={e => setMsgText(e.target.value)} /></div>
                {msgTarget.telephone && <div className="alert alert-info" style={{ marginBottom: 12 }}>📞 Contact direct : {msgTarget.telephone}</div>}
                <div className="modal-foot"><button className="btn btn-outline" onClick={() => setMsgTarget(null)}>Annuler</button><button className="btn btn-primary" onClick={sendMsg}>Envoyer</button></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── DASHBOARD ──
function DashboardPage({ setPage }) {
  const { user, logout } = useAuth();
  const [selected, setSelected] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [tick, setTick] = useState(0);
  const [editBio, setEditBio] = useState(false);
  const [bio, setBio] = useState(user?.bio || "");

  if (!user) return (
    <div className="page">
      <div className="empty"><div className="empty-icon">🔒</div><div className="empty-text">Connectez-vous pour accéder à votre espace.</div>
        <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setPage("login")}>Se connecter</button>
      </div>
    </div>
  );

  const myDocs = DocumentRepository.getAll().filter(d => d.auteurId === user.id);
  function vote(id, dir) {
    const d = DocumentRepository.findById(id); if (!d) return;
    dir === "up" ? d.voterUp(user.id) : d.voterDown(user.id);
    DocumentRepository.update(d); setTick(t => t + 1);
  }
  function del(id) { if (window.confirm("Supprimer ce document ?")) { DocumentRepository.delete(id); setTick(t => t + 1); } }
  function saveBio() {
    const updated = new User({ ...user, bio });
    UserRepository.update(updated); UserRepository.setSession(updated); setEditBio(false);
  }

  return (
    <div className="page">
      <div className="prof-header">
        <Av user={user} size="xl" />
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="prof-name">{user.nom}</div>
            {user.isAdmin() && <span className="badge badge-admin">⚙️ Admin</span>}
          </div>
          <div className="prof-detail">{user.etablissement} · {user.filiere} · {user.niveau}</div>
          <div className="prof-detail">📧 {user.email}{user.telephone ? ` · 📞 ${user.telephone}` : ""}</div>
          {!editBio ? (
            <div style={{ marginTop: 7, fontSize: 13, color: "var(--text2)", display: "flex", alignItems: "center", gap: 8 }}>
              <span>{user.bio || <em style={{ color: "var(--text3)" }}>Ajoutez une bio...</em>}</span>
              {!user.isAdmin() && <button className="btn btn-ghost btn-xs" onClick={() => setEditBio(true)}>✏ Modifier</button>}
            </div>
          ) : (
            <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
              <input className="fi" value={bio} onChange={e => setBio(e.target.value)} placeholder="Décrivez-vous..." style={{ flex: 1 }} />
              <button className="btn btn-primary btn-sm" onClick={saveBio}>Sauvegarder</button>
              <button className="btn btn-outline btn-sm" onClick={() => setEditBio(false)}>Annuler</button>
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {!user.isAdmin() && <button className="btn btn-primary" onClick={() => setShowAdd(true)}>+ Partager</button>}
          <button className="btn btn-danger" onClick={logout}>Déconnexion</button>
        </div>
      </div>

      {!user.isAdmin() && (
        <>
          <div className="stats-row" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
            <div className="stat-box"><div className="stat-n">{myDocs.length}</div><div className="stat-l">Documents partagés</div></div>
            <div className="stat-box"><div className="stat-n">{myDocs.reduce((s, d) => s + d.votes.up, 0)}</div><div className="stat-l">Upvotes reçus</div></div>
            <div className="stat-box"><div className="stat-n">{myDocs.reduce((s, d) => s + d.commentaires.length, 0)}</div><div className="stat-l">Commentaires</div></div>
          </div>
          <div className="section-title">Mes documents partagés</div>
          {myDocs.length === 0
            ? <div className="empty"><div className="empty-icon">📤</div><div className="empty-text">Vous n'avez encore rien partagé. Aidez vos camarades !</div></div>
            : <div className="card-grid">{myDocs.map(d => <DocCard key={d.id + tick} doc={d} onOpen={setSelected} onVote={vote} canDelete onDelete={del} />)}</div>
          }
        </>
      )}

      {selected && <DocDetailModal docId={selected.id} onClose={() => { setSelected(null); setTick(t => t + 1); }} onVote={vote} />}
      {showAdd && <AddDocModal onClose={() => setShowAdd(false)} onDone={() => setTick(t => t + 1)} />}
    </div>
  );
}

// ── ADMIN PANEL ──
function AdminPage({ setPage }) {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState("users");
  const [tick, setTick] = useState(0);
  const [credForm, setCredForm] = useState({ email: "", password: "", newPass: "" });
  const [credMsg, setCredMsg] = useState("");

  if (!user || !user.isAdmin()) return (
    <div className="page"><div className="empty"><div className="empty-icon">🔒</div><div className="empty-text">Accès réservé aux administrateurs.</div></div></div>
  );

  const allUsers = UserRepository.getAll().filter(u => !u.isAdmin());
  const allDocs = DocumentRepository.getAll();

  function delUser(id) {
    if (!window.confirm("Supprimer cet utilisateur et tous ses documents ?")) return;
    DocumentRepository.save(DocumentRepository.getAll().filter(d => d.auteurId !== id));
    UserRepository.delete(id); setTick(t => t + 1);
  }
  function delDoc(id) {
    if (!window.confirm("Supprimer ce document ?")) return;
    DocumentRepository.delete(id); setTick(t => t + 1);
  }

  function saveCredentials() {
    setCredMsg("");
    if (!credForm.email || !credForm.password || !credForm.newPass) { setCredMsg("Tous les champs sont requis."); return; }
    if (credForm.password !== user.password) { setCredMsg("Mot de passe actuel incorrect."); return; }
    if (credForm.newPass.length < 6) { setCredMsg("Le nouveau mot de passe doit faire au moins 6 caractères."); return; }
    const updated = new User({ ...user, email: credForm.email, password: credForm.newPass });
    UserRepository.update(updated); UserRepository.setSession(updated);
    setCredMsg("✅ Identifiants mis à jour avec succès !");
    setCredForm({ email: "", password: "", newPass: "" });
  }

  return (
    <div className="page">
      <div className="ph-row ph">
        <div>
          <div className="ph-title">⚙️ Administration</div>
          <div className="ph-sub">Gestion de la plateforme E-Campus Collab</div>
        </div>
        <button className="btn btn-danger btn-sm" onClick={() => { logout(); }}>Déconnexion</button>
      </div>

      <div className="stats-row">
        <div className="stat-box"><div className="stat-n">{allUsers.length}</div><div className="stat-l">Étudiants inscrits</div></div>
        <div className="stat-box"><div className="stat-n">{allDocs.length}</div><div className="stat-l">Documents</div></div>
        <div className="stat-box"><div className="stat-n">{allDocs.filter(d => d.hasCorrection).length}</div><div className="stat-l">Avec corrigés</div></div>
        <div className="stat-box"><div className="stat-n">{allDocs.filter(d => d.categorie === "Épreuve").length}</div><div className="stat-l">Épreuves</div></div>
      </div>

      <div className="admin-panel-tabs">
        {["users", "docs", "credentials"].map(t => (
          <button key={t} className={`ap-tab ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>
            {t === "users" ? "👥 Étudiants" : t === "docs" ? "📚 Documents" : "🔑 Mes identifiants"}
          </button>
        ))}
      </div>

      {tab === "users" && (
        allUsers.length === 0
          ? <div className="empty"><div className="empty-icon">👥</div><div className="empty-text">Aucun étudiant inscrit pour l'instant.</div></div>
          : <table className="admin-table">
              <thead><tr><th>Nom</th><th>Email</th><th>Établissement</th><th>Niveau</th><th>Inscription</th><th>Action</th></tr></thead>
              <tbody>
                {allUsers.map(u => (
                  <tr key={u.id}>
                    <td><div style={{ display: "flex", alignItems: "center", gap: 9 }}><Av user={u} size="sm" /><strong style={{ fontFamily: "var(--font-head)" }}>{u.nom}</strong></div></td>
                    <td style={{ color: "var(--text3)" }}>{u.email}</td>
                    <td>{u.etablissement}</td>
                    <td><span className="badge badge-gray" style={{ fontSize: 10.5 }}>{u.niveau}</span></td>
                    <td style={{ color: "var(--text3)", fontSize: 12 }}>{fmt(u.dateInscription)}</td>
                    <td><button className="btn btn-danger btn-xs" onClick={() => delUser(u.id)}>🗑 Supprimer</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
      )}

      {tab === "docs" && (
        allDocs.length === 0
          ? <div className="empty"><div className="empty-icon">📭</div><div className="empty-text">Aucun document pour l'instant.</div></div>
          : <table className="admin-table">
              <thead><tr><th>Titre</th><th>Catégorie</th><th>Auteur</th><th>Niveau</th><th>Date</th><th>Action</th></tr></thead>
              <tbody>
                {allDocs.map(d => (
                  <tr key={d.id}>
                    <td><strong style={{ fontFamily: "var(--font-head)", fontSize: 13 }}>{d.titre}</strong></td>
                    <td><Bdg type={d.categorie} /></td>
                    <td style={{ color: "var(--text3)" }}>{d.auteurNom}</td>
                    <td><span className="badge badge-gray" style={{ fontSize: 10.5 }}>{d.niveau}</span></td>
                    <td style={{ color: "var(--text3)", fontSize: 12 }}>{fmt(d.date)}</td>
                    <td><button className="btn btn-danger btn-xs" onClick={() => delDoc(d.id)}>🗑 Supprimer</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
      )}

      {tab === "credentials" && (
        <div className="admin-cred-box">
          <div style={{ fontFamily: "var(--font-head)", fontSize: 16, fontWeight: 700, marginBottom: 6 }}>🔑 Modifier mes identifiants</div>
          <div style={{ fontSize: 13, color: "var(--text2)", marginBottom: 20 }}>Vous pouvez changer votre email et mot de passe administrateur à tout moment.</div>
          {credMsg && <div className={`alert ${credMsg.startsWith("✅") ? "alert-success" : "alert-error"}`}>{credMsg}</div>}
          <div className="fg"><label className="fl">Nouvel email admin</label><input className="fi" type="email" placeholder={user.email} value={credForm.email} onChange={e => setCredForm(f => ({ ...f, email: e.target.value }))} /></div>
          <div className="fg"><label className="fl">Mot de passe actuel *</label><input className="fi" type="password" placeholder="••••••••" value={credForm.password} onChange={e => setCredForm(f => ({ ...f, password: e.target.value }))} /></div>
          <div className="fg"><label className="fl">Nouveau mot de passe *</label><input className="fi" type="password" placeholder="Min. 6 caractères" value={credForm.newPass} onChange={e => setCredForm(f => ({ ...f, newPass: e.target.value }))} /></div>
          <button className="btn btn-admin" onClick={saveCredentials} style={{ width: "100%", marginTop: 4 }}>Sauvegarder les identifiants</button>
          <div style={{ marginTop: 16, padding: "12px 14px", background: "var(--bg3)", borderRadius: 9, border: "1px solid var(--border)" }}>
            <div style={{ fontSize: 11.5, color: "var(--text3)", lineHeight: 1.6 }}>
              <strong style={{ color: "var(--text2)" }}>Identifiants par défaut :</strong><br />
              Email : <code style={{ background: "var(--bg2)", padding: "1px 5px", borderRadius: 4 }}>admin@ecampus.cm</code><br />
              Mot de passe : <code style={{ background: "var(--bg2)", padding: "1px 5px", borderRadius: 4 }}>Admin@2025!</code>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── AUTH ──
function AuthPage({ setPage }) {
  const { login } = useAuth();
  const [tab, setTab] = useState("login");
  const [form, setForm] = useState({ nom: "", email: "", password: "", telephone: "", etablissement: "", filiere: "", niveau: "", annee: "2024-2025", bio: "", filiereCustom: "" });
  const [err, setErr] = useState("");

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }
  const filieres = getFilieres(form.etablissement, form.niveau);

  function doLogin() {
    setErr("");
    const u = UserRepository.findByEmail(form.email);
    if (!u || u.password !== form.password) { setErr("Email ou mot de passe incorrect."); return; }
    login(u);
    setPage(u.isAdmin() ? "admin" : "home");
  }

  function doRegister() {
    setErr("");
    if (!form.nom || !form.email || !form.password || !form.telephone || !form.etablissement || !form.niveau || !form.filiere) {
      setErr("Tous les champs obligatoires (*) doivent être remplis."); return;
    }
    if (form.password.length < 6) { setErr("Le mot de passe doit contenir au moins 6 caractères."); return; }
    try {
      const filiere = form.filiere === "__autre" ? (form.filiereCustom || "Autre") : form.filiere;
      const u = UserRepository.create({ ...form, filiere });
      login(u); setPage("home");
    } catch (e) { setErr(e.message); }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-left">
        <div className="auth-card">
          <div className="auth-logo">E-Campus <span>Collab</span></div>
          <div className="auth-tagline">La plateforme de partage de cours et d'épreuves pour les étudiants de l'enseignement supérieur.</div>
          <div className="auth-tabs">
            <button className={`auth-tab ${tab === "login" ? "active" : ""}`} onClick={() => { setTab("login"); setErr(""); }}>Connexion</button>
            <button className={`auth-tab ${tab === "register" ? "active" : ""}`} onClick={() => { setTab("register"); setErr(""); }}>Inscription</button>
          </div>
          {err && <div className="alert alert-error">{err}</div>}

          {tab === "login" ? (
            <>
              <div className="fg"><label className="fl">Email *</label><input className="fi" type="email" placeholder="votre@email.com" value={form.email} onChange={e => set("email", e.target.value)} /></div>
              <div className="fg"><label className="fl">Mot de passe *</label><input className="fi" type="password" placeholder="••••••••" value={form.password} onChange={e => set("password", e.target.value)} onKeyDown={e => e.key === "Enter" && doLogin()} /></div>
              <button className="btn btn-primary" style={{ width: "100%", padding: "12px" }} onClick={doLogin}>Se connecter</button>
            </>
          ) : (
            <>
              <div className="form-row">
                <div className="fg"><label className="fl">Nom complet *</label><input className="fi" placeholder="Jean Dupont" value={form.nom} onChange={e => set("nom", e.target.value)} /></div>
                <div className="fg"><label className="fl">Téléphone *</label><input className="fi" placeholder="+237 6XX XXX XXX" value={form.telephone} onChange={e => set("telephone", e.target.value)} /></div>
              </div>
              <div className="fg"><label className="fl">Email *</label><input className="fi" type="email" placeholder="votre@email.com" value={form.email} onChange={e => set("email", e.target.value)} /></div>
              <div className="fg"><label className="fl">Mot de passe * (min. 6 caractères)</label><input className="fi" type="password" placeholder="••••••••" value={form.password} onChange={e => set("password", e.target.value)} /></div>
              <div className="form-row">
                <div className="fg">
                  <label className="fl">Établissement *</label>
                  <select className="fi" value={form.etablissement} onChange={e => { set("etablissement", e.target.value); set("filiere", ""); }}>
                    <option value="">-- Choisir --</option>
                    {ETABLISSEMENTS.map(e => <option key={e}>{e}</option>)}
                  </select>
                </div>
                <div className="fg">
                  <label className="fl">Niveau *</label>
                  <select className="fi" value={form.niveau} onChange={e => { set("niveau", e.target.value); set("filiere", ""); }}>
                    <option value="">-- Choisir --</option>
                    {NIVEAUX.map(n => <option key={n}>{n}</option>)}
                  </select>
                </div>
              </div>
              <div className="fg">
                <label className="fl">Filière *</label>
                <select className="fi" value={form.filiere} onChange={e => set("filiere", e.target.value)} disabled={!filieres.length}>
                  <option value="">-- Choisissez d'abord l'établissement et le niveau --</option>
                  {filieres.map(f => <option key={f}>{f}</option>)}
                  <option value="__autre">Autre filière</option>
                </select>
              </div>
              {form.filiere === "__autre" && (
                <div className="fg"><label className="fl">Précisez votre filière *</label><input className="fi" placeholder="Ex: Génie Civil..." value={form.filiereCustom} onChange={e => set("filiereCustom", e.target.value)} /></div>
              )}
              <div className="fg">
                <label className="fl">Année académique</label>
                <select className="fi" value={form.annee} onChange={e => set("annee", e.target.value)}>
                  {ANNEES_ACAD.map(a => <option key={a}>{a}</option>)}
                </select>
              </div>
              <div className="fg"><label className="fl">Bio (optionnel)</label><input className="fi" placeholder="Décrivez-vous en quelques mots..." value={form.bio} onChange={e => set("bio", e.target.value)} /></div>
              <button className="btn btn-primary" style={{ width: "100%", padding: "12px" }} onClick={doRegister}>Créer mon compte</button>
            </>
          )}
          <button className="btn btn-ghost" style={{ width: "100%", marginTop: 10 }} onClick={() => setPage("home")}>← Retour à l'accueil</button>
        </div>
      </div>
      <div className="auth-right">
        <div style={{ fontSize: 42, marginBottom: 4 }}>🎓</div>
        <div style={{ fontFamily: "var(--font-head)", fontSize: 21, fontWeight: 800, color: "var(--text)", textAlign: "center", marginBottom: 20, letterSpacing: "-0.5px" }}>Pourquoi rejoindre ?</div>
        {[
          { icon: "📚", title: "Cours & Épreuves", desc: "Accédez aux notes de cours et épreuves des années précédentes." },
          { icon: "✅", title: "Corrigés inclus", desc: "Des corrigés détaillés pour mieux comprendre les attentes." },
          { icon: "👥", title: "Réseau étudiant", desc: "Contactez vos aînés et camarades directement." },
        ].map(f => (
          <div key={f.title} className="auth-feature">
            <div className="auth-feature-icon">{f.icon}</div>
            <div><div className="auth-feature-title">{f.title}</div><div className="auth-feature-desc">{f.desc}</div></div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── SIDEBAR ──
function Sidebar({ page, setPage }) {
  const { user } = useAuth();
  const { dark, toggle } = useTheme();
  const unread = user ? MessageRepository.unreadCount(user.id) : 0;

  const navStudent = [
    { id: "home", icon: "🏠", label: "Accueil" },
    { id: "explorer", icon: "📚", label: "Documents" },
    { id: "annuaire", icon: "👥", label: "Annuaire" },
    { id: "messages", icon: "💬", label: "Messages", badge: unread },
    { id: "dashboard", icon: "👤", label: "Mon espace" },
  ];
  const navAdmin = [
    { id: "admin", icon: "⚙️", label: "Administration" },
    { id: "explorer", icon: "📚", label: "Documents" },
  ];
  const nav = user?.isAdmin() ? navAdmin : navStudent;

  return (
    <aside className="sidebar">
      <div className="sb-brand">
        <div className="sb-logo">
          <div className="sb-logo-mark">🎓</div>
          <div className="sb-brand-name">E-Campus Collab</div>
        </div>
        <div className="sb-brand-sub">Enseignement Supérieur</div>
      </div>
      <nav className="sb-nav">
        <div className="sb-section">Navigation</div>
        {nav.map(item => (
          <button key={item.id} className={`nav-btn ${page === item.id ? "active" : ""}`} onClick={() => setPage(item.id)}>
            <span className="icon">{item.icon}</span>
            {item.label}
            {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
          </button>
        ))}
      </nav>
      <div className="sb-footer">
        {user ? (
          <div className="user-chip" onClick={() => setPage(user.isAdmin() ? "admin" : "dashboard")}>
            <Av user={user} size="sm" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="user-chip-name">{user.nom}</div>
              <div className="user-chip-detail">{user.isAdmin() ? "Administrateur" : user.niveau}</div>
            </div>
          </div>
        ) : (
          <button className="btn btn-primary" style={{ width: "100%", marginBottom: 10 }} onClick={() => setPage("login")}>Se connecter</button>
        )}
        <button className="theme-toggle" onClick={toggle}>
          <span>{dark ? "Mode sombre" : "Mode clair"}</span>
          <span>{dark ? "🌙" : "☀️"}</span>
        </button>
      </div>
    </aside>
  );
}

// ============================================================
// ─────────── A P P   R O O T ──────────────────────────────
// ============================================================

export default function App() {
  // Init admin account on first load
  useEffect(() => { UserRepository.initAdmin(); }, []);

  const [dark, setDark] = useState(() => StorageService.get("ecv2_theme", false));
  const [user, setUser] = useState(() => UserRepository.getSession());
  const [page, setPage] = useState("home");

  const login = useCallback(u => { setUser(u); UserRepository.setSession(u); }, []);
  const logout = useCallback(() => { setUser(null); UserRepository.clearSession(); setPage("home"); }, []);
  const toggle = useCallback(() => setDark(d => { const nd = !d; StorageService.set("ecv2_theme", nd); return nd; }), []);

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      <ThemeContext.Provider value={{ dark, toggle }}>
        <style>{CSS}</style>
        <div className={dark ? "dark" : ""} style={{ background: "var(--bg)", minHeight: "100vh" }}>
          {page === "login" ? (
            <AuthPage setPage={setPage} />
          ) : (
            <div className="shell">
              <Sidebar page={page} setPage={setPage} />
              <div className="content">
                {page === "home" && <HomePage setPage={setPage} />}
                {page === "explorer" && <ExplorerPage />}
                {page === "annuaire" && <AnnuairePage />}
                {page === "messages" && <MessagesPage />}
                {page === "dashboard" && <DashboardPage setPage={setPage} />}
                {page === "admin" && <AdminPage setPage={setPage} />}
              </div>
            </div>
          )}
        </div>
      </ThemeContext.Provider>
    </AuthContext.Provider>
  );
}
