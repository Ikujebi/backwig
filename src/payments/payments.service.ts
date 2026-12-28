
import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ConflictException,
    UnauthorizedException,
    HttpException,
    ServiceUnavailableException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';

import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { InitializePaymentDto } from './dto/initialize-payment.dto';
import { PaystackProvider } from './providers/paystack.provider';

import {
    PaymentProvider,
    PaymentStatus,
    OrderStatus,
} from '../generated/prisma/client';

@Injectable()
export class PaymentsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly paystack: PaystackProvider,
        private readonly configService: ConfigService,
    ) { }

    // INITIALIZE PAYMENT

    async initializePayment(
        userId: string,
        dto: InitializePaymentDto,
    ) {
        const order = await this.prisma.order.findFirst({
            where: {
                id: dto.orderId,
                userId,
            },
            include: {
                user: true,
                payments: true,
            },
        });

        if (!order) {
            throw new NotFoundException('Order not found');
        }

        if (
            order.status === OrderStatus.CANCELLED ||
            order.status === OrderStatus.REFUNDED
        ) {
            throw new BadRequestException(
                'Payment cannot be made for this order',
            );
        }

        if (
            order.payments.some(
                (payment) =>
                    payment.status === PaymentStatus.SUCCESSFUL,
            )
        ) {
            throw new ConflictException(
                'This order has already been paid',
            );
        }

        if (
            order.payments.some(
                (payment) =>
                    payment.status === PaymentStatus.PENDING ||
                    payment.status === PaymentStatus.PROCESSING,
            )
        ) {
            throw new ConflictException(
                'A payment is already pending or processing for this order',
            );
        }

        if (dto.provider !== PaymentProvider.PAYSTACK) {
            throw new BadRequestException(
                'This payment provider is not connected yet',
            );
        }

        if (order.currency !== 'NGN') {
            throw new BadRequestException(
                'Paystack currently supports NGN orders only',
            );
        }

        if (!order.user.email) {
            throw new BadRequestException(
                'A valid customer email is required for payment',
            );
        }

        const amountInKoboDecimal = order.total.mul(100);

        if (
            !amountInKoboDecimal.isInteger() ||
            !amountInKoboDecimal.gt(0) ||
            !amountInKoboDecimal.lte(Number.MAX_SAFE_INTEGER)
        ) {
            throw new BadRequestException(
                'Invalid payment amount',
            );
        }

        const amountInKobo = amountInKoboDecimal.toNumber();
        const reference = `GLM-${randomUUID()}`;

        let payment;

        try {
            payment = await this.prisma.payment.create({
                data: {
                    orderId: order.id,
                    provider: PaymentProvider.PAYSTACK,
                    providerReference: reference,
                    amount: order.total,
                    currency: order.currency,
                    status: PaymentStatus.PENDING,
                },
            });
        } catch (error) {
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002'
            ) {
                throw new ConflictException(
                    'An active payment already exists for this order',
                );
            }

            throw error;
        }

        try {
            const callbackUrl =
                this.configService.get<string>(
                    'PAYMENT_CALLBACK_URL',
                );

            const checkout = await this.paystack.initializePayment({
                email: order.user.email,
                amount: amountInKobo,
                reference,
                callbackUrl,
            });

            return {
                message: 'Payment initialized successfully',
                paymentId: payment.id,
                reference,
                authorizationUrl: checkout.authorization_url,
                accessCode: checkout.access_code,
                amount: payment.amount,
                currency: payment.currency,
                status: payment.status,
            };
        } catch (error) {
            // A timeout or provider error does not prove
            // that Paystack failed to create the transaction.
            // Keep it recoverable through payment verification.

            await this.prisma.payment.updateMany({
                where: {
                    id: payment.id,
                    status: PaymentStatus.PENDING,
                },
                data: {
                    status: PaymentStatus.PROCESSING,
                },
            });

            if (error instanceof HttpException) {
                throw error;
            }

            throw new ServiceUnavailableException(
                'Unable to initialize payment. Please check the payment status before trying again.',
            );
        }
    }

    // GET PAYMENTS FOR AN ORDER

    async getOrderPayments(
        userId: string,
        orderId: string,
    ) {
        const order = await this.prisma.order.findFirst({
            where: {
                id: orderId,
                userId,
            },
            select: {
                id: true,
            },
        });

        if (!order) {
            throw new NotFoundException('Order not found');
        }

        return this.prisma.payment.findMany({
            where: {
                orderId: order.id,
            },
            orderBy: {
                createdAt: 'desc',
            },
        });
    }

    // VERIFY PAYSTACK PAYMENT


    async verifyPaystackPayment(
        userId: string,
        reference: string,
    ) {
        const payment = await this.prisma.payment.findFirst({
            where: {
                providerReference: reference,
                provider: PaymentProvider.PAYSTACK,
                order: {
                    userId,
                },
            },
            include: {
                order: true,
            },
        });

        if (!payment) {
            throw new NotFoundException('Payment not found');
        }

        if (payment.status === PaymentStatus.SUCCESSFUL) {
            return {
                message: 'Payment already verified',
                status: payment.status,
                orderId: payment.orderId,
            };
        }

        if (
            payment.status === PaymentStatus.FAILED ||
            payment.status === PaymentStatus.REFUNDED
        ) {
            throw new BadRequestException(
                'This payment cannot be verified',
            );
        }

        if (
            payment.order.status === OrderStatus.CANCELLED ||
            payment.order.status === OrderStatus.REFUNDED
        ) {
            throw new BadRequestException(
                'This order can no longer be paid',
            );
        }

        // Verify the original reference with Paystack.
        const result = await this.paystack.verifyPayment(reference);

        const expectedAmountDecimal = payment.amount.mul(100);

        if (
            !expectedAmountDecimal.isInteger() ||
            !expectedAmountDecimal.gt(0) ||
            !expectedAmountDecimal.lte(Number.MAX_SAFE_INTEGER)
        ) {
            throw new BadRequestException(
                'Invalid payment amount',
            );
        }

        const expectedAmount = expectedAmountDecimal.toNumber();

        // Confirm that Paystack returned the correct transaction.
        if (
            result.reference !== reference ||
            result.amount !== expectedAmount ||
            result.currency !== payment.currency
        ) {
            throw new BadRequestException(
                'Payment verification details do not match',
            );
        }

        // Successful payment.
        if (result.status === 'success') {
            return this.confirmSuccessfulPayment(
                payment.id,
                payment.orderId,
            );
        }

        // Paystack has confirmed that this transaction failed
        // or was abandoned.
        if (
            result.status === 'failed' ||
            result.status === 'abandoned'
        ) {
            const updated = await this.prisma.payment.updateMany({
                where: {
                    id: payment.id,
                    status: {
                        in: [
                            PaymentStatus.PENDING,
                            PaymentStatus.PROCESSING,
                        ],
                    },
                },
                data: {
                    status: PaymentStatus.FAILED,
                },
            });

            if (updated.count === 0) {
                const current = await this.prisma.payment.findUnique({
                    where: {
                        id: payment.id,
                    },
                    select: {
                        status: true,
                    },
                });

                if (current?.status === PaymentStatus.SUCCESSFUL) {
                    return {
                        message: 'Payment already verified',
                        status: PaymentStatus.SUCCESSFUL,
                        orderId: payment.orderId,
                    };
                }

                if (current?.status !== PaymentStatus.FAILED) {
                    throw new ConflictException(
                        'Payment status changed. Please check your order.',
                    );
                }
            }

            return {
                message: 'Paystack confirmed that this payment was not successful. You can start a new payment.',
                status: PaymentStatus.FAILED,
                orderId: payment.orderId,
            };
        }

        // Unknown, reversed, or still-processing transactions
        // must not be treated as successful or automatically failed.
        await this.prisma.payment.updateMany({
            where: {
                id: payment.id,
                status: PaymentStatus.PENDING,
            },
            data: {
                status: PaymentStatus.PROCESSING,
            },
        });

        return {
            message:
                result.status === 'reversed'
                    ? 'Paystack reports that this transaction was reversed. Manual review is required.'
                    : 'Payment is still being processed. Please check again later.',
            status: PaymentStatus.PROCESSING,
            providerStatus: result.status,
            orderId: payment.orderId,
            requiresManualReview: result.status === 'reversed',
        };
    }


    // PAYSTACK WEBHOOK

    async handlePaystackWebhook(
        rawBody: Buffer | undefined,
        signature: string | undefined,
    ) {
        if (!rawBody || !signature) {
            throw new UnauthorizedException(
                'Missing Paystack webhook signature or request body',
            );
        }

        if (
            !this.paystack.verifyWebhookSignature(
                rawBody,
                signature,
            )
        ) {
            throw new UnauthorizedException(
                'Invalid Paystack webhook signature',
            );
        }

        let event: {
            event?: string;
            data?: {
                reference?: string;
                amount?: number;
                currency?: string;
            };
        };

        try {
            event = JSON.parse(rawBody.toString('utf8'));
        } catch {
            throw new BadRequestException(
                'Invalid webhook payload',
            );
        }

        if (event.event !== 'charge.success') {
            return {
                message: 'Webhook event received',
                processed: false,
            };
        }

        const reference = event.data?.reference;

        if (!reference) {
            throw new BadRequestException(
                'Missing payment reference',
            );
        }

        const payment = await this.prisma.payment.findFirst({
            where: {
                providerReference: reference,
                provider: PaymentProvider.PAYSTACK,
            },
        });

        if (!payment) {
            throw new NotFoundException(
                'Payment record not found',
            );
        }

        if (payment.status === PaymentStatus.SUCCESSFUL) {
            return {
                message: 'Payment already processed',
                processed: true,
            };
        }

        if (
            payment.status !== PaymentStatus.PENDING &&
            payment.status !== PaymentStatus.PROCESSING
        ) {
            return {
                message: 'Payment is not eligible for processing',
                processed: false,
            };
        }

        const result = await this.paystack.verifyPayment(reference);

        const expectedAmount = payment.amount.mul(100);

        if (
            !expectedAmount.isInteger() ||
            !expectedAmount.gt(0) ||
            !expectedAmount.lte(Number.MAX_SAFE_INTEGER)
        ) {
            throw new BadRequestException(
                'Invalid payment amount',
            );
        }

        const amountInKobo = expectedAmount.toNumber();

        if (
            result.status !== 'success' ||
            result.reference !== reference ||
            result.amount !== amountInKobo ||
            result.currency !== payment.currency ||
            event.data?.amount !== amountInKobo ||
            event.data?.currency !== payment.currency
        ) {
            throw new BadRequestException(
                'Webhook payment details do not match',
            );
        }

        return this.confirmSuccessfulPayment(
            payment.id,
            payment.orderId,
        );
    }

    // SHARED PAYMENT CONFIRMATION

    private async confirmSuccessfulPayment(
        paymentId: string,
        orderId: string,
    ) {
        return this.prisma.$transaction(
            async (tx) => {
                const updated = await tx.payment.updateMany({
                    where: {
                        id: paymentId,
                        status: {
                            in: [
                                PaymentStatus.PENDING,
                                PaymentStatus.PROCESSING,
                            ],
                        },
                    },
                    data: {
                        status: PaymentStatus.SUCCESSFUL,
                        paidAt: new Date(),
                    },
                });

                if (updated.count === 0) {
                    const currentPayment =
                        await tx.payment.findUnique({
                            where: {
                                id: paymentId,
                            },
                            select: {
                                status: true,
                            },
                        });

                    if (
                        currentPayment?.status ===
                        PaymentStatus.SUCCESSFUL
                    ) {
                        return {
                            message: 'Payment already processed',
                            status: PaymentStatus.SUCCESSFUL,
                            orderId,
                        };
                    }

                    throw new ConflictException(
                        'Payment status has changed. Please check your order.',
                    );
                }

                const order = await tx.order.findUnique({
                    where: {
                        id: orderId,
                    },
                    select: {
                        status: true,
                    },
                });

                if (!order) {
                    throw new NotFoundException('Order not found');
                }

                if (
                    order.status === OrderStatus.CANCELLED ||
                    order.status === OrderStatus.REFUNDED
                ) {
                    return {
                        message:
                            'Payment received, but the order is cancelled or refunded. Manual review is required.',
                        status: PaymentStatus.SUCCESSFUL,
                        orderId,
                        requiresManualReview: true,
                    };
                }

                // Never move an order backwards.
                if (order.status === OrderStatus.PENDING) {
                    const orderUpdated = await tx.order.updateMany({
                        where: {
                            id: orderId,
                            status: OrderStatus.PENDING,
                        },
                        data: {
                            status: OrderStatus.CONFIRMED,
                        },
                    });

                    if (orderUpdated.count !== 1) {
                        throw new ConflictException(
                            'Order status changed during payment confirmation. Please refresh.',
                        );
                    }
                }

                return {
                    message: 'Payment verified successfully',
                    status: PaymentStatus.SUCCESSFUL,
                    orderId,
                };
            },
            {
                isolationLevel:
                    Prisma.TransactionIsolationLevel.Serializable,
            },
        );
    }
}
