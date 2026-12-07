import {
	Macro as $,
	_,
	comment,
	Data,
	type DataPointClass,
	functionCmd,
	MCFunction,
	raw,
	type Score,
	Variable,
} from 'sandstone';
import { PACK_NAMESPACE, PAGE_ARGUMENT_KEY, guiFunctionPath } from '../config';
import type { GuiElement, MCFunctionHandle } from '../core/types';
import { Button } from './Button';
import type { Gui } from './Gui';

export type PageOptions = {
	paginated?: boolean;
	main?: boolean;
};

type PageContext = 'fill' | 'click';

/**
 * A single screen of a GUI.
 *
 * Every page generates two functions: one that fills the entity inventory and
 * one that detects which button was clicked.
 */
export class Page {
	private readonly parentGui: Gui;
	private readonly name: string;
	private readonly options: PageOptions;
	private readonly id: number;
	private readonly clicked = Variable(0);

	private fillFunction?: MCFunctionHandle;
	private clickFunction?: MCFunctionHandle;
	private fillMacroIndex = 0;
	private clickMacroIndex = 0;
	private context?: PageContext;

	public readonly objects: GuiElement[];

	constructor(parentGui: Gui, name?: string, objects?: GuiElement[], options?: PageOptions) {
		this.parentGui = parentGui;
		this.id = parentGui.reservePageId();
		this.name = name ? parentGui.toResourceId(name) : `page_${this.id}`;
		this.objects = objects ?? [];
		this.options = options ?? {};
	}

	public getId(): number {
		return this.id;
	}

	public getName(): string {
		return this.name;
	}

	public getObjects(): GuiElement[] {
		return this.objects;
	}

	public getOptions(): PageOptions {
		return this.options;
	}

	public add(...objects: GuiElement[]): Page {
		this.objects.push(...objects);
		return this;
	}

	/** Path of the fill or click function of a page. */
	public static getFunctionPath(gui: Gui, page: number | Score, context: PageContext): string {
		const base = guiFunctionPath(gui.name, 'pages');

		if (typeof page === 'number') {
			return `${base}/${page}/${context}`;
		}

		return `${PACK_NAMESPACE}:${base}/$(${PAGE_ARGUMENT_KEY})/${context}`;
	}

	/** Places a button in the current fill or click function. */
	public emit(button: Button): void {
		if (this.context === 'fill') {
			this.placeItem(button);
			return;
		}

		if (this.context === 'click' && button.onClick) {
			this.detectClick(button);
		}
	}

	// == FILL ==

	/** Builds the function that fills every button of this page. */
	public fill(): MCFunctionHandle {
		if (this.fillFunction) {
			return this.fillFunction;
		}

		this.fillFunction = MCFunction(Page.getFunctionPath(this.parentGui, this.id, 'fill'), () => {
			this.context = 'fill';

			for (const element of this.objects) {
				this.readFillElement(element);
			}

			this.context = undefined;
		});

		return this.fillFunction;
	}

	private readFillElement(element: GuiElement): void {
		if (element instanceof Button) {
			this.placeItem(element);
			return;
		}

		if (typeof element === 'function') {
			element();
			return;
		}

		element.fill?.();
	}

	public placeItem(button: Button): void {
		button.attachOwner(this.parentGui);

		if (button.slot === undefined) {
			throw new Error(
				`Missing slot parameter for button "${String(button.name)}" ` +
				`in page "${this.name}" of GUI "${this.parentGui.name}". ` +
				`A slot must be provided before the button can be placed.`,
			);
		}

		comment(`${this.parentGui.name}::${this.name}::fill -> ${button.name}(${button.slot})`);

		if (!button.hasMacro()) {
			raw(`item replace entity @s container.${button.slot} with ${button.toString()}`);
			return;
		}

		const macroFunction = MCFunction(
			guiFunctionPath(
				this.parentGui.name,
				'pages',
				this.id,
				'fill',
				`macro_${this.fillMacroIndex++}`,
			),
			() => {
				comment(
					`${this.parentGui.name}::${this.name}::fill::macro -> ` +
					`${button.name}(${button.slot})`,
				);
				raw(`$item replace entity @s container.${button.slot} with ${button.toString()}`);
			},
		);

		functionCmd(macroFunction, 'with', this.registerMacroArguments(button));
	}

	// == CLICK ==

	/** Builds the function that detects which button was clicked. */
	public click(): MCFunctionHandle {
		if (this.clickFunction) {
			return this.clickFunction;
		}

		this.clickFunction = MCFunction(Page.getFunctionPath(this.parentGui, this.id, 'click'), () => {
			this.context = 'click';
			this.clicked.set(0);

			for (const element of this.objects) {
				this.readClickElement(element);
			}

			this.context = undefined;
		});

		return this.clickFunction;
	}

	private readClickElement(element: GuiElement): void {
		if (element instanceof Button) {
			if (element.onClick) {
				this.detectClick(element);
			}

			return;
		}

		if (typeof element === 'function') {
			element();
			return;
		}

		element.click?.();
	}

	public detectClick(button: Button): void {
		button.attachOwner(this.parentGui);

		if (button.slot === undefined) {
			throw new Error(
				`Missing slot parameter for button "${String(button.name)}" ` +
				`in page "${this.name}" of GUI "${this.parentGui.name}".`,
			);
		}

		comment(`${this.parentGui.name}::${this.name}::click -> ${button.name}(${button.slot})`);

		_.if(_.not(this.clicked), () => {
			if (typeof button.slot === 'number') {
				const slotPath = `Items[{Slot:${button.slot}b}]`;

				_.if(_.not(_.data(Data('entity', '@s', slotPath))), () => {
					this.runClick(button);
				});

				return;
			}

			const macroFunction = MCFunction(
				guiFunctionPath(
					this.parentGui.name,
					'pages',
					this.id,
					'click',
					`macro_${this.clickMacroIndex++}`,
				),
				() => {
					comment(
						`${this.parentGui.name}::${this.name}::click::macro -> ` +
						`${button.name}(${button.slot})`,
					);

					$.execute.unless.data
						.entity('@s', `Items[{Slot:${button.slot}b}]`)
						.run(() => this.runClick(button));
				},
			);

			functionCmd(macroFunction, 'with', this.registerMacroArguments(button));
		});
	}

	private runClick(button: Button): void {
		button.onClick?.();
		this.clicked.set(1);
	}

	/** Stores the macro arguments of a button in the GUI storage. */
	private registerMacroArguments(button: Button): DataPointClass {
		const storage = this.parentGui.data.select(this.name);

		for (const argument of button.getMacroArguments()) {
			storage.select(argument.key).set(argument.getValue());
		}

		return storage;
	}
}
