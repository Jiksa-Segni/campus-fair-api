import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MailService } from '../src/mail/mail.service';

const PASSWORD = 'CampusFair@123';

// 1x1 transparent PNG.
const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

interface Tokens {
  admin: string;
  organizer10: string;
  organizer20: string;
  student: string;
}

describe('Campus Fair API - authorization (e2e)', () => {
  let app: INestApplication;
  let mailService: MailService;
  let tokens: Tokens;
  let uploadDir: string;

  const http = () => request(app.getHttpServer());

  async function login(email: string, password = PASSWORD) {
    return http().post('/api/auth/login').send({ email, password });
  }

  beforeAll(async () => {
    uploadDir = process.env.UPLOAD_DIR as string;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    mailService = app.get(MailService);

    // 4 of the 5 allowed logins in this minute (test 12 uses the last two).
    const [admin, organizer10, organizer20, student] = await Promise.all([
      login('admin@campusfair.local'),
      login('organizer10@campusfair.local'),
      login('organizer20@campusfair.local'),
      login('student30@campusfair.local'),
    ]);
    for (const res of [admin, organizer10, organizer20, student]) {
      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBeDefined();
    }
    tokens = {
      admin: admin.body.data.accessToken,
      organizer10: organizer10.body.data.accessToken,
      organizer20: organizer20.body.data.accessToken,
      student: student.body.data.accessToken,
    };
  });

  afterAll(async () => {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  });

  it('returns req.user with id and role on /api/auth/me', async () => {
    const res = await http()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokens.organizer10}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('user-10');
    expect(res.body.data.role).toBe('ORGANIZER');
  });

  // --- Checklist 1 to 9 ---

  it('1. ADMIN updates evt-102 -> 200', async () => {
    const res = await http()
      .patch('/api/events/evt-102')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send({ description: 'Updated by the administrator' });
    expect(res.status).toBe(200);
    expect(res.body.data.description).toBe('Updated by the administrator');
    expect(res.body.data.organizerId).toBe('user-20');
  });

  it('2. Organizer user-10 updates own evt-101 -> 200', async () => {
    const res = await http()
      .patch('/api/events/evt-101')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({ title: 'Robotics Showcase 2027' });
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Robotics Showcase 2027');
  });

  it('3. Organizer user-10 updates evt-102 (owned by user-20) -> 404', async () => {
    const res = await http()
      .patch('/api/events/evt-102')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({ title: 'Organizer 10 tried to edit this' });
    expect(res.status).toBe(404);
  });

  it('3b. Failure of test 3 leaves evt-102 unchanged', async () => {
    const res = await http()
      .get('/api/events/evt-102')
      .set('Authorization', `Bearer ${tokens.admin}`);
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Student Art Exhibition');
  });

  it('4. STUDENT updates evt-101 -> 403', async () => {
    const res = await http()
      .patch('/api/events/evt-101')
      .set('Authorization', `Bearer ${tokens.student}`)
      .send({ title: 'Student edit' });
    expect(res.status).toBe(403);
  });

  it('5. Organizer user-10 updates a session under own evt-101 -> 200', async () => {
    const res = await http()
      .patch('/api/events/evt-101/sessions/ses-101')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({ title: 'Opening Robot Parade (updated)' });
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Opening Robot Parade (updated)');
    expect(res.body.data.eventId).toBe('evt-101');
  });

  it('6. Organizer user-10 updates a session under evt-102 -> 404', async () => {
    const res = await http()
      .patch('/api/events/evt-102/sessions/ses-102')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({ title: 'Organizer 10 tried to edit this session' });
    expect(res.status).toBe(404);
  });

  it('7. STUDENT updates a session -> 403', async () => {
    const res = await http()
      .patch('/api/events/evt-101/sessions/ses-101')
      .set('Authorization', `Bearer ${tokens.student}`)
      .send({ title: 'Student session edit' });
    expect(res.status).toBe(403);
  });

  it('8. Event ID does not exist (allowed role) -> 404', async () => {
    const res = await http()
      .patch('/api/events/evt-999')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({ title: 'No such event' });
    expect(res.status).toBe(404);
  });

  it('8b. STUDENT on a missing event gets 403 (role gate runs before lookup)', async () => {
    const res = await http()
      .patch('/api/events/evt-999')
      .set('Authorization', `Bearer ${tokens.student}`)
      .send({ title: 'No such event' });
    expect(res.status).toBe(403);
  });

  it('9. Session belongs to a different event than the URL -> 404', async () => {
    const res = await http()
      .patch('/api/events/evt-101/sessions/ses-102')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send({ title: 'Wrong parent event' });
    expect(res.status).toBe(404);
  });

  // --- Extra rules: view, create, validation ---

  it('GET: a STUDENT sees published events and their sessions, not drafts', async () => {
    const published = await http()
      .get('/api/events/evt-101')
      .set('Authorization', `Bearer ${tokens.student}`);
    expect(published.status).toBe(200);
    expect(Array.isArray(published.body.data.sessions)).toBe(true);
    expect(published.body.data.sessions.length).toBeGreaterThan(0);

    const draft = await http()
      .get('/api/events/evt-102')
      .set('Authorization', `Bearer ${tokens.student}`);
    expect(draft.status).toBe(404);

    const list = await http()
      .get('/api/events')
      .set('Authorization', `Bearer ${tokens.student}`);
    expect(list.status).toBe(200);
    const ids = list.body.data.map((event: { id: string }) => event.id);
    expect(ids).toContain('evt-101');
    expect(ids).not.toContain('evt-102');
  });

  it('GET: another organizer cannot see an unpublished event, the owner can', async () => {
    const other = await http()
      .get('/api/events/evt-102')
      .set('Authorization', `Bearer ${tokens.organizer10}`);
    expect(other.status).toBe(404);

    const owner = await http()
      .get('/api/events/evt-102')
      .set('Authorization', `Bearer ${tokens.organizer20}`);
    expect(owner.status).toBe(200);
  });

  it('POST /api/events: owner is taken from req.user.id, not the body', async () => {
    const created = await http()
      .post('/api/events')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({
        title: 'New Campus Fair Event',
        location: 'Main Hall',
        eventDate: '2027-05-01T10:00:00.000Z',
        category: 'Technology',
      });
    expect(created.status).toBe(201);
    expect(created.body.data.organizerId).toBe('user-10');

    // Sending organizerId in the body is rejected by the validation pipe.
    const forged = await http()
      .post('/api/events')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({
        title: 'Forged owner',
        location: 'Main Hall',
        eventDate: '2027-05-01T10:00:00.000Z',
        category: 'Technology',
        organizerId: 'user-20',
      });
    expect(forged.status).toBe(400);

    // PATCH also rejects organizerId in the body.
    const patchForged = await http()
      .patch('/api/events/evt-101')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({ organizerId: 'user-20' });
    expect(patchForged.status).toBe(400);

    // STUDENT cannot create an event.
    const student = await http()
      .post('/api/events')
      .set('Authorization', `Bearer ${tokens.student}`)
      .send({
        title: 'Student event',
        location: 'Main Hall',
        eventDate: '2027-05-01T10:00:00.000Z',
        category: 'Technology',
      });
    expect(student.status).toBe(403);
  });

  it('POST /api/events/:id/sessions: owning organizer can create, others get 404', async () => {
    const own = await http()
      .post('/api/events/evt-101/sessions')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({ title: 'Robotics Q&A' });
    expect(own.status).toBe(201);
    expect(own.body.data.eventId).toBe('evt-101');

    const other = await http()
      .post('/api/events/evt-102/sessions')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .send({ title: 'Not allowed' });
    expect(other.status).toBe(404);
  });

  // --- Extras: poster upload, email, rate limiting ---

  it('10. Organizer uploads a poster to own event -> 201, to another event -> 404', async () => {
    const ok = await http()
      .post('/api/events/evt-101/poster')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .attach('file', PNG_BUFFER, { filename: 'poster.png', contentType: 'image/png' });
    expect(ok.status).toBe(201);
    expect(ok.body.data.eventId).toBe('evt-101');
    expect(ok.body.data.posterFile).toMatch(/^\d+-\d+\.png$/);
    expect(existsSync(join(uploadDir, ok.body.data.posterFile))).toBe(true);

    const filesBefore = await readdir(uploadDir);
    const denied = await http()
      .post('/api/events/evt-102/poster')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .attach('file', PNG_BUFFER, { filename: 'poster.png', contentType: 'image/png' });
    expect(denied.status).toBe(404);
    // No orphan file remains after the failed authorization.
    expect(await readdir(uploadDir)).toHaveLength(filesBefore.length);

    // The poster is served only to users who may view the event.
    const visible = await http()
      .get('/api/events/evt-101/poster')
      .set('Authorization', `Bearer ${tokens.student}`);
    expect(visible.status).toBe(200);
    expect(visible.headers['content-type']).toContain('image/png');

    const hidden = await http()
      .get('/api/events/evt-102/poster')
      .set('Authorization', `Bearer ${tokens.student}`);
    expect(hidden.status).toBe(404);
  });

  it('11. Upload a 10 MB file -> 413; a .exe or forged file -> 400', async () => {
    const big = await http()
      .post('/api/events/evt-101/poster')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .attach('file', Buffer.alloc(10 * 1024 * 1024, 0xff), {
        filename: 'big.jpg',
        contentType: 'image/jpeg',
      });
    expect(big.status).toBe(413);

    const exe = await http()
      .post('/api/events/evt-101/poster')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .attach('file', Buffer.from('MZ fake executable'), {
        filename: 'virus.exe',
        contentType: 'application/x-msdownload',
      });
    expect(exe.status).toBe(400);

    const filesBefore = await readdir(uploadDir);
    const forged = await http()
      .post('/api/events/evt-101/poster')
      .set('Authorization', `Bearer ${tokens.organizer10}`)
      .attach('file', Buffer.from('MZ fake executable'), {
        filename: 'fake.jpg',
        contentType: 'image/jpeg',
      });
    expect(forged.status).toBe(400);
    expect(await readdir(uploadDir)).toHaveLength(filesBefore.length);
  });

  it('12. Six login attempts in one minute -> 429 on the 6th with Retry-After', async () => {
    // 4 logins were used in beforeAll.
    const fifth = await login('student30@campusfair.local', 'WrongPass123');
    expect(fifth.status).toBe(401);

    const sixth = await login('student30@campusfair.local', PASSWORD);
    expect(sixth.status).toBe(429);
    expect(sixth.headers['retry-after']).toBeDefined();
  });

  it('13. ADMIN updates an organizer event -> 200 and one email is sent', async () => {
    const sendSpy = jest.spyOn(mailService, 'sendEventUpdated');
    const res = await http()
      .patch('/api/events/evt-102')
      .set('Authorization', `Bearer ${tokens.admin}`)
      .send({ title: 'Student Art Exhibition 2027' });
    expect(res.status).toBe(200);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy).toHaveBeenCalledWith(
      'organizer20@campusfair.local',
      'Student Art Exhibition 2027',
    );
    sendSpy.mockRestore();
  });

  it('health check is public and skipped by the throttler', async () => {
    const res = await http().get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });
});
