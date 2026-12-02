export const TEST_DATABASE_URL =
  process.env.KINDWALL_TEST_DATABASE_URL ??
  "postgres://kindwall:kindwall@localhost:54330/kindwall_test";
