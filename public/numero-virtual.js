
/* ═══════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════ */
let csrfToken   = null;
let currentUser = null;
let isAdmin     = false;
let activations = [];
let pollTimer   = null;
let tickTimer   = null; // 1-second interval for countdown

const ACTIVE_DURATION_MS = 20 * 60 * 1000; // 20 min

/* ═══════════════════════════════════════════════════════
   HELPERS
═══════════════════════════════════════════════════════ */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g,
    c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

let toastTimer;
function toast(msg) {
  document.querySelector('#toastMsg').textContent = msg;
  document.querySelector('#toastEl').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => document.querySelector('#toastEl').classList.remove('show'), 2800);
}

async function apiFetch(path, opts = {}) {
  const headers = {
    ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
    ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    ...opts.headers
  };
  const r = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...opts, headers });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Erro ${r.status}`);
  return data;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // fallback
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    return true;
  }
}

// Copia o número no formato DDD + número, sem o código do país (55).
// Ex.: 5518920051668 → "18920051668"
function phoneToCopy(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  return digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
}

/* ── Timer helpers ── */
function remainingMs(a) {
  const created = new Date(a.createdAt).getTime();
  const elapsed = Date.now() - created;
  return Math.max(0, ACTIVE_DURATION_MS - elapsed);
}
function formatTime(ms) {
  if (ms <= 0) return 'Expirado';
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2,'0')}`;
}

/* ═══════════════════════════════════════════════════════
   RENDER
═══════════════════════════════════════════════════════ */
const FB_SVG = `<svg width="24" height="24" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="16" fill="#1877F2"/><path fill="#fff" d="M21.5 20.5l.6-4H18V13c0-1.1.5-2.1 2.2-2.1H22V7.4s-1.6-.3-3.1-.3c-3.2 0-5.3 1.9-5.3 5.4V16.5h-3.5v4H13.6V31.8A16.1 16.1 0 0 0 16 32a16.1 16.1 0 0 0 2.4-.2V20.5h3.1z"/></svg>`;
const STATUS_LABEL = { waiting:'Aguardando SMS', received:'Código recebido', confirmed:'Confirmado', cancelled:'Cancelado' };

function cardHtml(a) {
  const done    = a.status === 'confirmed' || a.status === 'cancelled';
  const rem     = done ? 0 : remainingMs(a);
  const pct     = Math.max(0, (rem / ACTIVE_DURATION_MS) * 100);
  const urgent  = rem > 0 && rem < 3 * 60 * 1000;
  const expired = rem === 0 && !done;
  const timeStr = done ? '' : formatTime(rem);

  return `
  <div class="act-card ${esc(a.status)}" data-id="${esc(a.activationId)}" data-created="${esc(a.createdAt)}">
    <div class="act-header">
      <div class="act-fb">${FB_SVG}</div>
      <div class="act-info">
        <div class="act-service">Facebook${a.ddd ? ' · DDD '+esc(a.ddd) : ''}</div>
        ${isAdmin ? `<span class="act-owner"><i class="ic ri-user-3-line"></i> ${esc(a.userName || a.username || '—')}</span>` : ''}
        <div class="act-phone-row">
          <span class="act-phone">+${esc(a.phoneNumber)}</span>
          <button class="copy-phone-btn" data-copy-phone="${esc(phoneToCopy(a.phoneNumber))}" title="Copiar número">
            <i class="ic ri-file-copy-line"></i> Copiar número
          </button>
        </div>
      </div>
      <div class="act-right">
        <span class="status-pill ${esc(a.status)}">${esc(STATUS_LABEL[a.status] || a.status)}</span>
        ${!done && timeStr ? `<span class="act-timer ${urgent?'urgent':expired?'expired':''}" data-timer="${esc(a.activationId)}">${timeStr}</span>` : ''}
      </div>
    </div>

    ${/* Timer bar */''}
    ${!done ? `
    <div class="timer-bar-wrap">
      <div class="timer-bar-track">
        <div class="timer-bar-fill ${urgent?'urgent':''}" data-bar="${esc(a.activationId)}" style="width:${pct.toFixed(1)}%"></div>
      </div>
    </div>` : ''}

    ${/* Code bubble */''}
    ${a.smsCode ? `
    <div class="code-bubble">
      <div>
        <span class="code-label">Código SMS recebido</span>
        <span class="code-value">${esc(a.smsCode)}</span>
      </div>
      <button class="copy-code-btn" data-copy-code="${esc(a.smsCode)}" data-id="${esc(a.activationId)}">
        <i class="ic ri-file-copy-line"></i> Copiar código
      </button>
    </div>` : ''}

    ${/* Actions */''}
    ${!done ? `
    <div class="act-actions">
      ${a.status === 'waiting' ? `<span class="wait-hint"><i class="ic ri-time-line"></i> Aguardando código SMS…</span>` : ''}
      ${a.status === 'received' ? `<button class="confirm-btn" data-confirm="${esc(a.activationId)}"><i class="ic ri-check-line"></i> Confirmar e encerrar</button>` : ''}
      <button class="cancel-btn" data-cancel="${esc(a.activationId)}"><i class="ic ri-close-line"></i> Cancelar</button>
    </div>` : ''}
  </div>`;
}

function renderAll() {
  const active  = activations.filter(a => a.status === 'waiting' || a.status === 'received');
  const history = activations.filter(a => a.status === 'confirmed' || a.status === 'cancelled');

  document.querySelector('#activeCount').textContent = `${active.length} ativação(ões) ativa(s)`;
  document.querySelector('#activeList').innerHTML = active.length
    ? active.map(cardHtml).join('')
    : `<div class="empty-box"><strong>Nenhuma ativação em andamento</strong><p>Compre um número acima para começar.</p></div>`;

  const histSec = document.querySelector('#histSection');
  if (history.length) {
    histSec.hidden = false;
    document.querySelector('#histCount').textContent = `${history.length} concluída(s)`;
    document.querySelector('#histList').innerHTML = history.map(cardHtml).join('');
  } else {
    histSec.hidden = true;
  }

  // Manage polling
  if (active.length) {
    if (!pollTimer) pollTimer = setInterval(pollAll, 3000);
    if (!tickTimer) tickTimer = setInterval(tickTimers, 1000);
  } else {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
  }
}

/* ── Tick timers (1-second countdown) ── */
function tickTimers() {
  const active = activations.filter(a => a.status === 'waiting' || a.status === 'received');
  for (const a of active) {
    const rem    = remainingMs(a);
    const pct    = Math.max(0, (rem / ACTIVE_DURATION_MS) * 100);
    const urgent = rem > 0 && rem < 3 * 60 * 1000;
    const timeStr = formatTime(rem);

    const timerEl = document.querySelector(`[data-timer="${CSS.escape(a.activationId)}"]`);
    const barEl   = document.querySelector(`[data-bar="${CSS.escape(a.activationId)}"]`);

    if (timerEl) {
      timerEl.textContent = timeStr;
      timerEl.className   = `act-timer ${urgent ? 'urgent' : rem === 0 ? 'expired' : ''}`;
    }
    if (barEl) {
      barEl.style.width = pct.toFixed(1) + '%';
      barEl.className   = `timer-bar-fill ${urgent ? 'urgent' : ''}`;
    }
  }
}

/* ═══════════════════════════════════════════════════════
   POLL
═══════════════════════════════════════════════════════ */
async function pollAll() {
  // Só consulta ativações aguardando SMS; ao receber o código, para de consultar e atualiza o card ali mesmo.
  const waiting = activations.filter(a => a.status === 'waiting');
  if (!waiting.length) return;
  for (const a of waiting) {
    try {
      const r   = await apiFetch(`/api/sms/status/${encodeURIComponent(a.activationId)}`);
      const upd = r.activation;
      if (upd.status !== a.status || upd.smsCode !== a.smsCode) {
        const idx = activations.findIndex(x => x.activationId === a.activationId);
        if (idx >= 0) activations[idx] = upd;

        const stillActive = upd.status === 'waiting' || upd.status === 'received';
        const card = document.querySelector(`[data-id="${CSS.escape(a.activationId)}"]`);
        if (stillActive && card) card.outerHTML = cardHtml(upd); // atualização instantânea no local
        else renderAll();                                        // saiu da lista ativa → re-render

        if (upd.status === 'received' && a.status !== 'received') {
          toast(`Código recebido: ${upd.smsCode} (+${upd.phoneNumber})`);
        }
      }
    } catch {}
  }
}

/* ═══════════════════════════════════════════════════════
   ENTER APP
═══════════════════════════════════════════════════════ */
async function enterApp(user, csrf) {
  currentUser = user;
  csrfToken   = csrf || null;
  isAdmin     = user.role === 'admin';

  document.querySelector('#gate').hidden      = true;
  document.querySelector('#appShell').hidden  = false;
  document.querySelector('#topbarUser').textContent = user.name || user.username || '';

  try {
    const r = await apiFetch('/api/sms/history');
    activations = r.activations || [];
  } catch { activations = []; }

  if (user.role === 'admin') {
    try {
      const b = await apiFetch('/api/sms/balance');
      document.querySelector('#balanceVal').textContent = b.balanceFormatted || 'R$ 0,00';
      document.querySelector('#balanceWrap').hidden = false;
    } catch {}
  }

  renderAll();
}

/* ═══════════════════════════════════════════════════════
   BOOTSTRAP
═══════════════════════════════════════════════════════ */
async function bootstrap() {
  // Tenta a sessão com timeout de 5s
  let entered = false;
  try {
    const ctrl = new AbortController();
    const tId  = setTimeout(() => ctrl.abort(), 5000);
    const r    = await fetch('/api/session', {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: ctrl.signal
    });
    clearTimeout(tId);
    if (r.ok) {
      const sess = await r.json().catch(() => ({}));
      if (sess && sess.user) {
        csrfToken = sess.csrf || null;
        entered = true;
        try { await enterApp(sess.user, sess.csrf); } catch { entered = false; }
      }
    }
  } catch (_) {}

  if (!entered) showBlocked();
}

function showBlocked() {
  const c = document.querySelector('#gateChecking');
  const b = document.querySelector('#gateBlocked');
  if (c) c.hidden = true;
  if (b) b.hidden = false;
}

/* ═══════════════════════════════════════════════════════
   EVENTS
═══════════════════════════════════════════════════════ */
// DDDs brasileiros (área) — opcional na compra
const DDD_LIST = ['11','12','13','14','15','16','17','18','19','21','22','24','27','28','31','32','33','34','35','37','38','41','42','43','44','45','46','47','48','49','51','53','54','55','61','62','63','64','65','66','67','68','69','71','73','74','75','77','79','81','82','83','84','85','86','87','88','89','91','92','93','94','95','96','97','98','99'];
(function fillDddOptions() {
  const sel = document.querySelector('#dddSelect');
  if (!sel) return;
  for (const d of DDD_LIST) {
    const opt = document.createElement('option');
    opt.value = d; opt.textContent = 'DDD ' + d;
    sel.appendChild(opt);
  }
})();

// Buy form
document.querySelector('#buyForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn   = document.querySelector('#buyBtn');
  const errEl = document.querySelector('#buyErr');
  const ddd   = document.querySelector('#dddSelect')?.value || '';
  btn.disabled = true;
  errEl.classList.remove('show');
  try {
    const r = await apiFetch('/api/sms/buy', { method: 'POST', body: JSON.stringify({ ddd }) });
    activations.unshift(r.activation);
    toast(`+${r.activation.phoneNumber} comprado! Aguardando código (20 min)…`);
    renderAll();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.add('show');
  } finally {
    btn.disabled = false;
  }
});

// Refresh button
document.querySelector('#refreshBtn').addEventListener('click', async () => {
  await pollAll();
  toast('Status atualizado.');
});

// Delegation: all card actions
document.addEventListener('click', async e => {
  // Copy phone
  const cpPhone = e.target.closest('[data-copy-phone]');
  if (cpPhone) {
    await copyText(cpPhone.dataset.copyPhone);
    cpPhone.classList.add('copied');
    cpPhone.innerHTML = `<i class="ic ri-check-line"></i> Copiado!`;
    setTimeout(() => {
      cpPhone.classList.remove('copied');
      cpPhone.innerHTML = `<i class="ic ri-file-copy-line"></i> Copiar número`;
    }, 2000);
    toast('Número copiado!');
    return;
  }

  // Copy code
  const cpCode = e.target.closest('[data-copy-code]');
  if (cpCode) {
    await copyText(cpCode.dataset.copyCode);
    cpCode.classList.add('copied');
    cpCode.innerHTML = `<i class="ic ri-check-line"></i> Copiado!`;
    setTimeout(() => {
      cpCode.classList.remove('copied');
      cpCode.innerHTML = `<i class="ic ri-file-copy-line"></i> Copiar código`;
    }, 2000);
    toast('Código copiado!');
    return;
  }

  // Confirm
  const confirmBtn = e.target.closest('[data-confirm]');
  if (confirmBtn) {
    const id = confirmBtn.dataset.confirm;
    try {
      await apiFetch(`/api/sms/confirm/${encodeURIComponent(id)}`, { method: 'POST', body: '{}' });
      const idx = activations.findIndex(a => a.activationId === id);
      if (idx >= 0) activations[idx].status = 'confirmed';
      toast('Ativação confirmada e encerrada!');
      renderAll();
    } catch (err) { toast(err.message); }
    return;
  }

  // Cancel
  const cancelBtn = e.target.closest('[data-cancel]');
  if (cancelBtn) {
    if (!confirm('Cancelar esta ativação? O número será devolvido ao pool.')) return;
    const id = cancelBtn.dataset.cancel;
    try {
      await apiFetch(`/api/sms/cancel/${encodeURIComponent(id)}`, { method: 'POST', body: '{}' });
      const idx = activations.findIndex(a => a.activationId === id);
      if (idx >= 0) activations[idx].status = 'cancelled';
      toast('Ativação cancelada.');
      renderAll();
    } catch (err) { toast(err.message); }
  }
});

// Logout
document.querySelector('#logoutBtn').addEventListener('click', async () => {
  if (pollTimer) clearInterval(pollTimer);
  if (tickTimer) clearInterval(tickTimer);
  try { await apiFetch('/api/logout', { method: 'POST', body: '{}' }); } catch {}
  location.href = '/';
});

bootstrap();
// Fallback: se após 6s ainda mostrar "Verificando", força bloqueio
setTimeout(() => {
  const c = document.querySelector('#gateChecking');
  if (c && !c.hidden) showBlocked();
}, 6000);
