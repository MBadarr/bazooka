import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { LoyaltyPointsProductsService } from './loyalty-points-products.service';
import { LoyaltyPointsProduct } from './schema/loyalty-points-products.schema';

describe('LoyaltyPointsProductsService', () => {
  let service: LoyaltyPointsProductsService;
  let mockModel: any;

  const mockProduct = {
    _id: '507f1f77bcf86cd799439011',
    amount: 1,
    points: 100,
    discountPercentage: 0,
    isActive: true,
    description: 'Test product',
    sortOrder: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    toJSON: jest.fn().mockReturnThis(),
  };

  beforeEach(async () => {
    mockModel = {
      findOne: jest.fn(),
      create: jest.fn(),
      find: jest.fn().mockReturnThis(),
      findById: jest.fn().mockReturnThis(),
      findByIdAndUpdate: jest.fn().mockReturnThis(),
      findByIdAndDelete: jest.fn(),
      countDocuments: jest.fn(),
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn(),
      save: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LoyaltyPointsProductsService,
        {
          provide: getModelToken(LoyaltyPointsProduct.name),
          useValue: mockModel,
        },
      ],
    }).compile();

    service = module.get<LoyaltyPointsProductsService>(LoyaltyPointsProductsService);
  });

  describe('create', () => {
    const createDto = {
      amount: 1,
      points: 100,
      discountPercentage: 0,
      isActive: true,
      description: 'Test product',
      sortOrder: 1,
    };

    it('should create a loyalty points product successfully', async () => {
      mockModel.findOne.mockResolvedValue(null);
      mockModel.create.mockResolvedValue(mockProduct);

      const result = await service.create(createDto);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Loyalty points product created successfully');
      expect(result.data).toHaveLength(1);
      expect(mockModel.findOne).toHaveBeenCalledWith({ amount: createDto.amount });
      expect(mockModel.create).toHaveBeenCalledWith(createDto);
    });

    it('should throw ConflictException if product with same amount exists', async () => {
      mockModel.findOne.mockResolvedValue(mockProduct);

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
      expect(mockModel.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return paginated products', async () => {
      const query = { page: 1, limit: 10 };
      mockModel.lean.mockResolvedValue([mockProduct]);
      mockModel.countDocuments.mockResolvedValue(1);

      const result = await service.findAll(query);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.pagination).toBeDefined();
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.total).toBe(1);
    });
  });

  describe('findOne', () => {
    it('should return a product by ID', async () => {
      mockModel.lean.mockResolvedValue(mockProduct);

      const result = await service.findOne('507f1f77bcf86cd799439011');

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(mockModel.findById).toHaveBeenCalledWith('507f1f77bcf86cd799439011');
    });

    it('should throw BadRequestException for invalid ID', async () => {
      await expect(service.findOne('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if product not found', async () => {
      mockModel.lean.mockResolvedValue(null);

      await expect(service.findOne('507f1f77bcf86cd799439011')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    const updateDto = { amount: 2, points: 200 };

    it('should update a product successfully', async () => {
      mockModel.findOne.mockResolvedValue(null);
      mockModel.lean.mockResolvedValue({ ...mockProduct, ...updateDto });

      const result = await service.update('507f1f77bcf86cd799439011', updateDto);

      expect(result.success).toBe(true);
      expect(result.message).toBe('Loyalty points product updated successfully');
    });

    it('should throw ConflictException if updating to existing amount', async () => {
      mockModel.findOne.mockResolvedValue(mockProduct);

      await expect(service.update('507f1f77bcf86cd799439011', updateDto)).rejects.toThrow(
        ConflictException
      );
    });
  });

  describe('remove', () => {
    it('should delete a product successfully', async () => {
      mockModel.findByIdAndDelete.mockResolvedValue(mockProduct);

      const result = await service.remove('507f1f77bcf86cd799439011');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Loyalty points product deleted successfully');
      expect(result.data).toHaveLength(0);
    });

    it('should throw NotFoundException if product not found', async () => {
      mockModel.findByIdAndDelete.mockResolvedValue(null);

      await expect(service.remove('507f1f77bcf86cd799439011')).rejects.toThrow(NotFoundException);
    });
  });

  describe('toggleStatus', () => {
    it('should toggle product status successfully', async () => {
      const productWithSave = { ...mockProduct, save: jest.fn().mockResolvedValue(mockProduct) };
      mockModel.findById.mockResolvedValue(productWithSave);

      const result = await service.toggleStatus('507f1f77bcf86cd799439011');

      expect(result.success).toBe(true);
      expect(productWithSave.save).toHaveBeenCalled();
    });
  });
});
