import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseBoolPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '@app/shared/decorators/current-user.decorator';
import { Roles } from '@app/shared/decorators/roles.decorator';
import { JwtHeadersGuard } from '@app/shared/guards/jwt-headers.guard';
import { RolesGuard } from '@app/shared/guards/roles.guard';
import { JwtPayload } from '@app/shared/types/jwt-payload.interface';
import { ChangeClientPasswordDto } from '../dto/change-client-password.dto';
import { CreateClientDto } from '../dto/create-client.dto';
import { UpdateClientDto } from '../dto/update-client.dto';
import { UpdateClientProfileDto } from '../dto/update-client-profile.dto';
import { petVisibilityFor } from '../../pets/pet-access.policy';
import { ClientsService } from '../services/clients.service';
import { ERROR_RESPONSE_SCHEMA } from '@app/shared/swagger/error-response.schema';
import {
  CLIENT_DETAIL_EXAMPLE,
  CLIENT_EXAMPLE,
  CLIENTS_PAGE_EXAMPLE,
  PET_EXAMPLE,
} from '../../../swagger/examples';

@ApiTags('clients')
@ApiBearerAuth()
@Controller('v1/clients')
@UseGuards(JwtHeadersGuard, RolesGuard)
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  /**
   * GET /v1/clients?q=&page=&limit= (FR-5)
   * Busca clientes activos por RUT, nombre completo o teléfono.
   * Accesible para reception, admin y vet.
   */
  @Get()
  @Roles('reception', 'admin', 'vet')
  @ApiOperation({
    summary: 'Listar o buscar clientes activos',
    description: 'Solo personal clínico (reception, admin, vet). Permite búsqueda por RUT, nombre o teléfono (FR-5).',
  })
  @ApiOkResponse({ description: 'Página de clientes: { data: [...], meta: { total, page, limit, totalPages } }.', schema: { example: CLIENTS_PAGE_EXAMPLE } })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no puede buscar clientes (BR-14).', schema: ERROR_RESPONSE_SCHEMA })
  async getClients(
    @Query('q') search?: string,
    @Query('page') page = 1,
    @Query('limit') limit = 10,
  ) {
    return this.clientsService.findAll(search, Number(page), Number(limit));
  }

  @Post()
  @Roles('reception', 'admin')
  @ApiOperation({
    summary: 'Crear cliente',
    description: 'Solo reception o admin (FR-5, UC-05).',
  })
  @ApiCreatedResponse({ description: 'Cliente creado exitosamente.', schema: { example: CLIENT_EXAMPLE } })
  @ApiConflictResponse({ description: 'El RUT ya se encuentra registrado, o es de un cliente dado de baja.' })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: cuerpo o parámetros inválidos.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no puede crear clientes (BR-14).', schema: ERROR_RESPONSE_SCHEMA })
  async createClient(@Body() createClientDto: CreateClientDto) {
    return this.clientsService.create(createClientDto);
  }

  @Get('me')
  @Roles('owner')
  @ApiOperation({
    summary: 'Obtener el perfil del dueño autenticado',
    description: 'Solo dueño (owner). Devuelve los datos propios del cliente según su token (FR-14, BR-8).',
  })
  @ApiOkResponse({ description: 'Perfil del dueño autenticado.', schema: { example: CLIENT_EXAMPLE } })
  @ApiUnauthorizedResponse({ description: 'Token inválido o ausente.' })
  @ApiForbiddenResponse({ description: 'Rol sin permisos.' })
  async getMyProfile(@CurrentUser() user: JwtPayload) {
    return this.clientsService.getMyProfile(user);
  }

  @Put('me')
  @HttpCode(HttpStatus.OK)
  @Roles('owner')
  @ApiOperation({
    summary: 'Editar datos de contacto propios del dueño',
    description:
      'Solo dueño (FR-14, BR-15). Permite modificar únicamente correo electrónico y teléfono. ' +
      'Cualquier intento de cambiar RUT u otro campo protegido se rechaza con 403.',
  })
  @ApiOkResponse({ description: 'Datos de contacto actualizados correctamente.', schema: { example: { ...CLIENT_EXAMPLE, phone: '+56912345678' } } })
  @ApiBadRequestResponse({ description: 'Formato de correo/teléfono inválido o sin campos para actualizar.' })
  @ApiUnauthorizedResponse({ description: 'Token inválido o ausente.' })
  @ApiForbiddenResponse({ description: 'Intento de modificar RUT o campo protegido (BR-15), o rol no autorizado.' })
  @ApiConflictResponse({ description: 'El correo electrónico ya se encuentra registrado.' })
  async replaceMyProfile(
    @CurrentUser() user: JwtPayload,
    @Body() updateProfileDto: UpdateClientProfileDto,
  ) {
    return this.clientsService.updateMyProfile(user, updateProfileDto);
  }

  @Patch('me')
  @Roles('owner')
  @ApiOperation({
    summary: 'Actualizar parcialmente datos de contacto propios del dueño',
    description: 'Alias compatible de PUT /v1/clients/me (FR-14, BR-15). Solo permite correo y teléfono.',
  })
  @ApiOkResponse({ description: 'Datos de contacto actualizados correctamente.', schema: { example: { ...CLIENT_EXAMPLE, phone: '+56912345678' } } })
  @ApiBadRequestResponse({ description: 'Formato de correo/teléfono inválido o sin campos para actualizar.' })
  @ApiUnauthorizedResponse({ description: 'Token inválido o ausente.' })
  @ApiForbiddenResponse({ description: 'Intento de modificar RUT o campo protegido (BR-15), o rol no autorizado.' })
  @ApiConflictResponse({ description: 'El correo electrónico ya se encuentra registrado.' })
  async updateMyProfile(
    @CurrentUser() user: JwtPayload,
    @Body() updateProfileDto: UpdateClientProfileDto,
  ) {
    return this.clientsService.updateMyProfile(user, updateProfileDto);
  }

  @Put('me/password')
  @HttpCode(HttpStatus.OK)
  @Roles('owner')
  @ApiOperation({
    summary: 'Cambiar la contraseña del dueño autenticado',
    description:
      'Solo dueño (FR-14). Verifica la contraseña actual, guarda la nueva con bcrypt (coste 12) ' +
      'e invalida todos los refresh tokens anteriores.',
  })
  @ApiOkResponse({
    description: 'Contraseña actualizada correctamente.',
    schema: {
      example: {
        message: 'Contraseña actualizada correctamente',
      },
    },
  })
  @ApiBadRequestResponse({ description: 'Contraseña nueva inválida (mínimo 6 caracteres).' })
  @ApiUnauthorizedResponse({ description: 'Token inválido o contraseña actual incorrecta.' })
  @ApiForbiddenResponse({ description: 'Rol sin permisos.' })
  async changeMyPassword(
    @CurrentUser() user: JwtPayload,
    @Body() changePasswordDto: ChangeClientPasswordDto,
  ) {
    return this.clientsService.changeMyPassword(user, changePasswordDto);
  }

  @Get('me/pets')
  @Roles('owner')
  @ApiOperation({
    summary: 'Listar mascotas del dueño autenticado',
    description: 'Solo dueño (FR-2, BR-8, BR-12).',
  })
  @ApiOkResponse({ description: 'Mascotas activas del dueño, con su edad calculada.', schema: { example: [PET_EXAMPLE] } })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no es owner.', schema: ERROR_RESPONSE_SCHEMA })
  async getMyPets(@CurrentUser() user: JwtPayload) {
    return this.clientsService.getMyPets(user);
  }

  /**
   * GET /v1/clients/:id?includeInactive=true (FR-5)
   * Cliente con sus mascotas. Por defecto solo las activas; `includeInactive=true`
   * agrega las dadas de baja y solo se aplica al admin (para poder reactivarlas).
   */
  @Get(':id')
  @Roles('reception', 'admin', 'vet')
  @ApiOperation({
    summary: 'Obtener ficha de cliente por ID',
    description:
      'Solo personal clínico (reception, admin, vet). Por defecto incluye solo las mascotas activas; ' +
      'con includeInactive=true el admin recibe también las dadas de baja (para reactivarlas).',
  })
  @ApiParam({ name: 'id', description: 'UUID del cliente.' })
  @ApiQuery({
    name: 'includeInactive',
    required: false,
    type: Boolean,
    description: 'Incluir mascotas dadas de baja. Solo se aplica al admin; para el resto se ignora.',
  })
  @ApiOkResponse({ description: 'Ficha del cliente con sus mascotas.', schema: { example: CLIENT_DETAIL_EXAMPLE } })
  @ApiNotFoundResponse({ description: 'Cliente no encontrado.' })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no puede consultar clientes.', schema: ERROR_RESPONSE_SCHEMA })
  async getClient(
    @Param('id') clientId: string,
    @CurrentUser() user: JwtPayload,
    @Query('includeInactive', new ParseBoolPipe({ optional: true }))
    includeInactive = false,
  ) {
    return this.clientsService.findById(
      clientId,
      petVisibilityFor(user.role, includeInactive),
    );
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  @Roles('owner')
  @ApiOperation({
    summary: 'Editar datos propios del dueño validando :id contra el token',
    description:
      'Solo dueño (FR-14, BR-15). Valida que :id corresponda al cliente del token (403 si es otro cliente) ' +
      'y permite editar únicamente correo electrónico y teléfono.',
  })
  @ApiParam({ name: 'id', description: 'UUID del cliente dueño del token.' })
  @ApiOkResponse({ description: 'Datos de contacto actualizados correctamente.', schema: { example: { ...CLIENT_EXAMPLE, phone: '+56912345678' } } })
  @ApiBadRequestResponse({ description: 'UUID inválido, formato incorrecto o cuerpo sin campos editables.' })
  @ApiUnauthorizedResponse({ description: 'Token inválido o ausente.' })
  @ApiForbiddenResponse({ description: 'Intento de editar a otro cliente o modificar RUT/campos protegidos (BR-15).' })
  @ApiConflictResponse({ description: 'El correo electrónico ya se encuentra registrado.' })
  async updateOwnClient(
    @Param('id', ParseUUIDPipe) clientId: string,
    @CurrentUser() user: JwtPayload,
    @Body() updateProfileDto: UpdateClientProfileDto,
  ) {
    return this.clientsService.updateOwnClientById(
      clientId,
      user,
      updateProfileDto,
    );
  }

  @Patch(':id')
  @Roles('reception', 'admin')
  @ApiOperation({
    summary: 'Actualizar ficha de cliente (personal administrativo)',
    description: 'Solo reception o admin (FR-5).',
  })
  @ApiParam({ name: 'id', description: 'UUID del cliente.' })
  @ApiOkResponse({ description: 'Cliente actualizado.', schema: { example: { ...CLIENT_EXAMPLE, phone: '+56922223333' } } })
  @ApiNotFoundResponse({ description: 'Cliente no encontrado.' })
  @ApiBadRequestResponse({ description: 'VALIDATION_ERROR: cuerpo o parámetros inválidos.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiUnauthorizedResponse({ description: 'UNAUTHORIZED: falta el token o expiró.', schema: ERROR_RESPONSE_SCHEMA })
  @ApiForbiddenResponse({ description: 'FORBIDDEN: el rol no puede editar clientes.', schema: ERROR_RESPONSE_SCHEMA })
  async updateClient(
    @Param('id') clientId: string,
    @Body() updateClientDto: UpdateClientDto,
  ) {
    return this.clientsService.update(clientId, updateClientDto);
  }

  /** [X5] DELETE /v1/clients/:id: baja lógica, nunca borrado físico. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles('admin')
  @ApiOperation({
    summary: 'Dar de baja un cliente',
    description:
      'Solo admin. Baja lógica (active = false), sin borrar la ficha. Se rechaza si tiene mascotas ' +
      'activas. No modifica citas ni cuenta de usuario. Es idempotente.',
  })
  @ApiParam({ name: 'id', description: 'UUID del cliente.' })
  @ApiNoContentResponse({ description: 'Cliente dado de baja.' })
  @ApiBadRequestResponse({ description: 'UUID inválido.' })
  @ApiUnauthorizedResponse({ description: 'Token inválido o ausente.' })
  @ApiForbiddenResponse({ description: 'Rol sin permisos.' })
  @ApiNotFoundResponse({ description: 'Cliente no encontrado.' })
  @ApiConflictResponse({ description: 'El cliente tiene mascotas activas.' })
  async deleteClient(@Param('id', ParseUUIDPipe) clientId: string): Promise<void> {
    await this.clientsService.deactivate(clientId);
  }
}
