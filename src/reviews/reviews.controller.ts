
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ModerateReviewDto } from './dto/moderate-review.dto';

interface AuthenticatedRequest {
  user: {
    userId: string;
    role: 'CUSTOMER' | 'ADMIN' | 'STAFF';
  };
}

@Controller('reviews')
@UseGuards(JwtAuthGuard)
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.create(req.user.userId, dto);
  }

  @Get('my-reviews')
  findMyReviews(@Req() req: AuthenticatedRequest) {
    return this.reviewsService.findMyReviews(req.user.userId);
  }

  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.update(req.user.userId, id, dto);
  }

  @Delete(':id')
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reviewsService.remove(req.user.userId, id);
  }

  @Patch(':id/moderation')
  moderate(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerateReviewDto,
  ) {
    if (!['ADMIN', 'STAFF'].includes(req.user.role)) {
      throw new ForbiddenException(
        'Only admins and staff can moderate reviews.',
      );
    }

    return this.reviewsService.moderate(id, dto);
  }
}

@Controller('products')
export class ProductReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get(':productId/reviews')
  findPublishedForProduct(
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.reviewsService.findPublishedForProduct(productId);
  }
}
