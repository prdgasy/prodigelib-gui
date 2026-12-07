import { DataPointClass, Score } from 'sandstone';

/** Runtime values that can be passed to a macro. */
export type MacroSource = Score | DataPointClass;

/** A value that may be resolved at runtime through a macro. */
export type MacroValue<T> = T | MacroArgument | MacroTemplate;

/**
 * A single value injected in a macro function.
 *
 * The generated command contains `$(<key>)` and the caller writes the
 * actual value in the storage under the same key before invoking the
 * function.
 */
export class MacroArgument {
	private static nextId = 0;

	public readonly key: string;
	private readonly resolveValue: () => MacroSource;

	constructor(value: MacroSource) {
		this.key = `macro_arg_${MacroArgument.nextId++}`;
		this.resolveValue = () => value;
	}

	public getValue(): MacroSource {
		return this.resolveValue();
	}

	public toString(): string {
		return `$(${this.key})`;
	}
}

/** A template literal containing one or more macro arguments. */
export class MacroTemplate {
	public readonly strings: readonly string[];
	public readonly values: readonly unknown[];

	constructor(strings: readonly string[], values: readonly unknown[]) {
		this.strings = strings;
		this.values = values;
	}

	/** Every macro argument referenced by the template, without duplicates. */
	public getMacroArgs(): MacroArgument[] {
		const macroArguments: MacroArgument[] = [];

		const collect = (value: unknown): void => {
			if (value instanceof MacroArgument) {
				if (!macroArguments.includes(value)) {
					macroArguments.push(value);
				}
				return;
			}

			if (value instanceof MacroTemplate) {
				for (const argument of value.getMacroArgs()) {
					if (!macroArguments.includes(argument)) {
						macroArguments.push(argument);
					}
				}
			}
		};

		for (const value of this.values) {
			collect(value);
		}

		return macroArguments;
	}

	public toString(): string {
		let result = this.strings[0] ?? '';

		for (let index = 0; index < this.values.length; index++) {
			result += String(this.values[index]);
			result += this.strings[index + 1] ?? '';
		}

		return result;
	}
}

function isMacroSource(value: unknown): value is MacroSource {
	return value instanceof Score || value instanceof DataPointClass;
}

/**
 * Creates a macro value that will be resolved at runtime.
 *
 * ```ts
 * const slot = GuiMacro(score);
 * const title = GuiMacro`Slot ${slot}`;
 * ```
 */
export function GuiMacro(strings: TemplateStringsArray, ...values: unknown[]): MacroTemplate;
export function GuiMacro(value: MacroSource): MacroArgument;
export function GuiMacro(
	stringsOrValue: TemplateStringsArray | MacroSource,
	...values: unknown[]
): MacroTemplate | MacroArgument {
	if (isMacroSource(stringsOrValue)) {
		return new MacroArgument(stringsOrValue);
	}

	const convertedValues = values.map(value =>
		isMacroSource(value) ? new MacroArgument(value) : value,
	);

	return new MacroTemplate(stringsOrValue, convertedValues);
}

/** Short alias for {@link GuiMacro}. */
export const macro = GuiMacro;

/** Backwards-compatible alias for {@link MacroValue}. */
export type Macroable<T> = MacroValue<T>;
