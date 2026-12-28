
import {
    Controller,
    Get,
    Post,
    Patch,
    Body,
    Param,
    Req,
    UseGuards,
    ParseUUIDPipe,
} from '@nestjs/common';

import { MessagingService } from './messaging.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('messaging')
@UseGuards(JwtAuthGuard)
export class MessagingController {
    constructor(
        private readonly messagingService: MessagingService,
    ) {}

    @Post('conversations')
    createConversation(
        @Req() req: {
            user: {
                userId: string;
            };
        },
        @Body() dto: CreateConversationDto,
    ) {
        return this.messagingService.createConversation(
            req.user.userId,
            dto,
        );
    }

    @Get('conversations')
    findMyConversations(
        @Req() req: {
            user: {
                userId: string;
            };
        },
    ) {
        return this.messagingService.findMyConversations(
            req.user.userId,
        );
    }

    @Get('conversations/:id')
    findConversation(
        @Param('id', ParseUUIDPipe) id: string,
        @Req() req: {
            user: {
                userId: string;
                role: string;
            };
        },
    ) {
        return this.messagingService.findConversation(
            req.user.userId,
            id,
            req.user.role,
        );
    }

    @Post('conversations/:id/messages')
    sendMessage(
        @Param('id', ParseUUIDPipe) id: string,
        @Req() req: {
            user: {
                userId: string;
                role: string;
            };
        },
        @Body() dto: SendMessageDto,
    ) {
        return this.messagingService.sendMessage(
            req.user.userId,
            id,
            dto,
            req.user.role,
        );
    }

    @Patch('conversations/:id/close')
    closeConversation(
        @Param('id', ParseUUIDPipe) id: string,
        @Req() req: {
            user: {
                userId: string;
                role: string;
            };
        },
    ) {
        return this.messagingService.closeConversation(
            req.user.userId,
            id,
            req.user.role,
        );
    }
}
