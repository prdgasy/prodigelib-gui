import { LootTable } from 'sandstone';

let registered = false;

/**
 * Replaces the vanilla yellow shulker box loot table so the GUI can extract
 * the items stored inside its hidden buffer block.
 *
 * The override is registered only once, even if the library is imported from
 * several modules.
 */
export function registerShulkerBoxLootTable(): void {
	if (registered) {
		return;
	}

	registered = true;

	LootTable('minecraft:blocks/yellow_shulker_box', {
		type: 'minecraft:block',
		pools: [
			{
				rolls: 1,
				entries: [
					{
						type: 'minecraft:alternatives',
						children: [
							{
								type: 'minecraft:dynamic',
								name: 'minecraft:contents',
								condition: {
									type: 'minecraft:match_tool',
									predicate: {
										predicates: {
											'minecraft:custom_data': { drop_contents: 1 },
										},
									},
								},
							},
							{
								type: 'minecraft:item',
								name: 'minecraft:yellow_shulker_box',
								modifier: [
									{
										type: 'minecraft:copy_components',
										source: 'block_entity',
										include: [
											'minecraft:custom_name',
											'minecraft:lock',
											'minecraft:container_loot',
										],
									},
									{
										type: 'minecraft:set_contents',
										component: 'minecraft:container',
										entries: [
											{ type: 'minecraft:dynamic', name: 'minecraft:contents' },
										],
									},
								],
							},
						],
					},
				],
			},
		],
	});
}
