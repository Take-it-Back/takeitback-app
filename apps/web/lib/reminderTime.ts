// US state -> time zone, for sending texts and phone alerts only between 8am and 8pm local time.
export const STATE_TZ: Record<string, string> = {
  Alabama: "America/Chicago", Alaska: "America/Anchorage", Arizona: "America/Phoenix", Arkansas: "America/Chicago", California: "America/Los_Angeles",
  Colorado: "America/Denver", Connecticut: "America/New_York", Delaware: "America/New_York", "District of Columbia": "America/New_York", Florida: "America/New_York",
  Georgia: "America/New_York", Hawaii: "Pacific/Honolulu", Idaho: "America/Boise", Illinois: "America/Chicago", Indiana: "America/Indiana/Indianapolis",
  Iowa: "America/Chicago", Kansas: "America/Chicago", Kentucky: "America/New_York", Louisiana: "America/Chicago", Maine: "America/New_York",
  Maryland: "America/New_York", Massachusetts: "America/New_York", Michigan: "America/Detroit", Minnesota: "America/Chicago", Mississippi: "America/Chicago",
  Missouri: "America/Chicago", Montana: "America/Denver", Nebraska: "America/Chicago", Nevada: "America/Los_Angeles", "New Hampshire": "America/New_York",
  "New Jersey": "America/New_York", "New Mexico": "America/Denver", "New York": "America/New_York", "North Carolina": "America/New_York", "North Dakota": "America/Chicago",
  Ohio: "America/New_York", Oklahoma: "America/Chicago", Oregon: "America/Los_Angeles", Pennsylvania: "America/New_York", "Puerto Rico": "America/Puerto_Rico",
  "Rhode Island": "America/New_York", "South Carolina": "America/New_York", "South Dakota": "America/Chicago", Tennessee: "America/Chicago", Texas: "America/Chicago",
  Utah: "America/Denver", Vermont: "America/New_York", Virginia: "America/New_York", Washington: "America/Los_Angeles", "West Virginia": "America/New_York",
  Wisconsin: "America/Chicago", Wyoming: "America/Denver",
};

/** The person's time zone from their state; Pacific when unknown (the latest US mainland zone, so 8am is never too early). */
export const timeZoneForState = (state: string | null | undefined) => (state && STATE_TZ[state]) || "America/Los_Angeles";
