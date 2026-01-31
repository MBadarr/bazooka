import { ApiProperty } from '@nestjs/swagger';

export class AdminOrdersPaginationMetaDto {
  @ApiProperty({ description: 'Total number of records' })
  totalRecords!: number;

  @ApiProperty({ description: 'Current page number' })
  page!: number;

  @ApiProperty({ description: 'Number of items per page' })
  perPage!: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages!: number;
}

export class AdminOrdersResponseDto {
  @ApiProperty({ description: 'List of orders', type: [Object] })
  records!: any[];

  @ApiProperty({ description: 'Pagination metadata', type: AdminOrdersPaginationMetaDto })
  pagination!: AdminOrdersPaginationMetaDto;
}
