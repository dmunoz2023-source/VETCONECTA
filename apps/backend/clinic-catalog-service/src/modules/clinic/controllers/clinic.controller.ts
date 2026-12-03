import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ClinicService } from '../services/clinic.service';
import { ApiErrors, UNAUTHORIZED } from '../../../swagger/api-errors';

@ApiTags('catalog')
@Controller('v1/catalog/clinic')
export class ClinicController {
  constructor(private readonly clinicService: ClinicService) {}

  @Get('contact')
  @ApiOperation({ summary: 'Teléfono y WhatsApp oficiales de la clínica (BR-11)' })
  @ApiOkResponse({
    schema: {
      example: {
        phone: '+56452000000',
        emergencyPhone: '+56912345678',
        whatsapp: '+56912345678',
      },
    },
  })
  @ApiErrors({ 401: UNAUTHORIZED, 404: 'NOT_FOUND: la clínica no está configurada.' })
  getContact() {
    return this.clinicService.getContact();
  }
}
