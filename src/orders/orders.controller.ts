
import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    Post,
    Req,
    Query,
    UseGuards,
    ParseIntPipe,
    DefaultValuePipe,
} from '@nestjs/common';

import type { Request } from 'express';

import { OrdersService } from './orders.service';
import { CheckoutDto } from './dto/checkout.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
    user: {
        userId: string;
        email: string;
        role: 'CUSTOMER' | 'ADMIN' | 'STAFF';
    };
}

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
    constructor(
        private readonly ordersService: OrdersService,
    ) {}

    // CUSTOMER CHECKOUT

    @Post('checkout')
    checkout(
        @Req() req: AuthenticatedRequest,
        @Body() dto: CheckoutDto,
    ) {
        return this.ordersService.checkout(
            req.user.userId,
            dto,
        );
    }

    // CUSTOMER ORDER HISTORY

    @Get('my-orders')
    getMyOrders(
        @Req() req: AuthenticatedRequest,
        @Query('page', new DefaultValuePipe(1), ParseIntPipe)
        page: number,
        @Query('limit', new DefaultValuePipe(10), ParseIntPipe)
        limit: number,
    ) {
        return this.ordersService.getMyOrders(
            req.user.userId,
            page,
            limit,
        );
    }

    // CUSTOMER SINGLE ORDER

    @Get('my-orders/:orderId')
    getMyOrder(
        @Req() req: AuthenticatedRequest,
        @Param('orderId') orderId: string,
    ) {
        return this.ordersService.getMyOrder(
            req.user.userId,
            orderId,
        );
    }

    // ADMIN AND STAFF ORDER MANAGEMENT

    @Get()
    @UseGuards(RolesGuard)
    @Roles('ADMIN', 'STAFF')
    getAllOrders(
        @Query('page', new DefaultValuePipe(1), ParseIntPipe)
        page: number,

        @Query('limit', new DefaultValuePipe(20), ParseIntPipe)
        limit: number,

        @Query('status')
        status?: string,

        @Query('orderNumber')
        orderNumber?: string,

        @Query('customerEmail')
        customerEmail?: string,

        @Query('startDate')
        startDate?: string,

        @Query('endDate')
        endDate?: string,
    ) {
        return this.ordersService.getAllOrders(
            page,
            limit,
            status,
            orderNumber,
            customerEmail,
            startDate,
            endDate,
        );
    }

    // ADMIN AND STAFF UPDATE ORDER STATUS

    @Patch(':orderId/status')
    @UseGuards(RolesGuard)
    @Roles('ADMIN', 'STAFF')
    updateOrderStatus(
        @Req() req: AuthenticatedRequest,
        @Param('orderId') orderId: string,
        @Body() dto: UpdateOrderStatusDto,
    ) {
        return this.ordersService.updateOrderStatus(
            orderId,
            dto.status,
            req.user.userId,
        );
    }
}
