import { Module } from '@nestjs/common'; import { JwtModule } from '@nestjs/jwt'; import { PassportModule } from '@nestjs/passport';
import { PrismaService } from './prisma.service'; import { AuthController, JwtStrategy } from './auth';
import { EventsController, EventsService, UsersController, MediaController } from './events'; import { RsvpController } from './rsvp';
@Module({
  imports: [PassportModule, JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: '7d' } })],
  controllers: [AuthController, UsersController, EventsController, MediaController, RsvpController],
  providers: [PrismaService, JwtStrategy, EventsService],
})
export class AppModule {}
