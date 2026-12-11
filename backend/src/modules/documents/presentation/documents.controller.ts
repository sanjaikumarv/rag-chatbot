import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import type { AuthenticatedUser } from '../../../common/types/auth-context.js';
import {
  listDocumentsQuerySchema,
  uploadDocumentBodySchema,
  type ListDocumentsQueryDto,
  type UploadDocumentBodyDto,
} from '../application/dto/documents.dto.js';
import { DocumentLifecycleService } from '../application/services/document-lifecycle.service.js';
import { DocumentsService } from '../application/services/documents.service.js';
import type { UploadedDocumentFile } from '../application/services/file-validator.service.js';

@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly lifecycleService: DocumentLifecycleService,
  ) {}

  @Roles('OWNER', 'ADMIN', 'MEMBER')
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Body(new ZodValidationPipe(uploadDocumentBodySchema)) body: UploadDocumentBodyDto,
  ) {
    return this.documentsService.uploadDocument(user, file, body);
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listDocumentsQuerySchema)) query: ListDocumentsQueryDto,
  ) {
    return this.documentsService.listDocuments(user.tenantId, query.page, query.limit);
  }

  @Get(':id')
  details(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.getDocumentDetails(user.tenantId, id);
  }

  @Get(':id/status')
  status(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.getIngestionStatus(user.tenantId, id);
  }

  @Get(':id/history')
  history(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.getIngestionHistory(user.tenantId, id);
  }

  @Roles('OWNER', 'ADMIN', 'MEMBER')
  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycleService.cancelIngestion(user, id);
  }

  @Roles('OWNER', 'ADMIN', 'MEMBER')
  @Post(':id/retry')
  retry(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycleService.retryOrReprocess(user, id, false);
  }

  @Roles('OWNER', 'ADMIN', 'MEMBER')
  @Post(':id/reprocess')
  reprocess(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycleService.retryOrReprocess(user, id, true);
  }

  @Roles('OWNER', 'ADMIN', 'MEMBER')
  @Delete(':id')
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycleService.deleteDocument(user, id);
  }
}
