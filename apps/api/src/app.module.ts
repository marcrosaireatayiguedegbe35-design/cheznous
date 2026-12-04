import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AdaptersModule } from './adapters/adapters.module';
import { AuthGuard, AuthService } from './core/auth';
import { DatabaseModule } from './core/database.module';
import type { Env } from './core/env';
import { HealthController } from './health/health.controller';
import {
  AuthController,
  MeController,
  OrganizationsController,
} from './modules/account.controller';
import { AdminController } from './modules/admin.controller';
import { BillingController } from './modules/billing.controller';
import { BillingService } from './modules/billing.service';
import { CatalogController } from './modules/catalog.controller';
import { EngagementController, LeadsController } from './modules/engagement.controller';
import { AvailabilityController, JobsService } from './modules/jobs.service';
import { ListingsController } from './modules/listings.controller';
import { ListingsService } from './modules/listings.service';
import { MediaController } from './modules/media.controller';
import { StayController } from './modules/stay.controller';
import { StayService } from './modules/stay.service';
import { ShareController } from './modules/share.controller';
import { TrustController } from './modules/trust.controller';
import { TrustService } from './modules/trust.service';

@Module({})
export class AppModule {
  static register(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        AdaptersModule,
        ...(env.MONGODB_URI ? [DatabaseModule.forUri(env.MONGODB_URI)] : []),
      ],
      controllers: [
        HealthController,
        AuthController,
        MeController,
        OrganizationsController,
        CatalogController,
        MediaController,
        ListingsController,
        AvailabilityController,
        LeadsController,
        EngagementController,
        TrustController,
        ShareController,
        StayController,
        BillingController,
        AdminController,
      ],
      providers: [
        { provide: APP_GUARD, useClass: AuthGuard },
        AuthService,
        ListingsService,
        TrustService,
        BillingService,
        JobsService,
        StayService,
      ],
    };
  }
}
