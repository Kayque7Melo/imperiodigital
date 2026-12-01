const app = document.querySelector('#app');
const toast = document.querySelector('#toast');
let csrf = null;
let current = null;
let dashboardData = null;
let members = [];
let linkItems = [];
let selectedLinkUser = 'all';
let selectedLinkStatus = 'all';
let selectedLinkCategory = 'all';
let selectedLinkBm = 'all';
let linkSearchQuery = '';
let showLinkArchive = false;
let rankingPeriod = 'daily';
let accessRows = [];
let accessRequests = [];
let recordsData = [];
let approvedLinksData = [];
let bmSalePrices = { 250: 0, 2000: 30000 };
let recordsPeriod = 'month';
let whatsappData = [];
let smsActivations = [];
let smsBalance = null;
let smsPollTimer = null;
let accessUserFilter = 'all';
let activityUserFilter = 'all';
let linksBalanceCents = 0;
let linksPendingCount = 0;
let valuePerLinkCents = 5000;
let notifications = [];
let unreadNotifications = 0;
let activityData = { days: [] };
let rankingData = [];
let payoutData = { payouts: [], balances: [] };
let notificationsTimer = null;
let notificationIds = new Set();
let activeView = 'overview';
let toastTimer;
const META_CREATE_PORTFOLIO_URL = 'https://business.facebook.com/business/loginpage/?login_options%5B0%5D=FB&login_options%5B1%5D=IG&login_options%5B2%5D=SSO&config_ref=biz_login_tool_flavor_mbs&create_business_portfolio_for_bm=1';

const ri = {
  grid: 'ri-dashboard-3-line', users: 'ri-group-line', link: 'ri-link', check: 'ri-check-line',
  download: 'ri-download-cloud-2-line', camera: 'ri-camera-line', settings: 'ri-settings-3-line',
  x: 'ri-close-line', spark: 'ri-sparkling-2-line', shield: 'ri-shield-check-line',
  chart: 'ri-bar-chart-2-line', bell: 'ri-notification-3-line', arrow: 'ri-arrow-right-line',
  plus: 'ri-add-line', clock: 'ri-time-line', logout: 'ri-logout-box-r-line',
  close: 'ri-close-line', eye: 'ri-eye-line', copy: 'ri-file-copy-line', book: 'ri-book-open-line', play: 'ri-play-circle-line',
  lock: 'ri-lock-2-line', wave: 'ri-pulse-line', menu: 'ri-menu-line',
  people: 'ri-group-2-line', money: 'ri-money-dollar-circle-line', wallet: 'ri-wallet-3-line',
  whatsapp: 'ri-whatsapp-line', phone: 'ri-smartphone-line',
};
const svg = (name, size = 17) => `<i class="ic ${ri[name] || ri.spark}" style="font-size:${size}px" aria-hidden="true"></i>`;
const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const dateFmt = value => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value));
function notify(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}
let notificationAudioContext = null;
async function playNotificationSound(force = false) {
  if (!force && localStorage.getItem('eq_sound_notifications') === 'false') return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    notificationAudioContext ||= new AudioContextClass();
    const context = notificationAudioContext;
    if (context.state === 'suspended') await context.resume();
    const start = context.currentTime;
    // A short, bright three-note chime at a comfortable notification level.
    [{ hz: 880, at: 0, length: .19 }, { hz: 1175, at: .14, length: .23 }, { hz: 1047, at: .34, length: .28 }].forEach(note => {
      for (const [ratio, level, type] of [[1, .24, 'sine'], [2, .055, 'triangle']]) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const when = start + note.at;
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(note.hz * ratio, when);
        gain.gain.setValueAtTime(.0001, when);
        gain.gain.linearRampToValueAtTime(level, when + .018);
        gain.gain.exponentialRampToValueAtTime(.0001, when + note.length);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(when);
        oscillator.stop(when + note.length + .015);
      }
    });
  } catch {}
}
function notificationMarkup() { return `<div class="notification-head"><strong>Notificações</strong>${unreadNotifications?'<button class="action-link" id="mark-notifications-read">Marcar como lidas</button>':''}</div>${notifications.length?notifications.slice(0,12).map(item=>`<div class="notification-row ${item.readAt?'':'unread'}"><span class="notification-dot"></span><span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.message)}</small><time>${dateFmt(item.createdAt)}</time></span></div>`).join(''):'<div class="notification-empty">Tudo em dia. As novidades da equipe aparecerão aqui.</div>'}`; }
async function refreshNotifications(playSound=true) {
  if(!current)return; try { const result=await api('/api/notifications',{headers:{'X-CSRF-Token':csrf}}); const incoming=(result.notifications||[]).filter(item=>!notificationIds.has(item.id)); if(notificationIds.size&&incoming.length&&playSound){playNotificationSound();notify(incoming[0].title)} notifications=result.notifications||[];unreadNotifications=result.unread||0;notificationIds=new Set(notifications.map(item=>item.id));const badge=document.querySelector('#notification-count');if(badge){badge.textContent=unreadNotifications>9?'9+':String(unreadNotifications);badge.hidden=!unreadNotifications}const panel=document.querySelector('#notification-panel');if(panel){panel.innerHTML=notificationMarkup();panel.querySelector('#mark-notifications-read')?.addEventListener('click',async()=>{try{await api('/api/notifications/read',{method:'POST',body:'{}'});await refreshNotifications(false)}catch(error){notify(error.message)}})} }catch{}
}
function bindNotificationActions() {
 document.querySelector('#notification-toggle')?.addEventListener('click',async()=>{const panel=document.querySelector('#notification-panel');panel?.classList.toggle('open');if(panel?.classList.contains('open'))await refreshNotifications(false)});
 document.querySelector('#mark-notifications-read')?.addEventListener('click',async()=>{try{await api('/api/notifications/read',{method:'POST',body:'{}'});await refreshNotifications(false)}catch(error){notify(error.message)}});
}
async function api(url, options = {}) {
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(csrf && options.method !== 'GET' || csrf && options.headers?.['X-CSRF-Token'] ? { 'X-CSRF-Token': csrf } : {}), ...options.headers };
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options, headers });
  let data;
  try { data = await response.json(); } catch { data = {}; }
  if (!response.ok || data.approvalRequired) {
    const fallback = response.status === 404
      ? 'A API do sistema não foi encontrada nesta implantação. Aguarde a publicação mais recente da Vercel.'
      : `O servidor não concluiu a solicitação (erro ${response.status}). Tente novamente em instantes.`;
    throw Object.assign(new Error(data.error || fallback), { status: response.status });
  }
  return data;
}
function browserDeviceKey() {
  let key = localStorage.getItem('eq_device_key');
  if (!/^[a-f0-9-]{36}$/i.test(key || '')) { key = crypto.randomUUID(); localStorage.setItem('eq_device_key', key); }
  return key;
}
async function copyTextToClipboard(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
  } catch {}
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  field.setSelectionRange(0, field.value.length);
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('Não foi possível copiar automaticamente. Selecione e copie o link manualmente.');
}
// Copia o número no formato DDD + número, sem o código do país (55).
// Ex.: +55 18 92005-1668 → "18920051668"
function phoneToCopy(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
}

function brand(mobile = false) {
  return `<div class="brand ${mobile ? 'login-brand-mobile' : ''}"><div class="brand-mark"><img src="/imperio-mark.png" alt="" aria-hidden="true"></div><div><div class="brand-title">Império Digital</div><span class="brand-sub">espaço de trabalho</span></div></div>`;
}
function renderLogin() {
  const saved = localStorage.getItem('eq_saved_login') || '';
  app.innerHTML = `<main class="login-screen">
    <section class="login-form-wrap">
      <div class="login-form-card">
        ${brand(true)}
        <div class="login-eyebrow">Acesso à equipe</div>
        <h2>Entrar na sua conta</h2>
        <p class="login-lead">Use seus dados para acessar o espaço da Império Digital.</p>
        <form id="login-form">
          <div class="field">
            <label for="username">Usuário ou e-mail</label>
            <div class="login-input-icon">${svg('users', 15)}<input id="username" name="username" autocomplete="username" placeholder="Seu usuário ou e-mail" value="${escapeHtml(saved)}" required autofocus></div>
          </div>
          <div class="field">
            <label for="password">Senha</label>
            <div class="input-wrap login-input-icon">${svg('lock', 15)}<input class="has-toggle" id="password" name="password" type="password" autocomplete="current-password" placeholder="Sua senha" required><button class="password-toggle" id="show-password" type="button">Mostrar</button></div>
          </div>
          <div class="form-row">
            <label class="check-label"><input id="remember-login" type="checkbox" ${saved ? 'checked' : ''}> Manter conectado neste aparelho</label>
          </div>
          <div class="login-error" id="login-error"></div>
          <button class="primary-btn login-submit" id="login-submit" type="submit">Entrar no espaço ${svg('arrow', 15)}</button>
        </form>
        <div class="secure-note">${svg('shield', 14)} Acesso protegido e exclusivo para convidados</div>
        <div class="login-note">As contas são disponibilizadas pela administração da equipe. Precisa de acesso? Fale com o administrador.</div>
      </div>
    </section>
    <section class="login-art">
      <div class="art-bg-grid"></div>
      <div class="art-glow"></div>
      <div class="art-content">
        <div class="art-brand-mark">${brand()}</div>
        <div class="art-visual" aria-hidden="true">
          <div class="art-orb"></div>
          <div class="art-ring r1"></div><div class="art-ring r2"></div><div class="art-ring r3"></div>
        </div>
        <div class="art-copy">
          <span class="art-kicker">Império Digital</span>
          <h1>Seu trabalho merece um espaço <span>à altura.</span></h1>
          <p>Conecte pessoas, organize a operação e transforme boas ideias em movimento — em um ambiente privado e seguro.</p>
        </div>
        <div class="art-foot"><span>© ${new Date().getFullYear()} Império Digital</span><span class="connection"><i class="live-dot"></i> Ambiente seguro</span></div>
      </div>
    </section>
  </main>`;
  document.querySelector('#show-password').addEventListener('click', event => {
    const input = document.querySelector('#password');
    input.type = input.type === 'password' ? 'text' : 'password';
    event.currentTarget.textContent = input.type === 'password' ? 'Mostrar' : 'Ocultar';
  });
  document.querySelector('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = document.querySelector('#login-submit');
    const error = document.querySelector('#login-error');
    button.disabled = true;
    button.innerHTML = 'Validando acesso…';
    error.classList.remove('show');
    try {
      const form = new FormData(event.currentTarget);
      const username = String(form.get('username')).trim();
      const remember = document.querySelector('#remember-login').checked;
      const result = await api('/api/login', { method: 'POST', body: JSON.stringify({ username, password: form.get('password'), remember, deviceKey: browserDeviceKey() }) });
      csrf = result.csrf; current = result.user; activeView = 'overview';
      if (remember) localStorage.setItem('eq_saved_login', username); else localStorage.removeItem('eq_saved_login');
      await openDashboard();
    } catch (err) {
      error.textContent = err.message;
      error.classList.add('show');
      button.disabled = false;
      button.innerHTML = `Entrar no espaço ${svg('arrow', 15)}`;
      document.querySelector('#password').value = '';
      document.querySelector('#password').focus();
    }
  });
}
function navItem(key, label, iconName, badge = '') {
  return `<button class="nav-item ${activeView === key ? 'active' : ''}" data-nav="${key}">${svg(iconName, 17)}<span>${label}</span>${badge ? `<span class="nav-badge">${badge}</span>` : ''}</button>`;
}
function pageBanner(kicker, title, text, iconName = 'spark') {
  return `<header class="page-banner"><span class="page-banner-glow" aria-hidden="true"></span><span class="page-banner-mesh" aria-hidden="true"></span><div class="page-banner-copy"><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${text}</p></div><div class="page-banner-art" aria-hidden="true"><span class="page-orb"></span><span class="page-ring"></span><span class="page-ring delay"></span><span class="page-art-icon">${svg(iconName, 26)}</span></div></header>`;
}
const METRIC_ACCENTS = {
  spark:  ['#4b9eff', '#818cf8'], check:  ['#2dd4bf', '#4b9eff'], chart:  ['#818cf8', '#a78bfa'],
  money:  ['#f9c74f', '#f6a623'], wallet: ['#2dd4bf', '#22d3ee'], people: ['#4b9eff', '#7bbcff'],
  shield: ['#7bbcff', '#818cf8'], link:   ['#4b9eff', '#2dd4bf'], clock:  ['#f9c74f', '#fbbf24'],
};
function metricCard(item, index = 0) {
  const [accent, accent2] = METRIC_ACCENTS[item.icon] || METRIC_ACCENTS.spark;
  const raw = String(item.value ?? '');
  const numeric = /^\d+$/.test(raw);
  const valueNode = numeric
    ? `<span data-count="${Number(raw)}" data-pad="${raw.length}">${raw}</span>`
    : escapeHtml(raw);
  return `<article class="metric" style="--accent:${accent};--accent2:${accent2};--i:${index}"><span class="metric-beam" aria-hidden="true"></span><div class="metric-top"><span class="metric-label">${escapeHtml(item.label)}</span><span class="metric-icon">${svg(item.icon, 15)}</span></div><div class="metric-value">${valueNode}<span class="metric-sub">${escapeHtml(item.detail)}</span></div></article>`;
}
function animateCounters(root = document) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('[data-count]').forEach(node => {
    const target = Number(node.dataset.count);
    if (!Number.isFinite(target)) return;
    const pad = Number(node.dataset.pad || 0);
    const format = value => pad ? String(value).padStart(pad, '0') : String(value);
    const duration = 900;
    const start = performance.now();
    const tick = now => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = format(Math.round(eased * target));
      if (progress < 1) requestAnimationFrame(tick); else node.textContent = format(target);
    };
    requestAnimationFrame(tick);
  });
}
const LINK_MILESTONES = [1000, 5000, 10000, 20000, 50000, 100000, 250000, 1000000];
function milestoneLabel(value) {
  if (value >= 1000000) return `${value / 1000000}M`;
  if (value >= 1000) return `${value / 1000}k`;
  return String(value);
}
function linkGoalMarkup(isAdmin) {
  const total = Math.max(0, Number(dashboardData?.totalLinksCount) || 0);
  const topMilestone = LINK_MILESTONES[LINK_MILESTONES.length - 1];
  const maxed = total >= topMilestone;
  const nextMilestone = LINK_MILESTONES.find(value => value > total) || topMilestone;
  const prevMilestone = [...LINK_MILESTONES].reverse().find(value => value <= total) || 0;
  const segment = nextMilestone - prevMilestone;
  const pct = maxed ? 100 : Math.min(100, Math.round(((total - prevMilestone) / (segment || 1)) * 100));
  const remaining = maxed ? 0 : nextMilestone - total;
  const level = LINK_MILESTONES.filter(value => value <= total).length;
  const scope = isAdmin ? 'enviadas pela equipe' : 'enviadas por você';
  const subtitle = maxed
    ? 'Meta máxima alcançada. Continue nesse ritmo!'
    : `Faltam ${remaining.toLocaleString('pt-BR')} ${remaining === 1 ? 'BM' : 'BMs'} para alcançar a meta de ${milestoneLabel(nextMilestone)}.`;
  const nodes = LINK_MILESTONES.map(value => {
    const state = value <= total ? 'done' : value === nextMilestone ? 'next' : '';
    return `<span class="goal-node ${state}"><i></i><b>${milestoneLabel(value)}</b></span>`;
  }).join('');
  return `<article class="goal-card ${maxed ? 'is-reached' : ''}"><div class="goal-glow" aria-hidden="true"></div><div class="goal-head"><div class="goal-copy"><span class="goal-eyebrow">${svg('spark', 13)} PROGRESSÃO DE BMs ENVIADAS</span><h3>${isAdmin ? 'Jornada da equipe' : 'Sua jornada'}</h3><p>${subtitle}</p></div><div class="goal-metric"><span class="goal-count"><b data-count="${total}">${total}</b><i>BMs</i></span><span class="goal-percent">Nível ${level}</span></div></div><div class="goal-track" role="progressbar" aria-valuenow="${total}" aria-valuemin="0" aria-valuemax="${Math.max(nextMilestone, total)}" aria-label="Progresso de BMs enviadas"><span class="goal-fill" style="--goal-progress:${pct}%"></span></div><div class="goal-milestones">${nodes}</div><div class="goal-foot"><span class="goal-foot-item">${svg('link', 12)} <b>${total.toLocaleString('pt-BR')}</b> BMs ${scope} no total</span><span class="goal-badge ${maxed ? 'done' : ''}">${maxed ? 'Meta máxima alcançada' : `Próxima: ${milestoneLabel(nextMilestone)} · ${pct}%`}</span></div></article>`;
}
function memberRows(list) {
  if (!list.length) return '<div class="empty-state">Nenhuma conta encontrada.</div>';
  return list.map(member => `<tr data-user-row="${escapeHtml(member.id)}"><td><div class="user-name">${avatarMarkup(member)}<span><strong>${escapeHtml(member.name)}</strong><small>@${escapeHtml(member.username)}${member.email ? ` · ${escapeHtml(member.email)}` : ''}${member.whatsappContact ? ` · WhatsApp ${escapeHtml(member.whatsappContact)}` : ''}</small></span></div></td><td><span class="role-pill ${member.role === 'admin' ? 'admin' : ''}">${member.role === 'admin' ? 'Administrador' : 'Equipe'}</span></td><td><span class="status-pill ${member.active ? '' : 'inactive'}"><i class="live-dot" style="${member.active ? '' : 'background:#ff8e96;box-shadow:none'}"></i>${member.active ? 'Ativa' : 'Inativa'}</span></td><td>${dateFmt(member.createdAt)}</td><td>${member.role === 'admin' ? '<span style="color:#687873;font-size:10px">Conta do ambiente</span>' : `<div class="table-actions"><button class="action-link" data-action="login-as" data-id="${escapeHtml(member.id)}">Entrar</button><button class="action-link" data-action="password" data-id="${escapeHtml(member.id)}">Redefinir senha</button><button class="action-link ${member.active ? 'danger' : ''}" data-action="toggle" data-id="${escapeHtml(member.id)}">${member.active ? 'Desativar' : 'Ativar'}</button><button class="action-link danger" data-action="delete" data-id="${escapeHtml(member.id)}">Excluir conta</button></div>`}</td></tr>`).join('');
}
function avatarMarkup(profile, className = 'avatar') {
  const fallback = `<span class="avatar-fallback">${initials(profile?.name)}</span>`;
  return `<span class="${className} ${profile?.avatar ? 'has-photo' : ''}" aria-label="Foto de ${escapeHtml(profile?.name || 'perfil')}">${profile?.avatar ? `<img src="${escapeHtml(profile.avatar)}" alt="" data-avatar-image>${fallback}` : fallback}</span>`;
}
function money(cents) { return (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function linkStatus(link) {
  const labels = { pending: 'Pendente', approved: 'Aprovado', rejected: 'Desaprovado' };
  if (link.status === 'rejected' && link.reanalysisRequestedAt) return `<span class="status-pill link-status pending"><i></i>Reanálise solicitada</span>`;
  return `<span class="status-pill link-status ${link.status}"><i></i>${labels[link.status] || 'Pendente'}</span>`;
}
function linkBmText(link) { return link.bmLimit === '2000' ? 'BM 2k 2000' : link.bmLimit === '250' ? 'BM 250' : 'BM não informado'; }
function linkMatchesQuery(link, query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return true;
  return [link.label, link.publicId, link.url, link.userName, link.username, link.category, linkBmText(link), link.status].some(value => String(value || '').toLowerCase().includes(q));
}
function filteredLinks() {
  return linkItems
    .filter(link => selectedLinkStatus === 'all' || (selectedLinkStatus === 'reanalysis' ? link.status === 'rejected' && link.reanalysisRequestedAt : link.status === selectedLinkStatus))
    .filter(link => selectedLinkCategory === 'all' || link.category === selectedLinkCategory)
    .filter(link => selectedLinkBm === 'all' || link.bmLimit === selectedLinkBm)
    .filter(link => linkMatchesQuery(link, linkSearchQuery));
}
function renderLinkCards(list, isAdmin, query = '') {
  if (!list.length) {
    if (query) return `<div class="links-empty"><span class="empty-link-icon">${svg('link', 21)}</span><strong>Nada encontrado</strong><p>Nenhum link corresponde a “${escapeHtml(query)}”. Tente outro nome, código ou trecho do link.</p></div>`;
    return `<div class="links-empty"><span class="empty-link-icon">${svg('link', 21)}</span><strong>${isAdmin ? 'Nenhum link neste filtro' : 'Seu fluxo começa com um link'}</strong><p>${isAdmin ? 'Escolha outra pessoa ou aguarde novos envios da equipe.' : 'Envie quantos links precisar. Cada um será analisado pela administração.'}</p></div>`;
  }
  return list.map((link, idx) => `<article class="submitted-link" data-link-card="${escapeHtml(link.id)}" style="--i:${idx}"><div class="link-card-top"><div class="link-id-wrap"><span class="link-icon">${svg('link', 15)}</span><span><strong>${escapeHtml(link.publicId)}</strong><small>${escapeHtml(link.userName)} · @${escapeHtml(link.username)}</small></span></div>${linkStatus(link)}</div><div class="link-label">${escapeHtml(link.label || 'Link enviado')} · ${escapeHtml(link.category || 'Outros')} · BM ${link.bmLimit === '2000' ? '2k' : link.bmLimit === '250' ? '250' : 'não informado'}${link.paidAt ? ' · Pago' : ''}${link.archivedAt ? ' · Arquivado' : ''}</div><a class="link-url" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer" title="Abrir link">${escapeHtml(link.url)}</a><div class="link-card-bottom"><span class="link-meta">Enviado em ${dateFmt(link.createdAt)}${isAdmin && link.status === 'approved' ? ` · <b class="approved-credit">${money(link.valueCents)}</b>` : ''}${link.status === 'rejected' && link.reason ? ` · <span class="reject-reason">${escapeHtml(link.reason)}</span>` : ''}</span><div class="link-actions"><button type="button" class="soft-btn small-soft${link.copiedAt ? ' copied' : ''}" data-link-copy="${escapeHtml(link.id)}">${svg(link.copiedAt ? 'check' : 'copy', 13)} ${link.copiedAt ? 'Copiado' : 'Copiar link'}</button>${isAdmin && link.status === 'approved' && !link.paidAt && !link.archivedAt ? `<button class="soft-btn small-soft" data-link-archive="${escapeHtml(link.id)}">Arquivar</button>` : ''}${isAdmin && link.status === 'pending' ? `<button class="approve-btn" data-link-decision="approved" data-id="${escapeHtml(link.id)}">${svg('check', 13)} Aprovar</button><button class="reject-btn" data-link-decision="rejected" data-id="${escapeHtml(link.id)}">${svg('x', 13)} Desaprovar</button>` : ''}${isAdmin && link.status === 'rejected' && link.reanalysisRequestedAt ? `<button class="approve-btn" data-link-decision="approved" data-id="${escapeHtml(link.id)}">${svg('check', 13)} Aprovar reanálise</button><button class="reject-btn" data-link-decision="rejected" data-id="${escapeHtml(link.id)}">${svg('x', 13)} Manter desaprovado</button>` : ''}${!isAdmin && link.status === 'rejected' ? (link.reanalysisRequestedAt ? '<span class="link-meta">Pedido enviado · aguardando administrador</span>' : `<button class="soft-btn small-soft" data-link-reanalysis="${escapeHtml(link.id)}">Pedir reanálise</button>`) : ''}</div></div></article>`).join('');
}
function downloadLinksText(list, target, adminView = false) {
  const safeName = (target?.username || target?.name || 'equipe').normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'equipe';
  const lines = [
    'IMPÉRIO DIGITAL | RELATÓRIO DE LINKS',
    `Usuário: ${target?.name || 'Equipe'} (@${target?.username || 'equipe'})`,
    `Exportado em: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeStyle: 'short' }).format(new Date())}`,
    `Total de links: ${list.length}`,
    '',
    ...list.map(link => [
      '----------------------------------------',
      `ID: ${link.publicId}`,
      `Pessoa: ${link.userName} (@${link.username})`,
      `Título: ${link.label || 'Sem título'}`,
      `Link: ${link.url}`,
      `Status: ${{ pending: 'Pendente', approved: 'Aprovado', rejected: 'Desaprovado' }[link.status] || link.status}`,
      adminView ? `Valor administrativo: ${link.status === 'approved' ? money(link.valueCents) : money(0)}` : '',
      `Enviado em: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(link.createdAt))}`,
      `Analisado em: ${link.decidedAt ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(link.decidedAt)) : 'Ainda não analisado'}`,
      link.reason ? `Observação: ${link.reason}` : '',
      ''
    ].filter(Boolean).join('\n'))
  ];
  const file = new Blob(['\uFEFF' + lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(file);
  anchor.download = `${safeName}_links.txt`;
  document.body.appendChild(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}
function linkSection(isAdmin) {
  const target = isAdmin && selectedLinkUser !== 'all' ? members.find(member => member.id === selectedLinkUser) : current;
  const reviewedBalance = linksBalanceCents;
  const searchBox = isAdmin ? `<label class="link-search"><i class="ic ri-search-line" aria-hidden="true"></i><input id="link-search-input" type="search" placeholder="Pesquisar nome, código ou link…" value="${escapeHtml(linkSearchQuery)}" autocomplete="off" spellcheck="false" aria-label="Pesquisar links"></label>` : '';
  const filter = `${isAdmin ? `<select class="search-input user-filter" id="link-user-filter" aria-label="Filtrar links por usuário"><option value="all" ${selectedLinkUser === 'all' ? 'selected' : ''}>Toda a equipe</option>${members.map(member => `<option value="${escapeHtml(member.id)}" ${selectedLinkUser === member.id ? 'selected' : ''}>${escapeHtml(member.name)}${member.active ? '' : ' · inativa'}</option>`).join('')}</select>` : ''}<select class="search-input status-filter" id="link-status-filter"><option value="all">Todos os status</option><option value="pending" ${selectedLinkStatus === 'pending' ? 'selected' : ''}>Pendentes</option><option value="reanalysis" ${selectedLinkStatus === 'reanalysis' ? 'selected' : ''}>Reanálise solicitada</option><option value="approved" ${selectedLinkStatus === 'approved' ? 'selected' : ''}>Aprovados</option><option value="rejected" ${selectedLinkStatus === 'rejected' ? 'selected' : ''}>Desaprovados</option></select><select class="search-input" id="link-category-filter" aria-label="Filtrar por categoria"><option value="all">Todas as categorias</option>${['Anúncio','Captação','Afiliado','Loja','Outros'].map(category => `<option value="${category}" ${selectedLinkCategory === category ? 'selected' : ''}>${category}</option>`).join('')}</select><select class="search-input" id="link-bm-filter" aria-label="Filtrar limite da BM"><option value="all">Todas as BMs</option><option value="250" ${selectedLinkBm === '250' ? 'selected' : ''}>BM 250</option><option value="2000" ${selectedLinkBm === '2000' ? 'selected' : ''}>BM 2k</option></select><button type="button" class="soft-btn" id="link-archive-toggle">${showLinkArchive ? 'Ver links ativos' : 'Histórico de links pagos'}</button>`;
  const targetBalanceLabel = isAdmin && selectedLinkUser === 'all' ? 'Total aprovado na equipe' : 'Saldo ilustrativo';
  const shown = filteredLinks();
  const hasFilter = isAdmin && (selectedLinkStatus !== 'all' || linkSearchQuery);
  const shownTotalLabel = `${shown.length} ${shown.length === 1 ? 'link' : 'links'}${hasFilter ? ` de ${linkItems.length}` : ''}`;
  return `<section class="links-section" id="links-section">${pageBanner(isAdmin ? 'GESTÃO DE LINKS' : 'MEUS ENVIOS', isAdmin ? 'Central de links' : 'Meus links', isAdmin ? 'Analise envios, categoria, limite de BM e o histórico de pagamentos.' : 'Envie links e acompanhe o status de cada análise.', 'link')}<div class="page-toolbar"><div class="link-head-actions">${searchBox}${filter}<button class="soft-btn" id="export-links">${svg('download', 14)} Exportar TXT</button></div></div>${isAdmin ? `<div class="link-summary"><div class="link-summary-card"><span class="link-summary-icon">${svg('spark', 15)}</span><span><small>${targetBalanceLabel}</small><strong id="links-balance">${money(reviewedBalance)}</strong><em id="link-value-label">Visível somente para a administração · valor registrado por link aprovado</em></span></div><div class="link-summary-card pending-summary"><span class="link-summary-icon">${svg('clock', 15)}</span><span><small>Aguardando sua análise</small><strong id="links-pending">${linksPendingCount}</strong><em>Links pendentes da seleção atual</em></span></div></div><article class="panel payout-panel"><div class="panel-head"><div><h3>Gestão de valores por usuário</h3><span>Valores de links aprovados, disponíveis só para a administração.</span></div></div><div class="payout-balances">${payoutData.balances.filter(item=>item.balanceCents>0).map(item=>`<div class="payout-row">${avatarMarkup(item)}<span><strong>${escapeHtml(item.name)}</strong><small>${money(item.balanceCents)} · ${item.approvedCount} links · ${item.paymentMode === 'daily' ? `diária: ${money(item.dailyRateCents || 0)}` : `BM250: ${money(item.linkValue250Cents ?? item.linkValueCents)} · BM2k: ${money(item.linkValue2000Cents ?? item.linkValueCents)}`}</small></span><button class="soft-btn" data-payout-user="${escapeHtml(item.userId)}">Registrar pagamento</button></div>`).join('')||'<div class="notification-empty">Nenhum valor aprovado pendente.</div>'}</div></article><article class="panel payout-history"><div class="panel-head"><h3>Histórico de pagamentos</h3></div>${payoutData.payouts.slice(0,8).map(item=>`<div class="payout-row"><span class="module-icon">${svg('check',14)}</span><span><strong>${escapeHtml(item.userName)}</strong><small>${item.linkIds.length} links · IDs ${item.linkIds.map(escapeHtml).join(', ')}</small></span><b>${money(item.amountCents)}</b><time>${dateFmt(item.createdAt)}</time></div>`).join('')||'<div class="notification-empty">Os pagamentos registrados aparecerão aqui.</div>'}</article>` : `<div class="link-summary"><div class="link-summary-card pending-summary"><span class="link-summary-icon">${svg('clock', 15)}</span><span><small>Aguardando aprovação</small><strong id="links-pending">${linksPendingCount}</strong><em>Seu saldo é privado e só a administração pode consultá-lo.</em></span></div></div>`}${!isAdmin ? `<form id="submit-link-form" class="submit-link-form"><div class="submit-link-title"><div class="submit-link-title-copy"><span class="link-icon">${svg('plus', 15)}</span><span><strong>Adicionar um link</strong><small>Preencha todos os campos e clique em enviar.</small></span></div></div><div class="link-form-fields"><label class="modal-field link-form-url"><span>Link <span class="req-mark">*</span></span><input name="url" type="url" placeholder="https://exemplo.com/sua-pagina" required maxlength="2048"></label><label class="modal-field link-form-label"><span>Nome para identificar <span class="optional-mark">(opcional)</span></span><input name="label" type="text" placeholder="Ex.: Campanha de outubro" maxlength="120"></label><div class="link-form-selects"><label class="modal-field"><span>Limite da BM <span class="req-mark">*</span></span><select name="bmLimit" class="search-input" required><option value="250">BM 250</option><option value="2000">BM 2k</option></select></label></div><button class="primary-btn link-form-submit-btn" type="submit" id="submit-link-button">${svg('plus', 14)} Enviar para análise</button></div><div class="login-error" id="link-form-error"></div></form>` : ''}<div class="links-list-head"><strong>${showLinkArchive ? 'Links pagos arquivados' : (isAdmin ? 'Links enviados' : 'Histórico de envios')}</strong><span id="links-total">${shownTotalLabel}</span></div><div id="links-list" class="links-list">${renderLinkCards(shown, isAdmin, linkSearchQuery)}</div></section>`;
}
function chartMarkup() {
  const days = activityData?.days || [];
  if (!days.length) return '<div class="activity-empty">Sem movimentação nos últimos 7 dias.</div>';
  const counts = days.map(day => Number(day.count) || 0);
  const max = Math.max(1, ...counts);
  const total = counts.reduce((sum, value) => sum + value, 0);
  const peakIndex = counts.indexOf(Math.max(...counts));
  const average = Math.round(total / days.length);
  const stats = [
    { label: 'Total', value: total, icon: 'chart' },
    { label: 'Média/dia', value: average, icon: 'spark' },
    { label: 'Pico', value: counts[peakIndex] || 0, icon: 'check' },
  ].map(stat => `<div class="activity-stat"><span class="activity-stat-icon">${svg(stat.icon, 13)}</span><span class="activity-stat-copy"><b data-count="${stat.value}">${stat.value}</b><small>${stat.label}</small></span></div>`).join('');
  const bars = days.map((day, index) => {
    const count = counts[index];
    const height = Math.max(8, Math.round((count / max) * 100));
    const isPeak = count === max && count > 0;
    const isToday = index === days.length - 1;
    return `<div class="activity-col ${isToday ? 'is-today' : ''}" style="--i:${index}" title="${escapeHtml(day.label)}: ${count} ${count === 1 ? 'link' : 'links'}"><span class="activity-value">${count}</span><div class="activity-track"><span class="activity-bar ${isPeak ? 'peak' : ''}" style="--bar-h:${height}%"></span></div><span class="activity-day">${escapeHtml(day.label)}</span></div>`;
  }).join('');
  return `<div class="activity-chart"><div class="activity-stats">${stats}</div><div class="activity-bars">${bars}</div></div>`;
}
async function fetchInsights() {
  const admin=current?.role==='admin'&&!dashboardData?.impersonating;
  const userId=admin?activityUserFilter:'all';
  const accessQuery=accessUserFilter==='all'?'':`?userId=${encodeURIComponent(accessUserFilter)}`;
  const results=await Promise.all([api(`/api/activity?userId=${encodeURIComponent(userId)}`,{headers:{'X-CSRF-Token':csrf}}),api(`/api/ranking?period=${rankingPeriod}`,{headers:{'X-CSRF-Token':csrf}}),...(admin?[api('/api/payouts',{headers:{'X-CSRF-Token':csrf}}),api(`/api/access-history${accessQuery}`,{headers:{'X-CSRF-Token':csrf}})]:[])]);
  activityData=results[0];rankingData=results[1].ranking||[];if(admin){payoutData=results[2];accessRows=results[3].accesses||[];accessRequests=results[3].pendingRequests||[];}
}
function rankingView() {
  const podium=rankingData.slice(0,3);const podiumOrder=[podium[1],podium[0],podium[2]].filter(Boolean);
  const bars=rankingData.slice(0,8);const max=Math.max(1,...bars.map(item=>item.submitted));
  return `<section class="ranking-page">${pageBanner('DESEMPENHO DA EQUIPE', 'Ranking de envios', 'Veja quem lidera a operação e compare o ritmo por período.', 'chart')}<div class="page-toolbar"><span class="page-toolbar-label">Período</span><select id="ranking-period" class="search-input"><option value="daily" ${rankingPeriod==='daily'?'selected':''}>Diário</option><option value="monthly" ${rankingPeriod==='monthly'?'selected':''}>Mensal</option><option value="annual" ${rankingPeriod==='annual'?'selected':''}>Anual</option></select></div><div class="podium">${podiumOrder.map((member,index)=>`<article class="podium-card place-${index===1?'1':index===0?'2':'3'}" style="--i:${index}"><span class="podium-place">${index===1?'1º':index===0?'2º':'3º'}</span>${avatarMarkup(member,'avatar podium-avatar')}<strong>${escapeHtml(member.name)}</strong><small>@${escapeHtml(member.username)}</small><b>${member.submitted} links</b><span>${member.approved} aprovados</span></article>`).join('')||'<div class="empty-state">O pódio aparece quando a equipe enviar links neste período.</div>'}</div><article class="panel ranking-chart-panel"><div class="panel-head"><h3>Links enviados por pessoa</h3><span>${rankingPeriod==='daily'?'Hoje':rankingPeriod==='monthly'?'Este mês':'Este ano'}</span></div>${bars.length?bars.map(member=>`<div class="rank-bar-row">${avatarMarkup(member,'avatar rank-avatar')}<span>${escapeHtml(member.name)}</span><div class="rank-track"><i style="width:${Math.max(4,member.submitted/max*100)}%"></i></div><b>${member.submitted}</b></div>`).join(''):'<div class="empty-state">Ainda não há envios neste período.</div>'}</article></section>`;
}
function summarizeAccessAgent(value) {
  const ua = String(value || '');
  const chrome = ua.match(/(?:Chrome|CriOS)\/([\d.]+)/i)?.[1];
  const opera = ua.match(/(?:OPR|Opera)\/([\d.]+)/i)?.[1];
  const edge = ua.match(/(?:EdgA|EdgiOS|Edg)\/([\d.]+)/i)?.[1];
  const firefox = ua.match(/(?:Firefox|FxiOS)\/([\d.]+)/i)?.[1];
  const samsung = ua.match(/SamsungBrowser\/([\d.]+)/i)?.[1];
  const safari = ua.match(/Version\/([\d.]+).*Safari/i)?.[1];
  let browser = 'Navegador não identificado';
  if (edge) browser = `Microsoft Edge ${edge}`;
  else if (opera) browser = `Opera ${opera}${chrome ? ` · Chromium ${chrome}` : ''}`;
  else if (samsung) browser = `Samsung Internet ${samsung}`;
  else if (firefox) browser = `Firefox ${firefox}`;
  else if (chrome) browser = `Google Chrome ${chrome}`;
  else if (safari) browser = `Safari ${safari}`;
  let os = 'Sistema não identificado';
  if (/Windows NT 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/Windows NT 6\.3/i.test(ua)) os = 'Windows 8.1';
  else if (/Windows NT 6\.1/i.test(ua)) os = 'Windows 7';
  else if (/Android/i.test(ua)) os = `Android${ua.match(/Android ([\d.]+)/i)?.[1] ? ` ${ua.match(/Android ([\d.]+)/i)[1]}` : ''}`;
  else if (/(iPhone|iPad|iPod)/i.test(ua)) os = `iOS${ua.match(/OS ([\d_]+)/i)?.[1] ? ` ${ua.match(/OS ([\d_]+)/i)[1].replace(/_/g, '.')}` : ''}`;
  else if (/Mac OS X/i.test(ua)) os = `macOS${ua.match(/Mac OS X ([\d_]+)/i)?.[1] ? ` ${ua.match(/Mac OS X ([\d_]+)/i)[1].replace(/_/g, '.')}` : ''}`;
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';
  return { browser, os };
}
function formatAccessLocation(location) {
  if (!location) return 'Localização indisponível';
  const states={AC:'Acre',AL:'Alagoas',AP:'Amapá',AM:'Amazonas',BA:'Bahia',CE:'Ceará',DF:'Distrito Federal',ES:'Espírito Santo',GO:'Goiás',MA:'Maranhão',MT:'Mato Grosso',MS:'Mato Grosso do Sul',MG:'Minas Gerais',PA:'Pará',PB:'Paraíba',PR:'Paraná',PE:'Pernambuco',PI:'Piauí',RJ:'Rio de Janeiro',RN:'Rio Grande do Norte',RS:'Rio Grande do Sul',RO:'Rondônia',RR:'Roraima',SC:'Santa Catarina',SP:'São Paulo',SE:'Sergipe',TO:'Tocantins'};
  const state=states[location.region]||location.region;
  if(state&&location.city)return `${state} (${location.city})`;
  return [location.city,state,location.country].filter(Boolean).join(', ')||'Localização indisponível';
}
function accessView() {
  const pending = `<article class="panel access-approval-panel"><div class="panel-head"><div><h3>Acessos aguardando aprovação</h3><span>Confira a região aproximada antes de liberar um acesso distante.</span></div><b>${accessRequests.length}</b></div>${accessRequests.map(item=>{const client=summarizeAccessAgent(item.userAgent);const place=formatAccessLocation(item.location);return `<div class="access-request-row"><span><strong>${escapeHtml(item.userName)} · @${escapeHtml(item.username)}</strong><small>${escapeHtml(place)} · IP ${escapeHtml(item.ip||'não identificado')} · ${Math.round(item.distanceKm||0)} km da referência</small><small>${escapeHtml(client.browser)} · dispositivo ${item.distanceKm>300?'não reconhecido':'a confirmar'}</small></span><span><button class="soft-btn" data-access-decision="reject" data-request-id="${escapeHtml(item.id)}">Recusar</button> <button class="primary-btn" data-access-decision="approve" data-request-id="${escapeHtml(item.id)}">Aprovar</button></span></div>`}).join('')||'<div class="notification-empty">Nenhum acesso distante aguardando aprovação.</div>'}</article>`;
  return `<section class="access-page">${pageBanner('SEGURANÇA E CONTROLE', 'Histórico de acessos', 'Região aproximada por IP, navegador e sistema usado em cada entrada.', 'shield')}<div class="page-toolbar"><div class="link-head-actions"><select id="access-user-filter" class="search-input"><option value="all">Todos os usuários</option>${members.filter(member=>member.role!=='admin').map(member=>`<option value="${escapeHtml(member.id)}" ${accessUserFilter===member.id?'selected':''}>${escapeHtml(member.name)}</option>`).join('')}</select><button class="soft-btn" id="download-backup">Baixar backup</button></div></div>${pending}<article class="panel table-wrap"><table class="user-table access-table"><thead><tr><th>Usuário</th><th>IP</th><th>Navegador</th><th>Sistema</th><th>Região</th><th>Reconhecimento do dispositivo</th><th>Data e hora</th></tr></thead><tbody>${accessRows.map(row=>{const client=summarizeAccessAgent(row.userAgent);const place=formatAccessLocation(row.location);return `<tr><td>${escapeHtml(row.userName)} · @${escapeHtml(row.username)}</td><td>${escapeHtml(row.ip||'Não identificado')}</td><td>${escapeHtml(client.browser)}</td><td>${escapeHtml(client.os)}</td><td>${escapeHtml(place)}</td><td>${row.deviceRecognized?'Reconhecido':'Novo / não reconhecido'}</td><td>${new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(row.createdAt))}</td></tr>`}).join('')||'<tr><td colspan="7" class="empty-state">Ainda não há acessos registrados.</td></tr>'}</tbody></table></article><p class="access-history-note">A região é estimada pelo endereço IP e pode ter pequenas variações.</p></section>`;
}async function fetchLinks() {
  const isAdmin = current?.role === 'admin' && !dashboardData?.impersonating;
  const params = new URLSearchParams();
  if (isAdmin) params.set('userId', selectedLinkUser);
  if (showLinkArchive) params.set('archive', 'true');
  const query = params.size ? `?${params}` : '';
  const result = await api(`/api/links${query}`, { headers: { 'X-CSRF-Token': csrf } });
  linkItems = result.links;
  linksBalanceCents = result.balanceCents || 0;
  linksPendingCount = result.pendingCount;
  valuePerLinkCents = result.valuePerLinkCents ?? null;
}
function updateLinksUi() {
  const list = document.querySelector('#links-list');
  if (!list) return;
  const isAdmin = current?.role === 'admin' && !dashboardData?.impersonating;
  const shown = filteredLinks();
  list.innerHTML = renderLinkCards(shown, isAdmin, linkSearchQuery);
  const balanceNode = document.querySelector('#links-balance');
  if (balanceNode) balanceNode.textContent = money(linksBalanceCents);
  document.querySelector('#links-pending').textContent = String(linksPendingCount);
  const valueLabel = document.querySelector('#link-value-label');
  if (valueLabel && isAdmin) valueLabel.textContent = `${valuePerLinkCents === null ? 'Valor definido individualmente por perfil' : `${money(valuePerLinkCents)} por link aprovado`} · informação administrativa`;
  const totalNode = document.querySelector('#links-total');
  if (totalNode) {
    const filtered = isAdmin && (selectedLinkStatus !== 'all' || linkSearchQuery);
    totalNode.textContent = `${shown.length} ${shown.length === 1 ? 'link' : 'links'}${filtered ? ` de ${linkItems.length}` : ''}`;
  }
  list.querySelectorAll('[data-link-decision]').forEach(button => button.addEventListener('click', () => decideLink(button.dataset.id, button.dataset.linkDecision)));
  list.querySelectorAll('[data-link-archive]').forEach(button => button.addEventListener('click', async () => {
    if (!confirm('Arquivar este link aprovado? Ele continuará no histórico e no banco de dados.')) return;
    try { await api(`/api/links/${encodeURIComponent(button.dataset.linkArchive)}/archive`, { method: 'POST', body: '{}' }); notify('Link arquivado no histórico.'); await refreshDashboardPreservingScroll(); }
    catch (error) { notify(error.message); }
  }));
  list.querySelectorAll('[data-link-reanalysis]').forEach(button => button.addEventListener('click', () => requestLinkReanalysis(button.dataset.linkReanalysis)));
}
async function copyLinkForAdmin(button) {
  const target = linkItems.find(link => link.id === button.dataset.linkCopy);
  if (!target) return;
  try { await copyTextToClipboard(target.url); }
  catch (error) { notify(error.message || 'Não foi possível copiar automaticamente.'); return; }
  button.classList.add('copied');
  button.innerHTML = `${svg('check', 13)} Copiado`;
  try {
    const result = await api(`/api/links/${encodeURIComponent(target.id)}/copied`, { method: 'POST' });
    target.copiedAt = result.copiedAt;
    target.copiedBy = result.copiedBy;
    notify('Link copiado e registrado para a equipe administrativa.');
  } catch (error) { notify(`Link copiado. ${error.message || 'Não foi possível salvar o registro para os outros administradores.'}`); }
}
async function loadLinks() {
  try { await fetchLinks(); updateLinksUi(); }
  catch (error) { notify(error.message); }
}
async function submitLink(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = document.querySelector('#submit-link-button');
  const error = document.querySelector('#link-form-error');
  const fields = new FormData(form);
  button.disabled = true;
  error.classList.remove('show');
  try {
    await api('/api/links', { method: 'POST', body: JSON.stringify({ url: fields.get('url'), label: fields.get('label'), bmLimit: fields.get('bmLimit') }) });
    form.reset();
    notify('Link enviado para análise.');
    await refreshDashboardPreservingScroll();
  } catch (err) { error.textContent = err.message; error.classList.add('show'); }
  finally { button.disabled = false; }
}
async function decideLink(id, status) {
  const target = linkItems.find(link => link.id === id);
  if (!target) return;
  const approved = status === 'approved';
  if (!confirm(approved ? `Aprovar ${target.publicId} (${target.category} · BM ${target.bmLimit === '2000' ? '2k' : '250'})? O valor administrativo será registrado para ${target.userName}.` : `Desaprovar ${target.publicId}?`)) return;
  try {
    const result = await api(`/api/links/${encodeURIComponent(id)}/decision`, { method: 'POST', body: JSON.stringify({ status }) });
    notify(approved ? `Link aprovado. Valor individual atualizado para ${target.userName}.` : 'Link desaprovado.');
    await refreshDashboardPreservingScroll();
  } catch (error) { notify(error.message); }
}
async function requestLinkReanalysis(id) {
  const target = linkItems.find(link => link.id === id);
  if (!target || !confirm(`Pedir ao administrador uma nova análise para ${target.publicId}?`)) return;
  try {
    await api(`/api/links/${encodeURIComponent(id)}/reanalysis`, { method: 'POST', body: '{}' });
    notify('Pedido de reanálise enviado ao administrador.');
    await refreshDashboardPreservingScroll();
  } catch (error) { notify(error.message); }
}
async function refreshDashboardPreservingScroll() {
  const scrollTop = window.scrollY;
  await openDashboard();
  window.scrollTo({ top: scrollTop, behavior: 'instant' });
}
function bindUserActions() {
  document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', async () => {
    const target = members.find(item => item.id === button.dataset.id);
    if (!target) return;
    if (button.dataset.action === 'login-as') {
      if (!confirm(`Entrar no espaço de ${target.name}? A área administrativa ficará disponível ao retornar.`)) return;
      try { const result = await api(`/api/users/${target.id}/impersonate`, { method: 'POST', body: '{}' }); csrf = result.csrf; current = result.user; await openDashboard(); } catch (error) { notify(error.message); }
    }
    if (button.dataset.action === 'toggle') {
      try { await api(`/api/users/${target.id}`, { method: 'PATCH', body: JSON.stringify({ active: !target.active }) }); notify(target.active ? 'Conta desativada.' : 'Conta ativada.'); await openDashboard(); }
      catch (error) { notify(error.message); }
    }
    if (button.dataset.action === 'delete') {
      const accepted = confirm(`Excluir a conta de ${target.name} (@${target.username})? Os links, notificações e fotos dessa conta também serão removidos. Esta ação não pode ser desfeita.`);
      if (!accepted) return;
      try {
        await api(`/api/users/${encodeURIComponent(target.id)}`, { method: 'DELETE' });
        notify(`Conta de ${target.name} excluída.`);
        await openDashboard();
      } catch (error) { notify(error.message); }
    }
    if (button.dataset.action === 'password') showPasswordChange(target);
  }));
}
function scrollAccounts() { document.querySelector('#accounts-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
function showModal(html) {
  const layer = document.createElement('div');
  layer.className = 'modal-backdrop';
  layer.innerHTML = html;
  document.body.appendChild(layer);
  layer.addEventListener('click', event => { if (event.target === layer || event.target.closest('[data-close]')) layer.remove(); });
  return layer;
}
function showCreateUser() {
  const modal = showModal(`<section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><div class="eyebrow">NOVO ACESSO</div><h2 id="modal-title">Adicionar à equipe</h2><p>Crie um login individual para uma pessoa da equipe.</p></div><button class="icon-btn" data-close aria-label="Fechar">${svg('close')}</button></div><form id="create-user-form"><div class="modal-field"><label for="new-name">Nome completo</label><input id="new-name" name="name" placeholder="Ex.: Ana Oliveira" minlength="2" maxlength="80" required></div><div class="modal-field"><label for="new-username">Login</label><input id="new-username" name="username" placeholder="ex.: ana.oliveira" minlength="3" maxlength="32" pattern="[A-Za-z0-9._-]+" autocomplete="off" required></div><div class="modal-field"><label for="new-email">E-mail</label><input id="new-email" name="email" type="email" placeholder="ana@empresa.com" maxlength="254" autocomplete="email" required></div><div class="modal-field"><label for="new-whatsapp">WhatsApp de contato</label><input id="new-whatsapp" name="whatsappContact" type="tel" inputmode="tel" placeholder="+55 (21) 99999-9999" maxlength="24" autocomplete="tel"></div><div class="modal-field"><label for="new-password">Senha inicial</label><input id="new-password" name="password" type="password" placeholder="Pelo menos 8 caracteres" minlength="8" maxlength="128" autocomplete="new-password" required></div><div class="login-error" id="modal-error"></div><div class="modal-actions"><button class="soft-btn" type="button" data-close>Cancelar</button><button class="primary-btn compact" id="create-user-submit" type="submit">Criar acesso ${svg('arrow', 14)}</button></div></form></section>`);
  modal.querySelector('#create-user-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = modal.querySelector('#create-user-submit');
    const error = modal.querySelector('#modal-error');
    button.disabled = true;
    try {
      await api('/api/users', { method: 'POST', body: JSON.stringify(Object.fromEntries(form)) });
      modal.remove(); notify('Conta criada com sucesso.'); await openDashboard();
    } catch (err) { error.textContent = err.message; error.classList.add('show'); button.disabled = false; }
  });
  modal.querySelector('#new-name').focus();
}
function showPasswordChange(target) {
  const modal = document.createElement('dialog');
  modal.className = 'modal password-modal password-reset-dialog';
  modal.setAttribute('aria-labelledby', 'modal-title');
  modal.innerHTML = `<div class="modal-head"><div><div class="eyebrow">ACESSO DA EQUIPE</div><h2 id="modal-title">Redefinir senha</h2><p>Nova senha para <strong>${escapeHtml(target.name)}</strong>.</p></div><button class="icon-btn" type="button" data-close aria-label="Fechar">${svg('close')}</button></div><form id="change-password-form"><div class="modal-field"><label for="change-password">Nova senha</label><input id="change-password" type="password" name="password" placeholder="Pelo menos 8 caracteres" minlength="8" maxlength="128" autocomplete="new-password" required><small class="password-modal-help">Use no mínimo 8 caracteres.</small></div><div class="login-error" id="modal-error"></div><div class="modal-actions"><button class="soft-btn" type="button" data-close>Cancelar</button><button class="primary-btn compact" type="submit">Salvar senha</button></div></form>`;
  document.body.append(modal);
  modal.showModal();
  modal.addEventListener('close', () => modal.remove(), { once: true });
  modal.addEventListener('click', event => {
    if (event.target === modal || event.target.closest?.('[data-close]')) { modal.close(); modal.remove(); }
  });
  modal.querySelector('#change-password-form').addEventListener('submit', async event => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    const error = modal.querySelector('#modal-error');
    try { await api(`/api/users/${target.id}`, { method: 'PATCH', body: JSON.stringify({ password }) }); modal.close(); modal.remove(); notify('Senha atualizada.'); }
    catch (err) { error.textContent = err.message; error.classList.add('show'); }
  });
}
async function openDashboard() {
  try {
    dashboardData = await api('/api/dashboard', { headers: csrf ? { 'X-CSRF-Token': csrf } : {} });
    current = dashboardData.user;
    if (dashboardData.admin && !dashboardData.impersonating) {
      const result = await api('/api/users', { headers: { 'X-CSRF-Token': csrf } });
      members = result.users;
    } else members = dashboardData.members || [];
    if (dashboardData.admin && !dashboardData.impersonating && selectedLinkUser !== 'all' && !members.some(member => member.id === selectedLinkUser)) selectedLinkUser = 'all';
    await fetchLinks();
    await fetchInsights();
    await refreshNotifications(false);
    // Carrega dados das abas admin
    if (dashboardData.admin && !dashboardData.impersonating) {
      try { const r = await api('/api/records', { headers: { 'X-CSRF-Token': csrf } }); recordsData = r.records || []; approvedLinksData = r.approvedLinks || []; bmSalePrices = r.bmSalePrices || bmSalePrices; } catch {}
      try { const w = await api('/api/whatsapp', { headers: { 'X-CSRF-Token': csrf } }); whatsappData = w.numbers || []; } catch {}
      try { const sb = await api('/api/sms/balance', { headers: { 'X-CSRF-Token': csrf } }); smsBalance = sb; } catch { smsBalance = null; }
    }
    // Histórico SMS para todos
    try { const sh = await api('/api/sms/history', { headers: { 'X-CSRF-Token': csrf } }); smsActivations = sh.activations || []; } catch { smsActivations = []; }
    if (notificationsTimer) clearInterval(notificationsTimer);
    notificationsTimer = setInterval(() => refreshNotifications(true), 20000);
    renderDashboard();
  } catch (error) {
    if (error.status === 401 || error.status === 403) { csrf = null; current = null; renderLogin(); }
    else { app.innerHTML = `<main class="login-form-wrap"><div class="login-form-card" style="width:min(100%,420px)"><div class="login-eyebrow">IMPÉRIO DIGITAL</div><h2>Não foi possível abrir seu espaço.</h2><p class="login-lead">${escapeHtml(error.message)}</p><button class="primary-btn" id="retry-open">Tentar novamente</button></div></main>`; }
  }
}
async function logout() {
  try { await api('/api/logout', { method: 'POST', body: '{}' }); } catch {}
  if (notificationsTimer) clearInterval(notificationsTimer); notificationsTimer=null; notificationIds=new Set(); notifications=[]; unreadNotifications=0;
  if (smsPollTimer) clearInterval(smsPollTimer); smsPollTimer = null;
  csrf = null; current = null; dashboardData = null; members = []; activeView = 'overview'; renderLogin();
}
async function returnAdmin() {
  try { const result = await api('/api/return-admin', { method: 'POST', body: '{}' }); csrf = result.csrf; current = result.user; await openDashboard(); notify('Você voltou à administração.'); }
  catch (error) { notify(error.message); }
}
async function start() {
  try {
    const session = await api('/api/session');
    if (session.user) { current = session.user; csrf = session.csrf; if (session.impersonating) dashboardData = { impersonating: true }; await openDashboard(); }
    else renderLogin();
  } catch { renderLogin(); }
}
function profileSection() {
  const role = current?.role === 'admin' ? 'Administrador' : 'Membro da equipe';
  return `<section class="profile-section" id="profile-section"><div class="section-title"><div><h2>Meu perfil</h2><p>Escolha uma foto para identificar sua conta no espaço da equipe.</p></div></div><article class="panel profile-panel"><div class="profile-info">${avatarMarkup(current, 'profile-avatar')}<div class="profile-details"><strong>${escapeHtml(current?.name)}</strong><span>@${escapeHtml(current?.username)}</span><span>${escapeHtml(current?.email || 'E-mail não informado')}</span><small>${role}</small></div></div><div class="profile-photo-actions"><input id="avatar-file" class="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp"><button class="soft-btn" type="button" id="choose-avatar">${svg('camera', 14)} ${current?.avatar ? 'Trocar foto' : 'Adicionar foto'}</button>${current?.avatar ? `<button class="action-link danger" type="button" id="remove-avatar">Remover foto</button>` : ''}<small>PNG, JPG ou WebP · até 3 MB</small></div></article></section>`;
}
function adminAccountsSection() {
  return `<section class="admin-section" id="accounts-section"><div class="section-title"><div><h2>Contas da equipe</h2><p>Crie acessos e acompanhe as contas registradas.</p></div><div class="admin-toolbar"><input class="search-input" id="user-search" type="search" placeholder="Buscar pessoas…" aria-label="Buscar contas"></div></div><article class="panel create-account-panel"><div class="panel-head"><div><h3>Criar conta</h3><span>O acesso fica disponível assim que for criado.</span></div></div><form id="create-user-form" class="create-account-form"><label class="modal-field"><span>Nome completo</span><input id="new-name" name="name" placeholder="Ex.: Ana Oliveira" minlength="2" maxlength="80" required></label><label class="modal-field"><span>Nome de usuário</span><input id="new-username" name="username" placeholder="ex.: ana.oliveira" minlength="3" maxlength="32" pattern="[A-Za-z0-9._-]+" autocomplete="off" required></label><label class="modal-field"><span>E-mail</span><input id="new-email" name="email" type="email" placeholder="ana@empresa.com" maxlength="254" autocomplete="email" required></label><label class="modal-field"><span>WhatsApp de contato</span><input id="new-whatsapp" name="whatsappContact" type="tel" inputmode="tel" placeholder="+55 (21) 99999-9999" maxlength="24" autocomplete="tel"></label><label class="modal-field"><span>Senha inicial</span><input id="new-password" name="password" type="password" placeholder="Pelo menos 8 caracteres" minlength="8" maxlength="128" autocomplete="new-password" required></label><div class="create-account-submit"><div class="login-error" id="account-form-error"></div><button class="primary-btn compact" id="create-user-submit" type="submit">${svg('plus', 14)} Criar conta</button></div></form></article><div class="section-title account-table-title"><div><h2>Contas registradas</h2><p>Entre no espaço de uma pessoa, redefina a senha ou altere o acesso.</p></div></div><article class="panel" style="padding:7px 17px"><div class="table-wrap"><table class="user-table"><thead><tr><th>Conta</th><th>Perfil</th><th>Status</th><th>Adicionada</th><th>Ações</th></tr></thead><tbody id="user-rows">${memberRows(members)}</tbody></table></div></article></section>`;
}
async function createAccount(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector('#account-form-error');
  const button = document.querySelector('#create-user-submit');
  button.disabled = true; error.classList.remove('show');
  try {
    const fields = Object.fromEntries(new FormData(form));
    await api('/api/users', { method: 'POST', body: JSON.stringify(fields) });
    form.reset(); notify('Conta criada com sucesso.'); await refreshDashboardPreservingScroll();
  } catch (err) { error.textContent = err.message; error.classList.add('show'); }
  finally { button.disabled = false; }
}
async function saveProfileSettings(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector('#profile-settings-error');
  const button = form.querySelector('button[type="submit"]');
  error.classList.remove('show'); button.disabled = true;
  try {
    const result = await api('/api/profile', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    current = result.user;
    notify('Dados do perfil atualizados.');
    await refreshDashboardPreservingScroll();
  } catch (err) { error.textContent = err.message; error.classList.add('show'); }
  finally { button.disabled = false; }
}
async function saveAdminPersonalRate(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector('#admin-personal-rate-error');
  const button = form.querySelector('button[type="submit"]');
  const fields = new FormData(form);
  const amount250 = Number(fields.get('rate250'));
  const amount2000 = Number(fields.get('rate2000'));
  const rate250Cents = Math.round(amount250 * 100);
  const rate2000Cents = Math.round(amount2000 * 100);
  error.classList.remove('show');
  if (![amount250, amount2000].every(Number.isFinite) || [rate250Cents, rate2000Cents].some(value => value < 0 || value > 10_000_000)) {
    error.textContent = 'Informe um valor entre R$ 0,00 e R$ 100.000,00 para cada tipo de BM.';
    error.classList.add('show');
    return;
  }
  button.disabled = true;
  try {
    await api('/api/admin/personal-rate', { method: 'PATCH', body: JSON.stringify({ rate250Cents, rate2000Cents }) });
    notify('Seus valores por tipo de BM foram atualizados.');
    await refreshDashboardPreservingScroll();
  } catch (err) { error.textContent = err.message; error.classList.add('show'); }
  finally { button.disabled = false; }
}
async function savePasswordSettings(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector('#password-settings-error');
  const button = form.querySelector('button[type="submit"]');
  const fields = Object.fromEntries(new FormData(form));
  error.classList.remove('show'); button.disabled = true;
  try {
    await api('/api/profile/password', { method: 'PATCH', body: JSON.stringify(fields) });
    form.reset(); notify('Senha atualizada.');
  } catch (err) { error.textContent = err.message; error.classList.add('show'); }
  finally { button.disabled = false; }
}
async function prepareAvatarData(file) {
  const image = new Image();
  const objectUrl = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('Não foi possível abrir esta imagem.')); image.src = objectUrl; });
  } finally { URL.revokeObjectURL(objectUrl); }
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('A imagem está vazia ou danificada.');
  const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Não foi possível preparar esta imagem.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  if (!blob) throw new Error('Não foi possível converter esta imagem.');
  return await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('Não foi possível preparar esta imagem para envio.')); reader.readAsDataURL(blob); });
}
async function uploadAvatar(event) {
  const file = event.currentTarget.files?.[0];
  event.currentTarget.value = '';
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return notify('Escolha uma foto PNG, JPG ou WebP.');
  if (file.size > 3 * 1024 * 1024) return notify('A foto precisa ter até 3 MB.');
  try { const data = await prepareAvatarData(file); await api('/api/profile/avatar', { method: 'POST', body: JSON.stringify({ data }) }); notify('Foto de perfil atualizada.'); await refreshDashboardPreservingScroll(); }
  catch (error) { notify(error.message); }
}
async function removeAvatar() {
  try { await api('/api/profile/avatar', { method: 'DELETE' }); notify('Foto de perfil removida.'); await refreshDashboardPreservingScroll(); }
  catch (error) { notify(error.message); }
}
function createAccountView() {
  return `<section class="admin-section" id="accounts-section">${pageBanner('ADMINISTRAÇÃO DA EQUIPE', 'Nova conta', 'Preencha os dados para liberar um acesso individual à equipe.', 'plus')}<article class="panel create-account-panel"><form id="create-user-form" class="create-account-form"><label class="modal-field"><span>Nome completo</span><input id="new-name" name="name" placeholder="Ex.: Ana Oliveira" minlength="2" maxlength="80" required></label><label class="modal-field"><span>Nome de usuário</span><input id="new-username" name="username" placeholder="ex.: ana.oliveira" minlength="3" maxlength="32" pattern="[A-Za-z0-9._-]+" autocomplete="off" required></label><label class="modal-field"><span>E-mail</span><input id="new-email" name="email" type="email" placeholder="ana@empresa.com" maxlength="254" autocomplete="email" required></label><label class="modal-field"><span>WhatsApp de contato</span><input id="new-whatsapp" name="whatsappContact" type="tel" inputmode="tel" placeholder="+55 (21) 99999-9999" maxlength="24" autocomplete="tel"></label><label class="modal-field"><span>Senha inicial</span><input id="new-password" name="password" type="password" placeholder="Pelo menos 8 caracteres" minlength="8" maxlength="128" autocomplete="new-password" required></label><div class="create-account-submit"><div class="login-error" id="account-form-error"></div><button class="primary-btn compact" id="create-user-submit" type="submit">${svg('plus', 14)} Criar conta</button></div></form></article></section>`;
}
function registeredAccountsView() {
  return `<section class="admin-section accounts-page" id="registered-accounts">${pageBanner('ADMINISTRAÇÃO DA EQUIPE', 'Contas registradas', 'Consulte o perfil, abra uma conta ou atualize o acesso de cada pessoa.', 'users')}<div class="page-toolbar"><div class="admin-toolbar"><input class="search-input" id="user-search" type="search" placeholder="Buscar nome, usuário ou e-mail…" aria-label="Buscar contas"></div></div><article class="panel accounts-table-panel"><div class="table-wrap"><table class="user-table"><thead><tr><th>Conta</th><th>Perfil</th><th>Status</th><th>Adicionada</th><th>Ações</th></tr></thead><tbody id="user-rows">${memberRows(members)}</tbody></table></div></article></section>`;
}
function linkValuesView() {
  const team = members.filter(member => member.role !== 'admin');
  return `<section class="admin-section link-values-page">
    ${pageBanner('VALORES DA EQUIPE', 'Pagamento por perfil', 'Escolha se cada pessoa recebe por link ou por diária e defina os valores.', 'spark')}
    <article class="panel link-values-intro">
      <span class="module-icon">${svg('spark', 16)}</span>
      <div><strong>Configuração de pagamento</strong>
        <p>Escolha o modo de pagamento: <b>por link</b> (cada BM tem um valor diferente) ou <b>por diária</b> (valor fixo diário, independente da quantidade de links). O valor é aplicado na próxima aprovação.</p>
      </div>
    </article>
    <div class="link-values-list">
      ${team.map(member => {
        const mode = member.paymentMode === 'daily' ? 'daily' : 'per-link';
        const v250  = ((member.linkValue250Cents  ?? member.linkValueCents ?? 5000) / 100).toFixed(2);
        const v2000 = ((member.linkValue2000Cents ?? member.linkValueCents ?? 5000) / 100).toFixed(2);
        const daily = ((member.dailyRateCents ?? 0) / 100).toFixed(2);
        return `<article class="panel link-value-card-v2" data-rate-row="${escapeHtml(member.id)}">
          <div class="lvc-header">
            ${avatarMarkup(member, 'avatar link-value-avatar')}
            <div class="link-value-person"><strong>${escapeHtml(member.name)}</strong><small>@${escapeHtml(member.username)}${member.active ? '' : ' · conta inativa'}</small></div>
          </div>
          <div class="lvc-mode-row">
            <span class="lvc-label">Modo de pagamento</span>
            <div class="lvc-mode-tabs">
              <label class="lvc-tab ${mode === 'per-link' ? 'active' : ''}"><input type="radio" name="mode-${escapeHtml(member.id)}" value="per-link" data-payment-mode="${escapeHtml(member.id)}" ${mode === 'per-link' ? 'checked' : ''}>${svg('link', 13)} Por link</label>
              <label class="lvc-tab ${mode === 'daily' ? 'active' : ''}"><input type="radio" name="mode-${escapeHtml(member.id)}" value="daily"    data-payment-mode="${escapeHtml(member.id)}" ${mode === 'daily'    ? 'checked' : ''}>${svg('clock', 13)} Por diária</label>
            </div>
          </div>
          <div class="lvc-fields-per-link" ${mode === 'daily' ? 'hidden' : ''}>
            <label class="link-value-field"><span>Valor — BM 250</span><span class="currency-input"><b>R$</b><input type="number" min="0" max="100000" step="0.01" value="${v250}"  data-link-value-250="${escapeHtml(member.id)}"  aria-label="Valor BM 250 para ${escapeHtml(member.name)}"></span></label>
            <label class="link-value-field"><span>Valor — BM 2k</span><span class="currency-input"><b>R$</b><input type="number" min="0" max="100000" step="0.01" value="${v2000}" data-link-value-2000="${escapeHtml(member.id)}" aria-label="Valor BM 2k para ${escapeHtml(member.name)}"></span></label>
          </div>
          <div class="lvc-fields-daily" ${mode !== 'daily' ? 'hidden' : ''}>
            <label class="link-value-field lvc-daily-field"><span>Valor da diária</span><span class="currency-input"><b>R$</b><input type="number" min="0" max="100000" step="0.01" value="${daily}" data-daily-rate="${escapeHtml(member.id)}" aria-label="Valor da diária para ${escapeHtml(member.name)}"></span></label>
          </div>
          <button class="primary-btn compact lvc-save-btn" type="button" data-save-link-value="${escapeHtml(member.id)}">Salvar</button>
        </article>`;
      }).join('') || '<article class="panel empty-state">Crie uma conta para configurar o pagamento.</article>'}
    </div>
  </section>`;
}
async function saveLinkValue(userId) {
  const btn = document.querySelector(`[data-save-link-value="${CSS.escape(userId)}"]`);
  btn.disabled = true;
  try {
    const v250  = Number(document.querySelector(`[data-link-value-250="${CSS.escape(userId)}"]`)?.value  || 0);
    const v2000 = Number(document.querySelector(`[data-link-value-2000="${CSS.escape(userId)}"]`)?.value || 0);
    const dailyEl = document.querySelector(`[data-daily-rate="${CSS.escape(userId)}"]`);
    const modeEl  = document.querySelector(`[data-payment-mode="${CSS.escape(userId)}"]`);
    const c250  = Math.round(v250  * 100);
    const c2000 = Math.round(v2000 * 100);
    const dailyCents = dailyEl ? Math.round(Number(dailyEl.value || 0) * 100) : undefined;
    const paymentMode = modeEl ? modeEl.value : undefined;
    if (!Number.isFinite(v250)  || c250  < 0 || c250  > 10_000_000) return notify('Informe valores válidos (R$ 0,00 a R$ 100.000,00).');
    if (!Number.isFinite(v2000) || c2000 < 0 || c2000 > 10_000_000) return notify('Informe valores válidos (R$ 0,00 a R$ 100.000,00).');
    const patch = { linkValue250Cents: c250, linkValue2000Cents: c2000, linkValueCents: c250 };
    if (paymentMode !== undefined) patch.paymentMode = paymentMode;
    if (dailyCents !== undefined) patch.dailyRateCents = dailyCents;
    await api(`/api/users/${encodeURIComponent(userId)}`, { method: 'PATCH', body: JSON.stringify(patch) });
    const member = members.find(item => item.id === userId);
    if (member) { member.linkValue250Cents = c250; member.linkValue2000Cents = c2000; member.linkValueCents = c250; if (paymentMode !== undefined) member.paymentMode = paymentMode; if (dailyCents !== undefined) member.dailyRateCents = dailyCents; }
    const balance = payoutData.balances.find(item => item.userId === userId);
    if (balance) { balance.linkValue250Cents = c250; balance.linkValue2000Cents = c2000; balance.linkValueCents = c250; }
    notify('Configuração de pagamento atualizada.');
  } catch (error) { notify(error.message); }
  finally { btn.disabled = false; }
}
function adminPersonalSettingsView() {
  if (current?.role !== 'admin' || dashboardData?.impersonating) return '';
  const rate250 = dashboardData?.adminLinkValue250Cents ?? dashboardData?.adminLinkValueCents ?? 5000;
  const rate2000 = dashboardData?.adminLinkValue2000Cents ?? dashboardData?.adminLinkValueCents ?? 5000;
  const count = dashboardData?.personalApprovedCount ?? 0;
  const balance = dashboardData?.personalBalanceCents ?? count * rate250;
  return `<section class="settings-card admin-personal-settings"><div class="settings-card-head"><span class="settings-icon">${svg('spark', 16)}</span><div><h3>Meu saldo pessoal por link</h3><p>Configure quanto recebe por cada tipo de BM aprovado da equipe.</p></div></div><p class="admin-personal-explainer">Cada aprovação soma ao seu total pessoal o valor definido para o limite daquela BM. O saldo acumulado não muda quando você altera estes valores; a nova configuração vale para as próximas aprovações.</p><form id="admin-personal-rate-form" class="settings-form"><label class="modal-field"><span>Valor por link — BM 250</span><span class="currency-input"><b>R$</b><input name="rate250" type="number" min="0" max="100000" step="0.01" value="${(rate250 / 100).toFixed(2)}" required></span></label><label class="modal-field"><span>Valor por link — BM 2k</span><span class="currency-input"><b>R$</b><input name="rate2000" type="number" min="0" max="100000" step="0.01" value="${(rate2000 / 100).toFixed(2)}" required></span></label><div class="admin-personal-balance"><small>Saldo pessoal total · ${count} links aprovados</small><strong>${money(balance)}</strong></div><div class="settings-form-actions"><div class="login-error" id="admin-personal-rate-error"></div><button class="primary-btn compact" type="submit">Salvar meus valores</button></div></form></section>`;
}
function settingsView() {
  const theme = localStorage.getItem('eq_theme') === 'light' ? 'light' : 'dark';
  const compact = localStorage.getItem('eq_compact_mode') === 'true';
  const sound = localStorage.getItem('eq_sound_notifications') !== 'false';
  return `<div class="settings-page">${pageBanner('PREFERÊNCIAS DA CONTA', 'Configurações', 'Atualize seu perfil, escolha a aparência do painel e proteja seu acesso.', 'settings')}<section class="settings-card"><div class="settings-card-head"><span class="settings-icon">${svg('users', 16)}</span><div><h3>Dados do perfil</h3><p>Seu nome, usuário e e-mail usados pela equipe.</p></div></div><form id="profile-settings-form" class="settings-form"><label class="modal-field"><span>Nome completo</span><input name="name" value="${escapeHtml(current?.name)}" minlength="2" maxlength="80" required></label><label class="modal-field"><span>Nome de usuário</span><input name="username" value="${escapeHtml(current?.username)}" minlength="3" maxlength="32" pattern="[A-Za-z0-9._-]+" required></label><label class="modal-field"><span>E-mail</span><input name="email" type="email" value="${escapeHtml(current?.email || '')}" maxlength="254" required></label><div class="settings-form-actions"><div class="login-error" id="profile-settings-error"></div><button class="primary-btn compact" type="submit">Salvar perfil</button></div></form></section>${profileSection()}${adminPersonalSettingsView()}<section class="settings-card"><div class="settings-card-head"><span class="settings-icon">${svg('spark', 16)}</span><div><h3>Aparência do painel</h3><p>Escolha o tema que fica melhor para você.</p></div></div><div class="theme-options"><label class="theme-option ${theme === 'dark' ? 'selected' : ''}"><input type="radio" name="site-theme" value="dark" ${theme === 'dark' ? 'checked' : ''}><span class="theme-swatch dark-swatch">◐</span><span><strong>Modo escuro</strong><small>Fundo escuro e detalhes azul-bebê</small></span></label><label class="theme-option ${theme === 'light' ? 'selected' : ''}"><input type="radio" name="site-theme" value="light" ${theme === 'light' ? 'checked' : ''}><span class="theme-swatch light-swatch">☼</span><span><strong>Modo claro</strong><small>Fundo claro e detalhes azul-bebê</small></span></label></div><label class="setting-toggle"><span><strong>Layout compacto</strong><small>Reduz os espaços entre os cartões do painel.</small></span><input id="compact-mode" type="checkbox" ${compact ? 'checked' : ''}><i></i></label><label class="setting-toggle"><span><strong>Alertas sonoros</strong><small>Alerta musical tipo mensagem quando chegar algo novo.</small></span><input id="sound-mode" type="checkbox" ${sound ? 'checked' : ''}><i></i></label><div class="sound-test-row"><span><strong>Prévia do alerta</strong><small>Ouça o som de mensagem antes de salvar esta preferência.</small></span><button class="soft-btn" id="test-notification-sound" type="button">Testar som</button></div></section><section class="settings-card"><div class="settings-card-head"><span class="settings-icon">${svg('shield', 16)}</span><div><h3>Senha e segurança</h3><p>${current?.role==='admin'?'Como administrador, você pode definir uma nova senha sem informar a atual.':'Confirme sua senha atual para definir uma nova.'}</p></div></div><form id="password-settings-form" class="settings-form password-settings-form">${current?.role==='admin'?'':`<label class="modal-field"><span>Senha atual</span><input name="currentPassword" type="password" autocomplete="current-password" required></label>`}<label class="modal-field"><span>Nova senha</span><input name="newPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password" placeholder="Pelo menos 8 caracteres" required></label><label class="modal-field"><span>Confirme a nova senha</span><input name="confirmPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><div class="settings-form-actions"><div class="login-error" id="password-settings-error"></div><button class="primary-btn compact" type="submit">${current?.role==='admin'?'Redefinir senha':'Atualizar senha'}</button></div></form></section></div>`;
}
function applyUiPreferences() {
  document.documentElement.dataset.theme = localStorage.getItem('eq_theme') === 'light' ? 'light' : 'dark';
  document.documentElement.classList.toggle('compact-mode', localStorage.getItem('eq_compact_mode') === 'true');
}
function overviewView(isAdmin, welcomeName) {
  const activityFilter=isAdmin?`<select class="search-input activity-user-filter" id="activity-user-filter"><option value="all" ${activityUserFilter==='all'?'selected':''}>Toda a equipe</option>${members.filter(item=>item.role!=='admin').map(item=>`<option value="${escapeHtml(item.id)}" ${activityUserFilter===item.id?'selected':''}>${escapeHtml(item.name)}</option>`).join('')}</select>`:'';
  const metricsClass = isAdmin ? 'metrics metrics-admin-full' : 'metrics';
  return `<section class="hero-banner"><span class="hero-glow" aria-hidden="true"></span><span class="hero-sheen" aria-hidden="true"></span><div class="hero-copy"><div class="eyebrow">${isAdmin ? 'PAINEL DO ADMINISTRADOR' : 'SEU ESPAÇO DE TRABALHO'}</div><h1>Olá, ${welcomeName} <span class="hero-spark">✦</span></h1><p>Um novo dia para fazer boas ideias acontecerem.</p><div class="welcome-actions">${isAdmin ? `<button class="soft-btn" data-open-view="accounts">${svg('users', 14)} Ver contas</button><button class="primary-btn compact" data-open-view="create-account">${svg('plus', 14)} Nova conta</button>` : `<button class="soft-btn" id="copy-login">${svg('copy', 14)} Copiar meu login</button>`}<button class="soft-btn" data-open-view="ranking">${svg('chart', 14)} Ranking</button><button class="soft-btn" data-open-view="links">${svg('link', 14)} ${isAdmin ? 'Analisar links' : 'Meus links'}</button></div></div><div class="hero-visual" aria-hidden="true"><span class="hero-orb"></span><span class="hero-ring"></span><span class="hero-ring delay"></span><span class="hero-float-card c1">${svg('chart', 15)}<b>Operação</b></span><span class="hero-float-card c2">${svg('link', 15)}<b>Links</b></span><span class="hero-float-card c3">${svg('spark', 15)}<b>Metas</b></span></div></section>${linkGoalMarkup(isAdmin)}<section class="${metricsClass}">${(dashboardData?.stats || []).map((metric, index) => metricCard(metric, index)).join('')}</section><section><div class="section-title"><div><h2>Ritmo da operação</h2><p>${activityData.links||0} links enviados · ${activityData.approved||0} aprovados nesta visão</p></div>${activityFilter}</div><div class="content-grid single"><article class="panel"><div class="panel-head"><h3>Movimento dos links</h3><span>Últimos 7 dias</span></div>${chartMarkup()}</article></div><div class="redirect-grid"><article class="redirect-card"><span class="redirect-thumb"><img src="/tutorial/referencia-consulta-cnpj.png" alt="Consulta pública de CNPJ" loading="lazy"></span><div class="redirect-copy"><span class="redirect-eyebrow">${svg('shield', 12)} CNPJ</span><strong>Consulta pública de CNPJ</strong><p>Acesse com sua conta — sem senha.</p></div><button class="redirect-btn" type="button" id="open-cnpj-portal">${svg('arrow', 13)} Acessar</button></article><a class="redirect-card" href="/numero-virtual" target="_blank" rel="noopener noreferrer" aria-label="Abrir Número Virtual"><span class="redirect-thumb"><img src="/smslogo.png" alt="Números virtuais" loading="lazy"></span><div class="redirect-copy"><span class="redirect-eyebrow">${svg('phone', 12)} NÚMERO VIRTUAL</span><strong>Compras de Números Virtuais</strong><p>Números do Facebook com código SMS.</p></div><span class="redirect-btn">${svg('arrow', 13)} Acessar</span></a></div></section>`;
}
function tutorialView() {
  const steps = [
    { number: '01', title: 'Acesse o Facebook', blocks: [{ title: 'Primeiro passo', items: ['Acessar o Facebook pelo link de criação do Gerenciador de Negócios.'] }], images: { src: '/tutorial/passo-01-facebook.png', alt: 'Passo 1: acesso ao Facebook', note: 'Acesse com uma conta autorizada e mantenha seus dados de login privados.' } },
    { number: '02', title: 'Crie a BM', blocks: [{ items: ['Entrar na plataforma de criação do Gerenciador de Negócios.', 'Selecionar a opção para criar uma nova BM.', 'Informar o nome da empresa.', 'Inserir um e-mail válido ao qual tenha acesso.', 'Finalizar a criação.'] }], finish: 'BM criada!', images: { src: '/tutorial/passo-02-criar-bm.png', alt: 'Passo 2: criação do Gerenciador de Negócios', note: 'Use um e-mail válido e acessível. O exemplo da imagem é ilustrativo.' } },
    { number: '03', title: 'Acesse as informações da empresa', blocks: [{ title: 'Primeiro passo', items: ['Acessar a BM recém-criada.', 'Entrar em Configurações.', 'Selecionar Informações da empresa.'] }], images: { src: '/tutorial/passo-03-informacoes-empresa.png', alt: 'Passo 3: acesso às informações da empresa', note: 'Os nomes dos menus podem variar conforme a versão da Meta.' } },
    { number: '04', title: 'Preencha os dados da empresa', blocks: [{ title: 'Segundo passo', items: ['Preencher razão social, país, endereço, cidade, estado, CEP, telefone empresarial autorizado e site oficial da empresa.', 'Conferir se todas as informações correspondem aos documentos oficiais da empresa.'] }], images: { src: '/tutorial/passo-04-dados-empresa.png', alt: 'Passo 4: preenchimento dos dados empresariais', note: 'Preencha os campos conforme os registros oficiais da empresa.' } },
    { number: '05', title: 'Configure a conta do WhatsApp', blocks: [{ items: ['Acessar a opção Contas do WhatsApp.', 'Clicar em Adicionar.', 'Selecionar Criar conta do WhatsApp.', 'Escolher a categoria correspondente à atividade empresarial.', 'Configurar o número de exibição com um número autorizado e controlado pela empresa.', 'Finalizar a criação da conta.'] }], images: { src: '/tutorial/passo-05-whatsapp.png', alt: 'Passo 5: adição de uma conta do WhatsApp à BM', note: 'Receba códigos somente nos canais autorizados e controlados pela empresa.' } },
    { number: '06', title: 'Solicite a verificação da empresa', blocks: [{ items: ['Acessar Contas de mensagens, selecionar Iniciar verificação e clicar em Começar.', 'Avançar pelas etapas de identificação empresarial.', 'Informar o tipo correto de empresa e selecionar empresa registrada, quando aplicável.', 'Inserir o CNPJ correspondente e confirmar os dados cadastrais.', 'Escolher um método de verificação disponibilizado pela Meta.', 'Enviar os documentos empresariais originais solicitados.', 'Confirmar o telefone empresarial, caso solicitado.', 'Receber o código pelo canal autorizado e inseri-lo no campo indicado.', 'Aguardar a análise e aprovação da Meta.'] }], images: { src: '/tutorial/passo-06-verificacao.png', alt: 'Passo 6: verificação empresarial no WhatsApp', note: 'O envio não garante aprovação. A Meta analisa cada solicitação e pode pedir outras informações.' } },
  ];
  return `<section class="tutorial-page"><div class="tutorial-hero"><div><span class="eyebrow">GUIA DA EQUIPE</span><h1>Criar e configurar uma BM</h1><p>Script de criação e configuração do portfólio empresarial e da conta do WhatsApp.</p></div><div class="tutorial-hero-actions"><a class="primary-btn compact tutorial-official-link" href="${META_CREATE_PORTFOLIO_URL}" target="_blank" rel="noopener noreferrer">${svg('plus', 14)} Criar Portfólio</a><a class="soft-btn tutorial-official-link" href="https://business.facebook.com/" target="_blank" rel="noopener noreferrer">Abrir Meta Business Suite ${svg('arrow', 14)}</a></div></div>
    <div class="tutorial-notice">${svg('shield', 18)}<div><strong>Use informações e documentos verdadeiros</strong><p>Os dados devem corresponder à empresa titular. A Meta define os requisitos e o resultado de cada análise.</p></div></div>
    <section class="tutorial-video panel"><div class="tutorial-video-copy"><span class="eyebrow">VÍDEO DE APOIO</span><h2>Orientação em vídeo</h2><p>O vídeo institucional é servido diretamente dos arquivos do projeto, sem gravar mídia no banco de dados.</p></div><div class="tutorial-media"><div class="tutorial-video-placeholder" aria-label="Vídeo de orientação será adicionado aqui"><span>${svg('play', 34)}</span><strong>Vídeo em breve</strong><small>Adicione <code>public/tutorial/bm-configuracao.mp4</code> ao projeto</small></div><video class="tutorial-player" controls preload="metadata" aria-label="Tutorial em vídeo sobre configuração da BM"><source src="/tutorial/bm-configuracao.mp4" type="video/mp4">Seu navegador não consegue reproduzir este vídeo.</video></div></section>
    <div class="section-title tutorial-section-title"><div><h2>Script de criação e configuração de BM</h2><p>Confira cada etapa antes de avançar.</p></div><span class="tutorial-count">${steps.length} etapas</span></div>
    <div class="tutorial-steps">${steps.map(step => `<article class="tutorial-step panel ${step.images ? 'has-images' : ''}">
      <div class="tutorial-step-head">
        <span class="tutorial-step-number">${step.number}</span>
        <h3>${step.title}</h3>
      </div>
      ${step.images ? `<div class="tutorial-step-images">
        <button class="tutorial-image-button" type="button" data-tutorial-image="${step.images.src}" data-image-alt="${step.images.alt}" data-image-title="${step.images.title || step.title}" data-image-description="${step.images.note}" aria-label="Ampliar: ${step.images.title || step.title}">
          <img src="${step.images.src}" alt="${step.images.alt}" loading="lazy">
        </button>
        <figcaption class="tutorial-step-caption">
          <strong>${step.images.title || step.title}</strong>
          <span>${step.images.note}</span>
        </figcaption>
      </div>` : ''}
      <div class="tutorial-step-content">
        ${step.intro ? `<strong class="tutorial-step-intro">${step.intro}</strong>` : ''}
        ${step.blocks.map(block => `${block.title ? `<strong class="tutorial-step-intro">${block.title}</strong>` : ''}<ul class="tutorial-step-bullets">${block.items.map(item => `<li>${item}</li>`).join('')}</ul>`).join('')}
        ${step.finish ? `<strong class="tutorial-step-finish">${step.finish}</strong>` : ''}
      </div>
    </article>`).join('')}</div>
    <div class="tutorial-footer-note"><strong>Segurança:</strong> não compartilhe senhas nem códigos de confirmação. A aprovação depende da análise oficial da Meta.</div><dialog class="tutorial-lightbox" aria-label="Imagem ampliada"><button class="tutorial-lightbox-close" type="button" aria-label="Fechar imagem">${svg('close', 24)}</button><img class="tutorial-lightbox-image" alt=""><div class="tutorial-lightbox-caption"><strong></strong><span></span></div></dialog></section>`;
}

/* ═══════════════════════════════════════════
   REGISTROS
═══════════════════════════════════════════ */
const RECORD_TYPES = {
  whatsapp:  { label: 'WhatsApp',  color: '#25D366', bg: 'rgba(37,211,102,.12)',  icon: 'whatsapp', fields: ['phone','amount'], phonePlaceholder: 'Número comprado (ex.: 5511999999999)', amountLabel: 'Valor pago (R$)', submitLabel: 'Registrar compra' },
  sms24:     { label: 'SMS24',     color: '#FF6B35', bg: 'rgba(255,107,53,.12)',  icon: 'sms',      fields: ['email','amount'], emailPlaceholder: 'E-mail da conta SMS24', amountLabel: 'Valor recarregado (R$)', submitLabel: 'Registrar recarga' },
  adspower:  { label: 'Ads Power', color: '#6366F1', bg: 'rgba(99,102,241,.12)', icon: 'ads',      fields: ['email','amount'], emailPlaceholder: 'E-mail da conta Ads Power', amountLabel: 'Valor do plano (R$)', submitLabel: 'Registrar plano' },
  revenue:   { label: 'Lucro',     color: '#2DD4BF', bg: 'rgba(45,212,191,.12)', icon: 'chart',    fields: ['amount','desc'],  amountLabel: 'Valor recebido (R$)', descLabel: 'Descrição *', descPlaceholder: 'O que foi vendido / origem do lucro' },
  expense:   { label: 'Despesa',   color: '#F59E0B', bg: 'rgba(245,158,11,.12)', icon: 'money',    fields: ['amount','desc'],  amountLabel: 'Valor pago (R$)', descLabel: 'Descrição *', descPlaceholder: 'Ex.: Ferramenta, serviço contratado…' },
  other:     { label: 'Outro',     color: '#94A3B8', bg: 'rgba(148,163,184,.12)',icon: 'spark',    fields: ['amount','desc'],  amountLabel: 'Valor (R$)', descLabel: 'Descrição *', descPlaceholder: 'Descreva o registro' },
};

function recordTypeSvg(type, size = 20) {
  const icons = { whatsapp: 'ri-whatsapp-line', sms: 'ri-message-2-line', ads: 'ri-global-line', money: 'ri-money-dollar-circle-line', chart: 'ri-line-chart-line', spark: 'ri-sparkling-2-line' };
  return `<i class="ic ${icons[type] || icons.spark}" style="font-size:${size}px" aria-hidden="true"></i>`;
}

function recordFieldsMarkup(typeKey) {
  const t = RECORD_TYPES[typeKey];
  if (!t) return '';
  const has = field => t.fields.includes(field);
  return `${has('phone') ? `<label class="modal-field"><span>Número comprado <span class="req-mark">*</span></span><input name="phone" placeholder="${t.phonePlaceholder}" required maxlength="30" inputmode="numeric"></label>` : ''}${has('email') ? `<label class="modal-field"><span>E-mail da conta <span class="req-mark">*</span></span><input name="email" type="email" placeholder="${t.emailPlaceholder}" required maxlength="254"></label>` : ''}${has('amount') ? `<label class="modal-field"><span>${t.amountLabel} <span class="req-mark">*</span></span><span class="currency-input"><b>R$</b><input name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required></span></label>` : ''}${has('desc') ? `<label class="modal-field rec-desc-field"><span>${t.descLabel}</span><input name="description" placeholder="${t.descPlaceholder}" maxlength="300" required></label>` : ''}`;
}

function recordPeriodRange(period, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') { const mondayOffset = (start.getDay() + 6) % 7; start.setDate(start.getDate() - mondayOffset); }
  else if (period === 'month') start.setDate(1);
  else if (period === 'year') { start.setMonth(0, 1); }
  else return null;
  const end = new Date(start);
  if (period === 'week') end.setDate(end.getDate() + 7);
  else if (period === 'month') end.setMonth(end.getMonth() + 1);
  else end.setFullYear(end.getFullYear() + 1);
  return { start, end };
}

function recordTypeKey(record) { return String(record?.type || '').toLowerCase(); }
function recordAmount(record) { const amount = Number(record?.amountCents); return Number.isFinite(amount) && amount > 0 ? amount : 0; }
function isExpenseRecord(record) { return ['whatsapp', 'sms24', 'adspower', 'expense', 'payment', 'other'].includes(recordTypeKey(record)); }
function bmNetProfit(link) { return Number(link?.salePriceCents || 0) - Number(link?.valueCents || 0); }
function recordsForPeriod(period = recordsPeriod) {
  const range = recordPeriodRange(period);
  return recordsData.filter(record => {
    if (!range) return true;
    const date = new Date(record.createdAt);
    return Number.isFinite(date.getTime()) && date >= range.start && date < range.end;
  });
}
function approvedBmsForPeriod(period = recordsPeriod) {
  const range = recordPeriodRange(period);
  return approvedLinksData.filter(link => {
    if (!range) return true;
    const date = new Date(link.decidedAt || link.createdAt);
    return Number.isFinite(date.getTime()) && date >= range.start && date < range.end;
  });
}
function recordsChartBuckets(period) {
  const now = new Date();
  if (period === 'week') {
    const monday = recordPeriodRange('week').start;
    return Array.from({ length: 7 }, (_, index) => { const date = new Date(monday); date.setDate(date.getDate() + index); return { start: date, next: new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1), label: new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(date).replace('.', '') }; });
  }
  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const count = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return Array.from({ length: count }, (_, index) => { const date = new Date(start); date.setDate(index + 1); return { start: date, next: new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1), label: String(index + 1) }; });
  }
  const base = period === 'year' ? new Date(now.getFullYear(), 0, 1) : new Date(now.getFullYear(), now.getMonth() - 11, 1);
  return Array.from({ length: 12 }, (_, index) => { const start = new Date(base.getFullYear(), base.getMonth() + index, 1); const next = new Date(start.getFullYear(), start.getMonth() + 1, 1); return { start, next, label: new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(start).replace('.', '') }; });
}
function recordsChartMarkup(records, approvedBms, period) {
  const buckets = recordsChartBuckets(period);
  const values = buckets.map(bucket => {
    const totals = records.reduce((totals, record) => {
    const date = new Date(record.createdAt); if (!Number.isFinite(date.getTime()) || date < bucket.start || date >= bucket.next) return totals;
    const amount = recordAmount(record);
    if (isExpenseRecord(record)) totals.expense += amount;
    if (recordTypeKey(record) === 'revenue') totals.revenue += amount;
    return totals;
    }, { expense: 0, revenue: 0 });
    for (const link of approvedBms) {
      const date = new Date(link.decidedAt || link.createdAt);
      if (!Number.isFinite(date.getTime()) || date < bucket.start || date >= bucket.next) continue;
      const profit = bmNetProfit(link);
      if (profit >= 0) totals.revenue += profit;
      else totals.expense += Math.abs(profit);
    }
    return totals;
  });
  const max = Math.max(1, ...values.flatMap(value => [value.expense, value.revenue]));
  const items = values.map((value, index) => `<div class="records-chart-item" title="${escapeHtml(buckets[index].label)} · Gastos ${money(value.expense)} · Lucros ${money(value.revenue)}"><div class="records-chart-pair"><span class="records-chart-bar expense" style="--bar-height:${Math.max(value.expense ? 3 : 0, value.expense / max * 112)}px"></span><span class="records-chart-bar revenue" style="--bar-height:${Math.max(value.revenue ? 3 : 0, value.revenue / max * 112)}px"></span></div><small>${escapeHtml(buckets[index].label)}</small></div>`).join('');
  return `<div class="records-chart-scroll"><div class="records-chart-bars">${items}</div></div>`;
}

function recordsView() {
  const visibleRecords = recordsForPeriod();
  const visibleApprovedBms = approvedBmsForPeriod();
  const totalGasto = visibleRecords.reduce((sum, record) => sum + (isExpenseRecord(record) ? recordAmount(record) : 0), 0);
  const manualLucro = visibleRecords.reduce((sum, record) => sum + (recordTypeKey(record) === 'revenue' ? recordAmount(record) : 0), 0);
  const bmLucro = visibleApprovedBms.reduce((sum, link) => sum + bmNetProfit(link), 0);
  const totalLucro = manualLucro + bmLucro;
  const saldo        = totalLucro - totalGasto;
  const expenseGroups = [
    ['whatsapp', 'WhatsApp'], ['sms24', 'SMS24'], ['adspower', 'Ads Power'], ['expense', 'Despesas'], ['payment', 'Despesas antigas'], ['other', 'Outros'],
  ].map(([type, label]) => ({ label, cents: visibleRecords.reduce((sum, record) => sum + (recordTypeKey(record) === type ? recordAmount(record) : 0), 0) })).filter(item => item.cents > 0);
  const expenseBreakdown = expenseGroups.length ? expenseGroups.map(item => `<div class="records-breakdown-row"><span>${escapeHtml(item.label)}</span><strong>${money(item.cents)}</strong></div>`).join('') : '<div class="records-breakdown-empty">Sem gastos neste período.</div>';
  const bmProfitGroups = ['250', '2000'].map(limit => {
    const bms = visibleApprovedBms.filter(link => String(link.bmLimit) === limit);
    const payouts = bms.reduce((sum, link) => sum + Number(link.valueCents || 0), 0);
    const sales = bms.reduce((sum, link) => sum + Number(link.salePriceCents || 0), 0);
    return { label: limit === '2000' ? 'BM 2k' : 'BM 250', count: bms.length, sales, payouts, profit: sales - payouts };
  });
  const bmProfitRows = bmProfitGroups.map(item => `<div class="records-bm-profit-row"><span><strong>${item.label}</strong><small>${item.count} aprovada${item.count === 1 ? '' : 's'} · Venda ${money(item.sales)} · Equipe ${money(item.payouts)}</small></span><b class="${item.profit < 0 ? 'negative' : ''}">${item.profit < 0 ? '− ' : ''}${money(Math.abs(item.profit))}</b></div>`).join('');
  const periodLabel = { week: 'esta semana', month: 'este mês', year: 'este ano', all: 'todo o histórico' }[recordsPeriod];

  return `<section class="admin-section records-page">
    ${pageBanner('FINANCEIRO', 'Registros', 'Controle de investimentos, gastos, compras e lucros da operação.', 'money')}
    <div class="records-summary-wrap">
      <div class="records-summary">
        <span class="rec-sum-item gasto"><span class="rec-sum-label">Gastos · ${periodLabel}</span><strong>${money(totalGasto)}</strong></span>
        <span class="rec-sum-sep">·</span>
        <span class="rec-sum-item lucro ${totalLucro < 0 ? 'neg' : ''}"><span class="rec-sum-label">Lucros · ${periodLabel}</span><strong>${totalLucro < 0 ? '− ' : ''}${money(Math.abs(totalLucro))}</strong></span>
        <span class="rec-sum-sep">·</span>
        <span class="rec-sum-item saldo ${saldo >= 0 ? 'pos' : 'neg'}"><span class="rec-sum-label">Saldo · ${periodLabel}</span><strong>${saldo < 0 ? '− ' : ''}${money(Math.abs(saldo))}</strong></span>
      </div>
    </div>

    <article class="panel records-pricing-panel"><div><h3>${svg('money', 15)} Preço de venda das BMs</h3><p>O lucro de cada BM aprovada é calculado como venda menos o valor configurado para a equipe.</p></div><form id="bm-sale-price-form"><label class="modal-field"><span>Venda BM 250</span><span class="currency-input"><b>R$</b><input name="bm250" type="number" min="0.01" step="0.01" value="${(Number(bmSalePrices[250] || 0) / 100).toFixed(2)}" required></span></label><label class="modal-field"><span>Venda BM 2k</span><span class="currency-input"><b>R$</b><input name="bm2000" type="number" min="0.01" step="0.01" value="${(Number(bmSalePrices[2000] || 0) / 100).toFixed(2)}" required></span></label><button class="primary-btn compact" type="submit">${svg('check', 14)} Salvar preços</button><div class="login-error" id="bm-sale-price-error"></div></form></article>

    <section class="records-analytics">
      <article class="panel records-chart-panel"><div class="panel-head records-analytics-head"><div><h3>${svg('chart', 15)} Gastos e lucros</h3><span>Lucro BM = venda − repasse configurado · ${visibleApprovedBms.length} BMs aprovadas no período</span></div><label class="records-period-control"><span>Período</span><select class="search-input" id="records-period-filter"><option value="week" ${recordsPeriod === 'week' ? 'selected' : ''}>Esta semana</option><option value="month" ${recordsPeriod === 'month' ? 'selected' : ''}>Este mês</option><option value="year" ${recordsPeriod === 'year' ? 'selected' : ''}>Este ano</option><option value="all" ${recordsPeriod === 'all' ? 'selected' : ''}>Todo o histórico</option></select></label></div><div class="records-chart-legend"><span><i class="expense"></i> Gastos</span><span><i class="revenue"></i> Lucros líquidos e lucros registrados</span></div>${recordsChartMarkup(visibleRecords, visibleApprovedBms, recordsPeriod)}</article>
      <article class="panel records-breakdown"><div class="panel-head"><div><h3>${svg('money', 15)} Divisão de gastos</h3><span>${periodLabel}</span></div><strong>${money(totalGasto)}</strong></div><div class="records-breakdown-list">${expenseBreakdown}</div></article>
      <article class="panel records-bm-profit"><div class="panel-head"><div><h3>${svg('chart', 15)} Lucro das BMs</h3><span>Venda menos repasse da equipe · ${periodLabel}</span></div><strong class="${bmLucro < 0 ? 'negative' : ''}">${bmLucro < 0 ? '− ' : ''}${money(Math.abs(bmLucro))}</strong></div><div class="records-bm-profit-list">${bmProfitRows}</div></article>
    </section>

    <article class="panel records-form-panel">
      <div class="panel-head"><h3>${svg('plus', 14)} Novo registro</h3><span>Escolha o tipo para ver os campos correspondentes</span></div>
      <form id="record-form" class="records-form">

        <div class="records-type-grid" id="records-type-grid">
          ${Object.entries(RECORD_TYPES).map(([v, t]) => `
            <label class="record-type-btn ${v === 'whatsapp' ? 'active' : ''}" data-type="${v}">
              <input type="radio" name="rec-type" value="${v}" ${v === 'whatsapp' ? 'checked' : ''} required>
              <span class="rtb-icon">${recordTypeSvg(t.icon, 24)}</span>
              <span>${t.label}</span>
            </label>`).join('')}
        </div>

        <div class="records-dynamic-fields" id="records-dynamic-fields">
          ${recordFieldsMarkup('whatsapp')}
        </div>

        <div class="records-form-actions">
          <div class="login-error" id="record-form-error"></div>
          <button class="primary-btn" type="submit" id="record-submit">${svg('plus', 14)} Registrar</button>
        </div>
      </form>
    </article>

    <div class="records-list" id="records-list">
      ${visibleRecords.length ? visibleRecords.map(r => recordCardHtml(r)).join('') : `<div class="records-empty"><strong>Nenhum registro neste período</strong><p>Escolha outro intervalo ou adicione um novo registro.</p></div>`}
    </div>
  </section>`;
}

function recordCardHtml(r) {
  const t = r.type === 'payment' ? RECORD_TYPES.expense : (RECORD_TYPES[r.type] || RECORD_TYPES.other);
  const isRevenue = r.type === 'revenue';
  return `<article class="record-card panel" data-record-id="${escapeHtml(r.id)}">
    <div class="record-card-left">
      <span class="record-type-icon" style="background:${t.bg}">${recordTypeSvg(t.icon, 24)}</span>
    </div>
    <div class="record-card-body">
      <div class="record-card-top">
        <span class="record-type-badge" style="color:${t.color};background:${t.bg}">${t.label}</span>
        ${r.email ? `<span class="record-email">${escapeHtml(r.email)}</span>` : ''}
        ${r.phone ? `<span class="record-phone">${svg('link', 11)} +${escapeHtml(r.phone)}</span>` : ''}
      </div>
      <p class="record-description">${escapeHtml(r.description || '—')}</p>
      <div class="record-card-footer">
        <span class="record-meta">${escapeHtml(r.createdByName || '')} · ${dateFmt(r.createdAt)}</span>
        ${r.amountCents !== null && r.amountCents !== undefined ? `<strong class="record-amount ${isRevenue ? 'revenue' : 'expense'}">${isRevenue ? '+' : '-'} ${money(r.amountCents)}</strong>` : ''}
      </div>
    </div>
    <button class="icon-btn record-delete-btn" title="Excluir registro" data-delete-record="${escapeHtml(r.id)}">${svg('x', 14)}</button>
  </article>`;
}

/* ═══════════════════════════════════════════
   WHATSAPP MANAGER
═══════════════════════════════════════════ */
function whatsappView() {
  const team = members.filter(m => m.role !== 'admin');
  return `<section class="admin-section whatsapp-page">
    ${pageBanner('COMUNICAÇÃO', 'WhatsApp', 'Números comprados, grupos e atribuição por usuário.', 'whatsapp')}
    <div class="page-toolbar">
      <button class="primary-btn compact" id="wa-add-btn">${svg('plus', 14)} Adicionar número</button>
    </div>

    <div class="wa-numbers-list" id="wa-numbers-list">
      ${whatsappData.length ? whatsappData.map(n => waNumberCardHtml(n, team)).join('') : `<div class="records-empty"><strong>Nenhum número cadastrado</strong><p>Clique em "Adicionar número" para registrar um WhatsApp comprado.</p></div>`}
    </div>
  </section>
  <dialog id="wa-add-modal" class="modal wa-number-modal" aria-labelledby="wa-modal-title">
    <div class="modal-head">
      <div><div class="eyebrow">WHATSAPP</div><h2 id="wa-modal-title">Adicionar número</h2><p>Informe o número e o grupo ao qual pertence.</p></div>
      <button class="icon-btn" id="wa-modal-close" type="button" aria-label="Fechar">${svg('close')}</button>
    </div>
    <form id="wa-add-form">
      <div class="modal-field"><label for="wa-phone">Número (somente dígitos)</label><input id="wa-phone" name="phone" placeholder="5511999999999" required maxlength="20" inputmode="numeric"></div>
      <div class="modal-field"><label for="wa-label">Nome / identificação</label><input id="wa-label" name="label" placeholder="Ex.: Conta principal" maxlength="80"></div>
      <div class="modal-field"><label for="wa-group">Grupo</label><input id="wa-group" name="groupName" placeholder="Ex.: Grupo A, Equipe Norte…" maxlength="80"></div>
      <section class="wa-team-picker" aria-labelledby="wa-team-title">
        <div class="wa-team-picker-head"><span id="wa-team-title">Pessoas responsáveis</span><small>Selecione quem utilizará este número.</small></div>
        <div class="wa-team-options">${team.some(member => member.active) ? team.filter(member => member.active).map(member => `<label class="wa-team-option"><input type="checkbox" name="userIds" value="${escapeHtml(member.id)}"><span class="wa-team-option-profile">${avatarMarkup(member, 'avatar wa-team-avatar')}<span><strong>${escapeHtml(member.name)}</strong><small>@${escapeHtml(member.username)}</small></span></span><i>${svg('check', 13)}</i></label>`).join('') : '<p class="wa-team-empty">Nenhum funcionário ativo para atribuir.</p>'}</div>
      </section>
      <div class="login-error" id="wa-modal-error"></div>
      <div class="modal-actions">
        <button class="soft-btn" type="button" id="wa-modal-cancel">Cancelar</button>
        <button class="primary-btn compact" type="submit" id="wa-modal-submit">${svg('plus', 14)} Adicionar</button>
      </div>
    </form>
  </dialog>`;
}

function waNumberCardHtml(n, team) {
  const assignedUsers = (n.assignedUsers || []).map(id => team.find(m => m.id === id)).filter(Boolean);
  const unassigned = team.filter(m => m.active && !(n.assignedUsers || []).includes(m.id));
  return `<article class="panel wa-number-card" data-wa-id="${escapeHtml(n.id)}">
    <div class="wa-card-header">
      <span class="wa-icon-wrap">${recordTypeSvg('whatsapp', 28)}</span>
      <div class="wa-card-info">
        <strong class="wa-phone">+${escapeHtml(n.phone)}</strong>
        ${n.label ? `<span class="wa-label">${escapeHtml(n.label)}</span>` : ''}
        ${n.groupName ? `<span class="wa-group-badge">${svg('users', 11)} ${escapeHtml(n.groupName)}</span>` : ''}
      </div>
      <span class="wa-card-date">${dateFmt(n.createdAt)}</span>
      <button class="icon-btn danger-icon-btn" title="Remover número" data-wa-delete="${escapeHtml(n.id)}">${svg('x', 14)}</button>
    </div>
    <div class="wa-assignments">
      <div class="wa-assign-label">${svg('users', 13)} Usuários com acesso</div>
      <div class="wa-users-list">
        ${assignedUsers.length ? assignedUsers.map(m => `
          <span class="wa-user-chip" data-wa-user-chip="${escapeHtml(n.id)}-${escapeHtml(m.id)}">
            ${avatarMarkup(m, 'avatar wa-chip-avatar')}
            <span>${escapeHtml(m.name.split(' ')[0])}</span>
            <button class="wa-chip-remove" data-wa-remove="${escapeHtml(n.id)}" data-uid="${escapeHtml(m.id)}" title="Remover acesso" aria-label="Remover ${escapeHtml(m.name)}">${svg('x', 10)}</button>
          </span>`).join('') : '<span class="wa-no-users">Nenhum usuário atribuído</span>'}
        ${unassigned.length ? `
          <div class="wa-assign-select-wrap">
            <select class="search-input wa-assign-select" data-wa-assign-select="${escapeHtml(n.id)}" aria-label="Atribuir usuário">
              <option value="">+ Atribuir usuário…</option>
              ${unassigned.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('')}
            </select>
          </div>` : ''}
      </div>
    </div>
  </article>`;
}

/* ═══════════════════════════════════════════
   NÚMERO VIRTUAL — FACEBOOK (SMS24)
═══════════════════════════════════════════ */
const FB_ICON_SVG = `<svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#1877F2"/><path fill="#fff" d="M21.5 20.5l.6-4H18V13c0-1.1.5-2.1 2.2-2.1H22V7.4s-1.6-.3-3.1-.3c-3.2 0-5.3 1.9-5.3 5.4V16.5h-3.5v4H13.6V31.8A16.1 16.1 0 0 0 16 32a16.1 16.1 0 0 0 2.4-.2V20.5h3.1z"/></svg>`;
const SMS_STATUS_LABEL = { waiting: 'Aguardando SMS', received: 'Código recebido', confirmed: 'Confirmado', cancelled: 'Cancelado' };
const SMS_STATUS_CLASS = { waiting: 'sms-waiting', received: 'sms-received', confirmed: 'sms-confirmed', cancelled: 'sms-cancelled' };

function smsActivationCard(a, isAdmin) {
  const statusLabel = SMS_STATUS_LABEL[a.status] || a.status;
  const statusClass = SMS_STATUS_CLASS[a.status] || '';
  const waiting = a.status === 'waiting';
  const received = a.status === 'received';
  const done = a.status === 'confirmed' || a.status === 'cancelled';
  const ago = (() => { const d = Math.floor((Date.now() - new Date(a.createdAt)) / 60000); return d < 1 ? 'agora' : d < 60 ? `${d} min` : `${Math.floor(d/60)}h`; })();
  return `<article class="sms-card panel ${statusClass}" data-activation-id="${escapeHtml(a.activationId)}">
    <div class="sms-card-header">
      <span class="sms-service-icon">${FB_ICON_SVG}</span>
      <div class="sms-card-info">
        <div class="sms-card-tags">
          <strong class="sms-service-name">Facebook</strong>
          ${a.ddd ? `<span class="sms-ddd-tag">${svg('phone', 10)} DDD ${escapeHtml(String(a.ddd))}</span>` : ''}
        </div>
        <div class="sms-phone-row"><span class="sms-phone-number">+${escapeHtml(a.phoneNumber)}</span><button class="sms-copy-phone" type="button" data-phone="${escapeHtml(phoneToCopy(a.phoneNumber))}" title="Copiar número">${svg('copy', 13)}</button></div>
        ${isAdmin ? `<span class="sms-owner-tag">${svg('users', 11)} ${escapeHtml(a.userName || a.username || '—')}</span>` : ''}
      </div>
      <div class="sms-card-right">
        <span class="sms-status-pill ${statusClass}">${statusLabel}</span>
        <span class="sms-time">${ago}</span>
      </div>
    </div>
    ${received ? `<div class="sms-code-bubble"><span class="sms-code-label">Código SMS</span><strong class="sms-code-value">${escapeHtml(a.smsCode || '')}</strong><button class="soft-btn sms-copy-code" data-code="${escapeHtml(a.smsCode || '')}">${svg('copy', 13)} Copiar</button></div>` : ''}
    ${!done ? `<div class="sms-card-actions">
      ${waiting ? `<span class="sms-wait-hint">${svg('clock', 13)} Aguardando código...</span>` : ''}
      ${received ? `<button class="primary-btn compact" data-sms-confirm="${escapeHtml(a.activationId)}">${svg('check', 13)} Confirmar e encerrar</button>` : ''}
      <button class="danger-btn" data-sms-cancel="${escapeHtml(a.activationId)}">${svg('x', 13)} Cancelar</button>
    </div>` : ''}
  </article>`;
}

// DDDs brasileiros (área) — opcional na compra do número virtual
const SMS_DDD_LIST = ['11','12','13','14','15','16','17','18','19','21','22','24','27','28','31','32','33','34','35','37','38','41','42','43','44','45','46','47','48','49','51','53','54','55','61','62','63','64','65','66','67','68','69','71','73','74','75','77','79','81','82','83','84','85','86','87','88','89','91','92','93','94','95','96','97','98','99'];

function smsView() {
  const isAdmin = current?.role === 'admin' && !dashboardData?.impersonating;
  const mine = a => isAdmin || a.userId === current.id;
  const myActive = smsActivations.filter(a => mine(a) && (a.status === 'waiting' || a.status === 'received'));
  const myHistory = smsActivations.filter(a => mine(a) && (a.status === 'confirmed' || a.status === 'cancelled'));
  const stats = [
    { label: 'Em andamento', value: myActive.length, icon: 'clock' },
    { label: 'Concluídos', value: myHistory.length, icon: 'check' },
    { label: 'Total', value: myActive.length + myHistory.length, icon: 'phone' },
  ];

  return `<section class="admin-section sms-page">
    ${pageBanner('NÚMERO VIRTUAL', 'Número do Facebook', isAdmin ? 'Compre um número virtual brasileiro e acompanhe as compras de toda a equipe.' : 'Compre um número virtual brasileiro. O código SMS chega em segundos.', 'phone')}
    ${isAdmin && smsBalance ? `<div class="page-toolbar"><div class="sms-balance-badge"><span class="sms-balance-label">${svg('wallet', 14)} Saldo SMS24</span><strong class="sms-balance-value">${escapeHtml(smsBalance.balanceFormatted || 'R$ 0,00')}</strong></div></div>` : ''}

    <div class="sms-stats">
      ${stats.map(s => `<div class="sms-stat"><span class="sms-stat-icon">${svg(s.icon, 15)}</span><div class="sms-stat-copy"><strong>${s.value}</strong><span>${s.label}</span></div></div>`).join('')}
    </div>

    <!-- COMPRAR NÚMERO -->
    <article class="panel sms-buy-panel">
      <div class="sms-buy-header">
        <span class="sms-buy-icon">${FB_ICON_SVG}</span>
        <div>
          <strong>Comprar número — Facebook</strong>
          <p>Escolha um DDD específico ou deixe em qualquer um. Chega em segundos e fica ativo por 20 minutos.</p>
        </div>
      </div>
      <div class="sms-perks">
        <span class="sms-perk">${svg('spark', 13)} Chega em segundos</span>
        <span class="sms-perk">${svg('clock', 13)} Ativo por 20 min</span>
        <span class="sms-perk">${svg('copy', 13)} Código copiável</span>
      </div>
      <form id="sms-buy-form" class="sms-buy-form">
        <label class="sms-ddd-field">
          <span class="sms-ddd-label">${svg('phone', 12)} DDD (opcional)</span>
          <select id="sms-ddd-select" class="sms-ddd-select">
            <option value="">Qualquer DDD</option>
            ${SMS_DDD_LIST.map(d => `<option value="${d}">DDD ${d}</option>`).join('')}
          </select>
        </label>
        <div class="login-error" id="sms-buy-error"></div>
        <button class="primary-btn sms-buy-btn" type="submit" id="sms-buy-btn">
          ${FB_ICON_SVG} Comprar número agora
        </button>
      </form>
    </article>

    <!-- ATIVAÇÕES EM ANDAMENTO -->
    <div class="section-title" style="margin-top:24px">
      <div><h2>Em andamento</h2><p>${myActive.length} ativação(ões) ativa(s)</p></div>
      ${myActive.length ? `<button class="soft-btn" id="sms-refresh-btn">${svg('clock', 13)} Atualizar status</button>` : ''}
    </div>
    <div id="sms-active-list" class="sms-list">
      ${myActive.length ? myActive.map(a => smsActivationCard(a, isAdmin)).join('') : `<div class="records-empty"><strong>Nenhuma ativação em andamento</strong><p>Compre um número acima para começar.</p></div>`}
    </div>

    <!-- HISTÓRICO -->
    ${myHistory.length ? `<div class="section-title" style="margin-top:24px"><div><h2>${isAdmin ? 'Histórico da equipe' : 'Histórico'}</h2><p>${myHistory.length} ativaç${myHistory.length > 1 ? 'ões' : 'ão'} concluída${myHistory.length > 1 ? 's' : ''}${isAdmin ? ' · quem comprou aparece em cada número' : ''}</p></div></div>
    <div class="sms-list sms-list-history">
      ${myHistory.map(a => smsActivationCard(a, isAdmin)).join('')}
    </div>` : ''}
  </section>`;
}

async function smsPollActive() {
  // Só ativações aguardando SMS; ao chegar o código, atualiza o card no local (sem refresh).
  const waiting = smsActivations.filter(a => a.status === 'waiting');
  if (!waiting.length) return;
  for (const a of waiting) {
    try {
      const r = await api(`/api/sms/status/${encodeURIComponent(a.activationId)}`, { headers: { 'X-CSRF-Token': csrf } });
      const updated = r.activation;
      if (updated.status !== a.status || updated.smsCode !== a.smsCode) {
        const idx = smsActivations.findIndex(x => x.activationId === a.activationId);
        if (idx >= 0) smsActivations[idx] = updated;
        // Atualiza card na UI sem re-renderizar tudo
        const card = document.querySelector(`[data-activation-id="${CSS.escape(a.activationId)}"]`);
        const isAdmin = current?.role === 'admin' && !dashboardData?.impersonating;
        if (card) card.outerHTML = smsActivationCard(updated, isAdmin);
        else if (activeView === 'sms') renderDashboard();
        if (updated.status === 'received' && a.status !== 'received') {
          notify(`Código recebido: ${updated.smsCode} · +${updated.phoneNumber}`);
        }
      }
    } catch {}
  }
}

function renderDashboard() {
  const isAdmin = current?.role === 'admin' && !dashboardData?.impersonating;
  if (!isAdmin && !['overview', 'links', 'settings', 'ranking', 'tutorial'].includes(activeView)) activeView = 'overview';
  const welcomeName = escapeHtml(current?.name?.split(' ')[0] || 'equipe');
  const pendingBadge = dashboardData?.pendingCount ? String(dashboardData.pendingCount) : '';
  const pageTitles = { overview: 'Visão geral', 'create-account': 'Criar conta', accounts: 'Contas registradas', rates: 'Valores por perfil', links: isAdmin ? 'Gestão de links' : 'Meus links', ranking: 'Ranking', access: 'Histórico de acessos', tutorial: 'Tutoriais', records: 'Registros', whatsapp: 'WhatsApp', sms: 'Número Virtual', settings: 'Configurações' };
  const page = activeView === 'overview' ? overviewView(isAdmin, welcomeName)
    : activeView === 'create-account' && isAdmin ? createAccountView()
    : activeView === 'accounts' && isAdmin ? registeredAccountsView()
    : activeView === 'rates' && isAdmin ? linkValuesView()
    : activeView === 'links' ? linkSection(isAdmin)
    : activeView === 'ranking' ? rankingView()
    : activeView === 'access' && isAdmin ? accessView()
    : activeView === 'tutorial' ? tutorialView()
    : activeView === 'records' && isAdmin ? recordsView()
    : activeView === 'whatsapp' && isAdmin ? whatsappView()
    : activeView === 'sms' ? smsView()
    : activeView === 'settings' ? settingsView()
    : overviewView(isAdmin, welcomeName);
  const navigation = isAdmin
    ? `${navItem('overview', 'Visão geral', 'grid')}${navItem('create-account', 'Criar conta', 'plus')}${navItem('accounts', 'Gestão de contas', 'users', String(members.filter(member => member.role !== 'admin').length))}${navItem('rates', 'Valores dos links', 'spark')}${navItem('links', 'Gestão de links', 'link', pendingBadge)}${navItem('ranking', 'Ranking', 'chart')}${navItem('tutorial', 'Tutoriais', 'play')}${navItem('access', 'Histórico de acessos', 'shield')}<div class="nav-divider"></div>${navItem('records', 'Registros', 'book')}${navItem('whatsapp', 'WhatsApp', 'whatsapp')}<div class="nav-divider"></div>${navItem('settings', 'Configurações', 'settings')}`
    : `${navItem('overview', 'Visão geral', 'grid')}${navItem('links', 'Meus links', 'link', pendingBadge)}${navItem('ranking', 'Ranking', 'chart')}${navItem('tutorial', 'Tutoriais', 'book')}<div class="nav-divider"></div>${navItem('settings', 'Configurações', 'settings')}`;
  app.innerHTML = `<div class="dashboard">${dashboardData?.impersonating ? `<div class="impersonate-banner" style="grid-column:1/-1"><span>Você está visualizando o espaço de <strong>${escapeHtml(current.name)}</strong>.</span><button class="soft-btn" id="return-admin">${svg('arrow', 13)} Voltar à administração</button></div>` : ''}<aside class="sidebar"><div class="sidebar-brand">${brand()}</div><div class="side-label">Espaço de trabalho</div><nav class="nav">${navigation}</nav><div class="sidebar-bottom"><div class="workspace-card"><div class="workspace-card-head"><span class="workspace-icon">${svg('wave', 15)}</span><strong>Operação organizada</strong></div><p>Links, equipe e resultados da Império Digital em um só lugar.</p></div><a class="num-virtual-btn" href="/numero-virtual" target="_blank" rel="noopener noreferrer"><svg width="16" height="16" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="16" fill="#1877F2"/><path fill="#fff" d="M21.5 20.5l.6-4H18V13c0-1.1.5-2.1 2.2-2.1H22V7.4s-1.6-.3-3.1-.3c-3.2 0-5.3 1.9-5.3 5.4V16.5h-3.5v4H13.6V31.8A16.1 16.1 0 0 0 16 32a16.1 16.1 0 0 0 2.4-.2V20.5h3.1z"/></svg> Número Virtual ${svg('arrow', 12)}</a><div class="side-profile">${avatarMarkup(current)}<span class="profile-copy"><strong>${escapeHtml(current?.name)}</strong><small>${isAdmin ? 'Administrador' : 'Membro da equipe'}</small></span><button class="icon-btn" title="Sair da conta" id="logout">${svg('logout', 15)}</button></div></div></aside><main class="main"><header class="topbar"><div class="breadcrumb">IMPÉRIO DIGITAL&nbsp; / &nbsp;<b>${pageTitles[activeView] || 'Visão geral'}</b></div><div class="top-actions"><span class="top-time">${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' }).format(new Date())}</span><div class="notification-wrap"><button class="notification-toggle" id="notification-toggle" title="Notificações">${svg('bell', 17)}<span id="notification-count" class="notification-count" ${unreadNotifications?'':'hidden'}>${unreadNotifications>9?'9+':unreadNotifications}</span></button><div class="notification-panel" id="notification-panel">${notificationMarkup()}</div></div></div></header><div class="page">${page}</div></main></div>`;
  if (activeView === 'overview') animateCounters();
  document.querySelector('#logout')?.addEventListener('click', logout);
  document.querySelector('#return-admin')?.addEventListener('click', returnAdmin);
  bindNotificationActions();
  const tutorialPlayer = document.querySelector('.tutorial-player');
  tutorialPlayer?.addEventListener('loadeddata', () => {
    tutorialPlayer.previousElementSibling?.setAttribute('hidden', '');
    tutorialPlayer.classList.add('is-ready');
  }, { once: true });
  const tutorialLightbox = document.querySelector('.tutorial-lightbox');
  const lightboxImage = tutorialLightbox?.querySelector('.tutorial-lightbox-image');
  const lightboxCaption = tutorialLightbox?.querySelector('.tutorial-lightbox-caption');
  document.querySelectorAll('[data-tutorial-image]').forEach(button => button.addEventListener('click', () => {
    if (!tutorialLightbox || !lightboxImage || typeof tutorialLightbox.showModal !== 'function') return;
    lightboxImage.src = button.dataset.tutorialImage;
    lightboxImage.alt = button.dataset.imageAlt || '';
    lightboxCaption?.querySelector('strong')?.replaceChildren(document.createTextNode(button.dataset.imageTitle || ''));
    lightboxCaption?.querySelector('span')?.replaceChildren(document.createTextNode(button.dataset.imageDescription || ''));
    tutorialLightbox.showModal();
  }));
  tutorialLightbox?.querySelector('.tutorial-lightbox-close')?.addEventListener('click', () => tutorialLightbox.close());
  tutorialLightbox?.addEventListener('click', event => { if (event.target === tutorialLightbox) tutorialLightbox.close(); });
  // SSO → Consulta de CNPJ
  document.querySelector('#open-cnpj-portal')?.addEventListener('click', async () => {
    const btn = document.querySelector('#open-cnpj-portal');
    btn.disabled = true;
    btn.innerHTML = `${svg('clock', 14)} Gerando acesso…`;
    try {
      const { token } = await api('/api/cnpj-token', { headers: { 'X-CSRF-Token': csrf } });
      window.open(`https://metaads-pi.vercel.app/?token=${encodeURIComponent(token)}`, '_blank', 'noopener');
    } catch (error) { notify(error.message); }
    finally {
      btn.disabled = false;
      btn.innerHTML = `${svg('arrow', 13)} Acessar`;
    }
  });
  document.querySelectorAll('[data-nav],[data-open-view]').forEach(button => button.addEventListener('click', async () => {
    const view = button.dataset.nav || button.dataset.openView;
    if (view === 'security') return notify('Sua sessão está protegida.');
    if (view === 'access' && isAdmin) { try { await fetchInsights(); } catch (error) { notify(error.message); } }
    activeView = view;
    renderDashboard();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
  document.querySelector('#create-user-form')?.addEventListener('submit', createAccount);
  document.querySelector('#admin-personal-rate-form')?.addEventListener('submit', saveAdminPersonalRate);
  document.querySelectorAll('[data-save-link-value]').forEach(button => button.addEventListener('click', () => saveLinkValue(button.dataset.saveLinkValue)));
  // Toggle per-link / daily fields
  document.querySelectorAll('[data-payment-mode]').forEach(radio => radio.addEventListener('change', () => {
    const userId = radio.dataset.paymentMode;
    const card = document.querySelector(`[data-rate-row="${CSS.escape(userId)}"]`);
    if (!card) return;
    const isDaily = radio.value === 'daily';
    card.querySelector('.lvc-fields-per-link')?.toggleAttribute('hidden', isDaily);
    card.querySelector('.lvc-fields-daily')?.toggleAttribute('hidden', !isDaily);
    card.querySelectorAll('.lvc-tab').forEach(tab => tab.classList.toggle('active', tab.querySelector('input')?.value === radio.value));
  }));
  document.querySelector('#profile-settings-form')?.addEventListener('submit', saveProfileSettings);
  document.querySelector('#password-settings-form')?.addEventListener('submit', savePasswordSettings);
  document.querySelectorAll('input[name="site-theme"]').forEach(input => input.addEventListener('change', event => {
    const theme = event.currentTarget.value === 'light' ? 'light' : 'dark';
    localStorage.setItem('eq_theme', theme); applyUiPreferences();
    document.querySelectorAll('.theme-option').forEach(option => option.classList.toggle('selected', option.querySelector('input')?.checked));
    notify(theme === 'light' ? 'Modo claro ativado.' : 'Modo escuro ativado.');
  }));
  document.querySelector('#compact-mode')?.addEventListener('change', event => {
    localStorage.setItem('eq_compact_mode', String(event.currentTarget.checked)); applyUiPreferences();
    notify(event.currentTarget.checked ? 'Layout compacto ativado.' : 'Layout padrão ativado.');
  });
  document.querySelector('#sound-mode')?.addEventListener('change', event => { localStorage.setItem('eq_sound_notifications',String(event.currentTarget.checked)); notify(event.currentTarget.checked?'Alertas sonoros ativados.':'Alertas sonoros desativados.'); if(event.currentTarget.checked) playNotificationSound(true); });
  document.querySelector('#test-notification-sound')?.addEventListener('click', () => playNotificationSound(true));
  document.querySelector('#activity-user-filter')?.addEventListener('change',async event=>{activityUserFilter=event.currentTarget.value;await fetchInsights();renderDashboard();});
  document.querySelector('#ranking-period')?.addEventListener('change',async event=>{rankingPeriod=event.currentTarget.value;await fetchInsights();renderDashboard();});
  document.querySelector('#access-user-filter')?.addEventListener('change',async event=>{accessUserFilter=event.currentTarget.value;await fetchInsights();renderDashboard();});
  document.querySelectorAll('[data-access-decision]').forEach(button=>button.addEventListener('click',async()=>{
    const decision=button.dataset.accessDecision;
    button.disabled=true;
    try { await api(`/api/access-requests/${encodeURIComponent(button.dataset.requestId)}`,{method:'POST',body:JSON.stringify({decision}),headers:{'X-CSRF-Token':csrf}}); await fetchInsights(); renderDashboard(); notify(decision==='approve'?'Acesso aprovado. A pessoa deve repetir o login no mesmo dispositivo e IP.':'Solicitação de acesso recusada.'); }
    catch(error){button.disabled=false;notify(error.message);}
  }));
  document.querySelector('#user-search')?.addEventListener('input', event => {
    const query = event.currentTarget.value.toLowerCase().trim();
    document.querySelector('#user-rows').innerHTML = memberRows(members.filter(member => `${member.name} ${member.username} ${member.email || ''} ${member.whatsappContact || ''}`.toLowerCase().includes(query)));
    bindUserActions();
  });
  document.querySelector('#choose-avatar')?.addEventListener('click', () => document.querySelector('#avatar-file').click());
  document.querySelector('#avatar-file')?.addEventListener('change', uploadAvatar);
  document.querySelector('#remove-avatar')?.addEventListener('click', removeAvatar);
  document.querySelector('#export-links')?.addEventListener('click', () => {
    const target = isAdmin && selectedLinkUser === 'all' ? { name: 'Toda a equipe', username: 'equipe' } : (isAdmin ? members.find(member => member.id === selectedLinkUser) : current);
    downloadLinksText(linkItems, target || current, isAdmin); notify('Arquivo TXT gerado.');
  });
  document.querySelector('#download-backup')?.addEventListener('click', async () => {
    try {
      const snapshot = await api('/api/admin/backup', { headers: { 'X-CSRF-Token': csrf } });
      const file = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const anchor = document.createElement('a'); anchor.href = URL.createObjectURL(file); anchor.download = `imperio-digital-backup-${new Date().toISOString().slice(0,10)}.json`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(anchor.href), 1000); notify('Backup baixado com sucesso.');
    } catch (error) { notify(error.message); }
  });
  document.querySelector('#link-user-filter')?.addEventListener('change', async event => { selectedLinkUser = event.currentTarget.value; await loadLinks(); });
  document.querySelector('#link-status-filter')?.addEventListener('change', event => { selectedLinkStatus = event.currentTarget.value; updateLinksUi(); });
  document.querySelector('#link-category-filter')?.addEventListener('change', event => { selectedLinkCategory = event.currentTarget.value; updateLinksUi(); });
  document.querySelector('#link-bm-filter')?.addEventListener('change', event => { selectedLinkBm = event.currentTarget.value; updateLinksUi(); });
  document.querySelector('#link-search-input')?.addEventListener('input', event => { linkSearchQuery = event.currentTarget.value; updateLinksUi(); });
  document.querySelector('#link-archive-toggle')?.addEventListener('click', async () => { showLinkArchive = !showLinkArchive; await loadLinks(); renderDashboard(); });
  document.querySelectorAll('[data-payout-user]').forEach(button=>button.addEventListener('click',async()=>{const target=payoutData.balances.find(item=>item.userId===button.dataset.payoutUser);if(!target||!confirm(`Registrar pagamento ilustrativo de ${money(target.balanceCents)} para ${target.name}? Os links aprovados sairão da lista ativa.`))return;try{await api('/api/payouts',{method:'POST',body:JSON.stringify({userId:target.userId})});notify('Pagamento ilustrativo registrado.');await refreshDashboardPreservingScroll()}catch(error){notify(error.message)}}));
  document.querySelector('#submit-link-form')?.addEventListener('submit', submitLink);
  document.querySelectorAll('[data-link-decision]').forEach(button => button.addEventListener('click', () => decideLink(button.dataset.id, button.dataset.linkDecision)));
  document.querySelectorAll('[data-link-reanalysis]').forEach(button => button.addEventListener('click', () => requestLinkReanalysis(button.dataset.linkReanalysis)));
  document.querySelectorAll('[data-link-archive]').forEach(button => button.addEventListener('click', async () => {
    if (!confirm('Arquivar este link aprovado? Ele continuará no histórico e no banco de dados.')) return;
    try { await api(`/api/links/${encodeURIComponent(button.dataset.linkArchive)}/archive`, { method: 'POST', body: '{}' }); notify('Link arquivado no histórico.'); await refreshDashboardPreservingScroll(); }
    catch (error) { notify(error.message); }
  }));
  document.querySelector('#copy-login')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(current.username); notify('Login copiado.'); } catch { notify(`Seu login é ${current.username}`); } });
  document.querySelector('#refresh-panel')?.addEventListener('click', async event => { event.preventDefault(); await refreshDashboardPreservingScroll(); notify('Painel atualizado.'); });
  if (activeView === 'accounts') bindUserActions();
  // ── Registros bindings ──────────────────────────────────────────────────
  document.querySelector('#bm-sale-price-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const error = document.querySelector('#bm-sale-price-error');
    const fields = new FormData(form);
    const bm250Cents = Math.round(Number(fields.get('bm250')) * 100);
    const bm2000Cents = Math.round(Number(fields.get('bm2000')) * 100);
    button.disabled = true; error.classList.remove('show');
    try {
      const result = await api('/api/admin/bm-sale-prices', { method: 'PATCH', body: JSON.stringify({ bm250Cents, bm2000Cents }) });
      bmSalePrices = result.bmSalePrices;
      const data = await api('/api/records', { headers: { 'X-CSRF-Token': csrf } });
      recordsData = data.records || []; approvedLinksData = data.approvedLinks || []; bmSalePrices = data.bmSalePrices || bmSalePrices;
      renderDashboard();
      notify('Preços de venda das BMs salvos. Lucros atualizados.');
    } catch (err) { error.textContent = err.message; error.classList.add('show'); }
    finally { button.disabled = false; }
  });
  document.querySelector('#record-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const btn = document.querySelector('#record-submit');
    const errorEl = document.querySelector('#record-form-error');
    const fields = new FormData(form);
    const type = document.querySelector('#records-type-grid input[name="rec-type"]:checked')?.value || 'other';
    const amount = fields.get('amount');
    const amountCents = amount ? Math.round(Number(amount) * 100) : null;
    const phone = (fields.get('phone') || '').trim().replace(/\D/g, '');
    const email = (fields.get('email') || '').trim();
    const description = (fields.get('description') || '').trim();
    const category = RECORD_TYPES[type]?.label || type;
    btn.disabled = true; errorEl.classList.remove('show');
    try {
      const record = await api('/api/records', { method: 'POST', body: JSON.stringify({ type, description, category, phone, email, amountCents }) });
      recordsData.unshift(record.record);
      renderDashboard();
      notify('Registro salvo.');
    } catch (err) { errorEl.textContent = err.message; errorEl.classList.add('show'); }
    finally { btn.disabled = false; }
  });
  document.querySelectorAll('.record-type-btn').forEach(label => label.addEventListener('click', () => {
    document.querySelectorAll('.record-type-btn').forEach(l => l.classList.remove('active'));
    label.classList.add('active');
    // Troca campos dinamicamente
    const typeKey = label.dataset.type;
    const t = RECORD_TYPES[typeKey];
    if (!t) return;
    const container = document.querySelector('#records-dynamic-fields');
    if (!container) return;
    container.innerHTML = recordFieldsMarkup(typeKey);
    const submit = document.querySelector('#record-submit');
    if (submit) submit.innerHTML = `${svg('plus', 14)} ${t.submitLabel || `Registrar ${t.label.toLowerCase()}`}`;
  }));
  // Set initial active type
  document.querySelector('.record-type-btn')?.click();
  document.querySelector('#records-period-filter')?.addEventListener('change', event => { recordsPeriod = event.currentTarget.value; renderDashboard(); });
  document.querySelector('#records-list')?.addEventListener('click', async event => {
    const btn = event.target.closest('[data-delete-record]');
    if (!btn) return;
    if (!confirm('Excluir este registro? Esta ação não pode ser desfeita.')) return;
    const id = btn.dataset.deleteRecord;
    try {
      await api(`/api/records/${encodeURIComponent(id)}`, { method: 'DELETE', body: '{}' });
      recordsData = recordsData.filter(r => r.id !== id);
      renderDashboard();
      notify('Registro excluído.');
    } catch (err) { notify(err.message); }
  });
  // ── WhatsApp bindings ───────────────────────────────────────────────────
  document.querySelector('#wa-add-btn')?.addEventListener('click', () => {
    const overlay = document.querySelector('#wa-add-modal');
    if (!overlay?.open) overlay?.showModal();
    document.body.classList.add('modal-open');
    document.querySelector('#wa-phone')?.focus();
  });
  const closeWaModal = () => { const overlay = document.querySelector('#wa-add-modal'); if (!overlay) return; if (overlay.open) overlay.close(); document.body.classList.remove('modal-open'); document.querySelector('#wa-add-form')?.reset(); document.querySelector('#wa-modal-error')?.classList.remove('show'); };
  document.querySelector('#wa-add-modal')?.addEventListener('cancel', event => { event.preventDefault(); closeWaModal(); });
  document.querySelector('#wa-modal-close')?.addEventListener('click', closeWaModal);
  document.querySelector('#wa-modal-cancel')?.addEventListener('click', closeWaModal);
  document.querySelector('#wa-add-modal')?.addEventListener('click', event => { if (event.target === event.currentTarget) closeWaModal(); });
  document.querySelector('#wa-add-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const btn = document.querySelector('#wa-modal-submit');
    const errEl = document.querySelector('#wa-modal-error');
    btn.disabled = true; errEl.classList.remove('show');
    try {
      const result = await api('/api/whatsapp', { method: 'POST', body: JSON.stringify({ phone: fields.get('phone'), label: fields.get('label'), groupName: fields.get('groupName'), userIds: fields.getAll('userIds') }) });
      whatsappData.unshift(result.number);
      closeWaModal();
      await refreshDashboardPreservingScroll();
      notify('Número adicionado.');
    } catch (err) { errEl.textContent = err.message; errEl.classList.add('show'); }
    finally { btn.disabled = false; }
  });
  document.querySelector('#wa-numbers-list')?.addEventListener('click', async event => {
    // Delete number
    const delBtn = event.target.closest('[data-wa-delete]');
    if (delBtn) {
      if (!confirm('Remover este número? Esta ação não pode ser desfeita.')) return;
      const id = delBtn.dataset.waDelete;
      try { await api(`/api/whatsapp/${encodeURIComponent(id)}`, { method: 'DELETE', body: '{}' }); whatsappData = whatsappData.filter(n => n.id !== id); await refreshDashboardPreservingScroll(); notify('Número removido.'); }
      catch (err) { notify(err.message); }
      return;
    }
    // Remove user assignment
    const removeBtn = event.target.closest('[data-wa-remove]');
    if (removeBtn) {
      const waId = removeBtn.dataset.waRemove;
      const uid = removeBtn.dataset.uid;
      try {
        await api(`/api/whatsapp/${encodeURIComponent(waId)}/remove`, { method: 'POST', body: JSON.stringify({ userId: uid }) });
        const num = whatsappData.find(n => n.id === waId);
        if (num) num.assignedUsers = (num.assignedUsers || []).filter(id => id !== uid);
        await refreshDashboardPreservingScroll();
        notify('Acesso removido e usuário notificado.');
      } catch (err) { notify(err.message); }
    }
  });
  document.querySelectorAll('[data-wa-assign-select]').forEach(sel => sel.addEventListener('change', async () => {
    const waId = sel.dataset.waAssignSelect;
    const uid = sel.value;
    if (!uid) return;
    sel.value = '';
    try {
      await api(`/api/whatsapp/${encodeURIComponent(waId)}/assign`, { method: 'POST', body: JSON.stringify({ userId: uid }) });
      const num = whatsappData.find(n => n.id === waId);
      if (num && !num.assignedUsers.includes(uid)) num.assignedUsers.push(uid);
      await refreshDashboardPreservingScroll();
      notify('Usuário atribuído e notificado.');
    } catch (err) { notify(err.message); }
  }));

  // ── SMS número virtual bindings ─────────────────────────────────────────
  document.querySelector('#sms-buy-form')?.addEventListener('submit', async event => {
    event.preventDefault();
    const btn = document.querySelector('#sms-buy-btn');
    const errEl = document.querySelector('#sms-buy-error');
    const ddd = document.querySelector('#sms-ddd-select')?.value || '';
    btn.disabled = true;
    btn.innerHTML = `${svg('clock', 14)} Comprando…`;
    errEl.classList.remove('show');
    try {
      const r = await api('/api/sms/buy', { method: 'POST', body: JSON.stringify({ ddd }), headers: { 'X-CSRF-Token': csrf } });
      smsActivations.unshift(r.activation);
      notify(`Número +${r.activation.phoneNumber} comprado! Aguardando código SMS…`);
      renderDashboard();
      // Inicia polling automático (checa o código a cada 3s)
      if (smsPollTimer) clearInterval(smsPollTimer);
      smsPollTimer = setInterval(smsPollActive, 3000);
      smsPollActive();
    } catch (err) { errEl.textContent = err.message; errEl.classList.add('show'); }
    finally { btn.disabled = false; btn.innerHTML = `${FB_ICON_SVG} Comprar número agora`; }
  });

  document.querySelector('#sms-refresh-btn')?.addEventListener('click', async () => {
    await smsPollActive();
    notify('Status atualizado.');
  });

  // Copiar número (DDD + número, sem o código do país) — cobre ativas e histórico
  document.querySelector('.sms-page')?.addEventListener('click', async event => {
    const copyPhone = event.target.closest('.sms-copy-phone');
    if (!copyPhone) return;
    try { await copyTextToClipboard(copyPhone.dataset.phone); notify('Número copiado!'); }
    catch { notify(copyPhone.dataset.phone); }
  });

  // Confirmar e cancelar por delegação
  document.querySelector('#sms-active-list')?.addEventListener('click', async event => {
    const confirmBtn = event.target.closest('[data-sms-confirm]');
    if (confirmBtn) {
      const id = confirmBtn.dataset.smsConfirm;
      try {
        await api(`/api/sms/confirm/${encodeURIComponent(id)}`, { method: 'POST', body: '{}', headers: { 'X-CSRF-Token': csrf } });
        const idx = smsActivations.findIndex(a => a.activationId === id);
        if (idx >= 0) smsActivations[idx].status = 'confirmed';
        notify('Ativação confirmada e encerrada.');
        renderDashboard();
      } catch (err) { notify(err.message); }
      return;
    }
    const cancelBtn = event.target.closest('[data-sms-cancel]');
    if (cancelBtn) {
      const id = cancelBtn.dataset.smsCancel;
      if (!confirm('Cancelar esta ativação? O número será devolvido ao pool.')) return;
      try {
        await api(`/api/sms/cancel/${encodeURIComponent(id)}`, { method: 'POST', body: '{}', headers: { 'X-CSRF-Token': csrf } });
        const idx = smsActivations.findIndex(a => a.activationId === id);
        if (idx >= 0) smsActivations[idx].status = 'cancelled';
        notify('Ativação cancelada.');
        renderDashboard();
      } catch (err) { notify(err.message); }
      return;
    }
    const copyBtn = event.target.closest('.sms-copy-code');
    if (copyBtn) {
      try { await copyTextToClipboard(copyBtn.dataset.code); notify('Código copiado!'); }
      catch { notify(copyBtn.dataset.code); }
    }
  });

  // Inicia/para polling quando na aba SMS
  if (activeView === 'sms') {
    if (smsPollTimer) clearInterval(smsPollTimer);
    const hasActive = smsActivations.some(a => a.status === 'waiting' || a.status === 'received');
    if (hasActive) { smsPollTimer = setInterval(smsPollActive, 3000); smsPollActive(); }
  } else {
    if (smsPollTimer) { clearInterval(smsPollTimer); smsPollTimer = null; }
  }
}
document.addEventListener('click', event => {
  if (event.target.closest?.('#retry-open')) { location.reload(); return; }
  const button = event.target.closest?.('[data-link-copy]');
  if (button) copyLinkForAdmin(button);
});
document.addEventListener('error', event => {
  const image = event.target;
  if (image?.matches?.('[data-avatar-image]')) { image.parentElement.classList.remove('has-photo'); image.remove(); }
}, true);
applyUiPreferences();
start();
