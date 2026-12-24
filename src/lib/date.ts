const long = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });

/** "24 December 2026". The same for everyone, wherever they are. */
export const longDate = (value: string) => long.format(new Date(value));
