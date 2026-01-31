import { DiscountType } from '../schemas/promotions.schema';

export interface DiscountCalculationResult {
  discountAmount: number;
  finalPrice: number;
  isValid: boolean;
  errorMessage?: string;
}

export class DiscountCalculator {
  /**
   * Calculate discount amount and final price for a product
   * @param productPrice - Original product price
   * @param discountType - Type of discount (PERCENTAGE only)
   * @param discountValue - Discount value (0-100 for percentage)
   * @returns DiscountCalculationResult
   */
  static calculateDiscount(
    productPrice: number,
    discountType: DiscountType,
    discountValue: number
  ): DiscountCalculationResult {
    // Validate inputs
    if (productPrice <= 0) {
      return {
        discountAmount: 0,
        finalPrice: productPrice,
        isValid: false,
        errorMessage: 'Product price must be greater than 0',
      };
    }

    if (discountValue < 0) {
      return {
        discountAmount: 0,
        finalPrice: productPrice,
        isValid: false,
        errorMessage: 'Discount value cannot be negative',
      };
    }

    let discountAmount = 0;
    let isValid = true;
    let errorMessage: string | undefined;

    // Only percentage discounts are supported
    if (discountType === DiscountType.PERCENTAGE) {
      if (discountValue > 100) {
        isValid = false;
        errorMessage = 'Percentage discount cannot exceed 100%';
      } else {
        discountAmount = (productPrice * discountValue) / 100;
      }
    } else {
      isValid = false;
      errorMessage = 'Only percentage discounts are supported';
    }

    const finalPrice = Math.max(0, productPrice - discountAmount);

    return {
      discountAmount: Math.round(discountAmount * 100) / 100, // Round to 2 decimal places
      finalPrice: Math.round(finalPrice * 100) / 100,
      isValid,
      errorMessage,
    };
  }

  /**
   * Validate discount value against product price
   * @param productPrice - Original product price
   * @param discountType - Type of discount (PERCENTAGE only)
   * @param discountValue - Discount value (0-100 for percentage)
   * @returns boolean indicating if discount is valid
   */
  static validateDiscountValue(
    productPrice: number,
    discountType: DiscountType,
    discountValue: number
  ): boolean {
    const result = this.calculateDiscount(productPrice, discountType, discountValue);
    return result.isValid;
  }

  /**
   * Get maximum allowed discount value for percentage discounts
   * @param productPrice - Original product price (not used for percentage, but kept for consistency)
   * @param discountType - Type of discount (PERCENTAGE only)
   * @returns Maximum allowed discount value (always 100 for percentage)
   */
  static getMaxDiscountValue(productPrice: number, discountType: DiscountType): number {
    if (discountType === DiscountType.PERCENTAGE) {
      return 100;
    }
    return 0; // Only percentage discounts are supported
  }

  /**
   * Calculate discount for multiple products (cart scenario)
   * @param products - Array of products with prices
   * @param discountType - Type of discount (PERCENTAGE only)
   * @param discountValue - Discount value (0-100 for percentage)
   * @returns DiscountCalculationResult for the total
   */
  static calculateCartDiscount(
    products: Array<{ price: number; quantity?: number }>,
    discountType: DiscountType,
    discountValue: number
  ): DiscountCalculationResult {
    const totalPrice = products.reduce((sum, product) => {
      const quantity = product.quantity || 1;
      return sum + product.price * quantity;
    }, 0);

    return this.calculateDiscount(totalPrice, discountType, discountValue);
  }
}
