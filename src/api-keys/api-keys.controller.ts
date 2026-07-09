import { Controller, Post, Get, Delete, Param, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentOrg } from '../common/decorators/current-org.decorator';
import { ApiKeysService } from './api-keys.service';
import { CreateApiKeyDto } from './dto/create-api-key.dto';
import { Organization } from '../organizations/organization.entity';

@ApiTags('api-keys')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Roles('admin')
@Controller('organizations/:slug/api-keys')
export class ApiKeysController {
  constructor(private apiKeysService: ApiKeysService) {}

  @Post()
  @ApiOperation({ summary: 'Create an API key (shown once)' })
  create(
    @CurrentOrg() org: Organization,
    @Body() dto: CreateApiKeyDto,
  ) {
    return this.apiKeysService.create(org.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List API keys (no raw key)' })
  list(@CurrentOrg() org: Organization) {
    return this.apiKeysService.list(org.id);
  }

  @Delete(':keyId')
  @ApiOperation({ summary: 'Revoke an API key' })
  revoke(@CurrentOrg() org: Organization, @Param('keyId') keyId: string) {
    return this.apiKeysService.revoke(org.id, keyId);
  }
}
