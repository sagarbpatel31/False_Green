// Public information sent to the proposer. Keep board code, benchmark cases,
// expected answers and test outcomes out of this module.
const transitContract = {
  clauses: [
    { id: "service-day", url: "https://gtfs.org/documentation/schedule/reference/#term-definitions",
      rule: "A service day can extend past midnight. Its stop times can have an hour of 24 or higher and still belong to that original service date." },
    { id: "service-removal", url: "https://gtfs.org/documentation/schedule/reference/#calendar_datestxt",
      rule: "A type 2 exception removes a service ID on the specified service date." },
    { id: "query-window", url: null,
      rule: "This board includes a departure exactly at the query instant and excludes one exactly at the end of the lookahead window." }
  ],
  interface: "One trip X runs on Friday November 27, 2026 only. Times are Portland civil time, away from DST changes. Choose its GTFS departure at minute precision (00:00 through 47:59). Choose queryMinute, the number of minutes since Friday midnight (0 to 2879), and windowMinutes (1 to 120). Both booleans predict whether X appears on the board: running is the prediction when Friday service runs, cancelled is the prediction when the same service date is removed. In either case true means present and false means absent. All other inputs stay fixed."
};
if (typeof module !== "undefined") module.exports = { transitContract };
