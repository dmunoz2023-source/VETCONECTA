import { ForbiddenException } from '@nestjs/common';
import { UpdatePetDto } from './dto/update-pet.dto';
import { assertCanChangeActive, petVisibilityFor } from './pet-access.policy';

describe('pet-access.policy - mascotas dadas de baja', () => {
  describe('petVisibilityFor (GET /v1/pets/:id y GET /v1/clients/:id?includeInactive)', () => {
    it('el admin ve las inactivas cuando las pide', () => {
      expect(petVisibilityFor('admin')).toEqual({ includeInactive: true });
      expect(petVisibilityFor('admin', true)).toEqual({ includeInactive: true });
    });

    it('el admin sin includeInactive ve solo las activas', () => {
      expect(petVisibilityFor('admin', false)).toEqual({ includeInactive: false });
    });

    it.each(['vet', 'reception', 'owner'] as const)('%s nunca ve las inactivas', (role) => {
      expect(petVisibilityFor(role, true)).toEqual({ includeInactive: false });
    });
  });

  describe('assertCanChangeActive (PATCH /v1/pets/:id)', () => {
    const reactivate = { active: true } as UpdatePetDto;

    it('el admin puede reactivar o dar de baja', () => {
      expect(() => assertCanChangeActive('admin', reactivate)).not.toThrow();
      expect(() => assertCanChangeActive('admin', { active: false } as UpdatePetDto)).not.toThrow();
    });

    it.each(['vet', 'reception'] as const)('%s recibe 403 al cambiar active', (role) => {
      expect(() => assertCanChangeActive(role, reactivate)).toThrow(ForbiddenException);
    });

    it.each(['vet', 'reception'] as const)('%s puede editar otros datos', (role) => {
      expect(() => assertCanChangeActive(role, { name: 'Toby' } as UpdatePetDto)).not.toThrow();
    });
  });
});
