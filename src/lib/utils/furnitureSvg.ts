import { drawFurnitureIcon } from './furnitureIcons';
import { canvasSymbolSvg } from './canvasSymbolSvg';
import type { CustomModelDoors } from '$lib/models/types';
import { drawFurnitureDoors } from './furnitureDoors';

export function furnitureSvg(catalogId: string, width: number, depth: number, color: string, doors?: CustomModelDoors): string {
  return canvasSymbolSvg(context => { drawFurnitureIcon(context,catalogId,width,depth,color,color); if (doors) drawFurnitureDoors(context,width,depth,doors); });
}
