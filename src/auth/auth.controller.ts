
import {
  Body,
  Controller,
  Post,
  HttpCode,
  HttpStatus,
  Req,
  Res,
} from '@nestjs/common';

import type { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';

import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

import { SkipMaintenance } from '../common/decorators/skip-maintenance.decorator';

const isProduction = process.env.NODE_ENV === 'production';

const accessCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? ('none' as const) : ('lax' as const),
  path: '/',
  maxAge: 15 * 60 * 1000,
};

const refreshCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? ('none' as const) : ('lax' as const),
  path: '/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

@Controller('auth')
@SkipMaintenance()
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}

  private setAuthCookies(
    response: Response,
    tokens: {
      accessToken: string;
      refreshToken: string;
    },
  ) {
    response.cookie(
      'accessToken',
      tokens.accessToken,
      accessCookieOptions,
    );

    response.cookie(
      'refreshToken',
      tokens.refreshToken,
      refreshCookieOptions,
    );
  }

  private clearAuthCookies(response: Response) {
    response.clearCookie('accessToken', {
      ...accessCookieOptions,
      maxAge: undefined,
    });

    response.clearCookie('refreshToken', {
      ...refreshCookieOptions,
      maxAge: undefined,
    });
  }

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({
    default: {
      limit: 3,
      ttl: 3_600_000,
    },
  })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.register(dto);

    this.setAuthCookies(response, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });

    return {
      message: result.message,
      user: result.user,
    };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60_000,
    },
  })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(dto);

    this.setAuthCookies(response, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });

    return {
      message: result.message,
      user: result.user,
    };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: {
      limit: 10,
      ttl: 60_000,
    },
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.refreshToken;

    if (!refreshToken) {
      this.clearAuthCookies(response);
      return response.status(HttpStatus.UNAUTHORIZED).json({
        message: 'Refresh token is missing',
      });
    }

    try {
      const tokens = await this.authService.refreshTokens({
        refreshToken,
      });

      this.setAuthCookies(response, tokens);

      return {
        message: 'Token refreshed successfully',
      };
    } catch (error) {
      this.clearAuthCookies(response);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: {
      limit: 10,
      ttl: 60_000,
    },
  })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.refreshToken;

    if (refreshToken) {
      await this.authService.logout({ refreshToken });
    }

    this.clearAuthCookies(response);

    return {
      message: 'Logout successful',
    };
  }
}
