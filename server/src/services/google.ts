import { OAuth2Client } from 'google-auth-library';

export interface GoogleUserProfile {
  googleId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

export function isGoogleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

function createClient(): OAuth2Client {
  return new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_CALLBACK_URL
  );
}

export function getGoogleAuthUrl(state: string): string {
  return createClient().generateAuthUrl({
    access_type: 'offline',
    scope: ['openid', 'email', 'profile'],
    state,
  });
}

interface GoogleUserInfoResponse {
  id?: unknown;
  email?: unknown;
  name?: unknown;
  picture?: unknown;
}

export async function exchangeCodeForUser(
  code: string
): Promise<GoogleUserProfile> {
  const client = createClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);

  if (!tokens.access_token) {
    throw new Error('Google did not return an access token');
  }

  const response = await fetch(
    'https://www.googleapis.com/oauth2/v2/userinfo',
    {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    }
  );

  if (!response.ok) {
    throw new Error(`Google userinfo request failed (${response.status})`);
  }

  const profile = (await response.json()) as GoogleUserInfoResponse;

  if (
    typeof profile.id !== 'string' ||
    typeof profile.email !== 'string'
  ) {
    throw new Error('Google userinfo response is missing id or email');
  }

  return {
    googleId: profile.id,
    email: profile.email,
    name: typeof profile.name === 'string' ? profile.name : null,
    avatarUrl: typeof profile.picture === 'string' ? profile.picture : null,
  };
}
