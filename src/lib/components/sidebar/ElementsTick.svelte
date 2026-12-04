<script lang="ts">
  /** A tick in the Elements list (#193): on shows, off hides; a group shows a dash when only some of it shows. */
  let { label, checked, mixed = false, disabled = false, onchange }: {
    label: string;
    checked: boolean;
    mixed?: boolean;
    disabled?: boolean;
    onchange: (on: boolean) => void;
  } = $props();
</script>

<input
  type="checkbox"
  class="accent-blue-600 w-3.5 h-3.5 shrink-0 cursor-pointer disabled:cursor-default disabled:opacity-40"
  aria-label={label}
  {checked}
  indeterminate={mixed}
  {disabled}
  onchange={(e) => onchange(e.currentTarget.checked)}
/>
