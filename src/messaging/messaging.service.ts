
import {
    Injectable,
    NotFoundException,
    ForbiddenException,
    BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { ConversationStatus, MessageType } from '../generated/prisma/client';

@Injectable()
export class MessagingService {
    constructor(private readonly prisma: PrismaService) {}

    async createConversation(
        userId: string,
        dto: CreateConversationDto,
    ) {
        return this.prisma.$transaction(async (tx) => {
            const conversation = await tx.conversation.create({
                data: {
                    customerId: userId,
                    subject: dto.subject,
                    status: ConversationStatus.OPEN,
                },
            });

            const message = await tx.message.create({
                data: {
                    conversationId: conversation.id,
                    senderId: userId,
                    type: MessageType.TEXT,
                    body: dto.body,
                },
            });

            await tx.conversation.update({
                where: { id: conversation.id },
                data: { lastMessageAt: new Date() },
            });

            return {
                ...conversation,
                messages: [message],
            };
        });
    }

    async findMyConversations(userId: string) {
        return this.prisma.conversation.findMany({
            where: { customerId: userId },
            include: {
                messages: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                },
            },
            orderBy: { lastMessageAt: 'desc' },
        });
    }

    async findConversation(
        userId: string,
        conversationId: string,
        role: string,
    ) {
        const conversation = await this.prisma.conversation.findUnique({
            where: { id: conversationId },
            include: {
                customer: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                    },
                },
                messages: {
                    where: { deletedAt: null },
                    include: {
                        sender: {
                            select: {
                                id: true,
                                firstName: true,
                                lastName: true,
                                role: true,
                            },
                        },
                        attachments: true,
                    },
                    orderBy: { createdAt: 'asc' },
                },
            },
        });

        if (!conversation) {
            throw new NotFoundException('Conversation not found');
        }

        const isStaff = role === 'ADMIN' || role === 'STAFF';

        if (!isStaff && conversation.customerId !== userId) {
            throw new ForbiddenException(
                'You cannot access this conversation',
            );
        }

        return conversation;
    }

    async sendMessage(
        userId: string,
        conversationId: string,
        dto: SendMessageDto,
        role: string,
    ) {
        const conversation = await this.prisma.conversation.findUnique({
            where: { id: conversationId },
        });

        if (!conversation) {
            throw new NotFoundException('Conversation not found');
        }

        const isStaff = role === 'ADMIN' || role === 'STAFF';

        if (!isStaff && conversation.customerId !== userId) {
            throw new ForbiddenException(
                'You cannot send messages to this conversation',
            );
        }

        if (conversation.status === ConversationStatus.CLOSED) {
            throw new BadRequestException(
                'This conversation is closed',
            );
        }

        return this.prisma.$transaction(async (tx) => {
            const message = await tx.message.create({
                data: {
                    conversationId,
                    senderId: userId,
                    type: MessageType.TEXT,
                    body: dto.body,
                },
                include: {
                    sender: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            role: true,
                        },
                    },
                },
            });

            await tx.conversation.update({
                where: { id: conversationId },
                data: { lastMessageAt: new Date() },
            });

            return message;
        });
    }

    async closeConversation(
        userId: string,
        conversationId: string,
        role: string,
    ) {
        const conversation = await this.prisma.conversation.findUnique({
            where: { id: conversationId },
        });

        if (!conversation) {
            throw new NotFoundException('Conversation not found');
        }

        const isStaff = role === 'ADMIN' || role === 'STAFF';

        if (!isStaff && conversation.customerId !== userId) {
            throw new ForbiddenException(
                'You cannot close this conversation',
            );
        }

        return this.prisma.conversation.update({
            where: { id: conversationId },
            data: {
                status: ConversationStatus.CLOSED,
            },
        });
    }
}
