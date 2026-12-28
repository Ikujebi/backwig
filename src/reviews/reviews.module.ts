
import { Module } from '@nestjs/common';

import { ReviewsService } from './reviews.service';
import {
  ReviewsController,
  ProductReviewsController,
} from './reviews.controller';

@Module({
  controllers: [
    ReviewsController,
    ProductReviewsController,
  ],
  providers: [ReviewsService],
})
export class ReviewsModule {}
