import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PayoutPolicies, PayoutPoliciesDocument } from './schemas/payout-policies.schema';
import { CreatePayoutPoliciesDto } from './dto/create-payout-policies.dto';
import { UpdatePayoutPoliciesDto } from './dto/update-payout-policies.dto';

@Injectable()
export class PayoutPoliciesService {
  constructor(
    @InjectModel(PayoutPolicies.name)
    private readonly payoutPoliciesModel: Model<PayoutPoliciesDocument>
  ) {}

  async create(dto: CreatePayoutPoliciesDto) {
    const payout = await this.payoutPoliciesModel.create(dto);
    return this.mapIdString(payout.toJSON());
  }

  async findAll() {
    const docs = await this.payoutPoliciesModel.find().sort({ createdAt: -1 }).lean();
    return docs.map((doc) => this.mapIdString(doc));
  }

  async findOne(id: string) {
    const doc = await this.payoutPoliciesModel.findById(id).lean();
    if (!doc) throw new NotFoundException('Payout policies not found');
    return this.mapIdString(doc);
  }

  async update(id: string, dto: UpdatePayoutPoliciesDto) {
    const updated = await this.payoutPoliciesModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .lean();
    if (!updated) throw new NotFoundException('Payout policies not found');
    return this.mapIdString(updated);
  }

  async remove(id: string) {
    const deleted = await this.payoutPoliciesModel.findByIdAndDelete(id).lean();
    if (!deleted) throw new NotFoundException('Payout policies not found');
    return { deleted: true };
  }
  /**
   * Returns all payout policy records.
   */
  async getAllPolicies() {
    const policies = await this.payoutPoliciesModel.find().lean();
    return policies.map((policy) => this.mapIdString(policy));
  }

  private mapIdString<T extends { _id?: any }>(doc: T): any {
    if (!doc) return doc as any;
    const ret: any = { ...doc };
    if (ret._id != null) {
      ret.id = ret._id.toString();
      delete ret._id;
    }
    return ret;
  }
}
