import { AuthUser } from '../interfaces/auth-user.interface';

declare global {
  namespace Express {
    interface Request {
      /** Request correlation id set by RequestIdMiddleware. */
      requestId?: string;
      /** Authenticated user set by the JWT strategy. */
      user?: AuthUser;
    }
  }
}
