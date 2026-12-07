import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Category, Prisma } from '@prisma/client';
import { IsBoolean, IsDateString, IsEmail, IsEnum, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import { join } from 'path';
import { createClient } from '@supabase/supabase-js';
import { memoryStorage } from 'multer';
import { PrismaService } from './prisma.service';
import { JwtAuthGuard, Roles, RolesGuard } from './auth';

export class CreateEventDto {
  @IsOptional() @IsString() customerId?: string;
  @IsString() @MinLength(1) @MaxLength(120) title!: string;
  @IsDateString() date!: string;
  @IsString() @MinLength(1) @MaxLength(200) venue!: string;
  @IsString() templateId!: string;
  @IsOptional() @IsObject() data?: Prisma.InputJsonValue;
}

export class UpdateEventDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) title?: string;
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) venue?: string;
  @IsOptional() @IsObject() data?: Prisma.InputJsonValue;
  @IsOptional() @IsBoolean() published?: boolean;
}

export class CreateTemplateDto {
  @IsString() @MinLength(1) @MaxLength(100) name!: string;
  @IsEnum(Category) category!: Category;
  @IsString() @MinLength(1) @MaxLength(100) renderer!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(1_500_000) previewImage?: string;
  @IsOptional() @IsObject() config?: Prisma.InputJsonValue;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class UpdateTemplateDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) name?: string;
  @IsOptional() @IsEnum(Category) category?: Category;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) renderer?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(1_500_000) previewImage?: string;
  @IsOptional() @IsObject() config?: Prisma.InputJsonValue;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreateUserDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
}

export class ResetUserPasswordDto {
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
}

@Injectable()
export class EventsService {
  constructor(private readonly db: PrismaService) {}

  async create(dto: CreateEventDto, user: { id: string; role: string }) {
    const customerId = user.role === 'ADMIN' ? dto.customerId : user.id;
    if (!customerId) throw new BadRequestException('Choose a customer for this event.');
    const [customer, template] = await Promise.all([
      this.db.user.findUnique({ where: { id: customerId }, select: { role: true, active: true } }),
      this.db.invitationTemplate.findUnique({ where: { id: dto.templateId }, select: { id: true, active: true } }),
    ]);
    if (!customer || customer.role !== 'CUSTOMER' || !customer.active) throw new NotFoundException('Customer not found or inactive.');
    if (!template || !template.active) throw new NotFoundException('Invitation template not found or inactive.');

    const base = dto.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const slug = `${base}-${randomBytes(8).toString('hex')}`;
      try {
        return await this.db.event.create({
          data: {
            slug,
            title: dto.title.trim(),
            date: new Date(dto.date),
            venue: dto.venue.trim(),
            data: (dto.data ?? {}) as Prisma.InputJsonValue,
            customerId,
            templateId: dto.templateId,
          },
          include: { template: true },
        });
      } catch (error) {
        if ((error as { code?: string })?.code !== 'P2002' || attempt === 4) throw error;
      }
    }
    throw new ConflictException('Could not generate a unique invitation link. Please try again.');
  }

  list(user: { id: string; role: string }) {
    return this.db.event.findMany({
      where: user.role === 'ADMIN' ? {} : { customerId: user.id },
      include: { template: true, _count: { select: { rsvps: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async owned(id: string, user: { id: string; role: string }) {
    const event = await this.db.event.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Event not found.');
    if (user.role !== 'ADMIN' && event.customerId !== user.id) throw new ForbiddenException();
    return event;
  }

  async update(id: string, dto: UpdateEventDto, user: { id: string; role: string }) {
    await this.owned(id, user);
    return this.db.event.update({
      where: { id },
      data: { ...dto, data: dto.data as Prisma.InputJsonValue | undefined, date: dto.date ? new Date(dto.date) : undefined },
      include: { template: true },
    });
  }

  async delete(id: string) {
    const event = await this.db.event.findUnique({ where: { id }, select: { id: true } });
    if (!event) throw new NotFoundException('Event not found.');
    await this.db.$transaction(async (transaction) => {
      await transaction.rsvp.deleteMany({ where: { eventId: id } });
      await transaction.event.delete({ where: { id } });
    });
    return { success: true, id };
  }

  async bySlug(slug: string) {
    const event = await this.db.event.findUnique({ where: { slug }, include: { template: true } });
    if (!event || !event.published) throw new NotFoundException('Published invitation not found.');
    return event;
  }

  async templates(user?: { id: string; role: string }) {
    return this.db.invitationTemplate.findMany({
      where: !user ? { active: true } : user.role === 'ADMIN' ? {} : { OR: [{ active: true }, { events: { some: { customerId: user.id } } }] },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  createTemplate(dto: CreateTemplateDto) {
    return this.db.invitationTemplate.create({ data: { ...dto, config: dto.config as Prisma.InputJsonValue | undefined, active: dto.active ?? true } });
  }

  async updateTemplate(id: string, dto: UpdateTemplateDto) {
    if (!await this.db.invitationTemplate.findUnique({ where: { id }, select: { id: true } })) throw new NotFoundException('Template not found.');
    return this.db.invitationTemplate.update({ where: { id }, data: { ...dto, config: dto.config as Prisma.InputJsonValue | undefined } });
  }

  async deleteTemplate(id: string) {
    const template = await this.db.invitationTemplate.findUnique({ where: { id }, include: { _count: { select: { events: true } } } });
    if (!template) throw new NotFoundException('Template not found.');
    if (template._count.events > 0) throw new ConflictException('This template is assigned to events. Disable it instead of deleting it.');
    await this.db.invitationTemplate.delete({ where: { id } });
    return { success: true };
  }
}

@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get('public/:slug')
  publicInvitation(@Param('slug') slug: string) { return this.events.bySlug(slug); }

  @Get('categories')
  categories() { return Object.values(Category); }

  @Get('templates')
  templates(@Req() request: any) { return this.events.templates(request.user); }

  @Post('templates')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  createTemplate(@Body() dto: CreateTemplateDto) { return this.events.createTemplate(dto); }

  @Patch('templates/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  updateTemplate(@Param('id') id: string, @Body() dto: UpdateTemplateDto) { return this.events.updateTemplate(id, dto); }

  @Delete('templates/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  deleteTemplate(@Param('id') id: string) { return this.events.deleteTemplate(id); }

  @Get()
  @UseGuards(JwtAuthGuard)
  list(@Req() request: any) { return this.events.list(request.user); }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: CreateEventDto, @Req() request: any) { return this.events.create(dto, request.user); }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(@Param('id') id: string, @Body() dto: UpdateEventDto, @Req() request: any) { return this.events.update(id, dto, request.user); }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  delete(@Param('id') id: string) { return this.events.delete(id); }
}

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class UsersController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  list() { return this.db.user.findMany({ where: { role: 'CUSTOMER' }, select: { id: true, email: true, name: true, active: true } }); }

  @Post()
  async create(@Body() dto: CreateUserDto) {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    return this.db.user.create({ data: { email: dto.email, name: dto.name.trim(), passwordHash }, select: { id: true, email: true } });
  }

  @Patch(':id/toggle')
  async toggle(@Param('id') id: string) {
    const user = await this.db.user.findUnique({ where: { id } });
    if (!user || user.role !== 'CUSTOMER') throw new NotFoundException('Customer not found.');
    return this.db.user.update({ where: { id }, data: { active: !user.active }, select: { id: true, active: true } });
  }

  @Patch(':id/password')
  async resetPassword(@Param('id') id: string, @Body() dto: ResetUserPasswordDto) {
    const user = await this.db.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!user || user.role !== 'CUSTOMER') throw new NotFoundException('Customer not found.');
    const passwordHash = await bcrypt.hash(dto.password, 10);
    await this.db.user.update({ where: { id }, data: { passwordHash } });
    return { id: user.id };
  }
}

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif',
};
const AUDIO_TYPES: Record<string, string> = {
  'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/aac': '.aac', 'audio/ogg': '.ogg',
  'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/webm': '.webm',
};
const hasSupabaseStorage = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);
const IMAGE_UPLOAD_LIMIT = hasSupabaseStorage ? 5 * 1024 * 1024 : 1 * 1024 * 1024;

@Controller('media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  private readonly supabase = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
    : null;
  private readonly bucket = process.env.SUPABASE_BUCKET || 'invites';

  private async store(file: Express.Multer.File, ext: string) {
    const name = `${randomBytes(16).toString('hex')}${ext}`;
    if (this.supabase) {
      const { error } = await this.supabase.storage.from(this.bucket).upload(name, file.buffer, { contentType: file.mimetype, upsert: false });
      if (error) throw new BadRequestException('Media upload failed. Check the configured Supabase bucket.');
      return { url: this.supabase.storage.from(this.bucket).getPublicUrl(name).data.publicUrl };
    }
    if (process.env.VERCEL && IMAGE_TYPES[file.mimetype]) {
      return { url: `data:${file.mimetype};base64,${file.buffer.toString('base64')}` };
    }
    if (process.env.VERCEL) throw new BadRequestException('Audio storage is not configured. Configure Supabase Storage before uploading audio on Vercel.');
    const directory = join(process.cwd(), 'uploads');
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(join(directory, name), file.buffer);
    return { url: `/uploads/${name}` };
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: IMAGE_UPLOAD_LIMIT },
    fileFilter: (_request, file, callback) => callback(null, Boolean(IMAGE_TYPES[file.mimetype])),
  }))
  async uploadImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException(`Upload a JPEG, PNG, WebP, or GIF image up to ${IMAGE_UPLOAD_LIMIT / 1024 / 1024} MB.`);
    return this.store(file, IMAGE_TYPES[file.mimetype]);
  }

  @Post('audio')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter: (_request, file, callback) => callback(null, Boolean(AUDIO_TYPES[file.mimetype])),
  }))
  async uploadAudio(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Upload an MP3, M4A, AAC, OGG, WAV, or WebM audio file up to 15 MB.');
    return this.store(file, AUDIO_TYPES[file.mimetype]);
  }
}
