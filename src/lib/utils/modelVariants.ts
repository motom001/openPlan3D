import type { CustomModelDef } from '$lib/models/types';

/** A look a placed custom model can switch to, and where its model comes from. */
export interface ModelLook {
  key: string;
  name: string;
  /** The project's own model for this look, when it was used before. */
  modelId?: string;
}

/**
 * The looks a placed custom model comes in (#203): those its host offers, in the host's order,
 * else those already kept in the project for the same object. Fewer than two → none to choose.
 */
export function modelLooks(models: CustomModelDef[] | undefined, modelId: string | undefined,
  hostVariants?: { key: string; name: string; sha256: string }[]): { current?: string; looks: ModelLook[] } {
  const model = models?.find(m => m.id === modelId);
  const group = model?.variant?.group;
  if (!model || !group) return { looks: [] };
  const own = (models ?? []).filter(m => m.variant?.group === group);
  const looks: ModelLook[] = hostVariants?.length
    ? hostVariants.map(v => ({ key: v.key, name: v.name, modelId: (own.find(m => m.sha256 === v.sha256) ?? own.find(m => m.variant!.key === v.key))?.id }))
    : own.map(m => ({ key: m.variant!.key, name: m.variant!.name, modelId: m.id }));
  return { current: model.variant!.key, looks: looks.length > 1 ? looks : [] };
}
