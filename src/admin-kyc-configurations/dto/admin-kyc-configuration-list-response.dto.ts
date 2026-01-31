import { ApiProperty } from '@nestjs/swagger';
import { AdminKycConfigurationResponseDto } from './admin-kyc-configuration-response.dto';

export class AdminKycConfigurationPaginationDto {
  @ApiProperty({ description: 'Total number of records' })
  totalRecords!: number;

  @ApiProperty({ description: 'Current page number' })
  page!: number;

  @ApiProperty({ description: 'Number of items per page' })
  limit!: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages!: number;
}

export class AdminKycConfigurationListResponseDto {
  @ApiProperty({
    description: 'Array of admin KYC configurations',
    type: [AdminKycConfigurationResponseDto],
  })
  records!: AdminKycConfigurationResponseDto[];

  @ApiProperty({
    description: 'Pagination information',
    type: AdminKycConfigurationPaginationDto,
  })
  pagination!: AdminKycConfigurationPaginationDto;
}
