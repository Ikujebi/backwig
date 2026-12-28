import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';

import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaystackProvider } from './providers/paystack.provider';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [
    PrismaModule,
    HttpModule,
  ],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    PaystackProvider,
  ],
  exports: [
    PaymentsService,
    PaystackProvider,
  ],
})
export class PaymentsModule {}