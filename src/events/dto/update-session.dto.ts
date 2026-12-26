import { PartialType } from '@nestjs/swagger';
import { CreateSessionDto } from './create-session.dto';

/**
 * Allowed fields for PATCH /api/events/:id/sessions/:sessionId.
 * id and eventId are not part of this DTO, so the validation pipe rejects them.
 */
export class UpdateSessionDto extends PartialType(CreateSessionDto) {}
