const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const dns = require('dns').promises;
const { getSettings, getCpanelConfig, findManagedDomain, findStoredMailbox, decryptSecret, logMail } = require('../db');
const { getMailConfigDir } = require('../config');

const INTERNAL_HOSTS = new Set(['mail', 'smtp', 'localhost', '127.0.0.1']);

let cachedPublicIp = { value: null, fetchedAt: 0 };
const PUBLIC_IP_TTL_MS = 10 * 60 * 1000;

const cpanelSenderCache = new Map();
const CPANEL_SENDER_CACHE_TTL_MS = 30 * 1000;

async function verifyCpanelSenderExists(senderAddr) {
  const cp = getCpanelConfig();
  if (!cp || !cp.url || !cp.user || !cp.token) return;

  const norm = String(senderAddr || '').trim().toLowerCase();
  const dom = extractDomain(norm);
  if (!norm || !dom) return;

  const cacheKey = `${cp.url}|${dom}`;
  const cached = cpanelSenderCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CPANEL_SENDER_CACHE_TTL_MS && cached.emails.has(norm)) {
    return;
  }

  const { listCpanelEmails, listCpanelForwarders } = require('./cpanel');
  const creds = {
    cpanelUrl: cp.url,
    cpanelUser: cp.user,
    cpanelToken: cp.token,
    allowSelfSigned: Boolean(cp.allow_self_signed),
  };

  let mailboxes = [];
  let forwarders = [];
  try {
    [mailboxes, forwarders] = await Promise.all([
      listCpanelEmails(creds),
      listCpanelForwarders({ ...creds, domain: dom }).catch(() => []),
    ]);
  } catch (err) {
    throw Object.assign(
      new Error(`No se pudo verificar si "${norm}" existe en cPanel: ${err.message}`),
      { status: 502 }
    );
  }

  const validSet = new Set([
    ...mailboxes.map((m) => String(m.email || '').toLowerCase()),
    ...forwarders.map((f) => String(f.email || '').toLowerCase()),
  ]);
  cpanelSenderCache.set(cacheKey, { emails: validSet, fetchedAt: Date.now() });

  if (!validSet.has(norm)) {
    throw Object.assign(
      new Error(`El correo remitente "${norm}" no existe en cPanel (ni como buzón real ni como máscara/reenviador). Créalo primero antes de enviar.`),
      { status: 400, code: 'SENDER_NOT_FOUND' }
    );
  }
}

function isInternalSmtpHost(host) {
  return INTERNAL_HOSTS.has(String(host || '').trim().toLowerCase());
}

function buildTransport(settings) {
  const isInternal = isInternalSmtpHost(settings.smtp_host);
  const rejectUnauthorized =
    process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== undefined && process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== ''
      ? !['0', 'false', 'no'].includes(String(process.env.SMTP_TLS_REJECT_UNAUTHORIZED).toLowerCase())
      : !isInternal;

  return nodemailer.createTransport({
    host: settings.smtp_host,
    port: Number(settings.smtp_port),
    secure: Boolean(settings.smtp_secure),
    name: settings.domain || undefined,
    auth: {
      user: settings.smtp_user,
      pass: settings.smtp_pass,
    },
    tls: {
      rejectUnauthorized,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
}

async function verifySmtp(config) {
  const transport = buildTransport(config);
  try {
    await transport.verify();
    return { ok: true, message: 'Conexión SMTP verificada correctamente.' };
  } catch (err) {
    return {
      ok: false,
      message: err.message || 'No se pudo verificar SMTP',
      code: err.code || null,
    };
  } finally {
    transport.close();
  }
}

  async function sendMail({
    to,
    cc,
    bcc,
    subject,
    html,
    text,
    replyTo,
    fromEmail,
    fromName,
    domain,
    inReplyTo,
    references,
    attachments,
    headers,
    authOverride,
  }) {
    const settings = getSettings();
    if (!settings) {
      throw Object.assign(new Error('SMTP no configurado'), { status: 400 });
    }

    let domainSettings = null;
    const requestedDom = extractDomain(fromEmail || domain || '');
    if (requestedDom) {
      const managed = findManagedDomain(requestedDom);
      if (managed) {
        const decPass = managed.smtp_pass_enc ? decryptSecret(managed.smtp_pass_enc) : '';
        domainSettings = {
          domain: managed.domain,
          from_email: managed.from_email,
          from_name: managed.from_name,
          smtp_host: managed.smtp_host || settings.smtp_host,
          smtp_port: managed.smtp_port || settings.smtp_port,
          smtp_secure: managed.smtp_secure ?? settings.smtp_secure,
          smtp_user: managed.smtp_user || settings.smtp_user,
          smtp_pass: decPass || settings.smtp_pass,
        };
      }
    }

    let mailboxAuth = null;
    if (fromEmail && !authOverride && (domainSettings?.provider || settings.provider) === 'cpanel') {
      const storedMb = findStoredMailbox(fromEmail);
      if (storedMb?.password_enc) {
        const mbPass = decryptSecret(storedMb.password_enc);
        if (mbPass) {
          mailboxAuth = { smtp_user: storedMb.email, smtp_pass: mbPass };
        }
      }
    }

    const effectiveSettings = {
      ...settings,
      ...(domainSettings || {}),
      ...(mailboxAuth || {}),
      ...(authOverride || {}),
    };

    const senderAddr = (fromEmail || effectiveSettings.from_email || '').trim();
    if (!senderAddr || !senderAddr.includes('@')) {
      throw Object.assign(new Error('No hay dominio/remitente activo configurado. Agrega o selecciona un dominio primero.'), { status: 400 });
    }

    const effectiveProvider = domainSettings?.provider || effectiveSettings.provider || settings.provider;
    if (effectiveProvider === 'cpanel') {
      await verifyCpanelSenderExists(senderAddr);
    }

    const transport = buildTransport(effectiveSettings);
    const senderName = (fromName !== undefined && fromName !== null && fromName !== '')
      ? String(fromName).trim()
      : (fromEmail ? (domainSettings?.from_name || senderAddr.split('@')[0]) : (effectiveSettings.from_name || senderAddr));
    const from = `"${senderName.replace(/"/g, '')}" <${senderAddr}>`;

    try {
      const info = await transport.sendMail({
        from,
        to,
        cc: cc || undefined,
        bcc: bcc || undefined,
        subject,
        html: html || undefined,
        text: text || (html ? undefined : ''),
        replyTo: replyTo || undefined,
        inReplyTo: inReplyTo || undefined,
        references: references || undefined,
        attachments: Array.isArray(attachments) && attachments.length ? attachments : undefined,
        headers: headers || undefined,
      });

      logMail({
        toEmail: Array.isArray(to) ? to.join(', ') : to,
        subject,
        status: 'sent',
        messageId: info.messageId,
      });

      return {
        ok: true,
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
      };
    } catch (err) {
      logMail({
        toEmail: Array.isArray(to) ? to.join(', ') : to,
        subject,
        status: 'error',
        error: err.message,
      });
      throw Object.assign(new Error(err.message || 'Error al enviar correo'), {
        status: 502,
        code: err.code,
      });
    } finally {
      transport.close();
    }
  }

  function extractDomain(emailOrDomain) {
    if (!emailOrDomain) return '';
    const value = String(emailOrDomain).trim().toLowerCase();
    if (value.includes('@')) return value.split('@').pop();
    return value.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  }

  /**
   * Automatically detects the VPS public IPv4 (uses PUBLIC_IP env if set,
   * otherwise queries lightweight IP echo services with short timeout + cache).
   */
  async function detectPublicIp() {
    const fromEnv = (process.env.PUBLIC_IP || '').trim();
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(fromEnv)) {
      return fromEnv;
    }

    const now = Date.now();
    if (cachedPublicIp.value && now - cachedPublicIp.fetchedAt < PUBLIC_IP_TTL_MS) {
      return cachedPublicIp.value;
    }

    const endpoints = [
      'https://api.ipify.org',
      'https://icanhazip.com',
    ];

    for (const url of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2200);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const ip = (await res.text()).trim();
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
          cachedPublicIp = { value: ip, fetchedAt: now };
          return ip;
        }
      } catch {
        // Try next endpoint
      }
    }

    return null;
  }

  /**
   * Reads and parses the OpenDKIM public TXT key generated by docker-mailserver
   * in the shared mail-config volume (e.g. /mail-config/opendkim/keys/<domain>/mail.txt).
   */
  function readDkimRecord(domain) {
    const d = extractDomain(domain);
    if (!d) return null;

    const baseDir = getMailConfigDir();
    const keysDir = path.join(baseDir, 'opendkim', 'keys', d);
    if (!fs.existsSync(keysDir)) return null;

    try {
      const files = fs.readdirSync(keysDir).filter((f) => f.endsWith('.txt'));
      if (!files.length) return null;

      const chosen = files.includes('mail.txt') ? 'mail.txt' : files[0];
      const selector = path.basename(chosen, '.txt');
      const raw = fs.readFileSync(path.join(keysDir, chosen), 'utf8');

      // OpenDKIM BIND format splits TXT chunks across quoted strings:
      // mail._domainkey IN TXT ( "v=DKIM1; h=sha256; k=rsa; " "p=MIIBIj..." )
      const chunks = [];
      for (const m of raw.matchAll(/"([^"]*)"/g)) {
        chunks.push(m[1]);
      }
      const value = chunks.join('').replace(/\s+/g, ' ').trim();
      if (!value || !value.includes('DKIM1')) return null;

      return {
        found: true,
        selector,
        name: `${selector}._domainkey`,
        host: `${selector}._domainkey.${d}`,
        value,
      };
    } catch {
      return null;
    }
  }

  function suggestDnsRecords(domain, smtpHost, { publicIp = null, dkim = null } = {}) {
    const d = extractDomain(domain);
    const host = (smtpHost || '').toLowerCase();
    const isInternalCoolify = !host || isInternalSmtpHost(host);
    const publicMailHost = `mail.${d}`;
    const dkimInfo = dkim !== undefined && dkim !== null ? dkim : (isInternalCoolify ? readDkimRecord(d) : null);

    const records = [];
    if (isInternalCoolify) {
      records.push({
        type: 'A',
        host: publicMailHost,
        name: 'mail',
        value: publicIp || 'IP_PUBLICA_DEL_VPS',
        autoDetected: Boolean(publicIp),
        note: publicIp
          ? 'IP pública detectada automáticamente. Apunta mail a tu VPS de Coolify.'
          : 'Apunta mail.tudominio.com a la IP pública de tu VPS/Coolify.',
      });
    }
    records.push({
      type: 'TXT',
      label: 'SPF',
      host: d,
      name: '@',
      value: isInternalCoolify
        ? `v=spf1 a:${publicMailHost} mx ~all`
        : `v=spf1 a mx include:${host} ~all`,
      note: 'Autoriza el servidor a enviar correos en nombre del dominio.',
    });

    if (dkimInfo?.found) {
      records.push({
        type: 'TXT',
        label: 'DKIM',
        host: dkimInfo.host,
        name: dkimInfo.name,
        value: dkimInfo.value,
        autoDetected: true,
        note: 'Clave DKIM leída automáticamente desde docker-mailserver (evita caer en spam).',
      });
    }

    records.push(
      {
        type: 'TXT',
        label: 'DMARC',
        host: `_dmarc.${d}`,
        name: '_dmarc',
        value: `v=DMARC1; p=none; rua=mailto:dmarc@${d}; pct=100`,
        note: 'Empieza con p=none para monitorear. Luego puedes subir a quarantine o reject.',
      },
      {
        type: 'MX',
        host: d,
        name: '@',
        value: `10 ${publicMailHost}`,
        note: 'Necesario si también recibes correo. Si solo envías, es opcional pero recomendable.',
      }
    );

    let providerHint = null;
    if (host.includes('gmail') || host.includes('google')) {
      providerHint = 'Gmail/Google Workspace: activa 2FA y usa una contraseña de aplicación. SPF: include:_spf.google.com';
      records[1].value = 'v=spf1 include:_spf.google.com ~all';
    } else if (host.includes('outlook') || host.includes('office365') || host.includes('microsoft')) {
      providerHint = 'Microsoft 365: SPF include:spf.protection.outlook.com. DKIM se activa en el admin de Exchange.';
      records[1].value = 'v=spf1 include:spf.protection.outlook.com ~all';
    } else if (host.includes('sendgrid')) {
      providerHint = 'SendGrid: autentica el dominio en su panel; ellos te dan registros CNAME de DKIM.';
      records[1].value = 'v=spf1 include:sendgrid.net ~all';
    } else if (host.includes('mailgun')) {
      providerHint = 'Mailgun: verifica el dominio en su panel; te dan SPF y DKIM listos para copiar.';
      records[1].value = 'v=spf1 include:mailgun.org ~all';
    } else if (host.includes('amazonaws') || host.includes('amazonses')) {
      providerHint = 'Amazon SES: verifica dominio/identidad y publica los CNAME de DKIM que SES te muestra.';
      records[1].value = 'v=spf1 include:amazonses.com ~all';
    } else if (isInternalCoolify) {
      providerHint = dkimInfo?.found
        ? 'Coolify automático: la IP del servidor y la clave DKIM ya fueron extraídas. Solo copia estos registros en tu proveedor DNS (Cloudflare, Namecheap, etc.).'
        : 'Coolify / mismo servidor: la API usa el host interno "mail" por Docker. Publica los registros A, SPF, DMARC y DKIM en tu proveedor DNS.';
    } else if (host === publicMailHost) {
      providerHint =
        'cPanel / correo de hosting: cPanel gestiona SPF, DKIM y PTR automáticamente desde "Email Deliverability". Solo comprueba que aparezcan en verde.';
    } else {
      providerHint =
        'Si usas el SMTP del propio VPS, configura OpenDKIM y apunta SPF al hostname público del servidor.';
    }

    return {
      domain: d,
      providerHint,
      records,
      publicIp: publicIp || null,
      dkim: dkimInfo || { found: false, selector: 'mail', name: 'mail._domainkey' },
      publicMailHost,
      internalSmtpHost: isInternalCoolify ? 'mail' : host,
    };
  }

  async function suggestDnsRecordsAsync(domain, smtpHost) {
    const host = (smtpHost || '').toLowerCase();
    const isInternal = !host || isInternalSmtpHost(host);
    const publicIp = isInternal ? await detectPublicIp() : null;
    const dkim = isInternal ? readDkimRecord(domain) : null;
    return suggestDnsRecords(domain, smtpHost, { publicIp, dkim });
  }

  function normalizeDkimKey(txt) {
    if (!txt) return '';
    const m = String(txt).match(/p=([A-Za-z0-9+/=\s]+)/);
    return m ? m[1].replace(/\s+/g, '') : '';
  }

  function buildMergedSpf(existingSpf, { domain, publicIp }) {
    const publicMailHost = `mail.${domain}`;
    const additions = [];
    if (publicIp) additions.push(`ip4:${publicIp}`);
    additions.push(`a:${publicMailHost}`);

    if (!existingSpf) {
      return `v=spf1 ${additions.join(' ')} mx ~all`;
    }

    const tokens = existingSpf.trim().split(/\s+/);
    const qualifier = tokens.find((t) => /^[~?+-]all$/i.test(t)) || '~all';
    const body = tokens.filter((t) => !/^v=spf1$/i.test(t) && !/^[~?+-]all$/i.test(t));

    for (const add of additions.reverse()) {
      if (!body.some((t) => t.toLowerCase() === add.toLowerCase())) {
        body.unshift(add);
      }
    }

    return `v=spf1 ${body.join(' ')} ${qualifier === '-all' ? '~all' : qualifier}`;
  }

  function checkSpfAuthorizes(spfValue, { domain, publicIp, mxRecords = [] }) {
    if (!spfValue) return false;
    const lower = spfValue.toLowerCase();
    const publicMailHost = `mail.${domain}`.toLowerCase();

    if (publicIp && lower.includes(`ip4:${publicIp}`)) return true;
    if (lower.includes(`a:${publicMailHost}`)) return true;
    if (/\bmx\b/.test(lower) && mxRecords.some((m) => m.toLowerCase().includes(publicMailHost))) {
      return true;
    }
    return false;
  }

  function buildDeliverabilityReport(result, { domain, isInternal, expectedIp, dkimLocal }) {
    const publicMailHost = `mail.${domain}`;
    const targetIp = expectedIp || result.a.records[0] || null;
    const items = [];

    // 1. SPF (Crítico)
    const spfSuggested = isInternal
      ? buildMergedSpf(result.spf.records[0], { domain, publicIp: targetIp })
      : `v=spf1 a mx ~all`;

    if (!result.spf.found) {
      items.push({
        id: 'spf',
        title: 'Publicar registro SPF',
        severity: 'critical',
        ok: false,
        summary: 'No existe registro SPF en tu dominio. Sin SPF, Gmail y Outlook marcan los correos como sospechosos o spam.',
        current: null,
        action: `Crea un registro TXT en la raíz (@) de ${domain} con el siguiente valor:`,
        recordType: 'TXT',
        recordName: '@',
        suggestedValue: spfSuggested,
      });
    } else if (result.spf.duplicate) {
      items.push({
        id: 'spf',
        title: 'Corregir registros SPF duplicados',
        severity: 'critical',
        ok: false,
        summary: `Se detectaron ${result.spf.records.length} registros SPF. Tener más de un TXT v=spf1 invalida la comprobación SPF y envía los correos a spam.`,
        current: result.spf.records.join(' | '),
        action: 'Deja un único registro TXT SPF en la raíz (@) combinando todos tus emisores:',
        recordType: 'TXT',
        recordName: '@',
        suggestedValue: spfSuggested,
      });
    } else if (isInternal && !result.spf.authorizesServer) {
      items.push({
        id: 'spf',
        title: 'Autorizar tu servidor VPS en el SPF existente',
        severity: 'critical',
        ok: false,
        summary: 'Ya tienes un SPF publicado, pero NO incluye tu servidor VPS. Por eso Gmail considera el envío no autorizado y lo manda a spam.',
        current: result.spf.records[0],
        action: 'Edita tu registro TXT SPF actual en @ (sin crear uno duplicado) y reemplázalo por este valor combinado que mantiene tus otros servicios:',
        recordType: 'TXT',
        recordName: '@',
        suggestedValue: spfSuggested,
      });
    } else {
      items.push({
        id: 'spf',
        title: 'SPF válido y autorizando tu servidor',
        severity: 'critical',
        ok: true,
        summary: 'Tu dominio autoriza correctamente los envíos desde este servidor.',
        current: result.spf.records[0],
        action: null,
      });
    }

    // 2. DKIM (Crítico)
    const dkimName = `${result.dkim.selector}._domainkey`;
    if (!result.dkim.found) {
      items.push({
        id: 'dkim',
        title: 'Publicar firma digital DKIM',
        severity: 'critical',
        ok: false,
        summary: 'Sin DKIM los destinatarios no pueden comprobar que el correo fue firmado por tu servidor. Es uno de los filtros anti-spam más estrictos de Gmail.',
        current: null,
        action: dkimLocal?.found
          ? `Crea un registro TXT llamado ${dkimName} en tu DNS y pega exactamente esta clave generada por tu servidor:`
          : `Espera a que mail-init genere la clave y crea el registro TXT ${dkimName}.`,
        recordType: 'TXT',
        recordName: dkimName,
        suggestedValue: dkimLocal?.value || null,
      });
    } else if (dkimLocal?.found && !result.dkim.matchesLocal) {
      items.push({
        id: 'dkim',
        title: 'Actualizar clave DKIM (no coincide con el servidor)',
        severity: 'critical',
        ok: false,
        summary: 'Existe un registro DKIM en tu DNS, pero su clave pública no coincide con la que firma tu servidor actualmente.',
        current: result.dkim.records[0],
        action: `Actualiza el registro TXT ${dkimName} con la clave actual de tu servidor:`,
        recordType: 'TXT',
        recordName: dkimName,
        suggestedValue: dkimLocal.value,
      });
    } else {
      items.push({
        id: 'dkim',
        title: 'Firma DKIM publicada y verificada',
        severity: 'critical',
        ok: true,
        summary: dkimLocal?.found
          ? 'La clave pública en tu DNS coincide exactamente con la del servidor.'
          : 'Registro TXT DKIM detectado correctamente.',
        current: result.dkim.records[0],
        action: null,
      });
    }

    // 3. Registro A para mail.<domain> (Crítico en Coolify / SMTP propio)
    if (isInternal) {
      if (!result.a.ok) {
        items.push({
          id: 'a',
          title: `Apuntar ${publicMailHost} a tu VPS`,
          severity: 'critical',
          ok: false,
          summary: result.a.found
            ? `${publicMailHost} apunta a ${result.a.records.join(', ')}, pero la IP detectada de tu VPS es ${expectedIp}.`
            : `No existe el registro A para ${publicMailHost}. Es necesario para identificar tu servidor SMTP.`,
          current: result.a.records[0] || null,
          action: `Crea o actualiza el registro A llamado "mail" apuntando a tu IP (en Cloudflare usa nube gris / DNS only):`,
          recordType: 'A',
          recordName: 'mail',
          suggestedValue: targetIp || 'IP_PUBLICA_DEL_VPS',
        });
      } else {
        items.push({
          id: 'a',
          title: `Registro A (${publicMailHost}) correcto`,
          severity: 'critical',
          ok: true,
          summary: `${publicMailHost} apunta correctamente a la IP del servidor (${result.a.records[0]}).`,
          current: result.a.records[0],
          action: null,
        });
      }
    }

    // 4. DMARC (Muy importante)
    const dmarcSuggested = `v=DMARC1; p=none; rua=mailto:dmarc@${domain}; pct=100`;
    if (!result.dmarc.ok) {
      items.push({
        id: 'dmarc',
        title: result.dmarc.misplacedAtRoot
          ? 'Mover DMARC de la raíz (@) a _dmarc'
          : 'Publicar política DMARC en _dmarc',
        severity: 'high',
        ok: false,
        summary: result.dmarc.misplacedAtRoot
          ? 'Detectamos un registro v=DMARC1 en la raíz (@), pero los proveedores de correo lo ignoran ahí: debe ir en el subdominio _dmarc.'
          : 'Gmail y Yahoo exigen un registro DMARC en _dmarc para remitentes de dominio propio.',
        current: result.dmarc.misplacedAtRoot ? result.dmarc.misplacedValue : null,
        action: result.dmarc.misplacedAtRoot
          ? 'Crea un registro TXT con nombre "_dmarc" y borra el v=DMARC1 que está puesto en la raíz (@):'
          : 'Crea un registro TXT con nombre "_dmarc" y el siguiente valor:',
        recordType: 'TXT',
        recordName: '_dmarc',
        suggestedValue: dmarcSuggested,
      });
    } else {
      items.push({
        id: 'dmarc',
        title: 'Política DMARC activa en _dmarc',
        severity: 'high',
        ok: true,
        summary: 'Tu dominio publica correctamente su política DMARC.',
        current: result.dmarc.records[0],
        action: null,
      });
    }

    // 5. Reverse DNS / PTR (Muy importante en VPS propio)
    if (isInternal) {
      if (!result.ptr.ok) {
        items.push({
          id: 'ptr',
          title: 'Configurar Reverse DNS (PTR) en tu VPS',
          severity: 'high',
          ok: false,
          summary: result.ptr.records.length
            ? `Tu IP (${targetIp || 'VPS'}) resuelve en reversa a "${result.ptr.records[0]}" (genérico del proveedor) en vez de "${publicMailHost}". Gmail suele mandar a spam correos desde IPs con PTR genérico.`
            : `No se detectó un Reverse DNS (PTR) apuntando a ${publicMailHost}.`,
          current: result.ptr.records[0] || null,
          action: 'Asigna este valor PTR a la IP de tu VPS en el panel del proveedor (no se hace por SSH ni dentro del contenedor):',
          recordType: 'PTR',
          recordName: targetIp || 'IP VPS',
          suggestedValue: publicMailHost,
          howtoTitle: 'Cómo hacerlo (Contabo / VPS)',
          howto: [
            'No se cambia por consola SSH del servidor ni dentro del contenedor Docker/Coolify.',
            'El PTR lo controla el proveedor de la IP (en tu caso Contabo, por el hostname *.contaboserver.net).',
            'Entra al panel web de Contabo → Customer Control Panel.',
            'Ve a Reverse DNS Management (o “PTR / Reverse DNS” de tu VPS).',
            `Para la IP ${targetIp || 'de tu servidor'}, pon como hostname: ${publicMailHost}`,
            'Guarda y espera (puede tardar minutos u horas en propagar). Luego vuelve a comprobar DNS aquí.',
            'Si usas Hetzner/DigitalOcean/OVH: el mismo concepto, pero en su panel de Cloud → IP → Reverse DNS.',
          ],
        });
      } else {
        items.push({
          id: 'ptr',
          title: 'Reverse DNS (PTR) verificado',
          severity: 'high',
          ok: true,
          summary: `Tu IP resuelve correctamente en reversa a ${result.ptr.records[0]}.`,
          current: result.ptr.records[0],
          action: null,
        });
      }
    }

    const requiredItems = items.filter((i) => i.severity !== 'optional');
    const passed = requiredItems.filter((i) => i.ok).length;
    const total = requiredItems.length;
    const pendingCritical = requiredItems.filter((i) => !i.ok && i.severity === 'critical').length;
    const pendingHigh = requiredItems.filter((i) => !i.ok && i.severity === 'high').length;
    const percent = total ? Math.round((passed / total) * 100) : 100;
    const status = pendingCritical > 0 ? 'critical' : pendingHigh > 0 ? 'warning' : 'ready';

    // Sort: pending critical -> pending high -> ok items
    const sevWeight = { critical: 0, high: 1, optional: 2 };
    const sorted = [...items].sort((a, b) => {
      if (a.ok !== b.ok) return a.ok ? 1 : -1;
      return (sevWeight[a.severity] ?? 9) - (sevWeight[b.severity] ?? 9);
    });

    return {
      score: { passed, total, percent, status, pendingCritical, pendingHigh, pendingTotal: total - passed },
      items: sorted,
    };
  }

  function createPublicDnsResolver() {
    try {
      const resolver = new dns.Resolver({ timeout: 3000, tries: 2 });
      resolver.setServers(['1.1.1.1', '8.8.8.8', '1.0.0.1']);
      return resolver;
    } catch {
      return null;
    }
  }

  async function publicDnsLookup(resolver, method, target) {
    if (resolver) {
      try {
        return await resolver[method](target);
      } catch (err) {
        if (err && (err.code === 'ENODATA' || err.code === 'ENOTFOUND')) {
          throw err;
        }
      }
    }
    return dns[method](target);
  }

  async function checkDns(domain, { selector = 'mail', expectedIp = null, smtpHost = '' } = {}) {
    const d = extractDomain(domain);
    const isInternal = !smtpHost || isInternalSmtpHost(smtpHost);
    const dkimLocal = isInternal ? readDkimRecord(d) : null;
    const dkimSelector = dkimLocal?.selector || selector;
    const publicMailHost = `mail.${d}`;
    const resolver = createPublicDnsResolver();

    const result = {
      domain: d,
      a: { found: false, records: [], ok: false, expectedIp: expectedIp || null },
      spf: { found: false, records: [], ok: false, duplicate: false, authorizesServer: false },
      dkim: { found: false, records: [], ok: false, selector: dkimSelector, localReady: Boolean(dkimLocal?.found), matchesLocal: null },
      dmarc: { found: false, records: [], ok: false, misplacedAtRoot: false, misplacedValue: null },
      ptr: { found: false, records: [], ok: false, ip: expectedIp || null, expectedHost: publicMailHost },
      mx: { found: false, records: [], ok: false },
    };

    await Promise.all([
      (async () => {
        try {
          const ips = await publicDnsLookup(resolver, 'resolve4', publicMailHost);
          result.a.records = ips;
          result.a.found = ips.length > 0;
          result.a.ok = expectedIp ? ips.includes(expectedIp) : ips.length > 0;
        } catch {
          // missing A record for mail.<domain>
        }
      })(),
      (async () => {
        try {
          const txt = await publicDnsLookup(resolver, 'resolveTxt', d);
          const flat = txt.map((parts) => parts.join(''));
          const spf = flat.filter((r) => r.toLowerCase().startsWith('v=spf1'));
          result.spf.records = spf;
          result.spf.found = spf.length > 0;
          result.spf.duplicate = spf.length > 1;

          const rootDmarc = flat.find((r) => r.toLowerCase().startsWith('v=dmarc1'));
          if (rootDmarc) {
            result.dmarc.misplacedAtRoot = true;
            result.dmarc.misplacedValue = rootDmarc;
          }
        } catch {
          // no TXT / NXDOMAIN
        }
      })(),
      (async () => {
        try {
          const dkimTxt = await publicDnsLookup(resolver, 'resolveTxt', `${dkimSelector}._domainkey.${d}`);
          const flat = dkimTxt.map((parts) => parts.join(''));
          const dkim = flat.filter((r) => r.toLowerCase().includes('dkim1'));
          result.dkim.records = dkim;
          result.dkim.found = dkim.length > 0;
          if (dkimLocal?.found && dkim.length > 0) {
            const localKey = normalizeDkimKey(dkimLocal.value);
            const matches = dkim.some((rec) => normalizeDkimKey(rec) === localKey);
            result.dkim.matchesLocal = matches;
            result.dkim.ok = matches;
          } else {
            result.dkim.ok = dkim.length > 0;
          }
        } catch {
          // missing DKIM TXT
        }
      })(),
      (async () => {
        try {
          const dmarcTxt = await publicDnsLookup(resolver, 'resolveTxt', `_dmarc.${d}`);
          const flat = dmarcTxt.map((parts) => parts.join(''));
          const dmarc = flat.filter((r) => r.toLowerCase().startsWith('v=dmarc1'));
          result.dmarc.records = dmarc;
          result.dmarc.found = dmarc.length > 0;
          result.dmarc.ok = dmarc.length > 0;
        } catch {
          // missing DMARC
        }
      })(),
      (async () => {
        try {
          const mx = await publicDnsLookup(resolver, 'resolveMx', d);
          result.mx.records = mx
            .sort((a, b) => a.priority - b.priority)
            .map((m) => `${m.priority} ${m.exchange}`);
          result.mx.found = mx.length > 0;
          result.mx.ok = mx.length > 0;
        } catch {
          // missing MX
        }
      })(),
    ]);

    // Evaluate SPF authorization now that A and MX are resolved
    const targetIp = expectedIp || result.a.records[0] || null;
    if (result.spf.found && !result.spf.duplicate) {
      result.spf.authorizesServer = isInternal
        ? checkSpfAuthorizes(result.spf.records[0], { domain: d, publicIp: targetIp, mxRecords: result.mx.records })
        : true;
      result.spf.ok = result.spf.authorizesServer;
    }

    // Evaluate Reverse DNS (PTR) for internal/VPS SMTP
    result.ptr.ip = targetIp;
    if (isInternal && targetIp) {
      try {
        const hosts = await publicDnsLookup(resolver, 'reverse', targetIp);
        const cleanHosts = hosts.map((h) => h.replace(/\.$/, '').toLowerCase());
        result.ptr.records = cleanHosts;
        result.ptr.found = cleanHosts.length > 0;
        result.ptr.ok = cleanHosts.some((h) => h === publicMailHost.toLowerCase() || h.endsWith(`.${d}`));
      } catch {
        // no PTR record
      }
    } else if (!isInternal) {
      result.ptr.ok = true;
    }

    result.deliverability = buildDeliverabilityReport(result, {
      domain: d,
      isInternal,
      expectedIp: targetIp,
      dkimLocal,
    });

    return result;
  }

  function guessSmtpDefaults(provider) {
    const map = {
      custom: { host: '', port: 587, secure: false },
      cpanel: { host: '', port: 465, secure: true },
      gmail: { host: 'smtp.gmail.com', port: 587, secure: false },
      outlook: { host: 'smtp.office365.com', port: 587, secure: false },
      sendgrid: { host: 'smtp.sendgrid.net', port: 587, secure: false },
      mailgun: { host: 'smtp.mailgun.org', port: 587, secure: false },
      ses: { host: 'email-smtp.us-east-1.amazonaws.com', port: 587, secure: false },
      coolify: { host: 'mail', port: 587, secure: false },
    };
    return map[provider] || map.custom;
  }

  module.exports = {
    verifySmtp,
    sendMail,
    suggestDnsRecords,
    suggestDnsRecordsAsync,
    checkDns,
    createPublicDnsResolver,
    publicDnsLookup,
    detectPublicIp,
    readDkimRecord,
    guessSmtpDefaults,
    extractDomain,
  };
