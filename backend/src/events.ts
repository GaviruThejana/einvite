import { BadRequestException, Body, Controller, ForbiddenException, Get, Injectable, NotFoundException, Param, Patch, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express'; import { IsBoolean, IsDateString, IsEmail, IsObject, IsOptional, IsString, MinLength } from 'class-validator';
import { randomBytes } from 'crypto'; import * as bcrypt from 'bcryptjs'; import * as fs from 'fs'; import { createClient } from '@supabase/supabase-js';
import { PrismaService } from './prisma.service'; import { JwtAuthGuard, Roles, RolesGuard } from './auth';
export class CreateEventDto { @IsString() customerId: string; @IsString() templateId: string; @IsString() title: string; @IsDateString() date: string; @IsString() venue: string; @IsOptional() @IsObject() data?: any; }
export class UpdateEventDto { @IsOptional() @IsString() title?: string; @IsOptional() @IsDateString() date?: string; @IsOptional() @IsString() venue?: string; @IsOptional() @IsObject() data?: any; @IsOptional() @IsBoolean() published?: boolean; }
export class CreateUserDto { @IsEmail() email: string; @IsString() name: string; @MinLength(8) password: string; }
@Injectable() export class EventsService {
  constructor(private db: PrismaService) {}
  async create(d: CreateEventDto) {
    const customer = await this.db.user.findUnique({ where: { id: d.customerId }, select: { role: true } });
    if (customer?.role !== 'CUSTOMER') throw new NotFoundException('Customer not found');
    const slug = d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + randomBytes(3).toString('hex');
    return this.db.event.create({ data: { ...d, date: new Date(d.date), slug } });
  }
  list(u: any) { return this.db.event.findMany({ where: u.role === 'ADMIN' ? {} : { customerId: u.id }, include: { template: true, _count: { select: { rsvps: true } } } }); }
  async owned(id: string, u: any) { const e = await this.db.event.findUnique({ where: { id } }); if (!e) throw new NotFoundException(); if (u.role !== 'ADMIN' && e.customerId !== u.id) throw new ForbiddenException(); return e; }
  async update(id: string, d: UpdateEventDto, u: any) {
    await this.owned(id, u);
    if (u.role !== 'ADMIN' && d.published !== undefined) throw new ForbiddenException('Only administrators can change publication status');
    return this.db.event.update({ where: { id }, data: { ...d, date: d.date ? new Date(d.date) : undefined } });
  }
  async bySlug(slug: string) { const e = await this.db.event.findUnique({ where: { slug }, include: { template: true } }); if (!e || !e.published) throw new NotFoundException(); return e; }
}
@Controller('events') export class EventsController {
  constructor(private s: EventsService, private db: PrismaService) {}
  @Get('public/:slug') pub(@Param('slug') slug: string) { return this.s.bySlug(slug); }
  @Get('templates') @UseGuards(JwtAuthGuard) templates() { return this.db.invitationTemplate.findMany(); }
  @Get() @UseGuards(JwtAuthGuard) list(@Req() r) { return this.s.list(r.user); }
  @Post() @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') create(@Body() d: CreateEventDto) { return this.s.create(d); }
  @Patch(':id') @UseGuards(JwtAuthGuard) update(@Param('id') id: string, @Body() d: UpdateEventDto, @Req() r) { return this.s.update(id, d, r.user); }
}
@Controller('users') @UseGuards(JwtAuthGuard, RolesGuard) @Roles('ADMIN') export class UsersController {
  constructor(private db: PrismaService) {}
  @Get() list() { return this.db.user.findMany({ where: { role: 'CUSTOMER' }, select: { id: true, email: true, name: true, active: true } }); }
  @Post() create(@Body() d: CreateUserDto) { return this.db.user.create({ data: { email: d.email, name: d.name, passwordHash: bcrypt.hashSync(d.password, 10) }, select: { id: true, email: true } }); }
  @Patch(':id/toggle') async toggle(@Param('id') id: string) { const u = await this.db.user.findUnique({ where: { id } }); return this.db.user.update({ where: { id }, data: { active: !u.active }, select: { id: true, active: true } }); }
  @Patch(':id/password') pw(@Param('id') id: string, @Body() d: { password: string }) { return this.db.user.update({ where: { id }, data: { passwordHash: bcrypt.hashSync(d.password, 10) }, select: { id: true } }); }
}
@Controller('media') @UseGuards(JwtAuthGuard) export class MediaController {
  @Post('upload') @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_request, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) })) async upload(@UploadedFile() f: Express.Multer.File) {
    if (!f) throw new BadRequestException('Upload an image file (JPEG, PNG, WebP, or GIF) up to 5 MB.');
    const ext = ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' } as Record<string, string>)[f.mimetype];
    const name = randomBytes(16).toString('hex') + ext;
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
      const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY), b = process.env.SUPABASE_BUCKET || 'invites';
      const { error } = await sb.storage.from(b).upload(name, f.buffer, { contentType: f.mimetype, upsert: false }); if (error) throw new BadRequestException('Image upload failed.');
      return { url: sb.storage.from(b).getPublicUrl(name).data.publicUrl };
    }
    fs.mkdirSync('uploads', { recursive: true }); fs.writeFileSync('uploads/' + name, f.buffer); return { url: '/uploads/' + name };
  }
}
