import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateClinicalEventDto } from './create-clinical-event.dto';
import { CreateTreatmentDto } from './create-treatment.dto';

const validTreatment = {
  medication: 'Medication A',
  dose: '10 mg',
  route: 'oral',
  frequencyHours: 12,
  startDate: '2026-11-30T12:00:00.000Z',
  durationDays: 5,
  instructions: 'Give with food',
};

describe('CreateTreatmentDto', () => {
  it('accepts English treatment field names with valid values', async () => {
    const dto = plainToInstance(CreateTreatmentDto, validTreatment);

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it.each([
    { ...validTreatment, frequencyHours: 0 },
    { ...validTreatment, durationDays: -1 },
    { ...validTreatment, startDate: 'not-a-date' },
    { ...validTreatment, medication: '' },
  ])('rejects invalid treatment data: %j', async (value) => {
    const dto = plainToInstance(CreateTreatmentDto, value);

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});

describe('CreateClinicalEventDto treatments', () => {
  const event = {
    petId: '11111111-1111-4111-8111-111111111111',
    type: 'consultation',
    date: '2026-11-30T12:00:00.000Z',
    weightKg: 4.5,
    notes: 'Clinical notes',
    diagnosis: 'Diagnosis',
    nextCheckup: '2026-12-10',
  };

  it('accepts an event with zero treatments or several nested treatments', async () => {
    for (const treatments of [[], [validTreatment, validTreatment]]) {
      const dto = plainToInstance(CreateClinicalEventDto, {
        ...event,
        treatments,
      });

      await expect(validate(dto)).resolves.toHaveLength(0);
    }
  });

  it('accepts seeded UUID identifiers independent of UUID version', async () => {
    const dto = plainToInstance(CreateClinicalEventDto, {
      ...event,
      petId: '33333333-3333-3333-3333-333333333333',
      treatments: [],
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('validates nested treatment fields', async () => {
    const dto = plainToInstance(CreateClinicalEventDto, {
      ...event,
      treatments: [{ ...validTreatment, frequencyHours: 0 }],
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects null instead of an array for treatments', async () => {
    const dto = plainToInstance(CreateClinicalEventDto, {
      ...event,
      treatments: null,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});
