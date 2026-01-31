import { ApiProperty } from '@nestjs/swagger';
import { AdminKycConfigurationResponseDto } from './admin-kyc-configuration-response.dto';

export class PaginatedAdminKycConfigurationResponseDto {
  @ApiProperty({
    description: 'Array of admin KYC configurations',
    type: [AdminKycConfigurationResponseDto],
  })
  data!: AdminKycConfigurationResponseDto[];

  @ApiProperty({ description: 'Current page number' })
  page!: number;

  @ApiProperty({ description: 'Number of items per page' })
  perPage!: number;

  @ApiProperty({ description: 'Total number of items' })
  total!: number;

  @ApiProperty({ description: 'Total number of pages' })
  totalPages!: number;

  @ApiProperty({ description: 'Whether there is a next page' })
  hasNextPage!: boolean;

  @ApiProperty({ description: 'Whether there is a previous page' })
  hasPrevPage!: boolean;
}
