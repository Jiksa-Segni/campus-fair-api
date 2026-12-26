import { Injectable } from '@nestjs/common';
import { UserRole } from '../../common/enums/role.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { Event } from '../interfaces/event.interface';

/** The minimum user shape the policy needs. */
export type PolicyUser = Pick<AuthUser, 'id' | 'role'>;

/** The minimum event shape the policy needs. */
export type PolicyEvent = Pick<Event, 'organizerId' | 'isPublished'>;

/**
 * Pure decision functions for events. There is one ownership rule for events
 * and sessions: sessions reuse canManage on their parent event.
 *
 * This class must not touch data, throw HTTP errors, or read the request.
 */
@Injectable()
export class EventPolicy {
  /**
   * Who may update, delete, or manage sessions/posters of this event:
   * - ADMIN: every event
   * - ORGANIZER: only events where event.organizerId === user.id
   * - STUDENT (or any other role): never
   */
  canManage(user: PolicyUser, event: PolicyEvent): boolean {
    if (user.role === UserRole.Admin) {
      return true;
    }
    if (user.role === UserRole.Organizer) {
      return event.organizerId === user.id;
    }
    return false;
  }

  /**
   * Who may view this event (and its sessions):
   * - Published events: everyone signed in.
   * - Unpublished events: only ADMIN or the owner.
   */
  canView(user: PolicyUser, event: PolicyEvent): boolean {
    if (event.isPublished) {
      return true;
    }
    if (user.role === UserRole.Admin) {
      return true;
    }
    return event.organizerId === user.id;
  }
}
