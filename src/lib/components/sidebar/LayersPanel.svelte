<script lang="ts">
  import { t, locale } from '$lib/i18n';
  import { furnitureName, customModelName } from '$lib/i18n/furnitureNames';
  import { entourageLabels } from '$lib/i18n/entourageLabels';
  import { itemDetailLabels } from '$lib/i18n/itemDetailLabels';
  import { onDestroy } from 'svelte';
  import { currentProject, activeFloor, selectedElementId, selectedElementIds, selectedRoomId, detectedRoomsStore, layerVisibility, removeStaleRooms } from '$lib/stores/project';
  import { getCatalogItem } from '$lib/utils/furnitureCatalog';
  import { getEntourageDef } from '$lib/utils/entourageCatalog';
  import type { Floor, Point, Wall } from '$lib/models/types';
  import { getRoomPolygon, staleRooms } from '$lib/utils/roomDetection';
  import { planPlaces } from '$lib/utils/layerPlaces';
  import { projectSettings, formatArea, formatLength } from '$lib/stores/settings';
  import { catalogCategoryLabels } from '$lib/i18n/catalogCategories';

  let floor: Floor | null = $state(null);
  onDestroy(activeFloor.subscribe(f => { floor = f; }));

  let selId: string | null = $state(null);
  onDestroy(selectedElementId.subscribe(id => { selId = id; }));

  let vis = $state({ walls: true, doors: true, windows: true, furniture: true, stairs: true, columns: true, guides: true, measurements: true, annotations: true, textAnnotations: true, entourage: true, floorBelow: true });
  onDestroy(layerVisibility.subscribe(v => { vis = v; }));

  let { onclose }: { onclose?: () => void } = $props();

  /**
   * Which groups are open (#134). Groups start folded, so a long plan does not flood the panel;
   * furniture sub-groups start open inside their group. The choice is remembered in this browser.
   */
  const OPEN_KEY = 'o3d_elements_open';
  function readOpen(): Record<string, boolean> {
    try {
      const value = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }
  let open: Record<string, boolean> = $state(readOpen());
  const isOpen = (key: string) => open[key] ?? key.startsWith('furniture:');

  function toggle(key: string) {
    open[key] = !isOpen(key);
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(open)); } catch { /* the choice still holds for this session */ }
  }

  function toggleVisibility(cat: Category['key']) {
    layerVisibility.update(v => ({ ...v, [cat]: !v[cat] }));
  }

  function select(id: string, category: Category['key']) {
    if (!vis[category]) layerVisibility.update(v => ({ ...v, [category]: true }));
    selectedElementIds.set(new Set());
    selectedRoomId.set(null);
    selectedElementId.set(id);
  }

  /** Saved rooms the plan no longer uses: listed apart, with one button to remove them. */
  let stale = $derived(floor ? staleRooms(floor) : []);
  let rooms = $derived.by(() => {
    const leftOver = new Set(stale.map(room => room.id));
    const result = new Map((floor?.rooms ?? []).filter(room => !leftOver.has(room.id)).map(room => [room.id, room]));
    for (const room of $detectedRoomsStore) result.set(room.id, room);
    return [...result.values()];
  });

  interface Category {
    key: keyof typeof vis;
    label: string;
    icon: string;
    /** `place` says what and where, for screen readers and as a tooltip (#110). */
    items: { id: string; label: string; icon: string; place?: string }[];
    /** Furniture is split into sub-groups such as lights, kitchen and bathroom (#134). */
    groups?: { key: string; label: string; items: Category['items'] }[];
  }

  /** A room's name, else its type, else nothing: what the list calls it. */
  function roomName(room: { name?: string; details?: { roomType?: string | null } }): string | null {
    if (room.name?.trim()) return room.name.trim();
    const key = room.details?.roomType ? itemDetailLabels[room.details.roomType] : undefined;
    return key ? $t(key) : null;
  }

  let places = $derived.by(() => {
    if (!floor) return null;
    const walls = floor.walls;
    return planPlaces(walls, rooms.flatMap(room => {
      const name = roomName(room);
      return name ? [{ name, polygon: getRoomPolygon(room, walls) }] : [];
    }));
  });

  const length = (cm: number) => formatLength(cm, $projectSettings.units);
  /** "Kitchen", or "between Hall and Kitchen". */
  function beside(names: string[]): string | null {
    if (names.length >= 2) return $t('layers.between', { a: names[0], b: names[1] });
    return names[0] ?? null;
  }
  const inRoom = (p: Point) => { const room = places?.roomAt(p); return room ? $t('layers.inRoom', { room }) : null; };
  const join = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(', ');
  function wallPlace(w: Wall): string {
    const side = places?.side(w);
    return join([side ? $t(`layers.side.${side}`) : null, length(Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y)), beside(places?.roomsBeside(w) ?? [])]);
  }
  function openingPlace(o: { wallId: string; position: number; width: number }): string {
    const wall = floor?.walls.find(w => w.id === o.wallId);
    return join([length(o.width), wall ? beside(places?.roomsBeside(wall, o.position) ?? []) : null]);
  }

  let categories: Category[] = $derived.by(() => {
    if (!floor) return [];
    const cats: Category[] = [];

    cats.push({
      key: 'walls', label: $t('layers.walls'), icon: '🧱',
      items: floor.walls.map((w, i) => ({ id: w.id, label: $t('layers.wall', { number: i + 1 }), icon: '─', place: wallPlace(w) })),
    });

    cats.push({
      key: 'doors', label: $t('layers.doors'), icon: '🚪',
      items: floor.doors.map((d, i) => ({ id: d.id, label: $t('layers.door', { type: $t(`layers.value.${d.type}`), number: i + 1 }), icon: '🚪', place: openingPlace(d) })),
    });

    cats.push({
      key: 'windows', label: $t('layers.windows'), icon: '🪟',
      items: floor.windows.map((w, i) => ({ id: w.id, label: $t('layers.window', { type: $t(`layers.value.${w.type}`), number: i + 1 }), icon: '🪟', place: openingPlace(w) })),
    });

    const furnitureGroups = new Map<string, { key: string; label: string; items: Category['items'] }>();
    const furnitureItems = floor.furniture.map((fi) => {
      const cat = getCatalogItem(fi.catalogId);
      const item = { id: fi.id, label: customModelName(fi, $currentProject) ?? furnitureName(fi.catalogId, $locale), icon: cat?.icon ?? '📦', place: inRoom(fi.position) ?? undefined };
      const group = cat?.category ?? 'Imported';
      if (!furnitureGroups.has(group)) {
        const labelKey = catalogCategoryLabels[group];
        furnitureGroups.set(group, { key: `furniture:${group}`, label: labelKey ? $t(labelKey) : group, items: [] });
      }
      furnitureGroups.get(group)!.items.push(item);
      return item;
    });
    cats.push({
      key: 'furniture', label: $t('layers.furniture'), icon: '🪑', items: furnitureItems,
      groups: [...furnitureGroups.values()].sort((a, b) => a.label.localeCompare(b.label, $locale)),
    });

    if (floor.entourage?.length) {
      cats.push({
        key: 'entourage', label: $t('layers.entourage'), icon: '🌳',
        items: floor.entourage.map((en, i) => ({ id: en.id, label: entourageLabels[en.defId] ? $t(entourageLabels[en.defId]) : getEntourageDef(en.defId)?.name ?? $t('layers.custom', { number: i + 1 }), icon: '🌳' })),
      });
    }

    if (floor.stairs?.length) {
      cats.push({
        key: 'stairs', label: $t('layers.stairs'), icon: '🪜',
        items: floor.stairs.map((s, i) => ({ id: s.id, label: $t('layers.stair', { number: i + 1, direction: $t(`layers.value.${s.direction}`) }), icon: '🪜', place: inRoom(s.position) ?? undefined })),
      });
    }

    if (floor.columns?.length) {
      cats.push({
        key: 'columns', label: $t('layers.columns'), icon: '🏛️',
        items: floor.columns.map((c, i) => ({ id: c.id, label: $t('layers.column', { shape: $t(`layers.value.${c.shape}`), number: i + 1 }), icon: '🏛️', place: inRoom(c.position) ?? undefined })),
      });
    }

    if (floor.guides?.length) {
      cats.push({
        key: 'guides', label: $t('layers.guides'), icon: '📏',
        items: floor.guides.map((g, i) => ({ id: g.id, label: $t('layers.guide', { orientation: $t(`layers.value.${g.orientation}`), number: i + 1 }), icon: g.orientation === 'horizontal' ? '─' : '│' })),
      });
    }

    if (floor.measurements?.length) {
      cats.push({
        key: 'measurements', label: $t('layers.measurements'), icon: '📐',
        items: floor.measurements.map((m, i) => {
          const dist = Math.round(Math.hypot(m.x2 - m.x1, m.y2 - m.y1));
          return { id: m.id, label: $t('layers.measurement', { number: i + 1, distance: dist }), icon: '📐' };
        }),
      });
    }

    if (floor.annotations?.length) {
      cats.push({
        key: 'annotations', label: $t('layers.annotations'), icon: '📏',
        items: floor.annotations.map((a, i) => {
          const dist = Math.round(Math.hypot(a.x2 - a.x1, a.y2 - a.y1));
          const label = a.label || `${dist} cm`;
          return { id: a.id, label: $t('layers.annotation', { number: i + 1, label }), icon: '📏' };
        }),
      });
    }

    if (floor.textAnnotations?.length) {
      cats.push({
        key: 'textAnnotations', label: $t('layers.textAnnotations'), icon: 'T',
        items: floor.textAnnotations.map((note, i) => ({
          id: note.id,
          label: $t('layers.note', { number: i + 1, text: note.text.trim().replace(/\s+/g, ' ') || $t('layers.emptyNote') }),
          icon: 'T',
        })),
      });
    }

    return cats;
  });
</script>

<!-- Keep the list above the 45vh phone properties sheet, with room for the 3rem toolbar. -->
<div class="w-56 bg-white border-l border-gray-200 flex flex-col overflow-hidden text-xs select-none {(selId || $selectedRoomId || floor?.backgroundImage) ? 'max-md:max-h-[calc(55vh-3rem)]' : ''}">
  <div class="shrink-0 px-3 py-2 border-b border-gray-100 font-semibold text-gray-700 text-sm flex items-center gap-1.5">
    🗂 <span class="flex-1">{$t('elements.title')}</span>
    {#if onclose}
      <!-- Closes where it was opened (#134). -->
      <button class="w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100 font-normal" onclick={onclose} title={$t('elements.close')} aria-label={$t('elements.close')}>✕</button>
    {/if}
  </div>
  <div class="flex-1 min-h-0 overflow-y-auto">
    {#each categories as cat}
      <div class="border-b border-gray-50 relative">
        <!-- Category header -->
        <button
          class="w-full flex items-center gap-1.5 px-2 py-1.5 hover:bg-gray-50 text-left"
          onclick={() => toggle(cat.key)}
          aria-expanded={isOpen(cat.key)}
        >
          <span aria-hidden="true" class="text-[10px] text-gray-400 w-3">{isOpen(cat.key) ? '▾' : '▸'}</span>
          <span>{cat.icon}</span>
          <span class="font-medium text-gray-700 flex-1">{cat.label}</span>
          <span class="text-gray-400 mr-1">{cat.items.length}</span>
        </button>
        <!-- Visibility toggle (outside button to avoid nesting) -->
        <span
          role="button"
          tabindex="0"
          class="inline-flex p-0.5 rounded hover:bg-gray-200 text-sm leading-none cursor-pointer absolute right-2 top-1.5"
          class:opacity-30={!vis[cat.key]}
          onclick={(e) => { e.stopPropagation(); toggleVisibility(cat.key); }}
          onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleVisibility(cat.key); } }}
          title={vis[cat.key] ? $t('layers.hide', { category: cat.label }) : $t('layers.show', { category: cat.label })}
        >👁</span>
        <!-- Items -->
        {#if isOpen(cat.key)}
          {#snippet itemButton(item: Category['items'][number], indent: string)}
            <button
              class="w-full flex items-center gap-1.5 {indent} pr-2 py-1 hover:bg-blue-50 text-left transition-colors"
              class:bg-blue-100={selId === item.id}
              class:text-blue-700={selId === item.id}
              class:opacity-40={!vis[cat.key]}
              onclick={() => select(item.id, cat.key)}
              title={item.place || undefined}
              aria-describedby={item.place ? `layer-place-${item.id}` : undefined}
            >
              <span class="text-[10px]">{item.icon}</span>
              <span class="truncate flex-1">{item.label}</span>
            </button>
            {#if item.place}<span id="layer-place-{item.id}" class="sr-only" data-layer-place>{item.place}</span>{/if}
          {/snippet}
          {#if cat.groups}
            {#each cat.groups as group (group.key)}
              <button class="w-full flex items-center gap-1.5 pl-5 pr-2 py-1 hover:bg-gray-50 text-left text-gray-600" onclick={() => toggle(group.key)} aria-expanded={isOpen(group.key)}>
                <span aria-hidden="true" class="text-[10px] text-gray-400 w-3">{isOpen(group.key) ? '▾' : '▸'}</span>
                <span class="flex-1">{group.label}</span>
                <span class="text-gray-400 mr-1">{group.items.length}</span>
              </button>
              {#if isOpen(group.key)}
                {#each group.items as item (item.id)}{@render itemButton(item, 'pl-10')}{/each}
              {/if}
            {/each}
          {:else}
            {#each cat.items as item (item.id)}{@render itemButton(item, 'pl-7')}{/each}
          {/if}
          {#if cat.items.length === 0}
            <div class="pl-7 pr-2 py-1 text-gray-300 italic">{$t('layers.empty')}</div>
          {/if}
        {/if}
      </div>
    {/each}
    {#if rooms.length}
      <div class="border-b border-gray-100">
        <button onclick={() => toggle('rooms')} class="flex w-full items-center gap-1.5 px-2 py-1.5 text-left hover:bg-gray-50" aria-expanded={isOpen('rooms')}>
          <span aria-hidden="true" class="w-3 text-[10px] text-gray-400">{isOpen('rooms') ? '▾' : '▸'}</span>
          <span>🏠</span><span class="flex-1 font-medium text-gray-700">{$t('layers.rooms')}</span><span class="text-gray-400">{rooms.length}</span>
        </button>
        {#if isOpen('rooms')}
          {#each rooms as room (room.id)}
            {@const area = room.area > 0 ? formatArea(room.area, $projectSettings.units) : ''}
            <button aria-label={$t('layers.selectRoom', { name: roomName(room) || $t('layers.unnamed') })} aria-describedby={area ? `layer-place-${room.id}` : undefined} title={area || undefined} onclick={() => { selectedElementId.set(null); selectedElementIds.set(new Set()); selectedRoomId.set(room.id); }} class="w-full truncate py-1 pl-7 pr-2 text-left hover:bg-blue-50" class:bg-blue-100={$selectedRoomId === room.id}>{roomName(room) || $t('layers.unnamed')}</button>
            {#if area}<span id="layer-place-{room.id}" class="sr-only" data-layer-place>{area}</span>{/if}
          {/each}
        {/if}
      </div>
    {/if}
    {#if stale.length}
      <div class="border-b border-gray-100 px-2 py-2" data-stale-rooms role="note">
        <p class="text-gray-600">{$t('layers.staleRooms', { names: stale.map(room => roomName(room) || $t('layers.unnamed')).join(', ') })}</p>
        <button onclick={removeStaleRooms} class="mt-1 rounded border border-gray-300 px-2 py-0.5 text-gray-700 hover:bg-gray-50">{$t('layers.removeStaleRooms')}</button>
      </div>
    {/if}
    {#if categories.length === 0}
      <div class="p-4 text-gray-400 text-center">{$t('layers.none')}</div>
    {/if}
  </div>
</div>
