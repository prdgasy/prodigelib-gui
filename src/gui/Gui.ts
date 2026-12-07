import {
	Macro as $,
	_,
	abs,
	Data,
	type DataPointClass,
	execute,
	forceload,
	functionCmd,
	ItemPredicate,
	kill,
	Label,
	type LabelClass,
	MCFunction,
	NBT,
	type NonEmptyString,
	Objective,
	type ObjectiveClass,
	rel,
	type Score,
	scoreboard,
	Selector,
	setblock,
	summon,
	tellraw,
	tp,
	Variable,
} from 'sandstone';
import type { VectorClass } from 'sandstone/variables';
import {
	CLICK_ARGUMENT_STORAGE,
	FILL_ARGUMENT_STORAGE,
	GUI_STORAGE,
	PAGE_ARGUMENT_KEY,
	PACK_NAMESPACE,
	SHULKER_BOX_BASE_COORDINATE,
	SHULKER_BOX_BLOCK,
	SHULKER_BOX_DROP_TOOL,
	guiFunctionPath,
	guiItemMarkerPath,
	guiLabelName,
	guiObjectiveName,
} from '../config';
import type { GuiElement, MCFunctionHandle } from '../core/types';
import { registerShulkerBoxLootTable } from '../resources/shulkerBoxLootTable';
import { toResourceId as toIdentifier } from '../utils/identifier';
import { Page, type PageOptions } from './Page';

/**
 * A chest-minecart based GUI.
 *
 * Each GUI owns a hidden shulker box used as an item buffer, a label used to
 * find its entity and a set of objectives used to link a player to a GUI.
 */
export class Gui {
	public static readonly instances: Gui[] = [];
	private static nextInstanceId = 0;

	/** Namespace of the datapack that embeds this library. */
	public static readonly ns = PACK_NAMESPACE;

	/** Storage root holding the macro arguments of every GUI. */
	public static readonly storage = GUI_STORAGE;

	public readonly title: string;
	public readonly name: string;
	public readonly data: DataPointClass;
	public readonly pageScore: Score;
	public readonly linkId: ObjectiveClass;
	public readonly trigger: Score;
	public readonly tag: LabelClass;

	public readonly pages: Page[] = [];
	public readonly pageNames = new Set<string>();
	public readonly pageMap = new Map<string, number>();

	/** X/Z coordinate of the hidden shulker box owned by this GUI. */
	public readonly shulkerBoxX: number;

	private readonly shulkerBoxPos: VectorClass<[`${number}`, `${number}`, `${number}`]>;
	private readonly currentItems = Data('entity', '@s', 'Items');

	private fillDispatcher?: MCFunctionHandle;
	private clickDispatcher?: MCFunctionHandle;
	private closeFunction?: MCFunctionHandle;
	private readonly switchFunctions = new Map<string, MCFunctionHandle>();

	private nextPageId = 0;

	constructor(name?: string, triggerCommandString?: string, chatLog = false) {
		const instanceId = Gui.nextInstanceId++;
		Gui.instances.push(this);

		this.title = name ?? `§dMenu ${instanceId}`;
		this.name = toIdentifier(this.title);
		this.shulkerBoxX = SHULKER_BOX_BASE_COORDINATE + instanceId;
		this.shulkerBoxPos = abs(this.shulkerBoxX, 0, this.shulkerBoxX);

		this.data = GUI_STORAGE.select(this.name);
		this.trigger = this.defineTrigger(triggerCommandString);
		this.pageScore = Objective.create(guiObjectiveName(this.name, 'page'))('@s');
		this.linkId = Objective.create(guiObjectiveName(this.name, 'id'));
		this.tag = Label(guiLabelName(this.name) as NonEmptyString);

		this.findLinkedEntities();
		this.defineLoadFunction(chatLog);
	}

	// == SETUP ==

	private defineTrigger(triggerCommandString?: string): Score {
		const commandName = triggerCommandString ?? this.name;
		const trigger = Objective.create(commandName, 'trigger')('@s');

		MCFunction(guiFunctionPath(this.name, 'trigger'), () => {
			execute.as('@a').at('@s').run(() => {
				_.if(trigger, () => {
					trigger.reset();
					this.summon();
				});

				scoreboard.players.enable(trigger);
			});
		}, { runEveryTick: true });

		return trigger;
	}

	private defineLoadFunction(chatLog: boolean): void {
		MCFunction(guiFunctionPath(this.name, 'load'), () => {
			forceload.add([this.shulkerBoxX, this.shulkerBoxX]);
			setblock(this.shulkerBoxPos, SHULKER_BOX_BLOCK);

			if (chatLog) {
				tellraw('@a', `§e[GUI/${this.name}] Loaded`);
			}
		}, { runOnLoad: true });
	}

	private findLinkedEntities(): void {
		MCFunction(guiFunctionPath(this.name, 'find_linked_entities'), () => {
			const linkedEntities = Selector('@e', {
				type: 'chest_minecart',
				tag: [this.tag],
			});

			execute.as('@a').at('@s').as(linkedEntities).run(() => {
				_.if(this.linkId('@p')['=='](this.linkId('@s')), () => {
					this.loop();
				});
			});
		}, { runEveryTick: true });
	}

	// == TICK LOOP ==

	private loop(): void {
		execute.at('@s').run(() => {
			_.if(_.not(Selector('@p', { distance: [0, 1] })), () => {
				this.close();
			});
		});

		this.returnItems();
		this.detectClick();
	}

	private returnItems(): void {
		Data('block', this.shulkerBoxPos, 'Items')
			.set(this.currentItems)
			.select(guiItemMarkerPath(this.name))
			.remove();

		const returnedItemCount = Variable(0);

		execute.store.result(returnedItemCount).run.loot.give('@p')
			.mine(this.shulkerBoxPos, SHULKER_BOX_DROP_TOOL);

		_.if(returnedItemCount, () => {
			this.refresh();
		});
	}

	private detectClick(): void {
		const clearedItemCount = Variable(0);
		const guiItem = ItemPredicate('*').match('minecraft:custom_data', {
			[this.name]: NBT.byte(1),
		});

		execute.store.result(clearedItemCount).run.clear('@p', guiItem);

		_.if(clearedItemCount, () => {
			this.onClick();
			this.refresh();
		});
	}

	// == PAGE DISPATCHERS ==

	private getFillDispatcher(): MCFunctionHandle {
		this.fillDispatcher ??= MCFunction(guiFunctionPath(this.name, 'find'), () => {
			$.functionCmd($`${Page.getFunctionPath(this, this.pageScore, 'fill')}`);
		});

		return this.fillDispatcher;
	}

	private getClickDispatcher(): MCFunctionHandle {
		this.clickDispatcher ??= MCFunction(guiFunctionPath(this.name, 'on_click'), () => {
			$.functionCmd($`${Page.getFunctionPath(this, this.pageScore, 'click')}`);
		});

		return this.clickDispatcher;
	}

	private getCloseFunction(): MCFunctionHandle {
		this.closeFunction ??= MCFunction(guiFunctionPath(this.name, 'close'), () => {
			this.linkId('@p').reset();
			tp(rel(0, -1000, 0));
			kill('@s');
		});

		return this.closeFunction;
	}

	private getSwitchFunction(pageName: string): MCFunctionHandle {
		let switchFunction = this.switchFunctions.get(pageName);

		if (!switchFunction) {
			switchFunction = MCFunction(guiFunctionPath(this.name, 'switch', pageName), () => {
				if (!this.pageNames.has(pageName)) {
					throw new Error(
						`Page "${pageName}" not found in GUI "${this.name}". ` +
						`Did you forget to call registerPage() for this page?`,
					);
				}

				const pageId = this.pageMap.get(pageName);

				if (pageId === undefined) {
					throw new Error(
						`Page "${pageName}" has no id in GUI "${this.name}".`,
					);
				}

				this.pageScore.set(pageId);
				this.refresh();
			});

			this.switchFunctions.set(pageName, switchFunction);
		}

		return switchFunction;
	}

	private refresh() {
		this.currentItems.remove();
		FILL_ARGUMENT_STORAGE.select(PAGE_ARGUMENT_KEY).set(this.pageScore);

		return functionCmd(this.getFillDispatcher(), 'with', FILL_ARGUMENT_STORAGE);
	}

	private onClick() {
		CLICK_ARGUMENT_STORAGE.select(PAGE_ARGUMENT_KEY).set(this.pageScore);

		return functionCmd(this.getClickDispatcher(), 'with', CLICK_ARGUMENT_STORAGE);
	}

	// == PUBLIC API ==

	/** Closes the GUI running as the linked entity. */
	public close() {
		return this.getCloseFunction()();
	}

	/** Summons the GUI entity in front of the executing player. */
	public summon(): void {
		const isFree = _.and(
			_.not(_.block(rel(0, 0, 0), 'minecraft:hopper')),
			_.not(Selector('@e', {
				type: 'chest_minecart',
				tag: [this.tag],
				distance: [0, 1],
			})),
		);

		const newEntityTag = Label('this');

		_.if(isFree, () => {
			summon(
				'chest_minecart',
				rel(0, 1, 0),
				{
					Tags: [this.tag, newEntityTag],
					Silent: true,
					Invulnerable: true,
					NoGravity: true,
					CustomName: this.title,
				},
			);

			const nextLinkId = this.linkId('.global').add(1);
			const playerId = this.linkId('@s');
			const gui = Selector('@e', { limit: 1, tag: [this.tag, newEntityTag] });
			const guiId = this.linkId(gui);

			playerId.set(guiId.set(nextLinkId));

			execute.as(gui).run(() => {
				this.pageScore.set(0);
				this.refresh();
			});

			newEntityTag(gui).remove();
		}).else.run.tellraw('@s', 'No space, or too close to another GUI');
	}

	/** Switches the GUI of the linked entity to another page. */
	public switch(page: string | Page) {
		const pageName = toIdentifier(typeof page === 'string' ? page : page.getName());

		return this.getSwitchFunction(pageName)();
	}

	public createPage(name: string, objects?: GuiElement[], options?: PageOptions): Page {
		return new Page(this, name, objects, options);
	}

	public registerPage(page: Page): Page;
	public registerPage(name: string, objects?: GuiElement[], options?: PageOptions): Page;
	public registerPage(
		pageOrName: Page | string,
		objects?: GuiElement[],
		options?: PageOptions,
	): Page {
		const page = typeof pageOrName === 'string'
			? this.createPage(pageOrName, objects, options)
			: pageOrName;

		if (!this.pages.includes(page)) {
			this.pages.push(page);
		}

		this.pageNames.add(page.getName());
		this.pageMap.set(page.getName(), page.getId());

		page.fill();
		page.click();

		return page;
	}

	/** Reserves the next page id of this GUI. */
	public reservePageId(): number {
		return this.nextPageId++;
	}

	/** Converts a display name into a Minecraft-safe identifier. */
	public toResourceId(value: string): string {
		return toIdentifier(value);
	}

	/** @deprecated Use {@link toResourceId}. */
	public static toResource(value: string): string {
		return toIdentifier(value);
	}

	/**
	 * Removes every objective, storage entry and forceload owned by the
	 * registered GUIs.
	 */
	public static uninstall(): void {
		for (const gui of Gui.instances) {
			scoreboard.objectives.remove(gui.trigger.objective);
			scoreboard.objectives.remove(gui.pageScore.objective);
			scoreboard.objectives.remove(gui.linkId);
			GUI_STORAGE.select(gui.name).remove();
			forceload.remove([gui.shulkerBoxX, gui.shulkerBoxX]);
		}

		FILL_ARGUMENT_STORAGE.remove();
		CLICK_ARGUMENT_STORAGE.remove();
	}
}

registerShulkerBoxLootTable();
