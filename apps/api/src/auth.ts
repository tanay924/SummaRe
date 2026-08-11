import { getAuth } from 'firebase-admin/auth';
import type { FastifyRequest } from 'fastify';
import { ServiceError } from './errors.js';
import { getFirebaseAdminApp } from './firebase-admin.js';

export type AuthIdentity = {
  id: string;
  isAnonymous: boolean;
};

export interface AuthVerifier {
  verify(request: FastifyRequest): Promise<AuthIdentity>;
}

export class DisabledAuthVerifier implements AuthVerifier {
  async verify(request: FastifyRequest): Promise<AuthIdentity> {
    return { id: `local:${request.ip}`, isAnonymous: true };
  }
}

export class FirebaseAuthVerifier implements AuthVerifier {
  async verify(request: FastifyRequest): Promise<AuthIdentity> {
    const authorization = request.headers.authorization;
    const match = authorization?.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) {
      throw new ServiceError({
        message: 'Secure access could not be verified. Reopen the extension and try again.',
        statusCode: 401,
        code: 'AUTH_REQUIRED',
      });
    }

    try {
      const decoded = await getAuth(getFirebaseAdminApp()).verifyIdToken(match[1]);
      const firebase = decoded.firebase as { sign_in_provider?: string } | undefined;
      return {
        id: decoded.uid,
        isAnonymous: firebase?.sign_in_provider === 'anonymous',
      };
    } catch (error) {
      throw new ServiceError({
        message:
          'Secure access expired or could not be verified. Reopen the extension and try again.',
        statusCode: 401,
        code: 'AUTH_REQUIRED',
        cause: error,
      });
    }
  }
}

export function createAuthVerifier(): AuthVerifier {
  const mode = (process.env.AUTH_MODE ?? 'disabled').toLowerCase();
  if (mode === 'disabled') return new DisabledAuthVerifier();
  if (mode === 'firebase') return new FirebaseAuthVerifier();
  throw new Error(`Unknown AUTH_MODE: ${mode}`);
}
