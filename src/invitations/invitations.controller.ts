import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentOrg } from '../common/decorators/current-org.decorator';
import { InvitationsService } from './invitations.service';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { Organization } from '../organizations/organization.entity';

class AcceptInvitationDto {
  @ApiProperty() @IsString() token: string;
}

@ApiTags('invitations')
@ApiBearerAuth()
@Controller('organizations/:slug/invitations')
export class InvitationsController {
  constructor(private invitationsService: InvitationsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('admin')
  @ApiOperation({ summary: 'Invite a user to the organization' })
  invite(
    @CurrentOrg() org: Organization,
    @Body() dto: CreateInvitationDto,
    @Request() req,
  ) {
    return this.invitationsService.invite(org, req.user, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('admin')
  @ApiOperation({ summary: 'List pending invitations' })
  listPending(@CurrentOrg() org: Organization) {
    return this.invitationsService.listPending(org.id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('admin')
  @ApiOperation({ summary: 'Revoke an invitation' })
  revoke(@CurrentOrg() org: Organization, @Param('id') id: string) {
    return this.invitationsService.revoke(org.id, id);
  }
}

@ApiTags('invitations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('invitations')
export class InvitationsAcceptController {
  constructor(private invitationsService: InvitationsService) {}

  @Post('accept')
  @ApiOperation({ summary: 'Accept an invitation by token' })
  accept(@Body() dto: AcceptInvitationDto, @Request() req) {
    return this.invitationsService.accept(dto.token, req.user);
  }
}
