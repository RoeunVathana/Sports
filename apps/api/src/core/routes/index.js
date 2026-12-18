import { get } from '../db.js';
import { route } from '../lib.js';
import { authRoutes } from './auth.js';
import { shopRoutes } from './shop.js';
import { stadiumRoutes } from './stadium.js';
import { communityRoutes } from './community.js';
import { adminRoutes } from './admin.js';
import { aiRoutes } from './ai.js';
import { v1Routes } from './v1.js';
import { MEMBERSHIP_TIERS } from '../membership.js';

const configRoutes = [
  route('GET', '/api/health', () => ({ ok: true, club: 'Sunny Sport Club' })),
  route('GET', '/api/config', async () => {
    const coverRow = await get("SELECT value FROM site_settings WHERE key = 'hero_cover'").catch(() => null);
    return {
      clubName: 'Sunny Sport Club',
      currency: process.env.CURRENCY || 'USD',
      aiEnabled: true,
      aiMode: process.env.OPENAI_API_KEY ? 'llm' : 'local',
      languages: ['en', 'km'],
      membershipTiers: MEMBERSHIP_TIERS,
      clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY || '',
      googleAuthEnabled: Boolean(process.env.CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY),
      heroCover: coverRow ? coverRow.value : ''
    };
  })
];

export const routes = [
  ...configRoutes,
  ...authRoutes,
  ...shopRoutes,
  ...stadiumRoutes,
  ...communityRoutes,
  ...adminRoutes,
  ...aiRoutes,
  ...v1Routes
];
