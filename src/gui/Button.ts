import { guiItemMarker } from '../config';
import type { Gui } from './Gui';
import { MacroArgument, MacroTemplate, type MacroValue } from '../core/macro';
import type { ItemId, MCFunctionHandle } from '../core/types';

/** Text shown on a button, optionally resolved at runtime. */
type ButtonText = MacroValue<string>;

/** Click handler of a button. */
export type ButtonClickHandler = MCFunctionHandle | (() => void);

/**
 * A clickable item placed inside a GUI slot.
 *
 * Every field accepts a macro value, so a button can be built from values that
 * are only known at runtime (a score, a data point, ...).
 */
export class Button {
	public id: MacroValue<ItemId>;
	public slot?: MacroValue<number>;
	public count: MacroValue<number>;
	public name: ButtonText;
	public lore: ButtonText[];
	public components: string[];
	public onClick?: ButtonClickHandler;

	/** GUI owning this button. Set the first time the button is placed. */
	public parentGui?: Gui;

	private readonly macroArguments: MacroArgument[] = [];

	constructor(
		id: MacroValue<ItemId>,
		slot?: MacroValue<number>,
		name?: ButtonText,
		lore?: ButtonText[],
		onClick?: ButtonClickHandler,
		count?: MacroValue<number>,
		components?: string[],
	) {
		this.id = id;
		this.slot = slot;
		this.count = count ?? 1;
		this.name = name ?? id;
		this.lore = lore ?? [];
		this.components = components ?? [];
		this.onClick = onClick;

		this.collectMacros();
	}

	/** Links this button to its GUI and marks its item with the GUI id. */
	public attachOwner(gui: Gui): void {
		if (this.parentGui) {
			return;
		}

		this.parentGui = gui;
		this.components.push(guiItemMarker(gui.name));
	}

	public getParentGui(): Gui | undefined {
		return this.parentGui;
	}

	/** @deprecated Use {@link getParentGui}. */
	public getparentGui(): Gui | undefined {
		return this.parentGui;
	}

	public getMacroArguments(): MacroArgument[] {
		return this.macroArguments;
	}

	public hasMacro(): boolean {
		return this.macroArguments.length > 0;
	}

	/** Adds a macro argument that was discovered after construction. */
	public injectMacro(argument: MacroArgument): void {
		if (!this.macroArguments.includes(argument)) {
			this.macroArguments.push(argument);
		}
	}

	private collectMacros(): void {
		const values: unknown[] = [
			this.id,
			this.slot,
			this.count,
			this.name,
			...this.lore,
		];

		for (const value of values) {
			for (const argument of extractMacroArguments(value)) {
				this.injectMacro(argument);
			}
		}
	}

	/**
	 * Converts a text field into a JSON text component.
	 *
	 * A macro argument is injected as-is, which lets the caller provide a full
	 * JSON component from a score or a data point. Templates and plain strings
	 * are wrapped into a white, non-italic component.
	 */
	public resolveJSONText(text: ButtonText | ButtonText[]): string {
		if (Array.isArray(text)) {
			return text.map(component => this.resolveJSONText(component)).join(',');
		}

		if (text instanceof MacroArgument) {
			return text.toString();
		}

		const value = text instanceof MacroTemplate ? text.toString() : String(text);

		return `{text: "${escapeJsonText(value)}", italic: false, color: "white"}`;
	}

	/** Serializes the button into the item argument of `item replace`. */
	public toString(): string {
		const parameters: string[] = [];

		if (this.name) {
			parameters.push(`custom_name=${this.resolveJSONText(this.name)}`);
		}

		if (this.lore.length > 0) {
			parameters.push(`lore=[${this.resolveJSONText(this.lore)}]`);
		}

		parameters.push(...this.components);

		return `${this.id}[${parameters.join(',')}] ${this.count}`;
	}
}

function extractMacroArguments(value: unknown): MacroArgument[] {
	if (value instanceof MacroArgument) {
		return [value];
	}

	if (value instanceof MacroTemplate) {
		return value.getMacroArgs();
	}

	return [];
}

function escapeJsonText(value: string): string {
	return value
		.replaceAll('\\', '\\\\')
		.replaceAll('"', '\\"')
		.replaceAll('\n', '\\n')
		.replaceAll('\r', '\\r')
		.replaceAll('\t', '\\t');
}
