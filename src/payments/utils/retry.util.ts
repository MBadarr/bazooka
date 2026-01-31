import { Logger } from '@nestjs/common';

export interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  retryableErrors: string[];
}

export interface RetryResult<T> {
  result?: T;
  success: boolean;
  attempts: number;
  lastError?: Error;
}

export class RetryUtil {
  private readonly logger = new Logger(RetryUtil.name);

  constructor(private readonly config: RetryConfig) {}

  async executeWithRetry<T>(
    operation: () => Promise<T>,
    operationName: string = 'operation'
  ): Promise<RetryResult<T>> {
    let lastError: Error | undefined;
    let attempts = 0;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      attempts = attempt + 1;

      try {
        const result = await operation();

        if (attempt > 0) {
          this.logger.log(`${operationName} succeeded on attempt ${attempts}`);
        }

        return {
          result,
          success: true,
          attempts,
          lastError: undefined,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        // Check if error is retryable
        if (!this.isRetryableError(lastError)) {
          this.logger.warn(
            `${operationName} failed with non-retryable error: ${lastError.message}`
          );
          break;
        }

        // If this is the last attempt, don't wait
        if (attempt === this.config.maxRetries) {
          this.logger.error(
            `${operationName} failed after ${attempts} attempts: ${lastError.message}`
          );
          break;
        }

        // Calculate delay with exponential backoff
        const delay = this.calculateDelay(attempt);
        this.logger.warn(
          `${operationName} failed on attempt ${attempts}, retrying in ${delay}ms: ${lastError.message}`
        );

        await this.sleep(delay);
      }
    }

    return {
      result: undefined,
      success: false,
      attempts,
      lastError,
    };
  }

  private isRetryableError(error: Error): boolean {
    const errorMessage = error.message.toLowerCase();
    const errorName = error.constructor.name.toLowerCase();

    // Check if error type/message matches retryable patterns
    return this.config.retryableErrors.some(
      (pattern) =>
        errorMessage.includes(pattern.toLowerCase()) || errorName.includes(pattern.toLowerCase())
    );
  }

  private calculateDelay(attempt: number): number {
    const exponentialDelay =
      this.config.baseDelay * Math.pow(this.config.backoffMultiplier, attempt);
    const jitteredDelay = exponentialDelay * (0.5 + Math.random() * 0.5); // Add jitter
    return Math.min(jitteredDelay, this.config.maxDelay);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Default retry configurations for different scenarios
export const PAYMENT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 30000,
  backoffMultiplier: 2,
  retryableErrors: [
    'network',
    'timeout',
    'connection',
    'econnreset',
    'enotfound',
    'etimedout',
    'socket',
    'gateway',
    'service unavailable',
    '502',
    '503',
    '504',
  ],
};

export const WEBHOOK_RETRY_CONFIG: RetryConfig = {
  maxRetries: 5,
  baseDelay: 2000,
  maxDelay: 60000,
  backoffMultiplier: 2,
  retryableErrors: ['network', 'timeout', 'connection', 'database', 'mongo', 'redis'],
};

export const RECONCILIATION_RETRY_CONFIG: RetryConfig = {
  maxRetries: 2,
  baseDelay: 5000,
  maxDelay: 30000,
  backoffMultiplier: 2,
  retryableErrors: ['network', 'timeout', 'gateway', 'service unavailable'],
};
