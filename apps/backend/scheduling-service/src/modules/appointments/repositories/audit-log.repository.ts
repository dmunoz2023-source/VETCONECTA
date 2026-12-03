import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditLog } from '../entities/audit-log.entity';

export interface AuditEntry {
  actorUserId: string;
  actorRole: string;
  ip?: string | null;
  action: string;
  entityId: string;
  data?: Record<string, unknown>;
}

export interface AuditFilters {
  userId?: string;
  action?: string;
  from?: Date;
  to?: Date;
  page: number;
  limit: number;
}

/**
 * [G2] Registra en scheduling.audit_log. Recibe el EntityManager de la
 * transaccion en curso para que la auditoria se confirme (o se revierta)
 * junto con el cambio que describe.
 */
@Injectable()
export class AuditLogRepository {
  constructor(
    @InjectRepository(AuditLog)
    private readonly repo: Repository<AuditLog>,
  ) {}

  record(entry: AuditEntry, manager: EntityManager = this.repo.manager): Promise<AuditLog> {
    const logs = manager.getRepository(AuditLog);
    return logs.save(
      logs.create({ ...entry, entity: 'appointment', ip: entry.ip ?? null, data: entry.data ?? null }),
    );
  }

  /** [K4] Consulta de solo lectura, de lo más reciente a lo más antiguo. */
  search(filters: AuditFilters): Promise<[AuditLog[], number]> {
    const query = this.repo.createQueryBuilder('log');
    if (filters.userId) query.andWhere('log.actorUserId = :userId', { userId: filters.userId });
    if (filters.action) query.andWhere('log.action = :action', { action: filters.action });
    if (filters.from) query.andWhere('log.createdAt >= :from', { from: filters.from });
    if (filters.to) query.andWhere('log.createdAt <= :to', { to: filters.to });
    return query
      .orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.id', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
  }
}
