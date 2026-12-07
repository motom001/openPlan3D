<script lang="ts">
  /**
   * The radio choice a host's topic brings into the bar (#271): Off | 2.4 GHz | 5 GHz | DECT.
   * A segmented choice like the host's own, shown only while that topic is chosen.
   */
  import { t } from '$lib/i18n';
  import { RADIO_CHOICES, chooseRadio, radioChoice, radioOffered, type RadioChoice } from '$lib/stores/barControls';

  const label = (choice: RadioChoice) => choice === 'off' ? $t('radio.off') : choice === 'dect' ? 'DECT' : $t('radio.ghz', { band: choice === '2.4' ? $t('radio.band24') : '5' });
</script>

{#if $radioOffered}
  <div class="flex items-center gap-1" data-radio-choice>
    <span class="text-xs text-white/70 max-md:hidden" id="radio-choice-label">{$t('radio.label')}</span>
    <div role="group" aria-labelledby="radio-choice-label" class="flex rounded border border-white/30 overflow-hidden">
      {#each RADIO_CHOICES as choice (choice)}
        <button
          aria-pressed={$radioChoice === choice}
          data-radio={choice}
          onclick={() => chooseRadio(choice)}
          class="px-2 py-1 text-xs font-semibold transition-colors {$radioChoice === choice ? 'bg-white text-gray-900' : 'text-white/90 hover:bg-white/10'}"
        >{label(choice)}</button>
      {/each}
    </div>
  </div>
{/if}
