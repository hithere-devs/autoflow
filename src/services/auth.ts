import { OAuth2Client } from 'google-auth-library';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { db } from '@/db';
import { users } from '@/db/schema';
import { authConfig } from '@/config/auth';
import { eq } from 'drizzle-orm';
import { createId } from '@paralleldrive/cuid2';

interface GoogleUserInfo {
	email: string;
	name: string;
	sub: string;
	picture: string;
}

export class AuthService {
	private static oAuth2Client = authConfig.google.oAuth2Client;

	static generateAuthUrl() {
		return this.oAuth2Client.generateAuthUrl({
			access_type: 'offline',
			scope: [
				'https://www.googleapis.com/auth/userinfo.profile',
				'https://www.googleapis.com/auth/userinfo.email',
			],
			prompt: 'consent',
		});
	}

	static async getGoogleUser(code: string): Promise<GoogleUserInfo> {
		try {
			// Get tokens using the code
			const { tokens } = await this.oAuth2Client.getToken(code);

			// Important: Set credentials on the client
			this.oAuth2Client.setCredentials({
				access_token: tokens.access_token,
				refresh_token: tokens.refresh_token,
			});

			// Use the same client instance to fetch user info
			const userInfoResponse = await this.oAuth2Client.request({
				url: 'https://www.googleapis.com/oauth2/v3/userinfo',
			});

			return userInfoResponse.data as GoogleUserInfo;
		} catch (error) {
			console.error('Error getting Google user:', error);
			throw new Error('Failed to authenticate with Google');
		}
	}

	static async createTokens(userId: string) {
		const accessToken = jwt.sign({ userId }, authConfig.jwt.accessSecret, {
			expiresIn: authConfig.jwt.accessExpiresIn,
		});

		const refreshToken = jwt.sign({ userId }, authConfig.jwt.refreshSecret, {
			expiresIn: authConfig.jwt.refreshExpiresIn,
		});

		return { accessToken, refreshToken };
	}

	static async findOrCreateUser(googleUser: any) {
		const existingUser = await db.query.users.findFirst({
			where: eq(users.email, googleUser.email),
		});

		if (existingUser) {
			return existingUser;
		}

		const newUser = await db
			.insert(users)
			.values({
				id: createId(),
				passwordHash: '',
				email: googleUser.email,
				name: googleUser.name,
				googleId: googleUser.sub,
				picture: googleUser.picture,
			})
			.returning();
		return newUser[0];
	}

	static async refreshTokens(refreshToken: string) {
		try {
			// First verify the refresh token is valid
			const decoded = jwt.verify(
				refreshToken,
				authConfig.jwt.refreshSecret
			) as JwtPayload;

			if (!decoded) {
				throw new Error('Invalid refresh token');
			}

			// Get user
			const user = await db.query.users.findFirst({
				where: eq(users.id, decoded.userId),
			});

			if (!user) {
				throw new Error('User not found');
			}

			// Generate new tokens
			const accessToken = jwt.sign(
				{ userId: user.id },
				authConfig.jwt.accessSecret,
				{ expiresIn: authConfig.jwt.accessExpiresIn }
			);

			const newRefreshToken = jwt.sign(
				{ userId: user.id },
				authConfig.jwt.refreshSecret,
				{ expiresIn: authConfig.jwt.refreshExpiresIn }
			);

			// Return new token pair
			return {
				accessToken,
				refreshToken: newRefreshToken,
				user: {
					id: user.id,
					email: user.email,
					name: user.name,
					picture: user.picture,
				},
			};
		} catch (error) {
			if (error instanceof jwt.TokenExpiredError) {
				throw new Error('Refresh token has expired');
			}
			throw new Error('Failed to refresh tokens');
		}
	}
}
