import './style.css';
import QRCode from 'qrcode';
import { supabase, supabaseConfigured, PHOTO_BUCKET } from './supabase.js';

const app = document.querySelector('#app');
const state = {
  session: null,
  profile: null,
  activeTab: 'demandes',
  demands: [],
  members: [],
  busy: false
};

const esc = (value = '') => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const initials = (nom = '', prenoms = '') =>
  `${(prenoms.trim()[0] || '')}${(nom.trim()[0] || '')}`.toUpperCase() || 'A';

function flash(message, type = 'info') {
  const el = document.querySelector('#toast');
  if (!el) return;
  el.textContent = message;
  el.className = `toast show ${type}`;
  window.clearTimeout(flash.timer);
  flash.timer = window.setTimeout(() => el.className = 'toast', 4800);
}

function brand() {
  return `
    <div class="brand">
      <div class="brand-mark" aria-hidden="true"><span>A</span><i></i></div>
      <div><strong>AEESTI</strong><small>ESPACE MEMBRES</small></div>
    </div>`;
}

function renderPublic() {
  app.innerHTML = `
    <header class="topbar">${brand()}<button class="link-button" id="admin-open">Espace administrateur</button></header>
    <main class="public-layout">
      <section class="hero">
        <span class="eyebrow">ASSOCIATION DES ÉLÈVES, ÉTUDIANTS ET SYMPATHISANTS DE TIMOROKAHA</span>
        <h1>Ensemble, faisons grandir <em>notre communauté.</em></h1>
        <p>Soumettez votre demande d'inscription au registre des membres de l'AEESTI. Après vérification par l'administration, votre adhésion pourra être validée.</p>
        <div class="hero-note"><span class="dot"></span> Les demandes sont examinées par l'équipe administrative.</div>
        <div class="hero-slogan">L'entente pour l'excellence,<br/>l'excellence pour le développement.</div>
      </section>
      <section class="form-card">
        <div class="section-kicker">INSCRIPTION</div>
        <h2>Rejoindre le registre</h2>
        <p class="muted">Remplissez les informations ci-dessous avec attention.</p>
        <form id="registration-form" class="stack-form">
          <label>Nom <span>*</span><input name="nom" maxlength="100" required autocomplete="family-name" placeholder="Votre nom"/></label>
          <label>Prénoms <span>*</span><input name="prenoms" maxlength="150" required autocomplete="given-name" placeholder="Vos prénoms"/></label>
          <label>Identifiant / numéro de membre <span>*</span><input name="identifiant" maxlength="60" required placeholder="Ex. AEESTI-2026-001"/></label>
          <label>Photo d'identité <span>*</span><input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required/><small>Formats acceptés : JPG, PNG ou WEBP — 5 Mo maximum.</small></label>
          <div id="photo-preview" class="photo-preview hidden"></div>
          <button class="primary-button" type="submit" id="submit-registration">Envoyer ma demande <span>→</span></button>
          <p class="fine-print">En envoyant ce formulaire, vous autorisez l'AEESTI à utiliser ces informations pour la gestion de son registre des membres.</p>
        </form>
      </section>
    </main>
    <footer class="footer"><span>© ${new Date().getFullYear()} AEESTI</span><span>Portail de gestion des membres</span></footer>
    <div id="toast" class="toast" role="status"></div>`;
  document.querySelector('#admin-open').addEventListener('click', renderLogin);
  const photoInput = document.querySelector('input[name="photo"]');
  photoInput.addEventListener('change', () => {
    const file = photoInput.files?.[0];
    const preview = document.querySelector('#photo-preview');
    if (!file) { preview.classList.add('hidden'); return; }
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      photoInput.value = '';
      preview.classList.add('hidden');
      flash('Choisissez une image JPG, PNG ou WEBP de 5 Mo maximum.', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    preview.innerHTML = `<img src="${url}" alt="Aperçu de la photo"/><span>${esc(file.name)}</span>`;
    preview.classList.remove('hidden');
  });
  document.querySelector('#registration-form').addEventListener('submit', submitRegistration);
}

function renderLogin() {
  app.innerHTML = `
    <header class="topbar">${brand()}<button class="link-button" id="back-public">← Retour au formulaire</button></header>
    <main class="login-wrap">
      <section class="form-card login-card">
        <div class="section-kicker">ACCÈS SÉCURISÉ</div>
        <h2>Administration</h2>
        <p class="muted">Connectez-vous avec le compte administrateur qui vous a été attribué.</p>
        <form id="login-form" class="stack-form">
          <label>Adresse e-mail<input name="email" type="email" autocomplete="username" required placeholder="admin@aeesti.org"/></label>
          <label>Mot de passe<input name="password" type="password" autocomplete="current-password" required placeholder="Votre mot de passe"/></label>
          <button class="primary-button" type="submit">Se connecter <span>→</span></button>
        </form>
      </section>
    </main>
    <div id="toast" class="toast" role="status"></div>`;
  document.querySelector('#back-public').addEventListener('click', renderPublic);
  document.querySelector('#login-form').addEventListener('submit', login);
}

async function submitRegistration(event) {
  event.preventDefault();
  if (!supabaseConfigured) return flash('La connexion Supabase doit être configurée dans le fichier .env.', 'error');
  const form = event.currentTarget;
  const button = document.querySelector('#submit-registration');
  const data = new FormData(form);
  const nom = String(data.get('nom') || '').trim();
  const prenoms = String(data.get('prenoms') || '').trim();
  const identifiant = String(data.get('identifiant') || '').trim();
  const photo = data.get('photo');

  if (!nom || !prenoms || !identifiant || !(photo instanceof File) || !photo.size) {
    return flash('Tous les champs sont obligatoires.', 'error');
  }
  if (!['image/jpeg','image/png','image/webp'].includes(photo.type) || photo.size > 5 * 1024 * 1024) {
    return flash('La photo doit être au format JPG, PNG ou WEBP et ne pas dépasser 5 Mo.', 'error');
  }

  button.disabled = true;
  button.textContent = 'Envoi en cours…';
  try {
    const ext = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[photo.type];
    const path = `demandes/${crypto.randomUUID()}.${ext}`;
    const upload = await supabase.storage.from(PHOTO_BUCKET).upload(path, photo, {
      contentType: photo.type, upsert: false
    });
    if (upload.error) throw upload.error;

    const insert = await supabase.from('demandes_inscription').insert({
      nom, prenoms, identifiant, photo_path: path, statut: 'en_attente'
    });
    if (insert.error) {
      await supabase.storage.from(PHOTO_BUCKET).remove([path]);
      throw insert.error;
    }
    form.reset();
    document.querySelector('#photo-preview')?.classList.add('hidden');
    flash('Votre demande a été envoyée. Elle sera examinée par l’administration.', 'success');
  } catch (error) {
    console.error(error);
    flash(error.message?.includes('duplicate') || error.code === '23505'
      ? 'Cet identifiant existe déjà. Vérifiez votre numéro.'
      : `Échec de l’envoi : ${error.message || 'erreur inconnue'}`, 'error');
  } finally {
    button.disabled = false;
    button.innerHTML = 'Envoyer ma demande <span>→</span>';
  }
}

async function login(event) {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button');
  const data = new FormData(event.currentTarget);
  button.disabled = true;
  button.textContent = 'Connexion…';
  try {
    const { data: result, error } = await supabase.auth.signInWithPassword({
      email: data.get('email'), password: data.get('password')
    });
    if (error) throw error;
    state.session = result.session;
    await loadAdmin();
  } catch (error) {
    flash(error.message || 'Connexion impossible.', 'error');
  } finally {
    button.disabled = false;
    button.innerHTML = 'Se connecter <span>→</span>';
  }
}

async function loadAdmin() {
  const { data: profile, error: profileError } = await supabase
    .from('profils').select('role').eq('user_id', state.session.user.id).maybeSingle();
  if (profileError) throw profileError;
  if (profile?.role !== 'administrateur') {
    await supabase.auth.signOut();
    state.session = null;
    renderLogin();
    return flash('Ce compte ne possède pas le rôle administrateur.', 'error');
  }
  state.profile = profile;
  await Promise.all([loadDemands(), loadMembers()]);
  renderAdmin();
}

async function loadDemands() {
  const { data, error } = await supabase.from('demandes_inscription')
    .select('*').order('created_at', { ascending: false });
  if (error) throw error;
  state.demands = data || [];
}

async function loadMembers() {
  const { data, error } = await supabase.from('membres')
    .select('*').order('created_at', { ascending: false });
  if (error) throw error;
  state.members = data || [];
}

async function signedPhoto(path) {
  if (!path) return '';
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, 900);
  if (error) return '';
  return data.signedUrl;
}

function adminShell(content) {
  const pending = state.demands.filter(d => d.statut === 'en_attente').length;
  app.innerHTML = `
    <div class="admin-shell">
      <aside class="sidebar">
        ${brand()}
        <div class="side-label">GESTION</div>
        <button class="nav-item ${state.activeTab==='demandes'?'active':''}" data-tab="demandes"><span>▤</span> Demandes <b>${pending}</b></button>
        <button class="nav-item ${state.activeTab==='membres'?'active':''}" data-tab="membres"><span>♙</span> Membres <b>${state.members.length}</b></button>
        <div class="side-bottom"><div class="admin-chip"><div class="avatar">${initials('AE','Admin')}</div><div><strong>Administrateur</strong><small>${esc(state.session.user.email)}</small></div></div><button id="logout" class="logout">Déconnexion ↗</button></div>
      </aside>
      <main class="admin-main">
        <header class="admin-header"><div><span class="section-kicker">AEESTI / ADMINISTRATION</span><h1>${state.activeTab==='demandes'?'Demandes d’inscription':'Registre des membres'}</h1></div><button id="refresh" class="outline-button">↻ Actualiser</button></header>
        ${content}
      </main>
    </div>
    <div id="toast" class="toast" role="status"></div>`;
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', async () => {
    state.activeTab = b.dataset.tab;
    await Promise.all([loadDemands(), loadMembers()]);
    renderAdmin();
  }));
  document.querySelector('#refresh').addEventListener('click', async () => {
    try { await Promise.all([loadDemands(), loadMembers()]); renderAdmin(); flash('Données actualisées.', 'success'); }
    catch(e) { flash(e.message, 'error'); }
  });
  document.querySelector('#logout').addEventListener('click', async () => {
    await supabase.auth.signOut();
    state.session = null; state.profile = null; renderPublic();
  });
}

async function renderAdmin() {
  if (state.activeTab === 'demandes') {
    const rows = await Promise.all(state.demands.map(async d => ({
      ...d, photoUrl: await signedPhoto(d.photo_path)
    })));
    const pending = rows.filter(d => d.statut === 'en_attente');
    const history = rows.filter(d => d.statut !== 'en_attente');
    adminShell(`
      <div class="stats-grid">
        <div class="stat-card"><span>À examiner</span><strong>${pending.length}</strong><small>Demandes en attente</small></div>
        <div class="stat-card"><span>Membres inscrits</span><strong>${state.members.length}</strong><small>Dans le registre</small></div>
        <div class="stat-card"><span>Demandes traitées</span><strong>${history.length}</strong><small>Validées ou rejetées</small></div>
      </div>
      <section class="data-panel"><div class="panel-heading"><div><h2>À examiner</h2><p>Vérifiez les informations avant de prendre une décision.</p></div><span class="count-pill">${pending.length} en attente</span></div>
      ${pending.length ? `<div class="table-wrap"><table><thead><tr><th>Identité</th><th>Identifiant</th><th>Date</th><th>Actions</th></tr></thead><tbody>${pending.map(d => demandRow(d)).join('')}</tbody></table></div>` : `<div class="empty-state"><span>✓</span><strong>Aucune demande en attente</strong><p>Les nouvelles demandes apparaîtront ici.</p></div>`}</section>
      <section class="data-panel"><div class="panel-heading"><div><h2>Historique</h2><p>Demandes déjà traitées.</p></div></div>
      ${history.length ? `<div class="table-wrap"><table><thead><tr><th>Identité</th><th>Identifiant</th><th>Statut</th><th>Date</th></tr></thead><tbody>${history.map(d => `<tr><td><div class="person-cell">${photo(d)}<div><strong>${esc(d.prenoms)} ${esc(d.nom)}</strong><small>${esc(d.motif_rejet || '')}</small></div></div></td><td>${esc(d.identifiant)}</td><td><span class="status ${d.statut}">${d.statut==='validee'?'Validée':'Rejetée'}</span></td><td>${formatDate(d.traite_le || d.created_at)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty-state compact">Aucun historique pour le moment.</div>`}</section>`);
    document.querySelectorAll('[data-approve]').forEach(b => b.addEventListener('click', () => decide(b.dataset.approve, 'validee')));
    document.querySelectorAll('[data-reject]').forEach(b => b.addEventListener('click', () => decide(b.dataset.reject, 'rejetee')));
    document.querySelectorAll('[data-photo]').forEach(b => b.addEventListener('click', () => openPhoto(b.dataset.photo)));
  } else {
    const rows = await Promise.all(state.members.map(async m => ({...m, photoUrl: await signedPhoto(m.photo_path)})));
    adminShell(`
      <div class="stats-grid"><div class="stat-card"><span>Total membres</span><strong>${rows.length}</strong><small>Registre AEESTI</small></div><div class="stat-card"><span>Membres actifs</span><strong>${rows.filter(m=>m.actif).length}</strong><small>Adhésions actives</small></div><div class="stat-card"><span>Cartes</span><strong>—</strong><small>Impression à la demande</small></div></div>
      <section class="data-panel"><div class="panel-heading"><div><h2>Liste des membres</h2><p>Prévisualisez et imprimez une carte individuelle.</p></div><input id="member-search" class="search-input" placeholder="Rechercher un membre…"/></div>
      ${rows.length ? `<div class="member-grid" id="member-grid">${rows.map(m => `<article class="member-card-mini" data-search="${esc((m.nom+' '+m.prenoms+' '+m.identifiant).toLowerCase())}">${photo(m)}<div class="member-mini-info"><strong>${esc(m.prenoms)} ${esc(m.nom)}</strong><small>${esc(m.identifiant)}</small></div><button class="small-button" data-card="${m.id}">Carte ↗</button></article>`).join('')}</div>` : `<div class="empty-state"><span>♙</span><strong>Aucun membre validé</strong><p>Les inscriptions validées apparaîtront ici.</p></div>`}</section>`);
    document.querySelector('#member-search')?.addEventListener('input', e => {
      const q = e.target.value.toLowerCase();
      document.querySelectorAll('.member-card-mini').forEach(el => el.classList.toggle('hidden', !el.dataset.search.includes(q)));
    });
    document.querySelectorAll('[data-card]').forEach(b => b.addEventListener('click', () => printMemberCard(b.dataset.card)));
    document.querySelectorAll('[data-photo]').forEach(b => b.addEventListener('click', () => openPhoto(b.dataset.photo)));
  }
}

function photo(item) {
  return item.photoUrl
    ? `<button class="photo-button" data-photo="${esc(item.photoUrl)}"><img src="${esc(item.photoUrl)}" alt="Photo de ${esc(item.prenoms)}"/></button>`
    : `<div class="avatar">${initials(item.nom,item.prenoms)}</div>`;
}

function demandRow(d) {
  return `<tr><td><div class="person-cell">${photo(d)}<div><strong>${esc(d.prenoms)} ${esc(d.nom)}</strong><small>Demande d’adhésion</small></div></div></td><td><code>${esc(d.identifiant)}</code></td><td>${formatDate(d.created_at)}</td><td><div class="action-group"><button class="small-button approve" data-approve="${d.id}">Valider</button><button class="small-button reject" data-reject="${d.id}">Rejeter</button></div></td></tr>`;
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('fr-FR', {dateStyle:'medium'}).format(new Date(value));
}

async function decide(id, decision) {
  let motif = null;
  if (decision === 'rejetee') {
    motif = window.prompt('Motif du rejet (facultatif) :') || null;
    if (!window.confirm('Confirmer le rejet de cette demande ?')) return;
  } else if (!window.confirm('Confirmer la validation et l’ajout au registre des membres ?')) return;
  try {
    const { error } = await supabase.rpc('admin_traiter_demande', {
      p_demande_id: id, p_decision: decision, p_motif: motif
    });
    if (error) throw error;
    await Promise.all([loadDemands(), loadMembers()]);
    renderAdmin();
    flash(decision === 'validee' ? 'Demande validée : membre ajouté au registre.' : 'Demande rejetée.', 'success');
  } catch (error) {
    flash(`Action impossible : ${error.message}`, 'error');
  }
}

function openPhoto(url) {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `<div class="photo-modal"><button class="modal-close" aria-label="Fermer">×</button><img src="${esc(url)}" alt="Photo d’identité"/></div>`;
  modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('.modal-close')) modal.remove(); });
  document.body.append(modal);
}

async function printMemberCard(id) {
  const member = state.members.find(m => m.id === id);
  if (!member) return;
  const photoUrl = await signedPhoto(member.photo_path);
  const qrPayload = JSON.stringify({association:'AEESTI', identifiant:member.identifiant, membre:member.id});
  const qr = await QRCode.toDataURL(qrPayload, {width:180, margin:1, errorCorrectionLevel:'M'});
  const win = window.open('', '_blank', 'width=900,height=650');
  if (!win) return flash('Autorisez les fenêtres pop-up pour imprimer la carte.', 'error');
  win.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Carte membre AEESTI</title><style>
    *{box-sizing:border-box}body{font-family:Arial,sans-serif;background:#eef1f5;padding:28px;color:#10263d}
    .card{width:860px;height:510px;margin:auto;background:white;border:2px solid #063B73;border-radius:22px;overflow:hidden;position:relative}
    .head{height:112px;background:#063B73;color:white;padding:22px 30px;display:flex;align-items:center;gap:18px}
    .seal{width:64px;height:64px;border:3px solid #e6b83f;border-radius:50%;display:grid;place-items:center;font-size:30px;font-weight:900;color:#e6b83f}
    .head h1{font-size:25px;margin:0 0 5px}.head p{margin:0;font-size:11px;letter-spacing:1px}
    .stripe{height:8px;background:#e6b83f}.body{display:flex;padding:28px 30px;gap:28px}
    .portrait{width:145px;height:175px;border:3px solid #e6b83f;border-radius:9px;object-fit:cover}
    .details{flex:1}.details h2{font-size:27px;margin:4px 0 24px;text-transform:uppercase}
    .label{font-size:10px;color:#627386;letter-spacing:1.5px;margin-top:15px}.value{font-size:17px;font-weight:bold;margin-top:4px}
    .qr{width:120px;text-align:center;font-size:10px;color:#627386}.qr img{width:100px;height:100px}
    .signs{display:flex;gap:28px;margin-top:30px}.sign{flex:1;border-top:1px solid #8c9baa;padding-top:8px;font-size:10px;color:#465b70}
    .foot{position:absolute;bottom:0;left:0;right:0;background:#f2f5f8;padding:12px 30px;font-size:11px;color:#063B73;display:flex;justify-content:space-between}
    @media print{body{background:white;padding:0}.card{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body><article class="card"><header class="head"><div class="seal">A</div><div><h1>CARTE DE MEMBRE</h1><p>ASSOCIATION DES ÉLÈVES, ÉTUDIANTS ET SYMPATHISANTS DE TIMOROKAHA</p></div></header><div class="stripe"></div><section class="body"><img class="portrait" src="${photoUrl || ''}" alt="Photo membre"/><div class="details"><div class="label">NOM ET PRÉNOMS</div><h2>${esc(member.prenoms)} ${esc(member.nom)}</h2><div class="label">IDENTIFIANT MEMBRE</div><div class="value">${esc(member.identifiant)}</div><div class="signs"><div class="sign">Signature du président de l'organisation</div><div class="sign">Signature du président de l'AEESTI</div></div></div><div class="qr"><img src="${qr}" alt="QR code"/><div>Vérification du membre</div></div></section><footer class="foot"><span>L'entente pour l'excellence, l'excellence pour le développement.</span><strong>AEESTI</strong></footer></article><script>window.onload=()=>setTimeout(()=>window.print(),500)</script></body></html>`);
  win.document.close();
}

async function init() {
  if (!supabaseConfigured) {
    renderPublic();
    flash('Configuration requise : renseignez les variables Supabase dans .env.', 'error');
    return;
  }
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    state.session = data.session;
    try { await loadAdmin(); } catch (e) { console.error(e); renderLogin(); flash('Impossible de charger l’espace admin : '+e.message, 'error'); }
  } else renderPublic();
  supabase.auth.onAuthStateChange((_event, session) => {
    state.session = session;
  });
}

init();
