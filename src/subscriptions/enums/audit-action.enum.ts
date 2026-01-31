export enum AuditAction {
  // Subscription actions (matching schema)
  SUBSCRIPTION_CREATED = 'subscription_created',
  SUBSCRIPTION_ACTIVATED = 'subscription_activated',
  SUBSCRIPTION_CANCELED = 'subscription_canceled',
  SUBSCRIPTION_REACTIVATED = 'subscription_reactivated',
  SUBSCRIPTION_PAUSED = 'subscription_paused',
  SUBSCRIPTION_RESUMED = 'subscription_resumed',

  // Plan actions (matching schema)
  PLAN_UPGRADED = 'plan_upgraded',
  PLAN_DOWNGRADED = 'plan_downgraded',
  BILLING_CYCLE_CHANGED = 'billing_cycle_changed',

  // Payment actions (matching schema)
  PAYMENT_SUCCEEDED = 'payment_succeeded',
  PAYMENT_FAILED = 'payment_failed',
  PAYMENT_RETRIED = 'payment_retried',

  // Invoice actions (matching schema)
  INVOICE_CREATED = 'invoice_created',
  INVOICE_PAID = 'invoice_paid',
  INVOICE_VOIDED = 'invoice_voided',
  INVOICE_REFUNDED = 'invoice_refunded',

  // Payment method actions (matching schema)
  PAYMENT_METHOD_ADDED = 'payment_method_added',
  PAYMENT_METHOD_UPDATED = 'payment_method_updated',
  PAYMENT_METHOD_REMOVED = 'payment_method_removed',

  // Trial actions (matching schema)
  TRIAL_STARTED = 'trial_started',
  TRIAL_ENDED = 'trial_ended',

  // Grace period actions (matching schema)
  GRACE_PERIOD_STARTED = 'grace_period_started',
  GRACE_PERIOD_ENDED = 'grace_period_ended',

  // System actions (matching schema)
  WEBHOOK_RECEIVED = 'webhook_received',
  ADMIN_ACTION = 'admin_action',
  SYSTEM_ACTION = 'system_action',

  // Legacy actions for backward compatibility
  SUBSCRIPTION_UPDATED = 'subscription_activated', // Map to existing schema value
  SUBSCRIPTION_DELETED = 'subscription_canceled', // Map to existing schema value
  SUBSCRIPTION_RENEWED = 'subscription_activated', // Map to existing schema value
  SUBSCRIPTION_ARCHIVED = 'subscription_canceled', // Map to existing schema value
  STATUS_CHANGED = 'system_action', // Map to existing schema value
  PLAN_CHANGED = 'plan_upgraded', // Map to existing schema value
  PAYMENT_CANCELLED = 'payment_failed', // Map to existing schema value
  PAYMENT_REFUNDED = 'invoice_refunded', // Map to existing schema value
  ERROR_OCCURRED = 'system_action', // Map to existing schema value
}
