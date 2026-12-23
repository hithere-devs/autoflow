// src/controllers/auth.controller.ts
import { db } from '@/db';
import { users } from '@/db/schema';
import { AuthService } from '@/services/auth';
import { eq } from 'drizzle-orm';
import { Request, Response } from 'express';
import { JWT } from 'google-auth-library';
import { JwtPayload } from 'jsonwebtoken';

export class AuthController {
	static async getGoogleAuthUrl(req: Request, res: Response) {
		const url = AuthService.generateAuthUrl();
		res.json({ url });
	}

	static async handleGoogleCallback(req: Request, res: Response) {
		try {
			const { code } = req.query;
			if (!code || typeof code !== 'string') {
				throw new Error('Authorization code required');
			}
			console.log('Code:', code);
			const googleUser = await AuthService.getGoogleUser(code);
			const user = await AuthService.findOrCreateUser(googleUser);
			const { accessToken, refreshToken } = await AuthService.createTokens(
				user.id
			);

			res.cookie('refresh_token', refreshToken, {
				httpOnly: true,
				secure: process.env.NODE_ENV === 'production',
				sameSite: 'lax',
				maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
			});

			res.redirect(
				`${process.env.CLIENT_URL}/auth/success?token=${accessToken}`
			);
		} catch (error) {
			console.log(error);
			res.redirect(`${process.env.CLIENT_URL}/auth/error`);
		}
	}

	static async getCurrentUser(req: Request, res: Response) {
		try {
			const userId = req.user?.userId; // from auth middleware

			const user = await db.query.users.findFirst({
				where: eq(users.id, userId),
			});

			if (!user) {
				throw new Error('User not found');
			}

			// Remove sensitive data
			const { passwordHash, ...userInfo } = user;

			res.json({
				status: true,
				data: userInfo,
			});
		} catch (error: any) {
			if (error.message === 'User not found') {
				res.status(404).json({ message: 'User not found' });
			}
			res.status(500).json({
				status: false,
				message: 'Failed to fetch user information',
			});
		}
	}

	static async refreshTokens(req: Request, res: Response) {
		try {
			const refreshToken = req.cookies['refresh_token'];

			if (!refreshToken) {
				throw new Error('Refresh Token Invalid');
			}

			const result = await AuthService.refreshTokens(refreshToken);

			// Set the new refresh token in an HTTP-only cookie
			res.cookie('refresh_token', result.refreshToken, {
				httpOnly: true,
				secure: process.env.NODE_ENV === 'production',
				sameSite: 'lax',
				maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
			});

			res.redirect(
				`${process.env.CLIENT_URL}/auth/success?token=${result.accessToken}`
			);
		} catch (error: any) {
			res.redirect(`${process.env.CLIENT_URL}/auth/error`);
		}
	}
}
