import { ApiProperty } from '@nestjs/swagger';

export class BusinessHoursDto {
  @ApiProperty({ description: 'Whether the business is open on this day', example: true })
  isOpen!: boolean;

  @ApiProperty({ description: 'Whether the business is open 24 hours on this day', example: false })
  is24Hours?: boolean;

  @ApiProperty({ description: 'Opening time in HH:MM AM/PM format', example: '09:00 AM' })
  openTime?: string;

  @ApiProperty({ description: 'Closing time in HH:MM AM/PM format', example: '10:00 PM' })
  closeTime?: string;
}

export class BusinessHoursScheduleDto {
  @ApiProperty({ description: 'Monday business hours' })
  monday!: BusinessHoursDto;

  @ApiProperty({ description: 'Tuesday business hours' })
  tuesday!: BusinessHoursDto;

  @ApiProperty({ description: 'Wednesday business hours' })
  wednesday!: BusinessHoursDto;

  @ApiProperty({ description: 'Thursday business hours' })
  thursday!: BusinessHoursDto;

  @ApiProperty({ description: 'Friday business hours' })
  friday!: BusinessHoursDto;

  @ApiProperty({ description: 'Saturday business hours' })
  saturday!: BusinessHoursDto;

  @ApiProperty({ description: 'Sunday business hours' })
  sunday!: BusinessHoursDto;
}

export class PublicVendorDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  arabicTitle!: string;

  @ApiProperty({ required: false })
  avatarUrl?: string;

  @ApiProperty({ required: false })
  description?: string;

  @ApiProperty({ required: false })
  arabicDescription?: string;

  @ApiProperty({ required: false })
  contactNum?: string;

  @ApiProperty({ required: false })
  contactEmail?: string;

  @ApiProperty({ required: false })
  businessAddress?: string;

  @ApiProperty({ required: false })
  minimumOrderAmount?: number;

  @ApiProperty({ required: false })
  businessCategories?: string[];

  @ApiProperty({ required: false })
  kyc_id?: string;

  @ApiProperty({ required: false })
  businessHours?: BusinessHoursScheduleDto;

  @ApiProperty({ default: 0 })
  rating!: number;

  @ApiProperty({ default: 0 })
  totalRatings!: number;

  @ApiProperty({ default: 0 })
  totalSumRatings!: number;

  @ApiProperty({ required: false })
  status!: string;

  @ApiProperty({ required: false, default: false })
  isFeatured?: boolean;
}
