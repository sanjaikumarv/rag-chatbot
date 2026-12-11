import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import { chatAskSchema, type ChatAskDto } from './chat.dto.js';
import { RagPipelineService } from './rag-pipeline.service.js';

@Controller('chat')
export class ChatController {
  constructor(private readonly ragPipeline: RagPipelineService) {}

  @Post('stream')
  async stream(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(chatAskSchema)) dto: ChatAskDto,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    req.on('close', () => abortController.abort());

    try {
      for await (const event of this.ragPipeline.streamAnswer(user, dto, abortController.signal)) {
        if (abortController.signal.aborted) break;
        res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      }
    } catch (error) {
      if (!abortController.signal.aborted) {
        const message = error instanceof Error ? error.message : 'Streaming failed';
        res.write(`event: error\ndata: ${JSON.stringify({ message })}\n\n`);
      }
    } finally {
      res.end();
    }
  }

  @Post('ask')
  async ask(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(chatAskSchema)) dto: ChatAskDto,
  ) {
    let answer = '';
    let meta: Record<string, unknown> = {};
    let done: Record<string, unknown> = {};

    for await (const event of this.ragPipeline.streamAnswer(user, dto)) {
      if (event.type === 'meta') meta = event;
      if (event.type === 'delta') answer += event.delta;
      if (event.type === 'done') done = event;
    }

    return {
      ...meta,
      answer,
      ...done,
    };
  }
}
