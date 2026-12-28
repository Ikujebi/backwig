
import {
    Controller,
    Get,
    UseGuards,
} from '@nestjs/common';

import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('admin/dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'STAFF')
export class DashboardController {
    constructor(
        private readonly dashboardService: DashboardService,
    ) {}

    @Get('overview')
    getOverview() {
        return this.dashboardService.getOverview();
    }

    @Get('revenue')
    getRevenueChart() {
        return this.dashboardService.getRevenueChart();
    }

    @Get('orders')
    getOrdersChart() {
        return this.dashboardService.getOrdersChart();
    }

    @Get('inventory')
    getInventoryAlerts() {
        return this.dashboardService.getInventoryAlerts();
    }

    @Get('top-products')
    getTopProducts() {
        return this.dashboardService.getTopProducts();
    }
}
