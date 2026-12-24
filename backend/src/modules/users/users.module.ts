import { Module } from '@nestjs/common';
import { KeycloakAdminService } from './keycloak-admin.service.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  controllers: [UsersController],
  providers: [UsersService, KeycloakAdminService],
})
export class UsersModule {}
