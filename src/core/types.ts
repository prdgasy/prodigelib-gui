import type { give, MCFunction, playsound } from 'sandstone';
import type { MacroValue } from './macro';
import type { Button } from '../gui/Button';

/** A generated Minecraft function. */
export type MCFunctionHandle = ReturnType<typeof MCFunction>;

/** Any item identifier accepted by the `give` command. */
export type ItemId = Parameters<typeof give>[1];

/** Any sound accepted by the `playsound` command. */
export type SoundEvent = Parameters<typeof playsound>[0];

/** JSON text used for item names and lore. */
export type StyledText = {
	text: MacroValue<string>;
	color?: MacroValue<string>;
	italic?: MacroValue<boolean>;
	bold?: MacroValue<boolean>;
};

/** Custom handlers that can run while a page is filled or clicked. */
export type GuiElementHooks = {
	fill?: () => void;
	click?: () => void;
};

/** Everything a page can contain. */
export type GuiElement = Button | (() => void) | GuiElementHooks;

/** Backwards-compatible alias for {@link GuiElement}. */
export type GuiObject = GuiElement;

/** Backwards-compatible alias for {@link ItemId}. */
export type Item = ItemId;
