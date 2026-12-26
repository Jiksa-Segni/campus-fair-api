import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { access, open, unlink } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { CreateEventDto } from './dto/create-event.dto';
import { CreateSessionDto } from './dto/create-session.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { UpdateSessionDto } from './dto/update-session.dto';
import {
  Event,
  EventView,
  PosterFile,
  PosterResult,
} from './interfaces/event.interface';
import { EventSession } from './interfaces/session.interface';
import { EventPolicy } from './policies/event-policy';

const EVENT_NOT_FOUND = 'Event not found';
const SESSION_NOT_FOUND = 'Session not found';

/** Seed events from the architecture document (section 5). */
const SEED_EVENTS: Event[] = [
  {
    id: 'evt-101',
    title: 'Robotics Showcase',
    description: 'Live demos and student-built robots from the engineering club.',
    location: 'Engineering Hall, Room 104',
    eventDate: '2027-03-15T09:00:00.000Z',
    category: 'Technology',
    isPublished: true,
    organizerId: 'user-10',
    posterFile: null,
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-01T08:00:00.000Z'),
  },
  {
    // Unpublished (draft) so the view rules can be demonstrated.
    id: 'evt-102',
    title: 'Student Art Exhibition',
    description: 'Painting, sculpture and digital art by campus students.',
    location: 'Arts Building, Gallery 2',
    eventDate: '2027-04-02T10:00:00.000Z',
    category: 'Arts',
    isPublished: false,
    organizerId: 'user-20',
    posterFile: null,
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-01T08:00:00.000Z'),
  },
];

const SEED_SESSIONS: EventSession[] = [
  {
    id: 'ses-101',
    eventId: 'evt-101',
    title: 'Opening Robot Parade',
    description: 'Line-following robots and a demo walk-through.',
    startTime: '2027-03-15T09:30:00.000Z',
    endTime: '2027-03-15T10:30:00.000Z',
    location: 'Main Stage',
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-01T08:00:00.000Z'),
  },
  {
    id: 'ses-102',
    eventId: 'evt-102',
    title: 'Painting Workshop',
    description: 'Guided painting session for beginners.',
    startTime: '2027-04-02T11:00:00.000Z',
    endTime: '2027-04-02T12:30:00.000Z',
    location: 'Studio B',
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-01T08:00:00.000Z'),
  },
];

@Injectable()
export class EventsService implements OnModuleInit {
  private readonly logger = new Logger(EventsService.name);
  private readonly events = new Map<string, Event>();
  private readonly sessions = new Map<string, EventSession>();

  constructor(
    private readonly policy: EventPolicy,
    private readonly mail: MailService,
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
  ) {}

  /** Adds the seed events and sessions once on startup. */
  onModuleInit(): void {
    for (const event of SEED_EVENTS) {
      if (!this.events.has(event.id)) {
        this.events.set(event.id, { ...event });
      }
    }
    for (const session of SEED_SESSIONS) {
      if (!this.sessions.has(session.id)) {
        this.sessions.set(session.id, { ...session });
      }
    }
    this.logger.log(
      `Seeded ${this.events.size} events and ${this.sessions.size} sessions`,
    );
  }

  // --- Reads ---

  listForUser(user: AuthUser): EventView[] {
    return [...this.events.values()]
      .filter((event) => this.policy.canView(user, event))
      .map((event) => this.toEventView(event));
  }

  getOneForUser(user: AuthUser, id: string): EventView {
    const event = this.events.get(id);
    if (!event || !this.policy.canView(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    return this.toEventView(event);
  }

  listSessionsForUser(user: AuthUser, eventId: string): EventSession[] {
    const event = this.events.get(eventId);
    if (!event || !this.policy.canView(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    return this.sessionsOf(event.id);
  }

  getSessionForUser(
    user: AuthUser,
    eventId: string,
    sessionId: string,
  ): EventSession {
    const event = this.events.get(eventId);
    if (!event || !this.policy.canView(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    return this.findSessionInEventOrThrow(event.id, sessionId);
  }

  // --- Event writes ---

  create(user: AuthUser, dto: CreateEventDto): Event {
    const now = new Date();
    const event: Event = {
      id: `evt-${randomUUID()}`,
      title: dto.title,
      description: dto.description ?? '',
      location: dto.location,
      eventDate: dto.eventDate,
      category: dto.category,
      isPublished: dto.isPublished ?? false,
      // Ownership comes from the authenticated user, never from the request body.
      organizerId: user.id,
      posterFile: null,
      createdAt: now,
      updatedAt: now,
    };
    this.events.set(event.id, event);
    this.logger.log(`Event created: ${event.id} by user ${user.id}`);
    return event;
  }

  async update(user: AuthUser, id: string, dto: UpdateEventDto): Promise<Event> {
    // 1. Find the event by ID. Missing: 404.
    const event = this.findEventOrThrow(id);
    // 2. Policy check. An organizer who is not the owner gets the same 404,
    //    so the API does not confirm that the event exists.
    if (!this.policy.canManage(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    // 3. Copy only allowed fields from the DTO (never id or organizerId).
    if (dto.title !== undefined) event.title = dto.title;
    if (dto.description !== undefined) event.description = dto.description;
    if (dto.location !== undefined) event.location = dto.location;
    if (dto.eventDate !== undefined) event.eventDate = dto.eventDate;
    if (dto.category !== undefined) event.category = dto.category;
    if (dto.isPublished !== undefined) event.isPublished = dto.isPublished;
    event.updatedAt = new Date();

    // 4. After the data change: an administrator changed someone else's event.
    await this.notifyOrganizerIfAdminEdited(user, event);
    return event;
  }

  async remove(user: AuthUser, id: string): Promise<{ message: string }> {
    const event = this.findEventOrThrow(id);
    if (!this.policy.canManage(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    if (event.posterFile) {
      await this.safeUnlink(this.posterPath(event.posterFile));
    }
    for (const [sessionId, session] of this.sessions) {
      if (session.eventId === event.id) {
        this.sessions.delete(sessionId);
      }
    }
    this.events.delete(event.id);
    this.logger.log(`Event deleted: ${event.id} by user ${user.id}`);
    return { message: 'Event deleted' };
  }

  // --- Session writes ---

  createSession(
    user: AuthUser,
    eventId: string,
    dto: CreateSessionDto,
  ): EventSession {
    const event = this.findEventOrThrow(eventId);
    if (!this.policy.canManage(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    const now = new Date();
    const session: EventSession = {
      id: `ses-${randomUUID()}`,
      eventId: event.id,
      title: dto.title,
      description: dto.description ?? '',
      startTime: dto.startTime ?? null,
      endTime: dto.endTime ?? null,
      location: dto.location ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.sessions.set(session.id, session);
    this.logger.log(
      `Session created: ${session.id} under event ${event.id} by user ${user.id}`,
    );
    return session;
  }

  updateSession(
    user: AuthUser,
    eventId: string,
    sessionId: string,
    dto: UpdateSessionDto,
  ): EventSession {
    // 1. Role gate already ran in RolesGuard (STUDENT gets 403).
    // 2. Find the parent event by :id. Missing: 404.
    const event = this.findEventOrThrow(eventId);
    // 3. Find the session by :sessionId. Missing: 404.
    // 4. session.eventId must match the URL event ID. Mismatch: 404.
    const session = this.findSessionInEventOrThrow(event.id, sessionId);
    // 5. Ownership is checked on the parent event. Sessions have no owner.
    if (!this.policy.canManage(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    // 6. Apply the DTO fields.
    if (dto.title !== undefined) session.title = dto.title;
    if (dto.description !== undefined) session.description = dto.description;
    if (dto.startTime !== undefined) session.startTime = dto.startTime;
    if (dto.endTime !== undefined) session.endTime = dto.endTime;
    if (dto.location !== undefined) session.location = dto.location;
    session.updatedAt = new Date();
    return session;
  }

  removeSession(
    user: AuthUser,
    eventId: string,
    sessionId: string,
  ): { message: string } {
    const event = this.findEventOrThrow(eventId);
    const session = this.findSessionInEventOrThrow(event.id, sessionId);
    if (!this.policy.canManage(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    this.sessions.delete(session.id);
    this.logger.log(
      `Session deleted: ${session.id} under event ${event.id} by user ${user.id}`,
    );
    return { message: 'Session deleted' };
  }

  // --- Poster upload (extra) ---

  async uploadPoster(
    user: AuthUser,
    eventId: string,
    file?: Express.Multer.File,
  ): Promise<PosterResult> {
    if (!file) {
      throw new BadRequestException(
        'A poster image is required in the multipart field "file"',
      );
    }
    // Multer has already written the file to disk. Delete it on any failure so
    // that no orphan remains.
    const event = this.events.get(eventId);
    if (!event || !this.policy.canManage(user, event)) {
      await this.safeUnlink(file.path);
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    // The MIME type is client-reported. Check the real file signature too.
    const isRealImage = await this.hasJpegOrPngSignature(file.path).catch(
      () => false,
    );
    if (!isRealImage) {
      await this.safeUnlink(file.path);
      throw new BadRequestException(
        'File content is not a real JPEG or PNG image',
      );
    }
    // Replace the old poster: delete the old file.
    if (event.posterFile) {
      await this.safeUnlink(this.posterPath(event.posterFile));
    }
    event.posterFile = file.filename;
    event.updatedAt = new Date();
    this.logger.log(
      `Poster ${file.filename} uploaded for event ${event.id} by user ${user.id}`,
    );
    return { eventId: event.id, posterFile: file.filename };
  }

  async getPosterForUser(user: AuthUser, eventId: string): Promise<PosterFile> {
    const event = this.events.get(eventId);
    if (!event || !this.policy.canView(user, event)) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    if (!event.posterFile) {
      throw new NotFoundException('Poster not found');
    }
    const filePath = this.posterPath(event.posterFile);
    try {
      await access(filePath);
    } catch {
      throw new NotFoundException('Poster not found');
    }
    const extension = extname(event.posterFile).toLowerCase();
    return {
      filePath,
      mimeType: extension === '.png' ? 'image/png' : 'image/jpeg',
      fileName: basename(event.posterFile),
    };
  }

  // --- Helpers ---

  private findEventOrThrow(id: string): Event {
    const event = this.events.get(id);
    if (!event) {
      throw new NotFoundException(EVENT_NOT_FOUND);
    }
    return event;
  }

  private findSessionInEventOrThrow(
    eventId: string,
    sessionId: string,
  ): EventSession {
    const session = this.sessions.get(sessionId);
    if (!session || session.eventId !== eventId) {
      throw new NotFoundException(SESSION_NOT_FOUND);
    }
    return session;
  }

  private sessionsOf(eventId: string): EventSession[] {
    return [...this.sessions.values()].filter(
      (session) => session.eventId === eventId,
    );
  }

  private toEventView(event: Event): EventView {
    return { ...event, sessions: this.sessionsOf(event.id) };
  }

  private async notifyOrganizerIfAdminEdited(
    user: AuthUser,
    event: Event,
  ): Promise<void> {
    if (user.id === event.organizerId) {
      return;
    }
    const organizer = this.usersService.findById(event.organizerId);
    if (!organizer?.email) {
      this.logger.warn(
        `No email for organizer ${event.organizerId}; skipped update email`,
      );
      return;
    }
    // A mail outage must not undo a saved update or change the HTTP status.
    try {
      await this.mail.sendEventUpdated(organizer.email, event.title);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Could not send update email to ${organizer.email}: ${reason}`,
      );
    }
  }

  private uploadDir(): string {
    return resolve(this.config.get<string>('UPLOAD_DIR', './uploads'));
  }

  private posterPath(fileName: string): string {
    // basename() prevents any path traversal from a stored name.
    return join(this.uploadDir(), basename(fileName));
  }

  private async safeUnlink(filePath: string): Promise<void> {
    try {
      await unlink(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn(`Could not delete file ${filePath}`);
      }
    }
  }

  private async hasJpegOrPngSignature(filePath: string): Promise<boolean> {
    const handle = await open(filePath, 'r');
    try {
      const buffer = Buffer.alloc(8);
      const { bytesRead } = await handle.read(buffer, 0, 8, 0);
      if (
        bytesRead >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      ) {
        return true;
      }
      const pngSignature = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      return bytesRead >= 8 && buffer.subarray(0, 8).equals(pngSignature);
    } finally {
      await handle.close();
    }
  }
}
