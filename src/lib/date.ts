const long = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });

const exact = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

/** "24 Dec 2026, 08:18 UTC". For admins, who compare it with logs. */
export const exactTime = (value: string) => `${exact.format(new Date(value))} UTC`;

/** "24 December 2026". The same for everyone, wherever they are. */
export const longDate = (value: string) => long.format(new Date(value));
