import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserStatus } from '../entities/user.entity';

@Injectable()
export class UserRepository {
  constructor(
    @InjectRepository(User)
    private readonly repo: Repository<User>,
  ) {}

  async findByEmail(email: string): Promise<User | null> {
    return this.repo.findOne({ where: { email } });
  }

  async findById(id: string): Promise<User | null> {
    return this.repo.findOne({ where: { id } });
  }

  async create(userData: Partial<User>): Promise<User> {
    const newUser = this.repo.create(userData);
    return await this.repo.save(newUser);
  }

  /**
   * Baja lógica: marca la cuenta como suspendida sin borrar la fila.
   * Devuelve false si no existe ningún usuario con ese id.
   */
  async suspendById(id: string): Promise<boolean> {
    const result = await this.repo.update({ id }, { status: UserStatus.SUSPENDED });
    return (result.affected ?? 0) > 0;
  }
}