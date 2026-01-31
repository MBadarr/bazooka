import { Order } from '../../orders/schemas';

export interface PaymentModeResult {
  isMultiVendor: boolean;
  vendorCount: number;
  vendorIds: string[];
  shouldUseMultiVendorProcessing: boolean;
  reason: string;
}

export interface VendorAllocation {
  vendorId: string;
  vendorName?: string;
  supplierCode: string;
  amountCents: number;
  percentage: number;
}

export class PaymentModeDetector {
  /**
   * Analyzes an order to determine the appropriate payment processing mode
   */
  static detectPaymentMode(
    order: Order,
    enableMultipleVendors: boolean = false
  ): PaymentModeResult {
    // Extract unique vendor IDs from order items
    const vendorIds = [...new Set(order.items.map((item) => item.vendorId.toString()))];
    const vendorCount = vendorIds.length;
    const isMultiVendor = vendorCount > 1;

    // Determine if multivendor processing should be used
    let shouldUseMultiVendorProcessing: boolean;
    let reason: string;

    if (!isMultiVendor) {
      reason = 'Single vendor order - using simple payment processing';
      shouldUseMultiVendorProcessing = false;
    } else if (!enableMultipleVendors) {
      reason =
        'Multi-vendor order but multi-vendor processing disabled - using simple payment processing';
      shouldUseMultiVendorProcessing = false;
    } else {
      reason =
        'Multi-vendor order with multi-vendor processing enabled - using multi-vendor payment processing';
      shouldUseMultiVendorProcessing = true;
    }

    return {
      isMultiVendor,
      vendorCount,
      vendorIds,
      shouldUseMultiVendorProcessing,
      reason,
    };
  }

  /**
   * Calculates vendor allocations for multi-vendor payments
   */
  static calculateVendorAllocations(order: Order): VendorAllocation[] {
    const vendorTotals = new Map<
      string,
      {
        vendorName: string;
        amountCents: number;
      }
    >();

    // Calculate total amount per vendor
    for (const item of order.items) {
      const vendorId = item.vendorId.toString();
      const existing = vendorTotals.get(vendorId);

      if (existing) {
        existing.amountCents += item.finalPriceCents;
      } else {
        const vName = (item as any)?.vendorName || (item as any)?.metadata?.vendorName || undefined;
        vendorTotals.set(vendorId, {
          vendorName: vName,
          amountCents: item.finalPriceCents,
        });
      }
    }

    // Convert to allocations array with percentages
    const totalAmount = order.totals.totalPayableCents;
    const allocations: VendorAllocation[] = [];

    for (const [vendorId, data] of vendorTotals.entries()) {
      const percentage = Math.round((data.amountCents / totalAmount) * 100 * 100) / 100; // 2 decimal places

      allocations.push({
        vendorId,
        vendorName: data.vendorName,
        supplierCode: vendorId, // Using vendorId as supplier code for now
        amountCents: data.amountCents,
        percentage,
      });
    }

    return allocations.sort((a, b) => b.amountCents - a.amountCents); // Sort by amount descending
  }

  /**
   * Validates vendor allocations to ensure they add up correctly
   */
  static validateVendorAllocations(
    allocations: VendorAllocation[],
    expectedTotalCents: number,
    toleranceCents: number = 1
  ): { isValid: boolean; discrepancyCents: number; errors: string[] } {
    const errors: string[] = [];

    // Check for empty allocations
    if (!allocations || allocations.length === 0) {
      errors.push('No vendor allocations provided');
      return { isValid: false, discrepancyCents: expectedTotalCents, errors };
    }

    // Calculate total allocated amount
    const totalAllocatedCents = allocations.reduce(
      (sum, allocation) => sum + allocation.amountCents,
      0
    );
    const discrepancyCents = Math.abs(totalAllocatedCents - expectedTotalCents);

    // Check if total matches expected amount within tolerance
    if (discrepancyCents > toleranceCents) {
      errors.push(
        `Total allocated amount (${totalAllocatedCents}) does not match expected amount (${expectedTotalCents}). Discrepancy: ${discrepancyCents} cents`
      );
    }

    // Check for negative amounts
    const negativeAllocations = allocations.filter((a) => a.amountCents < 0);
    if (negativeAllocations.length > 0) {
      errors.push(`Found ${negativeAllocations.length} allocations with negative amounts`);
    }

    // Check for zero amounts
    const zeroAllocations = allocations.filter((a) => a.amountCents === 0);
    if (zeroAllocations.length > 0) {
      errors.push(`Found ${zeroAllocations.length} allocations with zero amounts`);
    }

    // Check for duplicate vendor IDs
    const vendorIds = allocations.map((a) => a.vendorId);
    const uniqueVendorIds = [...new Set(vendorIds)];
    if (vendorIds.length !== uniqueVendorIds.length) {
      errors.push('Found duplicate vendor IDs in allocations');
    }

    // Check percentage totals (should be close to 100%)
    const totalPercentage = allocations.reduce((sum, allocation) => sum + allocation.percentage, 0);
    if (Math.abs(totalPercentage - 100) > 0.1) {
      // Allow 0.1% tolerance for rounding
      errors.push(`Total percentage (${totalPercentage}%) does not equal 100%`);
    }

    return {
      isValid: errors.length === 0,
      discrepancyCents,
      errors,
    };
  }

  /**
   * Adjusts vendor allocations to ensure they add up to the exact total
   * This handles rounding discrepancies by adjusting the largest allocation
   */
  static adjustVendorAllocations(
    allocations: VendorAllocation[],
    targetTotalCents: number
  ): VendorAllocation[] {
    if (!allocations || allocations.length === 0) {
      return allocations;
    }

    const adjustedAllocations = [...allocations];
    const currentTotal = adjustedAllocations.reduce((sum, a) => sum + a.amountCents, 0);
    const discrepancy = targetTotalCents - currentTotal;

    if (discrepancy !== 0) {
      // Find the largest allocation to adjust
      const largestIndex = adjustedAllocations.reduce(
        (maxIndex, allocation, index) =>
          allocation.amountCents > adjustedAllocations[maxIndex].amountCents ? index : maxIndex,
        0
      );

      // Adjust the largest allocation
      adjustedAllocations[largestIndex].amountCents += discrepancy;

      // Recalculate percentage for the adjusted allocation
      adjustedAllocations[largestIndex].percentage =
        Math.round((adjustedAllocations[largestIndex].amountCents / targetTotalCents) * 100 * 100) /
        100;
    }

    return adjustedAllocations;
  }
}
