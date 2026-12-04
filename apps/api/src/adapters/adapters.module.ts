import { Global, Module } from '@nestjs/common';
import { EMAIL_PROVIDER, MEDIA_STORAGE_PROVIDER, PAYMENT_PROVIDER, SMS_PROVIDER } from './adapters';
import { CloudinaryMediaStorage } from './cloudinary';
import {
  FakeEmailProvider,
  FakeMediaStorageProvider,
  FakePaymentProvider,
  FakeSmsProvider,
} from './fakes';

/** Seul « fake » existe au lot 1 ; les implémentations réelles s'ajouteront ici, par variable d'environnement. */
@Global()
@Module({
  providers: [
    { provide: SMS_PROVIDER, useClass: FakeSmsProvider },
    { provide: EMAIL_PROVIDER, useClass: FakeEmailProvider },
    { provide: PAYMENT_PROVIDER, useClass: FakePaymentProvider },
    {
      provide: MEDIA_STORAGE_PROVIDER,
      useFactory: () =>
        process.env.MEDIA_PROVIDER === 'cloudinary'
          ? new CloudinaryMediaStorage()
          : new FakeMediaStorageProvider(),
    },
  ],
  exports: [SMS_PROVIDER, EMAIL_PROVIDER, PAYMENT_PROVIDER, MEDIA_STORAGE_PROVIDER],
})
export class AdaptersModule {}
