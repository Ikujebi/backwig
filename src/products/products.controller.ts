
import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    ParseIntPipe,
    DefaultValuePipe,
    UseGuards,
    BadRequestException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Controller('products')
export class ProductsController {
    constructor(
        private readonly productsService: ProductsService,
    ) {}

    // PUBLIC ROUTES

    @Get()
    findAll(
        @Query('page', new DefaultValuePipe(1), ParseIntPipe)
        page: number,

        @Query('limit', new DefaultValuePipe(12), ParseIntPipe)
        limit: number,

        @Query('categoryId')
        categoryId?: string,

        @Query('sortBy')
        sortBy: string = 'createdAt',

        @Query('sortOrder')
        sortOrder: string = 'desc',

        @Query('featured')
        featured?: string,
    ) {
        if (!['createdAt', 'name'].includes(sortBy)) {
            throw new BadRequestException(
                'Invalid sortBy value',
            );
        }

        if (!['asc', 'desc'].includes(sortOrder)) {
            throw new BadRequestException(
                'Invalid sortOrder value',
            );
        }

        if (
            featured !== undefined &&
            !['true', 'false'].includes(featured)
        ) {
            throw new BadRequestException(
                'featured must be true or false',
            );
        }

        return this.productsService.findAll(
            page,
            limit,
            categoryId,
            sortBy as 'createdAt' | 'name',
            sortOrder as 'asc' | 'desc',
            featured === undefined
                ? undefined
                : featured === 'true',
        );
    }

    @Get('featured')
    findFeatured() {
        return this.productsService.findFeatured();
    }

    @Get('search')
    search(
        @Query('q') query: string,
        @Query('page', new DefaultValuePipe(1), ParseIntPipe)
        page: number,
        @Query('limit', new DefaultValuePipe(12), ParseIntPipe)
        limit: number,
    ) {
        return this.productsService.search(
            query,
            page,
            limit,
        );
    }

    @Get(':slug')
    findOne(@Param('slug') slug: string) {
        return this.productsService.findOne(slug);
    }

    // PROTECTED ADMIN ROUTES

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'STAFF')
    @Post()
    create(@Body() dto: CreateProductDto) {
        return this.productsService.create(dto);
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'STAFF')
    @Patch(':id')
    update(
        @Param('id') id: string,
        @Body() dto: UpdateProductDto,
    ) {
        return this.productsService.update(id, dto);
    }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'STAFF')
    @Delete(':id')
    archive(@Param('id') id: string) {
        return this.productsService.archive(id);
    }
}
