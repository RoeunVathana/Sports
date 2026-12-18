import { All, Controller, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { routes } from './core/routes/index.js';
import { ApiError, matchRoute, rateLimit, ROLE_RANK, sessionUser } from './core/lib.js';
import { ready } from './core/db.js';

@Controller('api')
export class ApiController {
  @All('*')
  async dispatch(@Req() req: Request, @Res() res: Response) {
    try {
      await ready();
      const url = new URL(req.originalUrl, 'http://localhost');
      const parts = url.pathname.split('/').filter(Boolean);
      const match = matchRoute(routes, req.method, parts);
      if (!match) {
        return res.status(404).json({ error: 'API endpoint not found.' });
      }

      const forwarded = (process.env.VERCEL || process.env.TRUST_PROXY === '1')
        ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
        : '';
      const ip = forwarded || req.socket?.remoteAddress || 'unknown';
      rateLimit(`api:${ip}`, 600, 60_000);

      const user: any = await sessionUser(req);
      const need = match.route.auth;
      if (need) {
        if (!user) throw new ApiError(401, 'Please sign in first.');
        if (need !== 'user' && (ROLE_RANK[user.role] ?? -1) < ROLE_RANK[need]) {
          throw new ApiError(403, 'You do not have permission for this action.');
        }
      }

      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const ctx = {
        req,
        res,
        params: match.params,
        query: url.searchParams,
        body,
        user,
        ip,
        status: 200
      };

      const data = await match.route.handler(ctx);
      if (res.writableEnded) return;
      res.setHeader('Cache-Control', 'no-store');
      return res.status(ctx.status).json(data ?? { ok: true });
    } catch (err: any) {
      if (res.writableEnded) return;
      if (err instanceof ApiError) {
        return res.status(err.status).json({ error: err.message });
      }
      console.error(err);
      return res.status(500).json({ error: 'Something went wrong on the server.' });
    }
  }
}
