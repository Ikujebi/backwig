import {
    CanActivate,
    ExecutionContext,
    Injectable,
    ServiceUnavailableException,
} from '@nestjs/common';

import { Reflector } from '@nestjs/core';

import { PrismaService } from '../../prisma/prisma.service';
import { SKIP_MAINTENANCE_KEY } from '../decorators/skip-maintenance.decorator';

@Injectable()
export class MaintenanceModeGuard implements CanActivate {
    constructor(
        private readonly prisma: PrismaService,
        private readonly reflector: Reflector,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const skipMaintenance = this.reflector.getAllAndOverride<boolean>(
            SKIP_MAINTENANCE_KEY,
            [
                context.getHandler(),
                context.getClass(),
            ],
        );

        if (skipMaintenance) {
            return true;
        }

        const settings = await this.prisma.storeSettings.findUnique({
            where: {
                id: 'default',
            },
            select: {
                maintenanceMode: true,
            },
        });

        if (!settings?.maintenanceMode) {
            return true;
        }

        throw new ServiceUnavailableException({
            statusCode: 503,
            message: 'The store is temporarily unavailable for maintenance. Please try again later.',
            error: 'Service Unavailable',
        });
    }
}