import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator.js';
import { DatabaseService } from '../../infrastructure/database/database.service.js';
import { QdrantService } from '../../infrastructure/qdrant/qdrant.service.js';
import { RedisService } from '../../infrastructure/redis/redis.service.js';

@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly redis: RedisService,
    private readonly qdrant: QdrantService,
  ) {}

  @Public()
  @Get('live')
  liveness() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Public()
  @Get('ready')
  async readiness() {
    const [postgres, redis, qdrant] = await Promise.all([
      this.db.ping(),
      this.redis.ping(),
      this.qdrant.ping(),
    ]);
    const ready = postgres && redis && qdrant;
    return {
      status: ready ? 'ready' : 'degraded',
      checks: { postgres, redis, qdrant },
      timestamp: new Date().toISOString(),
    };
  }
}
