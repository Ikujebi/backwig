
import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ConflictException,
} from '@nestjs/common';

import { randomUUID } from 'crypto';
import { StoreSettingsService } from '../store-settings/store-settings.service';
import { PrismaService } from '../prisma/prisma.service';
import { CheckoutDto } from './dto/checkout.dto';

import {
    OrderStatus,
    InventoryMovementReason,
    Prisma,
} from '../generated/prisma/client';

import { CouponsService } from '../coupons/coupons.service';

@Injectable()
export class OrdersService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly couponsService: CouponsService,
        private readonly storeSettingsService: StoreSettingsService,
    ) { }

    async checkout(userId: string, dto: CheckoutDto) {
        const settings = await this.storeSettingsService.getSettings();

        return this.prisma.$transaction(
            async (tx) => {
                const cart = await tx.cart.findUnique({
                    where: { userId },
                    include: {
                        items: {
                            include: {
                                variant: {
                                    include: {
                                        product: true,
                                    },
                                },
                            },
                        },
                    },
                });

                if (!cart || cart.items.length === 0) {
                    throw new BadRequestException('Your cart is empty');
                }

                let subtotal = new Prisma.Decimal(0);
                const orderItems = [];

                for (const item of cart.items) {
                    const variant = item.variant;

                    if (
                        !variant.isActive ||
                        variant.product.status !== 'ACTIVE'
                    ) {
                        throw new BadRequestException(
                            `${variant.product.name} is no longer available`,
                        );
                    }

                    const stockUpdate = await tx.productVariant.updateMany({
                        where: {
                            id: variant.id,
                            isActive: true,
                            stockQuantity: {
                                gte: item.quantity,
                            },
                        },
                        data: {
                            stockQuantity: {
                                decrement: item.quantity,
                            },
                        },
                    });

                    if (stockUpdate.count !== 1) {
                        throw new ConflictException(
                            `Insufficient stock for ${variant.product.name}`,
                        );
                    }

                    await tx.inventoryMovement.create({
                        data: {
                            variantId: variant.id,
                            userId,
                            quantity: -item.quantity,
                            reason: InventoryMovementReason.SALE,
                            note: 'Stock deducted during order checkout',
                            stockBefore: variant.stockQuantity,
                            stockAfter:
                                variant.stockQuantity - item.quantity,
                        },
                    });

                    const unitPrice = variant.price;
                    const lineTotal = unitPrice.mul(item.quantity);

                    subtotal = subtotal.add(lineTotal);

                    orderItems.push({
                        productId: variant.productId,
                        variantId: variant.id,
                        productName: variant.product.name,
                        variantName: variant.name,
                        sku: variant.sku,
                        unitPrice,
                        quantity: item.quantity,
                        lineTotal,
                    });
                }

                const shippingFee = new Prisma.Decimal(0);

                let discount = new Prisma.Decimal(0);
                let couponId: string | null = null;

                if (dto.couponCode) {
                    const couponResult =
                        await this.couponsService.validateCouponInTransaction(
                            tx,
                            dto.couponCode,
                            Number(subtotal),
                            userId,
                        );

                    discount = new Prisma.Decimal(
                        couponResult.discount,
                    );

                    couponId = couponResult.couponId;
                }

                const total = subtotal
                    .add(shippingFee)
                    .sub(discount);

                const orderNumber = `GLM-${randomUUID()
                    .replace(/-/g, '')
                    .slice(0, 12)
                    .toUpperCase()}`;

                const order = await tx.order.create({
                    data: {
                        orderNumber,
                        userId,
                        status: OrderStatus.PENDING,
                        subtotal,
                        shippingFee,
                        discount,
                        total,
                        currency: 'NGN',
                        shippingName: dto.shippingName,
                        shippingPhone: dto.shippingPhone,
                        shippingAddress1: dto.shippingAddress1,
                        shippingAddress2: dto.shippingAddress2,
                        shippingCity: dto.shippingCity,
                        shippingState: dto.shippingState,
                        shippingPostalCode: dto.shippingPostalCode,
                        shippingCountry: dto.shippingCountry ?? 'Nigeria',
                        notes: dto.customerNote,
                        items: {
                            create: orderItems,
                        },
                    },
                    include: {
                        items: true,
                    },
                });

                // Record coupon usage.
                if (couponId) {
                    const coupon = await tx.coupon.findUnique({
                        where: { id: couponId },
                        select: {
                            usageLimit: true,
                            usedCount: true,
                            isActive: true,
                            startsAt: true,
                            expiresAt: true,
                        },
                    });

                    if (!coupon || !coupon.isActive) {
                        throw new ConflictException(
                            'This coupon is no longer available.',
                        );
                    }

                    const now = new Date();

                    if (
                        (coupon.startsAt && coupon.startsAt > now) ||
                        (coupon.expiresAt && coupon.expiresAt <= now)
                    ) {
                        throw new ConflictException(
                            'This coupon is no longer active.',
                        );
                    }

                    const couponUpdate = await tx.coupon.updateMany({
                        where: {
                            id: couponId,
                            isActive: true,
                            AND: [
                                {
                                    usedCount: coupon.usedCount,
                                },
                                ...(coupon.usageLimit !== null
                                    ? [
                                        {
                                            usedCount: {
                                                lt: coupon.usageLimit,
                                            },
                                        },
                                    ]
                                    : []),
                            ],
                        },
                        data: {
                            usedCount: {
                                increment: 1,
                            },
                        },
                    });

                    if (couponUpdate.count !== 1) {
                        throw new ConflictException(
                            'This coupon has reached its usage limit. Please try another coupon.',
                        );
                    }

                    try {
                        await tx.couponRedemption.create({
                            data: {
                                couponId,
                                userId,
                                orderId: order.id,
                            },
                        });
                    } catch (error) {
                        if (
                            error instanceof
                            Prisma.PrismaClientKnownRequestError &&
                            error.code === 'P2002'
                        ) {
                            throw new ConflictException(
                                'You have already used this coupon.',
                            );
                        }

                        throw error;
                    }
                }

                await tx.cartItem.deleteMany({
                    where: {
                        cartId: cart.id,
                    },
                });

                return order;
            },
            {
                isolationLevel:
                    Prisma.TransactionIsolationLevel.Serializable,
            },
        );
    }

    async getMyOrders(
        userId: string,
        page = 1,
        limit = 10,
    ) {
        const pagination = this.getPagination(page, limit);

        const where: Prisma.OrderWhereInput = {
            userId,
        };

        const [orders, total] = await this.prisma.$transaction([
            this.prisma.order.findMany({
                where,
                skip: pagination.skip,
                take: pagination.limit,
                orderBy: [
                    { createdAt: 'desc' },
                    { id: 'asc' },
                ],
                include: {
                    items: true,
                    payments: true,
                    shipments: true,
                },
            }),

            this.prisma.order.count({ where }),
        ]);

        return {
            data: orders,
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

    async getMyOrder(userId: string, orderId: string) {
        const order = await this.prisma.order.findFirst({
            where: {
                id: orderId,
                userId,
            },
            include: {
                items: true,
                payments: true,
                shipments: true,
            },
        });

        if (!order) {
            throw new NotFoundException('Order not found');
        }

        return order;
    }

    async getAllOrders(
        page = 1,
        limit = 20,
        status?: string,
        orderNumber?: string,
        customerEmail?: string,
        startDate?: string,
        endDate?: string,
    ) {
        const pagination = this.getPagination(page, limit);

        if (
            status &&
            !Object.values(OrderStatus).includes(status as OrderStatus)
        ) {
            throw new BadRequestException('Invalid order status');
        }

        const searchOrderNumber = orderNumber?.trim();
        const searchEmail = customerEmail?.trim();

        const createdAt: Prisma.DateTimeFilter = {};

        if (startDate) {
            const parsedStart = new Date(startDate);

            if (Number.isNaN(parsedStart.getTime())) {
                throw new BadRequestException('Invalid start date');
            }

            createdAt.gte = parsedStart;
        }

        if (endDate) {
            const parsedEnd = new Date(endDate);

            if (Number.isNaN(parsedEnd.getTime())) {
                throw new BadRequestException('Invalid end date');
            }

            createdAt.lte = parsedEnd;
        }

        if (
            startDate &&
            endDate &&
            createdAt.gte &&
            createdAt.lte &&
            createdAt.gte > createdAt.lte
        ) {
            throw new BadRequestException(
                'Start date cannot be later than end date',
            );
        }

        const where: Prisma.OrderWhereInput = {
            ...(status
                ? { status: status as OrderStatus }
                : {}),

            ...(searchOrderNumber
                ? {
                    orderNumber: {
                        contains: searchOrderNumber,
                        mode: 'insensitive',
                    },
                }
                : {}),

            ...(searchEmail
                ? {
                    user: {
                        email: {
                            contains: searchEmail,
                            mode: 'insensitive',
                        },
                    },
                }
                : {}),

            ...(startDate || endDate
                ? { createdAt }
                : {}),
        };

        const [orders, total] = await this.prisma.$transaction([
            this.prisma.order.findMany({
                where,
                skip: pagination.skip,
                take: pagination.limit,
                orderBy: [
                    { createdAt: 'desc' },
                    { id: 'asc' },
                ],
                include: {
                    user: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true,
                        },
                    },
                    items: true,
                    payments: true,
                    shipments: true,
                },
            }),

            this.prisma.order.count({ where }),
        ]);

        return {
            data: orders,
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

    async updateOrderStatus(
        orderId: string,
        status: OrderStatus,
        actorUserId: string,
    ) {
        return this.prisma.$transaction(
            async (tx) => {
                const order = await tx.order.findUnique({
                    where: { id: orderId },
                    include: {
                        payments: true,
                        items: true,
                    },
                });

                if (!order) {
                    throw new NotFoundException('Order not found');
                }

                // Terminal statuses cannot be changed.
                if (
                    order.status === OrderStatus.DELIVERED ||
                    order.status === OrderStatus.CANCELLED ||
                    order.status === OrderStatus.REFUNDED
                ) {
                    throw new BadRequestException(
                        'This order can no longer be updated',
                    );
                }

                // Define permitted transitions.
                const allowedTransitions: Record<
                    OrderStatus,
                    OrderStatus[]
                > = {
                    PENDING: [
                        OrderStatus.CONFIRMED,
                        OrderStatus.CANCELLED,
                    ],
                    CONFIRMED: [
                        OrderStatus.PROCESSING,
                        OrderStatus.CANCELLED,
                    ],
                    PROCESSING: [
                        OrderStatus.SHIPPED,
                        OrderStatus.CANCELLED,
                    ],
                    SHIPPED: [
                        OrderStatus.DELIVERED,
                    ],
                    DELIVERED: [],
                    CANCELLED: [],
                    REFUNDED: [],
                };

                if (!allowedTransitions[order.status].includes(status)) {
                    throw new BadRequestException(
                        `Cannot change order status from ${order.status} to ${status}`,
                    );
                }

                // An order cannot be confirmed until payment succeeds.
                if (status === OrderStatus.CONFIRMED) {
                    const hasSuccessfulPayment = order.payments.some(
                        (payment) => payment.status === 'SUCCESSFUL',
                    );

                    if (!hasSuccessfulPayment) {
                        throw new ConflictException(
                            'Cannot confirm this order because payment has not been completed.',
                        );
                    }
                }

                // Cancellation requires payment reconciliation first.
                if (status === OrderStatus.CANCELLED) {
                    const hasActiveOrSuccessfulPayment =
                        order.payments.some(
                            (payment) =>
                                payment.status === 'PENDING' ||
                                payment.status === 'PROCESSING' ||
                                payment.status === 'SUCCESSFUL',
                        );

                    if (hasActiveOrSuccessfulPayment) {
                        throw new ConflictException(
                            'This order has an active or successful payment. Resolve the payment before cancelling.',
                        );
                    }

                    // Restore stock for every order item.
                    for (const item of order.items) {
                        if (!item.variantId) {
                            throw new ConflictException(
                                `Cannot restore stock for ${item.productName}: its product variant no longer exists.`,
                            );
                        }

                        const variant =
                            await tx.productVariant.findUnique({
                                where: { id: item.variantId },
                                select: {
                                    stockQuantity: true,
                                },
                            });

                        if (!variant) {
                            throw new ConflictException(
                                `Cannot restore stock for ${item.productName}: variant not found.`,
                            );
                        }

                        const restored =
                            await tx.productVariant.updateMany({
                                where: {
                                    id: item.variantId,
                                    stockQuantity: variant.stockQuantity,
                                },
                                data: {
                                    stockQuantity: {
                                        increment: item.quantity,
                                    },
                                },
                            });

                        if (restored.count !== 1) {
                            throw new ConflictException(
                                `Unable to restore stock for ${item.productName}`,
                            );
                        }

                        await tx.inventoryMovement.create({
                            data: {
                                variantId: item.variantId,
                                userId: actorUserId,
                                quantity: item.quantity,
                                reason: InventoryMovementReason.RESTOCK,
                                note: `Stock restored after cancellation of order ${order.orderNumber}`,
                                stockBefore: variant.stockQuantity,
                                stockAfter:
                                    variant.stockQuantity + item.quantity,
                            },
                        });
                    }

                    // Release coupon redemption when the order is cancelled.
                    const redemption =
                        await tx.couponRedemption.findUnique({
                            where: {
                                orderId: order.id,
                            },
                        });

                    if (redemption) {
                        const couponUpdate =
                            await tx.coupon.updateMany({
                                where: {
                                    id: redemption.couponId,
                                    usedCount: {
                                        gt: 0,
                                    },
                                },
                                data: {
                                    usedCount: {
                                        decrement: 1,
                                    },
                                },
                            });

                        if (couponUpdate.count !== 1) {
                            throw new ConflictException(
                                'Unable to release coupon usage. Please resolve this before cancelling the order.',
                            );
                        }

                        await tx.couponRedemption.delete({
                            where: {
                                id: redemption.id,
                            },
                        });
                    }
                }

                // Update only if the original status is unchanged.
                const updated = await tx.order.updateMany({
                    where: {
                        id: orderId,
                        status: order.status,
                    },
                    data: {
                        status,
                    },
                });

                if (updated.count !== 1) {
                    throw new ConflictException(
                        'Order status changed. Please refresh and try again.',
                    );
                }

                return tx.order.findUnique({
                    where: { id: orderId },
                    include: {
                        items: true,
                        payments: true,
                        shipments: true,
                    },
                });
            },
            {
                isolationLevel:
                    Prisma.TransactionIsolationLevel.Serializable,
            },
        );
    }
    private getPagination(page: number, limit: number) {
        const safePage = Math.max(1, Math.floor(page) || 1);
        const safeLimit = Math.min(
            50,
            Math.max(1, Math.floor(limit) || 20),
        );

        return {
            page: safePage,
            limit: safeLimit,
            skip: (safePage - 1) * safeLimit,
        };
    }
}
