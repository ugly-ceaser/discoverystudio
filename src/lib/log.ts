// Production writes one JSON object per line. Development writes short lines.
// Secrets and client answers are redacted by field name before writing.

type Level = "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const PRIVATE_KEY =
  /pass(word)?|secret|token|authorization|cookie|api[-_]?key|otp|original_?text|answer|quote|link/i;

export function serializeError(error: unknown) {
  if (!(error instanceof Error)) return { message: String(error) };
  return {
    name: error.name,
    message: error.message,
    stack: error.stack?.split("\n").slice(0, 8).join("\n"),
  };
}

export function redact(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Error) return serializeError(value);
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => {
      // Counts such as input_tokens are useful and harmless.
      const hide = PRIVATE_KEY.test(k) && typeof v !== "number" && typeof v !== "boolean";
      return [k, hide ? "[redacted]" : redact(v, depth + 1)];
    }),
  );
}

function write(level: Level, event: string, fields: Fields = {}) {
  const safe = redact(fields) as Fields;
  const sink = level === "info" ? console.log : console.error;
  if (process.env.NODE_ENV === "production") {
    sink(JSON.stringify({ ...safe, ts: new Date().toISOString(), level, event }));
  } else {
    sink(`${level.toUpperCase()} [${event}] ${JSON.stringify(safe)}`);
  }
}

export const log = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
};
