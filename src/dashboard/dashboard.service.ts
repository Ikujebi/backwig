
import { Injectable } from '@nestjs/common';

import {
    UserRole,
    PaymentStatus,
    OrderStatus,
} from '../generated/prisma/client';

import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
    constructor(private readonly prisma: PrismaService) { }

    private getMonthStart(date: Date): Date {
        return new Date(
            Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1),
        );
    }

    private getMonthKey(date: Date): string {
        return `${date.getUTCFullYear()}-${String(
            date.getUTCMonth() + 1,
        ).padStart(2, '0')}`;
    }

    private getMonthLabels() {
        const now = new Date();
        const months: { key: string; label: string }[] = [];

        for (let i = 11; i >= 0; i--) {
            const date = new Date(
                Date.UTC(
                    now.getUTCFullYear(),
                    now.getUTCMonth() - i,
                    1,
                ),
            );

            months.push({
                key: this.getMonthKey(date),
                label: date.toLocaleString('en-US', {
                    month: 'short',
                    year: 'numeric',
                    timeZone: 'UTC',
                }),
            });
        }

        return months;
    }

    async getOverview() {
        const now = new Date();
        const currentMonthStart = this.getMonthStart(now);

        const previousMonthStart = new Date(
            Date.UTC(
                now.getUTCFullYear(),
                now.getUTCMonth() - 1,
                1,
            ),
        );

        const previousMonthEnd = currentMonthStart;

        const twelveMonthsAgo = new Date(
            Date.UTC(
                now.getUTCFullYear(),
                now.getUTCMonth() - 11,
                1,
            ),
        );

        const months = this.getMonthLabels();

        const [
            totalCustomers,
            totalProducts,
            totalOrders,
            pendingOrders,
            totalRevenue,
            currentMonthRevenue,
            previousMonthRevenue,
            currentMonthOrders,
            previousMonthOrders,
            currentMonthCustomers,
            previousMonthCustomers,
            lowStockVariants,
            recentOrders,
            monthlyPayments,
            monthlyOrders,
            monthlyCustomers,
            orderStatusGroups,
            topProducts,
        ] = await Promise.all([
            this.prisma.user.count({
                where: { role: UserRole.CUSTOMER },
            }),

            this.prisma.product.count(),

            this.prisma.order.count(),

            this.prisma.order.count({
                where: { status: OrderStatus.PENDING },
            }),

            this.prisma.payment.aggregate({
                where: { status: PaymentStatus.SUCCESSFUL },
                _sum: { amount: true },
            }),

            this.prisma.payment.aggregate({
                where: {
                    status: PaymentStatus.SUCCESSFUL,
                    createdAt: { gte: currentMonthStart },
                },
                _sum: { amount: true },
            }),

            this.prisma.payment.aggregate({
                where: {
                    status: PaymentStatus.SUCCESSFUL,
                    createdAt: {
                        gte: previousMonthStart,
                        lt: previousMonthEnd,
                    },
                },
                _sum: { amount: true },
            }),

            this.prisma.order.count({
                where: { createdAt: { gte: currentMonthStart } },
            }),

            this.prisma.order.count({
                where: {
                    createdAt: {
                        gte: previousMonthStart,
                        lt: previousMonthEnd,
                    },
                },
            }),

            this.prisma.user.count({
                where: {
                    role: UserRole.CUSTOMER,
                    createdAt: { gte: currentMonthStart },
                },
            }),

            this.prisma.user.count({
                where: {
                    role: UserRole.CUSTOMER,
                    createdAt: {
                        gte: previousMonthStart,
                        lt: previousMonthEnd,
                    },
                },
            }),

            this.prisma.productVariant.findMany({
                where: {
                    isActive: true,
                    stockQuantity: {
                        lte: this.prisma.productVariant.fields.lowStockThreshold,
                    },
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
                orderBy: { stockQuantity: 'asc' },
            }),

            this.prisma.order.findMany({
                take: 10,
                orderBy: { createdAt: 'desc' },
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
                },
            }),

            this.prisma.payment.findMany({
                where: {
                    status: PaymentStatus.SUCCESSFUL,
                    createdAt: { gte: twelveMonthsAgo },
                },
                select: {
                    amount: true,
                    createdAt: true,
                },
            }),

            this.prisma.order.findMany({
                where: {
                    createdAt: { gte: twelveMonthsAgo },
                },
                select: {
                    createdAt: true,
                },
            }),

            this.prisma.user.findMany({
                where: {
                    role: UserRole.CUSTOMER,
                    createdAt: { gte: twelveMonthsAgo },
                },
                select: {
                    createdAt: true,
                },
            }),

            this.prisma.order.groupBy({
                by: ['status'],
                _count: { _all: true },
            }),

            this.prisma.orderItem.groupBy({
                by: ['productName'],
                _sum: {
                    quantity: true,
                    lineTotal: true,
                },
                orderBy: {
                    _sum: { quantity: 'desc' },
                },
                take: 5,
            }),
        ]);

        // Prepare monthly chart buckets.
        const revenueByMonth = new Map<string, number>();
        const ordersByMonth = new Map<string, number>();
        const customersByMonth = new Map<string, number>();

        for (const month of months) {
            revenueByMonth.set(month.key, 0);
            ordersByMonth.set(month.key, 0);
            customersByMonth.set(month.key, 0);
        }

        for (const payment of monthlyPayments) {
            const key = this.getMonthKey(payment.createdAt);

            if (revenueByMonth.has(key)) {
                revenueByMonth.set(
                    key,
                    (revenueByMonth.get(key) ?? 0) +
                    Number(payment.amount),
                );
            }
        }

        for (const order of monthlyOrders) {
            const key = this.getMonthKey(order.createdAt);

            if (ordersByMonth.has(key)) {
                ordersByMonth.set(
                    key,
                    (ordersByMonth.get(key) ?? 0) + 1,
                );
            }
        }

        for (const customer of monthlyCustomers) {
            const key = this.getMonthKey(customer.createdAt);

            if (customersByMonth.has(key)) {
                customersByMonth.set(
                    key,
                    (customersByMonth.get(key) ?? 0) + 1,
                );
            }
        }

        const revenueChart = months.map((month) => ({
            month: month.label,
            revenue: Number(
                (revenueByMonth.get(month.key) ?? 0).toFixed(2),
            ),
        }));

        const ordersChart = months.map((month) => ({
            month: month.label,
            orders: ordersByMonth.get(month.key) ?? 0,
        }));

        const customerGrowthChart = months.map((month) => ({
            month: month.label,
            customers: customersByMonth.get(month.key) ?? 0,
        }));

        const orderStatusChart = orderStatusGroups.map((group) => ({
            status: group.status,
            count: group._count._all,
        }));

        const topSellingProducts = topProducts.map((product) => ({
            name: product.productName,
            quantitySold: product._sum.quantity ?? 0,
            revenue: Number(
                (product._sum.lineTotal ?? 0).toString(),
            ),
        }));

        // Calculate percentage changes safely.
        const calculateGrowth = (
            current: number,
            previous: number,
        ) => {
            if (previous === 0) {
                return current > 0 ? 100 : 0;
            }

            return Number(
                (((current - previous) / previous) * 100).toFixed(2),
            );
        };

        const currentRevenue = Number(
            currentMonthRevenue._sum.amount ?? 0,
        );

        const previousRevenue = Number(
            previousMonthRevenue._sum.amount ?? 0,
        );

        return {
            summary: {
                totalCustomers,
                totalProducts,
                totalOrders,
                pendingOrders,

                totalRevenue: Number(
                    totalRevenue._sum.amount ?? 0,
                ),

                currentMonthRevenue: currentRevenue,

                previousMonthRevenue: previousRevenue,

                revenueGrowth: calculateGrowth(
                    currentRevenue,
                    previousRevenue,
                ),

                currentMonthOrders,
                previousMonthOrders,

                orderGrowth: calculateGrowth(
                    currentMonthOrders,
                    previousMonthOrders,
                ),

                currentMonthCustomers,
                previousMonthCustomers,

                customerGrowth: calculateGrowth(
                    currentMonthCustomers,
                    previousMonthCustomers,
                ),
            },

            charts: {
                revenue: revenueChart,
                orders: ordersChart,
                customerGrowth: customerGrowthChart,
                orderStatus: orderStatusChart,
                topProducts: topSellingProducts,
            },

            inventory: {
                lowStockCount: lowStockVariants.length,
                lowStockVariants,
            },

            recentOrders,
        };
    }

    async getRevenueChart() {
        const months = this.getMonthLabels();
        const startDate = new Date(
            `${months[0].key}-01T00:00:00.000Z`,
        );

        const payments = await this.prisma.payment.findMany({
            where: {
                status: PaymentStatus.SUCCESSFUL,
                createdAt: { gte: startDate },
            },
            select: {
                amount: true,
                createdAt: true,
            },
        });

        const totals = new Map<string, number>();

        for (const month of months) {
            totals.set(month.key, 0);
        }

        for (const payment of payments) {
            const key = this.getMonthKey(payment.createdAt);

            if (totals.has(key)) {
                totals.set(
                    key,
                    (totals.get(key) ?? 0) + Number(payment.amount),
                );
            }
        }

        return months.map((month) => ({
            month: month.label,
            revenue: Number(
                (totals.get(month.key) ?? 0).toFixed(2),
            ),
        }));
    }

    async getOrdersChart() {
        const months = this.getMonthLabels();
        const startDate = new Date(
            `${months[0].key}-01T00:00:00.000Z`,
        );

        const [orders, statusGroups] = await Promise.all([
            this.prisma.order.findMany({
                where: { createdAt: { gte: startDate } },
                select: { createdAt: true },
            }),

            this.prisma.order.groupBy({
                by: ['status'],
                _count: { _all: true },
            }),
        ]);

        const totals = new Map<string, number>();

        for (const month of months) {
            totals.set(month.key, 0);
        }

        for (const order of orders) {
            const key = this.getMonthKey(order.createdAt);

            if (totals.has(key)) {
                totals.set(
                    key,
                    (totals.get(key) ?? 0) + 1,
                );
            }
        }

        return {
            monthly: months.map((month) => ({
                month: month.label,
                orders: totals.get(month.key) ?? 0,
            })),

            statusDistribution: statusGroups.map((group) => ({
                status: group.status,
                count: group._count._all,
            })),
        };
    }

    async getInventoryAlerts() {
        const lowStockVariants =
            await this.prisma.productVariant.findMany({
                where: {
                    isActive: true,
                    stockQuantity: {
                        lte: this.prisma.productVariant.fields.lowStockThreshold,
                    },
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
                orderBy: { stockQuantity: 'asc' },
            });

        return {
            totalLowStockVariants: lowStockVariants.length,
            variants: lowStockVariants,
        };
    }

    async getTopProducts() {
        const products = await this.prisma.orderItem.groupBy({
            by: ['productName'],
            _sum: {
                quantity: true,
                lineTotal: true,
            },
            orderBy: {
                _sum: { quantity: 'desc' },
            },
            take: 10,
        });

        return products.map((product) => ({
            name: product.productName,
            quantitySold: product._sum.quantity ?? 0,
            revenue: Number(
                product._sum.lineTotal ?? 0,
            ),
        }));
    }

}
