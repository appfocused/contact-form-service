import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEmail, send } from './handler.ts';

const env = {
  EMAIL: 'info@example.com',
  RECIPIENTS: 'info@example.com, owner@example.com',
  DOMAIN: 'example.com'
};
const message = {
  name: 'Joe',
  email: 'joe@example.org',
  content: 'Hello',
  website: '',
  seconds: 40
};
const create = (changes: object = {}, settings = {}) =>
  createEmail(JSON.stringify({ ...message, ...changes }), {
    ...env,
    ...settings
  });

test('a message goes to every recipient, and replies go to the visitor', () => {
  const email = create();
  assert.deepEqual(email.Destination?.ToAddresses, [
    'info@example.com',
    'owner@example.com'
  ]);
  assert.deepEqual(email.ReplyToAddresses, ['joe@example.org']);
  assert.equal(email.Source, 'info@example.com');
  assert.equal(email.Message?.Subject?.Data, 'example.com contact form');
  assert.equal(
    email.Message?.Body?.Text?.Data,
    'Message sent from email joe@example.org by Joe\nContent: Hello'
  );
});

test('without RECIPIENTS a message goes to EMAIL', () => {
  assert.deepEqual(create({}, { RECIPIENTS: '' }).Destination?.ToAddresses, [
    'info@example.com'
  ]);
});

for (const [reason, changes] of Object.entries({
  'the hidden field was filled in': { website: 'https://spam.example' },
  'it was sent after 1 seconds': { seconds: 1 },
  'it did not come from the form': { seconds: undefined }
})) {
  test(`marked as possible spam: ${reason}`, () => {
    const email = create(changes);
    assert.deepEqual(email.Destination?.ToAddresses, ['info@example.com']);
    assert.equal(
      email.Message?.Subject?.Data,
      'Possible spam from the example.com website'
    );
    assert.match(email.Message?.Body?.Text?.Data ?? '', new RegExp(reason));
    assert.match(email.Message?.Body?.Text?.Data ?? '', /Content: Hello/);
  });
}

for (const [name, body] of Object.entries({
  'no body': null,
  'not JSON': 'name=Joe',
  'JSON null': 'null',
  'an empty name': JSON.stringify({ ...message, name: ' ' }),
  'content that is not text': JSON.stringify({ ...message, content: 5 }),
  'content that is too long': JSON.stringify({
    ...message,
    content: 'x'.repeat(10_001)
  }),
  'two addresses': JSON.stringify({ ...message, email: 'a@b.co,c@d.co' })
})) {
  test(`refused with status 400: ${name}`, async () => {
    assert.equal((await send({ body })).statusCode, 400);
  });
}
