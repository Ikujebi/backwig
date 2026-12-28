import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { slugify } from './utils/slugify';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) { }

  // CREATE PRODUCT
  async create(dto: CreateProductDto) {
    const slug = await this.generateUniqueSlug(dto.name);

    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category || !category.isActive) {
        throw new BadRequestException('Invalid or inactive category');
      }
    }

    return this.prisma.product.create({
      data: {
        name: dto.name,
        slug,
        description: dto.description,
        shortDescription: dto.shortDescription,
        categoryId: dto.categoryId,
        isFeatured: dto.isFeatured ?? false,
        status: 'DRAFT',
      },
      include: {
        category: true,
        variants: true,
        images: true,
      },
    });
  }

  // GET ALL PRODUCTS
  async findAll(
    page = 1,
    limit = 12,
    categoryId?: string,
    sortBy: 'createdAt' | 'name' = 'createdAt',
    sortOrder: 'asc' | 'desc' = 'desc',
    isFeatured?: boolean,
  ) {
    const pagination = this.getPagination(page, limit);

    const where = {
      status: 'ACTIVE' as const,
      ...(categoryId ? { categoryId } : {}),
      ...(isFeatured !== undefined ? { isFeatured } : {}),
    };

    const orderBy =
      sortBy === 'name'
        ? [{ name: sortOrder }, { id: 'asc' as const }]
        : [{ createdAt: sortOrder }, { id: 'asc' as const }];

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy,
        include: {
          category: true,
          variants: {
            where: { isActive: true },
          },
          images: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      }),

      this.prisma.product.count({ where }),
    ]);

    return {
      data: products,
      pagination: {
        total,
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
        hasNextPage:
          pagination.page * pagination.limit < total,
        hasPreviousPage: pagination.page > 1,
      },
    };
  }
  // GET FEATURED PRODUCTS
  async findFeatured() {
    return this.prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        isFeatured: true,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        category: true,
        variants: {
          where: { isActive: true },
        },
        images: {
          orderBy: { sortOrder: 'asc' },
        },
      },
      take: 8,
    });
  }

  // GET SINGLE PRODUCT
  async findOne(slug: string) {
    const product = await this.prisma.product.findUnique({
      where: { slug },
      include: {
        category: true,
        variants: {
          where: { isActive: true },
        },
        images: {
          orderBy: { sortOrder: 'asc' },
        },
        reviews: {
          where: { isPublished: true },
        },
      },
    });

    if (!product || product.status !== 'ACTIVE') {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  // UPDATE PRODUCT
  async update(id: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Product not found');
    }

    let slug = existing.slug;

    if (dto.name && dto.name !== existing.name) {
      slug = await this.generateUniqueSlug(dto.name, id);
    }

    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category || !category.isActive) {
        throw new BadRequestException('Invalid or inactive category');
      }
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        ...dto,
        slug,
      },
      include: {
        category: true,
        variants: true,
        images: true,
      },
    });
  }

  // ARCHIVE PRODUCT
  async archive(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.prisma.product.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
  }

  // SEARCH PRODUCTS
  async search(
    query: string,
    page = 1,
    limit = 12,
  ) {
    const searchTerm = query?.trim();

    if (!searchTerm) {
      throw new BadRequestException(
        'Search query is required',
      );
    }

    if (searchTerm.length > 100) {
      throw new BadRequestException(
        'Search query cannot exceed 100 characters',
      );
    }

    const pagination = this.getPagination(page, limit);

    const where = {
      status: 'ACTIVE' as const,
      OR: [
        {
          name: {
            contains: searchTerm,
            mode: 'insensitive' as const,
          },
        },
        {
          description: {
            contains: searchTerm,
            mode: 'insensitive' as const,
          },
        },
      ],
    };

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'asc' },
        ],
        include: {
          category: true,
          variants: {
            where: { isActive: true },
          },
          images: {
            orderBy: { sortOrder: 'asc' },
          },
        },
      }),

      this.prisma.product.count({ where }),
    ]);

    return {
      data: products,
      pagination: {
        total,
        page: pagination.page,
        limit: pagination.limit,
        totalPages: Math.ceil(total / pagination.limit),
        hasNextPage:
          pagination.page * pagination.limit < total,
        hasPreviousPage: pagination.page > 1,
      },
    };
  }

  // GENERATE UNIQUE SLUG
  private async generateUniqueSlug(
    name: string,
    excludeId?: string,
  ): Promise<string> {
    const baseSlug = slugify(name);

    if (!baseSlug) {
      throw new BadRequestException('Product name cannot generate a valid URL');
    }

    let slug = baseSlug;
    let counter = 1;

    while (true) {
      const existing = await this.prisma.product.findUnique({
        where: { slug },
      });

      if (!existing || existing.id === excludeId) {
        return slug;
      }

      counter++;
      slug = `${baseSlug}-${counter}`;
    }
  }
  private getPagination(page: number, limit: number) {
    const safePage = Math.max(1, Math.floor(page) || 1);
    const safeLimit = Math.min(
      50,
      Math.max(1, Math.floor(limit) || 12),
    );

    return {
      page: safePage,
      limit: safeLimit,
      skip: (safePage - 1) * safeLimit,
    };
  }
}