import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';

/**
 * @typedef {object} PublicUser
 * @property {string} id
 * @property {string} email
 * @property {string} name
 * @property {Date} createdAt
 */

/**
 * Hash a refresh token secret with SHA-256.
 * @param {string} secret
 * @returns {string}
 */
function hashToken(secret) {
  return createHash('sha256').update(secret).digest('hex');
}

/**
 * Strip sensitive fields from a User record.
 * @param {{ id: string, email: string, name: string, createdAt: Date }} user
 * @returns {PublicUser}
 */
function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role || 'USER',
    createdAt: user.createdAt,
  };
}

/**
 * Sign a short-lived JWT access token.
 * @param {PublicUser} user
 * @returns {string}
 */
function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role || 'USER' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_TTL }
  );
}

/**
 * Create AuthService with injected Prisma and Redis dependencies.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 * @param {import('ioredis').default} deps.redis
 */
export function createAuthService({ prisma, redis }) {
  const refreshTtlSeconds = env.REFRESH_TTL_DAYS * 24 * 60 * 60;

  /**
   * Issue and store a new refresh token in Redis.
   * @param {string} userId
   * @returns {Promise<string>}
   */
  async function issueRefreshToken(userId) {
    const tokenId = randomUUID();
    const secret = randomBytes(32).toString('hex');
    const key = `refresh:${userId}:${tokenId}`;
    await redis.set(key, hashToken(secret), 'EX', refreshTtlSeconds);
    return `${userId}.${tokenId}.${secret}`;
  }

  /**
   * Revoke all active refresh tokens for a user (reuse detection).
   * @param {string} userId
   */
  async function revokeAllUserSessions(userId) {
    const pattern = `refresh:${userId}:*`;
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== '0');
  }

  return {
    /**
     * Register a new user account.
     * @param {{ email: string, password: string, name: string }} input
     * @returns {Promise<PublicUser>}
     */
    async register({ email, password, name }) {
      const normalizedEmail = email.toLowerCase();
      const existing = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (existing) {
        throw new AppError('EMAIL_TAKEN', 409, 'Email is already registered');
      }

      const passwordHash = await argon2.hash(password);
      const user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          name,
        },
        select: {
          id: true,
          email: true,
          name: true,
          createdAt: true,
        },
      });
      return toPublicUser(user);
    },

    /**
     * Authenticate user and issue access + refresh tokens.
     * @param {{ email: string, password: string }} input
     * @returns {Promise<{ accessToken: string, refreshToken: string, user: PublicUser }>}
     */
    async login({ email, password }) {
      const normalizedEmail = email.toLowerCase();
      const user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      const valid = user ? await argon2.verify(user.passwordHash, password) : false;
      if (!user || !valid) {
        throw new AppError('UNAUTHORIZED', 401, 'Invalid email or password');
      }

      const publicUser = toPublicUser(user);
      const accessToken = signAccessToken(publicUser);
      const refreshToken = await issueRefreshToken(user.id);

      return { accessToken, refreshToken, user: publicUser };
    },

    /**
     * Rotate refresh token and detect token reuse.
     * @param {string | undefined} rawToken
     * @returns {Promise<{ accessToken: string, refreshToken: string, user: PublicUser }>}
     */
    async refresh(rawToken) {
      if (!rawToken || typeof rawToken !== 'string') {
        throw new AppError('UNAUTHORIZED', 401, 'Missing refresh token');
      }

      const parts = rawToken.split('.');
      if (parts.length !== 3) {
        throw new AppError('UNAUTHORIZED', 401, 'Invalid refresh token');
      }
      const [userId, tokenId, secret] = parts;

      const usedKey = `refresh:used:${tokenId}`;
      const wasUsed = await redis.get(usedKey);
      if (wasUsed) {
        await revokeAllUserSessions(userId);
        throw new AppError('UNAUTHORIZED', 401, 'Refresh token reuse detected');
      }

      const key = `refresh:${userId}:${tokenId}`;
      const storedHash = await redis.get(key);
      if (!storedHash) {
        throw new AppError('UNAUTHORIZED', 401, 'Invalid or expired refresh token');
      }

      const incomingHash = hashToken(secret);
      const valid =
        storedHash.length === incomingHash.length &&
        timingSafeEqual(Buffer.from(storedHash), Buffer.from(incomingHash));

      if (!valid) {
        throw new AppError('UNAUTHORIZED', 401, 'Invalid refresh token');
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, role: true, createdAt: true },
      });
      if (!user) {
        throw new AppError('UNAUTHORIZED', 401, 'User not found');
      }

      await redis.del(key);
      await redis.set(usedKey, '1', 'EX', refreshTtlSeconds);

      const publicUser = toPublicUser(user);
      const accessToken = signAccessToken(publicUser);
      const refreshToken = await issueRefreshToken(user.id);

      return { accessToken, refreshToken, user: publicUser };
    },

    /**
     * Revoke a refresh token on logout.
     * @param {string | undefined} rawToken
     */
    async logout(rawToken) {
      if (!rawToken || typeof rawToken !== 'string') {
        return;
      }
      const parts = rawToken.split('.');
      if (parts.length !== 3) {
        return;
      }
      const [userId, tokenId] = parts;
      await redis.del(`refresh:${userId}:${tokenId}`);
    },

    /**
     * Get user profile by id.
     * @param {string} userId
     * @returns {Promise<PublicUser>}
     */
    async getMe(userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, role: true, createdAt: true },
      });
      if (!user) {
        throw new AppError('UNAUTHORIZED', 401, 'User not found');
      }
      return toPublicUser(user);
    },
  };
}
