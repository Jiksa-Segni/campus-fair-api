import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { MailModule } from '../mail/mail.module';
import { UsersModule } from '../users/users.module';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { EventPolicy } from './policies/event-policy';
import { createPosterMulterOptions } from './poster-upload.config';

@Module({
  imports: [
    MailModule,
    UsersModule,
    // Multer options for FileInterceptor('file') on the poster upload route.
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createPosterMulterOptions(config),
    }),
  ],
  controllers: [EventsController],
  providers: [EventsService, EventPolicy],
  exports: [EventsService, EventPolicy],
})
export class EventsModule {}
