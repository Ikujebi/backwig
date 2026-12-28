
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';

import {
    ThrottlerModule,
    ThrottlerGuard,
} from '@nestjs/throttler';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

import { MaintenanceModeGuard } from './common/guards/maintenance-mode.guard';
import { PrismaModule } from './prisma/prisma.module';
import { ContactModule } from './contact/contact.module';
import { AuthModule } from './auth/auth.module';
import { ProductsModule } from './products/products.module';
import { CategoriesModule } from './categories/categories.module';
import { ProductVariantsModule } from './product-variants/product-variants.module';
import { ProductImagesModule } from './product-images/product-images.module';

import { CartModule } from './cart/cart.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';

import { AddressesModule } from './addresses/addresses.module';
import { WishlistModule } from './wishlist/wishlist.module';
import { ReviewsModule } from './reviews/reviews.module';
import { CouponsModule } from './coupons/coupons.module';
import { ShipmentsModule } from './shipments/shipments.module';
import { UsersModule } from './users/users.module';
import { MessagingModule } from './messaging/messaging.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { StoreSettingsModule } from './store-settings/store-settings.module';
import { validateEnvironment } from './config/env.validation';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: '.env',
            cache: true,
            validate: validateEnvironment,
        }),

        // Global API rate limiting.
        ThrottlerModule.forRoot([
            {
                name: 'default',
                ttl: 60_000,
                limit: 120,
            },
        ]),

        // Database and authentication.
        PrismaModule,
        AuthModule,

        // Product catalog.
        ProductsModule,
        CategoriesModule,
        ProductVariantsModule,
        ProductImagesModule,

        // Shopping and orders.
        CartModule,
        OrdersModule,
        PaymentsModule,

        // Customer features.
        AddressesModule,
        WishlistModule,
        ReviewsModule,
        CouponsModule,
        ShipmentsModule,

        // Administration and communication.
        MessagingModule,
        DashboardModule,
        StoreSettingsModule,
        UsersModule,
        ContactModule,
    ],

    controllers: [
        AppController,
    ],

    providers: [
        AppService,

        // Global maintenance protection.
        {
            provide: APP_GUARD,
            useClass: MaintenanceModeGuard,
        },

        // Global API rate limiting.
        {
            provide: APP_GUARD,
            useClass: ThrottlerGuard,
        },
    ],
})
export class AppModule {}
