import type { PrismaService } from '../../prisma/prisma.service.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import { CommentsService } from './comments.service.js';

const USER: KeycloakUser = { sub: 'user-1', preferred_username: 'joao', name: 'João', email: 'joao@example.com', roles: [KeycloakRole.QUIZ_USER] };
const OTHER: KeycloakUser = { sub: 'user-2', preferred_username: 'maria', name: 'Maria', email: 'maria@example.com', roles: [KeycloakRole.QUIZ_USER] };

describe('CommentsService', () => {
  it('cria comentário com authorCode do UserProfile e impede usuário comum de marcar explicação oficial', async () => {
    const create = vi.fn().mockResolvedValue({
      id: 'c1',
      questionId: 'q1',
      userId: USER.sub,
      authorCode: 'BF-0002',
      authorName: 'João',
      body: 'Boa questão!',
      isOfficialExplanation: false,
      createdAt: new Date('2026-12-13T10:00:00Z'),
      updatedAt: new Date('2026-12-13T10:00:00Z'),
    });

    const prisma = {
      question: { findUnique: vi.fn().mockResolvedValue({ id: 'q1' }) },
      userProfile: { findUnique: vi.fn().mockResolvedValue({ codeNumber: 2 }) },
      questionComment: { create },
    } as unknown as PrismaService;

    const service = new CommentsService(prisma);
    const res = await service.create('q1', { body: 'Boa questão!', isOfficialExplanation: true }, USER);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ authorCode: 'BF-0002', isOfficialExplanation: false }),
      }),
    );
    expect(res.isOfficialExplanation).toBe(false);
  });

  it('recusa exclusão de comentário de outro usuário por não-admin', async () => {
    const prisma = {
      questionComment: {
        findUnique: vi.fn().mockResolvedValue({ id: 'c1', userId: USER.sub }),
      },
    } as unknown as PrismaService;

    const service = new CommentsService(prisma);
    await expect(service.remove('c1', OTHER)).rejects.toThrow();
  });
});
