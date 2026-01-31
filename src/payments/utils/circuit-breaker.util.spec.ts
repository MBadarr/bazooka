import { CircuitBreaker, CircuitBreakerState, CircuitBreakerConfig } from './circuit-breaker.util';

describe('CircuitBreaker', () => {
  let circuitBreaker: CircuitBreaker;
  let config: CircuitBreakerConfig;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2025-01-01T00:00:00Z'));
    config = {
      failureThreshold: 3,
      recoveryTimeout: 1000,
      monitoringWindow: 5000,
    };
    circuitBreaker = new CircuitBreaker(config, 'test');
  });

  describe('CLOSED state', () => {
    it('should execute operation successfully when circuit is closed', async () => {
      const mockOperation = jest.fn().mockResolvedValue('success');

      const result = await circuitBreaker.execute(mockOperation);

      expect(result).toBe('success');
      expect(mockOperation).toHaveBeenCalledTimes(1);
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
    });

    it('should move to OPEN state after failure threshold is reached', async () => {
      const mockOperation = jest.fn().mockRejectedValue(new Error('test error'));

      // Execute operations to reach failure threshold
      for (let i = 0; i < config.failureThreshold; i++) {
        try {
          await circuitBreaker.execute(mockOperation);
        } catch (error) {
          // Expected to fail
        }
      }

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);
      expect(circuitBreaker.getFailureCount()).toBe(config.failureThreshold);
    });
  });

  describe('OPEN state', () => {
    beforeEach(async () => {
      // Force circuit to OPEN state
      const mockOperation = jest.fn().mockRejectedValue(new Error('test error'));
      for (let i = 0; i < config.failureThreshold; i++) {
        try {
          await circuitBreaker.execute(mockOperation);
        } catch (error) {
          // Expected to fail
        }
      }
    });

    it('should reject operations immediately when circuit is open', async () => {
      const mockOperation = jest.fn().mockResolvedValue('success');

      await expect(circuitBreaker.execute(mockOperation)).rejects.toThrow(
        'Circuit breaker test is OPEN'
      );
      expect(mockOperation).not.toHaveBeenCalled();
    });

    it('should move to HALF_OPEN state after recovery timeout', async () => {
      const mockOperation = jest.fn().mockResolvedValue('success');

      // Advance virtual time beyond recovery timeout
      jest.setSystemTime(new Date(Date.now() + config.recoveryTimeout + 100));

      const result = await circuitBreaker.execute(mockOperation);

      expect(result).toBe('success');
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
    });
  });

  describe('HALF_OPEN state', () => {
    beforeEach(async () => {
      // Force circuit to OPEN state
      const mockOperation = jest.fn().mockRejectedValue(new Error('test error'));
      for (let i = 0; i < config.failureThreshold; i++) {
        try {
          await circuitBreaker.execute(mockOperation);
        } catch (error) {
          // Expected to fail
        }
      }

      // Advance time to allow HALF_OPEN attempts
      jest.setSystemTime(new Date(Date.now() + config.recoveryTimeout + 100));
    });

    it('should move to CLOSED state on successful operation', async () => {
      const mockOperation = jest.fn().mockResolvedValue('success');

      const result = await circuitBreaker.execute(mockOperation);

      expect(result).toBe('success');
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreaker.getFailureCount()).toBe(0);
    });

    it('should move back to OPEN state on failed operation', async () => {
      const mockOperation = jest.fn().mockRejectedValue(new Error('test error'));

      try {
        await circuitBreaker.execute(mockOperation);
      } catch (error) {
        // Expected to fail
      }

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);
    });
  });

  describe('reset', () => {
    it('should reset circuit breaker to CLOSED state', async () => {
      // Force circuit to OPEN state
      const mockOperation = jest.fn().mockRejectedValue(new Error('test error'));
      for (let i = 0; i < config.failureThreshold; i++) {
        try {
          await circuitBreaker.execute(mockOperation);
        } catch (error) {
          // Expected to fail
        }
      }

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);

      circuitBreaker.reset();

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreaker.getFailureCount()).toBe(0);
    });
  });
});
