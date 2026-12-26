import { ExecutionContext, Injectable } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerLimitDetail,
} from '@nestjs/throttler';
import type { Response } from 'express';

/**
 * Global rate-limit guard. Same as ThrottlerGuard, but it also sets the
 * Retry-After header on every 429 response (in seconds).
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    const response = context.switchToHttp().getResponse<Response>();
    const retryAfter = Math.max(1, Math.ceil(throttlerLimitDetail.timeToBlockExpire));
    response.setHeader('Retry-After', String(retryAfter));
    await super.throwThrottlingException(context, throttlerLimitDetail);
  }
}
