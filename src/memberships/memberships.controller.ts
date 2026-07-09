import {
  Controller,
  Patch,
  Delete,
  Post,
  Param,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentMembership } from '../common/decorators/current-org.decorator';
import { MembershipsService } from './memberships.service';
import { Membership } from './membership.entity';

class UpdateRoleDto {
  @ApiProperty({ enum: ['admin', 'member', 'viewer'] }) @IsString() role: string;
}

class TransferOwnershipDto {
  @ApiProperty() @IsString() newOwnerId: string;
}

@ApiTags('memberships')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Controller('organizations/:slug/members')
export class MembershipsController {
  constructor(private membershipsService: MembershipsService) {}

  @Patch(':memberId/role')
  @Roles('owner', 'admin')
  @ApiOperation({ summary: 'Update member role' })
  updateRole(
    @Param('slug') _slug: string,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateRoleDto,
    @CurrentMembership() callerMembership: Membership,
    @Request() req,
  ) {
    return this.membershipsService.updateRole(
      req.organization.id,
      memberId,
      dto.role as any,
      callerMembership,
    );
  }

  @Delete(':memberId')
  @ApiOperation({ summary: 'Remove a member' })
  remove(
    @Param('slug') _slug: string,
    @Param('memberId') memberId: string,
    @CurrentMembership() callerMembership: Membership,
    @Request() req,
  ) {
    return this.membershipsService.remove(
      req.organization.id,
      memberId,
      req.user.id,
      callerMembership,
    );
  }

  @Post('transfer-ownership')
  @Roles('owner')
  @ApiOperation({ summary: 'Transfer organization ownership' })
  transferOwnership(
    @Param('slug') _slug: string,
    @Body() dto: TransferOwnershipDto,
    @Request() req,
  ) {
    return this.membershipsService.transferOwnership(
      req.organization.id,
      req.user.id,
      dto.newOwnerId,
    );
  }
}
