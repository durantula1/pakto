/** The name of an account made without one (sign-up on a large screen), until onboarding asks for it. */
export function placeholderName(email: string) {
  return email.split("@")[0]!;
}
