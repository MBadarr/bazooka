import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SubCategory } from './schemas/subcategory.schema';
import { CreateSubcategoryDto } from './dto/create-subcategory.dto';
import { UpdateSubcategoryDto } from './dto/update-subcategory.dto';

@Injectable()
export class SubcategoriesService {
  constructor(@InjectModel(SubCategory.name) private subcategoryModel: Model<SubCategory>) {}

  async create(createSubcategoryDto: CreateSubcategoryDto): Promise<SubCategory> {
    const createdSubcategory = new this.subcategoryModel(createSubcategoryDto);
    return createdSubcategory.save();
  }

  async findAll(): Promise<SubCategory[]> {
    return this.subcategoryModel
      .find()
      .populate('categoryId', 'title')
      .sort({ sortOrder: 1, createdAt: -1 })
      .exec();
  }

  async findByCategory(categoryId: string): Promise<SubCategory[]> {
    return this.subcategoryModel
      .find({ categoryId })
      .populate('categoryId', 'title')
      .sort({ sortOrder: 1, createdAt: -1 })
      .exec();
  }

  async findOne(id: string): Promise<SubCategory> {
    const subcategory = await this.subcategoryModel
      .findById(id)
      .populate('categoryId', 'title')
      .exec();
    if (!subcategory) {
      throw new NotFoundException(`Subcategory with ID ${id} not found`);
    }
    return subcategory;
  }

  async update(id: string, updateSubcategoryDto: UpdateSubcategoryDto): Promise<SubCategory> {
    const updatedSubcategory = await this.subcategoryModel
      .findByIdAndUpdate(id, updateSubcategoryDto, { new: true })
      .populate('categoryId', 'title')
      .exec();

    if (!updatedSubcategory) {
      throw new NotFoundException(`Subcategory with ID ${id} not found`);
    }

    return updatedSubcategory;
  }

  async remove(id: string): Promise<void> {
    const result = await this.subcategoryModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`Subcategory with ID ${id} not found`);
    }
  }
}
