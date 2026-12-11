import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import type { AppEnv } from '../../config/env.schema.js';
import { CacheMetricsService } from '../caching/cache-metrics.service.js';
import { UsageTrackerService } from './usage-tracker.service.js';

@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly usageTracker: UsageTrackerService,
    private readonly cacheMetrics: CacheMetricsService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Get('overview')
  getOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.usageTracker.getDashboardOverview(user.tenantId, user.userId);
  }

  @Get('cache')
  getCacheMetrics() {
    const enabled = this.configService.get('CACHE_ENABLED', { infer: true });
    return this.cacheMetrics.snapshot(enabled);
  }
}
