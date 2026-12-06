<script>
  import '../app.css';
  import '$lib/i18n/languages.css';
  import '$lib/embed/hostLook.css';
  import { initializeLocale } from '$lib/i18n';
  // A saved or detected language that cannot be fetched leaves English on screen; say why.
  onMount(() => { void initializeLocale().then(loaded => { if (!loaded) reportLoadingFailure(); }); });
  import { browser } from '$app/env';
  import { onMount } from 'svelte';
  import * as env from '$app/env/public';
  import { themePreference } from '$lib/stores/theme';
  import DeploymentNotice from '$lib/components/DeploymentNotice.svelte';
  import { reportLoadingFailure } from '$lib/services/deployment';
  import { isEmbedded } from '$lib/services/embedMode';
  // Self-hosted instances and browser tests can run without sending analytics.
  // An embedded editor (?embed=1) belongs to its host app and never loads Firebase.
  onMount(() => { if (window.location.pathname !== '/render-lab' && env.PUBLIC_ENABLE_ANALYTICS !== 'false' && !isEmbedded()) void import('$lib/firebase'); });
  let { children } = $props();
</script>

{@render children()}
<DeploymentNotice />
