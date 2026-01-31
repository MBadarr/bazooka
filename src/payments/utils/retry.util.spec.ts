import { RetryUtil, RetryConfig, PAYMENT_RETRY_CONFIG } from './retry.util';

describe('RetryUtil', () => {
  let retryUtil: RetryUtil;
  let config: RetryConfig;

  beforeEach(() => {
    config = {
      maxRetries: 3,
      baseDelay: 100,
      maxDelay: 1000,
      backoffMultiplier: 2,
      retryableErrors: ['network', 'timeout', 'connection', 'econnreset'],
    };
    retryUtil = new RetryUtil(config);
  });

  describe('executeWithRetry', () => {
    it('should return success on first attempt', async () => {
      const mockOperation = jest.fn().mockResolvedValue('success');

      const result = await retryUtil.executeWithRetry(mockOperation, 'test-operation');

      expect(result.success).toBe(true);
      expect(result.result).toBe('success');
      expect(result.attempts).toBe(1);
      expect(result.lastError).toBeUndefined();
      expect(mockOperation).toHaveBeenCalledTimes(1);
    });

    it('should retry on retryable errors', async () => {
      const mockOperation = jest
        .fn()
        .mockRejectedValueOnce(new Error('network error'))
        .mockRejectedValueOnce(new Error('timeout error'))
        .mockResolvedValue('success');

      const result = await retryUtil.executeWithRetry(mockOperation, 'test-operation');

      expect(result.success).toBe(true);
      expect(result.result).toBe('success');
      expect(result.attempts).toBe(3);
      expect(mockOperation).toHaveBeenCalledTimes(3);
    });

    it('should not retry on non-retryable errors', async () => {
      const mockOperation = jest.fn().mockRejectedValue(new Error('validation error'));

      const result = await retryUtil.executeWithRetry(mockOperation, 'test-operation');

      expect(result.success).toBe(false);
      expect(result.result).toBeUndefined();
      expect(result.attempts).toBe(1);
      expect(result.lastError?.message).toBe('validation error');
      expect(mockOperation).toHaveBeenCalledTimes(1);
    });

    it('should fail after max retries', async () => {
      const mockOperation = jest.fn().mockRejectedValue(new Error('network error'));

      const result = await retryUtil.executeWithRetry(mockOperation, 'test-operation');

      expect(result.success).toBe(false);
      expect(result.result).toBeUndefined();
      expect(result.attempts).toBe(config.maxRetries + 1);
      expect(result.lastError?.message).toBe('network error');
      expect(mockOperation).toHaveBeenCalledTimes(config.maxRetries + 1);
    });

    it('should apply exponential backoff with jitter', async () => {
      const mockOperation = jest
        .fn()
        .mockRejectedValueOnce(new Error('network error'))
        .mockRejectedValueOnce(new Error('network error'))
        .mockResolvedValue('success');

      const startTime = Date.now();
      const result = await retryUtil.executeWithRetry(mockOperation, 'test-operation');
      const endTime = Date.now();

      expect(result.success).toBe(true);
      expect(result.attempts).toBe(3);

      // Should have waited at least the base delay times
      const minExpectedDelay = config.baseDelay + config.baseDelay * config.backoffMultiplier;
      expect(endTime - startTime).toBeGreaterThanOrEqual(minExpectedDelay * 0.5); // Account for jitter
    });

    it('should respect max delay', async () => {
      const configWithLowMaxDelay: RetryConfig = {
        ...config,
        baseDelay: 500,
        maxDelay: 600,
        backoffMultiplier: 10,
      };
      const retryUtilWithLowMaxDelay = new RetryUtil(configWithLowMaxDelay);

      const mockOperation = jest
        .fn()
        .mockRejectedValueOnce(new Error('network error'))
        .mockRejectedValueOnce(new Error('network error'))
        .mockResolvedValue('success');

      const startTime = Date.now();
      const result = await retryUtilWithLowMaxDelay.executeWithRetry(
        mockOperation,
        'test-operation'
      );
      const endTime = Date.now();

      expect(result.success).toBe(true);

      // Should not exceed max delay significantly
      expect(endTime - startTime).toBeLessThan(2000); // Should be around 1100ms (500 + 600)
    });
  });

  describe('error classification', () => {
    it('should identify retryable errors by message content', async () => {
      const retryableErrors = [
        'Network timeout occurred',
        'Connection refused',
        'ECONNRESET error',
      ];

      for (const errorMessage of retryableErrors) {
        const mockOperation = jest.fn().mockRejectedValue(new Error(errorMessage));
        const result = await retryUtil.executeWithRetry(mockOperation, 'test-operation');

        expect(result.attempts).toBeGreaterThan(1);
      }
    });

    it('should not retry non-retryable errors', async () => {
      const nonRetryableErrors = ['Validation failed', 'Unauthorized access', 'Invalid input'];

      for (const errorMessage of nonRetryableErrors) {
        const mockOperation = jest.fn().mockRejectedValue(new Error(errorMessage));
        const result = await retryUtil.executeWithRetry(mockOperation, 'test-operation');

        expect(result.attempts).toBe(1);
      }
    });
  });

  describe('PAYMENT_RETRY_CONFIG', () => {
    it('should have appropriate default values', () => {
      expect(PAYMENT_RETRY_CONFIG.maxRetries).toBe(3);
      expect(PAYMENT_RETRY_CONFIG.baseDelay).toBe(1000);
      expect(PAYMENT_RETRY_CONFIG.maxDelay).toBe(30000);
      expect(PAYMENT_RETRY_CONFIG.backoffMultiplier).toBe(2);
      expect(PAYMENT_RETRY_CONFIG.retryableErrors).toContain('network');
      expect(PAYMENT_RETRY_CONFIG.retryableErrors).toContain('timeout');
      expect(PAYMENT_RETRY_CONFIG.retryableErrors).toContain('gateway');
    });
  });
});
