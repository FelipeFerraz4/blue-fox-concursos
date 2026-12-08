import { ServiceUnavailableException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service.js';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  const build = (queryRaw: ReturnType<typeof vi.fn>) => new HealthController({ $queryRaw: queryRaw } as unknown as PrismaService);

  it('responde ok quando o banco responde', async () => {
    await expect(build(vi.fn().mockResolvedValue([1])).check()).resolves.toEqual({ status: 'ok' });
  });

  it('responde 503 quando o banco cai', async () => {
    await expect(build(vi.fn().mockRejectedValue(new Error('down'))).check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('é público (o healthcheck do compose não tem token)', () => {
    expect(new Reflector().get(IS_PUBLIC_KEY, HealthController.prototype.check)).toBe(true);
  });
});
