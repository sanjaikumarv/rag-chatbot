import { Global, Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller.js';
import { UsageTrackerService } from './usage-tracker.service.js';

@Global()
@Module({
  controllers: [AnalyticsController],
  providers: [UsageTrackerService],
  exports: [UsageTrackerService],
})
export class AnalyticsModule {}
