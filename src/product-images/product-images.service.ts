import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProductImagesService {
  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    cloudinary.config({
      cloud_name: configService.getOrThrow<string>(
        'CLOUDINARY_CLOUD_NAME',
      ),
      api_key: configService.getOrThrow<string>(
        'CLOUDINARY_API_KEY',
      ),
      api_secret: configService.getOrThrow<string>(
        'CLOUDINARY_API_SECRET',
      ),
      secure: true,
    });
  }

  private uploadToCloudinary(
    buffer: Buffer,
    productId: string,
  ): Promise<any> {
    return new Promise((resolve, reject) => {
      const upload = cloudinary.uploader.upload_stream(
        {
          folder: `glamora/products/${productId}`,
          resource_type: 'image',
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        },
        (error, result) => {
          if (error) {
            reject(error);
          } else if (result) {
            resolve(result);
          } else {
            reject(new Error('Cloudinary upload failed'));
          }
        },
      );

      upload.end(buffer);
    });
  }

  async upload(
    productId: string,
    file: Express.Multer.File,
    altText?: string,
    isPrimary = false,
  ) {
    if (!file) {
      throw new BadRequestException('Image file is required');
    }

    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const uploaded = await this.uploadToCloudinary(
      file.buffer,
      productId,
    );

    try {
      return await this.prisma.$transaction(async (tx) => {
        const currentImages = await tx.productImage.count({
          where: { productId },
        });

        if (currentImages >= 10) {
          throw new BadRequestException(
            'A product can have at most 10 images',
          );
        }

        if (isPrimary) {
          await tx.productImage.updateMany({
            where: { productId },
            data: { isPrimary: false },
          });
        }

        return tx.productImage.create({
          data: {
            productId,
            url: uploaded.secure_url,
            publicId: uploaded.public_id,
            format: uploaded.format,
            width: uploaded.width,
            height: uploaded.height,
            altText,
            isPrimary: isPrimary || currentImages === 0,
            sortOrder: currentImages,
            mediaType: 'IMAGE',
          },
        });
      });
    } catch (error) {
      await cloudinary.uploader.destroy(uploaded.public_id);
      throw error;
    }
  }

  async findByProduct(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return this.prisma.productImage.findMany({
      where: { productId },
      orderBy: [
        { isPrimary: 'desc' },
        { sortOrder: 'asc' },
      ],
    });
  }

  async setPrimary(productId: string, imageId: string) {
    const image = await this.prisma.productImage.findFirst({
      where: {
        id: imageId,
        productId,
      },
    });

    if (!image) {
      throw new NotFoundException('Product image not found');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.productImage.updateMany({
        where: { productId },
        data: { isPrimary: false },
      });

      return tx.productImage.update({
        where: { id: imageId },
        data: { isPrimary: true },
      });
    });
  }

  async remove(productId: string, imageId: string) {
    const image = await this.prisma.productImage.findFirst({
      where: {
        id: imageId,
        productId,
      },
    });

    if (!image) {
      throw new NotFoundException('Product image not found');
    }

    await cloudinary.uploader.destroy(image.publicId);

    await this.prisma.productImage.delete({
      where: { id: imageId },
    });

    return {
      message: 'Product image deleted successfully',
    };
  }
}