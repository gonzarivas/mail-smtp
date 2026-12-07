const state = {
  setupComplete: false,
  token: localStorage.getItem('admin_token') || '',
  admin: null,
  overview: null,
  apiKeyOnce: localStorage.getItem('api_key_once') || '',
  wizard: {
    step: 1,
    path: 'coolify', // coolify | provider
    provider: 'coolify',
    smtpHost: 'mail',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    useEnvPass: true,
    domain: '',
    fromLocalPart: 'noreply',
    fromName: 'Correo API',
    adminEmail: '',
    adminPassword: '',
    skipVerify: false,
    dnsSuggest: null,
    dnsCheck: null,
    verified: false,
    verifyError: '',
    deploy: null,
    expressMode: false,
    preflight: null,
    preflightLoading: false,
    dashboardUrl: '',
    apiUrl: '',
    cpanelMode: 'token', // token | manual
    cpanelUrl: '',
    cpanelUser: '',
    cpanelToken: '',
    cpanelSelfSigned: false,
    cpanelDiscoveredDomains: [],
    cpanelDiscoveredEmails: [],
    cpanelSenderMode: 'auto', // auto | existing
    cpanelExistingEmail: '',
    cpanelExistingPass: '',
  },
  dashTab: 'api',
  apiMode: 'http', // http | smtp
  addingProvider: false,
  envMenuOpen: false,
  apiOp: 'send',
  lang: 'curl',
  authStyle: 'bearer', // bearer | apikey
  dnsBundle: null,
  dnsLoading: false,
  logs: [],
  logsLoading: false,
  logsLoaded: false,
  logsFilter: 'all', // all | sent | error
  logsQuery: '',
  testResult: null,
  confirmRevokeId: null,
  revealedKeys: {},
  keyNameDraft: '',
  keyScopeDraft: 'full',
  webhookSecretRevealed: '',
  webhookTestResult: null,
  factoryReset: {
    open: false,
    code: '',
    typedCode: '',
    typedPhrase: '',
    wipeLocalMailServer: true,
  },
  settingsMode: null, // coolify | cpanel | custom
  settingsVerify: null,
  cpanel: {
    url: '',
    user: '',
    token: '',
    result: null,
  },
  cpanelMail: {
    loading: false,
    loaded: false,
    domains: [],
    emails: [],
    query: '',
    rowAction: null, // { type: 'use-smtp' | 'password' | 'delete' | 'smtp-guide', email }
    dkimResult: null,
    smtpGuide: {
      email: '',
      loading: false,
      data: null,
      lang: 'env', // env | node | laravel | python | php | client
      showPassword: false,
    },
  },
  hub: {
    subTab: 'accounts', // accounts | aliases | backup
    loaded: false,
    loading: false,
    domains: [],
    collectorEmail: '',
    mailboxes: [],
    aliases: [],
    imap: null,
    mxCheck: null,
    messages: [],
    selectedMsgId: null,
    selectedMsg: null,
    inboxKindFilter: 'all', // all | mask | real
    inboxAddressFilter: '', // '' | alias email | real mailbox email
    inboxFilterAlias: '', // legacy alias filter (kept in sync with address when mask)
    inboxSource: 'collector',
    realInboxLoading: false,
    realInboxes: {}, // { [email]: Message[] }
    realInboxMessages: [],
    realSelectedUid: null,
    realSelectedMsg: null,
    selectedUnifiedKey: null, // mask:id | real:email:uid
    replyComposerOpen: false,
    rowAction: null, // { kind: 'alias-del' | 'mb-pw' | 'mb-del' | 'mb-fwd', email }
    selectedMailboxes: [],
    bulkForwardTo: '',
    bulkReverseAlias: true,
    bulkTagSubject: true,
    restoreReport: null,
    backupJsonText: '',
  },
  domainsUi: {
    loaded: false,
    loading: false,
    items: [],
    discovered: [],
    showAddForm: false,
    prefillDomain: '',
    confirmDelete: null,
  },
};

const app = document.getElementById('app');

/* ============================================================================
   ICONS (Lucide-style crisp inline SVGs)
   ============================================================================ */
const ICONS = {
  send: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`,
  server: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="8" x="2" y="2" rx="2" ry="2"/><rect width="20" height="8" x="2" y="14" rx="2" ry="2"/><line x1="6" x2="6.01" y1="6" y2="6"/><line x1="6" x2="6.01" y1="18" y2="18"/></svg>`,
  cloud: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
  mail: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`,
  globe: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`,
  key: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/></svg>`,
  code: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  list: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/></svg>`,
  sliders: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`,
  shield: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/></svg>`,
  check: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  checkCircle: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
  alert: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>`,
  info: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`,
  copy: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  refresh: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>`,
  logout: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>`,
  eye: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>`,
  arrowRight: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
  arrowLeft: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>`,
  plus: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>`,
  search: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  x: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  plug: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>`,
  inbox: `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
  reply: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>`,
  download: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>`,
  upload: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>`,
  trash: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
  chevronDown: `<svg class="ico ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
};

const EXTERNAL_PROVIDERS = [
  { id: 'custom', name: 'Personalizado', host: 'smtp.tudominio.com' },
  { id: 'gmail', name: 'Gmail / Workspace', host: 'smtp.gmail.com' },
  { id: 'outlook', name: 'Outlook / M365', host: 'smtp.office365.com' },
  { id: 'sendgrid', name: 'SendGrid', host: 'smtp.sendgrid.net' },
  { id: 'mailgun', name: 'Mailgun', host: 'smtp.mailgun.org' },
  { id: 'ses', name: 'Amazon SES', host: 'email-smtp.*.amazonaws.com' },
];

const LANG_LABELS = {
  curl: 'cURL',
  javascript: 'JavaScript',
  react: 'React / Next.js',
  node: 'Node.js',
  python: 'Python',
  php: 'PHP',
  csharp: 'C#',
};

/* ============================================================================
   UTILITIES
   ============================================================================ */
function toast(message, type = 'success') {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  const icon = type === 'error' ? ICONS.alert : type === 'info' ? ICONS.info : ICONS.checkCircle;
  el.className = `toast ${type} show`;
  el.innerHTML = `<span class="toast-ico">${icon}</span><span class="toast-msg">${esc(message)}</span>`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 3800);
}

function confirmDialog({
  title = 'Confirmar',
  message = '¿Seguro que quieres continuar?',
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = true,
} = {}) {
  return new Promise((resolve) => {
    document.getElementById('ui-confirm-modal')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'ui-confirm-modal';
    overlay.className = 'ui-modal-overlay';
    overlay.innerHTML = `
      <div class="ui-modal ${danger ? 'is-danger' : ''}" role="dialog" aria-modal="true" aria-labelledby="ui-confirm-title">
        <div class="ui-modal-ico">${danger ? ICONS.trash : ICONS.alert}</div>
        <div class="ui-modal-body">
          <h3 id="ui-confirm-title">${esc(title)}</h3>
          <p>${esc(message)}</p>
        </div>
        <div class="ui-modal-actions">
          <button type="button" class="btn btn-secondary" data-ui-confirm="no">${esc(cancelLabel)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'}" data-ui-confirm="yes">${esc(confirmLabel)}</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-open'));

    const finish = (ok) => {
      overlay.classList.remove('is-open');
      const cleanup = () => {
        overlay.remove();
        document.removeEventListener('keydown', onKey);
        resolve(ok);
      };
      overlay.addEventListener('transitionend', cleanup, { once: true });
      setTimeout(cleanup, 220);
    };

    const onKey = (e) => {
      if (e.key === 'Escape') finish(false);
      if (e.key === 'Enter') finish(true);
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) finish(false);
    });
    overlay.querySelector('[data-ui-confirm="no"]')?.addEventListener('click', () => finish(false));
    overlay.querySelector('[data-ui-confirm="yes"]')?.addEventListener('click', () => finish(true));
    document.addEventListener('keydown', onKey);
    overlay.querySelector('[data-ui-confirm="yes"]')?.focus();
  });
}

async function copyToClipboard(text, btn, successMsg = 'Copiado al portapapeles') {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    if (btn) {
      const prev = btn.innerHTML;
      btn.classList.add('copied');
      btn.innerHTML = btn.classList.contains('icon-btn')
        ? ICONS.check
        : `${ICONS.check} Copiado`;
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => {
        btn.classList.remove('copied');
        btn.innerHTML = prev;
      }, 1800);
    }
    toast(successMsg, 'success');
  } catch {
    toast('No se pudo copiar automáticamente', 'error');
  }
}

function setBtnLoading(btn, loading, label) {
  if (!btn) return;
  if (loading) {
    btn.dataset.prevHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> ${esc(label || 'Procesando…')}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.prevHtml) {
      btn.innerHTML = btn.dataset.prevHtml;
      delete btn.dataset.prevHtml;
    }
  }
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers, credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Error ${res.status}`);
    err.data = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return new Intl.DateTimeFormat('es', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function passwordScore(pw) {
  if (!pw) return { level: 0, label: 'Mínimo 8 caracteres' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  const level = pw.length < 8 ? 1 : Math.min(4, Math.max(2, score));
  const labels = {
    1: 'Demasiado corta (mín. 8)',
    2: 'Aceptable',
    3: 'Buena',
    4: 'Segura',
  };
  return { level, label: labels[level] };
}

function publicBase() {
  const raw = state.overview?.publicUrl || window.location.origin;
  return String(raw || '').replace(/^(https:\/\/[^/]+):3000$/i, '$1');
}

function cleanDomain(raw) {
  return (raw || '').trim().replace(/^https?:\/\//, '').replace(/\/.*/, '').toLowerCase();
}

function fromEmailPreview() {
  const w = state.wizard;
  const domain = cleanDomain(w.domain);
  if (!domain || !w.fromLocalPart) return `${w.fromLocalPart || 'noreply'}@${domain || 'tudominio.com'}`;
  return `${w.fromLocalPart.trim()}@${domain}`;
}

function renderSkeletonTable(rows = 5, cols = 4) {
  const widths = ['38%', '22%', '16%', '24%', '18%'];
  return `
    <div class="skel-table" aria-busy="true" aria-label="Cargando datos">
      <div class="skel-table-head">
        ${Array.from({ length: cols }, (_, i) => `<span class="skel skel-th" style="width:${widths[i % widths.length]}"></span>`).join('')}
      </div>
      ${Array.from({ length: rows }, (_, r) => `
        <div class="skel-table-row">
          ${Array.from({ length: cols }, (__, c) => `
            <span class="skel skel-td ${c === cols - 1 ? 'skel-pill' : ''}" style="width:${c === 0 ? (r % 2 === 0 ? '42%' : '34%') : widths[c % widths.length]}"></span>
          `).join('')}
        </div>
      `).join('')}
    </div>
  `;
}

function renderSkeletonInbox() {
  return `
    <div class="inbox-split skel-inbox-wrap" aria-busy="true" aria-label="Cargando bandeja">
      <div class="inbox-list" style="padding:.65rem;display:flex;flex-direction:column;gap:.55rem">
        ${Array.from({ length: 5 }, (_, i) => `
          <div class="skel-inbox-item">
            <div style="display:flex;justify-content:space-between;gap:.5rem">
              <span class="skel" style="height:12px;width:${i % 2 === 0 ? '48%' : '38%'}"></span>
              <span class="skel" style="height:10px;width:22%"></span>
            </div>
            <span class="skel" style="height:13px;width:${i % 2 === 0 ? '78%' : '64%'}"></span>
            <span class="skel skel-pill" style="height:18px;width:36%"></span>
          </div>
        `).join('')}
      </div>
      <div class="inbox-reader" style="padding:1.25rem;display:flex;flex-direction:column;gap:.85rem">
        <span class="skel" style="height:20px;width:54%"></span>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:.55rem;padding:.75rem;border:1px solid var(--line);border-radius:var(--radius-sm)">
          <span class="skel" style="height:12px;width:82%"></span>
          <span class="skel" style="height:12px;width:70%"></span>
          <span class="skel" style="height:12px;width:65%"></span>
          <span class="skel" style="height:12px;width:50%"></span>
        </div>
        <div style="display:flex;flex-direction:column;gap:.55rem;padding-top:.4rem">
          <span class="skel" style="height:12px;width:94%"></span>
          <span class="skel" style="height:12px;width:88%"></span>
          <span class="skel" style="height:12px;width:76%"></span>
          <span class="skel" style="height:12px;width:60%"></span>
        </div>
      </div>
    </div>
  `;
}

function renderSkeletonDns() {
  return `
    <div class="skel-stack" aria-busy="true" aria-label="Consultando registros DNS">
      <div class="skel-box" style="display:flex;align-items:center;justify-content:space-between;gap:1rem">
        <div style="display:flex;flex-direction:column;gap:.45rem;flex:1">
          <span class="skel" style="height:16px;width:36%"></span>
          <span class="skel" style="height:12px;width:64%"></span>
        </div>
        <span class="skel skel-pill" style="height:32px;width:96px"></span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65rem">
        ${Array.from({ length: 4 }, () => `
          <div class="skel-box" style="display:flex;flex-direction:column;gap:.45rem">
            <span class="skel" style="height:13px;width:45%"></span>
            <span class="skel" style="height:11px;width:85%"></span>
          </div>
        `).join('')}
      </div>
      ${renderSkeletonTable(4, 4)}
    </div>
  `;
}

function renderSkeletonHub() {
  return `
    <div class="card">
      <div class="card-header">
        <div style="flex:1;display:flex;flex-direction:column;gap:.45rem">
          <span class="skel" style="height:18px;width:240px"></span>
          <span class="skel" style="height:12px;width:420px;max-width:90%"></span>
        </div>
      </div>
      <div class="card-body">
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.85rem;max-width:760px">
          <span class="skel" style="height:40px;width:100%"></span>
          <span class="skel" style="height:40px;width:100%"></span>
        </div>
        <span class="skel mt-2" style="height:38px;width:190px;display:block"></span>
      </div>
    </div>
    <div class="card">
      <div class="card-header">
        <span class="skel" style="height:18px;width:210px"></span>
      </div>
      ${renderSkeletonTable(4, 4)}
    </div>
  `;
}

function renderSkeletonSmtpGuide(email, standalone = false) {
  return `
    <div class="smtp-guide-panel" aria-busy="true" aria-label="Cargando configuración SMTP">
      <div class="smtp-guide-head">
        <div>
          <strong>Configuración SMTP directo (sin usar esta API) · <code>${esc(email || 'activo')}</code></strong>
          <p>Obteniendo servidor y puertos exactos…</p>
        </div>
        ${standalone ? '' : `<button type="button" class="btn btn-secondary btn-sm" data-cp-cancel>${ICONS.x} Cerrar</button>`}
      </div>
      <div class="smtp-guide-grid">
        ${Array.from({ length: 6 }, () => `
          <div class="smtp-guide-item">
            <span class="skel" style="height:10px;width:48%"></span>
            <span class="skel" style="height:16px;width:78%;margin-top:.2rem"></span>
          </div>
        `).join('')}
      </div>
      <div style="display:flex;gap:.4rem;flex-wrap:wrap">
        ${Array.from({ length: 6 }, () => `<span class="skel" style="height:28px;width:96px;border-radius:7px"></span>`).join('')}
      </div>
      <div class="code-window">
        <div class="code-window-bar">
          <span class="skel skel-dark" style="height:12px;width:210px"></span>
          <span class="skel skel-dark" style="height:24px;width:100px;border-radius:6px"></span>
        </div>
        <div style="padding:1rem;display:flex;flex-direction:column;gap:.55rem">
          <span class="skel skel-dark" style="height:12px;width:62%"></span>
          <span class="skel skel-dark" style="height:12px;width:48%"></span>
          <span class="skel skel-dark" style="height:12px;width:74%"></span>
          <span class="skel skel-dark" style="height:12px;width:55%"></span>
          <span class="skel skel-dark" style="height:12px;width:68%"></span>
        </div>
      </div>
    </div>
  `;
}

function renderBrand(subtitle = 'SMTP Mail API') {
  return `
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">${ICONS.send}</div>
      <div class="brand-text">
        <strong>Correo API</strong>
        <span>${esc(subtitle)}</span>
      </div>
    </div>
  `;
}

function bindPasswordToggles(root = app) {
  root.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.togglePw);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.innerHTML = showing ? ICONS.eye : ICONS.eyeOff;
      btn.setAttribute('aria-label', showing ? 'Mostrar contraseña' : 'Ocultar contraseña');
    });
  });
}

/* ============================================================================
   API OPERATIONS CATALOG, CODE EXAMPLES & SAFE SYNTAX HIGHLIGHTER
   ============================================================================ */
function apiSampleDomain() {
  const from = state.overview?.settings?.fromEmail || '';
  if (from.includes('@')) return from.split('@')[1].trim().toLowerCase();
  if (state.hub?.domains?.length) return state.hub.domains[0];
  return 'tudominio.com';
}

function getApiOperations() {
  const dom = apiSampleDomain();
  const from = state.overview?.settings?.fromEmail || `noreply@${dom}`;

  return [
    {
      id: 'send',
      group: 'Envío',
      label: 'Enviar correo',
      method: 'POST',
      path: '/api/mail/send',
      description: 'Envía un correo transaccional o HTML usando tu proveedor SMTP activo (Coolify, cPanel o externo).',
      payload: {
        from,
        fromName: state.overview?.settings?.fromName || 'Mi Empresa',
        to: 'destino@ejemplo.com',
        subject: 'Hola desde Correo API',
        html: `<h1>Funciona</h1><p>Enviado desde ${from}.</p>`,
        text: `Funciona. Enviado desde ${from}.`,
      },
      response: { ok: true, messageId: `<abc123@${dom}>` },
      fields: [
        { name: 'to', type: 'string | string[]', req: 'Requerido', reqKind: 'info', desc: 'Dirección o lista de destinatarios válidos.' },
        { name: 'cc', type: 'string | string[]', req: 'Opcional', reqKind: 'neutral', desc: 'Copia visible (uno o varios correos).' },
        { name: 'bcc', type: 'string | string[]', req: 'Opcional', reqKind: 'neutral', desc: 'Copia oculta (uno o varios correos).' },
        { name: 'subject', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Asunto del correo (máximo 200 caracteres).' },
        { name: 'html', type: 'string', req: 'html o text', reqKind: 'neutral', desc: 'Contenido en formato HTML del mensaje.' },
        { name: 'text', type: 'string', req: 'html o text', reqKind: 'neutral', desc: 'Versión en texto plano (recomendada junto con HTML).' },
        { name: 'attachments', type: 'object[]', req: 'Opcional', reqKind: 'neutral', desc: 'Hasta 10 adjuntos (máx. 15 MB total): { filename, content (base64 o data URI), contentType?, encoding?, cid? }.' },
        { name: 'from', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: `Correo remitente de cualquiera de tus dominios configurados (default: ${from}).` },
        { name: 'fromName', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Nombre visible del remitente.' },
        { name: 'replyTo', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Correo alternativo al que llegarán las respuestas.' },
      ],
    },
    {
      id: 'send-attachments',
      group: 'Envío',
      label: 'Con CC, BCC y adjunto',
      method: 'POST',
      path: '/api/mail/send',
      description: 'Envía un correo con copia (CC), copia oculta (BCC) y uno o varios archivos adjuntos en base64 (PDF, imágenes, CSV, etc.).',
      payload: {
        from,
        fromName: state.overview?.settings?.fromName || 'Mi Empresa',
        to: 'cliente@ejemplo.com',
        cc: ['ventas@ejemplo.com'],
        bcc: ['archivo@ejemplo.com'],
        subject: 'Factura #1042 adjunta',
        html: '<p>Hola, adjuntamos tu comprobante en formato PDF.</p>',
        attachments: [
          {
            filename: 'comprobante.txt',
            content: 'SG9sYSBkZXNkZSBDb3JyZW8gQVBJ',
            encoding: 'base64',
            contentType: 'text/plain',
          },
        ],
      },
      response: { ok: true, messageId: `<abc456@${dom}>` },
      fields: [
        { name: 'to', type: 'string | string[]', req: 'Requerido', reqKind: 'info', desc: 'Destinatario(s) principal(es).' },
        { name: 'cc', type: 'string | string[]', req: 'Opcional', reqKind: 'neutral', desc: 'Copia visible (string o array de correos).' },
        { name: 'bcc', type: 'string | string[]', req: 'Opcional', reqKind: 'neutral', desc: 'Copia oculta (string o array de correos).' },
        { name: 'attachments[].filename', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Nombre del archivo que verá el destinatario (ej. factura.pdf).' },
        { name: 'attachments[].content', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Contenido en base64 (o data URI "data:application/pdf;base64,...") o texto utf8.' },
        { name: 'attachments[].encoding', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: '"base64" (default) o "utf8".' },
        { name: 'attachments[].contentType', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'MIME type (ej. application/pdf, image/png). Se detecta automático si usas data URI.' },
        { name: 'attachments[].cid', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Content-ID para incrustar imágenes inline en HTML (<img src="cid:logo">).' },
      ],
    },
    {
      id: 'create-alias',
      group: 'Máscaras',
      label: 'Crear máscara',
      method: 'POST',
      path: '/api/mailboxes/aliases',
      description: 'Crea un correo enmascarado individual que guarda el mensaje original completo y reenvía con identificación de máscara.',
      payload: {
        email: 'ventas',
        domain: dom,
        forwardTo: `admin@${dom}`,
        label: 'Ventas Web',
        tagSubject: true,
        reverseAlias: true,
      },
      response: {
        ok: true,
        alias: { email: `ventas@${dom}`, forward_to: `admin@${dom}`, label: 'Ventas Web', active: true },
      },
      fields: [
        { name: 'email', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Nombre local ("ventas") o dirección completa ("ventas@dominio.com").' },
        { name: 'domain', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Dominio si solo enviaste el usuario en email.' },
        { name: 'forwardTo', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Correo real al que se reenvía el mensaje con banner de origen.' },
        { name: 'label', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Etiqueta descriptiva para identificar la máscara.' },
        { name: 'tagSubject / reverseAlias', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Activa prefijo en asunto y respuesta por Reverse-Alias (default: true).' },
      ],
    },
    {
      id: 'update-alias',
      group: 'Máscaras',
      label: 'Pausar / editar máscara',
      method: 'PATCH',
      path: `/api/mailboxes/aliases/mail3@${dom}`,
      description: 'Pausa o reactiva una máscara, cambia su correo destino o actualiza su etiqueta en Coolify o cPanel.',
      payload: {
        active: false,
        forwardTo: `admin@${dom}`,
        label: 'Campaña pausada',
      },
      response: { ok: true, alias: { email: `mail3@${dom}`, active: false, label: 'Campaña pausada' } },
      fields: [
        { name: ':email (URL)', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Dirección de la máscara (ej. mail3@dominio.com).' },
        { name: 'active', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'false pausa la recepción en el servidor; true la reactiva.' },
        { name: 'forwardTo / label', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Cambia el buzón destino o la etiqueta visible.' },
        { name: 'tagSubject / reverseAlias', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Activa o desactiva el etiquetado o Reverse-Alias.' },
      ],
    },
    {
      id: 'delete-alias',
      group: 'Máscaras',
      label: 'Eliminar máscara',
      method: 'DELETE',
      path: `/api/mailboxes/aliases/mail3@${dom}`,
      description: 'Elimina la máscara tanto del servidor de correo (Coolify/cPanel) como del panel de Dispatch.',
      payload: null,
      response: { ok: true, email: `mail3@${dom}` },
      fields: [
        { name: ':email (URL)', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Dirección completa de la máscara a eliminar.' },
      ],
    },
    {
      id: 'list-messages',
      group: 'Bandeja',
      label: 'Listar mensajes',
      method: 'GET',
      path: `/api/mailboxes/messages?alias=mail3@${dom}&limit=50`,
      description: 'Devuelve los correos recibidos con el remitente original, la máscara que lo recibió, asunto, vista previa y número de respuestas.',
      payload: null,
      response: {
        messages: [
          {
            id: 1,
            alias_email: `mail3@${dom}`,
            from_email: 'cliente@gmail.com',
            from_name: 'Cliente VIP',
            subject: 'Cotización',
            forwarded_to: `admin@${dom}`,
            replies_count: 1,
          },
        ],
      },
      fields: [
        { name: 'alias (query)', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Filtra solo los correos recibidos por una máscara específica.' },
        { name: 'limit (query)', type: 'number', req: 'Opcional', reqKind: 'neutral', desc: 'Cantidad máxima de mensajes a devolver (default: 100).' },
      ],
    },
    {
      id: 'read-message',
      group: 'Bandeja',
      label: 'Leer mensaje',
      method: 'GET',
      path: '/api/mailboxes/messages/1',
      description: 'Obtiene el correo completo original (remitente, destinatario/máscara, HTML, texto, adjuntos e historial de respuestas) y lo marca como leído.',
      payload: null,
      response: {
        message: {
          id: 1,
          alias_email: `mail3@${dom}`,
          from_email: 'cliente@gmail.com',
          subject: 'Cotización',
          text: 'Hola, necesito información...',
          html: '<p>Hola, necesito información...</p>',
          replies: [],
        },
      },
      fields: [
        { name: ':id (URL)', type: 'number', req: 'Requerido', reqKind: 'info', desc: 'ID del mensaje devuelto por GET /api/mailboxes/messages.' },
      ],
    },
    {
      id: 'reply-masked',
      group: 'Bandeja',
      label: 'Responder como máscara',
      method: 'POST',
      path: '/api/mailboxes/messages/1/reply',
      description: `Responde al remitente original enviando el correo desde la máscara receptora (From: mail3@${dom}) sin exponer nunca tu correo real (admin@${dom}).`,
      payload: {
        text: 'Hola! Te respondo directamente desde el correo receptor original.',
        fromName: 'Soporte Canal 3',
      },
      response: {
        ok: true,
        from: `mail3@${dom}`,
        to: 'cliente@gmail.com',
        subject: 'Re: Cotización',
        messageId: `<reply123@${dom}>`,
      },
      fields: [
        { name: ':id (URL)', type: 'number', req: 'Requerido', reqKind: 'info', desc: 'ID del mensaje recibido al que vas a responder.' },
        { name: 'text', type: 'string', req: 'text o html', reqKind: 'neutral', desc: 'Cuerpo en texto plano de la respuesta.' },
        { name: 'html', type: 'string', req: 'text o html', reqKind: 'neutral', desc: 'Cuerpo en HTML de la respuesta (opcional si envías text).' },
        { name: 'subject', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Asunto personalizado (por defecto "Re: <asunto original>").' },
        { name: 'fromName', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Nombre visible del remitente (por defecto la etiqueta de la máscara).' },
      ],
    },
    {
      id: 'sync-inbox',
      group: 'Bandeja',
      label: 'Sincronizar IMAP',
      method: 'POST',
      path: '/api/mailboxes/sync',
      description: 'Fuerza la lectura inmediata del buzón IMAP recolector sin esperar al ciclo automático de 20 segundos.',
      payload: {},
      response: { ok: true, processed: 2, imap: { syncing: false, lastUid: 42 } },
      fields: [
        { name: '(sin cuerpo)', type: 'object', req: 'Opcional', reqKind: 'neutral', desc: 'No requiere campos en el body.' },
      ],
    },
    {
      id: 'list-mailboxes',
      group: 'Buzones y Backup',
      label: 'Listar buzones',
      method: 'GET',
      path: '/api/mailboxes',
      description: 'Lista todos los buzones reales, máscaras configuradas, dominios disponibles, buzón recolector y estado IMAP.',
      payload: null,
      response: {
        provider: 'coolify',
        collectorEmail: from,
        domains: [dom],
        mailboxes: [{ email: `ventas@${dom}`, quota: 500, hasPassword: true }],
        aliases: [{ email: `mail1@${dom}`, forward_to: `admin@${dom}`, active: true }],
      },
      fields: [
        { name: '(sin parámetros)', type: '—', req: '—', reqKind: 'neutral', desc: 'Devuelve el inventario completo de buzones y máscaras.' },
      ],
    },
    {
      id: 'create-mailbox',
      group: 'Buzones y Backup',
      label: 'Crear buzón real',
      method: 'POST',
      path: '/api/mailboxes',
      description: 'Crea una cuenta real de correo (con buzón IMAP/SMTP) tanto en Coolify (docker-mailserver) como en cPanel (UAPI).',
      payload: {
        email: 'soporte',
        domain: dom,
        password: 'ClaveSegura#2026',
        quota: 500,
        useAsSmtp: false,
      },
      response: { ok: true, email: `soporte@${dom}`, provider: 'coolify' },
      fields: [
        { name: 'email', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Nombre local ("soporte") o correo completo.' },
        { name: 'domain', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Dominio del buzón (requerido si no lo incluyes en email).' },
        { name: 'password', type: 'string', req: 'Requerido', reqKind: 'info', desc: 'Contraseña del buzón (mínimo 6 caracteres).' },
        { name: 'quota', type: 'number', req: 'Opcional', reqKind: 'neutral', desc: 'Cuota en MB (en cPanel; 0 = ilimitada, default: 500).' },
        { name: 'useAsSmtp', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Si es true, configura este buzón como remitente SMTP principal.' },
        { name: 'forwardTo', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Correo destino al que se reenviarán automáticamente los correos entrantes.' },
        { name: 'tagSubject', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Agrega [buzon@dominio] al asunto reenviado (default: true).' },
        { name: 'reverseAlias', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Permite que quien recibe el reenvío responda y salga como el buzón original (default: true).' },
      ],
    },
    {
      id: 'mailbox-forwarding',
      group: 'Buzones y Backup',
      label: 'Forwarding de buzón',
      method: 'PATCH',
      path: `/api/mailboxes/pepito@${dom}/forwarding`,
      description: 'Activa, edita o desactiva el reenvío automático de un buzón real con Reverse Alias (al responder el reenvío, sale como pepito@dominio hacia el remitente original).',
      payload: {
        forwardTo: `jose@${dom}`,
        active: true,
        tagSubject: true,
        reverseAlias: true,
      },
      response: {
        ok: true,
        email: `pepito@${dom}`,
        forwarding: {
          active: true,
          forwardTo: `jose@${dom}`,
          tagSubject: true,
          reverseAlias: true,
        },
      },
      fields: [
        { name: ':email', type: 'path', req: 'Requerido', reqKind: 'info', desc: 'Buzón real al que se le configura el reenvío.' },
        { name: 'forwardTo', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Correo destino del reenvío (envía "" o active:false para desactivar).' },
        { name: 'active', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Activa o pausa el reenvío automático.' },
        { name: 'tagSubject', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Agrega [pepito@dominio] al asunto reenviado (default: true).' },
        { name: 'reverseAlias', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Usa Reply-To pepito+reply-<token>@dominio para responder como pepito (default: true).' },
      ],
    },
    {
      id: 'mailbox-forwarding-bulk',
      group: 'Buzones y Backup',
      label: 'Forwarding masivo',
      method: 'POST',
      path: '/api/mailboxes/forwarding/bulk',
      description: 'Activa o desactiva el reenvío automático (con Reverse Alias y etiquetado de asunto) en múltiples buzones reales en una sola llamada.',
      payload: {
        emails: [`pepito@${dom}`, `ventas@${dom}`],
        forwardTo: `jose@${dom}`,
        active: true,
        tagSubject: true,
        reverseAlias: true,
      },
      response: {
        ok: true,
        count: 2,
        updated: [
          { ok: true, email: `pepito@${dom}`, forwarding: { active: true, forwardTo: `jose@${dom}`, tagSubject: true, reverseAlias: true } },
          { ok: true, email: `ventas@${dom}`, forwarding: { active: true, forwardTo: `jose@${dom}`, tagSubject: true, reverseAlias: true } },
        ],
        errors: [],
      },
      fields: [
        { name: 'emails', type: 'string[]', req: 'Requerido', reqKind: 'info', desc: 'Lista de buzones reales a actualizar (1 a 200).' },
        { name: 'forwardTo', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Correo destino del reenvío (requerido si active:true y el buzón aún no tiene destino).' },
        { name: 'active', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'true para activar el reenvío, false para desactivarlo en todos los seleccionados.' },
        { name: 'tagSubject', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Agrega [buzon@dominio] al asunto reenviado (default: true).' },
        { name: 'reverseAlias', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'Permite responder el reenvío saliendo como el buzón original (default: true).' },
      ],
    },
    {
      id: 'read-mailbox-messages',
      group: 'Buzones y Backup',
      label: 'Leer bandeja de buzón',
      method: 'GET',
      path: `/api/mailboxes/pepito@${dom}/messages?folder=INBOX&limit=30`,
      description: 'Lista los correos recibidos directamente en un buzón real (ej. pepito@dominio.com) conectándose por IMAP con la contraseña guardada (o header X-Mailbox-Password).',
      payload: null,
      response: {
        ok: true,
        email: `pepito@${dom}`,
        folder: 'INBOX',
        total: 12,
        count: 1,
        messages: [
          {
            uid: 42,
            subject: 'Confirmación de pedido',
            from: { name: 'Cliente', address: 'cliente@gmail.com' },
            to: [{ name: '', address: `pepito@${dom}` }],
            date: '2026-12-06T23:30:00.000Z',
            seen: false,
            size: 4820,
          },
        ],
      },
      fields: [
        { name: ':email', type: 'path', req: 'Requerido', reqKind: 'info', desc: 'Correo del buzón real (ej. pepito@dominio.com).' },
        { name: 'folder', type: 'query', req: 'Opcional', reqKind: 'neutral', desc: 'Carpeta IMAP (default: INBOX; ej. Sent, Junk, Trash).' },
        { name: 'limit', type: 'query', req: 'Opcional', reqKind: 'neutral', desc: 'Máximo de correos más recientes (1 a 100, default: 30).' },
        { name: 'unseen', type: 'query', req: 'Opcional', reqKind: 'neutral', desc: 'Si es true, devuelve solo correos no leídos.' },
        { name: 'X-Mailbox-Password', type: 'header', req: 'Opcional', reqKind: 'neutral', desc: 'Solo si el buzón ya existía antes en cPanel y su clave no está guardada en el panel.' },
      ],
    },
    {
      id: 'open-mailbox-message',
      group: 'Buzones y Backup',
      label: 'Abrir correo de buzón',
      method: 'GET',
      path: `/api/mailboxes/pepito@${dom}/messages/42?folder=INBOX&markSeen=true`,
      description: 'Abre un correo específico de un buzón real por su UID, devolviendo el contenido completo (HTML, texto y adjuntos).',
      payload: null,
      response: {
        ok: true,
        email: `pepito@${dom}`,
        folder: 'INBOX',
        message: {
          uid: 42,
          subject: 'Confirmación de pedido',
          from: { name: 'Cliente', address: 'cliente@gmail.com' },
          to: [{ name: '', address: `pepito@${dom}` }],
          seen: true,
          text: 'Hola Pepito, adjunto el comprobante.',
          html: '<p>Hola Pepito, adjunto el comprobante.</p>',
          attachments: [{ filename: 'comprobante.pdf', contentType: 'application/pdf', size: 18420 }],
        },
      },
      fields: [
        { name: ':email', type: 'path', req: 'Requerido', reqKind: 'info', desc: 'Correo del buzón real.' },
        { name: ':uid', type: 'path', req: 'Requerido', reqKind: 'info', desc: 'UID numérico del correo obtenido en la lista.' },
        { name: 'folder', type: 'query', req: 'Opcional', reqKind: 'neutral', desc: 'Carpeta IMAP (default: INBOX).' },
        { name: 'markSeen', type: 'query', req: 'Opcional', reqKind: 'neutral', desc: 'Marca el correo como leído al abrirlo (default: true).' },
        { name: 'includeAttachments', type: 'query', req: 'Opcional', reqKind: 'neutral', desc: 'Si es true, incluye el contenido base64 de cada adjunto.' },
      ],
    },
    {
      id: 'reply-mailbox-message',
      group: 'Buzones y Backup',
      label: 'Responder desde buzón',
      method: 'POST',
      path: `/api/mailboxes/pepito@${dom}/messages/42/reply`,
      description: 'Responde un correo recibido en un buzón real saliendo desde ese mismo buzón y manteniendo el hilo original (In-Reply-To / References).',
      payload: {
        text: 'Hola, recibimos tu mensaje y ya quedó procesado.',
        html: '<p>Hola, recibimos tu mensaje y ya quedó procesado.</p>',
      },
      response: {
        ok: true,
        email: `pepito@${dom}`,
        uid: 42,
        to: 'cliente@gmail.com',
        subject: 'Re: Confirmación de pedido',
        messageId: `<reply-42@${dom}>`,
      },
      fields: [
        { name: ':email', type: 'path', req: 'Requerido', reqKind: 'info', desc: 'Correo del buzón real.' },
        { name: ':uid', type: 'path', req: 'Requerido', reqKind: 'info', desc: 'UID del mensaje original a responder.' },
        { name: 'text', type: 'string', req: 'text o html', reqKind: 'neutral', desc: 'Texto plano de la respuesta.' },
        { name: 'html', type: 'string', req: 'text o html', reqKind: 'neutral', desc: 'Contenido HTML de la respuesta.' },
        { name: 'cc / bcc', type: 'string | string[]', req: 'Opcional', reqKind: 'neutral', desc: 'Destinatarios adicionales en copia o copia oculta.' },
        { name: 'folder', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Carpeta IMAP donde está el correo original (default: INBOX).' },
      ],
    },
    {
      id: 'list-mailbox-folders',
      group: 'Buzones y Backup',
      label: 'Carpetas de buzón',
      method: 'GET',
      path: `/api/mailboxes/pepito@${dom}/folders`,
      description: 'Lista las carpetas IMAP disponibles en un buzón real (INBOX, Sent, Drafts, Junk, Trash, etc.).',
      payload: null,
      response: {
        ok: true,
        email: `pepito@${dom}`,
        folders: [
          { path: 'INBOX', name: 'INBOX', specialUse: '\\Inbox' },
          { path: 'INBOX.Sent', name: 'Sent', specialUse: '\\Sent' },
        ],
      },
      fields: [
        { name: ':email', type: 'path', req: 'Requerido', reqKind: 'info', desc: 'Correo del buzón real.' },
        { name: 'X-Mailbox-Password', type: 'header', req: 'Opcional', reqKind: 'neutral', desc: 'Contraseña del buzón si no fue creado desde este panel.' },
      ],
    },
    {
      id: 'backup-export',
      group: 'Buzones y Backup',
      label: 'Exportar backup',
      method: 'GET',
      path: '/api/mailboxes/backup?includePasswords=true',
      description: 'Descarga un JSON portable con todos los buzones reales y máscaras para respaldar o migrar de servidor.',
      payload: null,
      response: {
        format: 'dispatch-mail-backup',
        version: 1,
        mailboxes: [{ email: `soporte@${dom}`, quota: 500, password: '...' }],
        aliases: [{ email: `mail1@${dom}`, forwardTo: `admin@${dom}`, active: true }],
      },
      fields: [
        { name: 'includePasswords (query)', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'true incluye contraseñas/hashes para regeneración automática (default: true).' },
      ],
    },
    {
      id: 'backup-restore',
      group: 'Buzones y Backup',
      label: 'Restaurar / migrar',
      method: 'POST',
      path: '/api/mailboxes/restore',
      description: 'Recibe un JSON de backup y regenera automáticamente todos los buzones y máscaras en el servidor nuevo (idempotente: omite los ya existentes).',
      payload: {
        recreateOnServer: true,
        targetDomain: '',
        fallbackPassword: 'ClaveTemporal#2026',
        backup: {
          format: 'dispatch-mail-backup',
          version: 1,
          mailboxes: [{ email: `soporte@${dom}`, quota: 500 }],
          aliases: [{ email: `mail1@${dom}`, forwardTo: `admin@${dom}`, label: 'Canal 1', active: true }],
        },
      },
      response: {
        ok: true,
        report: { mailboxesCreated: 1, mailboxesSkipped: 0, aliasesRestored: 1, errors: [] },
      },
      fields: [
        { name: 'backup', type: 'object', req: 'Requerido', reqKind: 'info', desc: 'Objeto JSON exportado previamente por GET /api/mailboxes/backup.' },
        { name: 'recreateOnServer', type: 'boolean', req: 'Opcional', reqKind: 'neutral', desc: 'true crea las cuentas y máscaras en Coolify/cPanel automáticamente (default: true).' },
        { name: 'targetDomain', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Si migras a otro dominio, reemplaza el dominio original de todos los correos.' },
        { name: 'fallbackPassword', type: 'string', req: 'Opcional', reqKind: 'neutral', desc: 'Contraseña de respaldo si el backup se exportó sin contraseñas.' },
      ],
    },
  ];
}

function getActiveApiOp() {
  const ops = getApiOperations();
  return ops.find((op) => op.id === state.apiOp) || ops[0];
}

function toPhpArray(val, indent = 0) {
  const pad = '  '.repeat(indent);
  const inner = '  '.repeat(indent + 1);
  if (val === null) return 'null';
  if (typeof val === 'boolean' || typeof val === 'number') return String(val);
  if (typeof val === 'string') return JSON.stringify(val);
  if (Array.isArray(val)) {
    if (!val.length) return '[]';
    return `[\n${val.map((item) => `${inner}${toPhpArray(item, indent + 1)}`).join(',\n')}\n${pad}]`;
  }
  const entries = Object.entries(val);
  if (!entries.length) return '[]';
  return `[\n${entries.map(([k, v]) => `${inner}${JSON.stringify(k)} => ${toPhpArray(v, indent + 1)}`).join(',\n')}\n${pad}]`;
}

function toPyLiteral(val, indent = 0) {
  const pad = '    '.repeat(indent);
  const inner = '    '.repeat(indent + 1);
  if (val === null) return 'None';
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') return JSON.stringify(val);
  if (Array.isArray(val)) {
    if (!val.length) return '[]';
    return `[\n${val.map((item) => `${inner}${toPyLiteral(item, indent + 1)}`).join(',\n')}\n${pad}]`;
  }
  const entries = Object.entries(val);
  if (!entries.length) return '{}';
  return `{\n${entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${toPyLiteral(v, indent + 1)}`).join(',\n')}\n${pad}}`;
}

function codeExamples(opArg) {
  const op = opArg || getActiveApiOp();
  const base = publicBase();
  const url = `${base}${op.path}`;
  const method = op.method || 'GET';
  const hasBody = op.payload !== null && op.payload !== undefined;
  const key = state.apiKeyOnce || 'sm_TU_API_KEY';
  const isBearer = state.authStyle !== 'apikey';

  const curlAuth = isBearer ? `Authorization: Bearer ${key}` : `X-API-Key: ${key}`;
  const jsAuth = isBearer ? `"Authorization": "Bearer ${key}"` : `"X-API-Key": "${key}"`;
  const envAuth = isBearer
    ? `"Authorization": \`Bearer \${process.env.DISPATCH_API_KEY}\``
    : `"X-API-Key": process.env.DISPATCH_API_KEY`;
  const pyAuth = isBearer ? `"Authorization": "Bearer ${key}"` : `"X-API-Key": "${key}"`;
  const phpAuth = isBearer ? `"Authorization: Bearer ${key}"` : `"X-API-Key: ${key}"`;
  const csAuth = isBearer
    ? `client.DefaultRequestHeaders.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", "${key}");`
    : `client.DefaultRequestHeaders.Add("X-API-Key", "${key}");`;

  const jsonBody = hasBody ? JSON.stringify(op.payload, null, 2) : '';
  const indentedJson = (spaces) => jsonBody.split('\n').map((line, i) => (i === 0 ? line : ' '.repeat(spaces) + line)).join('\n');

  const curl = hasBody
    ? `curl -X ${method} "${url}" \\\n  -H "Content-Type: application/json" \\\n  -H "${curlAuth}" \\\n  -d '${indentedJson(2)}'`
    : `curl -X ${method} "${url}" \\\n  -H "${curlAuth}"`;

  const javascript = hasBody
    ? `const response = await fetch("${url}", {\n  method: "${method}",\n  headers: {\n    "Content-Type": "application/json",\n    ${jsAuth}\n  },\n  body: JSON.stringify(${indentedJson(2)})\n});\n\nconst data = await response.json();\nconsole.log(data);`
    : `const response = await fetch("${url}", {\n  method: "${method}",\n  headers: {\n    ${jsAuth}\n  }\n});\n\nconst data = await response.json();\nconsole.log(data);`;

  const fnName = op.id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const react = hasBody
    ? `// Ejemplo en React / Next.js (Route Handler o Server Action)\nexport async function ${fnName}() {\n  const res = await fetch("${url}", {\n    method: "${method}",\n    headers: {\n      "Content-Type": "application/json",\n      ${envAuth}\n    },\n    body: JSON.stringify(${indentedJson(4)})\n  });\n\n  if (!res.ok) {\n    const err = await res.json();\n    throw new Error(err.error || "Error en la solicitud");\n  }\n  return res.json();\n}`
    : `// Ejemplo en React / Next.js (Route Handler o Server Action)\nexport async function ${fnName}() {\n  const res = await fetch("${url}", {\n    method: "${method}",\n    headers: {\n      ${envAuth}\n    }\n  });\n\n  if (!res.ok) {\n    const err = await res.json();\n    throw new Error(err.error || "Error en la solicitud");\n  }\n  return res.json();\n}`;

  const node = hasBody
    ? `// Node.js 18+ (fetch nativo)\nconst res = await fetch("${url}", {\n  method: "${method}",\n  headers: {\n    "Content-Type": "application/json",\n    ${envAuth}\n  },\n  body: JSON.stringify(${indentedJson(2)})\n});\n\nconsole.log(await res.json());`
    : `// Node.js 18+ (fetch nativo)\nconst res = await fetch("${url}", {\n  method: "${method}",\n  headers: {\n    ${envAuth}\n  }\n});\n\nconsole.log(await res.json());`;

  const pyMethod = method.toLowerCase();
  const python = hasBody
    ? `import requests\n\nurl = "${url}"\nheaders = {\n    "Content-Type": "application/json",\n    ${pyAuth}\n}\npayload = ${toPyLiteral(op.payload, 0)}\n\nr = requests.${pyMethod}(url, json=payload, headers=headers)\nprint(r.status_code, r.json())`
    : `import requests\n\nurl = "${url}"\nheaders = {\n    ${pyAuth}\n}\n\nr = requests.${pyMethod}(url, headers=headers)\nprint(r.status_code, r.json())`;

  const php = hasBody
    ? `<?php\n$payload = json_encode(${toPhpArray(op.payload, 0)});\n\n$ch = curl_init("${url}");\ncurl_setopt_array($ch, [\n  CURLOPT_CUSTOMREQUEST => "${method}",\n  CURLOPT_HTTPHEADER => [\n    "Content-Type: application/json",\n    ${phpAuth}\n  ],\n  CURLOPT_POSTFIELDS => $payload,\n  CURLOPT_RETURNTRANSFER => true\n]);\n$response = curl_exec($ch);\ncurl_close($ch);\necho $response;`
    : `<?php\n$ch = curl_init("${url}");\ncurl_setopt_array($ch, [\n  CURLOPT_CUSTOMREQUEST => "${method}",\n  CURLOPT_HTTPHEADER => [\n    ${phpAuth}\n  ],\n  CURLOPT_RETURNTRANSFER => true\n]);\n$response = curl_exec($ch);\ncurl_close($ch);\necho $response;`;

  const csCall = method === 'GET'
    ? `var response = await client.GetAsync("${url}");`
    : method === 'DELETE'
      ? `var response = await client.DeleteAsync("${url}");`
      : method === 'PATCH'
        ? `var response = await client.PatchAsync("${url}", content);`
        : `var response = await client.PostAsync("${url}", content);`;

  const csharp = hasBody
    ? `using System.Text;\n\nvar client = new HttpClient();\n${csAuth}\n\nvar json = ${JSON.stringify(JSON.stringify(op.payload))};\nvar content = new StringContent(json, Encoding.UTF8, "application/json");\n${csCall}\nConsole.WriteLine(await response.Content.ReadAsStringAsync());`
    : `var client = new HttpClient();\n${csAuth}\n\n${csCall}\nConsole.WriteLine(await response.Content.ReadAsStringAsync());`;

  return { curl, javascript, react, node, python, php, csharp };
}

function highlightCode(raw) {
  const tokenRegex =
    /(\/\/[^\n]*|(?:^|(?<=\s))#[^\n]*)|(===[^\n]*===)|(<\?php\b)|("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|((?:^|(?<=\n))[A-Z][A-Z0-9_]*(?==)|(?:^|(?<=\n))(?:Servidor|Puerto|Usuario|Contraseña|Autenticación)(?=:))|(\$[A-Za-z_][A-Za-z0-9_]*)|(\b(?:const|let|var|await|async|export|default|function|return|if|else|throw|try|catch|new|import|from|using|use|with|as|class|public|private|static|echo|print|true|false|null|True|False|None|package|func|namespace)\b)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*(?=\s*:))|(\b[A-Za-z_][A-Za-z0-9_]*(?=\s*\())|(\s-[A-Za-z]\b)/g;
  let out = '';
  let lastIndex = 0;
  let m;
  while ((m = tokenRegex.exec(raw)) !== null) {
    if (m.index > lastIndex) {
      out += esc(raw.slice(lastIndex, m.index));
    }
    const [full, comment, section, phpTag, jsonKey, str, envKey, phpVar, kw, num, prop, fn, flag] = m;
    if (comment) out += `<span class="tok-com">${esc(comment)}</span>`;
    else if (section) out += `<span class="tok-sec">${esc(section)}</span>`;
    else if (phpTag) out += `<span class="tok-kw">${esc(phpTag)}</span>`;
    else if (jsonKey) out += `<span class="tok-key">${esc(jsonKey)}</span>`;
    else if (str) out += `<span class="tok-str">${esc(str)}</span>`;
    else if (envKey) out += `<span class="tok-key">${esc(envKey)}</span>`;
    else if (phpVar) out += `<span class="tok-var">${esc(phpVar)}</span>`;
    else if (kw) out += `<span class="tok-kw">${esc(kw)}</span>`;
    else if (num) out += `<span class="tok-num">${esc(num)}</span>`;
    else if (prop) out += `<span class="tok-prop">${esc(prop)}</span>`;
    else if (fn) out += `<span class="tok-fn">${esc(fn)}</span>`;
    else if (flag) out += `<span class="tok-flag">${esc(flag)}</span>`;
    else out += esc(full);
    lastIndex = tokenRegex.lastIndex;
  }
  if (lastIndex < raw.length) {
    out += esc(raw.slice(lastIndex));
  }
  return out;
}

/* ============================================================================
   DEPLOY DEFAULTS
   ============================================================================ */
function applyDeployDefaults(deploy) {
  if (!deploy) return;
  state.wizard.deploy = deploy;
  if (deploy.coolify || deploy.deployMode === 'coolify') {
    state.wizard.path = 'coolify';
    state.wizard.provider = 'coolify';
  }
  if (deploy.smtpHost) state.wizard.smtpHost = deploy.smtpHost;
  if (deploy.smtpPort) state.wizard.smtpPort = deploy.smtpPort;
  state.wizard.smtpSecure = Boolean(deploy.smtpSecure);
  if (deploy.smtpUser) state.wizard.smtpUser = deploy.smtpUser;
  if (deploy.domain) state.wizard.domain = deploy.domain;
  if (deploy.fromLocalPart) state.wizard.fromLocalPart = deploy.fromLocalPart;
  if (deploy.fromName) state.wizard.fromName = deploy.fromName;
  state.wizard.useEnvPass = Boolean(deploy.hasSmtpPass);
  state.wizard.expressMode = Boolean(deploy.readyForExpress);
}

/* ============================================================================
   SHARED DNS RENDER HELPERS (Wizard + Portal)
   ============================================================================ */
function formatDnsZoneText(suggest) {
  if (!suggest?.records?.length) return '';
  return suggest.records
    .map((r) => {
      const val = r.type === 'TXT' ? `"${r.value}"` : r.value;
      return `${r.name}\tIN\t${r.type}\t${val}`;
    })
    .join('\n');
}

function renderDeliverabilityPanel(check) {
  const report = check?.deliverability;
  if (!report) return '';
  const { score, items } = report;

  const heading =
    score.status === 'ready'
      ? 'Entregabilidad lista · Baja probabilidad de Spam'
      : score.status === 'critical'
        ? `Riesgo alto de Spam · ${score.pendingCritical} ajuste${score.pendingCritical > 1 ? 's' : ''} crítico${score.pendingCritical > 1 ? 's' : ''} pendiente${score.pendingCritical > 1 ? 's' : ''}`
        : `Casi listo · ${score.pendingHigh} mejora${score.pendingHigh > 1 ? 's' : ''} importante${score.pendingHigh > 1 ? 's' : ''} recomendada${score.pendingHigh > 1 ? 's' : ''}`;

  const subtitle =
    score.status === 'ready'
      ? 'SPF, DKIM, DMARC y Reverse DNS están alineados para llegar a la bandeja principal de Gmail y Outlook.'
      : 'Completa los puntos marcados como Crítico y Muy importante en tu DNS o panel VPS para evitar caer en Spam.';

  const scoreBadgeClass =
    score.status === 'ready' ? 'badge-ok' : score.status === 'critical' ? 'badge-bad' : 'badge-warn';

  return `
    <div class="deliverability-box status-${esc(score.status)}">
      <div class="deliverability-head">
        <div class="deliverability-head-top">
          <div class="deliverability-title-wrap">
            ${score.status === 'ready' ? ICONS.checkCircle : ICONS.shield}
            <div>
              <h3>${esc(heading)}</h3>
              <p class="deliverability-subtitle">${esc(subtitle)}</p>
            </div>
          </div>
          <span class="badge ${scoreBadgeClass}">${score.passed} / ${score.total} listos (${score.percent}%)</span>
        </div>
        <div class="deliverability-meter" aria-label="Progreso anti-spam ${score.percent}%">
          <span style="width:${score.percent}%"></span>
        </div>
      </div>

      <div class="diag-list">
        ${items.map((item) => {
          const icoClass = item.ok ? 'ok' : item.severity === 'critical' ? 'critical' : 'high';
          const badgeHtml = item.ok
            ? '<span class="badge badge-ok">Verificado</span>'
            : item.severity === 'critical'
              ? '<span class="badge badge-bad">Crítico · Evita Spam</span>'
              : '<span class="badge badge-warn">Muy importante</span>';

          return `
            <div class="diag-item ${item.ok ? 'is-ok' : ''}">
              <div class="diag-ico ${icoClass}">
                ${item.ok ? ICONS.check : ICONS.alert}
              </div>
              <div class="diag-content">
                <div class="diag-top">
                  <strong>${esc(item.title)}</strong>
                  ${badgeHtml}
                </div>
                <p class="diag-summary">${esc(item.summary)}</p>
                ${item.current && !item.ok ? `
                  <div class="diag-current">
                    <span>Detectado ahora:</span>
                    <code title="${esc(item.current)}">${esc(item.current)}</code>
                  </div>
                ` : ''}
                ${!item.ok && item.action ? `
                  <div class="diag-fix">
                    <div class="diag-fix-label">${esc(item.action)}</div>
                    ${item.suggestedValue ? `
                      <div class="diag-fix-row">
                        <span class="record-type-badge">${esc(item.recordType || 'TXT')}</span>
                        ${item.recordName ? `<code>${esc(item.recordName)}</code>` : ''}
                        <div class="diag-fix-val" title="${esc(item.suggestedValue)}">${esc(item.suggestedValue)}</div>
                        <button type="button" class="btn btn-secondary btn-sm" data-copy-text="${esc(item.suggestedValue)}">${ICONS.copy} Copiar</button>
                      </div>
                    ` : ''}
                    ${Array.isArray(item.howto) && item.howto.length ? `
                      <details class="howto-panel">
                        <summary class="howto-btn">${esc(item.howtoTitle || 'Cómo hacerlo')}</summary>
                        <ol class="howto-steps">
                          ${item.howto.map((step) => `<li>${esc(step)}</li>`).join('')}
                        </ol>
                      </details>
                    ` : ''}
                  </div>
                ` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderDnsStatusCards(check) {
  if (!check) return '';
  const aCard = check.a || { ok: false, records: [] };
  const spfCard = check.spf || { ok: false, records: [] };
  const dkimCard = check.dkim || { ok: false, records: [], selector: 'mail', localReady: false };
  const dmarcCard = check.dmarc || { ok: false, records: [] };
  const ptrCard = check.ptr || { ok: false, records: [] };
  const mxCard = check.mx || { ok: false, records: [] };

  const spfDetail = spfCard.duplicate
    ? 'Registros SPF duplicados (inválido).'
    : spfCard.found && !spfCard.ok
      ? `No autoriza tu VPS<code>${esc(spfCard.records[0])}</code>`
      : spfCard.records?.[0]
        ? `Autorizado<code>${esc(spfCard.records[0])}</code>`
        : 'Sin TXT <code>v=spf1</code> detectado.';

  const dkimDetail = dkimCard.found && dkimCard.matchesLocal === false
    ? 'Publicado, pero no coincide con el servidor.'
    : dkimCard.records?.[0]
      ? `Publicado en <code>${esc(dkimCard.selector)}._domainkey</code>`
      : dkimCard.localReady
        ? 'Clave generada lista para copiar abajo.'
        : `Publica TXT en <code>${esc(dkimCard.selector)}._domainkey</code>`;

  const dmarcDetail = dmarcCard.records?.[0]
    ? `Política activa<code>${esc(dmarcCard.records[0])}</code>`
    : dmarcCard.misplacedAtRoot
      ? 'Mal ubicado en <code>@</code> (muévelo a <code>_dmarc</code>).'
      : 'Publica TXT en <code>_dmarc</code>.';

  return `
    ${renderDeliverabilityPanel(check)}

    <div class="dns-status-grid">
      <div class="dns-stat-card ${aCard.ok ? 'ok' : ''}">
        <div class="dns-stat-top">
          <strong>A (mail)</strong>
          <span class="badge ${aCard.ok ? 'badge-ok' : 'badge-bad'}">${aCard.ok ? 'Válido' : 'Pendiente'}</span>
        </div>
        <div class="dns-stat-detail">
          ${aCard.records?.[0]
            ? `Apunta a<code>${esc(aCard.records[0])}</code>`
            : `Sin registro A para <code>mail.${esc(check.domain)}</code>`}
        </div>
      </div>

      <div class="dns-stat-card ${spfCard.ok ? 'ok' : ''}">
        <div class="dns-stat-top">
          <strong>SPF</strong>
          <span class="badge ${spfCard.ok ? 'badge-ok' : 'badge-bad'}">${spfCard.ok ? 'Válido' : spfCard.found ? 'Revisar' : 'Pendiente'}</span>
        </div>
        <div class="dns-stat-detail">${spfDetail}</div>
      </div>

      <div class="dns-stat-card ${dkimCard.ok ? 'ok' : ''}">
        <div class="dns-stat-top">
          <strong>DKIM</strong>
          <span class="badge ${dkimCard.ok ? 'badge-ok' : 'badge-bad'}">${dkimCard.ok ? 'Válido' : dkimCard.found ? 'No coincide' : 'Pendiente'}</span>
        </div>
        <div class="dns-stat-detail">${dkimDetail}</div>
      </div>

      <div class="dns-stat-card ${dmarcCard.ok ? 'ok' : ''}">
        <div class="dns-stat-top">
          <strong>DMARC</strong>
          <span class="badge ${dmarcCard.ok ? 'badge-ok' : 'badge-warn'}">${dmarcCard.ok ? 'Válido' : dmarcCard.misplacedAtRoot ? 'Mal ubicado' : 'Pendiente'}</span>
        </div>
        <div class="dns-stat-detail">${dmarcDetail}</div>
      </div>
    </div>

    ${ptrCard.ip ? `
      <div class="dns-mx-bar">
        <span><strong>Reverse DNS (PTR)</strong> · IP <code>${esc(ptrCard.ip)}</code> ${ptrCard.records?.[0] ? `→ <code>${esc(ptrCard.records[0])}</code>` : ''}</span>
        <span class="badge ${ptrCard.ok ? 'badge-ok' : 'badge-warn'}">${ptrCard.ok ? 'Correcto' : `Cambiar a ${esc(ptrCard.expectedHost)}`}</span>
      </div>
    ` : ''}

    <div class="dns-mx-bar">
      <span><strong>MX</strong> (solo necesario si también recibes correo entrante)</span>
      <span class="badge ${mxCard.ok ? 'badge-ok' : 'badge-neutral'}">${mxCard.ok ? `Detectado · ${esc(mxCard.records?.[0] || 'OK')}` : 'Opcional'}</span>
    </div>
  `;
}

function renderDnsRecordsTable(suggest, { compact = false } = {}) {
  if (!suggest?.records?.length) return '';
  return `
    <div class="card mb-2">
      <div class="card-header">
        <div>
          <h2>Registros DNS ${suggest.dkim?.found ? '<span class="auto-pill">DKIM auto-detectado</span>' : ''}</h2>
          <p>Copia cada registro en tu proveedor DNS (Cloudflare, Namecheap, Route53, etc.).</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="copy-zone">${ICONS.copy} Copiar todos</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Tipo</th>
              <th>Nombre</th>
              <th>Valor</th>
              ${compact ? '' : '<th>Propósito</th>'}
            </tr>
          </thead>
          <tbody>
            ${suggest.records.map((r) => `
              <tr>
                <td>
                  <div class="record-type-stack">
                    <span class="record-type-badge">${esc(r.type)}</span>
                    ${r.label ? `<span class="record-sublabel">${esc(r.label)}</span>` : ''}
                  </div>
                </td>
                <td>
                  <div class="copy-cell">
                    <code title="${esc(r.name)}">${esc(r.name)}</code>
                    <button type="button" class="icon-btn" data-copy-text="${esc(r.name)}" title="Copiar nombre">${ICONS.copy}</button>
                  </div>
                </td>
                <td>
                  <div class="copy-cell">
                    <code title="${esc(r.value)}">${esc(r.value)}</code>
                    <button type="button" class="icon-btn" data-copy-text="${esc(r.value)}" title="Copiar valor">${ICONS.copy}</button>
                    ${r.autoDetected ? '<span class="auto-pill">Auto</span>' : ''}
                  </div>
                </td>
                ${compact ? '' : `<td>${esc(r.note || '—')}</td>`}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function deriveCpanelFromEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const at = clean.indexOf('@');
  if (at <= 0) return null;
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  if (!domain || !domain.includes('.')) return null;
  return {
    local,
    domain,
    host: `mail.${domain}`,
  };
}

function generateStrongPassword(len = 16) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join('');
}

function renderCpanelDnsCard(domain, { allowSaved = false } = {}) {
  const cp = state.cpanel;
  const saved = allowSaved && state.overview?.cpanel?.connected ? state.overview.cpanel : null;
  const defaultUrl = 'https://servidor.tuhosting.com:2083';
  const res = cp.result;
  return `
    <div class="cpanel-sync-card">
      <div class="cpanel-sync-head">
        <div>
          <h3>Conectar cPanel · Aplicar DNS en 1 clic</h3>
          <p>Si el DNS de <code>${esc(domain || 'tu dominio')}</code> está en cPanel, Dispatch configura <strong>A, SPF, DKIM y DMARC</strong> automáticamente sin copiar nada.</p>
        </div>
        <span class="badge ${saved ? 'badge-ok' : 'badge-info'}">${saved ? 'Token guardado' : 'cPanel UAPI'}</span>
      </div>

      ${saved ? `
        <p class="field-hint">
          Usando tu conexión cPanel guardada: <code>${esc(saved.url)}</code> (usuario <code>${esc(saved.user)}</code>).
        </p>
        <div class="actions mt-2">
          <button type="button" class="btn btn-secondary btn-sm" data-action="cpanel-test">${ICONS.plug} Probar zona</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="cpanel-sync">${ICONS.check} Aplicar DNS en cPanel automáticamente</button>
          <button type="button" class="btn btn-soft btn-sm" data-tab="cpanel">${ICONS.mail} Gestionar cPanel Mail</button>
        </div>
      ` : `
        <div class="form-grid-3">
          <div class="field">
            <label for="cpanel-url">URL de cPanel</label>
            <input id="cpanel-url" type="text" value="${esc(cp.url)}" placeholder="${esc(defaultUrl)}" />
          </div>
          <div class="field">
            <label for="cpanel-user">Usuario de cPanel</label>
            <input id="cpanel-user" type="text" value="${esc(cp.user)}" autocomplete="off" placeholder="tu_usuario_cpanel" />
          </div>
          <div class="field">
            <label for="cpanel-token">API Token de cPanel</label>
            <div class="input-wrap">
              <input id="cpanel-token" type="password" value="${esc(cp.token)}" autocomplete="new-password" placeholder="Token creado en cPanel" />
              <button type="button" class="input-eye" data-toggle-pw="cpanel-token" aria-label="Mostrar token">${ICONS.eye}</button>
            </div>
          </div>
        </div>

        <p class="field-hint mt-1">
          Cómo obtener el token en 10 s: entra a <strong>cPanel → Seguridad → Manage API Tokens → Create</strong>.
        </p>

        <div class="actions mt-2">
          <button type="button" class="btn btn-secondary btn-sm" data-action="cpanel-test">${ICONS.plug} Probar conexión cPanel</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="cpanel-sync">${ICONS.check} Aplicar DNS en cPanel automáticamente</button>
        </div>
      `}

      ${res ? `
        <div class="callout ${res.ok ? 'ok' : 'danger'} mt-2">
          <div class="callout-ico">${res.ok ? ICONS.checkCircle : ICONS.alert}</div>
          <div class="callout-body">
            <h3>${esc(res.title)}</h3>
            <p>${esc(res.message)}</p>
            ${Array.isArray(res.summary) && res.summary.length ? `<ul>${res.summary.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

async function runPreflight() {
  if (state.wizard.preflightLoading) return;
  state.wizard.preflightLoading = true;
  renderWizard();
  try {
    const pf = await api('/api/setup/preflight');
    state.wizard.preflight = pf;
    if (pf.smtp?.ok) {
      state.wizard.verified = true;
      state.wizard.verifyError = '';
      state.wizard.skipVerify = false;
    } else if (pf.smtp && !pf.smtp.skipped) {
      state.wizard.verified = false;
      state.wizard.verifyError = pf.smtp.message || '';
    }
    if (pf.dns) {
      state.wizard.dnsCheck = pf.dns;
    }
  } catch {
    // non-fatal preflight failure
  } finally {
    state.wizard.preflightLoading = false;
    if (!state.setupComplete) renderWizard();
  }
}

/* ============================================================================
   LOGIN VIEW
   ============================================================================ */
function renderLogin() {
  app.innerHTML = `
    <div class="auth-shell fade-in">
      <div class="auth-card">
        <div class="auth-header">
          ${renderBrand('Portal de administración')}
          <h1>Iniciar sesión</h1>
          <p>Accede con tu cuenta de administrador del panel de correo.</p>
        </div>
        <form id="login-form">
          <div class="field">
            <label for="login-email">Correo electrónico</label>
            <input id="login-email" name="email" type="email" required autocomplete="username" placeholder="admin@tudominio.com" />
          </div>
          <div class="field">
            <label for="login-password">Contraseña</label>
            <div class="input-wrap">
              <input id="login-password" name="password" type="password" required autocomplete="current-password" placeholder="••••••••" />
              <button type="button" class="input-eye" data-toggle-pw="login-password" aria-label="Mostrar contraseña">${ICONS.eye}</button>
            </div>
          </div>
          <button id="login-submit" class="btn btn-primary btn-lg btn-block mt-2" type="submit">
            Entrar al panel ${ICONS.arrowRight}
          </button>
        </form>
      </div>
      <div class="auth-footer">Correo API · Servicio SMTP y Buzones</div>
    </div>
  `;

  bindPasswordToggles();

  const form = document.getElementById('login-form');
  const btn = document.getElementById('login-submit');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    setBtnLoading(btn, true, 'Verificando…');
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: fd.get('email'),
          password: fd.get('password'),
        }),
      });
      state.token = data.token;
      localStorage.setItem('admin_token', data.token);
      state.admin = data.admin;
      await loadDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });
}

/* ============================================================================
   SETUP WIZARD
   ============================================================================ */
function wizardStepList() {
  if (state.wizard.path === 'cpanel') {
    return [
      { id: 1, label: 'Inicio' },
      { id: 2, label: 'cPanel' },
      { id: 4, label: 'Remitente' },
      { id: 5, label: 'Admin' },
      { id: 6, label: 'Listo' },
    ];
  }
  return [
    { id: 1, label: 'Inicio' },
    { id: 2, label: 'SMTP' },
    { id: 3, label: 'Dominio' },
    { id: 4, label: 'Remitente' },
    { id: 5, label: 'Admin' },
    { id: 6, label: 'Listo' },
  ];
}

function renderWizardStepper() {
  const steps = wizardStepList();
  const current = state.wizard.step;
  return `
    <div class="stepper-card">
      <nav class="stepper ${steps.length === 5 ? 'steps-5' : ''}" aria-label="Progreso de configuración">
        ${steps.map((s, idx) => {
          const isDone = s.id < current;
          const isActive = s.id === current;
          const clickable = isDone && current < 6;
          return `
            <button
              type="button"
              class="step-item ${isActive ? 'active' : isDone ? 'done' : ''} ${clickable ? 'clickable' : ''}"
              ${clickable ? `data-goto-step="${s.id}"` : 'disabled'}
              aria-current="${isActive ? 'step' : 'false'}"
            >
              <span class="step-dot">${isDone ? ICONS.check : idx + 1}</span>
              <span class="step-label">${s.label}</span>
            </button>
          `;
        }).join('')}
      </nav>
    </div>
  `;
}

function wizardFooter(leftHtml, rightHtml) {
  return `
    <div class="wizard-footer">
      <div>${leftHtml || ''}</div>
      <div class="actions">${rightHtml || ''}</div>
    </div>
  `;
}

function renderWizard() {
  const w = state.wizard;
  const deploy = w.deploy || {};
  let body = '';
  let footer = '';

  /* --- EXPRESS MODE (Coolify 1-Click Activation) --- */
  if (w.expressMode && w.step < 6) {
    const pf = w.preflight;
    const loading = w.preflightLoading;
    const pwInfo = passwordScore(w.adminPassword);

    const smtpBadge = loading
      ? `<span class="badge badge-info"><span class="btn-spinner" style="width:10px;height:10px;border-width:1.5px"></span> Probando…</span>`
      : pf?.smtp?.ok
        ? `<span class="badge badge-ok"><span class="badge-dot"></span>Conectado</span>`
        : `<span class="badge badge-warn">Iniciando / revisar</span>`;

    const dkimBadge = loading
      ? `<span class="badge badge-neutral">Leyendo…</span>`
      : pf?.dkim?.found
        ? `<span class="badge badge-ok"><span class="badge-dot"></span>Auto-extraída</span>`
        : `<span class="badge badge-neutral">Pendiente</span>`;

    const ipValue = loading
      ? 'Detectando…'
      : (pf?.publicIp || 'Se detectará en DNS');

    body = `
      <div class="wizard-body">
        <div class="step-header">
          <div class="step-kicker">Coolify · Activación automática</div>
          <h1>Todo listo para activar Dispatch</h1>
          <p>Detectamos tu despliegue en Coolify y precargamos el servidor SMTP interno, tu dominio y el remitente. Solo crea tu cuenta de administrador para entrar.</p>
        </div>

        <div class="preflight-card">
          <div class="preflight-head">
            <div class="preflight-head-title">
              ${ICONS.server}
              <span>Entorno detectado automáticamente</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="retry-preflight" ${loading ? 'disabled' : ''}>
              ${ICONS.refresh} Reprobar
            </button>
          </div>
          <div class="preflight-grid">
            <div class="preflight-item">
              <div class="preflight-item-left">
                <div class="preflight-item-label">SMTP interno</div>
                <div class="preflight-item-val">${esc(w.smtpHost)}:${esc(w.smtpPort)}</div>
              </div>
              ${smtpBadge}
            </div>
            <div class="preflight-item">
              <div class="preflight-item-left">
                <div class="preflight-item-label">Remitente</div>
                <div class="preflight-item-val" title="${esc(fromEmailPreview())}">${esc(fromEmailPreview())}</div>
              </div>
              <span class="badge badge-ok"><span class="badge-dot"></span>Listo</span>
            </div>
            <div class="preflight-item">
              <div class="preflight-item-left">
                <div class="preflight-item-label">Clave DKIM</div>
                <div class="preflight-item-val">${esc(pf?.dkim?.name || 'mail._domainkey')}</div>
              </div>
              ${dkimBadge}
            </div>
            <div class="preflight-item">
              <div class="preflight-item-left">
                <div class="preflight-item-label">IP pública VPS</div>
                <div class="preflight-item-val">${esc(ipValue)}</div>
              </div>
              <span class="badge ${pf?.publicIp ? 'badge-ok' : 'badge-neutral'}">${pf?.publicIp ? 'Detectada' : 'DNS'}</span>
            </div>
          </div>
        </div>

        ${deploy.isDefaultPass ? `
          <div class="callout amber mb-2">
            <div class="callout-ico">${ICONS.alert}</div>
            <div class="callout-body">
              <h3>Recomendación de seguridad</h3>
              <p>Detectamos la contraseña por defecto en <code>MAIL_PASS</code>. Te recomendamos cambiarla en las variables de Coolify y redesplegar.</p>
            </div>
          </div>
        ` : ''}

        <div class="form-grid-2">
          <div class="field">
            <label for="adminEmail">Correo administrador</label>
            <input id="adminEmail" type="email" value="${esc(w.adminEmail)}" autocomplete="username" placeholder="admin@${esc(w.domain || 'tudominio.com')}" />
          </div>
          <div class="field">
            <label for="adminPassword">Contraseña del panel</label>
            <div class="input-wrap">
              <input id="adminPassword" type="password" value="${esc(w.adminPassword)}" autocomplete="new-password" placeholder="Mínimo 8 caracteres" />
              <button type="button" class="input-eye" data-toggle-pw="adminPassword" aria-label="Mostrar contraseña">${ICONS.eye}</button>
            </div>
            <div class="pw-meter" id="pw-meter" data-level="${pwInfo.level}">
              <div class="pw-bars"><span></span><span></span><span></span><span></span></div>
              <span class="pw-label" id="pw-label">${esc(pwInfo.label)}</span>
            </div>
          </div>
        </div>

        ${pf?.smtp && !pf.smtp.ok && !pf.smtp.skipped ? `
          <div class="toggle-list mt-2">
            <label class="toggle-row" for="skipVerify">
              <span class="toggle-info">
                <strong>Activar aunque el contenedor <code>mail</code> siga arrancando</strong>
                <span>${esc(pf.smtp.message || 'El servidor SMTP puede tardar ~30s en su primer inicio.')}</span>
              </span>
              <span class="switch">
                <input type="checkbox" id="skipVerify" ${w.skipVerify ? 'checked' : ''} />
                <span class="switch-track"></span>
              </span>
            </label>
          </div>
        ` : `<input type="hidden" id="skipVerify" value="" />`}
      </div>
    `;

    footer = wizardFooter(
      `<div class="actions">
        <button type="button" class="btn btn-secondary" data-action="enter-cpanel">${ICONS.globe} Usar cPanel en su lugar</button>
        <button type="button" class="btn btn-ghost" data-action="enter-manual">Paso a paso</button>
      </div>`,
      `<button type="button" class="btn btn-primary" data-action="finish">${ICONS.check} Activar Dispatch ahora</button>`
    );

    app.innerHTML = `
      <div class="wizard-shell fade-in">
        <header class="wizard-topbar">
          ${renderBrand('Despliegue automático Coolify')}
          <div class="step-counter-pill"><span class="badge-dot" style="background:var(--ok-dot)"></span> Activación rápida</div>
        </header>
        <main class="wizard-frame">${body}${footer}</main>
      </div>
    `;

    bindWizard();
    return;
  }

  /* --- STEP 1: Inicio --- */
  if (w.step === 1) {
    body = `
      <div class="wizard-body">
        <div class="step-header">
          <div class="step-kicker">Paso 1 · Arquitectura</div>
          <h1>Configura tu servidor de correo</h1>
          <p>Elige cómo enviará Dispatch tus correos. Si desplegaste el stack en Coolify, el servicio interno <code>mail</code> ya está listo en la misma red Docker.</p>
        </div>

        <div class="path-grid cols-3">
          <button type="button" class="path-card ${w.path === 'coolify' ? 'active' : ''}" data-action="path-coolify">
            <div class="path-card-top">
              <div class="path-card-icon">${ICONS.server}</div>
              <div class="path-card-check">${ICONS.check}</div>
            </div>
            <div class="path-card-title">
              <strong>Coolify · Interno</strong>
              <span class="badge badge-info">Propio</span>
            </div>
            <p>Usa el contenedor <code>mail:587</code> del mismo compose con <code>MAIL_USER</code> y <code>MAIL_PASS</code>.</p>
          </button>

          <button type="button" class="path-card ${w.path === 'cpanel' ? 'active' : ''}" data-action="path-cpanel">
            <div class="path-card-top">
              <div class="path-card-icon">${ICONS.globe}</div>
              <div class="path-card-check">${ICONS.check}</div>
            </div>
            <div class="path-card-title">
              <strong>cPanel · Hosting</strong>
              <span class="badge badge-ok">Más fácil</span>
            </div>
            <p>Conecta tu correo de cPanel en segundos: autocompleta <code>mail.tudominio.com:465</code> y evita spam.</p>
          </button>

          <button type="button" class="path-card ${w.path === 'provider' ? 'active' : ''}" data-action="path-provider">
            <div class="path-card-top">
              <div class="path-card-icon">${ICONS.cloud}</div>
              <div class="path-card-check">${ICONS.check}</div>
            </div>
            <div class="path-card-title">
              <strong>Otro proveedor</strong>
            </div>
            <p>Gmail, Microsoft 365, SendGrid, Mailgun, Amazon SES o cualquier SMTP externo.</p>
          </button>
        </div>

        <div class="glossary-grid">
          <div class="glossary-item">
            <div class="glossary-item-ico">${ICONS.mail}</div>
            <div>
              <strong>Credenciales SMTP</strong>
              <span>Son las del buzón emisor (ej. <code>noreply@tudominio.com</code>). En Coolify se crean automáticamente con <code>MAIL_USER</code> y <code>MAIL_PASS</code>.</span>
            </div>
          </div>
          <div class="glossary-item">
            <div class="glossary-item-ico">${ICONS.shield}</div>
            <div>
              <strong>Usuario administrador</strong>
              <span>Se crea en el paso 5 y sirve exclusivamente para acceder a este panel (claves API, pruebas y logs).</span>
            </div>
          </div>
        </div>

        ${deploy.coolify ? `
          <div class="callout ${deploy.domainConfigured ? 'info' : 'amber'}">
            <div class="callout-ico">${deploy.domainConfigured ? ICONS.info : ICONS.alert}</div>
            <div class="callout-body">
              <h3>${deploy.domainConfigured ? 'Entorno Coolify detectado' : 'Entorno Coolify detectado · Falta definir MAIL_DOMAIN'}</h3>
              ${(deploy.notes && deploy.notes.length) ? `<ul>${deploy.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
              <p class="mt-1">Valores precargados: host <code>${esc(deploy.smtpHost || 'mail')}</code> · usuario <code>${esc(deploy.smtpUser || '—')}</code> · dominio <code>${esc(deploy.domain || 'sin definir')}</code>.</p>
            </div>
          </div>
        ` : `
          <div class="callout amber">
            <div class="callout-ico">${ICONS.alert}</div>
            <div class="callout-body">
              <h3>Variables mínimas en Coolify</h3>
              <p>Define solo <code>MAIL_DOMAIN</code>, <code>MAIL_USER</code> y <code>MAIL_PASS</code> en el recurso Compose. Todo lo demás (SMTP interno, DKIM, IP pública y JWT) se detecta automáticamente.</p>
            </div>
          </div>
        `}
      </div>
    `;
    footer = wizardFooter(
      deploy.readyForExpress
        ? `<button type="button" class="btn btn-soft" data-action="enter-express">Volver a activación rápida</button>`
        : '',
      `<button class="btn btn-primary" data-action="next">Continuar ${ICONS.arrowRight}</button>`
    );
  }

  /* --- STEP 2: SMTP --- */
  if (w.step === 2) {
    const isCoolify = w.path === 'coolify' || w.provider === 'coolify';
    const isCpanel = w.path === 'cpanel' || w.provider === 'cpanel';
    body = `
      <div class="wizard-body">
        <div class="step-header">
          <div class="step-kicker">Paso 2 · Conexión SMTP</div>
          <h2>${isCoolify ? 'SMTP interno de Coolify' : isCpanel ? 'Conectar correo de cPanel' : 'Configura tu proveedor SMTP'}</h2>
          <p>${isCoolify
            ? 'Los parámetros de red interna vienen listos del despliegue. Revisa el buzón y prueba la conexión.'
            : isCpanel
              ? 'Escribe tu correo creado en cPanel y su contraseña. El servidor SMTP, dominio y remitente se completan solos.'
              : 'Selecciona un proveedor para autocompletar host y puerto, o ingresa los datos de tu servidor SMTP.'}</p>
        </div>

        ${isCoolify ? `
          <div class="callout info mb-2">
            <div class="callout-ico">${ICONS.server}</div>
            <div class="callout-body">
              <h3>Red interna Docker activa</h3>
              <p>La API se comunica con el servicio <code>mail</code> por el puerto <code>587</code> dentro de la red Docker. No utilices la IP pública aquí.</p>
            </div>
          </div>
          <input type="hidden" id="provider" value="coolify" />
        ` : isCpanel ? `
          <div class="callout ok mb-2">
            <div class="callout-ico">${ICONS.globe}</div>
            <div class="callout-body">
              <h3>Modo cPanel simplificado</h3>
              <p>Usa tu buzón de cPanel (ej. <code>noreply@tudominio.com</code>). Aprovecha la reputación IP, SPF, DKIM y PTR ya configurados en tu hosting.</p>
            </div>
          </div>
          <input type="hidden" id="provider" value="cpanel" />
        ` : `
          <div class="field">
            <label>Proveedor SMTP</label>
            <div class="provider-grid">
              ${EXTERNAL_PROVIDERS.map((p) => `
                <button type="button" class="provider-card ${w.provider === p.id ? 'active' : ''}" data-provider="${p.id}">
                  <strong>${esc(p.name)}</strong>
                  <span>${esc(p.host)}</span>
                </button>
              `).join('')}
            </div>
            <input type="hidden" id="provider" value="${esc(w.provider)}" />
          </div>
        `}

        ${isCpanel ? `
          <div class="filter-pills mb-2" role="group" aria-label="Método de conexión cPanel">
            <button type="button" class="filter-pill ${w.cpanelMode !== 'manual' ? 'active' : ''}" data-wiz-cpanel-mode="token">Con API Token (Automático)</button>
            <button type="button" class="filter-pill ${w.cpanelMode === 'manual' ? 'active' : ''}" data-wiz-cpanel-mode="manual">SMTP manual</button>
          </div>

          ${w.cpanelMode !== 'manual' ? `
            <div class="field">
              <label for="wizCpanelUrl">URL o IP del servidor cPanel</label>
              <input id="wizCpanelUrl" type="text" value="${esc(w.cpanelUrl)}" placeholder="https://servidor.tuhosting.com:2083 o https://IP:2083" />
              <span class="field-hint">Al finalizar se importarán automáticamente tus dominios y se configurará <code>sistema@dominio</code> sin pedir contraseñas.</span>
            </div>
            <div class="form-grid-2">
              <div class="field">
                <label for="wizCpanelUser">Usuario de cPanel</label>
                <input id="wizCpanelUser" type="text" value="${esc(w.cpanelUser)}" autocomplete="off" placeholder="usuario_cpanel" />
              </div>
              <div class="field">
                <label for="wizCpanelToken">API Token de cPanel</label>
                <div class="input-wrap">
                  <input id="wizCpanelToken" type="password" value="${esc(w.cpanelToken)}" autocomplete="new-password" placeholder="Pega tu API Token" />
                  <button type="button" class="input-eye" data-toggle-pw="wizCpanelToken" aria-label="Mostrar token">${ICONS.eye}</button>
                </div>
              </div>
            </div>
            <div class="toggle-list mt-1">
              <label class="toggle-row" for="wizCpanelSelfSigned">
                <span class="toggle-info">
                  <strong>Permitir SSL autofirmado / acceso por IP</strong>
                  <span>Actívalo si conectas usando la IP directa del servidor cPanel.</span>
                </span>
                <span class="switch">
                  <input type="checkbox" id="wizCpanelSelfSigned" ${w.cpanelSelfSigned ? 'checked' : ''} />
                  <span class="switch-track"></span>
                </span>
              </label>
            </div>
          ` : `
            <div class="form-grid-2">
              <div class="field">
                <label for="smtpUser">Correo de cPanel</label>
                <input id="smtpUser" type="email" value="${esc(w.smtpUser)}" autocomplete="off" placeholder="noreply@tudominio.com" />
                <span class="field-hint">Al escribirlo se rellena automáticamente <code>mail.tudominio.com</code>.</span>
              </div>
              <div class="field">
                <label for="smtpPass">Contraseña del buzón</label>
                <div class="input-wrap">
                  <input id="smtpPass" type="password" value="${esc(w.smtpPass)}" placeholder="Contraseña del correo en cPanel" autocomplete="new-password" />
                  <button type="button" class="input-eye" data-toggle-pw="smtpPass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                </div>
              </div>
            </div>

            <div class="field">
              <label>Seguridad y puerto de cPanel</label>
              <div class="port-pills">
                <button type="button" class="port-pill ${Number(w.smtpPort) === 465 && w.smtpSecure ? 'active' : ''}" data-cpanel-port="465">Puerto 465 · SSL/TLS (Recomendado cPanel)</button>
                <button type="button" class="port-pill ${Number(w.smtpPort) === 587 && !w.smtpSecure ? 'active' : ''}" data-cpanel-port="587">Puerto 587 · STARTTLS</button>
              </div>
            </div>

            <div class="form-grid-2">
              <div class="field">
                <div class="field-head">
                  <label for="smtpHost">Servidor saliente (Host SMTP)</label>
                  <span class="field-tag">Auto</span>
                </div>
                <input id="smtpHost" type="text" value="${esc(w.smtpHost)}" placeholder="mail.tudominio.com" />
              </div>
              <div class="field">
                <label for="smtpPort">Puerto</label>
                <input id="smtpPort" type="number" value="${esc(w.smtpPort || 465)}" />
              </div>
            </div>
            <input type="checkbox" id="smtpSecure" ${w.smtpSecure ? 'checked' : ''} style="display:none" />
          `}
        ` : `
          <div class="form-grid-2">
            <div class="field">
              <div class="field-head">
                <label for="smtpHost">Host SMTP</label>
                ${isCoolify ? '<span class="field-tag">Automático</span>' : ''}
              </div>
              <input id="smtpHost" type="text" value="${esc(w.smtpHost || (isCoolify ? 'mail' : ''))}" ${isCoolify ? 'readonly' : ''} placeholder="smtp.proveedor.com" />
            </div>
            <div class="field">
              <div class="field-head">
                <label for="smtpPort">Puerto</label>
                ${isCoolify ? '<span class="field-tag">STARTTLS</span>' : ''}
              </div>
              <input id="smtpPort" type="number" value="${esc(w.smtpPort || 587)}" ${isCoolify ? 'readonly' : ''} placeholder="587" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="smtpUser">Usuario SMTP (buzón)</label>
              <input id="smtpUser" type="text" value="${esc(w.smtpUser)}" autocomplete="off" placeholder="noreply@tudominio.com" />
            </div>
            <div class="field">
              <label for="smtpPass">Contraseña SMTP</label>
              <div class="input-wrap">
                <input id="smtpPass" type="password" value="${w.useEnvPass ? '' : esc(w.smtpPass)}" placeholder="${w.useEnvPass || deploy.hasSmtpPass ? 'Usando MAIL_PASS del entorno' : 'Contraseña del buzón'}" autocomplete="new-password" />
                <button type="button" class="input-eye" data-toggle-pw="smtpPass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
              </div>
            </div>
          </div>

          ${isCoolify || deploy.hasSmtpPass ? `
            <div class="toggle-list">
              <label class="toggle-row" for="useEnvPass">
                <span class="toggle-info">
                  <strong>Usar contraseña del entorno</strong>
                  <span>Toma automáticamente <code>MAIL_PASS</code> / <code>SMTP_PASS</code> configurado en el servidor.</span>
                </span>
                <span class="switch">
                  <input type="checkbox" id="useEnvPass" ${w.useEnvPass ? 'checked' : ''} />
                  <span class="switch-track"></span>
                </span>
              </label>
            </div>
          ` : ''}
          <input type="hidden" id="smtpSecure" value="0" />
        `}

        ${w.verified ? `
          <div class="callout ok mt-2">
            <div class="callout-ico">${ICONS.checkCircle}</div>
            <div class="callout-body">
              <h3>Conexión SMTP verificada</h3>
              <p>El servidor respondió y autenticó correctamente. Ya puedes continuar al siguiente paso.</p>
            </div>
          </div>
        ` : w.verifyError ? `
          <div class="callout danger mt-2">
            <div class="callout-ico">${ICONS.alert}</div>
            <div class="callout-body">
              <h3>No se pudo verificar el SMTP</h3>
              <p>${esc(w.verifyError)}</p>
            </div>
          </div>
        ` : ''}
      </div>
    `;
    footer = wizardFooter(
      `<button class="btn btn-secondary" data-action="prev">${ICONS.arrowLeft} Atrás</button>`,
      `
        <button class="btn btn-soft" data-action="verify-smtp">${ICONS.plug} Probar conexión</button>
        <button class="btn btn-primary" data-action="next">Continuar ${ICONS.arrowRight}</button>
      `
    );
  }

  /* --- STEP 3: Dominio y DNS --- */
  if (w.step === 3) {
    const suggest = w.dnsSuggest;
    const check = w.dnsCheck;
    body = `
      <div class="wizard-body">
        <div class="step-header">
          <div class="step-kicker">Paso 3 · Dominio y DNS</div>
          <h2>Configura los registros DNS públicos</h2>
          <p>Para asegurar una buena entregabilidad y evitar spam, publica <code>mail.tudominio.com</code> hacia la IP de tu servidor junto con SPF, DKIM y DMARC.</p>
        </div>

        <div class="field">
          <label for="domain">Dominio emisor</label>
          <div class="input-action-row">
            <input id="domain" type="text" value="${esc(w.domain)}" placeholder="tudominio.com" />
            <button class="btn btn-soft" data-action="dns-refresh" type="button">${ICONS.refresh} Generar y comprobar</button>
          </div>
          <span class="field-hint">Introduce solo el dominio raíz, sin <code>https://</code> ni rutas.</span>
        </div>

        ${check ? `<div class="mt-2">${renderDnsStatusCards(check)}</div>` : ''}

        ${suggest ? `
          ${suggest.providerHint ? `
            <div class="callout info mb-2">
              <div class="callout-ico">${ICONS.info}</div>
              <div class="callout-body">
                <h3>Recomendación</h3>
                <p>${esc(suggest.providerHint)}</p>
              </div>
            </div>
          ` : ''}

          ${renderDnsRecordsTable(suggest)}

          ${!suggest.dkim?.found && w.path === 'coolify' ? `
            <div class="callout amber mt-2">
              <div class="callout-ico">${ICONS.key}</div>
              <div class="callout-body">
                <h3>Clave DKIM (docker-mailserver)</h3>
                <p>Cuando <code>mail-init</code> termine de generar las claves en <code>mail-config</code>, Dispatch las leerá automáticamente aquí para que puedas copiar el TXT con un clic.</p>
              </div>
            </div>
          ` : ''}
        ` : ''}
      </div>
    `;
    footer = wizardFooter(
      `<button class="btn btn-secondary" data-action="prev">${ICONS.arrowLeft} Atrás</button>`,
      `<button class="btn btn-primary" data-action="next">Continuar ${ICONS.arrowRight}</button>`
    );
  }

  /* --- STEP 4: Remitente --- */
  if (w.step === 4) {
    const isCpanelToken = w.path === 'cpanel' && w.cpanelMode !== 'manual';
    const initial = (w.fromName || w.fromLocalPart || 'C').trim().charAt(0).toUpperCase();
    const domain = cleanDomain(w.domain) || w.cpanelDiscoveredDomains[0] || 'tudominio.com';

    if (isCpanelToken) {
      const cpDoms = w.cpanelDiscoveredDomains.length ? w.cpanelDiscoveredDomains : [domain];
      const cpEmails = (w.cpanelDiscoveredEmails || []).filter((e) => !domain || e.domain === domain || String(e.email || '').endsWith(`@${domain}`));
      const effectiveSender = w.cpanelSenderMode === 'existing'
        ? (w.cpanelExistingEmail || cpEmails[0]?.email || `sistema@${domain}`)
        : `sistema@${domain}`;

      body = `
        <div class="wizard-body">
          <div class="step-header">
            <div class="step-kicker">Paso 3 · Remitente en cPanel</div>
            <h2>Elige cómo enviará los correos tu cPanel</h2>
            <p>Detectamos tu dominio <code>${esc(domain)}</code> y <strong>${cpEmails.length}</strong> correo${cpEmails.length === 1 ? '' : 's'} en cPanel. Elige entre crear el buzón técnico automático o seleccionar uno existente de tu lista.</p>
          </div>

          ${cpDoms.length > 1 ? `
            <div class="field">
              <label for="wizCpDomain">Dominio principal de cPanel</label>
              <select id="wizCpDomain">
                ${cpDoms.map((d) => `<option value="${esc(d)}" ${d === domain ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </select>
            </div>
          ` : ''}

          <div class="filter-pills mb-2" role="group" aria-label="Tipo de remitente en cPanel">
            <button type="button" class="filter-pill ${w.cpanelSenderMode !== 'existing' ? 'active' : ''}" data-wiz-cp-sender="auto">Automático (sistema@${esc(domain)})</button>
            <button type="button" class="filter-pill ${w.cpanelSenderMode === 'existing' ? 'active' : ''}" data-wiz-cp-sender="existing" ${cpEmails.length ? '' : 'disabled'}>Elegir correo existente (${cpEmails.length})</button>
          </div>

          ${w.cpanelSenderMode === 'existing' && cpEmails.length ? `
            <div class="form-grid-2">
              <div class="field">
                <label for="wizCpExistingEmail">Correo existente en cPanel</label>
                <select id="wizCpExistingEmail">
                  ${cpEmails.map((m) => `<option value="${esc(m.email)}" ${(w.cpanelExistingEmail || cpEmails[0].email) === m.email ? 'selected' : ''}>${esc(m.email)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="wizCpExistingPass">Contraseña de ese buzón</label>
                <div class="input-wrap">
                  <input id="wizCpExistingPass" type="password" value="${esc(w.cpanelExistingPass)}" autocomplete="new-password" placeholder="Contraseña del buzón en cPanel" />
                  <button type="button" class="input-eye" data-toggle-pw="wizCpExistingPass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                </div>
              </div>
            </div>
          ` : `
            <div class="callout ok mb-2">
              <div class="callout-ico">${ICONS.checkCircle}</div>
              <div class="callout-body">
                <h3>Motor automático <code>sistema@${esc(domain)}</code></h3>
                <p>Se creará este buzón técnico con contraseña aleatoria encriptada sin tocar tus cuentas reales. Luego podrás enviar desde cualquier correo válido de <code>${esc(domain)}</code> usando el campo <code>from</code> en la API.</p>
              </div>
            </div>
          `}

          <div class="field">
            <label for="fromName">Nombre visible por defecto</label>
            <input id="fromName" type="text" value="${esc(w.fromName || domain)}" placeholder="Mi Empresa" />
            <span class="field-hint">Remitente configurado: <code>${esc(effectiveSender)}</code></span>
          </div>
        </div>
      `;
    } else {
      body = `
        <div class="wizard-body">
          <div class="step-header">
            <div class="step-kicker">Paso 4 · Identidad del remitente</div>
            <h2>Define cómo verán tus correos</h2>
            <p>Esta dirección aparecerá en la bandeja de entrada de tus destinatarios. Debe coincidir con tu buzón SMTP o un alias permitido.</p>
          </div>

          <div class="form-grid-2">
            <div class="field">
              <label for="fromLocalPart">Dirección remitente</label>
              <div class="input-addon-group">
                <input id="fromLocalPart" type="text" value="${esc(w.fromLocalPart)}" placeholder="noreply" />
                <span class="input-addon">@${esc(domain)}</span>
              </div>
            </div>
            <div class="field">
              <label for="fromName">Nombre visible</label>
              <input id="fromName" type="text" value="${esc(w.fromName)}" placeholder="Mi Aplicación" />
            </div>
          </div>

          <div class="mail-preview-card">
            <div class="mail-preview-bar">
              <span>Vista previa en bandeja de entrada</span>
              <div class="mail-preview-dots" aria-hidden="true"><span></span><span></span><span></span></div>
            </div>
            <div class="mail-preview-content">
              <div class="mail-avatar" id="preview-avatar">${esc(initial)}</div>
              <div class="mail-meta">
                <div class="mail-meta-top">
                  <span class="mail-from-name" id="preview-name">${esc(w.fromName || w.fromLocalPart || 'Correo API')}</span>
                  <span class="mail-time">Ahora</span>
                </div>
                <div class="mail-from-addr" id="preview-email">&lt;${esc(fromEmailPreview())}&gt;</div>
                <div class="mail-subject">Bienvenido a nuestra plataforma</div>
                <div class="mail-snippet">Tu cuenta ha sido verificada y ya puedes comenzar a usar el servicio…</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }
    footer = wizardFooter(
      `<button class="btn btn-secondary" data-action="prev">${ICONS.arrowLeft} Atrás</button>`,
      `<button class="btn btn-primary" data-action="next">Continuar ${ICONS.arrowRight}</button>`
    );
  }

  /* --- STEP 5: Admin --- */
  if (w.step === 5) {
    const pwInfo = passwordScore(w.adminPassword);
    const isCpanelToken = w.path === 'cpanel' && w.cpanelMode !== 'manual';
    const cpDom = cleanDomain(w.domain) || w.cpanelDiscoveredDomains[0] || '';
    const cpSenderSummary = w.cpanelSenderMode === 'existing' && w.cpanelExistingEmail
      ? w.cpanelExistingEmail
      : (cpDom ? `sistema@${cpDom}` : 'Automático (sistema@)');
    body = `
      <div class="wizard-body">
        <div class="step-header">
          <div class="step-kicker">${isCpanelToken ? 'Paso 4' : 'Paso 5'} · Acceso al Dashboard</div>
          <h2>Crea tu cuenta para entrar al panel</h2>
          <p>Estas credenciales son <strong>solo para iniciar sesión en este Dashboard</strong> (administrar API keys, buzones, máscaras y logs). Puedes usar tu correo personal.</p>
        </div>

        <div class="review-summary">
          <div class="review-item">
            <span>${isCpanelToken ? 'Conexión cPanel' : 'Servidor SMTP'}</span>
            <strong title="${esc(isCpanelToken ? w.cpanelUrl : `${w.smtpHost}:${w.smtpPort}`)}">${esc(isCpanelToken ? (w.cpanelUrl || 'cPanel API') : `${w.smtpHost || 'mail'}:${w.smtpPort || 587}`)}</strong>
          </div>
          <div class="review-item">
            <span>Motor / Remitente</span>
            <strong title="${esc(isCpanelToken ? cpSenderSummary : fromEmailPreview())}">${esc(isCpanelToken ? cpSenderSummary : fromEmailPreview())}</strong>
          </div>
          <div class="review-item">
            <span>Dominio</span>
            <strong title="${esc(cpDom || '—')}">${esc(cpDom || '—')}</strong>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="field">
            <label for="adminEmail">Correo para iniciar sesión en el Dashboard</label>
            <input id="adminEmail" type="email" value="${esc(w.adminEmail)}" autocomplete="username" placeholder="tu@correo.com" />
            <span class="field-hint">Solo sirve para entrar a este panel web (no tiene que existir en cPanel).</span>
          </div>
          <div class="field">
            <label for="adminPassword">Contraseña del Dashboard</label>
            <div class="input-wrap">
              <input id="adminPassword" type="password" value="${esc(w.adminPassword)}" autocomplete="new-password" placeholder="Mínimo 8 caracteres" />
              <button type="button" class="input-eye" data-toggle-pw="adminPassword" aria-label="Mostrar contraseña">${ICONS.eye}</button>
            </div>
            <div class="pw-meter" id="pw-meter" data-level="${pwInfo.level}">
              <div class="pw-bars"><span></span><span></span><span></span><span></span></div>
              <span class="pw-label" id="pw-label">${esc(pwInfo.label)}</span>
            </div>
          </div>
        </div>

        <div class="form-grid-2 mt-2">
          <div class="field">
            <label for="wizDashboardUrl">URL del Dashboard (opcional)</label>
            <input id="wizDashboardUrl" type="url" value="${esc(w.dashboardUrl)}" placeholder="https://tudominio.com" />
            <span class="field-hint">Dominio donde abrirás este panel web.</span>
          </div>
          <div class="field">
            <label for="wizApiUrl">URL exclusiva de la API (opcional)</label>
            <input id="wizApiUrl" type="url" value="${esc(w.apiUrl)}" placeholder="https://api.tudominio.com" />
            <span class="field-hint">Si es distinta a la del Dashboard, ocultará el panel web y solo responderá <code>/api/*</code>.</span>
          </div>
        </div>

        ${!isCpanelToken ? `
          <div class="toggle-list mt-2">
            <label class="toggle-row" for="skipVerify">
              <span class="toggle-info">
                <strong>Guardar sin validar conexión SMTP</strong>
                <span>Útil si el servidor de correo aún se está inicializando o activarás las credenciales después.</span>
              </span>
              <span class="switch">
                <input type="checkbox" id="skipVerify" ${w.skipVerify ? 'checked' : ''} />
                <span class="switch-track"></span>
              </span>
            </label>
          </div>
        ` : ''}
      </div>
    `;
    footer = wizardFooter(
      `<button class="btn btn-secondary" data-action="prev">${ICONS.arrowLeft} Atrás</button>`,
      `<button class="btn btn-primary" data-action="finish">${ICONS.check} Guardar y activar API</button>`
    );
  }

  /* --- STEP 6: Listo --- */
  if (w.step === 6) {
    body = `
      <div class="wizard-body">
        <div class="success-hero">
          <div class="success-badge">${ICONS.checkCircle}</div>
          <h1>Todo listo para enviar correos</h1>
          <p>Tu servicio Dispatch quedó configurado con el remitente <strong>${esc(state.overview?.settings?.fromEmail || fromEmailPreview())}</strong>.</p>
        </div>

        <div class="callout amber mb-2">
          <div class="callout-ico">${ICONS.key}</div>
          <div class="callout-body">
            <h3>Guarda tu API Key principal ahora</h3>
            <p>Por seguridad, esta clave completa solo se muestra una vez. Úsala en <code>Authorization: Bearer &lt;key&gt;</code> o en <code>X-API-Key</code>.</p>
          </div>
        </div>

        <div class="secret-box mb-2">
          <code id="api-key-once">${esc(state.apiKeyOnce)}</code>
          <button type="button" class="btn btn-sm btn-copy-dark" data-action="copy-key">${ICONS.copy} Copiar clave</button>
        </div>

        ${w.path !== 'cpanel' && w.dnsSuggest?.records?.length ? `
          <div class="mt-3">
            ${renderDnsRecordsTable(w.dnsSuggest, { compact: true })}
          </div>
        ` : ''}
      </div>
    `;
    footer = wizardFooter(
      w.path === 'cpanel'
        ? `<button type="button" class="btn btn-secondary" data-action="go-dashboard-cpanel">${ICONS.mail} Abrir cPanel Mail</button>`
        : `<button type="button" class="btn btn-secondary" data-action="go-dashboard-dns">${ICONS.globe} Ver estado DNS</button>`,
      `<button class="btn btn-primary" data-action="go-dashboard">Abrir el portal ${ICONS.arrowRight}</button>`
    );
  }

  const stepsMeta = wizardStepList();
  const displayIdx = Math.max(1, stepsMeta.findIndex((s) => s.id === w.step) + 1);

  app.innerHTML = `
    <div class="wizard-shell fade-in">
      <header class="wizard-topbar">
        ${renderBrand('Asistente de configuración')}
        <div class="step-counter-pill">Paso ${displayIdx} de ${stepsMeta.length}</div>
      </header>
      ${renderWizardStepper()}
      <main class="wizard-frame">${body}${footer}</main>
    </div>
  `;

  bindWizard();
}

function readWizardFields() {
  const w = state.wizard;
  const val = (id) => document.getElementById(id)?.value;
  const checked = (id) => Boolean(document.getElementById(id)?.checked);

  if (document.getElementById('smtpHost')) {
    w.provider = val('provider') || w.provider;
    w.smtpHost = val('smtpHost') || (w.path === 'coolify' ? 'mail' : '');
    w.smtpPort = Number(val('smtpPort') || 587);
    w.smtpUser = val('smtpUser') || '';
    w.smtpPass = val('smtpPass') || '';
    w.smtpSecure = checked('smtpSecure');
    if (document.getElementById('useEnvPass')) {
      w.useEnvPass = checked('useEnvPass');
    }
  }
  if (document.getElementById('wizCpanelUrl')) {
    w.cpanelUrl = val('wizCpanelUrl') || '';
    w.cpanelUser = val('wizCpanelUser') || '';
    w.cpanelToken = val('wizCpanelToken') || '';
    w.cpanelSelfSigned = checked('wizCpanelSelfSigned');
  }
  if (document.getElementById('wizCpDomain')) {
    w.domain = val('wizCpDomain') || w.domain;
  }
  if (document.getElementById('wizCpExistingEmail')) {
    w.cpanelExistingEmail = val('wizCpExistingEmail') || '';
    w.cpanelExistingPass = val('wizCpExistingPass') || '';
  }
  if (document.getElementById('fromName') && !document.getElementById('fromLocalPart')) {
    w.fromName = val('fromName') || '';
  }
  if (document.getElementById('wizDashboardUrl')) {
    w.dashboardUrl = val('wizDashboardUrl') || '';
    w.apiUrl = val('wizApiUrl') || '';
  }
  if (document.getElementById('domain')) w.domain = val('domain') || '';
  if (document.getElementById('fromLocalPart')) {
    w.fromLocalPart = val('fromLocalPart') || 'noreply';
    w.fromName = val('fromName') || '';
  }
  if (document.getElementById('adminEmail')) {
    w.adminEmail = val('adminEmail') || '';
    w.adminPassword = val('adminPassword') || '';
    w.skipVerify = checked('skipVerify');
  }
}

function smtpPassPayload() {
  const w = state.wizard;
  if (w.useEnvPass || (!w.smtpPass && w.deploy?.hasSmtpPass)) return '__ENV__';
  return w.smtpPass;
}

async function applyPreset(provider) {
  try {
    const data = await api('/api/setup/smtp-presets');
    const preset = data.presets.find((p) => p.id === provider);
    if (!preset) return;
    state.wizard.provider = provider;
    state.wizard.verified = false;
    state.wizard.verifyError = '';
    if (provider === 'coolify') {
      state.wizard.path = 'coolify';
      state.wizard.smtpHost = 'mail';
      state.wizard.smtpPort = 587;
      state.wizard.smtpSecure = false;
      state.wizard.useEnvPass = true;
      if (state.wizard.deploy?.smtpUser) state.wizard.smtpUser = state.wizard.deploy.smtpUser;
    } else if (provider !== 'custom') {
      state.wizard.path = 'provider';
      state.wizard.smtpHost = preset.host || state.wizard.smtpHost;
      state.wizard.smtpPort = preset.port || 587;
      state.wizard.smtpSecure = Boolean(preset.secure);
      state.wizard.useEnvPass = false;
    } else {
      state.wizard.path = 'provider';
      state.wizard.useEnvPass = false;
    }
    renderWizard();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function bindWizard() {
  bindPasswordToggles();

  // Clickable completed steps
  app.querySelectorAll('[data-goto-step]').forEach((btn) => {
    btn.addEventListener('click', () => {
      readWizardFields();
      state.wizard.step = Number(btn.dataset.gotoStep);
      renderWizard();
    });
  });

  // Provider cards (Step 2 External)
  app.querySelectorAll('[data-provider]').forEach((btn) => {
    btn.addEventListener('click', () => {
      readWizardFields();
      applyPreset(btn.dataset.provider);
    });
  });

  // Inline copy buttons (Step 3 DNS)
  app.querySelectorAll('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', () => {
      copyToClipboard(btn.dataset.copyText, btn, 'Registro DNS copiado');
    });
  });

  // Live preview updates (Step 4)
  const localInput = document.getElementById('fromLocalPart');
  const nameInput = document.getElementById('fromName');
  const updateSenderPreview = () => {
    readWizardFields();
    const name = (state.wizard.fromName || state.wizard.fromLocalPart || 'Dispatch').trim();
    const avatarEl = document.getElementById('preview-avatar');
    const nameEl = document.getElementById('preview-name');
    const emailEl = document.getElementById('preview-email');
    if (avatarEl) avatarEl.textContent = name.charAt(0).toUpperCase() || 'D';
    if (nameEl) nameEl.textContent = name;
    if (emailEl) emailEl.textContent = `<${fromEmailPreview()}>`;
  };
  localInput?.addEventListener('input', updateSenderPreview);
  nameInput?.addEventListener('input', updateSenderPreview);

  // Live password meter (Step 5)
  const adminPw = document.getElementById('adminPassword');
  adminPw?.addEventListener('input', () => {
    const info = passwordScore(adminPw.value);
    const meter = document.getElementById('pw-meter');
    const label = document.getElementById('pw-label');
    if (meter) meter.dataset.level = String(info.level);
    if (label) label.textContent = info.label;
  });

  // Toggle env pass updates placeholder cleanly & typing manual password unchecks env toggle
  const envPassToggle = document.getElementById('useEnvPass');
  const smtpPassInput = document.getElementById('smtpPass');
  envPassToggle?.addEventListener('change', () => {
    if (smtpPassInput) {
      smtpPassInput.placeholder = envPassToggle.checked
        ? 'Usando MAIL_PASS del entorno'
        : 'Contraseña del buzón';
    }
  });
  smtpPassInput?.addEventListener('input', () => {
    if (smtpPassInput.value && envPassToggle?.checked) {
      envPassToggle.checked = false;
      state.wizard.useEnvPass = false;
    }
  });

  // Live autofill when typing cPanel email in Wizard Step 2
  const wizardSmtpUser = document.getElementById('smtpUser');
  if (wizardSmtpUser && (state.wizard.path === 'cpanel' || state.wizard.provider === 'cpanel')) {
    wizardSmtpUser.addEventListener('input', () => {
      const info = deriveCpanelFromEmail(wizardSmtpUser.value);
      if (!info) return;
      const hostEl = document.getElementById('smtpHost');
      if (hostEl && (!hostEl.value || hostEl.value.startsWith('mail.'))) {
        hostEl.value = info.host;
      }
      state.wizard.smtpHost = hostEl?.value || info.host;
      state.wizard.domain = info.domain;
      state.wizard.fromLocalPart = info.local;
    });
  }

  // Port pills for cPanel in Wizard Step 2
  app.querySelectorAll('[data-wiz-cpanel-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      readWizardFields();
      state.wizard.cpanelMode = btn.dataset.wizCpanelMode;
      renderWizard();
    });
  });

  app.querySelectorAll('[data-wiz-cp-sender]').forEach((btn) => {
    btn.addEventListener('click', () => {
      readWizardFields();
      state.wizard.cpanelSenderMode = btn.dataset.wizCpSender;
      renderWizard();
    });
  });

  document.getElementById('wizCpDomain')?.addEventListener('change', (e) => {
    readWizardFields();
    state.wizard.domain = e.target.value;
    state.wizard.cpanelExistingEmail = '';
    renderWizard();
  });

  app.querySelectorAll('[data-cpanel-port]').forEach((btn) => {
    btn.addEventListener('click', () => {
      readWizardFields();
      const port = Number(btn.dataset.cpanelPort);
      state.wizard.smtpPort = port;
      state.wizard.smtpSecure = port === 465;
      renderWizard();
    });
  });

  // Action buttons
  app.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      readWizardFields();

      if (action === 'path-coolify') {
        state.wizard.path = 'coolify';
        state.wizard.provider = 'coolify';
        state.wizard.smtpHost = state.wizard.deploy?.smtpHost || 'mail';
        state.wizard.smtpPort = state.wizard.deploy?.smtpPort || 587;
        state.wizard.smtpSecure = false;
        if (state.wizard.deploy?.smtpUser) state.wizard.smtpUser = state.wizard.deploy.smtpUser;
        state.wizard.useEnvPass = Boolean(state.wizard.deploy?.hasSmtpPass);
        renderWizard();
        return;
      }

      if (action === 'path-cpanel') {
        state.wizard.path = 'cpanel';
        state.wizard.provider = 'cpanel';
        const info = deriveCpanelFromEmail(state.wizard.smtpUser);
        state.wizard.smtpHost = info?.host || (state.wizard.domain ? `mail.${cleanDomain(state.wizard.domain)}` : '');
        state.wizard.smtpPort = 465;
        state.wizard.smtpSecure = true;
        state.wizard.useEnvPass = false;
        state.wizard.verified = false;
        state.wizard.verifyError = '';
        renderWizard();
        return;
      }

      if (action === 'path-provider') {
        state.wizard.path = 'provider';
        state.wizard.provider = 'custom';
        state.wizard.smtpHost = '';
        state.wizard.smtpPort = 587;
        state.wizard.smtpSecure = false;
        state.wizard.useEnvPass = false;
        renderWizard();
        return;
      }

      if (action === 'cpanel-test' || action === 'cpanel-sync') {
        const cpanelUrl = document.getElementById('cpanel-url')?.value?.trim() || '';
        const cpanelUser = document.getElementById('cpanel-user')?.value?.trim() || '';
        const cpanelToken = document.getElementById('cpanel-token')?.value?.trim() || '';
        state.cpanel = { ...state.cpanel, url: cpanelUrl, user: cpanelUser, token: cpanelToken };
        if (!cpanelUrl || !cpanelUser || !cpanelToken) {
          return toast('Completa URL de cPanel, usuario y API Token', 'error');
        }
        setBtnLoading(btn, true, action === 'cpanel-test' ? 'Probando…' : 'Aplicando DNS…');
        try {
          const endpoint = action === 'cpanel-test' ? '/api/setup/cpanel/test' : '/api/setup/cpanel/sync-dns';
          const res = await api(endpoint, {
            method: 'POST',
            body: JSON.stringify({
              cpanelUrl,
              cpanelUser,
              cpanelToken,
              domain: state.wizard.domain,
              smtpHost: state.wizard.smtpHost,
            }),
          });
          state.cpanel.result = {
            ok: true,
            title: action === 'cpanel-test' ? 'Conexión cPanel exitosa' : 'DNS aplicados en cPanel',
            message: res.message || `Zona ${res.zone} actualizada (${res.added} creados, ${res.edited} actualizados).`,
            summary: res.summary || [],
          };
          toast(state.cpanel.result.title);
          if (action === 'cpanel-sync') await refreshDns(false);
          renderWizard();
        } catch (err) {
          state.cpanel.result = { ok: false, title: 'No se pudo conectar con cPanel', message: err.message };
          toast(err.message, 'error');
          renderWizard();
        }
        return;
      }

      if (action === 'next') {
        if (state.wizard.step === 1 && !state.wizard.path) {
          return toast('Elige Coolify, cPanel o proveedor externo', 'error');
        }
        if (state.wizard.step === 2) {
          if (state.wizard.path === 'cpanel' && state.wizard.cpanelMode !== 'manual') {
            if (!state.wizard.cpanelUrl || !state.wizard.cpanelUser || !state.wizard.cpanelToken) {
              return toast('Completa URL de cPanel, usuario y API Token', 'error');
            }
            setBtnLoading(btn, true, 'Consultando cPanel…');
            try {
              const disc = await api('/api/setup/cpanel/discover', {
                method: 'POST',
                body: JSON.stringify({
                  cpanelUrl: state.wizard.cpanelUrl,
                  cpanelUser: state.wizard.cpanelUser,
                  cpanelToken: state.wizard.cpanelToken,
                  allowSelfSigned: state.wizard.cpanelSelfSigned,
                }),
              });
              state.wizard.provider = 'cpanel';
              state.wizard.cpanelDiscoveredDomains = disc.domains || [];
              state.wizard.cpanelDiscoveredEmails = disc.emails || [];
              if (disc.domains?.length) {
                state.wizard.domain = disc.domains[0];
              }
              state.wizard.step = 4;
              renderWizard();
            } catch (err) {
              setBtnLoading(btn, false);
              toast(err.message, 'error');
            }
            return;
          }
          if (!state.wizard.smtpHost || !state.wizard.smtpUser) {
            return toast('Completa el host y el usuario SMTP', 'error');
          }
          if (!state.wizard.useEnvPass && !state.wizard.smtpPass && !state.wizard.deploy?.hasSmtpPass) {
            return toast('Indica la contraseña SMTP o activa la del entorno', 'error');
          }
          if (state.wizard.path === 'cpanel') {
            const info = deriveCpanelFromEmail(state.wizard.smtpUser);
            if (info) {
              state.wizard.domain = info.domain;
              state.wizard.fromLocalPart = info.local;
            }
          }
        }
        if (state.wizard.step === 4 && state.wizard.path === 'cpanel' && state.wizard.cpanelMode !== 'manual') {
          if (state.wizard.cpanelSenderMode === 'existing') {
            if (!state.wizard.cpanelExistingEmail || !state.wizard.cpanelExistingPass) {
              return toast('Selecciona el correo existente y escribe su contraseña en cPanel', 'error');
            }
          }
          state.wizard.step = 5;
          renderWizard();
          return;
        }
        if (state.wizard.step === 3) {
          if (!state.wizard.domain) return toast('Indica el dominio emisor', 'error');
          if (!state.wizard.dnsSuggest) await refreshDns(false);
        }
        if (state.wizard.step === 4) {
          if (!state.wizard.fromLocalPart.trim()) return toast('Indica la dirección del remitente', 'error');
        }
        state.wizard.step += 1;
        if (state.wizard.step === 3 && state.wizard.path === 'cpanel') {
          state.wizard.step = 4;
        }
        if (state.wizard.step === 3 && state.wizard.domain && !state.wizard.dnsSuggest) {
          await refreshDns(false);
        }
        renderWizard();
        return;
      }

      if (action === 'prev') {
        state.wizard.step = Math.max(1, state.wizard.step - 1);
        if (state.wizard.step === 3 && state.wizard.path === 'cpanel') {
          state.wizard.step = 2;
        }
        renderWizard();
        return;
      }

      if (action === 'verify-smtp') {
        setBtnLoading(btn, true, 'Probando…');
        try {
          const result = await api('/api/setup/verify-smtp', {
            method: 'POST',
            body: JSON.stringify({
              smtpHost: state.wizard.smtpHost,
              smtpPort: state.wizard.smtpPort,
              smtpSecure: state.wizard.smtpSecure,
              smtpUser: state.wizard.smtpUser,
              smtpPass: smtpPassPayload(),
            }),
          });
          state.wizard.verified = true;
          state.wizard.verifyError = '';
          toast(result.message || 'Conexión SMTP verificada');
          renderWizard();
        } catch (err) {
          state.wizard.verified = false;
          state.wizard.verifyError = err.data?.message || err.message;
          toast(state.wizard.verifyError, 'error');
          renderWizard();
        }
        return;
      }

      if (action === 'dns-refresh') {
        setBtnLoading(btn, true, 'Consultando…');
        await refreshDns(true);
        return;
      }

      if (action === 'finish') {
        await finishSetup(btn);
        return;
      }

      if (action === 'enter-manual') {
        state.wizard.expressMode = false;
        state.wizard.step = 1;
        renderWizard();
        return;
      }

      if (action === 'enter-cpanel') {
        state.wizard.expressMode = false;
        state.wizard.path = 'cpanel';
        state.wizard.provider = 'cpanel';
        state.wizard.smtpHost = '';
        state.wizard.smtpPort = 465;
        state.wizard.smtpSecure = true;
        state.wizard.useEnvPass = false;
        state.wizard.step = 2;
        renderWizard();
        return;
      }

      if (action === 'enter-express') {
        state.wizard.expressMode = true;
        renderWizard();
        return;
      }

      if (action === 'retry-preflight') {
        await runPreflight();
        return;
      }

      if (action === 'copy-zone') {
        const text = formatDnsZoneText(state.wizard.dnsSuggest);
        if (text) await copyToClipboard(text, btn, 'Registros DNS copiados');
        return;
      }

      if (action === 'copy-key') {
        await copyToClipboard(state.apiKeyOnce, btn, 'API key copiada');
        return;
      }

      if (action === 'go-dashboard-cpanel') {
        state.dashTab = 'cpanel';
        setBtnLoading(btn, true, 'Abriendo…');
        await loadDashboard();
        return;
      }

      if (action === 'go-dashboard-dns') {
        state.dashTab = 'dns';
        setBtnLoading(btn, true, 'Abriendo…');
        await loadDns();
        await loadDashboard();
        return;
      }

      if (action === 'go-dashboard') {
        setBtnLoading(btn, true, 'Abriendo…');
        await loadDashboard();
      }
    });
  });
}

async function refreshDns(rerender = true) {
  readWizardFields();
  if (!state.wizard.domain.trim()) {
    toast('Escribe el dominio primero', 'error');
    if (rerender) renderWizard();
    return;
  }
  try {
    state.wizard.dnsSuggest = await api('/api/setup/dns-suggest', {
      method: 'POST',
      body: JSON.stringify({
        domain: state.wizard.domain,
        smtpHost: state.wizard.smtpHost,
      }),
    });
    state.wizard.dnsCheck = await api('/api/setup/dns-check', {
      method: 'POST',
      body: JSON.stringify({
        domain: state.wizard.domain,
        smtpHost: state.wizard.smtpHost,
      }),
    });
    if (rerender) {
      toast('Registros DNS actualizados');
      renderWizard();
    }
  } catch (err) {
    toast(err.message, 'error');
    if (rerender) renderWizard();
  }
}

async function finishSetup(btn) {
  readWizardFields();
  const w = state.wizard;
  if (!w.adminEmail || w.adminPassword.length < 8) {
    return toast('Ingresa un email válido y una contraseña de al menos 8 caracteres', 'error');
  }
  setBtnLoading(btn, true, 'Guardando…');
  try {
    const data = await api('/api/setup/complete', {
      method: 'POST',
      body: JSON.stringify({
        adminEmail: w.adminEmail,
        adminPassword: w.adminPassword,
        provider: w.provider,
        smtpHost: w.smtpHost || 'mail',
        smtpPort: w.smtpPort || 587,
        smtpSecure: w.smtpSecure,
        smtpUser: w.smtpUser,
        smtpPass: smtpPassPayload(),
        domain: w.domain,
        fromLocalPart: w.fromLocalPart,
        fromName: w.fromName,
        skipVerify: w.skipVerify,
        dashboardUrl: w.dashboardUrl,
        apiUrl: w.apiUrl,
        ...(w.path === 'cpanel' && w.cpanelMode !== 'manual' ? {
          cpanelUrl: w.cpanelUrl,
          cpanelUser: w.cpanelUser,
          cpanelToken: w.cpanelToken,
          allowSelfSigned: w.cpanelSelfSigned,
          cpanelSenderMode: w.cpanelSenderMode || 'auto',
          cpanelExistingEmail: w.cpanelExistingEmail || '',
          cpanelExistingPass: w.cpanelExistingPass || '',
        } : {}),
      }),
    });
    state.setupComplete = true;
    state.token = data.token;
    localStorage.setItem('admin_token', data.token);
    state.apiKeyOnce = data.apiKey;
    localStorage.setItem('api_key_once', data.apiKey);
    state.wizard.expressMode = false;
    state.wizard.step = 6;
    if (data.dns) {
      state.wizard.dnsSuggest = data.dns;
    }
    state.overview = {
      settings: { fromEmail: data.fromEmail, domain: data.domain },
      publicUrl: window.location.origin,
    };
    toast('Configuración guardada correctamente');
    renderWizard();
  } catch (err) {
    setBtnLoading(btn, false);
    const extra = err.data?.verify?.message ? ` (${err.data.verify.message})` : '';
    toast(err.message + extra, 'error');
  }
}

/* ============================================================================
   PORTAL / DASHBOARD
   ============================================================================ */
const PORTAL_NAV = [
  { id: 'api', label: 'Integración API', icon: 'code', title: 'Integración API', subtitle: 'Endpoint, ejemplos listos para copiar y esquema del payload.' },
  { id: 'inbox', label: 'Revisar correos', icon: 'inbox', title: 'Revisar correos', subtitle: 'Bandeja unificada de máscaras y correos reales, con filtro y lectura/respuesta.' },
  { id: 'mailboxes', label: 'Lista de correos', icon: 'mail', title: 'Lista de correos', subtitle: 'Crea y administra correos reales, máscaras y backups.' },
  { id: 'test', label: 'Correo de prueba', icon: 'send', title: 'Correo de prueba', subtitle: 'Valida que tu servidor SMTP entrega mensajes correctamente.' },
  { id: 'cpanel', label: 'cPanel Mail', icon: 'mail', title: 'cPanel Mail', subtitle: 'Conecta tu token de cPanel para gestionar buzones y DKIM directamente.', modes: ['cpanel'] },
  { id: 'dns', label: 'Dominio y DNS', icon: 'globe', title: 'Dominio y DNS', subtitle: 'Diagnóstico anti-spam en vivo y registros DNS listos para copiar del ambiente activo.', modes: ['coolify', 'custom'] },
  { id: 'keys', label: 'API Keys', icon: 'key', title: 'Claves de API', subtitle: 'Administra credenciales de acceso para tus aplicaciones.' },
  { id: 'logs', label: 'Historial', icon: 'list', title: 'Historial de envíos', subtitle: 'Registro de correos procesados recientemente por la API.' },
  { id: 'settings', label: 'Configuración', icon: 'sliders', title: 'Configuración', subtitle: 'Administra tus ambientes (dominios), proveedor SMTP activo y credenciales.' },
];

function activeProvider() {
  const o = state.overview || {};
  const s = o.settings || {};
  return o.provider || s.provider || (s.smtpHost === 'mail' ? 'coolify' : o.cpanel?.connected ? 'cpanel' : 'custom');
}

function providerMeta(mode) {
  if (mode === 'cpanel') return { label: 'cPanel Mail', short: 'cPanel · Hosting', icon: 'globe' };
  if (mode === 'coolify') return { label: 'Coolify SMTP', short: 'Coolify · Interno', icon: 'server' };
  return { label: 'SMTP Externo', short: 'Otro proveedor', icon: 'cloud' };
}

function visiblePortalNav() {
  const mode = activeProvider();
  return PORTAL_NAV.filter((item) => !item.modes || item.modes.includes(mode));
}

function renderPortalSection(o, s) {
  /* --- TAB: API --- */
  if (state.dashTab === 'api') {
    const modeBar = `
      <div class="api-mode-bar">
        <div class="api-mode-pills" role="tablist" aria-label="Modo de integración">
          <button type="button" class="api-mode-pill ${state.apiMode !== 'smtp' ? 'active' : ''}" data-api-mode="http">
            ${ICONS.code} API HTTP <span class="api-mode-tag">Recomendado</span>
          </button>
          <button type="button" class="api-mode-pill ${state.apiMode === 'smtp' ? 'active' : ''}" data-api-mode="smtp">
            ${ICONS.server} SMTP Directo <span class="api-mode-tag">Sin usar esta API</span>
          </button>
        </div>
        <span class="api-mode-hint">
          ${state.apiMode === 'smtp'
            ? `Conéctate directo al SMTP de ${esc(providerMeta(activeProvider()).label)} desde Nodemailer, Laravel, Python, PHP u Outlook.`
            : 'Envía correos, gestiona buzones y lee respuestas vía REST con tu API Key.'}
        </span>
      </div>
    `;

    if (state.apiMode === 'smtp') {
      const targetEmail = (s.smtpUser || s.fromEmail || '').toLowerCase();
      return `
        ${modeBar}
        <div class="card">
          <div class="card-body">
            ${renderDirectSmtpPanel(targetEmail, state.cpanelMail, { standalone: true })}
          </div>
        </div>
      `;
    }

    const ops = getApiOperations();
    const activeOp = getActiveApiOp();
    const examples = codeExamples(activeOp);
    const rawCode = examples[state.lang] || examples.curl;
    const rawResponse = JSON.stringify(activeOp.response, null, 2);
    const endpoint = `${publicBase()}${activeOp.path}`;
    const groups = [...new Set(ops.map((item) => item.group))];

    return `
      ${modeBar}
      <div class="card" id="api-playground-card">
        <div class="api-explorer">
          <aside class="api-sidebar" aria-label="Operaciones de API">
            ${groups.map((grp) => `
              <div class="api-nav-section">
                <div class="api-nav-heading">${esc(grp)}</div>
                ${ops.filter((item) => item.group === grp).map((item) => `
                  <button type="button" class="api-nav-item ${item.id === activeOp.id ? 'active' : ''}" data-api-op="${esc(item.id)}">
                    <span class="api-method-tag tag-${esc(item.method.toLowerCase())}">${esc(item.method)}</span>
                    <span class="api-nav-label">${esc(item.label)}</span>
                  </button>
                `).join('')}
              </div>
            `).join('')}
          </aside>

          <div class="api-workspace">
            <div class="api-workspace-head">
              <div class="api-workspace-title">
                <h2>${esc(activeOp.label)}</h2>
                <p>${esc(activeOp.description)}</p>
              </div>
              <div class="api-auth-box">
                <span class="api-auth-caption">Autenticación</span>
                <div class="filter-pills" role="group" aria-label="Formato de autenticación">
                  <button type="button" class="filter-pill ${state.authStyle !== 'apikey' ? 'active' : ''}" data-auth-style="bearer">Bearer Token</button>
                  <button type="button" class="filter-pill ${state.authStyle === 'apikey' ? 'active' : ''}" data-auth-style="apikey">X-API-Key</button>
                </div>
              </div>
            </div>

            <div class="endpoint-bar">
              <span class="method-pill method-${esc(activeOp.method.toLowerCase())}">${esc(activeOp.method)}</span>
              <span class="endpoint-url">${esc(endpoint)}</span>
              <button type="button" class="btn btn-secondary btn-sm" data-copy-endpoint="${esc(endpoint)}">${ICONS.copy} Copiar URL</button>
            </div>

            <div class="api-subblock">
              <div class="api-subblock-head">
                <span class="api-subblock-title">Ejemplo de llamada</span>
              </div>
              <div class="code-window">
                <div class="code-window-bar">
                  <div class="lang-tabs" role="tablist">
                    ${Object.keys(examples).map((k) => `
                      <button type="button" role="tab" aria-selected="${state.lang === k}" class="lang-tab ${state.lang === k ? 'active' : ''}" data-lang="${k}">${esc(LANG_LABELS[k] || k)}</button>
                    `).join('')}
                  </div>
                  <button type="button" class="copy-code-btn" data-action="copy-code">${ICONS.copy} Copiar código</button>
                </div>
                <pre><code id="code-sample-visual">${highlightCode(rawCode)}</code></pre>
              </div>
            </div>

            <div class="api-subblock">
              <div class="api-subblock-head">
                <span class="api-subblock-title">Parámetros (${esc(activeOp.method)} ${esc(activeOp.path.split('?')[0])})</span>
              </div>
              <div class="api-params-wrap">
                <div class="table-wrap">
                  <table class="schema-table">
                    <thead>
                      <tr>
                        <th>Campo</th>
                        <th>Tipo</th>
                        <th>Requisito</th>
                        <th>Descripción</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${activeOp.fields.map((f) => `
                        <tr>
                          <td><code>${esc(f.name)}</code></td>
                          <td><span class="type-pill">${esc(f.type)}</span></td>
                          <td><span class="badge badge-${esc(f.reqKind || 'neutral')}">${esc(f.req)}</span></td>
                          <td>${esc(f.desc)}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div class="api-subblock">
              <div class="api-subblock-head">
                <span class="api-subblock-title">Respuesta esperada</span>
              </div>
              <div class="code-window">
                <div class="code-window-bar">
                  <span class="code-status-pill"><span class="code-status-dot"></span> 200 OK · application/json</span>
                  <button type="button" class="copy-code-btn" data-action="copy-response">${ICONS.copy} Copiar JSON</button>
                </div>
                <pre><code>${highlightCode(rawResponse)}</code></pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* --- TAB: UNIFIED INBOX --- */
  if (state.dashTab === 'inbox') {
    return renderInboxView(o, s);
  }

  /* --- TAB: MAILBOXES & MASKED ALIASES HUB --- */
  if (state.dashTab === 'mailboxes') {
    return renderMailboxesHub(o, s);
  }

  /* --- TAB: TEST MAIL --- */
  if (state.dashTab === 'test') {
    const initial = (s.fromName || s.fromEmail || 'D').trim().charAt(0).toUpperCase();
    return `
      <div class="split-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h2>Enviar mensaje de verificación</h2>
              <p>Dispara un correo real usando tu configuración SMTP activa.</p>
            </div>
          </div>
          <div class="card-body">
            <form id="test-form">
              <div class="field">
                <label for="test-from">Enviar desde (remitente)</label>
                <input id="test-from" name="from" type="email" required value="${esc(s.fromEmail || '')}" placeholder="ventas@${esc(s.domain || 'tudominio.com')}" />
                <span class="field-hint">Por defecto usa tu buzón activo, o puedes escribir otro correo de <code>${esc(s.domain || 'tu dominio')}</code>.</span>
              </div>
              <div class="field">
                <label for="test-to">Correo de destino</label>
                <input id="test-to" name="to" type="email" required placeholder="tu@email.com" />
                <span class="field-hint">Usa una cuenta real donde puedas revisar bandeja de entrada y spam.</span>
              </div>
              <div class="form-grid-2">
                <div class="field">
                  <label for="test-cc">CC <span class="field-tag">Opcional</span></label>
                  <input id="test-cc" name="cc" type="text" placeholder="copia@ejemplo.com, otro@ejemplo.com" />
                </div>
                <div class="field">
                  <label for="test-bcc">BCC (copia oculta) <span class="field-tag">Opcional</span></label>
                  <input id="test-bcc" name="bcc" type="text" placeholder="oculto@ejemplo.com" />
                </div>
              </div>
              <div class="field">
                <label for="test-attachments">Archivo(s) adjunto(s) <span class="field-tag">Opcional · máx. 10 MB</span></label>
                <input id="test-attachments" name="attachments" type="file" multiple />
                <span class="field-hint">Puedes adjuntar hasta 5 archivos (PDF, imágenes, documentos, etc.) para probar el envío completo.</span>
              </div>
              <button id="test-submit" class="btn btn-primary mt-1" type="submit">${ICONS.send} Enviar correo de prueba</button>
            </form>

            ${state.testResult ? `
              <div class="callout ${state.testResult.ok ? 'ok' : 'danger'} mt-2">
                <div class="callout-ico">${state.testResult.ok ? ICONS.checkCircle : ICONS.alert}</div>
                <div class="callout-body">
                  <h3>${state.testResult.ok ? 'Correo entregado al SMTP' : 'Error al enviar prueba'}</h3>
                  <p>${esc(state.testResult.message)}</p>
                  ${state.testResult.messageId ? `<p class="mt-1">ID: <code>${esc(state.testResult.messageId)}</code></p>` : ''}
                </div>
              </div>
            ` : ''}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2>Vista previa del mensaje</h2>
              <p>Así llegará la prueba al destinatario.</p>
            </div>
          </div>
          <div class="card-body">
            <div class="mail-preview-card" style="margin-top:0">
              <div class="mail-preview-bar">
                <span>Bandeja de entrada</span>
                <div class="mail-preview-dots" aria-hidden="true"><span></span><span></span><span></span></div>
              </div>
              <div class="mail-preview-content">
                <div class="mail-avatar">${esc(initial)}</div>
                <div class="mail-meta">
                  <div class="mail-meta-top">
                    <span class="mail-from-name">${esc(s.fromName || 'Dispatch')}</span>
                    <span class="mail-time">Ahora</span>
                  </div>
                  <div class="mail-from-addr">&lt;${esc(s.fromEmail || '—')}&gt;</div>
                  <div class="mail-subject">Prueba SMTP Mail API</div>
                  <div class="mail-snippet">Si recibes este mensaje, tu SMTP Mail API está configurada correctamente. Dominio: ${esc(s.domain || '—')}.</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* --- TAB: API KEYS --- */
  if (state.dashTab === 'keys') {
    const keys = o.apiKeys || [];
    const activeCount = keys.filter((k) => !k.revoked).length;
    const revealedPanels = Object.entries(state.revealedKeys || {})
      .map(([id, rawKey]) => {
        const meta = keys.find((k) => String(k.id) === String(id));
        if (!meta || !rawKey) return '';
        return `
          <div class="card key-reveal-card">
            <div class="card-body">
              <div class="callout amber mb-2">
                <div class="callout-ico">${ICONS.key}</div>
                <div class="callout-body">
                  <h3>${esc(meta.name)} · Lista para copiar</h3>
                  <p>Esta es la clave completa. Cópiala ahora; puedes ocultarla cuando termines.</p>
                </div>
                <button type="button" class="icon-btn" data-hide-key="${esc(id)}" title="Ocultar clave">${ICONS.x}</button>
              </div>
              <div class="secret-box">
                <code>${esc(rawKey)}</code>
                <button type="button" class="btn btn-sm btn-copy-dark" data-copy-revealed="${esc(id)}">${ICONS.copy} Copiar</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      ${state.apiKeyOnce ? `
        <div class="card">
          <div class="card-body">
            <div class="callout amber mb-2">
              <div class="callout-ico">${ICONS.key}</div>
              <div class="callout-body">
                <h3>Última clave generada · Lista para usar</h3>
                <p>Puedes copiarla ahora o volver a verla desde la tabla con el botón <strong>Ver</strong>.</p>
              </div>
              <button type="button" class="icon-btn" data-action="dismiss-key" title="Ocultar aviso">${ICONS.x}</button>
            </div>
            <div class="secret-box">
              <code>${esc(state.apiKeyOnce)}</code>
              <button type="button" class="btn btn-sm btn-copy-dark" data-action="copy-key">${ICONS.copy} Copiar</button>
            </div>
          </div>
        </div>
      ` : ''}

      ${revealedPanels}

      <div class="card">
        <div class="card-header">
          <div>
            <h2>Claves registradas (${activeCount} activas)</h2>
            <p>Crea claves independientes por proyecto o entorno para revocarlas sin afectar al resto.</p>
          </div>
          <form id="new-key-form" class="inline-create-form">
            <input name="name" type="text" maxlength="80" value="${esc(state.keyNameDraft)}" placeholder="Nombre (ej. Backend Prod)" />
            <select name="scope" aria-label="Permiso de la clave" style="min-height:36px;padding:.35rem .6rem;border:1px solid var(--line);border-radius:8px;background:var(--surface);font-size:.8rem;color:var(--ink)">
              <option value="full" ${state.keyScopeDraft !== 'send_only' ? 'selected' : ''}>Acceso completo</option>
              <option value="send_only" ${state.keyScopeDraft === 'send_only' ? 'selected' : ''}>Solo envío</option>
            </select>
            <button id="new-key-submit" class="btn btn-primary btn-sm" type="submit">${ICONS.plus} Nueva clave</button>
          </form>
        </div>

        ${keys.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Clave</th>
                  <th>Permiso</th>
                  <th>Estado</th>
                  <th>Creada</th>
                  <th>Último uso</th>
                  <th style="text-align:right">Acción</th>
                </tr>
              </thead>
              <tbody>
                ${keys.map((k) => {
                  const revealed = Boolean(state.revealedKeys[k.id]);
                  const isSendOnly = k.scope === 'send_only';
                  return `
                  <tr class="${revealed ? 'row-key-revealed' : ''}">
                    <td><strong style="color:var(--ink)">${esc(k.name)}</strong></td>
                    <td>
                      ${revealed
                        ? `<span class="badge badge-warn">Visible arriba</span>`
                        : `<code>${esc(k.key_prefix)}…</code>`}
                    </td>
                    <td>
                      ${isSendOnly
                        ? '<span class="badge badge-neutral" title="Solo puede enviar correos">Solo envío</span>'
                        : '<span class="badge badge-info" title="Acceso completo">Completa</span>'}
                    </td>
                    <td>
                      ${k.revoked
                        ? '<span class="badge badge-bad"><span class="badge-dot"></span>Revocada</span>'
                        : '<span class="badge badge-ok"><span class="badge-dot"></span>Activa</span>'}
                    </td>
                    <td>${esc(formatDate(k.created_at))}</td>
                    <td>${esc(formatDate(k.last_used_at))}</td>
                    <td style="text-align:right">
                      ${k.revoked
                        ? '<span style="color:var(--muted-light);font-size:.78rem">—</span>'
                        : state.confirmRevokeId === k.id
                          ? `<div class="confirm-inline">
                               <button type="button" class="btn btn-danger-solid btn-sm" data-confirm-revoke="${k.id}">Confirmar</button>
                               <button type="button" class="btn btn-secondary btn-sm" data-cancel-revoke>Cancelar</button>
                             </div>`
                          : `<div class="key-actions-inline">
                               ${k.can_reveal
                                 ? (revealed
                                     ? `<button type="button" class="btn btn-secondary btn-sm" data-hide-key="${k.id}" title="Ocultar clave">${ICONS.eyeOff} Ocultar</button>`
                                     : `<button type="button" class="btn btn-secondary btn-sm" data-reveal-key="${k.id}" title="Mostrar clave completa">${ICONS.eye} Ver</button>
                                        <button type="button" class="btn btn-secondary btn-sm" data-copy-key-id="${k.id}" title="Copiar clave completa">${ICONS.copy} Copiar</button>`)
                                 : `<span class="key-legacy-hint" title="Esta clave se creó antes de activar la recuperación cifrada. Crea una nueva clave si la perdiste.">Anterior</span>`}
                               <button type="button" class="btn btn-danger btn-sm" data-ask-revoke="${k.id}">Revocar</button>
                             </div>`}
                    </td>
                  </tr>
                `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="empty-state">
            <div class="empty-state-ico">${ICONS.key}</div>
            <h3>Sin claves creadas</h3>
            <p>Genera tu primera API key para autenticar el endpoint de envío.</p>
          </div>
        `}
      </div>
    `;
  }

  /* --- TAB: DNS (SCOPED TO ACTIVE DOMAIN ENVIRONMENT) --- */
  if (state.dashTab === 'dns') {
    const suggest = state.dnsBundle?.suggest;
    const check = state.dnsBundle?.check;

    if (!s.domain) {
      return `
        <div class="card">
          <div class="card-body">
            <div class="empty-state">
              <div class="empty-state-ico">${ICONS.globe}</div>
              <h3>Sin ambiente de dominio activo</h3>
              <p>Agrega un dominio en <strong>Configuración</strong> para revisar sus registros DNS y entregabilidad.</p>
              <button type="button" class="btn btn-primary btn-sm mt-1" data-tab="settings">${ICONS.sliders} Ir a Configuración</button>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h2>Estado DNS y Anti-Spam · <code>${esc(s.domain)}</code></h2>
            <p>Comprobación en vivo de registros de autenticación para el ambiente activo.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-action="reload-dns">${ICONS.refresh} Comprobar ahora</button>
        </div>
        <div class="card-body">
          ${state.dnsLoading && !check ? renderSkeletonDns() : check ? renderDnsStatusCards(check) : `
            <div class="callout info mb-2">
              <div class="callout-ico">${ICONS.info}</div>
              <div class="callout-body">
                <h3>Sin comprobación reciente</h3>
                <p>Pulsa “Comprobar ahora” para consultar el estado actual de los registros DNS de <code>${esc(s.domain)}</code>.</p>
              </div>
            </div>
          `}

          ${suggest?.providerHint ? `
            <div class="callout info mb-2">
              <div class="callout-ico">${ICONS.globe}</div>
              <div class="callout-body">
                <h3>Guía para tu proveedor</h3>
                <p>${esc(suggest.providerHint)}</p>
              </div>
            </div>
          ` : ''}

          ${renderDnsRecordsTable(suggest)}
        </div>
      </div>
    `;
  }

  /* --- TAB: CPANEL MAIL --- */
  if (state.dashTab === 'cpanel') {
    const cpStatus = o.cpanel || { connected: false };
    const cm = state.cpanelMail;

    if (!cpStatus.connected) {
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <h2>Conectar cualquier servidor cPanel (solo funciones de correo)</h2>
              <p>Puede estar en otro dominio, hosting o IP distinta al dashboard. Agrega el API Token una sola vez para gestionar correos sin entrar a cPanel.</p>
            </div>
            <span class="badge badge-info">cPanel UAPI</span>
          </div>
          <div class="card-body">
            <form id="cpanel-connect-form" style="max-width:680px">
              <div class="field">
                <label for="cp-conn-url">URL o IP del servidor cPanel</label>
                <input id="cp-conn-url" name="cpanelUrl" type="text" required value="${esc(state.cpanel.url)}" placeholder="https://servidor.tuhosting.com:2083 o https://IP:2083" />
                <span class="field-hint">Puede ser cualquier hosting externo, otro dominio o IP directa (puerto <code>2083</code>). Puedes pegar la URL tal cual la ves al entrar a tu cPanel.</span>
              </div>
              <div class="form-grid-2">
                <div class="field">
                  <label for="cp-conn-user">Usuario de cPanel</label>
                  <input id="cp-conn-user" name="cpanelUser" type="text" required autocomplete="off" value="${esc(state.cpanel.user)}" placeholder="usuario_cpanel" />
                </div>
                <div class="field">
                  <label for="cp-conn-token">API Token de cPanel</label>
                  <div class="input-wrap">
                    <input id="cp-conn-token" name="cpanelToken" type="password" required autocomplete="new-password" placeholder="Pega tu API Token" />
                    <button type="button" class="input-eye" data-toggle-pw="cp-conn-token" aria-label="Mostrar token">${ICONS.eye}</button>
                  </div>
                </div>
              </div>

              <div class="toggle-list mb-2">
                <label class="toggle-row" for="cp-allow-self-signed">
                  <span class="toggle-info">
                    <strong>Permitir SSL autofirmado / acceso por IP</strong>
                    <span>Actívalo si conectas usando la IP directa (ej. <code>https://185.x.x.x:2083</code>) o un certificado propio del servidor.</span>
                  </span>
                  <span class="switch">
                    <input type="checkbox" id="cp-allow-self-signed" name="allowSelfSigned" />
                    <span class="switch-track"></span>
                  </span>
                </label>
              </div>

              <div class="callout info mb-2">
                <div class="callout-ico">${ICONS.key}</div>
                <div class="callout-body">
                  <h3>Cómo crear el token en cPanel (10 segundos)</h3>
                  <p>Entra a tu cPanel → <strong>Seguridad → Manage API Tokens → Create</strong>, ponle un nombre como <code>Dispatch</code> y pega el token aquí. El token se guarda de forma segura en el servidor y solo se usa para funciones de correo y DNS.</p>
                </div>
              </div>

              <button id="cp-conn-submit" type="submit" class="btn btn-primary">${ICONS.plug} Conectar y cargar correos de cPanel</button>
            </form>
          </div>
        </div>
      `;
    }

    const activeDom = s.domain || '';
    const activeFrom = (s.fromEmail || '').toLowerCase();
    const domains = cm.domains.length ? cm.domains : (activeDom ? [activeDom] : []);
    const scopeToActive = Boolean(activeDom && domains.includes(activeDom));
    const q = cm.query.trim().toLowerCase();
    const filteredEmails = (cm.emails || [])
      .filter((e) => {
        if (scopeToActive && e.domain !== activeDom && !String(e.email || '').endsWith(`@${activeDom}`)) return false;
        return !q || e.email.includes(q) || e.domain.includes(q);
      })
      .sort((a, b) => {
        const aActive = activeFrom && a.email === activeFrom ? 0 : 1;
        const bActive = activeFrom && b.email === activeFrom ? 0 : 1;
        if (aActive !== bActive) return aActive - bActive;
        return a.email.localeCompare(b.email);
      });

    return `
      <div class="cpanel-conn-bar">
        <div class="cpanel-conn-info">
          <div class="diag-ico ok">${ICONS.checkCircle}</div>
          <div>
            <strong>cPanel conectado · Solo módulo de correo</strong>
            <span>${esc(cpStatus.url)} · usuario: ${esc(cpStatus.user)}</span>
          </div>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-secondary btn-sm" data-action="cp-open-smtp-guide" title="Ver datos y ejemplos para conectar directamente al SMTP de cPanel sin usar la API">${ICONS.code} Guía SMTP directo</button>
          <button type="button" class="btn btn-soft btn-sm" data-action="cp-auto-setup" title="Crea y configura sistema@${esc(activeDom || 'dominio')} automáticamente sin pedir contraseñas">${ICONS.server} Motor automático (sistema@)</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="cp-refresh">${ICONS.refresh} Actualizar</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="cp-disconnect">Desconectar</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2>Crear nueva cuenta de correo en cPanel</h2>
            <p>Crea un buzón real en tu hosting y, si quieres, actívalo al instante como motor SMTP/IMAP de este ambiente.</p>
          </div>
        </div>
        <div class="card-body">
          <form id="cp-create-email-form" style="max-width:760px">
            <div class="form-grid-2">
              <div class="field">
                <label for="cp-new-user">Nueva dirección</label>
                <div class="email-compose-addon">
                  <input id="cp-new-user" name="email" type="text" required placeholder="noreply" autocomplete="off" />
                  <span class="at-sep">@</span>
                  ${scopeToActive
                    ? `<span class="domain-locked-addon">${esc(activeDom)}</span><input type="hidden" id="cp-new-domain" name="domain" value="${esc(activeDom)}" />`
                    : `<select id="cp-new-domain" name="domain" required>${domains.map((d) => `<option value="${esc(d)}" ${d === s.domain ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>`}
                </div>
              </div>
              <div class="field">
                <label for="cp-new-quota">Cuota de espacio</label>
                <select id="cp-new-quota" name="quota">
                  <option value="250">250 MB</option>
                  <option value="500" selected>500 MB</option>
                  <option value="1024">1 GB (1024 MB)</option>
                  <option value="0">Ilimitada</option>
                </select>
              </div>
            </div>

            <div class="form-grid-2">
              <div class="field">
                <label for="cp-new-pass">Contraseña del buzón</label>
                <div class="pw-gen-row">
                  <div class="input-wrap">
                    <input id="cp-new-pass" name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="Mínimo 6 caracteres" />
                    <button type="button" class="input-eye" data-toggle-pw="cp-new-pass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="cp-gen-pw">Generar</button>
                </div>
              </div>
              <div class="field">
                <label for="cp-new-fromname">Nombre visible (si lo activas como motor SMTP)</label>
                <input id="cp-new-fromname" name="fromName" type="text" value="${esc(s.fromName || '')}" placeholder="Mi Empresa" />
              </div>
            </div>

            <div class="toggle-list mb-2">
              <label class="toggle-row" for="cp-use-smtp">
                <span class="toggle-info">
                  <strong>Activar inmediatamente como motor SMTP/IMAP de este ambiente</strong>
                  <span>Obtiene automáticamente el host y puerto SSL de cPanel y guarda la conexión en el servidor.</span>
                </span>
                <span class="switch">
                  <input type="checkbox" id="cp-use-smtp" name="useAsSmtp" checked />
                  <span class="switch-track"></span>
                </span>
              </label>
            </div>

            <button id="cp-create-submit" type="submit" class="btn btn-primary">${ICONS.plus} Crear cuenta de correo</button>
          </form>
        </div>
      </div>

      <div class="card" id="cp-mailboxes-card">
        <div class="card-header">
          <div>
            <h2>Buzones en cPanel (${filteredEmails.length})</h2>
            <p>El motor SMTP activo aparece siempre primero. Usa <strong>Config SMTP</strong> en cualquier cuenta para conectarla directo sin usar la API.</p>
          </div>
          <div class="search-wrap">
            ${ICONS.search}
            <input id="cp-email-search" class="search-input" type="search" value="${esc(cm.query)}" placeholder="Buscar buzón o dominio…" />
          </div>
        </div>

        ${cm.loading ? renderSkeletonTable(5, 4) : filteredEmails.length ? `
          <div class="table-wrap">
            <table class="data-table cpanel-mail-table">
              <thead>
                <tr>
                  <th>Correo</th>
                  <th>Espacio</th>
                  <th>Estado</th>
                  <th style="text-align:right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                ${filteredEmails.map((m) => {
                  const isActiveSender = activeFrom && activeFrom === m.email;
                  const quotaText = m.unlimited ? `${m.diskUsedMb} MB / ∞` : `${m.diskUsedMb} / ${m.diskQuotaMb} MB`;
                  const isRowOpen = cm.rowAction && cm.rowAction.email === m.email;
                  return `
                    <tr class="${isActiveSender ? 'row-active-smtp' : ''}">
                      <td>
                        <div class="copy-cell">
                          <strong class="mono-cell">${esc(m.email)}</strong>
                          ${isActiveSender ? '<span class="badge badge-ok">Motor SMTP activo</span>' : ''}
                        </div>
                      </td>
                      <td class="nowrap-cell">${esc(quotaText)}</td>
                      <td class="nowrap-cell">
                        ${m.suspendedOutgoing || m.suspendedLogin
                          ? '<span class="badge badge-bad">Suspendida</span>'
                          : '<span class="badge badge-ok"><span class="badge-dot"></span>Activa</span>'}
                      </td>
                      <td class="cpanel-actions-cell" style="text-align:right">
                        <div class="confirm-inline">
                          <button type="button" class="btn btn-secondary btn-sm" data-cp-row="smtp-guide" data-email="${esc(m.email)}" title="Ver host, puertos y código para usar este SMTP directamente sin la API">${ICONS.code} SMTP</button>
                          ${!isActiveSender ? `<button type="button" class="btn btn-soft btn-sm" data-cp-row="use-smtp" data-email="${esc(m.email)}" title="Activar como motor SMTP de este ambiente">Activar</button>` : ''}
                          <button type="button" class="btn btn-secondary btn-sm" data-cp-row="password" data-email="${esc(m.email)}" title="Cambiar contraseña del buzón">Clave</button>
                          <button type="button" class="btn btn-danger btn-sm" data-cp-row="delete" data-email="${esc(m.email)}" title="Eliminar buzón de cPanel">Eliminar</button>
                        </div>
                      </td>
                    </tr>
                    ${isRowOpen ? `
                      <tr class="row-action-panel">
                        <td colspan="4">
                          ${cm.rowAction.type === 'smtp-guide' ? renderDirectSmtpPanel(m.email, cm) : cm.rowAction.type === 'use-smtp' ? `
                            <form class="inline-row-form" data-cp-form="use-smtp" data-email="${esc(m.email)}">
                              <strong style="font-size:.8rem">Conectar <code>${esc(m.email)}</code> como SMTP:</strong>
                              <input name="password" type="password" required placeholder="Contraseña del buzón en cPanel" autocomplete="new-password" />
                              <button type="submit" class="btn btn-primary btn-sm">${ICONS.check} Activar SMTP</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-cp-cancel>Cancelar</button>
                            </form>
                          ` : cm.rowAction.type === 'password' ? `
                            <form class="inline-row-form" data-cp-form="password" data-email="${esc(m.email)}">
                              <strong style="font-size:.8rem">Nueva contraseña para <code>${esc(m.email)}</code>:</strong>
                              <input name="password" type="password" required minlength="6" placeholder="Nueva contraseña (mín. 6)" autocomplete="new-password" />
                              <button type="submit" class="btn btn-primary btn-sm">${ICONS.check} Guardar clave</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-cp-cancel>Cancelar</button>
                            </form>
                          ` : `
                            <div class="inline-row-form">
                              <strong style="font-size:.82rem;color:var(--danger)">¿Eliminar permanentemente <code>${esc(m.email)}</code> de cPanel?</strong>
                              <button type="button" class="btn btn-danger-solid btn-sm" data-cp-confirm-delete="${esc(m.email)}">Sí, eliminar</button>
                              <button type="button" class="btn btn-secondary btn-sm" data-cp-cancel>Cancelar</button>
                            </div>
                          `}
                        </td>
                      </tr>
                    ` : ''}
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="empty-state">
            <div class="empty-state-ico">${ICONS.mail}</div>
            <h3>${cm.emails.length ? 'Sin resultados para la búsqueda' : 'No se encontraron buzones en cPanel'}</h3>
            <p>${cm.emails.length ? 'Prueba otro término de búsqueda.' : 'Crea tu primera cuenta de correo arriba para empezar a enviar.'}</p>
          </div>
        `}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2>Entregabilidad en cPanel (DKIM y DNS)</h2>
            <p>Activa DKIM directamente en cPanel o sincroniza los registros DNS de tu dominio en 1 clic.</p>
          </div>
        </div>
        <div class="card-body">
          <div class="inline-row-form">
            <select id="cp-dkim-domain" style="min-height:36px;padding:.38rem .75rem;border:1px solid var(--line);border-radius:8px;background:var(--surface);font-family:var(--mono);font-size:.82rem">
              ${domains.map((d) => `<option value="${esc(d)}" ${d === s.domain ? 'selected' : ''}>${esc(d)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-soft btn-sm" data-action="cp-enable-dkim">${ICONS.shield} Activar DKIM en cPanel</button>
          </div>
          ${cm.dkimResult ? `
            <div class="callout ${cm.dkimResult.ok ? 'ok' : 'danger'} mt-2">
              <div class="callout-ico">${cm.dkimResult.ok ? ICONS.checkCircle : ICONS.alert}</div>
              <div class="callout-body">
                <h3>${cm.dkimResult.ok ? 'DKIM activado' : 'Error al activar DKIM'}</h3>
                <p>${esc(cm.dkimResult.message)}</p>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  /* --- TAB: LOGS --- */
  if (state.dashTab === 'logs') {
    const allLogs = state.logs || [];
    const sentCount = allLogs.filter((l) => l.status === 'sent').length;
    const errCount = allLogs.length - sentCount;
    const q = state.logsQuery.trim().toLowerCase();
    const filtered = allLogs.filter((l) => {
      if (state.logsFilter === 'sent' && l.status !== 'sent') return false;
      if (state.logsFilter === 'error' && l.status === 'sent') return false;
      if (q) {
        const hay = `${l.to_email || ''} ${l.subject || ''} ${l.error || ''} ${l.message_id || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h2>Envíos recientes</h2>
            <p>${allLogs.length} registrados · ${sentCount} enviados · ${errCount} con error</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-action="reload-logs">${ICONS.refresh} Actualizar</button>
        </div>

        <div class="toolbar">
          <div class="toolbar-group">
            <div class="search-wrap">
              ${ICONS.search}
              <input id="logs-search" class="search-input" type="search" value="${esc(state.logsQuery)}" placeholder="Buscar por destinatario o asunto…" />
            </div>
          </div>
          <div class="filter-pills" role="group" aria-label="Filtrar por estado">
            <button type="button" class="filter-pill ${state.logsFilter === 'all' ? 'active' : ''}" data-log-filter="all">Todos (${allLogs.length})</button>
            <button type="button" class="filter-pill ${state.logsFilter === 'sent' ? 'active' : ''}" data-log-filter="sent">Enviados (${sentCount})</button>
            <button type="button" class="filter-pill ${state.logsFilter === 'error' ? 'active' : ''}" data-log-filter="error">Errores (${errCount})</button>
          </div>
        </div>

        <div id="logs-table-container">
          ${state.logsLoading && !state.logsLoaded ? renderSkeletonTable(6, 5) : renderLogsTable(filtered, allLogs.length)}
        </div>
      </div>
    `;
  }

  /* --- TAB: SETTINGS (CENTRAL CONFIGURATION HUB: ENVIRONMENTS + PROVIDER) --- */
  if (state.dashTab === 'settings') {
    const mode = activeProvider();
    const isCpanelMode = mode === 'cpanel';
    const isCoolifyMode = mode === 'coolify';
    const cpConnected = Boolean(o.cpanel?.connected);
    const dui = state.domainsUi;
    const domainList = dui.loaded
      ? dui.items
      : (o.domains || []).map((d) => ({ ...d, mailboxesCount: null, aliasesCount: null, messagesCount: null }));

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h2>Ambientes de Dominio (${domainList.length})</h2>
            <p>Cada dominio funciona como un ambiente aislado (buzones, máscaras, bandeja, DNS y DKIM). Aquí agregas o eliminas dominios; para cambiar de ambiente usa el selector de la barra lateral.</p>
          </div>
          <div class="actions">
            <button type="button" class="btn ${dui.showAddForm ? 'btn-secondary' : 'btn-primary'} btn-sm" data-action="toggle-add-domain">
              ${dui.showAddForm ? `${ICONS.x} Cerrar` : `${ICONS.plus} Nuevo dominio`}
            </button>
          </div>
        </div>
        <div class="card-body">
          ${dui.showAddForm || !domainList.length ? `
            <form id="add-domain-form" class="domain-add-box mb-2">
              <div class="domain-add-head">
                <strong>Agregar nuevo ambiente de dominio</strong>
                <span>${isCoolifyMode
                  ? 'Se creará automáticamente su buzón emisor, enrutamiento de respuestas y clave DKIM RSA 2048 en Coolify.'
                  : isCpanelMode
                    ? 'Debe existir como dominio o Addon Domain en tu cuenta de cPanel conectada (o conéctala en cPanel Mail para importarlos automáticamente).'
                    : 'Se registrará con tu servidor SMTP para seleccionarlo como ambiente de trabajo.'}</span>
              </div>

              ${dui.discovered.length ? `
                <div class="domain-discovered-row">
                  <span>Detectados en cPanel:</span>
                  ${dui.discovered.map((d) => `
                    <button type="button" class="btn btn-soft btn-sm" data-pick-discovered="${esc(d)}">${ICONS.plus} ${esc(d)}</button>
                  `).join('')}
                </div>
              ` : ''}

              <div class="form-grid-3">
                <div class="field">
                  <label for="dom-new-name">Dominio o subdominio</label>
                  <input id="dom-new-name" name="domain" type="text" required value="${esc(dui.prefillDomain)}" placeholder="ej. nuevodominio.com" autocomplete="off" />
                </div>
                <div class="field">
                  <label for="dom-new-local">Usuario remitente inicial</label>
                  <input id="dom-new-local" name="fromLocalPart" type="text" required value="noreply" placeholder="noreply" autocomplete="off" />
                </div>
                <div class="field">
                  <label for="dom-new-fromname">Nombre visible</label>
                  <input id="dom-new-fromname" name="fromName" type="text" required value="Dispatch" placeholder="Mi Marca" />
                </div>
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label for="dom-new-pass">Contraseña del buzón inicial (opcional)</label>
                  <div class="input-wrap">
                    <input id="dom-new-pass" name="password" type="password" minlength="6" autocomplete="new-password" placeholder="Vacío = autogenerar clave segura" />
                    <button type="button" class="input-eye" data-toggle-pw="dom-new-pass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                  </div>
                </div>
                <div class="field" style="display:flex;align-items:flex-end">
                  <label class="toggle-row" for="dom-new-activate" style="width:100%;margin:0">
                    <span class="toggle-info">
                      <strong>Cambiar a este ambiente al crear</strong>
                      <span>Activar este dominio inmediatamente en todo el panel.</span>
                    </span>
                    <span class="switch">
                      <input type="checkbox" id="dom-new-activate" name="activate" checked />
                      <span class="switch-track"></span>
                    </span>
                  </label>
                </div>
              </div>

              <div class="actions mt-1">
                <button type="submit" class="btn btn-primary">${ICONS.plus} Crear ambiente</button>
                ${domainList.length ? `<button type="button" class="btn btn-secondary" data-action="toggle-add-domain">Cancelar</button>` : ''}
              </div>
            </form>
          ` : ''}

          ${domainList.length ? `
            <div class="domain-cards-grid">
              ${domainList.map((item) => {
                const isConfirming = dui.confirmDelete === item.domain;
                const provInfo = providerMeta(item.provider || mode);
                return `
                  <div class="domain-item-card ${item.active ? 'active' : ''}">
                    <div class="domain-item-top">
                      <div class="domain-item-title">
                        <span class="domain-globe">${ICONS.globe}</span>
                        <div>
                          <strong>${esc(item.domain)}</strong>
                          <span class="domain-sender">${esc(item.fromName || 'Dispatch')} &lt;${esc(item.fromEmail || `noreply@${item.domain}`)}&gt;</span>
                        </div>
                      </div>
                      <div class="domain-item-badges">
                        ${item.active ? '<span class="badge badge-ok"><span class="badge-dot"></span>Activo</span>' : ''}
                        <span class="badge badge-neutral">${esc(provInfo.label)}</span>
                        ${item.dkimReady ? '<span class="badge badge-info">DKIM</span>' : ''}
                      </div>
                    </div>

                    ${item.mailboxesCount !== null ? `
                      <div class="domain-stats-row">
                        <span><strong>${item.mailboxesCount}</strong> buzones</span>
                        <span>·</span>
                        <span><strong>${item.aliasesCount}</strong> máscaras</span>
                        <span>·</span>
                        <span><strong>${item.messagesCount}</strong> mensajes</span>
                      </div>
                    ` : ''}

                    ${isConfirming ? `
                      <div class="domain-delete-confirm">
                        <p>
                          <strong>¿Eliminar ambiente <code>${esc(item.domain)}</code> por completo?</strong><br/>
                          Se borrarán del servidor sus buzones${item.mailboxesCount !== null ? ` (${item.mailboxesCount})` : ''}, máscaras${item.aliasesCount !== null ? ` (${item.aliasesCount})` : ''}, claves DKIM y mensajes recibidos.
                        </p>
                        <div class="actions">
                          <button type="button" class="btn btn-danger-solid btn-sm" data-confirm-del-domain="${esc(item.domain)}">${ICONS.trash} Sí, borrar todo</button>
                          <button type="button" class="btn btn-secondary btn-sm" data-cancel-del-domain>Cancelar</button>
                        </div>
                      </div>
                    ` : `
                      <div class="domain-item-actions">
                        ${item.active
                          ? `<span class="domain-active-hint">${ICONS.checkCircle} Ambiente activo</span>`
                          : `<button type="button" class="btn btn-soft btn-sm" data-activate-domain="${esc(item.domain)}">Cambiar a este ambiente</button>`}
                        <button type="button" class="btn btn-danger btn-sm" data-ask-del-domain="${esc(item.domain)}" title="Eliminar dominio y toda su configuración">${ICONS.trash} Eliminar</button>
                      </div>
                    `}
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="empty-state">
              <div class="empty-state-ico">${ICONS.globe}</div>
              <h3>No hay ambientes configurados</h3>
              <p>Agrega tu primer dominio arriba para empezar a trabajar.</p>
            </div>
          `}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2>Proveedor de envío activo</h2>
            <p>Solo ves los proveedores que hayas configurado. Puedes agregar otro para alternar entre ellos cuando quieras.</p>
          </div>
          ${(() => {
            const configured = Array.isArray(o.configuredProviders) && o.configuredProviders.length ? o.configuredProviders : [mode];
            const remaining = ['coolify', 'cpanel', 'custom'].filter((p) => !configured.includes(p));
            return remaining.length ? `
              <button type="button" class="btn ${state.addingProvider ? 'btn-secondary' : 'btn-soft'} btn-sm" data-action="toggle-add-provider">
                ${state.addingProvider ? `${ICONS.x} Cerrar` : `${ICONS.plus} Agregar otro proveedor`}
              </button>
            ` : '';
          })()}
        </div>
        <div class="card-body">
          ${(() => {
            const configured = Array.isArray(o.configuredProviders) && o.configuredProviders.length ? o.configuredProviders : [mode];
            const allCards = {
              coolify: { icon: 'server', title: 'Coolify · Interno', sub: 'SMTP propio en VPS (mail:587)' },
              cpanel: { icon: 'globe', title: 'cPanel · Hosting', sub: 'Token + buzones de tu cPanel' },
              custom: { icon: 'cloud', title: 'Otro SMTP', sub: 'Gmail, SES, SendGrid, Mailgun…' },
            };
            const visible = state.addingProvider ? ['coolify', 'cpanel', 'custom'] : configured;
            return `
              <div class="mode-pills" role="group" aria-label="Proveedor activo">
                ${visible.map((p) => {
                  const info = allCards[p];
                  const isAct = mode === p;
                  const isNew = !configured.includes(p);
                  return `
                    <button type="button" class="mode-pill ${isAct ? 'active' : ''}" data-settings-mode="${p}">
                      <div class="mode-pill-ico">${ICONS[info.icon]}</div>
                      <div>
                        <strong>${esc(info.title)} ${isAct ? '<span class="auto-pill">Activo</span>' : isNew ? '<span class="badge badge-neutral">Agregar</span>' : ''}</strong>
                        <span>${esc(info.sub)}</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            `;
          })()}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2>URLs del Dashboard y de la API</h2>
            <p>Separa el dominio del panel web del subdominio de la API. Si son distintos, la URL de la API <strong>ocultará el dashboard</strong> y solo responderá <code>/api/*</code>.</p>
          </div>
          ${s.dashboardUrl && s.apiUrl && s.dashboardUrl !== s.apiUrl
            ? '<span class="badge badge-ok"><span class="badge-dot"></span>Subdominio API aislado</span>'
            : ''}
        </div>
        <div class="card-body">
          <form id="urls-form" style="max-width:720px">
            <div class="form-grid-2">
              <div class="field">
                <label for="cfg-dash-url">URL del Dashboard (panel web)</label>
                <input id="cfg-dash-url" name="dashboardUrl" type="url" value="${esc(s.dashboardUrl || '')}" placeholder="https://camaleonperu.work" />
              </div>
              <div class="field">
                <label for="cfg-api-url">URL exclusiva de la API</label>
                <input id="cfg-api-url" name="apiUrl" type="url" value="${esc(s.apiUrl || '')}" placeholder="https://api.camaleonperu.work" />
              </div>
            </div>
            <button id="urls-submit" type="submit" class="btn btn-secondary btn-sm">${ICONS.check} Guardar URLs</button>
          </form>
        </div>
      </div>

      ${isCpanelMode ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h2>Configuración de cPanel</h2>
              <p>Lo más cómodo es gestionar tus correos desde la pestaña <strong>cPanel Mail</strong> con tu API Token, o configurar un buzón manualmente abajo.</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-tab="cpanel">
              ${ICONS.mail} ${cpConnected ? 'Abrir cPanel Mail' : 'Conectar con API Token'}
            </button>
          </div>
          <div class="card-body">
            <form id="settings-form" style="max-width:720px">
              <div class="form-grid-2">
                <div class="field">
                  <label for="set-user">Correo de cPanel</label>
                  <input id="set-user" name="smtpUser" type="email" required value="${esc(s.smtpUser || '')}" placeholder="noreply@tudominio.com" />
                </div>
                <div class="field">
                  <label for="set-pass">Contraseña del buzón</label>
                  <div class="input-wrap">
                    <input id="set-pass" name="smtpPass" type="password" autocomplete="new-password" placeholder="Dejar vacío para mantener la actual" />
                    <button type="button" class="input-eye" data-toggle-pw="set-pass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                  </div>
                </div>
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label for="set-host">Host SMTP de cPanel</label>
                  <input id="set-host" name="smtpHost" type="text" required value="${esc(s.smtpHost === 'mail' ? (s.domain ? `mail.${s.domain}` : '') : (s.smtpHost || ''))}" placeholder="mail.tudominio.com" />
                </div>
                <div class="field">
                  <label for="set-port">Puerto</label>
                  <input id="set-port" name="smtpPort" type="number" required value="${esc(s.smtpHost === 'mail' ? 465 : (s.smtpPort || 465))}" />
                </div>
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label for="set-from-email">Correo remitente</label>
                  <input id="set-from-email" name="fromEmail" type="email" required value="${esc(s.fromEmail || '')}" placeholder="noreply@tudominio.com" />
                </div>
                <div class="field">
                  <label for="set-from-name">Nombre visible</label>
                  <input id="set-from-name" name="fromName" type="text" value="${esc(s.fromName || '')}" placeholder="Mi Empresa" />
                </div>
              </div>

              <div class="toggle-list mb-2">
                <label class="toggle-row" for="set-secure">
                  <span class="toggle-info">
                    <strong>TLS implícito (puerto 465 · estándar de cPanel)</strong>
                    <span>Usa conexión encriptada directa desde el inicio.</span>
                  </span>
                  <span class="switch">
                    <input type="checkbox" id="set-secure" name="smtpSecure" ${(s.smtpHost === 'mail' ? true : s.smtpSecure) ? 'checked' : ''} />
                    <span class="switch-track"></span>
                  </span>
                </label>

                <label class="toggle-row" for="set-skip-verify">
                  <span class="toggle-info">
                    <strong>Guardar sin verificar SMTP</strong>
                    <span>Omite la prueba de conexión antes de aplicar los cambios.</span>
                  </span>
                  <span class="switch">
                    <input type="checkbox" id="set-skip-verify" name="skipVerify" />
                    <span class="switch-track"></span>
                  </span>
                </label>
              </div>

              ${state.settingsVerify ? `
                <div class="callout ${state.settingsVerify.ok ? 'ok' : 'danger'} mb-2">
                  <div class="callout-ico">${state.settingsVerify.ok ? ICONS.checkCircle : ICONS.alert}</div>
                  <div class="callout-body">
                    <h3>${state.settingsVerify.ok ? 'Conexión verificada' : 'Error de conexión SMTP'}</h3>
                    <p>${esc(state.settingsVerify.message)}</p>
                  </div>
                </div>
              ` : ''}

              <div class="actions">
                <button type="button" id="settings-verify-btn" class="btn btn-soft">${ICONS.plug} Probar conexión</button>
                <button id="settings-submit" type="submit" class="btn btn-primary">${ICONS.check} Guardar cambios</button>
              </div>
            </form>
          </div>
        </div>
      ` : `
        <div class="card">
          <div class="card-header">
            <div>
              <h2>${isCoolifyMode ? 'SMTP interno de Coolify' : 'Parámetros SMTP externo'}</h2>
              <p>${isCoolifyMode
                ? 'Conectado por red interna Docker al servicio mail:587.'
                : 'Configura los datos de tu servidor SMTP externo.'}</p>
            </div>
          </div>
          <div class="card-body">
            <form id="settings-form" style="max-width:720px">
              <div class="form-grid-2">
                <div class="field">
                  <label for="set-host">Host SMTP</label>
                  <input id="set-host" name="smtpHost" type="text" required value="${esc(isCoolifyMode ? 'mail' : (s.smtpHost === 'mail' ? '' : (s.smtpHost || '')))}" ${isCoolifyMode ? 'readonly' : ''} placeholder="${isCoolifyMode ? 'mail' : 'smtp.proveedor.com'}" />
                </div>
                <div class="field">
                  <label for="set-port">Puerto</label>
                  <input id="set-port" name="smtpPort" type="number" required value="${esc(isCoolifyMode ? 587 : (s.smtpPort || 587))}" ${isCoolifyMode ? 'readonly' : ''} />
                </div>
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label for="set-user">Usuario SMTP</label>
                  <input id="set-user" name="smtpUser" type="text" required value="${esc(s.smtpUser || '')}" />
                </div>
                <div class="field">
                  <label for="set-pass">Nueva contraseña SMTP</label>
                  <div class="input-wrap">
                    <input id="set-pass" name="smtpPass" type="password" autocomplete="new-password" placeholder="Dejar vacío para mantener la actual" />
                    <button type="button" class="input-eye" data-toggle-pw="set-pass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                  </div>
                </div>
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label for="set-from-email">Correo remitente</label>
                  <input id="set-from-email" name="fromEmail" type="email" required value="${esc(s.fromEmail || '')}" placeholder="noreply@tudominio.com" />
                </div>
                <div class="field">
                  <label for="set-from-name">Nombre visible</label>
                  <input id="set-from-name" name="fromName" type="text" value="${esc(s.fromName || '')}" placeholder="Dispatch" />
                </div>
              </div>

              <div class="toggle-list mb-2">
                ${!isCoolifyMode ? `
                  <label class="toggle-row" for="set-secure">
                    <span class="toggle-info">
                      <strong>TLS implícito (puerto 465)</strong>
                      <span>Actívalo solo si tu servidor usa SMTPS directo en el puerto 465.</span>
                    </span>
                    <span class="switch">
                      <input type="checkbox" id="set-secure" name="smtpSecure" ${s.smtpSecure ? 'checked' : ''} />
                      <span class="switch-track"></span>
                    </span>
                  </label>
                ` : '<input type="checkbox" id="set-secure" name="smtpSecure" style="display:none" />'}

                <label class="toggle-row" for="set-skip-verify">
                  <span class="toggle-info">
                    <strong>Guardar sin verificar SMTP</strong>
                    <span>Omite la prueba de conexión antes de aplicar los cambios.</span>
                  </span>
                  <span class="switch">
                    <input type="checkbox" id="set-skip-verify" name="skipVerify" />
                    <span class="switch-track"></span>
                  </span>
                </label>
              </div>

              ${state.settingsVerify ? `
                <div class="callout ${state.settingsVerify.ok ? 'ok' : 'danger'} mb-2">
                  <div class="callout-ico">${state.settingsVerify.ok ? ICONS.checkCircle : ICONS.alert}</div>
                  <div class="callout-body">
                    <h3>${state.settingsVerify.ok ? 'Conexión verificada' : 'Error de conexión SMTP'}</h3>
                    <p>${esc(state.settingsVerify.message)}</p>
                  </div>
                </div>
              ` : ''}

              <div class="actions">
                <button type="button" id="settings-verify-btn" class="btn btn-soft">${ICONS.plug} Probar conexión</button>
                <button id="settings-submit" type="submit" class="btn btn-primary">${ICONS.check} Guardar cambios</button>
              </div>
            </form>
          </div>
        </div>
      `}

      ${(() => {
        const wh = o.webhook || { url: '', enabled: false, events: ['alias.received', 'mailbox.forwarded', 'collector.received'], hasSecret: false };
        const evSet = new Set(wh.events || []);
        return `
          <div class="card">
            <div class="card-header">
              <div>
                <h2>Webhook de correos entrantes (HMAC-SHA256)</h2>
                <p>Recibe un <code>POST</code> instantáneo en tu backend cada vez que llega un correo nuevo, firmado con <code>X-Correo-Signature</code>.</p>
              </div>
              ${wh.enabled
                ? '<span class="badge badge-ok"><span class="badge-dot"></span>Activo</span>'
                : '<span class="badge badge-neutral">Inactivo</span>'}
            </div>
            <div class="card-body">
              <form id="webhook-form" style="max-width:720px">
                <div class="field">
                  <label for="wh-url">URL destino del Webhook</label>
                  <input id="wh-url" name="url" type="url" value="${esc(wh.url || '')}" placeholder="https://tu-backend.com/api/webhooks/correo" />
                </div>

                <div class="field">
                  <label>Secreto de firma HMAC (<code>X-Correo-Signature</code>)</label>
                  <div class="form-grid-2">
                    <input name="secret" type="password" autocomplete="new-password" placeholder="${wh.hasSecret ? 'Dejar vacío para conservar el actual (o escribe uno nuevo)' : 'Se generará uno automático al guardar'}" />
                    <div class="actions" style="align-items:center">
                      ${wh.hasSecret ? `
                        ${state.webhookSecretRevealed
                          ? `<code class="key-revealed-code">${esc(state.webhookSecretRevealed)}</code>
                             <button type="button" class="btn btn-secondary btn-sm" data-action="wh-hide-secret">${ICONS.eyeOff} Ocultar</button>
                             <button type="button" class="btn btn-secondary btn-sm" data-action="wh-copy-secret">${ICONS.copy} Copiar</button>`
                          : `<button type="button" class="btn btn-secondary btn-sm" data-action="wh-reveal-secret">${ICONS.eye} Ver secreto actual</button>`}
                      ` : '<span class="field-hint">El secreto se crea automáticamente al guardar.</span>'}
                    </div>
                  </div>
                </div>

                <div class="field">
                  <label>Eventos que disparan el Webhook</label>
                  <div class="actions" style="gap:1rem;flex-wrap:wrap">
                    <label class="bulk-fwd-chk"><input type="checkbox" name="ev_alias" ${evSet.has('alias.received') ? 'checked' : ''} /> Máscaras (<code>alias.received</code>)</label>
                    <label class="bulk-fwd-chk"><input type="checkbox" name="ev_fwd" ${evSet.has('mailbox.forwarded') ? 'checked' : ''} /> Forwarding de buzones (<code>mailbox.forwarded</code>)</label>
                    <label class="bulk-fwd-chk"><input type="checkbox" name="ev_col" ${evSet.has('collector.received') ? 'checked' : ''} /> Colector directo (<code>collector.received</code>)</label>
                  </div>
                </div>

                <div class="toggle-list mb-2">
                  <label class="toggle-row" for="wh-enabled">
                    <span class="toggle-info">
                      <strong>Activar envío automático de Webhooks</strong>
                      <span>Envía el evento en segundo plano con timeout de 8s sin retrasar la recepción IMAP.</span>
                    </span>
                    <span class="switch">
                      <input type="checkbox" id="wh-enabled" name="enabled" ${wh.enabled ? 'checked' : ''} />
                      <span class="switch-track"></span>
                    </span>
                  </label>
                </div>

                ${state.webhookTestResult ? `
                  <div class="callout ${state.webhookTestResult.ok ? 'ok' : 'danger'} mb-2">
                    <div class="callout-ico">${state.webhookTestResult.ok ? ICONS.checkCircle : ICONS.alert}</div>
                    <div class="callout-body">
                      <h3>${state.webhookTestResult.ok ? `Respuesta HTTP ${state.webhookTestResult.status}` : 'Error en prueba de Webhook'}</h3>
                      <p>${esc(state.webhookTestResult.message)}</p>
                    </div>
                  </div>
                ` : ''}

                <div class="actions">
                  <button type="button" id="webhook-test-btn" class="btn btn-soft btn-sm">${ICONS.send} Probar Webhook</button>
                  <button type="submit" id="webhook-save-btn" class="btn btn-primary btn-sm">${ICONS.check} Guardar Webhook</button>
                </div>
              </form>
            </div>
          </div>
        `;
      })()}

      <div class="card">
        <div class="card-header">
          <div>
            <h2>Cuenta del Administrador del Panel</h2>
            <p>Actualiza el correo o la contraseña con los que inicias sesión en este dashboard.</p>
          </div>
        </div>
        <div class="card-body">
          <form id="admin-account-form" style="max-width:720px">
            <div class="form-grid-2">
              <div class="field">
                <label for="adm-email">Correo del administrador</label>
                <input id="adm-email" name="email" type="email" required value="${esc(o.admin?.email || state.admin?.email || '')}" />
              </div>
              <div class="field">
                <label for="adm-curr-pw">Contraseña actual <span class="field-tag">Requerida</span></label>
                <div class="input-wrap">
                  <input id="adm-curr-pw" name="currentPassword" type="password" required autocomplete="current-password" placeholder="Confirma tu clave actual" />
                  <button type="button" class="input-eye" data-toggle-pw="adm-curr-pw" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                </div>
              </div>
            </div>
            <div class="field" style="max-width:350px">
              <label for="adm-new-pw">Nueva contraseña <span class="field-tag">Opcional · mín. 8</span></label>
              <div class="input-wrap">
                <input id="adm-new-pw" name="newPassword" type="password" minlength="8" autocomplete="new-password" placeholder="Dejar vacío para mantener la actual" />
                <button type="button" class="input-eye" data-toggle-pw="adm-new-pw" aria-label="Mostrar contraseña">${ICONS.eye}</button>
              </div>
            </div>
            <button id="admin-account-submit" type="submit" class="btn btn-primary btn-sm">${ICONS.check} Actualizar credenciales</button>
          </form>
        </div>
      </div>

      ${(() => {
        const fr = state.factoryReset || {};
        const codeReady = fr.code && fr.typedCode.trim().toUpperCase() === fr.code.toUpperCase();
        const phraseReady = fr.typedPhrase.trim().toUpperCase() === 'BORRAR TODO';
        const canSubmit = Boolean(codeReady && phraseReady);
        return `
          <div class="card danger-zone-card">
            <div class="card-header">
              <div>
                <h2 style="color:var(--danger)">Zona de peligro · Restablecer todo y volver al Wizard</h2>
                <p>Elimina toda la configuración de este servidor y reinicia el asistente de configuración inicial desde cero.</p>
              </div>
              ${!fr.open ? `
                <button type="button" class="btn btn-danger btn-sm" data-action="open-factory-reset">
                  ${ICONS.trash} Borrar todo y abrir Wizard
                </button>
              ` : ''}
            </div>
            ${fr.open ? `
              <div class="card-body">
                <div class="callout danger mb-2">
                  <div class="callout-ico">${ICONS.alert}</div>
                  <div class="callout-body">
                    <h3>Advertencia crítica · Esta acción es irreversible</h3>
                    <p>Al confirmar se borrarán inmediatamente de este servidor:</p>
                    <ul class="danger-reset-list">
                      <li>Tu cuenta de <strong>administrador</strong> actual y todas las sesiones activas.</li>
                      <li>Todas las <strong>API Keys</strong> (las aplicaciones conectadas dejarán de autenticar).</li>
                      <li>Todos los <strong>dominios/ambientes</strong>, <strong>máscaras</strong>, reglas de <strong>Forwarding</strong>, <strong>Webhooks</strong>, historial y bandeja local.</li>
                      <li>${mode === 'cpanel' ? 'Se desconectará el API Token de cPanel (los buzones reales dentro de tu hosting cPanel <strong>no</strong> se eliminan).' : 'Opcionalmente también se limpiarán las cuentas y alias locales de Postfix en este contenedor.'}</li>
                    </ul>
                    <div class="actions mt-2">
                      <button type="button" class="btn btn-secondary btn-sm" data-action="reset-go-backup">${ICONS.download} Ir a descargar Backup JSON primero</button>
                    </div>
                  </div>
                </div>

                <form id="factory-reset-form" style="max-width:720px">
                  <div class="reset-codes-box mb-2">
                    <div>
                      <span class="smtp-guide-lbl">1. Código de verificación temporal</span>
                      <div class="actions mt-1" style="align-items:center">
                        <code class="reset-code-badge">${esc(fr.code || '---')}</code>
                        <button type="button" class="btn btn-secondary btn-sm" data-action="regen-reset-code">${ICONS.refresh} Otro código</button>
                      </div>
                    </div>
                    <div>
                      <span class="smtp-guide-lbl">2. Frase obligatoria de confirmación</span>
                      <div class="mt-1">
                        <code class="reset-code-badge">BORRAR TODO</code>
                      </div>
                    </div>
                  </div>

                  <div class="form-grid-2">
                    <div class="field">
                      <label for="fr-code-input">Escribe el código de verificación (<code>${esc(fr.code)}</code>)</label>
                      <input id="fr-code-input" name="code" type="text" required autocomplete="off" spellcheck="false" value="${esc(fr.typedCode)}" placeholder="${esc(fr.code)}" style="font-family:var(--mono);text-transform:uppercase;letter-spacing:.06em" />
                    </div>
                    <div class="field">
                      <label for="fr-phrase-input">Escribe exactamente <code>BORRAR TODO</code></label>
                      <input id="fr-phrase-input" name="phrase" type="text" required autocomplete="off" spellcheck="false" value="${esc(fr.typedPhrase)}" placeholder="BORRAR TODO" style="font-family:var(--mono);text-transform:uppercase" />
                    </div>
                  </div>

                  <div class="field" style="max-width:360px">
                    <label for="fr-curr-pw">Confirma tu contraseña actual de administrador</label>
                    <div class="input-wrap">
                      <input id="fr-curr-pw" name="currentPassword" type="password" required autocomplete="current-password" placeholder="Contraseña actual del panel" />
                      <button type="button" class="input-eye" data-toggle-pw="fr-curr-pw" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                    </div>
                  </div>

                  ${mode !== 'cpanel' ? `
                    <label class="bulk-fwd-chk mb-2" style="display:inline-flex">
                      <input type="checkbox" id="fr-wipe-mail" ${fr.wipeLocalMailServer !== false ? 'checked' : ''} />
                      Limpiar también cuentas y alias locales en Postfix (<code>postfix-accounts.cf</code> / <code>postfix-virtual.cf</code>)
                    </label>
                  ` : ''}

                  <div class="actions mt-1">
                    <button id="fr-confirm-submit" type="submit" class="btn btn-danger-solid" ${canSubmit ? '' : 'disabled'}>
                      ${ICONS.trash} Confirmar borrado total y volver al Wizard
                    </button>
                    <button type="button" class="btn btn-secondary" data-action="cancel-factory-reset">Cancelar</button>
                  </div>
                </form>
              </div>
            ` : ''}
          </div>
        `;
      })()}
    `;
  }

  return '';
}

function buildUnifiedInboxItems() {
  const h = state.hub;
  const kind = h.inboxKindFilter || 'all';
  const addr = (h.inboxAddressFilter || '').trim().toLowerCase();
  const items = [];
  const aliasEmails = new Set(
    (h.aliases || []).map((a) => String(a.email || '').toLowerCase()).filter(Boolean)
  );
  // Buzones reales legibles por IMAP: su copia en "messages" no debe listarse otra vez como Máscara
  const readableMailboxes = new Set(
    (h.mailboxes || [])
      .filter((m) => m.hasSavedPassword)
      .map((m) => String(m.email || '').toLowerCase())
      .filter(Boolean)
  );

  if (kind === 'all' || kind === 'mask') {
    for (const m of h.messages || []) {
      const alias = String(m.alias_email || '').toLowerCase();
      if (addr && alias !== addr) continue;
      // Solo máscaras reales. Si la dirección es un buzón con IMAP, ya aparece en "Reales".
      if (!aliasEmails.has(alias)) {
        if (readableMailboxes.has(alias)) continue;
        // Sin máscara ni IMAP: omitir restos de reenvío de buzón mal etiquetados
        if ((h.mailboxes || []).some((mb) => String(mb.email || '').toLowerCase() === alias)) continue;
      }
      items.push({
        kind: 'mask',
        key: `mask:${m.id}`,
        id: m.id,
        subject: m.subject || '(Sin asunto)',
        fromName: m.from_name || '',
        fromEmail: m.from_email || '',
        address: m.alias_email || '',
        date: m.created_at,
        read: Boolean(m.read),
        repliesCount: m.replies_count || 0,
      });
    }
  }

  if (kind === 'all' || kind === 'real') {
    const bags = h.realInboxes || {};
    for (const [email, msgs] of Object.entries(bags)) {
      if (addr && email.toLowerCase() !== addr) continue;
      for (const m of msgs || []) {
        items.push({
          kind: 'real',
          key: `real:${email}:${m.uid}`,
          email,
          uid: m.uid,
          subject: m.subject || '(Sin asunto)',
          fromName: m.from?.name || '',
          fromEmail: m.from?.address || '',
          address: email,
          date: m.date,
          read: Boolean(m.seen),
          repliesCount: 0,
        });
      }
    }
  }

  return items.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
}

function inboxAddressOptions(h) {
  const kind = h.inboxKindFilter || 'all';
  const opts = [];
  if (kind === 'all' || kind === 'mask') {
    for (const a of h.aliases || []) {
      opts.push({ value: a.email, label: `Máscara · ${a.email}`, group: 'mask' });
    }
  }
  if (kind === 'all' || kind === 'real') {
    for (const m of (h.mailboxes || []).filter((x) => x.hasSavedPassword)) {
      opts.push({ value: m.email, label: `Real · ${m.email}`, group: 'real' });
    }
  }
  return opts;
}

const EMAIL_FRAME_CSS = `
  html,body{margin:0;padding:14px 16px;font:14px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0f172a;background:#fff;word-break:break-word;}
  img,video{max-width:100%;height:auto;}
  a{color:#1d4ed8;}
  blockquote{margin:.7em 0;padding:.15em 0 .15em .85em;border-left:3px solid #cbd5e1;color:#475569;}
  pre,code{white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;}
  table{max-width:100% !important;}
  .dispatch-mask-note,div[style*="border-left"]{max-width:100%;}
`;

function wrapEmailHtml(html) {
  const body = String(html || '').trim();
  if (!body) return '';
  if (/<html[\s>]/i.test(body) || /<body[\s>]/i.test(body)) {
    if (/<\/head>/i.test(body)) {
      return body.replace(/<\/head>/i, `<style data-dispatch-mail>${EMAIL_FRAME_CSS}</style></head>`);
    }
    return body;
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${EMAIL_FRAME_CSS}</style></head><body>${body}</body></html>`;
}

function renderReplyDock({ formId, submitId, fromLabel, toLabel, hiddenAttrs, open }) {
  if (!open) {
    return `
      <div class="inbox-reply-dock">
        <button type="button" class="btn btn-primary btn-sm" data-action="toggle-reply">
          ${ICONS.reply} Responder
        </button>
        <span class="inbox-reply-hint">Como <code>${esc(fromLabel)}</code> → <code>${esc(toLabel)}</code></span>
      </div>
    `;
  }
  return `
    <div class="inbox-reply-dock is-open">
      <form id="${formId}" class="reply-composer is-compact" ${hiddenAttrs}>
        <div class="reply-composer-head">
          <span>${ICONS.reply} Responder como <code>${esc(fromLabel)}</code></span>
          <button type="button" class="icon-btn" data-action="toggle-reply" data-tip="Cerrar respuesta">${ICONS.x}</button>
        </div>
        <textarea name="text" required placeholder="Escribe tu respuesta…" rows="3"></textarea>
        <div class="reply-composer-actions">
          <button id="${submitId}" type="submit" class="btn btn-primary btn-sm">${ICONS.send} Enviar</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-reply">Cancelar</button>
        </div>
      </form>
    </div>
  `;
}

function renderInboxView(o, s) {
  const h = state.hub;
  const mode = activeProvider();
  const imap = h.imap || {};
  const items = buildUnifiedInboxItems();
  const addressOpts = inboxAddressOptions(h);
  const unread = items.filter((m) => !m.read).length;
  const selectedKey = h.selectedUnifiedKey;
  const selMask = h.selectedMsg;
  const selReal = h.realSelectedMsg;
  const isMaskSelected = selectedKey?.startsWith('mask:') && selMask;
  const isRealSelected = selectedKey?.startsWith('real:') && selReal;
  const selectedItem = items.find((m) => m.key === selectedKey) || null;

  if (mode === 'cpanel' && !o.cpanel?.connected) {
    return `
      <div class="card">
        <div class="card-body">
          <div class="callout amber">
            <div class="callout-ico">${ICONS.key}</div>
            <div class="callout-body">
              <h3>Conecta tu token de cPanel primero</h3>
              <p>Para leer bandejas de buzones cPanel, agrega tu API Token.</p>
              <div class="actions mt-2">
                <button type="button" class="btn btn-primary btn-sm" data-tab="cpanel">${ICONS.plug} Ir a conectar cPanel</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (h.loading && !h.loaded) {
    return renderSkeletonInbox();
  }

  const kindFilter = h.inboxKindFilter || 'all';
  const addrFilter = h.inboxAddressFilter || '';

  return `
    <div class="card inbox-card">
      <div class="card-header">
        <div>
          <h2>Revisar correos${unread ? ` · ${unread} sin leer` : ''}</h2>
          <p>Bandeja unificada: máscaras y correos reales juntos. Filtra por tipo o dirección.</p>
        </div>
        <div class="inbox-toolbar">
          <div class="inbox-kind-tabs" role="tablist" aria-label="Filtrar por tipo">
            <button type="button" class="inbox-kind-tab ${kindFilter === 'all' ? 'active' : ''}" data-inbox-kind="all">Todos</button>
            <button type="button" class="inbox-kind-tab ${kindFilter === 'mask' ? 'active' : ''}" data-inbox-kind="mask">${ICONS.shield} Máscaras</button>
            <button type="button" class="inbox-kind-tab ${kindFilter === 'real' ? 'active' : ''}" data-inbox-kind="real">${ICONS.mail} Reales</button>
          </div>
          <select id="hub-inbox-address" aria-label="Filtrar por dirección">
            <option value="">${kindFilter === 'mask' ? 'Todas las máscaras' : kindFilter === 'real' ? 'Todos los reales' : 'Todas las direcciones'}</option>
            ${addressOpts.map((opt) => `<option value="${esc(opt.value)}" ${addrFilter === opt.value ? 'selected' : ''}>${esc(opt.label)}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" data-action="hub-refresh-inbox">${ICONS.refresh} Actualizar</button>
        </div>
      </div>

      ${imap.lastError ? `
        <div style="padding:.85rem 1.25rem;border-bottom:1px solid var(--line)">
          <div class="callout amber">
            <div class="callout-ico">${ICONS.alert}</div>
            <div class="callout-body">
              <h3>Aviso de sincronización IMAP</h3>
              <p>${esc(imap.lastError)}</p>
            </div>
          </div>
        </div>
      ` : ''}

      ${h.realInboxLoading ? renderSkeletonInbox() : items.length ? `
        <div class="inbox-split">
          <div class="inbox-list">
            <div class="inbox-list-head">Mensajes (${items.length})</div>
            ${items.map((m) => `
              <div class="inbox-row-wrap ${selectedKey === m.key ? 'active' : ''} is-${m.kind}">
                <button type="button" class="inbox-row ${selectedKey === m.key ? 'active' : ''}" data-hub-open-unified="${esc(m.key)}">
                  <div class="inbox-row-top">
                    <span class="inbox-row-sender">
                      ${!m.read ? '<span class="unread-dot"></span>' : ''}
                      ${esc(m.fromName || m.fromEmail || 'Desconocido')}
                    </span>
                    <span class="inbox-row-time">${esc(formatDate(m.date))}</span>
                  </div>
                  <div class="inbox-row-subject">${esc(m.subject)}</div>
                  <div class="inbox-row-meta">
                    <span class="inbox-kind-chip ${m.kind === 'mask' ? 'is-mask' : 'is-real'}">
                      ${m.kind === 'mask' ? `${ICONS.shield} Máscara` : `${ICONS.mail} Real`}
                    </span>
                    <span class="alias-chip" title="Recibido en ${esc(m.address)}">${esc(m.address)}</span>
                    ${m.repliesCount ? `<span class="badge badge-ok">${m.repliesCount} resp.</span>` : ''}
                  </div>
                </button>
                <button type="button" class="inbox-row-del" data-hub-del-unified="${esc(m.key)}" data-tip="Borrar este correo">${ICONS.trash}</button>
              </div>
            `).join('')}
          </div>

          <div class="inbox-reader ${isMaskSelected || isRealSelected ? 'is-reading' : ''}">
            ${isMaskSelected ? `
              <div class="inbox-reader-head">
                <div class="inbox-reader-title-row">
                  <div class="inbox-reader-title-main">
                    <span class="inbox-kind-chip is-mask">${ICONS.shield} Máscara</span>
                    <h3>${esc(selMask.subject)}</h3>
                  </div>
                  <button type="button" class="btn btn-danger btn-sm" data-hub-del-unified="mask:${selMask.id}">${ICONS.trash} Borrar</button>
                </div>
                <div class="inbox-meta-compact">
                  <div class="inbox-meta-line"><span>De</span> ${esc(selMask.from_name || selMask.from_email || '—')}${selMask.from_name && selMask.from_email ? ` · <code>${esc(selMask.from_email)}</code>` : ''}</div>
                  <div class="inbox-meta-line"><span>En</span> <code>${esc(selMask.alias_email)}</code> · ${esc(formatDate(selMask.created_at))}</div>
                  ${selMask.forwarded_to ? `<div class="inbox-meta-line"><span>Reenvío</span> <code>${esc(selMask.forwarded_to)}</code></div>` : ''}
                </div>
                ${selMask.attachments?.length ? `
                  <div class="actions mt-1">
                    ${selMask.attachments.map((att) => `<span class="badge badge-neutral">${esc(att.filename)} (${Math.max(1, Math.round((att.size || 0) / 1024))} KB)</span>`).join('')}
                  </div>
                ` : ''}
              </div>
              <div class="inbox-body-scroll">
                ${selMask.html
                  ? `<iframe class="inbox-body-frame" sandbox="" srcdoc="${esc(wrapEmailHtml(selMask.html))}" title="Contenido del correo"></iframe>`
                  : `<pre class="inbox-body-text">${esc(selMask.text || '(Sin contenido de texto)')}</pre>`}
                ${selMask.replies?.length ? `
                  <div class="reply-thread">
                    ${selMask.replies.map((r) => `
                      <div class="reply-bubble">
                        <div class="reply-bubble-head">
                          <span>Respondido como ${esc(r.from_email)} → ${esc(r.to_email)}</span>
                          <span>${esc(formatDate(r.created_at))}</span>
                        </div>
                        <p>${esc(r.text)}</p>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
              ${renderReplyDock({
                formId: 'hub-reply-form',
                submitId: 'hub-reply-submit',
                fromLabel: selMask.alias_email,
                toLabel: selMask.from_email,
                hiddenAttrs: `data-msg-id="${selMask.id}"`,
                open: Boolean(h.replyComposerOpen),
              })}
            ` : isRealSelected && selectedItem ? `
              <div class="inbox-reader-head">
                <div class="inbox-reader-title-row">
                  <div class="inbox-reader-title-main">
                    <span class="inbox-kind-chip is-real">${ICONS.mail} Correo real</span>
                    <h3>${esc(selReal.subject)}</h3>
                  </div>
                  <button type="button" class="btn btn-danger btn-sm" data-hub-del-unified="${esc(selectedKey)}">${ICONS.trash} Borrar</button>
                </div>
                <div class="inbox-meta-compact">
                  <div class="inbox-meta-line"><span>De</span> ${esc(selReal.from?.name || selReal.from?.address || '—')}${selReal.from?.name && selReal.from?.address ? ` · <code>${esc(selReal.from.address)}</code>` : ''}</div>
                  <div class="inbox-meta-line"><span>Para</span> <code>${esc((selReal.to || []).map((t) => t.address).join(', ') || selectedItem.email)}</code> · ${esc(formatDate(selReal.date))}</div>
                  ${selReal.cc?.length ? `<div class="inbox-meta-line"><span>CC</span> <code>${esc(selReal.cc.map((c) => c.address).join(', '))}</code></div>` : ''}
                </div>
                ${selReal.attachments?.length ? `
                  <div class="actions mt-1">
                    ${selReal.attachments.map((att) => `<span class="badge badge-neutral">${esc(att.filename)} (${Math.max(1, Math.round((att.size || 0) / 1024))} KB)</span>`).join('')}
                  </div>
                ` : ''}
              </div>
              <div class="inbox-body-scroll">
                ${selReal.html
                  ? `<iframe class="inbox-body-frame" sandbox="" srcdoc="${esc(wrapEmailHtml(selReal.html))}" title="Contenido del correo"></iframe>`
                  : `<pre class="inbox-body-text">${esc(selReal.text || '(Sin contenido de texto)')}</pre>`}
              </div>
              ${renderReplyDock({
                formId: 'hub-real-reply-form',
                submitId: 'hub-real-reply-submit',
                fromLabel: selectedItem.email,
                toLabel: selReal.replyTo?.[0]?.address || selReal.from?.address || '',
                hiddenAttrs: `data-uid="${selReal.uid}" data-email="${esc(selectedItem.email)}"`,
                open: Boolean(h.replyComposerOpen),
              })}
            ` : `
              <div class="empty-state">
                <div class="empty-state-ico">${ICONS.mail}</div>
                <h3>Selecciona un correo</h3>
                <p>Los mensajes de <strong>máscaras</strong> y <strong>correos reales</strong> se distinguen por el chip de color. Haz clic a la izquierda para leer o responder.</p>
              </div>
            `}
          </div>
        </div>
      ` : `
        <div class="empty-state">
          <div class="empty-state-ico">${ICONS.inbox}</div>
          <h3>Bandeja vacía</h3>
          <p>No hay mensajes con este filtro. Crea máscaras o correos reales en <strong>Lista de correos</strong>, o pulsa Actualizar.</p>
          <button type="button" class="btn btn-soft btn-sm mt-1" data-tab="mailboxes">${ICONS.mail} Ir a Lista de correos</button>
        </div>
      `}
    </div>
  `;
}

function renderMailboxesHub(o, s) {
  const h = state.hub;
  if (h.subTab === 'inbox') h.subTab = 'accounts';
  const mode = activeProvider();
  const domains = h.domains.length ? h.domains : (s.domain ? [s.domain] : []);
  const defaultDomain = domains[0] || s.domain || 'tudominio.com';
  const defaultForward = o.admin?.email || '';

  const subNav = `
    <div class="mail-type-guide mail-type-guide-3">
      <button type="button" class="mail-type-card ${h.subTab === 'accounts' ? 'active' : ''}" data-hub-tab="accounts">
        <div class="mail-type-ico">${ICONS.mail}</div>
        <div>
          <strong>Correos reales</strong>
          <span>Cuentas completas (enviar, recibir, reenviar)</span>
        </div>
        <em>${h.mailboxes.length}</em>
      </button>
      <button type="button" class="mail-type-card ${h.subTab === 'aliases' ? 'active' : ''}" data-hub-tab="aliases">
        <div class="mail-type-ico">${ICONS.shield}</div>
        <div>
          <strong>Máscaras</strong>
          <span>Alias que reenvían sin exponer tu correo real</span>
        </div>
        <em>${h.aliases.length}</em>
      </button>
      <button type="button" class="mail-type-card ${h.subTab === 'backup' ? 'active' : ''}" data-hub-tab="backup">
        <div class="mail-type-ico">${ICONS.download}</div>
        <div>
          <strong>Backup</strong>
          <span>Exportar o migrar tu lista de correos</span>
        </div>
      </button>
    </div>
  `;

  if (mode === 'cpanel' && !o.cpanel?.connected) {
    return `
      ${subNav}
      <div class="card">
        <div class="card-body">
          <div class="callout amber">
            <div class="callout-ico">${ICONS.key}</div>
            <div class="callout-body">
              <h3>Conecta tu token de cPanel primero</h3>
              <p>Estás en modo <strong>cPanel · Hosting</strong>. Para crear buzones y máscaras automáticamente en tu cPanel, agrega tu API Token primero.</p>
              <div class="actions mt-2">
                <button type="button" class="btn btn-primary btn-sm" data-tab="cpanel">${ICONS.plug} Ir a conectar cPanel</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  const mx = h.mxCheck;
  const mxWarning = (mx && mx.checked && !mx.ok) ? `
    <div class="callout amber mb-2">
      <div class="callout-ico">${ICONS.alert}</div>
      <div class="callout-body">
        <h3>El correo entrante de <code>${esc(mx.domain)}</code> todavía NO llega a este servidor</h3>
        <p>
          ${mx.actualMx?.length
            ? `Tu registro DNS <strong>MX</strong> actual apunta a <code>${esc(mx.actualMx.join(', '))}</code> en lugar de <code>${esc(mx.expectedHost)}</code>. Por eso los envíos a tus máscaras rebotan con <code>550 mailbox unavailable</code> desde ese otro servidor.`
            : `No se encontró un registro DNS <strong>MX</strong> para <code>${esc(mx.domain)}</code>.`}
        </p>
        <p class="mt-1">
          <strong>Opción A (dominio principal):</strong> cambia el registro <code>MX</code> de <code>${esc(mx.domain)}</code> a <code>${esc(mx.expectedHost)}</code> (prioridad <code>10</code>).<br/>
          <strong>Opción B (sin tocar tu correo actual):</strong> crea un registro <code>MX</code> para un subdominio (ej. <code>m.${esc(mx.domain)}</code> → <code>${esc(mx.expectedHost)}</code>, prioridad <code>10</code>) y escribe <code>m.${esc(mx.domain)}</code> en el campo <em>Dominio</em>.
        </p>
      </div>
    </div>
  ` : '';

  const activeDomain = s.domain || defaultDomain;
  const domainLockedAddon = `<span class="domain-locked-addon">${esc(activeDomain)}</span><input type="hidden" id="al-domain" name="domain" value="${esc(activeDomain)}" />`;

  if (h.loading && !h.loaded) {
    return `${subNav}${renderSkeletonHub()}`;
  }

  let body = '';

  /* --- SUBTAB 1: MASKED ALIASES --- */
  if (h.subTab === 'aliases') {
    body = `
      <div class="callout info mb-2">
        <div class="callout-ico">${ICONS.shield}</div>
        <div class="callout-body">
          <h3>¿Qué es una máscara?</h3>
          <p>Es un correo “falso” (ej. <code>ventas@${esc(activeDomain)}</code>) que reenvía a tu correo real. Quien escribe no ve tu dirección personal, y puedes responder como la máscara.</p>
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <h2>Nueva máscara · <code>@${esc(activeDomain)}</code></h2>
            <p>Crea una dirección enmascarada con su propia configuración de reenvío y respuesta.</p>
          </div>
        </div>
        <div class="card-body">
          <form id="hub-alias-form" style="max-width:780px">
            <div class="form-grid-2">
              <div class="field">
                <label for="al-single-user">Dirección enmascarada</label>
                <div class="email-compose-addon">
                  <input id="al-single-user" name="email" type="text" required placeholder="ventas" autocomplete="off" />
                  <span class="at-sep">@</span>
                  ${domainLockedAddon}
                </div>
              </div>
              <div class="field">
                <label for="al-forward">Reenviar a (correo receptor)</label>
                <input id="al-forward" name="forwardTo" type="email" required value="${esc(defaultForward)}" placeholder="admin@dominio.com" />
              </div>
            </div>
            <div class="field">
              <label for="al-label">Etiqueta identificadora (opcional)</label>
              <input id="al-label" name="label" type="text" placeholder="Ej. Proveedores, Registro Web, Cliente A…" />
            </div>

            <div class="toggle-list mb-2">
              <label class="toggle-row" for="al-tag-subject">
                <span class="toggle-info">
                  <strong>Identificar máscara en el Asunto y cuerpo</strong>
                  <span>Agrega <code>[ventas@${esc(defaultDomain)}]</code> al asunto y un encabezado con el remitente original intacto.</span>
                </span>
                <span class="switch">
                  <input type="checkbox" id="al-tag-subject" name="tagSubject" checked />
                  <span class="switch-track"></span>
                </span>
              </label>

              <label class="toggle-row" for="al-reverse">
                <span class="toggle-info">
                  <strong>Responder como la máscara original (Reverse Alias)</strong>
                  <span>Al responder desde tu correo destino (o desde la Bandeja), el destinatario recibe la respuesta desde tu máscara sin ver tu correo real.</span>
                </span>
                <span class="switch">
                  <input type="checkbox" id="al-reverse" name="reverseAlias" checked />
                  <span class="switch-track"></span>
                </span>
              </label>
            </div>

            <button id="hub-alias-submit" type="submit" class="btn btn-primary">
              ${ICONS.plus} Crear correo enmascarado
            </button>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2>Tus máscaras (${h.aliases.length})</h2>
            <p>Cada máscara tiene su destino y opciones. Pausar detiene el reenvío sin borrarla.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-action="hub-refresh">${ICONS.refresh} Actualizar</button>
        </div>
        ${h.aliases.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Máscara</th>
                  <th>Reenvía a</th>
                  <th>Recibidos</th>
                  <th>Estado</th>
                  <th style="text-align:right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                ${h.aliases.map((a) => {
                  const delOpen = h.rowAction?.kind === 'alias-del' && h.rowAction.email === a.email;
                  return `
                    <tr>
                      <td>
                        <div class="copy-cell">
                          <strong class="mono-cell">${esc(a.email)}</strong>
                          <button type="button" class="icon-btn" data-copy-text="${esc(a.email)}" title="Copiar máscara">${ICONS.copy}</button>
                          ${a.label ? `<span class="badge badge-neutral">${esc(a.label)}</span>` : ''}
                        </div>
                      </td>
                      <td class="mono-cell">${esc(a.forward_to)}</td>
                      <td>${a.received_count || 0}</td>
                      <td>
                        ${a.active
                          ? '<span class="badge badge-ok"><span class="badge-dot"></span>Activa</span>'
                          : '<span class="badge badge-warn">Pausada</span>'}
                      </td>
                      <td style="text-align:right">
                        ${delOpen ? `
                          <div class="confirm-inline">
                            <button type="button" class="btn btn-danger-solid btn-sm" data-hub-alias-del-confirm="${esc(a.email)}">Confirmar</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-hub-cancel>Cancelar</button>
                          </div>
                        ` : `
                          <div class="confirm-inline">
                            <button type="button" class="btn btn-secondary btn-sm" data-hub-alias-toggle="${esc(a.email)}" data-next-active="${a.active ? '0' : '1'}">${a.active ? 'Pausar' : 'Activar'}</button>
                            <button type="button" class="btn btn-danger btn-sm" data-hub-row="alias-del" data-email="${esc(a.email)}">Eliminar</button>
                          </div>
                        `}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="empty-state">
            <div class="empty-state-ico">${ICONS.shield}</div>
            <h3>Sin máscaras creadas todavía</h3>
            <p>Crea un lote (ej. <code>mail1</code> a <code>mail10</code>) apuntando a tu correo principal para recibir con etiqueta y responder sin exponer tu dirección real.</p>
          </div>
        `}
      </div>
    `;
  }


  /* --- SUBTAB 3: REAL MAILBOXES --- */
  if (h.subTab === 'accounts') {
    body = `
      <div class="card mb-create-card">
        <div class="card-header">
          <div>
            <h2>Nuevo correo real</h2>
            <p>Cuenta completa en <strong>${esc(activeDomain)}</strong>: recibe, envía y puede tener reenvío propio.</p>
          </div>
        </div>
        <div class="card-body">
          <form id="hub-mb-create-form" class="mb-create-form">
            <div class="mb-create-section">
              <div class="mb-create-section-title">Datos del correo</div>
              <div class="form-grid-2">
                <div class="field">
                  <label for="mb-new-user">Usuario</label>
                  <div class="email-compose-addon">
                    <input id="mb-new-user" name="email" type="text" required placeholder="soporte" autocomplete="off" />
                    <span class="at-sep">@</span>
                    <span class="domain-locked-addon">${esc(activeDomain)}</span>
                    <input type="hidden" id="mb-new-domain" name="domain" value="${esc(activeDomain)}" />
                  </div>
                </div>
                <div class="field">
                  <label for="mb-new-quota">Espacio</label>
                  <select id="mb-new-quota" name="quota">
                    <option value="250">250 MB</option>
                    <option value="500" selected>500 MB</option>
                    <option value="1024">1 GB</option>
                    <option value="0">Ilimitada</option>
                  </select>
                </div>
              </div>
              <div class="form-grid-2">
                <div class="field">
                  <label for="mb-new-pass">Contraseña</label>
                  <div class="pw-gen-row">
                    <div class="input-wrap">
                      <input id="mb-new-pass" name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="Mínimo 6 caracteres" />
                      <button type="button" class="input-eye" data-toggle-pw="mb-new-pass" aria-label="Mostrar contraseña">${ICONS.eye}</button>
                    </div>
                    <button type="button" class="btn btn-secondary btn-sm" data-action="hub-gen-pw">Generar</button>
                  </div>
                </div>
                <div class="field">
                  <label for="mb-new-fromname">Nombre visible</label>
                  <input id="mb-new-fromname" name="fromName" type="text" value="${esc(s.fromName || '')}" placeholder="Soporte" />
                </div>
              </div>
            </div>

            <div class="mb-create-section">
              <div class="mb-create-section-title">Reenvío <span>(opcional)</span></div>
              <div class="field">
                <label for="mb-forward-to">Enviar copia de los correos entrantes a</label>
                <input id="mb-forward-to" name="forwardTo" type="email" placeholder="tu@correo.com" />
                <span class="field-hint">El buzón guarda una copia y además reenvía a este destino.</span>
              </div>
              <div class="mb-create-options">
                <label class="mb-create-opt" for="mb-reverse-alias">
                  <input type="checkbox" id="mb-reverse-alias" name="reverseAlias" checked />
                  <span>
                    <strong>Responder como este buzón</strong>
                    <small>Al contestar el reenvío, el destinatario ve este correo y no el tuyo personal.</small>
                  </span>
                </label>
                <label class="mb-create-opt" for="mb-use-smtp">
                  <input type="checkbox" id="mb-use-smtp" name="useAsSmtp" />
                  <span>
                    <strong>Usar como emisor principal</strong>
                    <small>Los envíos de la API y del panel saldrán desde este buzón.</small>
                  </span>
                </label>
              </div>
            </div>

            <div class="mb-create-footer">
              <button id="hub-mb-submit" type="submit" class="btn btn-primary">${ICONS.plus} Crear buzón</button>
            </div>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2>Tus correos reales (${h.mailboxes.length})</h2>
            <p>Cada uno tiene su propia configuración: reenvío, clave y bandeja.</p>
          </div>
          <div class="mb-list-tools">
            ${h.mailboxes.length ? `
              <button type="button" class="btn btn-secondary btn-sm" data-mb-select-btn="all">Seleccionar todos</button>
            ` : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-action="hub-refresh">${ICONS.refresh} Actualizar</button>
          </div>
        </div>
        ${h.mailboxes.length ? (() => {
          const allMbEmails = h.mailboxes.map((m) => m.email);
          const selectedSet = new Set((h.selectedMailboxes || []).filter((em) => allMbEmails.includes(em)));
          const selectedCount = selectedSet.size;
          return `
          ${selectedCount ? `
            <div class="bulk-fwd-bar is-active">
              <div class="bulk-fwd-left">
                <span class="badge badge-info">${selectedCount} seleccionados</span>
                <button type="button" class="btn btn-secondary btn-sm" data-mb-select-btn="none">Quitar selección</button>
              </div>
              <form id="hub-bulk-fwd-form" class="bulk-fwd-form">
                <input id="hub-bulk-fwd-to" name="forwardTo" type="email" value="${esc(h.bulkForwardTo || defaultForward)}" placeholder="Reenviar a…" />
                <label class="bulk-fwd-chk">
                  <input type="checkbox" id="hub-bulk-reverse" ${h.bulkReverseAlias !== false ? 'checked' : ''} /> Responder como buzón
                </label>
                <label class="bulk-fwd-chk">
                  <input type="checkbox" id="hub-bulk-tag" ${h.bulkTagSubject !== false ? 'checked' : ''} /> Marcar asunto
                </label>
                <button type="submit" class="btn btn-primary btn-sm" id="hub-bulk-fwd-on">${ICONS.check} Activar reenvío</button>
                <button type="button" class="btn btn-danger btn-sm" id="hub-bulk-fwd-off">Apagar reenvío</button>
              </form>
            </div>
          ` : `
            <form id="hub-bulk-fwd-form" class="is-hidden" hidden>
              <input id="hub-bulk-fwd-to" name="forwardTo" type="email" value="${esc(h.bulkForwardTo || defaultForward)}" />
              <input type="checkbox" id="hub-bulk-reverse" ${h.bulkReverseAlias !== false ? 'checked' : ''} />
              <input type="checkbox" id="hub-bulk-tag" ${h.bulkTagSubject !== false ? 'checked' : ''} />
              <button type="submit" id="hub-bulk-fwd-on"></button>
              <button type="button" id="hub-bulk-fwd-off"></button>
            </form>
          `}

          <div class="mb-card-list">
            ${h.mailboxes.map((m) => {
              const isActiveSender = s.fromEmail && s.fromEmail.toLowerCase() === m.email;
              const rowOpen = h.rowAction && h.rowAction.email === m.email;
              const isChecked = selectedSet.has(m.email);
              const fwdOn = Boolean(m.forwardActive && m.forwardTo);
              return `
                <article class="mb-card ${isActiveSender ? 'is-sender' : ''} ${rowOpen ? 'is-open' : ''} ${isChecked ? 'is-selected' : ''}">
                  <div class="mb-card-main">
                    <label class="mb-card-check">
                      <input type="checkbox" data-mb-select="${esc(m.email)}" aria-label="Seleccionar ${esc(m.email)}" ${isChecked ? 'checked' : ''} />
                    </label>
                    <div class="mb-card-info">
                      <div class="mb-card-title">
                        <strong>${esc(m.email)}</strong>
                        <div class="mb-tags">
                          ${isActiveSender ? '<span class="badge badge-ok">Emisor principal</span>' : ''}
                          ${m.hasSavedPassword
                            ? '<span class="badge badge-neutral">Clave lista</span>'
                            : '<span class="badge badge-warn">Falta clave</span>'}
                        </div>
                      </div>
                      <div class="mb-card-fwd ${fwdOn ? 'is-on' : ''}">
                        <label class="switch switch-sm" data-tip="${fwdOn ? 'Apagar reenvío' : (m.forwardTo ? 'Encender reenvío' : 'Configura un destino con Reenviar')}">
                          <input type="checkbox" data-mb-toggle-fwd="${esc(m.email)}" data-has-dest="${m.forwardTo ? '1' : '0'}" ${m.forwardActive ? 'checked' : ''} />
                          <span class="switch-track"></span>
                        </label>
                        <div>
                          <span class="mb-card-fwd-label">${fwdOn ? 'Reenvío activo' : 'Reenvío apagado'}</span>
                          <span class="mb-card-fwd-dest">${m.forwardTo ? `→ ${esc(m.forwardTo)}` : 'Sin destino configurado'}</span>
                        </div>
                      </div>
                      <div class="mb-opt-list">
                        <button type="button" class="mb-opt ${m.forwardReverseAlias !== false ? 'on' : 'off'}" data-mb-toggle-opt="reverseAlias" data-email="${esc(m.email)}" data-next="${m.forwardReverseAlias !== false ? '0' : '1'}" data-tip="Si está activo, al responder un reenvío el correo sale como este buzón">
                          <span class="mb-opt-dot"></span>
                          <span class="mb-opt-text">
                            <strong>Responder como buzón</strong>
                            <small>${m.forwardReverseAlias !== false ? 'Activado' : 'Apagado'}</small>
                          </span>
                        </button>
                        <button type="button" class="mb-opt ${m.forwardTagSubject !== false ? 'on' : 'off'}" data-mb-toggle-opt="tagSubject" data-email="${esc(m.email)}" data-next="${m.forwardTagSubject !== false ? '0' : '1'}" data-tip="Si está activo, el asunto del reenvío incluye [buzon@dominio]">
                          <span class="mb-opt-dot"></span>
                          <span class="mb-opt-text">
                            <strong>Marcar asunto</strong>
                            <small>${m.forwardTagSubject !== false ? 'Activado' : 'Apagado'}</small>
                          </span>
                        </button>
                      </div>
                    </div>
                    <div class="mb-actions" role="group" aria-label="Acciones de ${esc(m.email)}">
                      ${m.hasSavedPassword
                        ? `<button type="button" class="mb-action" data-open-mb-inbox="${esc(m.email)}" data-tip="Abrir bandeja">
                            ${ICONS.inbox}<span>Leer</span>
                          </button>`
                        : `<button type="button" class="mb-action is-disabled" disabled data-tip="Guarda una clave primero">
                            ${ICONS.inbox}<span>Leer</span>
                          </button>`}
                      <button type="button" class="mb-action is-primary" data-hub-row="mb-fwd" data-email="${esc(m.email)}" data-tip="Configurar reenvío">
                        ${ICONS.mail}<span>Reenviar</span>
                      </button>
                      <button type="button" class="mb-action" data-hub-row="mb-pw" data-email="${esc(m.email)}" data-tip="Cambiar contraseña">
                        ${ICONS.key}<span>Clave</span>
                      </button>
                      <button type="button" class="mb-action is-danger" data-hub-row="mb-del" data-email="${esc(m.email)}" data-tip="Eliminar buzón">
                        ${ICONS.trash}<span>Borrar</span>
                      </button>
                    </div>
                  </div>
                  ${rowOpen ? `
                    <div class="mb-card-panel">
                      ${h.rowAction.kind === 'mb-fwd' ? `
                        <form class="mb-panel-form" data-hub-mb-fwd-form="${esc(m.email)}">
                          <div class="mb-panel-head">
                            <strong>¿A dónde reenviar?</strong>
                            <span>Los correos de <code>${esc(m.email)}</code> se copiarán también a este destino.</span>
                          </div>
                          <div class="mb-panel-grid">
                            <div class="field">
                              <label>Correo destino</label>
                              <input name="forwardTo" type="email" value="${esc(m.forwardTo || '')}" placeholder="destino@ejemplo.com" required />
                            </div>
                            <label class="mb-panel-check">
                              <input type="checkbox" name="reverseAlias" ${m.forwardReverseAlias !== false ? 'checked' : ''} />
                              <span><strong>Responder como este buzón</strong><small>Al contestar, el otro verá ${esc(m.email)}</small></span>
                            </label>
                            <label class="mb-panel-check">
                              <input type="checkbox" name="tagSubject" ${m.forwardTagSubject !== false ? 'checked' : ''} />
                              <span><strong>Marcar asunto</strong><small>Añade [buzón] al asunto del reenvío</small></span>
                            </label>
                          </div>
                          <div class="mb-panel-actions">
                            <button type="submit" class="btn btn-primary btn-sm">${ICONS.check} Guardar</button>
                            ${m.forwardActive ? `<button type="button" class="btn btn-danger btn-sm" data-hub-mb-fwd-off="${esc(m.email)}">Apagar</button>` : ''}
                            <button type="button" class="btn btn-secondary btn-sm" data-hub-cancel>Cerrar</button>
                          </div>
                        </form>
                      ` : h.rowAction.kind === 'mb-pw' ? `
                        <form class="mb-panel-form" data-hub-mb-pw-form="${esc(m.email)}">
                          <div class="mb-panel-head">
                            <strong>Contraseña</strong>
                            <span>Necesaria para leer la bandeja de <code>${esc(m.email)}</code>.</span>
                          </div>
                          <div class="mb-panel-grid">
                            <div class="field">
                              <label>Nueva contraseña</label>
                              <input name="password" type="password" required minlength="6" placeholder="Mínimo 6 caracteres" autocomplete="new-password" />
                            </div>
                          </div>
                          <div class="mb-panel-actions">
                            <button type="submit" class="btn btn-primary btn-sm">${ICONS.check} Guardar clave</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-hub-cancel>Cerrar</button>
                          </div>
                        </form>
                      ` : `
                        <div class="mb-panel-form is-danger">
                          <div class="mb-panel-head">
                            <strong>¿Borrar este buzón?</strong>
                            <span>Se eliminará <code>${esc(m.email)}</code> del servidor. No se puede deshacer.</span>
                          </div>
                          <div class="mb-panel-actions">
                            <button type="button" class="btn btn-danger-solid btn-sm" data-hub-mb-del-confirm="${esc(m.email)}">Sí, borrar</button>
                            <button type="button" class="btn btn-secondary btn-sm" data-hub-cancel>Cancelar</button>
                          </div>
                        </div>
                      `}
                    </div>
                  ` : ''}
                </article>
              `;
            }).join('')}
          </div>
          <input type="checkbox" id="hub-mb-select-all" ${selectedCount === allMbEmails.length && allMbEmails.length ? 'checked' : ''} style="display:none" aria-hidden="true" />
          `;
        })() : `
          <div class="empty-state">
            <div class="empty-state-ico">${ICONS.mail}</div>
            <h3>Aún no hay buzones</h3>
            <p>Crea el primero arriba para empezar a recibir correo.</p>
          </div>
        `}
      </div>
    `;
  }

  /* --- SUBTAB 4: BACKUP & SERVER MIGRATION --- */
  if (h.subTab === 'backup') {
    const rep = h.restoreReport;
    body = `
      <div class="split-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h2>Exportar Backup de correos</h2>
              <p>Descarga un archivo <code>.json</code> con toda tu lista de buzones y máscaras para migrar a otro servidor sin perder nada.</p>
            </div>
          </div>
          <div class="card-body">
            <div class="backup-stat-row">
              <div class="backup-stat">
                <span>Buzones reales</span>
                <strong>${h.mailboxes.length}</strong>
              </div>
              <div class="backup-stat">
                <span>Correos enmascarados</span>
                <strong>${h.aliases.length}</strong>
              </div>
            </div>

            <div class="toggle-list mb-2">
              <label class="toggle-row" for="bk-include-pw">
                <span class="toggle-info">
                  <strong>Incluir credenciales para regenerar en otro servidor</strong>
                  <span>Guarda las contraseñas/hashes en el archivo JSON para recrear los buzones automáticamente al restaurar (guarda el archivo en lugar seguro).</span>
                </span>
                <span class="switch">
                  <input type="checkbox" id="bk-include-pw" checked />
                  <span class="switch-track"></span>
                </span>
              </label>
            </div>

            <button type="button" class="btn btn-primary" data-action="hub-export-backup">
              ${ICONS.download} Descargar Backup (.json)
            </button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2>Restaurar y regenerar en este servidor</h2>
              <p>Sube un archivo de backup para recrear automáticamente todos tus buzones y máscaras en Coolify o cPanel.</p>
            </div>
          </div>
          <div class="card-body">
            <form id="hub-restore-form">
              <div class="file-drop">
                <input id="bk-file-input" type="file" accept="application/json,.json" />
                <span class="field-hint">o pega el JSON abajo</span>
              </div>

              <div class="field">
                <label for="bk-json-text">Contenido del backup JSON</label>
                <textarea id="bk-json-text" name="backupText" rows="5" placeholder='{"format":"dispatch-mail-backup","version":1,...}'>${esc(h.backupJsonText)}</textarea>
              </div>

              <div class="form-grid-2">
                <div class="field">
                  <label for="bk-target-domain">Cambiar dominio (opcional)</label>
                  <input id="bk-target-domain" name="targetDomain" type="text" placeholder="Vacío = mantener original" />
                </div>
                <div class="field">
                  <label for="bk-fallback-pw">Clave por defecto (opcional)</label>
                  <input id="bk-fallback-pw" name="fallbackPassword" type="password" autocomplete="new-password" placeholder="Si algún buzón no trae clave" />
                </div>
              </div>

              <div class="toggle-list mb-2">
                <label class="toggle-row" for="bk-recreate">
                  <span class="toggle-info">
                    <strong>Regenerar en el servidor (${esc(providerMeta(mode).label)})</strong>
                    <span>Crea físicamente los buzones y forwarders que falten; los que ya existen se omiten sin duplicar.</span>
                  </span>
                  <span class="switch">
                    <input type="checkbox" id="bk-recreate" name="recreateOnServer" checked />
                    <span class="switch-track"></span>
                  </span>
                </label>
              </div>

              <button id="hub-restore-submit" type="submit" class="btn btn-primary">${ICONS.upload} Importar y regenerar</button>
            </form>

            ${rep ? `
              <div class="callout ${rep.errors?.length ? 'amber' : 'ok'} mt-2">
                <div class="callout-ico">${rep.errors?.length ? ICONS.alert : ICONS.checkCircle}</div>
                <div class="callout-body">
                  <h3>Restauración completada (${esc(rep.provider)})</h3>
                  <p>${rep.mailboxesCreated} buzones creados · ${rep.mailboxesSkipped} ya existían · ${rep.aliasesRestored} máscaras regeneradas.</p>
                  ${rep.errors?.length ? `<ul>${rep.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  return `${subNav}${mxWarning}${body}`;
}

function renderLogsTable(filtered, totalCount) {
  if (!filtered.length) {
    return `
      <div class="empty-state">
        <div class="empty-state-ico">${ICONS.mail}</div>
        <h3>${totalCount ? 'Sin resultados para el filtro' : 'Todavía no hay envíos registrados'}</h3>
        <p>${totalCount
          ? 'Prueba ajustando el texto de búsqueda o cambiando el filtro de estado.'
          : 'Cuando envíes un correo por la API o desde la sección de prueba, aparecerá aquí.'}</p>
        ${!totalCount ? `<button type="button" class="btn btn-soft btn-sm mt-1" data-tab="test">${ICONS.send} Enviar correo de prueba</button>` : ''}
      </div>
    `;
  }

  return `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Destinatario</th>
            <th>Asunto</th>
            <th>Estado</th>
            <th>Detalle / ID</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map((l) => {
            const isSent = l.status === 'sent';
            const detail = l.error || l.message_id || '—';
            return `
              <tr>
                <td style="white-space:nowrap">${esc(formatDate(l.created_at))}</td>
                <td class="mono-cell">${esc(l.to_email)}</td>
                <td><div class="truncate-cell" title="${esc(l.subject)}">${esc(l.subject)}</div></td>
                <td>
                  <span class="badge ${isSent ? 'badge-ok' : 'badge-bad'}">
                    <span class="badge-dot"></span>${isSent ? 'Enviado' : 'Error'}
                  </span>
                </td>
                <td><div class="truncate-cell mono-cell" style="color:${isSent ? 'var(--muted)' : 'var(--danger)'}" title="${esc(detail)}">${esc(detail)}</div></td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderDashboard() {
  const o = state.overview || {};
  const s = o.settings || {};
  const mode = activeProvider();
  const modeInfo = providerMeta(mode);
  const navItems = visiblePortalNav();
  if (!navItems.some((n) => n.id === state.dashTab)) {
    state.dashTab = navItems[0].id;
  }
  const activeNav = navItems.find((n) => n.id === state.dashTab) || navItems[0];
  const adminEmail = state.admin?.email || o.admin?.email || 'admin';
  const adminInitial = adminEmail.charAt(0).toUpperCase();
  const activeKeysCount = (o.apiKeys || []).filter((k) => !k.revoked).length;

  const managedDomains = state.domainsUi.loaded
    ? state.domainsUi.items
    : (o.domains || (s.domain ? [{ domain: s.domain, active: true }] : []));
  const dnsScore = (mode !== 'cpanel' && s.domain) ? (state.dnsBundle?.check?.deliverability?.score || null) : null;

  const navButtons = navItems.map((item) => {
    let badge = '';
    if (item.id === 'keys') {
      badge = `<span class="nav-item-badge">${activeKeysCount}</span>`;
    } else if (item.id === 'inbox' && state.hub.loaded) {
      const unreadMasks = (state.hub.messages || []).filter((m) => !m.read).length;
      const unreadReals = Object.values(state.hub.realInboxes || {}).reduce((n, msgs) => n + (msgs || []).filter((m) => !m.seen).length, 0);
      const unread = unreadMasks + unreadReals;
      if (unread > 0) badge = `<span class="nav-item-badge">${unread}</span>`;
    } else if (item.id === 'mailboxes' && state.hub.loaded) {
      const total = state.hub.aliases.length + state.hub.mailboxes.length;
      if (total > 0) badge = `<span class="nav-item-badge">${total}</span>`;
    } else if (item.id === 'cpanel' && o.cpanel?.connected) {
      badge = `<span class="nav-item-badge ok">ON</span>`;
    } else if (item.id === 'dns' && dnsScore) {
      badge = dnsScore.pendingTotal > 0
        ? `<span class="nav-item-badge warn">${dnsScore.pendingTotal}</span>`
        : `<span class="nav-item-badge ok">OK</span>`;
    }
    return `
      <button type="button" class="nav-item ${state.dashTab === item.id ? 'active' : ''}" data-tab="${item.id}">
        ${ICONS[item.icon]}
        <span>${esc(item.label)}</span>
        ${badge}
      </button>
    `;
  }).join('');

  const sidebarInnerHtml = `
        <div class="sidebar-brand">
          ${renderBrand('SMTP Mail API')}
        </div>

        <div class="sidebar-env-card">
          <div class="sidebar-env-head">
            <span>Ambiente activo</span>
            <span class="sidebar-env-mode">${esc(modeInfo.label)}</span>
          </div>
          ${managedDomains.length ? `
            <div class="env-dropdown ${state.envMenuOpen ? 'open' : ''}">
              <button type="button" class="env-trigger" data-action="toggle-env-menu" aria-expanded="${state.envMenuOpen ? 'true' : 'false'}" title="${esc(s.domain || managedDomains[0].domain)}">
                <span class="env-trigger-ico">${ICONS.globe}</span>
                <span class="env-trigger-text">${esc(s.domain || managedDomains[0].domain)}</span>
                <span class="env-trigger-caret">${ICONS.chevronDown}</span>
              </button>
              ${state.envMenuOpen ? `
                <div class="env-menu" role="listbox" aria-label="Cambiar ambiente de dominio">
                  <div class="env-menu-list">
                    ${managedDomains.map((d) => {
                      const isCur = d.domain === s.domain || d.active;
                      const pMeta = providerMeta(d.provider || mode);
                      return `
                        <button type="button" class="env-menu-item ${isCur ? 'active' : ''}" data-pick-env="${esc(d.domain)}" title="${esc(d.domain)}">
                          <span class="env-menu-main">
                            <strong>${esc(d.domain)}</strong>
                            <span>${esc(pMeta.label)}</span>
                          </span>
                          ${isCur ? `<span class="env-menu-check">${ICONS.check}</span>` : ''}
                        </button>
                      `;
                    }).join('')}
                  </div>
                  <div class="env-menu-footer">
                    <button type="button" class="env-menu-manage" data-tab="settings">
                      ${ICONS.sliders} Configurar ambientes
                    </button>
                  </div>
                </div>
              ` : ''}
            </div>
          ` : `
            <div class="sidebar-env-empty">Sin dominio configurado</div>
          `}
          <button type="button" class="sidebar-env-manage" data-tab="settings">
            ${ICONS.sliders} Configurar ambientes
          </button>
        </div>

        <div class="sidebar-section-label">Portal</div>
        <nav class="sidebar-nav">
          ${navButtons}
        </nav>

        <div class="sidebar-footer">
          <div class="user-card">
            <div class="user-avatar">${esc(adminInitial)}</div>
            <div class="user-meta">
              <strong title="${esc(adminEmail)}">${esc(adminEmail)}</strong>
              <span>Administrador</span>
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm btn-block" data-action="logout">
            ${ICONS.logout} Cerrar sesión
          </button>
        </div>
  `;

  const mobileHeaderInnerHtml = `
          ${renderBrand('SMTP Mail API')}
          <div class="mobile-header-right">
            ${managedDomains.length ? `
              <select class="mobile-env-select" data-env-switcher aria-label="Ambiente activo">
                ${managedDomains.map((d) => `
                  <option value="${esc(d.domain)}" ${(d.domain === s.domain || d.active) ? 'selected' : ''}>${esc(d.domain)}</option>
                `).join('')}
              </select>
            ` : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-action="logout">${ICONS.logout}</button>
          </div>
  `;

  const topbarInnerHtml = `
          <div class="portal-topbar-left">
            <div class="portal-topbar-title">
              <h1>${esc(activeNav.title)}</h1>
              <p>${esc(activeNav.subtitle)}</p>
            </div>
          </div>
          <div class="portal-topbar-right">
            <span class="badge badge-ok"><span class="badge-dot"></span>Operativo</span>
          </div>
  `;

  const mainInnerHtml = `
          <section class="kpi-grid" aria-label="Resumen de infraestructura">
            <div class="kpi-card">
              <div class="kpi-ico">${ICONS.mail}</div>
              <div class="kpi-meta">
                <div class="kpi-label">Remitente</div>
                <div class="kpi-value" title="${esc(s.fromEmail || '—')}">${esc(s.fromEmail || '—')}</div>
              </div>
            </div>
            <div class="kpi-card">
              <div class="kpi-ico">${ICONS.server}</div>
              <div class="kpi-meta">
                <div class="kpi-label">Servidor SMTP</div>
                <div class="kpi-value" title="${esc(s.smtpHost || '—')}:${esc(s.smtpPort || '')}">${esc(s.smtpHost || '—')}:${esc(s.smtpPort || '')}</div>
              </div>
            </div>
            <div class="kpi-card">
              <div class="kpi-ico">${ICONS.globe}</div>
              <div class="kpi-meta">
                <div class="kpi-label">Ambiente</div>
                <div class="kpi-value" title="${esc(s.domain || 'Sin dominio')}">${esc(s.domain || 'Sin dominio')}</div>
              </div>
            </div>
          </section>

          ${dnsScore && dnsScore.pendingTotal > 0 && state.dashTab !== 'dns' ? `
            <div class="spam-banner ${dnsScore.status === 'critical' ? 'critical' : ''}">
              <div class="spam-banner-left">
                <div class="diag-ico ${dnsScore.status === 'critical' ? 'critical' : 'high'}">${ICONS.shield}</div>
                <div>
                  <strong>${dnsScore.status === 'critical' ? 'Tus correos pueden caer en Spam' : 'Recomendaciones anti-spam pendientes'} (${dnsScore.passed}/${dnsScore.total})</strong>
                  <span>Faltan ${dnsScore.pendingTotal} ajuste${dnsScore.pendingTotal > 1 ? 's' : ''} en el DNS/VPS de <code>${esc(s.domain || '')}</code> para mejorar la entrega en Gmail y Outlook.</span>
                </div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-tab="dns">Ver qué falta ${ICONS.arrowRight}</button>
            </div>
          ` : ''}

          ${renderPortalSection(o, s)}
  `;

  const existingShell = app.querySelector('.portal-layout');
  if (existingShell) {
    const sidebarEl = existingShell.querySelector('.portal-sidebar');
    const prevSidebarScroll = sidebarEl ? sidebarEl.scrollTop : 0;
    const mobileHeaderEl = existingShell.querySelector('.mobile-header');
    const mobileNavEl = existingShell.querySelector('.mobile-nav');
    const topbarEl = existingShell.querySelector('.portal-topbar');
    const contentEl = existingShell.querySelector('.portal-content');

    if (sidebarEl) {
      sidebarEl.innerHTML = sidebarInnerHtml;
      sidebarEl.scrollTop = prevSidebarScroll;
    }
    if (mobileHeaderEl) mobileHeaderEl.innerHTML = mobileHeaderInnerHtml;
    if (mobileNavEl) mobileNavEl.innerHTML = navButtons;
    if (topbarEl) topbarEl.innerHTML = topbarInnerHtml;
    if (contentEl) contentEl.innerHTML = mainInnerHtml;
  } else {
    app.innerHTML = `
      <div class="portal-layout">
        <aside class="portal-sidebar" aria-label="Navegación principal">${sidebarInnerHtml}</aside>
        <div class="portal-main">
          <div class="mobile-header">${mobileHeaderInnerHtml}</div>
          <nav class="mobile-nav" aria-label="Navegación móvil">${navButtons}</nav>
          <header class="portal-topbar">${topbarInnerHtml}</header>
          <main class="portal-content">${mainInnerHtml}</main>
        </div>
      </div>
    `;
  }

  bindDashboard();
}

function bindDashboard() {
  bindPasswordToggles();

  app.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
      state.token = '';
      localStorage.removeItem('admin_token');
      renderLogin();
    });
  });

  app.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextTab = btn.dataset.tab;
      if (nextTab === state.dashTab && nextTab !== 'settings') return;
      state.dashTab = nextTab;
      state.confirmRevokeId = null;
      state.cpanelMail.rowAction = null;
      if (nextTab === 'dns') {
        if (!state.dnsBundle) state.dnsLoading = true;
        renderDashboard();
        if (!state.dnsBundle) {
          await loadDns({ silent: true });
          renderDashboard();
        }
        return;
      }
      if (nextTab === 'settings') {
        renderDashboard();
        await loadDomainsOverview();
        renderDashboard();
        return;
      }
      if (nextTab === 'logs') {
        if (!state.logsLoaded) state.logsLoading = true;
        renderDashboard();
        await loadLogs();
        renderDashboard();
        return;
      }
      if (nextTab === 'inbox') {
        if (!state.hub.loaded) state.hub.loading = true;
        renderDashboard();
        await loadMailboxesHub({ withUnifiedInbox: true });
        return;
      }
      if (nextTab === 'mailboxes') {
        if (!state.hub.loaded) state.hub.loading = true;
        renderDashboard();
        await loadMailboxesHub();
        return;
      }
      if (nextTab === 'cpanel' && state.overview?.cpanel?.connected && !state.cpanelMail.loaded) {
        state.cpanelMail.loading = true;
        renderDashboard();
        await loadCpanelMail();
        return;
      }
      renderDashboard();
    });
  });

  app.querySelectorAll('[data-api-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextMode = btn.dataset.apiMode;
      state.apiMode = nextMode;
      renderDashboard();
      if (nextMode === 'smtp') {
        const targetEmail = (state.overview?.settings?.smtpUser || state.overview?.settings?.fromEmail || '').toLowerCase();
        if (targetEmail && (state.cpanelMail.smtpGuide.email !== targetEmail || !state.cpanelMail.smtpGuide.data)) {
          await loadCpanelSmtpGuide(targetEmail, false);
        }
      }
    });
  });

  app.querySelectorAll('[data-api-op]').forEach((el) => {
    el.addEventListener('click', () => {
      state.apiOp = el.dataset.apiOp;
      const shouldScroll = el.dataset.scrollTop === '1';
      renderDashboard();
      if (shouldScroll) {
        document.getElementById('api-playground-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  app.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lang = btn.dataset.lang;
      renderDashboard();
    });
  });

  app.querySelectorAll('[data-auth-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.authStyle = btn.dataset.authStyle;
      renderDashboard();
    });
  });

  app.querySelector('[data-copy-endpoint]')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    copyToClipboard(btn.dataset.copyEndpoint, btn, 'URL del endpoint copiada');
  });

  app.querySelector('[data-action="copy-code"]')?.addEventListener('click', (e) => {
    const examples = codeExamples();
    const raw = examples[state.lang] || examples.curl;
    copyToClipboard(raw, e.currentTarget, 'Código copiado');
  });

  app.querySelector('[data-action="copy-response"]')?.addEventListener('click', (e) => {
    const activeOp = getActiveApiOp();
    const raw = JSON.stringify(activeOp.response, null, 2);
    copyToClipboard(raw, e.currentTarget, 'Respuesta JSON copiada');
  });

  app.querySelector('[data-action="copy-key"]')?.addEventListener('click', (e) => {
    copyToClipboard(state.apiKeyOnce, e.currentTarget, 'API key copiada');
  });

  app.querySelector('[data-action="dismiss-key"]')?.addEventListener('click', () => {
    state.apiKeyOnce = '';
    localStorage.removeItem('api_key_once');
    renderDashboard();
  });

  app.querySelectorAll('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', () => {
      copyToClipboard(btn.dataset.copyText, btn, 'Registro DNS copiado');
    });
  });

  // Create API Key
  const keyForm = document.getElementById('new-key-form');
  keyForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(keyForm);
    const customName = String(fd.get('name') || '').trim();
    const scope = String(fd.get('scope') || 'full');
    const submitBtn = document.getElementById('new-key-submit');
    setBtnLoading(submitBtn, true, 'Creando…');
    try {
      const data = await api('/api/admin/api-keys', {
        method: 'POST',
        body: JSON.stringify({
          name: customName || `Clave ${formatDate(new Date().toISOString())}`,
          scope,
        }),
      });
      state.apiKeyOnce = data.apiKey;
      localStorage.setItem('api_key_once', data.apiKey);
      state.keyNameDraft = '';
      state.keyScopeDraft = 'full';
      await refreshOverview();
      toast('Nueva API key creada');
      renderDashboard();
    } catch (err) {
      setBtnLoading(submitBtn, false);
      toast(err.message, 'error');
    }
  });

  // Reveal / Hide / Copy existing API keys
  app.querySelectorAll('[data-reveal-key]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.revealKey);
      setBtnLoading(btn, true, 'Mostrando…');
      try {
        const data = await api(`/api/admin/api-keys/${id}/reveal`, {
          method: 'POST',
          body: '{}',
        });
        state.revealedKeys[id] = data.apiKey;
        renderDashboard();
      } catch (err) {
        setBtnLoading(btn, false);
        toast(err.message, 'error');
      }
    });
  });

  app.querySelectorAll('[data-hide-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.hideKey);
      delete state.revealedKeys[id];
      renderDashboard();
    });
  });

  app.querySelectorAll('[data-copy-revealed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.copyRevealed);
      const val = state.revealedKeys[id];
      if (val) copyText(val, 'API key copiada al portapapeles');
    });
  });

  app.querySelectorAll('[data-copy-key-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.copyKeyId);
      setBtnLoading(btn, true, 'Copiando…');
      try {
        const data = await api(`/api/admin/api-keys/${id}/reveal`, {
          method: 'POST',
          body: '{}',
        });
        setBtnLoading(btn, false);
        copyText(data.apiKey, 'API key copiada al portapapeles');
      } catch (err) {
        setBtnLoading(btn, false);
        toast(err.message, 'error');
      }
    });
  });

  // Inline Revoke Confirmation
  app.querySelectorAll('[data-ask-revoke]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.confirmRevokeId = Number(btn.dataset.askRevoke);
      renderDashboard();
    });
  });

  app.querySelectorAll('[data-cancel-revoke]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.confirmRevokeId = null;
      renderDashboard();
    });
  });

  app.querySelectorAll('[data-confirm-revoke]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.confirmRevoke;
      setBtnLoading(btn, true, 'Revocando…');
      try {
        await api(`/api/admin/api-keys/${id}/revoke`, {
          method: 'POST',
          body: '{}',
        });
        delete state.revealedKeys[Number(id)];
        state.confirmRevokeId = null;
        await refreshOverview();
        toast('Clave revocada correctamente');
        renderDashboard();
      } catch (err) {
        toast(err.message, 'error');
        renderDashboard();
      }
    });
  });

  // Reload DNS
  app.querySelector('[data-action="reload-dns"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Consultando…');
    await loadDns();
    toast('Comprobación DNS actualizada');
    renderDashboard();
  });

  app.querySelector('[data-action="copy-zone"]')?.addEventListener('click', (e) => {
    const text = formatDnsZoneText(state.dnsBundle?.suggest);
    if (text) copyToClipboard(text, e.currentTarget, 'Registros DNS copiados');
  });

  // cPanel UAPI test & 1-click DNS sync in Portal DNS tab (uses saved token if connected)
  app.querySelectorAll('[data-action="cpanel-test"], [data-action="cpanel-sync"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;
      const hasSaved = Boolean(state.overview?.cpanel?.connected);
      const cpanelUrl = document.getElementById('cpanel-url')?.value?.trim() || '';
      const cpanelUser = document.getElementById('cpanel-user')?.value?.trim() || '';
      const cpanelToken = document.getElementById('cpanel-token')?.value?.trim() || '';
      if (!hasSaved) {
        state.cpanel = { ...state.cpanel, url: cpanelUrl, user: cpanelUser, token: cpanelToken };
        if (!cpanelUrl || !cpanelUser || !cpanelToken) {
          return toast('Completa URL de cPanel, usuario y API Token', 'error');
        }
      }
      setBtnLoading(btn, true, action === 'cpanel-test' ? 'Probando…' : 'Aplicando DNS…');
      try {
        const endpoint = action === 'cpanel-test' ? '/api/admin/cpanel/test' : '/api/admin/cpanel/sync-dns';
        const body = hasSaved ? {} : { cpanelUrl, cpanelUser, cpanelToken };
        const res = await api(endpoint, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        state.cpanel.result = {
          ok: true,
          title: action === 'cpanel-test' ? 'Conexión cPanel exitosa' : 'DNS aplicados en cPanel',
          message: res.message || `Zona ${res.zone} actualizada (${res.added} creados, ${res.edited} actualizados).`,
          summary: res.summary || [],
        };
        toast(state.cpanel.result.title);
        if (action === 'cpanel-sync') await loadDns({ silent: true });
        renderDashboard();
      } catch (err) {
        state.cpanel.result = { ok: false, title: 'No se pudo conectar con cPanel', message: err.message };
        toast(err.message, 'error');
        renderDashboard();
      }
    });
  });

  // cPanel Mail Hub handlers
  document.getElementById('cpanel-connect-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = document.getElementById('cp-conn-submit');
    setBtnLoading(btn, true, 'Conectando…');
    try {
      const data = await api('/api/admin/cpanel/connect', {
        method: 'POST',
        body: JSON.stringify({
          cpanelUrl: String(fd.get('cpanelUrl') || '').trim(),
          cpanelUser: String(fd.get('cpanelUser') || '').trim(),
          cpanelToken: String(fd.get('cpanelToken') || '').trim(),
          allowSelfSigned: Boolean(document.getElementById('cp-allow-self-signed')?.checked),
        }),
      });
      state.overview.cpanel = data.cpanel;
      state.cpanelMail.domains = data.domains || [];
      state.cpanelMail.emails = data.emails || [];
      state.cpanelMail.loaded = true;
      await refreshOverview();
      await loadDomainsOverview();
      toast(`cPanel conectado (${(data.domains || []).length} dominio${(data.domains || []).length === 1 ? '' : 's'} sincronizado${(data.domains || []).length === 1 ? '' : 's'})`);
      renderDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  app.querySelector('[data-action="cp-auto-setup"]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBtnLoading(btn, true, 'Configurando motor…');
    try {
      const dom = state.overview?.settings?.domain || '';
      const res = await api('/api/admin/cpanel/mail/auto-setup', {
        method: 'POST',
        body: JSON.stringify({ domain: dom }),
      });
      await refreshOverview();
      await loadCpanelMail();
      toast(`Motor automático listo: ${res.email} (${res.smtpHost}:${res.smtpPort})`);
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  app.querySelector('[data-action="cp-refresh"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Cargando…');
    await loadCpanelMail();
    toast('Buzones actualizados');
  });

  app.querySelector('[data-action="cp-open-smtp-guide"]')?.addEventListener('click', async () => {
    const activeFrom = (state.overview?.settings?.fromEmail || '').toLowerCase();
    const activeDom = state.overview?.settings?.domain || '';
    const emails = state.cpanelMail.emails || [];
    const target =
      emails.find((e) => e.email === activeFrom)?.email ||
      emails.find((e) => e.domain === activeDom)?.email ||
      emails[0]?.email ||
      activeFrom;
    if (!target) {
      toast('Primero crea o carga una cuenta de correo en cPanel', 'error');
      return;
    }
    state.cpanelMail.rowAction = { type: 'smtp-guide', email: target };
    renderDashboard();
    document.getElementById('cp-mailboxes-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    await loadCpanelSmtpGuide(target, false);
  });

  app.querySelector('[data-action="cp-disconnect"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Desconectando…');
    try {
      const res = await api('/api/admin/cpanel/disconnect', { method: 'POST', body: '{}' });
      state.overview.cpanel = res.cpanel;
      state.cpanelMail = {
        loading: false,
        loaded: false,
        domains: [],
        emails: [],
        query: '',
        rowAction: null,
        dkimResult: null,
        smtpGuide: { email: '', loading: false, data: null, lang: 'env', showPassword: false },
      };
      toast('Conexión cPanel eliminada');
      renderDashboard();
    } catch (err) {
      toast(err.message, 'error');
      renderDashboard();
    }
  });

  app.querySelector('[data-action="cp-gen-pw"]')?.addEventListener('click', () => {
    const input = document.getElementById('cp-new-pass');
    if (!input) return;
    const pw = generateStrongPassword(16);
    input.value = pw;
    input.type = 'text';
    copyToClipboard(pw, null, 'Contraseña segura generada y copiada');
  });

  document.getElementById('cp-create-email-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = document.getElementById('cp-create-submit');
    setBtnLoading(btn, true, 'Creando buzón…');
    try {
      const res = await api('/api/admin/cpanel/mail/create', {
        method: 'POST',
        body: JSON.stringify({
          email: String(fd.get('email') || '').trim(),
          domain: String(fd.get('domain') || '').trim(),
          password: String(fd.get('password') || ''),
          quota: Number(fd.get('quota') || 500),
          useAsSmtp: Boolean(document.getElementById('cp-use-smtp')?.checked),
          fromName: String(fd.get('fromName') || '').trim(),
        }),
      });
      toast(res.smtpActivated
        ? `Correo ${res.email} creado y activado como emisor SMTP`
        : `Correo ${res.email} creado en cPanel`);
      if (res.smtpActivated) {
        state.dnsBundle = null;
        await refreshOverview();
        loadDns({ silent: true });
      }
      await loadCpanelMail();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  const cpSearch = document.getElementById('cp-email-search');
  cpSearch?.addEventListener('input', () => {
    const pos = cpSearch.selectionStart;
    state.cpanelMail.query = cpSearch.value;
    renderDashboard();
    const nextEl = document.getElementById('cp-email-search');
    if (nextEl) {
      nextEl.focus();
      nextEl.setSelectionRange(pos, pos);
    }
  });

  app.querySelectorAll('[data-cp-row]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const type = btn.dataset.cpRow;
      const email = btn.dataset.email;
      if (state.cpanelMail.rowAction?.email === email && state.cpanelMail.rowAction?.type === type) {
        state.cpanelMail.rowAction = null;
        renderDashboard();
        return;
      }
      state.cpanelMail.rowAction = { type, email };
      renderDashboard();
      if (type === 'smtp-guide') {
        await loadCpanelSmtpGuide(email, false);
      }
    });
  });

  app.querySelectorAll('[data-smtp-guide-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cpanelMail.smtpGuide.lang = btn.dataset.smtpGuideLang;
      renderDashboard();
    });
  });

  app.querySelectorAll('[data-smtp-guide-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.smtpGuideVal || '';
      const label = btn.dataset.smtpGuideLabel || 'Valor';
      if (val) copyText(val, `${label} copiado`);
    });
  });

  app.querySelectorAll('[data-smtp-guide-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sg = state.cpanelMail.smtpGuide;
      if (!sg?.data) return;
      const code = buildDirectSmtpSnippet(sg.data, sg.lang, sg.showPassword);
      copyText(code, 'Configuración copiada al portapapeles');
    });
  });

  app.querySelectorAll('[data-smtp-guide-reveal-pw]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.smtpGuideRevealPw;
      const sg = state.cpanelMail.smtpGuide;
      if (sg.showPassword) {
        sg.showPassword = false;
        renderDashboard();
        return;
      }
      if (sg.data?.password && sg.email === email) {
        sg.showPassword = true;
        renderDashboard();
        return;
      }
      setBtnLoading(btn, true, 'Mostrando…');
      await loadCpanelSmtpGuide(email, true);
    });
  });

  app.querySelectorAll('[data-smtp-guide-copy-pw]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.smtpGuideCopyPw;
      const sg = state.cpanelMail.smtpGuide;
      if (sg.data?.password && sg.email === email) {
        copyText(sg.data.password, 'Contraseña SMTP copiada');
        return;
      }
      setBtnLoading(btn, true, 'Copiando…');
      try {
        const res = await api('/api/admin/smtp-guide', {
          method: 'POST',
          body: JSON.stringify({ ...(email ? { email } : {}), revealPassword: true }),
        });
        setBtnLoading(btn, false);
        if (res.password) {
          if (state.cpanelMail.smtpGuide.email === email && state.cpanelMail.smtpGuide.data) {
            state.cpanelMail.smtpGuide.data.password = res.password;
          }
          copyText(res.password, 'Contraseña SMTP copiada');
        } else {
          toast('No hay contraseña guardada para esta cuenta', 'error');
        }
      } catch (err) {
        setBtnLoading(btn, false);
        toast(err.message, 'error');
      }
    });
  });

  app.querySelectorAll('[data-cp-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cpanelMail.rowAction = null;
      renderDashboard();
    });
  });

  app.querySelectorAll('[data-cp-form="use-smtp"]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.dataset.email;
      const password = String(new FormData(form).get('password') || '');
      const submitBtn = form.querySelector('button[type="submit"]');
      setBtnLoading(submitBtn, true, 'Conectando…');
      try {
        await api('/api/admin/cpanel/mail/use-smtp', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        state.cpanelMail.rowAction = null;
        state.dnsBundle = null;
        await refreshOverview();
        loadDns({ silent: true });
        toast(`${email} ahora es el motor SMTP/IMAP activo`);
        renderDashboard();
      } catch (err) {
        setBtnLoading(submitBtn, false);
        const extra = err.data?.verify?.message ? ` (${err.data.verify.message})` : '';
        toast(err.message + extra, 'error');
      }
    });
  });

  app.querySelectorAll('[data-cp-form="password"]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.dataset.email;
      const password = String(new FormData(form).get('password') || '');
      const submitBtn = form.querySelector('button[type="submit"]');
      setBtnLoading(submitBtn, true, 'Guardando…');
      try {
        const res = await api('/api/admin/cpanel/mail/password', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        state.cpanelMail.rowAction = null;
        toast(res.syncedSmtp
          ? 'Contraseña actualizada en cPanel y sincronizada con el motor SMTP'
          : `Contraseña actualizada para ${email}`);
        renderDashboard();
      } catch (err) {
        setBtnLoading(submitBtn, false);
        toast(err.message, 'error');
      }
    });
  });

  app.querySelectorAll('[data-cp-confirm-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.cpConfirmDelete;
      setBtnLoading(btn, true, 'Eliminando…');
      try {
        await api('/api/admin/cpanel/mail/delete', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        state.cpanelMail.rowAction = null;
        toast(`Buzón ${email} eliminado de cPanel`);
        await loadCpanelMail();
      } catch (err) {
        toast(err.message, 'error');
        renderDashboard();
      }
    });
  });

  app.querySelector('[data-action="cp-enable-dkim"]')?.addEventListener('click', async (e) => {
    const domain = document.getElementById('cp-dkim-domain')?.value || state.overview?.settings?.domain;
    setBtnLoading(e.currentTarget, true, 'Activando DKIM…');
    try {
      const res = await api('/api/admin/cpanel/mail/enable-dkim', {
        method: 'POST',
        body: JSON.stringify({ domain }),
      });
      state.cpanelMail.dkimResult = { ok: true, message: res.message };
      toast(res.message);
      renderDashboard();
    } catch (err) {
      state.cpanelMail.dkimResult = { ok: false, message: err.message };
      toast(err.message, 'error');
      renderDashboard();
    }
  });

  // Reload Logs
  app.querySelector('[data-action="reload-logs"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Actualizando…');
    await loadLogs();
    renderDashboard();
  });

  // Logs filter & search
  app.querySelectorAll('[data-log-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.logsFilter = btn.dataset.logFilter;
      renderDashboard();
    });
  });

  const logsSearch = document.getElementById('logs-search');
  logsSearch?.addEventListener('input', () => {
    state.logsQuery = logsSearch.value;
    const container = document.getElementById('logs-table-container');
    if (container) {
      const allLogs = state.logs || [];
      const q = state.logsQuery.trim().toLowerCase();
      const filtered = allLogs.filter((l) => {
        if (state.logsFilter === 'sent' && l.status !== 'sent') return false;
        if (state.logsFilter === 'error' && l.status === 'sent') return false;
        if (q) {
          const hay = `${l.to_email || ''} ${l.subject || ''} ${l.error || ''} ${l.message_id || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      container.innerHTML = renderLogsTable(filtered, allLogs.length);
    }
  });

  // Test Mail Form
  const testForm = document.getElementById('test-form');
  testForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(testForm);
    const to = String(fd.get('to') || '').trim();
    const from = String(fd.get('from') || '').trim();
    const parseEmails = (raw) =>
      String(raw || '')
        .split(/[,;\s]+/)
        .map((x) => x.trim())
        .filter(Boolean);
    const ccList = parseEmails(fd.get('cc'));
    const bccList = parseEmails(fd.get('bcc'));
    const fileInput = document.getElementById('test-attachments');
    const files = Array.from(fileInput?.files || []);

    if (files.length > 5) {
      toast('Puedes adjuntar máximo 5 archivos en el correo de prueba', 'error');
      return;
    }

    const btn = document.getElementById('test-submit');
    setBtnLoading(btn, true, files.length ? 'Adjuntando y enviando…' : 'Enviando…');
    try {
      const attachments = await Promise.all(
        files.map(
          (file) =>
            new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                resolve({
                  filename: file.name,
                  content: String(reader.result || ''),
                  encoding: 'base64',
                  contentType: file.type || undefined,
                });
              };
              reader.onerror = () => reject(new Error(`No se pudo leer el archivo ${file.name}`));
              reader.readAsDataURL(file);
            })
        )
      );

      const res = await api('/api/mail/test', {
        method: 'POST',
        body: JSON.stringify({
          to,
          ...(from ? { from } : {}),
          ...(ccList.length ? { cc: ccList } : {}),
          ...(bccList.length ? { bcc: bccList } : {}),
          ...(attachments.length ? { attachments } : {}),
        }),
      });
      const extras = [];
      if (ccList.length) extras.push(`CC: ${ccList.join(', ')}`);
      if (bccList.length) extras.push(`BCC: ${bccList.length}`);
      if (attachments.length) extras.push(`${attachments.length} adjunto(s)`);
      state.testResult = {
        ok: true,
        message: `Correo de prueba enviado a ${to}${extras.length ? ` (${extras.join(' · ')})` : ''}.`,
        messageId: res.messageId || null,
      };
      toast('Correo de prueba enviado');
      renderDashboard();
    } catch (err) {
      state.testResult = {
        ok: false,
        message: err.message || 'Error al enviar correo de prueba',
      };
      toast(err.message, 'error');
      renderDashboard();
    }
  });

  app.querySelector('[data-action="toggle-add-provider"]')?.addEventListener('click', () => {
    state.addingProvider = !state.addingProvider;
    renderDashboard();
  });

  // Switch active provider mode (persisted — only one mode active at a time)
  app.querySelectorAll('[data-settings-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextMode = btn.dataset.settingsMode;
      if (nextMode === activeProvider()) {
        state.addingProvider = false;
        renderDashboard();
        return;
      }
      try {
        const res = await api('/api/admin/mode', {
          method: 'POST',
          body: JSON.stringify({ provider: nextMode }),
        });
        state.settingsMode = nextMode;
        state.settingsVerify = null;
        state.addingProvider = false;
        if (state.overview) {
          state.overview.provider = nextMode;
          if (res.configuredProviders) state.overview.configuredProviders = res.configuredProviders;
          if (state.overview.settings) state.overview.settings.provider = nextMode;
        }
        toast(`Proveedor activo: ${providerMeta(nextMode).label}`);
        renderDashboard();
        if (nextMode !== 'cpanel' && !state.dnsBundle) {
          loadDns({ silent: true }).then(() => renderDashboard());
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Save separated Dashboard & API URLs
  document.getElementById('urls-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = document.getElementById('urls-submit');
    setBtnLoading(btn, true, 'Guardando…');
    try {
      await api('/api/admin/urls', {
        method: 'POST',
        body: JSON.stringify({
          dashboardUrl: String(fd.get('dashboardUrl') || '').trim(),
          apiUrl: String(fd.get('apiUrl') || '').trim(),
        }),
      });
      await refreshOverview();
      toast('URLs de Dashboard y API actualizadas');
      renderDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  // Webhook Settings & Test
  app.querySelector('[data-action="wh-reveal-secret"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Mostrando…');
    try {
      const res = await api('/api/admin/webhook/reveal-secret', { method: 'POST', body: '{}' });
      state.webhookSecretRevealed = res.secret || '';
      renderDashboard();
    } catch (err) {
      setBtnLoading(e.currentTarget, false);
      toast(err.message, 'error');
    }
  });

  app.querySelector('[data-action="wh-hide-secret"]')?.addEventListener('click', () => {
    state.webhookSecretRevealed = '';
    renderDashboard();
  });

  app.querySelector('[data-action="wh-copy-secret"]')?.addEventListener('click', () => {
    if (state.webhookSecretRevealed) {
      copyText(state.webhookSecretRevealed, 'Secreto HMAC copiado');
    }
  });

  document.getElementById('webhook-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const url = String(fd.get('url') || '').trim();
    const secret = String(fd.get('secret') || '').trim();
    const enabled = Boolean(document.getElementById('wh-enabled')?.checked);
    const events = [];
    if (form.querySelector('input[name="ev_alias"]')?.checked) events.push('alias.received');
    if (form.querySelector('input[name="ev_fwd"]')?.checked) events.push('mailbox.forwarded');
    if (form.querySelector('input[name="ev_col"]')?.checked) events.push('collector.received');

    const btn = document.getElementById('webhook-save-btn');
    setBtnLoading(btn, true, 'Guardando…');
    try {
      const res = await api('/api/admin/webhook', {
        method: 'POST',
        body: JSON.stringify({
          url,
          enabled,
          ...(secret ? { secret } : {}),
          events,
        }),
      });
      if (state.overview) state.overview.webhook = res.webhook;
      state.webhookSecretRevealed = '';
      toast('Configuración de Webhook guardada');
      renderDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  document.getElementById('webhook-test-btn')?.addEventListener('click', async (e) => {
    const url = String(document.getElementById('wh-url')?.value || '').trim();
    const btn = e.currentTarget;
    setBtnLoading(btn, true, 'Enviando prueba…');
    try {
      const res = await api('/api/admin/webhook/test', {
        method: 'POST',
        body: JSON.stringify({ url }),
      });
      state.webhookTestResult = {
        ok: Boolean(res.ok),
        status: res.status,
        message: res.ok
          ? `El servidor destino respondió correctamente (${res.status}).`
          : `El servidor destino devolvió estado ${res.status}: ${res.responsePreview || 'sin cuerpo'}`,
      };
      toast(res.ok ? 'Webhook de prueba recibido (2xx)' : `Respuesta HTTP ${res.status}`, res.ok ? 'info' : 'error');
      renderDashboard();
    } catch (err) {
      state.webhookTestResult = { ok: false, status: 0, message: err.message };
      toast(err.message, 'error');
      renderDashboard();
    }
  });

  // Admin Account Credentials Update
  document.getElementById('admin-account-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const email = String(fd.get('email') || '').trim();
    const currentPassword = String(fd.get('currentPassword') || '');
    const newPassword = String(fd.get('newPassword') || '');
    const btn = document.getElementById('admin-account-submit');
    setBtnLoading(btn, true, 'Actualizando…');
    try {
      const res = await api('/api/admin/account', {
        method: 'POST',
        body: JSON.stringify({ email, currentPassword, newPassword }),
      });
      if (res.token) {
        state.token = res.token;
        localStorage.setItem('admin_token', res.token);
      }
      state.admin = res.admin;
      if (state.overview) state.overview.admin = res.admin;
      toast('Credenciales del administrador actualizadas');
      renderDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  // Factory Reset (Danger Zone -> Wipe & Return to Setup Wizard)
  const requestResetChallenge = async (btn) => {
    if (btn) setBtnLoading(btn, true, 'Generando código…');
    try {
      const res = await api('/api/admin/factory-reset/challenge', { method: 'POST', body: '{}' });
      state.factoryReset = {
        open: true,
        code: res.code,
        typedCode: '',
        typedPhrase: '',
        wipeLocalMailServer: true,
      };
      renderDashboard();
      document.getElementById('fr-code-input')?.focus();
    } catch (err) {
      if (btn) setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  };

  app.querySelector('[data-action="open-factory-reset"]')?.addEventListener('click', (e) => {
    requestResetChallenge(e.currentTarget);
  });

  app.querySelector('[data-action="regen-reset-code"]')?.addEventListener('click', (e) => {
    requestResetChallenge(e.currentTarget);
  });

  app.querySelector('[data-action="cancel-factory-reset"]')?.addEventListener('click', () => {
    state.factoryReset = { open: false, code: '', typedCode: '', typedPhrase: '', wipeLocalMailServer: true };
    renderDashboard();
  });

  app.querySelector('[data-action="reset-go-backup"]')?.addEventListener('click', async () => {
    state.factoryReset.open = false;
    state.dashTab = 'mailboxes';
    state.hub.subTab = 'backup';
    renderDashboard();
    await loadMailboxesHub();
  });

  const syncResetSubmitBtn = () => {
    const fr = state.factoryReset;
    const ok =
      fr.code &&
      fr.typedCode.trim().toUpperCase() === fr.code.toUpperCase() &&
      fr.typedPhrase.trim().toUpperCase() === 'BORRAR TODO';
    const submitBtn = document.getElementById('fr-confirm-submit');
    if (submitBtn) submitBtn.disabled = !ok;
  };

  document.getElementById('fr-code-input')?.addEventListener('input', (e) => {
    state.factoryReset.typedCode = e.target.value;
    syncResetSubmitBtn();
  });

  document.getElementById('fr-phrase-input')?.addEventListener('input', (e) => {
    state.factoryReset.typedPhrase = e.target.value;
    syncResetSubmitBtn();
  });

  document.getElementById('fr-wipe-mail')?.addEventListener('change', (e) => {
    state.factoryReset.wipeLocalMailServer = e.target.checked;
  });

  document.getElementById('factory-reset-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const code = String(fd.get('code') || '').trim();
    const phrase = String(fd.get('phrase') || '').trim();
    const currentPassword = String(fd.get('currentPassword') || '');
    const wipeLocalMailServer = Boolean(state.factoryReset.wipeLocalMailServer);
    const btn = document.getElementById('fr-confirm-submit');
    setBtnLoading(btn, true, 'Restableciendo todo…');
    try {
      await api('/api/admin/factory-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({ code, phrase, currentPassword, wipeLocalMailServer }),
      });
      localStorage.removeItem('admin_token');
      localStorage.removeItem('api_key_once');
      state.token = '';
      state.admin = null;
      state.overview = null;
      state.apiKeyOnce = '';
      state.revealedKeys = {};
      state.setupComplete = false;
      state.factoryReset = { open: false, code: '', typedCode: '', typedPhrase: '', wipeLocalMailServer: true };
      state.wizard.step = 1;
      toast('Sistema restablecido de fábrica. Iniciando asistente de configuración…');
      await boot();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  // Live autofill when typing cPanel email in Settings
  const setUserInput = document.getElementById('set-user');
  if (setUserInput && activeProvider() === 'cpanel') {
    setUserInput.addEventListener('input', () => {
      const info = deriveCpanelFromEmail(setUserInput.value);
      if (!info) return;
      const hostEl = document.getElementById('set-host');
      const fromEl = document.getElementById('set-from-email');
      if (hostEl && (!hostEl.value || hostEl.value === 'mail' || hostEl.value.startsWith('mail.'))) {
        hostEl.value = info.host;
      }
      if (fromEl) fromEl.value = setUserInput.value.trim().toLowerCase();
    });
  }

  // Test SMTP connection from Settings
  document.getElementById('settings-verify-btn')?.addEventListener('click', async (e) => {
    const form = document.getElementById('settings-form');
    if (!form) return;
    const fd = new FormData(form);
    const btn = e.currentTarget;
    setBtnLoading(btn, true, 'Probando…');
    try {
      const payload = {
        smtpHost: String(fd.get('smtpHost') || '').trim(),
        smtpPort: Number(fd.get('smtpPort') || 587),
        smtpSecure: Boolean(document.getElementById('set-secure')?.checked),
        smtpUser: String(fd.get('smtpUser') || '').trim(),
        domain: cleanDomain(String(fd.get('fromEmail') || '').split('@').pop() || ''),
      };
      const pass = String(fd.get('smtpPass') || '');
      if (pass) payload.smtpPass = pass;

      const res = await api('/api/admin/verify-smtp', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      state.settingsVerify = { ok: true, message: res.message || 'Conexión SMTP verificada.' };
      toast('Conexión SMTP verificada');
      renderDashboard();
    } catch (err) {
      state.settingsVerify = { ok: false, message: err.data?.message || err.message };
      toast(state.settingsVerify.message, 'error');
      renderDashboard();
    }
  });

  // SMTP Settings Form
  const settingsForm = document.getElementById('settings-form');
  settingsForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(settingsForm);
    const btn = document.getElementById('settings-submit');
    setBtnLoading(btn, true, 'Guardando…');
    try {
      const fromEmail = String(fd.get('fromEmail') || '').trim();
      const mode = activeProvider();
      const payload = {
        provider: mode,
        smtpHost: String(fd.get('smtpHost') || '').trim(),
        smtpPort: Number(fd.get('smtpPort') || 587),
        smtpSecure: Boolean(document.getElementById('set-secure')?.checked),
        smtpUser: String(fd.get('smtpUser') || '').trim(),
        fromEmail: fromEmail || undefined,
        fromName: String(fd.get('fromName') || '').trim(),
        skipVerify: Boolean(document.getElementById('set-skip-verify')?.checked),
      };
      const pass = String(fd.get('smtpPass') || '');
      if (pass) payload.smtpPass = pass;

      await api('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      state.settingsVerify = null;
      state.dnsBundle = null;
      await refreshOverview();
      if (activeProvider() !== 'cpanel') {
        loadDns({ silent: true }).then(() => renderDashboard());
      }
      toast('Configuración SMTP actualizada');
      renderDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      const extra = err.data?.verify?.message ? ` (${err.data.verify.message})` : '';
      toast(err.message + extra, 'error');
    }
  });

  bindDomainsManager();
  bindMailboxesHub();
}

function bindDomainsManager() {
  // Custom Sidebar Environment Popover Switcher
  app.querySelector('[data-action="toggle-env-menu"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.envMenuOpen = !state.envMenuOpen;
    renderDashboard();
  });

  app.querySelectorAll('[data-pick-env]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const nextDom = btn.dataset.pickEnv;
      state.envMenuOpen = false;
      if (!nextDom || nextDom === state.overview?.settings?.domain) {
        renderDashboard();
        return;
      }
      await switchWorkspaceDomain(nextDom);
    });
  });

  if (state.envMenuOpen) {
    const closeEnvMenu = (ev) => {
      if (ev.target?.closest?.('.env-dropdown')) return;
      state.envMenuOpen = false;
      document.removeEventListener('click', closeEnvMenu);
      renderDashboard();
    };
    setTimeout(() => document.addEventListener('click', closeEnvMenu), 0);
  }

  // Mobile Header Environment Switcher
  app.querySelectorAll('[data-env-switcher]').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      const nextDom = e.target.value;
      if (!nextDom) return;
      sel.disabled = true;
      await switchWorkspaceDomain(nextDom);
    });
  });

  if (state.dashTab !== 'settings') return;

  app.querySelectorAll('[data-action="toggle-add-domain"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.domainsUi.showAddForm = !state.domainsUi.showAddForm;
      state.domainsUi.prefillDomain = '';
      renderDashboard();
      if (state.domainsUi.showAddForm) {
        document.getElementById('dom-new-name')?.focus();
      }
    });
  });

  app.querySelectorAll('[data-pick-discovered]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.domainsUi.prefillDomain = btn.dataset.pickDiscovered || '';
      state.domainsUi.showAddForm = true;
      renderDashboard();
      document.getElementById('dom-new-local')?.focus();
    });
  });

  document.getElementById('add-domain-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type="submit"]');
    const fd = new FormData(form);
    const payload = {
      domain: String(fd.get('domain') || '').trim(),
      fromLocalPart: String(fd.get('fromLocalPart') || 'noreply').trim(),
      fromName: String(fd.get('fromName') || 'Dispatch').trim(),
      password: String(fd.get('password') || '').trim(),
      activate: Boolean(document.getElementById('dom-new-activate')?.checked),
    };

    setBtnLoading(btn, true, 'Configurando…');
    try {
      const res = await api('/api/domains', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      state.domainsUi.items = res.domains || [];
      state.domainsUi.discovered = res.discoveredDomains || [];
      state.domainsUi.loaded = true;
      state.domainsUi.showAddForm = false;
      state.domainsUi.prefillDomain = '';
      await refreshOverview();
      if (payload.activate) {
        state.dnsBundle = null;
        await loadDns({ silent: true });
        if (state.hub.loaded) await loadMailboxesHub();
      }
      toast(`Dominio ${res.domain} agregado${res.dkimGenerated ? ' con clave DKIM generada' : ''}`);
      renderDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  app.querySelectorAll('[data-activate-domain]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const dom = btn.dataset.activateDomain;
      setBtnLoading(btn, true, 'Activando…');
      await switchWorkspaceDomain(dom, btn);
    });
  });

  app.querySelectorAll('[data-ask-del-domain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.domainsUi.confirmDelete = btn.dataset.askDelDomain;
      renderDashboard();
    });
  });

  app.querySelector('[data-cancel-del-domain]')?.addEventListener('click', () => {
    state.domainsUi.confirmDelete = null;
    renderDashboard();
  });

  app.querySelector('[data-confirm-del-domain]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const dom = btn.dataset.confirmDelDomain;
    setBtnLoading(btn, true, 'Borrando todo…');
    try {
      const res = await api(`/api/domains/${encodeURIComponent(dom)}`, { method: 'DELETE' });
      state.domainsUi.confirmDelete = null;
      state.domainsUi.items = res.domains || [];
      state.domainsUi.discovered = res.discoveredDomains || [];
      state.domainsUi.loaded = true;
      state.dnsBundle = null;
      await refreshOverview();
      if (state.overview?.settings?.domain) {
        await loadDns({ silent: true });
      }
      if (state.hub.loaded) {
        await loadMailboxesHub();
      }
      toast(`Dominio ${dom} eliminado (${res.mailboxesDeleted} buzones y ${res.aliasesDeleted} máscaras borradas)`);
      renderDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });
}

function bindMailboxesHub() {
  if (state.dashTab !== 'mailboxes' && state.dashTab !== 'inbox') return;

  // Sub-tabs (Lista de correos)
  app.querySelectorAll('[data-hub-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.hub.subTab = btn.dataset.hubTab === 'inbox' ? 'accounts' : btn.dataset.hubTab;
      state.hub.rowAction = null;
      renderDashboard();
    });
  });

  // Unified inbox filters
  app.querySelectorAll('[data-inbox-kind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.inboxKind || 'all';
      state.hub.inboxKindFilter = next;
      const addr = state.hub.inboxAddressFilter || '';
      const opts = inboxAddressOptions(state.hub);
      if (addr && !opts.some((o) => o.value === addr)) {
        state.hub.inboxAddressFilter = '';
      }
      state.hub.inboxFilterAlias = next === 'mask' ? state.hub.inboxAddressFilter : '';
      renderDashboard();
    });
  });

  document.getElementById('hub-inbox-address')?.addEventListener('change', (e) => {
    state.hub.inboxAddressFilter = e.target.value || '';
    state.hub.inboxFilterAlias = state.hub.inboxKindFilter === 'mask' ? state.hub.inboxAddressFilter : '';
    renderDashboard();
  });

  app.querySelector('[data-action="hub-refresh-inbox"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Actualizando…');
    try {
      const res = await api('/api/mailboxes/sync', { method: 'POST', body: '{}' });
      state.hub.imap = res.imap;
      await refreshUnifiedInbox();
      toast(res.processed ? `${res.processed} correo(s) nuevo(s) procesado(s)` : 'Bandeja actualizada');
    } catch (err) {
      toast(err.message, 'error');
      await refreshUnifiedInbox();
    }
  });

  const parseUnifiedKey = (key) => {
    const mask = String(key || '').match(/^mask:(\d+)$/);
    if (mask) return { kind: 'mask', id: Number(mask[1]) };
    const real = String(key || '').match(/^real:(.+):(\d+)$/);
    if (real) return { kind: 'real', email: real[1], uid: Number(real[2]) };
    return null;
  };

  app.querySelectorAll('[data-action="toggle-reply"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.hub.replyComposerOpen = !state.hub.replyComposerOpen;
      renderDashboard();
      if (state.hub.replyComposerOpen) {
        requestAnimationFrame(() => {
          document.querySelector('.reply-composer textarea')?.focus();
        });
      }
    });
  });

  app.querySelectorAll('[data-hub-open-unified]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.hubOpenUnified || '';
      const parsed = parseUnifiedKey(key);
      if (!parsed) return;
      state.hub.selectedUnifiedKey = key;
      state.hub.replyComposerOpen = false;
      try {
        if (parsed.kind === 'mask') {
          state.hub.selectedMsgId = parsed.id;
          state.hub.realSelectedUid = null;
          state.hub.realSelectedMsg = null;
          const data = await api(`/api/mailboxes/messages/${parsed.id}`);
          state.hub.selectedMsg = data.message;
          const item = state.hub.messages.find((m) => m.id === parsed.id);
          if (item) item.read = true;
        } else {
          state.hub.selectedMsgId = null;
          state.hub.selectedMsg = null;
          state.hub.realSelectedUid = parsed.uid;
          state.hub.inboxSource = parsed.email;
          const data = await api(`/api/mailboxes/${encodeURIComponent(parsed.email)}/messages/${parsed.uid}`);
          state.hub.realSelectedMsg = data.message;
          const row = (state.hub.realInboxes[parsed.email] || []).find((m) => m.uid === parsed.uid);
          if (row) row.seen = true;
        }
        renderDashboard();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  app.querySelectorAll('[data-hub-del-unified]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const key = btn.dataset.hubDelUnified || '';
      const parsed = parseUnifiedKey(key);
      if (!parsed) return;
      const ok = await confirmDialog({
        title: 'Borrar correo',
        message: '¿Borrar este correo de la bandeja? Esta acción no se puede deshacer.',
        confirmLabel: 'Sí, borrar',
        cancelLabel: 'Cancelar',
        danger: true,
      });
      if (!ok) return;
      try {
        if (parsed.kind === 'mask') {
          await api(`/api/mailboxes/messages/${parsed.id}`, { method: 'DELETE' });
          if (state.hub.selectedUnifiedKey === key) {
            state.hub.selectedUnifiedKey = null;
            state.hub.selectedMsgId = null;
            state.hub.selectedMsg = null;
          }
          toast('Correo borrado');
          await loadInboxMessages();
        } else {
          await api(`/api/mailboxes/${encodeURIComponent(parsed.email)}/messages/${parsed.uid}`, { method: 'DELETE' });
          if (state.hub.selectedUnifiedKey === key) {
            state.hub.selectedUnifiedKey = null;
            state.hub.realSelectedUid = null;
            state.hub.realSelectedMsg = null;
          }
          state.hub.realInboxes[parsed.email] = (state.hub.realInboxes[parsed.email] || []).filter((m) => m.uid !== parsed.uid);
          toast('Correo borrado');
          renderDashboard();
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Create masked alias
  document.getElementById('hub-alias-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = document.getElementById('hub-alias-submit');
    setBtnLoading(btn, true, 'Creando máscara…');
    try {
      const payload = {
        email: String(fd.get('email') || '').trim(),
        domain: String(fd.get('domain') || '').trim(),
        forwardTo: String(fd.get('forwardTo') || '').trim(),
        label: String(fd.get('label') || '').trim(),
        tagSubject: Boolean(document.getElementById('al-tag-subject')?.checked),
        reverseAlias: Boolean(document.getElementById('al-reverse')?.checked),
      };

      const res = await api('/api/mailboxes/aliases', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      toast(`Máscara ${res.alias.email} creada`);
      await loadMailboxesHub();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  // Refresh hub
  app.querySelector('[data-action="hub-refresh"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Actualizando…');
    await loadMailboxesHub();
    toast('Lista actualizada');
  });

  // Toggle alias active/paused
  app.querySelectorAll('[data-hub-alias-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.hubAliasToggle;
      const nextActive = btn.dataset.nextActive === '1';
      setBtnLoading(btn, true, '…');
      try {
        await api(`/api/mailboxes/aliases/${encodeURIComponent(email)}`, {
          method: 'PATCH',
          body: JSON.stringify({ active: nextActive }),
        });
        toast(nextActive ? `Máscara ${email} activada` : `Máscara ${email} pausada`);
        await loadMailboxesHub();
      } catch (err) {
        toast(err.message, 'error');
        renderDashboard();
      }
    });
  });

  // Inline row open/cancel
  app.querySelectorAll('[data-hub-row]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.hubRow;
      const email = btn.dataset.email;
      state.hub.rowAction =
        state.hub.rowAction?.kind === kind && state.hub.rowAction?.email === email
          ? null
          : { kind, email };
      renderDashboard();
    });
  });
  app.querySelectorAll('[data-hub-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.hub.rowAction = null;
      renderDashboard();
    });
  });

  // Delete alias confirm
  app.querySelectorAll('[data-hub-alias-del-confirm]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.hubAliasDelConfirm;
      setBtnLoading(btn, true, 'Eliminando…');
      try {
        await api(`/api/mailboxes/aliases/${encodeURIComponent(email)}`, { method: 'DELETE' });
        state.hub.rowAction = null;
        toast(`Máscara ${email} eliminada`);
        await loadMailboxesHub();
      } catch (err) {
        toast(err.message, 'error');
        renderDashboard();
      }
    });
  });

  // Inbox source switcher (collector vs real mailbox)
  document.getElementById('hub-inbox-source')?.addEventListener('change', async (e) => {
    const val = e.target.value || 'collector';
    state.hub.inboxSource = val;
    state.hub.realSelectedUid = null;
    state.hub.realSelectedMsg = null;
    if (val === 'collector') {
      renderDashboard();
      await loadInboxMessages();
    } else {
      await loadRealMailboxInbox(val);
    }
  });

  app.querySelector('[data-action="hub-reload-real-inbox"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Cargando…');
    await loadRealMailboxInbox(state.hub.inboxSource);
  });

  app.querySelectorAll('[data-open-mb-inbox]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const em = btn.dataset.openMbInbox;
      state.dashTab = 'inbox';
      state.hub.inboxKindFilter = 'real';
      state.hub.inboxAddressFilter = em;
      state.hub.inboxSource = em;
      state.hub.selectedUnifiedKey = null;
      state.hub.realSelectedUid = null;
      state.hub.realSelectedMsg = null;
      state.hub.selectedMsgId = null;
      state.hub.selectedMsg = null;
      if (!state.hub.loaded) state.hub.loading = true;
      renderDashboard();
      await loadMailboxesHub({ withUnifiedInbox: true });
    });
  });

  app.querySelectorAll('[data-hub-open-real-msg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const uid = Number(btn.dataset.hubOpenRealMsg);
      const em = state.hub.inboxSource;
      state.hub.realSelectedUid = uid;
      try {
        const data = await api(`/api/mailboxes/${encodeURIComponent(em)}/messages/${uid}`);
        state.hub.realSelectedMsg = data.message;
        const row = state.hub.realInboxMessages.find((m) => m.uid === uid);
        if (row) row.seen = true;
        renderDashboard();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  document.getElementById('hub-real-reply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const em = e.target.dataset.email;
    const uid = Number(e.target.dataset.uid);
    const text = String(new FormData(e.target).get('text') || '').trim();
    if (!text) return;
    const btn = document.getElementById('hub-real-reply-submit');
    setBtnLoading(btn, true, 'Enviando…');
    try {
      const res = await api(`/api/mailboxes/${encodeURIComponent(em)}/messages/${uid}/reply`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      state.hub.replyComposerOpen = false;
      toast(`Respuesta enviada desde ${em} a ${res.to}`);
      renderDashboard();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  // Inbox filter & sync
  document.getElementById('hub-inbox-filter')?.addEventListener('change', (e) => {
    state.hub.inboxFilterAlias = e.target.value;
    renderDashboard();
  });

  app.querySelector('[data-action="hub-sync-imap"]')?.addEventListener('click', async (e) => {
    setBtnLoading(e.currentTarget, true, 'Sincronizando…');
    try {
      const res = await api('/api/mailboxes/sync', { method: 'POST', body: '{}' });
      state.hub.imap = res.imap;
      await loadInboxMessages();
      toast(res.processed ? `${res.processed} correo(s) nuevo(s) procesado(s)` : 'Bandeja sincronizada (sin nuevos)');
    } catch (err) {
      toast(err.message, 'error');
      await loadInboxMessages();
    }
  });

  // Open inbox message detail
  app.querySelectorAll('[data-hub-open-msg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = Number(btn.dataset.hubOpenMsg);
      state.hub.selectedMsgId = id;
      try {
        const data = await api(`/api/mailboxes/messages/${id}`);
        state.hub.selectedMsg = data.message;
        const item = state.hub.messages.find((m) => m.id === id);
        if (item) item.read = true;
        renderDashboard();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Delete inbox message (máscaras / colector)
  app.querySelectorAll('[data-hub-del-msg]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = Number(btn.dataset.hubDelMsg);
      if (!id) return;
      const ok = await confirmDialog({
        title: 'Borrar correo',
        message: '¿Borrar este correo de la bandeja? Esta acción no se puede deshacer.',
        confirmLabel: 'Sí, borrar',
        cancelLabel: 'Cancelar',
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/api/mailboxes/messages/${id}`, { method: 'DELETE' });
        if (state.hub.selectedMsgId === id) {
          state.hub.selectedMsgId = null;
          state.hub.selectedMsg = null;
        }
        toast('Correo borrado');
        await loadInboxMessages();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Delete real mailbox IMAP message
  app.querySelectorAll('[data-hub-del-real-msg]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const uid = Number(btn.dataset.hubDelRealMsg);
      const email = btn.dataset.email || state.hub.inboxSource;
      if (!uid || !email) return;
      const ok = await confirmDialog({
        title: 'Borrar correo',
        message: '¿Borrar este correo del buzón? Esta acción no se puede deshacer.',
        confirmLabel: 'Sí, borrar',
        cancelLabel: 'Cancelar',
        danger: true,
      });
      if (!ok) return;
      try {
        await api(`/api/mailboxes/${encodeURIComponent(email)}/messages/${uid}`, { method: 'DELETE' });
        if (state.hub.realSelectedUid === uid) {
          state.hub.realSelectedUid = null;
          state.hub.realSelectedMsg = null;
        }
        state.hub.realInboxMessages = (state.hub.realInboxMessages || []).filter((m) => m.uid !== uid);
        toast('Correo borrado');
        renderDashboard();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });

  // Reply as original masked email
  document.getElementById('hub-reply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = e.target.dataset.msgId;
    const text = String(new FormData(e.target).get('text') || '').trim();
    if (!text) return;
    const btn = document.getElementById('hub-reply-submit');
    setBtnLoading(btn, true, 'Enviando respuesta…');
    try {
      const res = await api(`/api/mailboxes/messages/${id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      state.hub.selectedMsg = res.message;
      state.hub.replyComposerOpen = false;
      toast(`Respuesta enviada como ${res.message.alias_email}`);
      await loadInboxMessages();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  // Real mailbox create, generate password, change password, delete
  app.querySelector('[data-action="hub-gen-pw"]')?.addEventListener('click', () => {
    const input = document.getElementById('mb-new-pass');
    if (!input) return;
    const pw = generateStrongPassword(16);
    input.value = pw;
    input.type = 'text';
    copyToClipboard(pw, null, 'Contraseña segura generada y copiada');
  });

  document.getElementById('hub-mb-create-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = document.getElementById('hub-mb-submit');
    setBtnLoading(btn, true, 'Creando buzón…');
    try {
      const res = await api('/api/mailboxes', {
        method: 'POST',
        body: JSON.stringify({
          email: String(fd.get('email') || '').trim(),
          domain: String(fd.get('domain') || '').trim(),
          password: String(fd.get('password') || ''),
          quota: Number(fd.get('quota') || 500),
          useAsSmtp: Boolean(document.getElementById('mb-use-smtp')?.checked),
          fromName: String(fd.get('fromName') || '').trim(),
          forwardTo: String(fd.get('forwardTo') || '').trim(),
          reverseAlias: Boolean(document.getElementById('mb-reverse-alias')?.checked),
        }),
      });
      toast(res.smtpActivated ? `Buzón ${res.email} creado y activado como SMTP` : `Buzón ${res.email} creado`);
      if (res.smtpActivated) await refreshOverview();
      await loadMailboxesHub();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  app.querySelectorAll('[data-hub-mb-fwd-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.dataset.hubMbFwdForm;
      const fd = new FormData(form);
      const forwardTo = String(fd.get('forwardTo') || '').trim();
      const reverseAlias = Boolean(form.querySelector('input[name="reverseAlias"]')?.checked);
      const tagSubject = Boolean(form.querySelector('input[name="tagSubject"]')?.checked);
      const btn = form.querySelector('button[type="submit"]');
      setBtnLoading(btn, true, 'Guardando…');
      try {
        await api(`/api/mailboxes/${encodeURIComponent(email)}/forwarding`, {
          method: 'PATCH',
          body: JSON.stringify({
            forwardTo,
            active: Boolean(forwardTo),
            reverseAlias,
            tagSubject,
          }),
        });
        state.hub.rowAction = null;
        toast(forwardTo ? `Forwarding activado: ${email} → ${forwardTo}` : `Forwarding desactivado para ${email}`);
        await loadMailboxesHub();
      } catch (err) {
        setBtnLoading(btn, false);
        toast(err.message, 'error');
      }
    });
  });

  app.querySelectorAll('[data-hub-mb-fwd-off]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.hubMbFwdOff;
      setBtnLoading(btn, true, 'Desactivando…');
      try {
        await api(`/api/mailboxes/${encodeURIComponent(email)}/forwarding`, {
          method: 'PATCH',
          body: JSON.stringify({ active: false }),
        });
        state.hub.rowAction = null;
        toast(`Forwarding desactivado para ${email}`);
        await loadMailboxesHub();
      } catch (err) {
        setBtnLoading(btn, false);
        toast(err.message, 'error');
      }
    });
  });

  // Quick 1-click switch for Forwarding ON/OFF per mailbox row
  app.querySelectorAll('[data-mb-toggle-fwd]').forEach((chk) => {
    chk.addEventListener('change', async () => {
      const email = chk.dataset.mbToggleFwd;
      const hasDest = chk.dataset.hasDest === '1';
      const nextActive = chk.checked;
      if (nextActive && !hasDest) {
        chk.checked = false;
        state.hub.rowAction = { kind: 'mb-fwd', email };
        renderDashboard();
        toast(`Escribe el correo destino para activar Forwarding en ${email}`);
        return;
      }
      chk.disabled = true;
      try {
        await api(`/api/mailboxes/${encodeURIComponent(email)}/forwarding`, {
          method: 'PATCH',
          body: JSON.stringify({ active: nextActive }),
        });
        toast(nextActive ? `Forwarding activado para ${email}` : `Forwarding desactivado para ${email}`);
        await loadMailboxesHub();
      } catch (err) {
        chk.disabled = false;
        chk.checked = !nextActive;
        toast(err.message, 'error');
      }
    });
  });

  // Quick 1-click toggles for Reverse Alias & Tag Subject per mailbox row
  app.querySelectorAll('[data-mb-toggle-opt]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const field = btn.dataset.mbToggleOpt; // reverseAlias | tagSubject
      const email = btn.dataset.email;
      const nextVal = btn.dataset.next === '1';
      btn.disabled = true;
      try {
        await api(`/api/mailboxes/${encodeURIComponent(email)}/forwarding`, {
          method: 'PATCH',
          body: JSON.stringify({ [field]: nextVal }),
        });
        const lbl = field === 'reverseAlias' ? 'Reverse Alias' : 'Etiquetar asunto';
        toast(`${lbl} ${nextVal ? 'activado' : 'desactivado'} en ${email}`);
        await loadMailboxesHub();
      } catch (err) {
        btn.disabled = false;
        toast(err.message, 'error');
      }
    });
  });

  // Mailbox selection checkboxes (for bulk forwarding)
  document.getElementById('hub-mb-select-all')?.addEventListener('change', (e) => {
    state.hub.selectedMailboxes = e.target.checked
      ? (state.hub.mailboxes || []).map((m) => m.email)
      : [];
    renderDashboard();
  });

  app.querySelectorAll('[data-mb-select-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.hub.selectedMailboxes =
        btn.dataset.mbSelectBtn === 'all'
          ? (state.hub.mailboxes || []).map((m) => m.email)
          : [];
      renderDashboard();
    });
  });

  app.querySelectorAll('[data-mb-select]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const em = chk.dataset.mbSelect;
      const set = new Set(state.hub.selectedMailboxes || []);
      if (chk.checked) set.add(em);
      else set.delete(em);
      state.hub.selectedMailboxes = [...set];
      renderDashboard();
    });
  });

  document.getElementById('hub-bulk-fwd-to')?.addEventListener('input', (e) => {
    state.hub.bulkForwardTo = e.target.value;
  });
  document.getElementById('hub-bulk-reverse')?.addEventListener('change', (e) => {
    state.hub.bulkReverseAlias = e.target.checked;
  });
  document.getElementById('hub-bulk-tag')?.addEventListener('change', (e) => {
    state.hub.bulkTagSubject = e.target.checked;
  });

  document.getElementById('hub-bulk-fwd-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const emails = (state.hub.selectedMailboxes || []).filter((em) =>
      (state.hub.mailboxes || []).some((m) => m.email === em)
    );
    const forwardTo = String(document.getElementById('hub-bulk-fwd-to')?.value || '').trim();
    const reverseAlias = Boolean(document.getElementById('hub-bulk-reverse')?.checked);
    const tagSubject = Boolean(document.getElementById('hub-bulk-tag')?.checked);
    if (!emails.length) {
      toast('Selecciona al menos un buzón con el check', 'error');
      return;
    }
    if (!forwardTo) {
      toast('Escribe el correo destino para el reenvío', 'error');
      document.getElementById('hub-bulk-fwd-to')?.focus();
      return;
    }
    const btn = document.getElementById('hub-bulk-fwd-on');
    setBtnLoading(btn, true, 'Activando…');
    try {
      const res = await api('/api/mailboxes/forwarding/bulk', {
        method: 'POST',
        body: JSON.stringify({ emails, forwardTo, active: true, reverseAlias, tagSubject }),
      });
      if (res.errors?.length) {
        toast(`Activado en ${res.count} buzón(es). ${res.errors.length} omitido(s): ${res.errors[0].error}`, 'error');
      } else {
        toast(`Forwarding activado en ${res.count} buzón(es) → ${forwardTo}`);
      }
      state.hub.selectedMailboxes = [];
      await loadMailboxesHub();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  document.getElementById('hub-bulk-fwd-off')?.addEventListener('click', async () => {
    const emails = (state.hub.selectedMailboxes || []).filter((em) =>
      (state.hub.mailboxes || []).some((m) => m.email === em)
    );
    if (!emails.length) {
      toast('Selecciona al menos un buzón', 'error');
      return;
    }
    const btn = document.getElementById('hub-bulk-fwd-off');
    setBtnLoading(btn, true, 'Desactivando…');
    try {
      const res = await api('/api/mailboxes/forwarding/bulk', {
        method: 'POST',
        body: JSON.stringify({ emails, active: false }),
      });
      toast(`Forwarding desactivado en ${res.count} buzón(es)`);
      state.hub.selectedMailboxes = [];
      await loadMailboxesHub();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });

  app.querySelectorAll('[data-hub-mb-pw-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = form.dataset.hubMbPwForm;
      const password = String(new FormData(form).get('password') || '');
      const btn = form.querySelector('button[type="submit"]');
      setBtnLoading(btn, true, 'Guardando…');
      try {
        const res = await api(`/api/mailboxes/${encodeURIComponent(email)}/password`, {
          method: 'PATCH',
          body: JSON.stringify({ password }),
        });
        state.hub.rowAction = null;
        toast(res.syncedSmtp ? 'Contraseña cambiada y sincronizada con SMTP' : `Contraseña cambiada para ${email}`);
        await loadMailboxesHub();
      } catch (err) {
        setBtnLoading(btn, false);
        toast(err.message, 'error');
      }
    });
  });

  app.querySelectorAll('[data-hub-mb-del-confirm]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.hubMbDelConfirm;
      setBtnLoading(btn, true, 'Eliminando…');
      try {
        await api(`/api/mailboxes/${encodeURIComponent(email)}`, { method: 'DELETE' });
        state.hub.rowAction = null;
        toast(`Buzón ${email} eliminado`);
        await loadMailboxesHub();
      } catch (err) {
        toast(err.message, 'error');
        renderDashboard();
      }
    });
  });

  // Backup Export (.json file download)
  app.querySelector('[data-action="hub-export-backup"]')?.addEventListener('click', async (e) => {
    const includePasswords = Boolean(document.getElementById('bk-include-pw')?.checked);
    setBtnLoading(e.currentTarget, true, 'Generando…');
    try {
      const data = await api(`/api/mailboxes/backup?includePasswords=${includePasswords}`);
      const jsonStr = JSON.stringify(data, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dom = (data.domain || 'dispatch').replace(/[^a-z0-9.-]/gi, '_');
      const day = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `dispatch-mail-backup-${dom}-${day}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast(`Backup descargado (${data.mailboxes.length} buzones, ${data.aliases.length} máscaras)`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBtnLoading(e.currentTarget, false);
    }
  });

  // Backup file reader
  document.getElementById('bk-file-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    state.hub.backupJsonText = text;
    const ta = document.getElementById('bk-json-text');
    if (ta) ta.value = text;
    toast(`Archivo ${file.name} cargado`);
  });

  // Restore / Regenerate Backup
  document.getElementById('hub-restore-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const raw = String(fd.get('backupText') || '').trim();
    if (!raw) return toast('Sube o pega el contenido JSON del backup', 'error');
    let parsedBackup;
    try {
      parsedBackup = JSON.parse(raw);
    } catch {
      return toast('El texto no es un JSON válido', 'error');
    }
    const btn = document.getElementById('hub-restore-submit');
    setBtnLoading(btn, true, 'Regenerando…');
    try {
      const res = await api('/api/mailboxes/restore', {
        method: 'POST',
        body: JSON.stringify({
          backup: parsedBackup,
          recreateOnServer: Boolean(document.getElementById('bk-recreate')?.checked),
          targetDomain: String(fd.get('targetDomain') || '').trim(),
          fallbackPassword: String(fd.get('fallbackPassword') || ''),
        }),
      });
      state.hub.restoreReport = res.report;
      state.hub.backupJsonText = raw;
      toast(`Restauración lista: ${res.report.mailboxesCreated} buzones, ${res.report.aliasesRestored} máscaras`);
      await loadMailboxesHub();
    } catch (err) {
      setBtnLoading(btn, false);
      toast(err.message, 'error');
    }
  });
}

/* ============================================================================
   DATA LOADERS & BOOT
   ============================================================================ */
async function refreshOverview() {
  state.overview = await api('/api/admin/overview');
}

async function loadDomainsOverview() {
  state.domainsUi.loading = true;
  try {
    const data = await api('/api/domains');
    state.domainsUi.items = data.domains || [];
    state.domainsUi.discovered = data.discoveredDomains || [];
    state.domainsUi.loaded = true;
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    state.domainsUi.loading = false;
  }
}

async function switchWorkspaceDomain(domain, btn = null) {
  try {
    const res = await api(`/api/domains/${encodeURIComponent(domain)}/activate`, {
      method: 'POST',
      body: '{}',
    });
    state.domainsUi.items = res.domains || [];
    state.domainsUi.discovered = res.discoveredDomains || [];
    state.domainsUi.loaded = true;
    state.dnsBundle = null;
    await refreshOverview();
    if (activeProvider() !== 'cpanel') {
      await loadDns({ silent: true });
    }
    if (state.hub.loaded || state.dashTab === 'mailboxes') {
      await loadMailboxesHub();
    }
    toast(`Trabajando ahora con ${res.domain}`);
    renderDashboard();
  } catch (err) {
    if (btn) setBtnLoading(btn, false);
    toast(err.message, 'error');
    renderDashboard();
  }
}

async function loadDns({ silent = false } = {}) {
  state.dnsLoading = true;
  try {
    state.dnsBundle = await api('/api/admin/dns');
  } catch (err) {
    if (!silent) toast(err.message, 'error');
  } finally {
    state.dnsLoading = false;
  }
}

async function loadCpanelMail() {
  state.cpanelMail.loading = true;
  renderDashboard();
  try {
    const data = await api('/api/admin/cpanel/mail');
    state.cpanelMail.domains = data.domains || [];
    state.cpanelMail.emails = data.emails || [];
    state.cpanelMail.loaded = true;
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    state.cpanelMail.loading = false;
    renderDashboard();
  }
}

async function loadCpanelSmtpGuide(email, revealPassword = false) {
  const sg = state.cpanelMail.smtpGuide;
  const sameEmail = sg.email === email;
  sg.email = email;
  sg.loading = true;
  if (!sameEmail) {
    sg.data = null;
    sg.showPassword = false;
  }
  renderDashboard();
  try {
    const data = await api('/api/admin/smtp-guide', {
      method: 'POST',
      body: JSON.stringify({ ...(email ? { email } : {}), revealPassword }),
    });
    sg.data = data;
    if (revealPassword && data.password) {
      sg.showPassword = true;
    }
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    sg.loading = false;
    renderDashboard();
  }
}

function buildDirectSmtpSnippet(cfg, lang, showPassword = false) {
  const host = cfg.smtpHost || `mail.${cfg.domain}`;
  const port = cfg.smtpPort || 465;
  const secure = cfg.smtpSecure !== false;
  const user = cfg.email;
  const pass = showPassword && cfg.password ? cfg.password : 'TU_CONTRASEÑA_DEL_BUZON';

  if (lang === 'node') {
    return `import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: '${host}',
  port: ${port},
  secure: ${secure ? 'true' : 'false'}, // true para 465 (SSL/TLS), false para 587 (STARTTLS)
  auth: {
    user: '${user}',
    pass: '${pass}',
  },
});

await transporter.sendMail({
  from: '"Mi Aplicación" <${user}>',
  to: 'destino@ejemplo.com',
  subject: 'Prueba desde SMTP directo de cPanel',
  html: '<h1>Hola</h1><p>Enviado directamente por SMTP de cPanel.</p>',
});`;
  }

  if (lang === 'laravel') {
    return `MAIL_MAILER=smtp
MAIL_HOST=${host}
MAIL_PORT=${port}
MAIL_USERNAME=${user}
MAIL_PASSWORD="${pass}"
MAIL_ENCRYPTION=${secure ? 'ssl' : 'tls'}
MAIL_FROM_ADDRESS="${user}"
MAIL_FROM_NAME="\${APP_NAME}"`;
  }

  if (lang === 'python') {
    return `import smtplib
from email.message import EmailMessage

msg = EmailMessage()
msg['Subject'] = 'Prueba desde SMTP directo de cPanel'
msg['From'] = '${user}'
msg['To'] = 'destino@ejemplo.com'
msg.set_content('Hola, enviado directamente por SMTP de cPanel.')

with smtplib.${secure ? 'SMTP_SSL' : 'SMTP'}('${host}', ${port}) as smtp:
${secure ? '' : '    smtp.starttls()\n'}    smtp.login('${user}', '${pass}')
    smtp.send_message(msg)`;
  }

  if (lang === 'php') {
    return `<?php
use PHPMailer\\PHPMailer\\PHPMailer;

$mail = new PHPMailer(true);
$mail->isSMTP();
$mail->Host       = '${host}';
$mail->SMTPAuth   = true;
$mail->Username   = '${user}';
$mail->Password   = '${pass}';
$mail->SMTPSecure = PHPMailer::${secure ? 'ENCRYPTION_SMTPS' : 'ENCRYPTION_STARTTLS'};
$mail->Port       = ${port};

$mail->setFrom('${user}', 'Mi Aplicación');
$mail->addAddress('destino@ejemplo.com');
$mail->Subject = 'Prueba desde SMTP directo de cPanel';
$mail->Body    = 'Enviado directamente por SMTP de cPanel.';
$mail->send();`;
  }

  if (lang === 'client') {
    return `=== CORREO SALIENTE (SMTP) ===
Servidor:      ${host}
Puerto:        ${port} (${secure ? 'SSL/TLS' : 'STARTTLS'})  |  Alternativo: ${cfg.smtpAltPort || 587} (${secure ? 'STARTTLS' : 'SSL/TLS'})
Usuario:       ${user}
Contraseña:    ${pass}
Autenticación: Requerida (Normal / Contraseña)

=== CORREO ENTRANTE (IMAP - Recomendado) ===
Servidor:      ${cfg.imapHost || host}
Puerto:        ${cfg.imapPort || 993} (SSL/TLS)
Usuario:       ${user}
Contraseña:    ${pass}

=== CORREO ENTRANTE (POP3 - Opcional) ===
Servidor:      ${cfg.imapHost || host}
Puerto:        ${cfg.pop3Port || 995} (SSL/TLS)`;
  }

  return `# Variables SMTP directo de cPanel (sin usar la API HTTP)
SMTP_HOST=${host}
SMTP_PORT=${port}
SMTP_SECURE=${secure ? 'true' : 'false'}
SMTP_USER=${user}
SMTP_PASS=${pass}
SMTP_FROM=${user}

# Alternativa STARTTLS: SMTP_PORT=${cfg.smtpAltPort || 587}, SMTP_SECURE=${secure ? 'false' : 'true'}
# IMAP entrante: ${cfg.imapHost || host}:${cfg.imapPort || 993} (SSL/TLS)`;
}

function renderDirectSmtpPanel(email, cm, { standalone = false } = {}) {
  const sg = cm.smtpGuide || {};
  const isLoadedForThis = sg.email === email && sg.data && !sg.loading;

  if (!isLoadedForThis) {
    return renderSkeletonSmtpGuide(email, standalone);
  }

  const cfg = sg.data;
  const activeLang = sg.lang || 'env';
  const snippet = buildDirectSmtpSnippet(cfg, activeLang, sg.showPassword);
  const langs = [
    { id: 'env', label: '.env / Genérico' },
    { id: 'node', label: 'Node.js (Nodemailer)' },
    { id: 'laravel', label: 'Laravel' },
    { id: 'python', label: 'Python' },
    { id: 'php', label: 'PHP (PHPMailer)' },
    { id: 'client', label: 'Outlook / Gmail' },
  ];

  return `
    <div class="smtp-guide-panel">
      <div class="smtp-guide-head">
        <div>
          <strong>Conexión SMTP directa (sin usar esta API) · <code>${esc(cfg.email)}</code></strong>
          <p>Conecta cualquier app, backend o cliente de correo directamente al servidor SMTP/IMAP de tu hosting sin pasar por los endpoints HTTP.</p>
        </div>
        ${standalone ? '' : `<button type="button" class="btn btn-secondary btn-sm" data-cp-cancel>${ICONS.x} Cerrar</button>`}
      </div>

      <div class="smtp-guide-grid">
        <div class="smtp-guide-item">
          <span class="smtp-guide-lbl">Servidor SMTP (salida)</span>
          <div class="smtp-guide-val-row">
            <code>${esc(cfg.smtpHost)}</code>
            <button type="button" class="icon-btn" data-smtp-guide-val="${esc(cfg.smtpHost)}" data-smtp-guide-label="Servidor SMTP" title="Copiar host">${ICONS.copy}</button>
          </div>
        </div>
        <div class="smtp-guide-item">
          <span class="smtp-guide-lbl">Puerto SMTP</span>
          <div class="smtp-guide-val-row">
            <code>${esc(cfg.smtpPort)} (${cfg.smtpSecure ? 'SSL/TLS' : 'STARTTLS'})</code>
            <span class="smtp-guide-alt">Alt: ${esc(cfg.smtpAltPort)} (${cfg.smtpSecure ? 'STARTTLS' : 'SSL/TLS'})</span>
          </div>
        </div>
        <div class="smtp-guide-item">
          <span class="smtp-guide-lbl">Usuario SMTP / IMAP</span>
          <div class="smtp-guide-val-row">
            <code>${esc(cfg.email)}</code>
            <button type="button" class="icon-btn" data-smtp-guide-val="${esc(cfg.email)}" data-smtp-guide-label="Usuario" title="Copiar usuario">${ICONS.copy}</button>
          </div>
        </div>
        <div class="smtp-guide-item">
          <span class="smtp-guide-lbl">Contraseña del buzón</span>
          <div class="smtp-guide-val-row">
            ${cfg.hasStoredPassword ? `
              <code>${sg.showPassword && cfg.password ? esc(cfg.password) : '••••••••••••'}</code>
              <button type="button" class="btn btn-secondary btn-sm" data-smtp-guide-reveal-pw="${esc(cfg.email)}" style="padding:.22rem .5rem;font-size:.72rem">
                ${sg.showPassword ? `${ICONS.eyeOff} Ocultar` : `${ICONS.eye} Ver`}
              </button>
              <button type="button" class="btn btn-secondary btn-sm" data-smtp-guide-copy-pw="${esc(cfg.email)}" style="padding:.22rem .5rem;font-size:.72rem">
                ${ICONS.copy} Copiar
              </button>
            ` : `
              <span style="font-size:.76rem;color:var(--muted)">Usa la clave del buzón en cPanel (o cámbiala en <strong>Cambiar clave</strong>).</span>
            `}
          </div>
        </div>
        <div class="smtp-guide-item">
          <span class="smtp-guide-lbl">Servidor IMAP (entrada)</span>
          <div class="smtp-guide-val-row">
            <code>${esc(cfg.imapHost)}:${esc(cfg.imapPort)} (SSL/TLS)</code>
            <button type="button" class="icon-btn" data-smtp-guide-val="${esc(cfg.imapHost)}" data-smtp-guide-label="Servidor IMAP" title="Copiar IMAP">${ICONS.copy}</button>
          </div>
        </div>
        <div class="smtp-guide-item">
          <span class="smtp-guide-lbl">Autenticación</span>
          <div class="smtp-guide-val-row">
            <span style="font-size:.78rem;color:var(--ink-soft)">Requerida · Usuario completo + contraseña</span>
          </div>
        </div>
      </div>

      <div class="smtp-guide-tabs-bar">
        <div class="smtp-guide-tabs">
          ${langs.map((l) => `
            <button type="button" class="smtp-guide-tab ${activeLang === l.id ? 'active' : ''}" data-smtp-guide-lang="${l.id}">${l.label}</button>
          `).join('')}
        </div>
      </div>

      <div class="code-window">
        <div class="code-window-bar">
          <span class="code-window-title">${esc(langs.find((l) => l.id === activeLang)?.label || activeLang)} · SMTP ${esc(cfg.smtpHost)}:${esc(cfg.smtpPort)}</span>
          <button type="button" class="copy-code-btn" data-smtp-guide-copy>${ICONS.copy} Copiar código</button>
        </div>
        <pre><code>${highlightCode(snippet)}</code></pre>
      </div>
    </div>
  `;
}

async function loadMailboxesHub({ withUnifiedInbox = false } = {}) {
  state.hub.loading = true;
  try {
    const activeDom = state.overview?.settings?.domain || '';
    const qs = activeDom ? `?domain=${encodeURIComponent(activeDom)}` : '';
    const [hubData, msgData] = await Promise.all([
      api(`/api/mailboxes${qs}`),
      api(`/api/mailboxes/messages${qs}`),
    ]);
    state.hub.domains = hubData.domains || [];
    state.hub.collectorEmail = hubData.collectorEmail || '';
    state.hub.mailboxes = hubData.mailboxes || [];
    state.hub.aliases = hubData.aliases || [];
    state.hub.imap = msgData.imap || hubData.imap || null;
    state.hub.mxCheck = hubData.mxCheck || null;
    state.hub.messages = msgData.messages || [];
    state.hub.loaded = true;
    if (withUnifiedInbox || state.dashTab === 'inbox') {
      await fetchAllRealInboxes();
    }
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    state.hub.loading = false;
    renderDashboard();
  }
}

async function fetchAllRealInboxes() {
  const readable = (state.hub.mailboxes || []).filter((m) => m.hasSavedPassword);
  if (!readable.length) {
    state.hub.realInboxes = {};
    state.hub.realInboxMessages = [];
    return;
  }
  state.hub.realInboxLoading = true;
  const entries = await Promise.all(readable.map(async (m) => {
    try {
      const data = await api(`/api/mailboxes/${encodeURIComponent(m.email)}/messages?limit=40`);
      return [m.email, data.messages || []];
    } catch {
      return [m.email, state.hub.realInboxes?.[m.email] || []];
    }
  }));
  state.hub.realInboxes = Object.fromEntries(entries);
  const focus = state.hub.inboxAddressFilter || state.hub.inboxSource;
  state.hub.realInboxMessages = (focus && state.hub.realInboxes[focus]) ? state.hub.realInboxes[focus] : [];
  state.hub.realInboxLoading = false;
}

async function refreshUnifiedInbox() {
  try {
    await Promise.all([
      (async () => {
        const activeDom = state.overview?.settings?.domain || '';
        const qs = activeDom ? `?domain=${encodeURIComponent(activeDom)}` : '';
        const data = await api(`/api/mailboxes/messages${qs}`);
        state.hub.messages = data.messages || [];
        state.hub.imap = data.imap || state.hub.imap;
      })(),
      fetchAllRealInboxes(),
    ]);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    renderDashboard();
  }
}

async function loadRealMailboxInbox(email) {
  if (!email || email === 'collector') return;
  state.hub.realInboxLoading = true;
  renderDashboard();
  try {
    const data = await api(`/api/mailboxes/${encodeURIComponent(email)}/messages?limit=40`);
    state.hub.realInboxMessages = data.messages || [];
    state.hub.realInboxes = { ...(state.hub.realInboxes || {}), [email]: data.messages || [] };
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    state.hub.realInboxLoading = false;
    renderDashboard();
  }
}

async function loadInboxMessages() {
  try {
    const activeDom = state.overview?.settings?.domain || '';
    const qs = activeDom ? `?domain=${encodeURIComponent(activeDom)}` : '';
    const data = await api(`/api/mailboxes/messages${qs}`);
    state.hub.messages = data.messages || [];
    state.hub.imap = data.imap || state.hub.imap;
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    renderDashboard();
  }
}

async function loadLogs() {
  state.logsLoading = true;
  try {
    const data = await api('/api/mail/logs');
    state.logs = data.logs || [];
    state.logsLoaded = true;
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    state.logsLoading = false;
  }
}

async function loadDashboard() {
  try {
    await refreshOverview();
    state.admin = state.overview.admin;
    renderDashboard();
    if (activeProvider() !== 'cpanel' && !state.dnsBundle) {
      loadDns({ silent: true }).then(() => {
        const activeTag = document.activeElement?.tagName;
        if (state.overview && activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
          renderDashboard();
        }
      });
    }
  } catch (err) {
    if (err.status === 401) {
      state.token = '';
      localStorage.removeItem('admin_token');
      renderLogin();
      return;
    }
    toast(err.message, 'error');
  }
}

async function boot() {
  try {
    const status = await api('/api/setup/status');
    state.setupComplete = status.setupComplete;
    applyDeployDefaults(status.deploy);

    if (!status.setupComplete) {
      renderWizard();
      if (status.deploy?.coolify) {
        runPreflight();
      }
      return;
    }

    if (state.token) {
      try {
        await api('/api/auth/session');
        await loadDashboard();
        return;
      } catch {
        state.token = '';
        localStorage.removeItem('admin_token');
      }
    }
    renderLogin();
  } catch (err) {
    app.innerHTML = `
      <div class="auth-shell fade-in">
        <div class="auth-card">
          <div class="auth-header">
            ${renderBrand('SMTP Mail API')}
          </div>
          <div class="callout danger">
            <div class="callout-ico">${ICONS.alert}</div>
            <div class="callout-body">
              <h3>No se pudo conectar con la API</h3>
              <p>${esc(err.message)}</p>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-block mt-2" onclick="window.location.reload()">
            ${ICONS.refresh} Reintentar conexión
          </button>
        </div>
      </div>
    `;
  }
}

/* Floating tooltips for [data-tip] — avoids clipped CSS ::after and native title popups */
(function initUiTips() {
  let tipEl = null;
  let activeEl = null;
  let hideTimer = 0;

  function ensureTip() {
    if (tipEl) return tipEl;
    tipEl = document.createElement('div');
    tipEl.className = 'ui-tip';
    tipEl.setAttribute('role', 'tooltip');
    tipEl.hidden = true;
    document.body.appendChild(tipEl);
    return tipEl;
  }

  function hideTip() {
    if (!tipEl) return;
    tipEl.classList.remove('is-visible');
    tipEl.hidden = true;
    tipEl.textContent = '';
    activeEl = null;
  }

  function placeTip(anchor) {
    const el = ensureTip();
    const text = (anchor.getAttribute('data-tip') || '').trim();
    if (!text) {
      hideTip();
      return;
    }

    el.textContent = text;
    el.hidden = false;
    el.classList.remove('is-visible');
    el.style.left = '0px';
    el.style.top = '0px';
    el.dataset.place = 'top';

    const gap = 10;
    const pad = 10;
    const rect = anchor.getBoundingClientRect();
    const tipRect = el.getBoundingClientRect();
    let place = 'top';
    let top = rect.top - tipRect.height - gap;
    if (top < pad) {
      place = 'bottom';
      top = rect.bottom + gap;
    }
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - tipRect.width - pad));
    const arrowX = Math.max(14, Math.min(rect.left + rect.width / 2 - left, tipRect.width - 14));

    el.dataset.place = place;
    el.style.setProperty('--tip-arrow-x', `${arrowX}px`);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    requestAnimationFrame(() => el.classList.add('is-visible'));
    activeEl = anchor;
  }

  function findTipTarget(node) {
    if (!(node instanceof Element)) return null;
    return node.closest('[data-tip]');
  }

  document.addEventListener('pointerover', (e) => {
    const target = findTipTarget(e.target);
    if (!target || target === activeEl) return;
    clearTimeout(hideTimer);
    placeTip(target);
  });

  document.addEventListener('pointerout', (e) => {
    const target = findTipTarget(e.target);
    if (!target || target !== activeEl) return;
    const next = e.relatedTarget instanceof Element ? findTipTarget(e.relatedTarget) : null;
    if (next === target) return;
    hideTimer = window.setTimeout(hideTip, 40);
  });

  document.addEventListener('focusin', (e) => {
    const target = findTipTarget(e.target);
    if (!target) return;
    clearTimeout(hideTimer);
    placeTip(target);
  });

  document.addEventListener('focusout', (e) => {
    const target = findTipTarget(e.target);
    if (!target || target !== activeEl) return;
    hideTimer = window.setTimeout(hideTip, 40);
  });

  window.addEventListener('scroll', () => {
    if (activeEl) hideTip();
  }, true);

  window.addEventListener('resize', () => {
    if (activeEl) hideTip();
  });
})();

boot();
