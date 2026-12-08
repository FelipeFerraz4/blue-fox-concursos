import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import { Roles } from '../auth/roles.decorator.js';
import {
  AdminUserDto,
  AdminUserListDto,
  CreateUserDto,
  GrantAccessDto,
  SetStatusDto,
  UpdateUserDto,
  UserWithPasswordDto,
} from './users.dto.js';
import { UsersService } from './users.service.js';

/** Painel de usuários: só ROLE_QUIZ_ADMIN. As travas de segurança ficam no UsersService. */
@ApiTags('admin/users')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Not an app admin, or the target is an admin / has no access' })
@Roles(KeycloakRole.QUIZ_ADMIN)
@Controller('admin/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List app users with live SSO status' })
  @ApiOkResponse({ type: AdminUserListDto })
  list(@CurrentUser('sub') adminSub: string): Promise<AdminUserListDto> {
    return this.users.list(adminSub);
  }

  @Post()
  @ApiOperation({ summary: 'Create an SSO account with a temporary password and an app role' })
  @ApiOkResponse({ type: UserWithPasswordDto })
  @ApiConflictResponse({ description: 'code SSO_ACCOUNT_EXISTS: use POST /admin/users/grant' })
  create(@CurrentUser('sub') adminSub: string, @Body() dto: CreateUserDto): Promise<UserWithPasswordDto> {
    return this.users.create(adminSub, dto);
  }

  @Post('grant')
  @ApiOperation({ summary: 'Give app access to an account that already exists in the SSO' })
  @ApiOkResponse({ type: AdminUserDto })
  grant(@CurrentUser('sub') adminSub: string, @Body() dto: GrantAccessDto): Promise<AdminUserDto> {
    return this.users.grantAccess(adminSub, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update name and/or app role (a role also restores removed access)' })
  @ApiOkResponse({ type: AdminUserDto })
  update(
    @CurrentUser('sub') adminSub: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<AdminUserDto> {
    return this.users.update(adminSub, id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Block or unblock the account (applies to the whole SSO)' })
  @ApiOkResponse({ type: AdminUserDto })
  setStatus(
    @CurrentUser('sub') adminSub: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetStatusDto,
  ): Promise<AdminUserDto> {
    return this.users.setStatus(adminSub, id, dto.enabled);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  @ApiOperation({ summary: 'Generate a new temporary password (shown once)' })
  @ApiOkResponse({ type: UserWithPasswordDto })
  resetPassword(
    @CurrentUser('sub') adminSub: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserWithPasswordDto> {
    return this.users.resetPassword(adminSub, id);
  }

  @Delete(':id/access')
  @ApiOperation({ summary: 'Remove the app roles; the SSO account and the user code are kept' })
  @ApiOkResponse({ type: AdminUserDto })
  removeAccess(@CurrentUser('sub') adminSub: string, @Param('id', ParseUUIDPipe) id: string): Promise<AdminUserDto> {
    return this.users.removeAccess(adminSub, id);
  }
}
