import { BadRequestException } from '@nestjs/common';
import * as Handlebars from 'handlebars';

import { type NotificationVariables } from '@hasvik-technologies/shared-services/mongo';

export function validateEmailRecipient(recipient: string): string {
  const email = recipient.trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new BadRequestException('Email recipient must be a valid email address');
  }

  return email;
}

export function renderEmailTemplate(
  subject: string | null | undefined,
  body: string | null | undefined,
  requiredVariables: string[] | undefined,
  variables: NotificationVariables,
  layout?: string,
): { subject: string; body: string } {
  if (!subject?.trim()) {
    throw new BadRequestException('Email subject is missing from the notification template');
  }

  if (!body?.trim()) {
    throw new BadRequestException('Email body is missing from the notification template');
  }

  for (const variableName of requiredVariables ?? []) {
    const value = variables[variableName];
    if (value === undefined || value === null) {
      throw new BadRequestException(`Missing email template variable: ${variableName}`);
    }
  }

  const renderedBody = Handlebars.compile(body)(variables).trim();

  return {
    subject: Handlebars.compile(subject)(variables).trim(),
    body: layout
      ? Handlebars.compile(layout)({ ...variables, content: renderedBody }).trim()
      : renderedBody,
  };
}
