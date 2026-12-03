import { Body, Controller, Get, Header, HttpException, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PrismaService } from './prisma.service';
import { JwtAuthGuard } from './auth';
import { EventsService } from './events';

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
  @MaxLength(40)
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
      },
      orderBy: { createdAt: 'desc' },
    });
    if (recentDuplicate) return recentDuplicate;
    return this.db.rsvp.create({ data: { ...dto, eventId: event.id } });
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
      'name,email,phone,status,guests,dietary,message',
      ...rows.map((row) => [row.guestName, row.email, row.phone, row.status, row.guestCount, row.dietary, row.message].map(quote).join(',')),
    ].join('\n');
  }
}
