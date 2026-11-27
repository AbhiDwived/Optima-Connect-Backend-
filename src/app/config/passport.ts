
import passport from 'passport';
import { Strategy as GoogleStrategy, Profile } from 'passport-google-oauth20';
import config from '../config/index'; 
import { User } from '../modules/user/user.model'; 

passport.use(new GoogleStrategy(
	{
		clientID: config.google_client_id,
		clientSecret: config.google_client_secret,
		callbackURL: config.google_callback_url,
	},
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	async (accessToken: string, refreshToken: string, profile: Profile, done: (error: any, user: any) => void) => {
		try {
			const email = profile.emails?.[0]?.value;

			if (!email) {
				return done(new Error('No email found in Google profile'), null);
			}

			const existingUser = await User.findOne({ email });

			if (existingUser) {

				if (!existingUser.isEmailVerified) {
					existingUser.isEmailVerified = true;
					if (!existingUser.googleId) existingUser.googleId = profile.id;
					await existingUser.save();
				}
				return done(null, existingUser);
			}

			const newUser = await User.create({
				name: profile.displayName,
				email,
				phone: 'google-auth',
				googleId: profile.id,
				role: 'user',
				isEmailVerified: true,
			});

			return done(null, newUser);
		} catch (error) {
			return done(error, null);
		}
	}
));

passport.serializeUser((user: Express.User & { _id?: unknown }, done) => {
	done(null, user._id);
});

passport.deserializeUser(async (id: string, done) => {
	try {
		const user = await User.findById(id);
		done(null, user);
	} catch (error) {
		done(error, null);
	}
});

export default passport;
