import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { OAuthConsentEntity } from '../consents/entities/oauth-consent.entity';
import { ExternalAccountEntity } from '../external-accounts/entities/external-account.entity';
import { IdentityEventsService } from '../identity-events/identity-events.service';
import { OAuthAuthorizationCodeEntity } from '../oauth/entities/oauth-authorization-code.entity';
import { OAuthClientEntity } from '../oauth/entities/oauth-client.entity';
import { OAuthTokenEntity } from '../oauth/entities/oauth-token.entity';
import { RefreshTokenEntity } from '../refresh-tokens/entities/refresh-token.entity';
import { SessionEntity } from '../sessions/entities/session.entity';
import { UsersService } from './users.service';

const SESSION_LIMIT = 50;
const EVENT_LIMIT = 50;
const SESSION_TOKEN_LIMIT = 50;

@Injectable()
export class UserDetailsService {
  constructor(
    private readonly usersService: UsersService,
    @InjectRepository(ExternalAccountEntity)
    private readonly externalAccountsRepository: Repository<ExternalAccountEntity>,
    @InjectRepository(SessionEntity)
    private readonly sessionsRepository: Repository<SessionEntity>,
    @InjectRepository(OAuthConsentEntity)
    private readonly consentsRepository: Repository<OAuthConsentEntity>,
    @InjectRepository(OAuthClientEntity)
    private readonly clientsRepository: Repository<OAuthClientEntity>,
    @InjectRepository(OAuthTokenEntity)
    private readonly oauthTokensRepository: Repository<OAuthTokenEntity>,
    @InjectRepository(OAuthAuthorizationCodeEntity)
    private readonly authorizationCodesRepository: Repository<OAuthAuthorizationCodeEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokensRepository: Repository<RefreshTokenEntity>,
    private readonly identityEventsService: IdentityEventsService,
  ) {}

  async findByUser(userId: string) {
    await this.usersService.findOne(userId);

    const [externalAccounts, sessions, consents, events] = await Promise.all([
      this.externalAccountsRepository.find({
        where: { userId, deletedAt: IsNull() },
        order: { createdAt: 'DESC' },
      }),
      this.sessionsRepository.find({
        where: { userId },
        order: { createdAt: 'DESC' },
        take: SESSION_LIMIT,
      }),
      this.consentsRepository.find({
        where: { userId },
        order: { grantedAt: 'DESC' },
      }),
      this.identityEventsService.findByUser(userId, EVENT_LIMIT),
    ]);

    const clientIds = [...new Set(consents.map((consent) => consent.clientId))];
    const clients = clientIds.length
      ? await this.clientsRepository.find({
          where: { clientId: In(clientIds) },
        })
      : [];
    const clientNames = new Map(
      clients.map((client) => [client.clientId, client.name ?? null]),
    );

    return {
      externalAccounts: externalAccounts.map((account) => ({
        id: account.id,
        provider: account.provider,
        providerAccountId: account.providerAccountId,
        email: account.email,
        emailVerified: account.emailVerified,
        createdAt: account.createdAt,
      })),
      sessions: sessions.map((session) => ({
        id: session.id,
        deviceName: session.deviceName ?? null,
        ipAddress: session.ipAddress ?? null,
        userAgent: session.userAgent ?? null,
        isActive: session.isActive,
        expiresAt: session.expiresAt,
        revokedAt: session.revokedAt ?? null,
        createdAt: session.createdAt,
      })),
      consents: consents.map((consent) => ({
        id: consent.id,
        clientId: consent.clientId,
        clientName: clientNames.get(consent.clientId) ?? null,
        scopes: consent.scopes,
        grantedAt: consent.grantedAt,
        revokedAt: consent.revokedAt ?? null,
      })),
      events: events.map((event) => ({
        id: event.id,
        type: event.type,
        payload: event.payload,
        createdAt: event.createdAt,
      })),
    };
  }

  async findSession(userId: string, sessionId: string) {
    const session = await this.sessionsRepository.findOne({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const [oauthTokens, authorizationCodes, refreshTokens] =
      await Promise.all([
        this.oauthTokensRepository.find({
          where: { sessionId },
          order: { createdAt: 'DESC' },
          take: SESSION_TOKEN_LIMIT,
        }),
        this.authorizationCodesRepository.find({
          where: { sessionId },
          order: { createdAt: 'DESC' },
          take: SESSION_TOKEN_LIMIT,
        }),
        this.refreshTokensRepository.find({
          where: { sessionId },
          order: { createdAt: 'DESC' },
          take: SESSION_TOKEN_LIMIT,
        }),
      ]);

    const clientIds = [
      ...new Set([
        ...oauthTokens.map((token) => token.clientId),
        ...authorizationCodes.map((code) => code.clientId),
      ]),
    ];
    const clients = clientIds.length
      ? await this.clientsRepository.find({
          where: { clientId: In(clientIds) },
        })
      : [];
    const clientNames = new Map(
      clients.map((client) => [client.clientId, client.name ?? null]),
    );

    return {
      session: {
        id: session.id,
        deviceName: session.deviceName ?? null,
        ipAddress: session.ipAddress ?? null,
        userAgent: session.userAgent ?? null,
        isActive: session.isActive,
        expiresAt: session.expiresAt,
        revokedAt: session.revokedAt ?? null,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
      },
      oauthTokens: oauthTokens.map((token) => ({
        id: token.id,
        clientId: token.clientId,
        clientName: clientNames.get(token.clientId) ?? null,
        audience: token.audience ?? null,
        scopes: splitScopes(token.scope),
        expiresAt: token.expiresAt,
        revokedAt: token.revokedAt ?? null,
        createdAt: token.createdAt,
      })),
      authorizationCodes: authorizationCodes.map((code) => ({
        id: code.id,
        clientId: code.clientId,
        clientName: clientNames.get(code.clientId) ?? null,
        audience: code.audience ?? null,
        redirectUri: code.redirectUri,
        scopes: splitScopes(code.scope),
        expiresAt: code.expiresAt,
        usedAt: code.usedAt ?? null,
        createdAt: code.createdAt,
      })),
      refreshTokens: refreshTokens.map((token) => ({
        id: token.id,
        isUsed: token.isUsed,
        isRevoked: token.isRevoked,
        expiresAt: token.expiresAt,
        usedAt: token.usedAt ?? null,
        revokedAt: token.revokedAt ?? null,
        createdAt: token.createdAt,
      })),
    };
  }
}

function splitScopes(scope: string) {
  return scope.split(/\s+/).filter(Boolean);
}
