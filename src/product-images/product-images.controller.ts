
import {
  Controller,
  Post,
  Get,
  Delete,
  Patch,
  Param,
  Body,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';

import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { ProductImagesService } from './product-images.service';

@Controller()
export class ProductImagesController {
  constructor(
    private readonly imagesService: ProductImagesService,
  ) {}

  // PROTECTED: UPLOAD PRODUCT IMAGE

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Post('products/:productId/images')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
      fileFilter: (_req, file, callback) => {
        const allowedTypes = [
          'image/jpeg',
          'image/png',
          'image/webp',
        ];

        if (!allowedTypes.includes(file.mimetype)) {
          return callback(
            new BadRequestException(
              'Only JPG, PNG and WebP images are allowed',
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  upload(
    @Param('productId') productId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('altText') altText?: string,
    @Body('isPrimary') isPrimary?: string,
  ) {
    return this.imagesService.upload(
      productId,
      file,
      altText,
      isPrimary === 'true',
    );
  }

  // PUBLIC: GET PRODUCT IMAGES

  @Get('products/:productId/images')
  findByProduct(@Param('productId') productId: string) {
    return this.imagesService.findByProduct(productId);
  }

  // PROTECTED: SET PRIMARY IMAGE

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Patch('products/:productId/images/:imageId/primary')
  setPrimary(
    @Param('productId') productId: string,
    @Param('imageId') imageId: string,
  ) {
    return this.imagesService.setPrimary(productId, imageId);
  }

  // PROTECTED: REMOVE IMAGE

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Delete('products/:productId/images/:imageId')
  remove(
    @Param('productId') productId: string,
    @Param('imageId') imageId: string,
  ) {
    return this.imagesService.remove(productId, imageId);
  }
}
