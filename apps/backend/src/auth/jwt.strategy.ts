import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') || 'CYBER_SECRET',
    });
  }

  async validate(payload: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        username: true,
        full_name: true,
        role: true,
        status: true,
        receive_shift_alert: true,
        can_edit_shifts: true,
        can_edit_payroll: true,
      },
    });

    if (!user || user.status === 'INACTIVE') {
      throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị khoá.');
    }

    return {
      userId: user.id,
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      receive_shift_alert: user.receive_shift_alert,
      can_edit_shifts: user.can_edit_shifts,
      can_edit_payroll: user.can_edit_payroll,
    };
  }
}
