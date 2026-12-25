import type { Role, UserStatus } from "@/generated/prisma/enums";

declare module "@auth/core/types" {
  interface Session {
    user?: {
      id: string;
      role: Role;
      status: UserStatus;
    } & import("@auth/core/types").DefaultSession["user"];
  }

  interface User {
    role?: Role;
    status?: UserStatus;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id?: string;
    role?: Role;
    status?: UserStatus;
  }
}
