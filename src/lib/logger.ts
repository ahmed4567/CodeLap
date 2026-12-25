type Level = "debug" | "info" | "warn" | "error";

const LEVEL_WEIGHT: Record<Level, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const MIN_LEVEL = (() => {
  const raw = process.env.LOG_LEVEL as Level | undefined;
  return raw && raw in LEVEL_WEIGHT ? LEVEL_WEIGHT[raw] : LEVEL_WEIGHT.info;
})();

export type LoggerContext = Record<string, unknown>;

function write(level: Level, message: string, context?: LoggerContext) {
  if (LEVEL_WEIGHT[level] < MIN_LEVEL) return;

  if (process.env.NODE_ENV === "production") {
    // Structured single-line JSON for log aggregation.
    console[level === "debug" ? "log" : level](
      JSON.stringify({
        level,
        message,
        context: context ?? {},
        timestamp: new Date().toISOString(),
      }),
    );
    return;
  }

  const suffix =
    context && Object.keys(context).length > 0
      ? ` ${JSON.stringify(context)}`
      : "";
  console[level](`[${level}] ${message}${suffix}`);
}

export const logger = {
  debug(message: string, context?: LoggerContext) {
    write("debug", message, context);
  },
  info(message: string, context?: LoggerContext) {
    write("info", message, context);
  },
  warn(message: string, context?: LoggerContext) {
    write("warn", message, context);
  },
  error(message: string, context?: LoggerContext) {
    write("error", message, context);
  },
  child(bindings: LoggerContext) {
    const merged = (message: string, context?: LoggerContext) =>
      write("info", message, { ...bindings, ...context });
    return {
      debug: (message: string, context?: LoggerContext) =>
        write("debug", message, { ...bindings, ...context }),
      info: (message: string, context?: LoggerContext) =>
        write("info", message, { ...bindings, ...context }),
      warn: (message: string, context?: LoggerContext) =>
        write("warn", message, { ...bindings, ...context }),
      error: (message: string, context?: LoggerContext) =>
        write("error", message, { ...bindings, ...context }),
      log: merged,
    };
  },
};
