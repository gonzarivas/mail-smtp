const http = require('http');
const https = require('https');
const { extractDomain } = require('./mail');

function normalizeCpanelUrl(rawUrl) {
  let u = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!u) throw new Error('URL de cPanel requerida');
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  const parsed = new URL(u);
  if (!parsed.port) parsed.port = parsed.protocol === 'http:' ? '2082' : '2083';
  return `${parsed.protocol}//${parsed.host}`;
}

function decodeB64(val) {
  if (!val) return '';
  try {
    return Buffer.from(String(val), 'base64').toString('utf8');
  } catch {
    return String(val);
  }
}

function parseZoneRecord(raw) {
  const dname = raw.dname_b64 ? decodeB64(raw.dname_b64) : (raw.dname || raw.name || '');
  let dataArr = [];
  if (Array.isArray(raw.data_b64)) {
    dataArr = raw.data_b64.map(decodeB64);
  } else if (Array.isArray(raw.data)) {
    dataArr = raw.data.map(String);
  } else if (raw.data) {
    dataArr = [String(raw.data)];
  }
  return {
    lineIndex: raw.line_index ?? raw.line ?? null,
    type: String(raw.record_type || raw.type || '').toUpperCase(),
    dname: dname.trim(),
    ttl: Number(raw.ttl) || 14400,
    data: dataArr,
    text: dataArr.join(''),
  };
}

function requestJson(urlString, { method, headers, body, allowSelfSigned = false, timeoutMs = 15000 }) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlString);
    const transport = parsed.protocol === 'http:' ? http : https;
    const req = transport.request(
      parsed,
      {
        method,
        headers,
        timeout: timeoutMs,
        ...(parsed.protocol === 'https:' ? { rejectUnauthorized: !allowSelfSigned } : {}),
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(raw); } catch { }
          resolve({ status: res.statusCode || 0, ok: res.statusCode >= 200 && res.statusCode < 300, json, raw });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(Object.assign(new Error('Tiempo de espera agotado al conectar con cPanel.'), { code: 'ETIMEDOUT' }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function callCpanelUapi({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, moduleName, funcName, params = {}, method = 'GET' }) {
  const base = normalizeCpanelUrl(cpanelUrl);
  const authHeader = `cpanel ${String(cpanelUser || '').trim()}:${String(cpanelToken || '').trim()}`;
  const endpoint = `${base}/execute/${moduleName}/${funcName}`;

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) {
      v.forEach((item) => qs.append(k, String(item)));
    } else if (v !== undefined && v !== null) {
      qs.append(k, String(v));
    }
  }
  const serialized = qs.toString();

  const headers = {
    Authorization: authHeader,
    Accept: 'application/json',
  };
  let url = endpoint;
  let body = null;
  if (method === 'GET') {
    if (serialized) url = `${endpoint}?${serialized}`;
  } else {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    headers['Content-Length'] = Buffer.byteLength(serialized);
    body = serialized;
  }

  let res;
  try {
    res = await requestJson(url, { method, headers, body, allowSelfSigned });
  } catch (err) {
    if (err.code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || err.code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || err.code === 'ERR_TLS_CERT_ALTNAME_INVALID') {
      throw new Error('Certificado SSL de cPanel no coincide con el host/IP. Activa "Permitir SSL autofirmado / acceso por IP" o usa el hostname SSL de tu hosting.');
    }
    throw err;
  }

  if (!res.ok || !res.json) {
    throw new Error(`cPanel respondió con HTTP ${res.status}. Revisa URL, puerto 2083, usuario y API Token.`);
  }

  const result = res.json.result || res.json;
  if (Number(result.status) === 0 || (Array.isArray(result.errors) && result.errors.length)) {
    const msg = (result.errors || []).join('; ') || 'Error al ejecutar operación en cPanel';
    throw new Error(msg);
  }

  return result;
}

async function fetchCpanelZone({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, domain }) {
  const zone = extractDomain(domain);
  if (!zone) throw new Error('Dominio inválido');

  const result = await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'DNS',
    funcName: 'parse_zone',
    params: { zone },
    method: 'GET',
  });

  const rawList = Array.isArray(result.data)
    ? result.data
    : Array.isArray(result.data?.record)
      ? result.data.record
      : [];

  const records = rawList.map(parseZoneRecord);
  const soa = records.find((r) => r.type === 'SOA');
  const serial = soa?.data?.[2] ? String(soa.data[2]) : null;

  return { zone, serial, records };
}

function toCpanelDname(recordName, zone) {
  const n = String(recordName || '').trim().replace(/\.$/, '');
  if (!n || n === '@' || n.toLowerCase() === zone.toLowerCase()) {
    return `${zone}.`;
  }
  const suffix = `.${zone}`.toLowerCase();
  if (n.toLowerCase().endsWith(suffix)) {
    return `${n}.`;
  }
  return n;
}

function matchesDname(existingDname, recordName, zone) {
  const norm = (s) => String(s || '').trim().toLowerCase().replace(/\.$/, '');
  const e = norm(existingDname);
  const target =
    !recordName || recordName === '@' || norm(recordName) === zone.toLowerCase()
      ? zone.toLowerCase()
      : norm(recordName).endsWith(`.${zone.toLowerCase()}`)
        ? norm(recordName)
        : `${norm(recordName)}.${zone.toLowerCase()}`;
  return e === target;
}

function splitTxtChunks(val) {
  const str = String(val || '');
  if (str.length <= 255) return [str];
  const chunks = [];
  for (let i = 0; i < str.length; i += 255) {
    chunks.push(str.slice(i, i + 255));
  }
  return chunks;
}

async function testCpanelConnection({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, domain }) {
  const { zone, serial, records } = await fetchCpanelZone({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    domain,
  });
  return {
    ok: true,
    zone,
    serial,
    recordCount: records.length,
    message: `Conectado a cPanel correctamente. Zona ${zone} encontrada (${records.length} registros).`,
  };
}

/**
 * Applies Dispatch's recommended A, SPF, DKIM and DMARC records to a cPanel DNS zone
 * using DNS::parse_zone + DNS::mass_edit_zone (updates existing records safely without duplicating).
 */
async function syncDnsToCpanel({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, domain, records }) {
  const { zone, serial, records: existing } = await fetchCpanelZone({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    domain,
  });

  if (!serial) {
    throw new Error(`No se encontró el registro SOA/serial para la zona ${zone} en cPanel.`);
  }

  const adds = [];
  const edits = [];
  const removes = [];
  const summary = [];

  for (const rec of records) {
    // Skip MX (optional) and placeholder values
    if (rec.type === 'MX') continue;
    if (!rec.value || rec.value === 'IP_PUBLICA_DEL_VPS') continue;

    const dname = toCpanelDname(rec.name, zone);
    const data = rec.type === 'TXT' ? splitTxtChunks(rec.value) : [rec.value];
    let match = null;

    if (rec.type === 'A') {
      match = existing.find((e) => e.type === 'A' && matchesDname(e.dname, rec.name, zone));
    } else if (rec.type === 'TXT' && rec.label === 'SPF') {
      const spfs = existing.filter(
        (e) => e.type === 'TXT' && matchesDname(e.dname, '@', zone) && e.text.toLowerCase().startsWith('v=spf1')
      );
      match = spfs[0] || null;
      // Clean duplicate SPF lines if any
      for (const extra of spfs.slice(1)) {
        if (extra.lineIndex !== null) removes.push(extra.lineIndex);
      }
    } else if (rec.type === 'TXT' && rec.label === 'DKIM') {
      match = existing.find(
        (e) => e.type === 'TXT' && matchesDname(e.dname, rec.name, zone) && e.text.toLowerCase().includes('dkim1')
      );
    } else if (rec.type === 'TXT' && rec.label === 'DMARC') {
      match = existing.find(
        (e) => e.type === 'TXT' && matchesDname(e.dname, '_dmarc', zone) && e.text.toLowerCase().startsWith('v=dmarc1')
      );
      // Remove misplaced DMARC at root (@) if present
      const misplaced = existing.filter(
        (e) => e.type === 'TXT' && matchesDname(e.dname, '@', zone) && e.text.toLowerCase().startsWith('v=dmarc1')
      );
      for (const bad of misplaced) {
        if (bad.lineIndex !== null) {
          removes.push(bad.lineIndex);
          summary.push('Eliminado DMARC mal ubicado en @');
        }
      }
    }

    if (match && match.lineIndex !== null) {
      edits.push(JSON.stringify({
        line_index: match.lineIndex,
        dname,
        ttl: match.ttl || 14400,
        record_type: rec.type,
        data,
      }));
      summary.push(`Actualizado ${rec.label || rec.type} (${rec.name})`);
    } else {
      adds.push(JSON.stringify({
        dname,
        ttl: 14400,
        record_type: rec.type,
        data,
      }));
      summary.push(`Creado ${rec.label || rec.type} (${rec.name})`);
    }
  }

  if (!adds.length && !edits.length && !removes.length) {
    return {
      ok: true,
      zone,
      added: 0,
      edited: 0,
      removed: 0,
      summary: ['No hubo cambios pendientes para aplicar.'],
    };
  }

  const params = { zone, serial };
  if (adds.length) params.add = adds;
  if (edits.length) params.edit = edits;
  if (removes.length) params.remove = removes;

  await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'DNS',
    funcName: 'mass_edit_zone',
    params,
    method: 'POST',
  });

  return {
    ok: true,
    zone,
    added: adds.length,
    edited: edits.length,
    removed: removes.length,
    summary,
  };
}

async function listCpanelDomains({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, includeSubdomains = false }) {
  const result = await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'DomainInfo',
    funcName: 'list_domains',
    params: { hide_temporary_domains: 1 },
    method: 'GET',
  });

  const data = result.data || {};
  const set = new Set();
  if (data.main_domain) set.add(String(data.main_domain).toLowerCase());
  const keys = includeSubdomains ? ['addon_domains', 'parked_domains', 'sub_domains'] : ['addon_domains', 'parked_domains'];
  for (const key of keys) {
    if (Array.isArray(data[key])) {
      data[key].forEach((d) => {
        if (d) set.add(String(d).toLowerCase());
      });
    }
  }
  return [...set];
}

async function listCpanelEmails({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false }) {
  const result = await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'Email',
    funcName: 'list_pops_with_disk',
    params: { get_restrictions: 1 },
    method: 'GET',
  });

  const rows = Array.isArray(result.data) ? result.data : [];
  return rows
    .filter((r) => r && (r.email || (r.user && r.domain)) && r.user !== 'Main Account')
    .map((r) => {
      const email = String(r.email || `${r.user}@${r.domain}`).toLowerCase();
      const [localPart, domPart] = email.split('@');
      const quotaRaw = r.diskquota ?? r._diskquota ?? 0;
      const unlimited =
        String(quotaRaw).toLowerCase() === 'unlimited' || Number(quotaRaw) === 0;
      const diskUsedMb =
        r.diskused !== undefined
          ? Number(r.diskused)
          : r._diskused !== undefined
            ? Math.round((Number(r._diskused) / (1024 * 1024)) * 10) / 10
            : 0;
      const diskQuotaMb = unlimited
        ? null
        : Number(r.diskquota) || Math.round(Number(r._diskquota || 0) / (1024 * 1024));

      return {
        email,
        user: r.user || localPart,
        domain: (r.domain || domPart || '').toLowerCase(),
        diskUsedMb: Number.isFinite(diskUsedMb) ? diskUsedMb : 0,
        diskQuotaMb: Number.isFinite(diskQuotaMb) ? diskQuotaMb : null,
        unlimited,
        suspendedOutgoing: Boolean(Number(r.suspended_outgoing)),
        suspendedLogin: Boolean(Number(r.suspended_login)),
      };
    })
    .sort((a, b) => a.email.localeCompare(b.email));
}

async function createCpanelEmail({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, email, domain, password, quota = 500 }) {
  const local = String(email || '').trim().split('@')[0];
  const dom = extractDomain(domain || email);
  if (!local || !dom) throw new Error('Usuario y dominio son requeridos');
  if (!password || String(password).length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres');

  await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'Email',
    funcName: 'add_pop',
    params: {
      email: local,
      domain: dom,
      password,
      quota: Number(quota) >= 0 ? Number(quota) : 500,
    },
    method: 'POST',
  });

  return {
    ok: true,
    email: `${local}@${dom}`.toLowerCase(),
    user: local,
    domain: dom,
  };
}

async function changeCpanelEmailPassword({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, email, domain, password }) {
  const full = String(email || '').trim();
  const local = full.includes('@') ? full.split('@')[0] : full;
  const dom = extractDomain(domain || full);
  if (!local || !dom) throw new Error('Correo y dominio requeridos');
  if (!password || String(password).length < 6) throw new Error('La nueva contraseña debe tener al menos 6 caracteres');

  await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'Email',
    funcName: 'passwd_pop',
    params: {
      email: local,
      domain: dom,
      password,
    },
    method: 'POST',
  });

  return { ok: true, email: `${local}@${dom}`.toLowerCase() };
}

async function deleteCpanelEmail({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, email, domain }) {
  const full = String(email || '').trim();
  const local = full.includes('@') ? full.split('@')[0] : full;
  const dom = extractDomain(domain || full);
  if (!local || !dom) throw new Error('Correo y dominio requeridos');

  await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'Email',
    funcName: 'delete_pop',
    params: {
      email: `${local}@${dom}`.toLowerCase(),
      domain: dom,
    },
    method: 'POST',
  });

  return { ok: true, email: `${local}@${dom}`.toLowerCase() };
}

async function getCpanelClientSettings({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, email }) {
  const full = String(email || '').trim().toLowerCase();
  const dom = extractDomain(full);
  const fallback = {
    smtpHost: `mail.${dom}`,
    smtpPort: 465,
    smtpSecure: true,
  };

  try {
    const result = await callCpanelUapi({
      cpanelUrl,
      cpanelUser,
      cpanelToken,
      allowSelfSigned,
      moduleName: 'Email',
      funcName: 'get_client_settings',
      params: { email: full },
      method: 'GET',
    });
    const d = result.data || {};
    const host = d.mailserver || d.ssl_host || d.smtp_host || d.hostname || fallback.smtpHost;
    const port = Number(d.smtp_port || d.smtps_port || 465);
    const imapPort = Number(d.imap_port || d.imaps_port || 993);
    return {
      smtpHost: String(host).trim() || fallback.smtpHost,
      smtpPort: Number.isFinite(port) && port > 0 ? port : 465,
      smtpSecure: port === 465,
      imapHost: String(host).trim() || fallback.smtpHost,
      imapPort: Number.isFinite(imapPort) && imapPort > 0 ? imapPort : 993,
      imapSecure: imapPort === 993,
    };
  } catch {
    return {
      ...fallback,
      imapHost: fallback.smtpHost,
      imapPort: 993,
      imapSecure: true,
    };
  }
}

async function listCpanelForwarders({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, domain = '' }) {
  const params = {};
  const dom = extractDomain(domain);
  if (dom) params.domain = dom;
  const result = await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'Email',
    funcName: 'list_forwarders',
    params,
    method: 'GET',
  });
  const rows = Array.isArray(result.data) ? result.data : [];
  return rows.map((r) => ({
    email: String(r.dest || '').toLowerCase(),
    forwardTo: String(r.forward || '').toLowerCase(),
  }));
}

async function addCpanelForwarder({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, email, domain, forwardTo }) {
  const full = String(email || '').trim().toLowerCase();
  const local = full.includes('@') ? full.split('@')[0] : full;
  const dom = extractDomain(domain || full);
  const target = String(forwardTo || '').trim().toLowerCase();
  if (!local || !dom || !target) throw new Error('Correo origen, dominio y destino son requeridos');

  await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'Email',
    funcName: 'add_forwarder',
    params: {
      domain: dom,
      email: `${local}@${dom}`,
      fwdopt: 'fwd',
      fwdemail: target,
    },
    method: 'POST',
  });
  return { ok: true, email: `${local}@${dom}`, forwardTo: target };
}

async function deleteCpanelForwarder({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, email, forwardTo }) {
  const full = String(email || '').trim().toLowerCase();
  const target = String(forwardTo || '').trim().toLowerCase();
  if (!full || !target) throw new Error('Correo origen y destino requeridos');

  await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'Email',
    funcName: 'delete_forwarder',
    params: {
      address: full,
      forwarder: target,
    },
    method: 'POST',
  });
  return { ok: true, email: full, forwardTo: target };
}

async function enableCpanelDkim({ cpanelUrl, cpanelUser, cpanelToken, allowSelfSigned = false, domain }) {
  const dom = extractDomain(domain);
  if (!dom) throw new Error('Dominio requerido');

  await callCpanelUapi({
    cpanelUrl,
    cpanelUser,
    cpanelToken,
    allowSelfSigned,
    moduleName: 'EmailAuth',
    funcName: 'enable_dkim',
    params: { domain: dom },
    method: 'POST',
  });

  return { ok: true, domain: dom, message: `DKIM activado en cPanel para ${dom}.` };
}

module.exports = {
  normalizeCpanelUrl,
  testCpanelConnection,
  syncDnsToCpanel,
  listCpanelDomains,
  listCpanelEmails,
  createCpanelEmail,
  changeCpanelEmailPassword,
  deleteCpanelEmail,
  getCpanelClientSettings,
  enableCpanelDkim,
  listCpanelForwarders,
  addCpanelForwarder,
  deleteCpanelForwarder,
};
