export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const money = (cents, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format((cents || 0) / 100);

export function hourLabel(h) {
  const hr = ((Number(h) % 24) + 24) % 24;
  const suffix = hr >= 12 ? 'PM' : 'AM';
  const display = hr % 12 || 12;
  return `${display}:00 ${suffix}`;
}

export function isoDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return iso;
  }
}

let clerkLoadPromise = null;

function clerkScriptUrl(pk) {
  try {
    const encoded = pk.split('_').slice(2).join('_');
    const decoded = atob(encoded.replace(/-/g, '+').replace(/_/g, '/')).replace(/\$$/, '');
    if (/^[a-z0-9.-]+$/i.test(decoded)) return `https://${decoded}/npm/@clerk/clerk-js@latest/dist/clerk.browser.js`;
  } catch { /* fallback */ }
  return 'https://cdn.jsdelivr.net/npm/@clerk/clerk-js@latest/dist/clerk.browser.js';
}

export async function loadClerk(pk) {
  if (!pk) throw new Error('Google sign-in is not configured yet. Add CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY to .env.local.');
  if (window.Clerk?.loaded) return window.Clerk;
  if (clerkLoadPromise) return clerkLoadPromise;
  clerkLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.clerkPublishableKey = pk;
    script.src = clerkScriptUrl(pk);
    script.onload = async () => {
      try {
        if (!window.Clerk.loaded) await window.Clerk.load();
        resolve(window.Clerk);
      } catch (err) {
        clerkLoadPromise = null;
        reject(err);
      }
    };
    script.onerror = () => {
      clerkLoadPromise = null;
      reject(new Error('Could not load Clerk Google sign-in.'));
    };
    document.head.appendChild(script);
  });
  return clerkLoadPromise;
}

export async function startGoogleSignIn(pk) {
  const clerk = await loadClerk(pk);
  if (clerk.session) {
    const token = await clerk.session.getToken();
    const data = await api('/api/auth/clerk', { method: 'POST', body: { token } });
    return { user: data.user };
  }
  const redirectUrl = `${location.origin}/sso-callback`;
  await clerk.client.signIn.authenticateWithRedirect({
    strategy: 'oauth_google',
    redirectUrl,
    redirectUrlComplete: redirectUrl
  });
  return { redirected: true };
}

export async function completeGoogleSignIn(pk) {
  const clerk = await loadClerk(pk);
  if (!clerk.session) {
    try { await clerk.handleRedirectCallback(); } catch { /* handled */ }
  }
  const token = await clerk.session?.getToken();
  if (!token) throw new Error('Google sign-in did not return an active session.');
  const data = await api('/api/auth/clerk', { method: 'POST', body: { token } });
  return data.user;
}
