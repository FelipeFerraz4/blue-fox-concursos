import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { JwtAuthGuard } from './modules/auth/jwt-auth.guard.js';
import { RolesGuard } from './modules/auth/roles.guard.js';
import { HealthModule } from './modules/health/health.module.js';
import { MeModule } from './modules/me/me.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { TopicsModule } from './modules/topics/topics.module.js';
import { QuestionsModule } from './modules/questions/questions.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { ImportsModule } from './modules/imports/imports.module.js';
import { PracticeModule } from './modules/practice/practice.module.js';
import { CollaborationModule } from './modules/collaboration/collaboration.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { CommentsModule } from './modules/comments/comments.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    HealthModule,
    MeModule,
    UsersModule,
    CatalogModule,
    TopicsModule,
    QuestionsModule,
    MediaModule,
    ImportsModule,
    PracticeModule,
    CollaborationModule,
    AnalyticsModule,
    CommentsModule,
  ],
  providers: [
    // Tudo fechado por padrão: @Public() libera, @Roles(...) restringe
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
