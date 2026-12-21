import { KeyboardEvent } from "react";

/** Keys that make no sense in a quantity/price box (sign and exponent). */
export const blockSignKeys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "-" || e.key === "+" || e.key === "e" || e.key === "E") e.preventDefault();
};

/**
 * Cleans what was typed into a numeric box: a negative (or zero when `min` is 1)
 * is replaced by `min`; an empty box stays empty so the user can retype.
 */
export const clampInput = (raw: string, min = 0, max?: number): string => {
    if (raw === "" || raw === ".") return raw;
    const n = Number(raw);
    if (Number.isNaN(n)) return "";
    if (n < min) return String(min);
    if (max !== undefined && max > 0 && n > max) return String(max);
    return raw;
};

/** Props shared by every non-negative number input. */
export const numberProps = (min = 0) => ({
    min,
    onKeyDown: blockSignKeys,
    onWheel: (e: React.WheelEvent<HTMLInputElement>) => (e.target as HTMLInputElement).blur(),
});
