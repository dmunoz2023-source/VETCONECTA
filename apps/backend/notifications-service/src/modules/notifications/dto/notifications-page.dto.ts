import { ApiProperty } from '@nestjs/swagger';
import { UserNotificationEntity } from '../entities/user-notification.entity';

export class NotificationsPageDto {
  @ApiProperty({ type: [UserNotificationEntity] })
  data!: UserNotificationEntity[];

  @ApiProperty({ type: () => NotificationsPageMetaDto })
  meta!: NotificationsPageMetaDto;
}

export class NotificationsPageMetaDto {
  @ApiProperty({ example: 25 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 10 })
  limit!: number;
}
