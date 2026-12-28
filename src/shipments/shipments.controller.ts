
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { ShipmentsService } from './shipments.service';
import { CreateShipmentDto } from './dto/create-shipment.dto';
import { UpdateShipmentDto } from './dto/update-shipment.dto';
import { UpdateShipmentStatusDto } from './dto/update-shipment-status.dto';

interface AuthenticatedRequest {
  user: {
    userId: string;
    role: 'CUSTOMER' | 'ADMIN' | 'STAFF';
  };
}

@Controller('shipments')
@UseGuards(JwtAuthGuard)
export class ShipmentsController {
  constructor(private readonly shipmentsService: ShipmentsService) {}

  // Customer: view their shipments
  @Get('my-shipments')
  findMyShipments(@Req() req: AuthenticatedRequest) {
    return this.shipmentsService.findMyShipments(req.user.userId);
  }

  // Customer: view one of their shipments
  @Get('my-shipments/:id')
  findMyShipment(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.shipmentsService.findOne(id, req.user.userId);
  }

  // Admin/staff: view all shipments
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Get()
  findAll() {
    return this.shipmentsService.findAll();
  }

  // Admin/staff: create shipment
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Post()
  create(@Body() dto: CreateShipmentDto) {
    return this.shipmentsService.create(dto);
  }

  // Admin/staff: update tracking information
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateShipmentDto,
  ) {
    return this.shipmentsService.update(id, dto);
  }

  // Admin/staff: update shipment status
  @UseGuards(RolesGuard)
  @Roles('ADMIN', 'STAFF')
  @Patch(':id/status')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateShipmentStatusDto,
  ) {
    return this.shipmentsService.updateStatus(id, dto);
  }
}
