/**
 * ЕИК / БУЛСТАТ: 9 digits for a company, 13 for a branch. The last digit is a checksum (Закон за регистър
 * БУЛСТАТ, приложение), so a typo is caught before anything is looked up.
 */
function checkDigit(digits: number[], first: number[], second: number[]) {
  const sum = (weights: number[]) =>
    weights.reduce(
      (total, weight, index) => total + digits[index]! * weight,
      0,
    ) % 11;
  const value = sum(first);
  if (value !== 10) return value;
  const again = sum(second);
  return again === 10 ? 0 : again;
}

export function normalizeEik(value: string) {
  return value.replace(/^BG/i, "").replace(/[\s.-]/g, "");
}

export function isValidEik(value: string) {
  const eik = normalizeEik(value);
  if (!/^\d{9}(\d{4})?$/.test(eik)) return false;
  const digits = [...eik].map(Number);
  const ninth = checkDigit(
    digits,
    [1, 2, 3, 4, 5, 6, 7, 8],
    [3, 4, 5, 6, 7, 8, 9, 10],
  );
  if (ninth !== digits[8]) return false;
  if (eik.length === 9) return true;
  const tail = digits.slice(8, 12);
  return checkDigit(tail, [2, 7, 3, 5], [4, 9, 5, 7]) === digits[12];
}
