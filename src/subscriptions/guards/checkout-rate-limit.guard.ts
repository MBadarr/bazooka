import {
  CanActivate,
  ExecutionContext,
  Injectable,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class CheckoutRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(CheckoutRateLimitGuard.name);
  private readonly maxRequests = 5; // 5 requests per vendor per minute
  private readonly windowMs = 60 * 1000; // 1 minute window

  constructor(private readonly redisService: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user?.id) {
      // If no user, let authentication guard handle it
      return true;
    }

    const key = `checkout_rate_limit:${user.id}`;

    try {
      // Get current count
      const current = await this.redisService.get(key);
      const count = current ? parseInt(current, 10) : 0;

      if (count >= this.maxRequests) {
        this.logger.warn(`Rate limit exceeded for user ${user.id}. Current count: ${count}`);
        throw new HttpException(
          'Too many checkout requests. Please wait before trying again.',
          HttpStatus.TOO_MANY_REQUESTS
        );
      }

      // Increment counter
      await this.redisService.incr(key);

      // Set expiry only if this is the first request
      if (count === 0) {
        await this.redisService.expire(key, Math.ceil(this.windowMs / 1000));
      }

      return true;
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS) {
        throw error;
      }

      this.logger.error('Error in checkout rate limiting:', error);
      // On Redis errors, allow the request to proceed to avoid blocking legitimate users
      return true;
    }
  }
}
