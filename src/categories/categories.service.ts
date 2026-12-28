import {
    Injectable,
    NotFoundException,
    ConflictException,
    BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
    constructor(
        private readonly prisma: PrismaService,
    ) {}

    private generateSlug(name: string): string {
        return name
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    private async validateParent(
        parentId?: string | null,
        categoryId?: string,
    ) {
        if (!parentId) return;

        if (parentId === categoryId) {
            throw new BadRequestException(
                'A category cannot be its own parent',
            );
        }

        const parent = await this.prisma.category.findUnique({
            where: { id: parentId },
            select: {
                id: true,
                isActive: true,
            },
        });

        if (!parent) {
            throw new NotFoundException(
                'Parent category not found',
            );
        }

        if (!parent.isActive) {
            throw new BadRequestException(
                'Cannot assign an inactive category as parent',
            );
        }

        if (!categoryId) return;

        // Prevent circular category relationships.
        let frontier = [categoryId];
        const descendants = new Set<string>();

        while (frontier.length > 0) {
            const children = await this.prisma.category.findMany({
                where: {
                    parentId: {
                        in: frontier,
                    },
                },
                select: {
                    id: true,
                },
            });

            frontier = children
                .map((child) => child.id)
                .filter((id) => !descendants.has(id));

            frontier.forEach((id) => descendants.add(id));
        }

        if (descendants.has(parentId)) {
            throw new BadRequestException(
                'Cannot create a circular category relationship',
            );
        }
    }

    // PUBLIC: Get all active root categories with active children.
    async findAll() {
        return this.prisma.category.findMany({
            where: {
                isActive: true,
                parentId: null,
            },
            orderBy: [
                { sortOrder: 'asc' },
                { name: 'asc' },
            ],
            include: {
                children: {
                    where: {
                        isActive: true,
                    },
                    orderBy: [
                        { sortOrder: 'asc' },
                        { name: 'asc' },
                    ],
                },
            },
        });
    }

    // ADMIN: Paginated category management.
    async findAllPaginated(
        page = 1,
        limit = 20,
        search?: string,
        isActive?: boolean,
    ) {
        const safePage = Math.max(
            1,
            Math.floor(page) || 1,
        );

        const safeLimit = Math.min(
            50,
            Math.max(1, Math.floor(limit) || 20),
        );

        const searchTerm = search?.trim();

        const where = {
            ...(isActive !== undefined ? { isActive } : {}),
            ...(searchTerm
                ? {
                    name: {
                        contains: searchTerm,
                        mode: 'insensitive' as const,
                    },
                }
                : {}),
        };

        const [categories, total] =
            await this.prisma.$transaction([
                this.prisma.category.findMany({
                    where,
                    skip: (safePage - 1) * safeLimit,
                    take: safeLimit,
                    orderBy: [
                        { sortOrder: 'asc' },
                        { name: 'asc' },
                    ],
                    include: {
                        parent: true,
                        children: {
                            orderBy: [
                                { sortOrder: 'asc' },
                                { name: 'asc' },
                            ],
                        },
                        _count: {
                            select: {
                                products: true,
                            },
                        },
                    },
                }),

                this.prisma.category.count({ where }),
            ]);

        return {
            data: categories,
            pagination: {
                total,
                page: safePage,
                limit: safeLimit,
                totalPages: Math.ceil(total / safeLimit),
                hasNextPage: safePage * safeLimit < total,
                hasPreviousPage: safePage > 1,
            },
        };
    }

    // PUBLIC: Get one active category by slug.
    async findOneBySlug(slug: string) {
        const category = await this.prisma.category.findUnique({
            where: { slug },
            include: {
                children: {
                    where: {
                        isActive: true,
                    },
                    orderBy: [
                        { sortOrder: 'asc' },
                        { name: 'asc' },
                    ],
                },
            },
        });

        if (!category || !category.isActive) {
            throw new NotFoundException('Category not found');
        }

        return category;
    }

    // ADMIN: Create category.
    async create(dto: CreateCategoryDto) {
        const slug = this.generateSlug(dto.name);

        if (!slug) {
            throw new BadRequestException(
                'Category name must contain valid characters',
            );
        }

        await this.validateParent(dto.parentId);

        const existing = await this.prisma.category.findUnique({
            where: { slug },
            select: { id: true },
        });

        if (existing) {
            throw new ConflictException(
                'A category with this name already exists',
            );
        }

        try {
            return await this.prisma.category.create({
                data: {
                    name: dto.name.trim(),
                    slug,
                    description: dto.description,
                    imageUrl: dto.imageUrl,
                    parentId: dto.parentId,
                    sortOrder: dto.sortOrder ?? 0,
                },
            });
        } catch (error) {
            if (
                typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 'P2002'
            ) {
                throw new ConflictException(
                    'A category with this name already exists',
                );
            }

            throw error;
        }
    }

    // ADMIN: Update category.
    async update(
        id: string,
        dto: UpdateCategoryDto,
    ) {
        const existing = await this.prisma.category.findUnique({
            where: { id },
        });

        if (!existing) {
            throw new NotFoundException('Category not found');
        }

        if (
            Object.prototype.hasOwnProperty.call(dto, 'parentId')
        ) {
            await this.validateParent(dto.parentId, id);
        }

        try {
            return await this.prisma.category.update({
                where: { id },
                data: {
                    ...(dto.name !== undefined
                        ? { name: dto.name.trim() }
                        : {}),
                    ...(dto.description !== undefined
                        ? { description: dto.description }
                        : {}),
                    ...(dto.imageUrl !== undefined
                        ? { imageUrl: dto.imageUrl }
                        : {}),
                    ...(dto.parentId !== undefined
                        ? { parentId: dto.parentId }
                        : {}),
                    ...(dto.sortOrder !== undefined
                        ? { sortOrder: dto.sortOrder }
                        : {}),
                    ...(dto.isActive !== undefined
                        ? { isActive: dto.isActive }
                        : {}),
                },
            });
        } catch (error) {
            if (
                typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 'P2003'
            ) {
                throw new ConflictException(
                    'Invalid category relationship',
                );
            }

            throw error;
        }
    }

    // ADMIN: Delete category safely.
    async remove(id: string) {
        const category = await this.prisma.category.findUnique({
            where: { id },
            include: {
                _count: {
                    select: {
                        products: true,
                        children: true,
                    },
                },
            },
        });

        if (!category) {
            throw new NotFoundException('Category not found');
        }

        if (
            category._count.products > 0 ||
            category._count.children > 0
        ) {
            throw new ConflictException(
                'Cannot delete a category containing products or child categories. Deactivate it instead.',
            );
        }

        await this.prisma.category.delete({
            where: { id },
        });

        return {
            message: 'Category deleted successfully',
        };
    }
}