import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomInt } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { diskStorage } from 'multer';

/** Poster size limit: 5 MB. Larger files return 413. */
export const MAX_POSTER_SIZE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_POSTER_MIME_TYPES = ['image/jpeg', 'image/png'];

export function resolveUploadDir(config: ConfigService): string {
  return resolve(config.get<string>('UPLOAD_DIR', './uploads'));
}

/**
 * Multer options for POST /api/events/:id/poster.
 * - Saves to ./uploads (or UPLOAD_DIR) under a server-generated name:
 *   timestamp + random number + lowercase extension.
 * - Never uses the original file name as a path.
 * - Accepts only image/jpeg and image/png (other types return 400).
 * - Size limit 5 MB (larger files return 413).
 */
export function createPosterMulterOptions(config: ConfigService) {
  const uploadDir = resolveUploadDir(config);

  return {
    storage: diskStorage({
      destination: (
        _req: unknown,
        _file: Express.Multer.File,
        callback: (error: Error | null, destination: string) => void,
      ) => {
        try {
          mkdirSync(uploadDir, { recursive: true });
          callback(null, uploadDir);
        } catch (error) {
          callback(
            error instanceof Error
              ? error
              : new Error('Could not create the upload folder'),
            uploadDir,
          );
        }
      },
      filename: (
        _req: unknown,
        file: Express.Multer.File,
        callback: (error: Error | null, filename: string) => void,
      ) => {
        const extension = file.mimetype === 'image/png' ? '.png' : '.jpg';
        callback(null, `${Date.now()}-${randomInt(100000, 999999999)}${extension}`);
      },
    }),
    limits: { fileSize: MAX_POSTER_SIZE_BYTES, files: 1 },
    fileFilter: (
      _req: unknown,
      file: Express.Multer.File,
      callback: (error: Error | null, acceptFile: boolean) => void,
    ) => {
      if (!ALLOWED_POSTER_MIME_TYPES.includes(file.mimetype)) {
        callback(
          new BadRequestException('Only image/jpeg and image/png files are allowed'),
          false,
        );
        return;
      }
      callback(null, true);
    },
  };
}
