import { Transform } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * [M2] Paginación opcional del carnet. Sin `page` ni `limit` se devuelve el carnet completo (contrato
 * original con la app móvil); con cualquiera de los dos se pagina y el total va en `X-Total-Count`.
 */
export class GetCarnetQueryDto {
  @ApiPropertyOptional({ description: 'Número de página. Si se omite junto con `limit`, no se pagina.', minimum: 1 })
  @IsOptional()
  @Transform(({ value }) => Number.parseInt(value, 10))
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    description: 'Eventos por página (máximo 50, por defecto 10 si solo se envía `page`).',
    minimum: 1,
    maximum: 50,
  })
  @IsOptional()
  @Transform(({ value }) => Number.parseInt(value, 10))
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
