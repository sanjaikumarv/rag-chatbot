import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import {
  inviteMemberSchema,
  updateTenantSettingsSchema,
  type InviteMemberDto,
  type UpdateTenantSettingsDto,
} from './tenants.dto.js';
import { TenantsService } from './tenants.service.js';

@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get('current')
  getCurrent(@CurrentUser() user: AuthenticatedUser) {
    return this.tenantsService.getCurrentTenant(user.tenantId);
  }

  @Get('settings')
  getSettings(@CurrentUser() user: AuthenticatedUser) {
    return this.tenantsService.getSettings(user.tenantId);
  }

  @Roles('OWNER', 'ADMIN')
  @Patch('settings')
  updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateTenantSettingsSchema)) dto: UpdateTenantSettingsDto,
  ) {
    return this.tenantsService.updateSettings(user, dto);
  }

  @Get('members')
  listMembers(@CurrentUser() user: AuthenticatedUser) {
    return this.tenantsService.listMembers(user.tenantId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('members')
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(inviteMemberSchema)) dto: InviteMemberDto,
  ) {
    return this.tenantsService.addMember(user, dto);
  }
}
