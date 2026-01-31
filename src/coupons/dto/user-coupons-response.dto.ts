import { ApiProperty } from '@nestjs/swagger';
import { UserCouponStatusDto } from './user-coupon-status.dto';

export class PaginationDto {
  @ApiProperty({ description: 'Total number of records' })
  totalRecords!: number;

  @ApiProperty({ description: 'Current page number' })
  page!: number;

  @ApiProperty({ description: 'Number of items per page' })
  limit!: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages!: number;
}

export class UserCouponsResponseDto {
  @ApiProperty({
    description: 'Array of user coupons with status information',
    type: [UserCouponStatusDto],
  })
  records!: UserCouponStatusDto[];

  @ApiProperty({
    description: 'Pagination information',
    type: PaginationDto,
  })
  pagination!: PaginationDto;
}
