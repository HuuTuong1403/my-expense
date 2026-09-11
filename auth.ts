import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/user";
import { loginSchema } from "@/lib/validations/auth";
import type { ThemeMode } from "@/types";

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mật khẩu", type: "password" },
        webauthnToken: { label: "WebAuthn", type: "text" },
      },
      async authorize(raw) {
        const parsed = loginSchema.safeParse({
          email: raw?.email,
          password: raw?.password || (raw?.webauthnToken ? "webauthn" : ""),
          webauthnToken: raw?.webauthnToken || undefined,
        });
        if (!parsed.success) {
          return null;
        }

        await connectDB();
        const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
        if (!user) {
          return null;
        }

        if (parsed.data.webauthnToken) {
          const valid =
            user.webauthnLoginToken === parsed.data.webauthnToken &&
            user.webauthnLoginExpires &&
            user.webauthnLoginExpires.getTime() > Date.now();
          if (!valid) {
            return null;
          }
          user.webauthnLoginToken = undefined;
          user.webauthnLoginExpires = undefined;
          await user.save();
        } else {
          const match = await bcrypt.compare(parsed.data.password, user.passwordHash);
          if (!match) {
            return null;
          }
        }

        return {
          id: String(user._id),
          email: user.email,
          name: user.name,
          theme: user.theme,
          biometricEnabled: user.biometricEnabled,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.theme = (user as { theme?: ThemeMode }).theme ?? "system";
        token.biometricEnabled = Boolean(
          (user as { biometricEnabled?: boolean }).biometricEnabled
        );
      }
      if (trigger === "update" && session) {
        const next = session as { theme?: ThemeMode; biometricEnabled?: boolean };
        if (next.theme) {
          token.theme = next.theme;
        }
        if (typeof next.biometricEnabled === "boolean") {
          token.biometricEnabled = next.biometricEnabled;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.theme = (token.theme as ThemeMode) ?? "system";
        session.user.biometricEnabled = Boolean(token.biometricEnabled);
      }
      return session;
    },
  },
});
