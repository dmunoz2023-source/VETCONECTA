import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/**
 * [H1] Mapea user_notifications: el aviso que el dueño ve en el centro de avisos
 * de la app. `isRead` false = no leído; `readAt` guarda la fecha de lectura.
 */
@Entity({ name: 'user_notifications' })
export class UserNotification {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ApiProperty()
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  /** Mascota del aviso */
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Column({ name: 'pet_id', type: 'uuid', nullable: true })
  petId!: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Column({ name: 'reminder_id', type: 'uuid', nullable: true })
  reminderId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'varchar', length: 50, nullable: true })
  type!: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Column({ name: 'ref_id', type: 'uuid', nullable: true })
  refId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'varchar', length: 150, nullable: true })
  title!: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'text', nullable: true })
  body!: string | null;

  /** Estado de lectura (misma columna que usa H2). */
  @ApiProperty()
  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead!: boolean;

  @ApiPropertyOptional({ type: Date, nullable: true })
  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt!: Date | null;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}