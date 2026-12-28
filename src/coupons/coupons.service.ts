
import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ConflictException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';

@Injectable()
export class CouponsService {
    constructor(private readonly prisma: PrismaService) { }

    async validateCouponInTransaction(
        tx: Prisma.TransactionClient,
        code: string,
        subtotal: number,
        userId: string,
    ) {
        if (!Number.isFinite(subtotal) || subtotal <= 0) {
            throw new BadRequestException(
                'Order subtotal must be greater than zero.',
            );
        }

        const coupon = await tx.coupon.findUnique({
            where: {
                code: code.trim().toUpperCase(),
            },
        });

        if (!coupon || !coupon.isActive) {
            throw new BadRequestException(
                'Invalid or inactive coupon.',
            );
        }

        const now = new Date();

        if (coupon.startsAt && coupon.startsAt > now) {
            throw new BadRequestException(
                'This coupon is not active yet.',
            );
        }

        if (coupon.expiresAt && coupon.expiresAt <= now) {
            throw new BadRequestException(
                'This coupon has expired.',
            );
        }

        if (
            coupon.usageLimit !== null &&
            coupon.usedCount >= coupon.usageLimit
        ) {
            throw new BadRequestException(
                'This coupon has reached its usage limit.',
            );
        }
        const previousRedemption = await tx.couponRedemption.findUnique({
            where: {
                couponId_userId: {
                    couponId: coupon.id,
                    userId,
                },
            },
        });

        if (previousRedemption) {
            throw new BadRequestException(
                'You have already used this coupon.',
            );
        }

        if (
            coupon.minOrderAmount !== null &&
            subtotal < Number(coupon.minOrderAmount)
        ) {
            throw new BadRequestException(
                `Minimum order amount is ₦${Number(coupon.minOrderAmount).toLocaleString()}.`,
            );
        }

        let discount =
            coupon.type === 'PERCENTAGE'
                ? (subtotal * Number(coupon.value)) / 100
                : Number(coupon.value);

        if (coupon.maxDiscount !== null) {
            discount = Math.min(
                discount,
                Number(coupon.maxDiscount),
            );
        }

        discount = Math.min(discount, subtotal);
        discount = Math.round(discount * 100) / 100;

        return {
            couponId: coupon.id,
            code: coupon.code,
            subtotal,
            discount,
            total: Math.round((subtotal - discount) * 100) / 100,
        };
    }

    private validateConfiguration(
        type: string,
        value: number,
        startsAt?: Date | null,
        expiresAt?: Date | null,
    ) {
        if (!Number.isFinite(value) || value <= 0) {
            throw new BadRequestException('Coupon value must be greater than zero.');
        }

        if (type === 'PERCENTAGE' && value > 100) {
            throw new BadRequestException(
                'Percentage coupons cannot exceed 100%.',
            );
        }

        if (startsAt && expiresAt && startsAt >= expiresAt) {
            throw new BadRequestException(
                'Coupon expiry date must be after its start date.',
            );
        }
    }

    async create(dto: CreateCouponDto) {
        const code = dto.code.trim().toUpperCase();
        const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
        const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;

        this.validateConfiguration(
            dto.type,
            dto.value,
            startsAt,
            expiresAt,
        );

        try {
            return await this.prisma.coupon.create({
                data: {
                    code,
                    description: dto.description,
                    type: dto.type,
                    value: dto.value,
                    minOrderAmount: dto.minOrderAmount,
                    maxDiscount: dto.maxDiscount,
                    usageLimit: dto.usageLimit,
                    startsAt,
                    expiresAt,
                },
            });
        } catch (error) {
            if (
                typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 'P2002'
            ) {
                throw new ConflictException('This coupon code already exists.');
            }

            throw error;
        }
    }

    async findAll() {
        return this.prisma.coupon.findMany({
            orderBy: { createdAt: 'desc' },
        });
    }

    async findOne(id: string) {
        const coupon = await this.prisma.coupon.findUnique({
            where: { id },
        });

        if (!coupon) {
            throw new NotFoundException('Coupon not found.');
        }

        return coupon;
    }

    async update(id: string, dto: UpdateCouponDto) {
        const existing = await this.findOne(id);

        const type = dto.type ?? existing.type;
        const value =
            dto.value !== undefined ? dto.value : Number(existing.value);

        const startsAt =
            dto.startsAt !== undefined
                ? new Date(dto.startsAt)
                : existing.startsAt;

        const expiresAt =
            dto.expiresAt !== undefined
                ? new Date(dto.expiresAt)
                : existing.expiresAt;

        this.validateConfiguration(
            type,
            value,
            startsAt,
            expiresAt,
        );

        if (
            dto.usageLimit !== undefined &&
            dto.usageLimit < existing.usedCount
        ) {
            throw new BadRequestException(
                'Usage limit cannot be lower than the number of redemptions already used.',
            );
        }

        try {
            return await this.prisma.coupon.update({
                where: { id },
                data: {
                    ...(dto.code !== undefined && {
                        code: dto.code.trim().toUpperCase(),
                    }),
                    ...(dto.description !== undefined && {
                        description: dto.description,
                    }),
                    ...(dto.type !== undefined && { type: dto.type }),
                    ...(dto.value !== undefined && { value: dto.value }),
                    ...(dto.minOrderAmount !== undefined && {
                        minOrderAmount: dto.minOrderAmount,
                    }),
                    ...(dto.maxDiscount !== undefined && {
                        maxDiscount: dto.maxDiscount,
                    }),
                    ...(dto.usageLimit !== undefined && {
                        usageLimit: dto.usageLimit,
                    }),
                    ...(dto.startsAt !== undefined && { startsAt }),
                    ...(dto.expiresAt !== undefined && { expiresAt }),
                    ...(dto.isActive !== undefined && {
                        isActive: dto.isActive,
                    }),
                },
            });
        } catch (error) {
            if (
                typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 'P2002'
            ) {
                throw new ConflictException('This coupon code already exists.');
            }

            throw error;
        }
    }

    async deactivate(id: string) {
        await this.findOne(id);

        return this.prisma.coupon.update({
            where: { id },
            data: { isActive: false },
        });
    }

    async validateCoupon(code: string, subtotal: number) {
        if (!Number.isFinite(subtotal) || subtotal <= 0) {
            throw new BadRequestException('Order subtotal must be greater than zero.');
        }

        const coupon = await this.prisma.coupon.findUnique({
            where: {
                code: code.trim().toUpperCase(),
            },
        });

        if (!coupon || !coupon.isActive) {
            throw new BadRequestException('Invalid or inactive coupon.');
        }

        const now = new Date();

        if (coupon.startsAt && coupon.startsAt > now) {
            throw new BadRequestException('This coupon is not active yet.');
        }

        if (coupon.expiresAt && coupon.expiresAt <= now) {
            throw new BadRequestException('This coupon has expired.');
        }

        if (
            coupon.usageLimit !== null &&
            coupon.usedCount >= coupon.usageLimit
        ) {
            throw new BadRequestException('This coupon has reached its usage limit.');
        }

        if (
            coupon.minOrderAmount !== null &&
            subtotal < Number(coupon.minOrderAmount)
        ) {
            throw new BadRequestException(
                `Minimum order amount is ₦${Number(coupon.minOrderAmount).toLocaleString()}.`,
            );
        }

        let discount =
            coupon.type === 'PERCENTAGE'
                ? (subtotal * Number(coupon.value)) / 100
                : Number(coupon.value);

        if (coupon.maxDiscount !== null) {
            discount = Math.min(discount, Number(coupon.maxDiscount));
        }

        discount = Math.min(discount, subtotal);
        discount = Math.round(discount * 100) / 100;

        return {
            couponId: coupon.id,
            code: coupon.code,
            subtotal,
            discount,
            total: Math.round((subtotal - discount) * 100) / 100,
        };
    }
}
