import { Controller, Get, Param, ParseUUIDPipe, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { Roles } from '../auth/roles.decorator.js';
import { QUIZ_ACCESS_ROLES, QUIZ_IMPORT_ROLES } from '../auth/roles.constants.js';
import { MediaService, type MediaAssetDto, type UploadedImage } from './media.service.js';

@ApiTags('media')
@ApiBearerAuth()
@Roles(...QUIZ_ACCESS_ROLES)
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post()
  @Roles(...QUIZ_IMPORT_ROLES)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload an image for a question or base text' })
  upload(@UploadedFile() file: UploadedImage | undefined, @CurrentUser() user: KeycloakUser): Promise<MediaAssetDto> {
    return this.media.saveImage(file, user.sub);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Serve an uploaded image (authenticated)' })
  async get(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response): Promise<void> {
    const { buffer, mimeType } = await this.media.readImage(id);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(buffer);
  }
}
