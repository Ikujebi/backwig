import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVariantDto } from './dto/create-variant.dto';
import { UpdateVariantDto } from './dto/update-variant.dto';
import { InventoryMovementsQueryDto } from './dto/inventory-movements-query.dto';

@Injectable()
export class ProductVariantsService {
  constructor(private readonly prisma: PrismaService) { }

  // CREATE VARIANT
  async create(productId: string, dto: CreateVariantDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const sku = dto.sku.trim().toUpperCase();

    const existingSku = await this.prisma.productVariant.findUnique({
      where: { sku },
    });

    if (existingSku) {
      throw new ConflictException('SKU already exists');
    }

    return this.prisma.productVariant.create({
      data: {
        productId,
        name: dto.name,
        sku,
        price: dto.price,
        compareAtPrice: dto.compareAtPrice,
        stockQuantity: dto.stockQuantity ?? 0,
        lowStockThreshold: dto.lowStockThreshold ?? 5,
        attributes: dto.attributes,
      },
    });
  }

  // GET VARIANTS FOR A PRODUCT
  async findByProduct(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.prisma.productVariant.findMany({
      where: { productId },
      orderBy: { createdAt: 'asc' },
    });
  }

  // UPDATE VARIANT
  async update(id: string, dto: UpdateVariantDto) {
    const variant = await this.prisma.productVariant.findUnique({
      where: { id },
    });

    if (!variant) {
      throw new NotFoundException('Variant not found');
    }

    const sku = dto.sku?.trim().toUpperCase();

    if (sku && sku !== variant.sku) {
      const existingSku = await this.prisma.productVariant.findUnique({
        where: { sku },
      });

      if (existingSku) {
        throw new ConflictException('SKU already exists');
      }
    }

    return this.prisma.productVariant.update({
      where: { id },
      data: {
        ...dto,
        sku,
      },
    });
  }


  // ADJUST STOCK AND RECORD INVENTORY MOVEMENT
  async adjustStock(
    id: string,
    userId: string,
    dto: AdjustStockDto,
  ) {
    if (!Number.isInteger(dto.change) || dto.change === 0) {
      throw new BadRequestException(
        'Stock change must be a non-zero integer',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.findUnique({
        where: { id },
      });

      if (!variant) {
        throw new NotFoundException('Variant not found');
      }

      const stockBefore = variant.stockQuantity;
      const stockAfter = stockBefore + dto.change;

      if (stockAfter < 0) {
        throw new BadRequestException('Insufficient stock');
      }

      // Update stock only if its original quantity is unchanged.
      const updated = await tx.productVariant.updateMany({
        where: {
          id,
          stockQuantity: stockBefore,
        },
        data: {
          stockQuantity: {
            increment: dto.change,
          },
        },
      });

      if (updated.count !== 1) {
        throw new ConflictException(
          'Stock changed. Please refresh and try again.',
        );
      }

      // Record the inventory movement.
      await tx.inventoryMovement.create({
        data: {
          variantId: id,
          userId,
          quantity: dto.change,
          reason: dto.reason,
          note: dto.note,
          stockBefore,
          stockAfter,
        },
      });

      return tx.productVariant.findUnique({
        where: { id },
      });
    });
  }


  // LOW STOCK VARIANTS
  async findLowStock() {
    const variants = await this.prisma.productVariant.findMany({
      where: {
        isActive: true,
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    });

    return variants.filter(
      (variant) =>
        variant.stockQuantity <= variant.lowStockThreshold,
    );
  }

  // DEACTIVATE VARIANT

  // DEACTIVATE VARIANT
  async deactivate(id: string) {
    const variant = await this.prisma.productVariant.findUnique({
      where: { id },
      include: {
        cartItems: true,
        orderItems: {
          include: {
            order: {
              select: {
                status: true,
              },
            },
          },
        },
      },
    });

    if (!variant) {
      throw new NotFoundException('Variant not found');
    }

    const hasActiveCartItems = variant.cartItems.length > 0;

    const hasUnresolvedOrders = variant.orderItems.some(
      (item) =>
        item.order.status === 'PENDING' ||
        item.order.status === 'CONFIRMED' ||
        item.order.status === 'PROCESSING',
    );

    if (hasActiveCartItems || hasUnresolvedOrders) {
      throw new ConflictException(
        'This variant is currently in use and cannot be deactivated.',
      );
    }

    return this.prisma.productVariant.update({
      where: { id },
      data: { isActive: false },
    });
  }

  async findInventoryMovements(query: InventoryMovementsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const fromDate = query.from
      ? new Date(query.from)
      : undefined;

    const toDate = query.to
      ? new Date(query.to)
      : undefined;

    if (
      fromDate &&
      toDate &&
      fromDate.getTime() > toDate.getTime()
    ) {
      throw new BadRequestException(
        'The from date cannot be later than the to date',
      );
    }

    const where = {
      ...(query.variantId
        ? { variantId: query.variantId }
        : {}),
      ...(query.userId
        ? { userId: query.userId }
        : {}),
      ...(query.reason
        ? { reason: query.reason }
        : {}),
      ...(fromDate || toDate
        ? {
            createdAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              {
                variant: {
                  sku: {
                    contains: query.search,
                    mode: 'insensitive' as const,
                  },
                },
              },
              {
                variant: {
                  name: {
                    contains: query.search,
                    mode: 'insensitive' as const,
                  },
                },
              },
              {
                variant: {
                  product: {
                    name: {
                      contains: query.search,
                      mode: 'insensitive' as const,
                    },
                  },
                },
              },
              {
                note: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const [movements, total] = await this.prisma.$transaction([
      this.prisma.inventoryMovement.findMany({
        where,
        skip,
        take: limit,
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          variant: {
            select: {
              id: true,
              name: true,
              sku: true,
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                },
              },
            },
          },
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.inventoryMovement.count({ where }),
    ]);

    return {
      data: movements,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

}