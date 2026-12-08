import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { Roles } from '../auth/roles.decorator.js';
import { QUIZ_ACCESS_ROLES } from '../auth/roles.constants.js';
import { MeDto } from './me.dto.js';
import { MeService } from './me.service.js';

@ApiTags('me')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('me')
export class MeController {
  constructor(private readonly meService: MeService) {}

  @Get()
  @ApiOperation({ summary: 'Current user: token data, user code and app roles' })
  @ApiOkResponse({ type: MeDto })
  me(@CurrentUser() user: KeycloakUser): Promise<MeDto> {
    return this.meService.me(user);
  }
}
