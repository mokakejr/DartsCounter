const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseError(res, url) {
  const err = new Error(`HTTP ${res.status} on ${url}`);
  err.status = res.status;
  try {
    err.detail = (await res.json()).detail;
  } catch {
    // no JSON body — leave err.detail undefined
  }
  return err;
}

// Une mise en ligne coupe le serveur quelques secondes : on redemande avant d'abandonner.
const RETRIES = [500, 1500, 3000];
async function patient(url, options) {
  for (const wait of RETRIES) {
    const res = await fetch(url, options).catch(() => null);
    if (res && ![502, 503, 504].includes(res.status)) return res;
    await new Promise(done => setTimeout(done, wait));
  }
  return fetch(url, options);
}

export async function apiGet(path, params = {}, token = null) {
  const url = new URL(path, API_URL);
  for (const [key, value] of Object.entries(params)) {
    // Une liste se répète : ?league_id=a&league_id=b
    for (const v of [value].flat()) if (v !== undefined && v !== null) url.searchParams.append(key, v);
  }
  const res = await patient(url, { cache: 'no-store', headers: authHeaders(token) });
  if (!res.ok) throw await parseError(res, url);
  return res.json();
}

/** Un fichier du serveur, tel quel. */
export async function apiFile(path) {
  const res = await patient(new URL(path, API_URL), {});
  if (!res.ok) throw await parseError(res, path);
  return res.blob();
}

export async function apiPost(path, body, token = null) {
  const url = new URL(path, API_URL);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await parseError(res, url);
  return res.status === 204 ? null : res.json();
}

export async function apiPatch(path, body, token = null) {
  const url = new URL(path, API_URL);
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await parseError(res, url);
  return res.status === 204 ? null : res.json();
}

export async function apiDelete(path, token = null) {
  const url = new URL(path, API_URL);
  const res = await fetch(url, { method: 'DELETE', headers: authHeaders(token) });
  if (!res.ok) throw await parseError(res, url);
  return null;
}

// Multipart upload — `params` go on the query string (e.g. ?slot=avatar),
// the file itself goes in the form body alongside the auth header.
export async function apiUpload(path, params, file, token = null) {
  const url = new URL(path, API_URL);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, value);
  }
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(url, { method: 'POST', headers: authHeaders(token), body: form });
  if (!res.ok) throw await parseError(res, url);
  return res.json();
}
