import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../../prisma/prisma.service.js';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export interface UploadedImage {
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface MediaAssetDto {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

@Injectable()
export class MediaService {
  private readonly mediaDir = process.env.MEDIA_DIR || join(process.cwd(), 'data', 'media');

  constructor(private readonly prisma: PrismaService) {}

  async saveImage(file: UploadedImage | undefined, uploadedById: string): Promise<MediaAssetDto> {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException({ statusCode: 400, code: 'EMPTY_FILE', message: 'Selecione uma imagem para enviar.' });
    }
    const ext = ALLOWED_MIME[file.mimetype];
    if (!ext) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'INVALID_MIME',
        message: 'Formato inválido. Envie PNG, JPG, WebP ou GIF.',
      });
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'FILE_TOO_LARGE',
        message: 'A imagem deve ter no máximo 5 MB.',
      });
    }

    const id = randomUUID();
    const filename = `${id}.${ext}`;
    await mkdir(this.mediaDir, { recursive: true });
    await writeFile(join(this.mediaDir, filename), file.buffer);

    const asset = await this.prisma.mediaAsset.create({
      data: { id, filename, mimeType: file.mimetype, sizeBytes: file.size, uploadedById },
    });
    return { id: asset.id, url: `/api/media/${asset.id}`, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes };
  }

  async readImage(id: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Imagem não encontrada.' });
    }
    try {
      const buffer = await readFile(join(this.mediaDir, asset.filename));
      return { buffer, mimeType: asset.mimeType };
    } catch {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Arquivo de imagem ausente.' });
    }
  }
}
