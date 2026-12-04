import { Global, Module } from '@nestjs/common';
import { EMAIL_PROVIDER, MEDIA_STORAGE_PROVIDER, PAYMENT_PROVIDER, SMS_PROVIDER } from './adapters';
import { BrevoEmailProvider } from './brevo';
import { CloudinaryMediaStorage } from './cloudinary';
import {
  FakeEmailProvider,
  FakeMediaStorageProvider,
  FakePaymentProvider,
  FakeSmsProvider,
} from './fakes';

/** « fake » par défaut ; Brevo (e-mail) et Cloudinary (images) sont choisis par variable d'environnement. */
@Global()
@Module({
  providers: [
    { provide: SMS_PROVIDER, useClass: FakeSmsProvider },
    {
      provide: EMAIL_PROVIDER,
      useFactory: () =>
        process.env.EMAIL_PROVIDER === 'brevo' ? new BrevoEmailProvider() : new FakeEmailProvider(),
    },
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
