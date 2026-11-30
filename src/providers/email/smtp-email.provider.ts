import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

import {
  NotificationProvider,
  SendNotificationInput,
  SendNotificationResult,
} from '../../interfaces/notification-provider.interface';
import { NotificationChannel } from '@hasvik-technologies/shared-services/mongo';
import { renderEmailTemplate, validateEmailRecipient } from './email-template-renderer';

@Injectable()
export class SmtpEmailProvider implements NotificationProvider {
  private readonly logger = new Logger(SmtpEmailProvider.name);
  readonly name = 'smtp' as const;

  constructor(private readonly configService: ConfigService) {}

  supports(channel: NotificationChannel): boolean {
    return channel === NotificationChannel.EMAIL;
  }

  async send(input: SendNotificationInput): Promise<SendNotificationResult> {
    if (!this.supports(input.channel)) {
      throw new ServiceUnavailableException('SMTP is not registered for this channel');
    }

    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT', '587'));
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    const from =
      this.configService.get<string>('SMTP_FROM_EMAIL') ||
      this.configService.get<string>('EMAIL_FROM');
    const secure = this.configService.get<string>('SMTP_SECURE', 'false') === 'true';

    if (!host || !from) {
      throw new ServiceUnavailableException('SMTP email configuration is incomplete');
    }

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new ServiceUnavailableException('SMTP_PORT must be a valid TCP port');
    }

    if ((user && !pass) || (!user && pass)) {
      throw new ServiceUnavailableException('Both SMTP_USER and SMTP_PASS must be configured');
    }

    const recipient = validateEmailRecipient(input.recipient);
    const rendered = renderEmailTemplate(
      input.subject,
      input.body,
      input.requiredVariables,
      input.variables,
      input.layout,
    );
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: user && pass ? { user, pass } : undefined,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });

    let result: nodemailer.SentMessageInfo;
    try {
      result = await transporter.sendMail({
        from,
        to: recipient,
        subject: rendered.subject,
        html: rendered.body,
      });
    } catch (error) {
      this.logger.error(
        `SMTP request failed for template ${input.templateCode}: ${
          error instanceof Error ? error.name : 'UnknownError'
        }`,
      );
      throw new ServiceUnavailableException('Unable to send email through SMTP');
    } finally {
      transporter.close();
    }

    if (!result.messageId) {
      throw new BadGatewayException('SMTP accepted the email without a message ID');
    }

    return { providerMessageId: result.messageId, accepted: true };
  }
}
