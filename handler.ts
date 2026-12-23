import {
  SESClient,
  SendEmailCommand,
  type SendEmailCommandInput
} from '@aws-sdk/client-ses';

const ses = new SESClient({});

const list = (addresses = '') =>
  addresses
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);

const reply = (statusCode: number, payload: unknown) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload)
});

// People take longer than this to fill in the form
const MIN_SECONDS = 3;
const MAX_LENGTH = { name: 200, email: 254, content: 10_000 };

class InvalidMessage extends Error {}

const parse = (body: string | null | undefined) => {
  let fields: Record<string, unknown>;
  try {
    fields = Object(JSON.parse(body ?? ''));
  } catch {
    throw new InvalidMessage('The message is not valid JSON.');
  }
  const read = (key: keyof typeof MAX_LENGTH) => {
    const value = fields[key];
    if (typeof value !== 'string' || !value.trim()) {
      throw new InvalidMessage(`'${key}' is missing.`);
    }
    if (value.length > MAX_LENGTH[key]) {
      throw new InvalidMessage(`'${key}' is too long.`);
    }
    return value.trim();
  };
  const message = {
    name: read('name'),
    email: read('email'),
    content: read('content')
  };
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(message.email)) {
    throw new InvalidMessage("'email' is not an email address.");
  }
  return { ...message, suspicion: findSuspicion(fields) };
};

// Bots often fill in the hidden 'website' field, send at once, or post straight
// to this address without the fields the form adds.
const findSuspicion = ({ website, seconds }: Record<string, unknown>) => {
  if (website) return 'the hidden field was filled in';
  if (typeof seconds !== 'number') return 'it did not come from the form';
  if (seconds < MIN_SECONDS) return `it was sent after ${seconds} seconds`;
};

export const createEmail = (
  body: string | null | undefined,
  { EMAIL, RECIPIENTS, DOMAIN }: NodeJS.ProcessEnv
): SendEmailCommandInput => {
  const { name, email, content, suspicion } = parse(body);
  if (!EMAIL) throw new Error('EMAIL is not set.');

  // Suspected spam is still sent, in case it is not spam. It has its own
  // subject and goes to EMAIL only, so that a mail filter can treat it apart.
  const recipients = suspicion ? [] : list(RECIPIENTS);
  return {
    Source: EMAIL,
    Destination: { ToAddresses: recipients.length ? recipients : [EMAIL] },
    ReplyToAddresses: [email],
    Message: {
      Subject: {
        Charset: 'UTF-8',
        Data: suspicion
          ? `Possible spam from the ${DOMAIN} website`
          : `${DOMAIN} contact form`
      },
      Body: {
        Text: {
          Charset: 'UTF-8',
          Data: [
            suspicion && `Marked as possible spam because ${suspicion}.\n`,
            `Message sent from email ${email} by ${name}`,
            `Content: ${content}`
          ]
            .filter(Boolean)
            .join('\n')
        }
      }
    }
  };
};

export const send = async (event: { body?: string | null }) => {
  try {
    await ses.send(new SendEmailCommand(createEmail(event.body, process.env)));
    return reply(200, { sent: true });
  } catch (error) {
    if (error instanceof InvalidMessage) return reply(400, error.message);
    console.error(error);
    return reply(500, 'The message could not be sent.');
  }
};
