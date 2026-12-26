import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Loaded by Jest before any module import, so ConfigModule sees these values.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  process.env.JWT_SECRET ?? 'campus-fair-e2e-secret-at-least-16-chars';
process.env.JWT_EXPIRES_IN = '1h';
process.env.BCRYPT_ROUNDS = '4';
process.env.SEED_PASSWORD = 'CampusFair@123';
process.env.SMTP_HOST = '';
process.env.UPLOAD_DIR =
  process.env.UPLOAD_DIR ??
  join(tmpdir(), `campus-fair-e2e-uploads-${Date.now()}`);
