const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SPECIAL_CHAR_REGEX = /[^A-Za-z0-9\s]/;

export function validateEmail(email) {
  const trimmed = (email || "").trim();

  if (!trimmed) {
    return "Please enter your email address.";
  }

  if (!EMAIL_REGEX.test(trimmed)) {
    return "Please enter a valid email address.";
  }

  return "";
}

export function validatePassword(password, { trim = false } = {}) {
  const value = trim ? (password || "").trim() : password || "";

  if (!value.trim()) {
    return "Password is required.";
  }

  const hasMinLength = value.length >= 8;
  const hasSpecialChar = SPECIAL_CHAR_REGEX.test(value);

  if (!hasMinLength && !hasSpecialChar) {
    return "Password must be at least 8 characters long and contain at least one special character (e.g., @, #, $, !).";
  }

  if (!hasMinLength) {
    return "Password must be at least 8 characters long.";
  }

  if (!hasSpecialChar) {
    return "Password must contain at least one special character (e.g., @, #, $, !).";
  }

  return "";
}

const FREELANCER_ONLY_PREFIXES = [
  "/projects",
  "/my-proposals",
  "/manage-orders",
];

const CLIENT_ONLY_PREFIXES = ["/create-gig", "/my-projects", "/orders"];

function matchesRoutePrefix(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function getSafeRedirectPath(role, redirectTo, fallback = "/") {
  if (!redirectTo || typeof redirectTo !== "string") {
    return fallback;
  }

  const pathname = redirectTo.split(/[?#]/)[0];
  const isClient = role === "client" || role === "buyer";
  const isFreelancer = role === "freelancer" || role === "seller";

  if (
    isClient &&
    FREELANCER_ONLY_PREFIXES.some((prefix) =>
      matchesRoutePrefix(pathname, prefix)
    )
  ) {
    return "/";
  }

  if (
    isFreelancer &&
    CLIENT_ONLY_PREFIXES.some((prefix) =>
      matchesRoutePrefix(pathname, prefix)
    )
  ) {
    return "/";
  }

  return redirectTo;
}

