# @prodigelib/gui

Bibliothèque [Sandstone](https://sandstone.dev) pour créer des interfaces graphiques
(chest_minecart) dans des datapacks Minecraft.

## Commandes

```bash
bun dev:build    # Compile le datapack dans .sandstone/output/
bun dev:watch    # Recompile à chaque modification
bunx tsc --noEmit # Vérifie les types
```

## Architecture

```
src/
├── config.ts                  # Namespace, stockages, objectifs, marqueurs, shulker box
├── core/
│   ├── macro.ts               # MacroArgument, MacroTemplate, GuiMacro/macro
│   └── types.ts               # Types publics (MCFunctionHandle, ItemId, GuiElement, ...)
├── gui/
│   ├── Gui.ts                 # Entité GUI, boucle de tick, clics, pages, uninstall
│   ├── Page.ts                # Remplissage + détection de clic d'une page
│   └── Button.ts              # Sérialisation d'un item cliquable (+ macros)
├── resources/
│   └── shulkerBoxLootTable.ts # Loot table du shulker box utilisé comme buffer
├── utils/
│   └── identifier.ts          # Normalisation des noms en identifiants Minecraft
└── test.ts                    # Exemple / point d'entrée de build
index.ts                       # Barrel public de la bibliothèque
```

## Exemple

```ts
import { say } from 'sandstone';
import { Button, Gui, GuiMacro } from '@prodigelib/gui';

const menu = new Gui('menu', 'cmd');
const main = menu.createPage('main');

main.add(() => {
	main.emit(new Button('stone', 4, 'Cliquer', ['Ligne de description'], () => say('hello')));
});

menu.registerPage(main);
menu.registerPage(menu.createPage('second'));

// Plus tard, dans une fonction :
// menu.switch('second');
```

Les champs `id`, `slot`, `count`, `name` et `lore` acceptent une valeur statique ou
un `GuiMacro(...)` / un template `` GuiMacro`...` `` pour être résolus à
l'exécution via les macros Minecraft.

## Vérification

Après `bun dev:build`, le pack généré se trouve dans `.sandstone/output/`.
Les fonctions de la bibliothèque sont sous
`data/prodigelib-gui/function/__lib/gui/<nom-du-gui>/` et suivent la structure
définie dans `src/test.ts`.
