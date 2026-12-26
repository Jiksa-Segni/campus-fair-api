import { UserRole } from '../../common/enums/role.enum';
import { EventPolicy, PolicyEvent, PolicyUser } from './event-policy';

const policy = new EventPolicy();

const admin: PolicyUser = { id: 'user-1', role: UserRole.Admin };
const owner: PolicyUser = { id: 'user-10', role: UserRole.Organizer };
const otherOrganizer: PolicyUser = { id: 'user-20', role: UserRole.Organizer };
const student: PolicyUser = { id: 'user-30', role: UserRole.Student };

const publishedEvent: PolicyEvent = { organizerId: 'user-10', isPublished: true };
const draftEvent: PolicyEvent = { organizerId: 'user-10', isPublished: false };

describe('EventPolicy', () => {
  describe('canManage(user, event)', () => {
    it('allows ADMIN on any event (published or draft)', () => {
      expect(policy.canManage(admin, publishedEvent)).toBe(true);
      expect(policy.canManage(admin, draftEvent)).toBe(true);
    });

    it('allows ORGANIZER on own event (published or draft)', () => {
      expect(policy.canManage(owner, publishedEvent)).toBe(true);
      expect(policy.canManage(owner, draftEvent)).toBe(true);
    });

    it('denies ORGANIZER on another organizer event', () => {
      expect(policy.canManage(otherOrganizer, publishedEvent)).toBe(false);
      expect(policy.canManage(otherOrganizer, draftEvent)).toBe(false);
    });

    it('denies STUDENT on every event', () => {
      expect(policy.canManage(student, publishedEvent)).toBe(false);
      expect(policy.canManage(student, draftEvent)).toBe(false);
    });
  });

  describe('canView(user, event)', () => {
    it('allows every role to view a published event', () => {
      expect(policy.canView(admin, publishedEvent)).toBe(true);
      expect(policy.canView(owner, publishedEvent)).toBe(true);
      expect(policy.canView(otherOrganizer, publishedEvent)).toBe(true);
      expect(policy.canView(student, publishedEvent)).toBe(true);
    });

    it('allows only ADMIN and the owner to view an unpublished event', () => {
      expect(policy.canView(admin, draftEvent)).toBe(true);
      expect(policy.canView(owner, draftEvent)).toBe(true);
      expect(policy.canView(otherOrganizer, draftEvent)).toBe(false);
      expect(policy.canView(student, draftEvent)).toBe(false);
    });
  });
});
