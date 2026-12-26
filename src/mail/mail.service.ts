import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

/** Escapes user text before it goes into the HTML body. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sends notification emails through Nodemailer.
 * The transporter is built from SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS.
 * When SMTP_HOST is empty the send is skipped and logged (useful for local tests).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  private getTransporter(): Transporter | null {
    const host = this.config.get<string>('SMTP_HOST', '').trim();
    if (!host) {
      return null;
    }
    if (!this.transporter) {
      const port = Number(this.config.get<string>('SMTP_PORT', '587'));
      const user = this.config.get<string>('SMTP_USER', '').trim();
      const pass = this.config.get<string>('SMTP_PASS', '');
      this.transporter = createTransport({
        host,
        port: Number.isFinite(port) && port > 0 ? port : 587,
        secure: port === 465,
        auth: user ? { user, pass } : undefined,
      });
    }
    return this.transporter;
  }

  /**
   * Tells an organizer that an administrator changed their event.
   * Only the event title and a short message are sent (no tokens or secrets).
   */
  async sendEventUpdated(to: string, eventTitle: string): Promise<void> {
    const transporter = this.getTransporter();
    if (!transporter) {
      this.logger.warn(
        `SMTP_HOST is not set; skipped "event updated" email to ${to}`,
      );
      return;
    }

    const safeSubjectTitle = eventTitle.replace(/[\r\n]+/g, ' ').trim();
    const safeHtmlTitle = escapeHtml(eventTitle);
    const from = this.config.get<string>(
      'SMTP_FROM',
      'Campus Fair <no-reply@campusfair.local>',
    );

    await transporter.sendMail({
      from,
      to,
      subject: `Campus Fair: "${safeSubjectTitle}" was updated`,
      text: `Hello,\n\nYour event "${eventTitle}" was updated by an administrator.\n\nCampus Fair API`,
      html:
        `<p>Hello,</p>` +
        `<p>Your event <strong>${safeHtmlTitle}</strong> was updated by an administrator.</p>` +
        `<p>Campus Fair API</p>`,
    });
    this.logger.log(`Sent "event updated" email to ${to}`);
  }
}
