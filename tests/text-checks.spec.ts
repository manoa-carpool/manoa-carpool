import { test, expect } from '@playwright/test';
import {
  characterCount,
  CHAT_MESSAGE_MAX,
  hasLink,
  LINK_MESSAGE,
  looksRepeated,
  messageProblem,
  REPEATED_TEXT_MESSAGE,
  RIDE_NOTE_MAX,
  truncateText,
} from '../src/lib/textChecks';
import { CarSchema, ChatMessageSchema, ProfileSchema, RideSchema } from '../src/lib/validationSchemas';
import { publicProfileDetails } from '../src/lib/profileVisibility';

// Unit tests for the spam checks (#206). They need no browser or database, so they run once.
test.skip(({ browserName }) => browserName !== 'chromium', 'Plain unit tests run in one project only.');

const LONG_NOTE = 'Leaving from the Kailua Target parking lot at 7:40 in the morning, taking the Pali to campus. '
  + 'I can drop you off near Hamilton Library or the Campus Center. Please bring exact change for parking '
  + 'and message me if you are running late.';

const note = (text: string) => messageProblem(text, { max: RIDE_NOTE_MAX, label: 'Notes' });

test.describe('text checks (#206)', () => {
  test('normal notes in any language pass', () => {
    for (const text of [
      'Leaving from the Kailua Target lot, can stop for coffee on the way.',
      'Aloha! Heading to Mānoa for my 9:00 class. Mahalo nui loa, ʻae, I can wait 5 min.',
      '明日の朝8時にマノアキャンパスへ行きます。乗りたい方はどうぞ。',
      '¡Hola! Salgo a las 8, tengo espacio para dos mochilas.',
      'Pickup at Ala Moana 🚗 see you there 😊',
      'Go go go!',
      'Call 808-555-1234 if late.\nBlue Civic.',
      'wikiwiki',
      'Stops: Stop 1, Stop 2, Stop 3, Stop 4',
    ]) {
      expect(note(text), text).toBeNull();
    }
  });

  test('repeated text is rejected', () => {
    for (const text of [
      'free ride free ride free ride free ride free ride free ride',
      'freeridefreeridefreeridefreeride',
      'ride ride ride ride ride',
      'aaaaaaaaaaaa',
      '!!!!!!!!!!!',
      '😂😂😂😂😂😂😂😂😂😂😂',
      '😂 😂 😂 😂 😂',
      '乗って乗って乗って乗って乗って乗って乗って',
      'Leaving 8am. BUY NOW BUY NOW BUY NOW BUY NOW BUY NOW BUY NOW BUY NOW',
    ]) {
      expect(looksRepeated(text), text).toBe(true);
      expect(note(text), text).toBe(REPEATED_TEXT_MESSAGE);
    }
    // 10 in a row is still fine, 11 is not
    expect(looksRepeated(`S${'o'.repeat(10)} excited`)).toBe(false);
    expect(looksRepeated(`S${'o'.repeat(11)} excited`)).toBe(true);
  });

  test('length, line breaks and links are limited', () => {
    expect(note('a b '.repeat(60))).not.toBeNull();
    const long = LONG_NOTE;
    expect(characterCount(long)).toBeGreaterThan(RIDE_NOTE_MAX);
    expect(note(long)).toBe('Notes must be 200 characters or fewer.');
    expect(messageProblem(long, { max: CHAT_MESSAGE_MAX, label: 'Messages' })).toBeNull();

    expect(note('one\ntwo\nthree\nfour')).toBeNull();
    expect(note('one\ntwo\nthree\nfour\nfive')).toBe('Notes can have at most 3 line breaks.');

    for (const link of ['see https://spam.example', 'www.spam.example', 'go to spam.com now', 'bit.ly/abc']) {
      expect(hasLink(link), link).toBe(true);
      expect(note(link), link).toBe(LINK_MESSAGE);
    }
    for (const text of ['Leaving at 3.30pm', 'e.g. near the bus stop', 'Mr. Tanaka drives']) {
      expect(hasLink(text), text).toBe(false);
    }
  });

  test('truncation keeps whole characters, including emoji', () => {
    expect(truncateText('short', 10)).toBe('short');
    const cut = truncateText('👨‍👩‍👧‍👦🚗😊🌺🏝️ ride', 3);
    expect(cut).toBe('👨‍👩‍👧‍👦🚗…');
    expect(characterCount(cut)).toBe(3);
    expect(cut.includes('�')).toBe(false);
  });

  test('schemas apply the checks', async () => {
    const ride = { origin: 'kailua', destination: 'uh-manoa', departureTime: new Date(Date.now() + 86_400_000), seats: 2 };
    await expect(RideSchema.validate({ ...ride, notes: 'spam spam spam spam spam spam' })).rejects.toThrow(REPEATED_TEXT_MESSAGE);
    await expect(RideSchema.validate({ ...ride, notes: LONG_NOTE })).rejects.toThrow();
    await expect(RideSchema.validate({ ...ride, notes: '日本語のメモです。よろしく。' })).resolves.toBeTruthy();

    await expect(ChatMessageSchema.validate({ body: '😂😂😂😂😂😂😂😂😂😂😂😂' })).rejects.toThrow(REPEATED_TEXT_MESSAGE);
    await expect(ChatMessageSchema.validate({ body: 'Running 5 min late, I’m in a blue Civic' })).resolves.toBeTruthy();

    await expect(ProfileSchema.validate({ firstName: 'aaaaaaaaaaaaaa' })).rejects.toThrow(/repeated text/);
    await expect(ProfileSchema.validate({ firstName: 'Kealoha', lastName: 'Nakamura' })).resolves.toBeTruthy();
    await expect(ProfileSchema.validate({
      firstName: 'Kealoha',
      pronouns: 'they/them',
      gender: 'nonbinary',
      hobbies: 'Hiking and paddling',
      bio: 'A short introduction.',
      bioPublic: true,
    })).resolves.toMatchObject({ pronouns: 'they/them', bioPublic: true, avatarPublic: false });
    await expect(ProfileSchema.validate({ firstName: 'Kealoha', bio: 'x'.repeat(281) })).rejects.toThrow(/280 characters/);
    await expect(CarSchema.validate({ description: 'car car car car car', seats: 3 })).rejects.toThrow(/repeated text/);
    await expect(CarSchema.validate({ description: 'Silver Toyota Corolla', seats: 3 })).resolves.toBeTruthy();
  });

  test('private profile details are omitted from the public profile projection', () => {
    expect(publicProfileDetails({
      avatar: 'honu',
      avatarPublic: false,
      homeArea: 'kailua',
      homeAreaPublic: false,
      pronouns: 'they/them',
      pronounsPublic: true,
      gender: 'private gender',
      genderPublic: false,
      hobbies: 'Paddling',
      hobbiesPublic: true,
      bio: 'private biography',
      bioPublic: false,
    })).toEqual({
      avatar: null,
      homeArea: null,
      pronouns: 'they/them',
      gender: null,
      hobbies: 'Paddling',
      bio: null,
    });
  });
});
