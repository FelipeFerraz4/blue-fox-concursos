import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { QUIZ_ACCESS_ROLES } from '../auth/roles.constants.js';
import { MeDto } from './me.dto.js';

/** BF-0001, BF-0002… (4 dígitos; passa de 4 sem cortar). */
export function formatUserCode(n: number): string {
  return `BF-${String(n).padStart(4, '0')}`;
}

const APP_ROLES = new Set<string>(QUIZ_ACCESS_ROLES);

@Injectable()
export class MeService {
  constructor(private readonly prisma: PrismaService) {}

  /** Dados do token + perfil local (criado no primeiro acesso, com o próximo código). */
  async me(user: KeycloakUser): Promise<MeDto> {
    // Espaços extras do cadastro do SSO (ex.: "Felipe  Ferraz") não vão para o perfil
    const displayName = (user.name || user.preferred_username || user.email || 'Usuário').replace(/\s+/g, ' ').trim();
    const now = new Date();
    // Sem upsert de propósito: o Prisma o faz com INSERT … ON CONFLICT, que consome um número da
    // sequência a cada chamada (os códigos pulariam a cada login). Buscar antes só gasta número ao criar.
    const existing = await this.prisma.userProfile.findUnique({ where: { keycloakId: user.sub } });
    const profile = existing
      ? await this.prisma.userProfile.update({ where: { id: existing.id }, data: { lastSeenAt: now } })
      : await this.createProfile(user.sub, displayName, now);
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

  /** Dois acessos simultâneos no primeiro login: quem perder a corrida (P2002) lê o perfil criado. */
  private async createProfile(keycloakId: string, displayName: string, now: Date) {
    try {
      return await this.prisma.userProfile.create({ data: { keycloakId, displayName, lastSeenAt: now } });
    } catch (err) {
      if (isUniqueViolation(err)) {
        const profile = await this.prisma.userProfile.findUnique({ where: { keycloakId } });
        if (profile) return profile;
      }
      throw err;
    }
  }
}

/** Erro P2002 do Prisma (violação de unique). */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'P2002';
}
