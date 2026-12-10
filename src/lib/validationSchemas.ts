import * as yup from 'yup';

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
  notes: yup.string().default('').max(1000, 'Notes must be 1,000 characters or fewer.'),
});

export type RideFormValues = yup.InferType<typeof RideSchema>;

/** Validation shared by the Profile edit form and its server action (#190). */
export const ProfileSchema = yup.object({
  firstName: yup.string().trim().required('Enter your first name.').max(40, 'Use 40 characters or fewer.'),
  lastName: yup.string().trim().default('').max(40, 'Use 40 characters or fewer.'),
  homeArea: yup.string().default(''),
});

export type ProfileFormValues = yup.InferType<typeof ProfileSchema>;

export const CarSchema = yup.object({
  description: yup.string().trim().required('Enter a car description.').max(80, 'Use 80 characters or fewer.'),
  seats: yup.number()
    .typeError('Enter a number of seats.')
    .required('Enter a number of seats.')
    .integer('Seats must be a whole number.')
    .min(0, 'Seats can’t be negative.')
    .max(7, 'You can offer at most seven seats.'),
});

export type CarFormValues = yup.InferType<typeof CarSchema>;
