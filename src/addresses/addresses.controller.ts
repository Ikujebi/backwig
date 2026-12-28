import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

import { AddressesService } from './addresses.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';

@Controller('addresses')
@UseGuards(JwtAuthGuard)
export class AddressesController {
  constructor(
    private readonly addressesService: AddressesService,
  ) {}

  @Post()
  create(
    @Req() req: { user: { userId: string } },
    @Body() dto: CreateAddressDto,
  ) {
    return this.addressesService.create(
      req.user.userId,
      dto,
    );
  }

  @Get()
  findAll(@Req() req: { user: { userId: string } }) {
    return this.addressesService.findAll(req.user.userId);
  }

  @Get(':id')
  findOne(
    @Req() req: { user: { userId: string } },
    @Param('id') id: string,
  ) {
    return this.addressesService.findOne(
      req.user.userId,
      id,
    );
  }

  @Patch(':id')
  update(
    @Req() req: { user: { userId: string } },
    @Param('id') id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.addressesService.update(
      req.user.userId,
      id,
      dto,
    );
  }

  @Patch(':id/default')
  setDefault(
    @Req() req: { user: { userId: string } },
    @Param('id') id: string,
  ) {
    return this.addressesService.setDefault(
      req.user.userId,
      id,
    );
  }

  @Delete(':id')
  remove(
    @Req() req: { user: { userId: string } },
    @Param('id') id: string,
  ) {
    return this.addressesService.remove(
      req.user.userId,
      id,
    );
  }
}