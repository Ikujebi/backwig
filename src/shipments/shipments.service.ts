
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateShipmentDto } from './dto/create-shipment.dto';
import { UpdateShipmentDto } from './dto/update-shipment.dto';
import { UpdateShipmentStatusDto } from './dto/update-shipment-status.dto';

@Injectable()
export class ShipmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateShipmentDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      select: { id: true, status: true },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    if (order.status === 'CANCELLED' || order.status === 'REFUNDED') {
      throw new BadRequestException(
        'Cannot create a shipment for a cancelled or refunded order.',
      );
    }

    const existingShipment = await this.prisma.shipment.findFirst({
      where: { orderId: dto.orderId },
      select: { id: true },
    });

    if (existingShipment) {
      throw new ConflictException(
        'A shipment already exists for this order.',
      );
    }

    try {
      return await this.prisma.shipment.create({
        data: {
          orderId: dto.orderId,
          carrier: dto.carrier,
          trackingNumber: dto.trackingNumber,
          trackingUrl: dto.trackingUrl,
        },
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This tracking number is already assigned to another shipment.',
        );
      }

      throw error;
    }
  }

  async findAll() {
    return this.prisma.shipment.findMany({
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            userId: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findMyShipments(userId: string) {
    return this.prisma.shipment.findMany({
      where: {
        order: { userId },
      },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(shipmentId: string, userId?: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            userId: true,
            status: true,
          },
        },
      },
    });

    if (!shipment) {
      throw new NotFoundException('Shipment not found.');
    }

    if (userId && shipment.order.userId !== userId) {
      throw new ForbiddenException(
        'You cannot access another customer’s shipment.',
      );
    }

    return shipment;
  }

  async update(shipmentId: string, dto: UpdateShipmentDto) {
    await this.findOne(shipmentId);

    try {
      return await this.prisma.shipment.update({
        where: { id: shipmentId },
        data: dto,
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'This tracking number is already assigned to another shipment.',
        );
      }

      throw error;
    }
  }

  async updateStatus(
    shipmentId: string,
    dto: UpdateShipmentStatusDto,
  ) {
    const shipment = await this.findOne(shipmentId);

    const allowedTransitions: Record<string, string[]> = {
      PENDING: ['PROCESSING', 'FAILED'],
      PROCESSING: ['SHIPPED', 'FAILED'],
      SHIPPED: ['IN_TRANSIT', 'DELIVERED', 'FAILED'],
      IN_TRANSIT: ['DELIVERED', 'FAILED'],
      DELIVERED: [],
      FAILED: ['PROCESSING'],
    };

    if (
      !allowedTransitions[shipment.status]?.includes(dto.status)
    ) {
      throw new BadRequestException(
        `Cannot change shipment status from ${shipment.status} to ${dto.status}.`,
      );
    }

    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const updatedShipment = await tx.shipment.update({
        where: { id: shipmentId },
        data: {
          status: dto.status,
          ...(dto.status === 'SHIPPED' && { shippedAt: now }),
          ...(dto.status === 'DELIVERED' && { deliveredAt: now }),
        },
      });

      if (dto.status === 'DELIVERED') {
        await tx.order.update({
          where: { id: shipment.orderId },
          data: { status: 'DELIVERED' },
        });
      }

      return updatedShipment;
    });
  }
}
