<script lang="ts">
	import Alert from '@fuzdev/fuz_ui/Alert.svelte';
	import ConfirmButton from '@fuzdev/fuz_ui/ConfirmButton.svelte';
	import CopyToClipboard from '@fuzdev/fuz_ui/CopyToClipboard.svelte';

	import { app_context } from './app.svelte.ts';

	const app = app_context.get();

	const { remove_unreadable_project } = app;
</script>

{#each app.unreadable_projects as { key, name, text } (key)}
	{@const label = name === null ? 'a project' : `the project "${name}"`}
	<div class="width_atmost_md mx_auto my_lg">
		<!-- buttons don't belong in a `role="alert"`, which is read out as one text -->
		<Alert status="error" role="group" aria-label="unreadable project">
			<p>{label} couldn't be read - its saved text is kept until you delete it</p>
			<div class="row gap_sm">
				<CopyToClipboard {text} title="copy the saved text of {label}" />
				<ConfirmButton
					onconfirm={() => remove_unreadable_project(key)}
					title="delete the saved text of {label}"
				/>
			</div>
		</Alert>
	</div>
{/each}
