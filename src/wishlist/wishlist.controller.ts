import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { WishlistService } from './wishlist.service';
import { AddWishlistItemDto } from './dto/add-wishlist-item.dto';

@Controller('wishlist')
@UseGuards(JwtAuthGuard)
export class WishlistController {
  constructor(
    private readonly wishlistService: WishlistService,
  ) {}

  @Get()
  findAll(@Req() req: { user: { userId: string } }) {
    return this.wishlistService.findAll(req.user.userId);
  }

  @Post('items')
  add(
    @Req() req: { user: { userId: string } },
    @Body() dto: AddWishlistItemDto,
  ) {
    return this.wishlistService.add(req.user.userId, dto);
  }

  @Get('items/:productId/check')
  isWishlisted(
    @Req() req: { user: { userId: string } },
    @Param('productId') productId: string,
  ) {
    return this.wishlistService.isWishlisted(
      req.user.userId,
      productId,
    );
  }

  @Delete('items/:productId')
  remove(
    @Req() req: { user: { userId: string } },
    @Param('productId') productId: string,
  ) {
    return this.wishlistService.remove(
      req.user.userId,
      productId,
    );
  }
}