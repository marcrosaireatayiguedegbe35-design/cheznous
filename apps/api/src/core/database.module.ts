import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import mongoose from 'mongoose';

export const DB_CONNECTION = 'DB_CONNECTION';

/** Les modèles utilisent la connexion Mongoose par défaut : on l'ouvre ici (et on attend l'ouverture au démarrage). */
@Global()
@Module({})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(DB_CONNECTION) private readonly conn: mongoose.Connection) {}

  static forUri(uri: string) {
    return {
      module: DatabaseModule,
      providers: [
        {
          provide: DB_CONNECTION,
          useFactory: async () => {
            await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
            await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));
            return mongoose.connection;
          },
        },
      ],
      exports: [DB_CONNECTION],
    };
  }

  async onApplicationShutdown() {
    await this.conn.close();
  }
}
