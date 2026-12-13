import { test, expect } from '@playwright/test';
import { DIRECT_MESSAGE_MAX, characterCount } from '../src/lib/textChecks';
import {
  canReadDirectMessages,
  canRespondToRequest,
  canonicalParticipants,
  publicDisplayName,
} from '../src/lib/messagingRules';
import { DirectMessageSchema } from '../src/lib/validationSchemas';

test.skip(({ browserName }) => browserName !== 'chromium', 'Plain unit tests run in one project only.');

const pendingRequest = {
  userAId: 3,
  userBId: 8,
  requestedById: 3,
  status: 'PENDING' as const,
};

test.describe('direct messaging rules (#232)', () => {
  test('validates a message at 200 characters and rejects one over the limit', async () => {
    const exactlyAtLimit = `${Array.from({ length: 42 }, (_, index) => `go${index}`).join(' ')}!`;
    expect(characterCount(exactlyAtLimit)).toBe(DIRECT_MESSAGE_MAX);
    await expect(DirectMessageSchema.validate({ body: exactlyAtLimit })).resolves.toBeTruthy();
    await expect(DirectMessageSchema.validate({ body: `${exactlyAtLimit}b` }))
      .rejects.toThrow('Messages must be 200 characters or fewer.');
  });

  test('a valid short message is accepted', async () => {
    await expect(DirectMessageSchema.validate({ body: 'I can meet by the library after class.' })).resolves.toBeTruthy();
  });

  test('only an invited participant may accept a pending request', () => {
    expect(canRespondToRequest(pendingRequest, 8)).toBe(true);
    expect(canRespondToRequest(pendingRequest, 3)).toBe(false);
    expect(canRespondToRequest(pendingRequest, 11)).toBe(false);
    expect(canRespondToRequest({ ...pendingRequest, status: 'ACCEPTED' }, 8)).toBe(false);
  });

  test('only participants in accepted conversations may read messages', () => {
    expect(canReadDirectMessages({ ...pendingRequest, status: 'ACCEPTED' }, 3)).toBe(true);
    expect(canReadDirectMessages(pendingRequest, 3)).toBe(false);
    expect(canReadDirectMessages({ ...pendingRequest, status: 'ACCEPTED' }, 11)).toBe(false);
  });

  test('participant pairs are canonical regardless of request direction', () => {
    expect(canonicalParticipants(8, 3)).toEqual({ userAId: 3, userBId: 8 });
    expect(canonicalParticipants(3, 8)).toEqual({ userAId: 3, userBId: 8 });
  });

  test('public display names never include a full surname', () => {
    expect(publicDisplayName({ firstName: 'Leilani', lastName: 'Kawamura' })).toBe('Leilani K.');
  });
});
