/* eslint-disable @typescript-eslint/no-namespace */
import * as fs from 'fs';
import { join } from 'path';
import z, { ZodObject } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string(),
  APPLICATION_NAME: z.string(),
  SMTP_HOST: z.string(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string(),
  SMTP_PASS: z.string(),
  SMTP_FROM: z.string(),
  PORTAL_URL: z.string(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter pelo menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('1d'),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  ASSETS_BASE_URL: z.string().url().optional(),
  CONTACT_EMAIL: z.string().email().optional(),
  // Geocodificação de endereços (TomTom). Opcional: sem a key o geocoding
  // apenas não preenche coordenadas (degrada sem erro).
  TOMTOM_API_KEY: z.string().optional(),
  TOMTOM_GEOCODE_URL: z.string().url().optional(),
  // Link do questionário de satisfação (Google Forms). Opcional: sem ela usa o default do código.
  SURVEY_FORM_URL: z.string().url().optional(),
  // Agente de relatórios (Claude API). Sem a key o agente fica indisponível
  // (o endpoint responde 503); o resto da API não depende dela.
  ANTHROPIC_API_KEY: z.string().optional(),
  // Modelo do agente. Por omissão claude-opus-5-5.
  REPORT_AGENT_MODEL: z.string().optional(),
  // "false" desliga o agente sem retirar a key.
  REPORT_AGENT_ENABLED: z.enum(['true', 'false']).optional(),
});

export function getConfigValidation(env: Record<string, string>) {
  if (env.NODE_ENV === 'test') return { test: true };
  let schema: ZodObject<Record<string, any>> = envSchema;
  if (env.NODE_ENV === 'development') {
    validateEnvFiles();
    schema = envSchema.strict();
  }
  return schema.parse(env);
}

function validateEnvFiles() {
  // Resolve a partir da raiz do projeto (cwd) — funciona tanto rodando via
  // ts-node quanto compilado em dist/ (onde __dirname aponta para dist/src/config).
  const getEnvKeys = (fileName: string) => {
    const dotEnv = fs.readFileSync(join(process.cwd(), fileName), 'utf-8');
    const regex = /^(?!#)([A-Za-z_][A-Za-z0-9_]*)=/gm;
    const dotEnvVars = dotEnv.match(regex)!;
    const dotEnvKeys = dotEnvVars.map((match) => match.replace(/=.*$/, ''));
    return dotEnvKeys;
  };
  const envKeys = getEnvKeys('.env');
  const exampleEnvKeys = getEnvKeys('.env.example');
  const missingKeys = envKeys.filter((key) => !exampleEnvKeys.includes(key));
  if (missingKeys.length > 0) {
    throw new Error(`Missing keys in .env.example file: ${missingKeys.join(', ')}`);
  }
}

export type EnvSchemaType = z.infer<typeof envSchema>;

declare global {
  namespace NodeJS {
    interface ProcessEnv extends EnvSchemaType {}
  }
}
