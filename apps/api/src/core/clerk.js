import { createClerkClient, verifyToken } from '@clerk/backend';
import { ApiError } from './lib.js';

let cachedClient = null;
let cachedSecret = '';

function getClerkClient(secretKey) {
  if (cachedClient && cachedSecret === secretKey) return cachedClient;
  cachedSecret = secretKey;
  cachedClient = createClerkClient({ secretKey });
  return cachedClient;
}

function pickVerifiedEmail(clerkUser) {
  const addresses = Array.isArray(clerkUser?.emailAddresses) ? clerkUser.emailAddresses : [];
  const primary = addresses.find((a) => a.id === clerkUser.primaryEmailAddressId);
  if (primary?.verification?.status === 'verified' && primary.emailAddress) {
    return primary.emailAddress.trim().toLowerCase();
  }
  const verified = addresses.find((a) => a.verification?.status === 'verified' && a.emailAddress);
  return verified?.emailAddress ? verified.emailAddress.trim().toLowerCase() : '';
}

/**
 * Verify a Clerk session JWT and return the user's verified email and identity.
 * @param {string} token
 * @param {object} [deps] Optional overrides for testing.
 */
export async function verifyClerkSession(token, deps = {}) {
  const secretKey = deps.secretKey ?? process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    throw new ApiError(503, 'Google sign-in is not configured on the server.');
  }

  let claims;
  try {
    const verify = deps.verifyToken ?? verifyToken;
    claims = await verify(token, { secretKey });
  } catch {
    throw new ApiError(401, 'Your Google sign-in session could not be verified. Please try again.');
  }

  const clerkId = claims?.sub;
  if (!clerkId) {
    throw new ApiError(401, 'Invalid Clerk session token.');
  }

  let clerkUser;
  try {
    const client = deps.clerkClient ?? getClerkClient(secretKey);
    clerkUser = await client.users.getUser(clerkId);
  } catch {
    throw new ApiError(401, 'Could not load your Google account profile from Clerk.');
  }

  const email = pickVerifiedEmail(clerkUser);
  if (!email) {
    throw new ApiError(400, 'Your Google account must have a verified email address.');
  }

  const fullName = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim();
  const displayName = (fullName || clerkUser.username || email.split('@')[0] || 'Sunny Member').slice(0, 50);

  return { clerkId, email, displayName };
}
