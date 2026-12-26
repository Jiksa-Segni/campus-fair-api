import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { createReadStream } from 'node:fs';
import type { Response } from 'express';
import {
  RATE_LIMIT_WINDOW_MS,
  UPLOAD_RATE_LIMIT,
  WRITE_RATE_LIMIT,
} from '../common/constants/rate-limits';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/role.enum';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { CreateEventDto } from './dto/create-event.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import { EventsService } from './events.service';
import {
  Event,
  EventView,
  PosterResult,
} from './interfaces/event.interface';
import { EventSession } from './interfaces/session.interface';

const WRITE_THROTTLE = {
  default: { limit: WRITE_RATE_LIMIT, ttl: RATE_LIMIT_WINDOW_MS },
};
const UPLOAD_THROTTLE = {
  default: { limit: UPLOAD_RATE_LIMIT, ttl: RATE_LIMIT_WINDOW_MS },
};

/**
 * Controllers only read route params and the body, call one service method,
 * and return the result. They contain no ownership or role logic.
 * Role gates use @Roles(); ownership checks live in EventsService + EventPolicy.
 */
@ApiTags('events')
@ApiBearerAuth()
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @Roles(UserRole.Admin, UserRole.Organizer)
  @Throttle(WRITE_THROTTLE)
  @ApiOperation({ summary: 'Create an event (ADMIN, ORGANIZER). Owner = req.user.id' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateEventDto): Event {
    return this.eventsService.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List events visible to the signed-in user' })
  findAll(@CurrentUser() user: AuthUser): EventView[] {
    return this.eventsService.listForUser(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one event with its sessions (published, or owner/admin)' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string): EventView {
    return this.eventsService.getOneForUser(user, id);
  }

  @Patch(':id')
  @Roles(UserRole.Admin, UserRole.Organizer)
  @Throttle(WRITE_THROTTLE)
  @ApiOperation({
    summary: 'Update an event (ADMIN: any event, ORGANIZER: own events only, else 404)',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateEventDto,
  ): Promise<Event> {
    return this.eventsService.update(user, id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.Admin, UserRole.Organizer)
  @Throttle(WRITE_THROTTLE)
  @ApiOperation({ summary: 'Delete an event (ADMIN, owning ORGANIZER)' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ): Promise<{ message: string }> {
    return this.eventsService.remove(user, id);
  }

  // --- Poster (extra) ---

  @Post(':id/poster')
  @Roles(UserRole.Admin, UserRole.Organizer)
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary: 'Upload an event poster (jpeg/png, max 5 MB). Same policy as event update',
  })
  uploadPoster(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<PosterResult> {
    return this.eventsService.uploadPoster(user, id, file);
  }

  @Get(':id/poster')
  @ApiOperation({ summary: 'Download the event poster (uses canView, so drafts stay private)' })
  async getPoster(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const poster = await this.eventsService.getPosterForUser(user, id);
    res.set({
      'Content-Type': poster.mimeType,
      'Content-Disposition': `inline; filename="${poster.fileName}"`,
    });
    return new StreamableFile(createReadStream(poster.filePath));
  }

  // --- Sessions ---

  @Post(':id/sessions')
  @Roles(UserRole.Admin, UserRole.Organizer)
  @Throttle(WRITE_THROTTLE)
  @ApiOperation({ summary: 'Create a session under an event (ADMIN, owning ORGANIZER)' })
  createSession(
    @CurrentUser() user: AuthUser,
    @Param('id') eventId: string,
    @Body() dto: CreateSessionDto,
  ): EventSession {
    return this.eventsService.createSession(user, eventId, dto);
  }

  @Get(':id/sessions')
  @ApiOperation({ summary: 'List sessions of an event the user may view' })
  listSessions(
    @CurrentUser() user: AuthUser,
    @Param('id') eventId: string,
  ): EventSession[] {
    return this.eventsService.listSessionsForUser(user, eventId);
  }

  @Get(':id/sessions/:sessionId')
  @ApiOperation({ summary: 'Get one session of an event the user may view' })
  getSession(
    @CurrentUser() user: AuthUser,
    @Param('id') eventId: string,
    @Param('sessionId') sessionId: string,
  ): EventSession {
    return this.eventsService.getSessionForUser(user, eventId, sessionId);
  }

  @Patch(':id/sessions/:sessionId')
  @Roles(UserRole.Admin, UserRole.Organizer)
  @Throttle(WRITE_THROTTLE)
  @ApiOperation({
    summary: 'Update a session (ownership is checked on the parent event)',
  })
  updateSession(
    @CurrentUser() user: AuthUser,
    @Param('id') eventId: string,
    @Param('sessionId') sessionId: string,
    @Body() dto: UpdateSessionDto,
  ): EventSession {
    return this.eventsService.updateSession(user, eventId, sessionId, dto);
  }

  @Delete(':id/sessions/:sessionId')
  @Roles(UserRole.Admin, UserRole.Organizer)
  @Throttle(WRITE_THROTTLE)
  @ApiOperation({ summary: 'Delete a session (ownership is checked on the parent event)' })
  removeSession(
    @CurrentUser() user: AuthUser,
    @Param('id') eventId: string,
    @Param('sessionId') sessionId: string,
  ): { message: string } {
    return this.eventsService.removeSession(user, eventId, sessionId);
  }
}
