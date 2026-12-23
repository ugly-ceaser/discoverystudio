import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Architecture rules. tests/lint-rules.test.ts proves they fire.
const noOpenAi = {
  group: ["openai", "openai/*"],
  message: "Only src/server/ai may talk to OpenAI, so every call is budgeted and logged.",
};
const noAiInEngine = {
  group: ["@/server/ai", "@/server/ai/*", "**/server/ai", "**/server/ai/*"],
  message: "The discovery engine decides state and stopping without AI.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [noOpenAi] }],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name=/^(signUp|signInWithOtp|resetPasswordForEmail|reauthenticate|inviteUserByEmail)$/]",
          message: "This makes Supabase send its own email. Use generateLink and server/email.",
        },
        {
          selector:
            "CallExpression[callee.property.name='resend'][callee.object.property.name='auth']",
          message: "This makes Supabase send its own email. Use generateLink and server/email.",
        },
        {
          selector:
            "CallExpression[callee.property.name='updateUser'] > ObjectExpression > Property[key.name='email']",
          message:
            "Changing email here makes Supabase send mail. Use generateLink and server/email.",
        },
      ],
    },
  },
  {
    files: ["src/server/ai/**/*.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  {
    files: ["src/features/discovery/{engine,limits}.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [noOpenAi, noAiInEngine] }] },
  },
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "src/lib/supabase/database.types.ts",
  ]),
]);

export default eslintConfig;
