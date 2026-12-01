import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeviceTokenEntity } from '../modules/devices/entities/device-token.entity';
import { UserNotificationEntity } from '../modules/notifications/entities/user-notification.entity';
import { NotificationLog } from '../modules/reminders/entities/notification-log.entity';
import { ScheduledReminder } from '../modules/reminders/entities/scheduled-reminder.entity';
import { UserNotification } from '../modules/reminders/entities/user-notification.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres' as const,
        host: configService.getOrThrow<string>('database.host'),
        port: configService.getOrThrow<number>('database.port'),
        username: configService.getOrThrow<string>('database.username'),
        password: configService.getOrThrow<string>('database.password'),
        database: configService.getOrThrow<string>('database.name'),
        schema: configService.get<string>('DB_SCHEMA') ?? 'public',
        entities: [
          DeviceTokenEntity,
          UserNotificationEntity,
          ScheduledReminder,
          NotificationLog,
          UserNotification,
        ],
        synchronize: false,
      }),
    }),
  ],
})
export class DatabaseModule {}
