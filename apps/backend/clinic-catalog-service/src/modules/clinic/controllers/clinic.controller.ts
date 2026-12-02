import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ClinicService } from '../services/clinic.service';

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
  getContact() {
    return this.clinicService.getContact();
  }
}
