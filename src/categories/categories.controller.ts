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
    HttpCode,
    HttpStatus,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Controller('categories')
export class CategoriesController {
    constructor(
        private readonly categoriesService: CategoriesService,
    ) {}

    // PUBLIC ROUTES

    @Get()
    findAll() {
        return this.categoriesService.findAll();
    }

    @Get('admin/manage')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'STAFF')
    findAllPaginated(
        @Query('page', new DefaultValuePipe(1), ParseIntPipe)
        page: number,

        @Query('limit', new DefaultValuePipe(20), ParseIntPipe)
        limit: number,

        @Query('search')
        search?: string,

        @Query('isActive')
        isActive?: string,
    ) {
        if (
            isActive !== undefined &&
            !['true', 'false'].includes(isActive)
        ) {
            throw new BadRequestException(
                'isActive must be true or false',
            );
        }

        return this.categoriesService.findAllPaginated(
            page,
            limit,
            search,
            isActive === undefined
                ? undefined
                : isActive === 'true',
        );
    }

    // ADMIN: Create category.

    @Post()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'STAFF')
    create(@Body() dto: CreateCategoryDto) {
        return this.categoriesService.create(dto);
    }

    // ADMIN: Update category.

    @Patch(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'STAFF')
    update(
        @Param('id') id: string,
        @Body() dto: UpdateCategoryDto,
    ) {
        return this.categoriesService.update(id, dto);
    }

    // ADMIN: Delete category.

    @Delete(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN', 'STAFF')
    @HttpCode(HttpStatus.OK)
    remove(@Param('id') id: string) {
        return this.categoriesService.remove(id);
    }

    // PUBLIC: Get category by slug.
    @Get(':slug')
    findOne(@Param('slug') slug: string) {
        return this.categoriesService.findOneBySlug(slug);
    }
}