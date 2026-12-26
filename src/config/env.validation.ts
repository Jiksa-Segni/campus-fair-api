/**
 * Fail fast on startup when a critical environment variable is missing.
 * Optional values (SMTP, upload folder, etc.) have safe defaults.
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const jwtSecret = String(config.JWT_SECRET ?? '').trim();
  if (jwtSecret.length === 0) {
    throw new Error('Missing required environment variable: JWT_SECRET');
  }
  if (jwtSecret.length < 16) {
    throw new Error('JWT_SECRET must be at least 16 characters long');
  }
  return config;
}
