import { validateSync } from 'class-validator';
import { CreateUserNotificationDto } from './create-user-notification.dto';

describe('CreateUserNotificationDto', () => {
  it('accepts the project seed pet ID', () => {
    const notification = Object.assign(new CreateUserNotificationDto(), {
      userId: '22222222-2222-5222-5222-222222222222',
      petId: '33333333-3333-3333-3333-333333333331',
      title: 'Próxima dosis',
      body: 'La próxima dosis está programada.',
    });

    expect(validateSync(notification)).toHaveLength(0);
  });

  it('rejects a malformed pet ID', () => {
    const notification = Object.assign(new CreateUserNotificationDto(), {
      userId: '22222222-2222-5222-5222-222222222222',
      petId: 'not-a-uuid',
      title: 'Próxima dosis',
      body: 'La próxima dosis está programada.',
    });

    const errors = validateSync(notification);
    expect(errors.map(({ property }) => property)).toContain('petId');
  });
});
