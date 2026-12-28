
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  Req,
} from '@nestjs/common';

import type { Request } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Query } from '@nestjs/common';
import { InventoryMovementsQueryDto } from './dto/inventory-movements-query.dto';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { ProductVariantsService } from './product-variants.service';
import { CreateVariantDto } from './dto/create-variant.dto';
import { UpdateVariantDto } from './dto/update-variant.dto';

interface AuthenticatedRequest extends Request {
  user: {
    userId: string;
    email: string;
    role: 'CUSTOMER' | 'ADMIN' | 'STAFF';
  };
}

@Controller()
export class ProductVariantsController {
  constructor(
    private readonly variantsService: ProductVariantsService,
  ) {}

  // PUBLIC: GET VARIANTS FOR A PRODUCT
  @Get('products/:productId/variants')
  findByProduct(@Param('productId') productId: string) {
    return this.variantsService.findByProduct(productId);
  }

  // PROTECTED: CREATE VARIANT
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Post('products/:productId/variants')
  create(
    @Param('productId') productId: string,
    @Body() dto: CreateVariantDto,
  ) {
    return this.variantsService.create(productId, dto);
  }

  // PROTECTED: LOW STOCK INVENTORY
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Get('inventory/low-stock')
  findLowStock() {
    return this.variantsService.findLowStock();
  }

  // PROTECTED: UPDATE VARIANT
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Patch('variants/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateVariantDto,
  ) {
    return this.variantsService.update(id, dto);
  }

  // PROTECTED: ADJUST STOCK
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Patch('variants/:id/stock')
  adjustStock(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: AdjustStockDto,
  ) {
    return this.variantsService.adjustStock(
      id,
      req.user.userId,
      dto,
    );
  }

  // PROTECTED: DEACTIVATE VARIANT
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Delete('variants/:id')
  deactivate(@Param('id') id: string) {
    return this.variantsService.deactivate(id);
  }


  // ADMIN: INVENTORY MOVEMENT HISTORY
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @Get('inventory/movements')
  findInventoryMovements(
    @Query() query: InventoryMovementsQueryDto,
  ) {
    return this.variantsService.findInventoryMovements(query);
  }

}
