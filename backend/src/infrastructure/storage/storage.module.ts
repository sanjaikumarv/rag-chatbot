import { Global, Module } from '@nestjs/common';
import { STORAGE_PROVIDER_TOKEN } from '../../shared/interfaces/storage.interface.js';
import { StorageProviderFactory } from './storage-provider.factory.js';

@Global()
@Module({
  providers: [
    StorageProviderFactory,
    {
      provide: STORAGE_PROVIDER_TOKEN,
      inject: [StorageProviderFactory],
      useFactory: (factory: StorageProviderFactory) => factory.create(),
    },
  ],
  exports: [STORAGE_PROVIDER_TOKEN, StorageProviderFactory],
})
export class StorageModule {}
