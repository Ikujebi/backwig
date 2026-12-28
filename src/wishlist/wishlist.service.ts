import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { AddWishlistItemDto } from './dto/add-wishlist-item.dto';

@Injectable()
export class WishlistService {
  constructor(private readonly prisma: PrismaService) {}

  // GET CUSTOMER WISHLIST
  async findAll(userId: string) {
    const wishlist = await this.prisma.wishlist.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: {
              include: {
                images: {
                  orderBy: { sortOrder: 'asc' },
                },
                variants: {
                  where: { isActive: true },
                },
                category: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    return wishlist ?? { items: [] };
  }

  // ADD PRODUCT TO WISHLIST
  async add(userId: string, dto: AddWishlistItemDto) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: dto.productId,
        status: 'ACTIVE',
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const wishlist = await this.prisma.wishlist.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });

    try {
      return await this.prisma.wishlistItem.create({
        data: {
          wishlistId: wishlist.id,
          productId: dto.productId,
        },
      });
    } catch (error) {
      if (
        error instanceof Error &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Product is already in your wishlist',
        );
      }

      throw error;
    }
  }

  // CHECK IF PRODUCT IS WISHLISTED
  async isWishlisted(userId: string, productId: string) {
    const item = await this.prisma.wishlistItem.findFirst({
      where: {
        productId,
        wishlist: {
          userId,
        },
      },
      select: { id: true },
    });

    return {
      productId,
      isWishlisted: !!item,
    };
  }

  // REMOVE PRODUCT FROM WISHLIST
  async remove(userId: string, productId: string) {
    const wishlist = await this.prisma.wishlist.findUnique({
      where: { userId },
    });

    if (!wishlist) {
      throw new NotFoundException('Wishlist not found');
    }

    const item = await this.prisma.wishlistItem.findUnique({
      where: {
        wishlistId_productId: {
          wishlistId: wishlist.id,
          productId,
        },
      },
    });

    if (!item) {
      throw new NotFoundException(
        'Product not found in your wishlist',
      );
    }

    await this.prisma.wishlistItem.delete({
      where: { id: item.id },
    });

    return {
      message: 'Product removed from wishlist successfully',
    };
  }
}