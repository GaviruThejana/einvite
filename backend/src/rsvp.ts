import { Body, Controller, Get, Header, Param, Post, Req, UseGuards } from '@nestjs/common';
import { IsEmail, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PrismaService } from './prisma.service'; import { JwtAuthGuard } from './auth'; import { EventsService } from './events';
export class RsvpDto { @IsString() guestName: string; @IsOptional() @IsEmail() email?: string; @IsOptional() @IsString() phone?: string; @IsEnum(['ATTENDING', 'DECLINED', 'MAYBE']) status: 'ATTENDING' | 'DECLINED' | 'MAYBE'; @IsInt() @Min(1) @Max(20) guestCount: number; @IsOptional() @IsString() dietary?: string; @IsOptional() @IsString() message?: string; }
@Controller('rsvp') export class RsvpController {
  constructor(private db: PrismaService, private ev: EventsService) {}
  @Post(':slug') async submit(@Param('slug') slug: string, @Body() d: RsvpDto) { const e = await this.ev.bySlug(slug); return this.db.rsvp.create({ data: { ...d, eventId: e.id } }); }
  @Get('event/:id') @UseGuards(JwtAuthGuard) async stats(@Param('id') id: string, @Req() r) {
    await this.ev.owned(id, r.user); const rows = await this.db.rsvp.findMany({ where: { eventId: id }, orderBy: { createdAt: 'desc' } });
    const c = (s: string) => rows.filter(x => x.status === s).length;
    return { total: rows.length, attending: c('ATTENDING'), declined: c('DECLINED'), maybe: c('MAYBE'), headcount: rows.filter(x => x.status === 'ATTENDING').reduce((a, x) => a + x.guestCount, 0), rows };
  }
  @Get('event/:id/csv') @UseGuards(JwtAuthGuard) @Header('Content-Type', 'text/csv') async csv(@Param('id') id: string, @Req() r) {
    await this.ev.owned(id, r.user); const rows = await this.db.rsvp.findMany({ where: { eventId: id } });
    const q = (v: any) => { const text = String(v ?? '').replace(/^[\t\r ]+/, ''); const safe = /^[=+\-@]/.test(text) ? `'${text}` : text; return `"${safe.replace(/"/g, '""')}"`; };
    return ['name,email,phone,status,guests,dietary,message', ...rows.map(x => [x.guestName, x.email, x.phone, x.status, x.guestCount, x.dietary, x.message].map(q).join(','))].join('\n');
  }
}
