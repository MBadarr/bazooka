import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Payout } from './schemas/payout.schema';
import { CreatePayoutDto } from './dto/create-payout.dto';
import { UpdatePayoutDto } from './dto/update-payout.dto';
import { Vendor } from '../vendors/schemas/vendor.schema';

@Injectable()
export class PayoutsService {
  constructor(
    @InjectModel(Payout.name) private payoutModel: Model<Payout>,
    @InjectModel(Vendor.name) private vendorModel: Model<Vendor>
  ) {}

  async create(createPayoutDto: CreatePayoutDto, userId: string): Promise<Payout> {
    // Get vendor info from userId
    const vendor = await this.vendorModel.findOne({ userId: new Types.ObjectId(userId) }).exec();

    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    const payoutData = {
      vendorName: vendor.title,
      vendorId: vendor._id,
      ...createPayoutDto,
      status: 'pending' as const,
    };

    const createdPayout = new this.payoutModel(payoutData);
    return createdPayout.save();
  }

  async findAll(): Promise<Payout[]> {
    return this.payoutModel.find().sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string): Promise<Payout> {
    const payout = await this.payoutModel.findById(id).exec();
    if (!payout) {
      throw new NotFoundException(`Payout with ID ${id} not found`);
    }
    return payout;
  }

  async findByVendor(vendorId: string): Promise<Payout[]> {
    return this.payoutModel
      .find({ vendorId: new Types.ObjectId(vendorId) })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findByUserId(userId: string): Promise<Payout[]> {
    const vendor = await this.vendorModel.findOne({ userId: new Types.ObjectId(userId) }).exec();

    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    return this.payoutModel.find({ vendorId: vendor._id }).sort({ createdAt: -1 }).exec();
  }

  async update(id: string, updatePayoutDto: UpdatePayoutDto): Promise<Payout> {
    const updatedPayout = await this.payoutModel
      .findByIdAndUpdate(id, updatePayoutDto, { new: true })
      .exec();

    if (!updatedPayout) {
      throw new NotFoundException(`Payout with ID ${id} not found`);
    }

    return updatedPayout;
  }

  async remove(id: string): Promise<void> {
    const result = await this.payoutModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`Payout with ID ${id} not found`);
    }
  }

  async getPayoutStats(vendorId: string): Promise<any> {
    const payouts = await this.payoutModel.find({ vendorId: new Types.ObjectId(vendorId) }).exec();

    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    // Calculate summary stats
    const totalEarnings = payouts
      .filter((p) => p.status === 'approved' && p.netAmount)
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    const thisMonthEarnings = payouts
      .filter(
        (p) =>
          p.status === 'approved' &&
          p.netAmount &&
          p.createdAt &&
          new Date(p.createdAt) >= currentMonthStart
      )
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    const lastMonthEarnings = payouts
      .filter(
        (p) =>
          p.status === 'approved' &&
          p.netAmount &&
          p.createdAt &&
          new Date(p.createdAt) >= lastMonthStart &&
          new Date(p.createdAt) < currentMonthStart
      )
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    const monthlyGrowthPercent =
      lastMonthEarnings > 0
        ? ((thisMonthEarnings - lastMonthEarnings) / lastMonthEarnings) * 100
        : 0;

    const pendingPayouts = payouts
      .filter((p) => p.status === 'pending' && p.netAmount)
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    const availableBalance = payouts
      .filter((p) => p.status === 'approved' && p.netAmount)
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    // Calculate monthly earnings for last 6 months
    const monthlyEarnings: { month: string; earnings: number; net: number }[] = [];
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];

    for (let i = 5; i >= 0; i--) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const nextMonthDate = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);

      const monthPayouts = payouts.filter(
        (p) =>
          p.createdAt && new Date(p.createdAt) >= monthDate && new Date(p.createdAt) < nextMonthDate
      );

      const monthGross = monthPayouts.reduce((sum, p) => sum + (p.grossAmount || 0), 0);
      const monthNet = monthPayouts
        .filter((p) => p.status === 'approved')
        .reduce((sum, p) => sum + (p.netAmount || 0), 0);

      monthlyEarnings.push({
        month: monthNames[monthDate.getMonth()],
        earnings: monthGross,
        net: monthNet,
      });
    }

    // Calculate fee breakdown from actual payout data
    const platformCommission = payouts.reduce((sum, p) => sum + (p.commission || 0), 0);
    const paymentProcessing = payouts.reduce((sum, p) => sum + (p.processingFee || 0), 0);

    return {
      summary: {
        totalEarnings: totalEarnings.toFixed(3),
        thisMonth: thisMonthEarnings.toFixed(3),
        monthlyGrowth: monthlyGrowthPercent.toFixed(0),
        pendingPayouts: pendingPayouts.toFixed(3),
        availableBalance: availableBalance.toFixed(3),
      },
      monthlyEarnings,
      feeBreakdown: {
        platformCommission: platformCommission.toFixed(3),
        paymentProcessing: paymentProcessing.toFixed(3),
      },
    };
  }

  async getPayoutStatsByUserId(userId: string): Promise<any> {
    const vendor = await this.vendorModel.findOne({ userId: new Types.ObjectId(userId) }).exec();

    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    return this.getPayoutStats(vendor._id.toString());
  }

  async getAdminStats(): Promise<any> {
    const allPayouts = await this.payoutModel.find().exec();

    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    // Calculate total earnings (all approved payouts)
    const totalEarnings = allPayouts
      .filter((p) => p.status === 'approved' && p.netAmount)
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    // Calculate this month's earnings (approved payouts)
    const thisMonthEarnings = allPayouts
      .filter(
        (p) =>
          p.status === 'approved' &&
          p.netAmount &&
          p.createdAt &&
          new Date(p.createdAt) >= currentMonthStart
      )
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    // Calculate last month's earnings (approved payouts)
    const lastMonthEarnings = allPayouts
      .filter(
        (p) =>
          p.status === 'approved' &&
          p.netAmount &&
          p.createdAt &&
          new Date(p.createdAt) >= lastMonthStart &&
          new Date(p.createdAt) < currentMonthStart
      )
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    // Calculate monthly growth percentage
    const monthlyGrowthPercent =
      lastMonthEarnings > 0
        ? ((thisMonthEarnings - lastMonthEarnings) / lastMonthEarnings) * 100
        : 0;

    // Calculate processed payouts (approved)
    const processedPayouts = allPayouts
      .filter((p) => p.status === 'approved' && p.netAmount)
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    // Calculate pending payouts
    const pendingPayouts = allPayouts
      .filter((p) => p.status === 'pending' && p.netAmount)
      .reduce((sum, p) => sum + (p.netAmount || 0), 0);

    // Calculate total (processed + pending)
    const totalPayouts = processedPayouts + pendingPayouts;

    // Calculate percentages
    const processedPercentage = totalPayouts > 0 ? (processedPayouts / totalPayouts) * 100 : 0;
    const pendingPercentage = totalPayouts > 0 ? (pendingPayouts / totalPayouts) * 100 : 0;

    return {
      totalEarnings: totalEarnings.toFixed(3),
      monthlyGrowth: monthlyGrowthPercent.toFixed(0),
      processedPayouts: {
        amount: processedPayouts.toFixed(3),
        percentage: processedPercentage.toFixed(0),
      },
      pendingPayouts: {
        amount: pendingPayouts.toFixed(3),
        percentage: pendingPercentage.toFixed(0),
      },
    };
  }
}
