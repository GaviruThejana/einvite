import { BadRequestException, Body, Controller, Get, Header, HttpException, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PrismaService } from './prisma.service';
import { JwtAuthGuard } from './auth';
import { EventsService } from './events';

export class RsvpDetailsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(19) @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(120, { each: true })
  @Transform(({ value }) => Array.isArray(value) ? value.map((item) => typeof item === 'string' ? item.trim() : item) : value)
  partyMembers?: string[];

  @IsOptional() @IsString() @MaxLength(200) @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  mealPreference?: string;

  @IsOptional() @IsString() @MaxLength(200) @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  sessionSelections?: string;

  @IsOptional() @IsString() @MaxLength(200) @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  seatingRequest?: string;

  @IsOptional() @IsString() @MaxLength(500) @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  arrivalNotes?: string;

  @IsOptional() @IsString() @MaxLength(500) @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  accommodationNotes?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(20)
  adultCount?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(20)
  childCount?: number;
}

export class RsvpDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  guestName!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsIn(['ATTENDING', 'DECLINED', 'MAYBE'])
  status!: 'ATTENDING' | 'DECLINED' | 'MAYBE';

  @IsInt()
  @Min(1)
  @Max(20)
  guestCount!: number;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  dietary?: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => RsvpDetailsDto)
  details?: RsvpDetailsDto;
}

export class RsvpPageQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize = 25;
}

@Controller('rsvp')
export class RsvpController {
  private readonly requests = new Map<string, number[]>();
  constructor(private readonly db: PrismaService, private readonly events: EventsService) {}

  @Post(':slug')
  async submit(@Param('slug') slug: string, @Body() dto: RsvpDto, @Req() request: any) {
    if (dto.phone && (!/^[+]?([0-9().\s-]){7,32}$/.test(dto.phone) || dto.phone.replace(/\D/g, '').length < 7)) {
      throw new BadRequestException('Enter a valid phone number.');
    }
    if (dto.status === 'DECLINED' && (dto.dietary || dto.details)) {
      throw new BadRequestException('Dietary and guest details are only accepted for Attending or Maybe responses.');
    }
    const detailsInput = dto.details;
    if (detailsInput?.partyMembers && detailsInput.partyMembers.length > Math.max(0, dto.guestCount - 1)) {
      throw new BadRequestException('Additional guest names cannot exceed the guest count, which includes your own name.');
    }
    const hasAdults = detailsInput?.adultCount !== undefined;
    const hasChildren = detailsInput?.childCount !== undefined;
    if (hasAdults !== hasChildren || (hasAdults && hasChildren && detailsInput!.adultCount! + detailsInput!.childCount! !== dto.guestCount)) {
      throw new BadRequestException('Adult and child counts must both be provided and add up to the guest count.');
    }
    const cleanDetails = detailsInput && Object.fromEntries(Object.entries(detailsInput).filter(([, value]) => value !== undefined && !(typeof value === 'string' && !value.trim())));
    const details = cleanDetails && Object.keys(cleanDetails).length ? cleanDetails : undefined;
    if (dto.status === 'DECLINED') dto.dietary = undefined;
    const event = await this.events.bySlug(slug);
    this.assertRateLimit(`${event.id}:${request.ip || request.socket?.remoteAddress || 'unknown'}`);
    const recentDuplicate = await this.db.rsvp.findFirst({
      where: {
        eventId: event.id,
        guestName: { equals: dto.guestName, mode: 'insensitive' },
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        status: dto.status,
        guestCount: dto.guestCount,
        dietary: dto.dietary ?? null,
        message: dto.message ?? null,
        createdAt: { gte: new Date(Date.now() - 60_000) },
        details: details ? { equals: details as unknown as Prisma.InputJsonValue } : { equals: Prisma.DbNull },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (recentDuplicate) return recentDuplicate;
    return this.db.rsvp.create({
      data: {
        eventId: event.id,
        guestName: dto.guestName,
        email: dto.email,
        phone: dto.phone,
        status: dto.status,
        guestCount: dto.guestCount,
        dietary: dto.dietary,
        message: dto.message,
        details: details ? details as unknown as Prisma.InputJsonValue : undefined,
      },
    });
  }

  private assertRateLimit(key: string) {
    const now = Date.now();
    const active = (this.requests.get(key) || []).filter((time) => now - time < 10 * 60_000);
    if (active.length >= 10) throw new HttpException('Too many RSVP attempts. Please wait a few minutes and try again.', HttpStatus.TOO_MANY_REQUESTS);
    active.push(now);
    this.requests.set(key, active);
    if (this.requests.size > 2000) {
      for (const [entry, times] of this.requests) {
        if (!times.some((time) => now - time < 10 * 60_000)) this.requests.delete(entry);
        if (this.requests.size <= 1500) break;
      }
    }
  }

  /** Public guestbook projection; contact and dietary fields are never exposed here. */
  @Get('public/:slug')
  async publicBlessings(@Param('slug') slug: string) {
    const event = await this.events.bySlug(slug);
    const saved = await this.db.rsvp.findMany({
      where: { eventId: event.id, message: { not: '' } },
      select: { guestName: true, guestCount: true, status: true, message: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { rows: saved.filter((row) => Boolean(row.message?.trim())) };
  }

  @Get('event/:id')
  @UseGuards(JwtAuthGuard)
  async stats(@Param('id') id: string, @Req() req: any) {
    await this.events.owned(id, req.user);
    const rows = await this.db.rsvp.findMany({ where: { eventId: id }, orderBy: { createdAt: 'desc' } });
    const count = (status: string) => rows.filter((row) => row.status === status).length;
    return {
      total: rows.length,
      attending: count('ATTENDING'),
      declined: count('DECLINED'),
      maybe: count('MAYBE'),
      headcount: rows.filter((row) => row.status === 'ATTENDING').reduce((sum, row) => sum + row.guestCount, 0),
      rows,
    };
  }

  @Get('event/:id/page')
  @UseGuards(JwtAuthGuard)
  async page(@Param('id') id: string, @Query() query: RsvpPageQuery, @Req() req: any) {
    await this.events.owned(id, req.user);
    const page = query.page || 1;
    const pageSize = query.pageSize || 25;
    const where = { eventId: id };
    const [rows, total, grouped, headcount] = await Promise.all([
      this.db.rsvp.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.db.rsvp.count({ where }),
      this.db.rsvp.groupBy({ by: ['status'], where, _count: { _all: true } }),
      this.db.rsvp.aggregate({ where: { ...where, status: 'ATTENDING' }, _sum: { guestCount: true } }),
    ]);
    const counts = { ATTENDING: 0, MAYBE: 0, DECLINED: 0 };
    for (const item of grouped) counts[item.status] = item._count._all;
    return {
      page, pageSize, total, totalPages: Math.ceil(total / pageSize), rows,
      attending: counts.ATTENDING, maybe: counts.MAYBE, declined: counts.DECLINED,
      headcount: headcount._sum.guestCount || 0,
    };
  }

  @Get('event/:id/csv')
  @UseGuards(JwtAuthGuard)
  @Header('Content-Type', 'text/csv')
  async csv(@Param('id') id: string, @Req() req: any) {
    await this.events.owned(id, req.user);
    const rows = await this.db.rsvp.findMany({ where: { eventId: id }, orderBy: { createdAt: 'desc' } });
    const quote = (value: unknown) => {
      const text = String(value ?? '').replace(/^[\t\r ]+/, '');
      const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    return [
      'name,email,phone,status,guests,dietary,message,details,createdAt,updatedAt',
      ...rows.map((row) => [row.guestName, row.email, row.phone, row.status, row.guestCount, row.dietary, row.message, row.details ? JSON.stringify(row.details) : '', row.createdAt.toISOString(), row.updatedAt.toISOString()].map(quote).join(',')),
    ].join('\n');
  }
}
