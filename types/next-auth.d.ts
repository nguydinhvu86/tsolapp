import NextAuth, { DefaultSession } from "next-auth"
import { JWT } from "next-auth/jwt"

declare module "next-auth" {
    interface Session {
        user: {
            id: string
            role: string
            avatar?: string | null
            twoFactorEnabled?: boolean
            trustedDevice?: boolean
            permissions: string[]
        } & DefaultSession["user"]
    }

    interface User {
        id: string
        role: string
        avatar?: string | null
        twoFactorEnabled?: boolean
        trustedDevice?: boolean
        trustedDeviceId?: string
        permissions: string[]
    }
}

declare module "next-auth/jwt" {
    interface JWT {
        id: string
        role: string
        avatar?: string | null
        twoFactorEnabled?: boolean
        trustedDevice?: boolean
        trustedDeviceId?: string
        sessionExpiresAt?: number
        invalidated?: boolean
        permissions: string[]
    }
}
