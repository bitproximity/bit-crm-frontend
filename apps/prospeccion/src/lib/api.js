import { supabase } from './supabase';

export const API_URL = import.meta.env.VITE_API_URL || 'https://bit-crm-backend-production.up.railway.app';
export const CRM_URL = 'https://crm.bitproximity.com';

export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

async function token(force = false) {
  if (force) { const { data } = await supabase.auth.refreshSession(); return data?.session?.access_token; }
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token;
}

async function request(path, { method = 'GET', body } = {}, retried = false) {
  const t = await token(retried);
  const res = await fetch(`${API_URL}/api/engine${path}`, {
    method,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', Authorization: t ? `Bearer ${t}` : '' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && !retried) return request(path, { method, body }, true);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Error ${res.status}`, res.status, data.code);
  return data;
}

export const api = {
  config: () => request('/config'),
  saveBrands: (brands) => request('/brands', { method: 'PUT', body: { brands } }),
  search: (body) => request('/search', { method: 'POST', body }),
  addLeads: (brand, candidates) => request('/leads', { method: 'POST', body: { brand, candidates } }),
  leads: (params = {}) => request(`/leads?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  lead: (id) => request(`/leads/${id}`),
  updateLead: (id, patch) => request(`/leads/${id}`, { method: 'PATCH', body: patch }),
  deleteLead: (id) => request(`/leads/${id}`, { method: 'DELETE' }),
  reveal: (id, provider, withPhone) => request(`/leads/${id}/reveal`, { method: 'POST', body: { provider, withPhone: !!withPhone } }),
  decisionMakers: (id) => request(`/leads/${id}/decision-makers`, { method: 'POST', body: {} }),
  generate: (id, body) => request(`/leads/${id}/generate`, { method: 'POST', body }),
  sendEmail: (id, body) => request(`/leads/${id}/send-email`, { method: 'POST', body }),
  touch: (id, body) => request(`/leads/${id}/touch`, { method: 'POST', body }),
  skip: (id, days) => request(`/leads/${id}/skip`, { method: 'POST', body: { days } }),
  pushCrm: (id, body) => request(`/leads/${id}/push-crm`, { method: 'POST', body }),
  today: (params = {}) => request(`/today?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`),
  stats: (days = 30) => request(`/stats?days=${days}`),
  crmLists: () => request('/crm-lists'),
  importCrm: (brand, tagId) => request('/import-crm', { method: 'POST', body: { brand, tagId } }),
  revealBulk: (ids, provider, withPhone) => request('/leads/reveal-bulk', { method: 'POST', body: { ids, provider, withPhone: !!withPhone } }),
  syncCrm: () => request('/sync-crm', { method: 'POST' }),
  lushaUsage: () => request('/lusha-usage'),
  previewBrands: (id, body) => request(`/leads/${id}/preview-brands`, { method: 'POST', body }),
  checkReplies: () => request('/check-replies', { method: 'POST' }),
  savedSearches: () => request('/saved-searches'),
  saveSearch: (body) => request('/saved-searches', { method: 'POST', body }),
  savedRan: (id, body) => request(`/saved-searches/${id}/ran`, { method: 'POST', body }),
  deleteSaved: (id) => request(`/saved-searches/${id}`, { method: 'DELETE' }),
};
