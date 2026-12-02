import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Client } from '../modules/clients/entities/client.entity';
import { PetEntity } from '../modules/pets/entities/pet.entity';

/**
 * [A3] Conexión TypeORM aislada a la base clients_pets_db y su esquema public.
 *
 * Reglas de diseño (ver apps/backend/README.md):
 * - synchronize:false — el esquema real solo cambia vía infra/db/*.sql,
 *   nunca de forma automática por TypeORM.
 * - `schema` fija en la conexión: este servicio únicamente puede leer/
 *   escribir en public dentro de clients_pets_db, nunca en otras bases.
 * - No hay relaciones ni JOIN hacia esquemas ajenos. Cualquier referencia
 *   externa (por ejemplo el user_id de auth.users) se guarda como UUID
 *   plano y se valida vía HTTP contra rutas /internal del servicio dueño,
 *   no contra la base de datos directamente.
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('database.host'),
        port: config.get<number>('database.port'),
        username: config.get<string>('database.username'),
        password: config.get<string>('database.password'),
        database: config.get<string>('database.name'),
        schema: config.get<string>('dbSchema'),
        entities: [Client, PetEntity],
        synchronize: false,
        autoLoadEntities: false,
      }),
    }),
  ],
})
export class DatabaseModule {}