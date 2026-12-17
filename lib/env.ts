import { z } from "zod";

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

const serverSchema = publicSchema.extend({
  DATABASE_URL: z.url().startsWith("postgres"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function parse<T extends z.ZodType>(schema: T, values: Record<string, string | undefined>) {
  const result = schema.safeParse(values);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment variables (see .env.example):\n${issues.join("\n")}`);
  }
  return result.data as z.infer<T>;
}

/**
 * Public values. NEXT_PUBLIC_* must be referenced literally so Next.js can inline
 * them into the client bundle.
 */
export function getPublicEnv(): PublicEnv {
  return parse(publicSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

let serverEnv: ServerEnv | undefined;

/** Server-only values, validated once. Never call this from client code. */
export function getServerEnv(): ServerEnv {
  serverEnv ??= parse(serverSchema, process.env);
  return serverEnv;
}
