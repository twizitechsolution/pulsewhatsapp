import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '@pulse/db';
import { loginSchema } from '@pulse/shared';
import { authRateLimiter } from '../middleware/errorHandler';
import { requireAuth, signAuthToken } from '../middleware/auth';

export const authRouter = Router();

authRouter.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: parsed.email.toLowerCase().trim() } });

    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const match = await bcrypt.compare(parsed.password, user.passwordHash);
    if (!match) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const authUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
    const token = signAuthToken(authUser);

    res.json({ token, user: authUser });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user });
});
