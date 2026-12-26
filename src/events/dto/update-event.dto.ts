import { PartialType } from '@nestjs/swagger';
import { CreateEventDto } from './create-event.dto';

/**
 * Allowed fields for PATCH /api/events/:id.
 * id and organizerId are not part of this DTO, so the validation pipe rejects them.
 */
export class UpdateEventDto extends PartialType(CreateEventDto) {}
