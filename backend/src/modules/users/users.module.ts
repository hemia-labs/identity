import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessAdminGuard } from '../../common/guards/access-admin.guard';
import { IdentityAdminGuard } from '../../common/guards/identity-admin.guard';
import { OAuthConsentEntity } from '../consents/entities/oauth-consent.entity';
import { ExternalAccountEntity } from '../external-accounts/entities/external-account.entity';
import { OAuthAuthorizationCodeEntity } from '../oauth/entities/oauth-authorization-code.entity';
import { OAuthTokenEntity } from '../oauth/entities/oauth-token.entity';
import { OAuthClientEntity } from '../oauth/entities/oauth-client.entity';
import { RefreshTokenEntity } from '../refresh-tokens/entities/refresh-token.entity';
import { SessionEntity } from '../sessions/entities/session.entity';
import { UserEntity } from './entities/user.entity';
import { UserDetailsService } from './user-details.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      OAuthClientEntity,
      OAuthTokenEntity,
      OAuthAuthorizationCodeEntity,
      RefreshTokenEntity,
      ExternalAccountEntity,
      SessionEntity,
      OAuthConsentEntity,
    ]),
  ],
  controllers: [UsersController],
  providers: [
    UsersService,
    UserDetailsService,
    AccessAdminGuard,
    IdentityAdminGuard,
  ],
  exports: [UsersService],
})
export class UsersModule {}
