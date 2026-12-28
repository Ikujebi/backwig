
import {
    Injectable,
    BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { UpdateStoreSettingsDto } from './dto/update-store-settings.dto';

@Injectable()
export class StoreSettingsService {
    private readonly settingsId = 'default';

    private readonly defaultSettings = {
        storeName: 'Glamora',
        country: 'Nigeria',
        currency: 'NGN',
        timezone: 'Africa/Lagos',
        maintenanceMode: false,
        defaultShippingFee: 0,
        freeShippingThreshold: null,
        processingDays: 2,
    };

    private readonly settingsSelect = {
        id: true,
        storeName: true,
        tagline: true,
        description: true,
        logoUrl: true,
        supportEmail: true,
        supportPhone: true,
        address: true,
        city: true,
        state: true,
        country: true,
        currency: true,
        timezone: true,
        maintenanceMode: true,
        defaultShippingFee: true,
        freeShippingThreshold: true,
        processingDays: true,
        createdAt: true,
        updatedAt: true,
    } as const;

    constructor(
        private readonly prisma: PrismaService,
    ) {}

    private normalizeSettings(dto: UpdateStoreSettingsDto) {
        const normalized = { ...dto };

        const stringFields = [
            'storeName',
            'tagline',
            'description',
            'logoUrl',
            'supportEmail',
            'supportPhone',
            'address',
            'city',
            'state',
            'country',
            'currency',
            'timezone',
        ] as const;

        for (const field of stringFields) {
            const value = normalized[field];

            if (typeof value === 'string') {
                (normalized as Record<string, unknown>)[field] =
                    value.trim();
            }
        }

        if (normalized.currency) {
            normalized.currency = normalized.currency.toUpperCase();
        }

        if (normalized.supportEmail) {
            normalized.supportEmail =
                normalized.supportEmail.toLowerCase();
        }

        return normalized;
    }

    async getSettings() {
        return this.prisma.storeSettings.upsert({
            where: {
                id: this.settingsId,
            },
            create: {
                id: this.settingsId,
                ...this.defaultSettings,
            },
            update: {},
            select: this.settingsSelect,
        });
    }

    async updateSettings(dto: UpdateStoreSettingsDto) {
        if (Object.keys(dto).length === 0) {
            throw new BadRequestException(
                'At least one setting must be provided',
            );
        }

        const normalized = this.normalizeSettings(dto);

        return this.prisma.storeSettings.upsert({
            where: {
                id: this.settingsId,
            },
            create: {
                id: this.settingsId,
                ...this.defaultSettings,
                ...normalized,
            },
            update: normalized,
            select: this.settingsSelect,
        });
    }

    async setMaintenanceMode(enabled: boolean) {
        return this.prisma.storeSettings.upsert({
            where: {
                id: this.settingsId,
            },
            create: {
                id: this.settingsId,
                ...this.defaultSettings,
                maintenanceMode: enabled,
            },
            update: {
                maintenanceMode: enabled,
            },
            select: this.settingsSelect,
        });
    }
}
