import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** [K4] clinical.audit_log, en modo lectura: se escribe desde ClinicalEventRepository. */
@Entity({ name: 'audit_log', schema: 'clinical' })
export class ClinicalAuditLogEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId!: string | null;

  @Column({ name: 'actor_role', type: 'varchar', length: 20, nullable: true })
  actorRole!: string | null;

  @Column({ name: 'action', type: 'varchar', length: 100, nullable: true })
  action!: string | null;

  @Column({ name: 'entity', type: 'varchar', length: 50, nullable: true })
  entity!: string | null;

  @Column({ name: 'entity_id', type: 'uuid', nullable: true })
  entityId!: string | null;

  @Column({ name: 'ip', type: 'varchar', length: 64, nullable: true })
  ip!: string | null;

  @Column({ name: 'data', type: 'jsonb', nullable: true })
  data!: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
