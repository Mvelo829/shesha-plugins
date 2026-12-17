#!/usr/bin/env node
// push-mobile-form.mjs - create or replace a mobile form configuration on a Shesha backend,
// then read it back to prove the write landed.
//
// Usage:
//   node push-mobile-form.mjs <form.json> --backend <url> [--token-file <path>] [--dry-run]
//        [--module <name>] [--name <name>] [--label <text>] [--access <3|4|5>]
//
// Auth (first that applies): --token-file, env SHESHA_TOKEN, or env SHESHA_USER + SHESHA_PASSWORD.
// <form.json> is the import-file shape ({ module, name, label, markup:{components,formSettings} })
// or a bare markup (then --module, --name, --label are required).
//
// Targets the 0.45 API line (FormConfiguration/GetByName, Create, UpdateMarkup). On a 0.46+ backend
// GetByName is gone - use the shesha-developer-0-46 plugin's push path instead.
// Exit: 0 pushed and verified / 1 push or verification failed / 2 usage error.
// Credentials are never printed. Node 18+ (global fetch).

import fs from 'node:fs';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const has = (n) => argv.includes(`--${n}`);
const file = argv.find((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--'));

function die(msg, code = 2) { console.error(msg); process.exit(code); }

if (!file) die('usage: node push-mobile-form.mjs <form.json> --backend <url> [--token-file p] [--dry-run]');
const backend = (flag('backend') || process.env.SHESHA_BACKEND_URL || '').replace(/\/+$/, '');
if (!backend) die('missing --backend <url> (or SHESHA_BACKEND_URL)');

let doc;
try { doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')); }
catch (e) { die(`cannot read/parse ${file}: ${e.message}`); }

let markup = doc.markup ?? doc;
if (typeof markup === 'string') { try { markup = JSON.parse(markup); } catch { die('markup string is not valid JSON'); } }
if (!Array.isArray(markup.components)) die('markup has no components[] - mobile needs the nested tree');

const moduleName = flag('module') || doc.module;
const name = flag('name') || doc.name;
const label = flag('label') || doc.label || name;
const description = doc.description || label;
const access = flag('access') !== undefined ? Number(flag('access')) : undefined;
if (!moduleName || !name) die('module and name are required (in the file or via --module / --name)');

async function api(method, path, { query, body, token, headers = {} } = {}) {
  const url = new URL(backend + path);
  for (const [k, v] of Object.entries(query || {})) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON body */ }
  return { status: res.status, ok: res.ok, json, text };
}

async function getToken() {
  const tf = flag('token-file');
  if (tf) return fs.readFileSync(tf, 'utf8').trim();
  if (process.env.SHESHA_TOKEN) return process.env.SHESHA_TOKEN.trim();
  const user = process.env.SHESHA_USER, pass = process.env.SHESHA_PASSWORD;
  if (!user || !pass) die('no credentials: use --token-file, SHESHA_TOKEN, or SHESHA_USER + SHESHA_PASSWORD');
  const r = await api('POST', '/api/TokenAuth/Authenticate', { body: { userNameOrEmailAddress: user, password: pass } });
  const t = r.json?.result?.accessToken ?? r.json?.accessToken;
  if (!t) die(`authentication failed (HTTP ${r.status})`, 1);
  return t;
}

const LATEST = { 'sha-config-item-mode': 'latest' };

async function findForm(token) {
  const r = await api('GET', '/api/services/Shesha/FormConfiguration/GetByName', { query: { module: moduleName, name }, token, headers: LATEST });
  if (r.status === 404 && r.json === null) {
    die('FormConfiguration/GetByName returned 404 with no body - this may be a 0.46+ backend (endpoint removed). Use the shesha-developer-0-46 push path.', 1);
  }
  return r.json?.result ?? null;
}

async function main() {
  const token = await getToken();
  const existing = await findForm(token);
  console.log(`${moduleName}/${name}: ${existing ? `exists (id ${existing.id}, versionStatus ${existing.versionStatus})` : 'does not exist'}`);
  console.log(`components: ${markup.components.length} top-level; markup size ${JSON.stringify(markup).length} bytes`);

  if (has('dry-run')) { console.log(`dry run - would ${existing ? 'replace markup' : 'create then set markup'}`); return; }

  let id = existing?.id;
  if (!id) {
    const mods = await api('GET', '/api/services/app/Module/GetAll', { query: { maxResultCount: 1000 }, token });
    const items = mods.json?.result?.items ?? mods.json?.result ?? [];
    const mod = items.find((m) => m.name === moduleName);
    if (!mod) die(`module "${moduleName}" not found on the backend`, 1);
    const c = await api('POST', '/api/services/Shesha/FormConfiguration/Create', { token, body: { moduleId: mod.id, name, label, description } });
    id = c.json?.result?.id ?? (typeof c.json?.result === 'string' ? c.json.result : undefined);
    if (!id) die(`Create failed (HTTP ${c.status}): ${c.json?.error?.message ?? c.text.slice(0, 300)}`, 1);
    console.log(`created ${id}`);
  }

  const body = { id, markup: JSON.stringify(markup) };
  if (access !== undefined) { body.access = access; body.permissions = []; }
  const u = await api('PUT', '/api/services/Shesha/FormConfiguration/UpdateMarkup', { token, body });
  if (!u.ok || u.json?.success === false) die(`UpdateMarkup failed (HTTP ${u.status}): ${u.json?.error?.message ?? ''} ${u.json?.error?.details ?? ''}`, 1);

  // read-back - an independent read, not the PUT response
  const back = await findForm(token);
  if (!back?.markup) die('read-back returned no markup - push NOT verified', 1);
  const parsed = JSON.parse(back.markup);
  const same = JSON.stringify(parsed.components) === JSON.stringify(markup.components);
  console.log(`read-back: components ${same ? 'identical' : 'DIFFER'}; versionStatus ${back.versionStatus}; label "${back.label}"`);
  if (!same) die('read-back differs from what was sent - treat the push as failed', 1);
  if (back.versionStatus !== 3) {
    console.log('NOTE: form is saved but not Live (versionStatus != 3). Apps using sha-config-item-mode "live" will not see it until it is published in the Shesha admin.');
  }
  console.log(`OK ${moduleName}/${name} id=${id}`);
}

main().catch((e) => die(`unexpected error: ${e.message}`, 1));
