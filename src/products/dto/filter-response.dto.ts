import { ApiProperty } from '@nestjs/swagger';

export class PromotionInfoDto {
  @ApiProperty({ description: 'Promotion ID' })
  promotionId!: string;

  @ApiProperty({ description: 'Promotion title' })
  title!: string;

  @ApiProperty({ description: 'Promotion Arabic title' })
  arabicTitle?: string;

  @ApiProperty({ description: 'Discount type (PERCENTAGE)' })
  discountType!: string;

  @ApiProperty({ description: 'Discount value (percentage)' })
  discountValue!: number;

  @ApiProperty({ description: 'Promotion start date' })
  promotionStartAt!: Date;

  @ApiProperty({ description: 'Promotion end date' })
  promotionEndAt!: Date;

  @ApiProperty({ description: 'Whether promotion is active' })
  isActive!: boolean;
}

export class RelatedProductDto {
  @ApiProperty({ description: 'Product ID' })
  id!: string;

  @ApiProperty({ description: 'Product title' })
  title!: string;

  @ApiProperty({ description: 'Product Arabic title' })
  arabicTitle?: string;

  @ApiProperty({ description: 'Product description' })
  description!: string;

  @ApiProperty({ description: 'Product Arabic description' })
  arabicDescription?: string;

  @ApiProperty({ description: 'Product price' })
  productPrice!: number;

  @ApiProperty({ description: 'Original price before discount' })
  originalPrice!: number;

  @ApiProperty({ description: 'Price after applying discount' })
  discountedPrice!: number;

  @ApiProperty({ description: 'Discount amount in currency' })
  discountAmount!: number;

  @ApiProperty({ description: 'Discount percentage' })
  discountPercentage!: number;

  @ApiProperty({ description: 'Currency' })
  currency!: string;

  @ApiProperty({ description: 'Product image URL' })
  imageUrl!: string;

  @ApiProperty({
    description: 'Array of additional product image URLs',
    type: [String],
    required: false,
  })
  productImagesUrls?: string[];

  @ApiProperty({ description: 'Product rating' })
  rating!: number;

  @ApiProperty({ description: 'Total ratings count' })
  totalRatings!: number;

  @ApiProperty({ description: 'Whether product is on sale' })
  onSale!: boolean;

  @ApiProperty({ description: 'Whether product is featured' })
  isFeatured!: boolean;

  @ApiProperty({ description: 'Whether product is favorited by user' })
  favourited!: boolean;

  @ApiProperty({ description: 'Product measurement unit' })
  productMeasurementUnit!: string;

  @ApiProperty({ description: 'Product quantity' })
  productQuantity!: number;

  @ApiProperty({ description: 'Total stock available' })
  totalStock!: number;

  @ApiProperty({ description: 'Whether product is out of stock' })
  outOfStock!: boolean;

  @ApiProperty({ description: 'Category ID' })
  categoryId!: string;

  @ApiProperty({ description: 'Category information' })
  categoryInfo!: {
    id: string;
    title: string;
    arabicTitle: string;
  };

  @ApiProperty({ description: 'Subcategory ID' })
  subCategoryId!: string;

  @ApiProperty({ description: 'Subcategory information' })
  subCategoryInfo!: {
    id: string;
    title: string;
    arabicTitle: string;
  };

  @ApiProperty({ description: 'Promotion ID (if on sale)', required: false })
  promotionId?: string;

  @ApiProperty({ description: 'Promotion information (if on sale)', required: false })
  promotionInfo?: PromotionInfoDto;
}

export class VendorInfoDto {
  @ApiProperty({ description: 'Vendor ID' })
  id!: string;

  @ApiProperty({ description: 'Vendor title' })
  title!: string;

  @ApiProperty({ description: 'Vendor Arabic title' })
  arabicTitle!: string;

  @ApiProperty({ description: 'Vendor description' })
  description?: string;

  @ApiProperty({ description: 'Vendor Arabic description' })
  arabicDescription?: string;

  @ApiProperty({ description: 'Vendor avatar URL' })
  avatarUrl?: string;

  @ApiProperty({ description: 'Vendor rating' })
  rating!: number;

  @ApiProperty({ description: 'Vendor total ratings' })
  totalRatings!: number;

  @ApiProperty({ description: 'Vendor status' })
  status!: string;
}

export class VendorGroupDto {
  @ApiProperty({ description: 'Vendor information', type: VendorInfoDto })
  vendor!: VendorInfoDto;

  @ApiProperty({ description: 'Related products with promotion info', type: [RelatedProductDto] })
  relatedProducts!: RelatedProductDto[];
}

export class FilterResponseDto {
  @ApiProperty({ description: 'Products grouped by vendor', type: [VendorGroupDto] })
  records!: VendorGroupDto[];

  @ApiProperty({ description: 'Pagination information' })
  pagination!: {
    totalRecords: number;
    page: number;
    limit: number;
    totalPages: number;
  };

  @ApiProperty({ description: 'Applied filters' })
  appliedFilters!: any;
}
