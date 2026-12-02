import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { HttpModule } from '@nestjs/axios';
import { InternalKeyGuard } from '@app/shared/guards/internal-key.guard';
import { InternalAuthController } from '../../internal/internal-auth.controller';
import { AuthController } from './controllers/auth.controller';
import { AuthService } from './services/auth.service';
import { UserRepository } from './repositories/user.repository';
import { User } from './entities/user.entity';
import { RefreshToken } from './entities/refresh-token.entity';

// Configuración de JWT para expiración del token en 15 min y throttling en auth
@Module({
  imports: [
    HttpModule,
    TypeOrmModule.forFeature([User, RefreshToken]),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 20,
      },
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET');
        if (!secret) {
          throw new Error('JWT_SECRET es obligatorio para inicializar auth-service.');
        }
        return {
          secret,
          signOptions: {
            expiresIn: configService.get<string>('jwtAccessExpiresIn') || '15m',
          },
        };
      },
    }),
  ],
  controllers: [AuthController, InternalAuthController],
  providers: [AuthService, UserRepository, InternalKeyGuard],
  exports: [AuthService, UserRepository],
})
export class AuthModule {}