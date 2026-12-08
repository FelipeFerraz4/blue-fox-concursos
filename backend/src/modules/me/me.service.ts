import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import { MeDto } from './me.dto.js';

/** BF-0001, BF-0002… (4 dígitos; passa de 4 sem cortar). */
export function formatUserCode(n: number): string {
  return `BF-${String(n).padStart(4, '0')}`;
}

const APP_ROLES = new Set<string>(Object.values(KeycloakRole));

@Injectable()
export class MeService {
  constructor(private readonly prisma: PrismaService) {}

  /** Dados do token + perfil local (criado no primeiro acesso, com o próximo código). */
  async me(user: KeycloakUser): Promise<MeDto> {
    const displayName = user.name || user.preferred_username || user.email || 'Usuário';
    const profile = await this.prisma.userProfile.upsert({
      where: { keycloakId: user.sub },
      create: { keycloakId: user.sub, displayName },
      update: { lastSeenAt: new Date() },
    });
    return {
      id: user.sub,
      code: formatUserCode(profile.codeNumber),
      name: profile.displayName,
      email: user.email ?? null,
      username: user.preferred_username ?? null,
      // Só os papéis deste app, já com o prefixo ROLE_ (o token traz também os de outros apps)
      roles: user.roles.filter((r) => APP_ROLES.has(r)),
      memberSince: profile.createdAt.toISOString(),
    };
  }
}
