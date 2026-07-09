import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invitation } from './invitation.entity';
import { InvitationsService } from './invitations.service';
import { InvitationsController, InvitationsAcceptController } from './invitations.controller';
import { MembershipsModule } from '../memberships/memberships.module';

@Module({
  imports: [TypeOrmModule.forFeature([Invitation]), MembershipsModule],
  providers: [InvitationsService],
  controllers: [InvitationsController, InvitationsAcceptController],
  exports: [InvitationsService],
})
export class InvitationsModule {}
