import { Controller, Get, Inject, Optional } from '@nestjs/common';
import { DB_CONNECTION } from '../core/database.module';
import { ApiTags } from '@nestjs/swagger';
import type { Connection } from 'mongoose';

@ApiTags('health')
@Controller('health')
export class HealthController {
  // Connexion optionnelle : l'API reste testable sans MongoDB.
  constructor(@Optional() @Inject(DB_CONNECTION) private readonly mongo?: Connection) {}

  @Get()
  check() {
    let db: 'up' | 'down' | 'disabled' = 'disabled';
    if (this.mongo) db = this.mongo.readyState === 1 ? 'up' : 'down';
    return {
      status: db === 'down' ? 'degraded' : 'ok',
      db,
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}
