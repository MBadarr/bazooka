import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { Messages } from '../common/constants/messages';
import { MailService } from '../mail/mail.service';
import { ProfilesService } from '../profiles/profiles.service';
import { Gender } from '../profiles/schemas/profile.enums';
import { RedisService } from '../redis/redis.service';
import { SmsService } from '../sms/sms.service';
import { UserStatus } from '../users/schemas/user.enums';
import { UsersService } from '../users/users.service';
import { AuthTokensDto } from './dto/auth-tokens.dto';
import { GoogleLoginDto } from './dto/login-with-google.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private otpTtl = Number(process.env.OTP_TTL || 300);
  private otpRateLimit = Number(process.env.OTP_RATE_LIMIT || 1000);
  private otpRateWindow = Number(process.env.OTP_RATE_WINDOW || 3600);
  private saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 12);

  constructor(
    private readonly redis: RedisService,
    private readonly smsService: SmsService,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly profilesService: ProfilesService
  ) {}

  private otpKey(identity: string) {
    return `otp:${identity}`;
  }
  private otpRateKey(identity: string) {
    return `otp:rate:${identity}`;
  }
  private refreshKey(userId: string) {
    return `refresh:${userId}`;
  }

  /** Issue OTP: rate-limit, persist to Redis, send SMS */
  async issueOtp(
    phoneE164: string
  ): Promise<{ success: boolean; ttl: number; code: string; sms: any }> {
    // ensure phone is already registered
    const existing = await this.usersService.findByPhone(phoneE164);
    if (!existing) {
      // keep global response schema by throwing a standard Nest exception
      throw new BadRequestException('User is not registered');
    }

    // rate limit
    const rateKey = this.otpRateKey(phoneE164);
    const cur = await this.redis.incr(rateKey);
    if (cur === 1) {
      await this.redis.expire(rateKey, this.otpRateWindow);
    }
    if (cur > this.otpRateLimit) {
      throw new BadRequestException(Messages.AUTH_RATE_LIMIT);
    }

    // generate code (4-digit)
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    console.log('Generated OTP:', code);

    // store in redis with ttl
    await this.redis.set(this.otpKey(phoneE164), code, this.otpTtl);

    // send SMS via provided SmsService
    const message = `Your verification code is ${code}. It will expire in ${Math.floor(
      this.otpTtl / 60
    )} minutes.`;
    const smsResult = await this.smsService.sendSms(phoneE164, message);

    if (!smsResult.success) {
      this.logger.warn('Failed to send OTP SMS', smsResult);
      throw new BadRequestException(Messages.AUTH_FAILED_SEND_OTP + `, OTP is -> ${code}`);
    }

    // Sending otp for testing purpose, will remove it later on prod.
    return { success: true, ttl: this.otpTtl, code: code, sms: smsResult };
  }

  /** Issue OTP to email: rate-limit, persist to Redis, send Email */
  async issueEmailOtp(email: string): Promise<{ success: boolean; ttl: number }> {
    const normalized = (email || '').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new BadRequestException('Invalid email address');
    }

    // ensure the email is already registered
    const existing = await this.usersService.findByEmail(normalized);
    if (!existing) {
      // keep the global response schema by throwing a standard Nest exception
      throw new BadRequestException('User is not registered');
    }

    const rateKey = this.otpRateKey(normalized);
    const disableRate = String(process.env.OTP_RATE_DISABLE).toLowerCase() === 'true';
    if (!disableRate) {
      const cur = await this.redis.incr(rateKey);
      if (cur === 1) {
        await this.redis.expire(rateKey, this.otpRateWindow);
      }
      if (cur > this.otpRateLimit) {
        throw new BadRequestException(Messages.AUTH_RATE_LIMIT);
      }
    } else {
      this.logger.log('Email OTP rate limiting disabled via OTP_RATE_DISABLE=true');
    }

    const code = Math.floor(1000 + Math.random() * 9000).toString();
    await this.redis.set(this.otpKey(normalized), code, this.otpTtl);

    const subject = 'Your verification code';
    const minutes = Math.floor(this.otpTtl / 60);
    const text = `Your verification code is ${code}. It will expire in ${minutes} minutes.`;
    const html = `<p>Your verification code is <b>${code}</b>.<br/>It will expire in ${minutes} minutes.</p>`;
    await this.mailService.sendMail({ to: normalized, subject, text, html }).catch((e) => {
      this.logger.warn('Failed to send OTP Email', e);
      throw new BadRequestException(Messages.AUTH_FAILED_SEND_OTP);
    });

    return { success: true, ttl: this.otpTtl };
  }

  /** Verify OTP: check redis, create or fetch user, issue tokens */
  async verifyOtp(
    phoneE164: string,
    code: string
  ): Promise<{ tokens: AuthTokensDto; userDoc: any }> {
    const cached = await this.redis.get(this.otpKey(phoneE164));
    if (!cached) {
      throw new BadRequestException(Messages.AUTH_OTP_EXPIRED_OR_NOT_FOUND);
    }
    if (cached !== code) {
      throw new UnauthorizedException(Messages.AUTH_INVALID_OTP);
    }

    // OTP is valid — delete it
    await this.redis.del(this.otpKey(phoneE164));

    // find or create user (UsersService.create is idempotent by phone)
    const createdOrExisting = await this.usersService.create({ phoneE164 } as any);
    // Normalize id to a string robustly (handles ObjectId or string)
    const rawId = (createdOrExisting as any).id ?? (createdOrExisting as any)._id;
    const userId = typeof rawId === 'string' ? rawId : rawId?.toString?.();
    if (!userId) {
      this.logger.error('Failed to resolve userId after OTP verification', { createdOrExisting });
      throw new BadRequestException(Messages.AUTH_UNABLE_RESOLVE_USER_ID);
    }
    const roles = (createdOrExisting as any).roles || ['client'];

    // issue tokens
    const tokens = await this.issueTokens(userId, roles);
    // set lastLogin and phoneVerifiedAt
    await this.usersService.markPhoneVerified(userId);
    await this.usersService.setLastLogin(userId).catch(() => null);
    await this.usersService.activateIfClient(userId).catch(() => null);

    // ensure profile
    await this.ensureProfileExists(userId, '');

    // convert to public user object
    const publicUser = this.usersService.toPublic(createdOrExisting as any);

    return { tokens, userDoc: publicUser };
  }

  /** Verify OTP by email */
  async verifyEmailOtp(email: string, code: string): Promise<{ tokens: AuthTokensDto; userDoc: any }> {
    const normalized = (email || '').toLowerCase();
    const cached = await this.redis.get(this.otpKey(normalized));
    if (!cached) {
      throw new BadRequestException(Messages.AUTH_OTP_EXPIRED_OR_NOT_FOUND);
    }
    if (cached !== code) {
      throw new UnauthorizedException(Messages.AUTH_INVALID_OTP);
    }

    await this.redis.del(this.otpKey(normalized));

    // find or create user by email
    const existing = await this.usersService.findByEmail(normalized);
    let userId: string;
    if (existing) {
      userId = ((existing as any).id || (existing as any)._id)?.toString();
    } else {
      const created = await this.usersService.createByEmail(normalized);
      userId = (created as any).id?.toString();
    }
    if (!userId) {
      this.logger.error('Failed to resolve userId after email OTP verification', {
        email: normalized,
      });
      throw new BadRequestException(Messages.AUTH_UNABLE_RESOLVE_USER_ID);
    }

    const roles = (existing as any)?.roles || ['client'];
    const tokens = await this.issueTokens(userId, roles);
    await this.usersService.markEmailVerified(userId);
    await this.usersService.setLastLogin(userId).catch(() => null);
    await this.usersService.activateIfClient(userId).catch(() => null);
    const updatedUser = await this.usersService.findByEmail(normalized);
    return { tokens, userDoc: updatedUser as any };
}

  private async issueTokens(userId: string, roles: string[]): Promise<AuthTokensDto> {
    const payload = { sub: userId, roles };
    const accessToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET,
      expiresIn: process.env.JWT_EXPIRY || '150m',
    });
    const refreshToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET,
      expiresIn: process.env.JWT_REFRESH_EXPIRY || '7d',
    });

    // store refresh token in Redis (single refresh per user behavior)
    await this.redis.set(
      this.refreshKey(userId),
      refreshToken,
      this.parseExpiry(process.env.JWT_REFRESH_EXPIRY || '7d')
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: this.parseExpirySeconds(process.env.JWT_EXPIRY || '150m'),
    };
  }

  /** Refresh token flow: validate refresh token and issue new pair */
  async refreshTokens(refreshToken: string): Promise<AuthTokensDto> {
    // verify token structure
    let payload: any;
    try {
      payload = this.jwtService.verify(refreshToken, { secret: process.env.JWT_SECRET });
    } catch (err) {
      throw new UnauthorizedException(Messages.AUTH_INVALID_REFRESH);
    }
    const userId = payload.sub;
    const stored = await this.redis.get(this.refreshKey(userId));
    if (!stored || stored !== refreshToken) {
      throw new UnauthorizedException(Messages.AUTH_REFRESH_REVOKED);
    }

    // issue new tokens and replace stored refresh
    return await this.issueTokens(userId, payload.roles || []);
  }

  /** Logout / revoke refresh token */
  async revokeRefresh(userId: string) {
    await this.redis.del(this.refreshKey(userId));
    return { success: true };
  }

  // helper: parse expiry strings like '15m', '7d', or '900s' to seconds (basic)
  private parseExpirySeconds(str: string): number {
    if (/^\d+s$/.test(str)) return Number(str.replace('s', ''));
    if (/^\d+m$/.test(str)) return Number(str.replace('m', '')) * 60;
    if (/^\d+h$/.test(str)) return Number(str.replace('h', '')) * 3600;
    if (/^\d+d$/.test(str)) return Number(str.replace('d', '')) * 86400;
    const n = Number(str);
    return Number.isNaN(n) ? 0 : n;
  }

  private parseExpiry(str: string): number {
    return this.parseExpirySeconds(str);
  }

  /**
   * Create an empty profile for a user if it doesn't exist (only during login)
   */
  private async ensureProfileExists(userId: string, fullName: string): Promise<void> {
    try {
      await this.profilesService.create({
        userId,
        fullName: fullName || '',
        avatarUrl: '',
        dob: undefined, // Keep as undefined since it's a Date field
        gender: Gender.UNKNOWN,
        locale: '',
      });
      this.logger.log(`Profile created for user ${userId} during login`);
    } catch (e: any) {
      this.logger.warn(
        `Failed to create profile for user ${userId}: ${
          e && typeof e === 'object' && 'message' in e ? (e as any).message : e
        }`
      );
    }
  }

  /**
   * Register with phone (required), password (required), email optional.
   * Behavior:
   * - If user exists with password -> Conflict (409)
   * - If user exists without password -> set passwordHash and update email (if provided)
   * - If user does not exist -> create user with passwordHash
   * Returns PublicUserDto or simple success; we do NOT auto-login (optional).
   */
  async registerWithPassword(dto: RegisterDto) {
    const phone = dto.phoneE164;
    // check existing
    const existing = await this.usersService.findByPhone(phone);

    const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);

    if (existing) {
      // If password already set -> conflict
      const existingWithPassword = await this.usersService.findByPhoneWithPassword(phone);
      if (existingWithPassword && existingWithPassword.passwordHash) {
        throw new ConflictException(Messages.AUTH_ALREADY_REGISTERED);
      }
      // set password on existing user
      const userId = (existing as any).id || (existing as any)._id;
      const updated = await this.usersService.setPasswordHash(userId, passwordHash);
      // optionally update email
      if (dto.email) {
        await this.usersService.update(userId, {
          email: dto.email,
        } as any);
      }
      await this.ensureProfileExists(userId, '');
    }

    // create user with hashed password
    const createdUser = await this.usersService.createWithPassword(
      { phoneE164: phone, email: dto.email, roles: dto.roles },
      passwordHash
    );
    const newUserId = (createdUser as any).id || (createdUser as any)._id;
    await this.ensureProfileExists(newUserId, dto.fullName as any);
    return { success: true, message: Messages.AUTH_REGISTER_SUCCESS };
  }

  /**
   * Login with phone + password:
   * - user must exist
   * - user.status must be active
   * - phoneVerifiedAt must be set
   * - password must match
   * On success returns AuthTokensDto (issueTokens handles refresh storage)
   */
  async loginWithPassword(dto: LoginDto) {
    const phone = dto.phoneE164;
    const email = (dto.email || '').toLowerCase();

    let userDoc: any = null;

    if (phone) {
      userDoc = await this.usersService.findByPhoneWithPassword(phone);
    }

    if (!userDoc && email) {
      userDoc = await this.usersService.findByEmailWithPassword(email);
    }

    if (!userDoc) {
      throw new UnauthorizedException(Messages.AUTH_INVALID_CREDENTIALS);
    }

    // ensure active
    if (userDoc.status !== UserStatus.ACTIVE) {
      if (userDoc.status === UserStatus.PENDING) {
        throw new ForbiddenException(Messages.AUTH_USER_NOT_ACTIVE);
      } else {
        throw new ForbiddenException(Messages.AUTH_USER_BLOCKED);
      }
    }

    // ensure verified based on login method
    if (phone) {
      if (!userDoc.phoneVerifiedAt) {
        throw new ForbiddenException(Messages.AUTH_PHONE_NOT_VERIFIED);
      }
    } else if (email) {
      if (!userDoc.emailVerifiedAt) {
        throw new ForbiddenException(Messages.AUTH_EMAIL_NOT_VERIFIED || 'Email not verified');
      }
    }

    // compare password
    const match = await bcrypt.compare(dto.password, (userDoc as any).passwordHash || '');
    if (!match) {
      // TODO: increment login attempt counter in Redis to prevent brute force
      throw new UnauthorizedException(Messages.AUTH_INVALID_CREDENTIALS);
    }

    // issue tokens
    const userId = (userDoc as any).id || (userDoc as any)._id?.toString();
    const roles = (userDoc as any).roles || ['client'];

    const tokens = await this.issueTokens(userId, roles);
    await this.usersService.setLastLogin(userId).catch(() => null);
    await this.ensureProfileExists(userId, '');
    const publicUser = this.usersService.toPublic(userDoc);
    return { tokens, userDoc: publicUser };
  }

  async resetPassword(dto: ResetPasswordDto, requesterId: any) {
    // Determine the new password from either newPassword or legacy password field
    const newPass = (dto as any).password;
    if (!newPass) {
      throw new BadRequestException(Messages.AUTH_NEW_PASSWORD_REQUIRED);
    }

    // Load user with passwordHash for verification
    const user = await this.usersService.findByIdWithPassword(String(requesterId));
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Hash and set new password
    const passwordHash = await bcrypt.hash(newPass, this.saltRounds);
    try {
      await this.usersService.setPasswordHash(String(requesterId), passwordHash);
      // Revoke refresh token to logout other sessions
      await this.revokeRefresh(String(requesterId)).catch(() => null);
    } catch (e: any) {
      return { success: false, message: e?.message || 'Failed to set password' };
    }
    return { success: true, message: Messages.AUTH_PASSWORD_RESET };
  }

  async googleAuth(dto: GoogleLoginDto) {
    const { email, name, photoUrl, roles } = dto;

    if (!email) {
      throw new BadRequestException('Email is required for Google login');
    }

    // Try to find existing user by email
    let user = await this.usersService.findByEmail(email);

    // If user does not exist, create them
    if (!user) {
      user = await this.usersService.createwithgoogle({
        email,
        name,
        photoUrl,
        passwordHash: await bcrypt.hash(email, 10),
        roles: roles || ['client'],
        provider: 'google',
        registrationType: 'google',
      });

      // Ensure user profile is created
      const userId = (user as any).id || (user as any)._id;
      await this.ensureProfileExists(userId, '');
    }

    const tokens = await this.issueTokens(user.id, user.roles || ['client']);
    await this.usersService.setLastLogin(user.id).catch(() => null);

    return {
      success: true,
      message: 'Login successful',
      data: [
        {
          tokens: {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresIn: tokens.expiresIn,
          },
          userDoc: {
            roles: user.roles,
            phoneE164: user.phoneE164 || null,
            email: user.email,
            status: user.status,
            metadata: user.metadata || {},
            registrationType: user.registrationType,
            id: user.id,
          },
        },
      ],
    };
  }
}
