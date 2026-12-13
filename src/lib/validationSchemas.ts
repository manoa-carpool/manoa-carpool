import * as yup from 'yup';
import { CHAT_MESSAGE_MAX, DIRECT_MESSAGE_MAX, looksRepeated, messageProblem, RIDE_NOTE_MAX } from './textChecks';

/** Length, line-break, link and repetition checks for notes and chat (#206), with the problem as the message. */
function spamFree(label: string, max: number) {
  return function (this: yup.TestContext, value?: string) {
    const problem = messageProblem(value ?? '', { max, label });
    return problem ? this.createError({ message: problem }) : true;
  };
}

/** Rejects a name or car description that is one thing repeated (#206). */
const notRepeated = (value?: string) => !value || !looksRepeated(value);

/** How far ahead a ride can be posted (#222). */
export const MAX_DAYS_AHEAD = 90;

/** Validation shared by the Post a Ride form and its server action. */
export const RideSchema = yup.object({
  origin: yup.string().trim().required('Choose a starting area.'),
  destination: yup.string().trim()
    .required('Choose a destination.')
    .test('different-area', 'Destination must be different from From.', function (value) {
      return !value || !this.parent.origin || value !== this.parent.origin;
    }),
  departureTime: yup.date()
    .typeError('Choose a valid departure date and time.')
    .required('Choose a departure date and time.')
    .test('future', 'Departure must be in the future.', (value) => !!value && value.getTime() > Date.now())
    .test('within-90-days', `Departure must be within the next ${MAX_DAYS_AHEAD} days.`, (value) => (
      !value || value.getTime() <= Date.now() + MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000
    )),
  seats: yup.number()
    .typeError('Enter the number of available seats.')
    .required('Enter the number of available seats.')
    .integer('Seats must be a whole number.')
    .min(1, 'At least one seat is required.')
    .max(7, 'You can offer at most seven seats.'),
  notes: yup.string().trim().default('').test('spam-free', 'Check your note.', spamFree('Notes', RIDE_NOTE_MAX)),
});

export type RideFormValues = yup.InferType<typeof RideSchema>;

/** Validation shared by the Profile edit form and its server action (#190). */
export const ProfileSchema = yup.object({
  firstName: yup.string().trim().required('Enter your first name.').max(40, 'Use 40 characters or fewer.')
    .test('not-repeated', 'This looks like repeated text. Please enter your real name.', notRepeated),
  lastName: yup.string().trim().default('').max(40, 'Use 40 characters or fewer.')
    .test('not-repeated', 'This looks like repeated text. Please enter your real name.', notRepeated),
  homeArea: yup.string().default(''),
});

export type ProfileFormValues = yup.InferType<typeof ProfileSchema>;

export const CarSchema = yup.object({
  description: yup.string().trim().required('Enter a car description.').max(80, 'Use 80 characters or fewer.')
    .test('not-repeated', 'This looks like repeated text. Describe your car briefly, like “Silver Toyota Corolla”.', notRepeated),
  seats: yup.number()
    .typeError('Enter a number of seats.')
    .required('Enter a number of seats.')
    .integer('Seats must be a whole number.')
    .min(0, 'Seats can’t be negative.')
    .max(7, 'You can offer at most seven seats.'),
});

export type CarFormValues = yup.InferType<typeof CarSchema>;

/** A ride chat message (#206), checked on the page and again in sendRideMessage. */
export const ChatMessageSchema = yup.object({
  body: yup.string().trim().required('Type a message first.')
    .test('spam-free', 'Check your message.', spamFree('Messages', CHAT_MESSAGE_MAX)),
});

/** Direct messages are kept short for a text-like conversation (#232). */
export const DirectMessageSchema = yup.object({
  body: yup.string().trim().required('Type a message first.')
    .test('spam-free', 'Check your message.', spamFree('Messages', DIRECT_MESSAGE_MAX)),
});

export const MessageSearchSchema = yup.object({
  query: yup.string().trim().max(40, 'Search names using 40 characters or fewer.').default(''),
});
