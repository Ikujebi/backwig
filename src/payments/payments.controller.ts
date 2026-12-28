
import {
    Body,
    Controller,
    Get,
    Param,
    Post,
    Req,
    UseGuards,
    Headers,
    HttpCode,
    HttpStatus,
    ParseUUIDPipe,
} from '@nestjs/common';

import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';

import { SkipThrottle } from '@nestjs/throttler';

import { SkipMaintenance } from '../common/decorators/skip-maintenance.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { PaymentsService } from './payments.service';
import { InitializePaymentDto } from './dto/initialize-payment.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';

interface AuthenticatedRequest extends Request {
    user: {
        userId: string;
        email: string;
        role: 'CUSTOMER' | 'ADMIN' | 'STAFF';
    };
}

@Controller('payments')
export class PaymentsController {
    constructor(
        private readonly paymentsService: PaymentsService,
    ) {}

    // Initialize payment for an order.
    @Post('initialize')
    @UseGuards(JwtAuthGuard)
    initializePayment(
        @Req() req: AuthenticatedRequest,
        @Body() dto: InitializePaymentDto,
    ) {
        return this.paymentsService.initializePayment(
            req.user.userId,
            dto,
        );
    }

    // Verify a Paystack payment.
    @Post('verify')
    @UseGuards(JwtAuthGuard)
    verifyPayment(
        @Req() req: AuthenticatedRequest,
        @Body() dto: VerifyPaymentDto,
    ) {
        return this.paymentsService.verifyPaystackPayment(
            req.user.userId,
            dto.reference,
        );
    }

    // View payment history for an order.
    @Get('order/:orderId')
    @UseGuards(JwtAuthGuard)
    getOrderPayments(
        @Req() req: AuthenticatedRequest,
        @Param('orderId', ParseUUIDPipe) orderId: string,
    ) {
        return this.paymentsService.getOrderPayments(
            req.user.userId,
            orderId,
        );
    }

    // Receive Paystack webhook notifications.
    // Public endpoint protected by Paystack signature verification.
    @Post('webhook/paystack')
    @SkipThrottle()
    @SkipMaintenance()
    @HttpCode(HttpStatus.OK)
    async paystackWebhook(
        @Req() req: RawBodyRequest<Request>,
        @Headers('x-paystack-signature')
        signature: string | undefined,
    ) {
        return this.paymentsService.handlePaystackWebhook(
            req.rawBody,
            signature,
        );
    }
}
