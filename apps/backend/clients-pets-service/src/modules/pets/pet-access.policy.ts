import { ForbiddenException } from '@nestjs/common';
import type { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import type { UpdatePetDto } from './dto/update-pet.dto';
import type { PetVisibility } from './services/pets.service';

type Role = JwtPayload['role'];

/**
 * Reglas de acceso a mascotas dadas de baja (baja lógica, `active = false`).
 * Solo el admin puede verlas y cambiar `active`, igual que DELETE /v1/pets/{id}.
 */
export function canManageInactivePets(role: Role): boolean {
  return role === 'admin';
}

/**
 * Visibilidad para el rol: el admin puede incluir las inactivas si las pide;
 * para el resto el pedido se ignora.
 */
export function petVisibilityFor(role: Role, requested = true): PetVisibility {
  return { includeInactive: requested && canManageInactivePets(role) };
}

/** 403 si un rol que no es admin intenta dar de baja o reactivar con PATCH. */
export function assertCanChangeActive(role: Role, dto: UpdatePetDto): void {
  if (dto.active !== undefined && !canManageInactivePets(role)) {
    throw new ForbiddenException(
      'Solo el administrador puede dar de baja o reactivar una mascota.',
    );
  }
}
