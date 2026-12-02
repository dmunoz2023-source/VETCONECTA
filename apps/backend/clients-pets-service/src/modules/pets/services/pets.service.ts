import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClientsRepository } from '../../clients/repositories/clients.repository';
import { CreatePetDto } from '../dto/create-pet.dto';
import { UpdatePetDto } from '../dto/update-pet.dto';
import { PetEntity } from '../entities/pet.entity';
import { calculateAge } from '../age-calculator.util';

/**
 * Visibilidad de las mascotas dadas de baja (baja lógica, `active = false`).
 * Por defecto solo se ven las activas; `includeInactive` lo decide el controller según el rol.
 */
export interface PetVisibility {
  includeInactive?: boolean;
}

@Injectable()
export class PetsService {
  constructor(
    @InjectRepository(PetEntity)
    private readonly petRepository: Repository<PetEntity>,
    @Inject(forwardRef(() => ClientsRepository))
    private readonly clientsRepository: ClientsRepository,
  ) {}

  async create(createPetDto: CreatePetDto) {
    const client = await this.clientsRepository.findById(createPetDto.clientId);
    if (!client) {
      throw new NotFoundException(
        `El cliente con ID ${createPetDto.clientId} no existe`,
      );
    }
    this.validateBirthDate(createPetDto.birthDate);
    const pet = this.petRepository.create(createPetDto);
    const savedPet = await this.petRepository.save(pet);
    return this.mapPetWithAge(savedPet);
  }

  /**
   * Actualización parcial. Una mascota dada de baja responde 404 (igual que en
   * GET /v1/pets/:id), salvo con `includeInactive`: solo el admin puede editarla
   * o reactivarla con PATCH { active: true }.
   */
  async update(
    id: string,
    updatePetDto: UpdatePetDto,
    { includeInactive = false }: PetVisibility = {},
  ) {
    const pet = await this.petRepository.findOne({
      where: { id, ...this.activeFilter(includeInactive) },
    });
    if (!pet) {
      throw new NotFoundException(`Mascota con ID ${id} no encontrada`);
    }
    if (updatePetDto.clientId) {
      const client = await this.clientsRepository.findById(updatePetDto.clientId);
      if (!client) {
        throw new NotFoundException(
          `El cliente con ID ${updatePetDto.clientId} no existe`,
        );
      }
    }
    if (updatePetDto.birthDate) {
      this.validateBirthDate(updatePetDto.birthDate);
    }
    Object.assign(pet, updatePetDto);
    const updatedPet = await this.petRepository.save(pet);
    return this.mapPetWithAge(updatedPet);
  }

  /** Mascotas de un cliente; las dadas de baja solo con `includeInactive`. */
  async findByClientId(clientId: string, { includeInactive = false }: PetVisibility = {}) {
    const pets = await this.petRepository.find({
      where: { clientId, ...this.activeFilter(includeInactive) },
      order: { name: 'ASC' },
    });
    return pets.map((pet) => this.mapPetWithAge(pet));
  }

  async findByPetId(clientId: string, petId: string) {
    const pet = await this.petRepository.findOne({
      where: { id: petId, active: true },
    });
    if (!pet) {
      throw new NotFoundException(
        `Mascota con ID ${petId} no encontrada para el cliente indicado`,
      );
    }
    if (pet.clientId !== clientId) {
      throw new ForbiddenException(
        'No tienes permiso para acceder a una mascota de otro cliente (BR-8).',
      );
    }
    return this.mapPetWithAge(pet);
  }

  /**
   * Ficha de una mascota. Una mascota dada de baja responde 404, salvo con
   * `includeInactive`: así se puede consultar y reactivar (PATCH { active: true }).
   */
  async findById(id: string, { includeInactive = false }: PetVisibility = {}) {
    const pet = await this.petRepository.findOne({
      where: { id, ...this.activeFilter(includeInactive) },
    });
    if (!pet) {
      throw new NotFoundException(`Mascota con ID ${id} no encontrada`);
    }
    return this.mapPetWithAge(pet);
  }

  async findInternalById(id: string) {
    const pet = await this.petRepository.findOne({
      where: { id },
    });
    if (!pet) {
      throw new NotFoundException(`Mascota con ID ${id} no encontrada`);
    }
    // [FIX-G2] scheduling necesita el userId del dueño para programar el recordatorio (BR-7).
    const owner = await this.clientsRepository.findById(pet.clientId);
    return {
      id: pet.id,
      clientId: pet.clientId,
      userId: owner?.userId ?? null,
      name: pet.name,
      active: pet.active,
    };
  }

  async softDelete(id: string) {
    const pet = await this.petRepository.findOne({ where: { id } });
    if (!pet) {
      throw new NotFoundException(`Mascota con ID ${id} no encontrada`);
    }
    pet.active = false;
    await this.petRepository.save(pet);
    return { message: `La mascota con ID ${id} ha sido dada de baja lógicamente.` };
  }

  /** Condición `active = true`, salvo que se pidan también las dadas de baja. */
  private activeFilter(includeInactive: boolean) {
    return includeInactive ? {} : { active: true };
  }

  private validateBirthDate(birthDate: string): void {
    if (new Date(birthDate) > new Date()) {
      throw new BadRequestException(
        'La fecha de nacimiento no puede ser una fecha futura',
      );
    }
  }

  private mapPetWithAge(pet: PetEntity) {
    return {
      ...pet,
      age: calculateAge(pet.birthDate),
    };
  }
}