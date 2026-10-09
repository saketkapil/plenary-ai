/**
 * Validation utilities for Auth forms (Login, Register).
 */

// Standard RFC-compliant email regex
export const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Strict format for Gmail: alphanumeric username with optional non-consecutive dots, ending with @gmail.com
export const GMAIL_FORMAT_REGEX = /^[a-zA-Z0-9]+(\.[a-zA-Z0-9]+)*@gmail\.com$/i;

export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export function validateEmail(
  email: string,
  options: { isSignup?: boolean } = {}
): string | null {
  if (!email || !email.trim()) {
    return "Email address is required";
  }
  const trimmed = email.trim();

  // If the user attempts to enter a Gmail address (domain contains gmail or googlemail)
  const atIndex = trimmed.indexOf("@");
  if (atIndex !== -1) {
    const domain = trimmed.slice(atIndex + 1).toLowerCase();
    if (domain.includes("gmail") || domain.includes("googlemail")) {
      if (!GMAIL_FORMAT_REGEX.test(trimmed)) {
        return "Enter a valid Gmail address.";
      }
    }
  }

  if (!EMAIL_REGEX.test(trimmed)) {
    return "Please enter a valid email address";
  }

  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) {
    return "Password is required";
  }
  if (password.length < 8) {
    return "Password must be at least 8 characters long";
  }
  return null;
}

export function validatePasswordMatch(password: string, confirmPassword: string): string | null {
  if (!confirmPassword) {
    return "Please confirm your password";
  }
  if (password !== confirmPassword) {
    return "Passwords do not match";
  }
  return null;
}

export function validateFullName(name: string): string | null {
  if (!name || !name.trim()) {
    return "Full name is required";
  }
  if (name.trim().length < 2) {
    return "Full name must be at least 2 characters";
  }
  return null;
}

export function validateLoginForm(email: string, password: string): ValidationResult {
  const errors: Record<string, string> = {};

  const emailError = validateEmail(email, { isSignup: false });
  if (emailError) errors.email = emailError;

  if (!password) errors.password = "Password is required";

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateRegisterForm(
  fullName: string,
  email: string,
  password: string,
  confirmPassword: string
): ValidationResult {
  const errors: Record<string, string> = {};

  const nameError = validateFullName(fullName);
  if (nameError) errors.fullName = nameError;

  const emailError = validateEmail(email, { isSignup: true });
  if (emailError) errors.email = emailError;

  const passwordError = validatePassword(password);
  if (passwordError) errors.password = passwordError;

  const matchError = validatePasswordMatch(password, confirmPassword);
  if (matchError) errors.confirmPassword = matchError;

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

