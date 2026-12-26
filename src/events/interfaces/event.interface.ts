import { EventSession } from './session.interface';

export interface Event {
  id: string;
  title: string;
  description: string;
  location: string;
  /** ISO 8601 date-time string. */
  eventDate: string;
  category: string;
  isPublished: boolean;
  /** Owner of the event. Set by the server from req.user.id on create. */
  organizerId: string;
  /** Server-generated poster file name inside UPLOAD_DIR, or null. */
  posterFile: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** An event returned by read routes, with its sessions. */
export interface EventView extends Event {
  sessions: EventSession[];
}

export interface PosterResult {
  eventId: string;
  posterFile: string;
}

export interface PosterFile {
  filePath: string;
  mimeType: string;
  fileName: string;
}
