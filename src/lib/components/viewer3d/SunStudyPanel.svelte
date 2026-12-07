<script lang="ts">
  /**
   * Sun by place, day and time (#205), inside the 3D lighting panel. Off until the user switches it
   * on; while on, the sun, the sky and the outdoor lamps follow it instead of the presets.
   */
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { sunStudy, projectPlace, today, clock, studySun, EXAMPLE_PLACE } from '$lib/utils/sunStudy';

  const sun = $derived(studySun($sunStudy));
  const knownPlace = $derived($sunStudy.place ?? projectPlace($currentProject));

  function toggle() {
    sunStudy.update(s => ({ ...s, on: !s.on, place: s.place ?? projectPlace($currentProject) }));
  }
  function setPlace(field: 'lat' | 'lon', value: string) {
    const n = Number(value.replace(',', '.'));
    const limit = field === 'lat' ? 90 : 180;
    if (!Number.isFinite(n) || Math.abs(n) > limit) return;
    sunStudy.update(s => ({ ...s, place: { ...(s.place ?? EXAMPLE_PLACE), [field]: Math.round(n * 100) / 100 } }));
  }
  const jump = (date: string) => sunStudy.update(s => ({ ...s, date }));
  const year = $derived($sunStudy.date.slice(0, 4));
</script>

<div class="space-y-1.5 border-t border-white/10 pt-2">
  <button
    type="button"
    onclick={toggle}
    aria-pressed={$sunStudy.on}
    class="w-full px-2 py-1 rounded text-[11px] text-left transition-colors {$sunStudy.on ? 'bg-amber-500 text-white' : 'bg-white/10 hover:bg-white/20 text-white/80'}"
  >☀ {$t('sunStudy.toggle')}</button>

  {#if $sunStudy.on}
    <label class="block space-y-0.5">
      <span class="text-white/60">{$t('sunStudy.day')}</span>
      <input type="date" value={$sunStudy.date} onchange={(e) => { if (e.currentTarget.value) jump(e.currentTarget.value); }}
        class="w-full bg-white/10 rounded px-1.5 py-0.5 text-white [color-scheme:dark]" />
    </label>
    <div class="flex gap-1" role="group" aria-label={$t('sunStudy.seasons')}>
      {#each [['03-20', 'sunStudy.spring'], ['06-21', 'sunStudy.summer'], ['12-21', 'sunStudy.winter']] as [day, key] (key)}
        <button type="button" onclick={() => jump(`${year}-${day}`)} aria-pressed={$sunStudy.date === `${year}-${day}`}
          class="flex-1 px-1 py-0.5 rounded text-[10px] {$sunStudy.date === `${year}-${day}` ? 'bg-amber-500 text-white' : 'bg-white/10 hover:bg-white/20 text-white/80'}">{$t(key as 'sunStudy.spring')}</button>
      {/each}
    </div>
    <label class="block space-y-0.5">
      <div class="flex justify-between text-white/60">
        <span>{$t('sunStudy.time')}</span><span>{clock($sunStudy.minutes)}</span>
      </div>
      <input type="range" min="0" max="1425" step="15" value={$sunStudy.minutes}
        aria-valuetext={clock($sunStudy.minutes)}
        oninput={(e) => sunStudy.update(s => ({ ...s, minutes: Number(e.currentTarget.value) }))}
        class="w-full h-1 accent-amber-400" />
    </label>
    <button type="button" onclick={() => sunStudy.update(s => ({ ...s, ...today() }))}
      class="px-2 py-0.5 rounded text-[10px] bg-white/10 hover:bg-white/20 text-white/80">{$t('sunStudy.now')}</button>
    <p class="text-white/70" aria-live="polite">
      {sun.elevation > 0
        ? $t('sunStudy.sunAt', { height: String(Math.round(sun.elevation)), direction: String(Math.round(sun.azimuth)) })
        : $t('sunStudy.sunDown')}
    </p>
    <fieldset class="space-y-0.5">
      <legend class="text-white/60">{knownPlace ? $t('sunStudy.place') : $t('sunStudy.placeUnknown')}</legend>
      <div class="flex gap-1">
        <label class="flex-1">
          <span class="sr-only">{$t('sunStudy.latitude')}</span>
          <input type="text" inputmode="decimal" value={String((knownPlace ?? EXAMPLE_PLACE).lat)} title={$t('sunStudy.latitude')}
            onchange={(e) => setPlace('lat', e.currentTarget.value)} class="w-full bg-white/10 rounded px-1.5 py-0.5 text-white" />
        </label>
        <label class="flex-1">
          <span class="sr-only">{$t('sunStudy.longitude')}</span>
          <input type="text" inputmode="decimal" value={String((knownPlace ?? EXAMPLE_PLACE).lon)} title={$t('sunStudy.longitude')}
            onchange={(e) => setPlace('lon', e.currentTarget.value)} class="w-full bg-white/10 rounded px-1.5 py-0.5 text-white" />
        </label>
      </div>
    </fieldset>
  {/if}
</div>
