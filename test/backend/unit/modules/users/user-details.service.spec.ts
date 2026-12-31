import { UserDetailsService } from '../../../../../backend/src/modules/users/user-details.service';
import { ExternalAccountProvider } from '../../../../../backend/src/modules/external-accounts/entities/external-account-provider.enum';
import { IdentityEventType } from '../../../../../backend/src/modules/identity-events/entities/identity-event.entity';

describe('UserDetailsService', () => {
  const usersService = {
    findOne: jest.fn().mockResolvedValue({ id: 'user-id' }),
  };
  const externalAccountsRepository = {
    find: jest.fn().mockResolvedValue([
      {
        id: 'external-id',
        provider: ExternalAccountProvider.Google,
        providerAccountId: 'google-account-id',
        email: 'user@hemia.cloud',
        emailVerified: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]),
  };
  const sessionsRepository = {
    find: jest.fn().mockResolvedValue([
      {
        id: 'session-id',
        deviceName: 'MacBook',
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0',
        isActive: true,
        expiresAt: new Date('2026-01-08T00:00:00.000Z'),
        revokedAt: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        refreshTokenHash: 'must-not-leak',
        sessionFamilyId: 'must-not-leak',
      },
    ]),
    findOne: jest.fn().mockResolvedValue({
      id: 'session-id',
      deviceName: 'MacBook',
      ipAddress: '127.0.0.1',
      userAgent: 'Mozilla/5.0',
      isActive: true,
      expiresAt: new Date('2026-01-08T00:00:00.000Z'),
      revokedAt: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    }),
  };
  const consentsRepository = {
    find: jest.fn().mockResolvedValue([
      {
        id: 'consent-id',
        clientId: 'console',
        scopes: ['openid', 'profile'],
        grantedAt: new Date('2026-01-01T00:00:00.000Z'),
        revokedAt: null,
      },
    ]),
  };
  const clientsRepository = {
    find: jest.fn().mockResolvedValue([{ clientId: 'console', name: 'Hemia Console' }]),
  };
  const oauthTokensRepository = {
    find: jest.fn().mockResolvedValue([
      {
        id: 'oauth-token-id',
        clientId: 'console',
        audience: 'access-api',
        scope: 'openid console.access',
        expiresAt: new Date('2026-01-01T00:15:00.000Z'),
        revokedAt: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        tokenHash: 'must-not-leak',
        refreshTokenHash: 'must-not-leak',
      },
    ]),
  };
  const authorizationCodesRepository = {
    find: jest.fn().mockResolvedValue([
      {
        id: 'code-id',
        clientId: 'console',
        audience: 'console-api',
        redirectUri: 'http://localhost:3016/auth/callback',
        scope: 'openid console.access',
        expiresAt: new Date('2026-01-01T00:05:00.000Z'),
        usedAt: new Date('2026-01-01T00:00:10.000Z'),
        createdAt: new Date('2026-01-01T00:00:05.000Z'),
        codeHash: 'must-not-leak',
        nonce: 'must-not-leak',
        state: 'must-not-leak',
        codeChallenge: 'must-not-leak',
      },
    ]),
  };
  const refreshTokensRepository = {
    find: jest.fn().mockResolvedValue([
      {
        id: 'refresh-token-id',
        isUsed: false,
        isRevoked: false,
        expiresAt: new Date('2026-01-08T00:00:00.000Z'),
        usedAt: null,
        revokedAt: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        tokenHash: 'must-not-leak',
        familyId: 'must-not-leak',
      },
    ]),
  };
  const identityEventsService = {
    findByUser: jest.fn().mockResolvedValue([
      {
        id: 'event-id',
        type: IdentityEventType.LoginSucceeded,
        payload: { actor_client_id: 'console' },
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]),
  };
  const service = new UserDetailsService(
    usersService as never,
    externalAccountsRepository as never,
    sessionsRepository as never,
    consentsRepository as never,
    clientsRepository as never,
    oauthTokensRepository as never,
    authorizationCodesRepository as never,
    refreshTokensRepository as never,
    identityEventsService as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the related user data with client names', async () => {
    const result = await service.findByUser('user-id');

    expect(usersService.findOne).toHaveBeenCalledWith('user-id');
    expect(result.externalAccounts[0]).toMatchObject({
      provider: 'google',
      providerAccountId: 'google-account-id',
      emailVerified: true,
    });
    expect(result.consents[0]).toMatchObject({
      clientId: 'console',
      clientName: 'Hemia Console',
      scopes: ['openid', 'profile'],
    });
    expect(result.events[0]).toMatchObject({
      type: 'auth.login_succeeded',
      payload: { actor_client_id: 'console' },
    });
  });

  it('does not expose session token hashes', async () => {
    const result = await service.findByUser('user-id');

    expect(result.sessions[0]).not.toHaveProperty('refreshTokenHash');
    expect(result.sessions[0]).not.toHaveProperty('sessionFamilyId');
  });

  it('returns session detail with related token metadata and no secrets', async () => {
    const result = await service.findSession('user-id', 'session-id');

    expect(sessionsRepository.findOne).toHaveBeenCalledWith({
      where: { id: 'session-id', userId: 'user-id' },
    });
    expect(result.session).toMatchObject({
      id: 'session-id',
      isActive: true,
      ipAddress: '127.0.0.1',
    });
    expect(result.oauthTokens[0]).toMatchObject({
      clientId: 'console',
      clientName: 'Hemia Console',
      audience: 'access-api',
      scopes: ['openid', 'console.access'],
    });
    expect(result.authorizationCodes[0]).toMatchObject({
      clientId: 'console',
      redirectUri: 'http://localhost:3016/auth/callback',
    });
    expect(result.refreshTokens[0]).toMatchObject({
      id: 'refresh-token-id',
      isUsed: false,
    });
    expect(result.oauthTokens[0]).not.toHaveProperty('tokenHash');
    expect(result.oauthTokens[0]).not.toHaveProperty('refreshTokenHash');
    expect(result.authorizationCodes[0]).not.toHaveProperty('codeHash');
    expect(result.authorizationCodes[0]).not.toHaveProperty('nonce');
    expect(result.authorizationCodes[0]).not.toHaveProperty('state');
    expect(result.refreshTokens[0]).not.toHaveProperty('tokenHash');
    expect(result.refreshTokens[0]).not.toHaveProperty('familyId');
  });

  it('rejects sessions that do not belong to the user', async () => {
    sessionsRepository.findOne.mockResolvedValueOnce(null);

    await expect(
      service.findSession('user-id', 'another-session'),
    ).rejects.toThrow('Session not found');
  });
});
