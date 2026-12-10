export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Use the server's /api/oauth/login so the server builds the correct OAuth redirect URL
export const getLoginUrl = () => {
  return `${window.location.origin}/api/oauth/login`;
};
