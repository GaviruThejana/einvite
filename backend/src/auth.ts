import { Body, CanActivate, ConflictException, Controller, ExecutionContext, HttpException, HttpStatus, Injectable, Post, SetMetadata, UnauthorizedException, UseGuards, Req } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard, PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from './prisma.service';

export class LoginDto { @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value) @IsEmail() @MaxLength(254) email!: string; @IsString() @MinLength(1) @MaxLength(128) password!: string; }
export class ChangePasswordDto { @IsString() @MinLength(1) @MaxLength(128) currentPassword!: string; @IsString() @MinLength(8) @MaxLength(128) newPassword!: string; }
export class RegisterCustomerDto {
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private db: PrismaService) { super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: process.env.JWT_SECRET! }); }
  async validate(payload: any) {
    const user = await this.db.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true, active: true } });
    if (!user?.active) throw new UnauthorizedException();
    return { id: user.id, role: user.role };
  }
}

@Injectable() export class JwtAuthGuard extends AuthGuard('jwt') {}
export const Roles = (...roles: string[]) => SetMetadata('roles', roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(context: ExecutionContext) {
    const roles = this.reflector.getAllAndOverride<string[]>('roles', [context.getHandler(), context.getClass()]);
    return !roles || roles.includes(context.switchToHttp().getRequest().user?.role);
  }
}

@Controller('auth')
export class AuthController {
  private readonly registrationAttempts = new Map<string, number[]>();
  constructor(private db: PrismaService, private jwt: JwtService) {}

  @Post('register')
  async register(@Req() request: any, @Body() dto: RegisterCustomerDto) {
    const key = request.ip || request.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const attempts = (this.registrationAttempts.get(key) || []).filter((at) => now - at < 60 * 60_000);
    if (attempts.length >= 5) throw new HttpException('Too many account creation attempts. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    attempts.push(now);
    this.registrationAttempts.set(key, attempts);
    if (this.registrationAttempts.size > 2000) {
      for (const [address, times] of this.registrationAttempts) {
        if (!times.some((at) => now - at < 60 * 60_000)) this.registrationAttempts.delete(address);
        if (this.registrationAttempts.size <= 1500) break;
      }
    }

    const email = dto.email.trim().toLowerCase();
    try {
      const user = await this.db.user.create({
        data: { name: dto.name.trim(), email, passwordHash: await bcrypt.hash(dto.password, 10), role: 'CUSTOMER' },
        select: { id: true, name: true, email: true, role: true },
      });
      return { token: this.jwt.sign({ sub: user.id, role: user.role }), user: { id: user.id, name: user.name, email: user.email, role: user.role } };
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') throw new ConflictException('An account with this email already exists.');
      throw error;
    }
  }

  @Post('login')
  async login(@Body() dto: LoginDto) {
    const user = await this.db.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.active || !await bcrypt.compare(dto.password, user.passwordHash)) throw new UnauthorizedException('Invalid credentials');
    return { token: this.jwt.sign({ sub: user.id, role: user.role }), user: { id: user.id, name: user.name, role: user.role } };
  }

  @Post('password') @UseGuards(JwtAuthGuard)
  async changePassword(@Req() request: any, @Body() dto: ChangePasswordDto) {
    const user = await this.db.user.findUnique({ where: { id: request.user.id } });
    if (!user || !await bcrypt.compare(dto.currentPassword, user.passwordHash)) throw new UnauthorizedException('Current password is incorrect');
    await this.db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(dto.newPassword, 10) } });
    return { success: true };
  }
}
