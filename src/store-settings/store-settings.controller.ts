
import {
    Controller,
    Get,
    Patch,
    Body,
    UseGuards,
} from '@nestjs/common';

import { StoreSettingsService } from './store-settings.service';
import { UpdateStoreSettingsDto } from './dto/update-store-settings.dto';
import { SetMaintenanceModeDto } from './dto/set-maintenance-mode.dto';
import { SkipMaintenance } from '../common/decorators/skip-maintenance.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('admin/store-settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class StoreSettingsController {
    constructor(
        private readonly storeSettingsService: StoreSettingsService,
    ) {}

    @Get()
    getSettings() {
        return this.storeSettingsService.getSettings();
    }

    @Patch()
    updateSettings(@Body() dto: UpdateStoreSettingsDto) {
        return this.storeSettingsService.updateSettings(dto);
    }

    @Patch('maintenance')
    @SkipMaintenance()
    setMaintenanceMode(@Body() dto: SetMaintenanceModeDto) {
        return this.storeSettingsService.setMaintenanceMode(
            dto.enabled,
        );
    }
}
