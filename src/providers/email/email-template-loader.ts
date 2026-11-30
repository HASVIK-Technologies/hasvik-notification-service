import { readFile } from 'fs/promises';
import { resolve } from 'path';

export interface FileEmailTemplate {
  code: string;
  subject: string;
  body: string;
  layout: string;
  requiredVariables: string[];
}

export async function loadEmailTemplate(templateCode: string): Promise<FileEmailTemplate> {
  const fileStem = templateCode.trim().toLowerCase().replace(/_/g, '-');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fileStem)) {
    throw new Error(`Invalid email template code: ${templateCode}`);
  }

  const templateDirectory = resolve(__dirname, '..', '..', 'templates', 'email');
  const [source, layout] = await Promise.all([
    readFile(resolve(templateDirectory, `${fileStem}.hbs`), 'utf8'),
    readFile(resolve(templateDirectory, 'layouts', 'base.hbs'), 'utf8'),
  ]);
  const match = source.match(
    /^Subject:\s*(.+)\r?\nRequired-Variables:\s*([^\r\n]*)\r?\n\r?\n([\s\S]*)$/,
  );

  if (!match) {
    throw new Error(
      `Email template ${templateCode} must define Subject and Required-Variables headers`,
    );
  }

  const [, subject, requiredVariables, body] = match;
  if (!body.trim()) {
    throw new Error(`Email template ${templateCode} has an empty body`);
  }

  return {
    code: templateCode.toUpperCase(),
    subject,
    body,
    layout,
    requiredVariables: requiredVariables
      .split(',')
      .map((variable) => variable.trim())
      .filter(Boolean),
  };
}
