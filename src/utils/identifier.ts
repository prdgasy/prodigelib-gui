/**
 * Converts any user-facing name into a valid Minecraft identifier.
 *
 * Color codes and accents are removed, the string is lower-cased, spaces
 * become underscores and unsupported characters are stripped.
 */
export function toResourceId(value: string): string {
	return value
		.replace(/§./g, '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.trim()
		.toLowerCase()
		.replace(/\s+/g, '_')
		.replace(/[^a-z0-9_.\-/]/g, '');
}
