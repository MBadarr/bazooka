import { Controller, Get, Param, UseGuards, Request, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { VendorGuard } from '../../auth/vendor.guard';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import {
  SubscriptionFeatureAccessService,
  FeatureAccessResult,
  ProductLimitCheck,
} from '../services/subscription-feature-access.service';

export interface VendorPlanDetailsResponse {
  planName: string | null;
  planType: string | null;
  status: string | null;
  features: Record<string, boolean>;
  limits: {
    maxProducts: number | 'unlimited';
    currentProducts?: number;
  };
  availableFeatures: string[];
}

export interface FeatureCheckResponse {
  hasAccess: boolean;
  reason?: string;
  planName?: string;
  planType?: string;
}

@ApiTags('Vendor Feature Access')
@Controller('vendor/subscription/features')
@UseGuards(JwtAuthGuard, VendorGuard)
@ApiBearerAuth()
export class VendorFeatureAccessController {
  constructor(private readonly featureAccessService: SubscriptionFeatureAccessService) {}

  @Get()
  @ApiOperation({ summary: 'Get vendor subscription plan details and available features' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Vendor subscription plan details retrieved successfully',
  })
  @ResponseMessage('Subscription plan details retrieved successfully')
  async getVendorPlanDetails(@Request() req: any): Promise<VendorPlanDetailsResponse> {
    const vendorId = req.user.id;
    const planDetails = await this.featureAccessService.getVendorPlanDetails(vendorId);
    const availableFeatures = await this.featureAccessService.getAvailableFeatures(vendorId);

    // Get current product count for limits
    const productCheck = await this.featureAccessService.checkProductLimit(vendorId);

    return {
      planName: planDetails.plan?.name_en || null,
      planType: planDetails.plan?.plan_type || null,
      status: planDetails.subscription?.status || null,
      features: planDetails.features,
      limits: {
        maxProducts: planDetails.limits.maxProducts,
        currentProducts: productCheck.currentCount,
      },
      availableFeatures,
    };
  }

  @Get('check/:featureName')
  @ApiOperation({ summary: 'Check if vendor has access to a specific feature' })
  @ApiParam({ name: 'featureName', description: 'Name of the feature to check' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Feature access check completed',
  })
  @ResponseMessage('Feature access checked successfully')
  async checkFeatureAccess(
    @Param('featureName') featureName: string,
    @Request() req: any
  ): Promise<FeatureCheckResponse> {
    const vendorId = req.user.id;
    const result = await this.featureAccessService.checkFeatureAccess(vendorId, featureName);

    return {
      hasAccess: result.hasAccess,
      reason: result.reason,
      planName: result.planName,
      planType: result.planType,
    };
  }

  @Get('product-limit')
  @ApiOperation({ summary: 'Check vendor product limit and current usage' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Product limit check completed',
  })
  @ResponseMessage('Product limit checked successfully')
  async checkProductLimit(@Request() req: any): Promise<ProductLimitCheck> {
    const vendorId = req.user.id;
    return this.featureAccessService.checkProductLimit(vendorId);
  }

  @Get('available')
  @ApiOperation({ summary: 'Get list of available features for vendor current plan' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Available features retrieved successfully',
  })
  @ResponseMessage('Available features retrieved successfully')
  async getAvailableFeatures(@Request() req: any): Promise<{ features: string[] }> {
    const vendorId = req.user.id;
    const features = await this.featureAccessService.getAvailableFeatures(vendorId);

    return { features };
  }

  @Get('upgrade-options/:targetPlanId')
  @ApiOperation({ summary: 'Check if vendor can upgrade to a specific plan' })
  @ApiParam({ name: 'targetPlanId', description: 'ID of the target plan to upgrade to' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Upgrade eligibility check completed',
  })
  @ResponseMessage('Upgrade eligibility checked successfully')
  async checkUpgradeEligibility(
    @Param('targetPlanId') targetPlanId: string,
    @Request() req: any
  ): Promise<{
    canUpgrade: boolean;
    reason?: string;
    currentPlan?: string;
    targetPlan?: string;
  }> {
    const vendorId = req.user.id;
    return this.featureAccessService.canUpgradeToPlan(vendorId, targetPlanId);
  }
}
