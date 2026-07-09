import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentOrg } from '../common/decorators/current-org.decorator';
import { OrganizationsService } from './organizations.service';
import { MembershipsService } from '../memberships/memberships.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { Organization } from './organization.entity';

@ApiTags('organizations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('organizations')
export class OrganizationsController {
  constructor(
    private orgsService: OrganizationsService,
    private membershipsService: MembershipsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a new organization' })
  create(@Body() dto: CreateOrganizationDto, @Request() req) {
    return this.orgsService.create(req.user.id, dto);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Get all organizations the current user belongs to' })
  findMine(@Request() req) {
    return this.orgsService.findMine(req.user.id);
  }

  @Get(':slug')
  @UseGuards(TenantGuard, RolesGuard)
  @Roles('viewer')
  @ApiOperation({ summary: 'Get organization by slug' })
  findOne(@CurrentOrg() org: Organization) {
    return org;
  }

  @Patch(':slug')
  @UseGuards(TenantGuard, RolesGuard)
  @Roles('admin')
  @ApiOperation({ summary: 'Update organization' })
  update(@CurrentOrg() org: Organization, @Body() dto: UpdateOrganizationDto) {
    return this.orgsService.update(org.id, dto);
  }

  @Delete(':slug')
  @UseGuards(TenantGuard, RolesGuard)
  @Roles('owner')
  @ApiOperation({ summary: 'Delete organization (soft)' })
  delete(@CurrentOrg() org: Organization) {
    return this.orgsService.delete(org.id);
  }

  @Get(':slug/members')
  @UseGuards(TenantGuard, RolesGuard)
  @Roles('viewer')
  @ApiOperation({ summary: 'List organization members' })
  getMembers(@CurrentOrg() org: Organization) {
    return this.membershipsService.getOrgMembers(org.id);
  }

  @Get(':slug/stats')
  @UseGuards(TenantGuard, RolesGuard)
  @Roles('admin')
  @ApiOperation({ summary: 'Get organization stats' })
  getStats(@CurrentOrg() org: Organization) {
    return this.orgsService.getStats(org.id);
  }
}
