import { PartialType } from '@nestjs/mapped-types';
import { CreateCmsManagementDto } from './create-cms-management.dto';

export class UpdateCmsManagementDto extends PartialType(CreateCmsManagementDto) {}
