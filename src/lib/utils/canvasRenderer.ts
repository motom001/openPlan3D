/**
 * Canvas rendering functions for the floor plan editor, one module per layer:
 * walls, openings, rooms, furniture and hints, on shared wall geometry. All functions
 * are pure: they take the canvas state and data and render. Import from here or a layer.
 */
export { wallEdgeInsets, wallLength, wallPointAt, wallTangentAt } from './canvasGeometry';
export { drawFloorBelowGhost, drawGrid, drawSnapPoints, drawStairOpenings, drawWall, drawWallJoints } from './canvasLayerWalls';
export type { OpeningDistanceSpans } from './canvasLayerOpenings';
export { drawDoorDistanceDimensions, drawDoorOnWall, drawWindowDistanceDimensions, drawWindowOnWall, openingDistanceLineOffset } from './canvasLayerOpenings';
export { drawColumn, drawEntourageGhost, drawEntourageItem, drawEntourageItems, drawFurnitureItem, drawStair, drawTransformHandles, entourageAspect } from './canvasLayerFurniture';
export { drawAnnotation, drawAnnotations, drawGuides, drawHostMarks, drawMinimap, drawPersistedMeasurements, drawTextAnnotations } from './canvasLayerHints';
export { drawRoomFloorPattern, drawRooms, getRoomFill } from './canvasLayerRooms';
