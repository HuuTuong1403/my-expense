import type { ThemeMode } from "@/types";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    id: string;
    theme?: ThemeMode;
    biometricEnabled?: boolean;
  }

  interface Session {
    user: {
      id: string;
      theme?: ThemeMode;
      biometricEnabled?: boolean;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    theme?: ThemeMode;
    biometricEnabled?: boolean;
  }
}
