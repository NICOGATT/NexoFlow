import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

// Infraestructura compartida: global a propósito, como la conexión a la base.
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
