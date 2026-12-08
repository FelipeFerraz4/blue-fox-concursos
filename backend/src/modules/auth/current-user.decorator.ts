import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { KeycloakUser } from './jwt.strategy.js';

export const CurrentUser = createParamDecorator(
  (data: keyof KeycloakUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: KeycloakUser }>();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
