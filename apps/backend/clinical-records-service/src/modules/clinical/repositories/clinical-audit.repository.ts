import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClinicalAuditLogEntity } from '../entities/clinical-audit-log.entity';

export interface AuditFilters {
  userId?: string;
  action?: string;
  from?: Date;
  to?: Date;
  page: number;
  limit: number;
}

/** [K4] Consulta de solo lectura, de lo más reciente a lo más antiguo. */
@Injectable()
export class ClinicalAuditRepository {
  constructor(
    @InjectRepository(ClinicalAuditLogEntity)
    private readonly repo: Repository<ClinicalAuditLogEntity>,
  ) {}

  search(filters: AuditFilters): Promise<[ClinicalAuditLogEntity[], number]> {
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
